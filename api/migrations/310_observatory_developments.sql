-- Observatories are products, not databases (owner decision of 1 Dec 2026; docs/OBSERVATORIES.md §0). An observatory
-- follows what is CHANGING in its field with its own sources and its own trackers; it never re-lists database records.
--
-- ("Observatory" is reserved for the six (owner, 30 Nov 2026), so the record type is named "Field Developments".)
-- This migration adds the one generic item every observatory needs: a DEVELOPMENT — a dated event in a field (a compute
-- or infrastructure announcement, a conference, a framework, a strategy …) with the source that reports it and the
-- source's own words. It feeds "What's new this month" and the observatories' event trackers (the tracker registry in
-- src/modules/observatories/trackers/ says which development kinds a tracker shows). Developments live on the shared
-- observatory scaffold (066), so they inherit sources, claims, versions, verification dimensions, review before
-- publication, the monthly gate, search, duplicates and relationships: nothing here is a separate database.
--
--   obd_developments   FIELD DEVELOPMENTS (dataset 'observatory-developments', public ids OD-…): observatory, kind
--                      (codebook), actors as the source names them (and the canonical entity of the main actor), the
--                      event's date (and end date for a conference), the source address and the source's EXACT words
--                      (obd_quoted, checked at commit), the evidence status (how the source knows: announced by the actor itself, an
--                      official record, reported by a third party, scheduled by its organiser).
--
-- Never public by itself: collectors and seed steps have no staff account and only create CANDIDATES
-- (obs_published_by_a_person, 066); the dataset is 'in_development' and not listed as a database (public = false):
-- developments are shown on the observatory pages only, once a person published them.
-- No AI. Rollback (in this order): DROP TRIGGER obd_never_ranks ON obs_records; DROP FUNCTION obd_never_ranks();
-- UPDATE obs_records SET state = 'archived' WHERE dataset = 'observatory-developments' (never deleted);
-- UPDATE ds_datasets SET status = 'retired' WHERE id = 'observatory-developments' (every public route answers 404).

CREATE TABLE IF NOT EXISTS obd_developments (
  id                 text PRIMARY KEY REFERENCES obs_records(id) ON DELETE CASCADE,
  observatory        text CHECK (observatory IN ('frontier-ai','ai-safety','ai-risk','ai-geopolitics','ai-socioeconomic','ai-research')),
  kind               text CHECK (kind IN ('model_release','compute_infrastructure','research_milestone','conference','framework_or_policy','evaluation','strategy_or_investment',
                                                    'incident','statistic','other')),
  actors             text[] NOT NULL DEFAULT '{}',   -- as the source names them
  actor_entity_id    text REFERENCES ent_entities(id) ON DELETE SET NULL,
  event_date         text CHECK (event_date IS NULL OR event_date ~ '^\d{4}(-\d{2}(-\d{2})?)?$'),
  end_date           text CHECK (end_date IS NULL OR end_date ~ '^\d{4}(-\d{2}(-\d{2})?)?$'),
  location           text,                           -- a conference's city as its organiser states it
  source_url         text,
  source_publisher   text,
  source_quote       text,                  -- the source's own words (a title, a sentence, the dates line), never rewritten
  evidence_status    text CHECK (evidence_status IN ('announced_by_actor','official_record','reported_by_third_party','scheduled_by_organiser')),
  official_url       text,                           -- a conference's or programme's official page
  selection_basis    text,                           -- internal: the written rule or list that created a candidate
  CONSTRAINT obd_quote_length CHECK (source_quote IS NULL OR length(btrim(source_quote)) BETWEEN 3 AND 1200),
  CONSTRAINT obd_dates_ordered CHECK (end_date IS NULL OR event_date IS NULL OR end_date >= event_date)
);
-- Every development carries its observatory, kind, evidence status, source address and the source's words. Checked when
-- the transaction that writes it commits (the scaffold inserts the row first and fills its columns in the same transaction).
CREATE OR REPLACE FUNCTION obd_quoted() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM obd_developments d WHERE d.id = NEW.id AND (d.observatory IS NULL OR d.kind IS NULL OR d.evidence_status IS NULL
      OR coalesce(btrim(d.source_url), '') = '' OR coalesce(btrim(d.source_quote), '') = '')) THEN
    RAISE EXCEPTION 'A development needs its observatory, kind, evidence status, the source address and the source''s own words. (obd_quoted)'
      USING ERRCODE = '23514', CONSTRAINT = 'obd_quoted';
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS obd_quoted ON obd_developments;
CREATE CONSTRAINT TRIGGER obd_quoted AFTER INSERT OR UPDATE ON obd_developments DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION obd_quoted();
CREATE INDEX IF NOT EXISTS obd_developments_obs_idx ON obd_developments (observatory, kind);
CREATE INDEX IF NOT EXISTS obd_developments_date_idx ON obd_developments (event_date);

-- Our own words about a development never rank or praise (the source's words stay in source_quote).
CREATE OR REPLACE FUNCTION obd_never_ranks() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (coalesce(NEW.title, '') || ' ' || coalesce(NEW.summary, '')) ~*
     '(\m(best|most capable|most powerful|state[- ]of[- ]the[- ]art|sota|leading|top[- ]ranked|number one|world''s first|breakthrough)\M|\m(beats|outperforms|surpasses)\M)'
  THEN
    RAISE EXCEPTION 'Never a ranking: our own title and summary describe a development neutrally; the source''s words are quoted in source_quote. (obd_never_ranks)'
      USING ERRCODE = '23514', CONSTRAINT = 'obd_never_ranks';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS obd_never_ranks ON obs_records;
CREATE TRIGGER obd_never_ranks BEFORE INSERT OR UPDATE OF title, summary ON obs_records
  FOR EACH ROW WHEN (NEW.dataset = 'observatory-developments') EXECUTE FUNCTION obd_never_ranks();

INSERT INTO ds_datasets (id, number, name, short_name, kind, status, public, description, coverage, update_frequency, update_policy, licence, licence_name, licence_url, licence_scope,
    citation, limitations, methodology_url, page_url, api_url, record_unit, position, updated_by) VALUES
  ('observatory-developments', NULL, 'Field Developments', 'Developments', 'observatory', 'in_development', false,
   $t$DRAFT — wording for the owner's approval. Dated developments in the fields the six observatories follow (compute and infrastructure announcements, conferences, frameworks, strategies …), each with the source that reports it and the source's own words. Shown on the observatory pages; not a database of its own.$t$,
   $t$DRAFT — Developments found through the observatories' registered sources by written rules. Not a complete record of a field.$t$,
   'monthly', $t$DRAFT — Collected once a month inside the monthly update; every candidate is checked by a person against its source before publication.$t$,
   'CC-BY-4.0', 'Creative Commons Attribution 4.0 International', 'https://creativecommons.org/licenses/by/4.0/',
   $t$aipolicy's own work (selection, classification, structure). Quoted words remain their authors' and keep their own terms; see each source.$t$,
   $t$aipolicy ({year}). Field Developments, {edition}. https://aipolicy.ai/observatories/ (accessed {accessed}).$t$,
   $j$["DRAFT — A development is what its source reports, quoted; it is not verified beyond that source unless a person says so."]$j$::jsonb,
   '/observatories/', '/observatories/', '/v1/observatories', 'development', 230, 'migration 310')
ON CONFLICT (id) DO NOTHING;

-- The record type joins the shared lists (record versions, verification dimensions, reader downloads, search index),
-- read from each constraint in both stored forms and every value kept (the block of migrations 140/290).
DO $$
DECLARE t record; def text; cname text; vals text[];
BEGIN
  FOR t IN SELECT * FROM (VALUES
      ('rec_versions', 'subject_type', 'obd_developments', 'intel_records'),
      ('ev_verification', 'subject_type', 'obd_developments', 'intel_records'),
      ('reader_downloads', 'database', 'observatory-developments', 'intel'),
      ('search_documents', 'doc_type', 'observatory-developments', 'record')) AS v(tbl, col, val, known) LOOP
    SELECT c.conname, pg_get_constraintdef(c.oid) INTO cname, def FROM pg_constraint c
      WHERE c.conrelid = t.tbl::regclass AND c.contype = 'c' AND pg_get_constraintdef(c.oid) ~ ('\(+' || t.col || ' = ANY') ORDER BY c.conname LIMIT 1;
    IF def IS NULL THEN RAISE EXCEPTION 'migration 310: no list constraint found on %.%', t.tbl, t.col; END IF;
    IF position(t.val IN def) > 0 AND (position(quote_literal(t.val) IN def) > 0 OR def ~ ('[{,]"?' || t.val || '"?[,}]')) THEN CONTINUE; END IF;
    SELECT array_agg(DISTINCT v ORDER BY v) INTO vals FROM (
      SELECT m[1] AS v FROM regexp_matches(def, '''([A-Za-z_-]+)''::text', 'g') AS m
      UNION SELECT btrim(x, ' "') FROM unnest(string_to_array(substring(def from '''\{([^}]*)\}'''), ',')) AS x) y WHERE v IS NOT NULL AND v <> '';
    IF vals IS NULL OR NOT (t.known = ANY (vals)) THEN RAISE EXCEPTION 'migration 310: % could not be read: %', cname, def; END IF;
    EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', t.tbl, cname);
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (%I = ANY (%L::text[]))', t.tbl, cname, t.col, array_append(vals, t.val));
  END LOOP;
END $$;
