import type { Metadata } from "next"
import Link from "next/link"
import { SITE_URL } from "@/lib/seo"
import { SYLLABUS_UNITS } from "@/lib/syllabus-data"

export const metadata: Metadata = {
  title: "Grade 4 History & Geography Practice",
  description:
    "Interactive MIE-aligned History and Geography practice units for Grade 4 pupils in Mauritius: Working with Maps, Natural Environment, Weather, Locality, and Voyages of Discovery.",
  alternates: {
    canonical: "/g4",
  },
  openGraph: {
    title: "Grade 4 History & Geography Practice | PSAC Learning Hub",
    description:
      "Practise all 6 Grade 4 History and Geography units for Mauritius primary school students.",
    url: `${SITE_URL}/g4`,
  },
}

const g4Units = SYLLABUS_UNITS.filter((u) => u.grade === 4)

export default function Grade4Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <section
        aria-label="Grade 4 History and Geography Units"
        className="relative z-10 mx-auto max-w-5xl px-4 pb-10 pt-2"
      >
        <div className="rounded-3xl border border-emerald-100 bg-white/95 p-5 shadow-xs space-y-3">
          <h2 className="font-display text-lg font-extrabold text-slate-900">
            Grade 4 MIE History &amp; Geography Study Guides
          </h2>
          <p className="text-xs sm:text-sm text-slate-600">
            Revise all 6 Mauritius Grade 4 History and Geography textbook units before starting interactive practice quizzes:
          </p>
          <div className="flex flex-wrap gap-2">
            {g4Units.map((u) => (
              <Link
                key={u.slug}
                href={`/syllabus/${u.slug}`}
                className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
              >
                Unit {u.gradeUnitNo}: {u.title}
              </Link>
            ))}
          </div>
        </div>
      </section>
    </>
  )
}
