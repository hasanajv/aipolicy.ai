-- AI Law Provision Matrix: fixes from the methodology audit of 1 Dec 2026 (docs/LAW-PROVISION-MATRIX-METHOD.md, Appendix A).
--
-- A11  lpm_cells.last_checked_on: "Re-checked: still correct" records the day a person read the cell again; the routine
--      re-check (365 days) counts from the later of the coding date and that day (store.ts STALE).
-- A12  lpm_laws.text_style / texts: the saved official texts and how they are cut into articles, so that a manual
--      correction passes the same article-span quotation check as an import (store.ts updateCell).
-- A10  One global order of the laws across releases: positions renumbered in the order the laws were loaded (then
--      their old position and key); the importer gives a new law the next position after the last one.
-- A5   The constraint lpm_published_by_a_person keeps its name (migrations are frozen); its comment says what it holds
--      since the AI-check account exists (migration 359).
-- Rollback: the columns may stay (they only add information); positions are display order only.

ALTER TABLE lpm_cells ADD COLUMN IF NOT EXISTS last_checked_on date;
ALTER TABLE lpm_laws ADD COLUMN IF NOT EXISTS text_style text;
ALTER TABLE lpm_laws ADD COLUMN IF NOT EXISTS texts text[];

WITH o AS (SELECT id, row_number() OVER (ORDER BY created_at, position, id) * 10 AS p FROM lpm_laws)
UPDATE lpm_laws l SET position = o.p FROM o WHERE o.id = l.id AND l.position IS DISTINCT FROM o.p;

COMMENT ON CONSTRAINT lpm_published_by_a_person ON lpm_cells IS
  'A published cell names the staff account that approved it and the time. Named before migration 359: the account is a person, or, on the basis first_release_ai_checked only, the AI-check account "aipolicy first release — AI-checked" (never a person). Read as: lpm_published_by_an_approving_account.';
