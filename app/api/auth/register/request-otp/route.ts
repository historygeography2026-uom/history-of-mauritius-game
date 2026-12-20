import crypto from "crypto"
import { NextResponse } from "next/server"
import { pool } from "@/lib/db"
import { hashPassword } from "@/lib/auth-utils"
import { checkRateLimit, getClientIp } from "@/lib/rate-limit"
import { ensureSchema, parseRegistrationRole } from "@/lib/schema"
import { isMailerConfigured, sendOtpEmail } from "@/lib/mailer"
import { hashOtp, OTP_MINUTES_VALID } from "@/lib/otp"

const RESEND_COOLDOWN_SECONDS = 60
const OTP_LIMIT_PER_IP_PER_HOUR = 5

/**
 * Step 1 of registration: validate details, store them as a pending
 * registration and e-mail a 6-digit verification code.
 *
 * POST { name, email, password, grade }
 */
export async function POST(request: Request) {
  try {
    // Per-IP limit (5 OTP requests/hour per unique IP); other IPs/devices have independent buckets.
    const clientIp = getClientIp(request)
    if (!checkRateLimit(clientIp + ":register-otp", OTP_LIMIT_PER_IP_PER_HOUR, 60 * 60 * 1000)) {
      return NextResponse.json({ error: "Too many attempts. Please try again later." }, { status: 429 })
    }

    const body = await request.json().catch(() => ({}))
    const name = String(body?.name ?? "").trim()
    const email = String(body?.email ?? "").toLowerCase().trim()
    const password = String(body?.password ?? "")
    const grade = parseRegistrationRole(body?.grade)

    if (!name || !email || !password) {
      return NextResponse.json({ error: "Name, email and password are required" }, { status: 400 })
    }
    if (name.length > 100) {
      return NextResponse.json({ error: "Name is too long" }, { status: 400 })
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 255) {
      return NextResponse.json({ error: "Invalid email format" }, { status: 400 })
    }
    if (password.length < 8) {
      return NextResponse.json({ error: "Password must be at least 8 characters" }, { status: 400 })
    }
    if (!grade) {
      return NextResponse.json({ error: "Please select Parent, Teacher, or Student" }, { status: 400 })
    }

    if (!isMailerConfigured()) {
      console.error("[auth/register/request-otp] Email provider not configured (set BREVO_API_KEY + MAIL_FROM_EMAIL, or SMTP_*)")
      return NextResponse.json(
        { error: "Registration is temporarily unavailable (email service not configured). Please contact the administrator." },
        { status: 503 }
      )
    }

    await ensureSchema()

    const existing = await pool.query("SELECT id FROM users WHERE LOWER(email) = $1", [email])
    if (existing.rows.length > 0) {
      return NextResponse.json({ error: "An account with this email already exists. Please log in." }, { status: 400 })
    }

    // Resend cooldown
    const pending = await pool.query(
      "SELECT EXTRACT(EPOCH FROM (NOW() - last_sent_at)) AS age FROM email_otps WHERE email = $1",
      [email]
    )
    if (pending.rows[0] && Number(pending.rows[0].age) < RESEND_COOLDOWN_SECONDS) {
      const wait = Math.ceil(RESEND_COOLDOWN_SECONDS - Number(pending.rows[0].age))
      return NextResponse.json({ error: `Please wait ${wait} seconds before requesting a new code.` }, { status: 429 })
    }

    const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, "0")
    const passwordHash = await hashPassword(password)

    await pool.query(
      `INSERT INTO email_otps (email, code_hash, payload, attempts, expires_at, last_sent_at, created_at)
       VALUES ($1, $2, $3, 0, NOW() + ($4 || ' minutes')::interval, NOW(), NOW())
       ON CONFLICT (email) DO UPDATE SET
         code_hash = EXCLUDED.code_hash, payload = EXCLUDED.payload, attempts = 0,
         expires_at = EXCLUDED.expires_at, last_sent_at = NOW()`,
      [email, hashOtp(email, code), JSON.stringify({ name, grade, password_hash: passwordHash }), String(OTP_MINUTES_VALID)]
    )

    try {
      await sendOtpEmail(email, name, code, OTP_MINUTES_VALID)
    } catch (mailError) {
      console.error("[auth/register/request-otp] Failed to send email:", mailError)
      await pool.query("DELETE FROM email_otps WHERE email = $1", [email])
      return NextResponse.json(
        { error: "We could not send an email to this address. Please check it and try again." },
        { status: 502 }
      )
    }

    return NextResponse.json({ message: "Verification code sent", expires_in_minutes: OTP_MINUTES_VALID })
  } catch (error) {
    console.error("[auth/register/request-otp] Error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
