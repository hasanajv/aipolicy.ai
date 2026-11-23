-- Owner decision of 18 November 2026, evening (docs/architecture/DECISIONS.md, "Procurement decisions", item 1: the
-- observatory databases are listed on the website like the existing databases, with CSV/Excel/JSON downloads for
-- signed-in readers), applied to the AI Governance Implementation Observatory as migration 141 did for the AI
-- Accountability & Remedy Observatory (136 Standards, 130 Evaluations, 125 Impact Assessments, 110 Enforcement and
-- Procurement). Its draft wording (site/src/content/governance-implementation.json) is approved by that instruction.
-- Nothing here approves an indicator or confirms an observation: values still appear only for indicators a researcher
-- has approved, and only once a person has confirmed them (gov_public_observations, migration 145).
--
--   * public = true: listed by GET /v1/datasets (status stays 'in_development'; rollback: status 'planned' and
--     public = false — the constraint ds_datasets_planned_not_public needs both — makes every public route answer 404,
--     empties gov_public_observations and takes the indicators out of the search index at the next search-sync).
--   * The internal "Planned (brief §4.10)…" description is replaced by the approved page texts, verbatim
--     (home.description as the description, common.devNote as the coverage; test/datasets.test.ts checks them). Name and
--     citation (migration 145) unchanged. Only a row still carrying the values of 042/145 is changed.
--   * Shared lists gain the dataset (read from their constraints in both stored forms, every value kept, the migration
--     stops if a list cannot be read — as migration 140): reader_downloads.database (the codebook and the confirmed
--     observations as CSV, Excel and JSON behind the reader-account gate, account/downloads.ts) and
--     search_documents.doc_type (the codebook's indicators, below).
--   * Search: the indicators of the codebook (draft and approved, each with its status; never withdrawn ones, never a
--     value) are indexed from the view gov_search_rows (same columns and computation as obs_search_rows, 066), by a
--     trigger on gov_indicators and by the daily search-sync (modules/search/sync.ts), while the dataset is in
--     development and public. Observations are not indexed. As for every observatory, the documents are not a group of
--     the public /v1/search (SEARCH_TYPES); they serve the index and its later public groups.
-- No score, index or ranking is added anywhere.

DO $$
DECLARE t record; def text; cname text; vals text[];
BEGIN
  FOR t IN SELECT * FROM (VALUES
      ('reader_downloads', 'database', 'governance-implementation', 'intel'),
      ('search_documents', 'doc_type', 'governance-implementation', 'record')) AS v(tbl, col, val, known) LOOP
    SELECT c.conname, pg_get_constraintdef(c.oid) INTO cname, def FROM pg_constraint c
      WHERE c.conrelid = t.tbl::regclass AND c.contype = 'c' AND pg_get_constraintdef(c.oid) ~ ('\(+' || t.col || ' = ANY') ORDER BY c.conname LIMIT 1;
    IF def IS NULL THEN RAISE EXCEPTION 'migration 146: no list constraint found on %.%', t.tbl, t.col; END IF;
    IF position(t.val IN def) > 0 AND (position(quote_literal(t.val) IN def) > 0 OR def ~ ('[{,]"?' || t.val || '"?[,}]')) THEN CONTINUE; END IF;
    SELECT array_agg(DISTINCT v ORDER BY v) INTO vals FROM (
      SELECT m[1] AS v FROM regexp_matches(def, '''([A-Za-z_-]+)''::text', 'g') AS m
      UNION SELECT btrim(x, ' "') FROM unnest(string_to_array(substring(def from '''\{([^}]*)\}'''), ',')) AS x) y WHERE v IS NOT NULL AND v <> '';
    IF vals IS NULL OR NOT (t.known = ANY (vals)) THEN RAISE EXCEPTION 'migration 146: % could not be read: %', cname, def; END IF;
    EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', t.tbl, cname);
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (%I = ANY (%L::text[]))', t.tbl, cname, t.col, array_append(vals, t.val));
  END LOOP;
END $$;

UPDATE ds_datasets SET public = true,
  description = CASE WHEN description IS NULL OR description LIKE 'Planned (brief%' THEN 'A researcher-controlled framework of indicators on AI governance (legislation, institutions, registers, impact assessments, procurement, oversight, complaints, enforcement, standards, participation, research), each observed per jurisdiction with its source. Not a ranking. In development.' ELSE description END,
  coverage = coalesce(coverage, 'The observatory is in development. Values appear only for indicators a researcher has approved, and only once a person has checked them against their sources. Jurisdictions in scope are not all covered.'),
  updated_by = 'migration 146', updated_at = now()
WHERE id = 'governance-implementation' AND status = 'in_development';

-- ------------------------------------------------------------------ search: the codebook's indicators
-- In the shape of search_source (061) / obs_search_source (066). The indicator's own words only (name, concept,
-- operational definition, unit), its dimension and layer; never an observation or a value.
CREATE OR REPLACE VIEW gov_search_source AS
  SELECT 'governance-implementation'::text AS doc_type, i.id AS doc_id, 'governance-implementation'::text AS dataset, i.name AS title, NULL::text AS title_original, NULL::text AS title_en,
    '{}'::text[] AS aliases, ARRAY[dm.label, CASE i.layer WHEN 'de_jure' THEN 'De jure' WHEN 'institutional_capacity' THEN 'Institutional capacity' ELSE 'De facto' END] AS related, ARRAY[i.id] AS ids,
    concat_ws(' ', i.concept, i.operational_definition, i.unit) AS body, i.concept AS summary, NULL::text AS country, '{}'::text[] AS countries,
    NULL::text AS date, coalesce(d.page_url, '/governance-implementation/') || 'indicator/?id=' || i.id AS url_path,
    jsonb_build_object('status', i.status, 'dimension', i.dimension, 'layer', i.layer, 'version', i.version) AS attrs
  FROM gov_indicators i JOIN gov_dimensions dm ON dm.id = i.dimension JOIN ds_datasets d ON d.id = 'governance-implementation'
  WHERE i.status <> 'withdrawn' AND d.status = 'in_development' AND d.public;

CREATE OR REPLACE VIEW gov_search_rows AS
  SELECT s.doc_type, s.doc_id, s.dataset, s.title, s.title_original, s.title_en, s.aliases, s.related, s.ids, left(s.body, 20000) AS body, left(s.summary, 1000) AS summary,
    s.country, s.countries, s.date, s.url_path, s.attrs, n.names AS names_list, array_to_string(n.names, ' | ') AS names_fold,
    to_tsvector('simple', aip_search_words(concat_ws(' ', s.title, s.title_original, s.title_en, array_to_string(s.aliases, ' '), array_to_string(s.ids, ' ')))) AS name_tsv,
    setweight(to_tsvector('simple', aip_search_words(concat_ws(' ', s.title, s.title_original, s.title_en, array_to_string(s.ids, ' ')))), 'A') ||
    setweight(to_tsvector('simple', aip_search_words(concat_ws(' ', array_to_string(s.aliases, ' '), array_to_string(s.related, ' ')))), 'B') ||
    setweight(to_tsvector('simple', aip_search_words(left(s.body, 20000))), 'C') AS tsv,
    md5(to_jsonb(s)::text) AS content_hash
  FROM gov_search_source s
  CROSS JOIN LATERAL (SELECT coalesce(array_agg(DISTINCT f), '{}') AS names FROM (
    SELECT btrim(aip_search_fold(x)) AS f FROM unnest(ARRAY[s.title, s.title_original, s.title_en] || s.aliases || s.ids) x WHERE nullif(btrim(x), '') IS NOT NULL) y WHERE f <> '') n;

CREATE OR REPLACE FUNCTION aip_gov_search_refresh(p_id text) RETURNS void LANGUAGE plpgsql AS $f$
BEGIN
  IF p_id IS NULL THEN RETURN; END IF;
  DELETE FROM search_documents WHERE doc_type = 'governance-implementation' AND doc_id = p_id;
  INSERT INTO search_documents (doc_type, doc_id, dataset, title, title_original, title_en, aliases, related, ids, body, summary, country, countries, date, url_path, attrs,
      names_list, names_fold, name_tsv, tsv, content_hash)
    SELECT doc_type, doc_id, dataset, title, title_original, title_en, aliases, related, ids, body, summary, country, countries, date, url_path, attrs,
      names_list, names_fold, name_tsv, tsv, content_hash
    FROM gov_search_rows WHERE doc_id = p_id;
END $f$;
CREATE OR REPLACE FUNCTION aip_gov_search_trigger() RETURNS trigger LANGUAGE plpgsql AS $f$
BEGIN
  IF TG_OP = 'DELETE' THEN PERFORM aip_gov_search_refresh(OLD.id); RETURN OLD; END IF;
  PERFORM aip_gov_search_refresh(NEW.id);
  RETURN NEW;
END $f$;
DROP TRIGGER IF EXISTS gov_indicators_search ON gov_indicators;
CREATE TRIGGER gov_indicators_search AFTER INSERT OR UPDATE OR DELETE ON gov_indicators FOR EACH ROW EXECUTE FUNCTION aip_gov_search_trigger();

-- First fill (indicators written before this migration).
DELETE FROM search_documents WHERE doc_type = 'governance-implementation';
INSERT INTO search_documents (doc_type, doc_id, dataset, title, title_original, title_en, aliases, related, ids, body, summary, country, countries, date, url_path, attrs,
    names_list, names_fold, name_tsv, tsv, content_hash)
  SELECT doc_type, doc_id, dataset, title, title_original, title_en, aliases, related, ids, body, summary, country, countries, date, url_path, attrs,
    names_list, names_fold, name_tsv, tsv, content_hash
  FROM gov_search_rows;
