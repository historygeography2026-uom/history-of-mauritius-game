import { pool } from "@/lib/db"
import { NextResponse } from "next/server"
import { getActiveStudent } from "@/lib/session-user"
import { ensureSchema, parseGrade } from "@/lib/schema"
import { isUnitPassed } from "@/lib/practice-progress-types"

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

    const [userRes, userProgressRes, lbProgressRes, lbSummaryRes, practiceUnitsRes, recentSessionsRes, liveRes] = await Promise.all([
      pool.query(
        `SELECT id, name, email, image, grade,
                TO_CHAR(active_until, 'YYYY-MM-DD') AS active_until, created_at
         FROM users WHERE id = $1`,
        [student.id]
      ),
      pool.query(
        `SELECT LOWER(subject_name) AS subject_name,
                level_number::int AS level_number,
                COALESCE(stars_earned, 0)::int AS stars_earned,
                COALESCE(is_completed, false) AS is_completed,
                COALESCE(best_score, 0)::int AS best_score,
                last_attempted_at
         FROM public.user_progress
         WHERE user_id = $1
         ORDER BY LOWER(subject_name), level_number`,
        [student.id]
      ).catch(() => ({ rows: [] as any[] })),
      pool.query(
        `SELECT LOWER(s.name) AS subject_name,
                l.level_number::int AS level_number,
                COALESCE(MAX(lb.stars_earned), 0)::int AS stars_earned,
                BOOL_OR(
                  NOT COALESCE(lb.timed_out, false)
                  AND COALESCE(lb.total_questions, 0) > 0
                  AND COALESCE(lb.questions_completed, 0) >= lb.total_questions
                  AND COALESCE(lb.stars_earned, 0) > 0
                ) AS legacy_completed,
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
        `SELECT COUNT(*)::int AS games_played,
                COALESCE(MAX(total_points), 0)::int AS best_points,
                COALESCE(SUM(total_points), 0)::int AS total_points
         FROM leaderboard
         WHERE user_id = $1`,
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
         WHERE ps.student_id = $1 AND pu.unit_no <= 16
         GROUP BY ps.id, pu.unit_no, pu.unit_name
         ORDER BY ps.started_at DESC
         LIMIT 10`,
        [student.id]
      ),
      pool.query(
        `SELECT s.id, s.pin, s.title, s.ended_at, s.gift_type, s.gift_payload,
                lp.score, lp.correct_count, lp.final_rank, lp.gift_collected_at,
                (SELECT COUNT(*)::int FROM live_players x WHERE x.session_id = s.id AND NOT x.removed) AS players
           FROM live_players lp
           JOIN live_sessions s ON s.id = lp.session_id
          WHERE lp.user_id = $1 AND NOT lp.removed AND s.status = 'ended'
          ORDER BY s.ended_at DESC
          LIMIT 20`,
        [student.id]
      ).catch(() => ({ rows: [] as any[] })),
    ])

    if (userRes.rows.length === 0) {
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }

    const leaderboardSummary = lbSummaryRes.rows[0] || {
      games_played: 0,
      best_points: 0,
      total_points: 0,
    }

    const units = practiceUnitsRes.rows.map((r) => ({
      ...r,
      accuracy_pct: r.attempts > 0 ? Math.round((100 * r.correct_attempts) / r.attempts) : 0,
      completion_pct: r.total_questions > 0 ? Math.round((100 * r.mastered) / r.total_questions) : 0,
    }))

    // Keep headline practice KPIs aligned with the History & Geography units shown on /profile (units 1-16)
    const visibleSummaryUnits = units.filter((u) => Number(u.unit_no) <= 16)
    const totalAttempts = visibleSummaryUnits.reduce((s, u) => s + u.attempts, 0)
    const correctAttempts = visibleSummaryUnits.reduce((s, u) => s + u.correct_attempts, 0)
    const totalSessions = visibleSummaryUnits.reduce((s, u) => s + u.sessions_completed, 0)
    const masteredQuestions = visibleSummaryUnits.reduce((s, u) => s + u.mastered, 0)
    const toReview = visibleSummaryUnits.reduce((s, u) => s + u.to_review, 0)
    const unitsMastered = visibleSummaryUnits.filter((u) => isUnitPassed(u.completion_pct, u.total_questions)).length

    // Merge user_progress (authoritative completion & stars) with legacy leaderboard rows
    const mergedProgressMap = new Map<
      string,
      {
        subject_name: string
        level_number: number
        stars_earned: number
        is_completed: boolean
        best_score: number
        last_attempted_at: string | null
      }
    >()

    for (const row of lbProgressRes.rows) {
      const key = `${row.subject_name}:${row.level_number}`
      mergedProgressMap.set(key, {
        subject_name: row.subject_name,
        level_number: Number(row.level_number),
        stars_earned: Number(row.stars_earned) || 0,
        is_completed: Boolean(row.legacy_completed),
        best_score: Number(row.best_score) || 0,
        last_attempted_at: row.last_attempted_at ?? null,
      })
    }

    for (const row of userProgressRes.rows) {
      const key = `${row.subject_name}:${row.level_number}`
      const existing = mergedProgressMap.get(key)
      mergedProgressMap.set(key, {
        subject_name: row.subject_name,
        level_number: Number(row.level_number),
        stars_earned: Math.max(Number(row.stars_earned) || 0, existing?.stars_earned || 0),
        // Authoritative completion from user_progress so Profile, Adventure Map, and Game Mode always match
        is_completed: Boolean(row.is_completed),
        best_score: Math.max(existing?.best_score || 0, Number(row.best_score) || 0),
        last_attempted_at: row.last_attempted_at || existing?.last_attempted_at || null,
      })
    }

    const effectiveGameProgress = Array.from(mergedProgressMap.values()).sort((a, b) =>
      a.subject_name === b.subject_name
        ? a.level_number - b.level_number
        : a.subject_name.localeCompare(b.subject_name)
    )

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
      live: {
        sessions: liveRes.rows.map((r: any) => ({
          id: Number(r.id),
          pin: r.pin,
          title: r.title,
          ended_at: r.ended_at,
          score: Number(r.score) || 0,
          correct_count: Number(r.correct_count) || 0,
          final_rank: r.final_rank != null ? Number(r.final_rank) : null,
          players: Number(r.players) || 0,
          gift_type: r.gift_type || "none",
          gift_title: r.gift_payload?.title ?? null,
          gift_message: r.gift_payload?.message ?? null,
          gift_collected: !!r.gift_collected_at,
        })),
      },
    })
  } catch (error) {
    console.error("[user/me GET] Error:", error)
    return NextResponse.json({ error: "Failed to load profile" }, { status: 500 })
  }
}

/**
 * PATCH /api/user/me — Update the signed-in student's display name and/or grade.
 * Body: { name?: string, grade?: "4" | "5" | "6" | "Parent" | "Teacher" | "Student" }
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
        return NextResponse.json(
          { error: "Please select Grade 4, 5, 6, Parent, Teacher or Student" },
          { status: 400 }
        )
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
