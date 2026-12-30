"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { motion, AnimatePresence } from "framer-motion"
import { Calendar, Trophy, Users, Zap } from "lucide-react"
import { FORMAT_LABELS, formatMauritiusDateTime, type LiveFormat } from "@/lib/live/shared"
import { TILE_STYLES, springPop, springSoft } from "@/components/live/LiveVisuals"

interface PastSession {
  id: number
  pin: string
  title: string
  format: LiveFormat
  endedAt: string
  players: number
  topic: string
}

interface LiveRow {
  playerId: number
  rank: number
  name: string
  avatar: string
  score: number
  correct: number
  answered?: number
  avgMs?: number | null
  sessionsPlayed?: number
  wins?: number
  podiums?: number
  lastPlayed?: string
}

export function LiveLeaderboardTab() {
  const [selectedSession, setSelectedSession] = useState<string>("overall")
  const [sessions, setSessions] = useState<PastSession[]>([])
  const [rows, setRows] = useState<LiveRow[]>([])
  const [loading, setLoading] = useState(true)
  const [hoveredId, setHoveredId] = useState<number | null>(null)
  const [pinnedId, setPinnedId] = useState<number | null>(null)
  const activeId = pinnedId ?? hoveredId

  useEffect(() => {
    let active = true
    setLoading(true)
    const url =
      selectedSession === "overall"
        ? "/api/live/leaderboard"
        : `/api/live/leaderboard?sessionId=${encodeURIComponent(selectedSession)}`
    fetch(url, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !d) return
        setSessions(d.sessions || [])
        setRows(d.rows || [])
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [selectedSession])

  const maxScore = Math.max(1, ...rows.map((r) => r.score))

  return (
    <div className="space-y-5">
      {/* Session selector */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 rounded-2xl border-2 border-violet-200/70 bg-white/95 p-4 shadow-xs">
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-violet-600 shrink-0" />
          <select
            value={selectedSession}
            onChange={(e) => {
              setSelectedSession(e.target.value)
              setPinnedId(null)
              setHoveredId(null)
            }}
            className="w-full sm:w-auto rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-800 focus:border-violet-500 focus:outline-none"
          >
            <option value="overall">Overall Live Quiz Standings (All Public Sessions)</option>
            {sessions.map((s) => (
              <option key={s.id} value={String(s.id)}>
                {s.title} - {formatMauritiusDateTime(s.endedAt)} ({s.players} players)
              </option>
            ))}
          </select>
        </div>
        <Link
          href="/live"
          className="inline-flex items-center justify-center gap-1.5 rounded-full bg-violet-600 px-4 py-2 text-xs sm:text-sm font-black text-white hover:bg-violet-700"
        >
          <Zap className="h-4 w-4" />
          Go to Live Quiz
        </Link>
      </div>

      {/* Results list with points bars & hover/tap cards */}
      <div className="rounded-3xl border-2 border-violet-100 bg-white/95 p-4 sm:p-6 shadow-sm" onMouseLeave={() => setHoveredId(null)}>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900">
              {selectedSession === "overall"
                ? "All-Time Live Quiz Champions"
                : sessions.find((s) => String(s.id) === selectedSession)?.title || "Session Results"}
            </h2>
            <p className="text-xs font-semibold text-slate-400">
              Hover or tap any player row to see detailed stats.
            </p>
          </div>
          {selectedSession !== "overall" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-3 py-1 text-xs font-black text-violet-700">
              <Users className="h-3.5 w-3.5" />
              {rows.length} players
            </span>
          )}
        </div>

        {loading ? (
          <p className="py-12 text-center text-sm font-bold text-slate-400">Loading Live Quiz standings…</p>
        ) : rows.length === 0 ? (
          <div className="py-12 text-center">
            <Trophy className="mx-auto h-10 w-10 text-violet-300" />
            <p className="mt-2 font-bold text-slate-600">No completed public Live Quizzes yet.</p>
            <p className="text-xs font-semibold text-slate-400">
              Once a public Live Quiz finishes, players and points are stored right here.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {rows.map((row) => {
              const barPct = (row.score / maxScore) * 100
              const color = TILE_STYLES[(row.rank - 1) % TILE_STYLES.length].bg
              const isOpen = activeId === row.playerId
              return (
                <div key={row.playerId} className={`relative ${isOpen ? "z-30" : "z-0"}`}>
                  <button
                    type="button"
                    onClick={() => {
                      setPinnedId((p) => (p === row.playerId ? null : row.playerId))
                      setHoveredId(null)
                    }}
                    onMouseEnter={() => {
                      if (window.matchMedia?.("(hover: hover)").matches) setHoveredId(row.playerId)
                    }}
                    className="flex w-full items-center gap-3 rounded-2xl bg-slate-50/70 px-3 py-2.5 text-left hover:bg-violet-50/70 transition-colors"
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-black ${
                        row.rank === 1
                          ? "bg-amber-400 text-white"
                          : row.rank === 2
                            ? "bg-slate-300 text-slate-800"
                            : row.rank === 3
                              ? "bg-orange-300 text-white"
                              : "bg-white text-slate-600 ring-1 ring-slate-200"
                      }`}
                    >
                      {row.rank <= 3 ? (row.rank === 1 ? "🏆" : row.rank === 2 ? "🥈" : "🥉") : row.rank}
                    </span>
                    <span className="text-2xl">{row.avatar}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-extrabold text-slate-900">{row.name}</span>
                        <span className="shrink-0 font-black tabular-nums text-slate-900">
                          {row.score.toLocaleString()} pts
                        </span>
                      </div>
                      <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-white ring-1 ring-slate-100">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${Math.max(3, barPct)}%` }}
                          transition={springSoft}
                          className="h-full rounded-full"
                          style={{ background: color }}
                        />
                      </div>
                    </div>
                  </button>

                  <AnimatePresence>
                    {isOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: 6, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 6, scale: 0.96 }}
                        transition={springPop}
                        onClick={() => {
                          setPinnedId(null)
                          setHoveredId(null)
                        }}
                        className="absolute left-4 right-4 sm:left-12 sm:right-2 top-full z-40 mt-1.5 rounded-2xl border border-violet-200 bg-white p-3.5 shadow-xl"
                      >
                        <div className="flex items-center gap-2 mb-2">
                          <span className="text-2xl">{row.avatar}</span>
                          <div>
                            <p className="font-black text-slate-900">{row.name}</p>
                            <p className="text-xs font-bold text-slate-500">Rank #{row.rank}</p>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                          <div className="rounded-xl bg-slate-50 px-2.5 py-1.5">
                            <p className="text-[10px] font-bold uppercase text-slate-400">Points</p>
                            <p className="font-black text-slate-800">{row.score.toLocaleString()}</p>
                          </div>
                          <div className="rounded-xl bg-slate-50 px-2.5 py-1.5">
                            <p className="text-[10px] font-bold uppercase text-slate-400">Correct Answers</p>
                            <p className="font-black text-slate-800">
                              {row.answered != null ? `${row.correct}/${row.answered}` : row.correct}
                            </p>
                          </div>
                          {row.avgMs != null ? (
                            <div className="rounded-xl bg-slate-50 px-2.5 py-1.5">
                              <p className="text-[10px] font-bold uppercase text-slate-400">Avg Speed</p>
                              <p className="font-black text-slate-800">{(row.avgMs / 1000).toFixed(1)}s</p>
                            </div>
                          ) : (
                            <div className="rounded-xl bg-slate-50 px-2.5 py-1.5">
                              <p className="text-[10px] font-bold uppercase text-slate-400">Quizzes / Wins</p>
                              <p className="font-black text-slate-800">
                                {row.sessionsPlayed ?? 0} played · {row.wins ?? 0} 🏆
                              </p>
                            </div>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Past public sessions quick list */}
      {sessions.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {sessions.slice(0, 6).map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSelectedSession(String(s.id))}
              className={`rounded-2xl border p-3.5 text-left transition-all ${
                selectedSession === String(s.id)
                  ? "border-violet-400 bg-violet-50/70"
                  : "border-slate-200 bg-white hover:border-violet-200"
              }`}
            >
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-400">
                <span>{FORMAT_LABELS[s.format]}</span>
                <span>{formatMauritiusDateTime(s.endedAt)}</span>
              </div>
              <p className="mt-0.5 truncate font-extrabold text-slate-900">{s.title}</p>
              <p className="text-xs font-semibold text-slate-500">
                {s.topic} · {s.players} players
              </p>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
