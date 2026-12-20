import { pool } from "@/lib/db"
import { NextResponse } from "next/server"
import { getActiveStudent } from "@/lib/session-user"
import { checkAnswer } from "@/lib/practice-answer-checker"
import type { QuestionType } from "@/lib/practice-answer-checker"

/**
 * Student API — Submit a single practice answer.
 * Requires a logged-in, active student.
 *
 * POST { session_id, question_id, student_answer }
 */
export async function POST(request: Request) {
  const student = await getActiveStudent()
  if (!student) {
    return NextResponse.json({ error: "Please log in to use Practice Mode." }, { status: 401 })
  }
  const studentId = student.id

  try {
    const { session_id, question_id, student_answer } = await request.json()

    if (!session_id || !question_id) {
      return NextResponse.json(
        { error: "session_id and question_id are required" },
        { status: 400 }
      )
    }

    const validGuestToken = null

    // Validate session + load question in a single DB round-trip (saves 1 query per answer)
    const lookupResult = await pool.query(
      `SELECT ps.id AS session_id, ps.unit_id, ps.ended_at,
              pq.id AS question_id, pq.question_type, pq.answer_data
       FROM practice_sessions ps
       LEFT JOIN practice_questions pq ON pq.id = $3
       WHERE ps.id = $1 AND ps.student_id = $2`,
      [session_id, studentId, question_id]
    )

    if (lookupResult.rows.length === 0) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 })
    }

    const row = lookupResult.rows[0]
    if (row.ended_at) {
      return NextResponse.json({ error: "Session has already ended" }, { status: 400 })
    }

    if (!row.question_id) {
      return NextResponse.json({ error: "Question not found" }, { status: 404 })
    }

    const unitId = row.unit_id
    const question = {
      id: row.question_id,
      question_type: row.question_type,
      answer_data: row.answer_data,
    }
    const answerData =
      typeof question.answer_data === "string"
        ? JSON.parse(question.answer_data)
        : question.answer_data

    // Evaluate the answer
    const result = checkAnswer(
      question.question_type as QuestionType,
      answerData,
      student_answer
    )

    // Log the attempt (student_id nullable for guests, guest_token for anonymous tracking)
    await pool.query(
      `INSERT INTO practice_attempts
         (session_id, student_id, unit_id, question_id, student_answer, is_correct, guest_token)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        session_id,
        studentId,
        unitId,
        question_id,
        student_answer !== undefined ? JSON.stringify(student_answer) : null,
        result.is_correct,
        validGuestToken,
      ]
    )

    return NextResponse.json({
      is_correct: result.is_correct,
      correct_answer: result.correct_answer,
      ...(Array.isArray(result.accepted_answers) && result.accepted_answers.length > 1
        ? { accepted_answers: result.accepted_answers }
        : {}),
    })
  } catch (error: any) {
    console.error("[practice/answer] Error:", error)
    return NextResponse.json({ error: "Failed to submit answer" }, { status: 500 })
  }
}
