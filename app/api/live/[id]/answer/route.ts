import { NextResponse } from "next/server"
import { getActiveStudent } from "@/lib/session-user"
import { checkRateLimit } from "@/lib/rate-limit"
import { getRoom, submitAnswer } from "@/lib/live/hub"
import { liveError, noStore, parseSessionId } from "@/lib/live/route-utils"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/**
 * POST /api/live/[id]/answer { questionIndex, choice }
 * Locks the answer. The response never says whether it was correct -
 * correctness is only revealed to everyone after the timer ends.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const student = await getActiveStudent()
  if (!student) return NextResponse.json({ error: "Please log in." }, { status: 401 })
  const id = parseSessionId((await params).id)
  if (!id) return NextResponse.json({ error: "Invalid session" }, { status: 400 })
  if (!checkRateLimit(`live-ans:${student.id}`, 30, 60_000)) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 })
  }
  try {
    const body = await request.json().catch(() => ({}))
    const room = await getRoom(id)
    if (!room) return NextResponse.json({ error: "Live quiz not found" }, { status: 404 })
    const result = await submitAnswer(room, student.id, Number(body?.questionIndex), Number(body?.choice))
    return noStore(result)
  } catch (e) {
    return liveError(e)
  }
}
