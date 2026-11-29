import { pool } from "@/lib/db"
import { NextResponse } from "next/server"
import { getActiveStudent } from "@/lib/session-user"
import { ensureSchema, parseGrade } from "@/lib/schema"

/**
 * GET /api/user/me — Full personal profile & learning portfolio for the logged-in student.
 * Combines account info (including grade), Game Mode progress, and Practice Mode mastery.
 */
export async function GET() {
  const student = await getActiveStudent()
  if (!student) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  try {
    await ensureSchema()

    const studentIdText = String(student.id)

    const [userRes, gameProgressRes, lbProgressRes, practiceUnitsRes, recentSessionsRes] = await Promise.all([
      pool.query(
        `SELECT id, name, email, image, grade, created_at FROM users WHERE id = $1`,
        [student.id]
      ),
      pool.query(
        `SELECT subject_name, level_number, stars_earned, is_completed, best_score, last_attempted_at
         FROM public.user_progress
         WHERE user_id = $1
         ORDER BY subject_name, level_number`,
        [student.id]
      ).catch(() => ({ rows: [] as any[] })),
      pool.query(
        `SELECT LOWER(s.name) AS subject_name,
                l.level_number::int AS level_number,
                COALESCE(MAX(lb.stars_earned), 0)::int AS stars_earned,
                BOOL_OR(NOT COALESCE(lb.timed_out, false) AND COALESCE(lb.stars_earned, 0) > 0) AS is_completed,
                COALESCE(MAX(lb.total_points), 0)::int AS best_score,
                MAX(lb.created_at) AS last_attempted_at
         FROM leaderboard lb
         JOIN subjects s ON lb.subject_id = s.id
         JOIN levels l ON lb.level_id = l.id
         WHERE lb.user_id = $1
         GROUP BY LOWER(s.name), l.level_number
         ORDER BY LOWER(s.name), l.level_number`,
        [studentIdText]
      ).catch(() => ({ rows: [] as any[] })),
      pool.query(
        `WITH latest AS (
           SELECT DISTINCT ON (pa.question_id) pa.question_id, pa.is_correct
           FROM practice_attempts pa
           WHERE pa.student_id = $1
           ORDER BY pa.question_id, pa.attempted_at DESC
         ),
         totals AS (
           SELECT pa.unit_id, COUNT(*)::int AS attempts,
                  COUNT(*) FILTER (WHERE pa.is_correct)::int AS correct_attempts,
                  MAX(pa.attempted_at) AS last_practiced
           FROM practice_attempts pa
           WHERE pa.student_id = $1
           GROUP BY pa.unit_id
         ),
         sess AS (
           SELECT unit_id, COUNT(*) FILTER (WHERE exit_reason = 'completed')::int AS sessions_completed
           FROM practice_sessions WHERE student_id = $1 GROUP BY unit_id
         )
         SELECT pu.id AS unit_id, pu.unit_no, pu.unit_name,
                COUNT(pq.id)::int AS total_questions,
                COUNT(l.question_id)::int AS attempted,
                COUNT(l.question_id) FILTER (WHERE l.is_correct)::int AS mastered,
                COUNT(l.question_id) FILTER (WHERE NOT l.is_correct)::int AS to_review,
                COALESCE(MAX(t.attempts), 0)::int AS attempts,
                COALESCE(MAX(t.correct_attempts), 0)::int AS correct_attempts,
                COALESCE(MAX(s.sessions_completed), 0)::int AS sessions_completed,
                MAX(t.last_practiced) AS last_practiced
         FROM practice_units pu
         LEFT JOIN practice_questions pq ON pq.unit_id = pu.id AND pq.is_active = true
         LEFT JOIN latest l ON l.question_id = pq.id
         LEFT JOIN totals t ON t.unit_id = pu.id
         LEFT JOIN sess s ON s.unit_id = pu.id
         WHERE pu.is_active = true
         GROUP BY pu.id
         ORDER BY pu.unit_no`,
        [student.id]
      ),
      pool.query(
        `SELECT ps.id, ps.started_at, ps.ended_at, ps.exit_reason,
                pu.unit_no, pu.unit_name,
                COUNT(pa.id)::int AS answered,
                COUNT(pa.id) FILTER (WHERE pa.is_correct)::int AS correct
         FROM practice_sessions ps
         JOIN practice_units pu ON ps.unit_id = pu.id
         LEFT JOIN practice_attempts pa ON pa.session_id = ps.id
         WHERE ps.student_id = $1
         GROUP BY ps.id, pu.unit_no, pu.unit_name
         ORDER BY ps.started_at DESC
         LIMIT 10`,
        [student.id]
      ),
    ])

    if (userRes.rows.length === 0) {
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }

    // Leaderboard aggregate (leaderboard.user_id is TEXT on Render DB)
    let leaderboardSummary = { games_played: 0, best_points: 0, total_points: 0 }
    try {
      const lbRes = await pool.query(
        `SELECT COUNT(*)::int AS games_played,
                COALESCE(MAX(total_points), 0)::int AS best_points,
                COALESCE(SUM(total_points), 0)::int AS total_points
         FROM leaderboard
         WHERE user_id = $1`,
        [studentIdText]
      )
      if (lbRes.rows[0]) leaderboardSummary = lbRes.rows[0]
    } catch {
      /* ignore if user_id column not present */
    }

    const units = practiceUnitsRes.rows.map((r) => ({
      ...r,
      accuracy_pct: r.attempts > 0 ? Math.round((100 * r.correct_attempts) / r.attempts) : 0,
      completion_pct: r.total_questions > 0 ? Math.round((100 * r.mastered) / r.total_questions) : 0,
    }))

    const totalAttempts = units.reduce((s, u) => s + u.attempts, 0)
    const correctAttempts = units.reduce((s, u) => s + u.correct_attempts, 0)
    const totalSessions = units.reduce((s, u) => s + u.sessions_completed, 0)
    const masteredQuestions = units.reduce((s, u) => s + u.mastered, 0)
    const toReview = units.reduce((s, u) => s + u.to_review, 0)
    const unitsMastered = units.filter((u) => u.total_questions > 0 && u.completion_pct >= 90).length

    // Use user_progress when populated, otherwise derive per-level game progress from leaderboard
    const effectiveGameProgress =
      gameProgressRes.rows.length > 0 ? gameProgressRes.rows : lbProgressRes.rows

    const totalStars = effectiveGameProgress.reduce((s, r) => s + (Number(r.stars_earned) || 0), 0)
    const levelsCompleted = effectiveGameProgress.filter((r) => r.is_completed).length

    return NextResponse.json({
      profile: userRes.rows[0],
      game: {
        total_stars: totalStars,
        levels_completed: levelsCompleted,
        ...leaderboardSummary,
        progress: effectiveGameProgress,
      },
      practice: {
        summary: {
          total_sessions: totalSessions,
          total_attempts: totalAttempts,
          correct_attempts: correctAttempts,
          accuracy_pct: totalAttempts > 0 ? Math.round((100 * correctAttempts) / totalAttempts) : 0,
          mastered_questions: masteredQuestions,
          units_mastered: unitsMastered,
          to_review: toReview,
        },
        units,
        recent_sessions: recentSessionsRes.rows,
      },
    })
  } catch (error) {
    console.error("[user/me GET] Error:", error)
    return NextResponse.json({ error: "Failed to load profile" }, { status: 500 })
  }
}

/**
 * PATCH /api/user/me — Update the signed-in student's display name and/or grade.
 * Body: { name?: string, grade?: 4 | 5 | 6 }
 */
export async function PATCH(request: Request) {
  const student = await getActiveStudent()
  if (!student) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  try {
    await ensureSchema()
    const body = await request.json().catch(() => ({}))
    const updates: string[] = []
    const params: any[] = []

    if (typeof body.name === "string") {
      const cleanName = body.name.trim()
      if (!cleanName || cleanName.length > 100) {
        return NextResponse.json({ error: "Name must be between 1 and 100 characters" }, { status: 400 })
      }
      params.push(cleanName)
      updates.push(`name = $${params.length}`)
    }

    if ("grade" in body) {
      const parsed = parseGrade(body.grade)
      if (!parsed) {
        return NextResponse.json({ error: "Please select Grade 4, 5, or 6" }, { status: 400 })
      }
      params.push(parsed)
      updates.push(`grade = $${params.length}`)
    }

    if (updates.length === 0) {
      return NextResponse.json({ error: "Nothing to update" }, { status: 400 })
    }

    params.push(student.id)
    const res = await pool.query(
      `UPDATE users SET ${updates.join(", ")}, updated_at = NOW()
       WHERE id = $${params.length}
       RETURNING id, name, email, image, grade, created_at`,
      params
    )

    return NextResponse.json({ profile: res.rows[0] })
  } catch (error) {
    console.error("[user/me PATCH] Error:", error)
    return NextResponse.json({ error: "Failed to update profile" }, { status: 500 })
  }
}
