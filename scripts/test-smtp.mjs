/**
 * Quick Email OTP provider test script (supports Brevo HTTPS API and SMTP fallback).
 * Usage:
 *   node scripts/test-smtp.mjs                     # verifies provider credentials/account
 *   node scripts/test-smtp.mjs someone@email.com   # verifies + sends a sample OTP email
 */
import dotenv from "dotenv"
import nodemailer from "nodemailer"

dotenv.config({ path: ".env.local" })
dotenv.config()

const testRecipient = process.argv[2]
const brevoKey = process.env.BREVO_API_KEY?.trim()
const fromEmail = (process.env.MAIL_FROM_EMAIL || process.env.SMTP_USER || "").trim()
const fromName = (process.env.MAIL_FROM_NAME || "Mauritius Learning Hub").trim()

if (brevoKey) {
  if (!fromEmail) {
    console.error("❌ BREVO_API_KEY is set, but MAIL_FROM_EMAIL is missing in .env.local")
    process.exit(1)
  }

  try {
    const accRes = await fetch("https://api.brevo.com/v3/account", {
      headers: { "api-key": brevoKey, accept: "application/json" },
    })
    if (!accRes.ok) {
      const txt = await accRes.text().catch(() => "")
      throw new Error(`Brevo account check failed (${accRes.status}): ${txt}`)
    }
    const acc = await accRes.json()
    console.log(`✅ Brevo API key valid! Account: ${acc.email || "verified"} (sender: ${fromName} <${fromEmail}>)`)

    if (testRecipient) {
      const sampleCode = "123456"
      const sendRes = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "api-key": brevoKey,
          "content-type": "application/json",
          accept: "application/json",
        },
        body: JSON.stringify({
          sender: { email: fromEmail, name: fromName },
          to: [{ email: testRecipient }],
          subject: `${sampleCode} is your Mauritius Learning Hub test verification code`,
          textContent: `Brevo OTP test succeeded! Sample code: ${sampleCode}`,
          htmlContent: `<div style="font-family:Arial,sans-serif;padding:20px"><h2>Brevo OTP Test Succeeded ✅</h2><p>Your sample code is: <strong style="font-size:24px;letter-spacing:4px">${sampleCode}</strong></p></div>`,
        }),
      })
      if (!sendRes.ok) {
        const txt = await sendRes.text().catch(() => "")
        throw new Error(`Brevo send failed (${sendRes.status}): ${txt}`)
      }
      const sent = await sendRes.json().catch(() => ({}))
      console.log(`✅ Test OTP email sent to ${testRecipient} (messageId: ${sent.messageId || "ok"})`)
    }
  } catch (err) {
    console.error("❌ Brevo verification failed:", err?.message || err)
    process.exit(1)
  }
} else {
  const host = process.env.SMTP_HOST
  const port = Number(process.env.SMTP_PORT || 465)
  const user = process.env.SMTP_USER
  const pass = process.env.SMTP_PASS
  const from = process.env.SMTP_FROM || user

  if (!host || !user || !pass) {
    console.error("❌ Missing BREVO_API_KEY (recommended) or SMTP_HOST/SMTP_USER/SMTP_PASS in .env.local")
    process.exit(1)
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  })

  try {
    await transporter.verify()
    console.log(`✅ SMTP connection & login succeeded (${host}:${port} as ${user})`)

    if (testRecipient) {
      const sampleCode = "123456"
      await transporter.sendMail({
        from,
        to: testRecipient,
        subject: `${sampleCode} is your Mauritius Learning Hub test verification code`,
        text: `SMTP test succeeded! Sample OTP code: ${sampleCode}`,
        html: `<p><strong>SMTP test succeeded!</strong> Sample OTP code: <code>${sampleCode}</code></p>`,
      })
      console.log(`✅ Test OTP email sent to ${testRecipient}`)
    }
  } catch (err) {
    console.error("❌ SMTP verification failed:", err?.message || err)
    process.exit(1)
  }
}
