import { cleanFillAnswers } from "@/lib/fill-answers"
import type { QuizReviewItem } from "@/lib/quiz-review-types"

export interface GameAnsweredRecord {
  stars: number
  title: string
  type: string
  isCorrect?: boolean
  studentAnswer?: unknown
}

/**
 * Formats all Game Mode level questions plus recorded player responses into QuizReviewItem rows.
 */
export function buildGameReviewItems(
  mixedQuestions: any[],
  answeredQuestions: Record<number, GameAnsweredRecord>
): QuizReviewItem[] {
  return (mixedQuestions || []).map((q, index) => {
    const rec = answeredQuestions?.[index]
    const type = String(q?.type || "mcq")
    const questionText = String(q?.question || q?.title || `Question ${index + 1}`)
    const imageUrl = q?.image || null

    let isCorrect: boolean | null =
      rec !== undefined ? (typeof rec.isCorrect === "boolean" ? rec.isCorrect : rec.stars > 0) : null
    let studentAnswerText = "Not answered"
    let studentAnswerList: string[] | undefined
    let correctAnswerText = ""
    let correctAnswerList: string[] | undefined
    let note: string | undefined

    const studentAnswer = rec?.studentAnswer

    if (type === "mcq") {
      const options: string[] = Array.isArray(q?.options) ? q.options : []
      const correctIdx = Math.max(0, Number(q?.correct || 1) - 1)
      correctAnswerText = String(options[correctIdx] ?? "").trim()
      if (studentAnswer !== undefined && studentAnswer !== null) {
        studentAnswerText = String(studentAnswer).trim() || "Not answered"
      }
    } else if (type === "truefalse") {
      const isTrue = q?.correct === true || q?.correct === "true"
      correctAnswerText = isTrue ? "True" : "False"
      if (q?.explanation) {
        note = String(q.explanation)
      }
      if (typeof studentAnswer === "boolean") {
        studentAnswerText = studentAnswer ? "True" : "False"
      } else if (studentAnswer !== undefined && studentAnswer !== null) {
        studentAnswerText = String(studentAnswer).toLowerCase() === "true" ? "True" : "False"
      }
    } else if (type === "fill") {
      const accepted = cleanFillAnswers(
        Array.isArray(q?.answers) && q.answers.length > 0 ? q.answers : [q?.answer]
      )
      correctAnswerText = accepted[0] || String(q?.answer || "")
      if (accepted.length > 1) {
        note = `Also accepted: ${accepted.slice(1).join(" | ")}`
      }
      if (studentAnswer !== undefined && studentAnswer !== null) {
        studentAnswerText = String(studentAnswer).trim() || "Not answered"
      }
    } else if (type === "matching") {
      const pairs: Array<{ left?: unknown; right?: unknown }> = Array.isArray(q?.pairs) ? q.pairs : []
      correctAnswerList = pairs.map((p) => `${String(p?.left ?? "").trim()} → ${String(p?.right ?? "").trim()}`)
      correctAnswerText = correctAnswerList.join(", ")

      if (rec !== undefined) {
        const matchObj =
          studentAnswer && typeof studentAnswer === "object" ? (studentAnswer as any) : null
        const wrongCount = Array.isArray(matchObj?.wrong_pairs) ? matchObj.wrong_pairs.length : 0
        if (matchObj?.gave_up) {
          isCorrect = false
          studentAnswerText = "Skipped"
        } else {
          studentAnswerText =
            wrongCount > 0
              ? `Matched all pairs (${wrongCount} wrong ${wrongCount === 1 ? "attempt" : "attempts"} along the way)`
              : "All pairs matched correctly"
        }
      }
    } else if (type === "reorder") {
      const rawCorrect = Array.isArray(q?.correct) ? q.correct : []
      const orderedCorrect = rawCorrect.map((item: any) =>
        typeof item === "string" ? item : String(item?.event || item?.text || "").trim()
      )
      correctAnswerList = orderedCorrect
      correctAnswerText = orderedCorrect.join(" → ")
      if (Array.isArray(studentAnswer) && studentAnswer.length > 0) {
        const orderedStudent = studentAnswer.map((item: any) => String(item ?? "").trim())
        studentAnswerList = orderedStudent
        studentAnswerText = orderedStudent.join(" → ")
      }
    }

    return {
      questionNumber: index + 1,
      questionType: type,
      questionText,
      imageUrl,
      isCorrect,
      studentAnswerText,
      studentAnswerList,
      correctAnswerText,
      correctAnswerList,
      note,
      starsEarned: rec?.stars,
    }
  })
}
