import type { MetadataRoute } from "next"
import { SITE_URL } from "@/lib/seo"
import { SYLLABUS_UNITS } from "@/lib/syllabus-data"

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date()

  const corePages: MetadataRoute.Sitemap = [
    {
      url: SITE_URL,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 1.0,
    },
    {
      url: `${SITE_URL}/syllabus`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/explore-map`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.85,
    },
    {
      url: `${SITE_URL}/practice`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${SITE_URL}/g4`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${SITE_URL}/live`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.85,
    },
    {
      url: `${SITE_URL}/leaderboard`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.7,
    },
  ]

  const unitPages: MetadataRoute.Sitemap = SYLLABUS_UNITS.map((unit) => ({
    url: `${SITE_URL}/syllabus/${unit.slug}`,
    lastModified: now,
    changeFrequency: "monthly",
    priority: unit.grade === 6 ? 0.85 : 0.8,
  }))

  return [...corePages, ...unitPages]
}
