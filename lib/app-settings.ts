import { pool } from "@/lib/db"
import { ensureSchema } from "@/lib/schema"

/** When "true", newly registered accounts start disabled until an admin activates them. */
export const SETTING_REQUIRE_APPROVAL = "new_users_require_approval"

const SETTINGS_CACHE_TTL_MS = 60 * 1000

const globalForSettings = globalThis as unknown as {
  __hmSettingsCache?: Map<string, { value: string | null; expiresAt: number }>
}

function getSettingsCache() {
  if (!globalForSettings.__hmSettingsCache) {
    globalForSettings.__hmSettingsCache = new Map()
  }
  return globalForSettings.__hmSettingsCache
}

export async function getSetting(key: string): Promise<string | null> {
  const cache = getSettingsCache()
  const hit = cache.get(key)
  if (hit && hit.expiresAt > Date.now()) {
    return hit.value
  }
  await ensureSchema()
  const r = await pool.query("SELECT value FROM app_settings WHERE key = $1", [key])
  const value = r.rows[0]?.value ?? null
  cache.set(key, { value, expiresAt: Date.now() + SETTINGS_CACHE_TTL_MS })
  return value
}

export async function setSetting(key: string, value: string): Promise<void> {
  await ensureSchema()
  await pool.query(
    `INSERT INTO app_settings (key, value, updated_at) VALUES ($1, $2, NOW())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
    [key, value]
  )
  getSettingsCache().set(key, { value, expiresAt: Date.now() + SETTINGS_CACHE_TTL_MS })
}

/**
 * New student registrations always start Inactive / Pending until an admin
 * manually approves & enables them in Admin User Management.
 */
export async function newUsersRequireApproval(): Promise<boolean> {
  return true
}
