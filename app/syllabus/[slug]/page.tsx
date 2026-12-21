import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2, Compass, Gamepad2, GraduationCap, Tag } from "lucide-react"
import { SYLLABUS_UNITS, getSyllabusUnitBySlug } from "@/lib/syllabus-data"
import { SITE_NAME, SITE_URL } from "@/lib/seo"
import { ShareBar } from "@/components/share-bar"

interface PageProps {
  params: Promise<{ slug: string }>
}

export function generateStaticParams() {
  return SYLLABUS_UNITS.map((unit) => ({ slug: unit.slug }))
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params
  const unit = getSyllabusUnitBySlug(slug)
  if (!unit) return {}

  const pageTitle = `Grade ${unit.grade} Unit ${unit.gradeUnitNo}: ${unit.title} — Mauritius PSAC Revision`
  const pageUrl = `${SITE_URL}/syllabus/${unit.slug}`

  return {
    title: pageTitle,
    description: `${unit.shortSummary} Free MIE-aligned Grade ${unit.grade} History and Geography practice quiz for Mauritius PSAC pupils on ${SITE_NAME}.`,
    keywords: [
      ...unit.keywords,
      ...unit.keyTerms,
      `Grade ${unit.grade} History and Geography Mauritius`,
      "PSAC Learning Hub",
      "MIE Mauritius",
    ],
    alternates: {
      canonical: `/syllabus/${unit.slug}`,
    },
    openGraph: {
      type: "article",
      url: pageUrl,
      title: `${pageTitle} | ${SITE_NAME}`,
      description: unit.shortSummary,
    },
    twitter: {
      card: "summary_large_image",
      title: `${pageTitle} | ${SITE_NAME}`,
      description: unit.shortSummary,
    },
  }
}

export default async function SyllabusUnitPage({ params }: PageProps) {
  const { slug } = await params
  const unit = getSyllabusUnitBySlug(slug)
  if (!unit) notFound()

  const currentIdx = SYLLABUS_UNITS.findIndex((u) => u.slug === unit.slug)
  const prevUnit = currentIdx > 0 ? SYLLABUS_UNITS[currentIdx - 1] : null
  const nextUnit = currentIdx < SYLLABUS_UNITS.length - 1 ? SYLLABUS_UNITS[currentIdx + 1] : null
  const sameGradeUnits = SYLLABUS_UNITS.filter((u) => u.grade === unit.grade && u.slug !== unit.slug)

  const pageUrl = `${SITE_URL}/syllabus/${unit.slug}`
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: SITE_NAME, item: SITE_URL },
          { "@type": "ListItem", position: 2, name: "PSAC Syllabus", item: `${SITE_URL}/syllabus` },
          {
            "@type": "ListItem",
            position: 3,
            name: `Grade ${unit.grade} Unit ${unit.gradeUnitNo}: ${unit.title}`,
            item: pageUrl,
          },
        ],
      },
      {
        "@type": "LearningResource",
        name: `Grade ${unit.grade} Unit ${unit.gradeUnitNo}: ${unit.title}`,
        description: unit.shortSummary,
        url: pageUrl,
        inLanguage: "en-MU",
        isAccessibleForFree: true,
        educationalLevel: `Grade ${unit.grade} (Primary School — PSAC Mauritius)`,
        learningResourceType: ["Study Guide", "Practice Quiz"],
        keywords: [...unit.keyTerms, ...unit.keywords].join(", "),
        about: unit.title,
        provider: {
          "@type": "EducationalOrganization",
          name: SITE_NAME,
          url: SITE_URL,
        },
      },
    ],
  }

  return (
    <main className="relative z-10 min-h-screen px-4 py-8 md:px-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />

      <div className="mx-auto max-w-4xl space-y-6">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-semibold text-slate-600">
          <Link href="/" className="hover:text-sky-700 underline-offset-4 hover:underline">
            PSAC Learning Hub
          </Link>
          <span>/</span>
          <Link href="/syllabus" className="hover:text-sky-700 underline-offset-4 hover:underline">
            Syllabus
          </Link>
          <span>/</span>
          <span className="text-slate-900 font-bold">
            Grade {unit.grade} Unit {unit.gradeUnitNo}
          </span>
        </nav>

        <article className="rounded-3xl border-2 border-sky-200 bg-white/95 p-6 sm:p-8 shadow-md space-y-6">
          <header className="space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full bg-sky-100 px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-sky-800">
              <GraduationCap className="h-4 w-4" />
              Mauritius MIE Curriculum • Grade {unit.grade} History &amp; Geography
            </div>
            <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-slate-900">
              Grade {unit.grade} Unit {unit.gradeUnitNo}: {unit.title}
            </h1>
            <p className="text-base sm:text-lg leading-relaxed text-slate-700">{unit.shortSummary}</p>
          </header>

          <section aria-labelledby="topics-list-heading" className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5 space-y-3">
            <h2 id="topics-list-heading" className="font-display text-lg sm:text-xl font-extrabold text-slate-900">
              What Pupils Revise in This Unit
            </h2>
            <ul className="space-y-2.5 text-sm sm:text-base text-slate-800">
              {unit.keyTopics.map((topic) => (
                <li key={topic} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                  <span>{topic}</span>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="key-terms-heading" className="space-y-2.5">
            <h2 id="key-terms-heading" className="flex items-center gap-2 font-display text-lg font-extrabold text-slate-900">
              <Tag className="h-4 w-4 text-amber-600" />
              Key Mauritian Terms &amp; Exam Concepts
            </h2>
            <div className="flex flex-wrap gap-2">
              {unit.keyTerms.map((term) => (
                <span
                  key={term}
                  className="rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1 text-xs sm:text-sm font-bold text-slate-700"
                >
                  {term}
                </span>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-sky-200 bg-gradient-to-r from-sky-50 to-indigo-50 p-5 space-y-4">
            <div>
              <h2 className="font-display text-lg sm:text-xl font-extrabold text-slate-900">
                Ready to Practise Grade {unit.grade} Unit {unit.gradeUnitNo}?
              </h2>
              <p className="mt-1 text-sm text-slate-700">
                Test yourself with Multiple Choice, Matching Pairs, Fill-in-the-Blank, True/False, and Ordering
                questions. Score 70% or higher to pass and review every answer at the end of the quiz.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href={unit.practiceHref}
                className="inline-flex items-center gap-2 rounded-2xl bg-blue-600 px-5 py-3 text-sm sm:text-base font-extrabold text-white shadow-sm hover:bg-blue-700"
              >
                <BookOpen className="h-4 w-4" />
                Start Grade {unit.grade} Practice Quiz →
              </Link>
              <Link
                href="/"
                className="inline-flex items-center gap-2 rounded-2xl bg-amber-500 px-5 py-3 text-sm sm:text-base font-extrabold text-white shadow-sm hover:bg-amber-600"
              >
                <Gamepad2 className="h-4 w-4" />
                Play Game Mode
              </Link>
              <Link
                href="/explore-map"
                className="inline-flex items-center gap-2 rounded-2xl bg-teal-600 px-5 py-3 text-sm sm:text-base font-extrabold text-white shadow-sm hover:bg-teal-700"
              >
                <Compass className="h-4 w-4" />
                Explore Map
              </Link>
            </div>
            <ShareBar
              path={`/syllabus/${unit.slug}`}
              title={`Grade ${unit.grade} Unit ${unit.gradeUnitNo}: ${unit.title} — Free Mauritius PSAC Quiz`}
              compact
            />
          </section>
        </article>

        {/* Other units in the same grade */}
        <section className="rounded-3xl border border-slate-200 bg-white/95 p-6 shadow-sm space-y-3">
          <h2 className="font-display text-lg font-extrabold text-slate-900">
            More Grade {unit.grade} History &amp; Geography Units
          </h2>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {sameGradeUnits.map((other) => (
              <Link
                key={other.slug}
                href={`/syllabus/${other.slug}`}
                className="rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm font-bold text-slate-800 hover:border-sky-300 hover:bg-sky-50"
              >
                Unit {other.gradeUnitNo}: {other.title} →
              </Link>
            ))}
          </div>
        </section>

        {/* Previous / Next unit links */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {prevUnit ? (
            <Link
              href={`/syllabus/${prevUnit.slug}`}
              className="inline-flex items-center gap-2 rounded-full bg-white/95 px-4 py-2 text-xs sm:text-sm font-bold text-slate-700 shadow-xs ring-1 ring-slate-200 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
              Grade {prevUnit.grade} Unit {prevUnit.gradeUnitNo}: {prevUnit.title}
            </Link>
          ) : (
            <Link
              href="/syllabus"
              className="inline-flex items-center gap-2 rounded-full bg-white/95 px-4 py-2 text-xs sm:text-sm font-bold text-slate-700 shadow-xs ring-1 ring-slate-200 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
              All PSAC Units
            </Link>
          )}
          {nextUnit && (
            <Link
              href={`/syllabus/${nextUnit.slug}`}
              className="inline-flex items-center gap-2 rounded-full bg-white/95 px-4 py-2 text-xs sm:text-sm font-bold text-slate-700 shadow-xs ring-1 ring-slate-200 hover:bg-slate-50"
            >
              Grade {nextUnit.grade} Unit {nextUnit.gradeUnitNo}: {nextUnit.title}
              <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </div>
      </div>
    </main>
  )
}
