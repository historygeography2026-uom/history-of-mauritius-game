/**
 * Live Quiz hub (server only).
 *
 * PostgreSQL is the source of truth: every phase change and every locked
 * answer is written to the database. This in-memory hub only keeps
 * subscribers (SSE connections) and timers, and can rebuild any room from the
 * database after a Render restart or redeploy.
 *
 * Designed for a single Render instance (current setup).
 */
import { pool } from "@/lib/db"
import { ensureSchema } from "@/lib/schema"
import { buildTopicLabel, loadLiveQuestions, gradeLiveChoice, type LiveRoomQuestion } from "@/lib/live/questions"
import {
  ANSWER_GRACE_MS,
  COUNTDOWN_MS,
  HOST_ABSENT_AUTO_MS,
  LIVE_REACTIONS,
  PODIUM_MS,
  READ_WINDOW_MS,
  REVEAL_MS,
  computeBasePoints,
  toLiveDisplayName,
  LIVE_AVATARS,
  type LiveGiftScope,
  type LiveGiftType,
  type LiveLeaderRow,
  type LivePhase,
  type LiveSessionMeta,
  type LiveSnapshot,
  type LiveStatus,
} from "@/lib/live/shared"

// ---------------------------------------------------------------- types

interface Player {
  id: number
  userId: number
  name: string
  avatar: string
  joinedAt: number
  removed: boolean
  score: number
  correct: number
  totalMs: number
  answered: number
  streak: number
  bestStreak: number
  lastPoints: number
  rank: number | null
  prevRank: number | null
  rankAtHalf: number | null
  giftCollected: boolean
}

interface AnswerRec {
  choice: number
  isCorrect: boolean
  ms: number
  points: number
}

export type SubRole = "player" | "spectator" | "host"

interface Subscriber {
  key: number
  role: SubRole
  userId: number | null
  send: (event: string, data: unknown) => void
  close: () => void
}

interface Room {
  id: number
  meta: LiveSessionMeta
  questionIds: number[]
  questions: LiveRoomQuestion[]
  doubleFinal: boolean
  streakBonus: boolean
  lobbyGraceMs: number
  giftPayload: any
  status: LiveStatus
  phase: LivePhase
  pausedFrom: LivePhase | null
  pausedRemainingMs: number | null
  pausedOpenRemainingMs: number | null
  questionIndex: number
  phaseEndsAt: number | null
  answerOpenAt: number | null
  scheduledAt: number
  lobbyOpensAt: number
  players: Map<number, Player> // by userId
  answers: Map<number, Map<number, AnswerRec>> // questionIndex -> userId -> answer
  subs: Set<Subscriber>
  timer: ReturnType<typeof setTimeout> | null
  hostTimer: ReturnType<typeof setTimeout> | null
  reactionBuffer: string[]
  reactionTimer: ReturnType<typeof setTimeout> | null
  answeredTimer: ReturnType<typeof setTimeout> | null
  reactionLast: Map<number, number>
  lastLeaderboard: LiveLeaderRow[]
  evictTimer: ReturnType<typeof setTimeout> | null
}

interface Hub {
  rooms: Map<number, Room>
  loading: Map<number, Promise<Room | null>>
  ticker: ReturnType<typeof setInterval> | null
  lastDbScan: number
  subSeq: number
}

const g = globalThis as unknown as { __liveHub?: Hub }

function hub(): Hub {
  if (!g.__liveHub) {
    g.__liveHub = { rooms: new Map(), loading: new Map(), ticker: null, lastDbScan: 0, subSeq: 1 }
  }
  const h = g.__liveHub
  if (!h.ticker) {
    h.ticker = setInterval(() => {
      tick().catch((e) => console.error("[live] tick error", e))
    }, 2000)
    // Do not keep the Node process alive just for this timer
    ;(h.ticker as any).unref?.()
  }
  return h
}

export class LiveError extends Error {
  status: number
  code: string
  constructor(code: string, message: string, status = 400) {
    super(message)
    this.code = code
    this.status = status
  }
}

// ---------------------------------------------------------------- loading

function ms(v: any): number | null {
  if (!v) return null
  const t = new Date(v).getTime()
  return Number.isFinite(t) ? t : null
}

async function buildRoom(id: number): Promise<Room | null> {
  await ensureSchema()
  const sres = await pool.query(`SELECT * FROM live_sessions WHERE id = $1`, [id])
  const s = sres.rows[0]
  if (!s) return null

  const questionIds = (s.question_ids || []).map((x: any) => Number(x))
  const unitIds = (s.unit_ids || []).map((x: any) => Number(x))
  const [questions, topicLabel, pres, ares] = await Promise.all([
    loadLiveQuestions(questionIds),
    buildTopicLabel(unitIds),
    pool.query(`SELECT * FROM live_players WHERE session_id = $1 ORDER BY joined_at`, [id]),
    pool.query(
      `SELECT user_id, question_index, choice, is_correct, answer_ms, points
         FROM live_answers WHERE session_id = $1 ORDER BY question_index`,
      [id]
    ),
  ])

  const scheduledAt = ms(s.scheduled_at) ?? Date.now()
  const lobbyGraceMs = Math.max(0, Number(s.lobby_open_minutes) || 0) * 60_000
  const lobbyOpensAt = ms(s.created_at) ?? scheduledAt
  const giftPayload = s.gift_payload && typeof s.gift_payload === "object" ? s.gift_payload : null

  const meta: LiveSessionMeta = {
    id: Number(s.id),
    pin: s.pin,
    title: s.title,
    format: s.format,
    visibility: s.visibility,
    requirePin: s.require_pin !== false,
    grade: s.grade,
    topicLabel,
    questionSeconds: Number(s.question_seconds),
    breakSeconds: Number(s.break_seconds),
    readSeconds: s.read_seconds != null ? Math.max(0, Math.min(5, Number(s.read_seconds))) : 1,
    showAnswers: s.show_answers !== false,
    totalQuestions: questions.length,
    maxPlayers: Number(s.max_players),
    pacing: s.pacing === "host" ? "host" : "auto",
    scheduledAt: new Date(scheduledAt).toISOString(),
    lobbyOpensAt: new Date(lobbyOpensAt).toISOString(),
    giftType: (s.gift_type || "none") as LiveGiftType,
    giftScope: (["all", "top3", "winner"].includes(s.gift_scope) ? s.gift_scope : "all") as LiveGiftScope,
    giftTitle: giftPayload?.title ? String(giftPayload.title) : null,
  }

  const players = new Map<number, Player>()
  for (const p of pres.rows) {
    players.set(Number(p.user_id), {
      id: Number(p.id),
      userId: Number(p.user_id),
      name: p.display_name,
      avatar: p.avatar,
      joinedAt: ms(p.joined_at) ?? Date.now(),
      removed: !!p.removed,
      score: Number(p.score) || 0,
      correct: Number(p.correct_count) || 0,
      totalMs: Number(p.total_answer_ms) || 0,
      answered: 0,
      streak: 0,
      bestStreak: 0,
      lastPoints: 0,
      rank: p.final_rank ? Number(p.final_rank) : null,
      prevRank: null,
      rankAtHalf: null,
      giftCollected: !!p.gift_collected_at,
    })
  }

  const answers = new Map<number, Map<number, AnswerRec>>()
  for (const a of ares.rows) {
    const qi = Number(a.question_index)
    if (!answers.has(qi)) answers.set(qi, new Map())
    answers.get(qi)!.set(Number(a.user_id), {
      choice: Number(a.choice),
      isCorrect: !!a.is_correct,
      ms: Number(a.answer_ms),
      points: Number(a.points),
    })
  }

  const room: Room = {
    id: Number(s.id),
    meta,
    questionIds,
    questions,
    doubleFinal: !!s.double_final,
    streakBonus: !!s.streak_bonus,
    lobbyGraceMs,
    giftPayload,
    status: s.status,
    phase: s.phase,
    pausedFrom: s.paused_from_phase || null,
    pausedRemainingMs: s.paused_remaining_ms ?? null,
    pausedOpenRemainingMs: null,
    questionIndex: Number(s.question_index),
    phaseEndsAt: ms(s.phase_ends_at),
    answerOpenAt: ms(s.answer_open_at),
    scheduledAt,
    lobbyOpensAt,
    players,
    answers,
    subs: new Set(),
    timer: null,
    hostTimer: null,
    reactionBuffer: [],
    reactionTimer: null,
    answeredTimer: null,
    reactionLast: new Map(),
    lastLeaderboard: [],
    evictTimer: null,
  }

  // Rebuild streak / answered counters from stored answers (question order).
  // When recovering mid-question, keep r.lastLeaderboard free of in-progress points
  // so spectators do not see unfinished question scores before reveal.
  const inQuestion = room.phase === "question" || (room.phase === "paused" && room.pausedFrom === "question")
  const lastQ = inQuestion ? room.questionIndex - 1 : room.questionIndex
  for (let qi = 0; qi <= lastQ; qi++) {
    const qa = answers.get(qi)
    for (const p of players.values()) {
      const a = qa?.get(p.userId)
      if (a) {
        p.answered++
        p.lastPoints = a.points
        if (a.isCorrect) {
          p.streak++
          p.bestStreak = Math.max(p.bestStreak, p.streak)
        } else p.streak = 0
      } else {
        p.streak = 0
        p.lastPoints = 0
      }
    }
  }
  if (inQuestion && room.questionIndex >= 0) {
    const curQa = answers.get(room.questionIndex)
    // Snapshot pre-question leaderboard without leaking current question points
    const preRows = activePlayers(room).map((p) => {
      const cur = curQa?.get(p.userId)
      return {
        ...p,
        score: cur ? Math.max(0, p.score - cur.points) : p.score,
        correct: cur && cur.isCorrect ? Math.max(0, p.correct - 1) : p.correct,
        totalMs: cur ? Math.max(0, p.totalMs - cur.ms) : p.totalMs,
      }
    })
    const sortedPre = sortPlayers(preRows)
    sortedPre.forEach((p, i) => {
      p.rank = i + 1
      const real = players.get(p.userId)
      if (real) real.rank = i + 1
    })
    room.lastLeaderboard = sortedPre.slice(0, 10).map(toRow)
    // Now fold already-locked current-question answers into player streak/answered counts
    if (curQa) {
      for (const [uid, a] of curQa) {
        const p = players.get(uid)
        if (!p) continue
        p.answered++
        p.lastPoints = a.points
        if (a.isCorrect) {
          p.streak++
          p.bestStreak = Math.max(p.bestStreak, p.streak)
        } else p.streak = 0
      }
    }
  } else {
    computeRanks(room, false)
  }

  return room
}

export async function getRoom(id: number): Promise<Room | null> {
  const h = hub()
  const existing = h.rooms.get(id)
  if (existing) return existing
  const pending = h.loading.get(id)
  if (pending) return pending
  const p = buildRoom(id)
    .then((room) => {
      if (room) {
        h.rooms.set(id, room)
        resumeTimers(room)
      }
      return room
    })
    .finally(() => h.loading.delete(id))
  h.loading.set(id, p)
  return p
}

export async function getRoomByPin(pin: string): Promise<Room | null> {
  if (!/^\d{6}$/.test(pin)) return null
  for (const r of hub().rooms.values()) if (r.meta.pin === pin) return r
  await ensureSchema()
  const res = await pool.query(`SELECT id FROM live_sessions WHERE pin = $1`, [pin])
  if (!res.rows[0]) return null
  return getRoom(Number(res.rows[0].id))
}

/** Drop a room from memory so the next request reloads it from the DB (after admin edits). */
export function forgetRoom(id: number) {
  const h = hub()
  const r = h.rooms.get(id)
  if (!r) return
  clearTimers(r)
  for (const s of r.subs) {
    try {
      s.send("reload", { now: Date.now() })
    } catch {}
  }
  h.rooms.delete(id)
}

function clearTimers(r: Room) {
  if (r.timer) clearTimeout(r.timer)
  if (r.hostTimer) clearTimeout(r.hostTimer)
  if (r.reactionTimer) clearTimeout(r.reactionTimer)
  if (r.answeredTimer) clearTimeout(r.answeredTimer)
  if (r.evictTimer) clearTimeout(r.evictTimer)
  r.timer = r.hostTimer = r.reactionTimer = r.answeredTimer = r.evictTimer = null
}

/** After a (re)load, continue the session from where the database says it is. */
function resumeTimers(r: Room) {
  if (r.status !== "live") {
    if (r.status === "ended" || r.status === "cancelled") scheduleEvict(r)
    return
  }
  if (r.phase === "paused") return
  if (r.phase === "leaderboard" && r.meta.pacing === "host" && !r.phaseEndsAt) {
    armHostFallback(r)
    return
  }
  const due = r.phaseEndsAt ?? Date.now()
  const extra = r.phase === "question" ? ANSWER_GRACE_MS : 0
  setTimer(r, Math.max(0, due + extra - Date.now()), () => advance(r))
}

function scheduleEvict(r: Room) {
  if (r.evictTimer) clearTimeout(r.evictTimer)
  r.evictTimer = setTimeout(() => {
    if (r.subs.size === 0) {
      clearTimers(r)
      hub().rooms.delete(r.id)
    } else scheduleEvict(r)
  }, 15 * 60_000)
}

function setTimer(r: Room, delay: number, fn: () => void) {
  if (r.timer) clearTimeout(r.timer)
  r.timer = setTimeout(() => {
    r.timer = null
    try {
      fn()
    } catch (e) {
      console.error("[live] timer error", e)
    }
  }, delay)
}

// ---------------------------------------------------------------- persistence

async function persist(r: Room, extra: Record<string, any> = {}) {
  const fields: Record<string, any> = {
    status: r.status,
    phase: r.phase,
    question_index: r.questionIndex,
    phase_ends_at: r.phaseEndsAt ? new Date(r.phaseEndsAt) : null,
    answer_open_at: r.answerOpenAt ? new Date(r.answerOpenAt) : null,
    paused_remaining_ms: r.pausedRemainingMs,
    paused_from_phase: r.pausedFrom,
    ...extra,
  }
  const keys = Object.keys(fields)
  const sets = keys.map((k, i) => `${k} = $${i + 2}`).join(", ")
  try {
    await pool.query(`UPDATE live_sessions SET ${sets} WHERE id = $1`, [r.id, ...keys.map((k) => fields[k])])
  } catch (e) {
    console.error("[live] persist failed", e)
  }
}

// ---------------------------------------------------------------- ranking

function activePlayers(r: Room): Player[] {
  return Array.from(r.players.values()).filter((p) => !p.removed)
}

function sortPlayers(list: Player[]): Player[] {
  return list.sort(
    (a, b) =>
      b.score - a.score ||
      b.correct - a.correct ||
      a.totalMs - b.totalMs ||
      a.joinedAt - b.joinedAt
  )
}

function computeRanks(r: Room, shiftPrev: boolean) {
  const sorted = sortPlayers(activePlayers(r))
  sorted.forEach((p, i) => {
    if (shiftPrev) p.prevRank = p.rank
    p.rank = i + 1
  })
  r.lastLeaderboard = sorted.slice(0, 10).map(toRow)
}

function toRow(p: Player): LiveLeaderRow {
  return {
    playerId: p.id,
    name: p.name,
    avatar: p.avatar,
    score: p.score,
    rank: p.rank ?? 0,
    prevRank: p.prevRank,
    lastPoints: p.lastPoints,
    correct: p.correct,
    answered: p.answered,
    avgMs: p.answered ? Math.round(p.totalMs / p.answered) : null,
    bestStreak: p.bestStreak,
    streak: p.streak,
  }
}

// ---------------------------------------------------------------- snapshots

function currentQuestion(r: Room) {
  const q = r.questions[r.questionIndex]
  if (!q) return null
  const total = r.questions.length
  return {
    index: r.questionIndex,
    total,
    id: q.id,
    type: q.type,
    text: q.text,
    instruction: q.instruction,
    imageUrl: q.imageUrl,
    options: q.options,
    doublePoints: r.doubleFinal && total > 1 && r.questionIndex === total - 1,
  }
}

function revealData(r: Room) {
  const q = r.questions[r.questionIndex]
  if (!q) return null
  const counts = q.options.map(() => 0)
  const qa = r.answers.get(r.questionIndex)
  let answered = 0
  if (qa) {
    for (const [uid, a] of qa) {
      const p = r.players.get(uid)
      if (!p || p.removed) continue
      answered++
      if (a.choice >= 0 && a.choice < counts.length) counts[a.choice]++
    }
  }
  return { index: r.questionIndex, correctIndex: r.meta.showAnswers ? q.correctIndex : null, counts, answered }
}

function isGiftEligible(r: Room, p: Player): boolean {
  if (r.meta.giftType === "none" || p.removed || p.answered <= 0) return false
  if (r.meta.giftScope === "winner") return p.rank === 1
  if (r.meta.giftScope === "top3") return p.rank != null && p.rank <= 3
  return true
}

function answeredCount(r: Room): number {
  const qa = r.answers.get(r.questionIndex)
  if (!qa) return 0
  let n = 0
  for (const uid of qa.keys()) {
    const p = r.players.get(uid)
    if (p && !p.removed) n++
  }
  return n
}

function lockedPlayersList(r: Room): Array<{ playerId: number; name: string; avatar: string }> {
  if (r.phase !== "question" && !(r.phase === "paused" && r.pausedFrom === "question")) return []
  const qa = r.answers.get(r.questionIndex)
  if (!qa) return []
  const out: Array<{ playerId: number; name: string; avatar: string }> = []
  for (const uid of qa.keys()) {
    const p = r.players.get(uid)
    if (p && !p.removed) out.push({ playerId: p.id, name: p.name, avatar: p.avatar })
  }
  // Keep payload compact for up to 250 players (latest 30 locked-in avatars)
  return out.length > 30 ? out.slice(-30) : out
}

function sharedSnapshot(r: Room): Omit<LiveSnapshot, "role" | "me"> {
  const showQuestion = ["question", "reveal", "paused"].includes(r.phase) && r.questionIndex >= 0
  const showReveal = r.phase === "reveal" || (r.phase === "paused" && r.pausedFrom === "reveal")
  const showBoard = ["leaderboard", "podium", "ended"].includes(r.phase) || (r.phase === "paused" && r.pausedFrom === "leaderboard")
  const players = activePlayers(r)
  const lockedPlayers = lockedPlayersList(r)
  return {
    now: Date.now(),
    meta: r.meta,
    status: r.status,
    phase: r.phase,
    pausedFrom: r.pausedFrom,
    questionIndex: r.questionIndex,
    phaseEndsAt: r.phase === "paused" ? null : r.phaseEndsAt,
    answerOpenAt: r.answerOpenAt,
    question: showQuestion ? currentQuestion(r) : null,
    reveal: showReveal ? revealData(r) : null,
    leaderboard: showBoard || r.phase === "reveal" ? r.lastLeaderboard : [],
    ranks: showBoard ? sortPlayers(players).map((p) => [p.id, p.rank ?? 0, p.score, p.lastPoints] as [number, number, number, number]) : [],
    lobbyPlayers: r.status === "lobby" || r.status === "scheduled"
      ? players.slice(-80).map((p) => ({ playerId: p.id, name: p.name, avatar: p.avatar }))
      : [],
    lockedPlayers,
    playerCount: players.length,
    answeredCount: answeredCount(r),
  }
}

export function snapshotFor(r: Room, role: SubRole, userId: number | null): LiveSnapshot {
  const base = sharedSnapshot(r)
  const p = userId != null ? r.players.get(userId) : undefined
  if (role === "spectator") {
    // Late joiners only see the live leaderboard (never the active question/options/locked players)
    return {
      ...base,
      question: null,
      reveal: null,
      lockedPlayers: [],
      leaderboard: r.lastLeaderboard,
      role,
      me: null,
    }
  }
  return {
    ...base,
    role,
    me: p
      ? {
          playerId: p.id,
          name: p.name,
          avatar: p.avatar,
          lockedChoice: r.answers.get(r.questionIndex)?.get(p.userId)?.choice ?? null,
          giftCollected: p.giftCollected,
          giftEligible: isGiftEligible(r, p),
          removed: p.removed,
          row: toRow(p),
        }
      : null,
  }
}

function broadcastSnapshot(r: Room) {
  const base = sharedSnapshot(r)
  for (const s of r.subs) {
    if (s.role === "spectator") {
      try {
        s.send("snapshot", {
          ...base,
          question: null,
          reveal: null,
          lockedPlayers: [],
          leaderboard: r.lastLeaderboard,
          role: "spectator",
          me: null,
        })
      } catch {}
      continue
    }
    const p = s.userId != null ? r.players.get(s.userId) : undefined
    try {
      s.send("snapshot", {
        ...base,
        role: s.role,
        me: p
          ? {
              playerId: p.id,
              name: p.name,
              avatar: p.avatar,
              lockedChoice: r.answers.get(r.questionIndex)?.get(p.userId)?.choice ?? null,
              giftCollected: p.giftCollected,
              giftEligible: isGiftEligible(r, p),
              removed: p.removed,
              row: toRow(p),
            }
          : null,
      })
    } catch {}
  }
}

function broadcast(r: Room, event: string, data: Record<string, any>) {
  const payload = { ...data, now: Date.now() }
  for (const s of r.subs) {
    try {
      s.send(event, payload)
    } catch {}
  }
}

// ---------------------------------------------------------------- subscribers

export function subscribe(r: Room, role: SubRole, userId: number | null, send: Subscriber["send"], close: () => void) {
  const h = hub()
  // One live player connection per user: newest wins, older tab is told
  if (role === "player" && userId != null) {
    for (const s of Array.from(r.subs)) {
      if (s.role === "player" && s.userId === userId) {
        try {
          s.send("superseded", { now: Date.now() })
        } catch {}
        r.subs.delete(s)
        try {
          s.close()
        } catch {}
      }
    }
  }
  const sub: Subscriber = { key: h.subSeq++, role, userId, send, close }
  r.subs.add(sub)
  if (r.evictTimer && r.status !== "ended") {
    clearTimeout(r.evictTimer)
    r.evictTimer = null
  }
  if (role === "host" && r.hostTimer) {
    clearTimeout(r.hostTimer)
    r.hostTimer = null
  }
  send("snapshot", snapshotFor(r, role, userId))
  if (role === "player") broadcast(r, "presence", { connected: connectedPlayerCount(r) })
  return () => {
    r.subs.delete(sub)
    if (role === "player") broadcast(r, "presence", { connected: connectedPlayerCount(r) })
    if (role === "host" && r.status === "live" && r.phase === "leaderboard" && r.meta.pacing === "host") armHostFallback(r)
    if (r.status === "ended" || r.status === "cancelled") scheduleEvict(r)
  }
}

function connectedPlayerCount(r: Room): number {
  const ids = new Set<number>()
  for (const s of r.subs) {
    if (s.role === "player" && s.userId != null) {
      const p = r.players.get(s.userId)
      if (p && !p.removed) ids.add(s.userId)
    }
  }
  return ids.size
}

function hostConnected(r: Room): boolean {
  for (const s of r.subs) if (s.role === "host") return true
  return false
}

/** In host-paced mode, if the host disappears, continue automatically so students are not stuck. */
function armHostFallback(r: Room) {
  if (r.hostTimer) clearTimeout(r.hostTimer)
  r.hostTimer = setTimeout(() => {
    r.hostTimer = null
    if (r.status === "live" && r.phase === "leaderboard" && !hostConnected(r)) advance(r)
  }, HOST_ABSENT_AUTO_MS)
}

// ---------------------------------------------------------------- state machine

async function openLobby(r: Room) {
  if (r.status !== "scheduled") return
  r.status = "lobby"
  r.phase = "lobby"
  await persist(r)
  broadcastSnapshot(r)
}

export async function startSession(r: Room) {
  if (r.status === "scheduled") await openLobby(r)
  if (r.status !== "lobby") throw new LiveError("bad_state", "This session cannot be started now.")
  if (r.questions.length === 0) throw new LiveError("no_questions", "This session has no usable questions.")
  if (activePlayers(r).length === 0) throw new LiveError("no_players", "Wait for at least one player to join.")
  r.status = "live"
  r.phase = "countdown"
  r.questionIndex = -1
  r.phaseEndsAt = Date.now() + COUNTDOWN_MS
  r.answerOpenAt = null
  await persist(r, { started_at: new Date() })
  broadcastSnapshot(r)
  setTimer(r, COUNTDOWN_MS, () => advance(r))
}

function beginQuestion(r: Room, index: number) {
  r.phase = "question"
  r.questionIndex = index
  const readMs = Math.max(0, r.meta.readSeconds) * 1000
  r.answerOpenAt = Date.now() + readMs
  r.phaseEndsAt = r.answerOpenAt + r.meta.questionSeconds * 1000
  r.pausedFrom = null
  r.pausedRemainingMs = null
  if (!r.answers.has(index)) r.answers.set(index, new Map())
  void persist(r)
  broadcastSnapshot(r)
  setTimer(r, r.phaseEndsAt + ANSWER_GRACE_MS - Date.now(), () => advance(r))
}

function toReveal(r: Room) {
  // Players who did not answer lose their streak
  const qa = r.answers.get(r.questionIndex)
  for (const p of activePlayers(r)) {
    if (!qa?.has(p.userId)) {
      p.streak = 0
      p.lastPoints = 0
    }
  }
  r.phase = "reveal"
  r.phaseEndsAt = Date.now() + REVEAL_MS
  void persist(r)
  broadcastSnapshot(r)
  setTimer(r, REVEAL_MS, () => advance(r))
}

function toLeaderboard(r: Room) {
  computeRanks(r, true)
  const half = Math.floor(r.questions.length / 2) - 1
  if (r.questions.length >= 4 && r.questionIndex === half) {
    for (const p of activePlayers(r)) p.rankAtHalf = p.rank
  }
  r.phase = "leaderboard"
  const isLast = r.questionIndex >= r.questions.length - 1
  if (r.meta.pacing === "host" && !isLast) {
    r.phaseEndsAt = null
    if (!hostConnected(r)) armHostFallback(r)
    if (r.timer) clearTimeout(r.timer)
    r.timer = null
  } else {
    const breakMs = (isLast ? Math.min(r.meta.breakSeconds, 8) : r.meta.breakSeconds) * 1000
    r.phaseEndsAt = Date.now() + breakMs
    setTimer(r, breakMs, () => advance(r))
  }
  void persist(r)
  broadcastSnapshot(r)
}

async function toPodium(r: Room) {
  computeRanks(r, true)
  r.phase = "podium"
  r.phaseEndsAt = Date.now() + PODIUM_MS
  await persist(r)
  // Store final ranks
  const sorted = sortPlayers(activePlayers(r))
  try {
    if (sorted.length) {
      await pool.query(
        `UPDATE live_players lp SET final_rank = v.rank
           FROM UNNEST($1::bigint[], $2::int[]) AS v(id, rank)
          WHERE lp.id = v.id`,
        [sorted.map((p) => p.id), sorted.map((p) => p.rank ?? 0)]
      )
    }
  } catch (e) {
    console.error("[live] final rank save failed", e)
  }
  broadcastSnapshot(r)
  setTimer(r, PODIUM_MS, () => advance(r))
}

async function finish(r: Room) {
  r.status = "ended"
  r.phase = "ended"
  r.phaseEndsAt = null
  r.answerOpenAt = null
  if (r.hostTimer) clearTimeout(r.hostTimer)
  r.hostTimer = null
  await persist(r, { ended_at: new Date() })
  broadcastSnapshot(r)
  scheduleEvict(r)
}

function advance(r: Room) {
  if (r.status !== "live") return
  switch (r.phase) {
    case "countdown":
      return beginQuestion(r, 0)
    case "question":
      return toReveal(r)
    case "reveal":
      return toLeaderboard(r)
    case "leaderboard":
      if (r.questionIndex + 1 < r.questions.length) return beginQuestion(r, r.questionIndex + 1)
      void toPodium(r)
      return
    case "podium":
      void finish(r)
      return
    default:
      return
  }
}

// ---------------------------------------------------------------- scheduler

async function tick() {
  const h = hub()
  const now = Date.now()
  for (const r of h.rooms.values()) {
    if (r.status === "scheduled") await openLobby(r)
    if (r.status === "lobby") {
      const players = activePlayers(r)
      if (r.meta.pacing === "auto" && now >= r.scheduledAt) {
        if (players.length >= 2) {
          await startSession(r).catch(() => {})
        } else if (players.length === 1) {
          // Give latecomers a grace window (décalage, min 15s) instead of ambushing a solo player in 2s
          const grace = Math.max(15_000, r.lobbyGraceMs)
          const waitUntil = Math.max(r.scheduledAt, players[0].joinedAt) + grace
          if (now >= waitUntil) await startSession(r).catch(() => {})
        } else if (now >= r.scheduledAt + 30 * 60_000) {
          // Auto-cancel abandoned auto lobbies after 30 minutes with 0 players
          await hostAction(r, "cancel").catch(() => {})
        }
      } else if (
        r.meta.pacing === "host" &&
        now >= r.scheduledAt + 4 * 3600_000 &&
        connectedPlayerCount(r) === 0 &&
        !hostConnected(r)
      ) {
        await hostAction(r, "cancel").catch(() => {})
      }
    }
  }
  // Every 20 s, load sessions that are due but not in memory (e.g. after a restart)
  if (now - h.lastDbScan > 20_000) {
    h.lastDbScan = now
    try {
      await ensureSchema()
      const res = await pool.query(
        `SELECT id FROM live_sessions
          WHERE status IN ('scheduled','lobby','live')
            AND scheduled_at - make_interval(mins => lobby_open_minutes) <= NOW() + interval '30 seconds'
          LIMIT 50`
      )
      for (const row of res.rows) {
        const id = Number(row.id)
        if (!h.rooms.has(id)) await getRoom(id)
      }
    } catch (e) {
      console.error("[live] db scan failed", e)
    }
  }
}

/** Called by routes so the scheduler starts as soon as the live feature is used. */
export function touchHub() {
  hub()
}

// ---------------------------------------------------------------- player actions

export interface JoinResult {
  state: "joined" | "spectator" | "not_open" | "ended"
  message?: string
}

export async function joinRoom(r: Room, user: { id: number; name: string | null }, avatar?: string): Promise<JoinResult> {
  if (r.status === "cancelled") throw new LiveError("cancelled", "This live quiz was cancelled.", 410)
  // Allow students to wait inside the lobby as soon as a session is published (no premature lock-out)
  if (r.status === "scheduled") await openLobby(r)
  const existing = r.players.get(user.id)
  if (existing?.removed) throw new LiveError("removed", "You were removed from this quiz by the host.", 403)
  if (r.status === "ended" || (r.status === "live" && r.phase === "podium")) return { state: "ended" }
  if (r.status === "live") {
    if (existing) return { state: "joined" }
    return { state: "spectator", message: "This quiz has already started. You can watch the live leaderboard." }
  }
  // lobby
  if (existing) {
    if (avatar && avatar !== existing.avatar) await setAvatar(r, user.id, avatar)
    return { state: "joined" }
  }
  if (activePlayers(r).length >= r.meta.maxPlayers) throw new LiveError("full", "This quiz is full.", 409)

  const name = toLiveDisplayName(user.name, r.players.size + 1)
  const av = avatar && (LIVE_AVATARS as readonly string[]).includes(avatar) ? avatar : LIVE_AVATARS[r.players.size % LIVE_AVATARS.length]
  const res = await pool.query(
    `INSERT INTO live_players (session_id, user_id, display_name, avatar)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (session_id, user_id) DO UPDATE SET avatar = live_players.avatar
     RETURNING id, joined_at, removed`,
    [r.id, user.id, name, av]
  )
  const row = res.rows[0]
  if (!r.players.has(user.id)) {
    r.players.set(user.id, {
      id: Number(row.id),
      userId: user.id,
      name,
      avatar: av,
      joinedAt: ms(row.joined_at) ?? Date.now(),
      removed: !!row.removed,
      score: 0,
      correct: 0,
      totalMs: 0,
      answered: 0,
      streak: 0,
      bestStreak: 0,
      lastPoints: 0,
      rank: null,
      prevRank: null,
      rankAtHalf: null,
      giftCollected: false,
    })
  }
  broadcastLobby(r)
  return { state: "joined" }
}

function broadcastLobby(r: Room) {
  const players = activePlayers(r)
  broadcast(r, "lobby", {
    playerCount: players.length,
    lobbyPlayers: players.slice(-80).map((p) => ({ playerId: p.id, name: p.name, avatar: p.avatar })),
  })
}

export async function setAvatar(r: Room, userId: number, avatar: string) {
  if (!(LIVE_AVATARS as readonly string[]).includes(avatar)) throw new LiveError("bad_avatar", "Unknown avatar.")
  const p = r.players.get(userId)
  if (!p || r.status !== "lobby") return
  p.avatar = avatar
  await pool.query(`UPDATE live_players SET avatar = $1 WHERE id = $2`, [avatar, p.id])
  broadcastLobby(r)
}

export async function submitAnswer(r: Room, userId: number, questionIndex: number, choice: number) {
  const now = Date.now()
  const p = r.players.get(userId)
  if (!p || p.removed) throw new LiveError("not_player", "You are not playing in this quiz.", 403)
  if (r.status !== "live" || r.phase !== "question") throw new LiveError("closed", "Answers are closed for this question.", 409)
  if (questionIndex !== r.questionIndex) throw new LiveError("stale", "This question is already over.", 409)
  const q = r.questions[questionIndex]
  if (!q) throw new LiveError("closed", "Answers are closed.", 409)
  if (!Number.isInteger(choice) || choice < 0 || choice >= q.options.length) throw new LiveError("bad_choice", "Invalid answer.")
  if (!r.answerOpenAt || !r.phaseEndsAt) throw new LiveError("closed", "Answers are closed.", 409)
  if (r.meta.readSeconds > 0 && now < r.answerOpenAt - 300) throw new LiveError("early", "Read the question first.", 409)
  if (now > r.phaseEndsAt + ANSWER_GRACE_MS) throw new LiveError("late", "Time is up for this question.", 409)

  const qa = r.answers.get(questionIndex) ?? new Map<number, AnswerRec>()
  r.answers.set(questionIndex, qa)
  if (qa.has(userId)) throw new LiveError("locked", "Your answer is already locked.", 409)

  const totalMs = r.meta.questionSeconds * 1000
  const answerMs = Math.min(totalMs, Math.max(0, now - r.answerOpenAt))
  const isCorrect = gradeLiveChoice(q, choice)
  const doublePts = r.doubleFinal && r.questions.length > 1 && questionIndex === r.questions.length - 1
  let points = computeBasePoints(isCorrect, answerMs, totalMs) * (doublePts ? 2 : 1)
  const newStreak = isCorrect ? p.streak + 1 : 0
  if (isCorrect && r.streakBonus && newStreak >= 3) points += 100

  // Reserve synchronously so a double tap / retry cannot be counted twice
  const rec: AnswerRec = { choice, isCorrect, ms: answerMs, points }
  qa.set(userId, rec)

  try {
    const res = await pool.query(
      `WITH ins AS (
         INSERT INTO live_answers (session_id, user_id, question_id, question_index, choice, is_correct, answer_ms, points)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (session_id, user_id, question_index) DO NOTHING
         RETURNING points, is_correct, answer_ms
       )
       UPDATE live_players lp
          SET score = lp.score + ins.points,
              correct_count = lp.correct_count + (CASE WHEN ins.is_correct THEN 1 ELSE 0 END),
              total_answer_ms = lp.total_answer_ms + ins.answer_ms
         FROM ins
        WHERE lp.id = $9
        RETURNING lp.score`,
      [r.id, userId, q.id, questionIndex, choice, isCorrect, answerMs, points, p.id]
    )
    if (res.rowCount === 0) {
      // Already stored (e.g. after restart) - keep memory consistent, no double count
      return { locked: true }
    }
  } catch (e) {
    qa.delete(userId)
    console.error("[live] answer save failed", e)
    throw new LiveError("save_failed", "Could not save your answer. Please tap again.", 503)
  }

  p.score += points
  p.answered++
  p.totalMs += answerMs
  p.lastPoints = points
  if (isCorrect) {
    p.correct++
    p.streak = newStreak
    p.bestStreak = Math.max(p.bestStreak, newStreak)
  } else p.streak = 0

  const answered = answeredCount(r)
  const flushAnswered = () => {
    r.answeredTimer = null
    if (r.phase !== "question" || r.questionIndex !== questionIndex) return
    const lockedPlayers = lockedPlayersList(r)
    const count = answeredCount(r)
    for (const s of r.subs) {
      try {
        s.send("answered", {
          questionIndex,
          answeredCount: count,
          lockedPlayers: s.role === "spectator" ? [] : lockedPlayers,
          now: Date.now(),
        })
      } catch {}
    }
  }
  // For small rooms broadcast immediately; for larger rooms coalesce bursts every 250ms
  if (r.subs.size <= 30) {
    if (r.answeredTimer) {
      clearTimeout(r.answeredTimer)
      r.answeredTimer = null
    }
    flushAnswered()
  } else if (!r.answeredTimer) {
    r.answeredTimer = setTimeout(flushAnswered, 250)
  }

  // Reveal early only when ALL non-removed players in the room have answered
  // (never use transient socket count so a 2-second 4G blip never locks a student out)
  const totalActive = activePlayers(r).length
  if (totalActive > 0 && answered >= totalActive && r.phase === "question" && r.questionIndex === questionIndex) {
    setTimer(r, 900, () => {
      if (r.phase === "question" && r.questionIndex === questionIndex) advance(r)
    })
  }
  return { locked: true }
}

export function addReaction(r: Room, userId: number, emoji: string) {
  if (!(LIVE_REACTIONS as readonly string[]).includes(emoji)) throw new LiveError("bad_emoji", "Unknown reaction.")
  // Floating emoji reactions are strictly for the end of the quiz (podium / ended)
  if (r.phase !== "podium" && r.status !== "ended") {
    throw new LiveError("not_ended", "Reactions open at the end of the quiz.", 409)
  }
  const p = r.players.get(userId)
  if (!p || p.removed) throw new LiveError("not_player", "Only players can react.", 403)
  const last = r.reactionLast.get(userId) ?? 0
  const now = Date.now()
  if (now - last < 1200) return { ok: false }
  r.reactionLast.set(userId, now)
  if (r.reactionBuffer.length < 30) r.reactionBuffer.push(emoji)
  if (!r.reactionTimer) {
    r.reactionTimer = setTimeout(() => {
      r.reactionTimer = null
      const emojis = r.reactionBuffer.splice(0)
      if (emojis.length) broadcast(r, "reactions", { emojis })
    }, 400)
  }
  return { ok: true }
}

export async function collectGift(r: Room, userId: number) {
  const p = r.players.get(userId)
  if (!p || p.removed) throw new LiveError("not_player", "Only players can collect a gift.", 403)
  if (r.status !== "ended" && r.phase !== "podium") throw new LiveError("too_early", "Gifts open at the end of the quiz.", 409)
  if (r.meta.giftType === "none") throw new LiveError("no_gift", "No gift for this quiz.", 404)
  if (p.answered === 0) throw new LiveError("no_answers", "Answer at least one question to collect the gift.", 403)
  if (!isGiftEligible(r, p)) {
    const req = r.meta.giftScope === "winner" ? "the 1st place winner" : "the Top 3 players"
    throw new LiveError("not_eligible", `This gift is awarded to ${req}.`, 403)
  }
  if (!p.giftCollected) {
    await pool.query(`UPDATE live_players SET gift_collected_at = NOW() WHERE id = $1 AND gift_collected_at IS NULL`, [p.id])
    p.giftCollected = true
  }
  return {
    giftType: r.meta.giftType,
    title: r.giftPayload?.title ?? "Live Quiz Gift",
    message: r.giftPayload?.message ?? "",
    rank: p.rank,
    score: p.score,
    name: p.name,
    sessionTitle: r.meta.title,
    topic: r.meta.topicLabel,
  }
}

// ---------------------------------------------------------------- host actions

export type HostAction = "open_lobby" | "start" | "pause" | "resume" | "extend" | "reveal_now" | "next" | "end" | "cancel" | "remove_player"

export async function hostAction(r: Room, action: HostAction, payload: { playerId?: number } = {}) {
  const now = Date.now()
  switch (action) {
    case "open_lobby":
      if (r.status !== "scheduled") throw new LiveError("bad_state", "The lobby is already open.")
      await openLobby(r)
      return
    case "start":
      await startSession(r)
      return
    case "pause": {
      if (r.status !== "live" || !["question", "reveal", "leaderboard"].includes(r.phase)) {
        throw new LiveError("bad_state", "Nothing to pause right now.")
      }
      if (r.timer) clearTimeout(r.timer)
      r.timer = null
      r.pausedFrom = r.phase
      r.pausedRemainingMs = r.phaseEndsAt ? Math.max(1000, r.phaseEndsAt - now) : null
      r.pausedOpenRemainingMs = r.answerOpenAt ? Math.max(0, r.answerOpenAt - now) : null
      r.phase = "paused"
      await persist(r)
      broadcastSnapshot(r)
      return
    }
    case "resume": {
      if (r.phase !== "paused" || !r.pausedFrom) throw new LiveError("bad_state", "The quiz is not paused.")
      r.phase = r.pausedFrom
      r.pausedFrom = null
      const remaining = r.pausedRemainingMs
      r.pausedRemainingMs = null
      if (r.phase === "question" && remaining != null) {
        r.phaseEndsAt = now + remaining
        // keep answer timing fair: the open time moves with the pause
        const totalMs = r.meta.questionSeconds * 1000
        r.answerOpenAt = Math.max(now + (r.pausedOpenRemainingMs ?? 0), r.phaseEndsAt - totalMs)
        setTimer(r, remaining + ANSWER_GRACE_MS, () => advance(r))
      } else if (remaining != null) {
        r.phaseEndsAt = now + remaining
        setTimer(r, remaining, () => advance(r))
      } else {
        r.phaseEndsAt = null
        if (r.phase === "leaderboard" && r.meta.pacing === "host" && !hostConnected(r)) armHostFallback(r)
      }
      r.pausedOpenRemainingMs = null
      await persist(r)
      broadcastSnapshot(r)
      return
    }
    case "extend": {
      if (r.status !== "live" || !r.phaseEndsAt || !["question", "leaderboard"].includes(r.phase)) {
        throw new LiveError("bad_state", "Cannot add time now.")
      }
      r.phaseEndsAt += 10_000
      const extra = r.phase === "question" ? ANSWER_GRACE_MS : 0
      setTimer(r, r.phaseEndsAt + extra - now, () => advance(r))
      await persist(r)
      broadcastSnapshot(r)
      return
    }
    case "reveal_now":
      if (r.status !== "live" || r.phase !== "question") throw new LiveError("bad_state", "No open question.")
      advance(r)
      return
    case "next":
      if (r.status !== "live" || !["reveal", "leaderboard", "countdown"].includes(r.phase)) {
        throw new LiveError("bad_state", "Cannot move on right now.")
      }
      advance(r)
      return
    case "end":
      if (r.status !== "live") throw new LiveError("bad_state", "The quiz is not running.")
      if (r.timer) clearTimeout(r.timer)
      r.timer = null
      await toPodium(r)
      return
    case "cancel":
      if (r.status === "ended" || r.status === "cancelled") throw new LiveError("bad_state", "Already finished.")
      clearTimers(r)
      r.status = "cancelled"
      r.phase = "ended"
      r.phaseEndsAt = null
      await persist(r, { ended_at: new Date() })
      broadcastSnapshot(r)
      scheduleEvict(r)
      return
    case "remove_player": {
      const target = Array.from(r.players.values()).find((p) => p.id === payload.playerId)
      if (!target) throw new LiveError("not_found", "Player not found.", 404)
      target.removed = true
      await pool.query(`UPDATE live_players SET removed = TRUE WHERE id = $1`, [target.id])
      for (const s of Array.from(r.subs)) {
        if (s.userId === target.userId && s.role === "player") {
          try {
            s.send("removed", { now })
          } catch {}
        }
      }
      if (r.status === "lobby" || r.status === "scheduled") broadcastLobby(r)
      else broadcastSnapshot(r)
      return
    }
    default:
      throw new LiveError("bad_action", "Unknown action.")
  }
}

/** Host-only extra data: per-question accuracy for the results page. */
export function hostStats(r: Room) {
  return r.questions.map((q, i) => {
    const qa = r.answers.get(i)
    let answered = 0
    let correct = 0
    if (qa) {
      for (const [uid, a] of qa) {
        const p = r.players.get(uid)
        if (!p || p.removed) continue
        answered++
        if (a.isCorrect) correct++
      }
    }
    return { index: i, questionId: q.id, text: q.text, answered, correct }
  })
}

export function roomPlayers(r: Room) {
  return sortPlayers(Array.from(r.players.values())).map((p) => ({
    playerId: p.id,
    userId: p.userId,
    name: p.name,
    avatar: p.avatar,
    score: p.score,
    correct: p.correct,
    answered: p.answered,
    rank: p.removed ? null : p.rank,
    removed: p.removed,
  }))
}

export function liveRoomsSummary() {
  return Array.from(hub().rooms.values()).map((r) => ({
    id: r.id,
    status: r.status,
    phase: r.phase,
    players: activePlayers(r).length,
    connected: connectedPlayerCount(r),
  }))
}

export function hasRunningSession(): boolean {
  for (const r of hub().rooms.values()) if (r.status === "live" || r.status === "lobby") return true
  return false
}

export function getRoomQuestions(r: Room) {
  return r.questions
}

export function getRoomAnswersFor(r: Room, userId: number) {
  return r.questions.map((_, i) => r.answers.get(i)?.get(userId) ?? null)
}

export function playerFor(r: Room, userId: number) {
  return r.players.get(userId) ?? null
}

export type { Room }
