"use client"

import { Suspense, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useSession } from "next-auth/react"
import {
  ArrowLeft,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Edit3,
  Gamepad2,
  Gift,
  RotateCcw,
  Save,
  Star,
  Target,
  Trophy,
  Zap,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import PracticeLoginGate from "@/components/practice/PracticeLoginGate"
import { getMasteryMilestone, type UnitProgress } from "@/lib/practice-progress-types"
import { GRADE_OPTIONS, formatGradeLabel, parseGrade, toStudentGradeNumber } from "@/lib/grades"
import { formatPracticeTopicLabel } from "@/lib/practice-topics"
import { hasPassedLevel } from "@/lib/game-config"

interface ProfilePayload {
  profile: {
    id: number
    name: string | null
    email: string
    image: string | null
    grade: string | null
    created_at: string
  }
  game: {
    total_stars: number
    levels_completed: number
    games_played: number
    best_points: number
    total_points: number
    progress: Array<{
      subject_name: string
      level_number: number
      stars_earned: number
      is_completed: boolean
      best_score: number
      last_attempted_at: string | null
    }>
  }
  practice: {
    summary: {
      total_sessions: number
      total_attempts: number
      correct_attempts: number
      accuracy_pct: number
      mastered_questions: number
      units_mastered: number
      to_review: number
    }
    units: UnitProgress[]
    recent_sessions: Array<{
      id: number
      started_at: string
      ended_at: string | null
      exit_reason: string | null
      unit_no: number
      unit_name: string
      answered: number
      correct: number
    }>
  }
  live?: {
    sessions: Array<{
      id: number
      pin: string
      title: string
      ended_at: string | null
      score: number
      correct_count: number
      final_rank: number | null
      players: number
      gift_type: string
      gift_title: string | null
      gift_message: string | null
      gift_collected: boolean
    }>
  }
}

const SUBJECT_META = [
  { id: "history", label: "History", icon: "📚", gradient: "from-blue-500 to-purple-500" },
  { id: "geography", label: "Geography", icon: "🗺️", gradient: "from-green-500 to-teal-500" },
  { id: "combined", label: "History & Geography", icon: "🌍", gradient: "from-orange-500 to-red-500" },
]

function ProfileContent() {
  const { data: session, status, update: updateSession } = useSession()
  const searchParams = useSearchParams()
  const isWelcome = searchParams.get("welcome") === "1"

  const [data, setData] = useState<ProfilePayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [practiceTab, setPracticeTab] = useState<"4" | "5" | "6">("6")

  // Edit form
  const [editing, setEditing] = useState(false)
  const [editName, setEditName] = useState("")
  const [editGrade, setEditGrade] = useState("")
  const [saving, setSaving] = useState(false)
  const [saveMessage, setSaveMessage] = useState<string | null>(null)
  const [avatarError, setAvatarError] = useState(false)

  useEffect(() => {
    if (status !== "authenticated" || session?.user?.disabled) {
      setLoading(false)
      return
    }
    let mounted = true
    setLoading(true)
    fetch("/api/user/me", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error("Could not load profile")
        return res.json()
      })
      .then((payload: ProfilePayload) => {
        if (!mounted) return
        setData(payload)
        setEditName(payload.profile.name || "")
        setEditGrade(parseGrade(payload.profile.grade) ?? "")
        const studentGrade = toStudentGradeNumber(payload.profile.grade)
        if (studentGrade) {
          setPracticeTab(String(studentGrade) as "4" | "5" | "6")
        }
        if (isWelcome || !payload.profile.grade) {
          setEditing(true)
        }
      })
      .catch((err: unknown) => {
        if (mounted) setError(err instanceof Error ? err.message : "Failed to load profile")
      })
      .finally(() => mounted && setLoading(false))
    return () => { mounted = false }
  }, [status, session?.user?.disabled, isWelcome])

  const visiblePracticeUnits = useMemo(() => {
    const all = data?.practice.units || []
    // Grade 4 History & Geography only (units 11-16); Grade 4 Science (17-24) lives at the unlisted /gs4 page
    if (practiceTab === "4") return all.filter((u) => u.unit_no >= 11 && u.unit_no <= 16)
    if (practiceTab === "5") return all.filter((u) => u.unit_no >= 1 && u.unit_no <= 5)
    return all.filter((u) => u.unit_no >= 6 && u.unit_no <= 10)
  }, [data, practiceTab])

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaveMessage(null)
    setError(null)
    if (!editName.trim()) return setError("Please enter your name")
    if (!editGrade) return setError("Please select your grade or role")

    setSaving(true)
    try {
      const res = await fetch("/api/user/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: editName.trim(), grade: editGrade }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error || "Update failed")

      setData((prev) => (prev ? { ...prev, profile: json.profile } : prev))
      const savedStudentGrade = toStudentGradeNumber(editGrade)
      if (savedStudentGrade) setPracticeTab(String(savedStudentGrade) as "4" | "5" | "6")
      setEditing(false)
      setSaveMessage("Profile saved!")
      // Refresh NextAuth JWT session so navbar & practice selector pick up new grade/name
      await updateSession().catch(() => {})
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to save changes")
    } finally {
      setSaving(false)
    }
  }

  if (status === "loading" || loading) {
    return (
      <main className="relative z-10 min-h-screen flex items-center justify-center p-4">
        <p className="text-lg font-bold text-slate-600">Loading your profile... ⏳</p>
      </main>
    )
  }

  if (status === "unauthenticated" || session?.user?.disabled) {
    return (
      <PracticeLoginGate
        redirectTo="/profile"
        title="your Student Profile"
        disabled={Boolean(session?.user?.disabled)}
      />
    )
  }

  if (!data) {
    return (
      <main className="relative z-10 min-h-screen flex items-center justify-center p-4">
        <Card className="p-6 text-center max-w-md">
          <p className="text-red-600 font-bold mb-4">{error || "Could not load your profile."}</p>
          <Link href="/">
            <Button>Back Home</Button>
          </Link>
        </Card>
      </main>
    )
  }

  const { profile, game, practice } = data
  const initials = (profile.name || profile.email || "S")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .toUpperCase()
    .slice(0, 2)

  const gameLookup = new Map<string, { stars_earned: number; is_completed: boolean }>()
  for (const row of game.progress) {
    gameLookup.set(`${row.subject_name}:${row.level_number}`, row)
  }

  return (
    <main className="relative z-10 min-h-screen p-4 md:p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Top Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link href="/">
            <Button className="kid-btn bg-gradient-to-r from-secondary via-secondary/80 to-secondary text-white px-5 py-2.5">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back Home
            </Button>
          </Link>
          <div className="flex flex-wrap gap-2">
            <Link href={toStudentGradeNumber(profile.grade) === 4 ? "/g4" : "/practice"}>
              <Button className="kid-btn bg-gradient-to-r from-emerald-500 to-teal-600 text-white gap-1.5">
                <BookOpen className="h-4 w-4" />
                Practice Mode
              </Button>
            </Link>
            <Link href="/leaderboard">
              <Button className="kid-btn bg-gradient-to-r from-amber-500 to-orange-600 text-white gap-1.5">
                <Trophy className="h-4 w-4" />
                Leaderboard
              </Button>
            </Link>
          </div>
        </div>

        {/* Welcome / Missing grade banner */}
        {!profile.grade && (
          <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 px-5 py-3 text-sm font-bold text-amber-900">
            👋 Welcome! Please select your Grade or Role below.
          </div>
        )}

        {saveMessage && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-bold text-emerald-700">
            ✅ {saveMessage}
          </div>
        )}
        {error && (
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-bold text-red-700">
            ⚠️ {error}
          </div>
        )}

        {/* Student Identity Card */}
        <Card className="kid-card border-sky-200 bg-white/95 p-5 sm:p-6 shadow-md">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              {profile.image && !avatarError ? (
                <img
                  src={profile.image}
                  alt={profile.name || "Student avatar"}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarError(true)}
                  className="h-16 w-16 rounded-2xl object-cover border-2 border-sky-200 shadow-sm"
                />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-400 to-indigo-500 font-display text-2xl font-extrabold text-white shadow-md">
                  {initials}
                </div>
              )}
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
                  {profile.name || "Student"}
                </h1>
                <p className="text-sm text-slate-500">{profile.email}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs font-bold">
                  <span className="rounded-full bg-indigo-100 border border-indigo-200 px-3 py-0.5 text-indigo-800">
                    {profile.grade ? `🎓 ${formatGradeLabel(profile.grade)}` : "🎓 Grade not set"}
                  </span>
                  <span className="inline-flex items-center gap-1 text-slate-500">
                    <Calendar className="h-3.5 w-3.5" />
                    Joined {new Date(profile.created_at).toLocaleDateString("en-GB", { month: "short", year: "numeric" })}
                  </span>
                </div>
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              onClick={() => setEditing((v) => !v)}
              className="gap-1.5 self-start sm:self-center"
            >
              <Edit3 className="h-4 w-4" />
              {editing ? "Cancel" : "Edit Profile"}
            </Button>
          </div>

          {editing && (
            <form onSubmit={handleSaveProfile} className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-slate-100 pt-4">
              <div>
                <Label htmlFor="prof-name" className="text-xs font-bold">Display Name</Label>
                <Input
                  id="prof-name"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  maxLength={100}
                  required
                  className="mt-1"
                />
              </div>
              <div>
                <Label htmlFor="prof-grade" className="text-xs font-bold">Grade / Role</Label>
                <select
                  id="prof-grade"
                  value={editGrade}
                  onChange={(e) => setEditGrade(e.target.value)}
                  required
                  className="mt-1 h-10 w-full rounded-md border border-input bg-white px-3 text-sm"
                >
                  <option value="" disabled>Select your grade or role</option>
                  {GRADE_OPTIONS.map((g) => (
                    <option key={g.value} value={g.value}>{g.label}</option>
                  ))}
                </select>
              </div>
              <div className="flex items-end">
                <Button
                  type="submit"
                  disabled={saving}
                  className="kid-btn w-full bg-gradient-to-r from-emerald-500 to-teal-600 text-white gap-1.5"
                >
                  <Save className="h-4 w-4" />
                  {saving ? "Saving..." : "Save Changes"}
                </Button>
              </div>
            </form>
          )}
        </Card>

        {/* Combined KPI Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
          <Card className="p-4 bg-white/95 border-amber-200 text-center">
            <div className="mx-auto mb-1 flex h-9 w-9 items-center justify-center rounded-full bg-amber-100 text-amber-600">
              <Star className="h-5 w-5 fill-amber-400" />
            </div>
            <p className="text-2xl font-black text-amber-700">{game.total_stars}</p>
            <p className="text-xs font-bold text-slate-500">Game Stars Earned</p>
          </Card>

          <Card className="p-4 bg-white/95 border-emerald-200 text-center">
            <div className="mx-auto mb-1 flex h-9 w-9 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <Target className="h-5 w-5" />
            </div>
            <p className="text-2xl font-black text-emerald-700">
              {practice.summary.total_attempts > 0 ? `${practice.summary.accuracy_pct}%` : "—"}
            </p>
            <p className="text-xs font-bold text-slate-500">Practice Accuracy</p>
          </Card>

          <Card className="p-4 bg-white/95 border-sky-200 text-center">
            <div className="mx-auto mb-1 flex h-9 w-9 items-center justify-center rounded-full bg-sky-100 text-sky-600">
              <Award className="h-5 w-5" />
            </div>
            <p className="text-2xl font-black text-sky-700">{practice.summary.mastered_questions}</p>
            <p className="text-xs font-bold text-slate-500">Questions Mastered</p>
          </Card>

          <Card className="p-4 bg-white/95 border-purple-200 text-center">
            <div className="mx-auto mb-1 flex h-9 w-9 items-center justify-center rounded-full bg-purple-100 text-purple-600">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <p className="text-2xl font-black text-purple-700">{practice.summary.total_sessions}</p>
            <p className="text-xs font-bold text-slate-500">Practice Sessions Done</p>
          </Card>
        </div>

        {/* Game Mode Summary */}
        <Card className="p-5 sm:p-6 bg-white/95 border-sky-100 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="font-display text-xl font-extrabold text-slate-900 flex items-center gap-2">
              <Gamepad2 className="h-5 w-5 text-indigo-500" />
              Game Mode Progress
            </h2>
            <span className="text-xs font-bold text-slate-500">
              {game.levels_completed} levels completed • Best score: {game.best_points} pts
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {SUBJECT_META.map((subj) => (
              <div key={subj.id} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex items-center gap-2 font-display font-bold text-slate-900 mb-3">
                  <span className="text-xl">{subj.icon}</span>
                  <span>{subj.label}</span>
                </div>
                <div className="space-y-2">
                  {[1, 2, 3].map((lvl) => {
                    const row = gameLookup.get(`${subj.id}:${lvl}`)
                    return (
                      <Link
                        key={lvl}
                        href={`/game?subject=${subj.id}&level=${lvl}`}
                        className="flex items-center justify-between rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs hover:border-indigo-300 transition-colors"
                      >
                        <span className="font-bold text-slate-700">Level {lvl}</span>
                        <span className="flex items-center gap-1.5 font-bold">
                          <span className="text-amber-600">⭐ {row?.stars_earned ?? 0}</span>
                          {row?.is_completed && (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] text-emerald-700">Done</span>
                          )}
                        </span>
                      </Link>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* Practice Mode Mastery by Grade */}
        <Card className="p-5 sm:p-6 bg-white/95 border-emerald-100 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="font-display text-xl font-extrabold text-slate-900 flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-emerald-600" />
                Practice Unit Mastery
              </h2>
              <p className="text-xs text-slate-500">
                Track your unit completion, accuracy, and milestones across all grades.
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-full bg-slate-100 p-1 self-start">
              {(["4", "5", "6"] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setPracticeTab(g)}
                  className={`rounded-full px-3.5 py-1 text-xs font-bold transition-colors ${
                    practiceTab === g ? "bg-emerald-600 text-white shadow-xs" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Grade {g}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {visiblePracticeUnits.map((u) => {
              const milestone = getMasteryMilestone(u.completion_pct, u.attempted)
              const targetHref = u.unit_no >= 11 ? "/g4" : "/practice"
              return (
                <div key={u.unit_id} className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-slate-900 truncate" title={formatPracticeTopicLabel(u)}>
                        {formatPracticeTopicLabel(u)}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {u.mastered} / {u.total_questions} mastered • {u.sessions_completed} session{u.sessions_completed === 1 ? "" : "s"}
                      </p>
                    </div>
                    <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-bold ${milestone.color}`}>
                      {milestone.emoji} {milestone.label}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-500"
                      style={{ width: `${Math.min(100, u.completion_pct)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-600">
                      {u.attempts > 0 ? `Accuracy: ${u.accuracy_pct}%` : "No attempts yet"}
                    </span>
                    <div className="flex items-center gap-2">
                      {u.to_review > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                          <RotateCcw className="h-3 w-3" /> {u.to_review} to review
                        </span>
                      )}
                      <Link href={targetHref} className="font-bold text-emerald-700 hover:underline">
                        Practise →
                      </Link>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </Card>

        {/* Live Quiz History & Collected Badges / Gifts */}
        {data.live && data.live.sessions.length > 0 && (
          <Card className="p-5 sm:p-6 bg-white/95 border-violet-100 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl font-extrabold text-slate-900 flex items-center gap-2">
                <Zap className="h-5 w-5 text-violet-600" />
                Live Quiz Badges, Gifts &amp; History
              </h2>
              <Link href="/live" className="text-xs font-bold text-violet-700 hover:underline">
                Open Live Quiz →
              </Link>
            </div>

            {data.live.sessions.some((s) => s.gift_collected && s.gift_type !== "none") && (
              <div className="flex flex-wrap gap-2">
                {data.live.sessions
                  .filter((s) => s.gift_collected && s.gift_type !== "none")
                  .map((s) => (
                    <Link
                      key={`gift-${s.id}`}
                      href={`/live/${s.pin}`}
                      className="inline-flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-950 hover:bg-amber-100 transition-colors"
                      title={s.gift_message || s.title}
                    >
                      <span className="text-base">
                        {s.gift_type === "certificate" ? "📜" : s.gift_type === "badge" ? "🏅" : "🎁"}
                      </span>
                      <span>
                        {s.gift_title || "Live Quiz Reward"}
                        {s.final_rank ? ` (#${s.final_rank})` : ""}
                      </span>
                    </Link>
                  ))}
              </div>
            )}

            <div className="divide-y divide-slate-100">
              {data.live.sessions.map((s) => (
                <Link
                  key={s.id}
                  href={`/live/${s.pin}`}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm hover:bg-violet-50/40 rounded-lg px-2 -mx-2 transition-colors"
                >
                  <div>
                    <p className="font-bold text-slate-800">{s.title}</p>
                    <p className="text-xs text-slate-500">
                      {s.ended_at
                        ? new Date(s.ended_at).toLocaleDateString("en-GB", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })
                        : ""}{" "}
                      · {s.players} player{s.players === 1 ? "" : "s"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-violet-100 px-3 py-0.5 text-xs font-extrabold text-violet-800">
                      {s.final_rank ? `#${s.final_rank}` : "-"} · {s.score.toLocaleString()} pts
                    </span>
                    {s.gift_type !== "none" && !s.gift_collected && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                        <Gift className="h-3 w-3" /> Collect
                      </span>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          </Card>
        )}

        {/* Recent Practice Sessions */}
        {practice.recent_sessions.length > 0 && (
          <Card className="p-5 sm:p-6 bg-white/95 border-slate-200 shadow-sm">
            <h2 className="font-display text-lg font-extrabold text-slate-900 mb-3">Recent Practice Sessions</h2>
            <div className="divide-y divide-slate-100">
              {practice.recent_sessions.map((s) => {
                const pct = s.answered > 0 ? Math.round((100 * s.correct) / s.answered) : 0
                const sessionPassed = s.answered > 0 && hasPassedLevel(s.correct, s.answered)
                return (
                  <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                    <div>
                      <p className="font-bold text-slate-800">{formatPracticeTopicLabel(s)}</p>
                      <p className="text-xs text-slate-500">
                        {new Date(s.started_at).toLocaleString("en-GB", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full border px-3 py-0.5 text-xs font-extrabold ${
                          sessionPassed
                            ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                            : "bg-amber-50 border-amber-200 text-amber-800"
                        }`}
                      >
                        {s.correct}/{s.answered} ({pct}%) {s.answered > 0 ? (sessionPassed ? "✓ Passed" : "• Retry") : ""}
                      </span>
                      <span className="text-[11px] font-semibold uppercase text-slate-400">
                        {s.exit_reason || "in progress"}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          </Card>
        )}
      </div>
    </main>
  )
}

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <main className="relative z-10 min-h-screen flex items-center justify-center p-4">
          <p className="text-lg font-bold text-slate-600">Loading your profile... ⏳</p>
        </main>
      }
    >
      <ProfileContent />
    </Suspense>
  )
}
