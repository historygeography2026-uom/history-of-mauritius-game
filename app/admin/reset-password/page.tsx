"use client"

import type React from "react"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ArrowLeft, Plus, Trash2, RefreshCw, UserPlus, Search, X, ArrowUp, ArrowDown, ChevronsUpDown, Download, ChevronLeft, ChevronRight } from "lucide-react"
import Link from "next/link"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { GRADE_OPTIONS, VALID_GRADES, formatGradeLabel, parseGrade } from "@/lib/grades"

interface AdminUser {
  id: number
  name: string | null
  email: string
  is_admin?: boolean
  has_password: boolean
  providers: string[]
  grade: string | null
  is_active: boolean
  active_until: string | null
  created_at: string
  updated_at: string
  last_seen: string | null
}

function getTodayMauritiusClient(): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Indian/Mauritius",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date())
  } catch {
    return new Date().toISOString().slice(0, 10)
  }
}

function addMonthsIso(isoDate: string, months: number): string {
  const [y, m, d] = isoDate.split("-").map(Number)
  const totalMonths = m - 1 + months
  const targetYear = y + Math.floor(totalMonths / 12)
  const targetMonth = ((totalMonths % 12) + 12) % 12
  const maxDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate()
  const clampedDay = Math.min(d, maxDay)
  return `${targetYear}-${String(targetMonth + 1).padStart(2, "0")}-${String(clampedDay).padStart(2, "0")}`
}

function getAccessPresets(todayMu: string) {
  const currentYear = Number(todayMu.slice(0, 4))
  return {
    endOfYear: `${currentYear}-12-31`,
    nextYear: `${currentYear + 1}-12-31`,
    plus1m: addMonthsIso(todayMu, 1),
    plus3m: addMonthsIso(todayMu, 3),
    plus6m: addMonthsIso(todayMu, 6),
    currentYear,
  }
}

const PROVIDER_LABELS: Record<string, { label: string; color: string }> = {
  google: { label: "Google", color: "bg-red-100 text-red-700 border-red-200" },
  github: { label: "GitHub", color: "bg-slate-100 text-slate-700 border-slate-300" },
  credentials: { label: "Email/Password", color: "bg-blue-100 text-blue-700 border-blue-200" },
}

function ProviderBadges({ providers, hasPassword }: { providers: string[]; hasPassword: boolean }) {
  const all = [
    ...providers.filter((p) => p !== "credentials"),
    ...(hasPassword ? ["credentials"] : []),
  ]
  if (all.length === 0) return <span className="text-xs text-slate-400 italic">unknown</span>
  return (
    <div className="flex flex-wrap gap-1">
      {all.map((p) => {
        const meta = PROVIDER_LABELS[p] ?? { label: p, color: "bg-gray-100 text-gray-600 border-gray-200" }
        return (
          <span key={p} className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${meta.color}`}>
            {meta.label}
          </span>
        )
      })}
    </div>
  )
}

function ResetPasswordForm({
  userId,
  value,
  isSaving,
  compact,
  onChange,
  onSubmit,
}: {
  userId: number
  value: string
  isSaving: boolean
  compact?: boolean
  onChange: (nextValue: string) => void
  onSubmit: () => void
}) {
  // Keep readOnly until interaction so password managers do not autofill the admin's own password into student rows
  const [unlocked, setUnlocked] = useState(false)
  const unlock = (el: HTMLInputElement) => {
    el.readOnly = false
    if (!unlocked) setUnlocked(true)
  }

  return (
    <form
      autoComplete="off"
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit()
      }}
      className={compact ? "flex gap-2 pt-2 border-t border-slate-100" : "flex flex-col gap-2 md:flex-row"}
    >
      <Input
        type="password"
        name={`replace-password-${userId}`}
        aria-label="New password"
        placeholder="New password"
        autoComplete="new-password"
        readOnly={!unlocked}
        data-1p-ignore="true"
        data-lpignore="true"
        value={value}
        onPointerDown={(e) => unlock(e.currentTarget)}
        onFocus={(e) => unlock(e.currentTarget)}
        onChange={(e) => onChange(e.target.value)}
        className={compact ? "flex-1" : undefined}
      />
      <Button
        type="submit"
        size={compact ? "sm" : undefined}
        className={
          compact
            ? "kid-btn shrink-0 bg-gradient-to-r from-primary to-blue-600 text-white"
            : "kid-btn whitespace-nowrap bg-gradient-to-r from-primary to-blue-600 text-white"
        }
        disabled={isSaving}
      >
        {isSaving ? (compact ? "…" : "Saving...") : "Reset"}
      </Button>
    </form>
  )
}

export default function ResetPasswordPage() {
  const router = useRouter()
  const [users, setUsers] = useState<AdminUser[]>([])
  const [passwordDrafts, setPasswordDrafts] = useState<Record<number, string>>({})
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isLoadingUsers, setIsLoadingUsers] = useState(true)
  const [updatingUserId, setUpdatingUserId] = useState<number | null>(null)
  const [deletingUserId, setDeletingUserId] = useState<number | null>(null)

  // Add user form state
  const todayMu = getTodayMauritiusClient()
  const presets = getAccessPresets(todayMu)
  const [showAddForm, setShowAddForm] = useState(false)
  const [newName, setNewName] = useState("")
  const [newEmail, setNewEmail] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [isCreating, setIsCreating] = useState(false)
  const [newGrade, setNewGrade] = useState("")
  const [newActiveUntil, setNewActiveUntil] = useState<string>(presets.endOfYear)
  const [searchQuery, setSearchQuery] = useState("")
  const [searchUnlocked, setSearchUnlocked] = useState(false)
  const [gradeFilter, setGradeFilter] = useState<string>("all")
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "disabled" | "expired">("all")
  const [savingUserId, setSavingUserId] = useState<number | null>(null)

  const ITEMS_PER_PAGE = 20
  const [currentPage, setCurrentPage] = useState(1)

  type SortColumn = "name" | "email" | "providers" | "grade" | "active_until" | "created_at" | "last_seen" | null
  const [sortColumn, setSortColumn] = useState<SortColumn>("created_at")
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("desc")

  useEffect(() => {
    setCurrentPage(1)
  }, [searchQuery, sortColumn, sortDirection, gradeFilter, statusFilter])

  const patchUser = async (user: AdminUser, body: Record<string, unknown>, fallbackMsg: string) => {
    setSavingUserId(user.id)
    setError(null)
    setMessage(null)
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id, ...body }),
      })
      if (res.status === 401 || res.status === 403) return handleSessionError()
      const data = await res.json().catch(() => null)
      if (!res.ok) throw new Error(data?.error || "Update failed")
      setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, ...(data?.user || {}) } : u)))
      setMessage(data?.message ? `${data.message} (${user.email})` : fallbackMsg)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Update failed")
    } finally {
      setSavingUserId(null)
    }
  }

  const isUserExpired = (user: AdminUser) => !user.is_admin && Boolean(user.active_until && user.active_until < todayMu)
  const isUserEffectivelyActive = (user: AdminUser) => Boolean(user.is_admin) || (user.is_active && !isUserExpired(user))

  const handleToggleActive = (user: AdminUser) => {
    const currentlyActive = isUserEffectivelyActive(user)
    const next = !currentlyActive
    const confirmText = user.is_admin
      ? `Disable student access for "${user.email}"? (Admin login will still remain active.)`
      : `Disable "${user.email}" immediately? They will lose access right away until re-enabled.`
    if (!next && !confirm(confirmText)) return
    patchUser(
      user,
      { is_active: next },
      next ? `Account enabled for ${user.email}` : `Account disabled for ${user.email}`
    )
  }

  const handleActiveUntilChange = (user: AdminUser, isoDateOrEmpty: string) => {
    const value = isoDateOrEmpty.trim() === "" ? null : isoDateOrEmpty.trim()
    patchUser(
      user,
      { active_until: value },
      value ? `Access Until set to ${value} for ${user.email}` : `Access expiry cleared for ${user.email}`
    )
  }

  const getPresetValue = (iso: string | null) => {
    if (!iso) return "none"
    if (iso === presets.endOfYear) return "endOfYear"
    if (iso === presets.nextYear) return "nextYear"
    if (iso === presets.plus1m) return "plus1m"
    if (iso === presets.plus3m) return "plus3m"
    if (iso === presets.plus6m) return "plus6m"
    return "custom"
  }

  const resolvePresetDate = (presetKey: string, currentIso: string | null): string => {
    switch (presetKey) {
      case "endOfYear":
        return presets.endOfYear
      case "nextYear":
        return presets.nextYear
      case "plus1m":
        return presets.plus1m
      case "plus3m":
        return presets.plus3m
      case "plus6m":
        return presets.plus6m
      case "none":
        return ""
      default:
        return currentIso || presets.endOfYear
    }
  }

  const handleGradeChange = (user: AdminUser, value: string) => {
    patchUser(user, { grade: value === "" ? null : value }, `Grade / role updated for ${user.email}`)
  }

  const GradeSelect = ({ user }: { user: AdminUser }) => (
    <select
      value={parseGrade(user.grade) ?? ""}
      disabled={savingUserId === user.id}
      onChange={(e) => handleGradeChange(user, e.target.value)}
      className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
      aria-label={`Grade or role for ${user.email}`}
    >
      <option value="">—</option>
      {GRADE_OPTIONS.map((opt) => (
        <option key={opt.value} value={opt.value}>{opt.label}</option>
      ))}
    </select>
  )

  const AccessUntilControl = ({ user }: { user: AdminUser }) => {
    if (user.is_admin) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 whitespace-nowrap">
          ∞ Never expires
        </span>
      )
    }
    const expired = isUserExpired(user)
    const presetVal = getPresetValue(user.active_until)
    return (
      <div className="flex flex-col gap-1 min-w-[148px]">
        <select
          value={presetVal}
          disabled={savingUserId === user.id}
          onChange={(e) => {
            const key = e.target.value
            if (key === "custom") return
            handleActiveUntilChange(user, resolvePresetDate(key, user.active_until))
          }}
          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium"
          aria-label={`Access duration preset for ${user.email}`}
        >
          <option value="endOfYear">31 Dec {presets.currentYear} (Default)</option>
          <option value="nextYear">31 Dec {presets.currentYear + 1}</option>
          <option value="plus1m">+1 Month</option>
          <option value="plus3m">+3 Months</option>
          <option value="plus6m">+6 Months</option>
          <option value="none">No expiry</option>
          {presetVal === "custom" && <option value="custom">Custom date</option>}
        </select>
        <input
          type="date"
          value={user.active_until ?? ""}
          disabled={savingUserId === user.id}
          onChange={(e) => handleActiveUntilChange(user, e.target.value)}
          className={`rounded-md border px-2 py-1 text-xs ${
            expired
              ? "border-amber-300 bg-amber-50 text-amber-800 font-semibold"
              : "border-slate-200 bg-white text-slate-700"
          }`}
          aria-label={`Access Until date for ${user.email}`}
        />
      </div>
    )
  }

  const StatusToggle = ({ user }: { user: AdminUser }) => {
    if (user.is_admin) {
      return (
        <span
          title="Protected admin account — cannot be disabled"
          className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700 whitespace-nowrap"
        >
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          Protected
        </span>
      )
    }
    const expired = user.is_active && isUserExpired(user)
    const effectiveActive = isUserEffectivelyActive(user)
    const style = effectiveActive
      ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
      : expired
        ? "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
        : "border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
    const dot = effectiveActive ? "bg-emerald-500" : expired ? "bg-amber-500" : "bg-red-500"
    const label = effectiveActive ? "Active" : expired ? "Expired" : "Disabled"
    const title = effectiveActive
      ? "Click to disable this account instantaneously"
      : expired
        ? `Access ended on ${user.active_until}. Click to re-enable (extends until 31 Dec ${presets.currentYear})`
        : "Click to re-enable this account instantaneously"

    return (
      <button
        type="button"
        onClick={() => handleToggleActive(user)}
        disabled={savingUserId === user.id}
        title={title}
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold transition-colors disabled:opacity-50 whitespace-nowrap ${style}`}
      >
        <span className={`h-2 w-2 rounded-full ${dot}`} />
        {label}
      </button>
    )
  }

  const handleSort = (col: SortColumn) => {
    if (sortColumn === col) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc")
    } else {
      setSortColumn(col)
      setSortDirection("asc")
    }
  }

  const renderSortIcon = (col: SortColumn) => {
    if (sortColumn !== col) return <ChevronsUpDown className="ml-1 h-3 w-3 inline-block opacity-30" />
    return sortDirection === "asc" ? <ArrowUp className="ml-1 h-3 w-3 inline-block" /> : <ArrowDown className="ml-1 h-3 w-3 inline-block" />
  }

  const handleSessionError = () => {
    setError("Admin session expired. Please go back to the admin dashboard and log in again.")
  }

  const fetchUsers = async () => {
    try {
      setIsLoadingUsers(true)
      setError(null)

      const response = await fetch("/api/admin/users", { cache: "no-store" })

      if (response.status === 401 || response.status === 403) {
        handleSessionError()
        return
      }

      if (!response.ok) {
        const data = await response.json().catch(() => null)
        throw new Error(data?.error || "Failed to load users")
      }

      const data = (await response.json()) as AdminUser[]
      setUsers(data)
    } catch (fetchError: unknown) {
      setError(fetchError instanceof Error ? fetchError.message : "Failed to load users")
    } finally {
      setIsLoadingUsers(false)
    }
  }

  // Verify admin session on mount, then load users
  useEffect(() => {
    const checkSession = async () => {
      try {
        const res = await fetch("/api/admin/login", { cache: "no-store" })
        if (!res.ok) {
          router.replace("/admin")
          return
        }
        await fetchUsers()
      } catch {
        router.replace("/admin")
      }
    }
    checkSession()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const formatDateTime = (value: string) => {
    const date = new Date(value)
    return date.toLocaleString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })
  }

  const formatLastSeen = (value: string | null) => {
    if (!value) return "No activity yet"
    return formatDateTime(value)
  }

  const handleResetPassword = async (user: AdminUser) => {
    const pwd = (passwordDrafts[user.id] || "").trim()

    if (pwd.length < 8) {
      setError(`Password for ${user.email} must be at least 8 characters.`)
      setMessage(null)
      return
    }

    setUpdatingUserId(user.id)
    setError(null)
    setMessage(null)

    try {
      const response = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id, newPassword: pwd }),
      })

      if (response.status === 401 || response.status === 403) {
        handleSessionError()
        return
      }

      if (!response.ok) {
        const data = await response.json().catch(() => null)
        throw new Error(data?.error || "Password reset failed")
      }

      setMessage(`Password replaced successfully for ${user.email}`)
      setPasswordDrafts((current) => ({ ...current, [user.id]: "" }))
      await fetchUsers()
    } catch (resetError: unknown) {
      setError(resetError instanceof Error ? resetError.message : "An error occurred")
    } finally {
      setUpdatingUserId(null)
    }
  }

  const handleDeleteUser = async (user: AdminUser) => {
    if (!confirm(`Delete account for "${user.email}"? This cannot be undone.`)) return

    setDeletingUserId(user.id)
    setError(null)
    setMessage(null)

    try {
      const response = await fetch("/api/admin/users", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id }),
      })

      if (response.status === 401 || response.status === 403) {
        handleSessionError()
        return
      }

      if (!response.ok) {
        const data = await response.json().catch(() => null)
        throw new Error(data?.error || "Delete failed")
      }

      setMessage(`Account deleted for ${user.email}`)
      await fetchUsers()
    } catch (deleteError: unknown) {
      setError(deleteError instanceof Error ? deleteError.message : "An error occurred")
    } finally {
      setDeletingUserId(null)
    }
  }

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setMessage(null)

    if (!newEmail.trim() || !newEmail.includes("@")) {
      setError("A valid email address is required.")
      return
    }
    if (newPassword.length < 8) {
      setError("Password must be at least 8 characters.")
      return
    }

    setIsCreating(true)

    try {
      const response = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim() || null,
          email: newEmail.trim(),
          password: newPassword,
          grade: newGrade || null,
          active_until: newActiveUntil.trim() || null,
        }),
      })

      if (response.status === 401 || response.status === 403) {
        handleSessionError()
        return
      }

      if (!response.ok) {
        const data = await response.json().catch(() => null)
        throw new Error(data?.error || "Failed to create user")
      }

      setMessage(`User "${newEmail.trim()}" created successfully.`)
      setNewName("")
      setNewEmail("")
      setNewPassword("")
      setNewGrade("")
      setNewActiveUntil(presets.endOfYear)
      setShowAddForm(false)
      await fetchUsers()
    } catch (createError: unknown) {
      setError(createError instanceof Error ? createError.message : "An error occurred")
    } finally {
      setIsCreating(false)
    }
  }

  // Compute filtered & paginated users
  const q = searchQuery.trim().toLowerCase()
  let filtered = users.filter((u) => {
    if (q && !u.email.toLowerCase().includes(q) && !(u.name ?? "").toLowerCase().includes(q)) return false
    const g = parseGrade(u.grade)
    if (gradeFilter === "none" && g !== null) return false
    if (gradeFilter !== "all" && gradeFilter !== "none" && (g ?? String(u.grade)) !== gradeFilter) return false
    if (statusFilter === "active" && !isUserEffectivelyActive(u)) return false
    if (statusFilter === "disabled" && u.is_active) return false
    if (statusFilter === "expired" && !(u.is_active && isUserExpired(u))) return false
    return true
  })

  if (sortColumn) {
    filtered.sort((a, b) => {
      let valA: any = a[sortColumn]
      let valB: any = b[sortColumn]

      if (sortColumn === "providers") {
        valA = a.providers.join(",")
        valB = b.providers.join(",")
      } else if (sortColumn === "grade") {
        const gA = parseGrade(a.grade)
        const gB = parseGrade(b.grade)
        valA = gA ? VALID_GRADES.indexOf(gA) + 1 : 0
        valB = gB ? VALID_GRADES.indexOf(gB) + 1 : 0
      } else if (sortColumn === "active_until") {
        valA = a.active_until || "9999-12-31"
        valB = b.active_until || "9999-12-31"
      } else if (sortColumn === "name") {
        valA = (a.name || "").toLowerCase()
        valB = (b.name || "").toLowerCase()
      } else if (sortColumn === "email") {
        valA = a.email.toLowerCase()
        valB = b.email.toLowerCase()
      } else if (sortColumn === "created_at" || sortColumn === "last_seen") {
        valA = valA ? new Date(valA).getTime() : 0
        valB = valB ? new Date(valB).getTime() : 0
      }

      if (valA < valB) return sortDirection === "asc" ? -1 : 1
      if (valA > valB) return sortDirection === "asc" ? 1 : -1
      return 0
    })
  }

  const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE))
  const paginatedUsers = filtered.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE)

  const handleExportCSV = () => {
    const headers = ["Name", "Email", "Grade", "Status", "Access Until", "Created At", "Last Seen"]
    const rows = filtered.map(u => [
      `"${(u.name || "").replace(/"/g, '""')}"`,
      `"${(u.email || "").replace(/"/g, '""')}"`,
      formatGradeLabel(u.grade),
      isUserEffectivelyActive(u) ? "Active" : u.is_active && isUserExpired(u) ? "Expired" : "Disabled",
      u.active_until || "No expiry",
      `"${formatDateTime(u.created_at)}"`,
      `"${formatLastSeen(u.last_seen)}"`
    ])
    const csvContent = [headers.join(","), ...rows.map(r => r.join(","))].join("\n")
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', `users_export_${new Date().toISOString().split('T')[0]}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  return (
    <div className="min-h-screen bg-transparent p-4 md:p-8 relative z-10">
      <div className="mx-auto w-full max-w-6xl">
        <Link href="/admin">
          <Button className="kid-btn mb-4 bg-gradient-to-r from-secondary via-secondary/80 to-secondary hover:shadow-lg hover:shadow-secondary/50 text-white font-bold transition-all duration-300 hover:scale-105 px-6 py-3">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Admin
          </Button>
        </Link>

        <Card className="kid-card border-primary/30 bg-white/90 backdrop-blur-sm">
          <CardHeader className="text-center md:text-left">
            <div className="text-5xl mb-2 animate-bounce-gentle">🛡️</div>
            <CardTitle className="kid-heading text-2xl">User Management 🔧</CardTitle>
            <CardDescription>Create accounts, set grades, enable or disable access, reset passwords, and delete accounts.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col gap-4">
              {/* Info banner */}
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                Passwords are stored securely as hashes and cannot be revealed. Use the Replace Password column to set a new one.
              </div>

              {/* Feedback */}
              {error && (
                <div className="rounded-xl bg-red-50 border-2 border-red-200 px-4 py-2 text-sm text-red-600 flex items-center gap-2">
                  <span>⚠️</span>{error}
                </div>
              )}
              {message && (
                <div className="rounded-xl bg-green-50 border-2 border-green-200 px-4 py-2 text-sm text-green-600 flex items-center gap-2">
                  <span>✅</span>{message}
                </div>
              )}

              {/* Toolbar */}
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    onClick={() => setShowAddForm((v) => !v)}
                    className="kid-btn bg-gradient-to-r from-green-500 to-green-600 text-white gap-2 text-xs sm:text-sm"
                  >
                    <UserPlus className="h-4 w-4" />
                    {showAddForm ? "Cancel" : "Add User"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={fetchUsers}
                    disabled={isLoadingUsers}
                    className="gap-2 text-xs sm:text-sm"
                  >
                    <RefreshCw className={`h-4 w-4 ${isLoadingUsers ? "animate-spin" : ""}`} />
                    Refresh
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleExportCSV}
                    className="gap-2 border-primary text-primary hover:bg-primary/10 text-xs sm:text-sm"
                  >
                    <Download className="h-4 w-4" />
                    Export CSV
                  </Button>
                  <select
                    value={gradeFilter}
                    onChange={(e) => setGradeFilter(e.target.value)}
                    className="rounded-lg border-2 border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold"
                    aria-label="Filter by grade or role"
                  >
                    <option value="all">All grades / roles</option>
                    {GRADE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                    <option value="none">Not set</option>
                  </select>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                    className="rounded-lg border-2 border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold"
                    aria-label="Filter by status"
                  >
                    <option value="all">All statuses</option>
                    <option value="active">Active</option>
                    <option value="disabled">Disabled</option>
                    <option value="expired">Expired</option>
                  </select>
                </div>
                <form
                  role="search"
                  autoComplete="off"
                  onSubmit={(e) => e.preventDefault()}
                  className="relative w-full sm:w-72"
                >
                  <label htmlFor="admin-user-search" className="sr-only">
                    Search users by name or email
                  </label>
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
                  <input
                    id="admin-user-search"
                    name="admin_user_search"
                    type="search"
                    placeholder="Search by name or email…"
                    value={searchQuery}
                    readOnly={!searchUnlocked}
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    enterKeyHint="search"
                    data-1p-ignore="true"
                    data-lpignore="true"
                    onPointerDown={(e) => {
                      e.currentTarget.readOnly = false
                      if (!searchUnlocked) setSearchUnlocked(true)
                    }}
                    onFocus={(e) => {
                      e.currentTarget.readOnly = false
                      if (!searchUnlocked) setSearchUnlocked(true)
                    }}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-9 py-2 text-sm border-2 border-slate-200 rounded-lg focus:outline-none focus:border-primary/50 bg-white [&::-webkit-search-cancel-button]:appearance-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </form>
              </div>

              {/* Add User Form */}
              {showAddForm && (
                <form
                  onSubmit={handleCreateUser}
                  autoComplete="off"
                  className="rounded-xl border border-green-200 bg-green-50 p-4 flex flex-col gap-3"
                >
                  <h3 className="font-semibold text-green-800 flex items-center gap-2">
                    <Plus className="h-4 w-4" /> New Player Account
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                    <div className="flex flex-col gap-1">
                      <Label htmlFor="new-grade" className="text-xs text-slate-700">
                        Grade / Role
                      </Label>
                      <select
                        id="new-grade"
                        value={newGrade}
                        onChange={(e) => setNewGrade(e.target.value)}
                        className="h-9 rounded-md border border-input bg-white px-2 text-sm"
                      >
                        <option value="">—</option>
                        {GRADE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                    </div>
                    <div className="flex flex-col gap-1">
                      <Label htmlFor="new-name" className="text-xs text-slate-700">
                        Display Name (optional)
                      </Label>
                      <Input
                        id="new-name"
                        name="new-player-name"
                        type="text"
                        autoComplete="off"
                        placeholder="e.g. Jean-Marie"
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <Label htmlFor="new-email" className="text-xs text-slate-700">
                        Email <span className="text-red-500">*</span>
                      </Label>
                      <Input
                        id="new-email"
                        name="new-player-email"
                        type="email"
                        autoComplete="off"
                        placeholder="player@example.com"
                        value={newEmail}
                        onChange={(e) => setNewEmail(e.target.value)}
                        required
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <Label htmlFor="new-password" className="text-xs text-slate-700">
                        Password <span className="text-red-500">*</span> (min 8 chars)
                      </Label>
                      <Input
                        id="new-password"
                        name="new-player-password"
                        type="password"
                        autoComplete="new-password"
                        placeholder="Min. 8 characters"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        required
                        minLength={8}
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <Label htmlFor="new-active-until" className="text-xs text-slate-700">
                        Access Until
                      </Label>
                      <select
                        value={getPresetValue(newActiveUntil || null)}
                        onChange={(e) => {
                          const key = e.target.value
                          if (key === "custom") return
                          setNewActiveUntil(resolvePresetDate(key, newActiveUntil || null))
                        }}
                        className="h-9 rounded-md border border-input bg-white px-2 text-xs font-medium"
                      >
                        <option value="endOfYear">31 Dec {presets.currentYear} (Default)</option>
                        <option value="nextYear">31 Dec {presets.currentYear + 1}</option>
                        <option value="plus1m">+1 Month</option>
                        <option value="plus3m">+3 Months</option>
                        <option value="plus6m">+6 Months</option>
                        <option value="none">No expiry</option>
                        {getPresetValue(newActiveUntil || null) === "custom" && <option value="custom">Custom date</option>}
                      </select>
                      <input
                        id="new-active-until"
                        type="date"
                        value={newActiveUntil}
                        onChange={(e) => setNewActiveUntil(e.target.value)}
                        className="h-8 rounded-md border border-input bg-white px-2 text-xs"
                      />
                    </div>
                  </div>
                  <Button
                    type="submit"
                    className="kid-btn self-start bg-gradient-to-r from-green-500 to-green-700 text-white gap-2"
                    disabled={isCreating}
                  >
                    <Plus className="h-4 w-4" />
                    {isCreating ? "Creating..." : "Create Account"}
                  </Button>
                </form>
              )}

              {/* Users Table */}
              {isLoadingUsers ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-600">
                  Loading users...
                </div>
              ) : (
                (() => {
                  if (filtered.length === 0) {
                    return (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-10 text-center text-sm text-slate-500">
                        {users.length === 0
                          ? <><strong>No users found.</strong> Click <strong>Add User</strong> to create the first account.</>
                          : "No users match your search."}
                      </div>
                    )
                  }

                  return (
                    <>
                      {/* Mobile: card list (hidden on sm+) */}
                      <div className="sm:hidden flex flex-col gap-3">
                        {paginatedUsers.map((user) => {
                          const isOAuthOnly = !user.has_password
                          return (
                            <div key={user.id} className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col gap-3">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="font-semibold text-slate-900 truncate flex items-center gap-1.5">
                                    <span className="truncate">{user.name?.trim() || <span className="text-slate-400 italic">Unnamed</span>}</span>
                                    {user.is_admin && (
                                      <span className="shrink-0 rounded-full bg-indigo-100 border border-indigo-200 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                                        🛡️ Admin
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-sm text-slate-500 break-all">{user.email}</div>
                                </div>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="shrink-0 text-red-600 border-red-200 hover:bg-red-50"
                                  onClick={() => handleDeleteUser(user)}
                                  disabled={deletingUserId === user.id || Boolean(user.is_admin)}
                                  title={user.is_admin ? "Protected admin account cannot be deleted" : "Delete user"}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                              <div className="flex flex-col gap-1 text-xs text-slate-500">
                                <div><ProviderBadges providers={user.providers} hasPassword={user.has_password} /></div>
                                <div className="flex items-center gap-2 pt-1"><GradeSelect user={user} /><StatusToggle user={user} /></div>
                                <div className="pt-1">
                                  <span className="block text-[11px] font-semibold text-slate-500 mb-0.5">Access Until:</span>
                                  <AccessUntilControl user={user} />
                                </div>
                                <div>Last seen: <span className="text-slate-700 font-medium">{formatLastSeen(user.last_seen)}</span></div>
                                <div>Joined: <span className="text-slate-700">{formatDateTime(user.created_at)}</span></div>
                              </div>
                              {!isOAuthOnly && (
                                <ResetPasswordForm
                                  userId={user.id}
                                  value={passwordDrafts[user.id] || ""}
                                  isSaving={updatingUserId === user.id}
                                  compact
                                  onChange={(next) => setPasswordDrafts((c) => ({ ...c, [user.id]: next }))}
                                  onSubmit={() => handleResetPassword(user)}
                                />
                              )}
                              {isOAuthOnly && (
                                <div className="pt-2 border-t border-slate-100 text-xs text-slate-400 italic">N/A — uses Google sign-in</div>
                              )}
                            </div>
                          )
                        })}
                      </div>

                      {/* Desktop: table (hidden below sm) */}
                      <div className="hidden sm:block rounded-xl border border-slate-200 overflow-x-auto">
                        <Table>
                          <TableHeader>
                            <TableRow className="bg-slate-50">
                              <TableHead className="cursor-pointer hover:bg-slate-100 select-none" onClick={() => handleSort("name")}>
                                Name {renderSortIcon("name")}
                              </TableHead>
                              <TableHead className="cursor-pointer hover:bg-slate-100 select-none" onClick={() => handleSort("email")}>
                                Email {renderSortIcon("email")}
                              </TableHead>
                              <TableHead className="cursor-pointer hover:bg-slate-100 select-none" onClick={() => handleSort("providers")}>
                                Sign-in Method {renderSortIcon("providers")}
                              </TableHead>
                              <TableHead className="cursor-pointer hover:bg-slate-100 select-none" onClick={() => handleSort("grade")}>
                                Grade {renderSortIcon("grade")}
                              </TableHead>
                              <TableHead>Status</TableHead>
                              <TableHead className="cursor-pointer hover:bg-slate-100 select-none" onClick={() => handleSort("active_until")}>
                                Access Until {renderSortIcon("active_until")}
                              </TableHead>
                              <TableHead className="cursor-pointer hover:bg-slate-100 select-none" onClick={() => handleSort("created_at")}>
                                Created At {renderSortIcon("created_at")}
                              </TableHead>
                              <TableHead className="cursor-pointer hover:bg-slate-100 select-none" onClick={() => handleSort("last_seen")}>
                                Last Seen {renderSortIcon("last_seen")}
                              </TableHead>
                              <TableHead className="min-w-[210px]">Replace Password</TableHead>
                              <TableHead className="w-[80px]">Delete</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {paginatedUsers.map((user) => {
                              const isOAuthOnly = !user.has_password
                              return (
                                <TableRow key={user.id} className="hover:bg-slate-50/70">
                                  <TableCell className="font-medium text-slate-900">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span>{user.name?.trim() || <span className="text-slate-400 italic">Unnamed</span>}</span>
                                      {user.is_admin && (
                                        <span className="rounded-full bg-indigo-100 border border-indigo-200 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                                          🛡️ Admin
                                        </span>
                                      )}
                                    </div>
                                  </TableCell>
                                  <TableCell className="text-slate-700">{user.email}</TableCell>
                                  <TableCell>
                                    <ProviderBadges providers={user.providers} hasPassword={user.has_password} />
                                  </TableCell>
                                  <TableCell><GradeSelect user={user} /></TableCell>
                                  <TableCell><StatusToggle user={user} /></TableCell>
                                  <TableCell><AccessUntilControl user={user} /></TableCell>
                                  <TableCell className="text-slate-600 whitespace-nowrap">{formatDateTime(user.created_at)}</TableCell>
                                  <TableCell className="text-slate-600 whitespace-nowrap">{formatLastSeen(user.last_seen)}</TableCell>
                                  <TableCell>
                                    {isOAuthOnly ? (
                                      <span className="text-xs text-slate-400 italic">N/A — uses Google sign-in</span>
                                    ) : (
                                      <ResetPasswordForm
                                        userId={user.id}
                                        value={passwordDrafts[user.id] || ""}
                                        isSaving={updatingUserId === user.id}
                                        onChange={(next) =>
                                          setPasswordDrafts((current) => ({
                                            ...current,
                                            [user.id]: next,
                                          }))
                                        }
                                        onSubmit={() => handleResetPassword(user)}
                                      />
                                    )}
                                  </TableCell>
                                  <TableCell>
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      className="text-red-600 border-red-200 hover:bg-red-50 gap-1"
                                      onClick={() => handleDeleteUser(user)}
                                      disabled={deletingUserId === user.id || Boolean(user.is_admin)}
                                  title={user.is_admin ? "Protected admin account cannot be deleted" : "Delete user"}
                                    >
                                      <Trash2 className="h-4 w-4" />
                                      {deletingUserId === user.id ? "..." : ""}
                                    </Button>
                                  </TableCell>
                                </TableRow>
                              )
                            })}
                          </TableBody>
                        </Table>
                      </div>

                      {/* Pagination Controls */}
                      {totalPages > 1 && (
                        <div className="flex items-center justify-between mt-4">
                          <div className="text-sm text-slate-500">
                            Showing {((currentPage - 1) * ITEMS_PER_PAGE) + 1} to {Math.min(currentPage * ITEMS_PER_PAGE, filtered.length)} of {filtered.length} entries
                          </div>
                          <div className="flex items-center gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                              disabled={currentPage === 1}
                            >
                              <ChevronLeft className="h-4 w-4" />
                            </Button>
                            <span className="text-sm font-medium text-slate-700">
                              Page {currentPage} of {totalPages}
                            </span>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                              disabled={currentPage === totalPages}
                            >
                              <ChevronRight className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      )}
                    </>
                  )
                })()
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
