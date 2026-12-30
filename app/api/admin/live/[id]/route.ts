import { NextResponse } from "next/server"
import { pool } from "@/lib/db"
import { ensureSchema } from "@/lib/schema"
import { verifyAdminToken } from "@/lib/admin-auth"
import { pickLiveQuestionIds } from "@/lib/live/questions"
import { normaliseSessionInput } from "@/lib/live/admin-input"
import { forgetRoom, getRoom, hostStats, roomPlayers } from "@/lib/live/hub"
import { liveError, noStore, parseSessionId } from "@/lib/live/route-utils"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

type Ctx = { params: Promise<{ id: string }> }

/** GET /api/admin/live/[id] - players + per-question accuracy. */
export async function GET(request: Request, { params }: Ctx) {
  const authError = verifyAdminToken(request)
  if (authError) return authError
  const id = parseSessionId((await params).id)
  if (!id) return NextResponse.json({ error: "Invalid session" }, { status: 400 })
  try {
    const room = await getRoom(id)
    if (!room) return NextResponse.json({ error: "Not found" }, { status: 404 })
    return noStore({ meta: room.meta, status: room.status, players: roomPlayers(room), questions: hostStats(room) })
  } catch (e) {
    return liveError(e)
  }
}

/** PATCH /api/admin/live/[id] - edit a session that has not opened yet. */
export async function PATCH(request: Request, { params }: Ctx) {
  const authError = verifyAdminToken(request)
  if (authError) return authError
  const id = parseSessionId((await params).id)
  if (!id) return NextResponse.json({ error: "Invalid session" }, { status: 400 })
  try {
    await ensureSchema()
    const cur = await pool.query(
      `SELECT status, unit_ids, question_ids,
              (SELECT COUNT(*)::int FROM live_players p WHERE p.session_id = live_sessions.id AND NOT p.removed) AS players
         FROM live_sessions WHERE id = $1`,
      [id]
    )
    if (!cur.rows[0]) return NextResponse.json({ error: "Not found" }, { status: 404 })
    if (!["scheduled", "lobby"].includes(cur.rows[0].status)) {
      return NextResponse.json({ error: "Only sessions that have not started yet can be edited." }, { status: 409 })
    }
    const body = await request.json().catch(() => ({}))
    let input
    try {
      input = await normaliseSessionInput(body)
    } catch (err: any) {
      return NextResponse.json({ error: err.message }, { status: 400 })
    }
    // Re-pick questions only when the units or count changed (or admin asked for a reshuffle)
    const oldUnits = (cur.rows[0].unit_ids || []).map(Number).sort().join(",")
    const oldCount = (cur.rows[0].question_ids || []).length
    let questionIds: number[] = (cur.rows[0].question_ids || []).map(Number)
    if (body?.reshuffle || oldUnits !== [...input.unitIds].sort().join(",") || oldCount !== input.questionCount) {
      const picked = await pickLiveQuestionIds(input.unitIds, input.questionCount, input.types)
      if (picked.ids.length < Math.min(3, input.questionCount)) {
        return NextResponse.json({ error: `Only ${picked.available} suitable questions found. Choose more units.` }, { status: 400 })
      }
      questionIds = picked.ids
    }
    await pool.query(
      `UPDATE live_sessions SET title=$2, format=$3, visibility=$4, require_pin=$5, grade=$6, unit_ids=$7, question_ids=$8,
              question_seconds=$9, break_seconds=$10, lobby_open_minutes=$11, read_seconds=$12, max_players=$13,
              pacing=$14, show_answers=$15, double_final=$16, streak_bonus=$17, gift_type=$18, gift_scope=$19,
              gift_payload=$20, scheduled_at=$21
        WHERE id = $1 AND status IN ('scheduled','lobby')`,
      [
        id,
        input.title,
        input.format,
        input.visibility,
        input.requirePin,
        input.grade,
        input.unitIds,
        questionIds,
        input.questionSeconds,
        input.breakSeconds,
        input.lobbyOpenMinutes,
        input.readSeconds,
        input.maxPlayers,
        input.pacing,
        input.showAnswers,
        input.doubleFinal,
        input.streakBonus,
        input.giftType,
        input.giftScope,
        input.giftPayload ? JSON.stringify(input.giftPayload) : null,
        input.scheduledAt,
      ]
    )
    forgetRoom(id)
    return noStore({ ok: true, questionCount: questionIds.length })
  } catch (e) {
    return liveError(e)
  }
}

/** DELETE /api/admin/live/[id] - delete a session that is not running. */
export async function DELETE(request: Request, { params }: Ctx) {
  const authError = verifyAdminToken(request)
  if (authError) return authError
  const id = parseSessionId((await params).id)
  if (!id) return NextResponse.json({ error: "Invalid session" }, { status: 400 })
  try {
    await ensureSchema()
    const room = await getRoom(id)
    if (room && (room.status === "live" || room.status === "lobby")) {
      return NextResponse.json({ error: "Cancel or end the session before deleting it." }, { status: 409 })
    }
    forgetRoom(id)
    await pool.query(`DELETE FROM live_sessions WHERE id = $1`, [id])
    return noStore({ ok: true })
  } catch (e) {
    return liveError(e)
  }
}
