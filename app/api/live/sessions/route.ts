import { pool } from "@/lib/db"
import { ensureSchema } from "@/lib/schema"
import { getActiveStudent } from "@/lib/session-user"
import { isLiveEnabled, noStore, liveError } from "@/lib/live/route-utils"
import { buildTopicLabel } from "@/lib/live/questions"
import { onlineCount } from "@/lib/live/presence"
import { touchHub } from "@/lib/live/hub"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/**
 * GET /api/live/sessions
 * Public live / upcoming sessions, recent public results, and the student's own past results.
 */
export async function GET() {
  try {
    await ensureSchema()
    touchHub()
    const enabled = await isLiveEnabled()
    const student = await getActiveStudent()

    const upcoming = enabled
      ? (
          await pool.query(
            `SELECT s.id, s.pin, s.title, s.format, s.require_pin, s.status, s.scheduled_at, s.lobby_open_minutes,
                    s.max_players, s.unit_ids, s.question_seconds, cardinality(s.question_ids) AS total_questions,
                    (SELECT COUNT(*)::int FROM live_players p WHERE p.session_id = s.id AND NOT p.removed) AS players
               FROM live_sessions s
              WHERE s.visibility = 'public' AND s.status IN ('scheduled','lobby','live')
              ORDER BY (s.status = 'live') DESC, s.scheduled_at ASC
              LIMIT 20`
          )
        ).rows
      : []

    const recent = enabled
      ? (
          await pool.query(
            `SELECT s.id, s.pin, s.title, s.format, s.ended_at, s.unit_ids,
                    (SELECT COUNT(*)::int FROM live_players p WHERE p.session_id = s.id AND NOT p.removed) AS players,
                    (SELECT json_agg(t) FROM (
                       SELECT p.display_name AS name, p.avatar, p.score, p.final_rank AS rank
                         FROM live_players p
                        WHERE p.session_id = s.id AND NOT p.removed AND p.final_rank IS NOT NULL
                        ORDER BY p.final_rank LIMIT 3) t) AS top3
               FROM live_sessions s
              WHERE s.visibility = 'public' AND s.status = 'ended' AND s.ended_at > NOW() - interval '60 days'
              ORDER BY s.ended_at DESC
              LIMIT 10`
          )
        ).rows
      : []

    const mine = student
      ? (
          await pool.query(
            `SELECT s.id, s.pin, s.title, s.ended_at, s.gift_type, p.score, p.final_rank AS rank,
                    p.gift_collected_at IS NOT NULL AS gift_collected,
                    (SELECT COUNT(*)::int FROM live_players x WHERE x.session_id = s.id AND NOT x.removed) AS players
               FROM live_players p JOIN live_sessions s ON s.id = p.session_id
              WHERE p.user_id = $1 AND s.status = 'ended' AND NOT p.removed
              ORDER BY s.ended_at DESC LIMIT 20`,
            [student.id]
          )
        ).rows
      : []

    const labelCache = new Map<string, string>()
    const label = async (ids: any[]) => {
      const key = (ids || []).join(",")
      if (!labelCache.has(key)) labelCache.set(key, await buildTopicLabel((ids || []).map(Number)))
      return labelCache.get(key)!
    }

    return noStore({
      enabled,
      loggedIn: !!student,
      online: onlineCount(),
      upcoming: await Promise.all(
        upcoming.map(async (s: any) => ({
          id: Number(s.id),
          pin: s.pin,
          title: s.title,
          format: s.format,
          requirePin: s.require_pin !== false,
          status: s.status,
          scheduledAt: s.scheduled_at,
          lobbyOpensAt: new Date(new Date(s.scheduled_at).getTime() - Number(s.lobby_open_minutes) * 60_000).toISOString(),
          players: s.players,
          maxPlayers: s.max_players,
          totalQuestions: Number(s.total_questions) || 0,
          questionSeconds: s.question_seconds,
          topic: await label(s.unit_ids),
        }))
      ),
      recent: await Promise.all(
        recent.map(async (s: any) => ({
          id: Number(s.id),
          pin: s.pin,
          title: s.title,
          format: s.format,
          endedAt: s.ended_at,
          players: s.players,
          top3: s.top3 || [],
          topic: await label(s.unit_ids),
        }))
      ),
      mine: mine.map((s: any) => ({
        id: Number(s.id),
        pin: s.pin,
        title: s.title,
        endedAt: s.ended_at,
        score: s.score,
        rank: s.rank,
        players: s.players,
        giftType: s.gift_type,
        giftCollected: s.gift_collected,
      })),
    })
  } catch (e) {
    return liveError(e)
  }
}
