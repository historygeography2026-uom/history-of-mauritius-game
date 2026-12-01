import { pool } from "@/lib/db"
import { NextResponse } from "next/server"
import { getCachedPracticeUnits } from "@/lib/practice-units-cache"

/**
 * Student API — List active practice units with question counts.
 * Cached in memory for 5 minutes (invalidated automatically on admin question/unit changes).
 */
export async function GET() {
  try {
    const rows = await getCachedPracticeUnits("g56", async () => {
      const result = await pool.query(`
        SELECT pu.id, pu.unit_no, pu.unit_name,
               COUNT(pq.id) FILTER (WHERE pq.is_active = true) AS question_count
        FROM practice_units pu
        LEFT JOIN practice_questions pq ON pq.unit_id = pu.id
        WHERE pu.is_active = true AND pu.unit_no BETWEEN 1 AND 10
        GROUP BY pu.id
        ORDER BY pu.unit_no
      `)
      return result.rows
    })

    return NextResponse.json(rows, {
      headers: {
        "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
      },
    })
  } catch (error: any) {
    console.error("[practice/units] Error:", error)
    return NextResponse.json({ error: "Failed to fetch practice units" }, { status: 500 })
  }
}
