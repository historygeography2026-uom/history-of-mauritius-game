import type { Metadata } from "next"
import { SITE_URL } from "@/lib/seo"

export const metadata: Metadata = {
  title: "Grade 5 & 6 PSAC Practice Mode — History & Geography Quizzes",
  description:
    "Topic-by-topic adaptive History and Geography practice quizzes for Mauritius Grade 5 and Grade 6 PSAC students aligned with MIE textbooks.",
  alternates: {
    canonical: "/practice",
  },
  openGraph: {
    title: "Grade 5 & 6 PSAC Practice Mode | PSAC Learning Hub",
    description:
      "Practise all 10 MIE History & Geography units for Mauritius Grades 5 and 6 with instant review.",
    url: `${SITE_URL}/practice`,
  },
}

export default function PracticeLayout({ children }: { children: React.ReactNode }) {
  return children
}
