-- AI Geopolitics & Strategic Intelligence Observatory, step 2 (docs/OBSERVATORIES.md §0, §26). A STRATEGIC MEASURE is one
-- dated public measure of a state or a union, on one of three tracks:
--   threshold        a legal or regulatory threshold that triggers obligations (training compute, users, revenue …): the
--                    value and unit as stated, what it triggers, the article, its status — with the instrument's words;
--   export_control   an export-control rule, an entity listing affecting AI chips, a chip subsidy or industrial-policy measure;
--   investment       a government-announced AI investment: the amount and currency AS STATED (never converted, never summed
--                    across currencies), its purpose and date.
-- National AI strategies, action plans and international agreements are NOT items here: they are records of the Global AI
-- Law & Standards Database (no repetition; owner rule of 1 Dec 2026). A measure links to that database's record of its
-- instrument where one exists (ls_record_id: a link only, nothing is copied).
--
--   ogm_measures   STRATEGIC MEASURES (dataset 'strategic-measures', public ids GM-…), on the observatory scaffold (066).
--
-- Hard rules: the source's address and words (ogm_quoted); a threshold needs its value, unit and article; an investment its
-- amount as stated and currency (ogm_track_fields). Collectors create CANDIDATES only. Not listed as a database. No AI.
-- Rollback: DROP TRIGGER ogm_never_ranks ON obs_records; DROP FUNCTION ogm_never_ranks(); UPDATE obs_records SET state =
-- 'archived' WHERE dataset = 'strategic-measures'; UPDATE ds_datasets SET status = 'retired' WHERE id = 'strategic-measures'.

CREATE TABLE IF NOT EXISTS ogm_measures (
  id                   text PRIMARY KEY REFERENCES obs_records(id) ON DELETE CASCADE,
  track                text CHECK (track IN ('threshold','export_control','investment')),
  jurisdiction         text,                     -- ISO 3166 alpha-2, or EU
  measure_type         text CHECK (measure_type IS NULL OR measure_type IN ('compute_threshold','other_threshold','export_rule','entity_listing','licence_policy',
                                     'equipment_control','subsidy_industrial','public_investment','public_private_mobilisation')),
  instrument_title     text,                     -- as the source names it
  issuing_body         text,
  event_date           text CHECK (event_date IS NULL OR event_date ~ '^\d{4}(-\d{2}(-\d{2})?)?$'),
  effective_date       text CHECK (effective_date IS NULL OR effective_date ~ '^\d{4}(-\d{2}(-\d{2})?)?$'),
  status               text CHECK (status IS NULL OR status IN ('in_force','applies_from','adopted','announced','guidance','revoked','rescinded')),
  status_quote         text,
  status_url           text,
  threshold_text       text,                     -- the value as the source writes it ("10^25 floating-point operations")
  threshold_log10      double precision,         -- log10 of the value (10^25 FLOP → 25), so every threshold fits one log scale
  threshold_unit       text CHECK (threshold_unit IS NULL OR threshold_unit IN ('training_operations','operations_per_second','business_users','revenue','other')),
  threshold_triggers   text,                     -- what the threshold triggers, in the source's words where possible
  article              text,                     -- the citation as the source gives it ("Article 51(2) AI Act")
  amount_text          text,                     -- as stated ("R$ 23 bilhões")
  amount_value         numeric,
  currency             text CHECK (currency IS NULL OR currency ~ '^[A-Z]{3}$'),
  purpose              text,
  ls_record_id         text,                     -- the Law & Standards record of the instrument (a link only)
  source_url           text,
  source_publisher     text,
  source_quote         text,
  evidence_status      text CHECK (evidence_status IN ('announced_by_actor','official_record','reported_by_third_party','scheduled_by_organiser')),
  fr_document_number   text,                     -- the Federal Register's document number (export-control rules)
  selection_basis      text,
  CONSTRAINT ogm_quote_length CHECK (source_quote IS NULL OR length(btrim(source_quote)) BETWEEN 3 AND 1600)
);
CREATE OR REPLACE FUNCTION ogm_quoted() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM ogm_measures m WHERE m.id = NEW.id AND (m.track IS NULL OR m.jurisdiction IS NULL OR m.evidence_status IS NULL
      OR coalesce(btrim(m.source_url), '') = '' OR coalesce(btrim(m.source_quote), '') = '')) THEN
    RAISE EXCEPTION 'A measure needs its track, jurisdiction, evidence status, the source address and the source''s own words. (ogm_quoted)'
      USING ERRCODE = '23514', CONSTRAINT = 'ogm_quoted';
  END IF;
  IF EXISTS (SELECT 1 FROM ogm_measures m WHERE m.id = NEW.id AND ((m.track = 'threshold' AND (m.threshold_log10 IS NULL OR m.threshold_unit IS NULL OR coalesce(btrim(m.article), '') = ''))
      OR (m.track = 'investment' AND (m.amount_value IS NULL OR m.currency IS NULL OR coalesce(btrim(m.amount_text), '') = '')))) THEN
    RAISE EXCEPTION 'A threshold needs its value, unit and article; an investment its amount as stated and its currency. (ogm_track_fields)'
      USING ERRCODE = '23514', CONSTRAINT = 'ogm_track_fields';
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS ogm_quoted ON ogm_measures;
CREATE CONSTRAINT TRIGGER ogm_quoted AFTER INSERT OR UPDATE ON ogm_measures DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION ogm_quoted();
CREATE INDEX IF NOT EXISTS ogm_measures_track_idx ON ogm_measures (track, jurisdiction);
CREATE UNIQUE INDEX IF NOT EXISTS ogm_measures_fr_doc_idx ON ogm_measures (fr_document_number) WHERE fr_document_number IS NOT NULL;

-- Our own words (title, summary) never rank, score or pass a verdict; the sources' words stay in their quote fields.
CREATE OR REPLACE FUNCTION ogm_never_ranks() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (coalesce(NEW.title, '') || ' ' || coalesce(NEW.summary, '')) ~*
     '(\m(best|worst|most (capable|powerful|responsible|safe)|state[- ]of[- ]the[- ]art|leading|laggards?|top[- ]ranked|number one|world''s first|breakthrough|failed|broke (its|their) promise)\M|\m(beats|outperforms|surpasses)\M)'
  THEN
    RAISE EXCEPTION 'Never a ranking or a verdict: our own title and summary describe the item neutrally; the source''s words are quoted. (ogm_never_ranks)'
      USING ERRCODE = '23514', CONSTRAINT = 'ogm_never_ranks';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS ogm_never_ranks ON obs_records;
CREATE TRIGGER ogm_never_ranks BEFORE INSERT OR UPDATE OF title, summary ON obs_records
  FOR EACH ROW WHEN (NEW.dataset = 'strategic-measures') EXECUTE FUNCTION ogm_never_ranks();

INSERT INTO ds_datasets (id, number, name, short_name, kind, status, public, description, coverage, update_frequency, update_policy, licence, licence_name, licence_url, licence_scope,
    citation, limitations, methodology_url, page_url, api_url, record_unit, position, updated_by) VALUES
  ('strategic-measures', NULL, 'Strategic Measures', 'Measures', 'observatory', 'in_development', false,
   $t$DRAFT — wording for the owner's approval. Dated public measures of states on AI: legal thresholds that trigger obligations, export controls and chip policy, and government-announced AI investments, each with the official source and its words. Shown on the AI Geopolitics observatory page; not a database of its own.$t$,
   $t$DRAFT — Measures found in the registered official sources (the Federal Register for US export-control rules; official pages of the curated list). National strategies and agreements are in the Global AI Law & Standards Database.$t$,
   'monthly', $t$DRAFT — Collected once a month inside the monthly update; every candidate is checked by a person against its source before publication.$t$,
   'CC-BY-4.0', 'Creative Commons Attribution 4.0 International', 'https://creativecommons.org/licenses/by/4.0/',
   $t$aipolicy's own work (selection, classification, structure). Quoted words remain their authors' and keep their own terms; see each source.$t$,
   $t$aipolicy ({year}). Strategic Measures, {edition}. https://aipolicy.ai/observatories/ai-geopolitics/ (accessed {accessed}).$t$,
   $j$["DRAFT — Amounts are shown as stated, in their own currency: never converted, never added up across currencies. Not a complete record of any country's measures."]$j$::jsonb,
   '/observatories/ai-geopolitics/', '/observatories/ai-geopolitics/', '/v1/observatories/ai-geopolitics', 'measure', 233, 'migration 313')
ON CONFLICT (id) DO NOTHING;

DO $$
DECLARE t record; def text; cname text; vals text[];
BEGIN
  FOR t IN SELECT * FROM (VALUES
      ('rec_versions', 'subject_type', 'ogm_measures', 'intel_records'),
      ('ev_verification', 'subject_type', 'ogm_measures', 'intel_records'),
      ('reader_downloads', 'database', 'strategic-measures', 'intel'),
      ('search_documents', 'doc_type', 'strategic-measures', 'record')) AS v(tbl, col, val, known) LOOP
    SELECT c.conname, pg_get_constraintdef(c.oid) INTO cname, def FROM pg_constraint c
      WHERE c.conrelid = t.tbl::regclass AND c.contype = 'c' AND pg_get_constraintdef(c.oid) ~ ('\(+' || t.col || ' = ANY') ORDER BY c.conname LIMIT 1;
    IF def IS NULL THEN RAISE EXCEPTION 'migration 313: no list constraint found on %.%', t.tbl, t.col; END IF;
    IF position(t.val IN def) > 0 AND (position(quote_literal(t.val) IN def) > 0 OR def ~ ('[{,]"?' || t.val || '"?[,}]')) THEN CONTINUE; END IF;
    SELECT array_agg(DISTINCT v ORDER BY v) INTO vals FROM (
      SELECT m[1] AS v FROM regexp_matches(def, '''([A-Za-z_-]+)''::text', 'g') AS m
      UNION SELECT btrim(x, ' "') FROM unnest(string_to_array(substring(def from '''\{([^}]*)\}'''), ',')) AS x) y WHERE v IS NOT NULL AND v <> '';
    IF vals IS NULL OR NOT (t.known = ANY (vals)) THEN RAISE EXCEPTION 'migration 313: % could not be read: %', cname, def; END IF;
    EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', t.tbl, cname);
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (%I = ANY (%L::text[]))', t.tbl, cname, t.col, array_append(vals, t.val));
  END LOOP;
END $$;
