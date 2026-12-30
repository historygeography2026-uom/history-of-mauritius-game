import { NextResponse } from "next/server"
import { getActiveStudent } from "@/lib/session-user"
import { getRoom, getRoomQuestions, getRoomAnswersFor, playerFor } from "@/lib/live/hub"
import { liveError, noStore, parseSessionId } from "@/lib/live/route-utils"
import type { QuizReviewItem } from "@/lib/quiz-review-types"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/** GET /api/live/[id]/review - personal answer review, only once the session has ended. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const student = await getActiveStudent()
  if (!student) return NextResponse.json({ error: "Please log in." }, { status: 401 })
  const id = parseSessionId((await params).id)
  if (!id) return NextResponse.json({ error: "Invalid session" }, { status: 400 })
  try {
    const room = await getRoom(id)
    if (!room) return NextResponse.json({ error: "Live quiz not found" }, { status: 404 })
    if (room.status !== "ended" && room.phase !== "podium") {
      return NextResponse.json({ error: "The review opens when the quiz ends." }, { status: 409 })
    }
    if (!playerFor(room, student.id)) return noStore({ items: [] })
    const answers = getRoomAnswersFor(room, student.id)
    const items: QuizReviewItem[] = getRoomQuestions(room).map((q, i) => {
      const a = answers[i]
      return {
        questionNumber: i + 1,
        questionType: q.type,
        questionText: q.text,
        imageUrl: q.imageUrl,
        isCorrect: a ? a.isCorrect : null,
        studentAnswerText: a ? q.options[a.choice] ?? "-" : "No answer",
        correctAnswerText: q.options[q.correctIndex] ?? "-",
        note: a ? `+${a.points} points` : "Time ran out",
      }
    })
    return noStore({ items })
  } catch (e) {
    return liveError(e)
  }
}
