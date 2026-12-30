import { pool } from "@/lib/db"
import { NextResponse } from "next/server"
import { verifyAdminToken } from "@/lib/admin-auth"

interface ColumnMeta {
  column_name: string
  data_type: string
  udt_name: string
  is_identity: string
  column_default: string | null
}

function escapeSqlString(s: string): string {
  return `'${s.replace(/'/g, "''")}'`
}

function formatPgArray(arr: unknown[]): string {
  if (arr.length === 0) return "'{}'"
  const items = arr.map((el) => {
    if (el === null || el === undefined) return "NULL"
    if (typeof el === "number" || typeof el === "boolean") return String(el)
    const s = String(el)
    if (/^-?\d+(\.\d+)?$/.test(s)) return s
    return `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`
  })
  return escapeSqlString(`{${items.join(",")}}`)
}

function formatSqlValue(val: unknown, meta: ColumnMeta): string {
  if (val === null || val === undefined) return "NULL"

  const dt = meta.data_type.toLowerCase()

  // JSON / JSONB: always serialize via JSON.stringify (handles JSON strings, booleans, numbers, arrays, objects)
  if (dt === "jsonb" || dt === "json") {
    return escapeSqlString(JSON.stringify(val))
  }

  // PostgreSQL ARRAY columns (e.g. practice_sessions.questions_served bigint[])
  if (dt === "array") {
    if (Array.isArray(val)) return formatPgArray(val)
    return escapeSqlString(String(val))
  }

  // DATE columns (selected via TO_CHAR as 'YYYY-MM-DD' so no UTC timezone shift ever happens)
  if (dt === "date") {
    if (val instanceof Date) {
      const y = val.getFullYear()
      const m = String(val.getMonth() + 1).padStart(2, "0")
      const d = String(val.getDate()).padStart(2, "0")
      return escapeSqlString(`${y}-${m}-${d}`)
    }
    return escapeSqlString(String(val).slice(0, 10))
  }

  if (typeof val === "boolean") return val ? "TRUE" : "FALSE"
  if (typeof val === "number") return String(val)
  if (val instanceof Date) return escapeSqlString(val.toISOString())
  if (typeof val === "object") return escapeSqlString(JSON.stringify(val))
  return escapeSqlString(String(val))
}

/**
 * GET /api/admin/export-sql
 * Exports the entire database as restore-safe PostgreSQL INSERT statements
 * (preserving exact IDs via OVERRIDING SYSTEM VALUE, proper DATE/JSONB/ARRAY formatting,
 * idempotent schema prelude, and both IDENTITY and SERIAL sequence resets).
 * Requires admin authentication.
 */
export async function GET(request: Request) {
  const authError = verifyAdminToken(request)
  if (authError) return authError

  try {
    const now = new Date()
    const timestamp = now.toISOString().replace(/[-:]/g, "").replace("T", "_").slice(0, 15)
    const filename = `mauritius_game_backup_${timestamp}.sql`

    // Tables to export in foreign-key dependency order
    const tables = [
      "subjects",
      "levels",
      "question_types",
      "users",
      "accounts",
      "user_profiles",
      "app_settings",
      "questions",
      "mcq_options",
      "matching_pairs",
      "fill_answers",
      "reorder_items",
      "truefalse_answers",
      "leaderboard",
      "game_attempts",
      "user_progress",
      "practice_units",
      "practice_questions",
      "practice_sessions",
      "practice_attempts",
      "live_sessions",
      "live_players",
      "live_answers",
      "live_invites",
    ]

    // Fetch column metadata once for all public tables (replaces dozens of per-table metadata queries)
    const metaRes = await pool.query<ColumnMeta & { table_name: string }>(
      `SELECT table_name, column_name, data_type, udt_name, is_identity, column_default
       FROM information_schema.columns
       WHERE table_schema = 'public'
       ORDER BY table_name, ordinal_position`
    )

    const tableMetaMap = new Map<string, ColumnMeta[]>()
    for (const row of metaRes.rows) {
      let list = tableMetaMap.get(row.table_name)
      if (!list) {
        list = []
        tableMetaMap.set(row.table_name, list)
      }
      list.push(row)
    }

    const chunks: string[] = []
    chunks.push(`-- PSAC Learning Hub — Database Backup\n`)
    chunks.push(`-- Generated: ${now.toISOString()}\n`)
    chunks.push(`-- Format: PostgreSQL restore-safe (exact IDs, DATE, ARRAY, JSONB, sequences)\n`)
    chunks.push(`-- ==========================================\n\n`)

    // Idempotent schema prelude so restoring onto an older schema never fails on newer columns/tables
    chunks.push(`-- Ensure latest schema columns & tables exist\n`)
    chunks.push(`ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS grade VARCHAR(20);\n`)
    // Widen legacy SMALLINT grade so Parent / Teacher / Student rows restore cleanly
    chunks.push(
      `DO $$ BEGIN IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'grade' AND data_type <> 'character varying') THEN ALTER TABLE users ALTER COLUMN grade TYPE VARCHAR(20) USING grade::text; END IF; END $$;\n`
    )
    chunks.push(`ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;\n`)
    chunks.push(`ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS active_until DATE;\n`)
    chunks.push(
      `CREATE TABLE IF NOT EXISTS app_settings (\n` +
      `  key VARCHAR(100) PRIMARY KEY,\n` +
      `  value TEXT,\n` +
      `  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()\n` +
      `);\n`
    )
    chunks.push(
      `CREATE TABLE IF NOT EXISTS email_otps (\n` +
      `  email VARCHAR(255) PRIMARY KEY,\n` +
      `  code_hash TEXT NOT NULL,\n` +
      `  payload JSONB NOT NULL,\n` +
      `  attempts INT NOT NULL DEFAULT 0,\n` +
      `  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,\n` +
      `  last_sent_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),\n` +
      `  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()\n` +
      `);\n`
    )
    chunks.push(
      `CREATE TABLE IF NOT EXISTS password_reset_otps (\n` +
      `  email VARCHAR(255) PRIMARY KEY,\n` +
      `  code_hash TEXT NOT NULL,\n` +
      `  attempts INT NOT NULL DEFAULT 0,\n` +
      `  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,\n` +
      `  last_sent_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),\n` +
      `  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()\n` +
      `);\n\n`
    )

    const existingTables: string[] = []

    for (const table of tables) {
      const cols = tableMetaMap.get(table)
      if (!cols || cols.length === 0) {
        continue
      }
      existingTables.push(table)

      try {
        // Select DATE columns via TO_CHAR so Node's pg driver never applies local timezone conversion
        const selectExprs = cols.map((c) => {
          const ident = `"${c.column_name}"`
          if (c.data_type.toLowerCase() === "date") {
            return `TO_CHAR(${ident}, 'YYYY-MM-DD') AS ${ident}`
          }
          return ident
        })

        const result = await pool.query(`SELECT ${selectExprs.join(", ")} FROM "${table}"`)
        if (result.rows.length === 0) {
          chunks.push(`-- Table "${table}": (empty)\n\n`)
          continue
        }

        const hasIdentity = cols.some((c) => c.is_identity === "YES")
        const colNamesSql = cols.map((c) => `"${c.column_name}"`).join(", ")
        const overrideClause = hasIdentity ? " OVERRIDING SYSTEM VALUE" : ""

        chunks.push(`-- Table "${table}": ${result.rows.length} rows\n`)

        for (const row of result.rows) {
          const values = cols.map((c) => formatSqlValue(row[c.column_name], c))
          chunks.push(
            `INSERT INTO "${table}" (${colNamesSql})${overrideClause} VALUES (${values.join(", ")}) ON CONFLICT DO NOTHING;\n`
          )
        }
        chunks.push("\n")
      } catch (tableErr: any) {
        chunks.push(`-- Table "${table}": ERROR — ${String(tableErr?.message || "Unknown").replace(/--/g, "")}\n\n`)
      }
    }

    // Reset both IDENTITY and SERIAL (nextval) sequences to max values
    chunks.push(`-- ==========================================\n`)
    chunks.push(`-- Reset IDENTITY and SERIAL sequences\n`)
    chunks.push(`-- ==========================================\n`)
    for (const table of existingTables) {
      const cols = tableMetaMap.get(table) || []
      for (const c of cols) {
        const isSerial = Boolean(c.column_default && c.column_default.includes("nextval("))
        if (c.is_identity === "YES" || isSerial) {
          const col = c.column_name
          chunks.push(
            `SELECT setval(pg_get_serial_sequence('${table}', '${col}'), COALESCE((SELECT MAX("${col}") FROM "${table}"), 1), (SELECT COUNT(*) > 0 FROM "${table}"));\n`
          )
        }
      }
    }

    return new NextResponse(chunks.join(""), {
      status: 200,
      headers: {
        "Content-Type": "application/sql; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    })
  } catch (error) {
    console.error("[admin/export-sql] Error:", error)
    return NextResponse.json({ error: "Failed to export database" }, { status: 500 })
  }
}
