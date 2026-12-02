"use client"

import type React from "react"
import { useEffect, useState } from "react"
import Link from "next/link"
import { ArrowLeft, CheckCircle2, Eye, EyeOff, KeyRound, Mail } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export const dynamic = "force-dynamic"

const ADMIN_CONTACT_EMAIL = "historygeography2026@gmail.com"
const ADMIN_FACEBOOK_URL = "https://www.facebook.com/hgmauritius/"

export default function ForgotPasswordPage() {
  const [step, setStep] = useState<"email" | "reset" | "done">("email")
  const [email, setEmail] = useState("")
  const [otp, setOtp] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isGoogleAccount, setIsGoogleAccount] = useState(false)
  const [info, setInfo] = useState<string | null>(null)
  const [resendIn, setResendIn] = useState(0)

  useEffect(() => {
    if (resendIn <= 0) return
    const t = window.setTimeout(() => setResendIn((s) => s - 1), 1000)
    return () => window.clearTimeout(t)
  }, [resendIn])

  const normalizedEmail = email.toLowerCase().trim()

  const requestResetCode = async () => {
    const res = await fetch("/api/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: normalizedEmail }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      setIsGoogleAccount(data.code === "google_account")
      throw new Error(data.error || "Could not send reset code. Please try again.")
    }
    setIsGoogleAccount(false)
    setResendIn(60)
  }

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setInfo(null)
    setIsGoogleAccount(false)

    if (!normalizedEmail) {
      setError("Please type your email address.")
      return
    }

    setIsLoading(true)
    try {
      await requestResetCode()
      setStep("reset")
      setInfo(`We sent a 6-digit code to ${normalizedEmail}. Check your inbox (and spam folder)!`)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.")
    } finally {
      setIsLoading(false)
    }
  }

  const handleResend = async () => {
    setError(null)
    setIsLoading(true)
    try {
      await requestResetCode()
      setInfo(`A fresh 6-digit code was sent to ${normalizedEmail}!`)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not resend code.")
    } finally {
      setIsLoading(false)
    }
  }

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (otp.length !== 6) {
      setError("Please enter all 6 digits from your email.")
      return
    }
    if (newPassword.length < 8) {
      setError("Your new password needs at least 8 characters.")
      return
    }
    if (newPassword !== confirmPassword) {
      setError("The two passwords do not match. Try typing them again!")
      return
    }

    setIsLoading(true)
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: normalizedEmail,
          otp: otp.trim(),
          newPassword,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.error || "Could not save your new password. Please try again.")
      }
      setStep("done")
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.")
    } finally {
      setIsLoading(false)
    }
  }

  const passwordLongEnough = newPassword.length >= 8
  const passwordsMatch = confirmPassword.length > 0 && newPassword === confirmPassword

  return (
    <div className="min-h-screen bg-transparent flex items-center justify-center p-4 relative z-10">
      <div className="w-full max-w-md">
        <Link href="/auth/login">
          <Button className="kid-btn mb-4 bg-gradient-to-r from-secondary via-secondary/80 to-secondary text-white font-bold px-6 py-3">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Login
          </Button>
        </Link>

        {step === "done" ? (
          <Card className="kid-card overflow-hidden border-2 border-emerald-300/80 bg-white/95 shadow-2xl backdrop-blur-sm">
            <div className="h-2 w-full bg-gradient-to-r from-emerald-400 via-teal-500 to-cyan-500" />
            <CardContent className="p-7 sm:p-9 text-center flex flex-col items-center gap-5">
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-emerald-100 to-teal-100 text-emerald-600 ring-8 ring-emerald-50 shadow-inner">
                <CheckCircle2 className="h-10 w-10" />
              </div>
              <div className="space-y-2">
                <h1 className="text-3xl font-extrabold kid-heading text-slate-900">
                  Password Updated! 🎉
                </h1>
                <p className="text-base text-slate-700 leading-relaxed font-medium">
                  Awesome! Your new password is saved and ready to use.
                </p>
              </div>
              <Link href="/auth/login?reset=1" className="w-full">
                <Button className="kid-btn w-full bg-gradient-to-r from-emerald-500 to-teal-600 text-white py-3.5 text-lg font-bold shadow-lg">
                  🚀 Go to Login
                </Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <Card className="kid-card overflow-hidden border-2 border-amber-300/70 bg-white/95 shadow-xl backdrop-blur-sm">
            <div className="h-2 w-full bg-gradient-to-r from-amber-400 via-orange-500 to-yellow-500" />
            <CardHeader className="text-center pb-3">
              {/* Simple 2-step indicator */}
              <div className="flex items-center justify-center gap-2 mb-3 text-xs font-bold">
                <span
                  className={`rounded-full px-3 py-1 ${
                    step === "email"
                      ? "bg-amber-500 text-white shadow-xs"
                      : "bg-emerald-100 text-emerald-700"
                  }`}
                >
                  {step === "email" ? "1. Your Email" : "✓ 1. Email Sent"}
                </span>
                <span className="text-slate-300">→</span>
                <span
                  className={`rounded-full px-3 py-1 ${
                    step === "reset"
                      ? "bg-amber-500 text-white shadow-xs"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  2. New Password
                </span>
              </div>

              <div className="mx-auto mb-2 flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-600 shadow-inner">
                {step === "email" ? <KeyRound className="h-7 w-7" /> : <Mail className="h-7 w-7" />}
              </div>
              <CardTitle className="kid-heading text-2xl sm:text-3xl text-slate-900">
                {step === "email" ? "Forgot Password?" : "Check Your Email!"}
              </CardTitle>
              <CardDescription className="text-sm sm:text-base text-slate-600">
                {step === "email"
                  ? "No worries! Type your email and we will send you a 6-digit code."
                  : "Enter the 6-digit code from your email and choose a new password."}
              </CardDescription>
            </CardHeader>

            <CardContent>
              {step === "email" ? (
                <form onSubmit={handleSendCode} className="space-y-4">
                  <div className="grid gap-2">
                    <Label htmlFor="reset-email" className="text-base font-bold text-slate-800">
                      Your Email Address
                    </Label>
                    <Input
                      id="reset-email"
                      type="email"
                      placeholder="name@example.com"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="h-12 text-base"
                    />
                  </div>

                  {error && (
                    <div
                      className={`rounded-xl p-3.5 text-sm leading-relaxed border-2 ${
                        isGoogleAccount
                          ? "bg-blue-50 border-blue-200 text-blue-900"
                          : "bg-red-50 border-red-200 text-red-700"
                      }`}
                    >
                      <p className="font-semibold">
                        {isGoogleAccount ? "💡 " : "⚠️ "}
                        {error}
                      </p>
                      {isGoogleAccount && (
                        <Link
                          href="/auth/login"
                          className="mt-2 inline-block font-bold text-blue-700 underline underline-offset-4"
                        >
                          → Go to Login &amp; tap Continue with Google
                        </Link>
                      )}
                    </div>
                  )}

                  <Button
                    type="submit"
                    disabled={isLoading}
                    className="kid-btn w-full bg-gradient-to-r from-amber-500 to-orange-600 text-white py-3.5 text-lg font-bold shadow-md"
                  >
                    {isLoading ? "Sending code... ⏳" : "📧 Send Reset Code"}
                  </Button>

                  <div className="rounded-xl bg-sky-50 border border-sky-200 px-3.5 py-2.5 text-xs sm:text-sm text-sky-900 leading-relaxed">
                    💡 <strong>Signed up with Google?</strong> You don&apos;t need a password — just go back to Login and tap{" "}
                    <strong>Continue with Google</strong>.
                  </div>
                </form>
              ) : (
                <form onSubmit={handleResetPassword} className="space-y-4">
                  {info && (
                    <div className="rounded-xl bg-emerald-50 border-2 border-emerald-200 p-3 text-sm text-emerald-800 font-medium leading-relaxed">
                      ✅ {info}
                    </div>
                  )}

                  <div className="grid gap-1.5">
                    <Label htmlFor="reset-otp" className="text-base font-bold text-slate-800">
                      1. 6-Digit Code from Email
                    </Label>
                    <Input
                      id="reset-otp"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      placeholder="123456"
                      required
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      className="h-14 text-center text-2xl tracking-[0.5em] font-extrabold"
                    />
                  </div>

                  <div className="grid gap-1.5">
                    <Label htmlFor="new-password" className="text-base font-bold text-slate-800">
                      2. Choose a New Password
                    </Label>
                    <div className="relative">
                      <Input
                        id="new-password"
                        type={showPassword ? "text" : "password"}
                        placeholder="At least 8 characters"
                        required
                        minLength={8}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="h-12 pr-12 text-base"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 p-1"
                      >
                        {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                      </button>
                    </div>
                    <p
                      className={`text-xs font-semibold ${
                        newPassword.length === 0
                          ? "text-slate-500"
                          : passwordLongEnough
                            ? "text-emerald-600"
                            : "text-amber-700"
                      }`}
                    >
                      {passwordLongEnough ? "✅ Great! At least 8 characters." : "Must be at least 8 characters long."}
                    </p>
                  </div>

                  <div className="grid gap-1.5">
                    <Label htmlFor="confirm-password" className="text-base font-bold text-slate-800">
                      3. Type New Password Again
                    </Label>
                    <Input
                      id="confirm-password"
                      type={showPassword ? "text" : "password"}
                      placeholder="Type the same password"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="h-12 text-base"
                    />
                    {confirmPassword.length > 0 && (
                      <p className={`text-xs font-semibold ${passwordsMatch ? "text-emerald-600" : "text-red-600"}`}>
                        {passwordsMatch ? "✅ Passwords match!" : "⚠️ Passwords don't match yet."}
                      </p>
                    )}
                  </div>

                  {error && (
                    <div className="rounded-xl bg-red-50 border-2 border-red-200 p-3 text-sm text-red-700 font-semibold">
                      ⚠️ {error}
                    </div>
                  )}

                  <Button
                    type="submit"
                    disabled={isLoading || otp.length !== 6 || !passwordLongEnough || !passwordsMatch}
                    className="kid-btn w-full bg-gradient-to-r from-emerald-500 to-teal-600 text-white py-3.5 text-lg font-bold shadow-md disabled:opacity-50"
                  >
                    {isLoading ? "Saving password... ⏳" : "🔐 Save New Password"}
                  </Button>

                  <div className="flex items-center justify-between text-sm pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setStep("email")
                        setOtp("")
                        setNewPassword("")
                        setConfirmPassword("")
                        setError(null)
                        setInfo(null)
                      }}
                      className="text-slate-600 underline underline-offset-4 hover:text-slate-900"
                    >
                      ← Change email
                    </button>
                    <button
                      type="button"
                      onClick={handleResend}
                      disabled={isLoading || resendIn > 0}
                      className="text-primary font-bold underline underline-offset-4 disabled:opacity-50 disabled:no-underline"
                    >
                      {resendIn > 0 ? `Resend code in ${resendIn}s` : "Resend code"}
                    </button>
                  </div>
                </form>
              )}

              <p className="mt-5 pt-4 border-t border-slate-100 text-center text-xs text-slate-500 leading-relaxed">
                Still need help? Ask a parent or contact{" "}
                <a href={`mailto:${ADMIN_CONTACT_EMAIL}`} className="font-semibold text-primary underline">
                  {ADMIN_CONTACT_EMAIL}
                </a>{" "}
                or our{" "}
                <a href={ADMIN_FACEBOOK_URL} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline">
                  Facebook page
                </a>.
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
