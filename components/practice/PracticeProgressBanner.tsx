"use client"

import Link from "next/link"
import { Award, CheckCircle2, RotateCcw, Target, User } from "lucide-react"
import { getMasteryMilestone, isUnitPassed, UNIT_PASS_PERCENTAGE, type UnitProgress } from "@/lib/practice-progress-types"

export function PracticeProgressSummary({
  unitIds,
  progressMap,
  label = "Your Practice Progress",
}: {
  unitIds: number[]
  progressMap: Record<number, UnitProgress>
  label?: string
}) {
  const rows = unitIds.map((id) => progressMap[id]).filter(Boolean)
  if (rows.length === 0) return null

  const totalQuestions = rows.reduce((s, r) => s + (r.total_questions || 0), 0)
  const mastered = rows.reduce((s, r) => s + (r.mastered || 0), 0)
  const attempts = rows.reduce((s, r) => s + (r.attempts || 0), 0)
  const correctAttempts = rows.reduce((s, r) => s + (r.correct_attempts || 0), 0)
  const toReview = rows.reduce((s, r) => s + (r.to_review || 0), 0)
  const sessions = rows.reduce((s, r) => s + (r.sessions_completed || 0), 0)
  const unitsMastered = rows.filter((r) => isUnitPassed(r.completion_pct, r.total_questions)).length

  const completionPct = totalQuestions > 0 ? Math.round((100 * mastered) / totalQuestions) : 0
  const accuracyPct = attempts > 0 ? Math.round((100 * correctAttempts) / attempts) : 0

  return (
    <div className="mt-6 rounded-3xl border-2 border-[#333a56]/10 bg-white/95 p-4 sm:p-5 shadow-md">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <Award className="h-5 w-5 text-amber-500" />
          <h2 className="font-display text-base sm:text-lg font-extrabold text-[#333a56]">{label}</h2>
        </div>
        <Link
          href="/profile"
          className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 border border-sky-200 px-3 py-1 text-xs font-bold text-sky-700 hover:bg-sky-100 transition-colors"
        >
          <User className="h-3.5 w-3.5" />
          Full Profile
        </Link>
      </div>

      {/* Mastery progress bar */}
      <div className="mb-3">
        <div className="flex items-center justify-between text-xs font-bold text-slate-600 mb-1">
          <span>Overall Mastery ({mastered} / {totalQuestions} questions)</span>
          <span className="text-emerald-700">{completionPct}%</span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-teal-500 to-sky-500 transition-all duration-500"
            style={{ width: `${Math.min(100, completionPct)}%` }}
          />
        </div>
      </div>

      {/* KPI pills */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
        <div className="rounded-2xl bg-emerald-50 border border-emerald-100 px-3 py-2">
          <div className="flex items-center justify-center gap-1 text-emerald-700 font-extrabold text-base sm:text-lg">
            <Target className="h-4 w-4" />
            {attempts > 0 ? `${accuracyPct}%` : "—"}
          </div>
          <div className="text-[11px] font-bold text-emerald-800/70">Accuracy</div>
        </div>
        <div className="rounded-2xl bg-sky-50 border border-sky-100 px-3 py-2">
          <div className="flex items-center justify-center gap-1 text-sky-700 font-extrabold text-base sm:text-lg">
            <CheckCircle2 className="h-4 w-4" />
            {unitsMastered}/{rows.length}
          </div>
          <div className="text-[11px] font-bold text-sky-800/70">Units Passed ({UNIT_PASS_PERCENTAGE}%+)</div>
        </div>
        <div className="rounded-2xl bg-purple-50 border border-purple-100 px-3 py-2">
          <div className="text-purple-700 font-extrabold text-base sm:text-lg">{sessions}</div>
          <div className="text-[11px] font-bold text-purple-800/70">Sessions Done</div>
        </div>
        <div className="rounded-2xl bg-amber-50 border border-amber-100 px-3 py-2">
          <div className="flex items-center justify-center gap-1 text-amber-700 font-extrabold text-base sm:text-lg">
            <RotateCcw className="h-3.5 w-3.5" />
            {toReview}
          </div>
          <div className="text-[11px] font-bold text-amber-800/70">To Review</div>
        </div>
      </div>
    </div>
  )
}

export function UnitProgressSection({ progress }: { progress?: UnitProgress }) {
  if (!progress || progress.total_questions === 0) return null
  const milestone = getMasteryMilestone(progress.completion_pct, progress.attempted)

  return (
    <div className="w-full space-y-1.5 pt-1 text-left">
      <div className="flex items-center justify-between text-[11px] font-bold">
        <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 ${milestone.color}`}>
          <span>{milestone.emoji}</span>
          <span>{milestone.label}</span>
        </span>
        <span className="text-slate-600">{progress.completion_pct}% mastered</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-500 transition-all duration-500"
          style={{ width: `${Math.min(100, progress.completion_pct)}%` }}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-semibold text-slate-500">
        <span>
          {progress.attempts > 0
            ? `${progress.accuracy_pct}% accuracy (${progress.mastered}/${progress.total_questions})`
            : "Not practised yet"}
        </span>
        {progress.to_review > 0 && (
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
            🔁 {progress.to_review} to review
          </span>
        )}
      </div>
    </div>
  )
}
