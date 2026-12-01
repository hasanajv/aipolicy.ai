-- The AI first-release guard (technical backbone review of 1 Dec 2026, D5 — Critical; owner decision of 1 Dec 2026
-- "First-release approval delegated to the lead engineer … Only when monthly updates happen, then I would want a human to
-- check them and then approve from the admin").
--
-- Until now the first-release approvals of the AI Law Provision Matrix were recorded as `actor kind 'person'` under the
-- dedicated account "aipolicy first release — AI-checked", and nothing stopped that account from approving monthly items.
-- From this migration the database itself enforces the owner's rule:
--   1. staff_users.account_kind: 'person' (default) or 'ai_check'. The first-release account is marked 'ai_check'.
--   2. approval_basis on every approvable row, from one vocabulary:
--        person_review | owner_decision_batch | first_release_ai_checked | migration_carry_over
--      (obs_records keeps its two existing values as the same meanings: 'person' = person_review, 'owner_decision' =
--      owner_decision_batch — renaming them would rewrite published rows; the two new values are added.)
--   3. actor_kind gains 'ai_check' (obs_history, lpm_cell_history).
--   4. A check on every publication (obs_records, lpm_cells, lpm_threshold_values) and on every owner approval of a run:
--        * basis first_release_ai_checked is allowed ONLY when the item was never published (first_published_at IS NULL),
--          has no run stamp (run_id IS NULL: it did not come in with a monthly update), the target's first release is
--          still open (aip_targets.first_release_open), the approving account is the 'ai_check' account, and the
--          approval names the verdicts it rests on (approval_ref);
--        * an 'ai_check' account can approve NOTHING else (no person_review, no monthly approval of a run or an item).
--   5. Corrections of the record, not of data: earlier approvals by the first-release account get basis
--      first_release_ai_checked and their history lines actor_kind 'ai_check' (they were mislabelled 'person').
-- Constraint names *_published_by_a_person are kept (code and documents refer to them).
--
-- Rollback: DROP TRIGGER … _first_release_guard (three tables) and mu_*_approvals_person_only; the added columns may stay.

ALTER TABLE staff_users ADD COLUMN IF NOT EXISTS account_kind text NOT NULL DEFAULT 'person';
ALTER TABLE staff_users DROP CONSTRAINT IF EXISTS staff_users_account_kind_check;
ALTER TABLE staff_users ADD CONSTRAINT staff_users_account_kind_check CHECK (account_kind IN ('person','ai_check'));
-- An AI-check account can never sign in.
ALTER TABLE staff_users DROP CONSTRAINT IF EXISTS staff_users_ai_check_cannot_sign_in;
ALTER TABLE staff_users ADD CONSTRAINT staff_users_ai_check_cannot_sign_in CHECK (account_kind <> 'ai_check' OR (active = false AND password_hash = '!'));
UPDATE staff_users SET account_kind = 'ai_check', active = false, password_hash = '!' WHERE email = 'first-release@aipolicy.invalid' AND account_kind <> 'ai_check';

-- ------------------------------------------------------------------ obs_records
ALTER TABLE obs_records ADD COLUMN IF NOT EXISTS approval_ref text;   -- the verdicts an AI-checked approval rests on (aip_verdicts ids)
ALTER TABLE obs_records DROP CONSTRAINT IF EXISTS obs_approval_basis_check;
ALTER TABLE obs_records ADD CONSTRAINT obs_approval_basis_check CHECK (approval_basis IN ('person','owner_decision','first_release_ai_checked','migration_carry_over'));
ALTER TABLE obs_records DROP CONSTRAINT IF EXISTS obs_published_by_a_person;
ALTER TABLE obs_records ADD CONSTRAINT obs_published_by_a_person CHECK (state <> 'published' OR (approved_at IS NOT NULL AND published_at IS NOT NULL AND (
    (approval_basis = 'person' AND approved_by_staff IS NOT NULL AND published_by_staff IS NOT NULL)
 OR (approval_basis = 'owner_decision' AND approval_decision IS NOT NULL AND btrim(approval_decision) <> '' AND approved_by IS NOT NULL AND published_by IS NOT NULL)
 OR (approval_basis = 'first_release_ai_checked' AND approved_by_staff IS NOT NULL AND published_by_staff IS NOT NULL AND coalesce(btrim(approval_ref), '') <> '')
 OR (approval_basis = 'migration_carry_over' AND approval_decision IS NOT NULL AND btrim(approval_decision) <> '' AND approved_by IS NOT NULL))));

DO $$
DECLARE c text;
BEGIN
  FOR c IN SELECT conname FROM pg_constraint WHERE conrelid = 'obs_history'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%actor_kind%' LOOP
    EXECUTE format('ALTER TABLE obs_history DROP CONSTRAINT %I', c);
  END LOOP;
  FOR c IN SELECT conname FROM pg_constraint WHERE conrelid = 'lpm_cell_history'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%actor_kind%' LOOP
    EXECUTE format('ALTER TABLE lpm_cell_history DROP CONSTRAINT %I', c);
  END LOOP;
END $$;
ALTER TABLE obs_history ADD CONSTRAINT obs_history_actor_kind_check CHECK (actor_kind IN ('person','system','ai_check'));
ALTER TABLE lpm_cell_history ADD CONSTRAINT lpm_cell_history_actor_kind_check CHECK (actor_kind IN ('person','system','ai_check'));

-- ------------------------------------------------------------------ lpm_cells and lpm_threshold_values
ALTER TABLE lpm_cells ADD COLUMN IF NOT EXISTS approval_basis text NOT NULL DEFAULT 'person_review';
ALTER TABLE lpm_cells ADD COLUMN IF NOT EXISTS approval_ref text;
ALTER TABLE lpm_cells ADD COLUMN IF NOT EXISTS first_published_at timestamptz;
ALTER TABLE lpm_cells DROP CONSTRAINT IF EXISTS lpm_cells_approval_basis_check;
ALTER TABLE lpm_cells ADD CONSTRAINT lpm_cells_approval_basis_check CHECK (approval_basis IN ('person_review','owner_decision_batch','first_release_ai_checked','migration_carry_over'));
ALTER TABLE lpm_threshold_values ADD COLUMN IF NOT EXISTS approval_basis text NOT NULL DEFAULT 'person_review';
ALTER TABLE lpm_threshold_values ADD COLUMN IF NOT EXISTS approval_ref text;
ALTER TABLE lpm_threshold_values ADD COLUMN IF NOT EXISTS first_published_at timestamptz;
ALTER TABLE lpm_threshold_values DROP CONSTRAINT IF EXISTS lpm_threshold_values_approval_basis_check;
ALTER TABLE lpm_threshold_values ADD CONSTRAINT lpm_threshold_values_approval_basis_check CHECK (approval_basis IN ('person_review','owner_decision_batch','first_release_ai_checked','migration_carry_over'));

-- First publication dates of rows already published (the approval that published them; the earliest history line for cells).
UPDATE lpm_cells c SET first_published_at = coalesce((SELECT min(h.at) FROM lpm_cell_history h WHERE h.cell_id = c.id AND h.action = 'approved'), c.approved_at)
 WHERE c.first_published_at IS NULL AND (c.state IN ('published','unpublished') OR EXISTS (SELECT 1 FROM lpm_cell_history h WHERE h.cell_id = c.id AND h.action = 'approved'));
UPDATE lpm_threshold_values SET first_published_at = approved_at WHERE first_published_at IS NULL AND state IN ('published','unpublished') AND approved_at IS NOT NULL;
-- Correct the mislabelled first-release approvals (the account and its history lines).
UPDATE lpm_cells c SET approval_basis = 'first_release_ai_checked', approval_ref = coalesce(c.approval_ref, 'first release 1 Dec 2026: fable-verify-matrix/cells.json (imported as verification campaign, migration 360)')
  FROM staff_users s WHERE s.id = c.approved_by_staff AND s.account_kind = 'ai_check' AND c.approval_basis <> 'first_release_ai_checked';
UPDATE lpm_cell_history h SET actor_kind = 'ai_check' WHERE h.actor_kind = 'person' AND h.actor = 'aipolicy first release — AI-checked';
UPDATE obs_history h SET actor_kind = 'ai_check' WHERE h.actor_kind = 'person' AND h.actor = 'aipolicy first release — AI-checked';

-- ------------------------------------------------------------------ the guard (one function for every table)
CREATE OR REPLACE FUNCTION aip_first_release_guard_check(p_target text, p_basis text, p_staff uuid, p_was_published boolean, p_run bigint, p_ref text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE kind text; open boolean;
BEGIN
  SELECT account_kind INTO kind FROM staff_users WHERE id = p_staff;
  IF p_basis = 'first_release_ai_checked' THEN
    SELECT first_release_open INTO open FROM aip_targets WHERE id = p_target;
    IF coalesce(kind, '') <> 'ai_check' THEN RAISE EXCEPTION 'first_release_guard: the AI-checked basis needs the AI-check account' USING ERRCODE = 'check_violation'; END IF;
    IF p_was_published THEN RAISE EXCEPTION 'first_release_guard: % item was published before; an AI-checked approval is for a first release only', p_target USING ERRCODE = 'check_violation'; END IF;
    IF p_run IS NOT NULL THEN RAISE EXCEPTION 'first_release_guard: % item came in with monthly update %; a person approves it', p_target, p_run USING ERRCODE = 'check_violation'; END IF;
    IF NOT coalesce(open, false) THEN RAISE EXCEPTION 'first_release_guard: the first release of % is closed; a person approves', p_target USING ERRCODE = 'check_violation'; END IF;
    IF coalesce(btrim(p_ref), '') = '' THEN RAISE EXCEPTION 'first_release_guard: an AI-checked approval must name the verdicts it rests on' USING ERRCODE = 'check_violation'; END IF;
  ELSIF kind = 'ai_check' THEN
    RAISE EXCEPTION 'first_release_guard: the AI-check account approves nothing but first-release items (basis %)', p_basis USING ERRCODE = 'check_violation';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION obs_records_first_release_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM aip_first_release_guard_check(NEW.dataset, NEW.approval_basis, NEW.approved_by_staff, OLD.first_published_at IS NOT NULL, NEW.run_id, NEW.approval_ref);
  IF NEW.published_by_staff IS DISTINCT FROM NEW.approved_by_staff THEN
    PERFORM aip_first_release_guard_check(NEW.dataset, NEW.approval_basis, NEW.published_by_staff, OLD.first_published_at IS NOT NULL, NEW.run_id, NEW.approval_ref);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS obs_records_first_release_guard ON obs_records;
CREATE TRIGGER obs_records_first_release_guard BEFORE UPDATE OF state ON obs_records FOR EACH ROW
  WHEN (NEW.state = 'published' AND OLD.state IS DISTINCT FROM 'published') EXECUTE FUNCTION obs_records_first_release_guard();

CREATE OR REPLACE FUNCTION lpm_first_release_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM aip_first_release_guard_check(TG_ARGV[0], NEW.approval_basis, NEW.approved_by_staff, OLD.first_published_at IS NOT NULL, NEW.run_id, NEW.approval_ref);
  NEW.first_published_at := coalesce(OLD.first_published_at, now());
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS lpm_cells_first_release_guard ON lpm_cells;
CREATE TRIGGER lpm_cells_first_release_guard BEFORE UPDATE OF state ON lpm_cells FOR EACH ROW
  WHEN (NEW.state = 'published' AND OLD.state IS DISTINCT FROM 'published') EXECUTE FUNCTION lpm_first_release_guard('law-provision-matrix');
DROP TRIGGER IF EXISTS lpm_threshold_values_first_release_guard ON lpm_threshold_values;
CREATE TRIGGER lpm_threshold_values_first_release_guard BEFORE UPDATE OF state ON lpm_threshold_values FOR EACH ROW
  WHEN (NEW.state = 'published' AND OLD.state IS DISTINCT FROM 'published') EXECUTE FUNCTION lpm_first_release_guard('law-thresholds');

-- Governance values: the AI-check account confirms nothing (its first release is closed).
CREATE OR REPLACE FUNCTION gov_observations_person_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM staff_users WHERE id = NEW.confirmed_by_staff AND account_kind = 'ai_check') THEN
    RAISE EXCEPTION 'first_release_guard: the AI-check account confirms no governance value' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS gov_observations_person_only ON gov_observations;
CREATE TRIGGER gov_observations_person_only BEFORE UPDATE OF review_state ON gov_observations FOR EACH ROW
  WHEN (NEW.review_state = 'confirmed' AND OLD.review_state IS DISTINCT FROM 'confirmed') EXECUTE FUNCTION gov_observations_person_only();

-- The owner's approval of a monthly run (whole database or single items) is a person's decision, always.
CREATE OR REPLACE FUNCTION mu_approvals_person_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM staff_users WHERE id = NEW.staff_id AND account_kind = 'ai_check') THEN
    RAISE EXCEPTION 'first_release_guard: a monthly update is approved by a person, never by the AI-check account' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS mu_dataset_approvals_person_only ON mu_dataset_approvals;
CREATE TRIGGER mu_dataset_approvals_person_only BEFORE INSERT OR UPDATE ON mu_dataset_approvals FOR EACH ROW EXECUTE FUNCTION mu_approvals_person_only();
DROP TRIGGER IF EXISTS mu_item_approvals_person_only ON mu_item_approvals;
CREATE TRIGGER mu_item_approvals_person_only BEFORE INSERT OR UPDATE ON mu_item_approvals FOR EACH ROW EXECUTE FUNCTION mu_approvals_person_only();
