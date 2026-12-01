// app/g4/page.tsx — Grade 4 Practice unit selector (requires student login)
"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { useSession } from "next-auth/react"
import G4UnitSelector from "@/components/g4/G4UnitSelector"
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
  { id: 12, unit_no: 11, unit_name: "Grade 4 Unit 1", question_count: 0 },
  { id: 13, unit_no: 12, unit_name: "Grade 4 Unit 2", question_count: 0 },
  { id: 14, unit_no: 13, unit_name: "Grade 4 Unit 3", question_count: 0 },
  { id: 15, unit_no: 14, unit_name: "Grade 4 Unit 4", question_count: 0 },
  { id: 16, unit_no: 15, unit_name: "Grade 4 Unit 5", question_count: 0 },
  { id: 17, unit_no: 16, unit_name: "Grade 4 Unit 6", question_count: 0 },
  { id: 18, unit_no: 17, unit_name: "Grade 4 Science Unit 1", question_count: 0 },
  { id: 19, unit_no: 18, unit_name: "Grade 4 Science Unit 2", question_count: 0 },
  { id: 20, unit_no: 19, unit_name: "Grade 4 Science Unit 3", question_count: 0 },
  { id: 21, unit_no: 20, unit_name: "Grade 4 Science Unit 4", question_count: 0 },
  { id: 22, unit_no: 21, unit_name: "Grade 4 Science Unit 5", question_count: 0 },
  { id: 23, unit_no: 22, unit_name: "Grade 4 Science Unit 6", question_count: 0 },
  { id: 24, unit_no: 23, unit_name: "Grade 4 Science Unit 7", question_count: 0 },
  { id: 25, unit_no: 24, unit_name: "Grade 4 Science Unit 8", question_count: 0 },
]

export default function G4PracticePage() {
  const [units, setUnits] = useState<PracticeUnit[]>(DEFAULT_FALLBACK_UNITS)
  const [progressMap, setProgressMap] = useState<Record<number, UnitProgress>>({})
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState("")
  const router = useRouter()
  const { data: session, status } = useSession()

  // Fetch Grade 4 units and progress once logged in
  useEffect(() => {
    if (status !== "authenticated" || session?.user?.disabled) return
    let isMounted = true

    const loadData = async () => {
      try {
        const [unitsRes, progressRes] = await Promise.all([
          fetch("/api/g4/units"),
          fetch("/api/practice/progress?scope=g4"),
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
        console.warn("[G4 Practice] Fetch fallback to default:", err)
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
        router.push("/auth/login?redirectTo=/g4")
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
      router.push(`/g4/play?session=${data.session_id}`)
    } catch (e: any) {
      setError(e.message || "Something went wrong. Please try again.")
      setStarting(false)
    }
  }

  if (status === "loading") {
    return (
      <main className="relative z-10 min-h-screen flex items-center justify-center">
        <p className="text-lg text-slate-600 font-bold">Loading Grade 4 Practice Island... ⏳</p>
      </main>
    )
  }

  if (status === "unauthenticated" || session?.user?.disabled) {
    return (
      <PracticeLoginGate
        redirectTo="/g4"
        title="Grade 4 Practice Mode"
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
      <G4UnitSelector units={units} onStart={handleStart} progressMap={progressMap} />
    </>
  )
}
