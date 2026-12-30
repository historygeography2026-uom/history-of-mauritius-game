import { NextResponse } from "next/server"
import { pool } from "@/lib/db"
import { ensureSchema } from "@/lib/schema"
import { verifyAdminToken } from "@/lib/admin-auth"
import { sendMail, isMailerConfigured } from "@/lib/mailer"
import { SITE_URL } from "@/lib/seo"
import { formatMauritiusDateTime } from "@/lib/live/shared"
import { liveError, noStore, parseSessionId } from "@/lib/live/route-utils"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/**
 * Live invites share the Brevo daily allowance with sign-up / password OTP
 * emails (free plan: about 300/day). Keep a margin for OTPs.
 */
const DAILY_INVITE_CAP = 200
const MAX_PER_REQUEST = 50

async function sentToday(): Promise<number> {
  const r = await pool.query(
    `SELECT COUNT(*)::int AS n FROM live_invites
      WHERE status = 'sent'
        AND (sent_at AT TIME ZONE 'Indian/Mauritius')::date = (NOW() AT TIME ZONE 'Indian/Mauritius')::date`
  )
  return r.rows[0]?.n ?? 0
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)
}

/** GET - remaining invite quota today. */
export async function GET(request: Request) {
  const authError = verifyAdminToken(request)
  if (authError) return authError
  try {
    await ensureSchema()
    const used = await sentToday()
    return noStore({ used, cap: DAILY_INVITE_CAP, remaining: Math.max(0, DAILY_INVITE_CAP - used), mailer: isMailerConfigured() })
  } catch (e) {
    return liveError(e)
  }
}

/** POST { emails: string[] | string } - send email invitations (Brevo). */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const authError = verifyAdminToken(request)
  if (authError) return authError
  const id = parseSessionId((await params).id)
  if (!id) return NextResponse.json({ error: "Invalid session" }, { status: 400 })
  try {
    await ensureSchema()
    if (!isMailerConfigured()) return NextResponse.json({ error: "Email sending is not configured." }, { status: 503 })
    const body = await request.json().catch(() => ({}))
    const raw: string[] = Array.isArray(body?.emails) ? body.emails : String(body?.emails ?? "").split(/[\s,;]+/)
    const emails = Array.from(
      new Set(raw.map((e) => String(e).trim().toLowerCase()).filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)))
    )
    if (!emails.length) return NextResponse.json({ error: "No valid email addresses." }, { status: 400 })
    if (emails.length > MAX_PER_REQUEST) {
      return NextResponse.json({ error: `Send at most ${MAX_PER_REQUEST} invitations at a time.` }, { status: 400 })
    }
    const remaining = DAILY_INVITE_CAP - (await sentToday())
    if (emails.length > remaining) {
      return NextResponse.json(
        { error: `Daily email limit: only ${Math.max(0, remaining)} invitations left today. Use the WhatsApp link instead.` },
        { status: 429 }
      )
    }
    const s = (await pool.query(`SELECT title, pin, require_pin, scheduled_at, status FROM live_sessions WHERE id = $1`, [id])).rows[0]
    if (!s) return NextResponse.json({ error: "Not found" }, { status: 404 })
    if (s.status === "ended" || s.status === "cancelled") {
      return NextResponse.json({ error: "This session is already finished." }, { status: 409 })
    }
    const link = `${SITE_URL}/live/${s.pin}`
    const when = formatMauritiusDateTime(s.scheduled_at)
    const subject = `Live Quiz invitation: ${s.title}`
    const pinBlock = s.require_pin !== false
      ? `<p style="font-size:28px;letter-spacing:6px;font-weight:bold;margin:0 0 16px">PIN ${s.pin}</p>`
      : `<p style="font-size:14px;font-weight:bold;color:#059669;margin:0 0 16px">Open Live Session - No PIN needed (just log in and click Join!)</p>`
    const html = `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;border-radius:16px;background:#f5f3ff">
      <h2 style="color:#5b21b6;margin:0 0 8px">You are invited to a Live Quiz!</h2>
      <p style="font-size:16px;margin:0 0 4px"><b>${escapeHtml(s.title)}</b></p>
      <p style="margin:0 0 16px;color:#334155">Starts: ${escapeHtml(when)} (Mauritius time)</p>
      ${pinBlock}
      <a href="${link}" style="display:inline-block;background:#7c3aed;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:bold">Join the Live Quiz</a>
      <p style="color:#64748b;font-size:12px;margin-top:20px">PSAC Learning Hub - grade6hg.com. Log in with your account to play.</p>
    </div>`
    const text = s.require_pin !== false
      ? `You are invited to a Live Quiz: ${s.title}\nStarts: ${when} (Mauritius time)\nPIN: ${s.pin}\nJoin: ${link}`
      : `You are invited to an Open Live Quiz (no PIN needed): ${s.title}\nStarts: ${when} (Mauritius time)\nJoin directly: ${link}`

    let sent = 0
    const failed: string[] = []
    for (const email of emails) {
      try {
        await sendMail(email, subject, html, text)
        sent++
        await pool.query(`INSERT INTO live_invites (session_id, email, status) VALUES ($1, $2, 'sent')`, [id, email])
      } catch (err) {
        failed.push(email)
        await pool.query(`INSERT INTO live_invites (session_id, email, status) VALUES ($1, $2, 'failed')`, [id, email]).catch(() => {})
      }
    }
    return noStore({ sent, failed })
  } catch (e) {
    return liveError(e)
  }
}
