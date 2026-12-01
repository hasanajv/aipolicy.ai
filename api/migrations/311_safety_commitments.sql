-- AI Safety & Alignment Observatory, step 2 (owner decision of 1 Dec 2026: observatories are products with their own
-- items; docs/OBSERVATORIES.md §0, §25). A SAFETY COMMITMENT is one promise an AI developer made in public — a summit's
-- frontier AI safety commitments, a government's voluntary commitments, the EU General-Purpose AI Code of Practice — split
-- into individual promises, each with the instrument's own words, the source that names the developer, and the EVIDENCE OF
-- DELIVERY as a public source states it (done / done after the stated date / partial / no public evidence found / not yet
-- due / not yet assessed), with that source's words. Never an editorial verdict: our title is neutral (osc_never_ranks).
--
--   osc_commitments   SAFETY COMMITMENTS (dataset 'safety-commitments', public ids SC-…), on the observatory scaffold (066):
--                     sources, claims, versions, verification dimensions, review before publication, the monthly gate.
--
-- Hard rules here: every promise carries the instrument's address and words and the words that name the developer
-- (osc_quoted, checked at commit); a delivery status of done / done after the stated date / partial needs the evidence's
-- address and words (osc_delivery_evidenced). Collectors create CANDIDATES only (obs_published_by_a_person, 066).
-- Not listed as a database (public = false): shown on the AI Safety observatory page once a person published it. No AI.
-- Rollback (in this order): DROP TRIGGER osc_never_ranks ON obs_records; DROP FUNCTION osc_never_ranks();
-- UPDATE obs_records SET state = 'archived' WHERE dataset = 'safety-commitments' (never deleted);
-- UPDATE ds_datasets SET status = 'retired' WHERE id = 'safety-commitments' (every route answers 404).

CREATE TABLE IF NOT EXISTS osc_commitments (
  id                   text PRIMARY KEY REFERENCES obs_records(id) ON DELETE CASCADE,
  developer_name       text,                     -- as the instrument names it
  developer_entity_id  text REFERENCES ent_entities(id) ON DELETE SET NULL,
  instrument           text CHECK (instrument IN ('seoul_frontier_2024','us_voluntary_2023','eu_gpai_code_2025','developer_framework','other')),
  instrument_title     text,
  promise_quote        text,                     -- the promise in the instrument's own words
  promise_url          text,
  named_quote          text,                     -- the words of the source that name the developer as a signatory
  made_on              text CHECK (made_on IS NULL OR made_on ~ '^\d{4}(-\d{2}(-\d{2})?)?$'),
  made_on_basis        text,                     -- what the date is (e.g. "the date the Code was published"; never a signature date unless stated)
  signed_on            text CHECK (signed_on IS NULL OR signed_on ~ '^\d{4}(-\d{2}(-\d{2})?)?$'),   -- only when a source states the developer's own signature date
  signed_on_note       text,                     -- e.g. "Signature date: not stated by the Commission"
  due_on               text CHECK (due_on IS NULL OR due_on ~ '^\d{4}(-\d{2}(-\d{2})?)?$'),
  due_quote            text,                     -- the words that set the date (e.g. the summit's dates)
  due_url              text,
  delivery_status      text NOT NULL DEFAULT 'not_assessed' CHECK (delivery_status IN ('done','done_after_due','partial','no_public_evidence','not_yet_due','not_assessed')),
  delivery_url         text,
  delivery_quote       text,
  delivery_on          text CHECK (delivery_on IS NULL OR delivery_on ~ '^\d{4}(-\d{2}(-\d{2})?)?$'),
  delivery_checked_on  date,
  delivery_on_basis    text,                     -- how the evidence's date is known (stated in the document, the developer's page, document metadata, file name)
  needs_person         text,                     -- internal: why a person must decide the status (e.g. a date known only from a file name)
  delivery_basis       text,                     -- internal: the written rule or the person's note that set the status
  selection_basis      text,                     -- internal
  CONSTRAINT osc_quote_length CHECK (promise_quote IS NULL OR length(btrim(promise_quote)) BETWEEN 10 AND 2000)
);
CREATE OR REPLACE FUNCTION osc_quoted() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM osc_commitments c WHERE c.id = NEW.id AND (c.developer_name IS NULL OR c.instrument IS NULL
      OR coalesce(btrim(c.promise_url), '') = '' OR coalesce(btrim(c.promise_quote), '') = '' OR coalesce(btrim(c.named_quote), '') = '')) THEN
    RAISE EXCEPTION 'A commitment needs its developer, instrument, the instrument''s address and words and the words that name the developer. (osc_quoted)'
      USING ERRCODE = '23514', CONSTRAINT = 'osc_quoted';
  END IF;
  IF EXISTS (SELECT 1 FROM osc_commitments c WHERE c.id = NEW.id AND c.delivery_status IN ('done','done_after_due','partial')
      AND (coalesce(btrim(c.delivery_url), '') = '' OR coalesce(btrim(c.delivery_quote), '') = '')) THEN
    RAISE EXCEPTION 'A status of delivery (done, done after the stated date, partial) needs the evidence''s address and words. (osc_delivery_evidenced)'
      USING ERRCODE = '23514', CONSTRAINT = 'osc_delivery_evidenced';
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS osc_quoted ON osc_commitments;
CREATE CONSTRAINT TRIGGER osc_quoted AFTER INSERT OR UPDATE ON osc_commitments DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION osc_quoted();
CREATE INDEX IF NOT EXISTS osc_commitments_dev_idx ON osc_commitments (lower(developer_name), instrument);

-- Our own words (title, summary) never rank, score or pass a verdict; the sources' words stay in their quote fields.
CREATE OR REPLACE FUNCTION osc_never_ranks() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (coalesce(NEW.title, '') || ' ' || coalesce(NEW.summary, '')) ~*
     '(\m(best|worst|most (capable|powerful|responsible|safe)|state[- ]of[- ]the[- ]art|leading|laggards?|top[- ]ranked|number one|world''s first|breakthrough|failed|broke (its|their) promise)\M|\m(beats|outperforms|surpasses)\M)'
  THEN
    RAISE EXCEPTION 'Never a ranking or a verdict: our own title and summary describe the item neutrally; the source''s words are quoted. (osc_never_ranks)'
      USING ERRCODE = '23514', CONSTRAINT = 'osc_never_ranks';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS osc_never_ranks ON obs_records;
CREATE TRIGGER osc_never_ranks BEFORE INSERT OR UPDATE OF title, summary ON obs_records
  FOR EACH ROW WHEN (NEW.dataset = 'safety-commitments') EXECUTE FUNCTION osc_never_ranks();

INSERT INTO ds_datasets (id, number, name, short_name, kind, status, public, description, coverage, update_frequency, update_policy, licence, licence_name, licence_url, licence_scope,
    citation, limitations, methodology_url, page_url, api_url, record_unit, position, updated_by) VALUES
  ('safety-commitments', NULL, 'Safety Commitments', 'Commitments', 'observatory', 'in_development', false,
   $t$DRAFT — wording for the owner's approval. Public safety commitments of AI developers, split into individual promises, each with the instrument's own words and the public evidence of delivery as its source states it. Shown on the AI Safety & Alignment observatory page; not a database of its own.$t$,
   $t$DRAFT — Promises of the instruments in the curated list (summit frontier AI safety commitments, government voluntary commitments, the EU General-Purpose AI Code of Practice). Not every promise of every developer.$t$,
   'monthly', $t$DRAFT — Checked once a month inside the monthly update: the instruments' official pages are read again; every candidate is checked by a person against its sources before publication.$t$,
   'CC-BY-4.0', 'Creative Commons Attribution 4.0 International', 'https://creativecommons.org/licenses/by/4.0/',
   $t$aipolicy's own work (selection, classification, structure). Quoted words remain their authors' and keep their own terms; see each source.$t$,
   $t$aipolicy ({year}). Safety Commitments, {edition}. https://aipolicy.ai/observatories/ai-safety/ (accessed {accessed}).$t$,
   $j$["DRAFT — A delivery status says what a public source shows, with its words; “no public evidence found” means none was found where we looked, not that nothing was done. Not an assessment of a developer."]$j$::jsonb,
   '/observatories/ai-safety/', '/observatories/ai-safety/', '/v1/observatories/ai-safety', 'commitment', 231, 'migration 311')
ON CONFLICT (id) DO NOTHING;

DO $$
DECLARE t record; def text; cname text; vals text[];
BEGIN
  FOR t IN SELECT * FROM (VALUES
      ('rec_versions', 'subject_type', 'osc_commitments', 'intel_records'),
      ('ev_verification', 'subject_type', 'osc_commitments', 'intel_records'),
      ('reader_downloads', 'database', 'safety-commitments', 'intel'),
      ('search_documents', 'doc_type', 'safety-commitments', 'record')) AS v(tbl, col, val, known) LOOP
    SELECT c.conname, pg_get_constraintdef(c.oid) INTO cname, def FROM pg_constraint c
      WHERE c.conrelid = t.tbl::regclass AND c.contype = 'c' AND pg_get_constraintdef(c.oid) ~ ('\(+' || t.col || ' = ANY') ORDER BY c.conname LIMIT 1;
    IF def IS NULL THEN RAISE EXCEPTION 'migration 311: no list constraint found on %.%', t.tbl, t.col; END IF;
    IF position(t.val IN def) > 0 AND (position(quote_literal(t.val) IN def) > 0 OR def ~ ('[{,]"?' || t.val || '"?[,}]')) THEN CONTINUE; END IF;
    SELECT array_agg(DISTINCT v ORDER BY v) INTO vals FROM (
      SELECT m[1] AS v FROM regexp_matches(def, '''([A-Za-z_-]+)''::text', 'g') AS m
      UNION SELECT btrim(x, ' "') FROM unnest(string_to_array(substring(def from '''\{([^}]*)\}'''), ',')) AS x) y WHERE v IS NOT NULL AND v <> '';
    IF vals IS NULL OR NOT (t.known = ANY (vals)) THEN RAISE EXCEPTION 'migration 311: % could not be read: %', cname, def; END IF;
    EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', t.tbl, cname);
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (%I = ANY (%L::text[]))', t.tbl, cname, t.col, array_append(vals, t.val));
  END LOOP;
END $$;
