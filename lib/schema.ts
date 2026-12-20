import { pool } from "@/lib/db"

/**
 * Runtime schema guard for the Nov 2026 features.
 *
 * Every statement is idempotent (IF NOT EXISTS), so it is safe to run on each
 * server start. It runs at most once per process; callers simply
 * `await ensureSchema()` before touching the new columns/tables.
 * Mirrors scripts/18_nov2026_requirements.sql.
 */
const STATEMENTS = [
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS grade VARCHAR(20)`,
  // Widen legacy SMALLINT grade (4/5/6) to VARCHAR so it also supports Parent/Teacher/Student
  // while preserving existing '4'/'5'/'6' records.
  `DO $$
   BEGIN
     IF EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'users'
         AND column_name = 'grade' AND data_type <> 'character varying'
     ) THEN
       ALTER TABLE users ALTER COLUMN grade TYPE VARCHAR(20) USING grade::text;
     END IF;
   END $$`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS active_until DATE`,
  `CREATE INDEX IF NOT EXISTS idx_users_grade ON users(grade)`,
  `CREATE INDEX IF NOT EXISTS idx_users_active_until ON users(active_until)`,
  `CREATE TABLE IF NOT EXISTS email_otps (
     email         VARCHAR(255) PRIMARY KEY,
     code_hash     TEXT NOT NULL,
     payload       JSONB NOT NULL,
     attempts      INT NOT NULL DEFAULT 0,
     expires_at    TIMESTAMP WITH TIME ZONE NOT NULL,
     last_sent_at  TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
     created_at    TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
   )`,
  `CREATE TABLE IF NOT EXISTS password_reset_otps (
     email         VARCHAR(255) PRIMARY KEY,
     code_hash     TEXT NOT NULL,
     attempts      INT NOT NULL DEFAULT 0,
     expires_at    TIMESTAMP WITH TIME ZONE NOT NULL,
     last_sent_at  TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
     created_at    TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
   )`,
  `CREATE TABLE IF NOT EXISTS app_settings (
     key         VARCHAR(100) PRIMARY KEY,
     value       TEXT,
     updated_at  TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
   )`,
  `CREATE INDEX IF NOT EXISTS idx_pa_student_question_time
     ON practice_attempts(student_id, question_id, attempted_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_users_email_lower
     ON users(LOWER(email))`,
  `CREATE INDEX IF NOT EXISTS idx_users_active_grade
     ON users(is_active, grade)`,
  `CREATE INDEX IF NOT EXISTS idx_pa_attempted_at
     ON practice_attempts(attempted_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_pa_wrong_time
     ON practice_attempts(attempted_at DESC, question_id) WHERE NOT is_correct`,
  `CREATE INDEX IF NOT EXISTS idx_ps_student_started
     ON practice_sessions(student_id, started_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_leaderboard_user_id
     ON leaderboard(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_leaderboard_created_at
     ON leaderboard(created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_accounts_user_id
     ON accounts(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_ga_wrong_time
     ON game_attempts(attempted_at DESC, question_id) WHERE NOT is_correct`,
]

let schemaPromise: Promise<void> | null = null

export function ensureSchema(): Promise<void> {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      for (const sql of STATEMENTS) {
        await pool.query(sql)
      }
      // One-time backfill: set existing users' active_until to 31 Dec of current Mauritius year.
      // Gated via app_settings so future restarts never overwrite an admin's explicit "No expiry" (NULL).
      const flag = await pool.query(
        "SELECT value FROM app_settings WHERE key = 'active_until_backfilled_v1'"
      )
      if (flag.rows.length === 0) {
        await pool.query(
          `UPDATE users
             SET active_until = make_date(
               EXTRACT(YEAR FROM (NOW() AT TIME ZONE 'Indian/Mauritius'))::int,
               12,
               31
             )
           WHERE active_until IS NULL`
        )
        await pool.query(
          `INSERT INTO app_settings (key, value, updated_at)
           VALUES ('active_until_backfilled_v1', '1', NOW())
           ON CONFLICT (key) DO NOTHING`
        )
      }
    })().catch((err) => {
      // Allow a retry on the next call instead of caching the failure
      schemaPromise = null
      console.error("[schema] Failed to apply Nov 2026 schema:", err)
      throw err
    })
  }
  return schemaPromise
}

// Grade / role helpers live in lib/grades.ts (client-safe); re-exported for server routes.
export { VALID_GRADES, parseGrade, parseRegistrationRole } from "@/lib/grades"
