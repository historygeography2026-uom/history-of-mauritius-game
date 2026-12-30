import { pool } from "@/lib/db"

/**
 * Runtime schema guard for the Nov 2026 features.
 *
 * Every statement is idempotent (IF NOT EXISTS), so it is safe to run on each
 * server start. It runs at most once per process; callers simply
 * `await ensureSchema()` before touching the new columns/tables.
 * Mirrors scripts/18_nov2026_requirements.sql.
 */
const STATEMENTS = [
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS grade VARCHAR(20)`,
  // Widen legacy SMALLINT grade (4/5/6) to VARCHAR so it also supports Parent/Teacher/Student
  // while preserving existing '4'/'5'/'6' records.
  `DO $$
   BEGIN
     IF EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'users'
         AND column_name = 'grade' AND data_type <> 'character varying'
     ) THEN
       ALTER TABLE users ALTER COLUMN grade TYPE VARCHAR(20) USING grade::text;
     END IF;
   END $$`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS active_until DATE`,
  `CREATE INDEX IF NOT EXISTS idx_users_grade ON users(grade)`,
  `CREATE INDEX IF NOT EXISTS idx_users_active_until ON users(active_until)`,
  `CREATE TABLE IF NOT EXISTS email_otps (
     email         VARCHAR(255) PRIMARY KEY,
     code_hash     TEXT NOT NULL,
     payload       JSONB NOT NULL,
     attempts      INT NOT NULL DEFAULT 0,
     expires_at    TIMESTAMP WITH TIME ZONE NOT NULL,
     last_sent_at  TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
     created_at    TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
   )`,
  `CREATE TABLE IF NOT EXISTS password_reset_otps (
     email         VARCHAR(255) PRIMARY KEY,
     code_hash     TEXT NOT NULL,
     attempts      INT NOT NULL DEFAULT 0,
     expires_at    TIMESTAMP WITH TIME ZONE NOT NULL,
     last_sent_at  TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
     created_at    TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
   )`,
  `CREATE TABLE IF NOT EXISTS app_settings (
     key         VARCHAR(100) PRIMARY KEY,
     value       TEXT,
     updated_at  TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
   )`,
  `CREATE INDEX IF NOT EXISTS idx_pa_student_question_time
     ON practice_attempts(student_id, question_id, attempted_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_users_email_lower
     ON users(LOWER(email))`,
  `CREATE INDEX IF NOT EXISTS idx_users_active_grade
     ON users(is_active, grade)`,
  `CREATE INDEX IF NOT EXISTS idx_pa_attempted_at
     ON practice_attempts(attempted_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_pa_wrong_time
     ON practice_attempts(attempted_at DESC, question_id) WHERE NOT is_correct`,
  `CREATE INDEX IF NOT EXISTS idx_ps_student_started
     ON practice_sessions(student_id, started_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_leaderboard_user_id
     ON leaderboard(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_leaderboard_created_at
     ON leaderboard(created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_accounts_user_id
     ON accounts(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_ga_wrong_time
     ON game_attempts(attempted_at DESC, question_id) WHERE NOT is_correct`,
  // ---- Live Quiz (Dec 2026) - fully separate from Game / Practice tables ----
  `CREATE TABLE IF NOT EXISTS live_sessions (
     id                   BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
     pin                  VARCHAR(6) NOT NULL UNIQUE,
     title                VARCHAR(120) NOT NULL,
     format               VARCHAR(20) NOT NULL DEFAULT 'competition',
     visibility           VARCHAR(10) NOT NULL DEFAULT 'public',
     require_pin          BOOLEAN NOT NULL DEFAULT TRUE,
     grade                VARCHAR(40),
     unit_ids             BIGINT[] NOT NULL DEFAULT '{}',
     question_ids         BIGINT[] NOT NULL DEFAULT '{}',
     question_seconds     INT NOT NULL DEFAULT 20,
     break_seconds        INT NOT NULL DEFAULT 15,
     lobby_open_minutes   INT NOT NULL DEFAULT 2,
     read_seconds         INT NOT NULL DEFAULT 1,
     max_players          INT NOT NULL DEFAULT 50,
     pacing               VARCHAR(10) NOT NULL DEFAULT 'auto',
     show_answers         BOOLEAN NOT NULL DEFAULT TRUE,
     double_final         BOOLEAN NOT NULL DEFAULT FALSE,
     streak_bonus         BOOLEAN NOT NULL DEFAULT FALSE,
     gift_type            VARCHAR(20) NOT NULL DEFAULT 'none',
     gift_scope           VARCHAR(16) NOT NULL DEFAULT 'all',
     gift_payload         JSONB,
     status               VARCHAR(20) NOT NULL DEFAULT 'lobby',
     phase                VARCHAR(20) NOT NULL DEFAULT 'lobby',
     question_index       INT NOT NULL DEFAULT -1,
     phase_ends_at        TIMESTAMP WITH TIME ZONE,
     answer_open_at       TIMESTAMP WITH TIME ZONE,
     paused_remaining_ms  INT,
     paused_from_phase    VARCHAR(20),
     scheduled_at         TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
     started_at           TIMESTAMP WITH TIME ZONE,
     ended_at             TIMESTAMP WITH TIME ZONE,
     created_by           VARCHAR(255),
     created_at           TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
   )`,
  `ALTER TABLE live_sessions ALTER COLUMN grade TYPE VARCHAR(40)`,
  `ALTER TABLE live_sessions ADD COLUMN IF NOT EXISTS show_answers BOOLEAN NOT NULL DEFAULT TRUE`,
  `ALTER TABLE live_sessions ADD COLUMN IF NOT EXISTS gift_scope VARCHAR(16) NOT NULL DEFAULT 'all'`,
  `ALTER TABLE live_sessions ADD COLUMN IF NOT EXISTS read_seconds INT NOT NULL DEFAULT 1`,
  `ALTER TABLE live_sessions ADD COLUMN IF NOT EXISTS require_pin BOOLEAN NOT NULL DEFAULT TRUE`,
  `CREATE INDEX IF NOT EXISTS idx_live_sessions_status ON live_sessions(status, scheduled_at)`,
  `CREATE TABLE IF NOT EXISTS live_players (
     id                 BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
     session_id         BIGINT NOT NULL REFERENCES live_sessions(id) ON DELETE CASCADE,
     user_id            INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     display_name       VARCHAR(60) NOT NULL,
     avatar             VARCHAR(16) NOT NULL DEFAULT '🦤',
     joined_at          TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
     removed            BOOLEAN NOT NULL DEFAULT FALSE,
     score              INT NOT NULL DEFAULT 0,
     correct_count      INT NOT NULL DEFAULT 0,
     total_answer_ms    BIGINT NOT NULL DEFAULT 0,
     final_rank         INT,
     gift_collected_at  TIMESTAMP WITH TIME ZONE,
     UNIQUE (session_id, user_id)
   )`,
  `CREATE INDEX IF NOT EXISTS idx_live_players_user ON live_players(user_id)`,
  `CREATE TABLE IF NOT EXISTS live_answers (
     id              BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
     session_id      BIGINT NOT NULL REFERENCES live_sessions(id) ON DELETE CASCADE,
     user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     question_id     BIGINT NOT NULL,
     question_index  INT NOT NULL,
     choice          INT NOT NULL,
     is_correct      BOOLEAN NOT NULL,
     answer_ms       INT NOT NULL,
     points          INT NOT NULL,
     locked_at       TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
     UNIQUE (session_id, user_id, question_index)
   )`,
  `CREATE TABLE IF NOT EXISTS live_invites (
     id          BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
     session_id  BIGINT NOT NULL REFERENCES live_sessions(id) ON DELETE CASCADE,
     email       VARCHAR(255) NOT NULL,
     status      VARCHAR(20) NOT NULL,
     sent_at     TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
   )`,
  `CREATE INDEX IF NOT EXISTS idx_live_invites_sent ON live_invites(sent_at DESC)`,
]

let schemaPromise: Promise<void> | null = null

export function ensureSchema(): Promise<void> {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      for (const sql of STATEMENTS) {
        await pool.query(sql)
      }
    })().catch((err) => {
      // Allow a retry on the next call instead of caching the failure
      schemaPromise = null
      console.error("[schema] Failed to apply Nov 2026 schema:", err)
      throw err
    })
  }
  return schemaPromise
}

// Grade / role helpers live in lib/grades.ts (client-safe); re-exported for server routes.
export { VALID_GRADES, parseGrade, parseRegistrationRole } from "@/lib/grades"
