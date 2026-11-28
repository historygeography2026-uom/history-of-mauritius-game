# Nov 2026 Requirements — Implementation Summary & Handover

Branch: `feature/nov-2026-requirements` (local commits, NOT pushed or merged yet).
Source requirements: `C:\Users\AbdallahOusmanPeeral\Downloads\Requirements Nov 2026 - 181126SP.docx` + client chat confirming **no payment features at all** (everything free; admin controls registration).

## Implemented Features

1. **Mandatory Login for Practice Mode (Req #1)**
   - `/practice` (`app/practice/page.tsx`) and `/g4` (`app/g4/page.tsx`) gate access behind `components/practice/PracticeLoginGate.tsx` when unauthenticated or disabled.
   - `/api/practice/session` (POST/GET), `/api/practice/answer`, `/api/practice/session/end`, and `/api/practice/progress` require an active student via `lib/session-user.ts#getActiveStudent()`.
   - Shared practice player extracted to `components/practice/PracticePlayer.tsx` with thin wrappers in `app/practice/play/page.tsx` (`basePath="/practice"`) and `app/g4/play/page.tsx` (`basePath="/g4"`).

2. **Alternative Accepted Answers in Fill-in-the-Blanks — Max 3, All Grades & Modes (Req #2)**
   - Shared helper `lib/fill-answers.ts` (`MAX_FILL_ANSWERS = 3`, `normalizeFillText`, `cleanFillAnswers`, `splitFillAnswers`, `matchesFillAnswer`).
   - Evaluation updated in `lib/practice-answer-checker.ts`, `app/api/game/answer/route.ts`, `app/api/questions/route.ts` (returns full `answers[]`), and `components/fill-in-blanks-game.tsx`.
   - Admin UI (3 inputs: Primary + optional Alternative 2 & 3) updated in `app/admin/page.tsx`, `components/question-edit-modal.tsx`, `components/admin/PracticeQuestionEditModal.tsx`, `components/admin/practice-question-manager.tsx`, `app/api/admin/questions/route.ts`, and `app/api/admin/practice/questions/route.ts`.
   - Excel import & templates support both `answer2`/`answer3` columns and `|` pipe-separated answers in `lib/excel-utils.ts`, `app/api/import-excel/route.ts`, `lib/practice-excel-utils.ts`, and `app/api/admin/practice/import/route.ts`.

3. **Question Index in Wrong Answers Dashboard (Req #3)**
   - `components/admin/WrongAnswersDashboard.tsx` displays explicit `Q. ID` (`#<question_id>`) column, supports searching by Q. ID, includes `Question ID` in CSV export, and shows `Q. ID #<id>` in the detail modal.

4. **Academic Year Dropdown in Admin Wrong Answers (Req #4)**
   - Dynamic Academic Year dropdown (defaults to current year, plus previous years and "All Years") in `components/admin/WrongAnswersDashboard.tsx`.
   - Server-side `year` filter (`EXTRACT(YEAR FROM attempted_at)`) in `app/api/admin/practice/stats/route.ts` and `app/api/admin/game-wrong-answers/route.ts` (both list and detail modal views).

5. **Student Practice Progress Tracking (Req #5)**
   - `GET /api/practice/progress` computes per-unit mastery, completion %, accuracy %, sessions completed, and count of questions pending review.
   - `components/practice/PracticeProgressBanner.tsx` renders overall progress summary + per-unit mastery progress bar, milestone badges (`Gold Master`, `Silver Explorer`, `Bronze Learner`, `Started`), accuracy %, and `to review` count inside both `PracticeUnitSelector` and `G4UnitSelector`.
   - `components/practice/PracticeCompleteScreen.tsx` shows end-of-session score, accuracy %, and missed-question remediation notice.

6. **Registration Control & Enable/Disable Users (Req #6/11 replacement + Req #8)**
   - No payment/QR/pricing UI anywhere per client confirmation.
   - `users.is_active` column + `app_settings.new_users_require_approval` (`lib/app-settings.ts`, `app/api/admin/settings/route.ts`).
   - Credentials & Google sign-in block disabled accounts (`lib/auth.ts`), JWT re-checks status every 60s, and `AccountStatusGuard` (`components/providers.tsx`) signs out disabled users automatically.
   - Active status also enforced across `/api/questions`, `/api/user/progress`, `/api/user/profile/[id]`, `/api/user/me`, and all `/api/practice/*` endpoints.
   - Admin Users page (`app/admin/reset-password/page.tsx`, linked as "Users & Access") includes registration approval toggle, per-user Active/Disabled toggle, Grade dropdown & filter, Status filter, and updated CSV export.

7. **Email OTP Verification in Registration (Req #7)**
   - `POST /api/auth/register/request-otp` validates input + grade, stores hashed 6-digit OTP in `email_otps` (10-min expiry, 60s resend cooldown, 5 attempts), and sends email via `lib/mailer.ts` (Nodemailer 7).
   - `POST /api/auth/register` verifies OTP before creating the user in `users`.
   - `app/auth/sign-up/page.tsx` implements the 2-step form (Details + Grade -> 6-digit OTP verification + resend countdown).
   - SMTP environment variables documented in `.env.example` and `README.md`.

8. **Grade Field in Registration & Grade-Segmented Reporting (Req #9)**
   - `users.grade` (`4`, `5`, `6`) required during email registration, editable in Student Profile & Admin Users page, included in NextAuth session.
   - Home page routes Grade 4 students directly to `/g4`, Practice selector defaults to student's grade tab.
   - Grade column & filter added to Admin Users (`app/admin/reset-password/page.tsx`), Practice Learner Stats (`components/admin/PracticeLearnerStatsDashboard.tsx`, `/api/admin/practice/stats?view=learners`), and Excel export (`app/api/admin/export-excel/route.ts`).

9. **Admin Automated Test Paper Generator (Req #10)**
   - `POST /api/admin/test-paper` (admin-only) generates balanced papers of 10, 20, 30, 40, or 50 questions (1 mark each) from 1 or more selected practice units and selected question types.
   - `components/admin/TestPaperGenerator.tsx` + new `"Test Papers"` tab in `app/admin/page.tsx` with grade/unit multi-select, live preview, Shuffle/Regenerate, printable Student Paper (PDF via browser print), and separate printable Marking Scheme (Answer Key).

10. **Student Personal Profile Page (Req #12)**
    - `GET/PATCH /api/user/me` and `app/profile/page.tsx` display student identity (editable Name & Grade), combined KPIs, Game Mode stars/levels across subjects, Practice Mode unit mastery across all grades, and recent practice sessions.
    - Linked from Home page header (`app/page.tsx`), Practice progress banners, and Practice completion screen.

11. **Adaptive Remediation in Practice Mode (Req #13)**
    - `POST /api/practice/session` prioritizes questions the student missed on their latest attempt (`is_review: true`), then backfills with unseen questions, then mastered questions up to 20 per session.
    - `components/practice/PracticePlayer.tsx` shows a subtle review pill on remediation questions.

## Database Migration
- SQL script: `scripts/18_nov2026_requirements.sql`
- Automatic idempotent runtime guard: `lib/schema.ts#ensureSchema()` (no manual migration required on deploy, though running the SQL manually is also safe).
