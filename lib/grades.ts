/**
 * Shared account grade / role helpers (client- and server-safe, no DB imports).
 *
 * Stored in users.grade (VARCHAR) as:
 *   "Parent" | "Teacher" | "Student" -> registration account roles
 *   "4" | "5" | "6"                  -> student grade levels (existing accounts / profile)
 */

export const STUDENT_GRADES = ["4", "5", "6"] as const
export const ACCOUNT_ROLES = ["Parent", "Teacher", "Student"] as const
export const VALID_GRADES = [...STUDENT_GRADES, ...ACCOUNT_ROLES] as const

export type StudentGrade = (typeof STUDENT_GRADES)[number]
export type AccountRole = (typeof ACCOUNT_ROLES)[number]
export type GradeValue = (typeof VALID_GRADES)[number]

/** Options shown in the public registration form. */
export const REGISTRATION_OPTIONS: { value: AccountRole; label: string }[] = [
  { value: "Parent", label: "Parent" },
  { value: "Teacher", label: "Teacher" },
  { value: "Student", label: "Student" },
]

/** Options shown in student profile & admin user management (preserves Grade 4/5/6). */
export const GRADE_OPTIONS: { value: GradeValue; label: string }[] = [
  { value: "4", label: "Grade 4" },
  { value: "5", label: "Grade 5" },
  { value: "6", label: "Grade 6" },
  { value: "Student", label: "Student" },
  { value: "Parent", label: "Parent" },
  { value: "Teacher", label: "Teacher" },
]

/**
 * Normalises any incoming grade/role value to its canonical stored form,
 * or null when invalid. Accepts numbers (4), strings ("4", "Grade 4") and
 * roles in any letter case ("parent" -> "Parent").
 */
export function parseGrade(value: unknown): GradeValue | null {
  if (value === null || value === undefined) return null
  const raw = String(value).trim()
  if (!raw) return null
  const digits = raw.replace(/^grade\s*/i, "")
  if ((STUDENT_GRADES as readonly string[]).includes(digits)) return digits as StudentGrade
  const role = ACCOUNT_ROLES.find((r) => r.toLowerCase() === raw.toLowerCase())
  return role ?? null
}

/** Validates registration-form roles strictly ("Parent" | "Teacher" | "Student"). */
export function parseRegistrationRole(value: unknown): AccountRole | null {
  if (value === null || value === undefined) return null
  const raw = String(value).trim().toLowerCase()
  if (!raw) return null
  return ACCOUNT_ROLES.find((r) => r.toLowerCase() === raw) ?? null
}

/** 4 | 5 | 6 for graded student accounts, otherwise null. */
export function toStudentGradeNumber(value: unknown): 4 | 5 | 6 | null {
  const g = parseGrade(value)
  if (g === "4") return 4
  if (g === "5") return 5
  if (g === "6") return 6
  return null
}

/** "Grade 4" / "Parent" / "Teacher" / "Student" (or fallback when unset). */
export function formatGradeLabel(value: unknown, fallback = ""): string {
  const g = parseGrade(value)
  if (!g) return fallback
  return toStudentGradeNumber(g) ? `Grade ${g}` : g
}

/** Compact label for badges: "G4" / "Parent" / "Teacher" / "Student". */
export function formatGradeShort(value: unknown): string {
  const g = parseGrade(value)
  if (!g) return ""
  return toStudentGradeNumber(g) ? `G${g}` : g
}
