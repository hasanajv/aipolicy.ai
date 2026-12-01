-- Gate items by their stamped run, not by time (technical backbone review of 1 Dec 2026, §2.3; record contract E15).
--
-- Until now the owner's monthly approval found an item's run by comparing its created_at with the run's time window
-- (monthly-gate.ts). Items created after the run finished escaped the approval; a manual edit made during a run was held.
-- From this migration:
--   1. Every collected row carries run_id (the monthly run) and collector_job_id (the queue job) that created it, set at
--      creation (modules/jobs/context.ts) and never changed afterwards (a trigger refuses a change; NULL → a run is allowed,
--      it only makes the row stricter). Tables: obs_records, intel_proposals, gov_observations, lpm_cells, lpm_threshold_values.
--      intel_proposals gains `origin` ('collector:…' for what a collector wrote; NULL for a person's or an import's).
--   2. ONE gate rule, in SQL (aip_gate_verdict), used by the publication functions (TypeScript) AND by a trigger on the
--      transition to published/confirmed, so no writer can go around it:
--        * a row with run_id waits until the owner approved its target for that run (or approved the item);
--        * FAIL CLOSED: a collector row without run_id, created after this migration, is refused once the target's first
--          release is closed (aip_targets.first_release_open = false): it must be adopted into a run (adoptIntoRun).
--          A target may opt out with a written reason (aip_targets.fail_closed = false; today only Law & Standards, whose
--          Hub pipeline still runs outside the monthly runs and whose proposals a person decides one by one);
--        * every other row (a person's entry, an import, a row from before this migration) is not held.
--   3. Backfill (no data loss: only the two new columns are written): collector rows created before this migration inside a
--      run's window get that run, which is what the old time rule held them by.
-- Collector job ids carry no foreign key: retention may prune old queue rows; the id stays as provenance.
-- Covered targets: every gated scaffold dataset (obs_records.dataset), governance-implementation (gov_observations),
-- law-provision-matrix (lpm_cells), law-thresholds (lpm_threshold_values). Law & Standards proposals are gated in
-- applyProposal (intel/records.ts) with the same function.
--
-- Rollback: DROP TRIGGER obs_records_run_gate ON obs_records; DROP TRIGGER gov_observations_run_gate ON gov_observations;
-- DROP TRIGGER lpm_cells_run_gate ON lpm_cells; DROP TRIGGER lpm_threshold_values_run_gate ON lpm_threshold_values;
-- (the stamp columns may stay; they only add information).

CREATE TABLE IF NOT EXISTS aip_gate_policy (
  id             integer PRIMARY KEY CHECK (id = 1),
  stamp_cutover  timestamptz NOT NULL,           -- collector rows created from here on must carry a run stamp
  note           text
);
INSERT INTO aip_gate_policy (id, stamp_cutover, note) VALUES (1, now(), 'migration 358: run stamps set at creation') ON CONFLICT (id) DO NOTHING;

ALTER TABLE obs_records          ADD COLUMN IF NOT EXISTS run_id bigint REFERENCES mu_runs(id) ON DELETE RESTRICT;
ALTER TABLE obs_records          ADD COLUMN IF NOT EXISTS collector_job_id bigint;
ALTER TABLE intel_proposals      ADD COLUMN IF NOT EXISTS run_id bigint REFERENCES mu_runs(id) ON DELETE RESTRICT;
ALTER TABLE intel_proposals      ADD COLUMN IF NOT EXISTS collector_job_id bigint;
ALTER TABLE intel_proposals      ADD COLUMN IF NOT EXISTS origin text;
ALTER TABLE gov_observations     ADD COLUMN IF NOT EXISTS run_id bigint REFERENCES mu_runs(id) ON DELETE RESTRICT;
ALTER TABLE gov_observations     ADD COLUMN IF NOT EXISTS collector_job_id bigint;
ALTER TABLE lpm_cells            ADD COLUMN IF NOT EXISTS run_id bigint REFERENCES mu_runs(id) ON DELETE RESTRICT;
ALTER TABLE lpm_cells            ADD COLUMN IF NOT EXISTS collector_job_id bigint;
ALTER TABLE lpm_threshold_values ADD COLUMN IF NOT EXISTS run_id bigint REFERENCES mu_runs(id) ON DELETE RESTRICT;
ALTER TABLE lpm_threshold_values ADD COLUMN IF NOT EXISTS collector_job_id bigint;
CREATE INDEX IF NOT EXISTS obs_records_run_idx ON obs_records (run_id) WHERE run_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS intel_proposals_run_idx ON intel_proposals (run_id) WHERE run_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS gov_observations_run_idx ON gov_observations (run_id) WHERE run_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS lpm_cells_run_idx ON lpm_cells (run_id) WHERE run_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS lpm_threshold_values_run_idx ON lpm_threshold_values (run_id) WHERE run_id IS NOT NULL;

-- ------------------------------------------------------------------ backfill (before the immutability trigger)
-- The old rule's run for a row created at `at` in `ds` (newest run whose window holds it and that covers ds).
CREATE OR REPLACE FUNCTION aip_window_run(ds text, at timestamptz) RETURNS bigint LANGUAGE sql STABLE AS $$
  SELECT r.id FROM mu_runs r
   WHERE r.requested_at <= at AND (r.finished_at IS NULL OR r.finished_at >= at)
     AND (r.options->'datasets' IS NULL OR jsonb_typeof(r.options->'datasets') <> 'array' OR (r.options->'datasets') @> to_jsonb(ds))
   ORDER BY r.requested_at DESC LIMIT 1
$$;
UPDATE obs_records SET run_id = aip_window_run(dataset, created_at) WHERE run_id IS NULL AND origin LIKE 'collector:%' AND aip_window_run(dataset, created_at) IS NOT NULL;
UPDATE intel_proposals SET run_id = aip_window_run('law-and-standards', created_at) WHERE run_id IS NULL AND aip_window_run('law-and-standards', created_at) IS NOT NULL;
UPDATE gov_observations SET run_id = aip_window_run('governance-implementation', created_at) WHERE run_id IS NULL AND review_state = 'proposed' AND aip_window_run('governance-implementation', created_at) IS NOT NULL;
UPDATE lpm_threshold_values SET run_id = aip_window_run('law-thresholds', created_at) WHERE run_id IS NULL AND origin LIKE 'collector:%' AND aip_window_run('law-thresholds', created_at) IS NOT NULL;

-- ------------------------------------------------------------------ the stamp never changes
CREATE OR REPLACE FUNCTION aip_run_stamp_frozen() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.run_id IS NOT NULL AND NEW.run_id IS DISTINCT FROM OLD.run_id THEN
    RAISE EXCEPTION 'run_stamp_frozen: % % was created by monthly run % and keeps that stamp', TG_TABLE_NAME, OLD.id, OLD.run_id USING ERRCODE = 'check_violation';
  END IF;
  IF OLD.collector_job_id IS NOT NULL AND NEW.collector_job_id IS DISTINCT FROM OLD.collector_job_id THEN
    RAISE EXCEPTION 'run_stamp_frozen: % % keeps the collector job that created it', TG_TABLE_NAME, OLD.id USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['obs_records','intel_proposals','gov_observations','lpm_cells','lpm_threshold_values'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON %I', t || '_run_stamp_frozen', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OF run_id, collector_job_id ON %I FOR EACH ROW EXECUTE FUNCTION aip_run_stamp_frozen()', t || '_run_stamp_frozen', t);
  END LOOP;
END $$;

-- ------------------------------------------------------------------ the gate rule (one place)
-- NULL: may be published. 'run:<id>': waits for the owner's approval of run <id>. 'stamp_missing': a collector row without
-- a run stamp after the first release (fail closed).
CREATE OR REPLACE FUNCTION aip_gate_verdict(p_target text, p_run bigint, p_item text, p_origin text, p_created timestamptz) RETURNS text LANGUAGE plpgsql STABLE AS $$
DECLARE t record; cut timestamptz;
BEGIN
  SELECT gated, first_release_open, fail_closed INTO t FROM aip_targets WHERE id = p_target;
  IF NOT FOUND OR NOT t.gated THEN RETURN NULL; END IF;
  IF p_run IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM mu_dataset_approvals a WHERE a.run_id = p_run AND a.dataset = p_target AND a.decision = 'approved') THEN RETURN NULL; END IF;
    IF p_item IS NOT NULL AND EXISTS (SELECT 1 FROM mu_item_approvals i WHERE i.run_id = p_run AND i.dataset = p_target AND i.item_id = p_item AND i.decision = 'approved') THEN RETURN NULL; END IF;
    RETURN 'run:' || p_run;
  END IF;
  SELECT stamp_cutover INTO cut FROM aip_gate_policy WHERE id = 1;
  IF coalesce(p_origin, '') LIKE 'collector:%' AND p_created >= coalesce(cut, '-infinity'::timestamptz) AND NOT t.first_release_open AND t.fail_closed THEN RETURN 'stamp_missing'; END IF;
  RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION aip_gate_assert(p_target text, p_run bigint, p_item text, p_origin text, p_created timestamptz) RETURNS void LANGUAGE plpgsql AS $$
DECLARE v text := aip_gate_verdict(p_target, p_run, p_item, p_origin, p_created);
BEGIN
  IF v LIKE 'run:%' THEN
    RAISE EXCEPTION 'monthly_approval_required:%:%', substring(v from 5), p_target USING ERRCODE = 'check_violation',
      HINT = 'This item came in with a monthly update; the owner approves its database for that update first.';
  ELSIF v = 'stamp_missing' THEN
    RAISE EXCEPTION 'run_stamp_missing:%:%', p_target, p_item USING ERRCODE = 'check_violation',
      HINT = 'A collected item without its monthly run: adopt it into a run so that the owner approves it with that run.';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION obs_records_run_gate() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN PERFORM aip_gate_assert(NEW.dataset, NEW.run_id, NEW.id, NEW.origin, NEW.created_at); RETURN NEW; END $$;
DROP TRIGGER IF EXISTS obs_records_run_gate ON obs_records;
CREATE TRIGGER obs_records_run_gate BEFORE UPDATE OF state ON obs_records FOR EACH ROW
  WHEN (NEW.state = 'published' AND OLD.state IS DISTINCT FROM 'published') EXECUTE FUNCTION obs_records_run_gate();

CREATE OR REPLACE FUNCTION gov_observations_run_gate() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN PERFORM aip_gate_assert('governance-implementation', NEW.run_id, NEW.id::text, NEW.origin, NEW.created_at); RETURN NEW; END $$;
DROP TRIGGER IF EXISTS gov_observations_run_gate ON gov_observations;
CREATE TRIGGER gov_observations_run_gate BEFORE UPDATE OF review_state ON gov_observations FOR EACH ROW
  WHEN (NEW.review_state = 'confirmed' AND OLD.review_state IS DISTINCT FROM 'confirmed') EXECUTE FUNCTION gov_observations_run_gate();

CREATE OR REPLACE FUNCTION lpm_cells_run_gate() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN PERFORM aip_gate_assert('law-provision-matrix', NEW.run_id, NEW.id::text, NULL, NEW.created_at); RETURN NEW; END $$;
DROP TRIGGER IF EXISTS lpm_cells_run_gate ON lpm_cells;
CREATE TRIGGER lpm_cells_run_gate BEFORE UPDATE OF state ON lpm_cells FOR EACH ROW
  WHEN (NEW.state = 'published' AND OLD.state IS DISTINCT FROM 'published') EXECUTE FUNCTION lpm_cells_run_gate();

CREATE OR REPLACE FUNCTION lpm_threshold_values_run_gate() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN PERFORM aip_gate_assert('law-thresholds', NEW.run_id, NEW.id::text, NEW.origin, NEW.created_at); RETURN NEW; END $$;
DROP TRIGGER IF EXISTS lpm_threshold_values_run_gate ON lpm_threshold_values;
CREATE TRIGGER lpm_threshold_values_run_gate BEFORE UPDATE OF state ON lpm_threshold_values FOR EACH ROW
  WHEN (NEW.state = 'published' AND OLD.state IS DISTINCT FROM 'published') EXECUTE FUNCTION lpm_threshold_values_run_gate();
