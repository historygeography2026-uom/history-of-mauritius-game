import { pool } from "@/lib/db"
import { isScienceUnitNo, gradeForUnitNo } from "@/lib/live/questions"

const clampInt = (v: unknown, min: number, max: number, def: number) => {
  const n = Math.round(Number(v))
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def
}

/** Validates and normalises the admin create/edit form. */
export async function normaliseSessionInput(body: any) {
  const title = String(body?.title ?? "").trim().slice(0, 120)
  if (title.length < 3) throw new Error("Please enter a title (at least 3 characters).")
  const format = ["competition", "contest", "event"].includes(body?.format) ? body.format : "competition"
  const requirePin = body?.requirePin !== false
  // Open (No PIN) sessions are always public so any registered student can join with 1 click
  const visibility = !requirePin ? "public" : body?.visibility === "private" ? "private" : "public"
  const pacing = body?.pacing === "host" ? "host" : "auto"
  const unitIds: number[] = Array.from(
    new Set<number>((Array.isArray(body?.unitIds) ? body.unitIds : []).map(Number).filter((n: number) => Number.isInteger(n) && n > 0))
  )
  if (!unitIds.length) throw new Error("Choose at least one unit.")
  const unitRes = await pool.query(`SELECT id, unit_no FROM practice_units WHERE id = ANY($1::bigint[])`, [unitIds])
  if (unitRes.rows.length !== unitIds.length) throw new Error("One of the selected units no longer exists.")
  if (!body?.includeScience && unitRes.rows.some((r: any) => isScienceUnitNo(Number(r.unit_no)))) {
    throw new Error("Science units are hidden by default. Tick 'Include Science' to use them.")
  }
  const grades = Array.from(new Set(unitRes.rows.map((r: any) => gradeForUnitNo(Number(r.unit_no)))))
  const types = (Array.isArray(body?.types) ? body.types : ["mcq", "truefalse"]).filter((t: string) =>
    ["mcq", "truefalse"].includes(t)
  ) as Array<"mcq" | "truefalse">
  if (!types.length) throw new Error("Choose at least one question type.")

  let scheduledAt = body?.scheduledAt ? new Date(body.scheduledAt) : new Date(Date.now() + 10 * 60_000)
  if (Number.isNaN(scheduledAt.getTime())) throw new Error("Invalid start date/time.")
  if (scheduledAt.getTime() < Date.now() - 60_000) scheduledAt = new Date()
  if (scheduledAt.getTime() > Date.now() + 120 * 24 * 3600_000) throw new Error("Start time must be within 120 days.")

  const giftType = ["none", "badge", "certificate", "message"].includes(body?.giftType) ? body.giftType : "none"
  const giftScope = ["all", "top3", "winner"].includes(body?.giftScope) ? body.giftScope : "all"
  const giftPayload =
    giftType === "none"
      ? null
      : {
          title: String(body?.giftTitle ?? "").trim().slice(0, 80) || "Live Quiz Gift",
          message: String(body?.giftMessage ?? "").trim().slice(0, 400),
        }

  return {
    title,
    format,
    visibility,
    requirePin,
    pacing,
    unitIds,
    grade: grades.join(", ").slice(0, 40),
    types,
    questionCount: clampInt(body?.questionCount, 3, 40, 10),
    questionSeconds: clampInt(body?.questionSeconds, 10, 90, 20),
    breakSeconds: clampInt(body?.breakSeconds, 5, 60, 15),
    lobbyOpenMinutes: clampInt(body?.lobbyOpenMinutes, 0, 30, 2),
    readSeconds: clampInt(body?.readSeconds, 0, 5, 1),
    maxPlayers: clampInt(body?.maxPlayers, 2, 250, 50),
    showAnswers: body?.showAnswers !== false,
    doubleFinal: body?.doubleFinal === true,
    streakBonus: body?.streakBonus === true,
    scheduledAt,
    giftType,
    giftScope,
    giftPayload,
  }
}

