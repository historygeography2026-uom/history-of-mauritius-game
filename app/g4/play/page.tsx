// app/g4/play/page.tsx - thin wrapper around the shared practice player
"use client"

import PracticePlayer from "@/components/practice/PracticePlayer"

export default function G4PlayPage() {
  return <PracticePlayer basePath="/g4" />
}
