import type { Metadata } from "next"
import Link from "next/link"
import { SITE_URL } from "@/lib/seo"
import { SYLLABUS_UNITS } from "@/lib/syllabus-data"

export const metadata: Metadata = {
  title: "Grade 5 & 6 PSAC Practice Quizzes",
  description:
    "Topic-by-topic adaptive History and Geography practice quizzes for Mauritius Grade 5 and Grade 6 PSAC students aligned with MIE textbooks.",
  alternates: {
    canonical: "/practice",
  },
  openGraph: {
    title: "Grade 5 & 6 PSAC Practice Quizzes | PSAC Learning Hub",
    description:
      "Practise all 10 MIE History & Geography units for Mauritius Grades 5 and 6 with end-of-quiz answer review.",
    url: `${SITE_URL}/practice`,
  },
}

const g56Units = SYLLABUS_UNITS.filter((u) => u.grade === 5 || u.grade === 6)

export default function PracticeLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <section
        aria-label="Grade 5 and 6 PSAC History and Geography Units"
        className="relative z-10 mx-auto max-w-5xl px-4 pb-10 pt-2"
      >
        <div className="rounded-3xl border border-emerald-100 bg-white/95 p-5 shadow-xs space-y-3">
          <h2 className="font-display text-lg font-extrabold text-slate-900">
            Grade 5 &amp; Grade 6 MIE History &amp; Geography Practice Units
          </h2>
          <p className="text-xs sm:text-sm text-slate-600">
            Adaptive practice covers all 10 official Mauritius Institute of Education (MIE) units across Multiple Choice, True/False, Fill-in-the-Blank, Matching, and Ordering questions. Explore the free study guides below:
          </p>
          <div className="flex flex-wrap gap-2">
            {g56Units.map((u) => (
              <Link
                key={u.slug}
                href={`/syllabus/${u.slug}`}
                className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
              >
                Grade {u.grade} Unit {u.gradeUnitNo}: {u.title}
              </Link>
            ))}
          </div>
        </div>
      </section>
    </>
  )
}
