import { NextResponse } from "next/server"
import { pool } from "@/lib/db"
import { ensureSchema } from "@/lib/schema"
import { verifyAdminToken, getAdminSessionPayload } from "@/lib/admin-auth"
import { pickLiveQuestionIds } from "@/lib/live/questions"
import { normaliseSessionInput } from "@/lib/live/admin-input"
import { liveRoomsSummary, touchHub } from "@/lib/live/hub"
import { isLiveEnabled, liveError, noStore } from "@/lib/live/route-utils"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/** GET /api/admin/live - all sessions (latest first) + feature status. */
export async function GET(request: Request) {
  const authError = verifyAdminToken(request)
  if (authError) return authError
  try {
    await ensureSchema()
    touchHub()
    const res = await pool.query(
      `SELECT s.id, s.pin, s.title, s.format, s.visibility, s.require_pin, s.status, s.phase, s.pacing, s.grade,
              s.scheduled_at, s.started_at, s.ended_at, s.max_players, s.question_seconds, s.break_seconds,
              s.lobby_open_minutes, s.read_seconds, s.show_answers, s.gift_type, s.gift_scope, s.gift_payload,
              s.unit_ids, s.double_final, s.streak_bonus,
              cardinality(s.question_ids) AS total_questions,
              (SELECT COUNT(*)::int FROM live_players p WHERE p.session_id = s.id AND NOT p.removed) AS players
         FROM live_sessions s
        ORDER BY (s.status IN ('live','lobby')) DESC, s.scheduled_at DESC
        LIMIT 150`
    )
    const memory = new Map(liveRoomsSummary().map((r) => [r.id, r]))
    return noStore({
      enabled: await isLiveEnabled(),
      sessions: res.rows.map((s: any) => ({
        ...s,
        id: Number(s.id),
        unit_ids: (s.unit_ids || []).map(Number),
        total_questions: Number(s.total_questions) || 0,
        connected: memory.get(Number(s.id))?.connected ?? 0,
        status: memory.get(Number(s.id))?.status ?? s.status,
        phase: memory.get(Number(s.id))?.phase ?? s.phase,
      })),
    })
  } catch (e) {
    return liveError(e)
  }
}

/** POST /api/admin/live - create a session (questions are picked and frozen now). */
export async function POST(request: Request) {
  const authError = verifyAdminToken(request)
  if (authError) return authError
  try {
    await ensureSchema()
    const body = await request.json().catch(() => ({}))
    let input
    try {
      input = await normaliseSessionInput(body)
    } catch (err: any) {
      return NextResponse.json({ error: err.message }, { status: 400 })
    }
    const { ids, available } = await pickLiveQuestionIds(input.unitIds, input.questionCount, input.types)
    if (ids.length < Math.min(3, input.questionCount)) {
      return NextResponse.json(
        { error: `Only ${available} suitable MCQ / True-False questions found in these units. Choose more units.` },
        { status: 400 }
      )
    }
    const admin = getAdminSessionPayload(request)
    for (let attempt = 0; attempt < 8; attempt++) {
      const pin = String(100000 + Math.floor(Math.random() * 900000))
      try {
        const res = await pool.query(
          `INSERT INTO live_sessions
             (pin, title, format, visibility, require_pin, grade, unit_ids, question_ids, question_seconds, break_seconds,
              lobby_open_minutes, read_seconds, max_players, pacing, show_answers, double_final, streak_bonus,
              gift_type, gift_scope, gift_payload, scheduled_at, created_by, status, phase)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,'lobby','lobby')
           RETURNING id, pin`,
          [
            pin,
            input.title,
            input.format,
            input.visibility,
            input.requirePin,
            input.grade,
            input.unitIds,
            ids,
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
            admin?.username ?? null,
          ]
        )
        touchHub()
        return noStore({
          id: Number(res.rows[0].id),
          pin: res.rows[0].pin,
          questionCount: ids.length,
          warning: ids.length < input.questionCount ? `Only ${ids.length} suitable questions were available.` : undefined,
        })
      } catch (err: any) {
        if (err?.code === "23505") continue // PIN collision, try another
        throw err
      }
    }
    return NextResponse.json({ error: "Could not create a unique PIN. Try again." }, { status: 500 })
  } catch (e) {
    return liveError(e)
  }
}
