import type { MetadataRoute } from "next"
import { SITE_URL } from "@/lib/seo"

const PRIVATE_DISALLOW = [
  "/admin",
  "/admin/",
  "/api/",
  "/auth/",
  "/profile",
  "/history",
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
          "OAI-SearchBot",
          "GPTBot",
          "ChatGPT-User",
          "PerplexityBot",
          "ClaudeBot",
          "Applebot",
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
