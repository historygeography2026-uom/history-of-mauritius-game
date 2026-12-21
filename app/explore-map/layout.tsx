import type { Metadata } from "next"
import { ErrorBoundary } from "@/components/error-boundary"
import { SITE_URL } from "@/lib/seo"

export const metadata: Metadata = {
  title: "Interactive Map of Mauritius & Rodrigues — Districts, Rivers & Landmarks",
  description:
    "Explore the interactive map of Mauritius and Rodrigues for PSAC primary Geography & History: districts, mountains, rivers, reservoirs, Port Louis, Le Morne, Aapravasi Ghat, and Port Mathurin.",
  alternates: {
    canonical: "/explore-map",
  },
  openGraph: {
    title: "Interactive Map of Mauritius & Rodrigues | PSAC Learning Hub",
    description:
      "Learn Mauritius and Rodrigues districts, rivers, mountains, and historical landmarks on an interactive kid-friendly map.",
    url: `${SITE_URL}/explore-map`,
  },
}

export default function ExploreMapLayout({ children }: { children: React.ReactNode }) {
  return <ErrorBoundary fallbackTitle="Oops! The map had a hiccup">{children}</ErrorBoundary>
}
