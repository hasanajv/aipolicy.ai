-- AI Socioeconomic Impact Observatory, trackers 2 and 3 (docs/OBSERVATORIES.md §30).
--
--   sei_series   OFFICIAL INDICATORS (dataset 'socioeconomic-indicators', public ids SX-…): one official statistical series
--                (producer, dataset code, indicator, unit, country) for one RELEASE of the producer, stored AS PUBLISHED:
--                periods and values are the producer's own strings (a missing value stays as the producer marks it),
--                with the producer's flags, the release (update) date, the API address and the licence. A new release is a
--                new candidate; the public page shows, per series, the latest release a person published.
--   spo_findings PUBLIC OPINION (dataset 'public-opinion-ai', public ids PO-…): one published result of a public survey on
--                AI, recorded exactly as published — survey, organisation, the question wording, the answer option, the
--                country, the fieldwork dates, the sample as stated, the result and the source's words.
--
-- Collectors create CANDIDATES only; a person publishes. No AI.
-- Rollback (in this order): DROP TRIGGER sei_series_neutral, spo_findings_neutral ON obs_records and their functions;
-- UPDATE obs_records SET state = 'archived' WHERE dataset IN ('socioeconomic-indicators','public-opinion-ai');
-- UPDATE ds_datasets SET status = 'retired' WHERE id IN ('socioeconomic-indicators','public-opinion-ai').

CREATE TABLE IF NOT EXISTS sei_series (
  id               text PRIMARY KEY REFERENCES obs_records(id) ON DELETE CASCADE,
  producer         text,                       -- e.g. Eurostat
  dataset_code     text,                       -- the producer's dataset code (isoc_eb_ai)
  series_key       text,                       -- dataset + dimension codes (stable across releases)
  indicator_label  text,                       -- as the producer labels it
  unit             text,                       -- as the producer labels it
  geo_code         text,                       -- the producer's geography code
  geo_label        text,                       -- as the producer labels it
  periods          text[] NOT NULL DEFAULT '{}',
  obs_values       text[] NOT NULL DEFAULT '{}',   -- as published, one per period
  obs_flags        text[] NOT NULL DEFAULT '{}',   -- the producer's flags as "<period>:<flag>" (e.g. "2023:b"), only for flagged periods
  release_date     text CHECK (release_date IS NULL OR release_date ~ '^\d{4}-\d{2}-\d{2}'),
  source_url       text,                       -- the API address the values were read from
  table_url        text,                       -- the producer's own table page
  licence_stated   text,
  selection_basis  text,
  CONSTRAINT sei_aligned CHECK (cardinality(periods) = cardinality(obs_values)),
  CONSTRAINT sei_flags_form CHECK (array_to_string(obs_flags, '|') ~ '^([^:|]+:[^|]+(\|[^:|]+:[^|]+)*)?$')
);
CREATE INDEX IF NOT EXISTS sei_series_key_idx ON sei_series (series_key, release_date);
CREATE OR REPLACE FUNCTION sei_published_values() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM sei_series d WHERE d.id = NEW.id AND (d.producer IS NULL OR d.series_key IS NULL OR d.unit IS NULL OR d.release_date IS NULL OR coalesce(btrim(d.source_url), '') = '' OR cardinality(d.periods) = 0)) THEN
    RAISE EXCEPTION 'A statistical series needs its producer, its series key, its unit, the release date, the address it was read from and its values. (sei_published_values)'
      USING ERRCODE = '23514', CONSTRAINT = 'sei_published_values';
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS sei_published_values ON sei_series;
CREATE CONSTRAINT TRIGGER sei_published_values AFTER INSERT OR UPDATE ON sei_series DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION sei_published_values();

CREATE TABLE IF NOT EXISTS spo_findings (
  id               text PRIMARY KEY REFERENCES obs_records(id) ON DELETE CASCADE,
  survey           text,                       -- the survey's own name
  organisation     text,                       -- who ran or published it
  question_key     text,                       -- groups the same question across countries (curated list key)
  question_wording text,                       -- exactly as published
  answer           text,                       -- the answer option(s) the result counts, as published
  field_start      text CHECK (field_start IS NULL OR field_start ~ '^\d{4}(-\d{2}(-\d{2})?)?$'),
  field_end        text CHECK (field_end IS NULL OR field_end ~ '^\d{4}(-\d{2}(-\d{2})?)?$'),
  published_on     text CHECK (published_on IS NULL OR published_on ~ '^\d{4}(-\d{2}(-\d{2})?)?$'),
  sample_stated    text,
  result_value     numeric CHECK (result_value IS NULL OR (result_value >= 0 AND result_value <= 100)),
  result_text      text,                       -- the result as published ("34%")
  source_url       text,
  source_quote     text,
  selection_basis  text,
  CONSTRAINT spo_quote_length CHECK (source_quote IS NULL OR length(btrim(source_quote)) BETWEEN 2 AND 1500)
);
CREATE INDEX IF NOT EXISTS spo_findings_q_idx ON spo_findings (question_key);
CREATE OR REPLACE FUNCTION spo_as_published() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM spo_findings d WHERE d.id = NEW.id AND (d.survey IS NULL OR d.question_wording IS NULL OR d.answer IS NULL OR d.result_text IS NULL OR coalesce(btrim(d.source_url), '') = '')) THEN
    RAISE EXCEPTION 'A survey result needs the survey, the question wording, the answer option, the result as published and the source address. (spo_as_published)'
      USING ERRCODE = '23514', CONSTRAINT = 'spo_as_published';
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS spo_as_published ON spo_findings;
CREATE CONSTRAINT TRIGGER spo_as_published AFTER INSERT OR UPDATE ON spo_findings DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION spo_as_published();

-- Our own words about an item never rank, praise or alarm (the source's words stay in its quote).
CREATE OR REPLACE FUNCTION sei_series_neutral() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (coalesce(NEW.title, '') || ' ' || coalesce(NEW.summary, '')) ~*
     '(\m(best|worst|most dangerous|leading|top[- ]ranked|number one|world''s first|breakthrough|catastrophic|alarming|shocking)\M)'
  THEN
    RAISE EXCEPTION 'Never a ranking or an alarm: our own title and summary are neutral; the source''s words are quoted. (sei_series_neutral)'
      USING ERRCODE = '23514', CONSTRAINT = 'sei_series_neutral';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS sei_series_neutral ON obs_records;
CREATE TRIGGER sei_series_neutral BEFORE INSERT OR UPDATE OF title, summary ON obs_records
  FOR EACH ROW WHEN (NEW.dataset = 'socioeconomic-indicators') EXECUTE FUNCTION sei_series_neutral();

INSERT INTO ds_datasets (id, number, name, short_name, kind, status, public, description, coverage, update_frequency, update_policy, licence, licence_name, licence_url, licence_scope,
    citation, limitations, methodology_url, page_url, api_url, record_unit, position, updated_by) VALUES
  ('socioeconomic-indicators', NULL, 'AI Socioeconomic Indicators', 'Indicators', 'observatory', 'in_development', false,
   $t$DRAFT — wording for the owner's approval. Official statistics on AI adoption, stored as the producer publishes them (values, unit, flags, release date, licence) and shown as charts per country. Shown on the AI Socioeconomic Impact Observatory page; not a database of its own.$t$,
   $t$DRAFT — Series of free official statistics with open licences, read from the producers' own APIs.$t$,
   'monthly', $t$DRAFT — Read from the producer's API once a month inside the monthly update; a new release becomes a candidate and a person checks it before publication.$t$,
   'CC-BY-4.0', 'Creative Commons Attribution 4.0 International', 'https://creativecommons.org/licenses/by/4.0/',
   $t$aipolicy's own work (selection, classification, structure). Quoted words and published values remain their authors' and keep their own terms; see each source.$t$,
   $t$aipolicy ({year}). AI Socioeconomic Indicators, {edition}. https://aipolicy.ai/observatories/ai-socioeconomic/ (accessed {accessed}).$t$,
   $j$["DRAFT — Values are the producer's, unchanged; aipolicy does not estimate, fill, combine or rank them. Definitions and coverage are the producer's."]$j$::jsonb,
   '/observatories/ai-socioeconomic/', '/observatories/ai-socioeconomic/', '/v1/observatories/ai-socioeconomic', 'series', 235, 'migration 319')
ON CONFLICT (id) DO NOTHING;

-- The record type joins the shared lists (record versions, verification dimensions, reader downloads, search index),
-- read from each constraint in both stored forms and every value kept (the block of migrations 140/290/310).
DO $$
DECLARE t record; def text; cname text; vals text[];
BEGIN
  FOR t IN SELECT * FROM (VALUES
      ('rec_versions', 'subject_type', 'sei_series', 'intel_records'),
      ('ev_verification', 'subject_type', 'sei_series', 'intel_records'),
      ('reader_downloads', 'database', 'socioeconomic-indicators', 'intel'),
      ('search_documents', 'doc_type', 'socioeconomic-indicators', 'record')) AS v(tbl, col, val, known) LOOP
    SELECT c.conname, pg_get_constraintdef(c.oid) INTO cname, def FROM pg_constraint c
      WHERE c.conrelid = t.tbl::regclass AND c.contype = 'c' AND pg_get_constraintdef(c.oid) ~ ('\(+' || t.col || ' = ANY') ORDER BY c.conname LIMIT 1;
    IF def IS NULL THEN RAISE EXCEPTION 'migration 319: no list constraint found on %.%', t.tbl, t.col; END IF;
    IF position(t.val IN def) > 0 AND (position(quote_literal(t.val) IN def) > 0 OR def ~ ('[{,]"?' || t.val || '"?[,}]')) THEN CONTINUE; END IF;
    SELECT array_agg(DISTINCT v ORDER BY v) INTO vals FROM (
      SELECT m[1] AS v FROM regexp_matches(def, '''([A-Za-z_-]+)''::text', 'g') AS m
      UNION SELECT btrim(x, ' "') FROM unnest(string_to_array(substring(def from '''\{([^}]*)\}'''), ',')) AS x) y WHERE v IS NOT NULL AND v <> '';
    IF vals IS NULL OR NOT (t.known = ANY (vals)) THEN RAISE EXCEPTION 'migration 319: % could not be read: %', cname, def; END IF;
    EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', t.tbl, cname);
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (%I = ANY (%L::text[]))', t.tbl, cname, t.col, array_append(vals, t.val));
  END LOOP;
END $$;

-- Our own words about an item never rank, praise or alarm (the source's words stay in its quote).
CREATE OR REPLACE FUNCTION spo_findings_neutral() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (coalesce(NEW.title, '') || ' ' || coalesce(NEW.summary, '')) ~*
     '(\m(best|worst|most dangerous|leading|top[- ]ranked|number one|world''s first|breakthrough|catastrophic|alarming|shocking)\M)'
  THEN
    RAISE EXCEPTION 'Never a ranking or an alarm: our own title and summary are neutral; the source''s words are quoted. (spo_findings_neutral)'
      USING ERRCODE = '23514', CONSTRAINT = 'spo_findings_neutral';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS spo_findings_neutral ON obs_records;
CREATE TRIGGER spo_findings_neutral BEFORE INSERT OR UPDATE OF title, summary ON obs_records
  FOR EACH ROW WHEN (NEW.dataset = 'public-opinion-ai') EXECUTE FUNCTION spo_findings_neutral();

INSERT INTO ds_datasets (id, number, name, short_name, kind, status, public, description, coverage, update_frequency, update_policy, licence, licence_name, licence_url, licence_scope,
    citation, limitations, methodology_url, page_url, api_url, record_unit, position, updated_by) VALUES
  ('public-opinion-ai', NULL, 'Public Opinion on AI', 'Public opinion', 'observatory', 'in_development', false,
   $t$DRAFT — wording for the owner's approval. Results of major public surveys on AI recorded exactly as published: question wording, answer, country, fieldwork dates, sample and result, with the source. Shown on the AI Socioeconomic Impact Observatory page; not a database of its own.$t$,
   $t$DRAFT — Results from a curated list of survey publications, each re-checked against its source every month; new surveys are added by a person.$t$,
   'monthly', $t$DRAFT — The collector of the monthly update re-checks every result on its source; a person adds new survey results in the admin and checks every item before publication.$t$,
   'CC-BY-4.0', 'Creative Commons Attribution 4.0 International', 'https://creativecommons.org/licenses/by/4.0/',
   $t$aipolicy's own work (selection, classification, structure). Quoted words and published values remain their authors' and keep their own terms; see each source.$t$,
   $t$aipolicy ({year}). Public Opinion on AI, {edition}. https://aipolicy.ai/observatories/ai-socioeconomic/ (accessed {accessed}).$t$,
   $j$["DRAFT — Results are the survey organisation's, unchanged; question wording, samples and fieldwork differ between surveys, so results of different surveys are not compared with each other."]$j$::jsonb,
   '/observatories/ai-socioeconomic/', '/observatories/ai-socioeconomic/', '/v1/observatories/ai-socioeconomic', 'survey result', 236, 'migration 319')
ON CONFLICT (id) DO NOTHING;

-- The record type joins the shared lists (record versions, verification dimensions, reader downloads, search index),
-- read from each constraint in both stored forms and every value kept (the block of migrations 140/290/310).
DO $$
DECLARE t record; def text; cname text; vals text[];
BEGIN
  FOR t IN SELECT * FROM (VALUES
      ('rec_versions', 'subject_type', 'spo_findings', 'intel_records'),
      ('ev_verification', 'subject_type', 'spo_findings', 'intel_records'),
      ('reader_downloads', 'database', 'public-opinion-ai', 'intel'),
      ('search_documents', 'doc_type', 'public-opinion-ai', 'record')) AS v(tbl, col, val, known) LOOP
    SELECT c.conname, pg_get_constraintdef(c.oid) INTO cname, def FROM pg_constraint c
      WHERE c.conrelid = t.tbl::regclass AND c.contype = 'c' AND pg_get_constraintdef(c.oid) ~ ('\(+' || t.col || ' = ANY') ORDER BY c.conname LIMIT 1;
    IF def IS NULL THEN RAISE EXCEPTION 'migration 319: no list constraint found on %.%', t.tbl, t.col; END IF;
    IF position(t.val IN def) > 0 AND (position(quote_literal(t.val) IN def) > 0 OR def ~ ('[{,]"?' || t.val || '"?[,}]')) THEN CONTINUE; END IF;
    SELECT array_agg(DISTINCT v ORDER BY v) INTO vals FROM (
      SELECT m[1] AS v FROM regexp_matches(def, '''([A-Za-z_-]+)''::text', 'g') AS m
      UNION SELECT btrim(x, ' "') FROM unnest(string_to_array(substring(def from '''\{([^}]*)\}'''), ',')) AS x) y WHERE v IS NOT NULL AND v <> '';
    IF vals IS NULL OR NOT (t.known = ANY (vals)) THEN RAISE EXCEPTION 'migration 319: % could not be read: %', cname, def; END IF;
    EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', t.tbl, cname);
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (%I = ANY (%L::text[]))', t.tbl, cname, t.col, array_append(vals, t.val));
  END LOOP;
END $$;
