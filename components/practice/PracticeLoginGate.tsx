"use client"

import Link from "next/link"
import { signOut } from "next-auth/react"
import { ArrowLeft, LogIn, LogOut, Sparkles, Lock, Mail, ExternalLink, AlertTriangle, CheckCircle2 } from "lucide-react"

const ADMIN_CONTACT_EMAIL = "historygeography2026@gmail.com"
const ADMIN_FACEBOOK_URL = "https://www.facebook.com/hgmauritius/"

export default function PracticeLoginGate({
  redirectTo = "/practice",
  title = "Practice Mode",
  disabled = false,
  pending = false,
}: {
  redirectTo?: string
  title?: string
  disabled?: boolean
  pending?: boolean
}) {
  if (disabled) {
    return (
      <main className="relative z-10 flex min-h-screen items-center justify-center p-4">
        <div
          className={`w-full max-w-lg overflow-hidden rounded-3xl border-2 bg-white/95 text-center shadow-2xl backdrop-blur-sm ${
            pending ? "border-emerald-300/80" : "border-amber-300/80"
          }`}
        >
          <div
            className={`h-2 w-full bg-gradient-to-r ${
              pending ? "from-emerald-400 via-teal-500 to-cyan-500" : "from-amber-400 via-orange-500 to-rose-500"
            }`}
          />
          <div className="p-7 sm:p-10 flex flex-col items-center gap-5">
            <div
              className={`flex h-20 w-20 items-center justify-center rounded-full ring-8 shadow-inner ${
                pending
                  ? "bg-gradient-to-br from-emerald-100 to-teal-100 text-emerald-600 ring-emerald-50"
                  : "bg-gradient-to-br from-amber-100 to-rose-100 text-amber-600 ring-amber-50"
              }`}
            >
              {pending ? <CheckCircle2 className="h-10 w-10" /> : <AlertTriangle className="h-10 w-10" />}
            </div>

            <div className="space-y-2.5">
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900">
                {pending ? "Registration Received!" : "Account Currently Inactive"}
              </h1>
              {pending ? (
                <p className="text-base sm:text-lg text-slate-700 leading-relaxed font-medium">
                  Your Google account has been registered and is now{" "}
                  <span className="font-bold text-slate-900">awaiting administrator approval</span>.
                  Once activated, you will be able to access both Game Mode and Practice Mode.
                </p>
              ) : (
                <p className="text-base sm:text-lg text-slate-700 leading-relaxed font-medium">
                  Your account is currently not active — it may have been{" "}
                  <span className="font-bold text-slate-900">disabled by an administrator</span> or its{" "}
                  <span className="font-bold text-slate-900">access period has ended</span>, so{" "}
                  <span className="font-bold text-slate-900">{title}</span> is temporarily unavailable.
                </p>
              )}
            </div>

            <div
              className={`w-full rounded-2xl border-2 p-5 sm:p-6 space-y-4 ${
                pending
                  ? "border-emerald-200/80 bg-gradient-to-br from-emerald-50/95 to-teal-50/75"
                  : "border-amber-200/80 bg-gradient-to-br from-amber-50/95 to-orange-50/75"
              }`}
            >
              <p
                className={`text-xs font-extrabold uppercase tracking-wider ${
                  pending ? "text-emerald-800" : "text-amber-800"
                }`}
              >
                {pending ? "Need activation or help? Contact us" : "Need help? Contact us"}
              </p>
              <p className="text-base text-slate-800 leading-relaxed">
                {pending
                  ? "Please reach out to the administrator by email or via our Facebook page:"
                  : "For any issues or to reactivate your account, please contact the administrator by email or via our Facebook page:"}
              </p>
              <div className="flex flex-col gap-3 pt-1">
                <a
                  href={`mailto:${ADMIN_CONTACT_EMAIL}`}
                  className="inline-flex w-full items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-primary to-blue-600 px-5 py-3.5 text-base sm:text-lg font-bold text-white shadow-md transition-transform hover:scale-[1.01] active:scale-[0.99]"
                >
                  <Mail className="h-5 w-5 shrink-0" />
                  <span className="break-all">{ADMIN_CONTACT_EMAIL}</span>
                </a>
                <a
                  href={ADMIN_FACEBOOK_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-3.5 text-base sm:text-lg font-bold text-white shadow-md transition-transform hover:scale-[1.01] active:scale-[0.99]"
                >
                  <ExternalLink className="h-5 w-5 shrink-0" />
                  <span>Message us on Facebook</span>
                </a>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 w-full pt-1">
              <button
                type="button"
                onClick={() => signOut({ callbackUrl: "/auth/login" })}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-amber-500 to-orange-600 px-5 py-3 text-base font-extrabold text-white shadow-md transition-transform hover:scale-[1.02] active:scale-95"
              >
                <LogOut className="h-5 w-5" />
                Sign Out
              </button>
              <Link
                href="/"
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-full border-2 border-slate-200 bg-white px-5 py-3 text-base font-bold text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to Home
              </Link>
            </div>
          </div>
        </div>
      </main>
    )
  }

  return (
    <main className="relative z-10 flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl border-2 border-emerald-200 bg-white/95 p-6 sm:p-8 text-center shadow-xl backdrop-blur-sm">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 shadow-inner">
          <Lock className="h-8 w-8" />
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
          Login Required
        </h1>
        <p className="mt-2 text-sm sm:text-base text-slate-600 leading-relaxed">
          Please log in or create a student account to use <span className="font-bold text-slate-800">{title}</span>.
          This allows us to save your scores, track unit mastery, and help you practise questions you missed!
        </p>

        <div className="mt-6 flex flex-col gap-3">
          <Link
            href={`/auth/login?redirectTo=${encodeURIComponent(redirectTo)}`}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-blue-500 to-cyan-600 px-6 py-3.5 text-base font-extrabold text-white shadow-md transition-transform hover:scale-[1.02] active:scale-95"
          >
            <LogIn className="h-5 w-5" />
            Login to Continue
          </Link>
          <Link
            href="/auth/sign-up"
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-emerald-500 to-teal-600 px-6 py-3.5 text-base font-extrabold text-white shadow-md transition-transform hover:scale-[1.02] active:scale-95"
          >
            <Sparkles className="h-5 w-5" />
            Create Student Account
          </Link>
          <Link
            href="/"
            className="mt-1 inline-flex w-full items-center justify-center gap-2 rounded-full border-2 border-slate-200 bg-white px-5 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </Link>
        </div>
      </div>
    </main>
  )
}
