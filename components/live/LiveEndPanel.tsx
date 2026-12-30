"use client"

import { useEffect, useState } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { Download, Gift, Share2, Sparkles, Check } from "lucide-react"
import {
  LIVE_REACTIONS,
  rankEmoji,
  type LiveSnapshot,
} from "@/lib/live/shared"
import { findMeRow } from "@/components/live/LiveStage"
import { LiveLeaderboard, springPop } from "@/components/live/LiveVisuals"
import { QuizAnswerReview, type QuizReviewItem } from "@/components/quiz/QuizAnswerReview"
import { SITE_URL } from "@/lib/seo"
import { useGameSounds } from "@/hooks/use-game-sounds"

interface CollectedGift {
  giftType: string
  title: string
  message: string
  rank: number | null
  score: number
  name: string
  sessionTitle: string
  topic: string
}

async function downloadCertificatePdf(gift: CollectedGift) {
  const { jsPDF } = await import("jspdf")
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" })
  // Soft cream/violet frame
  doc.setFillColor(245, 243, 255)
  doc.rect(0, 0, 297, 210, "F")
  doc.setDrawColor(124, 58, 237)
  doc.setLineWidth(3)
  doc.roundedRect(12, 12, 273, 186, 8, 8, "S")
  doc.setDrawColor(245, 165, 36)
  doc.setLineWidth(1)
  doc.roundedRect(16, 16, 265, 178, 6, 6, "S")

  doc.setTextColor(91, 33, 182)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(14)
  doc.text("PSAC LEARNING HUB  -  GRADE6HG.COM", 148.5, 38, { align: "center" })

  doc.setTextColor(30, 41, 59)
  doc.setFontSize(34)
  doc.text("Certificate of Achievement", 148.5, 62, { align: "center" })

  doc.setFont("helvetica", "normal")
  doc.setFontSize(15)
  doc.setTextColor(71, 85, 105)
  doc.text("Proudly presented to", 148.5, 82, { align: "center" })

  doc.setFont("helvetica", "bold")
  doc.setFontSize(28)
  doc.setTextColor(124, 58, 237)
  doc.text(gift.name, 148.5, 102, { align: "center" })

  doc.setFont("helvetica", "normal")
  doc.setFontSize(14)
  doc.setTextColor(51, 65, 85)
  const rankPart = gift.rank ? `Rank #${gift.rank}  -  ` : ""
  doc.text(`for taking part in "${gift.sessionTitle}" (${gift.topic})`, 148.5, 122, { align: "center" })
  doc.setFont("helvetica", "bold")
  doc.text(`${rankPart}${gift.score.toLocaleString()} points`, 148.5, 134, { align: "center" })

  if (gift.title || gift.message) {
    doc.setFont("helvetica", "italic")
    doc.setFontSize(12)
    doc.setTextColor(100, 116, 139)
    const note = [gift.title, gift.message].filter(Boolean).join(" - ")
    doc.text(doc.splitTextToSize(note, 220), 148.5, 152, { align: "center" })
  }

  const today = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Indian/Mauritius",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date())
  doc.setFont("helvetica", "normal")
  doc.setFontSize(11)
  doc.setTextColor(100, 116, 139)
  doc.text(`Awarded on ${today} (Mauritius)`, 148.5, 178, { align: "center" })

  doc.save(`grade6hg-live-certificate-${gift.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.pdf`)
}

export function LiveEndPanel({
  snap,
  onReact,
}: {
  snap: LiveSnapshot
  onReact: (emoji: string) => void
}) {
  const { playStar, playClick } = useGameSounds()
  const meRow = findMeRow(snap)
  const isPlayer = snap.role === "player" && !!snap.me && !snap.me.removed
  const [review, setReview] = useState<QuizReviewItem[]>([])
  const [loadingReview, setLoadingReview] = useState(false)
  const [gift, setGift] = useState<CollectedGift | null>(null)
  const [collecting, setCollecting] = useState(false)
  const [giftError, setGiftError] = useState<string | null>(null)
  const [reactCooldown, setReactCooldown] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!isPlayer) return
    let active = true
    setLoadingReview(true)
    fetch(`/api/live/${snap.meta.id}/review`)
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d) => {
        if (active) setReview(Array.isArray(d?.items) ? d.items : [])
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingReview(false)
      })
    return () => {
      active = false
    }
  }, [isPlayer, snap.meta.id])

  const handleCollect = async () => {
    if (collecting) return
    setCollecting(true)
    setGiftError(null)
    try {
      const res = await fetch(`/api/live/${snap.meta.id}/gift`, { method: "POST" })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setGiftError(data.error || "Could not collect gift right now.")
      } else {
        setGift(data)
        playStar()
      }
    } catch {
      setGiftError("Network error. Please try again.")
    } finally {
      setCollecting(false)
    }
  }

  const sendReaction = (emoji: string) => {
    if (reactCooldown) return
    setReactCooldown(true)
    playClick()
    onReact(emoji)
    setTimeout(() => setReactCooldown(false), 1200)
  }

  const badge = meRow ? rankEmoji(meRow.rank, Math.max(1, snap.playerCount)) : null
  const shareText = meRow
    ? `I finished #${meRow.rank} out of ${snap.playerCount} with ${meRow.score.toLocaleString()} points in "${snap.meta.title}" on PSAC Learning Hub! ${SITE_URL}/live`
    : `Check out "${snap.meta.title}" on PSAC Learning Hub! ${SITE_URL}/live`
  const waHref = `https://wa.me/?text=${encodeURIComponent(shareText)}`

  return (
    <div className="mt-6 space-y-6">
      {/* Live floating emoji reaction bar */}
      {isPlayer && (
        <div className="flex flex-col items-center gap-2 rounded-3xl bg-white/90 p-4 shadow-sm">
          <p className="text-xs font-black uppercase tracking-wide text-slate-400">Send a live reaction</p>
          <div className="flex flex-wrap justify-center gap-2">
            {LIVE_REACTIONS.map((emoji) => (
              <motion.button
                key={emoji}
                type="button"
                whileTap={{ scale: 0.85 }}
                whileHover={{ scale: 1.15 }}
                disabled={reactCooldown}
                onClick={() => sendReaction(emoji)}
                className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-50 text-2xl shadow-xs transition-opacity hover:bg-violet-100 disabled:opacity-50"
                aria-label={`React ${emoji}`}
              >
                {emoji}
              </motion.button>
            ))}
          </div>
        </div>
      )}

      {/* Personal rank & WhatsApp share */}
      {isPlayer && meRow && badge && (
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={springPop}
          className="rounded-3xl border-2 border-violet-200 bg-gradient-to-br from-violet-50 via-white to-amber-50 p-5 text-center shadow-sm"
        >
          <div className="text-5xl">{badge.emoji}</div>
          <p className="mt-1 font-display text-2xl font-extrabold text-slate-900">{badge.label}</p>
          <p className="mt-1 text-sm font-bold text-slate-600">
            Rank <span className="text-violet-700">#{meRow.rank}</span> of {snap.playerCount} ·{" "}
            <span className="text-violet-700">{meRow.score.toLocaleString()} points</span>
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full bg-emerald-600 px-5 py-2.5 text-sm font-black text-white shadow-sm hover:bg-emerald-700"
            >
              <Share2 className="h-4 w-4" />
              Share result on WhatsApp
            </a>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(shareText)
                  setCopied(true)
                  setTimeout(() => setCopied(false), 2000)
                } catch {}
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2.5 text-sm font-extrabold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
            >
              {copied ? <Check className="h-4 w-4 text-emerald-600" /> : null}
              {copied ? "Copied!" : "Copy text"}
            </button>
          </div>
        </motion.div>
      )}

      {/* Gift collection set by admin */}
      {isPlayer && snap.meta.giftType !== "none" && snap.me?.giftEligible && (
        <div className="rounded-3xl border-2 border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50 p-5 text-center shadow-sm">
          <AnimatePresence mode="wait">
            {!gift ? (
              <motion.div key="unopened" exit={{ opacity: 0, scale: 0.9 }} className="flex flex-col items-center gap-3">
                <motion.div
                  animate={{ rotate: [-5, 5, -5, 5, 0] }}
                  transition={{ duration: 1.4, repeat: Infinity, repeatDelay: 1.2 }}
                  className="flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-400 text-3xl text-white shadow-md"
                >
                  <Gift className="h-9 w-9" />
                </motion.div>
                <div>
                  <p className="font-display text-xl font-extrabold text-amber-950">
                    {snap.me?.giftCollected ? "Your session gift is ready" : "You have a gift to collect!"}
                  </p>
                  <p className="text-sm font-semibold text-amber-800">
                    {snap.meta.giftTitle || "Reward from your Live Quiz host"}
                  </p>
                </div>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  disabled={collecting}
                  onClick={handleCollect}
                  className="inline-flex items-center gap-2 rounded-full bg-amber-500 px-6 py-3 text-sm font-black text-white shadow-[0_4px_0_#b45309] hover:bg-amber-600 disabled:opacity-60"
                >
                  <Sparkles className="h-4 w-4" />
                  {collecting ? "Opening…" : snap.me?.giftCollected ? "View my gift" : "Collect gift"}
                </motion.button>
                {giftError && <p className="text-xs font-bold text-rose-600">{giftError}</p>}
              </motion.div>
            ) : (
              <motion.div
                key="opened"
                initial={{ opacity: 0, scale: 0.75 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={springPop}
                className="flex flex-col items-center gap-2"
              >
                <span className="text-5xl">
                  {gift.giftType === "certificate" ? "📜" : gift.giftType === "badge" ? "🏅" : "🎁"}
                </span>
                <p className="font-display text-2xl font-extrabold text-amber-950">{gift.title}</p>
                {gift.message && (
                  <p className="max-w-md whitespace-pre-line text-sm font-semibold text-amber-900">{gift.message}</p>
                )}
                {gift.giftType === "certificate" && (
                  <button
                    type="button"
                    onClick={() => void downloadCertificatePdf(gift)}
                    className="mt-2 inline-flex items-center gap-2 rounded-full bg-violet-600 px-5 py-2.5 text-sm font-black text-white shadow-sm hover:bg-violet-700"
                  >
                    <Download className="h-4 w-4" />
                    Download PDF Certificate
                  </button>
                )}
                <p className="mt-1 text-xs font-bold text-amber-700">Saved to your Profile &amp; Live Quiz record ✓</p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {isPlayer && snap.meta.giftType !== "none" && !snap.me?.giftEligible && (
        <div className="rounded-3xl border border-amber-200 bg-amber-50/70 p-4 text-center text-sm font-semibold text-amber-900">
          🎁 Session gift ({snap.meta.giftTitle || "Reward"}) is awarded to{" "}
          <strong>{snap.meta.giftScope === "winner" ? "1st place" : "the Top 3 players"}</strong>. Great effort — keep practising!
        </div>
      )}

      {/* Full final leaderboard */}
      {snap.leaderboard.length > 0 && (
        <div className="rounded-3xl bg-white/95 p-4 sm:p-5 shadow-sm">
          <h3 className="mb-3 font-display text-xl font-extrabold text-slate-900">Final Standings</h3>
          <p className="mb-3 text-xs font-semibold text-slate-400">
            Hover or tap any player to view accuracy, speed and streak.
          </p>
          <LiveLeaderboard rows={snap.leaderboard} meRow={isPlayer ? meRow : null} maxRows={10} />
        </div>
      )}

      {/* End-of-quiz personal answer review */}
      {isPlayer && (
        <QuizAnswerReview
          items={review}
          loading={loadingReview}
          heading="Your Live Quiz Answer Review"
          subtitle="Check every question from this session, your locked answer, and the correct answer."
        />
      )}
    </div>
  )
}
