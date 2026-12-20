import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import { getCachedAccountStatus, isAccountEffectivelyActive } from "@/lib/account-access"
import { isAdminEmail } from "@/lib/admin-auth"
import { parseGrade } from "@/lib/grades"

export interface ActiveStudent {
  id: number
  grade: string | null
  name: string | null
  email: string | null
}

/**
 * Returns the signed-in, active (enabled & non-expired) student, or null when
 * nobody is logged in, the admin has disabled the account, or access has expired.
 * Protected admin emails are never locked out.
 */
export async function getActiveStudent(): Promise<ActiveStudent | null> {
  const session = await getServerSession(authOptions)
  const user = session?.user
  if (!user?.id) return null
  const id = parseInt(String(user.id), 10)
  if (!Number.isInteger(id) || id <= 0) return null

  if (!isAdminEmail(user.email)) {
    const override = getCachedAccountStatus(id)
    if (override) {
      if (!isAccountEffectivelyActive(override.isActive, override.activeUntil)) return null
    } else if (user.disabled || !isAccountEffectivelyActive(true, user.activeUntil)) {
      return null
    }
  }

  return { id, grade: parseGrade(user.grade), name: user.name ?? null, email: user.email ?? null }
}
