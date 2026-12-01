/**
 * Account access-control helpers (Mauritius timezone UTC+4) + instantaneous
 * in-memory status override cache.
 *
 * All dates are handled strictly as ISO "YYYY-MM-DD" strings so Node/pg timezone
 * conversions never shift calendar dates by a day.
 */

export const MAURITIUS_TIMEZONE = "Indian/Mauritius"

/**
 * Returns today's calendar date in Mauritius (UTC+4) as "YYYY-MM-DD".
 */
export function getTodayMauritius(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: MAURITIUS_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now)
}

/**
 * Default account access expiry date: 31 December of the current Mauritius year.
 */
export function getDefaultActiveUntil(now: Date = new Date()): string {
  const year = getTodayMauritius(now).slice(0, 4)
  return `${year}-12-31`
}

/**
 * Validates a calendar date string strictly as "YYYY-MM-DD" (rejects invalid
 * dates like "2026-02-31"). Returns normalized "YYYY-MM-DD" or null.
 */
export function parseIsoDate(value: unknown): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (year < 2020 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null
  }
  const probe = new Date(Date.UTC(year, month - 1, day))
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null
  }
  return trimmed
}

/**
 * True when an account has an expiry date strictly earlier than today (Mauritius).
 * Access stays valid through the entire `activeUntil` date and ends at 00:00 the next day.
 */
export function isAccessExpired(
  activeUntil: string | null | undefined,
  today: string = getTodayMauritius()
): boolean {
  if (!activeUntil) return false
  return activeUntil < today
}

/**
 * Effective active status combining manual enable/disable and automatic expiry.
 */
export function isAccountEffectivelyActive(
  isActive: boolean | null | undefined,
  activeUntil: string | null | undefined,
  today: string = getTodayMauritius()
): boolean {
  if (isActive === false) return false
  if (isAccessExpired(activeUntil, today)) return false
  return true
}

// ---------------------------------------------------------------------------
// Instantaneous in-memory status override cache (shared across Next.js chunks)
// ---------------------------------------------------------------------------

export interface CachedAccountStatus {
  isActive: boolean
  activeUntil: string | null
  updatedAt: number
}

// Longer than ACCOUNT_STATUS_REFRESH_MS (60s) so JWT callbacks always sync with DB before expiry
const CACHE_TTL_MS = 5 * 60 * 1000
const MAX_CACHE_ENTRIES = 5000

const globalForStatus = globalThis as unknown as {
  __hmAccountStatusCache?: Map<number, CachedAccountStatus>
}

function getCacheMap(): Map<number, CachedAccountStatus> {
  if (!globalForStatus.__hmAccountStatusCache) {
    globalForStatus.__hmAccountStatusCache = new Map()
  }
  return globalForStatus.__hmAccountStatusCache
}

/**
 * Immediately push an admin status/expiry change so already-logged-in sessions
 * reflect Disable / Re-enable / Access Until changes on their very next request (0s delay).
 */
export function setCachedAccountStatus(
  userId: number,
  status: { isActive: boolean; activeUntil: string | null }
): void {
  if (!Number.isInteger(userId) || userId <= 0) return
  const map = getCacheMap()
  const now = Date.now()
  if (map.size >= MAX_CACHE_ENTRIES) {
    for (const [key, entry] of map.entries()) {
      if (now - entry.updatedAt > CACHE_TTL_MS) map.delete(key)
    }
  }
  map.set(userId, {
    isActive: status.isActive,
    activeUntil: status.activeUntil ?? null,
    updatedAt: now,
  })
}

export function getCachedAccountStatus(userId: number): CachedAccountStatus | null {
  if (!Number.isInteger(userId) || userId <= 0) return null
  const map = getCacheMap()
  const entry = map.get(userId)
  if (!entry) return null
  if (Date.now() - entry.updatedAt > CACHE_TTL_MS) {
    map.delete(userId)
    return null
  }
  return entry
}
