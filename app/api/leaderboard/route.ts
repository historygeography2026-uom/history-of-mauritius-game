import { pool } from "@/lib/db"
import { NextResponse } from "next/server"
import { getActiveStudent } from "@/lib/session-user"

const YEARS_CACHE_TTL_MS = 5 * 60 * 1000
const globalForLb = globalThis as unknown as {
  __hmLeaderboardYearsCache?: { years: number[]; expiresAt: number }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const subject = searchParams.get("subject") // subject name or "all"
  const levelParam = searchParams.get("level") // optional level number
  const limitParam = searchParams.get("limit") // optional result limit
  const pageParam = searchParams.get("page") // optional page number (1-based)
  const search = searchParams.get("search")?.trim() || "" // search by player name
  const sortBy = searchParams.get("sortBy") || "total_points" // sort field
  const sortOrder = searchParams.get("sortOrder") === "asc" ? "ASC" : "DESC"
  const viewParam = searchParams.get("view") || "cumulated" // "cumulated" (default) or "level"
  const yearParam = searchParams.get("year") // optional year filter (e.g. "2026")
  const availableYears = searchParams.get("availableYears") // if "true", return distinct years only
  const limit = limitParam ? Math.min(Number.parseInt(limitParam), 200) : 20
  const page = pageParam ? Math.max(1, Number.parseInt(pageParam)) : 1

  try {
    // Short-circuit: return available years for the dropdown (cached 5 min)
    if (availableYears === "true") {
      const cached = globalForLb.__hmLeaderboardYearsCache
      if (cached && cached.expiresAt > Date.now()) {
        return NextResponse.json({ years: cached.years })
      }
      const yearsResult = await pool.query(
        `SELECT DISTINCT EXTRACT(YEAR FROM created_at)::int AS year 
         FROM leaderboard ORDER BY year DESC`
      )
      const years = yearsResult.rows.map((r: any) => r.year)
      // Always include the current year even if no data yet
      const currentYear = new Date().getFullYear()
      if (!years.includes(currentYear)) years.unshift(currentYear)
      globalForLb.__hmLeaderboardYearsCache = { years, expiresAt: Date.now() + YEARS_CACHE_TTL_MS }
      return NextResponse.json({ years })
    }

    // Build WHERE conditions for the inner query
    const conditions: string[] = []
    const params: any[] = []

    if (subject && subject !== "all") {
      params.push(subject)
      conditions.push(`s.name = $${params.length}`)
    }

    if (levelParam) {
      params.push(Number.parseInt(levelParam))
      conditions.push(`l.level_number = $${params.length}`)
    }

    if (search) {
      params.push(`%${search}%`)
      conditions.push(`lb.player_name ILIKE $${params.length}`)
    }

    if (yearParam) {
      const year = Number.parseInt(yearParam)
      if (!isNaN(year) && year >= 2020 && year <= 2100) {
        // Sargable UTC range allows PostgreSQL to use idx_leaderboard_created_at
        params.push(`${year}-01-01T00:00:00Z`, `${year + 1}-01-01T00:00:00Z`)
        conditions.push(
          `lb.created_at >= $${params.length - 1}::timestamptz AND lb.created_at < $${params.length}::timestamptz`
        )
      }
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : ""
    const offset = (page - 1) * limit

    if (viewParam === "cumulated") {
      // ── CUMULATED VIEW: one row per player per subject (single-pass CTE with window count) ──
      const allowedSorts: Record<string, string> = {
        total_points: "cumulated.total_points",
        stars_earned: "cumulated.stars_earned",
        display_name: "cumulated.player_name",
        levels_completed: "cumulated.levels_completed",
      }
      const orderColumn = allowedSorts[sortBy] || "cumulated.total_points"

      const cteQuery = `
        WITH cumulated AS (
          SELECT
            lb.player_name,
            lb.user_id,
            s.name AS subject_name,
            SUM(lb.total_points)::int AS total_points,
            SUM(lb.stars_earned)::int AS stars_earned,
            COUNT(DISTINCT lb.level_id)::int AS levels_completed,
            MAX(lb.created_at) AS played_at
          FROM leaderboard lb
          JOIN subjects s ON lb.subject_id = s.id
          JOIN levels l ON lb.level_id = l.id
          ${whereClause}
          GROUP BY lb.player_name, lb.user_id, s.name
        )
      `

      const dataResult = await pool.query(
        `${cteQuery}
         SELECT *, COUNT(*) OVER()::int AS _total_count
         FROM cumulated
         ORDER BY ${orderColumn} ${sortOrder}
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset],
      )

      let totalCount: number = dataResult.rows[0]?._total_count ?? 0
      if (dataResult.rows.length === 0 && page > 1) {
        const countResult = await pool.query(`${cteQuery} SELECT COUNT(*)::int AS total FROM cumulated`, params)
        totalCount = countResult.rows[0]?.total || 0
      }

      const payload = dataResult.rows.map((r) => ({
        id: null,
        user_id: r.user_id || null,
        display_name: r.player_name || "Player",
        avatar_url: null,
        total_points: r.total_points,
        stars_earned: r.stars_earned,
        played_at: r.played_at,
        subject: r.subject_name,
        level: null,
        levels_completed: r.levels_completed,
        questions_completed: 0,
        total_questions: 0,
        timed_out: false,
      }))

      return NextResponse.json({ data: payload, total: totalCount, page, limit, view: "cumulated" })
    } else {
      // ── PER-LEVEL VIEW: one row per player per subject per level (single-pass CTE with window count) ──
      const allowedSorts: Record<string, string> = {
        total_points: "best.total_points",
        stars_earned: "best.stars_earned",
        played_at: "best.played_at",
        display_name: "best.player_name",
        level: "best.level_number",
      }
      const orderColumn = allowedSorts[sortBy] || "best.total_points"

      const cteQuery = `
        WITH best AS (
          SELECT DISTINCT ON (lb.player_name, lb.subject_id, lb.level_id)
            lb.id, lb.player_name, lb.total_points, lb.stars_earned,
            lb.created_at AS played_at,
            lb.user_id, lb.questions_completed, lb.total_questions, lb.timed_out,
            s.name AS subject_name,
            l.level_number
          FROM leaderboard lb
          JOIN subjects s ON lb.subject_id = s.id
          JOIN levels l ON lb.level_id = l.id
          ${whereClause}
          ORDER BY lb.player_name, lb.subject_id, lb.level_id, lb.total_points DESC, lb.created_at ASC
        )
      `

      const dataResult = await pool.query(
        `${cteQuery}
         SELECT *, COUNT(*) OVER()::int AS _total_count
         FROM best
         ORDER BY ${orderColumn} ${sortOrder}
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset],
      )

      let totalCount: number = dataResult.rows[0]?._total_count ?? 0
      if (dataResult.rows.length === 0 && page > 1) {
        const countResult = await pool.query(`${cteQuery} SELECT COUNT(*)::int AS total FROM best`, params)
        totalCount = countResult.rows[0]?.total || 0
      }

      const payload = dataResult.rows.map((r) => ({
        id: r.id,
        user_id: r.user_id || null,
        display_name: r.player_name || "Player",
        avatar_url: null,
        total_points: r.total_points,
        stars_earned: r.stars_earned,
        played_at: r.played_at,
        subject: r.subject_name,
        level: r.level_number,
        levels_completed: null,
        questions_completed: r.questions_completed || 0,
        total_questions: r.total_questions || 0,
        timed_out: r.timed_out || false,
      }))

      return NextResponse.json({ data: payload, total: totalCount, page, limit, view: "level" })
    }
  } catch (error: any) {
    console.error("Error fetching leaderboard:", error)
    return NextResponse.json({ error: "Something went wrong" }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    // Require an active (enabled & non-expired) authenticated student to submit scores
    const student = await getActiveStudent()
    if (!student) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await request.json()
    const { player_name, subject, level, total_points, stars_earned, questions_completed, total_questions, timed_out } = body
    // Use session user_id instead of trusting client-provided value
    const user_id = String(student.id)

    if (!player_name || !subject || !level) {
      return NextResponse.json({ error: "player_name, subject, and level are required" }, { status: 400 })
    }

    // Sanitize inputs — cap raised to 15000 to accommodate level multipliers + time bonuses
    const safeName = String(player_name).trim().slice(0, 50)
    const safePoints = Math.max(0, Math.min(15000, parseInt(total_points) || 0))
    const safeStars = Math.max(0, Math.min(60, parseInt(stars_earned) || 0))
    const safeCompleted = Math.max(0, Math.min(200, parseInt(questions_completed) || 0))
    const safeTotalQ = Math.max(0, Math.min(200, parseInt(total_questions) || 0))

    // Resolve subject & level in parallel (saves 1 sequential round-trip)
    const [subjectResult, levelResult] = await Promise.all([
      pool.query("SELECT id FROM subjects WHERE name = $1", [subject]),
      pool.query("SELECT id FROM levels WHERE level_number = $1", [Number.parseInt(level)]),
    ])

    if (subjectResult.rows.length === 0) {
      return NextResponse.json({ error: "Subject not found" }, { status: 404 })
    }
    if (levelResult.rows.length === 0) {
      return NextResponse.json({ error: "Level not found" }, { status: 404 })
    }

    const result = await pool.query(
      `INSERT INTO leaderboard (player_name, user_id, subject_id, level_id, total_points, stars_earned, questions_completed, total_questions, timed_out)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        safeName,
        user_id || null,
        subjectResult.rows[0].id,
        levelResult.rows[0].id,
        safePoints,
        safeStars,
        safeCompleted,
        safeTotalQ,
        timed_out || false,
      ]
    )

    // Invalidate cached years in case this is the first entry of a new year
    globalForLb.__hmLeaderboardYearsCache = undefined

    return NextResponse.json(result.rows[0])
  } catch (error: any) {
    console.error("Error adding leaderboard entry:", error)
    return NextResponse.json({ error: "Something went wrong" }, { status: 500 })
  }
}
