/**
 * Shared student grade helpers (client- and server-safe, no DB imports).
 *
 * Stored in users.grade (SMALLINT) as 4, 5, or 6.
 */

export const VALID_GRADES = [4, 5, 6] as const

export type StudentGrade = (typeof VALID_GRADES)[number]

/** Options for <select> dropdowns (sign-up, profile, admin). */
export const GRADE_OPTIONS: { value: string; label: string }[] = [
  { value: "4", label: "Grade 4" },
  { value: "5", label: "Grade 5" },
  { value: "6", label: "Grade 6" },
]

/**
 * Normalises an incoming grade value to 4, 5, or 6, or null when invalid.
 * Accepts numbers (4) or strings ("4", "Grade 4").
 */
export function parseGrade(value: unknown): StudentGrade | null {
  if (value === null || value === undefined) return null
  const raw = String(value).trim()
  if (!raw) return null
  const digits = raw.replace(/^grade\s*/i, "")
  const n = Number(digits)
  return (VALID_GRADES as readonly number[]).includes(n) ? (n as StudentGrade) : null
}

/** "Grade 4" (or fallback when unset). */
export function formatGradeLabel(value: unknown, fallback = ""): string {
  const g = parseGrade(value)
  return g ? `Grade ${g}` : fallback
}

/** Compact label for badges: "G4" (or "" when unset). */
export function formatGradeShort(value: unknown): string {
  const g = parseGrade(value)
  return g ? `G${g}` : ""
}
