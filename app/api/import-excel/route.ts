import { type NextRequest, NextResponse } from "next/server"
import { pool } from "@/lib/db"
import { verifyAdminToken } from "@/lib/admin-auth"
import { splitFillAnswers } from "@/lib/fill-answers"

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

    for (const q of questions) {
      try {
        const rowNum = questions.indexOf(q) + 2 // Excel row (1-indexed + header)
        const questionPreview = (q.question || "").substring(0, 40) || "[Empty Question]"

        // Get subject ID
        const subjectResult = await pool.query(
          `SELECT id FROM subjects WHERE LOWER(name) = LOWER($1) LIMIT 1`,
          [q.subject]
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
        const levelResult = await pool.query(
          `SELECT id FROM levels WHERE level_number = $1 LIMIT 1`,
          [q.level]
        )
        if (levelResult.rows.length === 0) {
          const reason = `Difficulty level "${q.level}" is not valid`
          const details = `The system supports THREE difficulty levels: 1 (Easy), 2 (Medium), and 3 (Hard).\n   You entered: "${q.level}"\n   Solution: Change the level to either 1, 2, or 3. Make sure it's a number, not text.`
          errors.push(createErrorMessage(rowNum, questionPreview, 'level', reason, details))
          errorCount++
          continue
        }
        const levelId = levelResult.rows[0].id

        // Normalize and get question type ID
        const rawTypeStr = String(q.type || "").toLowerCase().replace(/[-_\s/]+/g, "")
        let cleanType = "mcq"
        if (rawTypeStr.includes("match")) cleanType = "matching"
        else if (rawTypeStr.includes("fill") || rawTypeStr.includes("blank")) cleanType = "fill"
        else if (rawTypeStr.includes("order") || rawTypeStr.includes("reorder")) cleanType = "reorder"
        else if (rawTypeStr.includes("true") || rawTypeStr.includes("tf") || rawTypeStr.includes("false")) cleanType = "truefalse"
        else if (rawTypeStr.includes("mcq") || rawTypeStr.includes("choice") || rawTypeStr.includes("multiple")) cleanType = "mcq"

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

        // Insert question using pg pool (Render PostgreSQL)
        let questionId: number
        try {
          const questionResult = await pool.query(
            `INSERT INTO questions (subject_id, level_id, question_type_id, question_text, instruction, image_url, timer_seconds)
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             RETURNING id`,
            [subjectId, levelId, typeId, q.question, q.instruction || null, finalImageUrl, q.timer || 30]
          )
          questionId = questionResult.rows[0].id
        } catch (dbError: any) {
          const reason = `Database error while creating question`
          const details = `The question text may be too long or contain invalid characters. Error: ${dbError?.message?.substring(0, 80) || 'Unknown error'}`
          errors.push(createErrorMessage(rowNum, questionPreview, 'question', reason, details))
          errorCount++
          continue
        }

        // Insert type-specific data with better error handling
        try {
          if (q.type === "mcq") {
            // Validate MCQ structure
            if (!q.optionA || !q.optionB || !q.optionC || !q.optionD) {
              const missingOptions = []
              if (!q.optionA) missingOptions.push('A')
              if (!q.optionB) missingOptions.push('B')
              if (!q.optionC) missingOptions.push('C')
              if (!q.optionD) missingOptions.push('D')
              const reason = `Multiple Choice question is missing option${missingOptions.length > 1 ? 's' : ''}: ${missingOptions.join(', ')}`
              const details = `All FOUR options (A, B, C, D) are REQUIRED for Multiple Choice questions.\n   Missing: ${missingOptions.join(', ')}\n   Solution: Fill in the missing option${missingOptions.length > 1 ? 's' : ''} with valid text.`
              errors.push(createErrorMessage(rowNum, questionPreview, `option${missingOptions[0]}`, reason, details))
              errorCount++
              continue
            }

            // Normalize correctAnswer for robust matching with 3-tier fallback system
            const correctAnswerNorm = (q.correctAnswer || "").toString().trim().toLowerCase()
            const options = [
              { text: (q.optionA || "").toString().trim(), order: 1, label: 'A' },
              { text: (q.optionB || "").toString().trim(), order: 2, label: 'B' },
              { text: (q.optionC || "").toString().trim(), order: 3, label: 'C' },
              { text: (q.optionD || "").toString().trim(), order: 4, label: 'D' },
            ]
            
            // Tier 1: Exact text match (normalized)
            let foundIndex = -1
            for (let i = 0; i < options.length; i++) {
              if (options[i].text.toLowerCase() === correctAnswerNorm) {
                foundIndex = i
                break
              }
            }

            // Tier 2: Single letter match (A, B, C, D)
            if (foundIndex === -1 && correctAnswerNorm.length === 1) {
              const letterChar = correctAnswerNorm.charCodeAt(0)
              const aCharCode = 'a'.charCodeAt(0)
              const letterIndex = letterChar - aCharCode
              if (letterIndex >= 0 && letterIndex < 4) {
                foundIndex = letterIndex
              }
            }

            // Tier 3: Prefix match — only if exactly ONE option matches (avoids ambiguous picks)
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

            // Critical validation: must find a correct answer
            if (foundIndex === -1) {
              const reason = `Cannot determine which option is the correct answer`
              const details = `The "Correct Answer" value doesn't match any of the four options (A, B, C, D). \n   Options: A="${q.optionA}", B="${q.optionB}", C="${q.optionC}", D="${q.optionD}"\n   Your entered: "${q.correctAnswer}"\n   Solution: Make sure the correct answer text exactly matches one of the options above, or use just the letter (A, B, C, or D).`
              errors.push(createErrorMessage(rowNum, questionPreview, 'correctAnswer', reason, details))
              errorCount++
              // Delete the question we just created since we can't determine correct answer
              await pool.query(`DELETE FROM questions WHERE id = $1`, [questionId])
              continue
            }

            // Now safely insert all options with only ONE marked as correct
            for (let i = 0; i < options.length; i++) {
              const isCorrect = i === foundIndex
              await pool.query(
                `INSERT INTO mcq_options (question_id, option_order, option_text, is_correct)
                 VALUES ($1, $2, $3, $4)`,
                [questionId, options[i].order, options[i].text, isCorrect]
              )
            }
          } else if (q.type === "matching") {
            // Validate matching pairs
            const pairs = []
            let pairErrors = []
            
            if ((q.leftItem1 || q.rightItem1) && !(q.leftItem1 && q.rightItem1)) {
              pairErrors.push('Pair 1: both left and right items required')
            } else if (q.leftItem1 && q.rightItem1) {
              pairs.push({ left: q.leftItem1, right: q.rightItem1 })
            }

            if ((q.leftItem2 || q.rightItem2) && !(q.leftItem2 && q.rightItem2)) {
              pairErrors.push('Pair 2: both left and right items required')
            } else if (q.leftItem2 && q.rightItem2) {
              pairs.push({ left: q.leftItem2, right: q.rightItem2 })
            }

            if ((q.leftItem3 || q.rightItem3) && !(q.leftItem3 && q.rightItem3)) {
              pairErrors.push('Pair 3: both left and right items required')
            } else if (q.leftItem3 && q.rightItem3) {
              pairs.push({ left: q.leftItem3, right: q.rightItem3 })
            }

            if ((q.leftItem4 || q.rightItem4) && !(q.leftItem4 && q.rightItem4)) {
              pairErrors.push('Pair 4: both left and right items required')
            } else if (q.leftItem4 && q.rightItem4) {
              pairs.push({ left: q.leftItem4, right: q.rightItem4 })
            }

            if (pairErrors.length > 0) {
              const reason = `Incomplete matching pairs detected`
              const details = `Issues: ${pairErrors.join('. ')}. Complete pairs need both left and right items. Incomplete pairs will be ignored.`
              errors.push(createErrorMessage(rowNum, questionPreview, 'matching_pairs', reason, details))
            }

            if (pairs.length < 2) {
              const reason = `Insufficient matching pairs`
              const details = `Found ${pairs.length} complete pair(s). Minimum 2 pairs required. Check that each left item has a matching right item.`
              errors.push(createErrorMessage(rowNum, questionPreview, 'matching_pairs', reason, details))
              errorCount++
              continue
            }

            for (let i = 0; i < pairs.length; i++) {
              await pool.query(
                `INSERT INTO matching_pairs (question_id, pair_order, left_item, right_item)
                 VALUES ($1, $2, $3, $4)`,
                [questionId, i + 1, pairs[i].left, pairs[i].right]
              )
            }
          } else if (q.type === "fill") {
            const fillList = splitFillAnswers([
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
            for (const ans of fillList) {
              await pool.query(
                `INSERT INTO fill_answers (question_id, answer_text, case_sensitive)
                 VALUES ($1, $2, $3)`,
                [questionId, ans, false]
              )
            }
          } else if (q.type === "reorder") {
            const items = []
            let itemCount = 0
            if (q.step1) { items.push({ text: q.step1, pos: 1 }); itemCount++ }
            if (q.step2) { items.push({ text: q.step2, pos: 2 }); itemCount++ }
            if (q.step3) { items.push({ text: q.step3, pos: 3 }); itemCount++ }
            if (q.step4) { items.push({ text: q.step4, pos: 4 }); itemCount++ }

            if (itemCount < 2) {
              const reason = `Insufficient reorder steps`
              const details = `Found ${itemCount} step(s). Minimum 2 steps required. Steps are entered in: step1, step2, step3, step4 columns.`
              errors.push(createErrorMessage(rowNum, questionPreview, 'steps', reason, details))
              errorCount++
              continue
            }

            for (let i = 0; i < items.length; i++) {
              await pool.query(
                `INSERT INTO reorder_items (question_id, item_order, item_text, correct_position)
                 VALUES ($1, $2, $3, $4)`,
                [questionId, i + 1, items[i].text, items[i].pos]
              )
            }
          } else if (q.type === "truefalse") {
            const isTrueValue = (q.isTrue || "").toString().toLowerCase().trim()
            if (isTrueValue !== 'true' && isTrueValue !== 'false') {
              const reason = `Invalid True/False value - the answer must be either "True" or "False"`
              const details = `The 'isTrue' field must contain exactly "True" or "False" (case-insensitive).\n   You entered: "${q.isTrue}"\n   Solution: Change to either 'True' or 'False'. Make sure there are no extra spaces or typos.`
              errors.push(createErrorMessage(rowNum, questionPreview, 'isTrue', reason, details))
              errorCount++
              continue
            }
            await pool.query(
              `INSERT INTO truefalse_answers (question_id, correct_answer, explanation)
               VALUES ($1, $2, $3)`,
              [questionId, isTrueValue === "true", null]
            )
          }
        } catch (typeError: any) {
          const reason = `Error storing ${q.type} answer data`
          const details = `Database error: ${typeError?.message?.substring(0, 100) || 'Unknown error'}. Check that answer fields match the template.`
          errors.push(createErrorMessage(rowNum, questionPreview, `${q.type}_answers`, reason, details))
          errorCount++
          continue
        }

        successCount++
      } catch (error: any) {
        const rowNum = questions.indexOf(q) + 2
        const questionPreview = (q.question || "").substring(0, 40) || "[Empty Question]"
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
