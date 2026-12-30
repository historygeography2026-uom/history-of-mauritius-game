// app/practice/page.tsx — Practice unit selector (requires student login)
"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { useSession } from "next-auth/react"
import PracticeUnitSelector from "@/components/practice/PracticeUnitSelector"
import PracticeLoginGate from "@/components/practice/PracticeLoginGate"
import type { UnitProgress } from "@/lib/practice-progress-types"

interface PracticeUnit {
  id: number
  unit_no: number
  unit_name: string
  question_count: number
}

// Fallback units in case of initial server cold start
const DEFAULT_FALLBACK_UNITS: PracticeUnit[] = [
  { id: 7, unit_no: 1, unit_name: "Our Natural Environment", question_count: 191 },
  { id: 8, unit_no: 2, unit_name: "Discovery of Mauritius & Rodrigues", question_count: 186 },
  { id: 9, unit_no: 3, unit_name: "Settlement in Mauritius", question_count: 173 },
  { id: 10, unit_no: 4, unit_name: "Weather and Climate", question_count: 190 },
  { id: 11, unit_no: 5, unit_name: "Port Louis: the capital of Mauritius", question_count: 150 },
  { id: 1, unit_no: 6, unit_name: "Land Use", question_count: 151 },
  { id: 2, unit_no: 7, unit_name: "People in the island in the past", question_count: 152 },
  { id: 3, unit_no: 8, unit_name: "Natural Hazards", question_count: 165 },
  { id: 4, unit_no: 9, unit_name: "Celebrating Independence", question_count: 160 },
  { id: 5, unit_no: 10, unit_name: "Our Heritage", question_count: 174 },
]

export default function PracticePage() {
  const [units, setUnits] = useState<PracticeUnit[]>(DEFAULT_FALLBACK_UNITS)
  const [progressMap, setProgressMap] = useState<Record<number, UnitProgress>>({})
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState("")
  const router = useRouter()
  const { data: session, status } = useSession()

  // Fetch units and student practice progress once logged in
  useEffect(() => {
    if (status !== "authenticated" || session?.user?.disabled) return
    let isMounted = true

    const loadData = async () => {
      try {
        const [unitsRes, progressRes] = await Promise.all([
          fetch("/api/practice/units"),
          fetch("/api/practice/progress?scope=g56"),
        ])
        if (unitsRes.ok && isMounted) {
          const data = await unitsRes.json()
          if (Array.isArray(data) && data.length > 0) setUnits(data)
          else if (data.units && data.units.length > 0) setUnits(data.units)
        }
        if (progressRes.ok && isMounted) {
          const pData = await progressRes.json()
          const map: Record<number, UnitProgress> = {}
          for (const row of pData.units || []) map[row.unit_id] = row
          setProgressMap(map)
        }
      } catch (err) {
        console.warn("[Practice] Fetch fallback to default:", err)
      }
    }
    loadData()
    return () => { isMounted = false }
  }, [status, session?.user?.disabled])

  const handleStart = async (unitId: number) => {
    if (starting) return
    setStarting(true)
    setError("")

    try {
      const res = await fetch("/api/practice/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ unit_id: unitId }),
      })

      if (res.status === 401) {
        router.push("/auth/login?redirectTo=/practice")
        return
      }

      if (!res.ok) {
        let errMsg = "Failed to start session"
        try {
          const err = await res.json()
          errMsg = err.error || errMsg
        } catch {}
        throw new Error(errMsg)
      }

      const data = await res.json()
      try {
        sessionStorage.setItem(`practice_session_${data.session_id}`, JSON.stringify(data))
      } catch (e) {
        console.warn("Could not save to sessionStorage:", e)
      }
      router.push(`/practice/play?session=${data.session_id}`)
    } catch (e: any) {
      setError(e.message || "Something went wrong. Please try again.")
      setStarting(false)
    }
  }

  if (status === "loading") {
    return (
      <main className="relative z-10 min-h-screen flex flex-col items-center justify-center p-4 text-center">
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
          Grade 5 &amp; 6 PSAC History &amp; Geography Practice
        </h1>
        <p className="mt-2 text-base text-slate-600 font-bold">Loading Practice Mode... ⏳</p>
      </main>
    )
  }

  if (status === "unauthenticated" || session?.user?.disabled) {
    return (
      <PracticeLoginGate
        redirectTo="/practice"
        title="Practice Mode"
        disabled={Boolean(session?.user?.disabled)}
      />
    )
  }

  return (
    <>
      {error && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 rounded-xl bg-red-50 border border-red-200 px-4 py-2 text-sm font-bold text-red-700 shadow-lg">
          {error}
        </div>
      )}
      {starting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30">
          <div className="rounded-2xl bg-white p-8 text-center shadow-xl">
            <p className="text-2xl mb-2">🚀</p>
            <p className="font-bold text-slate-700">Starting your practice session...</p>
          </div>
        </div>
      )}
      <PracticeUnitSelector
        units={units}
        onStart={handleStart}
        progressMap={progressMap}
        defaultGrade={session?.user?.grade ?? null}
      />
    </>
  )
}
