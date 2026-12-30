"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "framer-motion"
import type { LiveLeaderRow, LiveSnapshot } from "@/lib/live/shared"
import { useCountdown } from "@/lib/live/use-live-session"
import { useGameSounds } from "@/hooks/use-game-sounds"
import {
  AnswerTiles,
  CountdownSplash,
  LiveLeaderboard,
  LobbyChips,
  LockedAvatarsDock,
  Podium,
  RevealChart,
  TimerRing,
  springSoft,
} from "@/components/live/LiveVisuals"
import { DodoMascot } from "@/components/dodo-mascot"
import { GameConfetti } from "@/components/game-confetti"
import { formatMauritiusDateTime } from "@/lib/live/shared"

/** Return "my" leaderboard row directly from the server snapshot so players outside Top 10 still have accurate stats. */
export function findMeRow(snap: LiveSnapshot): LiveLeaderRow | null {
  if (!snap.me) return null
  const inTop = snap.leaderboard.find((r) => r.playerId === snap.me!.playerId)
  if (inTop) return inTop
  if (snap.me.row) return snap.me.row
  const r = snap.ranks.find((x) => x[0] === snap.me!.playerId)
  if (!r) return null
  return {
    playerId: r[0],
    rank: r[1],
    score: r[2],
    lastPoints: r[3],
    name: snap.me.name,
    avatar: snap.me.avatar,
    prevRank: null,
    correct: 0,
    answered: 0,
    avgMs: null,
    bestStreak: 0,
    streak: 0,
  }
}

function QuestionCard({ snap, big }: { snap: LiveSnapshot; big?: boolean }) {
  const q = snap.question!
  const [zoom, setZoom] = useState(false)
  return (
    <motion.div
      layoutId="live-question-card"
      transition={springSoft}
      className="rounded-3xl bg-white p-4 sm:p-6 shadow-[0_10px_30px_-12px_rgba(76,29,149,0.25)]"
    >
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-violet-100 px-3 py-1 text-xs font-black text-violet-700">
          Question {q.index + 1} of {q.total}
        </span>
        {q.type === "truefalse" && (
          <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-black text-teal-700">True or False</span>
        )}
        {q.doublePoints && (
          <motion.span
            initial={{ scale: 0.6, rotate: -8 }}
            animate={{ scale: [1, 1.12, 1], rotate: 0 }}
            transition={{ duration: 1.2, repeat: Infinity }}
            className="rounded-full bg-amber-400 px-3 py-1 text-xs font-black text-white"
          >
            ⭐ Double points
          </motion.span>
        )}
      </div>
      <motion.h2 layout="position" className={`font-display font-extrabold leading-tight text-slate-900 ${big ? "text-3xl sm:text-5xl" : "text-xl sm:text-3xl"}`}>
        {q.text}
      </motion.h2>
      {q.instruction && <p className="mt-1 text-sm font-semibold text-slate-500">{q.instruction}</p>}
      {q.imageUrl && (
        <button type="button" onClick={() => setZoom(true)} className="mt-3 block w-full">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={q.imageUrl} alt="Question picture" className={`mx-auto rounded-2xl object-contain ${big ? "max-h-72" : "max-h-48 sm:max-h-60"}`} />
          <span className="mt-1 block text-center text-[11px] font-bold text-slate-400">Tap to zoom</span>
        </button>
      )}
      <AnimatePresence>
        {zoom && q.imageUrl && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setZoom(false)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <motion.img initial={{ scale: 0.8 }} animate={{ scale: 1 }} src={q.imageUrl} alt="Question picture zoomed" className="max-h-full max-w-full rounded-xl bg-white" />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

export function LiveStage({
  snap,
  serverNow,
  big,
  onAnswer,
}: {
  snap: LiveSnapshot
  serverNow: () => number
  big?: boolean
  onAnswer?: (questionIndex: number, choice: number) => Promise<{ ok: boolean; error?: string }>
}) {
  const reduce = useReducedMotion()
  const { playCountdown, playClick, playCorrect, playTimeUp, playLevelComplete } = useGameSounds()
  const isPlayer = snap.role === "player" && !!snap.me && !snap.me.removed
  const q = snap.question
  const [selected, setSelected] = useState<number | null>(null)
  const [localLocked, setLocalLocked] = useState<number | null>(null)
  const [locking, setLocking] = useState(false)
  const [answerError, setAnswerError] = useState<string | null>(null)
  const autoSent = useRef(false)

  const qIndex = snap.questionIndex
  useEffect(() => {
    setSelected(null)
    setLocalLocked(null)
    setAnswerError(null)
    setLocking(false)
    autoSent.current = false
  }, [qIndex])

  const locked = snap.me?.lockedChoice ?? localLocked
  const ends = snap.phase === "question" ? snap.phaseEndsAt : snap.phase === "countdown" || snap.phase === "leaderboard" || snap.phase === "podium" ? snap.phaseEndsAt : null
  const { msLeft, secLeft } = useCountdown(ends, serverNow, 100)
  const openIn = snap.answerOpenAt ? Math.max(0, snap.answerOpenAt - serverNow()) : 0
  const answersOpen = snap.phase === "question" && openIn <= 0 && msLeft > 0
  const totalMs = snap.meta.questionSeconds * 1000

  // Tick sound in the last 5 seconds of a question
  const lastTick = useRef<number>(-1)
  useEffect(() => {
    if (snap.phase === "question" && secLeft > 0 && secLeft <= 5 && secLeft !== lastTick.current) {
      lastTick.current = secLeft
      playCountdown()
    }
  }, [secLeft, snap.phase, playCountdown])

  // Reveal / podium sounds (no "wrong" buzzer - neutral for children)
  const revealKey = snap.phase === "reveal" ? `r${qIndex}` : snap.phase === "podium" ? "podium" : ""
  useEffect(() => {
    if (!revealKey) return
    if (revealKey === "podium") playLevelComplete()
    else if (isPlayer && locked != null && snap.reveal && snap.reveal.correctIndex != null && locked === snap.reveal.correctIndex) playCorrect()
    else playTimeUp()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealKey])

  const lock = async (choice: number) => {
    if (!onAnswer || locking || locked != null) return
    setLocking(true)
    setAnswerError(null)
    playClick()
    const res = await onAnswer(qIndex, choice)
    setLocking(false)
    if (res.ok) setLocalLocked(choice)
    else setAnswerError(res.error || "Could not lock your answer")
  }

  // Auto-lock a selected (but not locked) answer at time-out (includes msLeft === 0 so laggy ticks never drop it; server grants 750ms grace)
  useEffect(() => {
    if (snap.phase !== "question" || selected == null || locked != null || autoSent.current || openIn > 0) return
    if (msLeft <= 500) {
      autoSent.current = true
      void lock(selected)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [msLeft, selected, locked, snap.phase, openIn])

  const meRow = useMemo(() => findMeRow(snap), [snap])

  // Late joiners / spectators: strictly show only the live leaderboard during active play
  if (snap.role === "spectator" && snap.status === "live") {
    return (
      <div className="space-y-4">
        <div className="rounded-3xl border-2 border-amber-200 bg-amber-50/90 p-4 text-center shadow-sm">
          <p className="font-display text-xl font-extrabold text-amber-900">You cannot join this session</p>
          <p className="mt-1 text-sm font-semibold text-amber-800">
            This live quiz has already started. You can watch the live leaderboard below.
          </p>
          <div className="mt-2 inline-flex items-center gap-2 rounded-full bg-white/90 px-3 py-1 text-xs font-black text-slate-600 shadow-xs">
            <span className="inline-flex h-2 w-2 animate-pulse rounded-full bg-rose-500" />
            {snap.questionIndex >= 0
              ? `Question ${snap.questionIndex + 1} of ${snap.meta.totalQuestions} in progress`
              : "Starting now…"}
            <span>·</span>
            <span>{snap.playerCount} players</span>
          </div>
        </div>
        <div className="rounded-3xl bg-white/90 p-4 sm:p-5 shadow-sm">
          <h2 className="mb-3 font-display text-2xl font-extrabold text-slate-900">Live Leaderboard</h2>
          {snap.leaderboard.length > 0 ? (
            <LiveLeaderboard rows={snap.leaderboard} maxRows={10} />
          ) : (
            <p className="py-8 text-center text-sm font-bold text-slate-400">
              Scores will appear here after the first question…
            </p>
          )}
        </div>
      </div>
    )
  }

  // ------------------------------------------------------------------ render by phase
  const key =
    snap.phase === "question" || snap.phase === "reveal"
      ? `q-${qIndex}`
      : snap.phase === "paused"
        ? `paused-${snap.pausedFrom}-${qIndex}`
        : `${snap.phase}-${qIndex}`

  return (
    <LayoutGroup>
      <AnimatePresence mode="wait">
        <motion.div
          key={snap.phase === "reveal" || snap.phase === "question" ? `qr-${qIndex}` : key}
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, y: -18 }}
          transition={{ duration: 0.28 }}
          className="w-full"
        >
          {(snap.status === "scheduled" || snap.status === "lobby") && <LobbyStage snap={snap} serverNow={serverNow} big={big} />}

          {snap.phase === "countdown" && <CountdownSplash secLeft={secLeft} />}

          {snap.phase === "paused" && (
            <div className="flex h-[50vh] flex-col items-center justify-center gap-4 text-center">
              <motion.div animate={{ scale: [1, 1.08, 1] }} transition={{ duration: 1.6, repeat: Infinity }} className="text-6xl">
                ⏸️
              </motion.div>
              <p className="font-display text-3xl font-extrabold text-slate-800">Paused by the host</p>
              <p className="font-semibold text-slate-500">Stay on this page - the quiz will continue shortly.</p>
            </div>
          )}

          {(snap.phase === "question" || snap.phase === "reveal") && q && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm font-extrabold text-slate-500">
                  <span className="inline-flex h-2.5 w-2.5 animate-pulse rounded-full bg-rose-500" /> LIVE
                  <span className="text-slate-300">|</span>
                  <motion.span key={snap.answeredCount} initial={{ scale: 1.3, color: "#7C3AED" }} animate={{ scale: 1, color: "#64748b" }}>
                    {snap.phase === "reveal" ? snap.reveal?.answered ?? snap.answeredCount : snap.answeredCount} / {snap.playerCount} answered
                  </motion.span>
                </div>
                {snap.phase === "question" && <TimerRing msLeft={openIn > 0 ? totalMs : msLeft} totalMs={totalMs} size={big ? 96 : 64} />}
              </div>

              <QuestionCard snap={snap} big={big} />

              {snap.phase === "question" && (
                <>
                  <AnimatePresence>
                    {openIn > 0 && (
                      <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="overflow-hidden rounded-full bg-violet-100"
                      >
                        <motion.div
                          className="h-2 bg-violet-500"
                          initial={{ width: "0%" }}
                          animate={{ width: "100%" }}
                          transition={{ duration: Math.max(0.2, openIn / 1000), ease: "linear" }}
                        />
                        <p className="py-1 text-center text-xs font-black text-violet-700">Read the question…</p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                  <AnswerTiles
                    options={q.options}
                    isTrueFalse={q.type === "truefalse"}
                    disabled={!answersOpen || locked != null || locking || !isPlayer}
                    readOnly={!isPlayer}
                    selected={selected}
                    locked={locked}
                    onSelect={(i) => {
                      if (locked != null) return
                      setSelected(i)
                      playClick()
                    }}
                  />
                  {isPlayer && (
                    <div className="flex min-h-[64px] flex-col items-center justify-center gap-2">
                      <AnimatePresence mode="wait">
                        {locked != null ? (
                          <motion.div
                            key="locked"
                            layoutId="lock-badge"
                            initial={{ opacity: 0, scale: 0.8 }}
                            animate={{ opacity: 1, scale: 1 }}
                            className="rounded-full bg-slate-900 px-5 py-2.5 text-sm font-black text-white shadow-lg"
                          >
                            🔒 Answer locked - waiting for countdown ({secLeft}s)…
                          </motion.div>
                        ) : selected != null ? (
                          <motion.button
                            key="lockbtn"
                            layoutId="lock-badge"
                            type="button"
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            whileTap={{ scale: 0.95 }}
                            disabled={locking || !answersOpen}
                            onClick={() => lock(selected)}
                            className="rounded-full bg-violet-600 px-8 py-3 text-base font-black text-white shadow-[0_6px_0_#4c1d95] disabled:opacity-60"
                          >
                            {locking ? "Locking…" : "Lock my answer"}
                          </motion.button>
                        ) : (
                          <motion.p key="hint" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-sm font-bold text-slate-400">
                            {answersOpen ? "Tap an answer, then lock it in" : ""}
                          </motion.p>
                        )}
                      </AnimatePresence>
                      {answerError && <p className="text-xs font-bold text-rose-600">{answerError}</p>}
                      {locked != null && (
                        <LockedAvatarsDock
                          players={snap.lockedPlayers}
                          highlightId={snap.me?.playerId}
                        />
                      )}
                    </div>
                  )}
                  {snap.role === "host" && snap.lockedPlayers.length > 0 && (
                    <LockedAvatarsDock players={snap.lockedPlayers} big={big} />
                  )}
                  {!isPlayer && snap.role === "spectator" && (
                    <p className="text-center text-sm font-bold text-slate-400">You are watching this quiz.</p>
                  )}
                </>
              )}

              {snap.phase === "reveal" && snap.reveal && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4 rounded-3xl bg-white p-4 shadow-sm">
                  <RevealChart
                    options={q.options}
                    counts={snap.reveal.counts}
                    correctIndex={snap.reveal.correctIndex}
                    isTrueFalse={q.type === "truefalse"}
                    myChoice={isPlayer ? locked : null}
                    big={big}
                  />
                  {isPlayer && (
                    <MyResultBanner
                      locked={locked}
                      correctIndex={snap.reveal.correctIndex}
                      correctText={snap.reveal.correctIndex != null ? q.options[snap.reveal.correctIndex] : null}
                    />
                  )}
                  {!isPlayer && (
                    <p className="text-center text-lg font-black text-emerald-700">
                      {snap.reveal.correctIndex != null
                        ? `Correct answer: ${q.options[snap.reveal.correctIndex]}`
                        : "Answers are hidden during live play (shown in the review at the end)."}
                    </p>
                  )}
                </motion.div>
              )}
            </div>
          )}

          {snap.phase === "leaderboard" && (
            <div className="space-y-4">
              <div className="flex items-end justify-between">
                <h2 className={`font-display font-extrabold text-slate-900 ${big ? "text-4xl" : "text-2xl"}`}>Leaderboard</h2>
                <p className="text-sm font-bold text-slate-500">
                  {snap.phaseEndsAt
                    ? snap.questionIndex + 1 >= snap.meta.totalQuestions
                      ? `Final results in ${secLeft}s`
                      : `Next question in ${secLeft}s`
                    : "Waiting for the host…"}
                </p>
              </div>
              <p className="text-xs font-bold text-slate-400">
                After question {snap.questionIndex + 1} of {snap.meta.totalQuestions}
              </p>
              <LiveLeaderboard rows={snap.leaderboard} meRow={isPlayer ? meRow : null} big={big} maxRows={big ? 8 : 5} />
            </div>
          )}

          {(snap.phase === "podium" || snap.phase === "ended") && snap.status !== "cancelled" && (
            <div className="space-y-4">
              <GameConfetti trigger={snap.phase === "podium"} type="levelComplete" duration={5000} />
              <h2 className={`text-center font-display font-extrabold text-slate-900 ${big ? "text-5xl" : "text-3xl"}`}>🏆 Final podium</h2>
              <Podium rows={snap.leaderboard} big={big} />
            </div>
          )}

          {snap.status === "cancelled" && (
            <div className="flex h-[40vh] flex-col items-center justify-center text-center">
              <p className="text-5xl">📅</p>
              <p className="mt-2 font-display text-2xl font-extrabold text-slate-800">This live quiz was cancelled</p>
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </LayoutGroup>
  )
}

function MyResultBanner({ locked, correctIndex, correctText }: { locked: number | null; correctIndex: number | null; correctText: string | null }) {
  if (correctIndex == null || correctText == null) {
    return (
      <div className="rounded-2xl bg-violet-50 p-3 text-center">
        <p className="font-black text-violet-900">
          {locked == null ? "⏱️ Time is up" : "🔒 Answer recorded"}
        </p>
        <p className="text-sm font-semibold text-violet-700">
          Correct answers will be shown in your review at the end of the quiz.
        </p>
      </div>
    )
  }
  if (locked == null) {
    return (
      <div className="rounded-2xl bg-slate-50 p-3 text-center">
        <p className="font-black text-slate-700">⏱️ Time is up</p>
        <p className="text-sm font-semibold text-slate-500">The correct answer is: {correctText}</p>
      </div>
    )
  }
  if (locked === correctIndex) {
    return (
      <motion.div
        initial={{ scale: 0.85, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 380, damping: 18 }}
        className="rounded-2xl bg-emerald-50 p-3 text-center"
      >
        <p className="text-lg font-black text-emerald-700">✅ Correct! Well done</p>
        <p className="text-sm font-semibold text-emerald-600">Your points appear on the leaderboard.</p>
      </motion.div>
    )
  }
  return (
    <div className="rounded-2xl bg-slate-50 p-3 text-center">
      <p className="font-black text-slate-700">Your answer is not correct.</p>
      <p className="text-sm font-semibold text-slate-500">The correct answer is: {correctText}</p>
    </div>
  )
}

function LobbyStage({ snap, serverNow, big }: { snap: LiveSnapshot; serverNow: () => number; big?: boolean }) {
  const target = snap.status === "scheduled" ? Date.parse(snap.meta.lobbyOpensAt) : Date.parse(snap.meta.scheduledAt)
  const { msLeft } = useCountdown(target, serverNow, 500)
  const mins = Math.floor(msLeft / 60000)
  const secs = Math.floor((msLeft % 60000) / 1000)
  const hostPaced = snap.meta.pacing === "host"
  return (
    <div className="flex flex-col items-center gap-5 py-4 text-center">
      <DodoMascot mood="idle" size={big ? "lg" : "md"} />
      <div>
        <p className="text-xs font-black uppercase tracking-[0.2em] text-violet-600">{snap.meta.format} · {snap.meta.topicLabel}</p>
        <h1 className={`mt-1 font-display font-extrabold text-slate-900 ${big ? "text-5xl" : "text-3xl"}`}>{snap.meta.title}</h1>
        <p className="mt-1 text-sm font-semibold text-slate-500">
          {snap.meta.totalQuestions} questions · {snap.meta.questionSeconds}s each · starts {formatMauritiusDateTime(snap.meta.scheduledAt)}
        </p>
      </div>
      <div className="rounded-3xl bg-white px-6 py-4 shadow-sm">
        {snap.status === "scheduled" ? (
          <>
            <p className="text-xs font-black uppercase tracking-wide text-slate-400">Waiting room opens in</p>
            <p className="font-display text-4xl font-black tabular-nums text-slate-900">
              {mins}:{String(secs).padStart(2, "0")}
            </p>
          </>
        ) : msLeft > 0 ? (
          <>
            <p className="text-xs font-black uppercase tracking-wide text-slate-400">{hostPaced ? "Planned start in" : "Starts in"}</p>
            <p className="font-display text-4xl font-black tabular-nums text-slate-900">
              {mins}:{String(secs).padStart(2, "0")}
            </p>
          </>
        ) : (
          <motion.p animate={{ opacity: [0.5, 1, 0.5] }} transition={{ duration: 1.6, repeat: Infinity }} className="text-lg font-black text-violet-700">
            {hostPaced || snap.playerCount === 0 ? "Waiting for the host to start…" : "Starting now…"}
          </motion.p>
        )}
      </div>
      <div className="flex items-center gap-2 text-sm font-black text-slate-600">
        <span className="inline-flex h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-500" />
        <motion.span key={snap.playerCount} initial={{ scale: 1.3 }} animate={{ scale: 1 }}>
          {snap.playerCount} / {snap.meta.maxPlayers}
        </motion.span>
        players in the waiting room
      </div>
      <LobbyChips players={snap.lobbyPlayers} highlightId={snap.me?.playerId} />
    </div>
  )
}
