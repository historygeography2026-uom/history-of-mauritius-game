import crypto from "crypto"
import { NextRequest, NextResponse } from "next/server"
import { pool } from "@/lib/db"
import { hashPassword } from "@/lib/auth-utils"
import { checkRateLimit, getClientIp } from "@/lib/rate-limit"
import { ensureSchema } from "@/lib/schema"
import { isMailerConfigured, sendPasswordResetOtpEmail } from "@/lib/mailer"
import { hashOtp, otpMatches, OTP_MAX_ATTEMPTS, OTP_MINUTES_VALID } from "@/lib/otp"

const RESEND_COOLDOWN_SECONDS = 60
const REQUEST_LIMIT_PER_IP_PER_HOUR = 5
const VERIFY_LIMIT_PER_IP_PER_HOUR = 15

// Namespace HMAC input so registration OTPs can never be used for password reset
const resetOtpKey = (email: string) => `reset:${email}`

/**
 * Step 1 — POST /api/auth/forgot-password
 * Body: { email }
 * Sends a 6-digit password reset code via Brevo to an existing Email/Password student account.
 */
export async function POST(request: NextRequest) {
  try {
    const clientIp = getClientIp(request)
    if (!checkRateLimit(clientIp + ":forgot-password", REQUEST_LIMIT_PER_IP_PER_HOUR, 60 * 60 * 1000)) {
      return NextResponse.json(
        { error: "Too many code requests. Please wait a little while and try again." },
        { status: 429 }
      )
    }

    const body = await request.json().catch(() => ({}))
    const email = String(body?.email ?? "").toLowerCase().trim()

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 255) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      )
    }

    if (!isMailerConfigured()) {
      console.error("[auth/forgot-password] Email provider not configured")
      return NextResponse.json(
        { error: "Email service is temporarily unavailable. Please contact the administrator." },
        { status: 503 }
      )
    }

    await ensureSchema()

    const userRes = await pool.query(
      `SELECT id, name, (password_hash IS NOT NULL) AS has_password
       FROM users
       WHERE LOWER(email) = $1
       LIMIT 1`,
      [email]
    )

    if (userRes.rows.length === 0) {
      return NextResponse.json(
        { error: "We couldn't find an account with that email. Check the spelling or sign up first!" },
        { status: 404 }
      )
    }

    const user = userRes.rows[0]
    if (!user.has_password) {
      return NextResponse.json(
        {
          code: "google_account",
          error: "This email uses Google Sign-In! Go back to Login and tap 'Continue with Google' — you don't need a password.",
        },
        { status: 400 }
      )
    }

    // Resend cooldown per email
    const pending = await pool.query(
      "SELECT EXTRACT(EPOCH FROM (NOW() - last_sent_at)) AS age FROM password_reset_otps WHERE email = $1",
      [email]
    )
    if (pending.rows[0] && Number(pending.rows[0].age) < RESEND_COOLDOWN_SECONDS) {
      const wait = Math.ceil(RESEND_COOLDOWN_SECONDS - Number(pending.rows[0].age))
      return NextResponse.json(
        { error: `Please wait ${wait} seconds before asking for a new code.` },
        { status: 429 }
      )
    }

    const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, "0")

    await pool.query(
      `INSERT INTO password_reset_otps (email, code_hash, attempts, expires_at, last_sent_at, created_at)
       VALUES ($1, $2, 0, NOW() + ($3 || ' minutes')::interval, NOW(), NOW())
       ON CONFLICT (email) DO UPDATE SET
         code_hash = EXCLUDED.code_hash,
         attempts = 0,
         expires_at = EXCLUDED.expires_at,
         last_sent_at = NOW()`,
      [email, hashOtp(resetOtpKey(email), code), String(OTP_MINUTES_VALID)]
    )

    try {
      await sendPasswordResetOtpEmail(email, user.name || "", code, OTP_MINUTES_VALID)
    } catch (mailError) {
      console.error("[auth/forgot-password] Failed to send reset code email:", mailError)
      await pool.query("DELETE FROM password_reset_otps WHERE email = $1", [email])
      return NextResponse.json(
        { error: "We could not send an email right now. Please try again in a moment." },
        { status: 502 }
      )
    }

    return NextResponse.json({
      message: "Reset code sent! Check your inbox (and spam folder).",
      expires_in_minutes: OTP_MINUTES_VALID,
    })
  } catch (error) {
    console.error("[auth/forgot-password POST] Error:", error)
    return NextResponse.json(
      { error: "Something went wrong. Please try again." },
      { status: 500 }
    )
  }
}

/**
 * Step 2 — PUT /api/auth/forgot-password
 * Body: { email, otp, newPassword }
 * Verifies the 6-digit code and saves the student's new password.
 */
export async function PUT(request: NextRequest) {
  try {
    const clientIp = getClientIp(request)
    if (!checkRateLimit(clientIp + ":reset-password-verify", VERIFY_LIMIT_PER_IP_PER_HOUR, 60 * 60 * 1000)) {
      return NextResponse.json(
        { error: "Too many attempts. Please wait a little while and try again." },
        { status: 429 }
      )
    }

    const body = await request.json().catch(() => ({}))
    const email = String(body?.email ?? "").toLowerCase().trim()
    const otp = String(body?.otp ?? "").replace(/\s+/g, "")
    const newPassword = String(body?.newPassword ?? "")

    if (!email || !/^\d{6}$/.test(otp)) {
      return NextResponse.json(
        { error: "Please enter the 6-digit code sent to your email." },
        { status: 400 }
      )
    }
    if (newPassword.length < 8) {
      return NextResponse.json(
        { error: "Your new password must be at least 8 characters long." },
        { status: 400 }
      )
    }
    if (newPassword.length > 128) {
      return NextResponse.json(
        { error: "Password is too long." },
        { status: 400 }
      )
    }

    await ensureSchema()

    const pendingRes = await pool.query(
      "SELECT code_hash, attempts, (expires_at < NOW()) AS expired FROM password_reset_otps WHERE email = $1",
      [email]
    )
    const pending = pendingRes.rows[0]

    if (!pending) {
      return NextResponse.json(
        { error: "No reset code found for this email. Please ask for a new code." },
        { status: 400 }
      )
    }
    if (pending.expired) {
      await pool.query("DELETE FROM password_reset_otps WHERE email = $1", [email])
      return NextResponse.json(
        { error: "This code has expired. Tap 'Resend code' to get a fresh one." },
        { status: 400 }
      )
    }
    if (Number(pending.attempts) >= OTP_MAX_ATTEMPTS) {
      await pool.query("DELETE FROM password_reset_otps WHERE email = $1", [email])
      return NextResponse.json(
        { error: "Too many wrong codes. Please tap 'Resend code' for a new one." },
        { status: 400 }
      )
    }

    if (!otpMatches(resetOtpKey(email), otp, pending.code_hash)) {
      await pool.query("UPDATE password_reset_otps SET attempts = attempts + 1 WHERE email = $1", [email])
      const left = OTP_MAX_ATTEMPTS - Number(pending.attempts) - 1
      return NextResponse.json(
        {
          error:
            left > 0
              ? `That code didn't match. You have ${left} ${left === 1 ? "try" : "tries"} left.`
              : "That code didn't match. Please tap 'Resend code' for a new one.",
        },
        { status: 400 }
      )
    }

    const passwordHash = await hashPassword(newPassword)
    const updated = await pool.query(
      `UPDATE users
          SET password_hash = $1,
              updated_at = NOW()
        WHERE LOWER(email) = $2 AND password_hash IS NOT NULL
        RETURNING id`,
      [passwordHash, email]
    )

    await pool.query("DELETE FROM password_reset_otps WHERE email = $1", [email])

    if (updated.rows.length === 0) {
      return NextResponse.json(
        { error: "This account uses Google Sign-In and does not have a password." },
        { status: 400 }
      )
    }

    return NextResponse.json({
      message: "Your new password is saved! You can log in now.",
    })
  } catch (error) {
    console.error("[auth/forgot-password PUT] Error:", error)
    return NextResponse.json(
      { error: "Something went wrong. Please try again." },
      { status: 500 }
    )
  }
}
