-- 385: the three columns of ofl_letter_templates that migration 382 gained after a preview database had applied it
-- (found by the Phase 5 completeness audit, 8 Dec 2026). A database built from the current 382 already has them, so
-- every statement is idempotent; on a database that applied the earlier text of 382 they are added here, exactly as
-- 382 now defines them. Nothing is dropped or changed.
--   lpm_law_id   the law in the AI Law Provision Matrix, when it is there (its text signals flag a template for re-check)
--   law_hash     sha256 of the official text page when the checks ran (monthly comparison)
--   law_read_at  when that page was read
ALTER TABLE ofl_letter_templates ADD COLUMN IF NOT EXISTS lpm_law_id text;
ALTER TABLE ofl_letter_templates ADD COLUMN IF NOT EXISTS law_hash text;
ALTER TABLE ofl_letter_templates ADD COLUMN IF NOT EXISTS law_read_at timestamptz;
