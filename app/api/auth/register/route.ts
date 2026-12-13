import { NextResponse } from "next/server"
import { pool } from "@/lib/db"
import { checkRateLimit, getClientIp } from "@/lib/rate-limit"
import { ensureSchema, parseGrade } from "@/lib/schema"
import { otpMatches, OTP_MAX_ATTEMPTS } from "@/lib/otp"
import { newUsersRequireApproval } from "@/lib/app-settings"
import { getDefaultActiveUntil } from "@/lib/account-access"
import { isAdminEmail } from "@/lib/admin-auth"

/**
 * Step 2 of registration: verify the e-mailed OTP and create the account.
 * (Step 1 is POST /api/auth/register/request-otp.)
 *
 * POST { email, otp }
 */
export async function POST(request: Request) {
  try {
    const clientIp = getClientIp(request)
    if (!checkRateLimit(clientIp + ":register", 20, 60 * 60 * 1000)) {
      return NextResponse.json(
        { error: "Too many registration attempts. Please try again later." },
        { status: 429 }
      )
    }

    const body = await request.json().catch(() => ({}))
    const email = String(body?.email ?? "").toLowerCase().trim()
    const otp = String(body?.otp ?? "").replace(/\s+/g, "")

    if (!email || !/^\d{6}$/.test(otp)) {
      return NextResponse.json({ error: "Please enter the 6-digit code sent to your email." }, { status: 400 })
    }

    await ensureSchema()

    const pendingRes = await pool.query(
      "SELECT code_hash, payload, attempts, (expires_at < NOW()) AS expired FROM email_otps WHERE email = $1",
      [email]
    )
    const pending = pendingRes.rows[0]
    if (!pending) {
      return NextResponse.json({ error: "No pending registration for this email. Please request a new code." }, { status: 400 })
    }
    if (pending.expired) {
      await pool.query("DELETE FROM email_otps WHERE email = $1", [email])
      return NextResponse.json({ error: "This code has expired. Please request a new one." }, { status: 400 })
    }
    if (Number(pending.attempts) >= OTP_MAX_ATTEMPTS) {
      await pool.query("DELETE FROM email_otps WHERE email = $1", [email])
      return NextResponse.json({ error: "Too many wrong codes. Please request a new one." }, { status: 400 })
    }

    if (!otpMatches(email, otp, pending.code_hash)) {
      await pool.query("UPDATE email_otps SET attempts = attempts + 1 WHERE email = $1", [email])
      const left = OTP_MAX_ATTEMPTS - Number(pending.attempts) - 1
      return NextResponse.json(
        { error: left > 0 ? `Incorrect code. ${left} attempt(s) left.` : "Incorrect code. Please request a new one." },
        { status: 400 }
      )
    }

    const payload = typeof pending.payload === "string" ? JSON.parse(pending.payload) : pending.payload
    const admin = isAdminEmail(email)
    const isActive = admin ? true : !(await newUsersRequireApproval())
    const activeUntil = admin ? null : getDefaultActiveUntil()

    const result = await pool.query(
      `INSERT INTO users (email, name, password_hash, grade, is_active, active_until, email_verified, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6::date, NOW(), NOW(), NOW())
       ON CONFLICT (email) DO NOTHING
       RETURNING id, email, name, grade, is_active, TO_CHAR(active_until, 'YYYY-MM-DD') AS active_until`,
      [email, payload.name, payload.password_hash, parseGrade(payload.grade), isActive, activeUntil]
    )

    await pool.query("DELETE FROM email_otps WHERE email = $1", [email])

    if (result.rows.length === 0) {
      return NextResponse.json({ error: "User with this email already exists" }, { status: 400 })
    }

    const newUser = result.rows[0]
    return NextResponse.json(
      {
        message: newUser.is_active
          ? "Account created successfully"
          : "Account created. It will be activated once the administrator approves it.",
        requires_approval: !newUser.is_active,
        user: { id: newUser.id, email: newUser.email, name: newUser.name, grade: newUser.grade },
      },
      { status: 201 }
    )
  } catch (error) {
    console.error("[auth/register] Error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
