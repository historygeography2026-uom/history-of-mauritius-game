"use client"

import React, { useState, useEffect, useRef, useMemo, Component } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { ArrowLeft, Plus, Trash2, Edit2, X, LogOut, Search, Database, FileSpreadsheet } from "lucide-react"
import Link from "next/link"
import dynamic from "next/dynamic"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

// Dynamically import heavy admin modals and Excel section
const AdminLoginModal = dynamic(() => import("@/components/admin-login-modal"), { ssr: false })
const ExcelImportSection = dynamic(() => import("@/components/excel-import-section"), { ssr: false })
const QuestionEditModal = dynamic(() => import("@/components/question-edit-modal"), { ssr: false })

// Practice Mode admin components
const AdminTabNav = dynamic(() => import("@/components/admin/admin-tab-nav"), { ssr: false })
const PracticeQuestionManagement = dynamic(() => import("@/components/admin/PracticeQuestionManagement"), { ssr: false })
const GameAnalyticsDashboard = dynamic(() => import("@/components/admin/GameAnalyticsDashboard"), { ssr: false })
const PracticeAnalyticsDashboard = dynamic(() => import("@/components/admin/PracticeAnalyticsDashboard"), { ssr: false })
const WrongAnswersDashboard = dynamic(() => import("@/components/admin/WrongAnswersDashboard"), { ssr: false })
const PracticeImportModal = dynamic(() => import("@/components/admin/PracticeImportModal"), { ssr: false })
const TestPaperGenerator = dynamic(() => import("@/components/admin/TestPaperGenerator"), { ssr: false })
const LiveQuizAdminTab = dynamic(() => import("@/components/admin/LiveQuizAdminTab"), { ssr: false })

// Import UI components from shadcn/ui for better control
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"

type QuestionType = "mcq" | "matching" | "fill" | "reorder" | "truefalse"

interface Question {
  id: string
  type: QuestionType
  subject: string
  level: number
  question: string
  instruction?: string
  options?: any // Dynamic based on type
  pairs?: { left: string; right: string }[]
  items?: string[]
  answer?: any // Dynamic based on type
  answers?: string[] // Up to 3 accepted fill-in-the-blank answers
  correctAnswer?: any
  image?: string
  timer?: number
  createdAt?: any
  updatedAt?: any
  createdBy?: string
}

class AdminTabErrorBoundary extends Component<
  { children: React.ReactNode; tabName: string },
  { hasError: boolean; error: any }
> {
  constructor(props: { children: React.ReactNode; tabName: string }) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error: any) {
    return { hasError: true, error }
  }

  componentDidCatch(error: any, errorInfo: any) {
    console.error(`[AdminTabErrorBoundary] Error in ${this.props.tabName}:`, error, errorInfo)
  }

  render() {
    if (this.state.hasError) {
      return (
        <Card className="p-8 text-center border-amber-200 bg-amber-50 rounded-2xl">
          <p className="text-3xl mb-2">⚠️</p>
          <h3 className="text-lg font-bold text-slate-800 mb-1">
            Failed to load {this.props.tabName}
          </h3>
          <p className="text-sm text-slate-600 mb-4">
            An error occurred while rendering this section. Other admin features remain functional.
          </p>
          <Button
            onClick={() => this.setState({ hasError: false, error: null })}
            variant="outline"
            className="bg-white hover:bg-slate-100"
          >
            Retry Loading Section
          </Button>
        </Card>
      )
    }
    return this.props.children
  }
}

function getPageNumbers(current: number, total: number): number[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1)
  }
  const pages: number[] = []
  pages.push(1)
  if (current > 3) {
    pages.push(-1)
  }
  const start = Math.max(2, current - 1)
  const end = Math.min(total - 1, current + 1)
  for (let i = start; i <= end; i++) {
    pages.push(i)
  }
  if (current < total - 2) {
    pages.push(-1)
  }
  pages.push(total)
  return pages
}

export default function AdminPage() {
  const [showLoginModal, setShowLoginModal] = useState(true)
  const [isCheckingAdminSession, setIsCheckingAdminSession] = useState(true)
  const [currentUser, setCurrentUser] = useState<string | null>(null)
  const [selectedSubject, setSelectedSubject] = useState("history")
  const [selectedLevel, setSelectedLevel] = useState(1)
  const [questions, setQuestions] = useState<Question[]>([])
  const [allQuestions, setAllQuestions] = useState<Question[]>([])
  const [viewMode, setViewMode] = useState<"filtered" | "all">("all")
  const [searchQuery, setSearchQuery] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [filterSubject, setFilterSubject] = useState<string>("all")
  const [filterLevel, setFilterLevel] = useState<number | "all">("all")
  const [filterType, setFilterType] = useState<string>("all")

  // Server-side Pagination state for Game Questions
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [totalQuestions, setTotalQuestions] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [breakdownCounts, setBreakdownCounts] = useState<{ subject: string; level: number; count: number }[]>([])

  const [loading, setLoading] = useState(true)
  const [selectedIds, setSelectedIds] = useState<string[]>([]) // For bulk actions
  const [showForm, setShowForm] = useState(false)
  const [selectedType, setSelectedType] = useState<QuestionType>("mcq")
  const [editingId, setEditingId] = useState<string | null>(null)
  const [formData, setFormData] = useState<Partial<Question>>({})
  const [imagePreview, setImagePreview] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [editModalOpen, setEditModalOpen] = useState(false)
  const [questionToEdit, setQuestionToEdit] = useState<Question | null>(null)
  const [googleLoginError, setGoogleLoginError] = useState<string | undefined>(undefined)
  const [activeAdminTab, setActiveAdminTab] = useState<string>("game")
  const [livePrefill, setLivePrefill] = useState<{ title?: string; unitIds?: number[]; questionCount?: number } | null>(null)
  const [showPracticeImport, setShowPracticeImport] = useState(false)
  const [exportingSql, setExportingSql] = useState(false)
  const [exportingExcel, setExportingExcel] = useState(false)

  const subjects = ["history", "geography"]
  const levels = [1, 2, 3]
  const questionTypes: QuestionType[] = ["mcq", "matching", "fill", "reorder", "truefalse"]

  const resetAdminSession = (message?: string) => {
    sessionStorage.removeItem("adminUser")
    setCurrentUser(null)
    setQuestions([])
    setAllQuestions([])
    setShowLoginModal(true)

    if (message) {
      alert(message)
    }
  }

  const handleLogout = async () => {
    try {
      await fetch("/api/admin/login", { method: "DELETE" })
    } catch (error) {
      console.error("Error logging out admin:", error)
    } finally {
      resetAdminSession()
    }
  }

  useEffect(() => {
    const verifyAdminSession = async () => {
      const searchParams = new URLSearchParams(window.location.search)
      const googleLogin = searchParams.get("google_login")
      const googleError = searchParams.get("error")

      // Handle Google auth errors — show modal with appropriate message
      if (googleError === "google_not_admin") {
        window.history.replaceState({}, "", "/admin")
        setGoogleLoginError("Your Google account is not authorised as an admin.")
        setShowLoginModal(true)
        setIsCheckingAdminSession(false)
        return
      }
      if (googleError === "google_no_session") {
        window.history.replaceState({}, "", "/admin")
        setGoogleLoginError("Google sign-in failed. Please try again.")
        setShowLoginModal(true)
        setIsCheckingAdminSession(false)
        return
      }

      const savedUser = sessionStorage.getItem("adminUser")

      // No stored session and not coming from Google OAuth — show login modal
      if (!savedUser && !googleLogin) {
        setShowLoginModal(true)
        setIsCheckingAdminSession(false)
        return
      }

      try {
        const response = await fetch("/api/admin/login", {
          cache: "no-store",
          credentials: "include",
        })

        if (!response.ok) {
          resetAdminSession("Admin session expired. Please log in again.")
          setIsCheckingAdminSession(false)
          return
        }

        const data = await response.json()
        const username = savedUser || data.username || "ADMIN"

        if (!savedUser) {
          sessionStorage.setItem("adminUser", username)
        }

        setCurrentUser(username)
        setShowLoginModal(false)

        if (googleLogin) {
          window.history.replaceState({}, "", "/admin")
        }
      } catch (error) {
        console.error("Error verifying admin session:", error)
        resetAdminSession("Could not verify admin session. Please log in again.")
      } finally {
        setIsCheckingAdminSession(false)
      }
    }

    verifyAdminSession()
  }, [])

  // Debounce search query to prevent unnecessary queries while typing
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery)
      setCurrentPage(1)
    }, 350)
    return () => clearTimeout(timer)
  }, [searchQuery])

  useEffect(() => {
    if (currentUser) {
      if (viewMode === "all") {
        fetchAllQuestions(currentPage, pageSize)
      } else {
        fetchQuestions()
      }
    }
  }, [selectedSubject, selectedLevel, currentUser, viewMode, currentPage, pageSize, filterSubject, filterLevel, filterType, debouncedSearch])

  const initializeBaseData = async () => {
    // Base data (subjects, levels, question_types) already exists in Render DB
    // No initialization needed - data was seeded during migration
    console.log("[v0] Base data already exists in Render DB")
  }

  // Helper to transform API question data to local Question format
  const transformApiQuestion = (q: any): Question => {
    const type = q.question_type || "mcq"
    let typeSpecificData: any = {}

    if (type === "mcq" && q.mcq_options) {
      const opts = q.mcq_options.sort((a: any, b: any) => a.option_order - b.option_order)
      const mcqOptions: { [key: string]: string } = {}
      opts.forEach((opt: any, index: number) => {
        const key = String.fromCharCode(65 + index)
        mcqOptions[key] = opt.option_text
      })
      const correctOpt = opts.find((o: any) => o.is_correct)
      const correctKey = correctOpt ? String.fromCharCode(65 + opts.indexOf(correctOpt)) : ""
      typeSpecificData = { options: { ...mcqOptions, correct: correctKey }, answer: correctKey }
    } else if (type === "matching" && q.matching_pairs) {
      const pairs = q.matching_pairs.sort((a: any, b: any) => a.pair_order - b.pair_order)
      const transformedPairs = pairs.map((p: any) => ({ left: p.left_item, right: p.right_item }))
      typeSpecificData = { pairs: transformedPairs, answer: transformedPairs }
    } else if (type === "fill" && q.fill_answers) {
      const fillList = q.fill_answers.map((fa: any) => fa.answer_text).filter(Boolean).slice(0, 3)
      typeSpecificData = { answer: fillList[0] || "", answers: fillList }
    } else if (type === "reorder" && q.reorder_items) {
      const items = q.reorder_items.sort((a: any, b: any) => a.item_order - b.item_order)
      const itemTexts = items.map((i: any) => i.item_text)
      typeSpecificData = {
        options: itemTexts,
        answer: itemTexts,
        items: itemTexts,
      }
    } else if (type === "truefalse" && q.truefalse_answers) {
      const tfVal = q.truefalse_answers[0]?.correct_answer
      typeSpecificData = {
        answer: tfVal,
        correctAnswer: tfVal,
      }
    }

    return {
      id: q.id.toString(),
      type,
      subject: q.subject || "history",
      level: parseInt(q.level) || 1,
      question: q.question_text,
      instruction: q.instruction || "",
      timer: q.timer_seconds,
      image: q.image_url || "",
      ...typeSpecificData,
      createdAt: q.created_at ? new Date(q.created_at).getTime() : Date.now(),
      updatedAt: q.updated_at ? new Date(q.updated_at).getTime() : Date.now(),
    }
  }

  const fetchQuestions = async () => {
    try {
      setLoading(true)
      const params = new URLSearchParams({ subject: selectedSubject, level: String(selectedLevel) })
      const res = await fetch(`/api/admin/questions?${params}`)

      if (res.status === 401 || res.status === 403) {
        resetAdminSession("Admin session expired. Please log in again.")
        return
      }

      if (!res.ok) {
        let errDetails = ""
        try {
          const errBody = await res.json()
          errDetails = errBody.details || errBody.error || "Unknown API Error"
        } catch(e) {}
        throw new Error("Failed to fetch questions: " + errDetails)
      }
      const data = await res.json()
      setQuestions(data.map(transformApiQuestion))
    } catch (error) {
      console.error("Error fetching questions:", error)
    } finally {
      setLoading(false)
    }
  }

  const fetchAllQuestions = async (page = currentPage, limit = pageSize) => {
    try {
      setLoading(true)
      const params = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        paginate: "true",
      })

      if (debouncedSearch.trim()) {
        params.set("search", debouncedSearch.trim())
      }
      if (filterSubject !== "all") {
        params.set("subject", filterSubject)
      }
      if (filterLevel !== "all") {
        params.set("level", String(filterLevel))
      }
      if (filterType !== "all") {
        params.set("type", filterType)
      }

      const res = await fetch(`/api/admin/questions?${params.toString()}`)

      if (res.status === 401 || res.status === 403) {
        resetAdminSession("Admin session expired. Please log in again.")
        return
      }

      if (!res.ok) throw new Error("Failed to fetch questions")
      const data = await res.json()

      if (data && data.questions) {
        setAllQuestions(data.questions.map(transformApiQuestion))
        setTotalQuestions(data.pagination.total)
        setTotalPages(data.pagination.totalPages)
        setCurrentPage(data.pagination.page)
        if (data.breakdown) {
          setBreakdownCounts(data.breakdown)
        }
      } else if (Array.isArray(data)) {
        setAllQuestions(data.map(transformApiQuestion))
        setTotalQuestions(data.length)
        setTotalPages(Math.ceil(data.length / limit) || 1)
      }
    } catch (error) {
      console.error("Error fetching all questions:", error)
      alert("Failed to fetch questions")
    } finally {
      setLoading(false)
    }
  }

  const handleAddQuestion = (type: QuestionType) => {
    setEditingId(null)
    setSelectedType(type)
    setImagePreview(null)
    setPendingImageBlob(null)
    const baseForm: Partial<Question> = {
      type,
      subject: selectedSubject,
      level: selectedLevel,
      question: "",
    }

    switch (type) {
      case "mcq":
        setFormData({ ...baseForm, options: { A: "", B: "", C: "", D: "" }, answer: "" })
        break
      case "matching":
        setFormData({ ...baseForm, pairs: [{ left: "", right: "" }], answer: [] })
        break
      case "fill":
        setFormData({ ...baseForm, answer: "" })
        break
      case "reorder":
        setFormData({ ...baseForm, options: ["", "", "", ""], answer: [] }) // Options will be items to reorder
        break
      case "truefalse":
        setFormData({ ...baseForm, answer: true }) // Default to true
        break
    }
    setShowForm(true)
  }

  const handleEditQuestion = (question: Question) => {
    setQuestionToEdit(question)
    setEditModalOpen(true)
  }

  const handleDeleteQuestion = async (id: string) => {
    if (!confirm("Delete this question?")) return

    try {
      setLoading(true)
      console.log("[SingleDelete] Deleting question with ID:", id)
      const res = await fetch(`/api/admin/questions?id=${id}`, { method: "DELETE" })
      if (!res.ok) {
        const err = await res.json()
        const errorMsg = err.error || "Delete failed"
        console.error("[SingleDelete] Delete failed. Status:", res.status, "Error:", errorMsg, "Details:", err.details)
        throw new Error(errorMsg)
      }
      
      console.log("[SingleDelete] Delete succeeded, refreshing data...")
      // Wait for the data to refresh before showing success message
      if (viewMode === "filtered") {
        await fetchQuestions()
      } else {
        await fetchAllQuestions()
      }
      
      alert("Question deleted successfully!")
    } catch (error) {
      console.error("[SingleDelete] Error deleting question:", error)
      alert(`Failed to delete question: ${error instanceof Error ? error.message : "Unknown error"}`)
    } finally {
      setLoading(false)
    }
  }

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const clearSelection = () => setSelectedIds([])

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return
    if (!confirm(`Delete ${selectedIds.length} selected question(s)? This cannot be undone.`)) return

    try {
      setLoading(true)
      let successCount = 0
      let failCount = 0
      const failedIds: { id: string; error: string; status: number }[] = []
      
      for (const id of selectedIds) {
        try {
          const res = await fetch(`/api/admin/questions?id=${id}`, { method: "DELETE" })
          if (res.ok) {
            successCount++
            console.log(`[BulkDelete] Successfully deleted question ${id}`)
          } else {
            const errData = await res.json()
            failCount++
            failedIds.push({ id, error: errData.error || "Unknown error", status: res.status })
            console.error(`[BulkDelete] Failed to delete question ${id}. Status: ${res.status}, Error: ${errData.error}, Details: ${errData.details}`)
          }
        } catch (err) {
          failCount++
          const errorMsg = err instanceof Error ? err.message : String(err)
          failedIds.push({ id, error: errorMsg, status: 0 })
          console.error("[BulkDelete] Error deleting question id", id, errorMsg)
        }
      }

      // Wait for the data to refresh before showing success message
      clearSelection()
      if (viewMode === "filtered") {
        await fetchQuestions()
      } else {
        await fetchAllQuestions()
      }
      
      if (failCount === 0) {
        alert(`${successCount} question(s) deleted successfully!`)
      } else if (successCount === 0) {
        // All failed - show error details
        const errorDetails = failedIds.map((f) => `ID ${f.id}: ${f.error}`).join("\n")
        console.error("[BulkDelete] All deletions failed:\n" + errorDetails)
        alert(`Failed to delete all ${failCount} question(s).\n\nErrors:\n${errorDetails}\n\nCheck browser console for more details.`)
      } else {
        const errorDetails = failedIds.map((f) => `ID ${f.id}: ${f.error}`).join(", ")
        alert(`Deleted ${successCount} question(s). Failed to delete ${failCount} question(s).\n\nFailed: ${errorDetails}`)
      }
    } catch (error) {
      console.error("[BulkDelete] Bulk delete failed:", error instanceof Error ? error.message : error)
      alert("Failed to delete selected questions.")
    } finally {
      setLoading(false)
    }
  }

  // Create a preview URL for the image file (no canvas processing to preserve colors)
  const createImagePreview = (file: File): Promise<{ blob: Blob; previewUrl: string }> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = (e) => {
        const previewUrl = e.target?.result as string
        resolve({ blob: file, previewUrl })
      }
      reader.onerror = () => reject(new Error('Failed to read file'))
      reader.readAsDataURL(file)
    })
  }

  // Upload image to storage
  const uploadImageToStorage = async (blob: Blob, questionId?: string): Promise<string> => {
    const ext = (blob instanceof File && blob.name) ? blob.name.split('.').pop() || 'jpg' : 'jpg'
    const formDataUpload = new FormData()
    formDataUpload.append('file', blob, `image-${Date.now()}.${ext}`)
    if (questionId) {
      formDataUpload.append('questionId', questionId)
    }

    const response = await fetch('/api/upload-image', {
      method: 'POST',
      body: formDataUpload,
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(error.error || 'Upload failed')
    }

    const data = await response.json()
    return data.url
  }

  // Check if URL is an external image (needs to be downloaded and re-uploaded)
  const isExternalImageUrl = (url: string): boolean => {
    if (!url || url.startsWith('data:')) return false
    // Images already on our server are fine
    if (url.startsWith('/api/images/')) return false
    if (url.startsWith('/')) return false // local public folder images
    return url.startsWith('http://') || url.startsWith('https://')
  }

  // Download external image and return as Blob (raw fetch, no canvas processing)
  const downloadExternalImage = async (url: string): Promise<Blob> => {
    const response = await fetch(url)
    if (!response.ok) throw new Error('Failed to download external image')
    const blob = await response.blob()
    if (!blob.type.startsWith('image/')) throw new Error('Downloaded file is not an image')
    return blob
  }

  const [isUploadingImage, setIsUploadingImage] = useState(false)
  const [pendingImageBlob, setPendingImageBlob] = useState<Blob | null>(null)

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      try {
        setIsUploadingImage(true)
        const { blob, previewUrl } = await createImagePreview(file)
        setImagePreview(previewUrl)
        setPendingImageBlob(blob)
        // Don't set formData.image yet - will upload when saving
      } catch (error) {
        console.error('Error processing image:', error)
        alert('Failed to process image. Please try again.')
      } finally {
        setIsUploadingImage(false)
      }
    }
  }

  const handleSaveQuestion = async () => {
    if (!formData.question?.trim()) {
      alert("Please enter a question")
      return
    }

    if (
      selectedType === "mcq" &&
      (!formData.options || Object.values(formData.options as Record<string, string>).some((opt) => !opt?.trim()) || !formData.answer)
    ) {
      alert("Please fill in all options and select a correct answer for MCQ.")
      return
    }

    if (
      selectedType === "matching" &&
      (!formData.pairs || formData.pairs.some((pair) => !pair.left?.trim() || !pair.right?.trim()))
    ) {
      alert("Please fill in all matching pairs.")
      return
    }

    if (selectedType === "fill" && !formData.answer?.trim()) {
      alert("Please provide the answer for Fill in the Blanks.")
      return
    }

    if (selectedType === "reorder" && (!formData.options || formData.options.some((item: string) => !item?.trim()))) {
      alert("Please provide all items to reorder.")
      return
    }

    if (selectedType === "truefalse" && formData.answer === undefined) {
      alert("Please select a correct answer for True/False.")
      return
    }

    try {
      // Upload pending image to storage if exists
      let imageUrl = formData.image || ""
      if (pendingImageBlob) {
        try {
          imageUrl = await uploadImageToStorage(pendingImageBlob, editingId || undefined)
          setPendingImageBlob(null)
        } catch (uploadError) {
          console.error("Error uploading image:", uploadError)
          alert("Failed to upload image. Please try again.")
          return
        }
      } else if (imageUrl && isExternalImageUrl(imageUrl)) {
        try {
          const blob = await downloadExternalImage(imageUrl)
          imageUrl = await uploadImageToStorage(blob, editingId || undefined)
        } catch (downloadError) {
          console.error("Error downloading external image:", downloadError)
          alert("Could not download external image. It will be kept as external URL.")
        }
      }

      // Build answer_data for API
      const buildAnswerData = () => {
        if (selectedType === "mcq" && formData.options) {
          const optionsObj = formData.options as { A: string; B: string; C: string; D: string; correct?: string }
          const optionLetters = ["A", "B", "C", "D"]
          const filteredLetters = optionLetters.filter((letter) => optionsObj[letter as keyof typeof optionsObj] !== undefined && String(optionsObj[letter as keyof typeof optionsObj]).trim() !== "")
          const correctLetter = formData.answer || optionsObj.correct || filteredLetters[0] || "A"
          return {
            options: filteredLetters.map((letter) => ({
              text: String(optionsObj[letter as keyof typeof optionsObj]).trim(),
              is_correct: correctLetter === letter,
            })),
          }
        } else if (selectedType === "matching" && formData.pairs) {
          return {
            pairs: formData.pairs
              .filter((p) => p && String(p.left || "").trim() && String(p.right || "").trim())
              .map((pair) => ({ left: String(pair.left).trim(), right: String(pair.right).trim() }))
          }
        } else if (selectedType === "fill" && formData.answer) {
          const allFill = Array.isArray(formData.answers) && formData.answers.length > 0
            ? formData.answers
            : [String(formData.answer)]
          const cleaned = allFill
            .flatMap((a) => String(a ?? "").split("|"))
            .map((a) => a.trim())
            .filter(Boolean)
            .slice(0, 3)
          return { answers: cleaned.length > 0 ? cleaned : [String(formData.answer).trim()] }
        } else if (selectedType === "reorder") {
          const rawItems = (formData as any).items || (Array.isArray(formData.options) ? formData.options : [])
          return {
            items: rawItems
              .filter((item: any) => item !== undefined && String(item).trim() !== "")
              .map((item: any, index: number) => ({
                text: typeof item === "string" ? item.trim() : String(item.text || "").trim(),
                correct_position: index + 1,
              })),
          }
        } else if (selectedType === "truefalse") {
          const isTrue = formData.answer === true || formData.answer === "true" || (formData as any).correctAnswer === true || (formData as any).correctAnswer === "true"
          return {
            correct_answer: isTrue,
            explanation: "",
          }
        }
        return {}
      }

      const subjectName = formData.subject ? formData.subject.toLowerCase() : selectedSubject.toLowerCase()
      const levelNum = formData.level || selectedLevel

      if (editingId) {
        // UPDATE via API
        const res = await fetch("/api/admin/questions", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: parseInt(editingId),
            subject: subjectName,
            level: levelNum,
            type: selectedType,
            question_text: formData.question,
            instruction: formData.instruction || "",
            image_url: imageUrl,
            timer_seconds: formData.timer || 30,
            answer_data: buildAnswerData(),
                      }),
        })
        if (!res.ok) {
          const err = await res.json()
          throw new Error(err.error || "Update failed")
        }
        alert("Question updated successfully!")
      } else {
        // CREATE via API
        const res = await fetch("/api/admin/questions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            subject: subjectName,
            level: levelNum,
            type: selectedType,
            question_text: formData.question,
            instruction: formData.instruction || "",
            image_url: imageUrl,
            timer_seconds: formData.timer || 30,
            answer_data: buildAnswerData(),
                      }),
        })
        if (!res.ok) {
          const err = await res.json()
          throw new Error(err.error || "Create failed")
        }
        alert("Question created successfully!")
      }

      setShowForm(false)
      setImagePreview(null)
      setPendingImageBlob(null)
      // Refresh questions based on the current viewMode
      if (viewMode === "filtered") {
        fetchQuestions()
      } else {
        // viewMode === "all"
        fetchAllQuestions()
      }
    } catch (error: any) {
      console.error("Error saving question:", error)
      const errorMessage = error?.message || JSON.stringify(error) || "Failed to save question"
      alert(`Error: ${errorMessage}`)
    }
  }

  const handleSaveEditedQuestion = async (updatedQuestion: Question) => {
    try {
      // Build answer_data for API based on question type
      let answer_data: any = {}
      if (updatedQuestion.type === "mcq") {
        const optionsObj = (typeof updatedQuestion.options === "object" && !Array.isArray(updatedQuestion.options) ? updatedQuestion.options : {}) as any
        const optionLetters = ["A", "B", "C", "D"]
        const correctLetter = optionsObj.correct || updatedQuestion.correctAnswer || updatedQuestion.answer || "A"
        answer_data = {
          options: optionLetters
            .filter((letter) => optionsObj[letter] !== undefined && String(optionsObj[letter]).trim() !== "")
            .map((letter) => ({
              text: String(optionsObj[letter]).trim(),
              is_correct: letter === correctLetter,
            })),
        }
      } else if (updatedQuestion.type === "matching") {
        const rawPairs = updatedQuestion.pairs || (Array.isArray(updatedQuestion.answer) ? updatedQuestion.answer : [])
        answer_data = {
          pairs: rawPairs
            .filter((p: any) => p && String(p.left || "").trim() && String(p.right || "").trim())
            .map((p: any) => ({ left: String(p.left).trim(), right: String(p.right).trim() })),
        }
      } else if (updatedQuestion.type === "fill") {
        const rawList = Array.isArray(updatedQuestion.answers) && updatedQuestion.answers.length > 0
          ? updatedQuestion.answers
          : [String(updatedQuestion.answer || updatedQuestion.correctAnswer || "")]
        const cleaned = rawList
          .flatMap((a: any) => String(a ?? "").split("|"))
          .map((a: string) => a.trim())
          .filter(Boolean)
          .slice(0, 3)
        answer_data = { answers: cleaned }
      } else if (updatedQuestion.type === "reorder") {
        const rawItems = updatedQuestion.items || (Array.isArray(updatedQuestion.options) ? updatedQuestion.options : Array.isArray(updatedQuestion.answer) ? updatedQuestion.answer : [])
        answer_data = {
          items: rawItems
            .filter((item: any) => item !== undefined && String(item).trim() !== "")
            .map((item: any, index: number) => ({
              text: String(item).trim(),
              correct_position: index + 1,
            })),
        }
      } else if (updatedQuestion.type === "truefalse") {
        const isTrue = updatedQuestion.correctAnswer === true || updatedQuestion.correctAnswer === "true" || updatedQuestion.answer === true || updatedQuestion.answer === "true"
        answer_data = {
          correct_answer: isTrue,
          explanation: "",
        }
      }

      const isNew = !updatedQuestion.id

      const res = await fetch("/api/admin/questions", {
        method: isNew ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: isNew ? undefined : parseInt(updatedQuestion.id),
          subject: updatedQuestion.subject ? updatedQuestion.subject.toLowerCase() : "history",
          level: Number(updatedQuestion.level) || 1,
          type: updatedQuestion.type,
          question_text: updatedQuestion.question,
          instruction: updatedQuestion.instruction || "",
          image_url: updatedQuestion.image || "",
          timer_seconds: Number(updatedQuestion.timer) || 30,
          answer_data,
        }),
      })

      if (!res.ok) {
        const err = await res.json()
        throw new Error(err.error || "Update failed")
      }

      setEditModalOpen(false)
      setQuestionToEdit(null)
      alert(isNew ? "Question created successfully!" : "Question updated successfully!")
      if (viewMode === "filtered") {
        await fetchQuestions()
      } else {
        await fetchAllQuestions()
      }
    } catch (error: any) {
      console.error("Error saving question:", error)
      alert(error.message || "Failed to save question")
    }
  }

  const handleExcelImport = async (questions: any[]) => {
    // Validate currentUser (any authenticated admin is allowed)
    const normalizedUser = currentUser ? currentUser.trim().toUpperCase() : null
    if (!normalizedUser) {
      alert('Error: Admin user not properly authenticated. Please refresh the page and try again.')
      return
    }
    
    try {
      console.log("[v0] Sending to API - questions:", questions)
      console.log("[v0] Sending to API - createdBy:", normalizedUser)
      
      const formData = new FormData()
      formData.append("questions", JSON.stringify(questions))
      formData.append("createdBy", normalizedUser)
      
      const response = await fetch("/api/import-excel", {
        method: "POST",
        body: formData,
      })

      const result = await response.json()
      console.log("[v0] API response:", result)

      if (!response.ok) {
        throw new Error(result.error || result.message || "Import failed")
      }

      // Show detailed result with formatted error messages
      if (result.errorCount > 0) {
        // Format errors with better readability
        const errorMessages = Array.isArray(result.errors) 
          ? result.errors.join('\n\n') 
          : 'Unknown error'
        
        const message = `
📊 IMPORT SUMMARY
═══════════════════════════════════════
✅ Successful: ${result.successCount} questions
❌ Failed: ${result.errorCount} questions
Total Processed: ${result.totalProcessed}

📋 ERROR DETAILS:
═══════════════════════════════════════

${errorMessages}

═══════════════════════════════════════
💡 TIP: Review the errors above, fix your Excel file, and try again.
        `
        alert(message)
      } else {
        alert(`✅ SUCCESS!\n\n${result.successCount} questions imported successfully!\n\n${result.message || ''}`)
      }
      
      // Refresh questions based on the current viewMode
      if (viewMode === "filtered") {
        fetchQuestions()
      } else {
        // viewMode === "all"
        fetchAllQuestions()
      }
      
    } catch (error) {
      console.error("[v0] Excel import error:", error)
      alert(`❌ Import Error:\n\n${(error as Error).message}\n\nPlease check your Excel file and try again.`)
      throw error
    }
  }

  // In paginated mode, allQuestions already contains the sliced questions for the current page from the backend
  const filteredAllQuestionsForCheckbox = allQuestions

  const filteredQuestions = questions.filter((q) => q.subject === selectedSubject && q.level === selectedLevel)

  if (isCheckingAdminSession) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-orange-50 via-white to-teal-50 flex items-center justify-center">
        <p className="text-sm font-medium text-slate-600">Checking admin session...</p>
      </div>
    )
  }

  if (!currentUser) {
    return (
      <AdminLoginModal
        onClose={() => setShowLoginModal(false)}
        initialError={googleLoginError}
        onLogin={(username) => {
          setGoogleLoginError(undefined)
          sessionStorage.setItem("adminUser", username)
          setCurrentUser(username)
          setShowLoginModal(false)
        }}
      />
    )
  }

  if (showForm) {
    return (
      <div className="min-h-screen bg-slate-50 p-4 sm:p-6 md:p-12">
        <div className="mx-auto max-w-2xl">
          <Button onClick={() => setShowForm(false)} variant="outline" className="mb-4 sm:mb-6 gap-2">
            <ArrowLeft className="h-4 w-4" />
            Back to Questions
          </Button>

          <Card className="p-4 sm:p-8 border-0 shadow-lg flex flex-col max-h-[85vh] sm:max-h-[80vh]">
            <h2 className="text-xl sm:text-2xl font-bold mb-4 sm:mb-6 text-slate-900">
              {editingId ? "Edit Question" : `Add New ${selectedType.toUpperCase()} Question`}
            </h2>

            <div className="space-y-4 sm:space-y-6 overflow-y-auto pr-1 sm:pr-4 flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                <div>
                  <Label className="block text-sm font-semibold text-slate-700 mb-2">Question Type</Label>
                  <div className="px-4 py-2 bg-slate-100 rounded-lg text-slate-900 font-medium">
                    {selectedType.toUpperCase()}
                  </div>
                </div>
                <div>
                  <Label className="block text-sm font-semibold text-slate-700 mb-2">Subject</Label>
                  <Select
                    value={formData.subject || selectedSubject}
                    onValueChange={(val) => setFormData({ ...formData, subject: val })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {subjects.map((s) => (
                        <SelectItem key={s} value={s}>
                          {s.charAt(0).toUpperCase() + s.slice(1)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="block text-sm font-semibold text-slate-700 mb-2">Level</Label>
                  <Select
                    value={formData.level?.toString() || selectedLevel.toString()}
                    onValueChange={(val) => setFormData({ ...formData, level: Number.parseInt(val) })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {levels.map((l) => (
                        <SelectItem key={l} value={l.toString()}>
                          Level {l}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div>
                <Label className="block text-sm font-semibold text-slate-700 mb-2">Question Text</Label>
                <Textarea
                  value={formData.question || ""}
                  onChange={(e) => setFormData({ ...formData, question: e.target.value })}
                  placeholder="Enter the question"
                  className="resize-none min-h-24"
                />
              </div>

              <div>
                <Label className="block text-sm font-semibold text-slate-700 mb-2">Optional Instruction</Label>
                <Textarea
                  value={formData.instruction || ""}
                  onChange={(e) => setFormData({ ...formData, instruction: e.target.value })}
                  placeholder="Add custom instruction text (e.g., 'Match each item on the left with its description on the right')"
                  className="resize-none min-h-16"
                />
                <p className="text-xs text-slate-500 mt-1">This instruction will be shown to students when they answer this question</p>
              </div>

              {selectedType === "mcq" && (
                <div>
                  <Label className="block text-sm font-semibold text-slate-700 mb-3">Options & Correct Answer</Label>
                  <div className="space-y-3">
                    {["A", "B", "C", "D"].map((key) => (
                      <div key={key} className="flex gap-2 items-center">
                        <Input
                          type="radio"
                          name="correct-answer"
                          checked={formData.answer === key}
                          onChange={() => setFormData({ ...formData, answer: key })}
                          className="h-4 w-4"
                        />
                        <Input
                          type="text"
                          value={formData.options?.[key] || ""}
                          onChange={(e) => {
                            const newOpts = { ...formData.options, [key]: e.target.value }
                            setFormData({ ...formData, options: newOpts })
                          }}
                          placeholder={`Option ${key}`}
                          className="flex-1"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selectedType === "matching" && (
                <div>
                  <Label className="block text-sm font-semibold text-slate-700 mb-3">Matching Pairs</Label>
                  <div className="space-y-3">
                    {(formData.pairs || []).map((pair, idx) => (
                      <div key={idx} className="flex gap-2">
                        <Input
                          type="text"
                          value={pair?.left || ""}
                          onChange={(e) => {
                            const newPairs = [...(formData.pairs || [])]
                            if (!newPairs[idx]) newPairs[idx] = { left: "", right: "" }
                            newPairs[idx].left = e.target.value
                            setFormData({ ...formData, pairs: newPairs, answer: newPairs })
                          }}
                          placeholder="Left item"
                          className="flex-1"
                        />
                        <span className="text-slate-400 px-2 py-2">↔</span>
                        <Input
                          type="text"
                          value={pair?.right || ""}
                          onChange={(e) => {
                            const newPairs = [...(formData.pairs || [])]
                            if (!newPairs[idx]) newPairs[idx] = { left: "", right: "" }
                            newPairs[idx].right = e.target.value
                            setFormData({ ...formData, pairs: newPairs, answer: newPairs })
                          }}
                          placeholder="Right item"
                          className="flex-1"
                        />
                        <Button
                          onClick={() => {
                            const newPairs = formData.pairs?.filter((_, i) => i !== idx) || []
                            setFormData({ ...formData, pairs: newPairs, answer: newPairs })
                          }}
                          variant="ghost"
                          className="text-red-600"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                    <Button
                      onClick={() => {
                        const newPairs = [...(formData.pairs || []), { left: "", right: "" }]
                        setFormData({ ...formData, pairs: newPairs, answer: newPairs })
                      }}
                      variant="outline"
                      className="w-full gap-2"
                    >
                      <Plus className="h-4 w-4" />
                      Add Pair
                    </Button>
                  </div>
                </div>
              )}

              {selectedType === "fill" && (() => {
                const slots = [
                  formData.answers?.[0] ?? (typeof formData.answer === "string" ? formData.answer : ""),
                  formData.answers?.[1] ?? "",
                  formData.answers?.[2] ?? "",
                ]
                const setSlot = (idx: number, val: string) => {
                  const next = [...slots]
                  next[idx] = val
                  setFormData({ ...formData, answers: next, answer: next[0] })
                }
                return (
                  <div className="space-y-3">
                    <div>
                      <Label className="block text-sm font-semibold text-slate-700 mb-1.5">
                        Primary Missing Word/Answer <span className="text-red-500">*</span>
                      </Label>
                      <Input
                        type="text"
                        value={slots[0]}
                        onChange={(e) => setSlot(0, e.target.value)}
                        placeholder="e.g. South West"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <Label className="block text-xs font-medium text-slate-600 mb-1">
                          Alternative Answer 2 (Optional)
                        </Label>
                        <Input
                          type="text"
                          value={slots[1]}
                          onChange={(e) => setSlot(1, e.target.value)}
                          placeholder="e.g. southwest"
                        />
                      </div>
                      <div>
                        <Label className="block text-xs font-medium text-slate-600 mb-1">
                          Alternative Answer 3 (Optional)
                        </Label>
                        <Input
                          type="text"
                          value={slots[2]}
                          onChange={(e) => setSlot(2, e.target.value)}
                          placeholder="e.g. South-west"
                        />
                      </div>
                    </div>
                    <p className="text-xs text-slate-500">
                      Up to 3 fixed accepted answers (case-insensitive). Leave alternatives empty if only 1 answer is needed.
                    </p>
                  </div>
                )
              })()}

              {selectedType === "reorder" && (
                <div>
                  <Label className="block text-sm font-semibold text-slate-700 mb-3">
                    Items to Reorder (in correct order)
                  </Label>
                  <div className="space-y-3">
                    {(formData.options || []).map((opt: string, idx: number) => (
                      <Input
                        key={idx}
                        type="text"
                        value={opt || ""}
                        onChange={(e) => {
                          const newOpts = [...(formData.options || [])]
                          newOpts[idx] = e.target.value
                          // For reorder, the answer is the ordered list of items
                          setFormData({ ...formData, options: newOpts, answer: newOpts })
                        }}
                        placeholder={`Item ${idx + 1}`}
                        className="w-full"
                      />
                    ))}
                    <Button
                      onClick={() => {
                        setFormData({
                          ...formData,
                          options: [...(formData.options || []), ""],
                          answer: [...(formData.options || []), ""],
                        })
                      }}
                      variant="outline"
                      className="w-full gap-2"
                    >
                      <Plus className="h-4 w-4" />
                      Add Item
                    </Button>
                  </div>
                </div>
              )}

              {selectedType === "truefalse" && (
                <div>
                  <Label className="block text-sm font-semibold text-slate-700 mb-2">Correct Answer</Label>
                  <Select
                    value={formData.answer?.toString() || "true"}
                    onValueChange={(val) => setFormData({ ...formData, answer: val === "true" })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="true">True</SelectItem>
                      <SelectItem value="false">False</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div>
                <Label className="block text-sm font-semibold text-slate-700 mb-2">Countdown Timer (seconds)</Label>
                <Input
                  type="number"
                  min="5"
                  max="300"
                  value={formData.timer || 30}
                  onChange={(e) => setFormData({ ...formData, timer: Number.parseInt(e.target.value) })}
                  placeholder="Enter timer duration in seconds"
                />
                <p className="text-xs text-slate-500 mt-1">
                  Set the time limit for answering this question (5-300 seconds)
                </p>
              </div>

              <div>
                <Label className="block text-sm font-semibold text-slate-700 mb-2">Question Image (Optional)</Label>
                <div className="space-y-3">
                  {/* Image Upload Section */}
                  <div className="border-2 border-dashed border-slate-300 rounded-lg p-4 hover:border-blue-400 transition-colors">
                    <div className="flex items-center justify-center gap-3">
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleImageUpload}
                        disabled={isUploadingImage}
                        id="image-upload"
                        className="hidden"
                      />
                      <label
                        htmlFor="image-upload"
                        className="flex-1 cursor-pointer text-center py-3 px-4 bg-blue-50 hover:bg-blue-100 rounded border-2 border-blue-200 transition-colors"
                      >
                        <span className="text-sm font-medium text-blue-700">
                          {isUploadingImage ? "Processing..." : "📤 Click to Upload Image"}
                        </span>
                        <p className="text-xs text-slate-600 mt-1">or drag and drop</p>
                      </label>
                    </div>
                  </div>

                  {/* OR Divider */}
                  <div className="relative">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-slate-300"></div>
                    </div>
                    <div className="relative flex justify-center text-sm">
                      <span className="px-2 bg-white text-slate-700 font-medium">OR</span>
                    </div>
                  </div>

                  {/* Image URL Input */}
                  <div>
                    <Label className="text-xs font-medium text-slate-600 mb-2 block">Paste Image URL</Label>
                    <input
                      type="url"
                      value={formData.image || ""}
                      onChange={(e) => setFormData({ ...formData, image: e.target.value })}
                      placeholder="https://example.com/image.jpg"
                      className="w-full p-3 border border-slate-300 rounded-lg text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-200 transition-all"
                    />
                    <p className="text-xs text-slate-500 mt-1">Accepted formats: JPG, PNG, GIF, WebP (max 5MB recommended)</p>
                  </div>
                </div>

                {/* Image Preview */}
                {(imagePreview || formData.image) && (
                  <div className="mt-4 p-3 bg-slate-50 rounded-lg">
                    <p className="text-xs font-medium text-slate-700 mb-2">📸 Image Preview:</p>
                    <img
                      src={imagePreview || formData.image || "/placeholder.svg"}
                      alt="Preview"
                      className="max-w-xs max-h-48 rounded border border-slate-300 shadow-sm"
                      onError={(e) => {
                        e.currentTarget.src = "/placeholder.svg?height=200&width=300"
                      }}
                    />
                    {pendingImageBlob && (
                      <p className="text-xs text-green-600 font-medium mt-2">✓ Image ready to upload</p>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 pt-4 sm:pt-6 border-t border-slate-200 mt-4 sm:mt-6">
              <Button onClick={handleSaveQuestion} className="flex-1 bg-blue-600 hover:bg-blue-700 text-white">
                Save Question
              </Button>
              <Button onClick={() => setShowForm(false)} variant="outline" className="flex-1">
                Cancel
              </Button>
            </div>
          </Card>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-orange-50 via-white to-teal-50">
      <div className="mx-auto max-w-7xl px-3 sm:px-4 py-4 sm:py-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 sm:mb-8">
          <div className="flex items-center gap-3 sm:gap-4">
            <Link href="/">
              <Button className="gap-2 bg-gradient-to-r from-secondary via-secondary/80 to-secondary hover:shadow-lg hover:shadow-secondary/50 text-white font-bold transition-all duration-300 hover:scale-105 rounded-xl px-4 sm:px-6 py-2 sm:py-3 text-xs sm:text-sm">
                <ArrowLeft className="h-4 w-4 transition-transform hover:translate-x-1" />
                <span className="hidden sm:inline">🏠 Back to Home</span>
                <span className="sm:hidden">🏠 Home</span>
              </Button>
            </Link>
            <div>
              <h1 className="text-xl sm:text-3xl font-bold text-slate-900">Admin Dashboard</h1>
              <p className="text-xs sm:text-sm text-slate-600">
                Logged in as: <span className="font-semibold">{currentUser}</span>
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              onClick={async () => {
                setExportingSql(true)
                try {
                  const res = await fetch("/api/admin/export-sql")
                  if (!res.ok) throw new Error("Export failed")
                  const blob = await res.blob()
                  const disposition = res.headers.get("Content-Disposition") || ""
                  const match = disposition.match(/filename="(.+?)"/) 
                  const fname = match ? match[1] : `backup_${Date.now()}.sql`
                  const url = URL.createObjectURL(blob)
                  const a = document.createElement("a")
                  a.href = url; a.download = fname; a.click()
                  URL.revokeObjectURL(url)
                } catch { alert("SQL export failed") }
                setExportingSql(false)
              }}
              disabled={exportingSql}
              className="kid-btn gap-1.5 sm:gap-2 bg-gradient-to-r from-blue-600 to-cyan-600 hover:shadow-lg hover:shadow-blue-400/40 text-white font-bold px-3 sm:px-4 py-2 text-xs sm:text-sm"
              title="Export Database Backup (SQL)"
            >
              <Database className="h-4 w-4" />
              <span className="hidden sm:inline">{exportingSql ? "Exporting..." : "💾 SQL Backup"}</span>
              <span className="sm:hidden">{exportingSql ? "..." : "💾 SQL"}</span>
            </Button>
            <Button
              onClick={async () => {
                setExportingExcel(true)
                try {
                  const res = await fetch("/api/admin/export-excel?type=all")
                  if (!res.ok) throw new Error("Export failed")
                  const blob = await res.blob()
                  const disposition = res.headers.get("Content-Disposition") || ""
                  const match = disposition.match(/filename="(.+?)"/) 
                  const fname = match ? match[1] : `student_data_${Date.now()}.xlsx`
                  const url = URL.createObjectURL(blob)
                  const a = document.createElement("a")
                  a.href = url; a.download = fname; a.click()
                  URL.revokeObjectURL(url)
                } catch { alert("Excel export failed") }
                setExportingExcel(false)
              }}
              disabled={exportingExcel}
              className="kid-btn gap-1.5 sm:gap-2 bg-gradient-to-r from-emerald-600 to-green-600 hover:shadow-lg hover:shadow-emerald-400/40 text-white font-bold px-3 sm:px-4 py-2 text-xs sm:text-sm"
              title="Export All Student Data (Excel)"
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span className="hidden sm:inline">{exportingExcel ? "Exporting..." : "📊 Excel Export"}</span>
              <span className="sm:hidden">{exportingExcel ? "..." : "📊 Excel"}</span>
            </Button>
            <Link href="/admin/reset-password">
              <Button className="kid-btn gap-1.5 sm:gap-2 bg-gradient-to-r from-primary via-purple-500 to-secondary hover:shadow-lg hover:shadow-primary/40 text-white font-bold px-3 sm:px-5 py-2 text-xs sm:text-sm">
                <span className="hidden sm:inline">👥 Users &amp; Access</span>
                <span className="sm:hidden">👥 Users</span>
              </Button>
            </Link>
            <Button
              onClick={handleLogout}
              variant="outline"
              className="gap-1.5 sm:gap-2 text-red-600 text-xs sm:text-sm"
            >
              <LogOut className="h-4 w-4" />
              Logout
            </Button>
          </div>
        </div>

        <AdminTabNav
          tabs={[
            { id: "game", label: "Game Questions", icon: "📝" },
            { id: "practice", label: "Practice Questions", icon: "📚" },
            { id: "stats_game", label: "Game Stats", icon: "🎮" },
            { id: "stats_practice", label: "Practice Stats", icon: "📊" },
            { id: "wrong_answers", label: "Wrong Answers", icon: "🔍" },
            { id: "test_paper", label: "Test Papers", icon: "📄" },
            { id: "live_quiz", label: "Live Quiz", icon: "⚡" },
          ]}
          activeTab={activeAdminTab}
          onTabChange={setActiveAdminTab}
        />

        {activeAdminTab === "practice" && (
          <AdminTabErrorBoundary tabName="Practice Question Management">
            <PracticeQuestionManagement
              onImport={() => setShowPracticeImport(true)}
            />
            <PracticeImportModal
              open={showPracticeImport}
              onClose={() => setShowPracticeImport(false)}
              onImportComplete={() => {
                setShowPracticeImport(false)
                // Force re-render of question management
                setActiveAdminTab("game")
                setTimeout(() => setActiveAdminTab("practice"), 50)
              }}
            />
          </AdminTabErrorBoundary>
        )}
        {activeAdminTab === "stats_game" && (
          <AdminTabErrorBoundary tabName="Game Analytics Dashboard">
            <div className="space-y-8">
              <GameAnalyticsDashboard />
            </div>
          </AdminTabErrorBoundary>
        )}
        {activeAdminTab === "stats_practice" && (
          <AdminTabErrorBoundary tabName="Practice Analytics Dashboard">
            <div className="space-y-8">
              <PracticeAnalyticsDashboard />
            </div>
          </AdminTabErrorBoundary>
        )}
        {activeAdminTab === "wrong_answers" && (
          <AdminTabErrorBoundary tabName="Wrong Answers Dashboard">
            <div className="space-y-8">
              <WrongAnswersDashboard />
            </div>
          </AdminTabErrorBoundary>
        )}
        {activeAdminTab === "test_paper" && (
          <AdminTabErrorBoundary tabName="Test Paper Generator">
            <TestPaperGenerator
              onLaunchLiveQuiz={(prefill) => {
                setLivePrefill(prefill)
                setActiveAdminTab("live_quiz")
              }}
            />
          </AdminTabErrorBoundary>
        )}
        {activeAdminTab === "live_quiz" && (
          <AdminTabErrorBoundary tabName="Live Quiz">
            <LiveQuizAdminTab prefill={livePrefill} onConsumePrefill={() => setLivePrefill(null)} />
          </AdminTabErrorBoundary>
        )}

        {activeAdminTab === "game" && (
        <>
        <ExcelImportSection onImport={handleExcelImport} isLoading={loading} />

        <Card className="p-6 mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <h2 className="text-2xl font-bold text-slate-900">Question Management</h2>
            <div className="flex flex-wrap gap-2">
              <Button
                onClick={() => {
                  setViewMode("all")
                  fetchAllQuestions() // Fetch all questions when switching view
                }}
                variant={viewMode === "all" ? "default" : "outline"}
                size="sm"
              >
                View All Questions
              </Button>
              <Button
                onClick={() => {
                  setViewMode("filtered")
                  fetchQuestions() // Fetch filtered questions when switching view
                }}
                variant={viewMode === "filtered" ? "default" : "outline"}
                size="sm"
              >
                View by Subject/Level
              </Button>
              <Button
                onClick={handleBulkDelete}
                variant="outline"
                size="sm"
                className="text-red-600 border-red-200"
                disabled={selectedIds.length === 0}
              >
                Delete Selected ({selectedIds.length})
              </Button>
              <Button
                onClick={() => {
                  setQuestionToEdit(null)
                  setEditModalOpen(true)
                }}
                className="bg-blue-600 hover:bg-blue-700 text-white shadow-md transition-all hover:scale-105"
                size="sm"
              >
                <Plus className="h-4 w-4 mr-1" />
                Add Question
              </Button>
            </div>
          </div>

          {viewMode === "all" && (
            <div className="space-y-4">
              {/* Statistics Bar */}
              <div className="flex flex-wrap gap-2 mb-2">
                <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-sm shadow-sm flex items-center gap-2">
                  <span className="font-bold text-blue-700">Total Questions:</span>
                  <span className="font-black text-blue-900">{totalQuestions}</span>
                </div>
                {subjects.map(s => 
                  levels.map(l => {
                    const match = breakdownCounts.find(b => b.subject.toLowerCase() === s.toLowerCase() && Number(b.level) === l);
                    const count = match ? match.count : 0;
                    if (count === 0) return null;
                    return (
                      <div key={`${s}-${l}`} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm flex items-center gap-2">
                        <span className="font-bold text-slate-700 capitalize">{s} Lvl {l}</span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 font-black text-slate-600">{count}</span>
                      </div>
                    )
                  })
                )}
              </div>

              {/* Search and Filters */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 p-3 sm:p-4 bg-slate-50 rounded-lg">
                <div className="md:col-span-4">
                  <Label className="text-sm font-medium mb-2">Search Questions</Label>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <Input
                      placeholder="Search by question text or Q. ID (#123)..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-10"
                    />
                  </div>
                </div>
                <div>
                  <Label className="text-sm font-medium mb-2">Subject</Label>
                  <Select 
                    value={filterSubject} 
                    onValueChange={(val) => {
                      setFilterSubject(val)
                      setCurrentPage(1)
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Subjects</SelectItem>
                      <SelectItem value="history">History</SelectItem>
                      <SelectItem value="geography">Geography</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-sm font-medium mb-2">Level</Label>
                  <Select
                    value={filterLevel.toString()}
                    onValueChange={(v) => {
                      setFilterLevel(v === "all" ? "all" : Number.parseInt(v))
                      setCurrentPage(1)
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Levels</SelectItem>
                      <SelectItem value="1">Level 1</SelectItem>
                      <SelectItem value="2">Level 2</SelectItem>
                      <SelectItem value="3">Level 3</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-sm font-medium mb-2">Type</Label>
                  <Select 
                    value={filterType} 
                    onValueChange={(val) => {
                      setFilterType(val)
                      setCurrentPage(1)
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Types</SelectItem>
                      <SelectItem value="mcq">MCQ</SelectItem>
                      <SelectItem value="matching">Matching</SelectItem>
                      <SelectItem value="fill">Fill in Blanks</SelectItem>
                      <SelectItem value="reorder">Reorder</SelectItem>
                      <SelectItem value="truefalse">True/False</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-end">
                  <Button
                    onClick={() => {
                      setSearchQuery("")
                      setDebouncedSearch("")
                      setFilterSubject("all")
                      setFilterLevel("all")
                      setFilterType("all")
                      setCurrentPage(1)
                    }}
                    variant="outline"
                    size="sm"
                    className="w-full"
                  >
                    Clear Filters
                  </Button>
                </div>
              </div>

              {/* Questions Table */}
              <div className="border rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-slate-50">
                        <TableHead className="w-[40px]">
                          <Input
                            type="checkbox"
                            className="h-4 w-4"
                            checked={filteredAllQuestionsForCheckbox.length > 0 && selectedIds.length === filteredAllQuestionsForCheckbox.length}
                            onChange={(e) => {
                              const displayed = filteredAllQuestionsForCheckbox.map((q) => q.id)
                              if (e.target.checked) setSelectedIds(displayed)
                              else clearSelection()
                            }}
                          />
                        </TableHead>
                        <TableHead className="w-[60px]">ID</TableHead>
                        <TableHead className="w-[100px]">Type</TableHead>
                        <TableHead className="w-[120px]">Subject</TableHead>
                        <TableHead className="w-[80px]">Level</TableHead>
                        <TableHead className="min-w-[300px]">Question</TableHead>
                        <TableHead className="w-[100px]">Image</TableHead>
                        <TableHead className="w-[100px]">Timer</TableHead>
                        <TableHead className="w-[120px]">Created By</TableHead>
                        <TableHead className="w-[150px]">Created At</TableHead>
                        <TableHead className="w-[140px] text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {loading ? (
                        <TableRow>
                          <TableCell colSpan={11} className="text-center py-8 text-slate-500">
                            Loading questions...
                          </TableCell>
                        </TableRow>
                      ) : filteredAllQuestionsForCheckbox.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={11} className="text-center py-8 text-slate-500">
                            No questions found. Try adjusting your filters or create a new question.
                          </TableCell>
                        </TableRow>
                      ) : (
                        filteredAllQuestionsForCheckbox.map((question) => (
                          <TableRow key={question.id} className="hover:bg-slate-50">
                            <TableCell className="w-12">
                              <Input type="checkbox" className="h-4 w-4" checked={selectedIds.includes(question.id)} onChange={() => toggleSelectId(question.id)} />
                            </TableCell>
                            <TableCell className="font-mono text-xs">{question.id}</TableCell>
                            <TableCell>
                              <span className="px-2 py-1 bg-blue-100 text-blue-700 rounded text-xs font-semibold">
                                {question.type === "mcq"
                                  ? "MCQ"
                                  : question.type === "matching"
                                    ? "Match"
                                    : question.type === "fill"
                                      ? "Fill"
                                      : question.type === "reorder"
                                        ? "Reorder"
                                        : "T/F"}
                              </span>
                            </TableCell>
                            <TableCell>
                              <span className="px-2 py-1 bg-slate-100 text-slate-700 rounded text-xs font-semibold capitalize">
                                {question.subject}
                              </span>
                            </TableCell>
                            <TableCell>
                              <span className="px-2 py-1 bg-slate-100 text-slate-700 rounded text-xs font-semibold">
                                L{question.level}
                              </span>
                            </TableCell>
                            <TableCell className="max-w-[300px]">
                              <p className="truncate text-sm">{question.question}</p>
                            </TableCell>
                            <TableCell>
                              {question.image ? (
                                <img
                                  src={question.image || "/placeholder.svg"}
                                  alt="Question Image"
                                  className="w-16 h-16 object-cover rounded"
                                  onError={(e) => {
                                    e.currentTarget.src = "/placeholder.svg?height=64&width=64"
                                  }}
                                />
                              ) : (
                                <span className="text-slate-400 text-xs">No image</span>
                              )}
                            </TableCell>
                            <TableCell>
                              {question.timer && (
                                <span className="px-2 py-1 bg-green-100 text-green-700 rounded text-xs font-semibold">
                                  {question.timer}s
                                </span>
                              )}
                            </TableCell>
                            <TableCell className="text-sm">{question.createdBy || "MES"}</TableCell>
                            <TableCell className="text-xs text-slate-600">
                              {question.createdAt ? new Date(question.createdAt).toLocaleString() : "N/A"}
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex gap-1 justify-end">
                                <Button
                                  onClick={() => handleEditQuestion(question)}
                                  size="sm"
                                  variant="ghost"
                                  className="h-8 w-8 p-0"
                                >
                                  <Edit2 className="h-4 w-4" />
                                </Button>
                                <Button
                                  onClick={() => handleDeleteQuestion(question.id)}
                                  size="sm"
                                  variant="ghost"
                                  className="h-8 w-8 p-0 text-red-600 hover:text-red-700 hover:bg-red-50"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                      {filteredAllQuestionsForCheckbox.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={9} className="h-32 text-center">
                            <div className="flex flex-col items-center justify-center gap-3">
                              <p className="text-slate-500 font-medium">No questions found matching your search.</p>
                              <Button 
                                onClick={() => {
                                  setQuestionToEdit(null)
                                  setEditModalOpen(true)
                                }}
                                className="bg-blue-600 hover:bg-blue-700 text-white shadow"
                              >
                                <Plus className="h-4 w-4 mr-2" />
                                Add Your First Question
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>

              {/* Pagination Toolbar */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 bg-white border border-slate-200 rounded-xl shadow-xs mt-3">
                <div className="flex items-center gap-4 text-xs sm:text-sm text-slate-600">
                  <span>
                    Showing <strong className="text-slate-900">{totalQuestions > 0 ? (currentPage - 1) * pageSize + 1 : 0}</strong> to{" "}
                    <strong className="text-slate-900">{Math.min(currentPage * pageSize, totalQuestions)}</strong> of{" "}
                    <strong className="text-slate-900">{totalQuestions}</strong> questions
                  </span>
                  <div className="flex items-center gap-1.5 border-l border-slate-200 pl-4">
                    <span className="text-xs text-slate-500">Per page:</span>
                    <select
                      value={pageSize}
                      onChange={(e) => {
                        setPageSize(Number(e.target.value))
                        setCurrentPage(1)
                      }}
                      className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-700 shadow-xs focus:border-blue-500 focus:outline-none"
                    >
                      <option value="10">10</option>
                      <option value="20">20</option>
                      <option value="50">50</option>
                      <option value="100">100</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage(1)}
                    disabled={currentPage === 1 || loading}
                    className="h-8 px-2 text-xs"
                    title="First Page"
                  >
                    «
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1 || loading}
                    className="h-8 px-2.5 text-xs font-medium"
                  >
                    Previous
                  </Button>

                  {/* Page Number Buttons */}
                  <div className="flex items-center gap-1 mx-1">
                    {getPageNumbers(currentPage, totalPages).map((p, idx) => {
                      if (p === -1) {
                        return <span key={`ellipsis-${idx}`} className="px-1 text-slate-400 text-xs font-bold">...</span>
                      }
                      return (
                        <Button
                          key={p}
                          size="sm"
                          variant={currentPage === p ? "default" : "outline"}
                          onClick={() => setCurrentPage(p)}
                          disabled={loading}
                          className={`h-8 w-8 p-0 text-xs font-bold transition-all ${
                            currentPage === p 
                              ? "bg-blue-600 text-white hover:bg-blue-700 shadow-xs" 
                              : "text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          {p}
                        </Button>
                      )
                    })}
                  </div>

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages || loading}
                    className="h-8 px-2.5 text-xs font-medium"
                  >
                    Next
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage(totalPages)}
                    disabled={currentPage === totalPages || loading}
                    className="h-8 px-2 text-xs"
                    title="Last Page"
                  >
                    »
                  </Button>
                </div>
              </div>
            </div>
          )}

          {viewMode === "filtered" && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-6">
                <div>
                  <Label className="block text-sm font-semibold text-slate-700 mb-2">Subject</Label>
                  <Select
                    value={selectedSubject}
                    onValueChange={(val) => {
                      setSelectedSubject(val)
                      fetchQuestions() // Fetch questions when subject changes
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {subjects.map((s) => (
                        <SelectItem key={s} value={s}>
                          {s.charAt(0).toUpperCase() + s.slice(1)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="block text-sm font-semibold text-slate-700 mb-2">Level</Label>
                  <Select
                    value={selectedLevel.toString()}
                    onValueChange={(val) => {
                      setSelectedLevel(Number.parseInt(val))
                      fetchQuestions() // Fetch questions when level changes
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {levels.map((l) => (
                        <SelectItem key={l} value={l.toString()}>
                          Level {l}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-end">
                  <Button
                    onClick={() => {
                      setQuestionToEdit(null)
                      setEditModalOpen(true)
                    }}
                    className="w-full gap-2 bg-blue-600 hover:bg-blue-700 text-white"
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    Add New Question
                  </Button>
                </div>
              </div>

              {/* Button group for adding specific question types */}
              <div className="space-y-2">
                {questionTypes.map((type) => (
                  <Button
                    key={type}
                    onClick={() => {
                      setQuestionToEdit(null)
                      setEditModalOpen(true)
                    }}
                    variant="outline"
                    className="w-full justify-start"
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    Add {type.toUpperCase()} Question
                  </Button>
                ))}
              </div>

              <div className="space-y-3">
                {filteredQuestions.length > 0 ? (
                  filteredQuestions.map((question) => (
                    <Card key={question.id} className="p-4 border-0 shadow-sm hover:shadow-md transition-shadow">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4">
                        <div className="flex items-start gap-3">
                          <Input type="checkbox" className="h-4 w-4 mt-2" checked={selectedIds.includes(question.id)} onChange={() => toggleSelectId(question.id)} />
                          <div className="flex-1">
                            <div className="flex gap-2 mb-2 flex-wrap items-center">
                              <span className="px-2.5 py-1 bg-blue-100 text-blue-700 rounded text-xs font-semibold">
                                {question.type === "mcq"
                                  ? "MCQ"
                                  : question.type === "matching"
                                    ? "Matching"
                                    : question.type === "fill"
                                      ? "Fill"
                                      : question.type === "reorder"
                                        ? "Reorder"
                                        : "T/F"}
                              </span>
                              <span className="px-2.5 py-1 bg-slate-100 text-slate-700 rounded text-xs font-semibold capitalize">
                                {question.subject}
                              </span>
                              <span className="px-2.5 py-1 bg-slate-100 text-slate-700 rounded text-xs font-semibold">
                                Level {question.level}
                              </span>
                              {question.timer && (
                                <span className="px-2.5 py-1 bg-green-100 text-green-700 rounded text-xs font-semibold">
                                  Timer: {question.timer}s
                                </span>
                              )}
                            </div>
                            <p className="text-slate-900 font-medium">{question.question}</p>
                            {question.image && <p className="text-xs text-slate-500 mt-2">📷 Image attached</p>}
                            <div className="flex gap-4 text-xs text-slate-500 mt-3 flex-wrap">
                              <span>
                                Created: <span className="text-slate-700 font-medium">{question.createdAt ? new Date(question.createdAt).toLocaleString() : "N/A"}</span>
                              </span>
                              {question.createdBy && (
                                <span>
                                  By: <span className="text-slate-700 font-medium">{question.createdBy}</span>
                                </span>
                              )}
                              {question.updatedAt && question.updatedAt !== question.createdAt && (
                                <span>
                                  Updated: <span className="text-slate-700 font-medium">{new Date(question.updatedAt).toLocaleString()}</span>
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="flex gap-2 self-end sm:self-auto">
                          <Button onClick={() => handleEditQuestion(question)} size="sm" variant="outline" className="gap-2">
                            <Edit2 className="h-4 w-4" />
                            Edit
                          </Button>
                          <Button onClick={() => handleDeleteQuestion(question.id)} size="sm" variant="outline" className="text-red-600 border-red-200 hover:bg-red-50">
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </Card>
                  ))
                ) : (
                  <p className="text-center text-slate-500 py-4">No questions found for the selected subject and level.</p>
                )}
              </div>
            </div>
          )}
        </Card>
        </>
        )}
      </div>
      <QuestionEditModal
        question={questionToEdit}
        isOpen={editModalOpen}
        onClose={() => {
          setEditModalOpen(false)
          setQuestionToEdit(null)
        }}
        onSave={handleSaveEditedQuestion}
      />
    </div>
  )
}
