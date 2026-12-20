-- Account Role / Grade widening
--   users.grade: SMALLINT (4, 5, 6)  ->  VARCHAR(20) ('4', '5', '6', 'Parent', 'Teacher', 'Student')
--
-- Safe & idempotent: existing 4/5/6 values are preserved as '4'/'5'/'6'.
-- The app also applies this automatically at runtime via lib/schema.ts#ensureSchema().

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'users'
      AND column_name = 'grade' AND data_type <> 'character varying'
  ) THEN
    ALTER TABLE users ALTER COLUMN grade TYPE VARCHAR(20) USING grade::text;
  END IF;
END $$;
