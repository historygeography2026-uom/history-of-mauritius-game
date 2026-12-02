-- Kid-friendly email OTP password reset table (via Brevo)
-- Safe to run multiple times (idempotent).

CREATE TABLE IF NOT EXISTS password_reset_otps (
  email         VARCHAR(255) PRIMARY KEY,
  code_hash     TEXT NOT NULL,
  attempts      INT NOT NULL DEFAULT 0,
  expires_at    TIMESTAMP WITH TIME ZONE NOT NULL,
  last_sent_at  TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  created_at    TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);
