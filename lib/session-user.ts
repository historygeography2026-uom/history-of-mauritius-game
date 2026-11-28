import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"

export interface ActiveStudent {
  id: number
  grade: number | null
  name: string | null
  email: string | null
}

/**
 * Returns the signed-in, enabled student, or null when nobody is logged in
 * or the admin has disabled the account.
 */
export async function getActiveStudent(): Promise<ActiveStudent | null> {
  const session = await getServerSession(authOptions)
  const user = session?.user
  if (!user?.id || user.disabled) return null
  const id = parseInt(String(user.id), 10)
  if (!Number.isInteger(id) || id <= 0) return null
  return { id, grade: user.grade ?? null, name: user.name ?? null, email: user.email ?? null }
}
