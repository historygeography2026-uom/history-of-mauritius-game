/**
 * Short-TTL in-memory cache for rarely changing practice unit lists + counts.
 * Shared on globalThis so admin question/unit mutations invalidate public routes immediately.
 */

const UNIT_CACHE_TTL_MS = 5 * 60 * 1000 // 5 minutes

interface CacheEntry<T> {
  data: T
  expiresAt: number
}

const globalForUnits = globalThis as unknown as {
  __hmPracticeUnitsCache?: Map<string, CacheEntry<any>>
}

function getCache(): Map<string, CacheEntry<any>> {
  if (!globalForUnits.__hmPracticeUnitsCache) {
    globalForUnits.__hmPracticeUnitsCache = new Map()
  }
  return globalForUnits.__hmPracticeUnitsCache
}

export async function getCachedPracticeUnits<T>(
  key: "g56" | "g4",
  loader: () => Promise<T>
): Promise<T> {
  const cache = getCache()
  const now = Date.now()
  const hit = cache.get(key)
  if (hit && hit.expiresAt > now) {
    return hit.data as T
  }
  const data = await loader()
  cache.set(key, { data, expiresAt: now + UNIT_CACHE_TTL_MS })
  return data
}

export function invalidatePracticeUnitsCache(): void {
  globalForUnits.__hmPracticeUnitsCache?.clear()
}
