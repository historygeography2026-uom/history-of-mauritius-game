// app/practice/play/page.tsx — Play orchestrator: dispatches to Fable question screens
"use client"

import React, { useState, useEffect, useRef, Suspense, Component } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import MCQQuestionScreen from "@/components/practice/MCQQuestionScreen"
import FillBlankQuestionScreen from "@/components/practice/FillBlankQuestionScreen"
import OrderingQuestionScreen from "@/components/practice/OrderingQuestionScreen"
import MatchingQuestionScreen from "@/components/practice/MatchingQuestionScreen"
import PracticeCompleteScreen from "@/components/practice/PracticeCompleteScreen"
import { formatPracticeTopicLabel } from "@/lib/practice-topics"
import type { QuizReviewItem } from "@/lib/quiz-review-types"

interface SessionQuestion {
  id: number
  question_type: string // "mcq" | "fill" | "reorder" | "matching" | "truefalse"
  question_text: string
  instruction?: string
  image_url?: string
  options?: string[]
  left_items?: string[]
  right_items?: string[]
  items?: string[]
  is_review?: boolean
}

interface SessionData {
  session_id: number
  unit: { id: number; unit_no: number; unit_name: string }
  total_questions: number
  review_count?: number
  questions: SessionQuestion[]
}

interface ErrorBoundaryProps {
  children: React.ReactNode
  fallback: React.ReactNode
}

interface ErrorBoundaryState {
  hasError: boolean
}

class QuestionErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error: any, errorInfo: any) {
    console.error("[QuestionErrorBoundary] Caught rendering error:", error, errorInfo)
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback
    }
    return this.props.children
  }
}

// Deferred abandon timers survive React StrictMode dev remounts without prematurely ending active sessions
const pendingAbandonTimers = new Map<string, number>()

function PracticePlayContent({ basePath }: { basePath: string }) {
  const [score, setScore] = useState({ correct: 0, answered: 0 })
  const answeredIdsRef = useRef<Set<number>>(new Set())
  const [sessionData, setSessionData] = useState<SessionData | null>(null)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [completed, setCompleted] = useState(false)
  const [loading, setLoading] = useState(true)
  const [completing, setCompleting] = useState(false)
  const [reviewItems, setReviewItems] = useState<QuizReviewItem[]>([])
  const [showExitConfirm, setShowExitConfirm] = useState(false)
  const hasEndedRef = useRef(false)
  const router = useRouter()
  const searchParams = useSearchParams()
  const sessionId = searchParams.get("session")

  // Load session on mount with local storage + server fallback
  useEffect(() => {
    if (!sessionId) {
      router.push(basePath)
      return
    }

    let isMounted = true

    const loadSession = async () => {
      // 1. Try reading from sessionStorage
      try {
        const storedSession = sessionStorage.getItem(`practice_session_${sessionId}`)
        if (storedSession) {
          const parsed = JSON.parse(storedSession)
          if (parsed && Array.isArray(parsed.questions) && parsed.questions.length > 0) {
            if (isMounted) {
              setSessionData(parsed)
              setLoading(false)
            }
            return
          }
        }
      } catch (e) {
        console.warn("Could not parse local session storage:", e)
      }

      // 2. Fallback to fetching from server if missing or direct link
      try {
        const res = await fetch(`/api/practice/session?id=${sessionId}`)
        if (!res.ok) throw new Error("Session not found")
        const data = await res.json()
        if (isMounted) {
          sessionStorage.setItem(`practice_session_${sessionId}`, JSON.stringify(data))
          setSessionData(data)
          setLoading(false)
        }
      } catch (err) {
        console.error("Failed to load practice session:", err)
        if (isMounted) {
          router.push(basePath)
        }
      }
    }

    loadSession()

    return () => {
      isMounted = false
    }
  }, [sessionId, router])

  const endSession = async (reason: "completed" | "exited" | "abandoned"): Promise<any | null> => {
    if (hasEndedRef.current || !sessionId) return null
    const pending = pendingAbandonTimers.get(sessionId)
    if (pending !== undefined) {
      window.clearTimeout(pending)
      pendingAbandonTimers.delete(sessionId)
    }
    hasEndedRef.current = true
    let endData: any = null
    try {
      const res = await fetch("/api/practice/session/end", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_id: Number(sessionId), exit_reason: reason }),
        keepalive: true,
      })
      if (res.ok) {
        endData = await res.json().catch(() => null)
      }
    } catch (e) {
      console.error("Failed to end session:", e)
    }
    sessionStorage.removeItem(`practice_session_${sessionId}`)
    return endData
  }

  // End session on genuine navigation away / tab close (deferred so React StrictMode remounts cancel it)
  useEffect(() => {
    if (!sessionId) return

    const existingTimer = pendingAbandonTimers.get(sessionId)
    if (existingTimer !== undefined) {
      window.clearTimeout(existingTimer)
      pendingAbandonTimers.delete(sessionId)
    }

    const handlePageHide = () => {
      if (!hasEndedRef.current) {
        endSession("abandoned")
      }
    }
    window.addEventListener("pagehide", handlePageHide)

    return () => {
      window.removeEventListener("pagehide", handlePageHide)
      if (!hasEndedRef.current) {
        const timer = window.setTimeout(() => {
          pendingAbandonTimers.delete(sessionId)
          if (!hasEndedRef.current) {
            endSession("abandoned")
          }
        }, 300)
        pendingAbandonTimers.set(sessionId, timer)
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId])

  /**
   * Adapter: submit a student answer to the server.
   * Called by every Fable question screen's onAnswer/onCheck handler.
   */
  const handleAnswer = async (answer: any): Promise<{ is_correct: boolean; correct_answer: any }> => {
    if (!sessionData) throw new Error("No session data")
    const question = sessionData.questions[currentIndex]

    const res = await fetch("/api/practice/answer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        session_id: Number(sessionId),
        question_id: question.id,
        student_answer: answer,
      }),
    })

    if (res.status === 401) {
      router.push(`/auth/login?redirectTo=${encodeURIComponent(basePath)}`)
      throw new Error("Please log in again")
    }
    if (!res.ok) throw new Error("Failed to submit answer")
    const result = await res.json()
    // Count each question once for the end-of-session score
    if (!answeredIdsRef.current.has(question.id)) {
      answeredIdsRef.current.add(question.id)
      setScore((s) => ({ correct: s.correct + (result.is_correct ? 1 : 0), answered: s.answered + 1 }))
    }
    return result
  }

  const handleNext = async () => {
    if (currentIndex + 1 >= (sessionData?.total_questions || 0)) {
      setCompleted(true)
      setCompleting(true)
      const endData = await endSession("completed")
      if (Array.isArray(endData?.review)) {
        setReviewItems(endData.review)
      }
      setCompleting(false)
    } else {
      setCurrentIndex((prev) => prev + 1)
    }
  }

  const handleExit = () => {
    setShowExitConfirm(true)
  }

  const confirmExit = async () => {
    await endSession("exited")
    router.push(basePath)
  }

  const handlePracticeAgain = async () => {
    if (!sessionData) return
    // Start a new session for the same unit
    try {
      const res = await fetch("/api/practice/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ unit_id: sessionData.unit.id }),
      })
      if (!res.ok) throw new Error("Failed to start new session")
      const data = await res.json()
      sessionStorage.setItem(`practice_session_${data.session_id}`, JSON.stringify(data))
      // Navigate to the new session
      window.location.href = `${basePath}/play?session=${data.session_id}`
    } catch {
      router.push(basePath)
    }
  }

  // ── Loading ──────────────────────────────────────────────
  if (loading) {
    return (
      <main className="min-h-screen bg-gradient-to-b from-sky-50 via-white to-amber-50 flex items-center justify-center">
        <div className="text-center">
          <div className="text-5xl animate-spin mb-4">⏳</div>
          <p className="text-lg text-slate-600 font-bold">Loading practice session...</p>
        </div>
      </main>
    )
  }

  // ── Completed ────────────────────────────────────────────
  if (completed && sessionData) {
    return (
      <PracticeCompleteScreen
        unit={sessionData.unit}
        correct={score.correct}
        answered={score.answered}
        reviewItems={reviewItems}
        reviewLoading={completing}
        onPracticeAgain={handlePracticeAgain}
        onBackToUnits={() => router.push(basePath)}
      />
    )
  }

  // ── Active session ───────────────────────────────────────
  if (!sessionData) return null
  const currentQuestion = sessionData.questions?.[currentIndex]
  if (!currentQuestion) return null

  // Exit confirmation overlay
  const exitOverlay = showExitConfirm && (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div className="w-full max-w-sm rounded-3xl border-2 border-dashed border-slate-800 bg-amber-50 p-6 text-center shadow-xl">
        <p className="text-3xl mb-3" aria-hidden="true">🚪</p>
        <p className="text-base font-extrabold text-amber-800 mb-4">
          Are you sure you want to exit? Your progress in this session will be saved.
        </p>
        <div className="flex gap-3 justify-center">
          <button
            onClick={confirmExit}
            className="rounded-full bg-gradient-to-r from-red-500 to-orange-500 px-6 py-3 text-sm font-extrabold text-white shadow-md"
          >
            Yes, Exit
          </button>
          <button
            onClick={() => setShowExitConfirm(false)}
            className="rounded-full border-2 border-slate-300 bg-white px-6 py-3 text-sm font-extrabold text-slate-700"
          >
            Continue Practicing
          </button>
        </div>
      </div>
    </div>
  )

  // ── Question type dispatch ───────────────────────────────
  const qProps = {
    questionNumber: currentIndex + 1,
    totalQuestions: sessionData.total_questions,
    topicLabel: formatPracticeTopicLabel(sessionData.unit),
    onExit: handleExit,
    onNext: handleNext,
  }

  let questionScreen: React.ReactNode = null

  switch (currentQuestion.question_type) {
    case "mcq":
      questionScreen = (
        <MCQQuestionScreen
          key={currentQuestion.id}
          question={currentQuestion as any}
          onAnswer={handleAnswer}
          {...qProps}
        />
      )
      break

    case "truefalse":
      // Render truefalse as MCQ with True/False options
      questionScreen = (
        <MCQQuestionScreen
          key={currentQuestion.id}
          question={{
            ...currentQuestion,
            options: ["True", "False"],
          } as any}
          onAnswer={(selectedOption: string) => handleAnswer(selectedOption === "True")}
          {...qProps}
        />
      )
      break

    case "fill":
      questionScreen = (
        <FillBlankQuestionScreen
          key={currentQuestion.id}
          question={currentQuestion as any}
          onAnswer={handleAnswer}
          {...qProps}
        />
      )
      break

    case "reorder":
      questionScreen = (
        <OrderingQuestionScreen
          key={currentQuestion.id}
          question={currentQuestion as any}
          onAnswer={handleAnswer}
          {...qProps}
        />
      )
      break

    case "matching":
      questionScreen = (
        <MatchingQuestionScreen
          key={currentQuestion.id}
          question={currentQuestion as any}
          onAnswer={handleAnswer}
          {...qProps}
        />
      )
      break

    default:
      questionScreen = (
        <main className="min-h-screen bg-gradient-to-b from-sky-50 via-white to-amber-50 flex items-center justify-center">
          <div className="text-center">
            <p className="text-xl font-bold text-red-600">
              Unknown question type: {currentQuestion.question_type}
            </p>
            <button onClick={handleNext} className="mt-4 rounded-full bg-blue-500 px-6 py-3 text-white font-bold">
              Skip →
            </button>
          </div>
        </main>
      )
  }

  return (
    <>
      {exitOverlay}
      <QuestionErrorBoundary
        key={`error_boundary_${currentQuestion.id}_${currentIndex}`}
        fallback={
          <main className="min-h-screen bg-gradient-to-b from-sky-50 via-white to-amber-50 flex items-center justify-center p-6">
            <div className="text-center max-w-md bg-white p-8 rounded-3xl shadow-xl border border-slate-200">
              <p className="text-4xl mb-3">⚠️</p>
              <h2 className="text-xl font-bold text-slate-800 mb-2">Question Display Issue</h2>
              <p className="text-slate-500 text-sm mb-6">
                This question could not be displayed properly. Click below to continue to the next question.
              </p>
              <button
                onClick={handleNext}
                className="w-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-600 px-6 py-3.5 text-base font-bold text-white shadow-md hover:scale-[1.02] transition-all"
              >
                Skip to Next Question 🚀
              </button>
            </div>
          </main>
        }
      >
        {questionScreen}
      </QuestionErrorBoundary>
      {currentQuestion.is_review && (
        <div className="pointer-events-none fixed bottom-3 left-1/2 z-40 -translate-x-1/2 rounded-full border border-amber-300 bg-amber-100/95 px-4 py-1.5 text-xs font-extrabold text-amber-900 shadow-md">
          {"\uD83D\uDD01"} Review: you missed this one last time
        </div>
      )}
    </>
  )
}

export default function PracticePlayer({ basePath }: { basePath: string }) {
  return (
    <Suspense fallback={
      <main className="min-h-screen flex items-center justify-center bg-gradient-to-br from-indigo-100 to-purple-100">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600 mx-auto mb-4" />
          <p className="text-lg text-indigo-700 font-medium">Loading practice session...</p>
        </div>
      </main>
    }>
      <PracticePlayContent basePath={basePath} />
    </Suspense>
  )
}
