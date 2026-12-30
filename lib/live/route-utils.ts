import { NextResponse } from "next/server"
import { getSetting, setSetting } from "@/lib/app-settings"
import { LiveError } from "@/lib/live/hub"

export const SETTING_LIVE_ENABLED = "live_quiz_enabled"

/** Controls whether the Live Quiz button and public session list are visible. Defaults to ON unless admin turns it OFF. */
export async function isLiveEnabled(): Promise<boolean> {
  try {
    return (await getSetting(SETTING_LIVE_ENABLED)) !== "false"
  } catch {
    return true
  }
}

export async function setLiveEnabled(on: boolean) {
  await setSetting(SETTING_LIVE_ENABLED, on ? "true" : "false")
}

export function parseSessionId(raw: string): number | null {
  const id = Number(raw)
  return Number.isInteger(id) && id > 0 ? id : null
}

export function liveError(e: unknown) {
  if (e instanceof LiveError) {
    return NextResponse.json({ error: e.message, code: e.code }, { status: e.status })
  }
  console.error("[live] route error", e)
  return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 })
}

export function noStore(body: unknown, init: ResponseInit = {}) {
  return NextResponse.json(body, {
    ...init,
    headers: { "Cache-Control": "no-store", ...(init.headers || {}) },
  })
}
