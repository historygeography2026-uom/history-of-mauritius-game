/**
 * Client-side A4 vector PDF generator for the Admin Automated Test Paper Generator.
 * Produces crisp, searchable, multi-page PDFs (Student Paper & Marking Scheme)
 * with embedded question diagrams and zero dependency on html2canvas/CSS color parsers.
 */

export interface TestPaperQuestion {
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

export interface TestPaperData {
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
  questions: TestPaperQuestion[]
}

const TYPE_LABELS: Record<string, string> = {
  mcq: "Multiple Choice",
  truefalse: "True or False",
  fill: "Fill in the Blanks",
  matching: "Matching",
  reorder: "Put in Order",
}

// WinAnsiEncoding (Windows-1252) supports standard Latin + French accents (é, è, ê, à, ç, î, ô, ù, etc.).
// Normalize symbols outside WinAnsi (like Unicode arrows or emojis) to clean readable equivalents.
export function toPdfText(input: unknown): string {
  return String(input ?? "")
    .normalize("NFC")
    .replace(/[\u2192\u2794\u279C]/g, "->")
    .replace(/\u2190/g, "<-")
    .replace(/[\u2713\u2714]/g, "[x]")
    .replace(/[\u2717\u2718]/g, "[ ]")
    .replace(/\u2026/g, "...")
    .replace(/\u00A0/g, " ")
    // Keep ASCII + Latin-1 Supplement (0xA0-0xFF) + common Windows-1252 punctuation (en/em dash, smart quotes, bullet, œ/Œ)
    .replace(/[^\x20-\x7E\xA0-\xFF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u0152\u0153\r\n]/g, "")
    .replace(/\r\n/g, "\n")
    .trim()
}

export function buildTestPaperFilename(title: string, mode: "paper" | "answers"): string {
  const slug = toPdfText(title || "Assessment Test Paper")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "Test-Paper"
  const suffix = mode === "paper" ? "Student-Paper" : "Answer-Key"
  return `${slug}_${suffix}.pdf`
}

interface LoadedImage {
  dataUrl: string
  width: number
  height: number
}

async function loadImageForPdf(rawUrl: string): Promise<LoadedImage | null> {
  if (typeof window === "undefined" || !rawUrl) return null
  try {
    const resolvedUrl = rawUrl.startsWith("http") ? rawUrl : window.location.origin + encodeURI(rawUrl)
    const response = await fetch(resolvedUrl)
    if (!response.ok) return null
    const blob = await response.blob()
    const objectUrl = URL.createObjectURL(blob)

    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image()
        el.crossOrigin = "anonymous"
        el.onload = () => resolve(el)
        el.onerror = () => reject(new Error("Image decode failed"))
        el.src = objectUrl
      })

      const maxPx = 900
      const scale = Math.min(1, maxPx / Math.max(img.naturalWidth || 1, img.naturalHeight || 1))
      const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale))
      const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale))

      const canvas = document.createElement("canvas")
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext("2d")
      if (!ctx) return null
      ctx.fillStyle = "#ffffff"
      ctx.fillRect(0, 0, w, h)
      ctx.drawImage(img, 0, 0, w, h)
      return { dataUrl: canvas.toDataURL("image/jpeg", 0.88), width: w, height: h }
    } finally {
      URL.revokeObjectURL(objectUrl)
    }
  } catch {
    return null
  }
}

export async function generateTestPaperPdf(
  paper: TestPaperData,
  mode: "paper" | "answers",
  timeAllowed: string,
  targetDocument?: Document
): Promise<void> {
  const { jsPDF } = await import("jspdf")

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" })
  const pageWidth = doc.internal.pageSize.getWidth() // 210
  const pageHeight = doc.internal.pageSize.getHeight() // 297
  const marginX = 14
  const marginTop = 14
  const marginBottom = 16
  const contentWidth = pageWidth - marginX * 2 // 182
  const maxY = pageHeight - marginBottom

  let y = marginTop

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > maxY) {
      doc.addPage()
      y = marginTop
    }
  }

  const unitNames = toPdfText(paper.units.map((u) => u.unit_name).join(" • "))

  if (mode === "paper") {
    // Preload any question diagrams in parallel so generation stays fast
    const imageMap = new Map<number, LoadedImage>()
    const imgQuestions = paper.questions.filter((q) => Boolean(q.image_url))
    if (imgQuestions.length > 0) {
      const results = await Promise.all(
        imgQuestions.map(async (q) => ({ id: q.id, img: await loadImageForPdf(q.image_url!) }))
      )
      for (const r of results) {
        if (r.img) imageMap.set(r.id, r.img)
      }
    }

    // ── Exam Header Box ──
    doc.setFont("helvetica", "bold")
    doc.setFontSize(8.5)
    const subtitleLines = doc.splitTextToSize(toPdfText(paper.subtitle).toUpperCase(), contentWidth - 10)
    doc.setFontSize(16)
    const titleLines = doc.splitTextToSize(toPdfText(paper.title), contentWidth - 10)
    doc.setFont("helvetica", "normal")
    doc.setFontSize(8.5)
    const unitsLines = doc.splitTextToSize(`Units covered: ${unitNames}`, contentWidth - 10)

    const topMetaHeight =
      5 +
      subtitleLines.length * 4 +
      titleLines.length * 6.5 +
      unitsLines.length * 4 +
      4
    const gridHeight = 20
    const boxHeight = topMetaHeight + gridHeight

    doc.setDrawColor(30, 41, 59)
    doc.setLineWidth(0.6)
    doc.roundedRect(marginX, y, contentWidth, boxHeight, 2.5, 2.5)

    let innerY = y + 6
    doc.setTextColor(71, 85, 105)
    doc.setFont("helvetica", "bold")
    doc.setFontSize(8.5)
    doc.text(subtitleLines, marginX + 5, innerY)
    innerY += subtitleLines.length * 4 + 2

    doc.setTextColor(15, 23, 42)
    doc.setFontSize(16)
    doc.text(titleLines, marginX + 5, innerY)
    innerY += titleLines.length * 6.5

    doc.setTextColor(71, 85, 105)
    doc.setFont("helvetica", "normal")
    doc.setFontSize(8.5)
    doc.text(unitsLines, marginX + 5, innerY)
    innerY += unitsLines.length * 4 + 1.5

    // Divider line
    doc.setDrawColor(203, 213, 225)
    doc.setLineWidth(0.3)
    doc.line(marginX + 5, innerY, marginX + contentWidth - 5, innerY)
    innerY += 5.5

    // Student meta fields (2 columns x 3 rows)
    const col2X = marginX + contentWidth / 2 + 2
    doc.setFontSize(9.5)
    doc.setTextColor(15, 23, 42)

    const drawMetaField = (x: number, fy: number, label: string, value: string) => {
      doc.setFont("helvetica", "bold")
      doc.text(label, x, fy)
      const lw = doc.getTextWidth(label)
      doc.setFont("helvetica", "normal")
      doc.text(value, x + lw + 1.5, fy)
    }

    drawMetaField(marginX + 5, innerY, "Student Name:", "___________________________")
    drawMetaField(col2X, innerY, "Grade / Class:", "________________")
    innerY += 6
    drawMetaField(marginX + 5, innerY, "Date:", "____________________")
    drawMetaField(col2X, innerY, "Time Allowed:", toPdfText(timeAllowed || "45 minutes"))
    innerY += 6
    drawMetaField(marginX + 5, innerY, "Total Marks:", String(paper.total_marks))
    drawMetaField(col2X, innerY, "Score:", `______ / ${paper.total_marks}`)

    y += boxHeight + 7

    // ── Questions grouped by section ──
    let lastType = ""

    for (const q of paper.questions) {
      // Section banner when question type changes
      if (q.question_type !== lastType) {
        ensureSpace(32) // Avoid orphaned section header at page bottom
        doc.setFillColor(241, 245, 249)
        doc.rect(marginX, y, contentWidth, 7.5, "F")
        doc.setFillColor(15, 23, 42)
        doc.rect(marginX, y, 1.8, 7.5, "F")
        doc.setFont("helvetica", "bold")
        doc.setFontSize(10)
        doc.setTextColor(15, 23, 42)
        const secLabel = (TYPE_LABELS[q.question_type] || q.question_type).toUpperCase()
        doc.text(toPdfText(secLabel), marginX + 5, y + 5.2)
        y += 11
        lastType = q.question_type
      }

      // Pre-measure question block to minimize awkward mid-question page breaks
      const numWidth = 9
      const markWidth = 18
      const qTextWidth = contentWidth - numWidth - markWidth - 2

      doc.setFont("helvetica", "bold")
      doc.setFontSize(10)
      const qLines = doc.splitTextToSize(toPdfText(q.question_text), qTextWidth)

      doc.setFont("helvetica", "italic")
      doc.setFontSize(8.5)
      const instLines = q.instruction ? doc.splitTextToSize(toPdfText(q.instruction), qTextWidth) : []

      const loadedImg = imageMap.get(q.id)
      let imgDrawW = 0
      let imgDrawH = 0
      if (loadedImg) {
        const maxImgW = 78
        const maxImgH = 40
        const ratio = Math.min(maxImgW / loadedImg.width, maxImgH / loadedImg.height)
        imgDrawW = loadedImg.width * ratio
        imgDrawH = loadedImg.height * ratio
      }

      // Estimate body height
      let bodyEstimate = 10
      if (q.question_type === "mcq" && q.paper_data.options) {
        const opts = q.paper_data.options
        const singleCol = opts.some((o) => toPdfText(o).length > 40)
        bodyEstimate = singleCol ? opts.length * 6.5 : Math.ceil(opts.length / 2) * 7.5
      } else if (q.question_type === "matching" && q.paper_data.left_items) {
        bodyEstimate = 8 + q.paper_data.left_items.length * 9
      } else if (q.question_type === "reorder" && q.paper_data.items) {
        bodyEstimate = q.paper_data.items.length * 7.5
      }

      const estimatedHeight =
        qLines.length * 4.8 +
        (instLines.length > 0 ? instLines.length * 4 + 1 : 0) +
        (loadedImg ? imgDrawH + 5 : 0) +
        bodyEstimate +
        6

      // Break before question if it fits on a fresh page
      if (estimatedHeight < maxY - marginTop) {
        ensureSpace(estimatedHeight)
      } else {
        ensureSpace(22)
      }

      // Question number, prompt, and marks
      doc.setFont("helvetica", "bold")
      doc.setFontSize(10)
      doc.setTextColor(15, 23, 42)
      doc.text(`${q.number}.`, marginX, y + 3.8)
      doc.text(qLines, marginX + numWidth, y + 3.8)

      doc.setFont("helvetica", "normal")
      doc.setFontSize(8.5)
      doc.setTextColor(100, 116, 139)
      doc.text(`[${q.marks} mark]`, marginX + contentWidth, y + 3.8, { align: "right" })

      y += Math.max(5.5, qLines.length * 4.8)

      if (instLines.length > 0) {
        doc.setFont("helvetica", "italic")
        doc.setFontSize(8.5)
        doc.setTextColor(71, 85, 105)
        doc.text(instLines, marginX + numWidth, y + 2.5)
        y += instLines.length * 4 + 1.5
      }

      // Question diagram image
      if (loadedImg && imgDrawW > 0 && imgDrawH > 0) {
        ensureSpace(imgDrawH + 5)
        y += 1.5
        doc.addImage(loadedImg.dataUrl, "JPEG", marginX + numWidth, y, imgDrawW, imgDrawH)
        doc.setDrawColor(203, 213, 225)
        doc.setLineWidth(0.25)
        doc.rect(marginX + numWidth, y, imgDrawW, imgDrawH)
        y += imgDrawH + 3
      }

      // Type-specific answer area
      const bodyX = marginX + numWidth
      const bodyW = contentWidth - numWidth
      doc.setFont("helvetica", "normal")
      doc.setFontSize(9.5)
      doc.setTextColor(30, 41, 59)

      if (q.question_type === "mcq" && q.paper_data.options) {
        const opts = q.paper_data.options.map((o) => toPdfText(o))
        const singleCol = opts.some((o) => o.length > 40)
        y += 2
        if (singleCol) {
          for (let i = 0; i < opts.length; i++) {
            const label = `${String.fromCharCode(65 + i)}. ${opts[i]}`
            const lines = doc.splitTextToSize(label, bodyW - 7)
            ensureSpace(lines.length * 4.5 + 2)
            doc.setDrawColor(100, 116, 139)
            doc.setLineWidth(0.3)
            doc.circle(bodyX + 2.2, y + 1.8, 1.8)
            doc.text(lines, bodyX + 6.5, y + 3)
            y += lines.length * 4.5 + 1.8
          }
        } else {
          const halfW = (bodyW - 6) / 2
          for (let i = 0; i < opts.length; i += 2) {
            const leftLines = doc.splitTextToSize(`${String.fromCharCode(65 + i)}. ${opts[i]}`, halfW - 6)
            const rightText = opts[i + 1] !== undefined ? `${String.fromCharCode(65 + i + 1)}. ${opts[i + 1]}` : ""
            const rightLines = rightText ? doc.splitTextToSize(rightText, halfW - 6) : []
            const rowH = Math.max(leftLines.length, rightLines.length, 1) * 4.5 + 2
            ensureSpace(rowH)

            doc.setDrawColor(100, 116, 139)
            doc.setLineWidth(0.3)
            doc.circle(bodyX + 2.2, y + 1.8, 1.8)
            doc.text(leftLines, bodyX + 6.2, y + 3)

            if (rightLines.length > 0) {
              const rx = bodyX + halfW + 6
              doc.circle(rx + 2.2, y + 1.8, 1.8)
              doc.text(rightLines, rx + 6.2, y + 3)
            }
            y += rowH
          }
        }
      } else if (q.question_type === "truefalse") {
        ensureSpace(8)
        y += 2.5
        doc.setDrawColor(71, 85, 105)
        doc.setLineWidth(0.35)
        doc.rect(bodyX, y, 4.2, 4.2)
        doc.setFont("helvetica", "bold")
        doc.text("True", bodyX + 6, y + 3.4)
        doc.rect(bodyX + 32, y, 4.2, 4.2)
        doc.text("False", bodyX + 38, y + 3.4)
        y += 7.5
      } else if (q.question_type === "fill") {
        ensureSpace(8)
        y += 3
        doc.setTextColor(51, 65, 85)
        doc.text("Answer:  __________________________________________________", bodyX, y + 3)
        y += 7
      } else if (q.question_type === "matching" && q.paper_data.left_items && q.paper_data.right_items) {
        const lefts = q.paper_data.left_items
        const rights = q.paper_data.right_items
        const colAW = bodyW * 0.43
        const colMW = bodyW * 0.14
        const colBW = bodyW - colAW - colMW

        y += 2
        ensureSpace(14)
        // Table header
        doc.setFillColor(248, 250, 252)
        doc.setDrawColor(203, 213, 225)
        doc.setLineWidth(0.3)
        doc.rect(bodyX, y, bodyW, 6.5, "FD")
        doc.line(bodyX + colAW, y, bodyX + colAW, y + 6.5)
        doc.line(bodyX + colAW + colMW, y, bodyX + colAW + colMW, y + 6.5)
        doc.setFont("helvetica", "bold")
        doc.setFontSize(8.5)
        doc.text("Column A", bodyX + 2.5, y + 4.5)
        doc.text("Match", bodyX + colAW + colMW / 2, y + 4.5, { align: "center" })
        doc.text("Column B", bodyX + colAW + colMW + 2.5, y + 4.5)
        y += 6.5

        doc.setFont("helvetica", "normal")
        doc.setFontSize(9)
        for (let i = 0; i < lefts.length; i++) {
          const lLines = doc.splitTextToSize(`${i + 1}. ${toPdfText(lefts[i])}`, colAW - 4)
          const rLines = doc.splitTextToSize(`${String.fromCharCode(65 + i)}. ${toPdfText(rights[i] || "")}`, colBW - 4)
          const rowH = Math.max(lLines.length, rLines.length, 1) * 4.4 + 3
          ensureSpace(rowH)
          doc.setDrawColor(203, 213, 225)
          doc.rect(bodyX, y, bodyW, rowH)
          doc.line(bodyX + colAW, y, bodyX + colAW, y + rowH)
          doc.line(bodyX + colAW + colMW, y, bodyX + colAW + colMW, y + rowH)
          doc.text(lLines, bodyX + 2.5, y + 4.3)
          doc.text("____", bodyX + colAW + colMW / 2, y + 4.3, { align: "center" })
          doc.text(rLines, bodyX + colAW + colMW + 2.5, y + 4.3)
          y += rowH
        }
        y += 2
      } else if (q.question_type === "reorder" && q.paper_data.items) {
        y += 2
        for (const item of q.paper_data.items) {
          const lines = doc.splitTextToSize(toPdfText(item), bodyW - 9)
          const rowH = Math.max(6, lines.length * 4.5 + 1.5)
          ensureSpace(rowH)
          doc.setDrawColor(71, 85, 105)
          doc.setLineWidth(0.35)
          doc.rect(bodyX, y + 0.3, 4.8, 4.8)
          doc.text(lines, bodyX + 7.5, y + 3.8)
          y += rowH + 0.8
        }
      }

      // Subtle divider between questions
      y += 2
      doc.setDrawColor(226, 232, 240)
      doc.setLineWidth(0.2)
      doc.line(marginX, y, marginX + contentWidth, y)
      y += 3.5
    }
  } else {
    // ── Marking Scheme (Answer Key) ──
    doc.setFont("helvetica", "bold")
    doc.setFontSize(8.5)
    const subLines = doc.splitTextToSize(`${toPdfText(paper.subtitle).toUpperCase()} - MARKING SCHEME`, contentWidth - 10)
    doc.setFontSize(15)
    const titleLines = doc.splitTextToSize(`${toPdfText(paper.title)} (Answer Key)`, contentWidth - 10)
    doc.setFont("helvetica", "normal")
    doc.setFontSize(8.5)
    const metaLines = doc.splitTextToSize(`Units covered: ${unitNames}  |  Total Marks: ${paper.total_marks}`, contentWidth - 10)

    const boxH = 8 + subLines.length * 4 + titleLines.length * 6.5 + metaLines.length * 4
    doc.setDrawColor(30, 41, 59)
    doc.setLineWidth(0.6)
    doc.roundedRect(marginX, y, contentWidth, boxH, 2.5, 2.5)

    let innerY = y + 6
    doc.setTextColor(71, 85, 105)
    doc.setFont("helvetica", "bold")
    doc.setFontSize(8.5)
    doc.text(subLines, marginX + 5, innerY)
    innerY += subLines.length * 4 + 2

    doc.setTextColor(15, 23, 42)
    doc.setFontSize(15)
    doc.text(titleLines, marginX + 5, innerY)
    innerY += titleLines.length * 6.5

    doc.setTextColor(71, 85, 105)
    doc.setFont("helvetica", "normal")
    doc.setFontSize(8.5)
    doc.text(metaLines, marginX + 5, innerY)

    y += boxH + 6

    // Columns summing to contentWidth (182mm)
    const cols = [
      { label: "Q#", w: 10 },
      { label: "Q. ID", w: 16 },
      { label: "Unit", w: 38 },
      { label: "Type", w: 24 },
      { label: "Correct Answer", w: 82 },
      { label: "Marks", w: 12 },
    ]

    const drawKeyTableHeader = () => {
      doc.setFillColor(241, 245, 249)
      doc.setDrawColor(203, 213, 225)
      doc.setLineWidth(0.3)
      doc.rect(marginX, y, contentWidth, 7, "FD")
      doc.setFont("helvetica", "bold")
      doc.setFontSize(8.5)
      doc.setTextColor(30, 41, 59)
      let cx = marginX
      for (const c of cols) {
        if (cx > marginX) doc.line(cx, y, cx, y + 7)
        const tx = c.label === "Marks" ? cx + c.w / 2 : cx + 2
        doc.text(c.label, tx, y + 4.8, c.label === "Marks" ? { align: "center" } : undefined)
        cx += c.w
      }
      y += 7
    }

    drawKeyTableHeader()

    for (let idx = 0; idx < paper.questions.length; idx++) {
      const q = paper.questions[idx]
      doc.setFont("helvetica", "normal")
      doc.setFontSize(8.5)

      const unitLines = doc.splitTextToSize(toPdfText(q.unit_name), cols[2].w - 3.5)
      const typeLines = doc.splitTextToSize(toPdfText(TYPE_LABELS[q.question_type] || q.question_type), cols[3].w - 3.5)
      doc.setFont("helvetica", "bold")
      const ansLines = doc.splitTextToSize(toPdfText(q.answer_key), cols[4].w - 3.5)

      const lineCount = Math.max(unitLines.length, typeLines.length, ansLines.length, 1)
      const rowH = lineCount * 4.1 + 3.2

      if (y + rowH > maxY) {
        doc.addPage()
        y = marginTop
        drawKeyTableHeader()
      }

      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252)
        doc.rect(marginX, y, contentWidth, rowH, "F")
      }
      doc.setDrawColor(203, 213, 225)
      doc.setLineWidth(0.25)
      doc.rect(marginX, y, contentWidth, rowH)

      let cx = marginX
      for (let ci = 1; ci < cols.length; ci++) {
        cx += cols[ci - 1].w
        doc.line(cx, y, cx, y + rowH)
      }

      const textY = y + 4.4
      let x = marginX

      doc.setFont("helvetica", "bold")
      doc.setTextColor(15, 23, 42)
      doc.text(String(q.number), x + 2, textY)
      x += cols[0].w

      doc.setFont("helvetica", "normal")
      doc.setTextColor(100, 116, 139)
      doc.text(`#${q.id}`, x + 2, textY)
      x += cols[1].w

      doc.setTextColor(51, 65, 85)
      doc.text(unitLines, x + 2, textY)
      x += cols[2].w

      doc.text(typeLines, x + 2, textY)
      x += cols[3].w

      doc.setFont("helvetica", "bold")
      doc.setTextColor(6, 95, 70)
      doc.text(ansLines, x + 2, textY)
      x += cols[4].w

      doc.setTextColor(15, 23, 42)
      doc.text(String(q.marks), x + cols[5].w / 2, textY, { align: "center" })

      y += rowH
    }
  }

  // ── Page Numbers Footer ──
  const totalPages = doc.getNumberOfPages()
  const footerLeft = `${toPdfText(paper.title)} - ${mode === "paper" ? "Student Paper" : "Answer Key"}`
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p)
    doc.setDrawColor(226, 232, 240)
    doc.setLineWidth(0.25)
    doc.line(marginX, pageHeight - 11.5, pageWidth - marginX, pageHeight - 11.5)
    doc.setFont("helvetica", "normal")
    doc.setFontSize(8)
    doc.setTextColor(100, 116, 139)
    doc.text(footerLeft, marginX, pageHeight - 7.5)
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - marginX, pageHeight - 7.5, { align: "right" })
  }

  const filename = buildTestPaperFilename(paper.title, mode)
  const docTarget = targetDocument || (typeof document !== "undefined" ? document : null)
  if (docTarget) {
    const blob = doc.output("blob")
    const blobUrl = URL.createObjectURL(blob)
    const link = docTarget.createElement("a")
    link.href = blobUrl
    link.download = filename
    docTarget.body.appendChild(link)
    link.click()
    docTarget.body.removeChild(link)
    setTimeout(() => URL.revokeObjectURL(blobUrl), 5000)
  } else {
    doc.save(filename)
  }
}
