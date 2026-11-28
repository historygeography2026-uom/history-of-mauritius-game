import { pool } from "@/lib/db"
import { NextResponse } from "next/server"
import { getActiveStudent } from "@/lib/session-user"

interface UnitProgress {
  unit_id: number
  unit_no: number
  unit_name: string
  total_questions: number
  attempted: number
  mastered: number
  to_review: number
  attempts: number
  correct_attempts: number
  accuracy_pct: number
  completion_pct: number
  sessions_completed: number
  last_practiced: string | null
}

/**
 * Student API — practice progress per unit for the logged-in student.
 *  mastered  = questions whose latest attempt was correct
 *  to_review = questions whose latest attempt was wrong (served first next session)
 *  completion_pct = mastered / total active questions
 *
 * GET [?scope=g4|g56|all]
 */
export async function GET(request: Request) {
  const student = await getActiveStudent()
  if (!student) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const scope = new URL(request.url).searchParams.get("scope") || "all"
  const scopeClause =
    scope === "g4" ? "AND pu.unit_no BETWEEN 11 AND 24" : scope === "g56" ? "AND pu.unit_no BETWEEN 1 AND 10" : ""

  try {
    const result = await pool.query(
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
       WHERE pu.is_active = true ${scopeClause}
       GROUP BY pu.id
       ORDER BY pu.unit_no`,
      [student.id]
    )

    const units: UnitProgress[] = result.rows.map((r) => ({
      ...r,
      accuracy_pct: r.attempts > 0 ? Math.round((100 * r.correct_attempts) / r.attempts) : 0,
      completion_pct: r.total_questions > 0 ? Math.round((100 * r.mastered) / r.total_questions) : 0,
    }))

    return NextResponse.json({ units })
  } catch (error) {
    console.error("[practice/progress] Error:", error)
    return NextResponse.json({ error: "Failed to load progress" }, { status: 500 })
  }
}
