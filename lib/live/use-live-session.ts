"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import type { LiveSnapshot } from "@/lib/live/shared"

export interface FloatingReaction {
  id: number
  emoji: string
  x: number
  dx: number
  rise: number
}

export type ConnState = "connecting" | "open" | "reconnecting" | "closed"

/**
 * Subscribes to a live session over Server-Sent Events.
 * - Replaces state with every "snapshot" (server is the single source of truth)
 * - Keeps a clock offset so countdowns match the server, not the phone clock
 * - Reconnects after network loss, tab switch (WhatsApp) or server restart
 */
export function useLiveSession(opts: { sessionId: number | null; pin?: string; host?: boolean }) {
  const { sessionId, pin, host } = opts
  const [snap, setSnap] = useState<LiveSnapshot | null>(null)
  const [conn, setConn] = useState<ConnState>("connecting")
  const [superseded, setSuperseded] = useState(false)
  const [removed, setRemoved] = useState(false)
  const [fatal, setFatal] = useState<string | null>(null)
  const [reactions, setReactions] = useState<FloatingReaction[]>([])
  const offsetRef = useRef(0)
  const esRef = useRef<EventSource | null>(null)
  const retryRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const retryDelay = useRef(1500)
  const hiddenAt = useRef<number | null>(null)
  const reactionSeq = useRef(1)
  const stopped = useRef(false)

  const syncClock = (now?: number) => {
    if (typeof now === "number") offsetRef.current = now - Date.now()
  }

  const connect = useCallback(() => {
    if (!sessionId || stopped.current) return
    esRef.current?.close()
    if (retryRef.current) clearTimeout(retryRef.current)
    const url = host
      ? `/api/live/${sessionId}/stream?role=host`
      : `/api/live/${sessionId}/stream?pin=${encodeURIComponent(pin || "")}`
    const es = new EventSource(url)
    esRef.current = es
    setConn((c) => (c === "open" ? "reconnecting" : c))

    const on = (name: string, fn: (data: any) => void) =>
      es.addEventListener(name, (ev) => {
        try {
          const data = JSON.parse((ev as MessageEvent).data)
          syncClock(data?.now)
          fn(data)
        } catch {
          /* ignore malformed event */
        }
      })

    es.onopen = () => {
      setConn("open")
      retryDelay.current = 1500
    }
    on("snapshot", (data: LiveSnapshot) => {
      setSnap(data)
      setConn("open")
      if (data.me?.removed) setRemoved(true)
    })
    on("lobby", (data) =>
      setSnap((s) => (s ? { ...s, playerCount: data.playerCount, lobbyPlayers: data.lobbyPlayers } : s))
    )
    on("answered", (data) =>
      setSnap((s) =>
        s && s.questionIndex === data.questionIndex
          ? {
              ...s,
              answeredCount: data.answeredCount,
              lockedPlayers: Array.isArray(data.lockedPlayers) ? data.lockedPlayers : s.lockedPlayers,
            }
          : s
      )
    )
    on("reactions", (data) => {
      const items: FloatingReaction[] = (data.emojis || []).slice(0, 30).map((emoji: string) => ({
        id: reactionSeq.current++,
        emoji,
        x: 8 + Math.random() * 84,
        dx: (Math.random() - 0.5) * 120,
        rise: 420 + Math.random() * 200,
      }))
      setReactions((r) => [...r.slice(-40), ...items])
    })
    on("tick", () => {})
    on("presence", () => {})
    on("superseded", () => {
      stopped.current = true
      setSuperseded(true)
      es.close()
      setConn("closed")
    })
    on("removed", () => {
      setRemoved(true)
    })
    on("reload", () => {
      retryRef.current = setTimeout(connect, 800)
    })
    es.onerror = () => {
      if (stopped.current) return
      if (es.readyState === EventSource.CLOSED) {
        // HTTP error (401/403/404) or server gone: check once, then back off
        setConn("reconnecting")
        retryRef.current = setTimeout(connect, retryDelay.current)
        retryDelay.current = Math.min(15_000, retryDelay.current * 1.6)
      } else {
        setConn("reconnecting")
      }
    }
  }, [sessionId, pin, host])

  useEffect(() => {
    stopped.current = false
    connect()
    const onVis = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt.current = Date.now()
      } else {
        // Phones pause streams in the background: get a fresh snapshot on return
        if (hiddenAt.current && Date.now() - hiddenAt.current > 3000) connect()
        hiddenAt.current = null
      }
    }
    const onOnline = () => connect()
    document.addEventListener("visibilitychange", onVis)
    window.addEventListener("online", onOnline)
    return () => {
      stopped.current = true
      document.removeEventListener("visibilitychange", onVis)
      window.removeEventListener("online", onOnline)
      if (retryRef.current) clearTimeout(retryRef.current)
      esRef.current?.close()
    }
  }, [connect])

  // Stop reconnecting once the quiz is finished
  useEffect(() => {
    if (snap && (snap.status === "ended" || snap.status === "cancelled")) {
      const t = setTimeout(() => {
        stopped.current = true
        esRef.current?.close()
      }, 1500)
      return () => clearTimeout(t)
    }
  }, [snap?.status])

  const serverNow = useCallback(() => Date.now() + offsetRef.current, [])
  const dropReaction = useCallback((id: number) => setReactions((r) => r.filter((x) => x.id !== id)), [])

  return { snap, conn, superseded, removed, fatal, setFatal, reactions, dropReaction, serverNow, reconnect: connect }
}

/** Re-renders every `interval` ms and returns seconds left until `endsAt` (server time). */
export function useCountdown(endsAt: number | null | undefined, serverNow: () => number, interval = 200) {
  const [, force] = useState(0)
  useEffect(() => {
    if (!endsAt) return
    const t = setInterval(() => force((n) => n + 1), interval)
    return () => clearInterval(t)
  }, [endsAt, interval])
  if (!endsAt) return { msLeft: 0, secLeft: 0 }
  const msLeft = Math.max(0, endsAt - serverNow())
  return { msLeft, secLeft: Math.ceil(msLeft / 1000) }
}
