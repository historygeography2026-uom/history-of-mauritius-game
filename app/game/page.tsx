"use client"

import { useState, useEffect, useCallback, useMemo, memo, useRef } from "react"
import { useSearchParams, useRouter } from "next/navigation" // Added useRouter
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Trophy, Star, ArrowLeft, Clock, Zap, LogOut } from "lucide-react"
import dynamic from "next/dynamic"
import { useQuestions } from "@/hooks/use-questions"
import { GAME_CONFIG, getRequiredCorrectToPass, hasPassedLevel } from "@/lib/game-config"
import { DodoMascot, getRandomMessage } from "@/components/dodo-mascot"
import { SoundToggle } from "@/components/sound-toggle"
import { useGameSounds, stopAllSounds } from "@/hooks/use-game-sounds"
const clearAllToastsTimeouts = () => {}
import { DodoTimer } from "@/components/dodo-timer"
import { useAchievements } from "@/hooks/use-achievements"
import { saveProgress, getProgressStorageKey } from "@/components/progress-map"
import { useSession } from "next-auth/react"
import { getGuestToken } from "@/lib/guest-identity"
import PracticeLoginGate from "@/components/practice/PracticeLoginGate"
import { QuizAnswerReview } from "@/components/quiz/QuizAnswerReview"
import { buildGameReviewItems, type GameAnsweredRecord } from "@/lib/game-review"

// Dynamically import heavy game components — only the active type loads
const MultipleChoiceGame = dynamic(() => import("@/components/multiple-choice-game"), { ssr: false })
const MatchingGame = dynamic(() => import("@/components/matching-game"), { ssr: false })
const FillInBlanksGame = dynamic(() => import("@/components/fill-in-blanks-game"), { ssr: false })
const ReorderGame = dynamic(() => import("@/components/reorder-game"), { ssr: false })
const TrueFalseGame = dynamic(() => import("@/components/true-false-game"), { ssr: false })
const GameConfetti = dynamic(() => import("@/components/game-confetti").then(m => ({ default: m.GameConfetti })), { ssr: false })

// Declare subjectNames variable
const subjectNames = {
  history: "History",
  geography: "Geography",
  combined: "Combined",
}

// Questions now come from the database via /api/questions

const GamePage = () => {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { data: session, status: sessionStatus } = useSession()
  
  // PERF FIX: Track if component is mounted to prevent state updates after unmount
  const isMountedRef = useRef(true)
  const isUnmountingRef = useRef(false) // Flag to prevent any operations during unmount
  
  const [mixedQuestions, setMixedQuestions] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0)
  const [totalStars, setTotalStars] = useState(0)
  const [allCompleted, setAllCompleted] = useState(false)
  const [answeredQuestions, setAnsweredQuestions] = useState<any>({})
  const [levelTimeLeft, setLevelTimeLeft] = useState(0) // Level-wide timer
  const [levelInitialTime, setLevelInitialTime] = useState(0) // Total time for level
  const [timerPaused, setTimerPaused] = useState(false) // Pause timer when showing results
  // PERF FIX: Refs for timer values so handleQuestionComplete doesn't recreate every second
  const levelTimeLeftRef = useRef(0)
  const levelInitialTimeRef = useRef(0)
  const timerPausedRef = useRef(false) // Ref for timer pause state to avoid closure issues
  const isAdvancingRef = useRef(false) // Guard against rapid-click Continue skipping questions
  const [showTimeoutScreen, setShowTimeoutScreen] = useState(false) // Added state for timeout screen
  const [levelTimedOut, setLevelTimedOut] = useState(false) // Track if level timed out
  const [showExitConfirm, setShowExitConfirm] = useState(false) // Show exit confirmation dialog
  const [error, setError] = useState<string | null>(null)
  const [showLevelCompleteConfetti, setShowLevelCompleteConfetti] = useState(false)
  const [levelUnlocked, setLevelUnlocked] = useState(true) // Track if level is unlocked
  const [unlockError, setUnlockError] = useState<string | null>(null) // Error msg if level locked
  const [requiredLevel, setRequiredLevel] = useState<number | null>(null) // Highest unlocked level to complete next
  const [subjectProgress, setSubjectProgress] = useState<Record<number, { stars: number; completed: boolean }>>({})
  const [levelPassed, setLevelPassed] = useState(false)
  const { playLevelComplete, playStar, setMuted } = useGameSounds()
  const { recordQuestionAnswered, recordLevelCompleted, recordGameStarted } = useAchievements()

  const subject = (searchParams.get("subject") || "history") as string
  const level = searchParams.get("level") || "1"
  const { questions, isLoading: qLoading, error: qError } = useQuestions(subject, level)

  // PERF FIX: Track all pending timeouts/intervals to clear on unmount
  const pendingTimeoutsRef = useRef<number[]>([])
  const pendingIntervalsRef = useRef<number[]>([])
  const timerIntervalRef = useRef<number | null>(null) // Store main timer for direct access
  const abortControllerRef = useRef<AbortController | null>(null) // For canceling fetch requests

  // PERF FIX: Listen for browser back button and immediate cleanup
  useEffect(() => {
    // CRITICAL: Handle browser back button / page unload
    const handleBeforeUnload = () => {
      isUnmountingRef.current = true
      isMountedRef.current = false
      
      // IMMEDIATELY stop timer
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current)
        timerIntervalRef.current = null
      }
      
      // IMMEDIATELY abort requests
      if (abortControllerRef.current) {
        abortControllerRef.current.abort()
      }
      
      // IMMEDIATELY cancel speech
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel()
      }
      // IMMEDIATELY stop any playing audio
      try {
        stopAllSounds()
      } catch (e) {
        // ignore
      }
      // IMMEDIATELY clear toast timers
      try {
        clearAllToastsTimeouts()
      } catch (e) {
        // ignore
      }
    }
    
    window.addEventListener("beforeunload", handleBeforeUnload)
    return () => window.removeEventListener("beforeunload", handleBeforeUnload)
  }, [])

  // PERF FIX: Cleanup effect to prevent memory leaks from rapid navigation
  useEffect(() => {
    return () => {
      isUnmountingRef.current = true // Set unmounting flag FIRST to block all async ops
      isMountedRef.current = false // Mark component as unmounted
      
      // CRITICAL: Cancel all network requests
      if (abortControllerRef.current) {
        abortControllerRef.current.abort()
      }
      
      // CRITICAL: Stop all speech
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel()
      }
      // CRITICAL: Stop all audio immediately
      try {
        stopAllSounds()
      } catch (e) {
        // ignore
      }
      // CRITICAL: Clear toast timers
      try {
        clearAllToastsTimeouts()
      } catch (e) {
        // ignore
      }
      
      // CRITICAL: Clear ALL pending timeouts and intervals immediately
      pendingTimeoutsRef.current.forEach((timeout) => clearTimeout(timeout))
      pendingIntervalsRef.current.forEach((interval) => clearInterval(interval))
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current)
      pendingTimeoutsRef.current = []
      pendingIntervalsRef.current = []
      timerIntervalRef.current = null
    }
  }, [])

  // Sync timerPausedRef with timerPaused state to avoid closure issues
  useEffect(() => {
    timerPausedRef.current = timerPaused
  }, [timerPaused])

  // Load subject progress from DB (or user-scoped localStorage fallback) and validate level unlocks
  useEffect(() => {
    if (sessionStatus === "loading") return

    const validateLevelUnlock = async () => {
      const levelNum = parseInt(level, 10)
      const storageKey = getProgressStorageKey(subject, session?.user?.id)
      let progress: Record<string | number, any> = {}

      if (session?.user?.id) {
        try {
          const response = await fetch(`/api/user/progress?subject=${subject}`)
          if (response.ok) {
            progress = await response.json()
            try {
              localStorage.setItem(storageKey, JSON.stringify(progress))
            } catch {
              // ignore storage errors
            }
          } else {
            const savedProgress = localStorage.getItem(storageKey)
            progress = savedProgress ? JSON.parse(savedProgress) : {}
          }
        } catch (error) {
          console.warn("Failed to load progress for validation, using localStorage:", error)
          try {
            const savedProgress = localStorage.getItem(storageKey)
            progress = savedProgress ? JSON.parse(savedProgress) : {}
          } catch {
            progress = {}
          }
        }
      } else {
        try {
          const savedProgress = localStorage.getItem(storageKey)
          progress = savedProgress ? JSON.parse(savedProgress) : {}
        } catch {
          progress = {}
        }
      }

      const normalizedProgress: Record<number, { stars: number; completed: boolean }> = {}
      for (const [k, v] of Object.entries(progress)) {
        const numKey = Number(k)
        if (Number.isInteger(numKey) && v && typeof v === "object") {
          normalizedProgress[numKey] = {
            stars: Number((v as any).stars) || 0,
            completed: Boolean((v as any).completed),
          }
        }
      }
      setSubjectProgress(normalizedProgress)

      // Level 1 is always unlocked
      if (!Number.isFinite(levelNum) || levelNum <= 1) {
        setLevelUnlocked(true)
        setUnlockError(null)
        setRequiredLevel(null)
        return
      }

      // For levels 2+ check if previous level is completed
      const previousLevel = levelNum - 1
      const prevLevelCompleted = normalizedProgress[previousLevel]?.completed || false

      if (prevLevelCompleted) {
        setLevelUnlocked(true)
        setUnlockError(null)
        setRequiredLevel(null)
      } else {
        // Find the earliest incomplete prerequisite level (so clicking Level 3 before Level 1 jumps straight to Level 1)
        let targetLevel = 1
        for (let l = 1; l < levelNum; l++) {
          if (!normalizedProgress[l]?.completed) {
            targetLevel = l
            break
          }
        }
        setLevelUnlocked(false)
        setRequiredLevel(targetLevel)
        setUnlockError(
          targetLevel === previousLevel
            ? `Complete Level ${previousLevel} first to unlock Level ${levelNum}`
            : `Complete Level ${targetLevel} first to unlock Level ${levelNum}`
        )
      }
    }

    validateLevelUnlock()
  }, [subject, level, session?.user?.id, sessionStatus])

  useEffect(() => {
    try {
      if (isUnmountingRef.current || !isMountedRef.current) return
      setLoading(true)
      setError(null)
      if (qError) {
        console.error("[v0] useQuestions error:", qError)
        if (isUnmountingRef.current || !isMountedRef.current) return
        setError("Failed to load questions.")
        setLoading(false)
        return
      }
      if (qLoading) {
        console.log("[v0] Still loading questions...")
        return
      }
      console.log("[v0] Questions received:", questions?.length, questions)
      if (!questions || !Array.isArray(questions) || questions.length === 0) {
        console.warn("[v0] No questions found for", { subject, level })
        if (isUnmountingRef.current || !isMountedRef.current) return
        setError("No questions found for this subject and level.")
        setLoading(false)
        return
      }
      // Fisher-Yates shuffle for truly random question order
      const shuffleArray = <T,>(array: T[]): T[] => {
        const shuffled = [...array]
        for (let i = shuffled.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
        }
        return shuffled
      }

      // Type-balanced selection: distribute slots evenly across all available question types
      // so every type present in the DB is represented, not just the majority type.
      const byType: Record<string, any[]> = {}
      for (const q of questions) {
        const t = q.type || "unknown"
        if (!byType[t]) byType[t] = []
        byType[t].push(q)
      }
      const types = Object.keys(byType)
      // Shuffle within each type pool
      types.forEach(t => { byType[t] = shuffleArray(byType[t]) })

      const selected: any[] = []
      const limit = GAME_CONFIG.QUESTIONS_PER_LEVEL
      // Round-robin across types until we reach the limit or exhaust all pools
      const indices: Record<string, number> = {}
      types.forEach(t => { indices[t] = 0 })
      let added = true
      while (selected.length < limit && added) {
        added = false
        for (const t of shuffleArray(types)) {
          if (selected.length >= limit) break
          if (indices[t] < byType[t].length) {
            selected.push(byType[t][indices[t]++])
            added = true
          }
        }
      }
      // Final shuffle so types aren't always in the same cycling order
      const shuffled = shuffleArray(selected)
      console.log("[v0] Type distribution:", types.map(t => `${t}:${Math.min(indices[t], byType[t].length)}`).join(", "))
      console.log("[v0] Setting mixed questions:", shuffled.length)
      if (isUnmountingRef.current || !isMountedRef.current) return
      setMixedQuestions(shuffled)
      setLoading(false)
    } catch (error: any) {
      if (!isUnmountingRef.current) {
        console.error("[v0] Error loading questions:", error)
        setError(error.message || "Failed to load questions")
        setLoading(false)
      }
    }
  }, [subject, level, questions, qLoading, qError])

  // Initialize level timer and start countdown when questions are loaded
  // PERF FIX: Disable timer during rapid navigation to prevent state updates
  useEffect(() => {
    if (!isMountedRef.current || isUnmountingRef.current || !mixedQuestions.length || allCompleted || levelTimedOut || !levelUnlocked) return
    
    // Calculate total time for level: sum of all question timers, or default timer per question
    const totalTime = mixedQuestions.reduce((sum, q) => sum + (q.timer || GAME_CONFIG.DEFAULT_QUESTION_TIMER), 0)
    if (isMountedRef.current && !isUnmountingRef.current) {
      setLevelInitialTime(totalTime)
      setLevelTimeLeft(totalTime)
    }
    levelInitialTimeRef.current = totalTime
    levelTimeLeftRef.current = totalTime

    // Use local variable to drive countdown — avoids putting levelTimeLeft in deps
    let remaining = totalTime
    const timer = window.setInterval(() => {
      // CRITICAL: Check unmounting flag FIRST - prevents any state updates during unmount
      if (isUnmountingRef.current || !isMountedRef.current) {
        clearInterval(timer)
        return
      }
      
      // Skip decrementing if timer is paused (waiting to show result)
      if (timerPausedRef.current) {
        return
      }
      
      remaining -= 1
      if (remaining <= 0) {
        clearInterval(timer)
        levelTimeLeftRef.current = 0
        if (!isUnmountingRef.current && isMountedRef.current) {
          setLevelTimeLeft(0)
          setShowTimeoutScreen(true)
          setLevelTimedOut(true)
        }
      } else {
        if (!isUnmountingRef.current && isMountedRef.current) {
          setLevelTimeLeft(remaining)
        }
        levelTimeLeftRef.current = remaining
      }
    }, 1000)

    timerIntervalRef.current = timer
    pendingIntervalsRef.current.push(timer)
    return () => {
      clearInterval(timer)
      timerIntervalRef.current = null
      pendingIntervalsRef.current = pendingIntervalsRef.current.filter((t) => t !== timer)
    }
  }, [mixedQuestions, allCompleted, levelTimedOut, levelUnlocked])

  // Handle level timeout - show timeout screen then end exercise
  useEffect(() => {
    if (isUnmountingRef.current || !isMountedRef.current || !showTimeoutScreen || !levelTimedOut) return

    const timeout = window.setTimeout(() => {
      if (isUnmountingRef.current || !isMountedRef.current) return
      setShowTimeoutScreen(false)
      setAllCompleted(true) // End the exercise, points will be recorded
    }, 3500)

    pendingTimeoutsRef.current.push(timeout)
    return () => {
      clearTimeout(timeout)
      pendingTimeoutsRef.current = pendingTimeoutsRef.current.filter((t) => t !== timeout)
    }
  }, [showTimeoutScreen, levelTimedOut])

  const handleQuestionComplete = useCallback((stars: number, studentAnswer?: unknown) => {
    // CRITICAL: Exit immediately if unmounting to prevent all side effects
    if (isUnmountingRef.current) return
    
    // Guard: Prevent duplicate completion calls for the same question
    if (!mixedQuestions[currentQuestionIndex]) return
    if (answeredQuestions[currentQuestionIndex] !== undefined) return
    if (allCompleted) return
    if (isAdvancingRef.current) return // Block rapid clicks during advancement

    // PAUSE TIMER immediately when question is answered to show result
    timerPausedRef.current = true
    setTimerPaused(true)

    isAdvancingRef.current = true // Lock advancement

    const currentQuestion = mixedQuestions[currentQuestionIndex]
    const clampedStars = Math.max(0, Math.min(3, Math.floor(stars))) // Validate stars: 0-3 integers only
    const isCorrect = clampedStars > 0

    // Silent analytics: log the answer for admin wrong-answer stats (fire-and-forget, never blocks gameplay)
    if (currentQuestion?.id && studentAnswer !== undefined) {
      try {
        fetch("/api/game/answer", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            question_id: currentQuestion.id,
            student_answer: studentAnswer,
            guest_token: getGuestToken(),
          }),
          keepalive: true,
        }).catch(() => {})
      } catch {
        // ignore — analytics must never affect the game
      }
    }
    
    // Record question for achievements (ONLY if not unmounting)
    if (!isUnmountingRef.current) {
      recordQuestionAnswered(isCorrect, currentQuestion.type)
    }
    
    const nextAnswerRecord: GameAnsweredRecord = {
      stars: clampedStars,
      title: currentQuestion.title || "Question",
      type: currentQuestion.type || "unknown",
      isCorrect,
      studentAnswer,
    }
    const nextAnsweredQuestions: Record<number, GameAnsweredRecord> = {
      ...answeredQuestions,
      [currentQuestionIndex]: nextAnswerRecord,
    }

    setAnsweredQuestions(nextAnsweredQuestions)
    setTotalStars((prev) => prev + clampedStars)
    
    // Play star sound for correct answers (ONLY if not unmounting)
    if (clampedStars > 0 && !isUnmountingRef.current) {
      playStar()
    }

    if (currentQuestionIndex < mixedQuestions.length - 1) {
      // Auto-advance to next question after showing result (2 seconds)
      const timeout = window.setTimeout(
        () => {
          if (isUnmountingRef.current || !isMountedRef.current) return
          
          // RESUME TIMER before moving to next question
          timerPausedRef.current = false
          setTimerPaused(false)
          
          setCurrentQuestionIndex((prev) => prev + 1)
          isAdvancingRef.current = false // Unlock for next question
        },
        2000, // Show result for 2 seconds then auto-advance
      )
      pendingTimeoutsRef.current.push(timeout)
    } else {
      // Final question reached — require passing score to unlock the next level
      if (!isUnmountingRef.current) {
        const finalStars = totalStars + clampedStars
        const correctCount = Object.values(nextAnsweredQuestions).filter((r) => r.isCorrect).length
        const passed = hasPassedLevel(correctCount, mixedQuestions.length)
        const levelNum = parseInt(level, 10)

        setLevelPassed(passed)
        if (passed) {
          setShowLevelCompleteConfetti(true)
          playLevelComplete()
        }

        const maxPossibleStars = mixedQuestions.length * 3
        const timeRemainingPercent = levelInitialTimeRef.current > 0
          ? (levelTimeLeftRef.current / levelInitialTimeRef.current) * 100
          : 0
        recordLevelCompleted(subject, finalStars, maxPossibleStars, timeRemainingPercent)

        // Persist progress to user-scoped localStorage and database
        saveProgress(subject, levelNum, finalStars, passed, session?.user?.id)
        setSubjectProgress((prev) => ({
          ...prev,
          [levelNum]: {
            stars: Math.max(prev[levelNum]?.stars || 0, finalStars),
            completed: Boolean(prev[levelNum]?.completed) || passed,
          },
        }))
        setAllCompleted(true)
      }
      isAdvancingRef.current = false
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentQuestionIndex, mixedQuestions, allCompleted, answeredQuestions, totalStars, subject])

  // Handle exit quiz - pause timer when showing confirmation
  const handleExitRequest = useCallback(() => {
    timerPausedRef.current = true
    setTimerPaused(true)
    setShowExitConfirm(true)
  }, [])

  // Cancel exit - resume timer
  const handleExitCancel = useCallback(() => {
    setShowExitConfirm(false)
    timerPausedRef.current = false
    setTimerPaused(false)
  }, [])

  // Confirm exit - save partial score and navigate home
  const handleExitConfirm = useCallback(() => {
    if (isUnmountingRef.current) return
    isUnmountingRef.current = true
    isMountedRef.current = false

    // Save partial progress to localStorage and database
    saveProgress(subject, parseInt(level), totalStars, false, session?.user?.id)

    // Cleanup immediately so navigation is instant
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current)
      timerIntervalRef.current = null
    }
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel()
    }
    try { stopAllSounds() } catch (e) { /* ignore */ }
    try { clearAllToastsTimeouts() } catch (e) { /* ignore */ }

    // Fire-and-forget leaderboard save — do NOT await so navigation is instant
    // Scoring: base × level multiplier × time bonus
    const basePoints = totalStars * GAME_CONFIG.POINTS_PER_STAR
    const levelNum = parseInt(level)
    const multiplier = GAME_CONFIG.LEVEL_MULTIPLIERS[levelNum] || 1.0
    const timeRemainingFraction = levelInitialTimeRef.current > 0
      ? levelTimeLeftRef.current / levelInitialTimeRef.current
      : 0
    const timeBonusMultiplier = 1 + (timeRemainingFraction * GAME_CONFIG.TIME_BONUS_MAX_PERCENT / 100)
    const total_points = Math.round(basePoints * multiplier * timeBonusMultiplier)
    const questionsCompleted = Object.keys(answeredQuestions).length
    const totalQuestions = mixedQuestions.length
    const playerName = session?.user?.name || "Guest"
    const userId = session?.user?.id || null

    fetch("/api/leaderboard", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        player_name: playerName,
        user_id: userId,
        subject,
        level,
        stars_earned: totalStars,
        total_points,
        questions_completed: questionsCompleted,
        total_questions: totalQuestions,
        timed_out: false,
      }),
    }).catch((e) => {
      console.error("[v0] Failed to save partial leaderboard entry on exit", e)
    })

    router.push("/")
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [totalStars, answeredQuestions, mixedQuestions, subject, level, session, router])

  // Persist results to leaderboard when all questions are completed or level times out
  // PERF FIX: Only trigger on allCompleted to avoid running on every answered question
  useEffect(() => {
    if (isUnmountingRef.current || !isMountedRef.current || !allCompleted) return
    // Also save progress to localStorage and database on timeout (partial completion)
    if (levelTimedOut) {
      saveProgress(subject, parseInt(level), totalStars, false, session?.user?.id)
    }
    const persistResults = async () => {
      if (isUnmountingRef.current || !isMountedRef.current) return
      try {
        // CRITICAL: Create fresh AbortController for this fetch
        const controller = new AbortController()
        abortControllerRef.current = controller
        
        // Scoring: base × level multiplier × time bonus
        const basePoints = totalStars * GAME_CONFIG.POINTS_PER_STAR
        const levelNum = parseInt(level)
        const multiplier = GAME_CONFIG.LEVEL_MULTIPLIERS[levelNum] || 1.0
        const timeRemainingFraction = levelInitialTimeRef.current > 0
          ? levelTimeLeftRef.current / levelInitialTimeRef.current
          : 0
        const timeBonusMultiplier = 1 + (timeRemainingFraction * GAME_CONFIG.TIME_BONUS_MAX_PERCENT / 100)
        const total_points = Math.round(basePoints * multiplier * timeBonusMultiplier)
        const questionsCompleted = Object.keys(answeredQuestions).length
        const totalQuestions = mixedQuestions.length
        const playerName = session?.user?.name || "Guest"
        const userId = session?.user?.id || null
        
        await fetch("/api/leaderboard", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            player_name: playerName,
            user_id: userId,
            subject,
            level,
            stars_earned: totalStars,
            total_points,
            questions_completed: questionsCompleted,
            total_questions: totalQuestions,
            timed_out: levelTimedOut,
          }),
        })
      } catch (e) {
        // Ignore AbortError - it's expected during navigation
        if (e instanceof Error && e.name === "AbortError") return
        if (!isUnmountingRef.current && isMountedRef.current) {
          console.error("[v0] Failed to save leaderboard entry", e)
        }
      }
    }
    void persistResults()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allCompleted])

  const TimeoutScreen = () => (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
      <Card className="border-4 border-red-500 bg-gradient-to-br from-red-50 via-orange-50 to-yellow-50 p-12 text-center max-w-md">
        {/* Lightning icon */}
        <div className="relative mb-8 h-24 flex items-center justify-center">
          <Zap className="h-20 w-20 text-red-600" />
        </div>

        {/* Time's Up message */}
        <h2 className="mb-2 text-5xl font-black text-red-600">⏰ Time's Up!</h2>

        {/* Encouraging message for level timeout */}
        <div className="space-y-3 mb-6">
          <p className="text-2xl font-bold text-orange-600">Level Complete! 🎮</p>
          <p className="text-lg text-gray-700">
            You completed {Object.keys(answeredQuestions).length} of {mixedQuestions.length} questions!
          </p>
          <p className="text-xl font-bold text-secondary">
            ⭐ {totalStars} stars earned!
          </p>
          <p className="text-sm text-gray-600">Recording your score...</p>
        </div>

        {/* Progress indicator - static dots */}
        <div className="flex justify-center gap-2 mb-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-3 w-3 rounded-full bg-red-400"
            />
          ))}
        </div>
      </Card>
    </div>
  )

  // PERF FIX: Stable callback refs to prevent child re-renders
  const noopCallback = useCallback(() => {}, [])

  // PERF FIX: Memoize progress percentage to avoid recalculation
  const progressPercent = useMemo(
    () => mixedQuestions.length > 0 ? ((currentQuestionIndex + 1) / mixedQuestions.length) * 100 : 0,
    [currentQuestionIndex, mixedQuestions.length]
  )

  if (sessionStatus === "unauthenticated" || session?.user?.disabled) {
    return (
      <PracticeLoginGate
        redirectTo={`/game?subject=${encodeURIComponent(subject)}&level=${encodeURIComponent(level)}`}
        title="Game Mode"
        disabled={Boolean(session?.user?.disabled)}
      />
    )
  }

  if (sessionStatus === "loading" || loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Card className="p-8 text-center">
          <p className="text-lg">Loading questions...</p>
        </Card>
      </div>
    )
  }

  if (!levelUnlocked && unlockError) {
    const goToLevel = requiredLevel ?? Math.max(1, (parseInt(level, 10) || 2) - 1)
    return (
      <div className="flex items-center justify-center min-h-screen bg-transparent p-4">
        <Card className="kid-card p-8 text-center border-orange-500 max-w-md w-full bg-gradient-to-br from-orange-50 to-yellow-50">
          <div className="text-7xl mb-4 animate-bounce-gentle">🔒</div>
          <h2 className="text-3xl font-bold text-orange-600 mb-4 kid-heading">Level Locked!</h2>
          <p className="text-lg text-gray-700 mb-6">{unlockError}</p>
          <div className="flex flex-col gap-3">
            <Button
              onClick={() => router.push("/")}
              className="kid-btn w-full bg-gradient-to-r from-primary to-secondary text-white py-4 text-lg"
            >
              ← Back to Home
            </Button>
            <Button
              onClick={() => {
                const params = new URLSearchParams({ subject, level: String(goToLevel) })
                window.location.href = `/game?${params.toString()}`
              }}
              className="kid-btn w-full bg-gradient-to-r from-emerald-500 to-teal-600 text-white py-4 text-lg font-bold shadow-md"
            >
              ▶ Play Level {goToLevel}
            </Button>
          </div>
        </Card>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-screen p-4">
        <Card className="p-8 text-center max-w-md w-full border-red-500">
          <p className="text-red-600 mb-4">{error}</p>
          <Button onClick={() => router.push("/")}>Back to Home</Button>
        </Card>
      </div>
    )
  }

  if (allCompleted) {
    // Calculate accumulated best stars across all levels for this subject from DB-backed subjectProgress
    const levelNum = parseInt(level, 10)
    const previousAccumulatedStars = Object.entries(subjectProgress)
      .filter(([lvl]) => Number(lvl) !== levelNum)
      .reduce((sum, [, data]) => sum + (data?.stars || 0), 0)
    const currentLevelBestStars = Math.max(subjectProgress[levelNum]?.stars || 0, totalStars)
    const totalAccumulatedStars = previousAccumulatedStars + currentLevelBestStars

    const correctCount = Object.values(answeredQuestions as Record<number, GameAnsweredRecord>).filter(
      (r) => r?.isCorrect
    ).length
    const requiredCorrect = getRequiredCorrectToPass(mixedQuestions.length)
    const passedRun = !levelTimedOut && levelPassed

    // Score breakdown for display
    const basePoints = totalStars * GAME_CONFIG.POINTS_PER_STAR
    const multiplier = GAME_CONFIG.LEVEL_MULTIPLIERS[levelNum] || 1.0
    const afterMultiplier = Math.round(basePoints * multiplier)
    const timeRemainingFraction = levelInitialTimeRef.current > 0
      ? levelTimeLeftRef.current / levelInitialTimeRef.current
      : 0
    // Use raw fraction for score calculation (matches persist path exactly)
    const timeBonusMultiplier = 1 + (timeRemainingFraction * GAME_CONFIG.TIME_BONUS_MAX_PERCENT / 100)
    const finalScore = Math.round(basePoints * multiplier * timeBonusMultiplier)
    // Only round the percent for display purposes
    const timeBonusPercent = Math.round(timeRemainingFraction * GAME_CONFIG.TIME_BONUS_MAX_PERCENT)

    const gameReviewItems = buildGameReviewItems(mixedQuestions, answeredQuestions)

    return (
      <>
        <GameConfetti trigger={showLevelCompleteConfetti} type="levelComplete" duration={5000} />
        <div className="min-h-screen bg-transparent p-4 md:p-8">
          {/* PERF FIX: Removed GPU-heavy blobs from completion screen too */}

          <div className="mx-auto max-w-3xl relative z-10">
            <Button onClick={() => {
              // CRITICAL: Force cleanup BEFORE navigation
              isUnmountingRef.current = true
              isMountedRef.current = false
              
              // IMMEDIATELY clear timer
              if (timerIntervalRef.current) {
                clearInterval(timerIntervalRef.current)
                timerIntervalRef.current = null
              }
              
              // IMMEDIATELY abort requests
              if (abortControllerRef.current) {
                abortControllerRef.current.abort()
              }
              
              // IMMEDIATELY cancel speech
              if (typeof window !== "undefined" && "speechSynthesis" in window) {
                window.speechSynthesis.cancel()
              }
              
              // NOW safe to navigate
              router.push("/")
            }} className="kid-btn mb-6 bg-gradient-to-r from-secondary via-secondary/80 to-secondary text-white px-6 py-3">
              {/* Changed window.history.back to router.push("/") */}
              <ArrowLeft className="mr-2 h-5 w-5" />
              Back to Home
            </Button>

            <Card className="kid-card border-secondary/50 bg-gradient-to-br from-secondary/20 to-accent/20 p-8 text-center animate-pop-in relative overflow-visible">
              {/* Mascot */}
              <div className="absolute -top-16 right-4">
                <DodoMascot
                  mood={passedRun ? "celebrating" : "encouraging"}
                  size="lg"
                  showSpeechBubble
                  speechText={passedRun ? getRandomMessage("levelComplete") : "Good effort! Try again to unlock the next level!"}
                  speechPlacement="left"
                />
              </div>
              
              <Trophy className={`mx-auto mb-6 h-24 w-24 ${passedRun ? "text-secondary animate-bounce-gentle" : "text-amber-500"}`} />
              <h1 className="mb-4 text-4xl font-bold text-primary">
                {levelTimedOut ? (
                  <span className="emoji-icon">⏰ Time&apos;s Up!</span>
                ) : passedRun ? (
                  <span className="emoji-icon">🎉 Level Complete!</span>
                ) : (
                  <span className="emoji-icon">💪 Keep Practising!</span>
                )}
              </h1>
            <p className="mb-6 text-xl text-card-foreground">
              {levelTimedOut
                ? `You answered ${correctCount} of ${mixedQuestions.length} questions correctly before time ran out for ${subjectNames[subject as keyof typeof subjectNames] || subject} - Level ${level}.`
                : passedRun
                  ? `Congratulations! You passed ${subjectNames[subject as keyof typeof subjectNames] || subject} - Level ${level} with ${correctCount} of ${mixedQuestions.length} correct!`
                  : `You got ${correctCount} of ${mixedQuestions.length} questions right. Answer at least ${requiredCorrect} of ${mixedQuestions.length} (${GAME_CONFIG.PASSING_PERCENTAGE}%) correctly to pass${levelNum < 3 ? ` and unlock Level ${levelNum + 1}` : ""}!`
              }
            </p>

            {/* Score Breakdown */}
            <div className="mb-4 rounded-xl bg-gradient-to-r from-secondary to-primary p-6">
              <p className="mb-3 text-sm font-semibold text-secondary-foreground">📊 Score Breakdown</p>
              <div className="space-y-2 text-left text-white">
                <div className="flex justify-between items-center bg-white/10 rounded-lg px-4 py-2">
                  <span className="text-sm">⭐ Stars × {GAME_CONFIG.POINTS_PER_STAR} pts</span>
                  <span className="font-bold">{totalStars} × {GAME_CONFIG.POINTS_PER_STAR} = {basePoints}</span>
                </div>
                <div className="flex justify-between items-center bg-white/10 rounded-lg px-4 py-2">
                  <span className="text-sm">🔥 Level {level} Multiplier</span>
                  <span className="font-bold">× {multiplier.toFixed(1)} = {afterMultiplier.toLocaleString()}</span>
                </div>
                <div className="flex justify-between items-center bg-white/10 rounded-lg px-4 py-2">
                  <span className="text-sm">⚡ Time Bonus</span>
                  <span className="font-bold">+{timeBonusPercent}% = {finalScore.toLocaleString()}</span>
                </div>
                <div className="flex justify-between items-center bg-white/20 rounded-lg px-4 py-3 border-2 border-white/30">
                  <span className="text-lg font-bold">🏆 Final Score</span>
                  <span className="text-3xl font-extrabold">{finalScore.toLocaleString()}</span>
                </div>
              </div>
            </div>

            {/* Accumulated Stars Across All Levels */}
            <div className="mb-8 rounded-xl bg-gradient-to-r from-yellow-400 to-orange-500 p-5">
              <p className="mb-2 text-sm text-white/90">Total Accumulated Stars ({subjectNames[subject as keyof typeof subjectNames] || subject})</p>
              <div className="flex items-center justify-center gap-3">
                <Trophy className="h-8 w-8 text-white animate-bounce-gentle" />
                <span className="text-4xl font-bold text-white">{totalAccumulatedStars}</span>
                <Star className="h-8 w-8 fill-white text-white" />
              </div>
            </div>

            {!passedRun ? (
              <Button
                onClick={() => {
                  const params = new URLSearchParams({ subject, level: String(levelNum) })
                  window.location.href = `/game?${params.toString()}`
                }}
                className="w-full bg-gradient-to-r from-amber-500 to-orange-600 text-white hover:opacity-90 py-6 text-xl font-bold rounded-2xl shadow-lg mb-3"
              >
                🔄 Try Level {levelNum} Again
              </Button>
            ) : levelNum < 3 ? (
              <Button
                onClick={() => {
                  const params = new URLSearchParams({ subject, level: String(levelNum + 1) })
                  window.location.href = `/game?${params.toString()}`
                }}
                className="w-full bg-gradient-to-r from-emerald-500 to-teal-600 text-white hover:opacity-90 py-6 text-xl font-bold rounded-2xl shadow-lg mb-3"
              >
                ▶ Next Level (Level {levelNum + 1})
              </Button>
            ) : null}

            <Button
              onClick={() => router.push("/")} // Changed window.history.back to router.push("/")
              className="w-full bg-gradient-to-r from-primary to-secondary text-white hover:opacity-90 py-6 text-xl font-bold rounded-2xl shadow-lg"
            >
              🏠 Back to Home
            </Button>
            <Button
              onClick={() => router.push("/history")}
              className="w-full bg-gradient-to-r from-blue-500 to-purple-500 text-white hover:opacity-90 py-4 text-lg font-bold rounded-2xl shadow-lg mt-3"
            >
              📊 View My Progress
            </Button>
          </Card>

          <QuizAnswerReview
            items={gameReviewItems}
            heading="Quiz Answer Review"
            subtitle="Check every question, your answer, and the correct answer below."
          />
        </div>
      </div>
      </>
    )
  }

  if (mixedQuestions.length === 0) {
    return null
  }

  // Safety check: if currentQuestionIndex is out of bounds, show completion screen
  if (currentQuestionIndex >= mixedQuestions.length) {
    return null
  }

  const currentQuestion = mixedQuestions[currentQuestionIndex]

  // Additional safety: if no current question, don't render
  if (!currentQuestion) {
    return null
  }

  const renderQuestion = () => {
    switch (currentQuestion?.type) {
      case "mcq":
        return <MultipleChoiceGame onComplete={handleQuestionComplete} onBack={noopCallback} question={currentQuestion} />
      case "matching":
        return <MatchingGame onComplete={handleQuestionComplete} onBack={noopCallback} question={currentQuestion} />
      case "fill":
        return <FillInBlanksGame onComplete={handleQuestionComplete} onBack={noopCallback} question={currentQuestion} />
      case "reorder":
        return <ReorderGame onComplete={handleQuestionComplete} onBack={noopCallback} question={currentQuestion} />
      case "truefalse":
        return <TrueFalseGame onComplete={handleQuestionComplete} onBack={noopCallback} question={currentQuestion} />
      default:
        return null
    }
  }

  return (
    <div className="min-h-screen bg-transparent">
      {/* PERF FIX: Removed GPU-heavy background blobs (blur-3xl + mix-blend-multiply × 3)
          that caused browser freeze when combined with timer re-renders every second */}

      <div className="relative z-10">
        <div className="bg-white/90 backdrop-blur-sm sticky top-0 p-2 sm:p-4 border-b-4 border-dashed border-primary/20 shadow-md">
          <div className="mx-auto max-w-6xl">
            <div className="mb-2 sm:mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2 sm:gap-4">
                <p className="text-sm sm:text-lg font-bold text-primary">
                  📝 Q {currentQuestionIndex + 1}/{mixedQuestions.length}
                </p>
                {/* Sound Toggle */}
                <SoundToggle onToggle={setMuted} />
              </div>
              <div className="flex items-center gap-2 sm:gap-4 md:gap-6">
                <Button
                  onClick={handleExitRequest}
                  variant="outline"
                  size="sm"
                  className="kid-btn border-2 border-red-300 text-red-600 hover:bg-red-50 hover:border-red-400 px-2 sm:px-3"
                >
                  <LogOut className="h-4 w-4 sm:mr-1" />
                  <span className="hidden sm:inline">Exit</span>
                </Button>
                <DodoTimer
                  timeLeft={levelTimeLeft}
                  initialTime={levelInitialTime}
                  onTimeUp={noopCallback}
                />
                <div className="flex items-center gap-1 sm:gap-2 rounded-full bg-gradient-to-r from-amber-100 to-yellow-100 border-2 border-amber-300 px-2 py-1.5 sm:px-4 sm:py-2.5">
                  <Star className="h-4 w-4 sm:h-6 sm:w-6 fill-amber-500 text-amber-500" />
                  <span className="text-base sm:text-xl font-bold text-amber-700">{totalStars}</span>
                </div>
              </div>
            </div>

            <div className="h-3 sm:h-4 bg-gray-200 rounded-full overflow-hidden shadow-inner border-2 border-gray-300">
              <div
                className="h-full bg-gradient-to-r from-green-400 via-emerald-500 to-teal-500 transition-all duration-500 rounded-full"
                style={{ width: `${progressPercent}%` }}
              ></div>
            </div>
          </div>
        </div>

        {/* Game container - compact, no-scroll on desktop */}
        <div className="p-2 md:p-4 flex items-start justify-center">
          <div className="w-full max-w-4xl">
            {/* Exit Confirmation Dialog */}
            {showExitConfirm && (
              <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
                <Card className="kid-card border-orange-400 bg-gradient-to-br from-orange-50 via-yellow-50 to-white p-8 text-center max-w-md mx-4">
                  <div className="text-6xl mb-4 animate-bounce-gentle">🚪</div>
                  <h2 className="text-3xl font-bold text-orange-600 mb-3 kid-heading">Exit Quiz?</h2>
                  <p className="text-lg text-gray-700 mb-2">
                    You've completed <span className="font-bold text-primary">{Object.keys(answeredQuestions).length}</span> of <span className="font-bold">{mixedQuestions.length}</span> questions.
                  </p>
                  <p className="text-lg text-gray-700 mb-6">
                    Your progress of <span className="font-bold text-secondary">⭐ {totalStars} stars</span> will be saved.
                  </p>
                  <div className="flex gap-3">
                    <Button
                      onClick={handleExitCancel}
                      className="kid-btn flex-1 bg-gradient-to-r from-green-500 to-emerald-500 text-white py-4 text-lg"
                    >
                      ▶ Continue
                    </Button>
                    <Button
                      onClick={handleExitConfirm}
                      variant="outline"
                      className="kid-btn flex-1 border-2 border-red-400 text-red-600 hover:bg-red-50 py-4 text-lg"
                    >
                      🚪 Exit
                    </Button>
                  </div>
                </Card>
              </div>
            )}
            {showTimeoutScreen && <TimeoutScreen />} {/* Conditionally render TimeoutScreen */}
            {renderQuestion()}
          </div>
        </div>
      </div>
    </div>
  )
}

const CountdownTimer = ({
  timeLeft,
  initialTime,
  onTimeUp,
}: { timeLeft: number; initialTime: number; onTimeUp: () => void }) => {
  const percentage = (timeLeft / initialTime) * 100
  const isWarning = percentage < 30
  const isCritical = percentage < 10

  // Format time as MM:SS for display
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    if (mins > 0) {
      return `${mins}:${secs.toString().padStart(2, '0')}`
    }
    return `${secs}`
  }

  return (
    <div className="flex items-center justify-center">
      <div className="relative w-24 h-24">
        {/* Background circle */}
        <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="45" fill="none" stroke="#e5e7eb" strokeWidth="3" />
          {/* Animated progress circle */}
          <circle
            cx="50"
            cy="50"
            r="45"
            fill="none"
            stroke={isCritical ? "#ef4444" : isWarning ? "#f59e0b" : "#3b82f6"}
            strokeWidth="3"
            strokeDasharray={`${(percentage / 100) * 282.7} 282.7`}
            strokeLinecap="round"
            className="transition-all duration-500"
          />
        </svg>

        {/* Timer text in center */}
        <div
          className={`absolute inset-0 flex flex-col items-center justify-center`}
        >
          <Clock
            className={`h-5 w-5 mb-1 ${isCritical ? "text-red-500" : isWarning ? "text-amber-500" : "text-blue-500"}`}
          />
          <span
            className={`text-xl font-bold ${
              isCritical ? "text-red-500" : isWarning ? "text-amber-500" : "text-blue-600"
            }`}
          >
            {formatTime(timeLeft)}
          </span>
          <span className="text-xs text-gray-600 mt-0.5">
            {timeLeft >= 60 ? "min" : "sec"}
          </span>
        </div>
      </div>
    </div>
  )
}

export default GamePage
