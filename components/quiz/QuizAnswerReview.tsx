"use client"

import { CheckCircle2, MinusCircle, XCircle } from "lucide-react"
import type { QuizReviewItem } from "@/lib/quiz-review-types"

export type { QuizReviewItem }

const TYPE_LABELS: Record<string, string> = {
  mcq: "Multiple Choice",
  truefalse: "True / False",
  fill: "Fill in the Blank",
  matching: "Matching Pairs",
  reorder: "Chronological Ordering",
}

/**
 * End-of-quiz full question & answer key breakdown shared between Practice Mode and Game Mode.
 */
export function QuizAnswerReview({
  items,
  loading = false,
  heading = "Quiz Answer Review",
  subtitle = "Review every question, your answer, and the correct answer below.",
}: {
  items: QuizReviewItem[]
  loading?: boolean
  heading?: string
  subtitle?: string
}) {
  if (loading) {
    return (
      <section className="mt-6 rounded-2xl border border-sky-200 bg-white/95 p-6 text-center shadow-sm">
        <p className="text-sm font-bold text-slate-600">Loading quiz answers...</p>
      </section>
    )
  }

  if (!items || items.length === 0) return null

  return (
    <section
      aria-labelledby="quiz-answer-review-heading"
      className="mt-6 rounded-3xl border-2 border-sky-200/90 bg-white/95 p-4 sm:p-6 text-left shadow-lg"
    >
      <div className="mb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-200 pb-3">
        <div>
          <h2
            id="quiz-answer-review-heading"
            className="text-lg sm:text-xl font-extrabold text-slate-900"
          >
            {heading}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600">{subtitle}</p>
        </div>
        <span className="inline-flex w-fit items-center rounded-full bg-sky-100 border border-sky-200 px-3 py-1 text-xs font-bold text-sky-900">
          {items.length} {items.length === 1 ? "Question" : "Questions"}
        </span>
      </div>

      <ol className="space-y-4">
        {items.map((item) => {
          const typeLabel = TYPE_LABELS[item.questionType] || item.questionType
          const isOrdered = item.questionType === "reorder"
          const statusStyle =
            item.isCorrect === true
              ? "border-emerald-200 bg-emerald-50/40"
              : item.isCorrect === false
                ? "border-rose-200 bg-rose-50/40"
                : "border-slate-200 bg-slate-50/60"

          return (
            <li
              key={item.questionNumber}
              className={`rounded-2xl border p-4 sm:p-5 transition-colors ${statusStyle}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-xs font-bold text-white">
                    Q{item.questionNumber}
                  </span>
                  <span className="rounded-full bg-white border border-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                    {typeLabel}
                  </span>
                  {typeof item.starsEarned === "number" && (
                    <span className="rounded-full bg-amber-100 border border-amber-200 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                      ⭐ {item.starsEarned}
                    </span>
                  )}
                </div>

                {item.isCorrect === true ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 border border-emerald-300 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Correct
                  </span>
                ) : item.isCorrect === false ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 border border-rose-300 px-2.5 py-0.5 text-xs font-bold text-rose-800">
                    <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    Incorrect
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 border border-slate-300 px-2.5 py-0.5 text-xs font-bold text-slate-700">
                    <MinusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    Not answered
                  </span>
                )}
              </div>

              <p className="text-sm sm:text-base font-bold text-slate-900 leading-snug mb-3 break-words">
                {item.questionText}
              </p>

              {item.imageUrl && (
                <div className="mb-3 flex justify-center rounded-xl border border-slate-200 bg-white p-2">
                  <img
                    src={encodeURI(item.imageUrl)}
                    alt={`Illustration for question ${item.questionNumber}`}
                    loading="lazy"
                    decoding="async"
                    className="max-h-36 w-auto rounded-lg object-contain"
                    onError={(e) => {
                      ;(e.target as HTMLImageElement).style.display = "none"
                    }}
                  />
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs sm:text-sm">
                <div
                  className={`rounded-xl border p-3 ${
                    item.isCorrect === true
                      ? "border-emerald-200 bg-white text-emerald-900"
                      : item.isCorrect === false
                        ? "border-rose-200 bg-white text-rose-900"
                        : "border-slate-200 bg-white text-slate-600"
                  }`}
                >
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">
                    Your Answer
                  </p>
                  {item.studentAnswerList && item.studentAnswerList.length > 0 ? (
                    isOrdered ? (
                      <ol className="list-decimal list-inside space-y-0.5 font-semibold">
                        {item.studentAnswerList.map((entry, idx) => (
                          <li key={idx}>{entry}</li>
                        ))}
                      </ol>
                    ) : (
                      <ul className="space-y-0.5 font-semibold">
                        {item.studentAnswerList.map((entry, idx) => (
                          <li key={idx}>{entry}</li>
                        ))}
                      </ul>
                    )
                  ) : (
                    <p className="font-semibold break-words">{item.studentAnswerText || "Not answered"}</p>
                  )}
                </div>

                <div className="rounded-xl border border-emerald-300 bg-emerald-50/90 p-3 text-emerald-950">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800 mb-1">
                    Correct Answer
                  </p>
                  {item.correctAnswerList && item.correctAnswerList.length > 0 ? (
                    isOrdered ? (
                      <ol className="list-decimal list-inside space-y-0.5 font-bold">
                        {item.correctAnswerList.map((entry, idx) => (
                          <li key={idx}>{entry}</li>
                        ))}
                      </ol>
                    ) : (
                      <ul className="space-y-0.5 font-bold">
                        {item.correctAnswerList.map((entry, idx) => (
                          <li key={idx}>{entry}</li>
                        ))}
                      </ul>
                    )
                  ) : (
                    <p className="font-bold break-words">{item.correctAnswerText}</p>
                  )}
                  {item.note && (
                    <p className="mt-1.5 text-xs font-medium text-emerald-900/90">{item.note}</p>
                  )}
                </div>
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
