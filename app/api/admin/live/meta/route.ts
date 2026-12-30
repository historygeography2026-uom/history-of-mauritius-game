import { NextResponse } from "next/server"
import { pool } from "@/lib/db"
import { ensureSchema } from "@/lib/schema"
import { verifyAdminToken } from "@/lib/admin-auth"
import { formatPracticeTopicLabel } from "@/lib/practice-topics"
import { gradeForUnitNo, isScienceUnitNo } from "@/lib/live/questions"
import { hasRunningSession } from "@/lib/live/hub"
import { isLiveEnabled, setLiveEnabled, liveError, noStore } from "@/lib/live/route-utils"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/** GET /api/admin/live/meta - units with MCQ/TF counts, feature flag, running status. */
export async function GET(request: Request) {
  const authError = verifyAdminToken(request)
  if (authError) return authError
  try {
    await ensureSchema()
    const res = await pool.query(
      `SELECT pu.id, pu.unit_no, pu.unit_name,
              COUNT(pq.id) FILTER (WHERE pq.is_active AND pq.question_type = 'mcq')::int AS mcq,
              COUNT(pq.id) FILTER (WHERE pq.is_active AND pq.question_type = 'truefalse')::int AS truefalse
         FROM practice_units pu
         LEFT JOIN practice_questions pq ON pq.unit_id = pu.id
        WHERE pu.is_active = TRUE
        GROUP BY pu.id
        ORDER BY pu.unit_no`
    )
    return noStore({
      enabled: await isLiveEnabled(),
      running: hasRunningSession(),
      units: res.rows.map((u: any) => ({
        id: Number(u.id),
        unitNo: Number(u.unit_no),
        label: formatPracticeTopicLabel(u),
        grade: gradeForUnitNo(Number(u.unit_no)),
        science: isScienceUnitNo(Number(u.unit_no)),
        mcq: u.mcq,
        truefalse: u.truefalse,
      })),
    })
  } catch (e) {
    return liveError(e)
  }
}

/** POST /api/admin/live/meta { enabled } - show / hide the Live Quiz feature for students. */
export async function POST(request: Request) {
  const authError = verifyAdminToken(request)
  if (authError) return authError
  try {
    const body = await request.json().catch(() => ({}))
    if (typeof body?.enabled !== "boolean") return NextResponse.json({ error: "enabled must be true/false" }, { status: 400 })
    await setLiveEnabled(body.enabled)
    return noStore({ enabled: body.enabled })
  } catch (e) {
    return liveError(e)
  }
}
