import { NextResponse } from "next/server"
import { getActiveStudent } from "@/lib/session-user"
import { checkRateLimit } from "@/lib/rate-limit"
import { getRoomByPin, joinRoom } from "@/lib/live/hub"
import { liveError, noStore } from "@/lib/live/route-utils"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/** POST /api/live/join { pin, avatar? } */
export async function POST(request: Request) {
  const student = await getActiveStudent()
  if (!student) {
    return NextResponse.json({ error: "Please log in to join a Live Quiz.", code: "login" }, { status: 401 })
  }
  if (!checkRateLimit(`live-join:${student.id}`, 15, 60_000)) {
    return NextResponse.json({ error: "Too many tries. Please wait a minute." }, { status: 429 })
  }
  try {
    const body = await request.json().catch(() => ({}))
    const pin = String(body?.pin ?? "").replace(/\D/g, "")
    if (pin.length !== 6) return NextResponse.json({ error: "Enter the 6-digit PIN." }, { status: 400 })
    const room = await getRoomByPin(pin)
    if (!room) return NextResponse.json({ error: "No live quiz found with this PIN.", code: "not_found" }, { status: 404 })
    const result = await joinRoom(room, { id: student.id, name: student.name }, typeof body?.avatar === "string" ? body.avatar : undefined)
    return noStore({ sessionId: room.id, pin: room.meta.pin, ...result })
  } catch (e) {
    return liveError(e)
  }
}
