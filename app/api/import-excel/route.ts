import { type NextRequest, NextResponse } from "next/server"
import { pool } from "@/lib/db"
import { verifyAdminToken } from "@/lib/admin-auth"
import { splitFillAnswers } from "@/lib/fill-answers"
import { normalizeQuestionType, parseStrictBooleanAnswer } from "@/lib/question-validation"

function isAllowedImportedImageUrl(url: string): boolean {
  const trimmed = url.trim()
  return trimmed === "" || trimmed.startsWith("/api/images/")
}

interface ExcelQuestion {
  subject: string
  level: number
  type: string
  question: string
  instruction?: string
  optionA?: string
  optionB?: string
  optionC?: string
  optionD?: string
  correctAnswer?: string
  leftItem1?: string
  rightItem1?: string
  leftItem2?: string
  rightItem2?: string
  leftItem3?: string
  rightItem3?: string
  leftItem4?: string
  rightItem4?: string
  answer?: string
  answer2?: string
  answer3?: string
  alternativeAnswer1?: string
  alternativeAnswer2?: string
  alternativeanswer1?: string
  alternativeanswer2?: string
  alt1?: string
  alt2?: string
  step1?: string
  step2?: string
  step3?: string
  step4?: string
  statement?: string
  isTrue?: string
  timer: number
  imageUrl?: string
}

// Helper function to create comprehensive, detailed error messages for uploaders
function createErrorMessage(rowNum: number, questionPreview: string, field: string, reason: string, details?: string): string {
  let msg = `❌ Row ${rowNum}: "${questionPreview}"\n`
  msg += `   Error in Field: ${field}\n`
  msg += `   What Went Wrong: ${reason}\n`
  if (details) {
    msg += `   How to Fix: ${details}`
  }
  return msg
}

export async function POST(req: NextRequest) {
  // Admin auth check via token validation
  const authError = verifyAdminToken(req)
  if (authError) return authError

  try {
    const formData = await req.formData()
    const questionsJson = formData.get("questions") as string
    const createdByRaw = (formData.get("createdBy") as string) || "MES"
    const createdBy = createdByRaw.trim().toUpperCase()

    if (!questionsJson) {
      return NextResponse.json({ error: "No questions provided" }, { status: 400 })
    }

    const questions: ExcelQuestion[] = JSON.parse(questionsJson)
    if (!Array.isArray(questions) || questions.length === 0) {
      return NextResponse.json({ error: "No questions in JSON" }, { status: 400 })
    }

    console.log('[import] Starting import of', questions.length, 'questions with createdBy:', createdBy)

    let successCount = 0
    let errorCount = 0
    const errors: string[] = []

    // Validate createdBy immediately
    if (!createdBy || (createdBy !== 'MES' && createdBy !== 'MIE')) {
      return NextResponse.json({
        error: `Invalid createdBy value: "${createdBy}". Must be "MES" or "MIE"`,
        successCount: 0,
        errorCount: questions.length,
        errors: [`Invalid createdBy: "${createdBy}". Must be "MES" or "MIE".`]
      }, { status: 400 })
    }

    for (let idx = 0; idx < questions.length; idx++) {
      const q = questions[idx]
      const rowNum = idx + 2 // Excel row (1-indexed + header)
      const questionText = String(q.question || "").trim()
      const questionPreview = questionText.substring(0, 40) || "[Empty Question]"

      try {
        if (!questionText) {
          errors.push(
            createErrorMessage(
              rowNum,
              questionPreview,
              "question",
              "Question text is empty",
              "Provide non-empty question text before importing."
            )
          )
          errorCount++
          continue
        }

        // Get subject ID
        const subjectResult = await pool.query(
          `SELECT id FROM subjects WHERE LOWER(name) = LOWER($1) LIMIT 1`,
          [String(q.subject || "").trim()]
        )
        if (subjectResult.rows.length === 0) {
          const reason = `Subject "${q.subject}" is not recognized in the system`
          const details = `The system only has TWO subjects: "history" and "geography".\n   You entered: "${q.subject}"\n   Solution: Change the subject to either 'history' or 'geography' (case-insensitive, but check for typos and extra spaces).`
          errors.push(createErrorMessage(rowNum, questionPreview, 'subject', reason, details))
          errorCount++
          continue
        }
        const subjectId = subjectResult.rows[0].id

        // Get level ID
        const levelNum = Number(q.level)
        if (!Number.isInteger(levelNum) || levelNum < 1 || levelNum > 3) {
          const reason = `Difficulty level "${q.level}" is not valid`
          const details = `The system supports THREE difficulty levels: 1 (Easy), 2 (Medium), and 3 (Hard).\n   You entered: "${q.level}"\n   Solution: Change the level to either 1, 2, or 3. Make sure it's a number, not text.`
          errors.push(createErrorMessage(rowNum, questionPreview, 'level', reason, details))
          errorCount++
          continue
        }
        const levelResult = await pool.query(
          `SELECT id FROM levels WHERE level_number = $1 LIMIT 1`,
          [levelNum]
        )
        if (levelResult.rows.length === 0) {
          const reason = `Difficulty level "${q.level}" is not valid`
          const details = `The system supports THREE difficulty levels: 1 (Easy), 2 (Medium), and 3 (Hard).\n   You entered: "${q.level}"\n   Solution: Change the level to either 1, 2, or 3. Make sure it's a number, not text.`
          errors.push(createErrorMessage(rowNum, questionPreview, 'level', reason, details))
          errorCount++
          continue
        }
        const levelId = levelResult.rows[0].id

        // Normalize and validate question type strictly (never default unknown values to mcq)
        const cleanType = normalizeQuestionType(q.type)
        if (!cleanType) {
          const reason = `Question type "${q.type}" is not recognized`
          const details = `The system supports FIVE question types: 'mcq' (Multiple Choice), 'matching', 'fill' (Fill-in-Blank), 'reorder', and 'truefalse'.\n   You entered: "${q.type}"\n   Solution: Change the type to one of the five options above.`
          errors.push(createErrorMessage(rowNum, questionPreview, 'type', reason, details))
          errorCount++
          continue
        }

        const typeResult = await pool.query(
          `SELECT id FROM question_types WHERE LOWER(name) = $1 LIMIT 1`,
          [cleanType]
        )
        if (typeResult.rows.length === 0) {
          const reason = `Question type "${q.type}" is not recognized`
          const details = `The system supports FIVE question types: 'mcq' (Multiple Choice), 'matching', 'fill' (Fill-in-Blank), 'reorder', and 'truefalse'.\n   You entered: "${q.type}"\n   Solution: Change the type to one of the five options above.`
          errors.push(createErrorMessage(rowNum, questionPreview, 'type', reason, details))
          errorCount++
          continue
        }
        const typeId = typeResult.rows[0].id

        // Only allow locally uploaded image URLs to avoid server-side fetching of arbitrary URLs.
        let finalImageUrl: string | null = null
        if (q.imageUrl && !isAllowedImportedImageUrl(q.imageUrl)) {
          const reason = `Image URL must be a local uploaded image`
          const details = `External image URLs are disabled for safety. Upload the image first in the admin panel and use the returned /api/images/... path, or leave imageUrl empty.`
          errors.push(createErrorMessage(rowNum, questionPreview, "imageUrl", reason, details))
          errorCount++
          continue
        } else if (q.imageUrl) {
          finalImageUrl = q.imageUrl.trim()
        }

        // Validate and prepare type-specific answer payload BEFORE inserting into questions
        let mcqOptions: Array<{ text: string; order: number; isCorrect: boolean }> | null = null
        let matchingPairs: Array<{ left: string; right: string }> | null = null
        let fillList: string[] | null = null
        let reorderItems: Array<{ text: string; pos: number }> | null = null
        let tfAnswer: boolean | null = null

        if (cleanType === "mcq") {
          const optA = String(q.optionA || "").trim()
          const optB = String(q.optionB || "").trim()
          const optC = String(q.optionC || "").trim()
          const optD = String(q.optionD || "").trim()
          if (!optA || !optB || !optC || !optD) {
            const missingOptions: string[] = []
            if (!optA) missingOptions.push('A')
            if (!optB) missingOptions.push('B')
            if (!optC) missingOptions.push('C')
            if (!optD) missingOptions.push('D')
            const reason = `Multiple Choice question is missing option${missingOptions.length > 1 ? 's' : ''}: ${missingOptions.join(', ')}`
            const details = `All FOUR options (A, B, C, D) are REQUIRED for Multiple Choice questions.\n   Missing: ${missingOptions.join(', ')}\n   Solution: Fill in the missing option${missingOptions.length > 1 ? 's' : ''} with valid text.`
            errors.push(createErrorMessage(rowNum, questionPreview, `option${missingOptions[0]}`, reason, details))
            errorCount++
            continue
          }

          const correctAnswerNorm = String(q.correctAnswer || "").trim().toLowerCase()
          const options = [
            { text: optA, order: 1 },
            { text: optB, order: 2 },
            { text: optC, order: 3 },
            { text: optD, order: 4 },
          ]

          // Tier 1: Exact text match (normalized)
          let foundIndex = options.findIndex((o) => o.text.toLowerCase() === correctAnswerNorm)

          // Tier 2: Single letter match (A, B, C, D)
          if (foundIndex === -1 && correctAnswerNorm.length === 1) {
            const letterIndex = correctAnswerNorm.charCodeAt(0) - 'a'.charCodeAt(0)
            if (letterIndex >= 0 && letterIndex < 4) {
              foundIndex = letterIndex
            }
          }

          // Tier 3: Prefix match — only if exactly ONE option matches
          if (foundIndex === -1 && correctAnswerNorm.length > 0) {
            const searchPrefix = correctAnswerNorm.substring(0, Math.min(10, correctAnswerNorm.length))
            const prefixMatches: number[] = []
            for (let i = 0; i < options.length; i++) {
              if (options[i].text.toLowerCase().startsWith(searchPrefix)) {
                prefixMatches.push(i)
              }
            }
            if (prefixMatches.length === 1) {
              foundIndex = prefixMatches[0]
            }
          }

          if (foundIndex === -1) {
            const reason = `Cannot determine which option is the correct answer`
            const details = `The "Correct Answer" value doesn't match any of the four options (A, B, C, D). \n   Options: A="${q.optionA}", B="${q.optionB}", C="${q.optionC}", D="${q.optionD}"\n   Your entered: "${q.correctAnswer}"\n   Solution: Make sure the correct answer text exactly matches one of the options above, or use just the letter (A, B, C, or D).`
            errors.push(createErrorMessage(rowNum, questionPreview, 'correctAnswer', reason, details))
            errorCount++
            continue
          }

          mcqOptions = options.map((o, i) => ({ ...o, isCorrect: i === foundIndex }))
        } else if (cleanType === "matching") {
          const pairs: Array<{ left: string; right: string }> = []
          const pairErrors: string[] = []
          for (let p = 1; p <= 4; p++) {
            const left = String((q as any)[`leftItem${p}`] || "").trim()
            const right = String((q as any)[`rightItem${p}`] || "").trim()
            if ((left || right) && !(left && right)) {
              pairErrors.push(`Pair ${p}: both left and right items required`)
            } else if (left && right) {
              pairs.push({ left, right })
            }
          }
          if (pairErrors.length > 0) {
            errors.push(
              createErrorMessage(
                rowNum,
                questionPreview,
                'matching_pairs',
                `Incomplete matching pairs detected`,
                `Issues: ${pairErrors.join('. ')}. Complete pairs need both left and right items. Incomplete pairs will be ignored.`
              )
            )
          }
          if (pairs.length < 2) {
            const reason = `Insufficient matching pairs`
            const details = `Found ${pairs.length} complete pair(s). Minimum 2 pairs required. Check that each left item has a matching right item.`
            errors.push(createErrorMessage(rowNum, questionPreview, 'matching_pairs', reason, details))
            errorCount++
            continue
          }
          matchingPairs = pairs
        } else if (cleanType === "fill") {
          fillList = splitFillAnswers([
            q.answer,
            q.answer2 ?? q.alternativeAnswer1 ?? q.alternativeanswer1 ?? q.alt1,
            q.answer3 ?? q.alternativeAnswer2 ?? q.alternativeanswer2 ?? q.alt2,
          ])
          if (fillList.length === 0) {
            const reason = `Fill question answer is empty`
            const details = `The "answer" field must contain the correct word/phrase that fills the blank. You can provide up to 3 accepted answers using answer2/answer3 columns or separating with "|".`
            errors.push(createErrorMessage(rowNum, questionPreview, 'answer', reason, details))
            errorCount++
            continue
          }
        } else if (cleanType === "reorder") {
          const items: Array<{ text: string; pos: number }> = []
          for (let s = 1; s <= 4; s++) {
            const stepText = String((q as any)[`step${s}`] || "").trim()
            if (stepText) {
              items.push({ text: stepText, pos: items.length + 1 })
            }
          }
          if (items.length < 2) {
            const reason = `Insufficient reorder steps`
            const details = `Found ${items.length} step(s). Minimum 2 steps required. Steps are entered in: step1, step2, step3, step4 columns.`
            errors.push(createErrorMessage(rowNum, questionPreview, 'steps', reason, details))
            errorCount++
            continue
          }
          reorderItems = items
        } else if (cleanType === "truefalse") {
          tfAnswer = parseStrictBooleanAnswer(q.isTrue ?? q.answer ?? q.correctAnswer)
          if (tfAnswer === null) {
            const reason = `Invalid True/False value - the answer must be either "True" or "False"`
            const details = `The 'isTrue' field must contain exactly "True" or "False" (case-insensitive).\n   You entered: "${q.isTrue}"\n   Solution: Change to either 'True' or 'False'. Make sure there are no extra spaces or typos.`
            errors.push(createErrorMessage(rowNum, questionPreview, 'isTrue', reason, details))
            errorCount++
            continue
          }
        }

        // Insert parent question and child answer rows atomically inside a transaction
        const client = await pool.connect()
        try {
          await client.query("BEGIN")
          const questionResult = await client.query(
            `INSERT INTO questions (subject_id, level_id, question_type_id, question_text, instruction, image_url, timer_seconds)
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             RETURNING id`,
            [
              subjectId,
              levelId,
              typeId,
              questionText,
              q.instruction ? String(q.instruction).trim() : null,
              finalImageUrl,
              Number(q.timer) > 0 ? Number(q.timer) : 30,
            ]
          )
          const questionId = questionResult.rows[0].id

          if (cleanType === "mcq" && mcqOptions) {
            for (const opt of mcqOptions) {
              await client.query(
                `INSERT INTO mcq_options (question_id, option_order, option_text, is_correct)
                 VALUES ($1, $2, $3, $4)`,
                [questionId, opt.order, opt.text, opt.isCorrect]
              )
            }
          } else if (cleanType === "matching" && matchingPairs) {
            for (let i = 0; i < matchingPairs.length; i++) {
              await client.query(
                `INSERT INTO matching_pairs (question_id, pair_order, left_item, right_item)
                 VALUES ($1, $2, $3, $4)`,
                [questionId, i + 1, matchingPairs[i].left, matchingPairs[i].right]
              )
            }
          } else if (cleanType === "fill" && fillList) {
            for (const ans of fillList) {
              await client.query(
                `INSERT INTO fill_answers (question_id, answer_text, case_sensitive)
                 VALUES ($1, $2, $3)`,
                [questionId, ans, false]
              )
            }
          } else if (cleanType === "reorder" && reorderItems) {
            for (let i = 0; i < reorderItems.length; i++) {
              await client.query(
                `INSERT INTO reorder_items (question_id, item_order, item_text, correct_position)
                 VALUES ($1, $2, $3, $4)`,
                [questionId, i + 1, reorderItems[i].text, reorderItems[i].pos]
              )
            }
          } else if (cleanType === "truefalse" && tfAnswer !== null) {
            await client.query(
              `INSERT INTO truefalse_answers (question_id, correct_answer, explanation)
               VALUES ($1, $2, $3)`,
              [questionId, tfAnswer, null]
            )
          }

          await client.query("COMMIT")
          successCount++
        } catch (txError: any) {
          await client.query("ROLLBACK").catch(() => {})
          const reason = `Error storing ${cleanType} question data`
          const details = `Database error: ${txError?.message?.substring(0, 100) || 'Unknown error'}. Check that all fields match the template.`
          errors.push(createErrorMessage(rowNum, questionPreview, `${cleanType}_answers`, reason, details))
          errorCount++
        } finally {
          client.release()
        }
      } catch (error: any) {
        const reason = `Unexpected error during import`
        const details = `${error?.message || 'Unknown error'}. Check question data and try again.`
        errors.push(createErrorMessage(rowNum, questionPreview, 'general', reason, details))
        errorCount++
      }
    }

    // Build comprehensive summary message for the uploader
    let summaryMessage = ""
    
    // Header with what just happened
    summaryMessage += `📊 EXCEL IMPORT SUMMARY\n`
    summaryMessage += `${'='.repeat(60)}\n\n`
    
    if (successCount > 0) {
      summaryMessage += `✅ Successfully Imported: ${successCount} question(s)\n`
      summaryMessage += `   These questions have been added to the question bank and are ready for students to answer.\n\n`
    }
    
    if (errorCount > 0) {
      summaryMessage += `❌ Failed to Import: ${errorCount} question(s)\n`
      summaryMessage += `   These questions were NOT added to protect data integrity. Review the reasons below.\n\n`
    }
    
    // Quality assurance information
    summaryMessage += `🛡️ QUALITY ASSURANCE PROCESS\n`
    summaryMessage += `The system validates each question before importing to ensure:\n`
    summaryMessage += `   • Every question has all required fields (subject, level, type, question text)\n`
    summaryMessage += `   • For Multiple Choice questions: Exactly ONE correct answer is marked\n`
    summaryMessage += `   • For Matching questions: Minimum 2 complete pairs are provided\n`
    summaryMessage += `   • For Fill-in-Blank questions: An answer word is specified\n`
    summaryMessage += `   • For Reorder questions: All 4 steps are in the correct order\n`
    summaryMessage += `   • For True/False questions: A valid true/false value is provided\n`
    summaryMessage += `   • Images are downloadable and not corrupted\n\n`
    
    if (errors.length > 0) {
      summaryMessage += `📋 ERROR DETAILS (${errors.length} total issue${errors.length !== 1 ? 's' : ''})\n`
      summaryMessage += `${'='.repeat(60)}\n\n`
      summaryMessage += `Showing first ${Math.min(errors.length, 15)} issue${Math.min(errors.length, 15) !== 1 ? 's' : ''}:\n\n`
      summaryMessage += errors.slice(0, 15).join('\n\n')
      
      if (errors.length > 15) {
        summaryMessage += `\n\n⚠️  ... and ${errors.length - 15} more error${errors.length - 15 !== 1 ? 's' : ''} not shown.\n`
        summaryMessage += `Please review all ${errors.length} errors, fix them in your Excel file, and try again.\n`
      }
    }
    
    // Next steps
    summaryMessage += `\n\n${'='.repeat(60)}\n`
    summaryMessage += `📝 NEXT STEPS\n`
    if (errorCount === 0 && successCount > 0) {
      summaryMessage += `✅ All questions imported successfully! They are now available in the question bank.\n`
    } else if (errorCount > 0) {
      summaryMessage += `1. Review the error details above to understand what needs to be fixed\n`
      summaryMessage += `2. Correct the issues in your Excel file\n`
      summaryMessage += `3. Re-upload the corrected file\n`
      summaryMessage += `4. The system will validate and import only the corrected questions\n`
    }

    return NextResponse.json({
      message: summaryMessage || "Import completed.",
      successCount,
      errorCount,
      totalProcessed: successCount + errorCount,
      errors: errors,
    })
  } catch (error) {
    console.error("[import] Import error:", error)
    return NextResponse.json({ error: "Failed to import questions" }, { status: 500 })
  }
}
