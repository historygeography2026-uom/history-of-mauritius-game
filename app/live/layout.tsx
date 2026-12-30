import type { Metadata } from "next"
import { SITE_URL } from "@/lib/seo"

export const metadata: Metadata = {
  title: "Live Quiz - Real-Time PSAC History & Geography Competitions",
  description:
    "Join live History and Geography quiz competitions and events on PSAC Learning Hub (grade6hg.com) with real-time leaderboards.",
  alternates: { canonical: "/live" },
  openGraph: {
    title: "Live Quiz | PSAC Learning Hub",
    description: "Compete in real-time Mauritius History and Geography live quiz events for Grades 4, 5 and 6.",
    url: `${SITE_URL}/live`,
  },
}

export default function LiveLayout({ children }: { children: React.ReactNode }) {
  return children
}
