import type { Metadata } from "next"
import Link from "next/link"
import { ErrorBoundary } from "@/components/error-boundary"
import { SITE_URL } from "@/lib/seo"
import { mauritiusDistricts } from "@/lib/mauritius-map-data"
import { mauritiusFeatures } from "@/lib/mauritius-features-data"
import { rodriguesLocations } from "@/lib/rodrigues-locations-data"

export const metadata: Metadata = {
  title: "Interactive Map of Mauritius & Rodrigues — Districts, Rivers & Landmarks",
  description:
    "Explore the interactive map of Mauritius and Rodrigues for PSAC primary Geography & History: all 9 districts, mountains, volcanic craters, rivers, reservoirs, Port Louis, Le Morne, Aapravasi Ghat, and Port Mathurin.",
  alternates: {
    canonical: "/explore-map",
  },
  openGraph: {
    title: "Interactive Map of Mauritius & Rodrigues | PSAC Learning Hub",
    description:
      "Learn Mauritius and Rodrigues districts, rivers, mountains, reservoirs, and historical landmarks on an interactive kid-friendly map.",
    url: `${SITE_URL}/explore-map`,
  },
}

const mountains = mauritiusFeatures.filter((f) => f.type === "mountain").map((f) => f.name)
const craters = mauritiusFeatures.filter((f) => f.type === "crater").map((f) => f.name)
const rivers = mauritiusFeatures.filter((f) => f.type === "river").map((f) => f.name)
const reservoirs = mauritiusFeatures.filter((f) => f.type === "reservoir").map((f) => f.name)
const districts = mauritiusDistricts.map((d) => d.name)
const rodriguesPlaces = rodriguesLocations.map((l) => l.name)

export default function ExploreMapLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ErrorBoundary fallbackTitle="Oops! The map had a hiccup">{children}</ErrorBoundary>

      <section
        aria-label="Mauritius and Rodrigues Geography Reference"
        className="relative z-10 mx-auto max-w-6xl px-4 pb-10 pt-2 md:px-8"
      >
        <div className="rounded-3xl border border-slate-200 bg-white/95 p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900">
                Mauritius &amp; Rodrigues Geography Quick Reference (PSAC Grades 4–6)
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Key districts, mountains, volcanic craters, rivers, reservoirs, and Rodrigues landmarks featured on the interactive map above.
              </p>
            </div>
            <Link
              href="/syllabus/grade-5-our-natural-environment"
              className="rounded-full bg-teal-600 px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-teal-700"
            >
              Revise Natural Environment Unit →
            </Link>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 text-sm text-slate-700">
            <div className="rounded-2xl bg-slate-50 p-4">
              <h3 className="font-bold text-slate-900 mb-1.5">9 Districts of Mauritius</h3>
              <p className="leading-relaxed">{districts.join(", ")}.</p>
            </div>
            <div className="rounded-2xl bg-slate-50 p-4">
              <h3 className="font-bold text-slate-900 mb-1.5">Mountains &amp; Volcanic Craters</h3>
              <p className="leading-relaxed">
                {[...mountains, ...craters].join(", ")}.
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50 p-4">
              <h3 className="font-bold text-slate-900 mb-1.5">Major Reservoirs &amp; Dams</h3>
              <p className="leading-relaxed">{reservoirs.join(", ")}.</p>
            </div>
            <div className="rounded-2xl bg-slate-50 p-4 md:col-span-2">
              <h3 className="font-bold text-slate-900 mb-1.5">Major Rivers of Mauritius</h3>
              <p className="leading-relaxed">{rivers.join(", ")}.</p>
            </div>
            <div className="rounded-2xl bg-slate-50 p-4">
              <h3 className="font-bold text-slate-900 mb-1.5">Rodrigues Island Landmarks</h3>
              <p className="leading-relaxed">{rodriguesPlaces.join(", ")}.</p>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
