import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Grade 4 Science Practice",
  robots: {
    index: false,
    follow: false,
  },
}

export default function Grade4ScienceLayout({ children }: { children: React.ReactNode }) {
  return children
}
