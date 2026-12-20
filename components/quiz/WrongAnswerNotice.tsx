"use client"

/**
 * Shared wrong-answer feedback banner across Practice Mode and Game Mode.
 * Deliberately omits the flexing arm icon and tells the learner answers appear at quiz end.
 */
export function WrongAnswerNotice({
  title = "Your answer is not correct.",
  subtitle = "The correct answer will be provided at the end of the quiz.",
  className = "",
}: {
  title?: string
  subtitle?: string
  className?: string
}) {
  return (
    <div
      className={`rounded-xl sm:rounded-2xl border border-amber-300 bg-amber-50 p-3 sm:p-4 text-center text-amber-950 shadow-sm ${className}`}
    >
      <p className="text-sm sm:text-base font-black">{title}</p>
      <p className="mt-0.5 text-xs sm:text-sm font-semibold text-amber-900/90">{subtitle}</p>
    </div>
  )
}
