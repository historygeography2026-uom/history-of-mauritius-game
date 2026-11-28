# Nov 2026 Requirements — Implementation Handover

Branch: `feature/nov-2026-requirements` (NOT pushed, NOT merged). Install deps with `npx.cmd -y pnpm@9 install`
(PowerShell blocks `npm.ps1`; use `npm.cmd`/`npx.cmd`). Build check: `npx.cmd next build` (or `npx.cmd tsc --noEmit`).

Source of requirements: `C:\Users\AbdallahOusmanPeeral\Downloads\Requirements Nov 2026 - 181126SP.docx` + boss chat:
**no payment features at all** (no QR, no pricing, no subscription, no paid test papers). "Just I need to be able to control registration."

## Decisions
| # | Requirement | Design |
|---|---|---|
| 1 | Login required for Practice | `/practice` + `/g4` show login gate; `/api/practice/session` (POST/GET) + `/api/practice/answer` return 401 without active session (`lib/session-user.ts#getActiveStudent`). |
| 2 | Fill-in-blank alternatives (max 3, all modes) | `lib/fill-answers.ts`. Admin text format: `South West \| southwest \| South-west`. Game: one `fill_answers` row per answer. Practice: `answer_data.answers[]`. Exact match after normalisation (case/space-insensitive). |
| 3 | Question index in Wrong Answers | Add "Q. ID" column (same ID shown in admin question tables), searchable, in CSV + detail modal. |
| 4 | Year dropdown in Wrong Answers | `year` query param on `/api/admin/practice/stats?view=wrong-answers` and `/api/admin/game-wrong-answers` (`EXTRACT(YEAR FROM attempted_at)`); UI select defaults to current year, plus "All years". |
| 5 | Practice progress | `GET /api/practice/progress` (per unit: mastered/total, accuracy, sessions, last practised, pending review). Shown as progress bar + badge on unit cards and on profile page. Session score shown on completion screen. |
| 6/11 | Payment | Dropped (boss: everything free). |
| 7 | OTP at registration | Step 1 `POST /api/auth/register/request-otp` (name, email, password, grade) -> e-mails 6-digit code (10 min, 5 attempts, 60 s resend cooldown), stored hashed in `email_otps`. Step 2 `POST /api/auth/register` (email, otp) creates user. Needs SMTP env vars (`lib/mailer.ts`, nodemailer 7). Without SMTP, registration returns 503. |
| 8 | Enable/disable user + control registration | `users.is_active`. Credentials login throws `AccountDisabled`; Google blocked in `signIn` callback; JWT re-checks status every 60 s; `AccountStatusGuard` in `components/providers.tsx` signs out disabled users. Admin setting `new_users_require_approval` (`app_settings` table, `/api/admin/settings`) makes new sign-ups start disabled until admin enables. |
| 9 | Grade at registration | `users.grade` (4/5/6). Sign-up dropdown; editable in profile + admin users page; in session (`session.user.grade`). Practice selector opens on student's grade. |
| 10 | Test paper generator | Admin tab "Test Papers": pick 1+ practice units, 10/20/30/40/50 questions, optional types -> `POST /api/admin/test-paper` balanced random pick -> printable paper + separate answer key (new window, print/PDF). 1 mark per question. |
| 12 | Student profile | `/profile` page + `GET/PATCH /api/user/me`: details, grade, game stars per subject/level, practice progress per unit, recent activity. Answer to boss "difference with 5": #5 = progress inside Practice Mode (unit cards, end-of-session score); #12 = one personal page summarising everything (Game + Practice + account details). |
| 13 | Adaptive remediation | Session POST: questions whose latest attempt by this student was wrong come first (flag `is_review`), then unseen questions, then the rest; 20 per session. |

DB: `lib/schema.ts#ensureSchema()` applies idempotent DDL at runtime (also `scripts/18_nov2026_requirements.sql`).

## Status
DONE: lib/schema.ts, lib/app-settings.ts, lib/fill-answers.ts, lib/mailer.ts, lib/otp.ts, lib/session-user.ts, lib/auth.ts (status/grade/disabled),
`app/api/auth/register/request-otp/route.ts`, `app/api/auth/register/route.ts`, sign-up page (grade + OTP), login page messages,
providers guard, `app/api/admin/users/route.ts` (grade, is_active, PATCH actions), `app/api/admin/settings/route.ts`, SQL migration.

TODO (in order):
1. Admin users UI `app/admin/reset-password/page.tsx`: grade column/select, status toggle, approval setting switch, grade filter, CSV grade/status; rename admin button "User Passwords" -> "Users".
2. Practice: login gate on `app/practice/page.tsx` & `app/g4/page.tsx`; auth in practice APIs; remediation in session POST; `/api/practice/progress`; progress on `PracticeUnitSelector` + `G4UnitSelector` cards; score on `PracticeCompleteScreen`; default grade tab.
3. Fill alternatives: `lib/practice-answer-checker.ts`, `app/api/questions/route.ts` (send `answers`), `components/fill-in-blanks-game.tsx`, admin page (`app/admin/page.tsx` lines ~287, 628, 685, 795, 1117), `components/question-edit-modal.tsx` (~485), `components/admin/PracticeQuestionEditModal.tsx` (~136, 228), `lib/excel-utils.ts` + `app/api/import-excel/route.ts` (~301), `lib/practice-excel-utils.ts` (~691) + `app/api/admin/practice/import/route.ts` (~91). Update Excel template instructions.
4. Wrong answers: `components/admin/WrongAnswersDashboard.tsx`, both APIs.
5. Test paper: API + `components/admin/TestPaperGenerator.tsx` + tab in `app/admin/page.tsx` (~1373).
6. Profile: `app/profile/page.tsx`, `app/api/user/me/route.ts`, link in `app/page.tsx` header.
7. `.env.example` + README: SMTP vars. Build, fix errors, commit.
