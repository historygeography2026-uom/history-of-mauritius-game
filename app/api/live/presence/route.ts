import { pool } from "@/lib/db"
import { ensureSchema } from "@/lib/schema"
import { touchPresence, onlineCount } from "@/lib/live/presence"
import { isLiveEnabled, noStore } from "@/lib/live/route-utils"
import { touchHub } from "@/lib/live/hub"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

const g = globalThis as unknown as {
  __liveTodayCache?: { value: boolean; expiresAt: number }
}

/**
 * True when a public Live Quiz is currently live OR scheduled for today (Mauritius UTC+4).
 * Cached in memory for 15 s so homepage presence pings stay lightweight.
 */
async function hasPublicLiveToday(): Promise<boolean> {
  const now = Date.now()
  if (g.__liveTodayCache && now < g.__liveTodayCache.expiresAt) {
    return g.__liveTodayCache.value
  }
  try {
    await ensureSchema()
    const res = await pool.query(
      `SELECT EXISTS (
         SELECT 1
           FROM live_sessions
          WHERE visibility = 'public'
            AND (
              status = 'live'
              OR (
                status IN ('scheduled', 'lobby')
                AND (scheduled_at AT TIME ZONE 'Indian/Mauritius')::date = (NOW() AT TIME ZONE 'Indian/Mauritius')::date
              )
            )
       ) AS active_today`
    )
    const value = Boolean(res.rows[0]?.active_today)
    g.__liveTodayCache = { value, expiresAt: now + 15_000 }
    return value
  } catch {
    return false
  }
}

/**
 * GET /api/live/presence?k=<random client key>
 * Records a page as "online" (memory only) and returns the live feature status
 * plus whether a public live quiz is active/scheduled today (Mauritius time).
 */
export async function GET(request: Request) {
  const url = new URL(request.url)
  const key = url.searchParams.get("k")
  if (key && /^[a-zA-Z0-9_-]{6,64}$/.test(key)) touchPresence(key)
  touchHub()
  const enabled = await isLiveEnabled()
  const hasPublicToday = enabled ? await hasPublicLiveToday() : false
  return noStore({ enabled, online: onlineCount(), hasPublicLiveToday: hasPublicToday })
}
