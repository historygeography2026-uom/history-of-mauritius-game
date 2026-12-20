"use client"

import type React from "react"

import { useEffect, useState } from "react"
import { signIn } from "next-auth/react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, Info } from "lucide-react"
import { REGISTRATION_OPTIONS } from "@/lib/grades"

export const dynamic = 'force-dynamic'

const ADMIN_CONTACT_EMAIL = "historygeography2026@gmail.com"
const ADMIN_FACEBOOK_URL = "https://www.facebook.com/hgmauritius/"

const ACCOUNT_TYPES = REGISTRATION_OPTIONS

export default function SignUpPage() {
  const [step, setStep] = useState<"details" | "verify">("details")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [repeatPassword, setRepeatPassword] = useState("")
  const [fullName, setFullName] = useState("")
  const [grade, setGrade] = useState("")
  const [otp, setOtp] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [resendIn, setResendIn] = useState(0)
  const router = useRouter()

  // Countdown for the "resend code" button
  useEffect(() => {
    if (resendIn <= 0) return
    const t = window.setTimeout(() => setResendIn((s) => s - 1), 1000)
    return () => window.clearTimeout(t)
  }, [resendIn])

  const normalizedEmail = email.toLowerCase().trim()

  const requestCode = async () => {
    const response = await fetch("/api/auth/register/request-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: normalizedEmail, password, name: fullName.trim(), grade }),
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(data.error || "Could not send verification code")
    setResendIn(60)
  }

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setInfo(null)

    if (!grade) return setError("Please select Parent, Teacher, or Student")
    if (password !== repeatPassword) return setError("Passwords do not match")
    if (password.length < 8) return setError("Password must be at least 8 characters")

    setIsLoading(true)
    try {
      await requestCode()
      setStep("verify")
      setInfo(`We sent a 6-digit code to ${normalizedEmail}. Check your inbox (and spam folder).`)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "An error occurred")
    } finally {
      setIsLoading(false)
    }
  }

  const handleResend = async () => {
    setError(null)
    setIsLoading(true)
    try {
      await requestCode()
      setInfo(`A new code was sent to ${normalizedEmail}.`)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "An error occurred")
    } finally {
      setIsLoading(false)
    }
  }

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setIsLoading(true)
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: normalizedEmail, otp: otp.trim() }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || "Verification failed")

      if (data.requires_approval) {
        setStep("details")
        setInfo(null)
        router.push("/auth/login?registered=pending")
        return
      }

      const result = await signIn("credentials", { email: normalizedEmail, password, redirect: false })
      if (result?.ok) {
        router.push("/")
      } else {
        router.push("/auth/login?registered=1")
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "An error occurred")
    } finally {
      setIsLoading(false)
    }
  }

  const handleGoogleSignUp = async () => {
    setIsLoading(true)
    setError(null)
    try {
      await signIn("google", { callbackUrl: "/profile?welcome=1" })
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "An error occurred")
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-transparent flex items-center justify-center p-4 relative z-10">
      <div className="w-full max-w-md">
        <Link href="/">
          <Button className="kid-btn mb-4 bg-gradient-to-r from-secondary via-secondary/80 to-secondary text-white px-6 py-3">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back Home
          </Button>
        </Link>

        <Card className="kid-card border-green-400/40 bg-white/90 backdrop-blur-sm">
          <CardHeader className="text-center">
            <div className="text-5xl mb-2 animate-bounce-gentle emoji-icon">{step === "details" ? "🌟" : "📧"}</div>
            <CardTitle className="text-2xl kid-heading">
              {step === "details" ? <>Join the Adventure! <span className="emoji-icon">✨</span></> : "Check your email"}
            </CardTitle>
            <CardDescription>
              {step === "details" ? "Create your student account" : "Enter the 6-digit verification code sent to your email"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="mb-5 rounded-2xl border-2 border-amber-200/90 bg-gradient-to-br from-amber-50/95 to-orange-50/75 p-4 text-left space-y-1.5">
              <p className="text-sm font-extrabold text-amber-900 flex items-center gap-1.5">
                <Info className="h-4 w-4 shrink-0 text-amber-600" />
                Account Approval Notice
              </p>
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                After registering (via <span className="font-semibold text-slate-900">Google</span> or{" "}
                <span className="font-semibold text-slate-900">email</span>), your account will be activated once approved by the administrator.
                For activation or any issues, contact{" "}
                <a
                  href={`mailto:${ADMIN_CONTACT_EMAIL}`}
                  className="font-bold text-primary underline break-all"
                >
                  {ADMIN_CONTACT_EMAIL}
                </a>{" "}
                or message our{" "}
                <a
                  href={ADMIN_FACEBOOK_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-primary underline"
                >
                  Facebook page
                </a>.
              </p>
            </div>
            {step === "details" ? (
              <form onSubmit={handleSendCode}>
                <div className="flex flex-col gap-4">
                  <div className="grid gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full bg-transparent"
                      onClick={handleGoogleSignUp}
                      disabled={isLoading}
                    >
                      <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24">
                        <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                        <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                        <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                        <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                      </svg>
                      Sign up with Google
                    </Button>
                  </div>

                  <div className="relative">
                    <div className="absolute inset-0 flex items-center">
                      <span className="w-full border-t" />
                    </div>
                    <div className="relative flex justify-center text-xs uppercase">
                      <span className="bg-background px-2 text-muted-foreground">Or continue with email</span>
                    </div>
                  </div>

                  <div className="grid gap-2">
                    <Label htmlFor="fullName">Full Name</Label>
                    <Input id="fullName" type="text" placeholder="John Doe" required maxLength={100} value={fullName} onChange={(e) => setFullName(e.target.value)} />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="grade">Account Type</Label>
                    <select
                      id="grade"
                      required
                      value={grade}
                      onChange={(e) => setGrade(e.target.value)}
                      className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                    >
                      <option value="" disabled>Select Parent, Teacher, or Student</option>
                      {ACCOUNT_TYPES.map((g) => (
                        <option key={g.value} value={g.value}>{g.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="email">Email</Label>
                    <Input id="email" type="email" placeholder="john@example.com" required value={email} onChange={(e) => setEmail(e.target.value)} />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="password">Password</Label>
                    <Input id="password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="repeatPassword">Confirm Password</Label>
                    <Input id="repeatPassword" type="password" required value={repeatPassword} onChange={(e) => setRepeatPassword(e.target.value)} />
                  </div>
                  {error && <p className="text-sm text-red-500 bg-red-50 rounded-lg p-2 border border-red-200">⚠️ {error}</p>}
                  <Button type="submit" className="kid-btn w-full bg-gradient-to-r from-green-500 to-emerald-600 text-white py-3 text-lg" disabled={isLoading}>
                    {isLoading ? "Sending code... ⏳" : "📧 Send Verification Code"}
                  </Button>
                </div>
                <div className="mt-4 text-center text-sm">
                  Already have an account?{" "}
                  <Link href="/auth/login" className="underline underline-offset-4 text-primary font-semibold">
                    Login
                  </Link>
                </div>
              </form>
            ) : (
              <form onSubmit={handleVerify}>
                <div className="flex flex-col gap-4">
                  {info && <p className="text-sm text-emerald-700 bg-emerald-50 rounded-lg p-2 border border-emerald-200">✅ {info}</p>}
                  <div className="grid gap-2">
                    <Label htmlFor="otp">Verification Code</Label>
                    <Input
                      id="otp"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      placeholder="123456"
                      required
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      className="text-center text-2xl tracking-[0.5em] font-bold"
                    />
                  </div>
                  {error && <p className="text-sm text-red-500 bg-red-50 rounded-lg p-2 border border-red-200">⚠️ {error}</p>}
                  <Button type="submit" className="kid-btn w-full bg-gradient-to-r from-green-500 to-emerald-600 text-white py-3 text-lg" disabled={isLoading || otp.length !== 6}>
                    {isLoading ? "Verifying... ⏳" : "🚀 Verify & Create Account"}
                  </Button>
                  <div className="flex items-center justify-between text-sm">
                    <button
                      type="button"
                      onClick={() => { setStep("details"); setOtp(""); setError(null); setInfo(null) }}
                      className="text-slate-600 underline underline-offset-4"
                    >
                      ← Change details
                    </button>
                    <button
                      type="button"
                      onClick={handleResend}
                      disabled={isLoading || resendIn > 0}
                      className="text-primary font-semibold underline underline-offset-4 disabled:opacity-50 disabled:no-underline"
                    >
                      {resendIn > 0 ? `Resend code in ${resendIn}s` : "Resend code"}
                    </button>
                  </div>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
