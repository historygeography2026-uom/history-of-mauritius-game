-- ===========================
-- Migration: 18_nov2026_requirements.sql
-- Requirements Nov 2026:
--   * users.grade          — grade chosen at registration (4, 5 or 6)
--   * users.is_active      — admin can enable / disable an account
--   * email_otps           — pending registrations waiting for e-mail OTP verification
--   * app_settings         — key/value admin settings (e.g. new sign-ups need approval)
--
-- Idempotent: safe to run many times. The application also applies these
-- statements automatically at runtime (lib/schema.ts), so running this file
-- manually is optional.
-- ===========================

ALTER TABLE users ADD COLUMN IF NOT EXISTS grade SMALLINT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
CREATE INDEX IF NOT EXISTS idx_users_grade ON users(grade);

CREATE TABLE IF NOT EXISTS email_otps (
  email         VARCHAR(255) PRIMARY KEY,
  code_hash     TEXT NOT NULL,
  payload       JSONB NOT NULL,
  attempts      INT NOT NULL DEFAULT 0,
  expires_at    TIMESTAMP WITH TIME ZONE NOT NULL,
  last_sent_at  TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  created_at    TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS app_settings (
  key         VARCHAR(100) PRIMARY KEY,
  value       TEXT,
  updated_at  TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Speeds up "questions this student previously got wrong" (adaptive practice)
CREATE INDEX IF NOT EXISTS idx_pa_student_question_time
  ON practice_attempts(student_id, question_id, attempted_at DESC);

-- Search & analytics performance indexes across normalized tables
CREATE INDEX IF NOT EXISTS idx_users_email_lower
  ON users(LOWER(email));
CREATE INDEX IF NOT EXISTS idx_users_active_grade
  ON users(is_active, grade);
CREATE INDEX IF NOT EXISTS idx_pa_attempted_at
  ON practice_attempts(attempted_at DESC);
CREATE INDEX IF NOT EXISTS idx_pa_wrong_time
  ON practice_attempts(attempted_at DESC, question_id) WHERE NOT is_correct;
CREATE INDEX IF NOT EXISTS idx_ps_student_started
  ON practice_sessions(student_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_leaderboard_user_id
  ON leaderboard(user_id);
CREATE INDEX IF NOT EXISTS idx_accounts_user_id
  ON accounts(user_id);
CREATE INDEX IF NOT EXISTS idx_ga_wrong_time
  ON game_attempts(attempted_at DESC, question_id) WHERE NOT is_correct;
