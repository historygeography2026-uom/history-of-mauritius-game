import { touchPresence, onlineCount } from "@/lib/live/presence"
import { isLiveEnabled, noStore } from "@/lib/live/route-utils"
import { touchHub } from "@/lib/live/hub"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

/**
 * GET /api/live/presence?k=<random client key>
 * Records a page as "online" (memory only) and returns the live feature status.
 * GET (not POST) so it does not go through the CSRF POST check on every ping.
 */
export async function GET(request: Request) {
  const url = new URL(request.url)
  const key = url.searchParams.get("k")
  if (key && /^[a-zA-Z0-9_-]{6,64}$/.test(key)) touchPresence(key)
  touchHub()
  return noStore({ enabled: await isLiveEnabled(), online: onlineCount() })
}
