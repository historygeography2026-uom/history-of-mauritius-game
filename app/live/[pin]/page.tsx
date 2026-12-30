"use client"

import { use, useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useSession } from "next-auth/react"
import { ArrowLeft, Share2, Wifi, WifiOff } from "lucide-react"
import { motion } from "framer-motion"
import { SoundToggle } from "@/components/sound-toggle"
import { useLiveSession } from "@/lib/live/use-live-session"
import { FloatingReactions } from "@/components/live/LiveVisuals"
import { LiveStage } from "@/components/live/LiveStage"
import { LiveEndPanel } from "@/components/live/LiveEndPanel"
import { SITE_URL } from "@/lib/seo"

export default function LiveRoomPage({ params }: { params: Promise<{ pin: string }> }) {
  const { pin: rawPin } = use(params)
  const pin = String(rawPin || "").replace(/\D/g, "")
  const { status: authStatus } = useSession()
  const [sessionId, setSessionId] = useState<number | null>(null)
  const [joinState, setJoinState] = useState<"loading" | "joined" | "spectator" | "not_open" | "ended" | "error">("loading")
  const [joinError, setJoinError] = useState<string | null>(null)

  const attemptJoin = useCallback(async () => {
    if (pin.length !== 6) {
      setJoinState("error")
      setJoinError("Invalid 6-digit quiz PIN.")
      return
    }
    try {
      const res = await fetch("/api/live/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setJoinState("error")
        setJoinError(data.error || "Could not join this live quiz.")
        return
      }
      setSessionId(Number(data.sessionId))
      setJoinState(data.state)
    } catch {
      setJoinState("error")
      setJoinError("Could not reach the server. Please check your internet connection.")
    }
  }, [pin])

  useEffect(() => {
    if (authStatus === "authenticated") void attemptJoin()
  }, [authStatus, attemptJoin])

  const { snap, conn, superseded, removed, reactions, dropReaction, serverNow, reconnect } = useLiveSession({
    sessionId,
    pin,
  })

  // If the user opened the page before the waiting room opened, auto-join as soon as it transitions to lobby
  useEffect(() => {
    if (joinState === "not_open" && snap && snap.status === "lobby") {
      void attemptJoin().then(() => reconnect())
    }
  }, [joinState, snap?.status, attemptJoin, reconnect])

  const handleAnswer = useCallback(
    async (questionIndex: number, choice: number) => {
      if (!sessionId) return { ok: false, error: "Not connected" }
      try {
        const res = await fetch(`/api/live/${sessionId}/answer`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ questionIndex, choice }),
        })
        const data = await res.json().catch(() => ({}))
        return res.ok ? { ok: true } : { ok: false, error: data.error }
      } catch {
        return { ok: false, error: "Connection dropped. Please tap again." }
      }
    },
    [sessionId]
  )

  const handleReact = useCallback(
    (emoji: string) => {
      if (!sessionId) return
      fetch(`/api/live/${sessionId}/react`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emoji }),
      }).catch(() => {})
    },
    [sessionId]
  )

  // Login gate
  if (authStatus === "unauthenticated") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-gradient-to-b from-[#F5F3FF] to-white p-4">
        <div className="w-full max-w-md rounded-3xl border-2 border-violet-100 bg-white p-8 text-center shadow-lg">
          <p className="text-5xl">⚡</p>
          <h1 className="mt-3 font-display text-3xl font-extrabold text-slate-900">Log in to Join</h1>
          <p className="mt-2 text-sm font-semibold text-slate-500">
            Live Quiz PIN <span className="font-mono font-black text-violet-700">{pin}</span> is open to registered students.
          </p>
          <div className="mt-6 flex flex-col gap-2">
            <Link
              href={`/auth/login?redirectTo=${encodeURIComponent(`/live/${pin}`)}`}
              className="rounded-full bg-violet-600 px-6 py-3 text-sm font-black text-white shadow-[0_4px_0_#4c1d95] hover:bg-violet-700"
            >
              Log in &amp; Enter Quiz
            </Link>
            <Link
              href="/auth/sign-up"
              className="rounded-full bg-violet-50 px-6 py-2.5 text-sm font-extrabold text-violet-700 hover:bg-violet-100"
            >
              Create a Free Account
            </Link>
          </div>
        </div>
      </main>
    )
  }

  if (authStatus === "loading" || (joinState === "loading" && !snap)) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F5F3FF] p-4">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-violet-200 border-t-violet-600" />
          <p className="mt-3 font-bold text-slate-600">Connecting to Live Quiz…</p>
        </div>
      </main>
    )
  }

  if (joinState === "error") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-gradient-to-b from-[#F5F3FF] to-white p-4">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <p className="text-5xl">🧭</p>
          <h1 className="mt-3 font-display text-2xl font-extrabold text-slate-900">Cannot open quiz</h1>
          <p className="mt-2 text-sm font-semibold text-slate-600">{joinError}</p>
          <Link
            href="/live"
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-violet-600 px-6 py-2.5 text-sm font-black text-white hover:bg-violet-700"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Live Quiz
          </Link>
        </div>
      </main>
    )
  }

  if (superseded) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F5F3FF] p-4">
        <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-sm">
          <p className="text-5xl">📱</p>
          <h1 className="mt-3 font-display text-2xl font-extrabold text-slate-900">Opened on another device</h1>
          <p className="mt-2 text-sm font-semibold text-slate-500">
            Your account is active in another tab or device so scores stay fair.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 rounded-full bg-violet-600 px-6 py-2.5 text-sm font-black text-white hover:bg-violet-700"
          >
            Play on this device instead
          </button>
        </div>
      </main>
    )
  }

  if (removed) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F5F3FF] p-4">
        <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-sm">
          <p className="text-4xl">🚪</p>
          <h1 className="mt-3 font-display text-2xl font-extrabold text-slate-900">Removed from session</h1>
          <p className="mt-2 text-sm font-semibold text-slate-500">The host removed you from this live quiz.</p>
          <Link
            href="/live"
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-slate-800 px-6 py-2.5 text-sm font-black text-white"
          >
            Back to Live Quiz
          </Link>
        </div>
      </main>
    )
  }

  const isPlayerInLobby = snap?.role === "player" && snap.status === "lobby"
  const isFinished = snap && (snap.phase === "podium" || snap.phase === "ended") && snap.status !== "cancelled"
  const inviteWa = snap
    ? `https://wa.me/?text=${encodeURIComponent(`Join "${snap.meta.title}" Live Quiz on PSAC Learning Hub! PIN: ${snap.meta.pin}\n${SITE_URL}/live/${snap.meta.pin}`)}`
    : ""

  return (
    <main className="min-h-screen bg-gradient-to-b from-[#F5F3FF] via-white to-[#FFFBEB] pb-16">
      <FloatingReactions items={reactions} onDone={dropReaction} />

      <header className="sticky top-0 z-20 border-b border-violet-100/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4 py-2.5">
          <Link
            href="/live"
            className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-extrabold text-slate-700 hover:bg-slate-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Exit
          </Link>
          <div className="min-w-0 text-center">
            <p className="truncate text-xs sm:text-sm font-black text-slate-800">{snap?.meta.title || `PIN ${pin}`}</p>
            {snap?.me && (
              <p className="text-[11px] font-bold text-violet-600">
                {snap.me.avatar} {snap.me.name}
              </p>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-black ${
                conn === "open"
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-amber-50 text-amber-700"
              }`}
            >
              {conn === "open" ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3 animate-pulse" />}
              <span className="hidden sm:inline">{conn === "open" ? "Connected" : "Reconnecting…"}</span>
            </span>
            <SoundToggle />
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-3xl px-4 pt-5">
        {!snap ? (
          <div className="py-16 text-center text-sm font-bold text-slate-400">Loading room…</div>
        ) : (
          <>
            <LiveStage snap={snap} serverNow={serverNow} onAnswer={handleAnswer} />

            {/* Clean invite shortcut while waiting in the lobby */}
            {isPlayerInLobby && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-5 flex justify-center"
              >
                <a
                  href={inviteWa}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-5 py-2 text-xs sm:text-sm font-black text-white shadow-xs hover:bg-emerald-700"
                >
                  <Share2 className="h-4 w-4" />
                  Invite friends on WhatsApp
                </a>
              </motion.div>
            )}

            {/* End-of-session reactions, rank card, gift collection, final standings & review */}
            {isFinished && <LiveEndPanel snap={snap} onReact={handleReact} />}
          </>
        )}
      </div>
    </main>
  )
}
