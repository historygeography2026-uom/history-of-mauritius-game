// G4UnitSelector.tsx — Grade 4 Practice Unit Selector (same aesthetic as PracticeUnitSelector)
"use client"

import { useState, useMemo, useRef } from "react"
import Link from "next/link"
import Image from "next/image"
import { motion, AnimatePresence, useMotionValue, useSpring, useTransform } from "framer-motion"
import {
  Home,
  Sparkles,
  Rocket,
  Lock,
  Star,
} from "lucide-react"
import { PracticeProgressSummary, UnitProgressSection } from "@/components/practice/PracticeProgressBanner"
import type { UnitProgress } from "@/lib/practice-progress-types"

import {
  IllusMaps,
  IllusEnvironment,
  IllusG4Weather,
  IllusLocality,
  IllusCommunity,
  IllusVoyages,
} from "./G4UnitIllustrations"
import {
  IllusLivingThings,
  IllusAir,
  IllusPlants,
  IllusAnimals,
  IllusWater,
  IllusMaterials,
  IllusEnergy,
  IllusPollution,
} from "./G4ScienceIllustrations"

export type G4Subject = "hg" | "science"

// Grade 4 unit_no ranges: History & Geography 11–16, Science 17–24
export const G4_SCIENCE_MIN_UNIT = 17
export const getG4Subject = (unitNo: number): G4Subject =>
  unitNo >= G4_SCIENCE_MIN_UNIT ? "science" : "hg"
const getRelativeUnitNo = (unitNo: number) =>
  unitNo >= G4_SCIENCE_MIN_UNIT ? unitNo - (G4_SCIENCE_MIN_UNIT - 1) : unitNo - 10

interface PracticeUnit {
  id: number
  unit_no: number
  unit_name: string
  question_count: number
}

interface UnitTheming {
  title: string
  icon: React.ElementType
  gradient: string
  tint: string
  glow: string
  shadow: string
}

// 6 Grade 4 unit configurations (unit_no 11–16)
const UNIT_CONFIGS: Record<number, UnitTheming> = {
  11: {
    title: "Working with Maps",
    icon: IllusMaps,
    gradient: "from-blue-400 to-indigo-500",
    tint: "bg-blue-100",
    glow: "shadow-blue-400/40",
    shadow: "shadow-indigo-600",
  },
  12: {
    title: "Our Natural Environment",
    icon: IllusEnvironment,
    gradient: "from-emerald-400 to-green-500",
    tint: "bg-emerald-100",
    glow: "shadow-emerald-400/40",
    shadow: "shadow-green-600",
  },
  13: {
    title: "Weather",
    icon: IllusG4Weather,
    gradient: "from-sky-400 to-cyan-500",
    tint: "bg-sky-100",
    glow: "shadow-sky-400/40",
    shadow: "shadow-cyan-600",
  },
  14: {
    title: "Locality - Past and Present",
    icon: IllusLocality,
    gradient: "from-amber-400 to-orange-500",
    tint: "bg-amber-100",
    glow: "shadow-amber-400/40",
    shadow: "shadow-orange-600",
  },
  15: {
    title: "People Living in our Locality",
    icon: IllusCommunity,
    gradient: "from-pink-400 to-rose-500",
    tint: "bg-pink-100",
    glow: "shadow-pink-400/40",
    shadow: "shadow-rose-600",
  },
  16: {
    title: "Voyages of Discovery",
    icon: IllusVoyages,
    gradient: "from-teal-400 to-blue-500",
    tint: "bg-teal-100",
    glow: "shadow-teal-400/40",
    shadow: "shadow-blue-600",
  },
  // ── Grade 4 Science (unit_no 17–24) ──
  17: {
    title: "Living Things",
    icon: IllusLivingThings,
    gradient: "from-lime-400 to-green-500",
    tint: "bg-lime-100",
    glow: "shadow-lime-400/40",
    shadow: "shadow-green-600",
  },
  18: {
    title: "Air",
    icon: IllusAir,
    gradient: "from-sky-400 to-blue-500",
    tint: "bg-sky-100",
    glow: "shadow-sky-400/40",
    shadow: "shadow-blue-600",
  },
  19: {
    title: "Plants",
    icon: IllusPlants,
    gradient: "from-emerald-400 to-teal-500",
    tint: "bg-emerald-100",
    glow: "shadow-emerald-400/40",
    shadow: "shadow-teal-600",
  },
  20: {
    title: "Animals",
    icon: IllusAnimals,
    gradient: "from-amber-400 to-orange-500",
    tint: "bg-amber-100",
    glow: "shadow-amber-400/40",
    shadow: "shadow-orange-600",
  },
  21: {
    title: "Water",
    icon: IllusWater,
    gradient: "from-blue-400 to-indigo-500",
    tint: "bg-blue-100",
    glow: "shadow-blue-400/40",
    shadow: "shadow-indigo-600",
  },
  22: {
    title: "Materials",
    icon: IllusMaterials,
    gradient: "from-stone-400 to-slate-500",
    tint: "bg-stone-100",
    glow: "shadow-stone-400/40",
    shadow: "shadow-slate-600",
  },
  23: {
    title: "Energy",
    icon: IllusEnergy,
    gradient: "from-yellow-400 to-orange-500",
    tint: "bg-yellow-100",
    glow: "shadow-yellow-400/40",
    shadow: "shadow-orange-600",
  },
  24: {
    title: "Pollution in our Environment",
    icon: IllusPollution,
    gradient: "from-green-500 to-emerald-600",
    tint: "bg-green-100",
    glow: "shadow-green-500/40",
    shadow: "shadow-emerald-700",
  },
}

const DEFAULT_CONFIG: UnitTheming = {
  title: "Adventure Quest",
  icon: IllusMaps,
  gradient: "from-blue-500 to-indigo-600",
  tint: "bg-blue-100",
  glow: "shadow-blue-500/40",
  shadow: "shadow-indigo-600",
}

const TITLE_WORDS = ["Pick", "Your", "Adventure!"]

// 3D Interactive Quest Card Component
function UnitQuestCard({
  unit,
  onStart,
  progress,
}: {
  unit: PracticeUnit
  onStart: (unitId: number) => void
  progress?: UnitProgress
}) {
  const ref = useRef<HTMLDivElement>(null)
  const count = Number(unit.question_count) || 0
  const isReady = count > 0
  const relativeUnitNo = getRelativeUnitNo(unit.unit_no) // H&G 11-16 → 1-6, Science 17-24 → 1-8
  const config = UNIT_CONFIGS[unit.unit_no] || DEFAULT_CONFIG
  const Icon = config.icon

  // Framer motion 3D tilt tracking
  const mx = useMotionValue(0.5)
  const my = useMotionValue(0.5)
  const rotateX = useSpring(useTransform(my, [0, 1], [6, -6]), { stiffness: 250, damping: 20 })
  const rotateY = useSpring(useTransform(mx, [0, 1], [-6, 6]), { stiffness: 250, damping: 20 })

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const rect = ref.current?.getBoundingClientRect()
    if (!rect) return
    mx.set((e.clientX - rect.left) / rect.width)
    my.set((e.clientY - rect.top) / rect.height)
  }

  function resetTilt() {
    mx.set(0.5)
    my.set(0.5)
  }

  return (
    <motion.div
      ref={ref}
      layout
      onPointerMove={handlePointerMove}
      onPointerLeave={resetTilt}
      style={{ rotateX, rotateY, transformPerspective: 900 }}
      whileHover={{ scale: 1.03, y: -6 }}
      transition={{ type: "spring", stiffness: 300, damping: 22 }}
      className={`group relative flex h-full flex-col overflow-hidden rounded-3xl border-2 bg-white ${
        isReady
          ? `border-white shadow-xl ${config.glow}`
          : "border-dashed border-slate-800/15 shadow-md shadow-slate-900/5 opacity-90"
      }`}
    >
      {/* Pastel-Tinted Top Banner with Floating Icon Bubble */}
      <div className={`relative flex flex-col items-center gap-2 px-5 pt-6 pb-4 ${config.tint}`}>
        {/* Badges */}
        <div className="absolute inset-x-4 top-4 flex items-center justify-between">
          <span className="rounded-full bg-white/90 px-3 py-1 font-display text-xs font-bold text-slate-800 shadow-sm">
            Grade 4
          </span>
          <span
            className={`flex items-center gap-1.5 rounded-full px-3 py-1 font-display text-xs font-bold shadow-sm ${
              isReady
                ? `bg-gradient-to-r ${config.gradient} text-white`
                : "bg-white/80 text-slate-600"
            }`}
          >
            {!isReady && <Lock className="h-3 w-3" aria-hidden="true" />}
            Unit {relativeUnitNo}
          </span>
        </div>

        {/* Icon Bubble with soft drop shadow and CSS gentle oscillation */}
        <div
          className={`mt-8 flex h-20 w-20 items-center justify-center rounded-[2rem] bg-gradient-to-br ${config.gradient} shadow-lg ${config.glow} transition-transform duration-300 group-hover:rotate-6 group-hover:scale-110 ${
            isReady ? "animate-icon-float" : ""
          }`}
        >
          <Icon className="h-14 w-14 drop-shadow-sm" aria-hidden="true" />
        </div>

        {/* Scalloped Wave SVG Edge Transition */}
        <svg
          viewBox="0 0 320 16"
          preserveAspectRatio="none"
          className="absolute inset-x-0 bottom-0 h-4 w-full text-white"
          aria-hidden="true"
        >
          <path
            d="M0 16 Q20 0 40 16 T80 16 T120 16 T160 16 T200 16 T240 16 T280 16 T320 16 Z"
            fill="currentColor"
          />
        </svg>
      </div>

      {/* Card Body */}
      <div className="flex flex-1 flex-col items-center gap-3 px-5 pt-3 pb-5 text-center">
        <h2 className="font-display text-xl font-bold text-slate-900 leading-snug">
          {config.title}
        </h2>

        {isReady ? (
          <>
            <p className="flex items-center gap-1.5 rounded-full bg-amber-100/70 px-3.5 py-1 font-display text-sm font-bold text-amber-900 border border-amber-200">
              <Star className="h-4 w-4 fill-amber-500 text-amber-500" aria-hidden="true" />
              {count} questions
            </p>
            <UnitProgressSection progress={progress} />
          </>
        ) : (
          <p className="flex items-center gap-1.5 rounded-full bg-slate-100 px-3.5 py-1 font-display text-sm font-bold text-slate-500">
            <Sparkles className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            New quest hatching soon
          </p>
        )}

        {/* 3D Chunky Arcade Action Button */}
        <div className="mt-auto w-full pt-3">
          {isReady ? (
            <motion.button
              type="button"
              whileTap={{ scale: 0.95, y: 5 }}
              onClick={() => onStart(unit.id)}
              className={`flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r ${config.gradient} px-4 py-3.5 font-display text-base font-bold text-white shadow-[0_5px_0_0] ${config.shadow} transition-all hover:brightness-110 active:translate-y-[5px] active:shadow-none`}
            >
              Start Quest
              <Rocket
                className="h-5 w-5 transition-transform duration-300 group-hover:-translate-y-1 group-hover:translate-x-1 group-hover:rotate-12"
                aria-hidden="true"
              />
            </motion.button>
          ) : (
            <div className="flex w-full items-center justify-center gap-2 rounded-full border-2 border-dashed border-slate-800/15 bg-slate-100/80 px-4 py-3 font-display text-base font-bold text-slate-400 cursor-not-allowed">
              <Lock className="h-4 w-4" aria-hidden="true" />
              Locked
            </div>
          )}
        </div>
      </div>

      {/* Soft Glow Sweep on Hover */}
      {isReady && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 ease-out group-hover:translate-x-full"
        />
      )}
    </motion.div>
  )
}

const SUBJECT_TABS: { key: G4Subject; label: string; emoji: string; badge: string }[] = [
  { key: "hg", label: "History & Geography", emoji: "\uD83D\uDCD6", badge: "Grade 4 \u2014 History & Geography" },
  { key: "science", label: "Science", emoji: "\uD83D\uDD2C", badge: "Grade 4 \u2014 Science" },
]

export default function G4UnitSelector({
  units,
  onStart,
  progressMap = {},
}: {
  units: PracticeUnit[]
  onStart: (unitId: number) => void
  progressMap?: Record<number, UnitProgress>
}) {
  const [subject, setSubject] = useState<G4Subject>("hg")
  const visibleUnits = useMemo(
    () => (units || []).filter((u) => getG4Subject(u.unit_no) === subject),
    [units, subject]
  )
  const readyCount = useMemo(
    () => visibleUnits.filter((u) => Number(u.question_count) > 0).length,
    [visibleUnits]
  )
  const activeTab = SUBJECT_TABS.find((t) => t.key === subject) || SUBJECT_TABS[0]

  return (
    <div className="relative z-10 min-h-screen">
      {/* Hero Header */}
      <header className="relative">
        {/* Top bar */}
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 pt-5">
          <div className="flex items-center gap-2">
            <motion.div whileHover={{ scale: 1.06 }} whileTap={{ scale: 0.94 }}>
              <Link
                href="/"
                className="flex items-center gap-2 rounded-full border-2 border-[#333a56]/10 bg-white px-4 py-2 font-display text-sm font-bold text-[#333a56] shadow-[0_4px_0_0_rgba(51,58,86,0.1)] transition-colors hover:border-[#4aa3bd]"
              >
                <Home className="h-4 w-4 text-[#4aa3bd]" aria-hidden="true" />
                Home
              </Link>
            </motion.div>
            <Link
              href="/practice"
              className="rounded-full border-2 border-[#333a56]/10 bg-white px-3.5 py-2 font-display text-xs sm:text-sm font-bold text-[#333a56] shadow-[0_4px_0_0_rgba(51,58,86,0.1)] transition-colors hover:border-[#4aa3bd]"
            >
              Grades 5 &amp; 6
            </Link>
          </div>

          <motion.div
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            className="flex items-center gap-2 rounded-full bg-amber-100/80 px-4 py-2 font-display text-sm font-bold text-[#333a56] border border-amber-200 shadow-sm"
          >
            <Sparkles className="h-4 w-4 text-[#e8845a]" aria-hidden="true" />
            {readyCount} of {visibleUnits.length} quests ready
          </motion.div>
        </div>

        {/* Hero Banner with Floating Dodo Mascot */}
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-6 px-4 pt-8 pb-4 text-center sm:flex-row sm:text-left">
          {/* Mascot wrapper with pure CSS float */}
          <div className="relative shrink-0">
            <div className="animate-dodo-float">
              <Image
                src="/images/dodo-mascot.png"
                alt="Dodo the practice buddy, waving hello"
                width={170}
                height={170}
                priority
                className="h-auto w-36 sm:w-44 object-contain"
              />
            </div>

            {/* Comic Speech Bubble with Spring Scale-in */}
            <motion.div
              initial={{ opacity: 0, scale: 0, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ type: "spring", stiffness: 260, damping: 16, delay: 0.8 }}
              className="absolute -top-2 -right-8 hidden rounded-2xl rounded-bl-sm bg-white px-3.5 py-1.5 font-display text-sm font-bold text-[#333a56] shadow-lg border border-slate-100 sm:block"
            >
              {"Grade 4!"}
            </motion.div>
          </div>

          <div className="flex flex-col items-center gap-3 sm:items-start">
            <span className="flex items-center gap-1.5 rounded-full bg-[#4aa3bd]/15 px-4 py-1 font-display text-xs font-bold tracking-wider text-[#4aa3bd] uppercase border border-[#4aa3bd]/20">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Grade 4 Practice Island
            </span>

            <h1 className="font-display text-3xl sm:text-5xl md:text-6xl font-extrabold text-[#333a56] tracking-tight text-balance">
              {TITLE_WORDS.map((word, i) => (
                <motion.span
                  key={word}
                  initial={{ opacity: 0, y: 35, rotate: i % 2 === 0 ? -5 : 5 }}
                  animate={{ opacity: 1, y: 0, rotate: 0 }}
                  transition={{ type: "spring", stiffness: 220, damping: 16, delay: 0.2 + i * 0.12 }}
                  className={`inline-block ${i > 0 ? "ml-3 sm:ml-4" : ""} ${
                    word === "Adventure!"
                      ? "bg-gradient-to-r from-[#4aa3bd] via-[#e8845a] to-amber-500 bg-clip-text text-transparent"
                      : ""
                  }`}
                >
                  {word}
                </motion.span>
              ))}
            </h1>

            <p className="max-w-md font-sans text-sm sm:text-base font-semibold leading-relaxed text-[#333a56]/70 text-pretty">
              No marks, no pressure — just fun quests at your own pace. Pick a unit and start exploring!
            </p>
          </div>
        </div>
      </header>

      {/* Quest Cards Grid */}
      <section aria-label="Grade 4 practice units" className="mx-auto max-w-6xl px-4 pt-4 pb-20">
        {/* Subject tabs */}
        <div
          role="tablist"
          aria-label="Grade 4 subjects"
          className="mx-auto mb-5 flex w-fit items-center gap-1 rounded-full border-2 border-[#333a56]/10 bg-white p-1.5 shadow-[0_5px_0_0_rgba(51,58,86,0.1)]"
        >
          {SUBJECT_TABS.map((tab) => {
            const active = tab.key === subject
            return (
              <button
                key={tab.key}
                id={`g4-subject-tab-${tab.key}`}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubject(tab.key)}
                className={`relative rounded-full px-4 py-2 font-display text-sm font-bold transition-colors sm:px-5 ${
                  active ? "text-white" : "text-[#333a56]/70 hover:text-[#333a56]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="g4-subject-pill"
                    className="absolute inset-0 rounded-full bg-gradient-to-r from-[#4aa3bd] to-[#e8845a] shadow-md"
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                  />
                )}
                <span className="relative z-10">
                  {tab.emoji} {tab.label}
                </span>
              </button>
            )
          })}
        </div>

        {/* Grade 4 badge */}
        <div className="mx-auto flex w-fit items-center gap-2 rounded-full border-2 border-[#333a56]/10 bg-white px-5 py-2 shadow-[0_5px_0_0_rgba(51,58,86,0.1)] mb-4">
          <span className="font-display text-sm font-bold text-[#333a56]">{activeTab.emoji} {activeTab.badge}</span>
        </div>

        <PracticeProgressSummary
          unitIds={visibleUnits.map((u) => u.id)}
          progressMap={progressMap}
          label={`Your ${activeTab.badge} Progress`}
        />

        {/* 3D Quest Cards Grid with Framer Motion Staggered Pop-in & Spring Reflow */}
        {visibleUnits.length > 0 ? (
          <motion.ul layout className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            <AnimatePresence mode="popLayout">
              {visibleUnits.map((unit, i) => (
                <motion.li
                  key={unit.id}
                  layout
                  initial={{ opacity: 0, scale: 0.95, y: 24 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: 20 }}
                  transition={{ type: "spring", stiffness: 250, damping: 20, delay: i * 0.06 }}
                >
                  <UnitQuestCard unit={unit} onStart={onStart} progress={progressMap[unit.id]} />
                </motion.li>
              ))}
            </AnimatePresence>
          </motion.ul>
        ) : (
          <div className="mt-12 text-center py-12 bg-white/60 rounded-3xl border border-slate-200 shadow-sm max-w-md mx-auto">
            <p className="text-3xl mb-2">🌴</p>
            <p className="font-display font-bold text-lg text-slate-700">Connecting to Practice Island...</p>
            <p className="text-sm text-slate-500 mt-1">Please wait a moment while the quests load.</p>
          </div>
        )}
      </section>
    </div>
  )
}
