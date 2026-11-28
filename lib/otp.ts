import crypto from "crypto"

/** Registration OTP helpers (shared by request-otp and register routes). */
export const OTP_MINUTES_VALID = 10
export const OTP_MAX_ATTEMPTS = 5

export function hashOtp(email: string, code: string) {
  const secret = process.env.NEXTAUTH_SECRET || "otp-secret"
  return crypto.createHmac("sha256", secret).update(`${email}:${code}`).digest("hex")
}

export function otpMatches(email: string, code: string, storedHash: string) {
  const a = Buffer.from(hashOtp(email, code))
  const b = Buffer.from(String(storedHash))
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}
