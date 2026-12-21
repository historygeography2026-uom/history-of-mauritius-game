"use client"

import { useState } from "react"
import { Check, Link2, Share2 } from "lucide-react"
import { SITE_URL } from "@/lib/seo"

interface ShareBarProps {
  path?: string
  title?: string
  compact?: boolean
}

export function ShareBar({
  path = "/",
  title = "PSAC Learning Hub — Free Mauritius History & Geography Quizzes (Grades 4, 5 & 6)",
  compact = false,
}: ShareBarProps) {
  const [copied, setCopied] = useState(false)
  const shareUrl = path.startsWith("http") ? path : `${SITE_URL}${path === "/" ? "" : path}`
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(`${title}\n${shareUrl}`)}`
  const facebookHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2200)
    } catch {
      // ignore clipboard errors on restricted browsers
    }
  }

  return (
    <div className={`flex flex-wrap items-center justify-center gap-2 ${compact ? "mt-3" : "mt-5"}`}>
      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600">
        <Share2 className="h-3.5 w-3.5 text-sky-600" />
        Share with parents &amp; students:
      </span>
      <a
        href={whatsappHref}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-emerald-700"
      >
        WhatsApp
      </a>
      <a
        href={facebookHref}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-blue-700"
      >
        Facebook
      </a>
      <button
        type="button"
        onClick={handleCopy}
        className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-700 shadow-xs transition-colors hover:bg-slate-50"
      >
        {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Link2 className="h-3.5 w-3.5" />}
        {copied ? "Link Copied!" : "Copy Link"}
      </button>
    </div>
  )
}
