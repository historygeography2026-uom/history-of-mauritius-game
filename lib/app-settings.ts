import { pool } from "@/lib/db"
import { ensureSchema } from "@/lib/schema"

/** When "true", newly registered accounts start disabled until an admin activates them. */
export const SETTING_REQUIRE_APPROVAL = "new_users_require_approval"

export async function getSetting(key: string): Promise<string | null> {
  await ensureSchema()
  const r = await pool.query("SELECT value FROM app_settings WHERE key = $1", [key])
  return r.rows[0]?.value ?? null
}

export async function setSetting(key: string, value: string): Promise<void> {
  await ensureSchema()
  await pool.query(
    `INSERT INTO app_settings (key, value, updated_at) VALUES ($1, $2, NOW())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
    [key, value]
  )
}

export async function newUsersRequireApproval(): Promise<boolean> {
  try {
    return (await getSetting(SETTING_REQUIRE_APPROVAL)) === "true"
  } catch {
    return false
  }
}
