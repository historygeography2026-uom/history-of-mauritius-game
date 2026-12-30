"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Sparkles, ArrowLeft, Trophy, LogOut, Map, Clock, BookOpen, LogIn, Zap } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useSession, signOut } from "next-auth/react"
import { ProgressMap, clearStoredProgress } from "@/components/progress-map"
import { DodoMascot } from "@/components/dodo-mascot"
import { DodoIcon } from "@/components/ui/dodo-icon"
import { ShareBar } from "@/components/share-bar"
import { LivePresencePing } from "@/components/live/LivePresencePing"
import { formatGradeShort, toStudentGradeNumber } from "@/lib/grades"

export const dynamic = 'force-dynamic'

export default function SubjectSelection() {
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null)
  const [showProgressMap, setShowProgressMap] = useState(false)
  const [profile, setProfile] = useState<any>(null)
  const [liveEnabled, setLiveEnabled] = useState(true)
  const [hasPublicLiveToday, setHasPublicLiveToday] = useState(false)
  const [welcomeMessage, setWelcomeMessage] = useState("Let's learn about Mauritian History & Geography! 🌴")
  const router = useRouter()
  const { data: session } = useSession()

  useEffect(() => {
    const loadProfile = async () => {
      if (session?.user?.id) {
        try {
          const response = await fetch(`/api/user/profile/${session.user.id}`)
          if (response.ok) {
            const profileData = await response.json()
            setProfile(profileData)
          }
        } catch (error) {
          console.error("Failed to load profile:", error)
        }
      }
    }

    loadProfile()
  }, [session])

  const handleLogout = async () => {
    clearStoredProgress()
    await signOut({ callbackUrl: "/" })
  }

  const subjects = [
    {
      id: "combined",
      title: "History & Geography",
      description: "Master both subjects together",
      icon: "🌍",
      emoji2: "⛵",
      color: "from-orange-500 to-red-500",
      borderColor: "border-orange-400",
      bgTint: "bg-orange-50",
    },
    {
      id: "geography",
      title: "Geography",
      description: "Explore the islands and landscapes",
      icon: "🗺️",
      emoji2: "🌴",
      color: "from-green-500 to-teal-500",
      borderColor: "border-green-400",
      bgTint: "bg-green-50",
    },
    {
      id: "history",
      title: "History",
      description: "Learn about Mauritius's fascinating past",
      icon: "📚",
      emoji2: "🏛️",
      color: "from-blue-500 to-purple-500",
      borderColor: "border-blue-400",
      bgTint: "bg-blue-50",
    },
  ]

  const levels = [
    { id: 1, title: "Level 1", difficulty: "Easy", icon: "🌟", emoji: "🐣", color: "from-green-400 to-emerald-500", border: "border-green-400" },
    { id: 2, title: "Level 2", difficulty: "Medium", icon: "⭐⭐", emoji: "🦊", color: "from-amber-400 to-orange-500", border: "border-amber-400" },
    { id: 3, title: "Level 3", difficulty: "Hard", icon: "⭐⭐⭐", emoji: "🦁", color: "from-red-400 to-rose-500", border: "border-red-400" },
  ]

  if (selectedSubject) {
    const subject = subjects.find((s) => s.id === selectedSubject)
    
    // Show Progress Map view
    if (showProgressMap) {
      return (
        <div className="min-h-screen bg-transparent p-4 md:p-8">
          <div className="mx-auto max-w-6xl relative z-10">
            <Button
              onClick={() => setShowProgressMap(false)}
              className="mb-6 bg-secondary hover:bg-secondary/90 text-white"
            >
              <ArrowLeft className="mr-2 h-5 w-5" />
              Back to Levels
            </Button>
            
            <div className="mb-6 text-center">
              <h1 className="text-4xl font-bold text-primary">{subject?.title} Adventure Map</h1>
              <p className="text-muted-foreground mt-2">Follow your journey through Mauritian History & Geography!</p>
            </div>
            
            <ProgressMap 
              subject={selectedSubject}
              subjectColor={subject?.color || "from-blue-500 to-purple-500"}
              subjectIcon={subject?.icon || "📚"}
              onBack={() => setShowProgressMap(false)}
              onSelectLevel={(levelId) => {
                const queryParams = new URLSearchParams({
                  subject: selectedSubject,
                  level: levelId.toString(),
                })
                window.location.href = `/game?${queryParams.toString()}`
              }}
            />
          </div>
        </div>
      )
    }
    
    return (
      <div className="min-h-screen bg-transparent p-4 md:p-8">
        <div className="mx-auto max-w-4xl relative z-10">
          {/* Back Button and Map Toggle */}
          <div className="flex justify-between items-center mb-6">
            <Button
              onClick={() => setSelectedSubject(null)}
              className="kid-btn bg-gradient-to-r from-secondary via-secondary/80 to-secondary text-white px-6 py-3"
            >
              <ArrowLeft className="mr-2 h-5 w-5" />
              ← Back
            </Button>
            
            <Button
              onClick={() => setShowProgressMap(true)}
              className="kid-btn bg-gradient-to-r from-accent to-teal-500 text-white flex items-center gap-2 px-6 py-3"
            >
              <Map className="h-5 w-5" />
              🗺️ Adventure Map
            </Button>
          </div>

          {/* Subject Header */}
          <div className="mb-8 text-center">
            <div className="mb-2 text-6xl animate-bounce-gentle emoji-icon">{subject?.icon}</div>
            <div className="mb-4 flex items-center justify-center gap-2">
              <Sparkles className="h-8 w-8 text-secondary" />
              <h1 className="text-4xl font-bold text-primary md:text-5xl kid-heading">{subject?.title}</h1>
              <Sparkles className="h-8 w-8 text-secondary" />
            </div>
            <p className="text-lg text-muted-foreground md:text-xl">
              Choose your difficulty level! 🎯
            </p>
          </div>

          {/* Levels Grid */}
          <div className="grid gap-6 md:grid-cols-3">
            {levels.map((level) => (
              <Card
                key={level.id}
                className={`kid-card group cursor-pointer overflow-hidden ${level.border} ${subject?.bgTint} hover:opacity-90`}
                onClick={() => {
                  const queryParams = new URLSearchParams({
                    subject: selectedSubject,
                    level: level.id.toString(),
                  })
                  window.location.href = `/game?${queryParams.toString()}`
                }}
              >
                <div className="p-6 text-center">
                  <div className="text-5xl mb-3 animate-float emoji-icon">{level.emoji}</div>
                  <div
                    className={`kid-icon-box mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-2xl bg-gradient-to-br ${level.color} text-4xl shadow-lg`}
                  >
                    <span className="emoji-icon">{level.icon}</span>
                  </div>
                  <h3 className="mb-1 text-2xl font-bold text-card-foreground">{level.title}</h3>
                  <span className={`kid-badge bg-gradient-to-r ${level.color} text-white mb-4`}>{level.difficulty}</span>
                  <Button className={`kid-btn w-full mt-4 bg-gradient-to-r ${level.color} text-white text-lg py-3`}>
                    Play Now! 🎮
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-transparent p-4 md:p-8">
      <LivePresencePing
        onStatus={(d) => {
          setLiveEnabled(d.enabled)
          setHasPublicLiveToday(d.hasPublicLiveToday)
        }}
      />
      <div className="mx-auto max-w-6xl relative z-10">
        <div className="flex justify-between items-center mb-8 gap-4 flex-wrap">
          <div className="flex flex-wrap gap-2">
            <Link href="/leaderboard">
              <Button className="kid-btn bg-gradient-to-r from-amber-500 to-orange-600 text-white flex items-center gap-1.5 px-3 py-1.5 sm:py-2 text-xs sm:text-sm md:text-base">
                <Trophy className="h-4 w-4 sm:h-5 sm:w-5 shrink-0" />
                <span className="hidden sm:inline">Leaderboard</span>
              </Button>
            </Link>
            <Link href="/history">
              <Button className="kid-btn bg-gradient-to-r from-blue-500 to-cyan-600 text-white flex items-center gap-1.5 px-3 py-1.5 sm:py-2 text-xs sm:text-sm md:text-base">
                <Clock className="h-4 w-4 sm:h-5 sm:w-5 shrink-0" />
                <span className="hidden sm:inline">My Progress</span>
              </Button>
            </Link>
            <Link href="/explore-map">
              <Button className="kid-btn bg-gradient-to-r from-cyan-500 to-teal-600 text-white flex items-center gap-1.5 px-3 py-1.5 sm:py-2 text-xs sm:text-sm md:text-base">
                <Map className="h-4 w-4 sm:h-5 sm:w-5 shrink-0" />
                <span className="hidden sm:inline">Explore Map</span>
              </Button>
            </Link>
            <Link href={toStudentGradeNumber(profile?.grade ?? session?.user?.grade) === 4 ? "/g4" : "/practice"}>
              <Button className="relative kid-btn bg-gradient-to-r from-emerald-500 to-teal-600 text-white flex items-center gap-1.5 px-3 py-1.5 sm:py-2 text-xs sm:text-sm md:text-base">
                <BookOpen className="h-4 w-4 sm:h-5 sm:w-5 shrink-0" />
                <span className="hidden sm:inline">Practice</span>
              </Button>
            </Link>
            {liveEnabled && (
              <Link href="/live">
                <Button className="relative kid-btn bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white flex items-center gap-1.5 px-3 py-1.5 sm:py-2 text-xs sm:text-sm md:text-base">
                  <Zap className="h-4 w-4 sm:h-5 sm:w-5 shrink-0" />
                  <span className="hidden sm:inline">Live Quiz</span>
                  {hasPublicLiveToday && (
                    <span className="relative flex h-2.5 w-2.5 shrink-0" title="Public Live Quiz today!">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-300 opacity-75" />
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400" />
                    </span>
                  )}
                </Button>
              </Link>
            )}
          </div>

          <div className="flex gap-2 items-center flex-wrap">
            {session ? (
              <>
                <Link
                  href="/profile"
                  className="text-xs sm:text-sm text-slate-800 mr-1 bg-white/85 hover:bg-white backdrop-blur-sm rounded-full px-3.5 py-1.5 border-2 border-sky-200 hover:border-sky-400 font-bold transition-colors shadow-xs"
                  title="Open your personal profile & progress"
                >
                  👋 {profile?.name || session?.user?.name || session?.user?.email || "Student"}
                  {(() => {
                    const tag = formatGradeShort(profile?.grade || session?.user?.grade)
                    return tag ? ` · ${tag}` : ""
                  })()}
                </Link>
                <Button onClick={handleLogout} className="kid-btn bg-gradient-to-r from-red-500 to-rose-600 text-white flex items-center gap-1.5 px-3 py-1.5 sm:py-2 text-xs sm:text-sm md:text-base">
                  <LogOut className="h-4 w-4 shrink-0" />
                  <span className="hidden sm:inline">Logout</span>
                </Button>
              </>
            ) : (
              <>
                <Link href="/auth/login">
                  <Button className="kid-btn bg-gradient-to-r from-blue-500 to-cyan-600 text-white flex items-center gap-1.5 px-3 py-1.5 sm:py-2 text-xs sm:text-sm md:text-base">
                    <LogIn className="h-4 w-4 shrink-0" />
                    <span>Login</span>
                  </Button>
                </Link>
                <Link href="/auth/sign-up">
                  <Button className="kid-btn bg-gradient-to-r from-green-500 to-emerald-600 text-white flex items-center gap-1.5 px-3 py-1.5 sm:py-2 text-xs sm:text-sm md:text-base">
                    <Sparkles className="h-4 w-4 shrink-0" />
                    <span>Sign Up</span>
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>

        {/* Header */}
        <div className="mb-12 text-center relative">
          {/* Dodo Mascot - positioned to the right to avoid button overlap, visible on lg and up */}
          <div className="absolute -right-2 lg:right-0 xl:-right-4 top-8 hidden lg:block z-20 pointer-events-none">
            <div className="pointer-events-auto">
              <DodoMascot mood="idle" size="lg" showSpeechBubble speechText={welcomeMessage} speechPlacement="bottom" />
            </div>
          </div>
          
          {/* Fun island illustration */}
          <div className="text-7xl sm:text-8xl mb-4 animate-bounce-gentle emoji-icon">🏝️</div>
          
          <div className="mb-4 flex items-center justify-center gap-3">
            <span className="animate-float flex items-center">
              <DodoIcon size={40} className="drop-shadow-md" />
            </span>
            <h1 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-extrabold kid-heading bg-gradient-to-r from-primary via-secondary to-accent bg-clip-text text-transparent">
              PSAC Learning Hub
            </h1>
            <span className="text-3xl animate-float emoji-icon" style={{ animationDelay: "0.5s" }}>🌺</span>
          </div>
          <p className="text-lg sm:text-xl md:text-2xl text-muted-foreground mt-4">
            Choose your subject and start the adventure! <span className="emoji-icon">🎓🌴</span>
          </p>
        </div>

        {/* Subjects Grid */}
        <div className="grid gap-8 md:grid-cols-3 mb-12">
          {subjects.map((subject) => (
            <Card
              key={subject.id}
              className={`kid-card group cursor-pointer overflow-hidden ${subject.borderColor} ${subject.bgTint} transition-all`}
              onClick={() => setSelectedSubject(subject.id)}
            >
              <div className="p-4 sm:p-6 md:p-8 text-center">
                {/* Decorative emoji pair */}
                <div className="flex justify-center gap-3 mb-3">
                  <span className="text-2xl animate-float emoji-icon">{subject.emoji2}</span>
                  <span className="text-2xl animate-float emoji-icon" style={{ animationDelay: "0.4s" }}>✨</span>
                </div>
                <div
                  className={`kid-icon-box mx-auto mb-6 flex h-24 w-24 sm:h-28 sm:w-28 md:h-32 md:w-32 items-center justify-center rounded-3xl bg-gradient-to-br ${subject.color} text-5xl sm:text-6xl md:text-7xl shadow-lg kid-wobble`}
                >
                  <span className="emoji-icon">{subject.icon}</span>
                </div>
                <h3 className="mb-2 text-xl sm:text-2xl md:text-3xl font-bold text-card-foreground">{subject.title}</h3>
                <p className="mb-6 text-muted-foreground">{subject.description}</p>
                <Button className={`kid-btn w-full bg-gradient-to-r ${subject.color} text-white text-lg py-4`}>
                  Start Exploring! 🚀
                </Button>
              </div>
            </Card>
          ))}
        </div>

        {/* Info Card */}
        <Card className="kid-card border-accent/40 bg-gradient-to-r from-amber-50/80 via-sky-50/80 to-emerald-50/80">
          <div className="p-8 text-center">
            <div className="flex justify-center items-center gap-3 mb-4">
              <DodoIcon size={36} className="drop-shadow-sm" />
              <span className="text-3xl emoji-icon">🌴</span>
              <span className="text-3xl emoji-icon">🏝️</span>
            </div>
            <h3 className="mb-3 text-2xl font-bold text-card-foreground kid-heading">Welcome to the Adventure! <span className="emoji-icon">🌴</span></h3>
            <p className="text-lg leading-relaxed text-card-foreground">
              Pick a subject above to begin! Each one has 3 exciting levels with fun games, 
              pictures, and amazing facts about our beautiful island. Collect ⭐ stars and become a Mauritius expert!
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-3">
              <Link
                href="/syllabus"
                className="inline-flex items-center gap-2 rounded-full border border-sky-200 bg-white/90 px-4 py-2 text-sm font-bold text-sky-800 shadow-xs transition-colors hover:bg-sky-50"
              >
                <BookOpen className="h-4 w-4" />
                Grade 4, 5 &amp; 6 PSAC Syllabus &amp; FAQ
              </Link>
              <Link
                href="/explore-map"
                className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-white/90 px-4 py-2 text-sm font-bold text-teal-800 shadow-xs transition-colors hover:bg-teal-50"
              >
                <Map className="h-4 w-4" />
                Interactive Mauritius &amp; Rodrigues Map
              </Link>
            </div>
            <ShareBar path="/" compact />
            <div className="mt-5 text-sm text-card-foreground/80 font-medium italic space-y-2">
              <p>This learning platform was developed at the University of Mauritius by Abdallah Peerally and Sameerchand Pudaruth.</p>
              <p>This work is supported by the Higher Education Commission (HEC) of Mauritius under the award number INT-2025-00135.</p>
              <p>We gratefully acknowledge the support of the Mauritius Institute of Education (MIE) in granting permission to use its History and Geography textbooks for Grades 4, 5 and 6 to develop questions for this educational portal.</p>
            </div>
          </div>
        </Card>
      </div>
    </div>
  )
}
