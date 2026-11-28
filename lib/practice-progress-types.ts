export interface UnitProgress {
  unit_id: number
  unit_no: number
  unit_name: string
  total_questions: number
  attempted: number
  mastered: number
  to_review: number
  attempts: number
  correct_attempts: number
  accuracy_pct: number
  completion_pct: number
  sessions_completed: number
  last_practiced: string | null
}

export function getMasteryMilestone(completionPct: number, attempted: number): {
  label: string
  emoji: string
  color: string
} {
  if (completionPct >= 90) return { label: "Gold Master", emoji: "🏆", color: "bg-amber-100 text-amber-800 border-amber-300" }
  if (completionPct >= 60) return { label: "Silver Explorer", emoji: "🥈", color: "bg-sky-100 text-sky-800 border-sky-300" }
  if (completionPct >= 25) return { label: "Bronze Learner", emoji: "🥉", color: "bg-orange-100 text-orange-800 border-orange-300" }
  if (attempted > 0) return { label: "Started", emoji: "🌱", color: "bg-emerald-100 text-emerald-800 border-emerald-300" }
  return { label: "Not Started", emoji: "✨", color: "bg-slate-100 text-slate-500 border-slate-200" }
}
