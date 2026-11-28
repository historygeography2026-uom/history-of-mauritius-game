// app/practice/play/page.tsx - thin wrapper around the shared practice player
"use client"

import PracticePlayer from "@/components/practice/PracticePlayer"

export default function PracticePlayPage() {
  return <PracticePlayer basePath="/practice" />
}
