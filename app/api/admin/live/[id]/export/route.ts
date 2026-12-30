import { NextResponse } from "next/server"
import { verifyAdminToken } from "@/lib/admin-auth"
import { getRoom, roomPlayers, hostStats } from "@/lib/live/hub"
import { parseSessionId, liveError } from "@/lib/live/route-utils"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/** Neutralise spreadsheet formulas (same rule as the other admin exports). */
function cell(v: unknown): string {
  let s = v == null ? "" : String(v)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return `"${s.replace(/"/g, '""')}"`
}

/** GET /api/admin/live/[id]/export - results CSV (opens in Excel, UTF-8 BOM). */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const authError = verifyAdminToken(request)
  if (authError) return authError
  const id = parseSessionId((await params).id)
  if (!id) return NextResponse.json({ error: "Invalid session" }, { status: 400 })
  try {
    const room = await getRoom(id)
    if (!room) return NextResponse.json({ error: "Not found" }, { status: 404 })
    const lines: string[] = []
    lines.push([cell("Session"), cell(room.meta.title), cell("PIN"), cell(room.meta.pin), cell("Topic"), cell(room.meta.topicLabel)].join(","))
    lines.push("")
    lines.push(["Rank", "Name", "Score", "Correct", "Answered", "Removed"].map(cell).join(","))
    for (const p of roomPlayers(room)) {
      lines.push([p.rank ?? "", p.name, p.score, p.correct, p.answered, p.removed ? "yes" : ""].map(cell).join(","))
    }
    lines.push("")
    lines.push(["Question #", "Question", "Answered", "Correct", "Accuracy %"].map(cell).join(","))
    for (const q of hostStats(room)) {
      lines.push(
        [q.index + 1, q.text, q.answered, q.correct, q.answered ? Math.round((q.correct / q.answered) * 100) : ""].map(cell).join(",")
      )
    }
    const csv = "\uFEFF" + lines.join("\r\n")
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="live-quiz-${room.meta.pin}.csv"`,
        "Cache-Control": "no-store",
      },
    })
  } catch (e) {
    return liveError(e)
  }
}
