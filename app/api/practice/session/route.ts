import { pool } from "@/lib/db"
import { NextResponse } from "next/server"
import { getActiveStudent } from "@/lib/session-user"

const QUESTIONS_PER_SESSION = 20

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/**
 * Student API — Start a new practice session.
 * Requires a logged-in, active student (Nov 2026 requirement).
 *
 * Adaptive selection: questions the student got wrong on their latest attempt
 * come first ("review"), then never-attempted questions, then the rest.
 *
 * POST { unit_id }
 */
export async function POST(request: Request) {
  const student = await getActiveStudent()
  if (!student) {
    return NextResponse.json({ error: "Please log in to use Practice Mode." }, { status: 401 })
  }
  const studentId = student.id

  try {
    const { unit_id } = await request.json()

    if (!unit_id) {
      return NextResponse.json({ error: "unit_id is required" }, { status: 400 })
    }

    // Verify unit and load unit questions + student's latest result in parallel (saves 1 sequential round-trip)
    const [unitResult, questionsResult] = await Promise.all([
      pool.query(
        "SELECT id, unit_no, unit_name FROM practice_units WHERE id = $1 AND is_active = true",
        [unit_id]
      ),
      pool.query(
        `SELECT pq.id, pq.question_type, pq.question_text, pq.instruction, pq.image_url, pq.answer_data,
                last.is_correct AS last_correct
         FROM practice_questions pq
         LEFT JOIN LATERAL (
           SELECT pa.is_correct FROM practice_attempts pa
           WHERE pa.student_id = $2 AND pa.question_id = pq.id
           ORDER BY pa.attempted_at DESC
           LIMIT 1
         ) last ON true
         WHERE pq.unit_id = $1 AND pq.is_active = true`,
        [unit_id, studentId]
      ),
    ])

    if (unitResult.rows.length === 0) {
      return NextResponse.json({ error: "Unit not found or inactive" }, { status: 404 })
    }

    if (questionsResult.rows.length === 0) {
      return NextResponse.json(
        { error: "No questions available for this unit yet. Check back later!" },
        { status: 404 }
      )
    }

    const rows = questionsResult.rows
    const review = shuffle(rows.filter((q) => q.last_correct === false))
    const unseen = shuffle(rows.filter((q) => q.last_correct === null || q.last_correct === undefined))
    const mastered = shuffle(rows.filter((q) => q.last_correct === true))

    const reviewSelected = review.slice(0, QUESTIONS_PER_SESSION)
    const reviewIds = new Set(reviewSelected.map((q) => q.id))
    // Review questions first, then backfill with normal questions (unseen preferred), shuffled
    const backfill = shuffle([...unseen, ...mastered].slice(0, QUESTIONS_PER_SESSION - reviewSelected.length))
    const selectedQuestions = [...reviewSelected, ...backfill]
    const questionIds = selectedQuestions.map((q) => q.id)

    // Create session (studentId can be null for guests)
    const sessionResult = await pool.query(
      `INSERT INTO practice_sessions (student_id, unit_id, questions_served)
       VALUES ($1, $2, $3)
       RETURNING id, started_at`,
      [studentId, unit_id, questionIds]
    )

    const practiceSession = sessionResult.rows[0]

    // Strip correct answers from questions before sending to client
    const clientQuestions = selectedQuestions.map((q) => {
      const sanitized: any = {
        id: q.id,
        question_type: q.question_type,
        question_text: q.question_text,
        instruction: q.instruction,
        image_url: q.image_url,
        is_review: reviewIds.has(q.id),
      }

      // Send options/items without revealing correct answers
      const answerData = typeof q.answer_data === "string" ? JSON.parse(q.answer_data) : q.answer_data

      if (q.question_type === "mcq" && answerData?.options) {
        // Shuffle MCQ options, send text only (no is_correct)
        const opts = [...answerData.options]
        for (let i = opts.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1))
          ;[opts[i], opts[j]] = [opts[j], opts[i]]
        }
        sanitized.options = opts.map((o: any) => (typeof o === "string" ? o : o.text))
      } else if (q.question_type === "matching" && answerData?.pairs) {
        // Send left items in order, right items shuffled
        const lefts = answerData.pairs.map((p: any) => p.left)
        const rights = [...answerData.pairs.map((p: any) => p.right)]
        for (let i = rights.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1))
          ;[rights[i], rights[j]] = [rights[j], rights[i]]
        }
        sanitized.left_items = lefts
        sanitized.right_items = rights
      } else if (q.question_type === "reorder" && answerData?.items) {
        // Send items in shuffled order
        const items = [...answerData.items.map((i: any) => i.text)]
        for (let i = items.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1))
          ;[items[i], items[j]] = [items[j], items[i]]
        }
        sanitized.items = items
      }

      return sanitized
    })

    return NextResponse.json({
      session_id: practiceSession.id,
      started_at: practiceSession.started_at,
      unit: unitResult.rows[0],
      total_questions: clientQuestions.length,
      review_count: reviewSelected.length,
      questions: clientQuestions,
    })
  } catch (error: any) {
    console.error("[practice/session] Error starting session:", error)
    return NextResponse.json({ error: "Failed to start practice session" }, { status: 500 })
  }
}

/**
 * Student API — Retrieve an existing session by ID.
 * GET ?id=123
 */
export async function GET(request: Request) {
  const student = await getActiveStudent()
  if (!student) {
    return NextResponse.json({ error: "Please log in to use Practice Mode." }, { status: 401 })
  }

  const { searchParams } = new URL(request.url)
  const sessionId = searchParams.get("id")

  if (!sessionId) {
    return NextResponse.json({ error: "Session ID is required" }, { status: 400 })
  }

  try {
    const sessionRes = await pool.query(
      `SELECT ps.id, ps.unit_id, ps.questions_served, ps.started_at, pu.unit_no, pu.unit_name
       FROM practice_sessions ps
       JOIN practice_units pu ON ps.unit_id = pu.id
       WHERE ps.id = $1 AND ps.student_id = $2 AND ps.ended_at IS NULL`,
      [sessionId, student.id]
    )

    if (sessionRes.rows.length === 0) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 })
    }

    const sessionRow = sessionRes.rows[0]
    const questionIds: number[] = sessionRow.questions_served || []

    if (questionIds.length === 0) {
      return NextResponse.json({
        session_id: sessionRow.id,
        started_at: sessionRow.started_at,
        unit: { id: sessionRow.unit_id, unit_no: sessionRow.unit_no, unit_name: sessionRow.unit_name },
        total_questions: 0,
        review_count: 0,
        questions: [],
      })
    }

    const questionsRes = await pool.query(
      `SELECT pq.id, pq.question_type, pq.question_text, pq.instruction, pq.image_url, pq.answer_data,
              last.is_correct AS last_correct
       FROM practice_questions pq
       LEFT JOIN LATERAL (
         SELECT pa.is_correct FROM practice_attempts pa
         WHERE pa.student_id = $2
           AND pa.question_id = pq.id
           AND pa.session_id <> $3
           AND pa.attempted_at < $4
         ORDER BY pa.attempted_at DESC
         LIMIT 1
       ) last ON true
       WHERE pq.id = ANY($1::bigint[])`,
      [questionIds, student.id, sessionRow.id, sessionRow.started_at]
    )

    // Preserve the served questions order
    const clientQuestions = questionIds
      .map((id) => {
        const q = questionsRes.rows.find((row) => Number(row.id) === Number(id))
        if (!q) return null
        const sanitized: any = {
          id: q.id,
          question_type: q.question_type,
          question_text: q.question_text,
          instruction: q.instruction,
          image_url: q.image_url,
          is_review: q.last_correct === false,
        }

        const answerData = typeof q.answer_data === "string" ? JSON.parse(q.answer_data) : q.answer_data

        if (q.question_type === "mcq" && answerData?.options) {
          sanitized.options = answerData.options.map((o: any) => (typeof o === "string" ? o : o.text))
        } else if (q.question_type === "matching" && answerData?.pairs) {
          sanitized.left_items = answerData.pairs.map((p: any) => p.left)
          sanitized.right_items = answerData.pairs.map((p: any) => p.right)
        } else if (q.question_type === "reorder" && answerData?.items) {
          sanitized.items = answerData.items.map((i: any) => i.text)
        }

        return sanitized
      })
      .filter(Boolean)

    return NextResponse.json({
      session_id: sessionRow.id,
      started_at: sessionRow.started_at,
      unit: { id: sessionRow.unit_id, unit_no: sessionRow.unit_no, unit_name: sessionRow.unit_name },
      total_questions: clientQuestions.length,
      review_count: clientQuestions.filter((q: any) => q.is_review).length,
      questions: clientQuestions,
    })
  } catch (error: any) {
    console.error("[practice/session] Error retrieving session:", error)
    return NextResponse.json({ error: "Failed to retrieve session" }, { status: 500 })
  }
}
