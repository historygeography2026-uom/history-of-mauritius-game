import type { Metadata } from "next"
import { SITE_URL } from "@/lib/seo"

export const metadata: Metadata = {
  title: "Grade 4 History & Geography Practice Quizzes — Mauritius",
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

export default function Grade4Layout({ children }: { children: React.ReactNode }) {
  return children
}
