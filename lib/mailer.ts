import nodemailer from "nodemailer"

/**
 * Outgoing e-mail (registration OTP codes).
 *
 * Configure with environment variables, e.g. for the project Gmail account
 * (requires a Google "App password", not the normal Gmail password):
 *   SMTP_HOST=smtp.gmail.com
 *   SMTP_PORT=465
 *   SMTP_USER=historygeography2026@gmail.com
 *   SMTP_PASS=<16-character app password>
 *   SMTP_FROM="Mauritius Learning Hub <historygeography2026@gmail.com>"
 */

export function isMailerConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS)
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

export async function sendMail(to: string, subject: string, html: string, text: string) {
  if (!isMailerConfigured()) {
    throw new Error("SMTP is not configured")
  }
  await getTransporter().sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to,
    subject,
    text,
    html,
  })
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string))
}

export async function sendOtpEmail(to: string, name: string, code: string, minutesValid: number) {
  const safeName = escapeHtml(name || "there")
  const subject = `${code} is your Mauritius Learning Hub verification code`
  const text = `Hello ${name || "there"},\n\nYour verification code is: ${code}\n\nIt expires in ${minutesValid} minutes. If you did not try to create an account, you can ignore this e-mail.`
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px">
      <h2 style="color:#0f172a;margin-top:0">Verify your e-mail</h2>
      <p>Hello ${safeName},</p>
      <p>Use this code to finish creating your Mauritius Learning Hub account:</p>
      <p style="font-size:32px;font-weight:bold;letter-spacing:8px;text-align:center;background:#f1f5f9;padding:16px;border-radius:8px;color:#0f172a">${code}</p>
      <p style="color:#64748b;font-size:13px">The code expires in ${minutesValid} minutes. If you did not try to create an account, you can ignore this e-mail.</p>
    </div>`
  await sendMail(to, subject, html, text)
}
