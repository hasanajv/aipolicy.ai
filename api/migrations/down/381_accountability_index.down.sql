-- Rollback of migration 381 (the aipolicy AI Accountability Index). Run by hand; not read by the migration runner.
-- Editions, challenges and corrections are kept (never deleted): only the guards are removed, so the tables can be
-- archived by a person first. The index's ts_points (kind b, past months) are frozen by migration 380 and stay.
DROP TRIGGER IF EXISTS aai_editions_guard ON aai_editions;
DROP TRIGGER IF EXISTS aai_challenges_no_delete ON aai_challenges;
DROP TRIGGER IF EXISTS aai_corrections_no_delete ON aai_corrections;
UPDATE aai_settings SET auto_publish = false, updated_at = now();
