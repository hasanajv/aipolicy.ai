-- AI Socioeconomic Impact Observatory, tracker 1: the EVIDENCE TRACKER (docs/OBSERVATORIES.md §30). Empirical studies of
-- AI and employment, productivity, wages, inequality, education, public services and welfare.
--
--   sev_studies   (dataset 'socioeconomic-evidence', public ids SE-…): the study's EVIDENCE CODING only — method (RCT,
--                 quasi-experiment, survey, administrative data, modelling), outcomes measured, countries, sectors and the
--                 sample as stated, and the finding: quoted from the abstract where its licence allows reuse
--                 (finding_basis 'abstract_quote'), otherwise a short neutral description of the OUTCOME MEASURED, never of
--                 its direction or size ('outcome_description'), with the link.
--                 The publication itself — title, authors, venue, date, DOI, abstract and its licence — is NEVER repeated:
--                 every study points to its Research Publications record (publication_id, one coding per publication;
--                 owner rule "do not repeat ourselves"). A paper not yet in Research Publications is added there first,
--                 through that record type's own collector path.
--                 The date shown is the study's FIRST public release (a working paper or preprint: first_public_on, with its
--                 address and basis); the journal date stays on the Research Publications record and is shown beside it.
--
-- Collectors create CANDIDATES only; a person checks the coding against the paper and publishes. No AI.
-- Rollback (in this order): DROP TRIGGER sev_studies_neutral ON obs_records; DROP FUNCTION sev_studies_neutral();
-- UPDATE obs_records SET state = 'archived' WHERE dataset = 'socioeconomic-evidence';
-- UPDATE ds_datasets SET status = 'retired' WHERE id = 'socioeconomic-evidence'.

CREATE TABLE IF NOT EXISTS sev_studies (
  id               text PRIMARY KEY REFERENCES obs_records(id) ON DELETE CASCADE,
  publication_id   text REFERENCES obs_records(id) ON DELETE RESTRICT,
  method           text CHECK (method IN ('rct','quasi_experiment','survey','administrative_data','modelling')),
  outcomes         text[] NOT NULL DEFAULT '{}',
  study_countries  text[] NOT NULL DEFAULT '{}',   -- ISO 3166-1 alpha-2, or 'XX' for a cross-country or global study
  sectors          text[] NOT NULL DEFAULT '{}',   -- as the study names them
  sample_stated    text,                           -- as stated (e.g. "5,179 customer-support agents")
  finding          text,
  finding_basis    text CHECK (finding_basis IN ('abstract_quote','outcome_description')),
  finding_source_url text,
  first_public_on  text CHECK (first_public_on IS NULL OR first_public_on ~ '^\d{4}(-\d{2}(-\d{2})?)?$'),   -- the FIRST public release (working paper, preprint)
  first_public_url text,                           -- where that first release is
  first_public_basis text,                         -- how the date is known (e.g. "NBER Working Paper 31161, issue date April 2023")
  selection_basis  text,
  CONSTRAINT sev_finding_length CHECK (finding IS NULL OR length(btrim(finding)) BETWEEN 10 AND 1500),
  CONSTRAINT sev_outcomes_known CHECK (outcomes <@ ARRAY['employment','productivity','wages','inequality','education','public_services','welfare']::text[]),
  CONSTRAINT sev_countries_form CHECK (array_to_string(study_countries, ',') ~ '^([A-Z]{2}(,[A-Z]{2})*)?$')
);
CREATE UNIQUE INDEX IF NOT EXISTS sev_studies_publication_uq ON sev_studies (publication_id);
CREATE OR REPLACE FUNCTION sev_coded() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM sev_studies d WHERE d.id = NEW.id AND (d.publication_id IS NULL OR d.method IS NULL OR cardinality(d.outcomes) = 0 OR coalesce(btrim(d.finding), '') = '' OR d.finding_basis IS NULL)) THEN
    RAISE EXCEPTION 'A study needs its Research Publications record, its method, at least one outcome and its finding with the finding''s basis. (sev_coded)'
      USING ERRCODE = '23514', CONSTRAINT = 'sev_coded';
  END IF;
  IF EXISTS (SELECT 1 FROM sev_studies d JOIN obs_records p ON p.id = d.publication_id WHERE d.id = NEW.id AND p.dataset <> 'research-publications') THEN
    RAISE EXCEPTION 'A study points to a Research Publications record. (sev_coded)' USING ERRCODE = '23514', CONSTRAINT = 'sev_coded';
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS sev_coded ON sev_studies;
CREATE CONSTRAINT TRIGGER sev_coded AFTER INSERT OR UPDATE ON sev_studies DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION sev_coded();

-- Our own words about an item never rank, praise or alarm (the source's words stay in its quote).
CREATE OR REPLACE FUNCTION sev_studies_neutral() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (coalesce(NEW.title, '') || ' ' || coalesce(NEW.summary, '')) ~*
     '(\m(best|worst|most dangerous|leading|top[- ]ranked|number one|world''s first|breakthrough|catastrophic|alarming|shocking)\M)'
  THEN
    RAISE EXCEPTION 'Never a ranking or an alarm: our own title and summary are neutral; the source''s words are quoted. (sev_studies_neutral)'
      USING ERRCODE = '23514', CONSTRAINT = 'sev_studies_neutral';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS sev_studies_neutral ON obs_records;
CREATE TRIGGER sev_studies_neutral BEFORE INSERT OR UPDATE OF title, summary ON obs_records
  FOR EACH ROW WHEN (NEW.dataset = 'socioeconomic-evidence') EXECUTE FUNCTION sev_studies_neutral();

INSERT INTO ds_datasets (id, number, name, short_name, kind, status, public, description, coverage, update_frequency, update_policy, licence, licence_name, licence_url, licence_scope,
    citation, limitations, methodology_url, page_url, api_url, record_unit, position, updated_by) VALUES
  ('socioeconomic-evidence', NULL, 'AI Socioeconomic Evidence', 'Evidence', 'observatory', 'in_development', false,
   $t$DRAFT — wording for the owner's approval. The evidence coding of empirical studies on AI and employment, productivity, wages, inequality, education, public services and welfare: method, outcomes, countries, sectors, sample and the finding as the abstract states it. The publications themselves are Research Publications records. Shown on the AI Socioeconomic Impact Observatory page; not a database of its own.$t$,
   $t$DRAFT — Empirical studies found by the Research Publications collector and written method rules, and a curated list of key studies. Not a systematic review.$t$,
   'monthly', $t$DRAFT — The collector of the monthly update codes new Research Publications that meet the written criteria as candidates; a person checks every coding against the paper before publication.$t$,
   'CC-BY-4.0', 'Creative Commons Attribution 4.0 International', 'https://creativecommons.org/licenses/by/4.0/',
   $t$aipolicy's own work (selection, classification, structure). Quoted words and published values remain their authors' and keep their own terms; see each source.$t$,
   $t$aipolicy ({year}). AI Socioeconomic Evidence, {edition}. https://aipolicy.ai/observatories/ai-socioeconomic/ (accessed {accessed}).$t$,
   $j$["DRAFT — A finding is quoted from the study's abstract where its licence allows, or described by the outcome it measures; aipolicy does not grade studies, combine their results or say which is right."]$j$::jsonb,
   '/observatories/ai-socioeconomic/', '/observatories/ai-socioeconomic/', '/v1/observatories/ai-socioeconomic', 'study', 234, 'migration 318')
ON CONFLICT (id) DO NOTHING;

-- The record type joins the shared lists (record versions, verification dimensions, reader downloads, search index),
-- read from each constraint in both stored forms and every value kept (the block of migrations 140/290/310).
DO $$
DECLARE t record; def text; cname text; vals text[];
BEGIN
  FOR t IN SELECT * FROM (VALUES
      ('rec_versions', 'subject_type', 'sev_studies', 'intel_records'),
      ('ev_verification', 'subject_type', 'sev_studies', 'intel_records'),
      ('reader_downloads', 'database', 'socioeconomic-evidence', 'intel'),
      ('search_documents', 'doc_type', 'socioeconomic-evidence', 'record')) AS v(tbl, col, val, known) LOOP
    SELECT c.conname, pg_get_constraintdef(c.oid) INTO cname, def FROM pg_constraint c
      WHERE c.conrelid = t.tbl::regclass AND c.contype = 'c' AND pg_get_constraintdef(c.oid) ~ ('\(+' || t.col || ' = ANY') ORDER BY c.conname LIMIT 1;
    IF def IS NULL THEN RAISE EXCEPTION 'migration 318: no list constraint found on %.%', t.tbl, t.col; END IF;
    IF position(t.val IN def) > 0 AND (position(quote_literal(t.val) IN def) > 0 OR def ~ ('[{,]"?' || t.val || '"?[,}]')) THEN CONTINUE; END IF;
    SELECT array_agg(DISTINCT v ORDER BY v) INTO vals FROM (
      SELECT m[1] AS v FROM regexp_matches(def, '''([A-Za-z_-]+)''::text', 'g') AS m
      UNION SELECT btrim(x, ' "') FROM unnest(string_to_array(substring(def from '''\{([^}]*)\}'''), ',')) AS x) y WHERE v IS NOT NULL AND v <> '';
    IF vals IS NULL OR NOT (t.known = ANY (vals)) THEN RAISE EXCEPTION 'migration 318: % could not be read: %', cname, def; END IF;
    EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', t.tbl, cname);
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (%I = ANY (%L::text[]))', t.tbl, cname, t.col, array_append(vals, t.val));
  END LOOP;
END $$;
