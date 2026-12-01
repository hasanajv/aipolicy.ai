-- AI Risk Intelligence Observatory, tracker 1: the RISK REGISTER (owner decision of 1 Dec 2026: observatories are products
-- with their own trackers; docs/OBSERVATORIES.md §29). The register is a structured catalogue of AI risk categories; for
-- each category it holds what OFFICIAL sources say, in their own words:
--
--   arr_statements   AI RISK REGISTER STATEMENTS (dataset 'ai-risk-register', public ids RR-…): one sourced statement about
--                    one risk category — either its DEFINITION (role 'definition') or what an official assessment says
--                    about it (role 'assessment'), always with the source address and the source's EXACT words, and, for
--                    an assessment statement, the EVIDENCE LEVEL the words support:
--                      documented_events    — the source reports that the harm or misuse has occurred;
--                      potential_risk       — the source says AI can or could cause it (capabilities, tests, lab
--                                             evidence) without reporting real-world occurrence;
--                      speculative_scenario — the source presents it as a hypothesised scenario on which experts disagree.
--                    The level is proposed by the curated list's written rule and DECIDED by the person who approves the
--                    statement (never AI). A speculative scenario is never shown as a fact.
--
-- The register's category codes are those of the observatories' risk taxonomy (taxonomy.ts, migration 290) without
-- 'incidents_failures' as a mere evidence type (kept as "malfunctions and failures"), plus three categories of the official
-- assessments: harmful content and fraud, privacy, labour-market disruption. Incidents are NOT copied here: the register
-- links to the Incident Map and counts its cases (docs/OBSERVATORIES.md §29.3). An assessment statement may point to its
-- record in the risk-assessments tracker (migration 317); the FK to obs_records is generic.
--
-- Never public by itself: collectors only create CANDIDATES (obs_published_by_a_person, 066); the dataset is
-- 'in_development' and not listed as a database (public = false). No AI.
-- Rollback (in this order): DROP TRIGGER arr_statements_neutral ON obs_records; DROP FUNCTION arr_statements_neutral();
-- UPDATE obs_records SET state = 'archived' WHERE dataset = 'ai-risk-register' (never deleted);
-- UPDATE ds_datasets SET status = 'retired' WHERE id = 'ai-risk-register' (every public route answers 404).

CREATE TABLE IF NOT EXISTS arr_statements (
  id               text PRIMARY KEY REFERENCES obs_records(id) ON DELETE CASCADE,
  category         text CHECK (category IN ('cyber_risk','bio_chem_misuse','autonomous_systems_risk','misinformation_manipulation','harmful_content_fraud','algorithmic_discrimination',
                                            'privacy','power_concentration','critical_infrastructure','labour_displacement','incidents_failures','systemic_risk')),
  role             text CHECK (role IN ('definition','assessment')),
  evidence_level   text CHECK (evidence_level IN ('documented_events','potential_risk','speculative_scenario')),
  quote            text,                 -- the source's own words, never rewritten
  source_url       text,
  source_title     text,
  source_publisher text,
  source_date      text CHECK (source_date IS NULL OR source_date ~ '^\d{4}(-\d{2}(-\d{2})?)?$'),
  locator          text,                 -- page or section as the source numbers it
  source_licence   text,                 -- the source's licence as it states it (e.g. "Open Government Licence v3.0")
  assessment_id    text REFERENCES obs_records(id) ON DELETE SET NULL,
  source_date_basis text,                -- how the source date is known (e.g. "page date modified"), when not the document's own date
  selection_basis  text,                 -- internal: the curated list entry or person that proposed it
  CONSTRAINT arr_quote_length CHECK (quote IS NULL OR length(btrim(quote)) BETWEEN 10 AND 1500),
  CONSTRAINT arr_level_by_role CHECK ((role = 'definition' AND evidence_level IS NULL) OR (role = 'assessment' AND evidence_level IS NOT NULL) OR role IS NULL)
);
CREATE OR REPLACE FUNCTION arr_quoted() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM arr_statements d WHERE d.id = NEW.id AND (d.category IS NULL OR d.role IS NULL OR coalesce(btrim(d.source_url), '') = '' OR coalesce(btrim(d.quote), '') = '')) THEN
    RAISE EXCEPTION 'A risk register statement needs its category, its role, the source address and the source''s own words. (arr_quoted)'
      USING ERRCODE = '23514', CONSTRAINT = 'arr_quoted';
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS arr_quoted ON arr_statements;
CREATE CONSTRAINT TRIGGER arr_quoted AFTER INSERT OR UPDATE ON arr_statements DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION arr_quoted();
CREATE INDEX IF NOT EXISTS arr_statements_cat_idx ON arr_statements (category, evidence_level);
CREATE INDEX IF NOT EXISTS arr_statements_assessment_idx ON arr_statements (assessment_id);

-- Our own words about an item never rank, praise or alarm (the source's words stay in its quote).
CREATE OR REPLACE FUNCTION arr_statements_neutral() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (coalesce(NEW.title, '') || ' ' || coalesce(NEW.summary, '')) ~*
     '(\m(best|worst|most dangerous|leading|top[- ]ranked|number one|world''s first|breakthrough|catastrophic|alarming|shocking)\M)'
  THEN
    RAISE EXCEPTION 'Never a ranking or an alarm: our own title and summary are neutral; the source''s words are quoted. (arr_statements_neutral)'
      USING ERRCODE = '23514', CONSTRAINT = 'arr_statements_neutral';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS arr_statements_neutral ON obs_records;
CREATE TRIGGER arr_statements_neutral BEFORE INSERT OR UPDATE OF title, summary ON obs_records
  FOR EACH ROW WHEN (NEW.dataset = 'ai-risk-register') EXECUTE FUNCTION arr_statements_neutral();

INSERT INTO ds_datasets (id, number, name, short_name, kind, status, public, description, coverage, update_frequency, update_policy, licence, licence_name, licence_url, licence_scope,
    citation, limitations, methodology_url, page_url, api_url, record_unit, position, updated_by) VALUES
  ('ai-risk-register', NULL, 'AI Risk Register', 'Risk register', 'observatory', 'in_development', false,
   $t$DRAFT — wording for the owner's approval. A catalogue of AI risk categories: for each category its definition and what official assessments say about it, in their own words, with the evidence level the words support (documented events, potential risk, speculative scenario). Shown on the AI Risk Intelligence Observatory page; not a database of its own.$t$,
   $t$DRAFT — Statements from a curated list of official and intergovernmental assessments, each re-checked against its source every month. Not every assessment, and not every risk.$t$,
   'monthly', $t$DRAFT — The collector of the monthly update re-checks every statement's words on its source; new statements are added by a person in the admin when a new assessment is published. Every statement is checked by a person before publication.$t$,
   'CC-BY-4.0', 'Creative Commons Attribution 4.0 International', 'https://creativecommons.org/licenses/by/4.0/',
   $t$aipolicy's own work (selection, classification, structure). Quoted words and published values remain their authors' and keep their own terms; see each source.$t$,
   $t$aipolicy ({year}). AI Risk Register, {edition}. https://aipolicy.ai/observatories/ai-risk/ (accessed {accessed}).$t$,
   $j$["DRAFT — A statement is what its source says, quoted; the evidence level is a person's reading of those words by a written rule, not a measure of how likely or how severe a risk is."]$j$::jsonb,
   '/observatories/ai-risk/', '/observatories/ai-risk/', '/v1/observatories/ai-risk', 'statement', 231, 'migration 315')
ON CONFLICT (id) DO NOTHING;

-- The record type joins the shared lists (record versions, verification dimensions, reader downloads, search index),
-- read from each constraint in both stored forms and every value kept (the block of migrations 140/290/310).
DO $$
DECLARE t record; def text; cname text; vals text[];
BEGIN
  FOR t IN SELECT * FROM (VALUES
      ('rec_versions', 'subject_type', 'arr_statements', 'intel_records'),
      ('ev_verification', 'subject_type', 'arr_statements', 'intel_records'),
      ('reader_downloads', 'database', 'ai-risk-register', 'intel'),
      ('search_documents', 'doc_type', 'ai-risk-register', 'record')) AS v(tbl, col, val, known) LOOP
    SELECT c.conname, pg_get_constraintdef(c.oid) INTO cname, def FROM pg_constraint c
      WHERE c.conrelid = t.tbl::regclass AND c.contype = 'c' AND pg_get_constraintdef(c.oid) ~ ('\(+' || t.col || ' = ANY') ORDER BY c.conname LIMIT 1;
    IF def IS NULL THEN RAISE EXCEPTION 'migration 315: no list constraint found on %.%', t.tbl, t.col; END IF;
    IF position(t.val IN def) > 0 AND (position(quote_literal(t.val) IN def) > 0 OR def ~ ('[{,]"?' || t.val || '"?[,}]')) THEN CONTINUE; END IF;
    SELECT array_agg(DISTINCT v ORDER BY v) INTO vals FROM (
      SELECT m[1] AS v FROM regexp_matches(def, '''([A-Za-z_-]+)''::text', 'g') AS m
      UNION SELECT btrim(x, ' "') FROM unnest(string_to_array(substring(def from '''\{([^}]*)\}'''), ',')) AS x) y WHERE v IS NOT NULL AND v <> '';
    IF vals IS NULL OR NOT (t.known = ANY (vals)) THEN RAISE EXCEPTION 'migration 315: % could not be read: %', cname, def; END IF;
    EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', t.tbl, cname);
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (%I = ANY (%L::text[]))', t.tbl, cname, t.col, array_append(vals, t.val));
  END LOOP;
END $$;
