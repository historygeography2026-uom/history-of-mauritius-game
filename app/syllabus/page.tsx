import type { Metadata } from "next"
import Link from "next/link"
import { ArrowLeft, BookOpen, Compass, Gamepad2, GraduationCap, HelpCircle, MapPin } from "lucide-react"
import { PRACTICE_TOPIC_TITLES } from "@/lib/practice-topics"
import { PSAC_FAQ_ITEMS, SITE_URL, buildFaqStructuredData } from "@/lib/seo"

export const metadata: Metadata = {
  title: "PSAC History & Geography Syllabus (Grades 4, 5 & 6) — Mauritius",
  description:
    "Complete overview of all 16 MIE-aligned History and Geography units for Mauritius Grades 4, 5, and 6 on PSAC Learning Hub, including interactive quizzes, Mauritius & Rodrigues map exploration, and FAQs.",
  alternates: {
    canonical: "/syllabus",
  },
  openGraph: {
    title: "PSAC History & Geography Syllabus (Grades 4, 5 & 6) — Mauritius",
    description:
      "Explore all 16 MIE-aligned History & Geography units for Mauritius PSAC primary students across Grades 4, 5, and 6.",
    url: `${SITE_URL}/syllabus`,
  },
}

const GRADE_CURRICULA = [
  {
    grade: "Grade 4 History & Geography",
    href: "/g4",
    cta: "Practise Grade 4 Units",
    badge: "6 MIE Units",
    accent: "border-emerald-300 bg-emerald-50/70",
    units: [11, 12, 13, 14, 15, 16].map((unitNo, idx) => ({
      label: `Unit ${idx + 1}`,
      title: PRACTICE_TOPIC_TITLES[unitNo],
    })),
  },
  {
    grade: "Grade 5 History & Geography",
    href: "/practice",
    cta: "Practise Grade 5 Units",
    badge: "5 MIE Units",
    accent: "border-sky-300 bg-sky-50/70",
    units: [1, 2, 3, 4, 5].map((unitNo) => ({
      label: `Unit ${unitNo}`,
      title: PRACTICE_TOPIC_TITLES[unitNo],
    })),
  },
  {
    grade: "Grade 6 History & Geography (PSAC)",
    href: "/practice",
    cta: "Practise Grade 6 Units",
    badge: "5 MIE Units",
    accent: "border-amber-300 bg-amber-50/70",
    units: [6, 7, 8, 9, 10].map((unitNo, idx) => ({
      label: `Unit ${idx + 1}`,
      title: PRACTICE_TOPIC_TITLES[unitNo],
    })),
  },
]

export default function SyllabusPage() {
  const faqLd = buildFaqStructuredData()

  return (
    <main className="relative z-10 min-h-screen px-4 py-8 md:px-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }}
      />

      <div className="mx-auto max-w-5xl space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full bg-white/95 px-4 py-2 text-sm font-bold text-slate-800 shadow-sm ring-1 ring-slate-200 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to PSAC Learning Hub
          </Link>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/explore-map"
              className="inline-flex items-center gap-1.5 rounded-full bg-teal-600 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-teal-700"
            >
              <Compass className="h-4 w-4" />
              Explore Mauritius Map
            </Link>
            <Link
              href="/practice"
              className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-blue-700"
            >
              <BookOpen className="h-4 w-4" />
              Start Practice Mode
            </Link>
          </div>
        </div>

        <header className="rounded-3xl border-2 border-sky-200 bg-white/95 p-6 sm:p-8 shadow-md">
          <div className="inline-flex items-center gap-2 rounded-full bg-sky-100 px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-sky-800">
            <GraduationCap className="h-4 w-4" />
            Mauritius Primary Curriculum • Grades 4, 5 &amp; 6
          </div>
          <h1 className="mt-3 font-display text-3xl sm:text-4xl font-extrabold text-slate-900">
            PSAC History &amp; Geography Curriculum Guide
          </h1>
          <p className="mt-3 text-base sm:text-lg leading-relaxed text-slate-700">
            PSAC Learning Hub (<strong>grade6hg.com</strong>) helps primary school pupils in Mauritius revise
            History and Geography across Grades 4, 5, and 6 through gamified quizzes, adaptive unit practice,
            and an interactive map of Mauritius and Rodrigues. Every unit below aligns with the official
            Mauritius Institute of Education (MIE) textbooks.
          </p>
        </header>

        <section aria-labelledby="units-heading" className="space-y-4">
          <h2 id="units-heading" className="font-display text-2xl font-extrabold text-slate-900">
            Units Covered Across Grades 4, 5 &amp; 6
          </h2>
          <div className="grid gap-6 md:grid-cols-3">
            {GRADE_CURRICULA.map((group) => (
              <article
                key={group.grade}
                className={`flex flex-col justify-between rounded-3xl border-2 p-6 shadow-sm bg-white/95 ${group.accent}`}
              >
                <div>
                  <span className="inline-block rounded-full bg-white px-3 py-1 text-xs font-extrabold text-slate-700 shadow-xs">
                    {group.badge}
                  </span>
                  <h3 className="mt-3 font-display text-xl font-extrabold text-slate-900">{group.grade}</h3>
                  <ol className="mt-4 space-y-2 text-sm text-slate-800">
                    {group.units.map((u) => (
                      <li key={u.label} className="rounded-xl bg-white/90 px-3 py-2 shadow-xs">
                        <span className="font-extrabold text-slate-900">{u.label}:</span> {u.title}
                      </li>
                    ))}
                  </ol>
                </div>
                <Link
                  href={group.href}
                  className="mt-5 inline-flex items-center justify-center rounded-2xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800"
                >
                  {group.cta} →
                </Link>
              </article>
            ))}
          </div>
        </section>

        <section aria-labelledby="modes-heading" className="grid gap-6 md:grid-cols-2">
          <div className="rounded-3xl border border-slate-200 bg-white/95 p-6 shadow-sm">
            <h2 id="modes-heading" className="flex items-center gap-2 font-display text-xl font-extrabold text-slate-900">
              <Gamepad2 className="h-5 w-5 text-indigo-600" />
              Game Mode &amp; Adaptive Practice Mode
            </h2>
            <p className="mt-2 text-sm sm:text-base leading-relaxed text-slate-700">
              In <strong>Game Mode</strong>, students challenge themselves across History, Geography, and Combined
              subjects in three progressive difficulty tiers (Level 1 Easy, Level 2 Medium, Level 3 Hard), requiring
              at least 70% correct answers to unlock the next level. In <strong>Practice Mode</strong>, missed
              questions automatically reappear first in the next session, and a complete Quiz Answer Review shows
              every answer at the end.
            </p>
          </div>
          <div className="rounded-3xl border border-slate-200 bg-white/95 p-6 shadow-sm">
            <h2 className="flex items-center gap-2 font-display text-xl font-extrabold text-slate-900">
              <MapPin className="h-5 w-5 text-teal-600" />
              Interactive Mauritius &amp; Rodrigues Map
            </h2>
            <p className="mt-2 text-sm sm:text-base leading-relaxed text-slate-700">
              Explore all nine districts of Mauritius, mountain ranges (Piton de la Petite Rivière Noire, Pieter Both,
              Le Pouce, Le Morne Brabant), major rivers and reservoirs (Grand River South East, Mare aux Vacoas,
              Midlands Dam), Port Louis, Aapravasi Ghat, Pamplemousses Botanical Garden, and Rodrigues landmarks such
              as Port Mathurin, Mont Limon, and François Leguat Reserve.
            </p>
          </div>
        </section>

        <section aria-labelledby="faq-heading" className="rounded-3xl border border-slate-200 bg-white/95 p-6 sm:p-8 shadow-sm">
          <h2 id="faq-heading" className="flex items-center gap-2 font-display text-2xl font-extrabold text-slate-900">
            <HelpCircle className="h-6 w-6 text-sky-600" />
            Frequently Asked Questions
          </h2>
          <dl className="mt-5 space-y-5">
            {PSAC_FAQ_ITEMS.map((item) => (
              <div key={item.question} className="border-b border-slate-100 pb-4 last:border-b-0 last:pb-0">
                <dt className="text-base font-extrabold text-slate-900">{item.question}</dt>
                <dd className="mt-1.5 text-sm sm:text-base leading-relaxed text-slate-700">{item.answer}</dd>
              </div>
            ))}
          </dl>
        </section>

        <footer className="rounded-3xl border border-slate-200 bg-white/90 p-6 text-center text-xs sm:text-sm text-slate-600 space-y-1.5">
          <p>
            Developed at the University of Mauritius by Abdallah Peerally and Sameerchand Pudaruth.
          </p>
          <p>
            Supported by the Higher Education Commission (HEC) of Mauritius under award number INT-2025-00135.
          </p>
          <p>
            We gratefully acknowledge the support of the Mauritius Institute of Education (MIE) in granting permission
            to use its History and Geography textbooks for Grades 4, 5 and 6 to develop questions for this educational portal.
          </p>
        </footer>
      </div>
    </main>
  )
}
