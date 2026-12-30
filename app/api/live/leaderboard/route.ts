import { pool } from "@/lib/db"
import { ensureSchema } from "@/lib/schema"
import { buildTopicLabel } from "@/lib/live/questions"
import { liveError, noStore } from "@/lib/live/route-utils"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/**
 * GET /api/live/leaderboard?sessionId=<optional>
 * Public past Live Quiz results & cumulative Live Arena rankings.
 * Completely separate from the Game Mode `leaderboard` table.
 */
export async function GET(request: Request) {
  try {
    await ensureSchema()
    const url = new URL(request.url)
    const sessionId = Number(url.searchParams.get("sessionId"))

    const sessionsRes = await pool.query(
      `SELECT s.id, s.pin, s.title, s.format, s.ended_at, s.unit_ids,
              (SELECT COUNT(*)::int FROM live_players p WHERE p.session_id = s.id AND NOT p.removed) AS players
         FROM live_sessions s
        WHERE s.visibility = 'public' AND s.status = 'ended'
        ORDER BY s.ended_at DESC
        LIMIT 40`
    )

    const sessions = await Promise.all(
      sessionsRes.rows.map(async (s: any) => ({
        id: Number(s.id),
        pin: s.pin,
        title: s.title,
        format: s.format,
        endedAt: s.ended_at,
        players: s.players,
        topic: await buildTopicLabel((s.unit_ids || []).map(Number)),
      }))
    )

    if (Number.isInteger(sessionId) && sessionId > 0) {
      const sCheck = sessions.find((s) => s.id === sessionId)
      if (!sCheck) return noStore({ sessions, mode: "session", session: null, rows: [] })
      const rowsRes = await pool.query(
        `SELECT lp.id AS player_id, lp.display_name AS name, lp.avatar, lp.score,
                lp.correct_count AS correct, lp.final_rank AS rank, lp.total_answer_ms,
                (SELECT COUNT(*)::int FROM live_answers la
                  WHERE la.session_id = lp.session_id AND la.user_id = lp.user_id) AS answered
           FROM live_players lp
          WHERE lp.session_id = $1 AND NOT lp.removed
          ORDER BY lp.final_rank ASC NULLS LAST, lp.score DESC
          LIMIT 50`,
        [sessionId]
      )
      return noStore({
        sessions,
        mode: "session",
        session: sCheck,
        rows: rowsRes.rows.map((r: any, i: number) => ({
          playerId: Number(r.player_id),
          name: r.name,
          avatar: r.avatar,
          score: Number(r.score) || 0,
          rank: Number(r.rank) || i + 1,
          correct: Number(r.correct) || 0,
          answered: Number(r.answered) || 0,
          avgMs: r.answered ? Math.round(Number(r.total_answer_ms) / Number(r.answered)) : null,
        })),
      })
    }

    // Cumulative across all public ended live sessions
    const aggRes = await pool.query(
      `SELECT lp.user_id,
              (ARRAY_AGG(lp.display_name ORDER BY s.ended_at DESC))[1] AS name,
              (ARRAY_AGG(lp.avatar ORDER BY s.ended_at DESC))[1] AS avatar,
              SUM(lp.score)::int AS total_score,
              SUM(lp.correct_count)::int AS total_correct,
              COUNT(*)::int AS sessions_played,
              COUNT(*) FILTER (WHERE lp.final_rank = 1)::int AS wins,
              COUNT(*) FILTER (WHERE lp.final_rank <= 3)::int AS podiums,
              MAX(s.ended_at) AS last_played
         FROM live_players lp
         JOIN live_sessions s ON s.id = lp.session_id
        WHERE s.visibility = 'public' AND s.status = 'ended' AND NOT lp.removed
        GROUP BY lp.user_id
        ORDER BY total_score DESC, wins DESC, total_correct DESC
        LIMIT 50`
    )

    return noStore({
      sessions,
      mode: "overall",
      rows: aggRes.rows.map((r: any, i: number) => ({
        playerId: Number(r.user_id),
        rank: i + 1,
        name: r.name,
        avatar: r.avatar,
        score: Number(r.total_score) || 0,
        correct: Number(r.total_correct) || 0,
        sessionsPlayed: Number(r.sessions_played) || 0,
        wins: Number(r.wins) || 0,
        podiums: Number(r.podiums) || 0,
        lastPlayed: r.last_played,
      })),
    })
  } catch (e) {
    return liveError(e)
  }
}
