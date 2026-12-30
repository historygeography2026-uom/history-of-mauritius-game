"use client"

import { useEffect, useMemo, useState } from "react"
import { CheckSquare, Download, FileText, KeyRound, Printer, RefreshCw, Shuffle, Square, Zap } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { generateTestPaperPdf, type TestPaperData } from "@/lib/test-paper-pdf"

interface PracticeUnitRow {
  id: number
  unit_no: number
  unit_name: string
  is_active: boolean
  question_count: number | string
}

interface GeneratedQuestion {
  number: number
  id: number
  unit_no: number
  unit_name: string
  question_type: string
  question_text: string
  instruction: string | null
  image_url: string | null
  marks: number
  paper_data: {
    options?: string[]
    left_items?: string[]
    right_items?: string[]
    items?: string[]
  }
  answer_key: string
}

interface GeneratedPaper {
  title: string
  subtitle: string
  generated_at: string
  requested_count: number
  actual_count: number
  available_pool: number
  total_marks: number
  units: Array<{ id: number; unit_no: number; unit_name: string }>
  breakdown_by_unit: Record<string, number>
  breakdown_by_type: Record<string, number>
  questions: GeneratedQuestion[]
}

const QUESTION_COUNTS = [10, 20, 30, 40, 50] as const

const ALL_TYPES = [
  { key: "mcq", label: "Multiple Choice" },
  { key: "truefalse", label: "True / False" },
  { key: "fill", label: "Fill in the Blank" },
  { key: "matching", label: "Matching" },
  { key: "reorder", label: "Put in Order" },
] as const

const TYPE_LABELS: Record<string, string> = {
  mcq: "Multiple Choice",
  truefalse: "True or False",
  fill: "Fill in the Blanks",
  matching: "Matching",
  reorder: "Put in Order",
}

function unitGroup(unitNo: number): { key: string; label: string; order: number } {
  if (unitNo >= 11 && unitNo <= 16) return { key: "g4_hg", label: "Grade 4 — History & Geography", order: 1 }
  if (unitNo >= 17 && unitNo <= 24) return { key: "g4_sci", label: "Grade 4 — Science", order: 2 }
  if (unitNo >= 1 && unitNo <= 5) return { key: "g5", label: "Grade 5 — History & Geography", order: 3 }
  if (unitNo >= 6 && unitNo <= 10) return { key: "g6", label: "Grade 6 — History & Geography", order: 4 }
  return { key: "other", label: "Other Units", order: 5 }
}

function escapeHtml(s: string) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string))
}

export default function TestPaperGenerator({
  onLaunchLiveQuiz,
}: {
  onLaunchLiveQuiz?: (prefill: { title: string; unitIds: number[]; questionCount: number }) => void
} = {}) {
  const [units, setUnits] = useState<PracticeUnitRow[]>([])
  const [loadingUnits, setLoadingUnits] = useState(true)
  const [selectedUnitIds, setSelectedUnitIds] = useState<number[]>([])
  const [questionCount, setQuestionCount] = useState<number>(50)
  const [selectedTypes, setSelectedTypes] = useState<string[]>(ALL_TYPES.map((t) => t.key))
  const [paperTitle, setPaperTitle] = useState("Assessment Test Paper")
  const [paperSubtitle, setPaperSubtitle] = useState("PSAC Learning Hub")
  const [timeAllowed, setTimeAllowed] = useState("45 minutes")
  const [generating, setGenerating] = useState(false)
  const [downloadingMode, setDownloadingMode] = useState<"paper" | "answers" | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [paper, setPaper] = useState<GeneratedPaper | null>(null)
  const [previewTab, setPreviewTab] = useState<"paper" | "answers">("paper")

  useEffect(() => {
    let active = true
    fetch("/api/admin/practice/units")
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => {
        if (active && Array.isArray(rows)) {
          setUnits(rows.filter((u: PracticeUnitRow) => u.is_active))
        }
      })
      .catch(() => {})
      .finally(() => active && setLoadingUnits(false))
    return () => { active = false }
  }, [])

  const groupedUnits = useMemo(() => {
    const map = new Map<string, { key: string; label: string; order: number; units: PracticeUnitRow[] }>()
    for (const u of units) {
      const g = unitGroup(u.unit_no)
      if (!map.has(g.key)) map.set(g.key, { ...g, units: [] })
      map.get(g.key)!.units.push(u)
    }
    return Array.from(map.values()).sort((a, b) => a.order - b.order)
  }, [units])

  const selectedPoolCount = useMemo(() => {
    const set = new Set(selectedUnitIds)
    return units.filter((u) => set.has(Number(u.id))).reduce((s, u) => s + (Number(u.question_count) || 0), 0)
  }, [units, selectedUnitIds])

  const toggleUnit = (id: number) => {
    setSelectedUnitIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const toggleGroup = (groupUnits: PracticeUnitRow[]) => {
    const ids = groupUnits.filter((u) => Number(u.question_count) > 0).map((u) => Number(u.id))
    const allSelected = ids.length > 0 && ids.every((id) => selectedUnitIds.includes(id))
    setSelectedUnitIds((prev) =>
      allSelected ? prev.filter((id) => !ids.includes(id)) : Array.from(new Set([...prev, ...ids]))
    )
  }

  const toggleType = (key: string) => {
    setSelectedTypes((prev) => (prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]))
  }

  const handleGenerate = async () => {
    setError(null)
    if (selectedUnitIds.length === 0) return setError("Please select at least one unit.")
    if (selectedTypes.length === 0) return setError("Please select at least one question type.")

    setGenerating(true)
    try {
      const res = await fetch("/api/admin/test-paper", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          unit_ids: selectedUnitIds,
          question_count: questionCount,
          question_types: selectedTypes,
          title: paperTitle,
          subtitle: paperSubtitle,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || "Failed to generate test paper")
      setPaper(data)
      setPreviewTab("paper")
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to generate test paper")
    } finally {
      setGenerating(false)
    }
  }

  const handleDownloadPdf = async (mode: "paper" | "answers") => {
    if (!paper || downloadingMode) return
    setDownloadingMode(mode)
    setError(null)
    try {
      await generateTestPaperPdf(paper as TestPaperData, mode, timeAllowed)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to generate PDF download")
    } finally {
      setDownloadingMode(null)
    }
  }

  const openPrintWindow = (mode: "paper" | "answers") => {
    if (!paper) return
    const origin = typeof window !== "undefined" ? window.location.origin : ""
    const unitNames = paper.units.map((u) => u.unit_name).join(" • ")

    let bodyHtml = ""
    if (mode === "paper") {
      let lastType = ""
      bodyHtml = `
        <div class="header">
          <div class="sub">${escapeHtml(paper.subtitle)}</div>
          <h1>${escapeHtml(paper.title)}</h1>
          <div class="units">Units covered: ${escapeHtml(unitNames)}</div>
          <div class="meta-grid">
            <div><strong>Student Name:</strong> ___________________________</div>
            <div><strong>Grade / Class:</strong> ______________</div>
            <div><strong>Date:</strong> ______________</div>
            <div><strong>Time Allowed:</strong> ${escapeHtml(timeAllowed)}</div>
            <div><strong>Total Marks:</strong> ${paper.total_marks}</div>
            <div><strong>Score:</strong> _____ / ${paper.total_marks}</div>
          </div>
        </div>
        ${paper.questions
          .map((q) => {
            const sectionHeading =
              q.question_type !== lastType
                ? `<h2 class="section-title">${escapeHtml(TYPE_LABELS[q.question_type] || q.question_type)}</h2>`
                : ""
            lastType = q.question_type

            const imgHtml = q.image_url
              ? `<div class="q-img"><img src="${escapeHtml(q.image_url.startsWith("http") ? q.image_url : origin + encodeURI(q.image_url))}" alt="Question diagram" /></div>`
              : ""

            let bodyBlock = ""
            if (q.question_type === "mcq" && q.paper_data.options) {
              bodyBlock = `<ol class="mcq-list" type="A">${q.paper_data.options
                .map((opt) => `<li><span class="circle"></span> ${escapeHtml(opt)}</li>`)
                .join("")}</ol>`
            } else if (q.question_type === "truefalse") {
              bodyBlock = `<div class="tf-row"><span>[ &nbsp; ] True</span><span>[ &nbsp; ] False</span></div>`
            } else if (q.question_type === "fill") {
              bodyBlock = `<div class="fill-line">Answer: ______________________________________</div>`
            } else if (q.question_type === "matching" && q.paper_data.left_items && q.paper_data.right_items) {
              const rows = q.paper_data.left_items
                .map(
                  (left, i) =>
                    `<tr><td>${i + 1}. ${escapeHtml(left)}</td><td class="match-ans">____</td><td>${String.fromCharCode(65 + i)}. ${escapeHtml(q.paper_data.right_items?.[i] || "")}</td></tr>`
                )
                .join("")
              bodyBlock = `<table class="match-table"><thead><tr><th>Column A</th><th>Match</th><th>Column B</th></tr></thead><tbody>${rows}</tbody></table>`
            } else if (q.question_type === "reorder" && q.paper_data.items) {
              bodyBlock = `<ul class="reorder-list">${q.paper_data.items
                .map((item) => `<li><span class="order-box"></span> ${escapeHtml(item)}</li>`)
                .join("")}</ul>`
            }

            return `
              ${sectionHeading}
              <div class="question">
                <div class="q-head">
                  <span class="q-num">${q.number}.</span>
                  <div class="q-text">
                    <div>${escapeHtml(q.question_text)}</div>
                    ${q.instruction ? `<div class="q-inst">${escapeHtml(q.instruction)}</div>` : ""}
                  </div>
                  <span class="q-mark">[${q.marks} mark]</span>
                </div>
                ${imgHtml}
                ${bodyBlock}
              </div>
            `
          })
          .join("")}
      `
    } else {
      bodyHtml = `
        <div class="header">
          <div class="sub">${escapeHtml(paper.subtitle)} — MARKING SCHEME</div>
          <h1>${escapeHtml(paper.title)} (Answer Key)</h1>
          <div class="units">Units covered: ${escapeHtml(unitNames)} • Total Marks: ${paper.total_marks}</div>
        </div>
        <table class="key-table">
          <thead>
            <tr><th>Q#</th><th>Q. ID</th><th>Unit</th><th>Type</th><th>Correct Answer</th><th>Marks</th></tr>
          </thead>
          <tbody>
            ${paper.questions
              .map(
                (q) => `
                <tr>
                  <td><strong>${q.number}</strong></td>
                  <td>#${q.id}</td>
                  <td>${escapeHtml(q.unit_name)}</td>
                  <td>${escapeHtml(TYPE_LABELS[q.question_type] || q.question_type)}</td>
                  <td><strong>${escapeHtml(q.answer_key)}</strong></td>
                  <td style="text-align:center">${q.marks}</td>
                </tr>`
              )
              .join("")}
          </tbody>
        </table>
      `
    }

    const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(paper.title)} — ${mode === "paper" ? "Test Paper" : "Answer Key"}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: Arial, Helvetica, sans-serif; color: #111827; margin: 24px; line-height: 1.45; font-size: 13px; }
    .print-bar { display: flex; gap: 10px; justify-content: flex-end; margin-bottom: 16px; }
    .print-bar button { padding: 8px 16px; font-weight: 700; border-radius: 6px; border: 1px solid #cbd5e1; cursor: pointer; background: #0f172a; color: #fff; }
    .print-bar button.btn-download { background: #4f46e5; border-color: #4338ca; }
    .print-bar button:disabled { opacity: 0.6; cursor: wait; }
    .header { border: 2px solid #1e293b; border-radius: 8px; padding: 14px 18px; margin-bottom: 18px; }
    .header .sub { font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #475569; font-weight: 700; }
    .header h1 { margin: 4px 0 6px; font-size: 20px; }
    .header .units { font-size: 11px; color: #475569; margin-bottom: 10px; }
    .meta-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px 16px; font-size: 12px; border-top: 1px solid #cbd5e1; padding-top: 10px; }
    .section-title { font-size: 14px; text-transform: uppercase; letter-spacing: 0.04em; background: #f1f5f9; padding: 6px 10px; border-left: 4px solid #0f172a; margin: 18px 0 10px; page-break-after: avoid; }
    .question { margin-bottom: 14px; padding-bottom: 10px; border-bottom: 1px dashed #e2e8f0; break-inside: avoid; page-break-inside: avoid; }
    .q-head { display: flex; gap: 8px; align-items: flex-start; }
    .q-num { font-weight: 700; min-width: 24px; }
    .q-text { flex: 1; font-weight: 600; }
    .q-inst { font-weight: 400; font-style: italic; font-size: 11px; color: #475569; margin-top: 2px; }
    .q-mark { font-size: 11px; color: #475569; white-space: nowrap; }
    .q-img { margin: 8px 0 8px 28px; }
    .q-img img { max-height: 160px; max-width: 320px; border: 1px solid #cbd5e1; border-radius: 4px; }
    .mcq-list { margin: 6px 0 0 28px; padding-left: 18px; display: grid; grid-template-columns: repeat(2, 1fr); gap: 4px 16px; }
    .tf-row { margin: 8px 0 0 28px; display: flex; gap: 28px; font-weight: 600; }
    .fill-line { margin: 8px 0 0 28px; color: #334155; }
    .match-table { margin: 8px 0 0 28px; width: calc(100% - 28px); border-collapse: collapse; font-size: 12px; }
    .match-table th, .match-table td { border: 1px solid #cbd5e1; padding: 5px 8px; text-align: left; }
    .match-table th { background: #f8fafc; }
    .match-ans { width: 64px; text-align: center !important; }
    .reorder-list { list-style: none; margin: 8px 0 0 28px; padding: 0; }
    .reorder-list li { display: flex; align-items: center; gap: 8px; margin-bottom: 5px; }
    .order-box { display: inline-block; width: 22px; height: 22px; border: 1.5px solid #475569; border-radius: 3px; }
    .key-table { width: 100%; border-collapse: collapse; font-size: 12px; }
    .key-table th, .key-table td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
    .key-table th { background: #f1f5f9; }
    @media print {
      body { margin: 12mm; }
      .print-bar { display: none; }
    }
  </style>
</head>
<body>
  <div class="print-bar">
    <button id="btn-download-pdf" class="btn-download" type="button">Download PDF</button>
    <button type="button" onclick="window.print()">Print / Save as PDF</button>
  </div>
  ${bodyHtml}
</body>
</html>`

    const win = window.open("", "_blank")
    if (!win) {
      alert("Pop-up blocked. Please allow pop-ups for this site to print, or use the Download PDF button instead.")
      return
    }
    win.document.open()
    win.document.write(html)
    win.document.close()

    const dlBtn = win.document.getElementById("btn-download-pdf") as HTMLButtonElement | null
    if (dlBtn) {
      dlBtn.addEventListener("click", async () => {
        dlBtn.disabled = true
        dlBtn.textContent = "Preparing PDF..."
        try {
          await generateTestPaperPdf(paper as TestPaperData, mode, timeAllowed, win.document)
        } finally {
          dlBtn.disabled = false
          dlBtn.textContent = "Download PDF"
        }
      })
    }
  }

  return (
    <div className="space-y-6">
      <Card className="p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
              <FileText className="h-6 w-6 text-indigo-600" />
              Automated Test Paper Generator
            </h2>
            <p className="text-sm text-slate-500">
              Choose one or more units and pick 10, 20, 30, 40, or 50 questions (1 mark each) to generate a printable test paper and answer key.
            </p>
          </div>
          {selectedUnitIds.length > 0 && (
            <Button type="button" variant="outline" size="sm" onClick={() => setSelectedUnitIds([])}>
              Clear selection ({selectedUnitIds.length})
            </Button>
          )}
        </div>

        {/* Step 1: Select Units */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-3">
            <Label className="text-sm font-bold text-slate-800">1. Select Units ({selectedUnitIds.length} selected • {selectedPoolCount} questions available)</Label>
          </div>

          {loadingUnits ? (
            <p className="text-sm text-slate-500 py-4">Loading units...</p>
          ) : (
            <div className="space-y-4">
              {groupedUnits.map((group) => {
                const readyIds = group.units.filter((u) => Number(u.question_count) > 0).map((u) => Number(u.id))
                const allSelected = readyIds.length > 0 && readyIds.every((id) => selectedUnitIds.includes(id))
                return (
                  <div key={group.key} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                    <div className="flex items-center justify-between mb-2.5">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700">{group.label}</span>
                      <button
                        type="button"
                        onClick={() => toggleGroup(group.units)}
                        disabled={readyIds.length === 0}
                        className="text-xs font-bold text-indigo-600 hover:underline disabled:opacity-40"
                      >
                        {allSelected ? "Deselect all" : "Select all"}
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {group.units.map((u) => {
                        const count = Number(u.question_count) || 0
                        const checked = selectedUnitIds.includes(Number(u.id))
                        return (
                          <button
                            key={u.id}
                            type="button"
                            disabled={count === 0}
                            onClick={() => toggleUnit(Number(u.id))}
                            className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-all disabled:opacity-45 disabled:cursor-not-allowed ${
                              checked
                                ? "border-indigo-500 bg-indigo-50 text-indigo-950 font-semibold shadow-xs"
                                : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                            }`}
                          >
                            {checked ? (
                              <CheckSquare className="h-4 w-4 text-indigo-600 shrink-0" />
                            ) : (
                              <Square className="h-4 w-4 text-slate-400 shrink-0" />
                            )}
                            <span className="flex-1 truncate" title={u.unit_name}>{u.unit_name}</span>
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 shrink-0">
                              {count} Qs
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Step 2: Question Count & Types */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
          <div>
            <Label className="text-sm font-bold text-slate-800 block mb-2">2. Number of Questions (Marks)</Label>
            <div className="flex flex-wrap gap-2">
              {QUESTION_COUNTS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setQuestionCount(c)}
                  className={`rounded-xl border-2 px-4 py-2.5 text-sm font-extrabold transition-all ${
                    questionCount === c
                      ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
                      : "border-slate-200 bg-white text-slate-700 hover:border-indigo-300"
                  }`}
                >
                  {c} Qs ({c} marks)
                </button>
              ))}
            </div>
            {selectedUnitIds.length > 0 && selectedPoolCount < questionCount && (
              <p className="mt-2 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
                ⚠️ Selected units currently have {selectedPoolCount} active questions — the paper will include all {selectedPoolCount} available questions.
              </p>
            )}
          </div>

          <div>
            <Label className="text-sm font-bold text-slate-800 block mb-2">3. Question Types Included</Label>
            <div className="flex flex-wrap gap-2">
              {ALL_TYPES.map((t) => {
                const active = selectedTypes.includes(t.key)
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => toggleType(t.key)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-bold transition-colors ${
                      active
                        ? "border-emerald-500 bg-emerald-50 text-emerald-800"
                        : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
                    }`}
                  >
                    {active ? "✓ " : ""}{t.label}
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        {/* Step 3: Paper Header Details */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <div>
            <Label htmlFor="tp-title" className="text-xs font-bold text-slate-700">Paper Title</Label>
            <Input id="tp-title" value={paperTitle} onChange={(e) => setPaperTitle(e.target.value)} className="mt-1" />
          </div>
          <div>
            <Label htmlFor="tp-sub" className="text-xs font-bold text-slate-700">School / Subtitle</Label>
            <Input id="tp-sub" value={paperSubtitle} onChange={(e) => setPaperSubtitle(e.target.value)} className="mt-1" />
          </div>
          <div>
            <Label htmlFor="tp-time" className="text-xs font-bold text-slate-700">Time Allowed (printed on header)</Label>
            <Input id="tp-time" value={timeAllowed} onChange={(e) => setTimeAllowed(e.target.value)} className="mt-1" />
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700">
            ⚠️ {error}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            onClick={handleGenerate}
            disabled={generating || selectedUnitIds.length === 0}
            className="kid-btn bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-bold px-6 py-3 gap-2"
          >
            {generating ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Shuffle className="h-4 w-4" />}
            {generating ? "Generating..." : paper ? "Regenerate / Shuffle New Paper" : `Generate ${questionCount}-Mark Test Paper`}
          </Button>
          {onLaunchLiveQuiz && (
            <Button
              type="button"
              variant="outline"
              disabled={selectedUnitIds.length === 0}
              onClick={() =>
                onLaunchLiveQuiz({
                  title: paperTitle?.trim() && paperTitle !== "Assessment Test Paper" ? `${paperTitle.trim()} (Live)` : "Live Revision Quiz",
                  unitIds: selectedUnitIds,
                  questionCount: Math.min(40, Math.max(5, Math.min(questionCount, 20))),
                })
              }
              className="border-violet-300 text-violet-700 hover:bg-violet-50 font-bold gap-2"
            >
              <Zap className="h-4 w-4" />
              Create Live Quiz from Selected Units
            </Button>
          )}
        </div>
      </Card>

      {/* Generated Paper Preview & Print Actions */}
      {paper && (
        <Card className="p-5 sm:p-6 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-lg font-extrabold text-slate-900">{paper.title}</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {paper.actual_count} questions • {paper.total_marks} marks • Drawn from {paper.units.length} unit(s) ({paper.available_pool} in pool)
              </p>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {Object.entries(paper.breakdown_by_type).map(([t, count]) => (
                  <span key={t} className="rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                    {TYPE_LABELS[t] || t}: {count}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                onClick={() => handleDownloadPdf("paper")}
                disabled={downloadingMode !== null}
                className="bg-indigo-600 hover:bg-indigo-700 text-white gap-2 text-xs sm:text-sm"
              >
                <Download className="h-4 w-4" />
                {downloadingMode === "paper" ? "Preparing PDF..." : "Download Student Paper (PDF)"}
              </Button>
              <Button
                type="button"
                onClick={() => openPrintWindow("paper")}
                className="bg-slate-900 hover:bg-slate-800 text-white gap-2 text-xs sm:text-sm"
              >
                <Printer className="h-4 w-4" />
                Print / PDF Student Paper
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => handleDownloadPdf("answers")}
                disabled={downloadingMode !== null}
                className="border-emerald-400 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 gap-2 text-xs sm:text-sm"
              >
                <Download className="h-4 w-4" />
                {downloadingMode === "answers" ? "Preparing PDF..." : "Download Answer Key (PDF)"}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => openPrintWindow("answers")}
                className="border-emerald-300 text-emerald-700 hover:bg-emerald-50 gap-2 text-xs sm:text-sm"
              >
                <KeyRound className="h-4 w-4" />
                Print / PDF Answer Key
              </Button>
            </div>
          </div>

          {/* Preview mode tabs */}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setPreviewTab("paper")}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold ${
                previewTab === "paper" ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600"
              }`}
            >
              Student Paper Preview
            </button>
            <button
              type="button"
              onClick={() => setPreviewTab("answers")}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold ${
                previewTab === "answers" ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-600"
              }`}
            >
              Marking Scheme Preview
            </button>
          </div>

          {previewTab === "paper" ? (
            <div className="space-y-3 max-h-[65vh] overflow-y-auto pr-1">
              {paper.questions.map((q) => (
                <div key={`${q.number}-${q.id}`} className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-sm font-bold text-slate-900">
                      <span className="text-indigo-600 mr-1.5">Q{q.number}.</span>
                      {q.question_text}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="rounded bg-white border border-slate-200 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">#{q.id}</span>
                      <span className="rounded bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                        {TYPE_LABELS[q.question_type] || q.question_type}
                      </span>
                    </div>
                  </div>
                  {q.instruction && <p className="text-xs italic text-slate-500 mt-1">{q.instruction}</p>}
                  {q.image_url && (
                    <img
                      src={encodeURI(q.image_url)}
                      alt="Question visual"
                      className="mt-2 max-h-36 rounded-lg border border-slate-200 object-contain bg-white p-1"
                    />
                  )}
                  {q.question_type === "mcq" && q.paper_data.options && (
                    <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-slate-700 pl-4">
                      {q.paper_data.options.map((opt, idx) => (
                        <div key={idx}>
                          <span className="font-bold mr-1">{String.fromCharCode(65 + idx)}.</span> {opt}
                        </div>
                      ))}
                    </div>
                  )}
                  {q.question_type === "truefalse" && (
                    <div className="mt-2 flex gap-6 text-xs font-semibold text-slate-700 pl-4">
                      <span>[ &nbsp; ] True</span>
                      <span>[ &nbsp; ] False</span>
                    </div>
                  )}
                  {q.question_type === "fill" && (
                    <div className="mt-2 text-xs text-slate-500 pl-4">Answer: ___________________________</div>
                  )}
                  {q.question_type === "matching" && q.paper_data.left_items && (
                    <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-slate-700 pl-4">
                      <div>
                        {q.paper_data.left_items.map((l, i) => (
                          <div key={i}>{i + 1}. {l}</div>
                        ))}
                      </div>
                      <div>
                        {q.paper_data.right_items?.map((r, i) => (
                          <div key={i}>{String.fromCharCode(65 + i)}. {r}</div>
                        ))}
                      </div>
                    </div>
                  )}
                  {q.question_type === "reorder" && q.paper_data.items && (
                    <div className="mt-2 space-y-1 text-xs text-slate-700 pl-4">
                      {q.paper_data.items.map((item, i) => (
                        <div key={i}>[ &nbsp; ] {item}</div>
                      ))}
                    </div>
                  )}
                  <div className="mt-2 text-[10px] text-slate-400">{q.unit_name}</div>
                </div>
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto max-h-[65vh] overflow-y-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-600 uppercase text-[11px] sticky top-0">
                  <tr>
                    <th className="px-3 py-2.5">Q#</th>
                    <th className="px-3 py-2.5">Q. ID</th>
                    <th className="px-3 py-2.5">Unit</th>
                    <th className="px-3 py-2.5">Type</th>
                    <th className="px-3 py-2.5">Correct Answer</th>
                    <th className="px-3 py-2.5 text-center">Marks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {paper.questions.map((q) => (
                    <tr key={`${q.number}-${q.id}`}>
                      <td className="px-3 py-2 font-bold">{q.number}</td>
                      <td className="px-3 py-2 font-mono text-slate-500">#{q.id}</td>
                      <td className="px-3 py-2 text-slate-600">{q.unit_name}</td>
                      <td className="px-3 py-2">{TYPE_LABELS[q.question_type] || q.question_type}</td>
                      <td className="px-3 py-2 font-semibold text-emerald-800">{q.answer_key}</td>
                      <td className="px-3 py-2 text-center font-bold">{q.marks}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </div>
  )
}
