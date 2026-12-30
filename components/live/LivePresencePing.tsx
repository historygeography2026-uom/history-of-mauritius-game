"use client"

import { useEffect } from "react"

/**
 * Lightweight online-presence ping (GET /api/live/presence, memory only, no DB).
 * Optionally reports { enabled, online } to the parent component.
 */
export function LivePresencePing({
  onStatus,
}: {
  onStatus?: (data: { enabled: boolean; online: number; hasPublicLiveToday: boolean }) => void
}) {
  useEffect(() => {
    let key = ""
    try {
      key = sessionStorage.getItem("live_presence_key") || ""
      if (!key) {
        key = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`
        sessionStorage.setItem("live_presence_key", key)
      }
    } catch {
      key = `m_${Math.random().toString(36).slice(2, 12)}`
    }

    let cancelled = false
    const ping = () => {
      if (document.visibilityState === "hidden") return
      fetch(`/api/live/presence?k=${encodeURIComponent(key)}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!cancelled && d && typeof d.enabled === "boolean" && onStatus) {
            onStatus({
              enabled: d.enabled,
              online: Number(d.online) || 0,
              hasPublicLiveToday: Boolean(d.hasPublicLiveToday),
            })
          }
        })
        .catch(() => {})
    }

    ping()
    const timer = setInterval(ping, 60_000)
    const onVis = () => {
      if (document.visibilityState === "visible") ping()
    }
    document.addEventListener("visibilitychange", onVis)
    return () => {
      cancelled = true
      clearInterval(timer)
      document.removeEventListener("visibilitychange", onVis)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return null
}
