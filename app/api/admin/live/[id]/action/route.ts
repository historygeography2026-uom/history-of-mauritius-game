import { NextResponse } from "next/server"
import { verifyAdminToken } from "@/lib/admin-auth"
import { getRoom, hostAction, type HostAction } from "@/lib/live/hub"
import { liveError, noStore, parseSessionId } from "@/lib/live/route-utils"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const ACTIONS: HostAction[] = ["open_lobby", "start", "pause", "resume", "extend", "reveal_now", "next", "end", "cancel", "remove_player"]

/** POST /api/admin/live/[id]/action { action, playerId? } - host controls. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const authError = verifyAdminToken(request)
  if (authError) return authError
  const id = parseSessionId((await params).id)
  if (!id) return NextResponse.json({ error: "Invalid session" }, { status: 400 })
  try {
    const body = await request.json().catch(() => ({}))
    const action = body?.action as HostAction
    if (!ACTIONS.includes(action)) return NextResponse.json({ error: "Unknown action" }, { status: 400 })
    const room = await getRoom(id)
    if (!room) return NextResponse.json({ error: "Not found" }, { status: 404 })
    await hostAction(room, action, { playerId: Number(body?.playerId) })
    return noStore({ ok: true, status: room.status, phase: room.phase })
  } catch (e) {
    return liveError(e)
  }
}
