-- Live Quiz Feature (Dec 2026)
-- Completely isolated from Game Mode and Practice Mode tables.
-- Mirrors lib/schema.ts (idempotent).

CREATE TABLE IF NOT EXISTS live_sessions (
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
);

CREATE INDEX IF NOT EXISTS idx_live_sessions_status ON live_sessions(status, scheduled_at);

CREATE TABLE IF NOT EXISTS live_players (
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
);

CREATE INDEX IF NOT EXISTS idx_live_players_user ON live_players(user_id);

CREATE TABLE IF NOT EXISTS live_answers (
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
);

CREATE TABLE IF NOT EXISTS live_invites (
  id          BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  session_id  BIGINT NOT NULL REFERENCES live_sessions(id) ON DELETE CASCADE,
  email       VARCHAR(255) NOT NULL,
  status      VARCHAR(20) NOT NULL,
  sent_at     TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_live_invites_sent ON live_invites(sent_at DESC);
