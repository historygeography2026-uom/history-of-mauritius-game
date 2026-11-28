import { NextRequest, NextResponse } from "next/server"
import { verifyAdminToken } from "@/lib/admin-auth"
import { SETTING_REQUIRE_APPROVAL, newUsersRequireApproval, setSetting } from "@/lib/app-settings"

/**
 * Admin settings controlling registration.
 * GET  -> { new_users_require_approval: boolean }
 * PUT  { new_users_require_approval: boolean }
 */
export async function GET(request: NextRequest) {
  const authError = verifyAdminToken(request)
  if (authError) return authError
  return NextResponse.json({ new_users_require_approval: await newUsersRequireApproval() })
}

export async function PUT(request: NextRequest) {
  const authError = verifyAdminToken(request)
  if (authError) return authError
  try {
    const body = await request.json()
    if (typeof body?.new_users_require_approval !== "boolean") {
      return NextResponse.json({ error: "new_users_require_approval must be a boolean" }, { status: 400 })
    }
    await setSetting(SETTING_REQUIRE_APPROVAL, String(body.new_users_require_approval))
    return NextResponse.json({ new_users_require_approval: body.new_users_require_approval })
  } catch (error) {
    console.error("[admin/settings] Error:", error)
    return NextResponse.json({ error: "Failed to save settings" }, { status: 500 })
  }
}
