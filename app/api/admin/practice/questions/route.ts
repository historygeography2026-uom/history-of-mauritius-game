import { pool } from "@/lib/db"
import { NextRequest, NextResponse } from "next/server"
import { verifyAdminToken } from "@/lib/admin-auth"
import { splitFillAnswers } from "@/lib/fill-answers"
import { invalidatePracticeUnitsCache } from "@/lib/practice-units-cache"
import { VALID_QUESTION_TYPES, validateAnswerData } from "@/lib/question-validation"

const VALID_TYPES: readonly string[] = VALID_QUESTION_TYPES

async function requireAdmin(request: Request): Promise<NextResponse | null> {
  return verifyAdminToken(request)
}

// GET — List practice questions with optional filtering
export async function GET(request: NextRequest) {
  const authError = await requireAdmin(request)
  if (authError) return authError

  try {
    const { searchParams } = new URL(request.url)
    const unitId = searchParams.get("unit")
    const type = searchParams.get("type")

    let query = `
      SELECT pq.id, pq.unit_id, pq.question_text, pq.instruction, pq.image_url,
             pq.question_type, pq.answer_data, pq.is_active,
             pq.created_at, pq.updated_at,
             COALESCE(pu.unit_no, 1) as unit_no, COALESCE(pu.unit_name, 'Unit 1') as unit_name
      FROM practice_questions pq
      LEFT JOIN practice_units pu ON pq.unit_id = pu.id
      WHERE 1=1
    `
    const params: any[] = []

    if (unitId && unitId !== "all") {
      params.push(Number(unitId))
      query += ` AND pq.unit_id = $${params.length}`
    }

    if (type && type !== "all") {
      params.push(type)
      query += ` AND pq.question_type = $${params.length}`
    }

    query += ` ORDER BY pq.created_at DESC`

    const result = await pool.query(query, params)
    return NextResponse.json(result.rows)
  } catch (error: any) {
    console.error("[admin/practice/questions] Error fetching:", error)
    return NextResponse.json({ error: "Failed to fetch questions", details: error?.message, stack: error?.stack }, { status: 500 })
  }
}

// POST — Create a new practice question
export async function POST(request: NextRequest) {
  const authError = await requireAdmin(request)
  if (authError) return authError

  try {
    const body = await request.json()
    const { unit_id, question_type, question_text, instruction, image_url, answer_data } = body

    // Validate required fields
    if (!question_text || typeof question_text !== "string" || question_text.trim().length === 0) {
      return NextResponse.json({ error: "question_text is required" }, { status: 400 })
    }
    if (!VALID_TYPES.includes(question_type)) {
      return NextResponse.json({ error: `Invalid type. Must be one of: ${VALID_TYPES.join(", ")}` }, { status: 400 })
    }

    // Resolve unit_id from unit_no if provided, otherwise fallback to unit_id
    let resolvedUnitId = null
    if (body.unit_no !== undefined && body.unit_no !== null) {
      const unitLookup = await pool.query("SELECT id FROM practice_units WHERE unit_no = $1 LIMIT 1", [body.unit_no])
      if (unitLookup.rows.length > 0) {
        resolvedUnitId = unitLookup.rows[0].id
      }
    }
    if (!resolvedUnitId && unit_id) {
      resolvedUnitId = unit_id
    }

    if (!resolvedUnitId) {
      return NextResponse.json({ error: "Invalid or missing unit_id/unit_no" }, { status: 400 })
    }

    // Validate unit exists
    const unitResult = await pool.query("SELECT id FROM practice_units WHERE id = $1", [resolvedUnitId])
    if (unitResult.rows.length === 0) {
      return NextResponse.json({ error: "Invalid unit_id" }, { status: 400 })
    }

    // Normalize fill answers (up to 3 unique alternatives)
    const normalizedAnswerData =
      question_type === "fill" && answer_data
        ? { ...answer_data, answers: splitFillAnswers(answer_data.answers) }
        : answer_data

    // Validate answer_data per type
    const validation = validateAnswerData(question_type, normalizedAnswerData)
    if (validation) {
      return NextResponse.json({ error: validation }, { status: 400 })
    }

    const insertResult = await pool.query(
      `INSERT INTO practice_questions
         (unit_id, question_type, question_text, instruction, image_url, answer_data)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [
        resolvedUnitId,
        question_type,
        question_text.trim(),
        instruction || null,
        image_url || null,
        JSON.stringify(normalizedAnswerData)
      ]
    )

    const newId = insertResult.rows[0].id
    const enrichedResult = await pool.query(
      `SELECT pq.id, pq.unit_id, pq.question_text, pq.instruction, pq.image_url,
              pq.question_type, pq.answer_data, pq.is_active,
              pq.created_at, pq.updated_at,
              COALESCE(pu.unit_no, 1) as unit_no, COALESCE(pu.unit_name, 'Unit 1') as unit_name
       FROM practice_questions pq
       LEFT JOIN practice_units pu ON pq.unit_id = pu.id
       WHERE pq.id = $1`,
      [newId]
    )

    invalidatePracticeUnitsCache()
    return NextResponse.json(enrichedResult.rows[0], { status: 201 })
  } catch (error: any) {
    console.error("[admin/practice/questions] Error creating:", error)
    return NextResponse.json({ error: "Failed to create question" }, { status: 500 })
  }
}

// PUT — Update a practice question
export async function PUT(request: NextRequest) {
  const authError = await requireAdmin(request)
  if (authError) return authError

  try {
    const body = await request.json()
    const { id, unit_id, question_type, question_text, instruction, image_url, answer_data, is_active } = body

    if (!id) {
      return NextResponse.json({ error: "id is required" }, { status: 400 })
    }

    // Check question exists and read current type & answer_data for partial-update validation
    const existing = await pool.query(
      "SELECT id, unit_id, question_type, answer_data FROM practice_questions WHERE id = $1",
      [id]
    )
    if (existing.rows.length === 0) {
      return NextResponse.json({ error: "Question not found" }, { status: 404 })
    }

    // Validate type if provided
    if (question_type !== undefined && !VALID_TYPES.includes(question_type)) {
      return NextResponse.json({ error: `Invalid type. Must be one of: ${VALID_TYPES.join(", ")}` }, { status: 400 })
    }

    const effectiveType = question_type || existing.rows[0].question_type
    const existingAnswerData =
      typeof existing.rows[0].answer_data === "string"
        ? JSON.parse(existing.rows[0].answer_data)
        : existing.rows[0].answer_data

    const normalizedAnswerData =
      answer_data && effectiveType === "fill"
        ? { ...answer_data, answers: splitFillAnswers(answer_data.answers) }
        : answer_data

    // Validate answer_data whenever either answer_data or question_type changes
    if (normalizedAnswerData !== undefined || question_type !== undefined) {
      const validation = validateAnswerData(effectiveType, normalizedAnswerData ?? existingAnswerData)
      if (validation) {
        return NextResponse.json({ error: validation }, { status: 400 })
      }
    }

    // Resolve unit_id strictly: reject invalid unit_no or unit_id instead of silently ignoring
    let resolvedUnitId: number | null = null
    if (body.unit_no !== undefined && body.unit_no !== null) {
      const unitLookup = await pool.query("SELECT id FROM practice_units WHERE unit_no = $1 LIMIT 1", [body.unit_no])
      if (unitLookup.rows.length === 0) {
        return NextResponse.json({ error: `Invalid unit_no: ${body.unit_no}` }, { status: 400 })
      }
      resolvedUnitId = unitLookup.rows[0].id
    } else if (unit_id !== undefined && unit_id !== null) {
      const unitResult = await pool.query("SELECT id FROM practice_units WHERE id = $1", [unit_id])
      if (unitResult.rows.length === 0) {
        return NextResponse.json({ error: "Invalid unit_id" }, { status: 400 })
      }
      resolvedUnitId = unitResult.rows[0].id
    }

    const hasInstruction = instruction !== undefined
    const hasImageUrl = image_url !== undefined

    await pool.query(
      `UPDATE practice_questions SET
         unit_id = COALESCE($1, unit_id),
         question_type = COALESCE($2, question_type),
         question_text = COALESCE($3, question_text),
         instruction = CASE WHEN $4::boolean THEN $5 ELSE instruction END,
         image_url = CASE WHEN $6::boolean THEN $7 ELSE image_url END,
         answer_data = COALESCE($8, answer_data),
         is_active = COALESCE($9, is_active),
         updated_at = NOW()
       WHERE id = $10`,
      [
        resolvedUnitId,
        question_type || null,
        question_text?.trim() || null,
        hasInstruction,
        instruction || null,
        hasImageUrl,
        image_url || null,
        normalizedAnswerData ? JSON.stringify(normalizedAnswerData) : null,
        is_active !== undefined ? is_active : null,
        id,
      ]
    )

    const enrichedResult = await pool.query(
      `SELECT pq.id, pq.unit_id, pq.question_text, pq.instruction, pq.image_url,
              pq.question_type, pq.answer_data, pq.is_active,
              pq.created_at, pq.updated_at,
              COALESCE(pu.unit_no, 1) as unit_no, COALESCE(pu.unit_name, 'Unit 1') as unit_name
       FROM practice_questions pq
       LEFT JOIN practice_units pu ON pq.unit_id = pu.id
       WHERE pq.id = $1`,
      [id]
    )

    invalidatePracticeUnitsCache()
    return NextResponse.json(enrichedResult.rows[0] || { id, ...body })
  } catch (error: any) {
    console.error("[admin/practice/questions] Error updating:", error)
    return NextResponse.json({ error: "Failed to update question" }, { status: 500 })
  }
}

// DELETE — Delete a practice question
export async function DELETE(request: NextRequest) {
  const authError = await requireAdmin(request)
  if (authError) return authError

  try {
    const { searchParams } = new URL(request.url)
    const id = searchParams.get("id")

    if (!id) {
      return NextResponse.json({ error: "id query param is required" }, { status: 400 })
    }

    const result = await pool.query(
      "DELETE FROM practice_questions WHERE id = $1 RETURNING id, question_text",
      [id]
    )

    if (result.rows.length === 0) {
      return NextResponse.json({ error: "Question not found" }, { status: 404 })
    }

    invalidatePracticeUnitsCache()
    return NextResponse.json({ message: "Question deleted", question: result.rows[0] })
  } catch (error: any) {
    console.error("[admin/practice/questions] Error deleting:", error)
    return NextResponse.json({ error: "Failed to delete question" }, { status: 500 })
  }
}
