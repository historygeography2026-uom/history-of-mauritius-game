import { pool } from "@/lib/db"
import { hashPassword } from "@/lib/auth-utils"
import { isAdminEmail, verifyAdminToken } from "@/lib/admin-auth"
import { ensureSchema, parseGrade } from "@/lib/schema"
import {
  getDefaultActiveUntil,
  isAccessExpired,
  parseIsoDate,
  setCachedAccountStatus,
} from "@/lib/account-access"
import { NextRequest, NextResponse } from "next/server"

export async function GET(request: NextRequest) {
  const authError = verifyAdminToken(request)
  if (authError) return authError

  try {
    await ensureSchema()
    // Always fetch base users first — this must succeed
    const usersResult = await pool.query(
      `SELECT id, name, email, (password_hash IS NOT NULL) AS has_password,
              grade, is_active, TO_CHAR(active_until, 'YYYY-MM-DD') AS active_until,
              created_at, updated_at
       FROM users ORDER BY created_at DESC`
    )

    // Try to load OAuth providers from accounts table.
    // Handle both snake_case (user_id) and camelCase ("userId") column naming.
    let providersMap = new Map<number, string[]>()
    try {
      const acc = await pool.query(
        `SELECT user_id, ARRAY_AGG(DISTINCT provider) AS providers FROM accounts GROUP BY user_id`
      )
      for (const row of acc.rows) providersMap.set(Number(row.user_id), row.providers ?? [])
    } catch {
      try {
        const acc = await pool.query(
          `SELECT "userId" AS user_id, ARRAY_AGG(DISTINCT provider) AS providers FROM accounts GROUP BY "userId"`
        )
        for (const row of acc.rows) providersMap.set(Number(row.user_id), row.providers ?? [])
      } catch (e) {
        console.warn("[admin/users] Could not load providers from accounts table:", e)
      }
    }

    // Try to load last activity: game leaderboard, optional user_progress, practice attempts, sessions
    let activityMap = new Map<number, string | null>()
    const mergeLastSeen = (uid: number, ts: string | null) => {
      if (!Number.isInteger(uid) || !ts) return
      const existing = activityMap.get(uid)
      if (!existing || new Date(ts).getTime() > new Date(existing).getTime()) {
        activityMap.set(uid, ts)
      }
    }

    try {
      const lb = await pool.query(
        `SELECT user_id, MAX(created_at) AS last_seen FROM leaderboard WHERE user_id ~ '^[0-9]+$' GROUP BY user_id`
      )
      for (const row of lb.rows) mergeLastSeen(Number(row.user_id), row.last_seen ?? null)
    } catch (e) {
      console.warn("[admin/users] Could not load activity from leaderboard table:", e)
    }

    try {
      const act = await pool.query(
        `SELECT user_id, MAX(last_attempted_at) AS last_seen FROM user_progress GROUP BY user_id`
      )
      for (const row of act.rows) mergeLastSeen(Number(row.user_id), row.last_seen ?? null)
    } catch {
      // user_progress table is optional in older/Render deployments
    }

    try {
      const pract = await pool.query(
        `SELECT student_id AS user_id, MAX(attempted_at) AS last_seen FROM practice_attempts WHERE student_id IS NOT NULL GROUP BY student_id`
      )
      for (const row of pract.rows) mergeLastSeen(Number(row.user_id), row.last_seen ?? null)
    } catch (e) {
      console.warn("[admin/users] Could not load activity from practice_attempts table:", e)
    }

    // Fill in session-based last_seen for users with no game activity
    try {
      // Try snake_case userId first, then camelCase
      let sessRows: Array<{ user_id: number; last_seen: string | null }> = []
      try {
        const sess = await pool.query(
          `SELECT user_id, MAX(expires) AS last_seen FROM sessions GROUP BY user_id`
        )
        sessRows = sess.rows.map((r) => {
          // expires is 30 days in the future by default
          const createdDate = new Date(new Date(r.last_seen).getTime() - 30 * 24 * 60 * 60 * 1000)
          return { user_id: Number(r.user_id), last_seen: createdDate.toISOString() }
        })
      } catch {
        const sess = await pool.query(
          `SELECT "userId" AS user_id, MAX(expires) AS last_seen FROM sessions GROUP BY "userId"`
        )
        sessRows = sess.rows.map((r) => {
          // expires is 30 days in the future by default
          const createdDate = new Date(new Date(r.last_seen).getTime() - 30 * 24 * 60 * 60 * 1000)
          return { user_id: Number(r.user_id), last_seen: createdDate.toISOString() }
        })
      }
      for (const row of sessRows) {
        if (!activityMap.has(row.user_id)) {
          activityMap.set(row.user_id, row.last_seen)
        }
      }
    } catch (e) {
      console.warn("[admin/users] Could not load session data:", e)
    }

    const rows = usersResult.rows.map((u) => ({
      ...u,
      is_admin: isAdminEmail(u.email),
      providers: providersMap.get(Number(u.id)) ?? [],
      // Priority: game activity > session expiry approximation > last users.updated_at (set on sign-in)
      last_seen: activityMap.get(Number(u.id)) ?? u.updated_at ?? null,
    }))

    return NextResponse.json(rows)
  } catch (error) {
    console.error("[admin/users] Error fetching users:", error)
    return NextResponse.json({ error: "Failed to fetch users" }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const authError = verifyAdminToken(request)
  if (authError) return authError

  try {
    const body = await request.json()
    const { name, email, password, grade } = body

    if (!email || typeof email !== "string" || !email.includes("@")) {
      return NextResponse.json({ error: "A valid email is required" }, { status: 400 })
    }

    if (!password || typeof password !== "string" || password.length < 8) {
      return NextResponse.json({ error: "Password must be at least 8 characters" }, { status: 400 })
    }

    const rawGrade = "grade" in body ? body.grade : null
    const parsedGrade = rawGrade === null || rawGrade === "" ? null : parseGrade(rawGrade)
    if (rawGrade !== null && rawGrade !== "" && parsedGrade === null) {
      return NextResponse.json(
        { error: "Grade must be 4, 5, 6, Parent, Teacher or Student" },
        { status: 400 }
      )
    }

    // active_until: omitted => default 31 Dec of current year; null/"" => No expiry; otherwise YYYY-MM-DD
    let activeUntil: string | null = getDefaultActiveUntil()
    if ("active_until" in body) {
      if (body.active_until === null || body.active_until === "") {
        activeUntil = null
      } else {
        const parsed = parseIsoDate(body.active_until)
        if (!parsed) {
          return NextResponse.json({ error: "Invalid Access Until date (use YYYY-MM-DD)" }, { status: 400 })
        }
        activeUntil = parsed
      }
    }

    await ensureSchema()
    const normalizedEmail = email.toLowerCase().trim()

    const existing = await pool.query("SELECT id FROM users WHERE LOWER(email) = $1", [normalizedEmail])
    if (existing.rows.length > 0) {
      return NextResponse.json({ error: "A user with that email already exists" }, { status: 409 })
    }

    const passwordHash = await hashPassword(password)

    // Admin-created accounts are trusted: active immediately, no OTP needed
    const result = await pool.query(
      `INSERT INTO users (name, email, password_hash, grade, is_active, active_until, created_at, updated_at)
       VALUES ($1, $2, $3, $4, TRUE, $5::date, NOW(), NOW())
       RETURNING id, name, email, grade, is_active, TO_CHAR(active_until, 'YYYY-MM-DD') AS active_until, created_at, updated_at`,
      [name?.trim() || null, normalizedEmail, passwordHash, parsedGrade, activeUntil]
    )

    return NextResponse.json(result.rows[0], { status: 201 })
  } catch (error) {
    console.error("[admin/users] Error creating user:", error)
    return NextResponse.json({ error: "Failed to create user" }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  const authError = verifyAdminToken(request)
  if (authError) return authError

  try {
    const { userId } = await request.json()
    const normalizedUserId = Number(userId)

    if (!Number.isInteger(normalizedUserId) || normalizedUserId <= 0) {
      return NextResponse.json({ error: "A valid userId is required" }, { status: 400 })
    }

    const target = await pool.query("SELECT id, email FROM users WHERE id = $1", [normalizedUserId])
    if (target.rows.length === 0) {
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }
    if (isAdminEmail(target.rows[0].email)) {
      return NextResponse.json({ error: "Protected admin accounts cannot be deleted." }, { status: 400 })
    }

    const result = await pool.query(
      "DELETE FROM users WHERE id = $1 RETURNING id, email",
      [normalizedUserId]
    )

    // Immediately revoke any active session in memory
    setCachedAccountStatus(normalizedUserId, { isActive: false, activeUntil: null })

    return NextResponse.json({ message: "User deleted successfully", user: result.rows[0] })
  } catch (error) {
    console.error("[admin/users] Error deleting user:", error)
    return NextResponse.json({ error: "Failed to delete user" }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  const authError = verifyAdminToken(request)
  if (authError) return authError

  try {
    const body = await request.json()
    const { userId, newPassword } = body
    const normalizedUserId = Number(userId)

    if (!Number.isInteger(normalizedUserId) || normalizedUserId <= 0) {
      return NextResponse.json({ error: "A valid userId is required" }, { status: 400 })
    }

    // Enable / disable an account and/or update Access Until date (instantaneous 0-second effect)
    const hasIsActive = typeof body.is_active === "boolean"
    const hasActiveUntil = "active_until" in body

    if (hasIsActive || hasActiveUntil) {
      await ensureSchema()

      let explicitActiveUntil: string | null | undefined = undefined
      if (hasActiveUntil) {
        if (body.active_until === null || body.active_until === "") {
          explicitActiveUntil = null
        } else {
          const parsed = parseIsoDate(body.active_until)
          if (!parsed) {
            return NextResponse.json({ error: "Invalid Access Until date (use YYYY-MM-DD)" }, { status: 400 })
          }
          explicitActiveUntil = parsed
        }
      }

      const cur = await pool.query(
        `SELECT id, email, is_active, TO_CHAR(active_until, 'YYYY-MM-DD') AS active_until
         FROM users WHERE id = $1`,
        [normalizedUserId]
      )
      if (cur.rows.length === 0) return NextResponse.json({ error: "User not found" }, { status: 404 })

      const currentRow = cur.rows[0]
      if (isAdminEmail(currentRow.email)) {
        if ((hasIsActive && body.is_active === false) || (hasActiveUntil && explicitActiveUntil !== null)) {
          return NextResponse.json(
            { error: "Protected admin accounts cannot be disabled or given an expiry date." },
            { status: 400 }
          )
        }
      }
      const nextIsActive: boolean = hasIsActive ? Boolean(body.is_active) : currentRow.is_active !== false
      let nextActiveUntil: string | null =
        explicitActiveUntil !== undefined ? explicitActiveUntil : currentRow.active_until ?? null

      // When re-enabling an already-expired account without specifying a new date,
      // automatically roll Access Until forward to 31 Dec of the current Mauritius year.
      let autoExtended = false
      if (hasIsActive && nextIsActive && explicitActiveUntil === undefined && isAccessExpired(nextActiveUntil)) {
        nextActiveUntil = getDefaultActiveUntil()
        autoExtended = true
      }

      const r = await pool.query(
        `UPDATE users
            SET is_active = $1,
                active_until = $2::date,
                updated_at = NOW()
          WHERE id = $3
          RETURNING id, email, name, is_active, TO_CHAR(active_until, 'YYYY-MM-DD') AS active_until`,
        [nextIsActive, nextActiveUntil, normalizedUserId]
      )

      const updated = r.rows[0]
      // Push override immediately so already-logged-in sessions reflect changes at 0 seconds
      setCachedAccountStatus(normalizedUserId, {
        isActive: updated.is_active !== false,
        activeUntil: updated.active_until ?? null,
      })

      let message = "Account updated"
      if (hasIsActive && !nextIsActive) {
        message = "Account disabled instantaneously"
      } else if (hasIsActive && nextIsActive) {
        message = autoExtended
          ? `Account re-enabled (access extended until ${updated.active_until})`
          : "Account enabled instantaneously"
      } else if (hasActiveUntil) {
        message = updated.active_until
          ? `Access Until updated to ${updated.active_until}`
          : "Access expiry cleared (No expiry)"
      }

      return NextResponse.json({ message, user: updated })
    }

    // Change grade (null clears it)
    if ("grade" in body) {
      await ensureSchema()
      const grade = body.grade === null || body.grade === "" ? null : parseGrade(body.grade)
      if (body.grade !== null && body.grade !== "" && grade === null) {
        return NextResponse.json(
          { error: "Grade must be 4, 5, 6, Parent, Teacher or Student" },
          { status: 400 }
        )
      }
      const r = await pool.query(
        "UPDATE users SET grade = $1 WHERE id = $2 RETURNING id, email, name, grade",
        [grade, normalizedUserId]
      )
      if (r.rows.length === 0) return NextResponse.json({ error: "User not found" }, { status: 404 })
      return NextResponse.json({ message: "Grade updated", user: r.rows[0] })
    }

    if (!newPassword || typeof newPassword !== "string" || newPassword.length < 8) {
      return NextResponse.json({ error: "Password must be at least 8 characters" }, { status: 400 })
    }

    const userResult = await pool.query(
      `SELECT u.id, u.email, u.name,
              (u.password_hash IS NOT NULL) AS has_password,
              EXISTS (
                SELECT 1 FROM accounts a
                WHERE a.user_id = u.id AND a.provider != 'credentials'
              ) AS is_oauth_only_check
       FROM users u WHERE u.id = $1`,
      [normalizedUserId]
    )

    if (userResult.rows.length === 0) {
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }

    // Prevent setting a password on a pure OAuth account that has never had one
    // (Admin can still reset if the account originally had a password_hash)
    if (!userResult.rows[0].has_password) {
      return NextResponse.json(
        { error: "This account uses Google sign-in and does not have a password. Password reset is not applicable." },
        { status: 422 }
      )
    }

    const passwordHash = await hashPassword(newPassword)

    await pool.query(
      "UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2",
      [passwordHash, normalizedUserId]
    )

    return NextResponse.json({
      message: "Password replaced successfully",
      user: userResult.rows[0],
    })
  } catch (error) {
    console.error("[admin/users] Error replacing password:", error)
    return NextResponse.json({ error: "Failed to replace password" }, { status: 500 })
  }
}