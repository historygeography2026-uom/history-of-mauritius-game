import { pool } from "@/lib/db"
import { NextResponse } from "next/server"
import { getActiveStudent } from "@/lib/session-user"
import { buildPracticeReviewItem } from "@/lib/practice-answer-checker"

async function buildSessionReview(sessionId: number, studentId: number) {
  const sessionRes = await pool.query(
    `SELECT questions_served FROM practice_sessions WHERE id = $1 AND student_id = $2`,
    [sessionId, studentId]
  )
  const questionIds: number[] = sessionRes.rows[0]?.questions_served || []
  if (questionIds.length === 0) return []

  const [questionsRes, attemptsRes] = await Promise.all([
    pool.query(
      `SELECT id, question_type, question_text, image_url, answer_data
       FROM practice_questions
       WHERE id = ANY($1::bigint[])`,
      [questionIds]
    ),
    pool.query(
      `SELECT DISTINCT ON (question_id) question_id, student_answer, is_correct
       FROM practice_attempts
       WHERE session_id = $1 AND student_id = $2
       ORDER BY question_id, attempted_at DESC`,
      [sessionId, studentId]
    ),
  ])

  const qMap = new Map<number, any>()
  for (const row of questionsRes.rows) {
    qMap.set(Number(row.id), row)
  }
  const attemptMap = new Map<number, { student_answer: unknown; is_correct: boolean }>()
  for (const row of attemptsRes.rows) {
    attemptMap.set(Number(row.question_id), {
      student_answer: row.student_answer,
      is_correct: Boolean(row.is_correct),
    })
  }

  return questionIds
    .map((qid, idx) => {
      const q = qMap.get(Number(qid))
      if (!q) return null
      return buildPracticeReviewItem({
        questionNumber: idx + 1,
        questionType: q.question_type,
        questionText: q.question_text,
        imageUrl: q.image_url,
        answerData: q.answer_data,
        attempt: attemptMap.get(Number(qid)) ?? null,
      })
    })
    .filter(Boolean)
}

/**
 * Student API — End a practice session.
 * Requires a logged-in, active student.
 *
 * POST { session_id, exit_reason }
 *
 * exit_reason: "completed" | "exited" | "abandoned"
 * When exit_reason is "completed", returns `review` with all questions & correct answers.
 */
export async function POST(request: Request) {
  const student = await getActiveStudent()
  if (!student) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const { session_id, exit_reason } = await request.json()

    if (!session_id) {
      return NextResponse.json({ error: "session_id is required" }, { status: 400 })
    }

    const validReasons = ["completed", "exited", "abandoned"]
    const reason = exit_reason || "abandoned"
    if (!validReasons.includes(reason)) {
      return NextResponse.json(
        { error: `exit_reason must be one of: ${validReasons.join(", ")}` },
        { status: 400 }
      )
    }

    // Update the session if it belongs to this student and is not already ended
    const result = await pool.query(
      `UPDATE practice_sessions
       SET ended_at = NOW(), exit_reason = $1
       WHERE id = $2 AND student_id = $3 AND ended_at IS NULL
       RETURNING id, ended_at, exit_reason`,
      [reason, session_id, student.id]
    )

    if (result.rows.length === 0) {
      // Check if session exists for this student and is already ended
      const existsResult = await pool.query(
        "SELECT id, ended_at FROM practice_sessions WHERE id = $1 AND student_id = $2",
        [session_id, student.id]
      )

      if (existsResult.rows.length === 0) {
        return NextResponse.json({ error: "Session not found" }, { status: 404 })
      }

      if (existsResult.rows[0].ended_at) {
        const review = reason === "completed" ? await buildSessionReview(Number(session_id), student.id) : undefined
        return NextResponse.json({
          success: true,
          already_ended: true,
          session_id: existsResult.rows[0].id,
          ...(review !== undefined ? { review } : {}),
        })
      }

      return NextResponse.json({ error: "Could not end session" }, { status: 500 })
    }

    const review = reason === "completed" ? await buildSessionReview(Number(session_id), student.id) : undefined

    return NextResponse.json({
      success: true,
      session_id: result.rows[0].id,
      ended_at: result.rows[0].ended_at,
      exit_reason: result.rows[0].exit_reason,
      ...(review !== undefined ? { review } : {}),
    })
  } catch (error: any) {
    console.error("[practice/session/end] Error:", error)
    return NextResponse.json({ error: "Failed to end session" }, { status: 500 })
  }
}
