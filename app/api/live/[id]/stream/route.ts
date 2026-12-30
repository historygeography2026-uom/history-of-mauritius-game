import { NextResponse } from "next/server"
import { getActiveStudent } from "@/lib/session-user"
import { verifyAdminToken } from "@/lib/admin-auth"
import { getRoom, subscribe, playerFor, type SubRole } from "@/lib/live/hub"
import { parseSessionId } from "@/lib/live/route-utils"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/**
 * GET /api/live/[id]/stream?pin=123456            (student: player or spectator)
 * GET /api/live/[id]/stream?role=host              (admin cookie)
 *
 * Server-Sent Events. Sends a full "snapshot" first, then live events.
 * Headers disable buffering/compression so events arrive immediately on Render.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: rawId } = await params
  const id = parseSessionId(rawId)
  if (!id) return NextResponse.json({ error: "Invalid session" }, { status: 400 })
  const url = new URL(request.url)
  const wantsHost = url.searchParams.get("role") === "host"

  let role: SubRole
  let userId: number | null = null
  const room = await getRoom(id)
  if (!room) return NextResponse.json({ error: "Live quiz not found" }, { status: 404 })

  if (wantsHost) {
    const authError = verifyAdminToken(request)
    if (authError) return authError
    role = "host"
  } else {
    const student = await getActiveStudent()
    if (!student) return NextResponse.json({ error: "Please log in." }, { status: 401 })
    if (room.meta.requirePin && url.searchParams.get("pin") !== room.meta.pin) {
      return NextResponse.json({ error: "Invalid PIN" }, { status: 403 })
    }
    userId = student.id
    role = playerFor(room, student.id) ? "player" : "spectator"
  }

  const encoder = new TextEncoder()
  let unsubscribe: (() => void) | null = null
  let ping: ReturnType<typeof setInterval> | null = null
  let closed = false

  const stream = new ReadableStream({
    start(controller) {
      const close = () => {
        if (closed) return
        closed = true
        if (ping) clearInterval(ping)
        unsubscribe?.()
        try {
          controller.close()
        } catch {}
      }
      const send = (event: string, data: unknown) => {
        if (closed) return
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`))
        } catch {
          close()
        }
      }
      // Ask the browser to retry quickly if the connection drops
      controller.enqueue(encoder.encode(`retry: 2000\n\n`))
      unsubscribe = subscribe(room, role, userId, send, close)
      ping = setInterval(() => send("tick", { now: Date.now() }), 15_000)
      request.signal.addEventListener("abort", close)
    },
    cancel() {
      closed = true
      if (ping) clearInterval(ping)
      unsubscribe?.()
    },
  })

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  })
}
