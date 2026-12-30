"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useSession } from "next-auth/react"
import { motion } from "framer-motion"
import { ArrowLeft, Calendar, Gift, Radio, Share2, Trophy, Users, Zap } from "lucide-react"
import { SoundToggle } from "@/components/sound-toggle"
import { DodoMascot } from "@/components/dodo-mascot"
import { LivePresencePing } from "@/components/live/LivePresencePing"
import { FORMAT_LABELS, formatMauritiusDateTime, type LiveFormat } from "@/lib/live/shared"
import { SITE_URL } from "@/lib/seo"

interface UpcomingItem {
  id: number
  pin: string
  title: string
  format: LiveFormat
  requirePin: boolean
  status: "scheduled" | "lobby" | "live"
  scheduledAt: string
  lobbyOpensAt: string
  players: number
  maxPlayers: number
  totalQuestions: number
  questionSeconds: number
  topic: string
}

interface RecentItem {
  id: number
  pin: string
  title: string
  format: LiveFormat
  endedAt: string
  players: number
  topic: string
  top3: Array<{ name: string; avatar: string; score: number; rank: number }>
}

interface MyItem {
  id: number
  pin: string
  title: string
  endedAt: string
  score: number
  rank: number | null
  players: number
  giftType: string
  giftCollected: boolean
}

interface HubPayload {
  enabled: boolean
  loggedIn: boolean
  online: number
  upcoming: UpcomingItem[]
  recent: RecentItem[]
  mine: MyItem[]
}

function CountdownPill({ iso }: { iso: string }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  const diff = Math.max(0, Date.parse(iso) - now)
  if (diff <= 0) return <span className="text-emerald-700 font-black">Starting now</span>
  const totalSec = Math.floor(diff / 1000)
  const days = Math.floor(totalSec / 86400)
  const hrs = Math.floor((totalSec % 86400) / 3600)
  const mins = Math.floor((totalSec % 3600) / 60)
  const secs = totalSec % 60
  if (days > 0) return <span>In {days}d {hrs}h</span>
  if (hrs > 0) return <span>In {hrs}h {mins}m</span>
  return <span className="tabular-nums">In {mins}:{String(secs).padStart(2, "0")}</span>
}

export default function LiveHubPage() {
  const router = useRouter()
  const { status: authStatus } = useSession()
  const [data, setData] = useState<HubPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [digits, setDigits] = useState<string[]>(["", "", "", "", "", ""])
  const [pinError, setPinError] = useState<string | null>(null)
  const inputsRef = useRef<Array<HTMLInputElement | null>>([])

  const load = () => {
    fetch("/api/live/sessions", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setData(d)
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
    const t = setInterval(load, 15_000)
    return () => clearInterval(t)
  }, [])

  const submitPin = (pinStr: string) => {
    const clean = pinStr.replace(/\D/g, "")
    if (clean.length !== 6) {
      setPinError("Please enter all 6 digits of the quiz PIN.")
      return
    }
    setPinError(null)
    router.push(`/live/${clean}`)
  }

  const handleDigit = (idx: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, "")
    setPinError(null)
    if (cleaned.length > 1) {
      const slice = cleaned.slice(0, 6).split("")
      const next = ["", "", "", "", "", ""]
      slice.forEach((ch, i) => (next[i] = ch))
      setDigits(next)
      if (slice.length === 6) submitPin(next.join(""))
      else inputsRef.current[Math.min(5, slice.length)]?.focus()
      return
    }
    const next = [...digits]
    next[idx] = cleaned
    setDigits(next)
    if (cleaned && idx < 5) inputsRef.current[idx + 1]?.focus()
    if (cleaned && idx === 5 && next.every(Boolean)) submitPin(next.join(""))
  }

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[idx] && idx > 0) {
      inputsRef.current[idx - 1]?.focus()
    }
    if (e.key === "Enter") submitPin(digits.join(""))
  }

  const online = data?.online ?? 0
  const liveNow = (data?.upcoming || []).filter((s) => s.status === "live" || s.status === "lobby")
  const scheduled = (data?.upcoming || []).filter((s) => s.status === "scheduled")

  return (
    <main className="min-h-screen bg-gradient-to-b from-[#F5F3FF] via-white to-[#FFFBEB] pb-16">
      <LivePresencePing />

      {/* Top navigation */}
      <header className="sticky top-0 z-20 border-b border-violet-100/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3.5 py-1.5 text-xs sm:text-sm font-extrabold text-slate-700 hover:bg-slate-200"
            >
              <ArrowLeft className="h-4 w-4" />
              Home
            </Link>
            <Link
              href="/leaderboard?tab=live"
              className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3.5 py-1.5 text-xs sm:text-sm font-extrabold text-amber-800 hover:bg-amber-200"
            >
              <Trophy className="h-4 w-4" />
              <span className="hidden sm:inline">Live Standings</span>
            </Link>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-black text-emerald-700 ring-1 ring-emerald-200">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
              {Math.max(1, online)} online
            </span>
            <SoundToggle />
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-4 pt-5 sm:pt-7 space-y-7">
        {/* Balanced Hero + 6-digit PIN card (stylish yet keeps public sessions visible below) */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden rounded-[1.75rem] border-2 border-violet-100 bg-gradient-to-br from-white via-violet-50/40 to-amber-50/35 p-5 sm:p-6 shadow-[0_14px_36px_-16px_rgba(109,91,255,0.26)]"
        >
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            {/* Left: Dodo + title + concise intro */}
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 text-center sm:text-left">
              <div className="shrink-0">
                <DodoMascot mood="happy" size="sm" />
              </div>
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-100 px-3 py-0.5 text-[11px] font-black uppercase tracking-widest text-violet-700">
                  <Zap className="h-3 w-3" />
                  Live Quiz Arena
                </span>
                <h1 className="font-display text-2xl sm:text-4xl font-extrabold leading-tight text-slate-900">
                  Join a Live Quiz
                </h1>
                <p className="max-w-md text-xs sm:text-sm font-semibold text-slate-500">
                  Compete live in Mauritius History &amp; Geography — pick an open quiz below or enter a 6-digit PIN.
                </p>
                {authStatus === "unauthenticated" && (
                  <div className="inline-block pt-0.5">
                    <span className="inline-block rounded-full bg-sky-50 px-3.5 py-1 text-xs font-bold text-sky-800 ring-1 ring-sky-200">
                      Registered students can play:{" "}
                      <Link href="/auth/login?redirectTo=/live" className="underline font-black text-sky-900">
                        Log in
                      </Link>{" "}
                      or{" "}
                      <Link href="/auth/sign-up" className="underline font-black text-sky-900">
                        Sign up free
                      </Link>
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Right: Inset 6-box PIN card */}
            <div className="flex flex-col items-center rounded-2xl bg-white/95 px-4 py-3.5 ring-1 ring-violet-100 shadow-xs shrink-0">
              <p className="mb-2 text-[11px] font-black uppercase tracking-wider text-slate-400">
                Have a 6-digit PIN?
              </p>
              <div className="flex justify-center gap-1.5">
                {digits.map((d, i) => (
                  <input
                    key={i}
                    ref={(el) => {
                      inputsRef.current[i] = el
                    }}
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={d}
                    onChange={(e) => handleDigit(i, e.target.value)}
                    onKeyDown={(e) => handleKeyDown(i, e)}
                    aria-label={`PIN digit ${i + 1}`}
                    className="h-11 w-10 sm:h-12 sm:w-11 rounded-xl border-2 border-violet-200 bg-violet-50/40 text-center font-display text-xl sm:text-2xl font-black text-slate-900 outline-none transition-all focus:border-violet-600 focus:bg-white focus:ring-4 focus:ring-violet-200"
                  />
                ))}
              </div>
              {pinError && <p className="mt-1.5 text-xs font-bold text-rose-600">{pinError}</p>}
              <button
                type="button"
                onClick={() => submitPin(digits.join(""))}
                className="mt-3 w-full rounded-full bg-violet-600 px-6 py-2.5 text-xs sm:text-sm font-black text-white shadow-[0_4px_0_#4c1d95] transition-transform active:translate-y-0.5 hover:bg-violet-700"
              >
                Enter Quiz Room
              </button>
            </div>
          </div>
        </motion.section>

        {loading && (
          <div className="py-10 text-center text-sm font-bold text-slate-400">Loading live sessions…</div>
        )}

        {!loading && data && !data.enabled && (
          <section className="rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xs">
            <p className="text-4xl">🗓️</p>
            <h2 className="mt-2 font-display text-2xl font-extrabold text-slate-800">
              No public Live Quizzes right now
            </h2>
            <p className="mt-1 text-sm font-semibold text-slate-500">
              Public competitions will appear here as soon as the next event is announced. If you received a private PIN, enter it above.
            </p>
          </section>
        )}

        {/* Live Now / Open Lobby */}
        {!loading && data?.enabled && liveNow.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <Radio className="h-5 w-5 text-rose-500 animate-pulse" />
              <h2 className="font-display text-2xl font-extrabold text-slate-900">Live &amp; Open Now</h2>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {liveNow.map((s, idx) => {
                const started = s.status === "live"
                const waUrl = `https://wa.me/?text=${encodeURIComponent(
                  s.requirePin
                    ? `Join "${s.title}" Live Quiz on PSAC Learning Hub! PIN: ${s.pin} ${SITE_URL}/live/${s.pin}`
                    : `Join "${s.title}" Open Live Quiz (no PIN needed) on PSAC Learning Hub! ${SITE_URL}/live/${s.pin}`
                )}`
                return (
                  <motion.div
                    key={s.id}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.06 }}
                    className="flex flex-col justify-between rounded-3xl border-2 border-violet-200 bg-white p-5 shadow-sm"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-black uppercase ${
                            started ? "bg-rose-100 text-rose-700" : "bg-emerald-100 text-emerald-700"
                          }`}
                        >
                          <span className={`h-2 w-2 rounded-full animate-pulse ${started ? "bg-rose-500" : "bg-emerald-500"}`} />
                          {started ? "In Progress" : "Waiting Room Open"}
                        </span>
                        <span className="rounded-full bg-violet-50 px-2.5 py-0.5 text-xs font-black text-violet-700">
                          {FORMAT_LABELS[s.format]}
                        </span>
                      </div>
                      <h3 className="mt-2 font-display text-xl font-extrabold text-slate-900">{s.title}</h3>
                      <p className="text-xs sm:text-sm font-semibold text-slate-500">{s.topic}</p>
                      <div className="mt-3 flex flex-wrap gap-3 text-xs font-bold text-slate-600">
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3.5 w-3.5 text-violet-600" />
                          {s.players}/{s.maxPlayers} players
                        </span>
                        <span>{s.totalQuestions} Qs · {s.questionSeconds}s</span>
                        {s.requirePin ? (
                          <span className="font-mono font-black text-violet-700">PIN {s.pin}</span>
                        ) : (
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-black text-emerald-700">
                            Open · No PIN
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="mt-4 flex items-center gap-2">
                      <Link
                        href={`/live/${s.pin}`}
                        className={`flex-1 rounded-full py-2.5 text-center text-sm font-black text-white shadow-xs ${
                          started ? "bg-slate-700 hover:bg-slate-800" : "bg-violet-600 hover:bg-violet-700"
                        }`}
                      >
                        {started ? "Watch Leaderboard" : s.requirePin ? "Join Waiting Room" : "Join Now (No PIN)"}
                      </Link>
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100"
                        title="Share on WhatsApp"
                      >
                        <Share2 className="h-4 w-4" />
                      </a>
                    </div>
                  </motion.div>
                )
              })}
            </div>
          </section>
        )}

        {/* Starting Soon */}
        {!loading && data?.enabled && (
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <Calendar className="h-5 w-5 text-violet-600" />
              <h2 className="font-display text-2xl font-extrabold text-slate-900">Starting Soon</h2>
            </div>
            {scheduled.length === 0 && liveNow.length === 0 ? (
              <div className="rounded-3xl bg-white p-6 text-center text-sm font-semibold text-slate-500 ring-1 ring-slate-200">
                No upcoming public events scheduled yet. Check back soon!
              </div>
            ) : scheduled.length === 0 ? (
              <p className="text-sm font-semibold text-slate-400">No other upcoming events scheduled.</p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {scheduled.map((s, idx) => (
                  <motion.div
                    key={s.id}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.05 }}
                    className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-5 shadow-xs"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full bg-amber-100 px-3 py-0.5 text-xs font-black text-amber-800">
                          <CountdownPill iso={s.scheduledAt} />
                        </span>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-extrabold text-slate-600">
                          {FORMAT_LABELS[s.format]}
                        </span>
                      </div>
                      <h3 className="mt-2 font-display text-lg font-extrabold text-slate-900">{s.title}</h3>
                      <p className="text-xs font-semibold text-slate-500">{s.topic}</p>
                      <p className="mt-2 text-xs font-bold text-slate-600">
                        {formatMauritiusDateTime(s.scheduledAt)} (Mauritius) · {s.totalQuestions} questions
                      </p>
                    </div>
                    <div className="mt-4 flex items-center gap-2">
                      <Link
                        href={`/live/${s.pin}`}
                        className="flex-1 rounded-full bg-violet-50 py-2 text-center text-sm font-black text-violet-700 hover:bg-violet-100"
                      >
                        Open Event Page
                      </Link>
                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(`Join "${s.title}" Live Quiz on ${formatMauritiusDateTime(s.scheduledAt)}! PIN: ${s.pin} ${SITE_URL}/live/${s.pin}`)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                        title="Invite on WhatsApp"
                      >
                        <Share2 className="h-4 w-4" />
                      </a>
                    </div>
                  </motion.div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* My Past Live Quizzes */}
        {!loading && data && data.mine.length > 0 && (
          <section className="space-y-3">
            <h2 className="font-display text-2xl font-extrabold text-slate-900">My Past Live Quizzes</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {data.mine.map((m) => (
                <Link
                  key={m.id}
                  href={`/live/${m.pin}`}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 hover:border-violet-300 hover:shadow-xs transition-all"
                >
                  <div className="min-w-0">
                    <p className="truncate font-extrabold text-slate-900">{m.title}</p>
                    <p className="text-xs font-semibold text-slate-500">
                      {formatMauritiusDateTime(m.endedAt)} · {m.players} players
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-black text-violet-700">
                      {m.rank ? `#${m.rank}` : "-"} · {m.score.toLocaleString()} pts
                    </p>
                    {m.giftType !== "none" && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700">
                        <Gift className="h-3 w-3" />
                        {m.giftCollected ? "Gift collected" : "Collect gift!"}
                      </span>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Recent Public Results */}
        {!loading && data?.enabled && data.recent.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-extrabold text-slate-900">Recent Live Results</h2>
              <Link href="/leaderboard?tab=live" className="text-sm font-black text-violet-700 hover:underline">
                View all standings →
              </Link>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {data.recent.map((r) => (
                <Link
                  key={r.id}
                  href={`/live/${r.pin}`}
                  className="rounded-3xl border border-slate-200 bg-white p-4 hover:border-violet-300 transition-colors"
                >
                  <div className="flex items-center justify-between text-xs font-bold text-slate-400">
                    <span>{formatMauritiusDateTime(r.endedAt)}</span>
                    <span>{r.players} players</span>
                  </div>
                  <h3 className="mt-1 font-display text-lg font-extrabold text-slate-900">{r.title}</h3>
                  <p className="text-xs font-semibold text-slate-500">{r.topic}</p>
                  {r.top3.length > 0 && (
                    <div className="mt-3 space-y-1">
                      {r.top3.map((p) => (
                        <div key={`${r.id}-${p.rank}`} className="flex items-center justify-between text-xs font-bold">
                          <span className="truncate text-slate-700">
                            {p.rank === 1 ? "🏆" : p.rank === 2 ? "🥈" : "🥉"} {p.avatar} {p.name}
                          </span>
                          <span className="tabular-nums font-black text-slate-900">{p.score.toLocaleString()}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  )
}
