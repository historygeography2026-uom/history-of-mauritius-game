import { pool } from "@/lib/db"
import { NextRequest, NextResponse } from "next/server"
import { verifyAdminToken } from "@/lib/admin-auth"
import { splitFillAnswers } from "@/lib/fill-answers"

const VALID_TYPES = ["mcq", "matching", "fill", "reorder", "truefalse"]
const VALID_SUBJECTS = ["history", "geography", "combined"]

async function requireAdmin(request: Request): Promise<NextResponse | null> {
  return verifyAdminToken(request)
}

// GET all questions with optional pagination, filtering, search, and batched type-specific details
export async function GET(request: NextRequest) {
  const authError = await requireAdmin(request)
  if (authError) return authError

  try {
    const { searchParams } = new URL(request.url)
    const subject = searchParams.get("subject")
    const level = searchParams.get("level")
    const type = searchParams.get("type")
    const search = searchParams.get("search")

    const pageParam = searchParams.get("page")
    const limitParam = searchParams.get("limit")
    const isPaginated = pageParam !== null || limitParam !== null || searchParams.get("paginate") === "true"

    const page = Math.max(1, parseInt(pageParam || "1", 10) || 1)
    const limit = Math.max(1, Math.min(100, parseInt(limitParam || "20", 10) || 20))

    let whereClause = "WHERE 1=1"
    const params: any[] = []

    if (subject && subject !== "all") {
      whereClause += ` AND LOWER(s.name) = LOWER($${params.length + 1})`
      params.push(subject)
    }

    if (level && level !== "all") {
      whereClause += ` AND l.level_number = $${params.length + 1}`
      params.push(Number(level))
    }

    if (type && type !== "all") {
      whereClause += ` AND qt.name = $${params.length + 1}`
      params.push(type)
    }

    if (search && search.trim().length > 0) {
      const trimmed = search.trim()
      const startsWithHash = trimmed.startsWith("#")
      const idCandidate = trimmed.replace(/^#/, "")
      if (startsWithHash && /^\d+$/.test(idCandidate)) {
        whereClause += ` AND q.id = $${params.length + 1}::bigint`
        params.push(idCandidate)
      } else if (/^\d+$/.test(idCandidate)) {
        const textParamIdx = params.length + 1
        const idParamIdx = params.length + 2
        whereClause += ` AND (q.question_text ILIKE $${textParamIdx} OR q.id = $${idParamIdx}::bigint)`
        params.push(`%${trimmed}%`, idCandidate)
      } else {
        whereClause += ` AND q.question_text ILIKE $${params.length + 1}`
        params.push(`%${trimmed}%`)
      }
    }

    let questionsQuery = `
      SELECT 
        q.id, q.question_text, q.instruction, q.image_url, q.timer_seconds, 
        q.created_at, q.updated_at,
        s.name as subject, l.level_number as level, qt.name as question_type
      FROM questions q
      JOIN subjects s ON q.subject_id = s.id
      JOIN levels l ON q.level_id = l.id
      JOIN question_types qt ON q.question_type_id = qt.id
      ${whereClause}
      ORDER BY q.created_at DESC
    `

    let countPromise: Promise<any> | null = null
    let breakdownPromise: Promise<any> | null = null

    if (isPaginated) {
      const countSql = `
        SELECT COUNT(*)::int AS total
        FROM questions q
        JOIN subjects s ON q.subject_id = s.id
        JOIN levels l ON q.level_id = l.id
        JOIN question_types qt ON q.question_type_id = qt.id
        ${whereClause}
      `
      countPromise = pool.query(countSql, [...params])

      // Breakdown of question counts across subjects and levels for admin statistics badges
      const breakdownSql = `
        SELECT LOWER(s.name) as subject, l.level_number as level, COUNT(*)::int as count
        FROM questions q
        JOIN subjects s ON q.subject_id = s.id
        JOIN levels l ON q.level_id = l.id
        GROUP BY s.name, l.level_number
        ORDER BY s.name, l.level_number
      `
      breakdownPromise = pool.query(breakdownSql)

      const offset = (page - 1) * limit
      const limitIndex = params.length + 1
      const offsetIndex = params.length + 2
      questionsQuery += ` LIMIT $${limitIndex} OFFSET $${offsetIndex}`
      params.push(limit, offset)
    }

    const [questionsRes, countRes, breakdownRes] = await Promise.all([
      pool.query(questionsQuery, params),
      countPromise,
      breakdownPromise,
    ])

    const rows = questionsRes.rows
    const questionIds = rows.map((r: any) => parseInt(r.id, 10)).filter((id: number) => !isNaN(id))

    // Batch enrich child tables in parallel (eliminates N+1 queries!)
    const mcqMap = new Map<number, any[]>()
    const matchMap = new Map<number, any[]>()
    const fillMap = new Map<number, any[]>()
    const reorderMap = new Map<number, any[]>()
    const tfMap = new Map<number, any[]>()

    if (questionIds.length > 0) {
      const placeholders = questionIds.map((_, i) => `$${i + 1}`).join(", ")

      const [mcqRes, matchRes, fillRes, reorderRes, tfRes] = await Promise.all([
        pool.query(`SELECT question_id, option_text, is_correct, option_order FROM mcq_options WHERE question_id IN (${placeholders}) ORDER BY option_order`, questionIds),
        pool.query(`SELECT question_id, left_item, right_item, pair_order FROM matching_pairs WHERE question_id IN (${placeholders}) ORDER BY pair_order`, questionIds),
        pool.query(`SELECT question_id, answer_text FROM fill_answers WHERE question_id IN (${placeholders}) ORDER BY id`, questionIds),
        pool.query(`SELECT question_id, item_text, item_order FROM reorder_items WHERE question_id IN (${placeholders}) ORDER BY item_order`, questionIds),
        pool.query(`SELECT question_id, correct_answer FROM truefalse_answers WHERE question_id IN (${placeholders})`, questionIds),
      ])

      mcqRes.rows.forEach(r => {
        const qId = Number(r.question_id)
        const list = mcqMap.get(qId) || []
        list.push(r)
        mcqMap.set(qId, list)
      })

      matchRes.rows.forEach(r => {
        const qId = Number(r.question_id)
        const list = matchMap.get(qId) || []
        list.push(r)
        matchMap.set(qId, list)
      })

      fillRes.rows.forEach(r => {
        const qId = Number(r.question_id)
        const list = fillMap.get(qId) || []
        list.push(r)
        fillMap.set(qId, list)
      })

      reorderRes.rows.forEach(r => {
        const qId = Number(r.question_id)
        const list = reorderMap.get(qId) || []
        list.push(r)
        reorderMap.set(qId, list)
      })

      tfRes.rows.forEach(r => {
        const qId = Number(r.question_id)
        const list = tfMap.get(qId) || []
        list.push(r)
        tfMap.set(qId, list)
      })
    }

    const enrichedQuestions = rows.map((q: any) => {
      const qId = Number(q.id)
      let details: any = {}
      if (q.question_type === "mcq") {
        details.mcq_options = mcqMap.get(qId) || []
      } else if (q.question_type === "matching") {
        details.matching_pairs = matchMap.get(qId) || []
      } else if (q.question_type === "fill") {
        details.fill_answers = fillMap.get(qId) || []
      } else if (q.question_type === "reorder") {
        details.reorder_items = reorderMap.get(qId) || []
      } else if (q.question_type === "truefalse") {
        details.truefalse_answers = tfMap.get(qId) || []
      }
      return { ...q, ...details }
    })

    if (isPaginated) {
      const total = countRes ? countRes.rows[0].total : enrichedQuestions.length
      const totalPages = Math.ceil(total / limit) || 1

      return NextResponse.json({
        questions: enrichedQuestions,
        pagination: {
          page,
          limit,
          total,
          totalPages,
        },
        breakdown: breakdownRes ? breakdownRes.rows.map((r: any) => ({
          subject: r.subject,
          level: parseInt(r.level, 10),
          count: parseInt(r.count, 10),
        })) : [],
      })
    }

    return NextResponse.json(enrichedQuestions)
  } catch (error: any) {
    console.error("Error fetching questions:", error)
    return NextResponse.json({ error: "Failed to fetch questions", details: error?.message }, { status: 500 })
  }
}

// POST - Create new question
export async function POST(request: NextRequest) {
  const authError = await requireAdmin(request)
  if (authError) return authError

  try {
    const body = await request.json()
    const { subject, level, type, question_text, instruction, image_url, timer_seconds, answer_data } = body
    const cleanSubj = String(subject || "history").toLowerCase().trim()
    const cleanType = String(type || "mcq").toLowerCase().trim()
    const levelNum = Number(level) || 1

    // Validate required fields
    if (!question_text || typeof question_text !== "string" || question_text.trim().length === 0) {
      return NextResponse.json({ error: "question_text is required" }, { status: 400 })
    }
    if (!VALID_TYPES.includes(cleanType)) {
      return NextResponse.json({ error: `Invalid type. Must be one of: ${VALID_TYPES.join(", ")}` }, { status: 400 })
    }
    if (!VALID_SUBJECTS.includes(cleanSubj)) {
      return NextResponse.json({ error: `Invalid subject. Must be one of: ${VALID_SUBJECTS.join(", ")}` }, { status: 400 })
    }
    if (!Number.isInteger(levelNum) || levelNum < 1 || levelNum > 3) {
      return NextResponse.json({ error: "Level must be 1, 2, or 3" }, { status: 400 })
    }

    // Validate answer_data per question type
    if (cleanType === "mcq") {
      if (!answer_data?.options || !Array.isArray(answer_data.options) || answer_data.options.length < 2) {
        return NextResponse.json({ error: "MCQ questions require at least 2 options" }, { status: 400 })
      }
      const hasCorrect = answer_data.options.some((o: any) => o.is_correct)
      if (!hasCorrect) {
        return NextResponse.json({ error: "MCQ questions require at least one correct option" }, { status: 400 })
      }
      const hasEmpty = answer_data.options.some((o: any) => !o.text || typeof o.text !== "string" || o.text.trim().length === 0)
      if (hasEmpty) {
        return NextResponse.json({ error: "MCQ option text cannot be empty" }, { status: 400 })
      }
    } else if (cleanType === "fill") {
      const cleanedFill = splitFillAnswers(answer_data?.answers)
      if (cleanedFill.length === 0) {
        return NextResponse.json({ error: "Fill questions require at least one answer" }, { status: 400 })
      }
      answer_data.answers = cleanedFill
    } else if (cleanType === "matching") {
      if (!answer_data?.pairs || !Array.isArray(answer_data.pairs) || answer_data.pairs.length < 2) {
        return NextResponse.json({ error: "Matching questions require at least 2 pairs" }, { status: 400 })
      }
    } else if (cleanType === "reorder") {
      if (!answer_data?.items || !Array.isArray(answer_data.items) || answer_data.items.length < 2) {
        return NextResponse.json({ error: "Reorder questions require at least 2 items" }, { status: 400 })
      }
    } else if (cleanType === "truefalse") {
      if (!answer_data || typeof answer_data.correct_answer !== "boolean") {
        return NextResponse.json({ error: "True/False questions require a boolean correct_answer" }, { status: 400 })
      }
    }

    // Get IDs from names
    const [subjectResult, levelResult, typeResult] = await Promise.all([
      pool.query("SELECT id FROM subjects WHERE LOWER(name) = $1", [cleanSubj]),
      pool.query("SELECT id FROM levels WHERE level_number = $1 OR id = $1", [levelNum]),
      pool.query("SELECT id FROM question_types WHERE LOWER(name) = $1", [cleanType]),
    ])

    const subjectId = subjectResult.rows[0]?.id || (await pool.query("SELECT id FROM subjects LIMIT 1")).rows[0]?.id
    const levelId = levelResult.rows[0]?.id || (await pool.query("SELECT id FROM levels WHERE level_number = 1 LIMIT 1")).rows[0]?.id
    const typeId = typeResult.rows[0]?.id || (await pool.query("SELECT id FROM question_types WHERE LOWER(name) = 'mcq' LIMIT 1")).rows[0]?.id

    // Create question
    const questionResult = await pool.query(
      `INSERT INTO questions (subject_id, level_id, question_type_id, question_text, instruction, image_url, timer_seconds)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        subjectId,
        levelId,
        typeId,
        question_text,
        instruction || null,
        image_url || null,
        timer_seconds || 30
      ]
    )

    const questionId = questionResult.rows[0].id

    // Insert answer data based on type
    if (cleanType === "mcq" && answer_data?.options) {
      for (const [index, option] of answer_data.options.entries()) {
        await pool.query(
          `INSERT INTO mcq_options (question_id, option_order, option_text, is_correct)
           VALUES ($1, $2, $3, $4)`,
          [questionId, index, option.text, option.is_correct]
        )
      }
    } else if (cleanType === "matching" && answer_data?.pairs) {
      for (const [index, pair] of answer_data.pairs.entries()) {
        await pool.query(
          `INSERT INTO matching_pairs (question_id, pair_order, left_item, right_item)
           VALUES ($1, $2, $3, $4)`,
          [questionId, index, pair.left, pair.right]
        )
      }
    } else if (cleanType === "fill" && answer_data?.answers) {
      for (const answer of answer_data.answers) {
        await pool.query(
          `INSERT INTO fill_answers (question_id, answer_text) VALUES ($1, $2)`,
          [questionId, answer]
        )
      }
    } else if (cleanType === "reorder" && answer_data?.items) {
      for (const [index, item] of answer_data.items.entries()) {
        await pool.query(
          `INSERT INTO reorder_items (question_id, item_order, item_text, correct_position)
           VALUES ($1, $2, $3, $4)`,
          [questionId, index, item.text, item.correct_position]
        )
      }
    } else if (cleanType === "truefalse" && answer_data) {
      await pool.query(
        `INSERT INTO truefalse_answers (question_id, correct_answer, explanation)
         VALUES ($1, $2, $3)`,
        [questionId, answer_data.correct_answer, answer_data.explanation || ""]
      )
    }

    return NextResponse.json({ id: questionId, ...body })
  } catch (error) {
    console.error("Error creating question:", error)
    return NextResponse.json({ error: "Failed to create question" }, { status: 500 })
  }
}

// PUT - Update question
export async function PUT(request: NextRequest) {
  const authError = await requireAdmin(request)
  if (authError) return authError

  try {
    const body = await request.json()
    const { id, subject, level, type, question_text, instruction, image_url, timer_seconds, answer_data } = body
    const cleanSubj = String(subject || "history").toLowerCase().trim()
    const cleanLevel = Number(level) || 1
    const cleanType = String(type || "mcq").toLowerCase().trim()

    if (cleanType === "fill") {
      const cleanedFill = splitFillAnswers(answer_data?.answers)
      if (cleanedFill.length === 0) {
        return NextResponse.json({ error: "Fill questions require at least one answer" }, { status: 400 })
      }
      answer_data.answers = cleanedFill
    }

    // Get IDs with case-insensitive search and safe fallback
    const [subjectResult, levelResult, typeResult] = await Promise.all([
      pool.query("SELECT id FROM subjects WHERE LOWER(name) = $1", [cleanSubj]),
      pool.query("SELECT id FROM levels WHERE level_number = $1 OR id = $1", [cleanLevel]),
      pool.query("SELECT id FROM question_types WHERE LOWER(name) = $1", [cleanType]),
    ])

    const subjectId = subjectResult.rows[0]?.id || (await pool.query("SELECT id FROM subjects WHERE LOWER(name) LIKE $1 LIMIT 1", [`%${cleanSubj}%`])).rows[0]?.id
    const levelId = levelResult.rows[0]?.id || (await pool.query("SELECT id FROM levels WHERE level_number = 1 LIMIT 1")).rows[0]?.id
    const typeId = typeResult.rows[0]?.id || (await pool.query("SELECT id FROM question_types WHERE LOWER(name) = 'mcq' LIMIT 1")).rows[0]?.id

    // Use a transaction to atomically delete old answers and insert new ones
    const client = await pool.connect()
    try {
      await client.query("BEGIN")

      const hasInstruction = instruction !== undefined
      const hasImageUrl = image_url !== undefined

      // Update question
      await client.query(
        `UPDATE questions 
         SET subject_id = $1, level_id = $2, question_type_id = $3, 
             question_text = $4,
             instruction = CASE WHEN $5::boolean THEN $6 ELSE instruction END,
             image_url = CASE WHEN $7::boolean THEN $8 ELSE image_url END,
             timer_seconds = $9, updated_at = NOW()
         WHERE id = $10`,
        [
          subjectId,
          levelId,
          typeId,
          question_text,
          hasInstruction,
          instruction || null,
          hasImageUrl,
          image_url || null,
          timer_seconds || 30,
          id,
        ]
      )

      // Delete old answer data
      await Promise.all([
        client.query("DELETE FROM mcq_options WHERE question_id = $1", [id]),
        client.query("DELETE FROM matching_pairs WHERE question_id = $1", [id]),
        client.query("DELETE FROM fill_answers WHERE question_id = $1", [id]),
        client.query("DELETE FROM reorder_items WHERE question_id = $1", [id]),
        client.query("DELETE FROM truefalse_answers WHERE question_id = $1", [id]),
      ])

      // Insert new answer data (same as POST)
      if (cleanType === "mcq" && answer_data?.options) {
        for (const [index, option] of answer_data.options.entries()) {
          await client.query(
            `INSERT INTO mcq_options (question_id, option_order, option_text, is_correct)
             VALUES ($1, $2, $3, $4)`,
            [id, index, option.text, option.is_correct]
          )
        }
      } else if (cleanType === "matching" && answer_data?.pairs) {
        for (const [index, pair] of answer_data.pairs.entries()) {
          await client.query(
            `INSERT INTO matching_pairs (question_id, pair_order, left_item, right_item)
             VALUES ($1, $2, $3, $4)`,
            [id, index, pair.left, pair.right]
          )
        }
      } else if (cleanType === "fill" && answer_data?.answers) {
        for (const answer of splitFillAnswers(answer_data.answers)) {
          await client.query(
            `INSERT INTO fill_answers (question_id, answer_text) VALUES ($1, $2)`,
            [id, answer]
          )
        }
      } else if (cleanType === "reorder" && answer_data?.items) {
        for (const [index, item] of answer_data.items.entries()) {
          await client.query(
            `INSERT INTO reorder_items (question_id, item_order, item_text, correct_position)
             VALUES ($1, $2, $3, $4)`,
            [id, index, item.text, item.correct_position]
          )
        }
      } else if (cleanType === "truefalse" && answer_data) {
        await client.query(
          `INSERT INTO truefalse_answers (question_id, correct_answer, explanation)
           VALUES ($1, $2, $3)`,
          [id, answer_data.correct_answer, answer_data.explanation || ""]
        )
      }

      await client.query("COMMIT")
    } catch (txError) {
      await client.query("ROLLBACK")
      throw txError
    } finally {
      client.release()
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error updating question:", error)
    return NextResponse.json({ error: "Failed to update question" }, { status: 500 })
  }
}

// DELETE - Delete question
export async function DELETE(request: NextRequest) {
  const authError = await requireAdmin(request)
  if (authError) return authError

  try {
    const { searchParams } = new URL(request.url)
    const id = searchParams.get("id")

    console.log("[DELETE] Deleting question with ID:", id)

    if (!id) {
      console.error("[DELETE] Question ID is missing")
      return NextResponse.json({ error: "Question ID required" }, { status: 400 })
    }

    // Parse ID to ensure it's a valid number
    const questionId = parseInt(id, 10)
    if (isNaN(questionId)) {
      console.error("[DELETE] Invalid question ID format:", id)
      return NextResponse.json({ error: "Invalid question ID format" }, { status: 400 })
    }

    // Delete question (cascades to answer tables due to ON DELETE CASCADE)
    console.log("[DELETE] Executing DELETE query for ID:", questionId)
    const result = await pool.query("DELETE FROM questions WHERE id = $1 RETURNING id", [questionId])

    console.log("[DELETE] Query result:", result.rows)

    if (result.rows.length === 0) {
      console.warn("[DELETE] Question not found with ID:", questionId)
      return NextResponse.json({ error: "Question not found" }, { status: 404 })
    }

    console.log("[DELETE] Successfully deleted question:", questionId)
    return NextResponse.json({ success: true, deletedId: questionId })
  } catch (error: any) {
    console.error("[DELETE] Error deleting question:", error?.message || error)
    return NextResponse.json(
      { error: "Failed to delete question" },
      { status: 500 }
    )
  }
}
