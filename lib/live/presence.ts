/**
 * Live Quiz - lightweight "online now" presence counter (memory only, no DB).
 * Pages ping every 60 s; anyone seen in the last 2 minutes counts as online.
 */
const WINDOW_MS = 2 * 60_000

const g = globalThis as unknown as { __livePresence?: Map<string, number> }

function store() {
  if (!g.__livePresence) g.__livePresence = new Map()
  return g.__livePresence
}

export function touchPresence(key: string) {
  const s = store()
  const now = Date.now()
  s.set(key.slice(0, 64), now)
  if (s.size > 5000) {
    for (const [k, t] of s) if (now - t > WINDOW_MS) s.delete(k)
  }
}

export function onlineCount(): number {
  const s = store()
  const now = Date.now()
  let n = 0
  for (const [k, t] of s) {
    if (now - t <= WINDOW_MS) n++
    else s.delete(k)
  }
  return n
}
