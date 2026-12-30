import { NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/lib/auth"
import {
  createAdminSessionToken,
  isAdminEmail,
  setAdminSessionCookie,
} from "@/lib/admin-auth"

export const dynamic = "force-dynamic"

/**
 * GET /admin/google-auth
 * Called after Google OAuth completes. Checks if the user's email is an
 * authorised admin email, issues an admin session cookie, and redirects.
 * Must be a Route Handler (not a Server Component page) because
 * cookies().set() is only allowed in Route Handlers in Next.js 15.
 */
export async function GET(request: Request) {
  const baseUrl =
    process.env.NEXTAUTH_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    new URL(request.url).origin

  const session = await getServerSession(authOptions)

  if (!session?.user?.email) {
    console.warn("[admin/google-auth] No NextAuth session found after Google OAuth")
    const res = NextResponse.redirect(new URL("/admin?error=google_no_session", baseUrl))
    res.headers.set("Cache-Control", "no-store")
    return res
  }

  if (!isAdminEmail(session.user.email)) {
    console.warn(`[admin/google-auth] Unauthorised admin email attempted Google login: ${session.user.email}`)
    const res = NextResponse.redirect(new URL("/admin?error=google_not_admin", baseUrl))
    res.headers.set("Cache-Control", "no-store")
    return res
  }

  const displayName = session.user.name || session.user.email
  const token = createAdminSessionToken(displayName)

  const response = NextResponse.redirect(new URL("/admin?google_login=1", baseUrl))
  response.headers.set("Cache-Control", "no-store")
  setAdminSessionCookie(response, token)

  return response
}
