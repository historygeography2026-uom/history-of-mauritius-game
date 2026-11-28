import { pool } from "@/lib/db"
import { NextRequest, NextResponse } from "next/server"
import { verifyAdminToken } from "@/lib/admin-auth"
import { cleanFillAnswers } from "@/lib/fill-answers"

const ALLOWED_COUNTS = [10, 20, 30, 40, 50] as const
const VALID_TYPES = ["mcq", "matching", "fill", "reorder", "truefalse"] as const

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/**
 * Admin-only Automated Test Paper Generator.
 *
 * POST {
 *   unit_ids: number[],
 *   question_count: 10 | 20 | 30 | 40 | 50,
 *   question_types?: ("mcq"|"matching"|"fill"|"reorder"|"truefalse")[],
 *   title?: string,
 *   subtitle?: string
 * }
 */
export async function POST(request: NextRequest) {
  const authError = verifyAdminToken(request)
  if (authError) return authError

  try {
    const body = await request.json().catch(() => ({}))
    const rawUnitIds = Array.isArray(body?.unit_ids) ? body.unit_ids : []
    const unitIds: number[] = Array.from(
      new Set(rawUnitIds.map((v: unknown) => Number(v)).filter((n: number) => Number.isInteger(n) && n > 0))
    )

    const requestedCount = Number(body?.question_count)
    if (unitIds.length === 0) {
      return NextResponse.json({ error: "Select at least one unit to generate a test paper." }, { status: 400 })
    }
    if (!(ALLOWED_COUNTS as readonly number[]).includes(requestedCount)) {
      return NextResponse.json(
        { error: `question_count must be one of: ${ALLOWED_COUNTS.join(", ")}` },
        { status: 400 }
      )
    }

    const rawTypes = Array.isArray(body?.question_types) ? body.question_types : [...VALID_TYPES]
    const selectedTypes = rawTypes.filter((t: unknown): t is string =>
      (VALID_TYPES as readonly string[]).includes(String(t))
    )
    if (selectedTypes.length === 0) {
      return NextResponse.json({ error: "Select at least one question type." }, { status: 400 })
    }

    const [unitsRes, questionsRes] = await Promise.all([
      pool.query(
        `SELECT id, unit_no, unit_name FROM practice_units WHERE id = ANY($1::bigint[]) ORDER BY unit_no`,
        [unitIds]
      ),
      pool.query(
        `SELECT pq.id, pq.unit_id, pq.question_type, pq.question_text, pq.instruction, pq.image_url, pq.answer_data,
                pu.unit_no, pu.unit_name
         FROM practice_questions pq
         JOIN practice_units pu ON pq.unit_id = pu.id
         WHERE pq.is_active = true
           AND pq.unit_id = ANY($1::bigint[])
           AND pq.question_type = ANY($2::text[])`,
        [unitIds, selectedTypes]
      ),
    ])

    if (questionsRes.rows.length === 0) {
      return NextResponse.json(
        { error: "No active questions found for the selected units and question types." },
        { status: 404 }
      )
    }

    // Balanced selection: group by unit -> type, shuffle each bucket, round-robin across units & types
    const unitBuckets = new Map<number, Map<string, any[]>>()
    for (const row of questionsRes.rows) {
      const uid = Number(row.unit_id)
      if (!unitBuckets.has(uid)) unitBuckets.set(uid, new Map())
      const byType = unitBuckets.get(uid)!
      if (!byType.has(row.question_type)) byType.set(row.question_type, [])
      byType.get(row.question_type)!.push(row)
    }

    // Shuffle inside each (unit, type) bucket and prepare round-robin queue per unit
    const perUnitQueues = new Map<number, any[]>()
    for (const [uid, byType] of unitBuckets.entries()) {
      const typeKeys = shuffle(Array.from(byType.keys()))
      for (const tk of typeKeys) byType.set(tk, shuffle(byType.get(tk)!))
      const unitQueue: any[] = []
      let added = true
      while (added) {
        added = false
        for (const tk of typeKeys) {
          const list = byType.get(tk)!
          if (list.length > 0) {
            unitQueue.push(list.pop())
            added = true
          }
        }
      }
      perUnitQueues.set(uid, unitQueue)
    }

    const orderedUnitIds = shuffle(Array.from(perUnitQueues.keys()))
    const picked: any[] = []
    let more = true
    while (picked.length < requestedCount && more) {
      more = false
      for (const uid of orderedUnitIds) {
        if (picked.length >= requestedCount) break
        const q = perUnitQueues.get(uid)?.shift()
        if (q) {
          picked.push(q)
          more = true
        }
      }
    }

    // Group final paper neatly by question type (MCQ -> True/False -> Fill -> Matching -> Reorder) for clean exam layout
    const sectionOrder: Record<string, number> = { mcq: 1, truefalse: 2, fill: 3, matching: 4, reorder: 5 }
    picked.sort((a, b) => (sectionOrder[a.question_type] || 9) - (sectionOrder[b.question_type] || 9))

    const breakdownByUnit: Record<string, number> = {}
    const breakdownByType: Record<string, number> = {}

    const formattedQuestions = picked.map((q, index) => {
      const answerData = typeof q.answer_data === "string" ? JSON.parse(q.answer_data) : q.answer_data || {}
      breakdownByUnit[q.unit_name] = (breakdownByUnit[q.unit_name] || 0) + 1
      breakdownByType[q.question_type] = (breakdownByType[q.question_type] || 0) + 1

      const paperData: Record<string, any> = {}
      let answerKey = "—"

      if (q.question_type === "mcq") {
        const rawOpts = Array.isArray(answerData.options) ? answerData.options : []
        const isStringArray = typeof rawOpts[0] === "string"
        const correctText = isStringArray
          ? String(answerData.correct_answer || "").trim()
          : String(rawOpts.find((o: any) => o?.is_correct)?.text || "").trim()

        const optionTexts: string[] = rawOpts
          .map((o: any) => (typeof o === "string" ? o.trim() : String(o?.text || "").trim()))
          .filter(Boolean)
        const shuffledOpts: string[] = shuffle(optionTexts)
        paperData.options = shuffledOpts
        const correctIdx = shuffledOpts.findIndex((o) => o.toLowerCase() === correctText.toLowerCase())
        const letter = correctIdx >= 0 ? String.fromCharCode(65 + correctIdx) : ""
        answerKey = letter ? `${letter}. ${shuffledOpts[correctIdx]}` : correctText || "—"
      } else if (q.question_type === "truefalse") {
        paperData.options = ["True", "False"]
        answerKey = answerData.correct_answer ? "True" : "False"
        if (answerData.explanation) answerKey += ` (${answerData.explanation})`
      } else if (q.question_type === "fill") {
        const answers = cleanFillAnswers(Array.isArray(answerData.answers) ? answerData.answers : [])
        answerKey = answers.length > 1 ? `${answers[0]} (also accepted: ${answers.slice(1).join(", ")})` : answers[0] || "—"
      } else if (q.question_type === "matching") {
        const pairs: Array<{ left: string; right: string }> = Array.isArray(answerData.pairs) ? answerData.pairs : []
        const leftItems = pairs.map((p) => String(p.left || "").trim())
        const rightItems = shuffle(pairs.map((p) => String(p.right || "").trim()))
        paperData.left_items = leftItems
        paperData.right_items = rightItems
        answerKey = pairs
          .map((p, idx) => {
            const rIdx = rightItems.indexOf(String(p.right || "").trim())
            const letter = rIdx >= 0 ? String.fromCharCode(65 + rIdx) : "?"
            return `${idx + 1}→${letter} (${p.left} = ${p.right})`
          })
          .join("; ")
      } else if (q.question_type === "reorder") {
        const items: Array<{ text: string; correct_position: number }> = Array.isArray(answerData.items)
          ? answerData.items
          : []
        const ordered = [...items]
          .sort((a, b) => (Number(a.correct_position) || 0) - (Number(b.correct_position) || 0))
          .map((i) => String(i.text || "").trim())
        paperData.items = shuffle(ordered)
        answerKey = ordered.map((t, i) => `${i + 1}. ${t}`).join(" → ")
      }

      return {
        number: index + 1,
        id: Number(q.id),
        unit_id: Number(q.unit_id),
        unit_no: Number(q.unit_no),
        unit_name: q.unit_name,
        question_type: q.question_type,
        question_text: q.question_text,
        instruction: q.instruction || null,
        image_url: q.image_url || null,
        marks: 1,
        paper_data: paperData,
        answer_key: answerKey,
      }
    })

    return NextResponse.json({
      title: String(body?.title || "Assessment Test Paper").trim(),
      subtitle: String(body?.subtitle || "Mauritius Learning Hub").trim(),
      generated_at: new Date().toISOString(),
      requested_count: requestedCount,
      actual_count: formattedQuestions.length,
      available_pool: questionsRes.rows.length,
      total_marks: formattedQuestions.length,
      units: unitsRes.rows,
      breakdown_by_unit: breakdownByUnit,
      breakdown_by_type: breakdownByType,
      questions: formattedQuestions,
    })
  } catch (error) {
    console.error("[admin/test-paper] Error:", error)
    return NextResponse.json({ error: "Failed to generate test paper" }, { status: 500 })
  }
}
