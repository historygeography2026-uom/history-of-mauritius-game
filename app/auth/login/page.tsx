"use client"

import type React from "react"

import { useState } from "react"
import { signIn, signOut } from "next-auth/react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { ArrowLeft, Mail, ExternalLink, AlertTriangle, CheckCircle2 } from "lucide-react"
import { DodoIcon } from "@/components/ui/dodo-icon"

export const dynamic = 'force-dynamic'

const ADMIN_CONTACT_EMAIL = "historygeography2026@gmail.com"
const ADMIN_FACEBOOK_URL = "https://www.facebook.com/hgmauritius/"

const DISABLED_MESSAGE =
  "Your account is currently not active. It may have been disabled or its access period has ended."

export default function LoginPage() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const searchParams = useSearchParams()
  const urlError = searchParams.get("error")
  const registered = searchParams.get("registered")
  const passwordReset = searchParams.get("reset")
  const [isAccountDisabled, setIsAccountDisabled] = useState(urlError === "AccountDisabled")
  const [showPendingApproval, setShowPendingApproval] = useState(registered === "pending" && urlError !== "AccountDisabled")
  const [error, setError] = useState<string | null>(
    urlError === "AccountDisabled"
      ? DISABLED_MESSAGE
      : urlError === "OAuthAccountNotLinked"
        ? "Another account is currently signed in or already uses this email. Please try signing in again."
        : urlError
          ? "Sign in failed. Please try again."
          : null
  )
  const [isLoading, setIsLoading] = useState(false)
  const router = useRouter()
  
  // Validate redirectTo to prevent open redirect attacks
  const rawRedirect = searchParams.get("redirectTo") || "/"
  const isRelativePath = (url: string) => url.startsWith("/") && !url.startsWith("//") && !url.startsWith("/\\") && !url.includes(":\\")
  const redirectTo = isRelativePath(rawRedirect.trim()) ? rawRedirect.trim() : "/"

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setError(null)
    setIsAccountDisabled(false)

    try {
      const result = await signIn("credentials", {
        email: email.toLowerCase().trim(),
        password,
        redirect: false,
      })

      if (result?.error) {
        const disabled = result.error === "AccountDisabled"
        setIsAccountDisabled(disabled)
        setError(disabled ? DISABLED_MESSAGE : "Wrong email or password")
        return
      }

      if (result?.ok) {
        router.push(redirectTo)
      }
    } catch (error: unknown) {
      setError(error instanceof Error ? error.message : "An error occurred")
    } finally {
      setIsLoading(false)
    }
  }

  const handleGoogleLogin = async () => {
    setIsLoading(true)
    setError(null)

    try {
      await signOut({ redirect: false }).catch(() => {})
      await signIn(
        "google",
        { callbackUrl: redirectTo },
        { prompt: "select_account" }
      )
    } catch (error: unknown) {
      setError(error instanceof Error ? error.message : "An error occurred")
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-transparent flex items-center justify-center p-4 relative z-10">
      <div className={`w-full ${isAccountDisabled || showPendingApproval ? "max-w-lg" : "max-w-md"}`}>
        <Link href="/">
          <Button className="kid-btn mb-4 bg-gradient-to-r from-secondary via-secondary/80 to-secondary text-white px-6 py-3">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back Home
          </Button>
        </Link>

        {showPendingApproval ? (
          <Card className="kid-card overflow-hidden border-2 border-emerald-300/80 bg-white/95 shadow-2xl backdrop-blur-sm">
            <div className="h-2 w-full bg-gradient-to-r from-emerald-400 via-teal-500 to-cyan-500" />
            <CardContent className="p-7 sm:p-10 text-center flex flex-col items-center gap-5">
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-emerald-100 to-teal-100 text-emerald-600 ring-8 ring-emerald-50 shadow-inner">
                <CheckCircle2 className="h-10 w-10" />
              </div>

              <div className="space-y-2.5">
                <h1 className="text-3xl sm:text-4xl font-extrabold kid-heading tracking-tight text-slate-900">
                  Registration Received!
                </h1>
                <p className="text-base sm:text-lg text-slate-700 leading-relaxed font-medium">
                  Your email has been verified and your account is now{" "}
                  <span className="font-bold text-slate-900">awaiting administrator approval</span>.
                  Once activated, you will be able to sign in and access both Game Mode and Practice Mode.
                </p>
              </div>

              <div className="w-full rounded-2xl border-2 border-emerald-200/80 bg-gradient-to-br from-emerald-50/95 to-teal-50/75 p-5 sm:p-6 space-y-4 text-center">
                <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-800">
                  Need activation or help? Contact us
                </p>
                <p className="text-base text-slate-800 leading-relaxed">
                  Please reach out to the administrator by email or via our Facebook page:
                </p>

                <div className="flex flex-col gap-3 pt-1">
                  <a
                    href={`mailto:${ADMIN_CONTACT_EMAIL}`}
                    className="kid-btn inline-flex w-full items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-primary to-blue-600 px-5 py-3.5 text-base sm:text-lg font-bold text-white shadow-md transition-transform hover:scale-[1.01] active:scale-[0.99]"
                  >
                    <Mail className="h-5 w-5 shrink-0" />
                    <span className="break-all">{ADMIN_CONTACT_EMAIL}</span>
                  </a>
                  <a
                    href={ADMIN_FACEBOOK_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="kid-btn inline-flex w-full items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-3.5 text-base sm:text-lg font-bold text-white shadow-md transition-transform hover:scale-[1.01] active:scale-[0.99]"
                  >
                    <ExternalLink className="h-5 w-5 shrink-0" />
                    <span>Message us on Facebook</span>
                  </a>
                </div>
              </div>

              <Button
                type="button"
                variant="outline"
                className="w-full py-5 text-base font-semibold rounded-xl border-2 border-slate-200 text-slate-700 hover:bg-slate-50"
                onClick={() => {
                  setShowPendingApproval(false)
                  router.replace("/auth/login")
                }}
              >
                ← Go to Login
              </Button>
            </CardContent>
          </Card>
        ) : isAccountDisabled ? (
          <Card className="kid-card overflow-hidden border-2 border-amber-300/80 bg-white/95 shadow-2xl backdrop-blur-sm">
            <div className="h-2 w-full bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500" />
            <CardContent className="p-7 sm:p-10 text-center flex flex-col items-center gap-5">
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-amber-100 to-rose-100 text-amber-600 ring-8 ring-amber-50 shadow-inner">
                <AlertTriangle className="h-10 w-10" />
              </div>

              <div className="space-y-2.5">
                <h1 className="text-3xl sm:text-4xl font-extrabold kid-heading tracking-tight text-slate-900">
                  Account Currently Inactive
                </h1>
                <p className="text-base sm:text-lg text-slate-700 leading-relaxed font-medium">
                  Your account is currently not active. It may have been{" "}
                  <span className="font-bold text-slate-900">disabled by an administrator</span> or its{" "}
                  <span className="font-bold text-slate-900">access period has ended</span>.
                </p>
              </div>

              <div className="w-full rounded-2xl border-2 border-amber-200/80 bg-gradient-to-br from-amber-50/95 to-orange-50/75 p-5 sm:p-6 space-y-4 text-center">
                <p className="text-xs font-extrabold uppercase tracking-wider text-amber-800">
                  Need help? Contact us
                </p>
                <p className="text-base text-slate-800 leading-relaxed">
                  For any issues or to reactivate your account, please reach out to the administrator by email or through our Facebook page:
                </p>

                <div className="flex flex-col gap-3 pt-1">
                  <a
                    href={`mailto:${ADMIN_CONTACT_EMAIL}`}
                    className="kid-btn inline-flex w-full items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-primary to-blue-600 px-5 py-3.5 text-base sm:text-lg font-bold text-white shadow-md transition-transform hover:scale-[1.01] active:scale-[0.99]"
                  >
                    <Mail className="h-5 w-5 shrink-0" />
                    <span className="break-all">{ADMIN_CONTACT_EMAIL}</span>
                  </a>
                  <a
                    href={ADMIN_FACEBOOK_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="kid-btn inline-flex w-full items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-3.5 text-base sm:text-lg font-bold text-white shadow-md transition-transform hover:scale-[1.01] active:scale-[0.99]"
                  >
                    <ExternalLink className="h-5 w-5 shrink-0" />
                    <span>Message us on Facebook</span>
                  </a>
                </div>
              </div>

              <Button
                type="button"
                variant="outline"
                className="w-full py-5 text-base font-semibold rounded-xl border-2 border-slate-200 text-slate-700 hover:bg-slate-50"
                onClick={() => {
                  setIsAccountDisabled(false)
                  setError(null)
                  setPassword("")
                  if (urlError) router.replace("/auth/login")
                }}
              >
                ← Try a Different Account
              </Button>
            </CardContent>
          </Card>
        ) : (
        <Card className="kid-card border-primary/30 bg-white/90 backdrop-blur-sm">
          <CardHeader className="text-center">
            <div className="flex justify-center mb-2 animate-bounce-gentle">
              <DodoIcon size={52} className="drop-shadow-md" />
            </div>
            <CardTitle className="text-2xl kid-heading">Welcome Back! <span className="emoji-icon">👋</span></CardTitle>
            <CardDescription>Login to continue your adventure</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleLogin}>
              <div className="flex flex-col gap-4">
                <div className="grid gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full bg-transparent"
                    onClick={handleGoogleLogin}
                    disabled={isLoading}
                  >
                    <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24">
                      <path
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                        fill="#4285F4"
                      />
                      <path
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                        fill="#34A853"
                      />
                      <path
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                        fill="#FBBC05"
                      />
                      <path
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                        fill="#EA4335"
                      />
                    </svg>
                    Continue with Google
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
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="username"
                    spellCheck={false}
                    placeholder="john@example.com"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <div className="grid gap-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="password">Password</Label>
                    <Link href="/auth/forgot-password" className="text-xs text-primary underline underline-offset-4 hover:text-primary/80">
                      Forgot password?
                    </Link>
                  </div>
                  <Input
                    id="password"
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
                {registered === "pending" && !error && (
                  <div className="text-sm text-amber-900 bg-amber-50 rounded-lg p-3 border border-amber-200 space-y-1">
                    <p>✅ Your email is verified. Your account will be activated once the administrator approves it.</p>
                    <p className="text-xs text-amber-800">
                      For any issues, contact us at{" "}
                      <a href={`mailto:${ADMIN_CONTACT_EMAIL}`} className="font-semibold underline">
                        {ADMIN_CONTACT_EMAIL}
                      </a>{" "}
                      or via our{" "}
                      <a href={ADMIN_FACEBOOK_URL} target="_blank" rel="noopener noreferrer" className="font-semibold underline">
                        Facebook page
                      </a>.
                    </p>
                  </div>
                )}
                {passwordReset === "1" && !error && (
                  <p className="text-sm text-emerald-700 bg-emerald-50 rounded-lg p-2.5 border border-emerald-200 font-medium">
                    ✅ Your password has been updated! Log in with your new password.
                  </p>
                )}
                {registered === "1" && !error && (
                  <p className="text-sm text-emerald-700 bg-emerald-50 rounded-lg p-2 border border-emerald-200">
                    ✅ Account created. Please log in.
                  </p>
                )}
                {error && (
                  <p className="text-sm text-red-700 bg-red-50 rounded-lg p-3 border border-red-200">
                    ⚠️ {error}
                  </p>
                )}
                <Button type="submit" className="kid-btn w-full bg-gradient-to-r from-primary to-blue-600 text-white py-3 text-lg" disabled={isLoading}>
                  {isLoading ? "Logging in... ⏳" : "🚀 Login"}
                </Button>
              </div>
              <div className="mt-4 text-center text-sm">
                Don't have an account?{" "}
                <Link href="/auth/sign-up" className="underline underline-offset-4 text-primary font-semibold">
                  Sign Up
                </Link>
              </div>
            </form>
          </CardContent>
        </Card>
        )}
      </div>
    </div>
  )
}
