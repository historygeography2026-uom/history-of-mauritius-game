import { NextResponse } from "next/server"
import { getActiveStudent } from "@/lib/session-user"
import { getRoom, addReaction } from "@/lib/live/hub"
import { liveError, noStore, parseSessionId } from "@/lib/live/route-utils"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/** POST /api/live/[id]/react { emoji } - end-of-quiz floating emoji reaction. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const student = await getActiveStudent()
  if (!student) return NextResponse.json({ error: "Please log in." }, { status: 401 })
  const id = parseSessionId((await params).id)
  if (!id) return NextResponse.json({ error: "Invalid session" }, { status: 400 })
  try {
    const body = await request.json().catch(() => ({}))
    const room = await getRoom(id)
    if (!room) return NextResponse.json({ error: "Live quiz not found" }, { status: 404 })
    return noStore(addReaction(room, student.id, String(body?.emoji ?? "")))
  } catch (e) {
    return liveError(e)
  }
}
