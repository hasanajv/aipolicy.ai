-- AI Law Provision Matrix: the first release is PER LAW, and every law has a scope type (lead decisions of 1 Dec 2026,
-- under the owner's rule "the first release of anything new may be approved under the AI-checked basis when independently
-- confirmed; only updates or changes to existing records go to a person").
--
-- 1. lpm_laws.first_release_open: TRUE when a law is first imported (its cells are its first release), closed after the
--    law's first approval run (law-provisions-approve-first-release.ts) and NEVER reopened (trigger). A law that already
--    has a published cell when this migration runs has had its first release: it is closed here.
-- 2. The first-release guard of lpm_cells reads the LAW's flag instead of the target's (aip_targets 'law-provision-matrix'
--    keeps its row; the trackers keep the target-level flag). An AI-checked approval is also refused for a cell that was
--    changed since its import (version > 1): a change of an existing record is a person's.
-- 3. lpm_laws.scope_type: 'ai_specific' or 'general_law_ai_relevant' (docs/LAW-PROVISION-MATRIX.md, release 3 R1–R7).
--    Releases 1 and 2 carry no key: their laws are ai_specific (the default here and in the importer).
--
-- Rollback: DROP TRIGGER lpm_laws_first_release_once ON lpm_laws; re-create lpm_cells_first_release_guard with
-- lpm_first_release_guard('law-provision-matrix') (migration 359); the columns may stay (they only add information).

ALTER TABLE lpm_laws ADD COLUMN IF NOT EXISTS first_release_open boolean NOT NULL DEFAULT true;
ALTER TABLE lpm_laws ADD COLUMN IF NOT EXISTS first_release_closed_at timestamptz;
ALTER TABLE lpm_laws ADD COLUMN IF NOT EXISTS first_release_closed_by text;
ALTER TABLE lpm_laws ADD COLUMN IF NOT EXISTS scope_type text NOT NULL DEFAULT 'ai_specific';
ALTER TABLE lpm_laws DROP CONSTRAINT IF EXISTS lpm_laws_scope_type_check;
ALTER TABLE lpm_laws ADD CONSTRAINT lpm_laws_scope_type_check CHECK (scope_type IN ('ai_specific', 'general_law_ai_relevant'));
ALTER TABLE lpm_laws DROP CONSTRAINT IF EXISTS lpm_laws_closed_has_who;
ALTER TABLE lpm_laws ADD CONSTRAINT lpm_laws_closed_has_who CHECK (first_release_open OR (first_release_closed_at IS NOT NULL AND first_release_closed_by IS NOT NULL));

-- laws whose first release already happened (a cell was published) are closed
UPDATE lpm_laws l SET first_release_open = false, first_release_closed_at = now(), first_release_closed_by = 'migration 363: first release already done'
WHERE l.first_release_open AND EXISTS (SELECT 1 FROM lpm_cells c WHERE c.law_id = l.id AND (c.first_published_at IS NOT NULL OR c.state IN ('published', 'unpublished')));

CREATE OR REPLACE FUNCTION lpm_laws_first_release_once() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.first_release_open = false AND NEW.first_release_open = true THEN
    RAISE EXCEPTION 'first_release_closed: the first release of law % is closed and cannot be reopened', OLD.id USING ERRCODE = 'check_violation';
  END IF;
  IF OLD.first_release_open AND NOT NEW.first_release_open THEN
    NEW.first_release_closed_at := coalesce(NEW.first_release_closed_at, now());
    NEW.first_release_closed_by := coalesce(NEW.first_release_closed_by, 'system');
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS lpm_laws_first_release_once ON lpm_laws;
CREATE TRIGGER lpm_laws_first_release_once BEFORE UPDATE OF first_release_open ON lpm_laws FOR EACH ROW EXECUTE FUNCTION lpm_laws_first_release_once();

-- the guard of the cells: the law's own first release
CREATE OR REPLACE FUNCTION lpm_cells_law_first_release_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE kind text; law_open boolean;
BEGIN
  SELECT account_kind INTO kind FROM staff_users WHERE id = NEW.approved_by_staff;
  IF NEW.approval_basis = 'first_release_ai_checked' THEN
    SELECT first_release_open INTO law_open FROM lpm_laws WHERE id = NEW.law_id;
    IF coalesce(kind, '') <> 'ai_check' THEN RAISE EXCEPTION 'first_release_guard: the AI-checked basis needs the AI-check account' USING ERRCODE = 'check_violation'; END IF;
    IF OLD.first_published_at IS NOT NULL THEN RAISE EXCEPTION 'first_release_guard: cell % was published before; an AI-checked approval is for a first release only', OLD.id USING ERRCODE = 'check_violation'; END IF;
    IF NEW.run_id IS NOT NULL THEN RAISE EXCEPTION 'first_release_guard: cell % came in with monthly update %; a person approves it', OLD.id, NEW.run_id USING ERRCODE = 'check_violation'; END IF;
    IF OLD.version > 1 THEN RAISE EXCEPTION 'first_release_guard: cell % was changed after its import; a person approves a change', OLD.id USING ERRCODE = 'check_violation'; END IF;
    IF NOT coalesce(law_open, false) THEN RAISE EXCEPTION 'first_release_guard: the first release of law % is closed; a person approves', NEW.law_id USING ERRCODE = 'check_violation'; END IF;
    IF coalesce(btrim(NEW.approval_ref), '') = '' THEN RAISE EXCEPTION 'first_release_guard: an AI-checked approval must name the verdicts it rests on' USING ERRCODE = 'check_violation'; END IF;
  ELSIF kind = 'ai_check' THEN
    RAISE EXCEPTION 'first_release_guard: the AI-check account approves nothing but first-release items (basis %)', NEW.approval_basis USING ERRCODE = 'check_violation';
  END IF;
  NEW.first_published_at := coalesce(OLD.first_published_at, now());
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS lpm_cells_first_release_guard ON lpm_cells;
CREATE TRIGGER lpm_cells_first_release_guard BEFORE UPDATE OF state ON lpm_cells FOR EACH ROW
  WHEN (NEW.state = 'published' AND OLD.state IS DISTINCT FROM 'published') EXECUTE FUNCTION lpm_cells_law_first_release_guard();
