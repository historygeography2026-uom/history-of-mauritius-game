import type { MetadataRoute } from "next"
import { SITE_URL } from "@/lib/seo"

const PRIVATE_DISALLOW = [
  "/admin",
  "/admin/",
  "/api/",
  "/auth/",
  "/profile",
  "/history",
  "/live/host",
  "/live/host/",
  "/gs4",
  "/gs4/",
]

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: [
          "Googlebot",
          "Bingbot",
          "DuckDuckBot",
          "YandexBot",
          "Applebot",
          "Applebot-Extended",
          "Google-Extended",
          "OAI-SearchBot",
          "GPTBot",
          "ChatGPT-User",
          "PerplexityBot",
          "ClaudeBot",
          "Meta-ExternalAgent",
          "Amazonbot",
        ],
        allow: "/",
        disallow: PRIVATE_DISALLOW,
      },
      {
        userAgent: "*",
        allow: "/",
        disallow: PRIVATE_DISALLOW,
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  }
}
