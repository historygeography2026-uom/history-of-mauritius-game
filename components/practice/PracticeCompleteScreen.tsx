// PracticeCompleteScreen.tsx — Session completion summary with score, accuracy & full answer review
"use client"

import Link from "next/link"
import { Home, PartyPopper, RotateCcw, Star, BarChart3, Target } from "lucide-react"
import { GAME_CONFIG, getRequiredCorrectToPass, hasPassedLevel } from "@/lib/game-config"
import { formatPracticeTopicLabel } from "@/lib/practice-topics"
import { QuizAnswerReview, type QuizReviewItem } from "@/components/quiz/QuizAnswerReview"

interface PracticeCompleteScreenProps {
  unit: { unit_no: number; unit_name: string }
  correct?: number
  answered?: number
  reviewItems?: QuizReviewItem[]
  reviewLoading?: boolean
  onPracticeAgain: () => void
  onBackToUnits: () => void
}

export default function PracticeCompleteScreen({
  unit,
  correct = 0,
  answered = 0,
  reviewItems = [],
  reviewLoading = false,
  onPracticeAgain,
  onBackToUnits,
}: PracticeCompleteScreenProps) {
  const accuracy = answered > 0 ? Math.round((correct / answered) * 100) : 0
  const missed = Math.max(0, answered - correct)
  const requiredCorrect = getRequiredCorrectToPass(answered)
  const passed = answered > 0 && hasPassedLevel(correct, answered)
  const topicLabel = formatPracticeTopicLabel(unit)

  return (
    <main className="min-h-screen bg-gradient-to-b from-sky-100 via-white to-amber-50 px-4 py-6 sm:py-10 font-sans">
      <div className="mx-auto w-full max-w-3xl">
        <section
          aria-labelledby="complete-heading"
          className={`mx-auto w-full max-w-xl rounded-3xl bg-white p-6 sm:p-8 text-center shadow-lg ring-2 ${
            passed ? "ring-emerald-200" : "ring-amber-200"
          }`}
        >
          <div
            className={`mx-auto mb-3 sm:mb-5 flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-full shadow-sm ${
              passed ? "bg-emerald-100 text-emerald-600" : "bg-amber-100 text-amber-600"
            }`}
          >
            {passed ? (
              <PartyPopper className="h-8 w-8 sm:h-10 sm:w-10" aria-hidden="true" />
            ) : (
              <Target className="h-8 w-8 sm:h-10 sm:w-10" aria-hidden="true" />
            )}
          </div>

          <div
            className={`mb-2 sm:mb-4 flex items-center justify-center gap-1 ${
              passed ? "text-amber-500" : "text-slate-300"
            }`}
            aria-hidden="true"
          >
            <Star className={`h-5 w-5 sm:h-6 sm:w-6 ${passed ? "fill-current" : ""}`} />
            <Star className={`h-7 w-7 sm:h-8 sm:w-8 ${passed ? "fill-current" : ""}`} />
            <Star className={`h-5 w-5 sm:h-6 sm:w-6 ${passed ? "fill-current" : ""}`} />
          </div>

          <h1 id="complete-heading" className="text-balance text-2xl sm:text-3xl font-extrabold text-gray-900">
            {passed ? "You passed! 🎉" : "Keep Practising! 💪"}
          </h1>
          <p className="mt-2 text-pretty text-sm sm:text-base leading-relaxed text-gray-600">
            {passed ? (
              <>
                Well done! You passed <span className="font-bold text-gray-900">{topicLabel}</span> with{" "}
                <span className="font-bold text-emerald-700">{accuracy}%</span>.
              </>
            ) : answered > 0 ? (
              <>
                You finished <span className="font-bold text-gray-900">{topicLabel}</span> with{" "}
                <span className="font-bold text-amber-700">{correct}/{answered} ({accuracy}%)</span>. Score at least{" "}
                <span className="font-bold text-gray-900">
                  {requiredCorrect}/{answered} ({GAME_CONFIG.PASSING_PERCENTAGE}%)
                </span>{" "}
                to pass this module!
              </>
            ) : (
              <>
                You finished practicing <span className="font-bold text-gray-900">{topicLabel}</span>.
              </>
            )}
          </p>

          {answered > 0 && (
            <div className="mt-5 grid grid-cols-3 gap-2 rounded-2xl border border-sky-100 bg-sky-50/70 p-3.5">
              <div>
                <p className="text-2xl font-black text-emerald-600">{correct}/{answered}</p>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Score</p>
              </div>
              <div>
                <p className="text-2xl font-black text-sky-600">{accuracy}%</p>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Accuracy</p>
              </div>
              <div>
                <p className="text-2xl font-black text-amber-600">{missed}</p>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">To Review</p>
              </div>
            </div>
          )}

          {missed > 0 && (
            <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 border border-amber-200">
              🔁 The {missed} question{missed === 1 ? "" : "s"} you missed will appear first in your next practice session so you can master them!
            </p>
          )}

          <div className="mt-5 sm:mt-6 flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={onPracticeAgain}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-sky-500 to-blue-600 px-5 py-3 sm:py-3.5 text-base font-extrabold text-white shadow-lg transition-all hover:scale-105 hover:shadow-xl active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
            >
              <RotateCcw className="h-5 w-5" aria-hidden="true" />
              Practice Again
            </button>
            <button
              type="button"
              onClick={onBackToUnits}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-white px-5 py-3 sm:py-3.5 text-base font-extrabold text-gray-800 ring-2 ring-gray-300 transition-all hover:bg-gray-100 hover:shadow-md active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gray-500"
            >
              <Home className="h-5 w-5" aria-hidden="true" />
              Back to Units
            </button>
          </div>

          <Link
            href="/profile"
            className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-sky-600 hover:text-sky-800 underline underline-offset-4"
          >
            <BarChart3 className="h-3.5 w-3.5" />
            View My Full Progress &amp; Profile
          </Link>
        </section>

        <QuizAnswerReview items={reviewItems} loading={reviewLoading} />
      </div>
    </main>
  )
}
