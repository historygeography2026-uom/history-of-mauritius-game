import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/seo"
import { SYLLABUS_UNITS } from "@/lib/syllabus-data"

export const dynamic = "force-static"

function esc(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
}

/**
 * RSS 2.0 discovery feed for PSAC Learning Hub (grade6hg.com).
 * Helps search engines, educational aggregators, and feed readers discover
 * core portal pages and all 16 MIE History & Geography study guides.
 */
export async function GET() {
  const pubDate = new Date().toUTCString()

  const coreItems = [
    {
      title: "Live Quiz Competitions - PSAC History & Geography",
      link: `${SITE_URL}/live`,
      description:
        "Join real-time Mauritius History and Geography live quiz competitions and classroom events with animated leaderboards and end-of-quiz answer review.",
    },
    {
      title: "Interactive Map of Mauritius & Rodrigues",
      link: `${SITE_URL}/explore-map`,
      description:
        "Explore all 9 districts of Mauritius, mountains, volcanic craters, rivers, reservoirs, historical landmarks, and Rodrigues island.",
    },
    {
      title: "PSAC History & Geography Syllabus (Grades 4, 5 & 6)",
      link: `${SITE_URL}/syllabus`,
      description:
        "Browse all 16 MIE-aligned History and Geography study guides and practice units for Mauritius primary school students.",
    },
    {
      title: "Grade 5 & 6 PSAC Practice Quizzes",
      link: `${SITE_URL}/practice`,
      description:
        "Adaptive topic-by-topic History and Geography quizzes across 5 interactive question types for Grade 5 and Grade 6 PSAC revision.",
    },
    {
      title: "Grade 4 History & Geography Practice",
      link: `${SITE_URL}/g4`,
      description:
        "Free MIE-aligned Grade 4 History and Geography quizzes covering maps, natural environment, weather, locality, and voyages of discovery.",
    },
  ]

  const unitItems = SYLLABUS_UNITS.map((u) => ({
    title: `Grade ${u.grade} Unit ${u.gradeUnitNo}: ${u.title} (MIE Study Guide)`,
    link: `${SITE_URL}/syllabus/${u.slug}`,
    description: `${u.shortSummary} Key topics: ${u.keyTopics.slice(0, 4).join(", ")}.`,
  }))

  const itemsXml = [...coreItems, ...unitItems]
    .map(
      (item) => `    <item>
      <title>${esc(item.title)}</title>
      <link>${esc(item.link)}</link>
      <guid isPermaLink="true">${esc(item.link)}</guid>
      <description>${esc(item.description)}</description>
      <pubDate>${pubDate}</pubDate>
    </item>`
    )
    .join("\n")

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${esc(SITE_NAME)} - Mauritius PSAC History &amp; Geography</title>
    <link>${esc(SITE_URL)}</link>
    <atom:link href="${esc(`${SITE_URL}/feed.xml`)}" rel="self" type="application/rss+xml" />
    <description>${esc(SITE_DESCRIPTION)}</description>
    <language>en-mu</language>
    <lastBuildDate>${pubDate}</lastBuildDate>
${itemsXml}
  </channel>
</rss>`

  return new Response(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  })
}
