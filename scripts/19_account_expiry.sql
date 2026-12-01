-- Account Access Expiry (Dec 2026)
-- Adds users.active_until (DATE) defaulting existing accounts (one-time) to
-- 31 December of the current Mauritius year, plus leaderboard created_at index.
-- Safe to run multiple times (fully idempotent).

ALTER TABLE users ADD COLUMN IF NOT EXISTS active_until DATE;
CREATE INDEX IF NOT EXISTS idx_users_active_until ON users(active_until);
CREATE INDEX IF NOT EXISTS idx_leaderboard_created_at ON leaderboard(created_at DESC);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM app_settings WHERE key = 'active_until_backfilled_v1') THEN
    UPDATE users
       SET active_until = make_date(
         EXTRACT(YEAR FROM (NOW() AT TIME ZONE 'Indian/Mauritius'))::int,
         12,
         31
       )
     WHERE active_until IS NULL;

    INSERT INTO app_settings (key, value, updated_at)
    VALUES ('active_until_backfilled_v1', '1', NOW())
    ON CONFLICT (key) DO NOTHING;
  END IF;
END $$;
