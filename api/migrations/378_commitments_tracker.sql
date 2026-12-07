-- Commitments Tracker (a dataset inside the Frontier AI & Commitments Observatory; Monday prompt of 7 Dec 2026, Phase 2 B,
-- with the status extensions of Phase 10 A built in now so the schema is final; docs/COMMITMENTS-TRACKER.md).
-- Approved description: "Every public promise AI companies and governments made about AI safety, broken into single
-- promises, with the evidence of whether it was kept."
--
-- ONE RECORD = ONE SINGLE PROMISE: who made it (organisation and its type), where (the instrument, its date and official
-- link), the promise in its own words plus our one-line summary, its topic, its due date or "none stated", its check-by
-- date (Phase 10 A) and what would show it was kept, and its status with the evidence and the date assessed.
-- Built on the shared observatory scaffold (066): obs_records holds state, publication, provenance; ctr_promises holds the
-- promise's own fields; ctr_status_history keeps every status change, dated, with its evidence (append-only).
--
-- THE STATUS (two layers, so "not kept" is never shown before the owner accepts it):
--   assessed_status, assessed_evidence_*, assessed_on   — what the research or a person assessed (INTERNAL)
--   status, evidence_url, evidence_quote, evidence_date, date_assessed — what the public sees (set by ctr_promise_status,
--       never by hand): the assessed values, EXCEPT that "not_kept" without the owner's acceptance (not_kept_accepted_at)
--       shows as "not_yet_assessed" with no evidence and no date.
-- Statuses: kept, partly_kept, not_kept, withdrawn, not_yet_assessed (Phase 2 B), not_yet_due, extended (Phase 10 A).
-- Hard rules here (CHECK constraints and triggers):
--   * ctr_evidence_needed: kept, partly kept, not kept, withdrawn and extended need the evidence's address and words
--     (with no evidence, the status is "not yet assessed", rule 7);
--   * ctr_extended_needs_announcement: "extended" needs the later date and the organisation's own announcement (address);
--   * ctr_not_yet_due_needs_check_by: "not yet due" needs a check-by date;
--   * ctr_not_kept_acceptance: the owner's acceptance exists only while the assessed status is "not kept" (a change of
--     status clears it);
--   * ctr_owner_decision_needs_passed_check / ctr_promise_complete (publication, as Where to turn, migration 377).
-- The ds_datasets row is in development and NOT public: the public pages stay hidden (site feature commitmentsTracker)
-- until the go-live threshold (every promise of the 2023 and 2024 commitments recorded and checked) is reached
-- (jobs/commitments-tracker-live.ts). No AI. Nothing is deleted.
--
-- ROLLBACK (reversible; the same statements are in migrations/down/378_commitments_tracker.down.sql):
--   DROP TRIGGER IF EXISTS ctr_publish_rules ON obs_records; DROP FUNCTION IF EXISTS ctr_publish_rules();
--   DROP TRIGGER IF EXISTS ctr_promise_status ON ctr_promises; DROP TRIGGER IF EXISTS ctr_status_log ON ctr_promises; (and their functions)
--   UPDATE obs_records SET state = 'unpublished', state_reason = 'migration 378 rolled back' WHERE dataset = 'commitments-tracker' AND state = 'published';
--   UPDATE ds_datasets SET status = 'retired', public = false WHERE id = 'commitments-tracker'   (every public route answers 404);
--   the tables, their rows and the list-constraint values stay (records and their history are never deleted).

CREATE TABLE IF NOT EXISTS ctr_promises (
  id                       text PRIMARY KEY REFERENCES obs_records(id) ON DELETE CASCADE,
  -- who made it
  organisation_name        text,
  organisation_type        text CHECK (organisation_type IS NULL OR organisation_type IN ('company','government','international_group')),
  -- where it was made
  instrument_name          text,
  instrument_type          text CHECK (instrument_type IS NULL OR instrument_type IN ('voluntary_commitment','safety_framework','summit_declaration','other')),
  instrument_key           text CHECK (instrument_key IS NULL OR instrument_key ~ '^[a-z0-9_]{3,60}$'),   -- e.g. us_voluntary_2023, seoul_frontier_2024 (the go-live threshold)
  instrument_item          text,                     -- the item's number or heading inside the instrument, as the instrument gives it
  instrument_date          text CHECK (instrument_date IS NULL OR instrument_date ~ '^\d{4}(-\d{2}(-\d{2})?)?$'),
  instrument_url           text,
  -- the promise
  promise_quote            text,                     -- the instrument's exact words
  promise_summary          text,                     -- our plain one-line summary (marked as ours)
  topic                    text CHECK (topic IS NULL OR topic IN ('security_testing','information_sharing','transparency','watermarking','risk_thresholds','incident_reporting','other')),
  due_date                 text,                     -- a date, or "none stated"
  due_quote                text,
  -- Phase 10 A: the check-by date and what would show it was kept
  check_by_date            text CHECK (check_by_date IS NULL OR check_by_date ~ '^\d{4}(-\d{2}(-\d{2})?)?$'),
  check_by_basis           text CHECK (check_by_basis IS NULL OR check_by_basis IN ('due_date','report_or_decision_date','none_stated')),
  check_by_quote           text,
  what_would_show_kept     text,
  -- the status as assessed (INTERNAL)
  assessed_status          text NOT NULL DEFAULT 'not_yet_assessed' CHECK (assessed_status IN ('kept','partly_kept','not_kept','withdrawn','not_yet_assessed','not_yet_due','extended')),
  assessed_evidence_url    text,
  assessed_evidence_quote  text,
  assessed_evidence_type   text CHECK (assessed_evidence_type IS NULL OR assessed_evidence_type IN ('own_report','official_evaluation','regulator_finding','official_statement','other')),
  assessed_evidence_date   text CHECK (assessed_evidence_date IS NULL OR assessed_evidence_date ~ '^\d{4}(-\d{2}(-\d{2})?)?$'),
  assessed_on              text CHECK (assessed_on IS NULL OR assessed_on ~ '^\d{4}-\d{2}-\d{2}$'),
  not_kept_accepted_at     timestamptz,              -- the owner accepted "not kept" (admin/commitments-tracker.ts)
  not_kept_accepted_by     text,
  -- the status as shown publicly (written by ctr_promise_status only)
  status                   text NOT NULL DEFAULT 'not_yet_assessed' CHECK (status IN ('kept','partly_kept','not_kept','withdrawn','not_yet_assessed','not_yet_due','extended')),
  evidence_url             text,
  evidence_quote           text,
  evidence_type            text,
  evidence_date            text,
  date_assessed            text,
  -- extended (Phase 10 A): both dates shown, with the announcement linked
  extended_to              text CHECK (extended_to IS NULL OR extended_to ~ '^\d{4}(-\d{2}(-\d{2})?)?$'),
  extension_url            text,
  extension_quote          text,
  -- disputes
  disputed                 text CHECK (disputed IS NULL OR disputed IN ('yes','no')),
  organisation_position    text,                     -- the organisation's own position, in its words
  organisation_position_url text,
  -- research and the independent check (INTERNAL)
  date_retrieved           text CHECK (date_retrieved IS NULL OR date_retrieved ~ '^\d{4}-\d{2}-\d{2}$'),
  check_status             text CHECK (check_status IS NULL OR check_status IN ('passed','uncertain','failed')),
  check_notes              text,
  held_reason              text,
  research_notes           text,
  research_id              text,
  CONSTRAINT ctr_evidence_needed CHECK (assessed_status NOT IN ('kept','partly_kept','not_kept','withdrawn','extended')
    OR (coalesce(btrim(assessed_evidence_url), '') <> '' AND coalesce(btrim(assessed_evidence_quote), '') <> '')),
  CONSTRAINT ctr_extended_needs_announcement CHECK (assessed_status <> 'extended' OR (extended_to IS NOT NULL AND coalesce(btrim(extension_url), '') <> '')),
  CONSTRAINT ctr_not_yet_due_needs_check_by CHECK (assessed_status <> 'not_yet_due' OR check_by_date IS NOT NULL),
  CONSTRAINT ctr_not_kept_acceptance CHECK (not_kept_accepted_at IS NULL OR assessed_status = 'not_kept')
);
CREATE INDEX IF NOT EXISTS ctr_promises_org_idx ON ctr_promises (lower(organisation_name), instrument_key);
CREATE INDEX IF NOT EXISTS ctr_promises_check_by_idx ON ctr_promises (check_by_date) WHERE check_by_date IS NOT NULL;

-- Every status change, dated, with its evidence. Append-only: rows are never changed or deleted by hand.
CREATE TABLE IF NOT EXISTS ctr_status_history (
  id               bigserial PRIMARY KEY,
  promise_id       text NOT NULL REFERENCES ctr_promises(id) ON DELETE CASCADE,
  assessed_status  text NOT NULL,                     -- INTERNAL: as assessed
  status           text NOT NULL,                     -- as shown publicly at that moment
  evidence_url     text, evidence_quote text, evidence_type text, evidence_date text,   -- INTERNAL: the assessed evidence
  assessed_on      text,
  extended_to      text, extension_url text,
  not_kept_accepted boolean NOT NULL DEFAULT false,
  changed_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ctr_status_history_promise_idx ON ctr_status_history (promise_id, id);

-- The public status follows the assessed status; "not kept" is masked until the owner accepts it. A change of the assessed
-- status (or of its evidence) clears an earlier acceptance of "not kept".
CREATE OR REPLACE FUNCTION ctr_promise_status() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE masked boolean;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.not_kept_accepted_at IS NOT NULL AND (OLD.assessed_status IS DISTINCT FROM NEW.assessed_status
      OR OLD.assessed_evidence_url IS DISTINCT FROM NEW.assessed_evidence_url OR OLD.assessed_evidence_quote IS DISTINCT FROM NEW.assessed_evidence_quote)
      AND NEW.not_kept_accepted_at IS NOT DISTINCT FROM OLD.not_kept_accepted_at THEN
    NEW.not_kept_accepted_at := NULL; NEW.not_kept_accepted_by := NULL;
  END IF;
  IF NEW.assessed_status <> 'not_kept' THEN NEW.not_kept_accepted_at := NULL; NEW.not_kept_accepted_by := NULL; END IF;
  masked := NEW.assessed_status = 'not_kept' AND NEW.not_kept_accepted_at IS NULL;
  IF masked OR NEW.assessed_status IN ('not_yet_assessed') THEN
    NEW.status := 'not_yet_assessed'; NEW.evidence_url := NULL; NEW.evidence_quote := NULL; NEW.evidence_type := NULL; NEW.evidence_date := NULL;
    NEW.date_assessed := CASE WHEN masked THEN NULL ELSE NEW.assessed_on END;
  ELSE
    NEW.status := NEW.assessed_status; NEW.evidence_url := NEW.assessed_evidence_url; NEW.evidence_quote := NEW.assessed_evidence_quote;
    NEW.evidence_type := NEW.assessed_evidence_type; NEW.evidence_date := NEW.assessed_evidence_date; NEW.date_assessed := NEW.assessed_on;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS ctr_promise_status ON ctr_promises;
CREATE TRIGGER ctr_promise_status BEFORE INSERT OR UPDATE ON ctr_promises FOR EACH ROW EXECUTE FUNCTION ctr_promise_status();

CREATE OR REPLACE FUNCTION ctr_status_log() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.assessed_status IS DISTINCT FROM NEW.assessed_status OR OLD.status IS DISTINCT FROM NEW.status
     OR OLD.assessed_evidence_url IS DISTINCT FROM NEW.assessed_evidence_url OR OLD.assessed_evidence_quote IS DISTINCT FROM NEW.assessed_evidence_quote
     OR OLD.assessed_on IS DISTINCT FROM NEW.assessed_on OR OLD.extended_to IS DISTINCT FROM NEW.extended_to
     OR (OLD.not_kept_accepted_at IS NULL) <> (NEW.not_kept_accepted_at IS NULL) THEN
    INSERT INTO ctr_status_history (promise_id, assessed_status, status, evidence_url, evidence_quote, evidence_type, evidence_date, assessed_on, extended_to, extension_url, not_kept_accepted)
    VALUES (NEW.id, NEW.assessed_status, NEW.status, NEW.assessed_evidence_url, NEW.assessed_evidence_quote, NEW.assessed_evidence_type, NEW.assessed_evidence_date, NEW.assessed_on,
      NEW.extended_to, NEW.extension_url, NEW.not_kept_accepted_at IS NOT NULL);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS ctr_status_log ON ctr_promises;
CREATE TRIGGER ctr_status_log AFTER UPDATE ON ctr_promises FOR EACH ROW EXECUTE FUNCTION ctr_status_log();

CREATE OR REPLACE FUNCTION ctr_history_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'The status history is append-only: a change is a new dated entry. (ctr_history_append_only)' USING ERRCODE = '23514', CONSTRAINT = 'ctr_history_append_only';
END $$;
DROP TRIGGER IF EXISTS ctr_history_append_only ON ctr_status_history;
CREATE TRIGGER ctr_history_append_only BEFORE UPDATE ON ctr_status_history FOR EACH ROW EXECUTE FUNCTION ctr_history_append_only();

-- Publication (decision P, as migration 377): complete promises only; under the owner's decision only after a passed check.
CREATE OR REPLACE FUNCTION ctr_publish_rules() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r ctr_promises%ROWTYPE;
BEGIN
  IF NEW.state <> 'published' OR (TG_OP = 'UPDATE' AND OLD.state = 'published' AND NEW.approval_basis IS NOT DISTINCT FROM OLD.approval_basis) THEN RETURN NEW; END IF;
  SELECT * INTO r FROM ctr_promises WHERE id = NEW.id;
  IF NOT FOUND OR coalesce(btrim(r.organisation_name), '') = '' OR r.organisation_type IS NULL OR coalesce(btrim(r.instrument_name), '') = ''
     OR coalesce(btrim(r.instrument_url), '') = '' OR coalesce(btrim(r.promise_quote), '') = '' OR r.topic IS NULL THEN
    RAISE EXCEPTION 'A published promise names who made it and its kind, the instrument with its official link, the promise in its own words and its topic. (ctr_promise_complete)'
      USING ERRCODE = '23514', CONSTRAINT = 'ctr_promise_complete';
  END IF;
  IF NEW.approval_basis = 'owner_decision' AND r.check_status IS DISTINCT FROM 'passed' THEN
    RAISE EXCEPTION 'Under decision P a promise is published only after the independent check passed; an uncertain or failed promise is held for the owner. (ctr_owner_decision_needs_passed_check)'
      USING ERRCODE = '23514', CONSTRAINT = 'ctr_owner_decision_needs_passed_check';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS ctr_publish_rules ON obs_records;
CREATE TRIGGER ctr_publish_rules BEFORE INSERT OR UPDATE OF state, approval_basis ON obs_records
  FOR EACH ROW WHEN (NEW.dataset = 'commitments-tracker') EXECUTE FUNCTION ctr_publish_rules();

INSERT INTO ds_datasets (id, number, name, short_name, kind, status, public, description, coverage, update_frequency, update_policy, licence, licence_name, licence_url, licence_scope,
    citation, limitations, methodology_url, page_url, api_url, record_unit, position, updated_by) VALUES
  ('commitments-tracker', NULL, 'Commitments Tracker', 'Commitments Tracker', 'observatory', 'in_development', false,
   $t$Every public promise AI companies and governments made about AI safety, broken into single promises, with the evidence of whether it was kept.$t$,
   $t$The July 2023 White House voluntary commitments and the May 2024 Frontier AI Safety Commitments (each signatory), the published safety frameworks of the main frontier developers, and the Bletchley, Seoul and Paris summit declarations, as they are recorded. Not every promise of every organisation.$t$,
   'monthly', $t$Checked once a month: promises whose check-by date is near are read first. A new promise is published after an independent check against its sources and shows that it has not yet been reviewed by a person. A status of "not kept" is shown only after the owner has accepted it.$t$,
   'CC-BY-4.0', 'Creative Commons Attribution 4.0 International', 'https://creativecommons.org/licenses/by/4.0/',
   $t$aipolicy's own work (selection, structure, codebook, our summaries) is available under CC BY 4.0. Quoted words of the instruments and the evidence remain their authors' and keep their own terms; see each source.$t$,
   $t$aipolicy ({year}). Commitments Tracker, {edition}. https://aipolicy.ai/observatories/frontier-ai-commitments/commitments/ (accessed {accessed}).$t$,
   $j$["A status says what public primary sources show, on the date assessed. \"Not yet assessed\" means no evidence has been assessed yet; it does not mean the promise was not kept.", "A status of \"not kept\" needs a primary source that shows it and is shown only after a person has accepted it.", "Not every promise of every organisation is recorded."]$j$::jsonb,
   '/observatories/frontier-ai-commitments/commitments/methodology/', '/observatories/frontier-ai-commitments/commitments/', '/v1/commitments-tracker', 'promise', 96, 'migration 378')
ON CONFLICT (id) DO NOTHING;

INSERT INTO aip_targets (id, kind, label, ds_dataset, record_tables, collector, run, gated, default_frequency, label_follows_schedule, sla_days, expected_items_per_run, min_precision, datasets, first_release_open, fail_closed)
VALUES ('commitments-tracker', 'tracker', 'Commitments Tracker', true, '{obs_records,ctr_promises}', '{"kind":"admin_entry"}'::jsonb, false, false, 'monthly', true, 40, NULL, 0.95, '{}', true, false)
ON CONFLICT (id) DO NOTHING;
INSERT INTO aip_record_types (code, family_table, id_prefix, dataset_id, is_database, is_observatory_view, note)
VALUES ('ctr_promises', 'obs_records', 'CT', 'commitments-tracker', false, true, 'one single promise of one organisation in one instrument')
ON CONFLICT (code) DO NOTHING;

-- Its record type in the shared list constraints (as migrations 311 and 377).
DO $$
DECLARE t record; def text; cname text; vals text[];
BEGIN
  FOR t IN SELECT * FROM (VALUES
      ('rec_versions', 'subject_type', 'ctr_promises', 'intel_records'),
      ('ev_verification', 'subject_type', 'ctr_promises', 'intel_records'),
      ('reader_downloads', 'database', 'commitments-tracker', 'intel'),
      ('search_documents', 'doc_type', 'commitments-tracker', 'record')) AS v(tbl, col, val, known) LOOP
    SELECT c.conname, pg_get_constraintdef(c.oid) INTO cname, def FROM pg_constraint c
      WHERE c.conrelid = t.tbl::regclass AND c.contype = 'c' AND pg_get_constraintdef(c.oid) ~ ('\(+' || t.col || ' = ANY') ORDER BY c.conname LIMIT 1;
    IF def IS NULL THEN CONTINUE; END IF;
    IF position(t.val IN def) > 0 AND (position(quote_literal(t.val) IN def) > 0 OR def ~ ('[{,]"?' || t.val || '"?[,}]')) THEN CONTINUE; END IF;
    SELECT array_agg(DISTINCT v ORDER BY v) INTO vals FROM (
      SELECT m[1] AS v FROM regexp_matches(def, '''([A-Za-z_-]+)''::text', 'g') AS m
      UNION SELECT btrim(x, ' "') FROM unnest(string_to_array(substring(def from '''\{([^}]*)\}'''), ',')) AS x) y WHERE v IS NOT NULL AND v <> '';
    IF vals IS NULL OR NOT (t.known = ANY (vals)) THEN RAISE EXCEPTION 'migration 378: % could not be read: %', cname, def; END IF;
    EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', t.tbl, cname);
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (%I = ANY (%L::text[]))', t.tbl, cname, t.col, array_append(vals, t.val));
  END LOOP;
END $$;

-- Site search: published promises of a listed dataset only, so nothing is indexed before the go-live threshold lists it.
SELECT aip_search_register('commitments-tracker', 'obs_search_source', 'commitments-tracker', 'observatories', 'obs_records', 123);
