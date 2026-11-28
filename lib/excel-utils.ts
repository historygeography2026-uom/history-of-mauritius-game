import ExcelJS from "exceljs"

export interface ExcelQuestion {
  subject: string
  level: number
  type: "mcq" | "matching" | "fill" | "reorder" | "truefalse"
  question: string
  instruction?: string
  imageUrl?: string
  timer: number
  // MCQ fields
  optionA?: string
  optionB?: string
  optionC?: string
  optionD?: string
  correctAnswer?: string
  // Matching fields
  leftItem1?: string
  rightItem1?: string
  leftItem2?: string
  rightItem2?: string
  leftItem3?: string
  rightItem3?: string
  leftItem4?: string
  rightItem4?: string
  // Fill fields (up to 3 accepted answers: pipe-separated in answer or answer2/answer3 columns)
  answer?: string
  answer2?: string
  answer3?: string
  // Reorder fields
  step1?: string
  step2?: string
  step3?: string
  step4?: string
  // True/False fields
  isTrue?: string
}

const EXCEL_MIME_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"

const addWorksheet = (
  workbook: ExcelJS.Workbook,
  name: string,
  rows: Array<Record<string, string | number>>,
  widths: number[]
) => {
  const headers = Array.from(
    rows.reduce((keys, row) => {
      Object.keys(row).forEach((key) => keys.add(key))
      return keys
    }, new Set<string>())
  )

  const worksheet = workbook.addWorksheet(name)
  worksheet.columns = headers.map((header, index) => ({
    header,
    key: header,
    width: widths[index] ?? 20,
  }))

  rows.forEach((row) => worksheet.addRow(row))
  return worksheet
}

const normalizeCellValue = (value: unknown): string | number | boolean => {
  if (value === null || value === undefined) return ""
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return value
  }
  if (value instanceof Date) {
    return value.toISOString()
  }
  if (typeof value === "object") {
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText.map((part: { text?: string }) => part.text ?? "").join("")
    }
    if ("text" in value && typeof value.text === "string") {
      return value.text
    }
    if ("result" in value) {
      return normalizeCellValue(value.result)
    }
    if ("hyperlink" in value && typeof value.hyperlink === "string") {
      return value.hyperlink
    }
  }

  return String(value)
}

export const generateExcelTemplate = async () => {
  const workbook = new ExcelJS.Workbook()

  // Instructions Sheet
  const instructionsData = [
    { Instructions: "📚 Mauritius History & Geography Quiz - Excel Import Guide" },
    { Instructions: "" },
    { Instructions: "HOW TO USE THIS TEMPLATE:" },
    { Instructions: "1. Each sheet contains sample questions for a different question type" },
    { Instructions: "2. Delete the sample questions and add your own" },
    { Instructions: "3. Keep the column headers exactly as they are" },
    { Instructions: "4. Save the file and upload it back to the admin panel" },
    { Instructions: "" },
    { Instructions: "REQUIRED FIELDS FOR ALL QUESTIONS:" },
    { Instructions: "• subject: 'history' or 'geography'" },
    { Instructions: "• level: 1, 2, or 3 (difficulty level)" },
    { Instructions: "• type: 'mcq', 'matching', 'fill', 'reorder', or 'truefalse'" },
    { Instructions: "• question: The question text" },
    { Instructions: "• timer: Time in seconds (default: 30)" },
    { Instructions: "" },
    { Instructions: "OPTIONAL FIELDS:" },
    { Instructions: "• instruction: Custom instruction text displayed to the student (e.g. 'Match each country with its capital')" },
    { Instructions: "• imageUrl: Optional local uploaded image path such as /api/images/your-file.jpg" },
    { Instructions: "" },
    { Instructions: "QUESTION TYPE SPECIFIC FIELDS:" },
    { Instructions: "MCQ: optionA, optionB, optionC, optionD, correctAnswer (must match one option exactly)" },
    { Instructions: "Matching: leftItem1-4, rightItem1-4 (pairs to match)" },
    { Instructions: "Fill: answer (required), optional answer2 & answer3 — or separate up to 3 accepted answers with | e.g. 'South West | southwest | South-west'" },
    { Instructions: "Reorder: step1, step2, step3, step4 (in correct chronological order)" },
    { Instructions: "TrueFalse: isTrue ('True' or 'False')" },
    { Instructions: "" },
    { Instructions: "TIPS:" },
    { Instructions: "• For Fill questions, use _______ (underscores) to mark the blank" },
    { Instructions: "• Upload images in the admin panel first, then paste the returned /api/images/... path" },
    { Instructions: "• You can leave imageUrl empty if no image is needed" },
  ]
  addWorksheet(workbook, "Instructions", instructionsData, [80])

  // MCQ Template
  const mcqData: ExcelQuestion[] = [
    {
      subject: "history",
      level: 1,
      type: "mcq",
      question: "What is the capital of Mauritius?",
      imageUrl: "",
      timer: 30,
      optionA: "Port Louis",
      optionB: "Curepipe",
      optionC: "Rose Hill",
      optionD: "Vacoas",
      correctAnswer: "Port Louis",
    },
    {
      subject: "history",
      level: 1,
      type: "mcq",
      question: "When did Mauritius gain independence?",
      imageUrl: "",
      timer: 30,
      optionA: "1965",
      optionB: "1968",
      optionC: "1970",
      optionD: "1972",
      correctAnswer: "1968",
    },
  ]

  addWorksheet(workbook, "MCQ", mcqData as any, [
    12,
    6,
    8,
    50,
    40,
    6,
    20,
    20,
    20,
    20,
    20,
  ])

  // Matching Template
  const matchingData: ExcelQuestion[] = [
    {
      subject: "history",
      level: 1,
      type: "matching",
      question: "Match the following pairs",
      instruction: "Match each item on the left with its description on the right",
      imageUrl: "",
      timer: 45,
      leftItem1: "Dodo",
      rightItem1: "Extinct bird",
      leftItem2: "Port Louis",
      rightItem2: "Capital city",
      leftItem3: "1968",
      rightItem3: "Independence year",
      leftItem4: "Sega",
      rightItem4: "Traditional dance",
    },
  ]

  addWorksheet(workbook, "Matching", matchingData as any, [
    12,
    6,
    10,
    40,
    30,
    10,
    20,
    20,
    20,
    20,
    20,
    20,
    20,
    20,
  ])

  // Fill in the Blanks Template
  const fillData: ExcelQuestion[] = [
    {
      subject: "history",
      level: 1,
      type: "fill",
      question: "The Dodo bird is _______ and no longer exists.",
      instruction: "Type the missing word to complete the sentence",
      imageUrl: "",
      timer: 30,
      answer: "extinct",
      answer2: "",
      answer3: "",
    },
    {
      subject: "geography",
      level: 1,
      type: "fill",
      question: "Le Morne Brabant is located in the _______ of Mauritius.",
      imageUrl: "",
      timer: 30,
      answer: "South West",
      answer2: "southwest",
      answer3: "South-west",
    },
  ]

  addWorksheet(workbook, "Fill", fillData as any, [
    12,
    6,
    8,
    50,
    40,
    6,
    20,
    18,
    18,
  ])

  // Reorder/Put in Order Template
  const reorderData: ExcelQuestion[] = [
    {
      subject: "history",
      level: 1,
      type: "reorder",
      question: "Arrange the following events in chronological order",
      instruction: "Put these historical events in order from earliest to latest",
      imageUrl: "",
      timer: 45,
      step1: "1638 - Dutch settlement",
      step2: "1715 - French arrival",
      step3: "1810 - British conquest",
      step4: "1968 - Independence",
    },
  ]

  addWorksheet(workbook, "Reorder", reorderData as any, [
    12,
    6,
    10,
    50,
    40,
    6,
    30,
    30,
    30,
    30,
  ])

  // True/False Template
  const trueFalseData: ExcelQuestion[] = [
    {
      subject: "history",
      level: 1,
      type: "truefalse",
      question: "The Dodo bird still exists in Mauritius today.",
      imageUrl: "",
      timer: 25,
      isTrue: "False",
    },
    {
      subject: "geography",
      level: 1,
      type: "truefalse",
      question: "Mauritius is an island in the Indian Ocean.",
      imageUrl: "",
      timer: 25,
      isTrue: "True",
    },
  ]

  addWorksheet(workbook, "TrueFalse", trueFalseData as any, [
    12,
    6,
    12,
    50,
    40,
    6,
    8,
  ])

  const excelBuffer = await workbook.xlsx.writeBuffer()
  const blob = new Blob([excelBuffer], { type: EXCEL_MIME_TYPE })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = "Mauritius_Quiz_Template.xlsx"
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export const parseExcelFile = async (file: File): Promise<ExcelQuestion[]> => {
  const workbook = new ExcelJS.Workbook()
  const data = await file.arrayBuffer()
  await workbook.xlsx.load(data)

  const allQuestions: ExcelQuestion[] = []

  workbook.worksheets.forEach((worksheet) => {
    if (worksheet.name.toLowerCase() === "instructions") {
      return
    }

    // Extract unit from sheet name if sheet is named e.g. "Unit 1", "Grade 5 Unit 2", "Unit 6"
    const sheetNameLower = worksheet.name.toLowerCase()
    let sheetUnit: number | null = null
    const g6Match = sheetNameLower.match(/grade\s*6\s*unit\s*(\d+)/) || sheetNameLower.match(/g6\s*u\s*(\d+)/)
    if (g6Match) {
      sheetUnit = 5 + parseInt(g6Match[1], 10)
    } else {
      const g5Match = sheetNameLower.match(/grade\s*5\s*unit\s*(\d+)/) || sheetNameLower.match(/g5\s*u\s*(\d+)/)
      if (g5Match) {
        sheetUnit = parseInt(g5Match[1], 10)
      } else {
        const uMatch = sheetNameLower.match(/unit\s*(\d+)/)
        if (uMatch) {
          sheetUnit = parseInt(uMatch[1], 10)
        }
      }
    }

    // Extract question type from sheet name if sheet is named e.g. "MCQ", "Matching", "Fill", "Reorder", "TrueFalse"
    let sheetType: string | null = null
    if (sheetNameLower.includes("mcq") || sheetNameLower.includes("multiple")) sheetType = "mcq"
    else if (sheetNameLower.includes("match")) sheetType = "matching"
    else if (sheetNameLower.includes("fill") || sheetNameLower.includes("blank")) sheetType = "fill"
    else if (sheetNameLower.includes("order") || sheetNameLower.includes("reorder")) sheetType = "reorder"
    else if (sheetNameLower.includes("true") || sheetNameLower.includes("tf")) sheetType = "truefalse"

    const headerCount = Math.max(worksheet.columnCount, worksheet.getRow(1).cellCount)
    const headers = Array.from({ length: headerCount }, (_, index) => {
      const headerValue = normalizeCellValue(worksheet.getRow(1).getCell(index + 1).value)
      return typeof headerValue === "string" ? headerValue.trim() : String(headerValue).trim()
    })

    for (let rowIndex = 2; rowIndex <= worksheet.rowCount; rowIndex++) {
      const row = worksheet.getRow(rowIndex)
      const rowData: Record<string, string | number | boolean> = {}
      let hasValues = false

      headers.forEach((header, index) => {
        if (!header) {
          return
        }

        const cellValue = normalizeCellValue(row.getCell(index + 1).value)
        if (cellValue === "") {
          return
        }

        rowData[header] = cellValue

        // Normalize header to canonical lowercase alphanumeric key (e.g. "Unit No" -> "unitno", "Option A" -> "optiona")
        const canonKey = header.toLowerCase().replace(/[^a-z0-9]/g, "")
        if (canonKey && !(canonKey in rowData)) {
          rowData[canonKey] = cellValue
        }

        hasValues = true
      })

      if (hasValues) {
        // Fallback type and unit from worksheet name if not present in row data
        if (sheetType && !rowData.type && !rowData.question_type && !rowData.questiontype) {
          rowData.type = sheetType
        }
        if (sheetUnit && !rowData.unit && !rowData.unitno && !rowData.unit_no && !rowData.level) {
          rowData.unit = sheetUnit
        }

        allQuestions.push(rowData as unknown as ExcelQuestion)
      }
    }
  })

  return allQuestions
}

export interface ValidationError {
  row: number
  field: string
  message: string
  question?: string
}

export interface ValidationResult {
  isValid: boolean
  errors: ValidationError[]
  warnings: ValidationError[]
  validQuestions: ExcelQuestion[]
  skippedCount: number
}

const VALID_SUBJECTS = ['history', 'geography']
const VALID_TYPES = ['mcq', 'matching', 'fill', 'reorder', 'truefalse']
const VALID_LEVELS = [1, 2, 3]

// Helper to safely convert any value to trimmed string
const toStr = (val: any): string => {
  if (val === null || val === undefined) return ''
  return String(val).trim()
}

// Helper to check if a value is empty
const isEmpty = (val: any): boolean => {
  return toStr(val) === ''
}

const isAllowedImageUrl = (val: any): boolean => {
  const text = toStr(val)
  return text === '' || text.startsWith('/api/images/')
}

export const validateExcelQuestions = (questions: ExcelQuestion[]): ValidationResult => {
  const errors: ValidationError[] = []
  const warnings: ValidationError[] = []
  const validQuestions: ExcelQuestion[] = []
  let skippedCount = 0

  questions.forEach((q, index) => {
    const row = index + 2 // Excel row (1-indexed + header row)
    const questionPreview = toStr(q.question).substring(0, 30) || 'Empty'
    let hasError = false

    // Required field validation
    if (isEmpty(q.subject)) {
      errors.push({ row, field: 'subject', message: 'Subject field is empty. You must specify a subject (e.g., History, Geography, Culture, Economy, Technology). This field cannot be left blank.', question: questionPreview })
      hasError = true
    } else if (!VALID_SUBJECTS.includes(toStr(q.subject).toLowerCase())) {
      errors.push({ row, field: 'subject', message: `Subject "${q.subject}" is not recognized. Please use 'history' or 'geography'. Check for typos or extra spaces.`, question: questionPreview })
      hasError = true
    }

    if (!q.level || !VALID_LEVELS.includes(Number(q.level))) {
      errors.push({ row, field: 'level', message: `Level "${q.level}" is invalid. Difficulty level must be 1 (Easy), 2 (Medium), or 3 (Hard). Make sure the cell contains only a number without any text.`, question: questionPreview })
      hasError = true
    }

    if (isEmpty(q.type)) {
      errors.push({ row, field: 'type', message: 'Question Type field is empty. You must specify the type of question (mcq, matching, fill, reorder, or truefalse). This field cannot be left blank.', question: questionPreview })
      hasError = true
    } else if (!VALID_TYPES.includes(toStr(q.type).toLowerCase())) {
      errors.push({ row, field: 'type', message: `Question type "${q.type}" is not recognized. Use one of these types: ${VALID_TYPES.join(', ')}. Type must match the corresponding Excel sheet.`, question: questionPreview })
      hasError = true
    }

    if (isEmpty(q.question)) {
      errors.push({ row, field: 'question', message: 'Question text field is empty. You must provide the actual question that students will answer. This field cannot be left blank.', question: questionPreview })
      hasError = true
    }

    if (!isAllowedImageUrl(q.imageUrl)) {
      errors.push({ row, field: 'imageUrl', message: 'Image URL must be a local uploaded image path such as /api/images/example.jpg. External http/https image URLs are not allowed.', question: questionPreview })
      hasError = true
    }

    // Type-specific validation
    const type = toStr(q.type).toLowerCase()

    if (type === 'mcq') {
      if (isEmpty(q.optionA)) {
        errors.push({ row, field: 'optionA', message: 'Option A is missing. Multiple Choice questions require all four options (A, B, C, D). Please enter the text for Option A.', question: questionPreview })
        hasError = true
      }
      if (isEmpty(q.optionB)) {
        errors.push({ row, field: 'optionB', message: 'Option B is missing. Multiple Choice questions require all four options (A, B, C, D). Please enter the text for Option B.', question: questionPreview })
        hasError = true
      }
      if (isEmpty(q.optionC)) {
        errors.push({ row, field: 'optionC', message: 'Option C is missing. Multiple Choice questions require all four options (A, B, C, D). Please enter the text for Option C.', question: questionPreview })
        hasError = true
      }
      if (isEmpty(q.optionD)) {
        errors.push({ row, field: 'optionD', message: 'Option D is missing. Multiple Choice questions require all four options (A, B, C, D). Please enter the text for Option D.', question: questionPreview })
        hasError = true
      }
      if (isEmpty(q.correctAnswer)) {
        errors.push({ row, field: 'correctAnswer', message: 'Correct Answer field is empty. You must specify which option (A, B, C, or D) is the correct answer for this MCQ.', question: questionPreview })
        hasError = true
      } else {
        // Check if correctAnswer matches one of the options
        const options = [toStr(q.optionA), toStr(q.optionB), toStr(q.optionC), toStr(q.optionD)]
        if (!options.includes(toStr(q.correctAnswer))) {
          errors.push({ row, field: 'correctAnswer', message: `Correct Answer "${q.correctAnswer}" does not match any option. Make sure the correct answer text exactly matches one of the four options (A, B, C, D). Check for typos or extra spaces.`, question: questionPreview })
          hasError = true
        }
      }
    }

    if (type === 'matching') {
      let pairCount = 0
      if (!isEmpty(q.leftItem1) && !isEmpty(q.rightItem1)) pairCount++
      if (!isEmpty(q.leftItem2) && !isEmpty(q.rightItem2)) pairCount++
      if (!isEmpty(q.leftItem3) && !isEmpty(q.rightItem3)) pairCount++
      if (!isEmpty(q.leftItem4) && !isEmpty(q.rightItem4)) pairCount++
      
      if (pairCount < 2) {
        errors.push({ row, field: 'matching pairs', message: `Only ${pairCount} complete pair(s) found. Matching questions require at least 2 complete pairs (with both left and right items). Add more item pairs to reach the minimum requirement.`, question: questionPreview })
        hasError = true
      }
      
      // Check for incomplete pairs
      if ((!isEmpty(q.leftItem1) && isEmpty(q.rightItem1)) || (isEmpty(q.leftItem1) && !isEmpty(q.rightItem1))) {
        warnings.push({ row, field: 'pair 1', message: 'Pair 1 is incomplete: either the left item or right item is missing. Both sides must have values to create a complete matching pair.', question: questionPreview })
      }
      if ((!isEmpty(q.leftItem2) && isEmpty(q.rightItem2)) || (isEmpty(q.leftItem2) && !isEmpty(q.rightItem2))) {
        warnings.push({ row, field: 'pair 2', message: 'Pair 2 is incomplete: either the left item or right item is missing. Both sides must have values to create a complete matching pair.', question: questionPreview })
      }
      if ((!isEmpty(q.leftItem3) && isEmpty(q.rightItem3)) || (isEmpty(q.leftItem3) && !isEmpty(q.rightItem3))) {
        warnings.push({ row, field: 'pair 3', message: 'Pair 3 is incomplete: either the left item or right item is missing. Both sides must have values to create a complete matching pair.', question: questionPreview })
      }
      if ((!isEmpty(q.leftItem4) && isEmpty(q.rightItem4)) || (isEmpty(q.leftItem4) && !isEmpty(q.rightItem4))) {
        warnings.push({ row, field: 'pair 4', message: 'Pair 4 is incomplete: either the left item or right item is missing. Both sides must have values to create a complete matching pair.', question: questionPreview })
      }
    }

    if (type === 'fill') {
      if (isEmpty(q.answer)) {
        errors.push({ row, field: 'answer', message: 'Answer field is empty. You must provide the correct word or phrase that fills the blank in the question. This field cannot be left blank.', question: questionPreview })
        hasError = true
      }
      // Check if question contains blank marker
      if (q.question && !toStr(q.question).includes('_')) {
        warnings.push({ row, field: 'question', message: 'Question is missing a blank marker. "Fill in the Blanks" questions should contain one or more blank markers (underscores like _______) to indicate where students should fill in the missing word.', question: questionPreview })
      }
    }

    if (type === 'reorder') {
      let stepCount = 0
      if (!isEmpty(q.step1)) stepCount++
      if (!isEmpty(q.step2)) stepCount++
      if (!isEmpty(q.step3)) stepCount++
      if (!isEmpty(q.step4)) stepCount++
      
      if (stepCount < 2) {
        errors.push({ row, field: 'steps', message: `Only ${stepCount} step(s) found. Reorder questions require at least 2 steps for students to arrange. Add more steps (Step 1, Step 2, etc.) to create a valid reorder question.`, question: questionPreview })
        hasError = true
      }
    }

    if (type === 'truefalse') {
      const isTrueVal = toStr(q.isTrue).toLowerCase()
      if (isTrueVal !== 'true' && isTrueVal !== 'false') {
        errors.push({ row, field: 'isTrue', message: `The isTrue field contains "${q.isTrue}", which is invalid. For True/False questions, this field must contain either "True" or "False" (case-insensitive). Check for typos or extra spaces.`, question: questionPreview })
        hasError = true
      }
    }

    // Timer validation (warning only)
    if (q.timer && (Number(q.timer) < 10 || Number(q.timer) > 120)) {
      warnings.push({ row, field: 'timer', message: `Timer ${q.timer}s seems unusual (recommended: 10-120 seconds)`, question: questionPreview })
    }

    if (!hasError) {
      // Normalize the question data - convert all values to strings where needed
      validQuestions.push({
        ...q,
        subject: toStr(q.subject).toLowerCase(),
        type: toStr(q.type).toLowerCase() as ExcelQuestion['type'],
        level: Number(q.level),
        timer: Number(q.timer) || 30,
        question: toStr(q.question),
        instruction: toStr(q.instruction),
        optionA: toStr(q.optionA),
        optionB: toStr(q.optionB),
        optionC: toStr(q.optionC),
        optionD: toStr(q.optionD),
        correctAnswer: toStr(q.correctAnswer),
        answer: toStr(q.answer),
        isTrue: toStr(q.isTrue),
        step1: toStr(q.step1),
        step2: toStr(q.step2),
        step3: toStr(q.step3),
        step4: toStr(q.step4),
        leftItem1: toStr(q.leftItem1),
        rightItem1: toStr(q.rightItem1),
        leftItem2: toStr(q.leftItem2),
        rightItem2: toStr(q.rightItem2),
        leftItem3: toStr(q.leftItem3),
        rightItem3: toStr(q.rightItem3),
        leftItem4: toStr(q.leftItem4),
        rightItem4: toStr(q.rightItem4),
        imageUrl: toStr(q.imageUrl),
      })
    } else {
      skippedCount++
    }
  })

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
    validQuestions,
    skippedCount
  }
}
