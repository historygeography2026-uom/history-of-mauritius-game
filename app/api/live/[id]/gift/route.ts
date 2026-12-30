import { NextResponse } from "next/server"
import { getActiveStudent } from "@/lib/session-user"
import { getRoom, collectGift } from "@/lib/live/hub"
import { liveError, noStore, parseSessionId } from "@/lib/live/route-utils"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/** POST /api/live/[id]/gift - collect the admin-defined gift (once per player). */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const student = await getActiveStudent()
  if (!student) return NextResponse.json({ error: "Please log in." }, { status: 401 })
  const id = parseSessionId((await params).id)
  if (!id) return NextResponse.json({ error: "Invalid session" }, { status: 400 })
  try {
    const room = await getRoom(id)
    if (!room) return NextResponse.json({ error: "Live quiz not found" }, { status: 404 })
    return noStore(await collectGift(room, student.id))
  } catch (e) {
    return liveError(e)
  }
}
