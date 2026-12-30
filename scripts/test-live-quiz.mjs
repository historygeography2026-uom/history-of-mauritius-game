/**
 * Automated verification script for the Live Quiz feature.
 * Uses Node 24 native TypeScript stripping + module.registerHooks for "@/..." aliases
 * to test the actual production modules:
 *   - lib/live/shared.ts (scoring, display names, neutral rank emojis)
 *   - lib/live/qr.ts (ISO/IEC 18004 QR matrix & SVG)
 *   - lib/live/questions.ts (both MCQ formats, True/False, broken row rejection, grading)
 *   - lib/live/hub.ts (full DB-backed room lifecycle, late joiner -> spectator,
 *     read-window rejection, double-lock rejection, pause/resume, restart recovery,
 *     gift collection, and clean teardown of all temporary rows).
 *
 * Run: node --experimental-strip-types scripts/test-live-quiz.mjs
 */
import assert from "node:assert/strict"
import fs from "node:fs"
import module from "node:module"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, "..")

// Register "@/*" path alias resolution for Node ESM loader
module.registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const base = path.join(root, specifier.slice(2))
      for (const candidate of [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")]) {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          return { url: pathToFileURL(candidate).href, shortCircuit: true }
        }
      }
    }
    return nextResolve(specifier, context)
  },
})

// Load .env.local if present
const envFile = path.join(root, ".env.local")
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith("#")) continue
    const eq = trimmed.indexOf("=")
    if (eq <= 0) continue
    const key = trimmed.slice(0, eq).trim()
    let val = trimmed.slice(eq + 1).trim()
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1)
    }
    if (!(key in process.env)) process.env[key] = val
  }
}

let passed = 0
function test(name, fn) {
  return Promise.resolve()
    .then(fn)
    .then(() => {
      passed++
      console.log(`  PASS  ${name}`)
    })
}

async function run() {
  console.log("=== Live Quiz Automated Verification ===")

  const shared = await import("../lib/live/shared.ts")
  const qr = await import("../lib/live/qr.ts")
  const questions = await import("../lib/live/questions.ts")

  // 1. Scoring
  await test("Scoring awards 500..1000 for correct and 0 for wrong", () => {
    assert.equal(shared.computeBasePoints(false, 1000, 20000), 0)
    assert.equal(shared.computeBasePoints(true, 0, 20000), 1000)
    assert.equal(shared.computeBasePoints(true, 10000, 20000), 750)
    assert.equal(shared.computeBasePoints(true, 20000, 20000), 500)
    assert.equal(shared.computeBasePoints(true, 99999, 20000), 500)
  })

  // 2. Privacy display names (R15)
  await test("Display name formats First L. and never leaks an email", () => {
    assert.equal(shared.toLiveDisplayName("aisha ramdin", 3), "Aisha R.")
    assert.equal(shared.toLiveDisplayName("Kiana", 4), "Kiana")
    assert.equal(shared.toLiveDisplayName("student@gmail.com", 7), "Player 7")
    assert.equal(shared.toLiveDisplayName("", 12), "Player 12")
    assert.equal(shared.toLiveDisplayName(null, 5), "Player 5")
  })

  // 3. Neutral emojis (D4 - no crying face)
  await test("Rank emoji never uses crying faces for low ranks", () => {
    assert.equal(shared.rankEmoji(1, 30).emoji, "🏆")
    assert.equal(shared.rankEmoji(2, 30).emoji, "🥈")
    assert.equal(shared.rankEmoji(3, 30).emoji, "🥉")
    const low = shared.rankEmoji(30, 30)
    assert.notEqual(low.emoji, "😢")
    assert.notEqual(low.emoji, "😭")
    assert.equal(low.emoji, "💪")
  })

  // 4. QR code structure
  await test("QR code generates valid square matrix + SVG with finder patterns", () => {
    const url = "https://www.grade6hg.com/live/628491"
    const mat = qr.generateQrMatrix(url)
    assert.ok(mat.length >= 25 && mat.length % 4 === 1, `Expected valid QR size, got ${mat.length}`)
    assert.equal(mat[0].length, mat.length)
    assert.equal(mat[0][0], true)
    assert.equal(mat[0][6], true)
    assert.equal(mat[6][0], true)
    assert.equal(mat[3][3], true)
    assert.equal(mat[1][1], false)
    const svg = qr.generateQrSvg(url)
    assert.ok(svg.startsWith("<svg") && svg.endsWith("</svg>"))
  })

  // 5. Dual-format MCQ + True/False sanitiser & grading (R11, R13)
  await test("toLiveQuestion & gradeLiveChoice handle legacy MCQ, Excel MCQ, True/False and reject unsupported/broken rows", () => {
    const qLegacy = questions.toLiveQuestion({
      id: 1,
      question_type: "mcq",
      question_text: "Year of Mauritian Independence?",
      answer_data: {
        options: [
          { text: "1810", is_correct: false },
          { text: "1968", is_correct: true },
          { text: "1992", is_correct: false },
        ],
      },
    })
    assert.ok(qLegacy)
    assert.equal(qLegacy.correctIndex, 1)
    assert.equal(questions.gradeLiveChoice(qLegacy, 1), true)
    assert.equal(questions.gradeLiveChoice(qLegacy, 0), false)

    const qExcel = questions.toLiveQuestion({
      id: 2,
      question_type: "mcq",
      question_text: "Capital of Mauritius?",
      answer_data: {
        options: ["Port Louis", "Curepipe", "Mahebourg", "Quatre Bornes"],
        correct_answer: "Port Louis",
      },
    })
    assert.ok(qExcel)
    assert.equal(qExcel.correctIndex, 0)
    assert.equal(questions.gradeLiveChoice(qExcel, 0), true)
    assert.equal(questions.gradeLiveChoice(qExcel, 2), false)

    const qTf = questions.toLiveQuestion({
      id: 3,
      question_type: "truefalse",
      question_text: "Mauritius became a Republic in 1992.",
      answer_data: { correct_answer: true },
    })
    assert.ok(qTf)
    assert.deepEqual(qTf.options, ["True", "False"])
    assert.equal(qTf.correctIndex, 0)
    assert.equal(questions.gradeLiveChoice(qTf, 0), true)
    assert.equal(questions.gradeLiveChoice(qTf, 1), false)

    // Unsupported type (matching) must return null
    assert.equal(
      questions.toLiveQuestion({
        id: 4,
        question_type: "matching",
        question_text: "Match pairs",
        answer_data: { pairs: [{ left: "a", right: "b" }] },
      }),
      null
    )

    // Broken MCQ (no correct option) must return null
    assert.equal(
      questions.toLiveQuestion({
        id: 5,
        question_type: "mcq",
        question_text: "Broken",
        answer_data: { options: ["A", "B"], correct_answer: "C" },
      }),
      null
    )
  })

  // 6. Static wiring checks (SQL backup, SSE headers, middleware)
  await test("SQL backup includes all 4 live_* tables in FK order", () => {
    const backupSrc = fs.readFileSync(path.join(root, "app/api/admin/export-sql/route.ts"), "utf8")
    const iUsers = backupSrc.indexOf('"users"')
    const iSess = backupSrc.indexOf('"live_sessions"')
    const iPlay = backupSrc.indexOf('"live_players"')
    const iAns = backupSrc.indexOf('"live_answers"')
    const iInv = backupSrc.indexOf('"live_invites"')
    assert.ok(iUsers > 0 && iSess > iUsers && iPlay > iSess && iAns > iPlay && iInv > iSess)
  })

  await test("SSE stream sets no-transform & X-Accel-Buffering: no (R2)", () => {
    const streamSrc = fs.readFileSync(path.join(root, "app/api/live/[id]/stream/route.ts"), "utf8")
    assert.ok(streamSrc.includes("no-cache, no-transform"))
    assert.ok(streamSrc.includes('"X-Accel-Buffering": "no"'))
    assert.ok(streamSrc.includes('runtime = "nodejs"'))
  })

  // 7. Full LiveHub + PostgreSQL integration & restart recovery test
  if (process.env.DATABASE_URL) {
    const { pool } = await import("../lib/db.ts")
    const { ensureSchema } = await import("../lib/schema.ts")
    const hub = await import("../lib/live/hub.ts")

    let testSessionId = null
    const testPin = "999991"
    try {
      await ensureSchema()

      // Find 2 existing users and 3 usable practice MCQ/TF questions (read-only lookup)
      const uRes = await pool.query(`SELECT id, name FROM users ORDER BY id ASC LIMIT 2`)
      const qRes = await pool.query(
        `SELECT id, question_type, question_text, answer_data
           FROM practice_questions
          WHERE is_active = TRUE AND question_type IN ('mcq','truefalse')
          LIMIT 25`
      )
      const usableQ = qRes.rows.map(questions.toLiveQuestion).filter(Boolean).slice(0, 3)

      if (uRes.rows.length >= 2 && usableQ.length >= 2) {
        const u1 = { id: Number(uRes.rows[0].id), name: uRes.rows[0].name || "Student One" }
        const u2 = { id: Number(uRes.rows[1].id), name: uRes.rows[1].name || "Student Two" }

        await pool.query(`DELETE FROM live_sessions WHERE pin = $1`, [testPin])
        const ins = await pool.query(
          `INSERT INTO live_sessions
             (pin, title, format, visibility, unit_ids, question_ids, question_seconds, break_seconds,
              lobby_open_minutes, read_seconds, max_players, pacing, show_answers, gift_type, gift_scope,
              gift_payload, scheduled_at, status, phase)
           VALUES ($1, '__automated_test__', 'competition', 'private', '{}', $2, 20, 15, 2, 1, 50, 'host',
                   FALSE, 'certificate', 'winner', '{"title":"Test Cert","message":"Bravo"}'::jsonb,
                   NOW() + interval '10 minutes', 'lobby', 'lobby')
           RETURNING id`,
          [testPin, usableQ.map((q) => q.id)]
        )
        testSessionId = Number(ins.rows[0].id)

        await test("LiveHub: immediate lobby join -> start -> late joiner spectator -> read window & double-lock -> pause/resume -> clean restart recovery -> hidden reveal -> winner-only gift", async () => {
          const r = await hub.getRoom(testSessionId)
          assert.ok(r)

          // Students can enter lobby right away (no premature lock-out)
          const j1 = await hub.joinRoom(r, u1, "🐢")
          assert.equal(j1.state, "joined")

          // Start session -> countdown -> advance to Q0
          await hub.hostAction(r, "start")
          assert.equal(r.status, "live")
          assert.equal(r.phase, "countdown")

          // Late joiner u2 -> spectator ONLY, never gets question payload
          const j2 = await hub.joinRoom(r, u2)
          assert.equal(j2.state, "spectator")
          const specSnap = hub.snapshotFor(r, "spectator", u2.id)
          assert.equal(specSnap.question, null)
          assert.equal(specSnap.reveal, null)

          // Move from countdown to Q0
          await hub.hostAction(r, "next")
          assert.equal(r.phase, "question")
          assert.equal(r.questionIndex, 0)

          // Read window check: answering immediately before answerOpenAt - 300ms fails
          await assert.rejects(() => hub.submitAnswer(r, u1.id, 0, usableQ[0].correctIndex), { code: "early" })

          // Simulate read window elapsed
          r.answerOpenAt = Date.now() - 1000
          const ansRes = await hub.submitAnswer(r, u1.id, 0, usableQ[0].correctIndex)
          assert.equal(ansRes.locked, true)

          // Personal stats row & locked-in waiting avatar list are populated on lock
          const playerSnap = hub.snapshotFor(r, "player", u1.id)
          assert.ok(playerSnap.me?.row)
          assert.equal(playerSnap.me.row.correct, 1)
          assert.equal(playerSnap.me.row.answered, 1)
          assert.equal(playerSnap.lockedPlayers.length, 1)
          assert.equal(playerSnap.lockedPlayers[0].avatar, "🐢")

          // Spectator never receives lockedPlayers or active question
          const specLockedSnap = hub.snapshotFor(r, "spectator", u2.id)
          assert.equal(specLockedSnap.lockedPlayers.length, 0)

          // Reactions are blocked before the end of the quiz
          assert.throws(() => hub.addReaction(r, u1.id, "🎉"), { code: "not_ended" })

          // Double answer rejected
          await assert.rejects(() => hub.submitAnswer(r, u1.id, 0, usableQ[0].correctIndex), { code: "locked" })

          // Spectator cannot answer
          await assert.rejects(() => hub.submitAnswer(r, u2.id, 0, 0), { code: "not_player" })

          // Pause & Resume keeps phase and remaining time
          await hub.hostAction(r, "pause")
          assert.equal(r.phase, "paused")
          assert.equal(r.pausedFrom, "question")
          assert.ok((r.pausedRemainingMs ?? 0) > 1000)

          // Restart recovery mid-question: spectator leaderboard must NOT leak Q0 points yet!
          hub.forgetRoom(testSessionId)
          const reloaded = await hub.getRoom(testSessionId)
          assert.ok(reloaded)
          assert.equal(reloaded.phase, "paused")
          assert.equal(reloaded.pausedFrom, "question")
          assert.equal(reloaded.questionIndex, 0)
          const specAfterRestart = hub.snapshotFor(reloaded, "spectator", u2.id)
          assert.equal(specAfterRestart.leaderboard[0]?.score ?? 0, 0)
          assert.ok((hub.playerFor(reloaded, u1.id)?.score ?? 0) >= 500)

          // Resume, reveal (show_answers = FALSE -> correctIndex MUST be null!)
          await hub.hostAction(reloaded, "resume")
          assert.equal(reloaded.phase, "question")
          await hub.hostAction(reloaded, "reveal_now")
          assert.equal(reloaded.phase, "reveal")
          const revSnap = hub.snapshotFor(reloaded, "player", u1.id)
          assert.equal(revSnap.reveal?.correctIndex, null)

          // End -> podium -> end-of-quiz reactions succeed & winner collects gift
          await hub.hostAction(reloaded, "end")
          assert.equal(reloaded.phase, "podium")
          assert.equal(hub.addReaction(reloaded, u1.id, "🎉").ok, true)
          const podSnap = hub.snapshotFor(reloaded, "player", u1.id)
          assert.equal(podSnap.me?.giftEligible, true)

          const gift = await hub.collectGift(reloaded, u1.id)
          assert.equal(gift.giftType, "certificate")
          assert.equal(gift.title, "Test Cert")

          // Cleanly cancel timers in memory
          hub.forgetRoom(testSessionId)
        })
      } else {
        console.log("  SKIP  LiveHub DB lifecycle (need >=2 users and >=2 MCQ/TF questions)")
      }
    } finally {
      if (testSessionId) {
        await pool.query(`DELETE FROM live_sessions WHERE id = $1`, [testSessionId]).catch(() => {})
      }
      await pool.end()
    }
  } else {
    console.log("  SKIP  DB live check (DATABASE_URL not set)")
  }

  console.log(`\nAll ${passed} checks passed!`)
  process.exit(0)
}

run().catch((err) => {
  console.error("TEST FAILED:", err)
  process.exit(1)
})
