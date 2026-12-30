/**
 * Live Quiz - question loading and sanitising (server only).
 *
 * Only MCQ and True/False practice questions are used in live rounds.
 * The browser never receives answer_data; grading reuses checkAnswer() so
 * there is one single grading rule across Practice and Live.
 */
import { pool } from "@/lib/db"
import { checkAnswer } from "@/lib/practice-answer-checker"
import { formatPracticeTopicLabel } from "@/lib/practice-topics"

export interface LiveRoomQuestion {
  id: number
  type: "mcq" | "truefalse"
  text: string
  instruction: string | null
  imageUrl: string | null
  options: string[]
  correctIndex: number
  answerData: any
}

function parseJson(raw: unknown): any {
  if (typeof raw !== "string") return raw
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

/** Grade for a unit number (mirrors /practice, /g4 and /gs4 mapping). */
export function gradeForUnitNo(unitNo: number): string {
  if (unitNo >= 1 && unitNo <= 5) return "5"
  if (unitNo >= 6 && unitNo <= 10) return "6"
  if (unitNo >= 11 && unitNo <= 16) return "4"
  return "4 Science"
}

export function isScienceUnitNo(unitNo: number): boolean {
  return unitNo >= 17
}

/**
 * Convert a practice_questions row into a live question.
 * Returns null when the question cannot be used safely (bad data, no
 * resolvable correct option, unsupported type).
 */
export function toLiveQuestion(row: {
  id: number | string
  question_type: string
  question_text: string
  instruction?: string | null
  image_url?: string | null
  answer_data: unknown
}): LiveRoomQuestion | null {
  const answerData = parseJson(row.answer_data)
  const id = Number(row.id)
  const text = String(row.question_text ?? "").trim()
  if (!text || !answerData) return null

  if (row.question_type === "truefalse") {
    const correct = checkAnswer("truefalse", answerData, true).is_correct
    return {
      id,
      type: "truefalse",
      text,
      instruction: row.instruction ?? null,
      imageUrl: row.image_url ?? null,
      options: ["True", "False"],
      correctIndex: correct ? 0 : 1,
      answerData,
    }
  }

  if (row.question_type !== "mcq") return null
  const rawOptions = Array.isArray(answerData?.options) ? answerData.options : []
  const options: string[] = rawOptions
    .map((o: any) => (typeof o === "string" ? o : o?.text))
    .map((t: any) => String(t ?? "").trim())
  if (options.length < 2 || options.length > 6 || options.some((o) => !o)) return null

  // Find the option checkAnswer() accepts - exactly one must be correct.
  const correctIndexes = options
    .map((opt, i) => (checkAnswer("mcq", answerData, opt).is_correct ? i : -1))
    .filter((i) => i >= 0)
  if (correctIndexes.length !== 1) return null

  return {
    id,
    type: "mcq",
    text,
    instruction: row.instruction ?? null,
    imageUrl: row.image_url ?? null,
    options,
    correctIndex: correctIndexes[0],
    answerData,
  }
}

/** Server-side grading through the shared Practice checker. */
export function gradeLiveChoice(q: LiveRoomQuestion, choice: number): boolean {
  if (!Number.isInteger(choice) || choice < 0 || choice >= q.options.length) return false
  if (q.type === "truefalse") {
    return checkAnswer("truefalse", q.answerData, choice === 0).is_correct
  }
  return checkAnswer("mcq", q.answerData, q.options[choice]).is_correct
}

/** Load frozen question ids in their original order, skipping deleted / broken ones. */
export async function loadLiveQuestions(ids: number[]): Promise<LiveRoomQuestion[]> {
  if (!ids.length) return []
  const res = await pool.query(
    `SELECT id, question_type, question_text, instruction, image_url, answer_data
       FROM practice_questions WHERE id = ANY($1::bigint[])`,
    [ids]
  )
  const byId = new Map<number, LiveRoomQuestion>()
  for (const row of res.rows) {
    const q = toLiveQuestion(row)
    if (q) byId.set(q.id, q)
  }
  return ids.map((id) => byId.get(Number(id))).filter((q): q is LiveRoomQuestion => !!q)
}

/** Human topic label for a list of unit ids. */
export async function buildTopicLabel(unitIds: number[]): Promise<string> {
  if (!unitIds.length) return "Mixed topics"
  const res = await pool.query(
    `SELECT unit_no, unit_name FROM practice_units WHERE id = ANY($1::bigint[]) ORDER BY unit_no`,
    [unitIds]
  )
  if (res.rows.length === 1) return formatPracticeTopicLabel(res.rows[0])
  if (res.rows.length === 0) return "Mixed topics"
  const grades = Array.from(new Set(res.rows.map((r: any) => gradeForUnitNo(Number(r.unit_no)))))
  return `${grades.map((g) => `Grade ${g}`).join(" & ")} - ${res.rows.length} units`
}

/**
 * Pick random usable questions for a new session.
 * Over-fetches then filters so broken rows never reach a live room.
 */
export async function pickLiveQuestionIds(
  unitIds: number[],
  count: number,
  types: Array<"mcq" | "truefalse">
): Promise<{ ids: number[]; available: number }> {
  const res = await pool.query(
    `SELECT id, question_type, question_text, instruction, image_url, answer_data
       FROM practice_questions
      WHERE unit_id = ANY($1::bigint[]) AND is_active = TRUE AND question_type = ANY($2::text[])
      ORDER BY random()
      LIMIT $3`,
    [unitIds, types, Math.max(count * 3, 60)]
  )
  const usable = res.rows.map(toLiveQuestion).filter((q): q is LiveRoomQuestion => !!q)
  return { ids: usable.slice(0, count).map((q) => q.id), available: usable.length }
}
