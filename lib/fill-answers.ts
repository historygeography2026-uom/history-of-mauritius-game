/**
 * Fill-in-the-blank alternative answers (shared by Game & Practice, client & server).
 *
 * A question may have up to MAX_FILL_ANSWERS accepted answers, e.g.
 *   "South West" | "southwest" | "South-west"
 *
 * Text format (admin forms & Excel cells): answers separated by a pipe "|".
 * Storage: game -> one fill_answers row per answer; practice -> answer_data.answers[].
 * Matching is exact after normalisation (case-insensitive, extra spaces ignored).
 */

export const MAX_FILL_ANSWERS = 3
export const FILL_ANSWER_SEPARATOR = "|"

/** Lower-case, collapse all whitespace (incl. non-breaking/zero-width), trim. */
export function normalizeFillText(text: unknown): string {
  return String(text ?? "")
    .normalize("NFKC")
    .replace(/[\s\u00A0\u200B\u200C\u200D\uFEFF]+/g, " ")
    .trim()
    .toLowerCase()
}

/** Clean an answer list: trim, drop empties & duplicates, cap at MAX_FILL_ANSWERS. */
export function cleanFillAnswers(answers: unknown[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const a of answers) {
    const text = String(a ?? "").trim()
    if (!text) continue
    const key = normalizeFillText(text)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(text)
    if (out.length >= MAX_FILL_ANSWERS) break
  }
  return out
}

/** "South West | southwest | South-west" -> ["South West", "southwest", "South-west"] */
export function splitFillAnswers(value: unknown): string[] {
  if (Array.isArray(value)) {
    return cleanFillAnswers(value.flatMap((v) => String(v ?? "").split(FILL_ANSWER_SEPARATOR)))
  }
  return cleanFillAnswers(String(value ?? "").split(FILL_ANSWER_SEPARATOR))
}

/** ["South West", "southwest"] -> "South West | southwest" */
export function joinFillAnswers(answers: unknown[]): string {
  return cleanFillAnswers(answers).join(` ${FILL_ANSWER_SEPARATOR} `)
}

/** True when the student's text matches any accepted answer. */
export function matchesFillAnswer(studentAnswer: unknown, accepted: unknown[]): boolean {
  const student = normalizeFillText(studentAnswer)
  if (!student) return false
  return accepted.some((a) => normalizeFillText(a) === student)
}
