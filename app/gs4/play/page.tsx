// app/gs4/play/page.tsx — thin wrapper around the shared practice player for Grade 4 Science
"use client"

import PracticePlayer from "@/components/practice/PracticePlayer"

export default function G4SciencePlayPage() {
  return <PracticePlayer basePath="/gs4" />
}
