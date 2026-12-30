"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  AlertTriangle,
  BarChart3,
  Check,
  Copy,
  Download,
  Edit2,
  ExternalLink,
  Mail,
  Plus,
  RefreshCw,
  Share2,
  Trash2,
  X,
  Zap,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { FORMAT_LABELS, formatMauritiusDateTime, type LiveFormat, type LiveGiftScope, type LiveGiftType, type LivePacing } from "@/lib/live/shared"
import { SITE_URL } from "@/lib/seo"

interface UnitMeta {
  id: number
  unitNo: number
  label: string
  grade: string
  science: boolean
  mcq: number
  truefalse: number
}

interface SessionRow {
  id: number
  pin: string
  title: string
  format: LiveFormat
  visibility: "public" | "private"
  require_pin?: boolean
  status: string
  phase: string
  pacing: LivePacing
  grade: string | null
  scheduled_at: string
  started_at: string | null
  ended_at: string | null
  max_players: number
  question_seconds: number
  break_seconds: number
  lobby_open_minutes: number
  read_seconds?: number
  show_answers?: boolean
  gift_type: LiveGiftType
  gift_scope?: LiveGiftScope
  gift_payload: { title?: string; message?: string } | null
  unit_ids: number[]
  double_final: boolean
  streak_bonus: boolean
  total_questions: number
  players: number
  connected: number
}

/** Format a Date as YYYY-MM-DDTHH:mm in Mauritius time (UTC+4) for <input type="datetime-local">. */
function toMauritiusInputValue(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Indian/Mauritius",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date)
  const get = (t: string) => parts.find((p) => p.type === t)?.value || "00"
  const hh = get("hour") === "24" ? "00" : get("hour")
  return `${get("year")}-${get("month")}-${get("day")}T${hh}:${get("minute")}`
}

/** Convert a Mauritius datetime-local value back into an ISO string with explicit +04:00 offset. */
function mauritiusInputToIso(val: string): string {
  if (!val) return new Date(Date.now() + 10 * 60_000).toISOString()
  const clean = val.length === 16 ? `${val}:00+04:00` : `${val}+04:00`
  const d = new Date(clean)
  return Number.isNaN(d.getTime()) ? new Date(Date.now() + 10 * 60_000).toISOString() : d.toISOString()
}

export interface LivePrefill {
  title?: string
  unitIds?: number[]
  questionCount?: number
}

export default function LiveQuizAdminTab({ prefill, onConsumePrefill }: { prefill?: LivePrefill | null; onConsumePrefill?: () => void }) {
  const [units, setUnits] = useState<UnitMeta[]>([])
  const [sessions, setSessions] = useState<SessionRow[]>([])
  const [enabled, setEnabled] = useState(false)
  const [running, setRunning] = useState(false)
  const [loading, setLoading] = useState(true)
  const [toggling, setToggling] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<number | null>(null)

  // Form state (create or edit)
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [title, setTitle] = useState("")
  const [format, setFormat] = useState<LiveFormat>("competition")
  const [visibility, setVisibility] = useState<"public" | "private">("public")
  const [requirePin, setRequirePin] = useState(true)
  const [pacing, setPacing] = useState<LivePacing>("auto")
  const [selectedUnits, setSelectedUnits] = useState<number[]>([])
  const [includeScience, setIncludeScience] = useState(false)
  const [useMcq, setUseMcq] = useState(true)
  const [useTf, setUseTf] = useState(true)
  const [questionCount, setQuestionCount] = useState(10)
  const [questionSeconds, setQuestionSeconds] = useState(20)
  const [breakSeconds, setBreakSeconds] = useState(15)
  const [lobbyOpenMinutes, setLobbyOpenMinutes] = useState(2)
  const [readSeconds, setReadSeconds] = useState(1)
  const [maxPlayers, setMaxPlayers] = useState(50)
  const [showAnswers, setShowAnswers] = useState(true)
  const [doubleFinal, setDoubleFinal] = useState(false)
  const [streakBonus, setStreakBonus] = useState(false)
  const [scheduledLocal, setScheduledLocal] = useState(() => toMauritiusInputValue(new Date(Date.now() + 10 * 60_000)))
  const [giftType, setGiftType] = useState<LiveGiftType>("certificate")
  const [giftScope, setGiftScope] = useState<LiveGiftScope>("all")
  const [giftTitle, setGiftTitle] = useState("PSAC Live Quiz Star")
  const [giftMessage, setGiftMessage] = useState("Well done for participating in today's Live Quiz!")
  const [saving, setSaving] = useState(false)

  // Invite modal state
  const [inviteSession, setInviteSession] = useState<SessionRow | null>(null)
  const [inviteEmails, setInviteEmails] = useState("")
  const [inviteQuota, setInviteQuota] = useState<{ used: number; cap: number; remaining: number; mailer: boolean } | null>(null)
  const [sendingInvites, setSendingInvites] = useState(false)
  const [inviteResult, setInviteResult] = useState<string | null>(null)

  // Results modal state
  const [resultsSession, setResultsSession] = useState<SessionRow | null>(null)
  const [resultsData, setResultsData] = useState<{ players: any[]; questions: any[] } | null>(null)
  const [loadingResults, setLoadingResults] = useState(false)

  const loadAll = useCallback(async () => {
    setError(null)
    try {
      const [metaRes, listRes] = await Promise.all([
        fetch("/api/admin/live/meta", { cache: "no-store" }),
        fetch("/api/admin/live", { cache: "no-store" }),
      ])
      if (metaRes.ok) {
        const m = await metaRes.json()
        setUnits(m.units || [])
        setEnabled(!!m.enabled)
        setRunning(!!m.running)
      }
      if (listRes.ok) {
        const l = await listRes.json()
        setSessions(l.sessions || [])
      }
    } catch {
      setError("Failed to load live quiz data.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  // Handle prefill from TestPaperGenerator
  useEffect(() => {
    if (!prefill) return
    setEditingId(null)
    setTitle(prefill.title || "Live Revision Quiz")
    if (prefill.unitIds?.length) {
      setSelectedUnits(prefill.unitIds)
      if (units.some((u) => u.science && prefill.unitIds!.includes(u.id))) setIncludeScience(true)
    }
    if (prefill.questionCount) setQuestionCount(Math.min(40, Math.max(3, prefill.questionCount)))
    setScheduledLocal(toMauritiusInputValue(new Date(Date.now() + 10 * 60_000)))
    setShowForm(true)
    onConsumePrefill?.()
  }, [prefill, units, onConsumePrefill])

  const visibleUnits = useMemo(() => units.filter((u) => includeScience || !u.science), [units, includeScience])

  const availablePool = useMemo(() => {
    return units
      .filter((u) => selectedUnits.includes(u.id))
      .reduce((sum, u) => sum + (useMcq ? u.mcq : 0) + (useTf ? u.truefalse : 0), 0)
  }, [units, selectedUnits, useMcq, useTf])

  const toggleFeature = async () => {
    setToggling(true)
    setError(null)
    try {
      const res = await fetch("/api/admin/live/meta", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: !enabled }),
      })
      if (res.ok) {
        const d = await res.json()
        setEnabled(!!d.enabled)
        setNotice(d.enabled ? "Live Quiz is now visible to students." : "Live Quiz is now hidden from students.")
      }
    } finally {
      setToggling(false)
    }
  }

  const openNewForm = () => {
    setEditingId(null)
    setTitle("")
    setFormat("competition")
    setVisibility("public")
    setRequirePin(true)
    setPacing("auto")
    setSelectedUnits([])
    setIncludeScience(false)
    setUseMcq(true)
    setUseTf(true)
    setQuestionCount(10)
    setQuestionSeconds(20)
    setBreakSeconds(15)
    setLobbyOpenMinutes(2)
    setReadSeconds(1)
    setMaxPlayers(50)
    setShowAnswers(true)
    setDoubleFinal(false)
    setStreakBonus(false)
    setScheduledLocal(toMauritiusInputValue(new Date(Date.now() + 10 * 60_000)))
    setGiftType("certificate")
    setGiftScope("all")
    setGiftTitle("PSAC Live Quiz Star")
    setGiftMessage("Well done for participating in today's Live Quiz!")
    setShowForm(true)
  }

  const openEditOrCopy = (s: SessionRow, asCopy: boolean) => {
    setEditingId(asCopy ? null : s.id)
    setTitle(asCopy ? `${s.title} (Copy)` : s.title)
    setFormat(s.format)
    setVisibility(s.visibility)
    setRequirePin(s.require_pin !== false)
    setPacing(s.pacing)
    setSelectedUnits(s.unit_ids || [])
    setIncludeScience(units.some((u) => u.science && (s.unit_ids || []).includes(u.id)))
    setQuestionCount(Math.max(3, s.total_questions || 10))
    setQuestionSeconds(s.question_seconds)
    setBreakSeconds(s.break_seconds)
    setLobbyOpenMinutes(s.lobby_open_minutes)
    setReadSeconds(s.read_seconds ?? 1)
    setMaxPlayers(s.max_players)
    setShowAnswers(s.show_answers !== false)
    setDoubleFinal(!!s.double_final)
    setStreakBonus(!!s.streak_bonus)
    setScheduledLocal(
      toMauritiusInputValue(asCopy ? new Date(Date.now() + 15 * 60_000) : new Date(s.scheduled_at))
    )
    setGiftType(s.gift_type || "none")
    setGiftScope(s.gift_scope || "all")
    setGiftTitle(s.gift_payload?.title || "")
    setGiftMessage(s.gift_payload?.message || "")
    setShowForm(true)
  }

  const saveSession = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    setNotice(null)
    const types: string[] = []
    if (useMcq) types.push("mcq")
    if (useTf) types.push("truefalse")
    const payload = {
      title,
      format,
      visibility,
      requirePin,
      pacing,
      unitIds: selectedUnits,
      includeScience,
      types,
      questionCount,
      questionSeconds,
      breakSeconds,
      lobbyOpenMinutes,
      readSeconds,
      maxPlayers,
      showAnswers,
      doubleFinal,
      streakBonus,
      scheduledAt: mauritiusInputToIso(scheduledLocal),
      giftType,
      giftScope,
      giftTitle,
      giftMessage,
    }
    try {
      const url = editingId ? `/api/admin/live/${editingId}` : "/api/admin/live"
      const res = await fetch(url, {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(d.error || "Could not save session.")
      } else {
        setShowForm(false)
        setEditingId(null)
        setNotice(
          editingId
            ? "Session updated."
            : `Live Quiz created! PIN: ${d.pin} (${d.questionCount} questions).${d.warning ? ` ${d.warning}` : ""}`
        )
        await loadAll()
      }
    } catch {
      setError("Network error while saving session.")
    } finally {
      setSaving(false)
    }
  }

  const deleteSession = async (s: SessionRow) => {
    if (!confirm(`Delete "${s.title}" (PIN ${s.pin})? This removes its scores too.`)) return
    const res = await fetch(`/api/admin/live/${s.id}`, { method: "DELETE" })
    if (!res.ok) {
      const d = await res.json().catch(() => ({}))
      setError(d.error || "Cannot delete session.")
    } else {
      setNotice("Session deleted.")
      await loadAll()
    }
  }

  const cancelSession = async (s: SessionRow) => {
    if (!confirm(`Cancel "${s.title}" (PIN ${s.pin})?`)) return
    const res = await fetch(`/api/admin/live/${s.id}/action`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "cancel" }),
    })
    if (!res.ok) {
      const d = await res.json().catch(() => ({}))
      setError(d.error || "Could not cancel session.")
    } else {
      setNotice("Session cancelled.")
      await loadAll()
    }
  }

  const openInvite = async (s: SessionRow) => {
    setInviteSession(s)
    setInviteEmails("")
    setInviteResult(null)
    const r = await fetch(`/api/admin/live/${s.id}/invite`, { cache: "no-store" })
    if (r.ok) setInviteQuota(await r.json())
  }

  const sendInvites = async () => {
    if (!inviteSession || !inviteEmails.trim()) return
    setSendingInvites(true)
    setInviteResult(null)
    try {
      const res = await fetch(`/api/admin/live/${inviteSession.id}/invite`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emails: inviteEmails }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) setInviteResult(`Error: ${d.error || "Failed to send"}`)
      else {
        setInviteResult(`Sent ${d.sent} email invitation(s).${d.failed?.length ? ` Failed: ${d.failed.join(", ")}` : ""}`)
        setInviteEmails("")
        const q = await fetch(`/api/admin/live/${inviteSession.id}/invite`, { cache: "no-store" })
        if (q.ok) setInviteQuota(await q.json())
      }
    } finally {
      setSendingInvites(false)
    }
  }

  const openResults = async (s: SessionRow) => {
    setResultsSession(s)
    setResultsData(null)
    setLoadingResults(true)
    try {
      const r = await fetch(`/api/admin/live/${s.id}`, { cache: "no-store" })
      if (r.ok) setResultsData(await r.json())
    } finally {
      setLoadingResults(false)
    }
  }

  const toggleGradePreset = (gradeKey: string) => {
    const ids = visibleUnits.filter((u) => u.grade === gradeKey).map((u) => u.id)
    const allIn = ids.length > 0 && ids.every((id) => selectedUnits.includes(id))
    if (allIn) setSelectedUnits((prev) => prev.filter((id) => !ids.includes(id)))
    else setSelectedUnits((prev) => Array.from(new Set([...prev, ...ids])))
  }

  const activeRunning = running || sessions.some((s) => s.status === "live" || s.status === "lobby")

  return (
    <div className="space-y-6">
      {/* Running session deploy warning (R1) */}
      {activeRunning && (
        <div className="flex items-center gap-3 rounded-2xl border-2 border-amber-300 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-900">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
          <span>A live session is currently open or running - avoid deploying new code to Render until it finishes.</span>
        </div>
      )}

      {/* Header + Master Feature Switch */}
      <Card className="p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-xl sm:text-2xl font-bold text-slate-900">
              <Zap className="h-6 w-6 text-violet-600" />
              Live Quiz Management
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Create scheduled competitions, contests and classroom live quizzes. Questions are pulled from Practice Mode (MCQ &amp; True/False only).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant={enabled ? "default" : "outline"}
              disabled={toggling}
              onClick={toggleFeature}
              className={enabled ? "bg-emerald-600 hover:bg-emerald-700 text-white" : "border-slate-300 text-slate-700"}
            >
              {enabled ? "Live Quiz: ON (Visible)" : "Live Quiz: OFF (Hidden)"}
            </Button>
            <Button type="button" onClick={openNewForm} className="bg-violet-600 hover:bg-violet-700 text-white gap-1.5">
              <Plus className="h-4 w-4" />
              Create Live Quiz
            </Button>
            <Button type="button" variant="outline" size="icon" onClick={() => void loadAll()} title="Refresh">
              <RefreshCw className="h-4 w-4" />
            </Button>
          </div>
        </div>
        {!enabled && (
          <p className="mt-3 text-xs text-slate-500">
            While OFF, students do not see the Live Quiz button on the home page or public listings. You can still test private PIN rooms directly at <code>/live/PIN</code>.
          </p>
        )}
      </Card>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">{error}</div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">{notice}</div>
      )}

      {/* Create / Edit Form */}
      {showForm && (
        <Card className="p-6 border-2 border-violet-200">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-bold text-slate-900">
              {editingId ? "Edit Scheduled Live Quiz" : "Create New Live Quiz"}
            </h3>
            <Button type="button" variant="ghost" size="icon" onClick={() => setShowForm(false)}>
              <X className="h-4 w-4" />
            </Button>
          </div>

          <form onSubmit={saveSession} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="sm:col-span-2">
                <Label htmlFor="live-title">Session Title *</Label>
                <Input
                  id="live-title"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Grade 6 History Live Challenge"
                />
              </div>
              <div>
                <Label htmlFor="live-format">Format</Label>
                <select
                  id="live-format"
                  value={format}
                  onChange={(e) => setFormat(e.target.value as LiveFormat)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="competition">Competition</option>
                  <option value="contest">Contest</option>
                  <option value="event">Event</option>
                </select>
              </div>
              <div>
                <Label htmlFor="live-visibility">Room Access</Label>
                <select
                  id="live-visibility"
                  value={!requirePin ? "open" : visibility}
                  onChange={(e) => {
                    const v = e.target.value
                    if (v === "open") {
                      setRequirePin(false)
                      setVisibility("public")
                    } else {
                      setRequirePin(true)
                      setVisibility(v === "private" ? "private" : "public")
                    }
                  }}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="open">Open Join (No PIN - any registered student)</option>
                  <option value="public">Public with PIN (listed on /live)</option>
                  <option value="private">Private with PIN (link / PIN only)</option>
                </select>
              </div>
            </div>

            {/* Unit selection (like Test Paper Generator) */}
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label className="text-sm font-bold text-slate-800">
                  Select Units (Pool: {availablePool} MCQ/True-False questions)
                </Label>
                <div className="flex flex-wrap items-center gap-1.5">
                  {["4", "5", "6"].map((g) => (
                    <Button key={g} type="button" size="sm" variant="outline" onClick={() => toggleGradePreset(g)} className="h-7 text-xs">
                      Toggle Grade {g}
                    </Button>
                  ))}
                  <label className="ml-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
                    <input
                      type="checkbox"
                      checked={includeScience}
                      onChange={(e) => {
                        setIncludeScience(e.target.checked)
                        if (!e.target.checked) {
                          const sciIds = new Set(units.filter((u) => u.science).map((u) => u.id))
                          setSelectedUnits((prev) => prev.filter((id) => !sciIds.has(id)))
                        }
                      }}
                    />
                    Include Science
                  </label>
                </div>
              </div>
              <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3 max-h-52 overflow-y-auto pt-1">
                {visibleUnits.map((u) => {
                  const checked = selectedUnits.includes(u.id)
                  const count = (useMcq ? u.mcq : 0) + (useTf ? u.truefalse : 0)
                  return (
                    <label
                      key={u.id}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs cursor-pointer ${
                        checked ? "border-violet-400 bg-violet-50 font-semibold text-violet-900" : "border-slate-200 bg-white text-slate-700"
                      }`}
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) setSelectedUnits((p) => [...p, u.id])
                            else setSelectedUnits((p) => p.filter((id) => id !== u.id))
                          }}
                        />
                        <span className="truncate">{u.label}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-slate-500">{count}</span>
                    </label>
                  )
                })}
              </div>
              <div className="flex flex-wrap gap-4 pt-1 text-xs">
                <label className="inline-flex items-center gap-1.5 font-medium">
                  <input type="checkbox" checked={useMcq} onChange={(e) => setUseMcq(e.target.checked)} />
                  Multiple Choice (MCQ)
                </label>
                <label className="inline-flex items-center gap-1.5 font-medium">
                  <input type="checkbox" checked={useTf} onChange={(e) => setUseTf(e.target.checked)} />
                  True / False
                </label>
              </div>
            </div>

            {/* Timing & Gameplay settings */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <Label htmlFor="live-when">Start Date &amp; Time (Mauritius UTC+4)</Label>
                <Input
                  id="live-when"
                  type="datetime-local"
                  value={scheduledLocal}
                  onChange={(e) => setScheduledLocal(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="live-decalage">Start Delay / Décalage (min)</Label>
                <Input
                  id="live-decalage"
                  type="number"
                  min={0}
                  max={30}
                  value={lobbyOpenMinutes}
                  onChange={(e) => setLobbyOpenMinutes(Number(e.target.value))}
                />
              </div>
              <div>
                <Label htmlFor="live-pacing">Pacing Mode</Label>
                <select
                  id="live-pacing"
                  value={pacing}
                  onChange={(e) => setPacing(e.target.value as LivePacing)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="auto">Auto-advance (Event / Competition)</option>
                  <option value="host">Host clicks Next (Classroom)</option>
                </select>
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <Label htmlFor="live-cap">Max Players (2-250)</Label>
                  <button
                    type="button"
                    onClick={() => setMaxPlayers(250)}
                    className="text-[11px] font-bold text-violet-700 hover:underline"
                  >
                    Set Max (250)
                  </button>
                </div>
                <Input
                  id="live-cap"
                  type="number"
                  min={2}
                  max={250}
                  value={maxPlayers}
                  onChange={(e) => setMaxPlayers(Number(e.target.value))}
                />
              </div>
              <div>
                <Label htmlFor="live-qcount">Number of Questions (3-40)</Label>
                <Input
                  id="live-qcount"
                  type="number"
                  min={3}
                  max={40}
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value))}
                />
              </div>
              <div>
                <Label htmlFor="live-qsec">Question Timer (seconds)</Label>
                <Input
                  id="live-qsec"
                  type="number"
                  min={10}
                  max={90}
                  value={questionSeconds}
                  onChange={(e) => setQuestionSeconds(Number(e.target.value))}
                />
              </div>
              <div>
                <Label htmlFor="live-bsec">Break Between Questions (seconds)</Label>
                <Input
                  id="live-bsec"
                  type="number"
                  min={5}
                  max={60}
                  value={breakSeconds}
                  onChange={(e) => setBreakSeconds(Number(e.target.value))}
                />
              </div>
              <div>
                <Label htmlFor="live-readsec">Read-First Delay (0-5s)</Label>
                <Input
                  id="live-readsec"
                  type="number"
                  min={0}
                  max={5}
                  value={readSeconds}
                  onChange={(e) => setReadSeconds(Number(e.target.value))}
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-5 text-xs font-medium text-slate-700">
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" checked={showAnswers} onChange={(e) => setShowAnswers(e.target.checked)} />
                Show correct answer after each question (uncheck to hide until the end)
              </label>
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" checked={doubleFinal} onChange={(e) => setDoubleFinal(e.target.checked)} />
                Double points on final question
              </label>
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" checked={streakBonus} onChange={(e) => setStreakBonus(e.target.checked)} />
                +100 streak bonus (3+ right in a row)
              </label>
            </div>

            {/* Gift settings */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 rounded-xl border border-amber-200 bg-amber-50/60 p-4">
              <div>
                <Label htmlFor="live-gift-type">End-of-Session Gift</Label>
                <select
                  id="live-gift-type"
                  value={giftType}
                  onChange={(e) => setGiftType(e.target.value as LiveGiftType)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="none">No gift</option>
                  <option value="certificate">Downloadable PDF Certificate</option>
                  <option value="badge">Digital Achievement Badge (shown on Profile)</option>
                  <option value="message">Custom Reward Message / Code</option>
                </select>
              </div>
              {giftType !== "none" && (
                <>
                  <div>
                    <Label htmlFor="live-gift-scope">Who Gets the Gift</Label>
                    <select
                      id="live-gift-scope"
                      value={giftScope}
                      onChange={(e) => setGiftScope(e.target.value as LiveGiftScope)}
                      className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="all">All participants</option>
                      <option value="top3">Top 3 players only</option>
                      <option value="winner">1st place winner only</option>
                    </select>
                  </div>
                  <div>
                    <Label htmlFor="live-gift-title">Gift Title</Label>
                    <Input
                      id="live-gift-title"
                      value={giftTitle}
                      onChange={(e) => setGiftTitle(e.target.value)}
                      placeholder="e.g. Independence Day Champion"
                    />
                  </div>
                  <div>
                    <Label htmlFor="live-gift-msg">Gift Message</Label>
                    <Input
                      id="live-gift-msg"
                      value={giftMessage}
                      onChange={(e) => setGiftMessage(e.target.value)}
                      placeholder="Shown when the student collects their gift"
                    />
                  </div>
                </>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setShowForm(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving || selectedUnits.length === 0} className="bg-violet-600 hover:bg-violet-700 text-white">
                {saving ? "Saving…" : editingId ? "Save Changes" : "Create Live Quiz"}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Sessions list */}
      <Card className="p-5">
        <h3 className="mb-4 text-lg font-bold text-slate-900">Sessions ({sessions.length})</h3>
        {loading ? (
          <p className="py-8 text-center text-sm text-slate-500">Loading sessions…</p>
        ) : sessions.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">No live sessions yet. Click &ldquo;Create Live Quiz&rdquo; to start.</p>
        ) : (
          <div className="space-y-3">
            {sessions.map((s) => {
              const joinLink = `${SITE_URL}/live/${s.pin}`
              const waHref = `https://wa.me/?text=${encodeURIComponent(`Join "${s.title}" Live Quiz on PSAC Learning Hub!\nStarts: ${formatMauritiusDateTime(s.scheduled_at)} (Mauritius)\nPIN: ${s.pin}\n${joinLink}`)}`
              const statusColor =
                s.status === "live"
                  ? "bg-rose-100 text-rose-700"
                  : s.status === "lobby"
                    ? "bg-emerald-100 text-emerald-700"
                    : s.status === "scheduled"
                      ? "bg-sky-100 text-sky-700"
                      : s.status === "ended"
                        ? "bg-slate-100 text-slate-700"
                        : "bg-slate-100 text-slate-400"
              return (
                <div
                  key={s.id}
                  className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-xl border border-slate-200 p-4 hover:border-violet-200 transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase ${statusColor}`}>
                        {s.status}
                      </span>
                      {s.require_pin === false ? (
                        <span className="text-xs font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                          OPEN (No PIN)
                        </span>
                      ) : (
                        <span className="font-mono text-xs font-black text-violet-700 bg-violet-50 px-2 py-0.5 rounded">
                          PIN {s.pin}
                        </span>
                      )}
                      <span className="text-xs font-semibold text-slate-500">
                        {FORMAT_LABELS[s.format]} · {s.visibility} · {s.pacing === "host" ? "Host-paced" : "Auto"}
                      </span>
                    </div>
                    <p className="font-bold text-slate-900 truncate">{s.title}</p>
                    <p className="text-xs text-slate-500">
                      Starts: {formatMauritiusDateTime(s.scheduled_at)} (Mauritius) · {s.total_questions} Qs ({s.question_seconds}s / {s.break_seconds}s break) ·{" "}
                      <strong>
                        {s.players}/{s.max_players} players
                      </strong>
                      {s.connected > 0 ? ` (${s.connected} live)` : ""}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <Link
                      href={`/live/host/${s.id}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-violet-700"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Host Screen
                    </Link>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 text-xs gap-1"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(joinLink)
                          setCopiedId(s.id)
                          setTimeout(() => setCopiedId(null), 1800)
                        } catch {}
                      }}
                    >
                      {copiedId === s.id ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedId === s.id ? "Copied" : "Link"}
                    </Button>
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      WhatsApp
                    </a>
                    {(s.status === "scheduled" || s.status === "lobby") && (
                      <Button type="button" size="sm" variant="outline" className="h-8 text-xs gap-1" onClick={() => void openInvite(s)}>
                        <Mail className="h-3.5 w-3.5" />
                        Email
                      </Button>
                    )}
                    <Button type="button" size="sm" variant="outline" className="h-8 text-xs gap-1" onClick={() => void openResults(s)}>
                      <BarChart3 className="h-3.5 w-3.5" />
                      Results
                    </Button>
                    {(s.status === "scheduled" || s.status === "lobby") && (
                      <Button type="button" size="sm" variant="outline" className="h-8 text-xs gap-1" onClick={() => openEditOrCopy(s, false)}>
                        <Edit2 className="h-3.5 w-3.5" />
                        Edit
                      </Button>
                    )}
                    <Button type="button" size="sm" variant="outline" className="h-8 text-xs" onClick={() => openEditOrCopy(s, true)}>
                      Duplicate
                    </Button>
                    {(s.status === "scheduled" || s.status === "lobby" || s.status === "live") && (
                      <Button type="button" size="sm" variant="outline" className="h-8 text-xs text-amber-700" onClick={() => void cancelSession(s)}>
                        Cancel
                      </Button>
                    )}
                    {s.status !== "live" && s.status !== "lobby" && (
                      <Button type="button" size="sm" variant="outline" className="h-8 text-xs text-rose-600" onClick={() => void deleteSession(s)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </Card>

      {/* Email Invite Modal */}
      {inviteSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setInviteSession(null)}>
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">Email Invitations - PIN {inviteSession.pin}</h3>
              <Button type="button" variant="ghost" size="icon" onClick={() => setInviteSession(null)}>
                <X className="h-4 w-4" />
              </Button>
            </div>
            {inviteQuota && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
                Brevo daily invite budget remaining today: <strong>{inviteQuota.remaining} / {inviteQuota.cap}</strong> (keeps room for sign-up OTPs). For large groups, prefer the WhatsApp link.
              </div>
            )}
            <div>
              <Label htmlFor="invite-emails">Email addresses (comma, space or line separated, max 50 per send)</Label>
              <Textarea
                id="invite-emails"
                rows={4}
                value={inviteEmails}
                onChange={(e) => setInviteEmails(e.target.value)}
                placeholder="student1@example.com, student2@example.com"
              />
            </div>
            {inviteResult && <p className="text-xs font-semibold text-slate-700">{inviteResult}</p>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setInviteSession(null)}>
                Close
              </Button>
              <Button type="button" disabled={sendingInvites || !inviteEmails.trim()} onClick={() => void sendInvites()} className="bg-violet-600 text-white hover:bg-violet-700">
                {sendingInvites ? "Sending…" : "Send Invitations"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Results Modal */}
      {resultsSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setResultsSession(null)}>
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold text-slate-900">{resultsSession.title} - Results</h3>
                <p className="text-xs text-slate-500">PIN {resultsSession.pin}</p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={`/api/admin/live/${resultsSession.id}/export`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export CSV
                </a>
                <Button type="button" variant="ghost" size="icon" onClick={() => setResultsSession(null)}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>
            {loadingResults ? (
              <p className="py-8 text-center text-sm text-slate-500">Loading results…</p>
            ) : !resultsData ? (
              <p className="py-8 text-center text-sm text-slate-500">No data available.</p>
            ) : (
              <>
                <div>
                  <h4 className="mb-2 text-sm font-bold text-slate-800">Players ({resultsData.players.length})</h4>
                  {resultsData.players.length === 0 ? (
                    <p className="text-xs text-slate-500">No players joined.</p>
                  ) : (
                    <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-600">
                          <tr>
                            <th className="px-3 py-2">#</th>
                            <th className="px-3 py-2">Player</th>
                            <th className="px-3 py-2">Score</th>
                            <th className="px-3 py-2">Correct</th>
                          </tr>
                        </thead>
                        <tbody>
                          {resultsData.players.map((p: any) => (
                            <tr key={p.playerId} className="border-t border-slate-100">
                              <td className="px-3 py-1.5 font-bold">{p.rank ?? "-"}</td>
                              <td className="px-3 py-1.5">{p.avatar} {p.name}{p.removed ? " (removed)" : ""}</td>
                              <td className="px-3 py-1.5 font-mono font-bold">{p.score}</td>
                              <td className="px-3 py-1.5">{p.correct}/{p.answered}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
                <div>
                  <h4 className="mb-2 text-sm font-bold text-slate-800">Question Accuracy</h4>
                  <div className="space-y-1.5">
                    {resultsData.questions.map((q: any) => {
                      const pct = q.answered ? Math.round((q.correct / q.answered) * 100) : null
                      return (
                        <div key={q.index} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-1.5 text-xs">
                          <span className="truncate text-slate-800">Q{q.index + 1}. {q.text}</span>
                          <span className="shrink-0 font-bold text-slate-700">
                            {pct != null ? `${pct}% (${q.correct}/${q.answered})` : "-"}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
