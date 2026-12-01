"use client"

import Link from "next/link"
import { signOut } from "next-auth/react"
import { ArrowLeft, LogIn, LogOut, Sparkles, Lock } from "lucide-react"

const ADMIN_CONTACT_EMAIL = "historygeography2026@gmail.com"
const ADMIN_FACEBOOK_URL = "https://www.facebook.com/hgmauritius/"

export default function PracticeLoginGate({
  redirectTo = "/practice",
  title = "Practice Mode",
  disabled = false,
}: {
  redirectTo?: string
  title?: string
  disabled?: boolean
}) {
  if (disabled) {
    return (
      <main className="relative z-10 flex min-h-screen items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl border-2 border-amber-200 bg-white/95 p-6 sm:p-8 text-center shadow-xl backdrop-blur-sm">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-amber-100 text-amber-600 shadow-inner">
            <Lock className="h-8 w-8" />
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
            Account Inactive
          </h1>
          <p className="mt-2 text-sm sm:text-base text-slate-600 leading-relaxed">
            Your account is currently disabled or its access period has ended, so you cannot access{" "}
            <span className="font-bold text-slate-800">{title}</span> right now.
          </p>
          <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900 leading-relaxed">
            For any issues, please contact the administrator at{" "}
            <a href={`mailto:${ADMIN_CONTACT_EMAIL}`} className="font-bold underline break-all">
              {ADMIN_CONTACT_EMAIL}
            </a>{" "}
            or contact us via our{" "}
            <a href={ADMIN_FACEBOOK_URL} target="_blank" rel="noopener noreferrer" className="font-bold underline">
              Facebook page
            </a>.
          </div>

          <div className="mt-6 flex flex-col gap-3">
            <button
              type="button"
              onClick={() => signOut({ callbackUrl: "/auth/login" })}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-amber-500 to-orange-600 px-6 py-3.5 text-base font-extrabold text-white shadow-md transition-transform hover:scale-[1.02] active:scale-95"
            >
              <LogOut className="h-5 w-5" />
              Sign Out
            </button>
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
