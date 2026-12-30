"use client"

import { memo, useEffect, useMemo, useRef, useState } from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import type { FloatingReaction } from "@/lib/live/use-live-session"
import type { LiveLeaderRow } from "@/lib/live/shared"

/* ------------------------------------------------------------------ palette
 * Mentimeter-like flat colours, each paired with a shape so colour is never
 * the only cue (colour-blind friendly).
 */
export const TILE_STYLES = [
  { bg: "#6D5BFF", soft: "#ECE9FF", shape: "●", name: "violet" },
  { bg: "#FF5C8A", soft: "#FFE8EF", shape: "■", name: "pink" },
  { bg: "#12B5A6", soft: "#DDF7F4", shape: "▲", name: "teal" },
  { bg: "#F5A524", soft: "#FFF3DC", shape: "◆", name: "amber" },
  { bg: "#2E9BF0", soft: "#E2F1FE", shape: "★", name: "sky" },
  { bg: "#7BC043", soft: "#EEF8E4", shape: "⬟", name: "lime" },
]

export const springSoft = { type: "spring", stiffness: 260, damping: 26 } as const
export const springPop = { type: "spring", stiffness: 420, damping: 22 } as const

/* ------------------------------------------------------------------ timer ring */
export const TimerRing = memo(function TimerRing({
  msLeft,
  totalMs,
  size = 72,
}: {
  msLeft: number
  totalMs: number
  size?: number
}) {
  const r = size / 2 - 6
  const c = 2 * Math.PI * r
  const frac = totalMs > 0 ? Math.max(0, Math.min(1, msLeft / totalMs)) : 0
  const urgent = msLeft <= 5000 && msLeft > 0
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} aria-label={`${Math.ceil(msLeft / 1000)} seconds left`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#E9E7F5" strokeWidth={7} fill="white" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={urgent ? "#F59E0B" : "#6D5BFF"}
          strokeWidth={7}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - frac)}
          style={{ transition: "stroke-dashoffset 0.2s linear, stroke 0.3s" }}
        />
      </svg>
      <motion.span
        key={Math.ceil(msLeft / 1000)}
        initial={urgent ? { scale: 1.35 } : false}
        animate={{ scale: 1 }}
        className={`absolute inset-0 flex items-center justify-center font-black tabular-nums ${urgent ? "text-amber-600" : "text-slate-800"}`}
        style={{ fontSize: size * 0.32 }}
      >
        {Math.ceil(msLeft / 1000)}
      </motion.span>
    </div>
  )
})

/* ------------------------------------------------------------------ answer tiles */
export function AnswerTiles({
  options,
  isTrueFalse,
  disabled,
  selected,
  locked,
  correctIndex,
  counts,
  onSelect,
  readOnly,
}: {
  options: string[]
  isTrueFalse: boolean
  disabled: boolean
  selected: number | null
  locked: number | null
  correctIndex?: number | null
  counts?: number[] | null
  onSelect?: (i: number) => void
  readOnly?: boolean
}) {
  const reduce = useReducedMotion()
  const revealed = correctIndex != null
  return (
    <div className={`grid gap-3 ${options.length <= 2 ? "grid-cols-2" : "grid-cols-1 sm:grid-cols-2"}`}>
      {options.map((opt, i) => {
        const style = isTrueFalse ? (i === 0 ? TILE_STYLES[2] : TILE_STYLES[1]) : TILE_STYLES[i % TILE_STYLES.length]
        const isSel = selected === i || locked === i
        const isCorrect = revealed && i === correctIndex
        const dim = (locked != null && locked !== i && !revealed) || (revealed && !isCorrect)
        return (
          <motion.button
            key={i}
            type="button"
            layout
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.96 }}
            animate={{
              opacity: dim ? 0.38 : 1,
              y: 0,
              scale: isSel && !revealed ? 1.02 : isCorrect ? 1.03 : 1,
            }}
            transition={{ ...springSoft, delay: reduce ? 0 : i * 0.06 }}
            whileTap={disabled || readOnly ? undefined : { scale: 0.96 }}
            disabled={disabled || readOnly}
            onClick={() => onSelect?.(i)}
            className={`relative flex min-h-[72px] sm:min-h-[88px] items-center gap-3 rounded-2xl px-4 py-3 text-left text-white shadow-[0_6px_0_rgba(0,0,0,0.12)] outline-none transition-shadow focus-visible:ring-4 focus-visible:ring-violet-300 ${
              disabled && !readOnly && locked == null && !revealed ? "cursor-wait" : ""
            }`}
            style={{
              background: style.bg,
              boxShadow: isSel && !revealed ? `0 0 0 4px white, 0 0 0 8px ${style.bg}` : undefined,
            }}
            aria-pressed={isSel}
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/25 text-lg">
              {isTrueFalse ? (i === 0 ? "✓" : "✗") : style.shape}
            </span>
            <span className="flex-1 text-base sm:text-lg font-extrabold leading-snug">{opt}</span>
            {revealed && counts && (
              <motion.span
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                className="rounded-full bg-white/25 px-2.5 py-1 text-sm font-black tabular-nums"
              >
                {counts[i] ?? 0}
              </motion.span>
            )}
            {isCorrect && (
              <motion.span
                initial={{ scale: 0, rotate: -30 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={springPop}
                className="absolute -right-2 -top-2 flex h-8 w-8 items-center justify-center rounded-full bg-white text-lg text-emerald-600 shadow"
              >
                ✓
              </motion.span>
            )}
          </motion.button>
        )
      })}
    </div>
  )
}

/* ------------------------------------------------------------------ reveal bar chart */
export function RevealChart({
  options,
  counts,
  correctIndex,
  isTrueFalse,
  myChoice,
  big,
}: {
  options: string[]
  counts: number[]
  correctIndex: number | null
  isTrueFalse: boolean
  myChoice?: number | null
  big?: boolean
}) {
  const max = Math.max(1, ...counts)
  const total = counts.reduce((a, b) => a + b, 0)
  const showCorrect = correctIndex != null
  return (
    <div className={`flex items-end justify-center gap-3 sm:gap-6 ${big ? "h-72" : "h-52 sm:h-60"}`}>
      {options.map((opt, i) => {
        const style = isTrueFalse ? (i === 0 ? TILE_STYLES[2] : TILE_STYLES[1]) : TILE_STYLES[i % TILE_STYLES.length]
        const h = (counts[i] / max) * 100
        const correct = showCorrect && i === correctIndex
        const pct = total ? Math.round((counts[i] / total) * 100) : 0
        return (
          <div key={i} className="flex h-full w-full max-w-[120px] flex-col items-center justify-end">
            <motion.span
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5 + i * 0.08 }}
              className="mb-1 text-sm sm:text-base font-black tabular-nums text-slate-700"
            >
              {counts[i]} <span className="text-xs font-bold text-slate-400">({pct}%)</span>
            </motion.span>
            <motion.div
              layoutId={`bar-${i}`}
              initial={{ height: 4 }}
              animate={{ height: `${Math.max(3, h)}%` }}
              transition={{ ...springSoft, delay: 0.15 + i * 0.08 }}
              className="relative w-full rounded-t-xl"
              style={{ background: style.bg, opacity: !showCorrect || correct ? 1 : 0.35 }}
            >
              {correct && (
                <motion.div
                  className="absolute inset-0 rounded-t-xl"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: [0, 0.6, 0] }}
                  transition={{ duration: 1.4, repeat: 2, delay: 0.9 }}
                  style={{ boxShadow: `0 0 24px 6px ${style.bg}` }}
                />
              )}
            </motion.div>
            <div className="mt-2 flex w-full flex-col items-center gap-0.5 text-center">
              <span className="text-lg" style={{ color: style.bg }}>
                {isTrueFalse ? (i === 0 ? "✓" : "✗") : style.shape}
              </span>
              <span className={`line-clamp-2 text-[11px] sm:text-sm font-bold ${!showCorrect || correct ? "text-slate-900" : "text-slate-400"}`}>
                {opt}
              </span>
              {myChoice === i && <span className="text-[10px] font-black uppercase tracking-wide text-violet-600">You</span>}
            </div>
          </div>
        )
      })}
    </div>
  )
}

/* ------------------------------------------------------------------ leaderboard */
function PlayerCard({ row, onClose }: { row: LiveLeaderRow; onClose: () => void }) {
  const moved = row.prevRank != null ? row.prevRank - row.rank : 0
  return (
    <motion.div
      initial={{ opacity: 0, y: 6, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 6, scale: 0.96 }}
      transition={springPop}
      className="absolute left-4 right-4 sm:left-12 sm:right-2 top-full z-40 mt-1.5 rounded-2xl border border-violet-200 bg-white p-3.5 text-left shadow-xl"
      onClick={(e) => {
        e.stopPropagation()
        onClose()
      }}
      role="dialog"
    >
      <div className="flex items-center gap-2">
        <span className="text-2xl">{row.avatar}</span>
        <div>
          <p className="font-black text-slate-900">{row.name}</p>
          <p className="text-xs font-bold text-slate-500">Rank #{row.rank}</p>
        </div>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
        <Stat label="Points" value={row.score.toLocaleString()} />
        <Stat label="Correct" value={`${row.correct}/${row.answered}`} />
        <Stat label="Avg speed" value={row.avgMs != null ? `${(row.avgMs / 1000).toFixed(1)}s` : "-"} />
        <Stat label="Best streak" value={`${row.bestStreak} 🔥`} />
        <Stat label="Last question" value={`+${row.lastPoints}`} />
        <Stat label="Movement" value={moved > 0 ? `▲ ${moved}` : moved < 0 ? `▼ ${-moved}` : "="} />
      </div>
    </motion.div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-slate-50 px-2 py-1.5">
      <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{label}</p>
      <p className="font-black text-slate-800 tabular-nums">{value}</p>
    </div>
  )
}

export function LiveLeaderboard({
  rows,
  meRow,
  big,
  maxRows = 5,
}: {
  rows: LiveLeaderRow[]
  meRow?: LiveLeaderRow | null
  big?: boolean
  maxRows?: number
}) {
  const [hoveredId, setHoveredId] = useState<number | null>(null)
  const [pinnedId, setPinnedId] = useState<number | null>(null)
  const activeId = pinnedId ?? hoveredId
  const top = rows.slice(0, maxRows)
  const maxScore = Math.max(1, ...top.map((r) => r.score), meRow?.score ?? 0)
  const showMe = meRow && !top.some((r) => r.playerId === meRow.playerId)
  const list = showMe ? [...top, meRow!] : top

  return (
    <div className="w-full space-y-2" onMouseLeave={() => setHoveredId(null)}>
      <AnimatePresence initial={false}>
        {list.map((row, idx) => {
          const isMe = meRow?.playerId === row.playerId
          const isOpen = activeId === row.playerId
          const moved = row.prevRank != null ? row.prevRank - row.rank : 0
          const barPct = (row.score / maxScore) * 100
          return (
            <motion.div
              key={row.playerId}
              layout
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0 }}
              transition={springSoft}
              className={`relative ${isOpen ? "z-30" : "z-0"} ${showMe && idx === list.length - 1 ? "mt-4 border-t border-dashed border-slate-200 pt-3" : ""}`}
            >
              <button
                type="button"
                onClick={() => {
                  setPinnedId((p) => (p === row.playerId ? null : row.playerId))
                  setHoveredId(null)
                }}
                onMouseEnter={(e) => {
                  // Hover cards on mouse; tap pins on touch screens
                  if (window.matchMedia?.("(hover: hover)").matches) setHoveredId(row.playerId)
                  e.stopPropagation()
                }}
                className={`flex w-full items-center gap-3 rounded-2xl px-3 ${big ? "py-3" : "py-2"} text-left transition-colors ${
                  isMe ? "bg-violet-50 ring-2 ring-violet-300" : "bg-white hover:bg-slate-50"
                } shadow-sm`}
              >
                <span
                  className={`flex ${big ? "h-10 w-10 text-lg" : "h-8 w-8 text-sm"} shrink-0 items-center justify-center rounded-full font-black ${
                    row.rank === 1
                      ? "bg-amber-400 text-white"
                      : row.rank === 2
                        ? "bg-slate-300 text-slate-800"
                        : row.rank === 3
                          ? "bg-orange-300 text-white"
                          : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {row.rank}
                </span>
                <span className={big ? "text-2xl" : "text-xl"}>{row.avatar}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className={`truncate font-extrabold text-slate-800 ${big ? "text-lg" : "text-sm sm:text-base"}`}>
                      {row.name}
                      {isMe && <span className="ml-1 text-xs font-black text-violet-600">(you)</span>}
                    </span>
                    <AnimatePresence>
                      {moved !== 0 && (
                        <motion.span
                          initial={{ opacity: 0, y: moved > 0 ? 8 : -8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: 0.6 }}
                          className={`text-xs font-black ${moved > 0 ? "text-emerald-600" : "text-slate-400"}`}
                        >
                          {moved > 0 ? `▲${moved}` : `▼${-moved}`}
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </div>
                  <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <motion.div
                      className="h-full rounded-full"
                      style={{ background: isMe ? "#7C3AED" : TILE_STYLES[(row.rank - 1) % TILE_STYLES.length].bg }}
                      initial={false}
                      animate={{ width: `${Math.max(2, barPct)}%` }}
                      transition={{ ...springSoft, delay: 0.2 }}
                    />
                  </div>
                </div>
                <div className="text-right">
                  <AnimatedNumber value={row.score} className={`font-black tabular-nums text-slate-900 ${big ? "text-xl" : "text-base"}`} />
                  {row.lastPoints > 0 && <p className="text-[11px] font-bold text-emerald-600">+{row.lastPoints}</p>}
                </div>
              </button>
              <AnimatePresence>
                {isOpen && (
                  <PlayerCard
                    row={row}
                    onClose={() => {
                      setPinnedId(null)
                      setHoveredId(null)
                    }}
                  />
                )}
              </AnimatePresence>
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}

/* ------------------------------------------------------------------ number tween */
export function AnimatedNumber({ value, className, duration = 900 }: { value: number; className?: string; duration?: number }) {
  const [display, setDisplay] = useState(value)
  const fromRef = useRef(value)
  const reduce = useReducedMotion()
  useEffect(() => {
    if (reduce) {
      setDisplay(value)
      fromRef.current = value
      return
    }
    const from = fromRef.current
    const start = performance.now()
    let raf = 0
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / duration)
      const eased = 1 - Math.pow(1 - k, 3)
      setDisplay(Math.round(from + (value - from) * eased))
      if (k < 1) raf = requestAnimationFrame(step)
      else fromRef.current = value
    }
    raf = requestAnimationFrame(step)
    return () => {
      cancelAnimationFrame(raf)
      fromRef.current = value
    }
  }, [value, duration, reduce])
  return <span className={className}>{display.toLocaleString()}</span>
}

/* ------------------------------------------------------------------ podium */
export function Podium({ rows, big }: { rows: LiveLeaderRow[]; big?: boolean }) {
  const top3 = rows.slice(0, 3)
  // visual order: 2nd, 1st, 3rd ; reveal order: 3rd, 2nd, 1st
  const order = [top3[1], top3[0], top3[2]]
  const heights = big ? [150, 210, 110] : [110, 150, 80]
  const delays = [1.2, 2.2, 0.3]
  const medal = ["🥈", "🏆", "🥉"]
  return (
    <div className="w-full">
      <div className="flex items-end justify-center gap-2 sm:gap-4">
        {order.map((row, i) =>
          row ? (
            <div key={row.playerId} className="flex w-1/3 max-w-[160px] flex-col items-center">
              <motion.div
                initial={{ opacity: 0, y: 20, scale: 0.6 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ ...springPop, delay: delays[i] + 0.35 }}
                className="mb-2 flex flex-col items-center"
              >
                <span className={big ? "text-5xl" : "text-4xl"}>{row.avatar}</span>
                <span className={`mt-1 max-w-full truncate font-black text-slate-800 ${big ? "text-lg" : "text-sm"}`}>{row.name}</span>
                <span className="text-xs font-bold tabular-nums text-slate-500">{row.score.toLocaleString()} pts</span>
              </motion.div>
              <motion.div
                initial={{ height: 0 }}
                animate={{ height: heights[i] }}
                transition={{ ...springSoft, delay: delays[i] }}
                className="flex w-full items-start justify-center rounded-t-2xl pt-2 text-3xl"
                style={{ background: i === 1 ? "#F5B83D" : i === 0 ? "#CBD5E1" : "#F4A97A" }}
              >
                <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: delays[i] + 0.3 }}>
                  {medal[i]}
                </motion.span>
              </motion.div>
            </div>
          ) : (
            <div key={`empty-${i}`} className="w-1/3 max-w-[160px]" />
          )
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ locked-in waiting avatars */
export function LockedAvatarsDock({
  players,
  highlightId,
  big,
}: {
  players: Array<{ playerId: number; name: string; avatar: string }>
  highlightId?: number
  big?: boolean
}) {
  const visible = useMemo(() => {
    const cap = big ? 24 : 18
    if (players.length <= cap) return players
    const slice = players.slice(-cap)
    if (highlightId != null && !slice.some((p) => p.playerId === highlightId)) {
      const me = players.find((p) => p.playerId === highlightId)
      if (me) return [me, ...slice.slice(1)]
    }
    return slice
  }, [players, highlightId, big])

  const hiddenCount = Math.max(0, players.length - visible.length)
  if (visible.length === 0) return null

  return (
    <div className="mt-2 w-full rounded-3xl border border-violet-100 bg-white/90 px-4 py-4 shadow-xs">
      <p className="mb-3 text-center text-[11px] font-black uppercase tracking-wider text-slate-400">
        Locked in &amp; waiting ({players.length})
      </p>
      <div className="flex flex-wrap items-end justify-center gap-x-4 gap-y-4">
        <AnimatePresence initial={false}>
          {visible.map((p, idx) => {
            const isMe = p.playerId === highlightId
            const accent = TILE_STYLES[idx % TILE_STYLES.length]
            return (
              <motion.div
                key={p.playerId}
                layout
                initial={{ opacity: 0, scale: 0.4, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.4 }}
                whileHover={{ y: -4, scale: 1.08 }}
                transition={springPop}
                className="group flex flex-col items-center"
              >
                {/* Name tooltip label sitting on top of the avatar */}
                <div className="relative mb-1.5 flex flex-col items-center">
                  <span
                    className={`max-w-[96px] truncate rounded-full px-2.5 py-0.5 text-[11px] font-black shadow-xs transition-transform group-hover:scale-105 ${
                      isMe
                        ? "bg-violet-600 text-white"
                        : "bg-slate-800 text-white"
                    }`}
                    title={p.name}
                  >
                    {p.name}
                  </span>
                  <span
                    className={`-mt-1 h-2 w-2 rotate-45 ${
                      isMe ? "bg-violet-600" : "bg-slate-800"
                    }`}
                  />
                </div>
                {/* Distinct player avatar circle */}
                <div
                  className={`flex ${big ? "h-14 w-14 text-3xl" : "h-12 w-12 text-2xl"} items-center justify-center rounded-full shadow-sm ring-2 ${
                    isMe ? "ring-violet-600" : "ring-white"
                  }`}
                  style={{ background: isMe ? "#EDE9FE" : accent.soft }}
                >
                  {p.avatar}
                </div>
              </motion.div>
            )
          })}
        </AnimatePresence>
        {hiddenCount > 0 && (
          <div className="flex h-12 items-center rounded-full bg-slate-100 px-3 text-xs font-black text-slate-600">
            +{hiddenCount} more
          </div>
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ floating emoji reactions */
export function FloatingReactions({ items, onDone }: { items: FloatingReaction[]; onDone: (id: number) => void }) {
  const reduce = useReducedMotion()
  return (
    <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden" aria-hidden>
      <AnimatePresence>
        {items.map((r) => (
          <motion.span
            key={r.id}
            className="absolute bottom-4 text-3xl sm:text-4xl"
            style={{ left: `${r.x}%` }}
            initial={{ opacity: 0, y: 0, scale: 0.6 }}
            animate={
              reduce
                ? { opacity: [0, 1, 0] }
                : { opacity: [0, 1, 1, 0], y: -r.rise, x: r.dx, scale: [0.6, 1.2, 1] }
            }
            transition={{ duration: 2.6, ease: "easeOut" }}
            onAnimationComplete={() => onDone(r.id)}
          >
            {r.emoji}
          </motion.span>
        ))}
      </AnimatePresence>
    </div>
  )
}

/* ------------------------------------------------------------------ 3-2-1 splash */
export function CountdownSplash({ secLeft }: { secLeft: number }) {
  const n = Math.max(1, Math.min(3, secLeft))
  return (
    <div className="flex h-[60vh] items-center justify-center">
      <AnimatePresence mode="popLayout">
        <motion.div
          key={n}
          initial={{ scale: 0.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 1.8, opacity: 0 }}
          transition={springPop}
          className="flex h-40 w-40 items-center justify-center rounded-full bg-violet-600 text-7xl font-black text-white shadow-2xl"
        >
          {n}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

/* ------------------------------------------------------------------ lobby chips */
export function LobbyChips({ players, highlightId }: { players: Array<{ playerId: number; name: string; avatar: string }>; highlightId?: number }) {
  const list = useMemo(() => players.slice(-60), [players])
  return (
    <div className="flex flex-wrap justify-center gap-2">
      <AnimatePresence>
        {list.map((p) => (
          <motion.span
            key={p.playerId}
            layout
            initial={{ opacity: 0, scale: 0.3 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.3 }}
            transition={springPop}
            className={`inline-flex items-center rounded-full px-3.5 py-1.5 text-sm font-extrabold shadow-sm ${
              p.playerId === highlightId ? "bg-violet-600 text-white" : "bg-white text-slate-700"
            }`}
          >
            {p.name}
          </motion.span>
        ))}
      </AnimatePresence>
    </div>
  )
}
