import nodemailer from "nodemailer"

/**
 * Outgoing e-mail (registration OTP codes).
 *
 * Recommended (HTTPS API — no Gmail blocking, no SMTP port issues on Render):
 *   BREVO_API_KEY=xkeysib-...
 *   MAIL_FROM_EMAIL=historygeography2026@gmail.com
 *   MAIL_FROM_NAME=PSAC Learning Hub
 *
 * Optional SMTP fallback:
 *   SMTP_HOST=smtp-relay.brevo.com (or smtp.gmail.com)
 *   SMTP_PORT=587 (or 465)
 *   SMTP_USER=...
 *   SMTP_PASS=...
 *   SMTP_FROM="PSAC Learning Hub <historygeography2026@gmail.com>"
 */

function getBrevoSender() {
  const email = (process.env.MAIL_FROM_EMAIL || process.env.SMTP_USER || "").trim()
  const rawName = (process.env.MAIL_FROM_NAME || "").trim()
  const name = !rawName || rawName.toLowerCase() === "mauritius learning hub" ? "PSAC Learning Hub" : rawName
  return { email, name }
}

export function isBrevoConfigured(): boolean {
  return Boolean(process.env.BREVO_API_KEY?.trim() && getBrevoSender().email)
}

export function isSmtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS)
}

export function isMailerConfigured(): boolean {
  return isBrevoConfigured() || isSmtpConfigured()
}

let transporter: nodemailer.Transporter | null = null

function getTransporter() {
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT || 465)
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    })
  }
  return transporter
}

async function sendViaBrevo(to: string, subject: string, html: string, text: string) {
  const apiKey = process.env.BREVO_API_KEY!.trim()
  const sender = getBrevoSender()

  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "api-key": apiKey,
      "content-type": "application/json",
      accept: "application/json",
    },
    body: JSON.stringify({
      sender,
      to: [{ email: to }],
      subject,
      htmlContent: html,
      textContent: text,
    }),
  })

  if (!response.ok) {
    const errBody = await response.text().catch(() => "")
    throw new Error(`Brevo API error (${response.status}): ${errBody || response.statusText}`)
  }
}

export async function sendMail(to: string, subject: string, html: string, text: string) {
  if (isBrevoConfigured()) {
    await sendViaBrevo(to, subject, html, text)
    return
  }
  if (isSmtpConfigured()) {
    await getTransporter().sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to,
      subject,
      text,
      html,
    })
    return
  }
  throw new Error("Email provider is not configured (set BREVO_API_KEY + MAIL_FROM_EMAIL, or SMTP_* variables)")
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string))
}

export async function sendOtpEmail(to: string, name: string, code: string, minutesValid: number) {
  const safeName = escapeHtml(name || "there")
  const subject = `${code} is your PSAC Learning Hub verification code`
  const text = `Hello ${name || "there"},\n\nYour verification code is: ${code}\n\nIt expires in ${minutesValid} minutes. If you did not try to create an account, you can ignore this e-mail.`
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px">
      <h2 style="color:#0f172a;margin-top:0">Verify your e-mail</h2>
      <p>Hello ${safeName},</p>
      <p>Use this code to finish creating your PSAC Learning Hub account:</p>
      <p style="font-size:32px;font-weight:bold;letter-spacing:8px;text-align:center;background:#f1f5f9;padding:16px;border-radius:8px;color:#0f172a">${code}</p>
      <p style="color:#64748b;font-size:13px">The code expires in ${minutesValid} minutes. If you did not try to create an account, you can ignore this e-mail.</p>
    </div>`
  await sendMail(to, subject, html, text)
}

export async function sendPasswordResetOtpEmail(to: string, name: string, code: string, minutesValid: number) {
  const safeName = escapeHtml(name || "there")
  const subject = `${code} is your PSAC Learning Hub password reset code`
  const text = `Hello ${name || "there"},\n\nYour password reset code is: ${code}\n\nType this 6-digit code back on the website to choose a new password. It expires in ${minutesValid} minutes.\n\nIf you did not ask to reset your password, you can safely ignore this e-mail.`
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:24px;border:1px solid #e2e8f0;border-radius:16px;background:#ffffff">
      <h2 style="color:#0f172a;margin-top:0;font-size:22px">🔑 Reset Your Password</h2>
      <p style="color:#334155;font-size:15px">Hello ${safeName},</p>
      <p style="color:#334155;font-size:15px">Type this 6-digit code back on the PSAC Learning Hub website to pick a new password:</p>
      <p style="font-size:36px;font-weight:bold;letter-spacing:10px;text-align:center;background:#fffbeb;border:2px solid #fde68a;padding:18px;border-radius:12px;color:#92400e;margin:20px 0">${code}</p>
      <p style="color:#64748b;font-size:13px;line-height:1.5">This code works for <strong>${minutesValid} minutes</strong>. If you did not ask for a new password, you can safely ignore this e-mail — your current password will stay the same.</p>
    </div>`
  await sendMail(to, subject, html, text)
}
