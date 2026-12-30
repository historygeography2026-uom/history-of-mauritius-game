/**
 * Live Quiz - types and pure helpers shared by server and browser.
 * Nothing in this file may import server-only modules.
 */

export type LiveStatus = "scheduled" | "lobby" | "live" | "ended" | "cancelled"
export type LivePhase =
  | "lobby"
  | "countdown"
  | "question"
  | "reveal"
  | "leaderboard"
  | "paused"
  | "podium"
  | "ended"

export type LiveFormat = "competition" | "contest" | "event"
export type LivePacing = "auto" | "host"
export type LiveGiftType = "none" | "badge" | "certificate" | "message"
export type LiveGiftScope = "all" | "top3" | "winner"

/** 24 distinct friendly avatars auto-assigned per player so locked-in players look unique. */
export const LIVE_AVATARS = [
  "🦤", "🐢", "🦜", "🐬", "⛵", "🌴", "🧭", "🐠",
  "🦋", "🌺", "🐙", "🦀", "🐳", "🦩", "🦉", "🦊",
  "🐼", "🦁", "🐸", "🐝", "🐧", "🦄", "🚀", "⭐",
] as const
export const LIVE_REACTIONS = ["🎉", "👏", "😮", "🔥", "💪"] as const

/** Time students get to read the question before answer tiles unlock. */
export const READ_WINDOW_MS = 2000
export const COUNTDOWN_MS = 3500
export const REVEAL_MS = 4500
export const PODIUM_MS = 9000
/** Network grace accepted after the deadline. */
export const ANSWER_GRACE_MS = 750
export const HOST_ABSENT_AUTO_MS = 60_000

export interface LiveQuestionPublic {
  index: number
  total: number
  id: number
  type: "mcq" | "truefalse"
  text: string
  instruction: string | null
  imageUrl: string | null
  options: string[]
  doublePoints: boolean
}

export interface LiveLeaderRow {
  playerId: number
  name: string
  avatar: string
  score: number
  rank: number
  prevRank: number | null
  lastPoints: number
  correct: number
  answered: number
  avgMs: number | null
  bestStreak: number
  streak: number
}

export interface LiveReveal {
  index: number
  /** Null when the session hides correct answers during live play (revealed only in end review). */
  correctIndex: number | null
  counts: number[]
  answered: number
}

export interface LiveAward {
  key: "fastest" | "streak" | "climb" | "accuracy"
  label: string
  emoji: string
  playerId: number
  name: string
  avatar: string
  detail: string
}

export interface LiveSessionMeta {
  id: number
  pin: string
  title: string
  format: LiveFormat
  visibility: "public" | "private"
  requirePin: boolean
  grade: string | null
  topicLabel: string
  questionSeconds: number
  breakSeconds: number
  readSeconds: number
  showAnswers: boolean
  totalQuestions: number
  maxPlayers: number
  pacing: LivePacing
  scheduledAt: string
  lobbyOpensAt: string
  giftType: LiveGiftType
  giftScope: LiveGiftScope
  giftTitle: string | null
}

export interface LiveSnapshot {
  now: number
  meta: LiveSessionMeta
  status: LiveStatus
  phase: LivePhase
  pausedFrom: LivePhase | null
  questionIndex: number
  phaseEndsAt: number | null
  answerOpenAt: number | null
  question: LiveQuestionPublic | null
  reveal: LiveReveal | null
  leaderboard: LiveLeaderRow[]
  ranks: Array<[number, number, number, number]> // [playerId, rank, score, lastPoints]
  lobbyPlayers: Array<{ playerId: number; name: string; avatar: string }>
  /** Players who have locked in an answer on the current question (shown while waiting for timer). */
  lockedPlayers: Array<{ playerId: number; name: string; avatar: string }>
  playerCount: number
  answeredCount: number
  role: "player" | "spectator" | "host"
  me: {
    playerId: number
    name: string
    avatar: string
    lockedChoice: number | null
    giftCollected: boolean
    giftEligible: boolean
    removed: boolean
    /** Full personal stats row so players ranked outside Top 10 still see accurate hover/tap stats. */
    row: LiveLeaderRow | null
  } | null
}

/** Points for a correct answer: 500..1000 depending on speed. */
export function computeBasePoints(isCorrect: boolean, answerMs: number, totalMs: number): number {
  if (!isCorrect) return 0
  const total = Math.max(1, totalMs)
  const left = Math.min(total, Math.max(0, total - answerMs))
  return 500 + Math.round((500 * left) / total)
}

/**
 * Child-friendly display name: "Aisha Ramdin" -> "Aisha R."
 * Never returns an email address.
 */
export function toLiveDisplayName(raw: string | null | undefined, fallbackNumber: number): string {
  const name = String(raw ?? "").trim()
  if (!name || name.includes("@")) return `Player ${fallbackNumber}`
  const parts = name.split(/\s+/).filter(Boolean)
  const first = parts[0].slice(0, 18)
  const pretty = first.charAt(0).toUpperCase() + first.slice(1)
  if (parts.length > 1) {
    const initial = parts[parts.length - 1].charAt(0).toUpperCase()
    return `${pretty} ${initial}.`
  }
  return pretty
}

/** Rank feedback emoji - never a crying face (child-friendly, neutral). */
export function rankEmoji(rank: number, total: number): { emoji: string; label: string } {
  if (rank === 1) return { emoji: "🏆", label: "Champion!" }
  if (rank === 2) return { emoji: "🥈", label: "Amazing - 2nd place!" }
  if (rank === 3) return { emoji: "🥉", label: "Brilliant - 3rd place!" }
  if (rank <= Math.max(10, Math.ceil(total * 0.3))) return { emoji: "🎉", label: "Great result!" }
  return { emoji: "💪", label: "Great effort - keep practising!" }
}

export const FORMAT_LABELS: Record<LiveFormat, string> = {
  competition: "Competition",
  contest: "Contest",
  event: "Event",
}

export function formatMauritiusDateTime(iso: string | number | Date): string {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: "Indian/Mauritius",
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso))
  } catch {
    return String(iso)
  }
}
