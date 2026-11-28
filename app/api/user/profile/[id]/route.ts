import { getActiveStudent } from "@/lib/session-user"
import { ensureSchema } from "@/lib/schema"
import { pool } from "@/lib/db"
import { NextRequest, NextResponse } from "next/server"

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const student = await getActiveStudent()

    const resolvedParams = await params;
    // Only allow active users to fetch their own profile
    if (!student || String(student.id) !== resolvedParams.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    await ensureSchema()
    const result = await pool.query("SELECT id, name, email, image, grade, created_at, updated_at FROM users WHERE id = $1", [
      resolvedParams.id,
    ])

    if (result.rows.length === 0) {
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }

    return NextResponse.json(result.rows[0])
  } catch (error) {
    console.error("Profile fetch error:", error)
    return NextResponse.json({ error: "Failed to fetch profile" }, { status: 500 })
  }
}
