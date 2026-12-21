import { splitFillAnswers } from "@/lib/fill-answers"

export const VALID_QUESTION_TYPES = ["mcq", "matching", "fill", "reorder", "truefalse"] as const
export type CanonicalQuestionType = (typeof VALID_QUESTION_TYPES)[number]

/**
 * Normalize Excel / user-entered question type aliases to one of the 5 canonical types,
 * or return null when unrecognized (never silently defaults to "mcq").
 */
export function normalizeQuestionType(raw: unknown): CanonicalQuestionType | null {
  const cleaned = String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/[-_\s/]+/g, "")
  if (!cleaned) return null
  if (cleaned === "mcq" || cleaned === "multiplechoice" || cleaned === "choice" || cleaned.includes("multiple")) {
    return "mcq"
  }
  if (cleaned === "matching" || cleaned === "match" || cleaned === "pairs" || cleaned.includes("match")) {
    return "matching"
  }
  if (
    cleaned === "fill" ||
    cleaned === "fillintheblanks" ||
    cleaned === "fillin" ||
    cleaned === "blank" ||
    cleaned.includes("fill") ||
    cleaned.includes("blank")
  ) {
    return "fill"
  }
  if (
    cleaned === "reorder" ||
    cleaned === "ordering" ||
    cleaned === "order" ||
    cleaned === "sequence" ||
    cleaned.includes("order")
  ) {
    return "reorder"
  }
  if (
    cleaned === "truefalse" ||
    cleaned === "tf" ||
    cleaned === "boolean" ||
    cleaned.includes("true") ||
    cleaned.includes("false")
  ) {
    return "truefalse"
  }
  return null
}

/**
 * Validate answer_data payload structure for any canonical question type.
 * Returns a human-readable error message, or null when valid.
 */
export function validateAnswerData(type: string, answerData: any): string | null {
  if (!answerData || typeof answerData !== "object") return "answer_data is required"

  switch (type) {
    case "mcq": {
      if (!Array.isArray(answerData.options) || answerData.options.length < 2) {
        return "MCQ questions require at least 2 options"
      }
      if (!answerData.options.some((o: any) => o && o.is_correct === true)) {
        return "MCQ questions require at least one correct option"
      }
      if (answerData.options.some((o: any) => !o?.text || typeof o.text !== "string" || o.text.trim().length === 0)) {
        return "MCQ option text cannot be empty"
      }
      break
    }

    case "matching": {
      if (!Array.isArray(answerData.pairs) || answerData.pairs.length < 2) {
        return "Matching questions require at least 2 pairs"
      }
      if (
        answerData.pairs.some(
          (p: any) =>
            !p?.left ||
            typeof p.left !== "string" ||
            p.left.trim().length === 0 ||
            !p?.right ||
            typeof p.right !== "string" ||
            p.right.trim().length === 0
        )
      ) {
        return "Each matching pair requires non-empty left and right text"
      }
      break
    }

    case "fill": {
      const cleaned = splitFillAnswers(answerData.answers)
      if (cleaned.length === 0) {
        return "Fill questions require at least one answer"
      }
      break
    }

    case "reorder": {
      if (!Array.isArray(answerData.items) || answerData.items.length < 2) {
        return "Reorder questions require at least 2 items"
      }
      if (answerData.items.some((i: any) => !i?.text || typeof i.text !== "string" || i.text.trim().length === 0)) {
        return "Reorder item text cannot be empty"
      }
      break
    }

    case "truefalse": {
      if (typeof answerData.correct_answer !== "boolean") {
        return "True/False questions require a boolean correct_answer"
      }
      break
    }

    default:
      return `Invalid type. Must be one of: ${VALID_QUESTION_TYPES.join(", ")}`
  }

  return null
}

/**
 * Parse a True/False string value strictly (accepting common spreadsheet tokens).
 * Returns true, false, or null if invalid/empty.
 */
export function parseStrictBooleanAnswer(raw: unknown): boolean | null {
  if (typeof raw === "boolean") return raw
  const normalized = String(raw ?? "").trim().toLowerCase()
  if (["true", "t", "1", "yes", "vrai"].includes(normalized)) return true
  if (["false", "f", "0", "no", "faux"].includes(normalized)) return false
  return null
}
