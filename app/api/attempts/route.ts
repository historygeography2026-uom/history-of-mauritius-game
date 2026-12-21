import { pool } from "@/lib/db"
import { NextResponse } from "next/server"
import { getActiveStudent } from "@/lib/session-user"

export async function GET(request: Request) {
  // Require an active (enabled) authenticated student
  const student = await getActiveStudent()
  if (!student) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { searchParams } = new URL(request.url)
  // Always use the authenticated user's ID — ignore client-provided user_id
  const userId = String(student.id)
  const subject = searchParams.get("subject")
  const limitParam = searchParams.get("limit")
  const limit = Math.min(Math.max(1, Number.parseInt(limitParam || "50", 10) || 50), 200)

  try {
    const conditions: string[] = []
    const params: any[] = []

    // Always filter by authenticated user
    params.push(userId)
    conditions.push(`lb.user_id = $${params.length}`)

    // Filter by subject
    if (subject && subject !== "all") {
      params.push(subject)
      conditions.push(`LOWER(s.name) = LOWER($${params.length})`)
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : ""

    const upConditions: string[] = ["user_id = $1"]
    const upParams: any[] = [student.id]
    if (subject && subject !== "all") {
      upParams.push(subject)
      upConditions.push(`LOWER(subject_name) = LOWER($${upParams.length})`)
    }

    const [result, overallRes, perLevelRes, progressRes] = await Promise.all([
      pool.query(
        `SELECT 
           lb.id, lb.player_name, lb.total_points, lb.stars_earned, lb.created_at,
           lb.user_id, lb.questions_completed, lb.total_questions, lb.timed_out,
           LOWER(s.name) as subject_name,
           l.level_number
         FROM leaderboard lb
         JOIN subjects s ON lb.subject_id = s.id
         JOIN levels l ON lb.level_id = l.id
         ${whereClause}
         ORDER BY lb.created_at DESC
         LIMIT $${params.length + 1}`,
        [...params, limit]
      ),
      pool.query(
        `SELECT
           COUNT(*)::int AS total_attempts,
           COALESCE(MAX(lb.total_points), 0)::int AS best_score,
           COALESCE(ROUND(AVG(lb.total_points)), 0)::int AS avg_score,
           COUNT(*) FILTER (WHERE NOT COALESCE(lb.timed_out, false))::int AS completed_without_timeout
         FROM leaderboard lb
         JOIN subjects s ON lb.subject_id = s.id
         JOIN levels l ON lb.level_id = l.id
         ${whereClause}`,
        params
      ),
      pool.query(
        `SELECT
           LOWER(s.name) AS subject_name,
           l.level_number::int AS level_number,
           COUNT(*)::int AS attempts,
           COALESCE(MAX(lb.total_points), 0)::int AS best_score,
           COALESCE(MAX(lb.stars_earned), 0)::int AS best_stars
         FROM leaderboard lb
         JOIN subjects s ON lb.subject_id = s.id
         JOIN levels l ON lb.level_id = l.id
         ${whereClause}
         GROUP BY LOWER(s.name), l.level_number`,
        params
      ),
      pool.query(
        `SELECT LOWER(subject_name) AS subject_name,
                level_number::int AS level_number,
                COALESCE(stars_earned, 0)::int AS stars_earned
         FROM public.user_progress
         WHERE ${upConditions.join(" AND ")}`,
        upParams
      ).catch(() => ({ rows: [] as any[] })),
    ])

    const attempts = result.rows.map((r) => ({
      id: r.id,
      player_name: r.player_name,
      user_id: r.user_id,
      subject: r.subject_name,
      level: r.level_number,
      total_points: r.total_points,
      stars_earned: r.stars_earned,
      questions_completed: r.questions_completed || 0,
      total_questions: r.total_questions || 0,
      timed_out: r.timed_out || false,
      created_at: r.created_at,
    }))

    // Per-subject-level stats across ALL attempts (not capped by LIMIT) merged with user_progress stars
    const subjectStats: Record<string, { attempts: number; bestScore: number; bestStars: number }> = {}
    for (const r of perLevelRes.rows) {
      const key = `${r.subject_name}-L${r.level_number}`
      subjectStats[key] = {
        attempts: Number(r.attempts) || 0,
        bestScore: Number(r.best_score) || 0,
        bestStars: Number(r.best_stars) || 0,
      }
    }
    for (const up of progressRes.rows) {
      const key = `${up.subject_name}-L${up.level_number}`
      const existing = subjectStats[key]
      const upStars = Number(up.stars_earned) || 0
      if (existing) {
        existing.bestStars = Math.max(existing.bestStars, upStars)
      } else if (upStars > 0) {
        subjectStats[key] = { attempts: 0, bestScore: 0, bestStars: upStars }
      }
    }

    const overall = overallRes.rows[0] || {
      total_attempts: 0,
      best_score: 0,
      avg_score: 0,
      completed_without_timeout: 0,
    }

    // Total Stars = sum of best stars per (subject, level), matching Profile, Adventure Map, and Game Mode
    const totalStarsEarned = Object.values(subjectStats).reduce((sum, s) => sum + s.bestStars, 0)

    return NextResponse.json({
      attempts,
      summary: {
        totalAttempts: Number(overall.total_attempts) || 0,
        bestScore: Number(overall.best_score) || 0,
        totalStarsEarned,
        avgScore: Number(overall.avg_score) || 0,
        completedWithoutTimeout: Number(overall.completed_without_timeout) || 0,
        subjectStats,
      },
    })
  } catch (error: any) {
    console.error("Error fetching attempt history:", error)
    return NextResponse.json({ error: "Something went wrong" }, { status: 500 })
  }
}
