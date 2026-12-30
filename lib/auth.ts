import type { NextAuthOptions } from "next-auth"
import CredentialsProvider from "next-auth/providers/credentials"
import GoogleProvider from "next-auth/providers/google"
import type { Adapter } from "next-auth/adapters"
import { pool } from "@/lib/db"
import { verifyPassword } from "./auth-utils"
import { ensureSchema, parseGrade } from "./schema"
import { newUsersRequireApproval } from "./app-settings"
import {
  getCachedAccountStatus,
  getDefaultActiveUntil,
  isAccountEffectivelyActive,
} from "./account-access"
import { isAdminEmail } from "./admin-auth"

/** Error code returned to the login page when an account is disabled / awaiting approval. */
export const ACCOUNT_DISABLED_ERROR = "AccountDisabled"

function normalizeUrl(value?: string) {
  const normalized = value?.trim().replace(/\/+$/, "")
  return normalized || undefined
}

const explicitAuthUrl = normalizeUrl(process.env.NEXTAUTH_URL)
const publicAppUrl = normalizeUrl(process.env.NEXT_PUBLIC_APP_URL)
const renderExternalUrl = normalizeUrl(process.env.RENDER_EXTERNAL_URL)

const canonicalAuthUrl =
  explicitAuthUrl ||
  publicAppUrl ||
  renderExternalUrl ||
  (process.env.NODE_ENV === "development" ? "http://localhost:3000" : undefined)

if (canonicalAuthUrl && !process.env.NEXTAUTH_URL) {
  process.env.NEXTAUTH_URL = canonicalAuthUrl
}

if (process.env.GOOGLE_CLIENT_ID && !canonicalAuthUrl) {
  console.warn(
    "[auth] Google OAuth is enabled but no canonical app URL is configured. Set NEXTAUTH_URL to your public base URL and add <base-url>/api/auth/callback/google as an authorized redirect URI."
  )
}

// Extend NextAuth types to include user.id on session
declare module "next-auth" {
  interface Session {
    user: {
      id: string
      name?: string | null
      email?: string | null
      image?: string | null
      grade?: string | null
      disabled?: boolean
      activeUntil?: string | null
    }
  }
}

// How often (ms) a signed-in user's account status is re-checked in the database.
// Keeps "disable user" effective within about a minute without a DB hit per request.
const ACCOUNT_STATUS_REFRESH_MS = 60 * 1000

// Minimal PostgreSQL adapter for NextAuth
function PostgresAdapter(client: any): Adapter {
  return {
    createUser: async (user: any) => {
      // New Google sign-ups start active immediately with a default 5-year access period;
      // protected admin emails are always active with no expiry.
      await ensureSchema()
      const admin = isAdminEmail(user.email)
      const isActive = admin ? true : !(await newUsersRequireApproval())
      const activeUntil = admin ? null : getDefaultActiveUntil()
      const result = await client.query(
        'INSERT INTO users (name, email, image, is_active, active_until, created_at, updated_at) VALUES ($1, $2, $3, $4, $5::date, NOW(), NOW()) RETURNING *',
        [user.name, user.email, user.image, isActive, activeUntil]
      )
      return result.rows[0]
    },
    getUser: async (id) => {
      const result = await client.query('SELECT * FROM users WHERE id = $1', [id])
      return result.rows[0] || null
    },
    getUserByEmail: async (email) => {
      const result = await client.query('SELECT * FROM users WHERE LOWER(email) = LOWER($1)', [email])
      return result.rows[0] || null
    },
    getUserByAccount: async ({ providerAccountId, provider }) => {
      const result = await client.query(
        'SELECT users.* FROM users JOIN accounts ON users.id = accounts.user_id WHERE accounts.provider_account_id = $1 AND accounts.provider = $2',
        [providerAccountId, provider]
      )
      return result.rows[0] || null
    },
    updateUser: async (user) => {
      const { id, ...data } = user
      const updates = Object.keys(data).map((k, i) => `${k} = $${i + 1}`)
      const values = Object.values(data)
      const result = await client.query(
        `UPDATE users SET ${updates.join(', ')}, updated_at = NOW() WHERE id = $${values.length + 1} RETURNING *`,
        [...values, id]
      )
      return result.rows[0]
    },
    deleteUser: async (id) => {
      await client.query('DELETE FROM users WHERE id = $1', [id])
    },
    linkAccount: async (account: any) => {
      const result = await client.query(
        'INSERT INTO accounts (user_id, provider, provider_account_id, type, access_token, token_type, scope) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *',
        [account.userId, account.provider, account.providerAccountId, account.type, account.access_token, account.tokenType, account.scope]
      )
      return result.rows[0]
    },
    unlinkAccount: async ({ provider, providerAccountId }: { provider: string; providerAccountId: string }) => {
      await client.query('DELETE FROM accounts WHERE provider = $1 AND provider_account_id = $2', [provider, providerAccountId])
    },
    createSession: async (session) => {
      const result = await client.query(
        'INSERT INTO sessions (user_id, session_token, expires) VALUES ($1, $2, $3) RETURNING *',
        [session.userId, session.sessionToken, session.expires]
      )
      return result.rows[0]
    },
    getSessionAndUser: async (sessionToken) => {
      const result = await client.query(
        `SELECT 
          sessions.user_id, sessions.session_token, sessions.expires,
          users.id as user_id_from_users, users.name, users.email, users.image, users.email_verified
        FROM sessions 
        JOIN users ON sessions.user_id = users.id 
        WHERE sessions.session_token = $1`,
        [sessionToken]
      )
      if (!result.rows[0]) return null
      const row = result.rows[0]
      return {
        session: {
          userId: row.user_id,
          sessionToken: row.session_token,
          expires: row.expires,
        },
        user: {
          id: row.user_id_from_users,
          name: row.name,
          email: row.email,
          image: row.image,
          emailVerified: row.email_verified,
        },
      }
    },
    updateSession: async (session) => {
      const { sessionToken, expires } = session
      const result = await client.query(
        'UPDATE sessions SET expires = $1 WHERE session_token = $2 RETURNING *',
        [expires, sessionToken]
      )
      return result.rows[0] || null
    },
    deleteSession: async (sessionToken) => {
      await client.query('DELETE FROM sessions WHERE session_token = $1', [sessionToken])
    },
    async createVerificationToken(token) {
      const result = await client.query(
        'INSERT INTO verification_tokens (identifier, token, expires) VALUES ($1, $2, $3) RETURNING *',
        [token.identifier, token.token, token.expires]
      )
      return result.rows[0]
    },
    async useVerificationToken({ identifier, token }) {
      const result = await client.query(
        'DELETE FROM verification_tokens WHERE identifier = $1 AND token = $2 RETURNING *',
        [identifier, token]
      )
      return result.rows[0] || null
    },
  } as Adapter
}

export const authOptions: NextAuthOptions = {
  adapter: PostgresAdapter(pool),
  
  providers: [
    // Email/Password authentication
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email", placeholder: "your@email.com" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          return null
        }

        let user: any
        try {
          await ensureSchema()
          // Query user from PostgreSQL (normalize email for case-insensitive match)
          const normalizedEmail = credentials.email.toString().toLowerCase().trim()
          const result = await pool.query(
            `SELECT id, email, name, image, password_hash, is_active,
                    TO_CHAR(active_until, 'YYYY-MM-DD') AS active_until
             FROM users WHERE LOWER(email) = $1`,
            [normalizedEmail]
          )

          if (result.rows.length === 0 || !result.rows[0].password_hash) {
            return null
          }

          user = result.rows[0]

          // Verify password
          const passwordValid = await verifyPassword(
            credentials.password as string,
            user.password_hash
          )

          if (!passwordValid) {
            return null
          }
        } catch (error) {
          console.error("[auth] Credentials authorization error:", error)
          return null
        }

        // Correct password but the admin has disabled the account, it awaits approval, or access expired.
        // Protected admin emails are never locked out.
        if (!isAdminEmail(user.email) && !isAccountEffectivelyActive(user.is_active, user.active_until)) {
          throw new Error(ACCOUNT_DISABLED_ERROR)
        }

        return {
          id: user.id.toString(),
          email: user.email,
          name: user.name,
          image: user.image,
        }
      },
    }),

    // Google OAuth
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID || "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
      allowDangerousEmailAccountLinking: true,
    }),
  ],

  // Use JWT sessions — required for Credentials provider to work
  session: {
    strategy: "jwt" as const,
    maxAge: 30 * 24 * 60 * 60, // 30 days
    updateAge: 24 * 60 * 60, // Update session every 24 hours
  },

  // Pages configuration
  pages: {
    signIn: "/auth/login",
    error: "/auth/login",
  },

  // Callbacks for session enrichment
  callbacks: {
    async signIn({ user, account, profile }: any) {
      // Only permit Google account linking when Google confirms the email is verified.
      if (account?.provider === "google" && profile && profile.email_verified === false) {
        return false
      }
      // Block Google sign-in for student accounts that are disabled or whose access date has expired.
      // Always allow configured Admin emails through OAuth so /admin/google-auth can never deadlock
      // even if that admin's student record is disabled or expired (student pages still check token.disabled).
      if (account?.provider && account.provider !== "credentials" && user?.email) {
        if (isAdminEmail(user.email)) {
          return true
        }
        try {
          await ensureSchema()
          const r = await pool.query(
            `SELECT is_active, TO_CHAR(active_until, 'YYYY-MM-DD') AS active_until
             FROM users WHERE LOWER(email) = LOWER($1)`,
            [user.email]
          )
          if (r.rows[0] && !isAccountEffectivelyActive(r.rows[0].is_active, r.rows[0].active_until)) {
            return `/auth/login?error=${ACCOUNT_DISABLED_ERROR}`
          }
        } catch (e) {
          console.warn("[auth] Could not check account status on sign in:", e)
        }
      }
      return true
    },

    async jwt({ token, user, trigger }: any) {
      // On initial sign-in, persist user id and email into the JWT token
      if (user) {
        token.id = user.id
        if (user.email) token.email = user.email
        token.statusCheckedAt = 0
      }

      const numericId = Number(token?.id)
      const cachedOverride = Number.isInteger(numericId) ? getCachedAccountStatus(numericId) : null

      // Instantaneous 0-second override when admin disables/enables or changes access date
      if (cachedOverride && cachedOverride.updatedAt >= Number(token.statusCheckedAt || 0)) {
        token.isActive = cachedOverride.isActive
        token.activeUntil = cachedOverride.activeUntil
        token.statusCheckedAt = cachedOverride.updatedAt
      } else if (
        token?.id &&
        (trigger === "update" || Date.now() - Number(token.statusCheckedAt || 0) > ACCOUNT_STATUS_REFRESH_MS)
      ) {
        // Periodically refresh account status (enabled/disabled + active_until) and grade from DB,
        // or immediately when the client calls updateSession() (e.g. after editing profile/grade).
        try {
          await ensureSchema()
          const r = await pool.query(
            `SELECT email, is_active, TO_CHAR(active_until, 'YYYY-MM-DD') AS active_until, grade, name
             FROM users WHERE id = $1`,
            [token.id]
          )
          if (r.rows.length === 0) {
            token.isActive = false
            token.activeUntil = null
          } else {
            if (r.rows[0].email) token.email = r.rows[0].email
            token.isActive = r.rows[0].is_active !== false
            token.activeUntil = r.rows[0].active_until ?? null
            token.grade = parseGrade(r.rows[0].grade)
            if (r.rows[0].name) token.name = r.rows[0].name
          }
          token.statusCheckedAt = Date.now()
        } catch (e) {
          console.warn("[auth] Could not refresh account status:", e)
        }
      }

      // Protected admin emails are never marked disabled or expired
      if (token?.id) {
        if (isAdminEmail(token.email)) {
          token.isActive = true
          token.activeUntil = null
          token.disabled = false
        } else {
          token.disabled = !isAccountEffectivelyActive(token.isActive !== false, token.activeUntil ?? null)
        }
      }
      return token
    },

    async session({ session, token }: any) {
      // Populate session.user.id from the JWT token
      if (session.user && token?.id) {
        session.user.id = token.id
        session.user.grade = parseGrade(token.grade)
        session.user.disabled = Boolean(token.disabled)
        session.user.activeUntil = token.activeUntil ?? null
        if (token.name) session.user.name = token.name
      }
      return session
    },
  },

  // Event handlers
  events: {
    async signIn({ user }: any) {
      console.log(`[auth] User ${user?.email} signed in`)
      // Update updated_at on every sign-in so admin "Last Seen" stays current
      try {
        if (user?.id) {
          await pool.query('UPDATE users SET updated_at = NOW() WHERE id = $1', [user.id])
        }
      } catch (e) {
        console.warn('[auth] Could not update last_seen on sign in:', e)
      }
    },
    async signOut() {
      console.log(`[auth] User signed out`)
    },
  },

  // Enable debug in development
  debug: process.env.NODE_ENV === "development",
}
