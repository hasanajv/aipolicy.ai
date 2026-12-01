-- AI Risk Intelligence Observatory, tracker 2: AI SECURITY INCIDENTS & ATTACKS (docs/OBSERVATORIES.md §29). Documented
-- attacks on AI systems and misuse of AI systems, as authoritative public sources report them: developers' threat
-- intelligence reports on malicious use of their own systems, government security advisories, and MITRE ATLAS case studies
-- of real-world incidents (ATLAS data: Apache License 2.0). One item = one report or case study, with:
--
--   asi_incidents   (dataset 'ai-security-incidents', public ids SI-…): the kind of source, the issuer as named, the dates
--                   (of the activity where the source gives it, and of the report), the actor AS STATED and its type, the
--                   techniques (codebook), the affected AI system as stated, the risk categories (register codebook), the
--                   STATUS — confirmed by the source (it reports the activity as having happened, e.g. it disrupted it),
--                   alleged (attributed or reported by others, not established), pending (under investigation) — and the
--                   source address with the source's EXACT words (asi_quoted).
--
-- Not a copy of the Incident Map: harms to identified people are Incident Map cases. A candidate whose source address is
-- already a source of an Incident Map case is never created (collect.ts); a person may link both (obs_links).
-- Exercises and red-team research are not incidents: ATLAS case studies of type "exercise" or "research" are left out.
-- Collectors create CANDIDATES only; a person publishes. No AI.
-- Rollback (in this order): DROP TRIGGER asi_incidents_neutral ON obs_records; DROP FUNCTION asi_incidents_neutral();
-- UPDATE obs_records SET state = 'archived' WHERE dataset = 'ai-security-incidents';
-- UPDATE ds_datasets SET status = 'retired' WHERE id = 'ai-security-incidents'.

CREATE TABLE IF NOT EXISTS asi_incidents (
  id               text PRIMARY KEY REFERENCES obs_records(id) ON DELETE CASCADE,
  source_kind      text CHECK (source_kind IN ('developer_threat_report','government_advisory','atlas_case_study')),
  issuer           text,                       -- as the source names itself
  activity_date    text CHECK (activity_date IS NULL OR activity_date ~ '^\d{4}(-\d{2}(-\d{2})?)?$'),
  reported_on      text CHECK (reported_on IS NULL OR reported_on ~ '^\d{4}(-\d{2}(-\d{2})?)?$'),
  actor_stated     text,                       -- the actor as the source describes it
  actor_type       text CHECK (actor_type IN ('state_linked','criminal','commercial','researcher','not_stated')),
  techniques       text[] NOT NULL DEFAULT '{}',
  affected_system  text,                       -- the AI system as the source names it
  categories       text[] NOT NULL DEFAULT '{}',
  status           text CHECK (status IN ('confirmed_by_source','alleged','pending')),
  source_url       text,
  source_publisher text,
  source_quote     text,
  atlas_id         text CHECK (atlas_id IS NULL OR atlas_id ~ '^AML\.CS\d{4}$'),
  date_basis       text,                       -- how the dates are known and their precision (YYYY, YYYY-MM or a day, as the source gives them)
  selection_basis  text,
  CONSTRAINT asi_quote_length CHECK (source_quote IS NULL OR length(btrim(source_quote)) BETWEEN 10 AND 1500),
  CONSTRAINT asi_techniques_known CHECK (techniques <@ ARRAY['phishing_social_engineering','malware_development','influence_operation','fraud_scam','reconnaissance','vulnerability_research',
    'prompt_injection','jailbreak','data_poisoning','model_extraction','evasion','supply_chain','deepfake_impersonation','impersonation','financial_harm','automated_intrusion','other']::text[]),
  CONSTRAINT asi_categories_known CHECK (categories <@ ARRAY['cyber_risk','bio_chem_misuse','autonomous_systems_risk','misinformation_manipulation','harmful_content_fraud','algorithmic_discrimination',
    'privacy','power_concentration','critical_infrastructure','labour_displacement','incidents_failures','systemic_risk']::text[])
);
CREATE OR REPLACE FUNCTION asi_quoted() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM asi_incidents d WHERE d.id = NEW.id AND (d.source_kind IS NULL OR d.status IS NULL OR coalesce(btrim(d.source_url), '') = '' OR coalesce(btrim(d.source_quote), '') = '')) THEN
    RAISE EXCEPTION 'A security incident needs the kind of source, its status, the source address and the source''s own words. (asi_quoted)'
      USING ERRCODE = '23514', CONSTRAINT = 'asi_quoted';
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS asi_quoted ON asi_incidents;
CREATE CONSTRAINT TRIGGER asi_quoted AFTER INSERT OR UPDATE ON asi_incidents DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION asi_quoted();
CREATE INDEX IF NOT EXISTS asi_incidents_date_idx ON asi_incidents (reported_on);
CREATE UNIQUE INDEX IF NOT EXISTS asi_incidents_atlas_uq ON asi_incidents (atlas_id) WHERE atlas_id IS NOT NULL;

-- Our own words about an item never rank, praise or alarm (the source's words stay in its quote).
CREATE OR REPLACE FUNCTION asi_incidents_neutral() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (coalesce(NEW.title, '') || ' ' || coalesce(NEW.summary, '')) ~*
     '(\m(best|worst|most dangerous|leading|top[- ]ranked|number one|world''s first|breakthrough|catastrophic|alarming|shocking)\M)'
  THEN
    RAISE EXCEPTION 'Never a ranking or an alarm: our own title and summary are neutral; the source''s words are quoted. (asi_incidents_neutral)'
      USING ERRCODE = '23514', CONSTRAINT = 'asi_incidents_neutral';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS asi_incidents_neutral ON obs_records;
CREATE TRIGGER asi_incidents_neutral BEFORE INSERT OR UPDATE OF title, summary ON obs_records
  FOR EACH ROW WHEN (NEW.dataset = 'ai-security-incidents') EXECUTE FUNCTION asi_incidents_neutral();

INSERT INTO ds_datasets (id, number, name, short_name, kind, status, public, description, coverage, update_frequency, update_policy, licence, licence_name, licence_url, licence_scope,
    citation, limitations, methodology_url, page_url, api_url, record_unit, position, updated_by) VALUES
  ('ai-security-incidents', NULL, 'AI Security Incidents & Attacks', 'Security incidents', 'observatory', 'in_development', false,
   $t$DRAFT — wording for the owner's approval. Documented attacks on AI systems and misuse of AI systems, as developers' threat-intelligence reports, government security advisories and MITRE ATLAS case studies report them: date, actor as stated, technique, affected system, status, and the source's own words. Shown on the AI Risk Intelligence Observatory page; not a database of its own.$t$,
   $t$DRAFT — Reports of a written list of authoritative public sources, found by written rules. Not every attack: most are never reported publicly.$t$,
   'monthly', $t$DRAFT — Collected once a month inside the monthly update (MITRE ATLAS releases; the developers' report listings by a written title rule); a person checks and completes every candidate before publication.$t$,
   'CC-BY-4.0', 'Creative Commons Attribution 4.0 International', 'https://creativecommons.org/licenses/by/4.0/',
   $t$aipolicy's own work (selection, classification, structure). Quoted words and published values remain their authors' and keep their own terms; see each source.$t$,
   $t$aipolicy ({year}). AI Security Incidents & Attacks, {edition}. https://aipolicy.ai/observatories/ai-risk/ (accessed {accessed}).$t$,
   $j$["DRAFT — An item is what its source reports, quoted; attributions are the source's own and marked as alleged where the source does not establish them. Counts are counts of reports, not of attacks."]$j$::jsonb,
   '/observatories/ai-risk/', '/observatories/ai-risk/', '/v1/observatories/ai-risk', 'incident report', 232, 'migration 316')
ON CONFLICT (id) DO NOTHING;

-- The record type joins the shared lists (record versions, verification dimensions, reader downloads, search index),
-- read from each constraint in both stored forms and every value kept (the block of migrations 140/290/310).
DO $$
DECLARE t record; def text; cname text; vals text[];
BEGIN
  FOR t IN SELECT * FROM (VALUES
      ('rec_versions', 'subject_type', 'asi_incidents', 'intel_records'),
      ('ev_verification', 'subject_type', 'asi_incidents', 'intel_records'),
      ('reader_downloads', 'database', 'ai-security-incidents', 'intel'),
      ('search_documents', 'doc_type', 'ai-security-incidents', 'record')) AS v(tbl, col, val, known) LOOP
    SELECT c.conname, pg_get_constraintdef(c.oid) INTO cname, def FROM pg_constraint c
      WHERE c.conrelid = t.tbl::regclass AND c.contype = 'c' AND pg_get_constraintdef(c.oid) ~ ('\(+' || t.col || ' = ANY') ORDER BY c.conname LIMIT 1;
    IF def IS NULL THEN RAISE EXCEPTION 'migration 316: no list constraint found on %.%', t.tbl, t.col; END IF;
    IF position(t.val IN def) > 0 AND (position(quote_literal(t.val) IN def) > 0 OR def ~ ('[{,]"?' || t.val || '"?[,}]')) THEN CONTINUE; END IF;
    SELECT array_agg(DISTINCT v ORDER BY v) INTO vals FROM (
      SELECT m[1] AS v FROM regexp_matches(def, '''([A-Za-z_-]+)''::text', 'g') AS m
      UNION SELECT btrim(x, ' "') FROM unnest(string_to_array(substring(def from '''\{([^}]*)\}'''), ',')) AS x) y WHERE v IS NOT NULL AND v <> '';
    IF vals IS NULL OR NOT (t.known = ANY (vals)) THEN RAISE EXCEPTION 'migration 316: % could not be read: %', cname, def; END IF;
    EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', t.tbl, cname);
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (%I = ANY (%L::text[]))', t.tbl, cname, t.col, array_append(vals, t.val));
  END LOOP;
END $$;
