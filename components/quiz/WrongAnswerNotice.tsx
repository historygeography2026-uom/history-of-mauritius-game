"use client"

/**
 * Shared wrong-answer feedback banner across Practice Mode and Game Mode.
 * Shows "Your answer is not correct." along with the exact correct answer immediately
 * (and notes that full review also appears at the end of the quiz).
 */
export function WrongAnswerNotice({
  title = "Your answer is not correct.",
  correctAnswer,
  isOrdered = false,
  acceptedVariantsNote,
  subtitle = "A full summary of all answers will also be shown at the end of the quiz.",
  className = "",
}: {
  title?: string
  correctAnswer?: string | string[] | null
  isOrdered?: boolean
  acceptedVariantsNote?: string
  subtitle?: string
  className?: string
}) {
  const hasList = Array.isArray(correctAnswer) && correctAnswer.length > 0
  const hasText = typeof correctAnswer === "string" && correctAnswer.trim().length > 0

  return (
    <div
      className={`rounded-xl sm:rounded-2xl border border-amber-300 bg-amber-50 p-3 sm:p-4 text-center text-amber-950 shadow-sm ${className}`}
    >
      <p className="text-sm sm:text-base font-black">{title}</p>

      {(hasList || hasText) && (
        <div className="mt-2.5 rounded-lg sm:rounded-xl border border-emerald-300 bg-emerald-50/95 px-3 py-2.5 text-left text-emerald-950">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800 mb-1">
            Correct Answer
          </p>
          {hasList ? (
            isOrdered ? (
              <ol className="list-decimal list-inside space-y-0.5 text-xs sm:text-sm font-bold">
                {(correctAnswer as string[]).map((entry, idx) => (
                  <li key={idx}>{entry}</li>
                ))}
              </ol>
            ) : (
              <ul className="space-y-0.5 text-xs sm:text-sm font-bold">
                {(correctAnswer as string[]).map((entry, idx) => (
                  <li key={idx}>{entry}</li>
                ))}
              </ul>
            )
          ) : (
            <p className="text-sm sm:text-base font-bold break-words">{correctAnswer as string}</p>
          )}
          {acceptedVariantsNote && (
            <p className="mt-1 text-xs font-medium text-emerald-900/90">{acceptedVariantsNote}</p>
          )}
        </div>
      )}

      {subtitle && (
        <p className="mt-2 text-xs font-semibold text-amber-900/85">{subtitle}</p>
      )}
    </div>
  )
}
