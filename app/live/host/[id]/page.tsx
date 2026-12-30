"use client"

import { use, useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  FastForward,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Plus,
  Share2,
  SkipForward,
  Square,
  Trash2,
  Users,
  Wifi,
  WifiOff,
  XCircle,
} from "lucide-react"
import { SoundToggle } from "@/components/sound-toggle"
import { FloatingReactions } from "@/components/live/LiveVisuals"
import { LiveStage } from "@/components/live/LiveStage"
import { useLiveSession } from "@/lib/live/use-live-session"
import { generateQrSvg } from "@/lib/live/qr"
import { SITE_URL } from "@/lib/seo"

interface QuestionStat {
  index: number
  questionId: number
  text: string
  answered: number
  correct: number
}

export default function LiveHostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: rawId } = use(params)
  const sessionId = Number(rawId)
  const [authStatus, setAuthStatus] = useState<"checking" | "ok" | "denied" | "missing">("checking")
  const [busy, setBusy] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [stats, setStats] = useState<QuestionStat[]>([])

  useEffect(() => {
    if (!Number.isInteger(sessionId) || sessionId <= 0) {
      setAuthStatus("missing")
      return
    }
    fetch(`/api/admin/live/${sessionId}`, { cache: "no-store" })
      .then(async (r) => {
        if (r.status === 401 || r.status === 403) setAuthStatus("denied")
        else if (r.status === 404) setAuthStatus("missing")
        else if (r.ok) {
          const d = await r.json().catch(() => null)
          if (d?.questions) setStats(d.questions)
          setAuthStatus("ok")
        } else setAuthStatus("missing")
      })
      .catch(() => setAuthStatus("denied"))
  }, [sessionId])

  const { snap, conn, reactions, dropReaction, serverNow } = useLiveSession({
    sessionId: authStatus === "ok" ? sessionId : null,
    host: true,
  })

  // Refresh per-question accuracy once the quiz ends
  useEffect(() => {
    if (authStatus !== "ok" || !snap) return
    if (snap.status === "ended" || snap.phase === "podium") {
      fetch(`/api/admin/live/${sessionId}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.questions) setStats(d.questions)
        })
        .catch(() => {})
    }
  }, [authStatus, sessionId, snap?.status, snap?.phase])

  const runAction = useCallback(
    async (action: string, extra: Record<string, any> = {}) => {
      if (busy) return
      setBusy(action)
      setActionError(null)
      try {
        const res = await fetch(`/api/admin/live/${sessionId}/action`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, ...extra }),
        })
        const d = await res.json().catch(() => ({}))
        if (!res.ok) setActionError(d.error || "Action failed")
      } catch {
        setActionError("Network error")
      } finally {
        setBusy(null)
      }
    },
    [busy, sessionId]
  )

  const toggleFullscreen = () => {
    if (typeof document === "undefined") return
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().then(() => setIsFullscreen(true)).catch(() => {})
    } else {
      document.exitFullscreen?.().then(() => setIsFullscreen(false)).catch(() => {})
    }
  }

  const joinUrl = snap ? `${SITE_URL}/live/${snap.meta.pin}` : ""
  const qrDataUrl = useMemo(() => {
    if (!joinUrl) return ""
    try {
      return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(generateQrSvg(joinUrl))}`
    } catch {
      return ""
    }
  }, [joinUrl])

  if (authStatus === "checking") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F5F3FF]">
        <p className="font-bold text-slate-500">Opening Host Projector…</p>
      </main>
    )
  }

  if (authStatus === "denied") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F5F3FF] p-4">
        <div className="max-w-md rounded-3xl bg-white p-8 text-center shadow-sm">
          <p className="text-4xl">🔒</p>
          <h1 className="mt-2 font-display text-2xl font-extrabold text-slate-900">Admin Sign-In Required</h1>
          <p className="mt-1 text-sm font-semibold text-slate-500">Log in to the Admin Console to control this live session.</p>
          <Link href="/admin" className="mt-5 inline-block rounded-full bg-violet-600 px-6 py-2.5 text-sm font-black text-white">
            Go to Admin Login
          </Link>
        </div>
      </main>
    )
  }

  if (authStatus === "missing") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F5F3FF] p-4">
        <div className="max-w-md rounded-3xl bg-white p-8 text-center shadow-sm">
          <h1 className="font-display text-2xl font-extrabold text-slate-900">Session Not Found</h1>
          <Link href="/admin" className="mt-4 inline-block rounded-full bg-slate-800 px-6 py-2.5 text-sm font-black text-white">
            Back to Admin
          </Link>
        </div>
      </main>
    )
  }

  const inLobby = snap && (snap.status === "scheduled" || snap.status === "lobby")
  const waHref = snap
    ? `https://wa.me/?text=${encodeURIComponent(
        snap.meta.requirePin
          ? `Join "${snap.meta.title}" Live Quiz on PSAC Learning Hub!\nPIN: ${snap.meta.pin}\n${joinUrl}`
          : `Join "${snap.meta.title}" Open Live Quiz (no PIN needed) on PSAC Learning Hub!\n${joinUrl}`
      )}`
    : ""

  const hardestQuestions = [...stats]
    .filter((q) => q.answered > 0)
    .sort((a, b) => a.correct / a.answered - b.correct / b.answered)
    .slice(0, 5)

  return (
    <main className="min-h-screen bg-gradient-to-b from-[#F5F3FF] via-white to-[#FFFBEB] pb-28">
      <FloatingReactions items={reactions} onDone={dropReaction} />

      {/* Projector header */}
      <header className="sticky top-0 z-20 border-b border-violet-100 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-extrabold text-slate-700 hover:bg-slate-200"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Admin
            </Link>
            {snap && (
              snap.meta.requirePin ? (
                <span className="rounded-full bg-violet-100 px-3 py-1 font-mono text-xs sm:text-sm font-black text-violet-800">
                  PIN {snap.meta.pin}
                </span>
              ) : (
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs sm:text-sm font-black text-emerald-800">
                  OPEN · NO PIN
                </span>
              )
            )}
            <span className="hidden md:inline truncate text-sm font-extrabold text-slate-700">
              {snap?.meta.title}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {snap && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-black text-slate-700">
                <Users className="h-3.5 w-3.5 text-violet-600" />
                {snap.playerCount} / {snap.meta.maxPlayers}
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-black ${
                conn === "open" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"
              }`}
            >
              {conn === "open" ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5 animate-pulse" />}
              <span className="hidden sm:inline">{conn === "open" ? "Live" : "Reconnecting"}</span>
            </span>
            <button
              type="button"
              onClick={toggleFullscreen}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200"
              title="Toggle fullscreen projector view"
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
            <SoundToggle />
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 pt-6">
        {!snap ? (
          <div className="py-20 text-center font-bold text-slate-400">Connecting host screen…</div>
        ) : inLobby ? (
          <div className="grid gap-6 lg:grid-cols-12 items-start">
            {/* Left: Big QR + PIN (or Open Join) card for classroom projector */}
            <div className="lg:col-span-5 rounded-3xl border-2 border-violet-200 bg-white p-6 text-center shadow-sm">
              <p className="text-xs font-black uppercase tracking-[0.2em] text-violet-600">Join at grade6hg.com/live</p>
              {snap.meta.requirePin ? (
                <p className="mt-2 font-mono text-5xl sm:text-6xl font-black tracking-[0.14em] text-slate-900">
                  {snap.meta.pin}
                </p>
              ) : (
                <div className="mt-3 rounded-2xl bg-emerald-50 px-4 py-3 ring-1 ring-emerald-200">
                  <p className="font-display text-2xl sm:text-3xl font-extrabold text-emerald-800">No PIN Needed</p>
                  <p className="mt-0.5 text-xs font-bold text-emerald-700">
                    Any registered student can scan or click Join Now
                  </p>
                </div>
              )}
              {qrDataUrl && (
                <div className="mx-auto mt-4 w-56 sm:w-64 rounded-2xl border border-violet-100 bg-white p-3 shadow-xs">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={qrDataUrl} alt={`QR code for PIN ${snap.meta.pin}`} className="h-full w-full" />
                </div>
              )}
              <p className="mt-3 break-all text-xs font-bold text-slate-500">{joinUrl}</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(joinUrl)
                      setCopied(true)
                      setTimeout(() => setCopied(false), 2000)
                    } catch {}
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-violet-100 px-4 py-2 text-xs font-black text-violet-800 hover:bg-violet-200"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? "Link Copied!" : "Copy Join Link"}
                </button>
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-4 py-2 text-xs font-black text-white hover:bg-emerald-700"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  WhatsApp Invite
                </a>
              </div>
            </div>

            {/* Right: Waiting room + remove-player moderation */}
            <div className="lg:col-span-7 space-y-4">
              <div className="rounded-3xl bg-white/90 p-5 shadow-sm">
                <LiveStage snap={snap} serverNow={serverNow} big />
              </div>

              {snap.lobbyPlayers.length > 0 && (
                <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-xs">
                  <p className="mb-2 text-xs font-black uppercase tracking-wide text-slate-400">
                    Manage players ({snap.playerCount})
                  </p>
                  <div className="flex flex-wrap gap-2 max-h-44 overflow-y-auto">
                    {snap.lobbyPlayers.map((p) => (
                      <span
                        key={p.playerId}
                        className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 pl-3 pr-1.5 py-1 text-xs font-bold text-slate-700"
                      >
                        {p.avatar} {p.name}
                        <button
                          type="button"
                          onClick={() => {
                            if (confirm(`Remove ${p.name} from this session?`)) {
                              void runAction("remove_player", { playerId: p.playerId })
                            }
                          }}
                          className="rounded-full p-0.5 text-slate-400 hover:bg-rose-100 hover:text-rose-600"
                          title={`Remove ${p.name}`}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-5xl space-y-6">
            <LiveStage snap={snap} serverNow={serverNow} big />

            {/* Post-quiz class diagnostics for the host */}
            {(snap.status === "ended" || snap.phase === "podium") && snap.status !== "cancelled" && (
              <div className="rounded-3xl border border-violet-200 bg-white p-5 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-xl font-extrabold text-slate-900">Class Summary &amp; Most-Missed Questions</h3>
                    <p className="text-xs font-semibold text-slate-500">
                      Use this to review weak spots with the class right away.
                    </p>
                  </div>
                  <a
                    href={`/api/admin/live/${sessionId}/export`}
                    className="inline-flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-2 text-xs sm:text-sm font-black text-white hover:bg-emerald-700"
                  >
                    <Download className="h-4 w-4" />
                    Export Results CSV
                  </a>
                </div>
                {hardestQuestions.length > 0 ? (
                  <div className="space-y-2">
                    {hardestQuestions.map((q) => {
                      const pct = Math.round((q.correct / q.answered) * 100)
                      return (
                        <div key={q.index} className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 px-4 py-2.5 text-sm">
                          <span className="min-w-0 truncate font-bold text-slate-800">
                            Q{q.index + 1}. {q.text}
                          </span>
                          <span
                            className={`shrink-0 rounded-full px-3 py-0.5 text-xs font-black ${
                              pct < 50 ? "bg-rose-100 text-rose-700" : pct < 75 ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-700"
                            }`}
                          >
                            {pct}% right ({q.correct}/{q.answered})
                          </span>
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <p className="text-sm font-semibold text-slate-400">No answers recorded yet.</p>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Sticky Host Control Dock */}
      {snap && snap.status !== "ended" && snap.status !== "cancelled" && (
        <div className="fixed bottom-0 inset-x-0 z-30 border-t border-violet-200 bg-white/95 backdrop-blur-md px-4 py-3 shadow-2xl">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-slate-500">
              Phase: <span className="font-black uppercase text-violet-700">{snap.phase}</span> · Pacing:{" "}
              <span className="font-black text-slate-700">{snap.meta.pacing === "host" ? "Host-controlled" : "Auto-advance"}</span>
              {actionError && <span className="ml-3 text-rose-600 font-black">{actionError}</span>}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {snap.status === "scheduled" && (
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={() => void runAction("open_lobby")}
                  className="inline-flex items-center gap-1.5 rounded-full bg-sky-600 px-4 py-2 text-xs sm:text-sm font-black text-white hover:bg-sky-700 disabled:opacity-50"
                >
                  Open Waiting Room
                </button>
              )}

              {(snap.status === "scheduled" || snap.status === "lobby") && (
                <button
                  type="button"
                  disabled={!!busy || snap.playerCount === 0}
                  onClick={() => void runAction("start")}
                  className="inline-flex items-center gap-1.5 rounded-full bg-violet-600 px-5 py-2 text-xs sm:text-sm font-black text-white shadow-sm hover:bg-violet-700 disabled:opacity-50"
                  title={snap.playerCount === 0 ? "Wait for at least 1 player to join" : "Start live quiz now"}
                >
                  <Play className="h-4 w-4" />
                  Start Quiz ({snap.playerCount})
                </button>
              )}

              {snap.status === "live" && snap.phase !== "paused" && snap.phase !== "podium" && (
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={() => void runAction("pause")}
                  className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-4 py-2 text-xs sm:text-sm font-black text-white hover:bg-amber-600 disabled:opacity-50"
                >
                  <Pause className="h-4 w-4" />
                  Pause
                </button>
              )}

              {snap.phase === "paused" && (
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={() => void runAction("resume")}
                  className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-4 py-2 text-xs sm:text-sm font-black text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <Play className="h-4 w-4" />
                  Resume
                </button>
              )}

              {(snap.phase === "question" || (snap.phase === "leaderboard" && snap.phaseEndsAt)) && (
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={() => void runAction("extend")}
                  className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3.5 py-2 text-xs sm:text-sm font-black text-slate-800 hover:bg-slate-200 disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                  10s
                </button>
              )}

              {snap.phase === "question" && (
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={() => void runAction("reveal_now")}
                  className="inline-flex items-center gap-1 rounded-full bg-indigo-600 px-4 py-2 text-xs sm:text-sm font-black text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  <FastForward className="h-4 w-4" />
                  Reveal Now
                </button>
              )}

              {(snap.phase === "reveal" || snap.phase === "leaderboard") && (
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={() => void runAction("next")}
                  className="inline-flex items-center gap-1 rounded-full bg-violet-600 px-5 py-2 text-xs sm:text-sm font-black text-white hover:bg-violet-700 disabled:opacity-50"
                >
                  <SkipForward className="h-4 w-4" />
                  {snap.phase === "leaderboard" && snap.questionIndex + 1 >= snap.meta.totalQuestions
                    ? "Show Podium"
                    : "Next"}
                </button>
              )}

              {snap.status === "live" && (
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={() => {
                    if (confirm("End the quiz now and jump to the final podium?")) void runAction("end")
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-3.5 py-2 text-xs font-black text-rose-700 hover:bg-rose-200 disabled:opacity-50"
                >
                  <Square className="h-3.5 w-3.5" />
                  End
                </button>
              )}

              {(snap.status === "scheduled" || snap.status === "lobby") && (
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={() => {
                    if (confirm("Cancel this live session?")) void runAction("cancel")
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-3.5 py-2 text-xs font-black text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Cancel
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
