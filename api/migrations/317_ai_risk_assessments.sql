-- AI Risk Intelligence Observatory, tracker 3: RISK ASSESSMENTS BY GOVERNMENTS (docs/OBSERVATORIES.md §29). Official
-- national and international assessments and reports on AI risks: who issued them, when, what kind of document, which
-- risks they cover (the register's codebook), with the source address and the document's own words about its purpose.
--
--   ara_assessments (dataset 'ai-risk-assessments', public ids RA-…). What an assessment says about each risk is held ONCE,
--                   as statements of the risk register (arr_statements.assessment_id, migration 315), never repeated here.
--
-- Collectors create CANDIDATES only; a person publishes. No AI.
-- Rollback (in this order): DROP TRIGGER ara_assessments_neutral ON obs_records; DROP FUNCTION ara_assessments_neutral();
-- UPDATE obs_records SET state = 'archived' WHERE dataset = 'ai-risk-assessments';
-- UPDATE ds_datasets SET status = 'retired' WHERE id = 'ai-risk-assessments'.

CREATE TABLE IF NOT EXISTS ara_assessments (
  id               text PRIMARY KEY REFERENCES obs_records(id) ON DELETE CASCADE,
  issuer           text,                     -- as the document names it
  issuer_type      text CHECK (issuer_type IN ('national_government','government_agency','international_body','intergovernmental_report')),
  document_type    text CHECK (document_type IN ('risk_assessment','national_risk_register','threat_assessment','scientific_report','risk_framework','declaration')),
  published_on     text CHECK (published_on IS NULL OR published_on ~ '^\d{4}(-\d{2}(-\d{2})?)?$'),
  risks_covered    text[] NOT NULL DEFAULT '{}',   -- the categories the document ASSESSES (its assessment statements in the register)
  risks_defined    text[] NOT NULL DEFAULT '{}',   -- the categories the document DEFINES (its definition statements in the register)
  date_basis       text,                           -- how the date is known when it is not the document's own date (e.g. "page date modified")
  source_url       text,
  source_publisher text,
  source_quote     text,                     -- the document's own words about what it assesses
  licence_stated   text,
  selection_basis  text,
  CONSTRAINT ara_quote_length CHECK (source_quote IS NULL OR length(btrim(source_quote)) BETWEEN 10 AND 1500),
  CONSTRAINT ara_defined_known CHECK (risks_defined <@ ARRAY['cyber_risk','bio_chem_misuse','autonomous_systems_risk','misinformation_manipulation','harmful_content_fraud','algorithmic_discrimination',
    'privacy','power_concentration','critical_infrastructure','labour_displacement','incidents_failures','systemic_risk']::text[]),
  CONSTRAINT ara_risks_known CHECK (risks_covered <@ ARRAY['cyber_risk','bio_chem_misuse','autonomous_systems_risk','misinformation_manipulation','harmful_content_fraud','algorithmic_discrimination',
    'privacy','power_concentration','critical_infrastructure','labour_displacement','incidents_failures','systemic_risk']::text[])
);
CREATE OR REPLACE FUNCTION ara_quoted() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM ara_assessments d WHERE d.id = NEW.id AND (d.issuer IS NULL OR d.issuer_type IS NULL OR d.published_on IS NULL OR coalesce(btrim(d.source_url), '') = '' OR coalesce(btrim(d.source_quote), '') = '')) THEN
    RAISE EXCEPTION 'A risk assessment needs its issuer, the kind of issuer, its date, the source address and the source''s own words. (ara_quoted)'
      USING ERRCODE = '23514', CONSTRAINT = 'ara_quoted';
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS ara_quoted ON ara_assessments;
CREATE CONSTRAINT TRIGGER ara_quoted AFTER INSERT OR UPDATE ON ara_assessments DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION ara_quoted();
CREATE INDEX IF NOT EXISTS ara_assessments_date_idx ON ara_assessments (published_on);

-- Our own words about an item never rank, praise or alarm (the source's words stay in its quote).
CREATE OR REPLACE FUNCTION ara_assessments_neutral() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (coalesce(NEW.title, '') || ' ' || coalesce(NEW.summary, '')) ~*
     '(\m(best|worst|most dangerous|leading|top[- ]ranked|number one|world''s first|breakthrough|catastrophic|alarming|shocking)\M)'
  THEN
    RAISE EXCEPTION 'Never a ranking or an alarm: our own title and summary are neutral; the source''s words are quoted. (ara_assessments_neutral)'
      USING ERRCODE = '23514', CONSTRAINT = 'ara_assessments_neutral';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS ara_assessments_neutral ON obs_records;
CREATE TRIGGER ara_assessments_neutral BEFORE INSERT OR UPDATE OF title, summary ON obs_records
  FOR EACH ROW WHEN (NEW.dataset = 'ai-risk-assessments') EXECUTE FUNCTION ara_assessments_neutral();

INSERT INTO ds_datasets (id, number, name, short_name, kind, status, public, description, coverage, update_frequency, update_policy, licence, licence_name, licence_url, licence_scope,
    citation, limitations, methodology_url, page_url, api_url, record_unit, position, updated_by) VALUES
  ('ai-risk-assessments', NULL, 'AI Risk Assessments by Governments', 'Risk assessments', 'observatory', 'in_development', false,
   $t$DRAFT — wording for the owner's approval. Official national and international assessments and reports on AI risks: issuer, date, kind of document and the risks it covers, with the document's own words. What each says about a risk is held in the AI Risk Register. Shown on the AI Risk Intelligence Observatory page; not a database of its own.$t$,
   $t$DRAFT — A curated list of official assessments, each re-checked against its source every month; new assessments are added by a person. Not every assessment.$t$,
   'monthly', $t$DRAFT — The collector of the monthly update re-checks every assessment's words on its official page; a person adds new assessments in the admin and checks every item before publication.$t$,
   'CC-BY-4.0', 'Creative Commons Attribution 4.0 International', 'https://creativecommons.org/licenses/by/4.0/',
   $t$aipolicy's own work (selection, classification, structure). Quoted words and published values remain their authors' and keep their own terms; see each source.$t$,
   $t$aipolicy ({year}). AI Risk Assessments by Governments, {edition}. https://aipolicy.ai/observatories/ai-risk/ (accessed {accessed}).$t$,
   $j$["DRAFT — An assessment is listed with what it covers; aipolicy does not grade assessments or their conclusions."]$j$::jsonb,
   '/observatories/ai-risk/', '/observatories/ai-risk/', '/v1/observatories/ai-risk', 'assessment', 233, 'migration 317')
ON CONFLICT (id) DO NOTHING;

-- The record type joins the shared lists (record versions, verification dimensions, reader downloads, search index),
-- read from each constraint in both stored forms and every value kept (the block of migrations 140/290/310).
DO $$
DECLARE t record; def text; cname text; vals text[];
BEGIN
  FOR t IN SELECT * FROM (VALUES
      ('rec_versions', 'subject_type', 'ara_assessments', 'intel_records'),
      ('ev_verification', 'subject_type', 'ara_assessments', 'intel_records'),
      ('reader_downloads', 'database', 'ai-risk-assessments', 'intel'),
      ('search_documents', 'doc_type', 'ai-risk-assessments', 'record')) AS v(tbl, col, val, known) LOOP
    SELECT c.conname, pg_get_constraintdef(c.oid) INTO cname, def FROM pg_constraint c
      WHERE c.conrelid = t.tbl::regclass AND c.contype = 'c' AND pg_get_constraintdef(c.oid) ~ ('\(+' || t.col || ' = ANY') ORDER BY c.conname LIMIT 1;
    IF def IS NULL THEN RAISE EXCEPTION 'migration 317: no list constraint found on %.%', t.tbl, t.col; END IF;
    IF position(t.val IN def) > 0 AND (position(quote_literal(t.val) IN def) > 0 OR def ~ ('[{,]"?' || t.val || '"?[,}]')) THEN CONTINUE; END IF;
    SELECT array_agg(DISTINCT v ORDER BY v) INTO vals FROM (
      SELECT m[1] AS v FROM regexp_matches(def, '''([A-Za-z_-]+)''::text', 'g') AS m
      UNION SELECT btrim(x, ' "') FROM unnest(string_to_array(substring(def from '''\{([^}]*)\}'''), ',')) AS x) y WHERE v IS NOT NULL AND v <> '';
    IF vals IS NULL OR NOT (t.known = ANY (vals)) THEN RAISE EXCEPTION 'migration 317: % could not be read: %', cname, def; END IF;
    EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', t.tbl, cname);
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (%I = ANY (%L::text[]))', t.tbl, cname, t.col, array_append(vals, t.val));
  END LOOP;
END $$;
