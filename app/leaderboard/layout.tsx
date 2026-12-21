import type { Metadata } from "next"
import { SITE_URL } from "@/lib/seo"

export const metadata: Metadata = {
  title: "Hall of Champions Leaderboard — Mauritius History & Geography",
  description:
    "View top student scores across History, Geography, and Combined PSAC quiz challenges on PSAC Learning Hub.",
  alternates: {
    canonical: "/leaderboard",
  },
  openGraph: {
    title: "Hall of Champions Leaderboard | PSAC Learning Hub",
    description:
      "Celebrate top student scores across Mauritius History and Geography quizzes.",
    url: `${SITE_URL}/leaderboard`,
  },
}

export default function LeaderboardLayout({ children }: { children: React.ReactNode }) {
  return children
}
