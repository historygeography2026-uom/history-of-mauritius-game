import type { Metadata } from "next"
import { ErrorBoundary } from "@/components/error-boundary"
import { SITE_URL } from "@/lib/seo"

export const metadata: Metadata = {
  title: "Game Mode - History & Geography Levels",
  description:
    "Play progressive Easy, Medium, and Hard History and Geography quiz levels for Mauritius PSAC primary students. Score 70% to unlock the next level.",
  alternates: {
    canonical: "/game",
  },
  openGraph: {
    title: "Game Mode - History & Geography Levels | PSAC Learning Hub",
    description:
      "Master Mauritius History and Geography across 3 gamified difficulty levels on PSAC Learning Hub.",
    url: `${SITE_URL}/game`,
  },
}

export default function GameLayout({ children }: { children: React.ReactNode }) {
  return <ErrorBoundary fallbackTitle="Oops! The quiz had a hiccup">{children}</ErrorBoundary>
}
