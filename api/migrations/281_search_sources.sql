-- aipolicy 2.0, Phase 2, WP2.3 — global search, part 1: one registry of search sources and the index columns for the
-- new filters (docs/SEARCH.md §9; AIPOLICY-2.0-AUDIT.md §12 WP2.3; spec Pillar 3 "Global search").
--
--   search_sources        ONE ROW PER DOCUMENT TYPE of the index (search_documents, migration 061): the adapter (a view in
--                         the shape of search_source, 061: doc_type, doc_id, dataset, title, title_original, title_en,
--                         aliases, related, ids, body, summary, country, countries, date, url_path, attrs) that yields the
--                         type's PUBLIC rows, the dataset, the public arm (databases, observatories, analysis, research,
--                         news-publications; NULL = not an arm, e.g. the knowledge graph) and the record family in the
--                         Knowledge Engine (ke_records / graph node type), which gives the evidence class and the
--                         related records. A new source registers itself with ONE line:
--                             SELECT aip_search_register('<doc_type>', '<adapter view>', '<dataset>', '<arm>', '<record family>');
--                         (it adds the type to the doc_type list, rebuilds search_source_all and is indexed from then on;
--                         row triggers that call aip_search_refresh('<doc_type>', id) keep it current).
--   search_source_all     every registered adapter in one view (rebuilt by aip_search_register).
--   search_rows_all       the computed index columns over search_source_all (exactly as search_rows, 061).
--   aip_search_select_sql the one SELECT that yields finished index rows of a type (or of one document): the computed
--                         columns plus arm, record key, evidence class (ke_records, read late so this migration does not
--                         depend on 286), regions (countries.region of every country the document concerns), the date
--                         as a range (date_start/date_end: "2024" = the whole year) and the content hash.
--   aip_search_refresh    redefined: one document, through the registry. Every existing row trigger (061, 066, 146) now
--                         uses it, so publish/unpublish/edit/delete fill the new columns too. A type that is not
--                         registered is never indexed (its row is only removed).
--   aip_search_build_new  the full rebuild into a temporary table (job "search-sync", CLI `npm run search:sync`).
--
-- What may be indexed does not change: each adapter keeps the public filter of its dataset's own route; the Bias Registry
-- is never read. No AI. Rollback: DROP FUNCTION aip_search_build_new(), aip_search_select_sql(text,text),
-- aip_search_register(...), aip_search_allow_type(text), aip_search_rebuild_union(), aip_search_regions(text[]),
-- aip_search_day(text,boolean); DROP VIEW search_rows_all, search_source_all; ALTER TABLE search_documents DROP the six
-- new columns and the foreign key; DROP TABLE search_sources; then re-run migration 061's aip_search_refresh and 066's /
-- 146's refresh functions.

CREATE TABLE IF NOT EXISTS search_sources (
  doc_type      text PRIMARY KEY CHECK (doc_type ~ '^[a-z][a-z_-]{1,40}$'),
  adapter       text NOT NULL CHECK (adapter ~ '^[a-z][a-z0-9_]{1,62}$'),        -- a view in the shape of search_source (061)
  dataset       text NOT NULL,                                                   -- ds_datasets id where the dataset is registered
  arm           text CHECK (arm IN ('databases', 'observatories', 'analysis', 'research', 'news-publications')),
  subject_type  text CHECK (subject_type ~ '^[a-z][a-z_]{1,40}$'),               -- record family (ke_records.subject_type) or ent_entities
  enabled       boolean NOT NULL DEFAULT true,
  position      integer NOT NULL DEFAULT 100,
  registered_by text NOT NULL DEFAULT 'migration',
  registered_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE search_documents ADD COLUMN IF NOT EXISTS arm text;
ALTER TABLE search_documents ADD COLUMN IF NOT EXISTS evidence_class text;          -- ke_evidence_classes code, 'not_classified', or NULL (not a record of the common layer)
ALTER TABLE search_documents ADD COLUMN IF NOT EXISTS record_key text;              -- '<record family>:<id>' (graph node key), NULL when none
ALTER TABLE search_documents ADD COLUMN IF NOT EXISTS regions text[] NOT NULL DEFAULT '{}';
ALTER TABLE search_documents ADD COLUMN IF NOT EXISTS date_start date;
ALTER TABLE search_documents ADD COLUMN IF NOT EXISTS date_end date;

-- Add a type to the doc_type list constraint of search_documents (061/066/075/105/120/135/140/146 extend it the same way;
-- later migrations of other modules may still do so, so the list constraint is kept).
CREATE OR REPLACE FUNCTION aip_search_allow_type(p_type text) RETURNS void LANGUAGE plpgsql AS $f$
DECLARE cname text; def text; vals text[];
BEGIN
  SELECT c.conname, pg_get_constraintdef(c.oid) INTO cname, def FROM pg_constraint c
    WHERE c.conrelid = 'search_documents'::regclass AND c.contype = 'c' AND pg_get_constraintdef(c.oid) ~ '\(+doc_type = ANY' ORDER BY c.conname LIMIT 1;
  IF def IS NULL THEN RAISE EXCEPTION 'search_documents: no doc_type list constraint found'; END IF;
  SELECT array_agg(DISTINCT v ORDER BY v) INTO vals FROM (
    SELECT m[1] AS v FROM regexp_matches(def, '''([A-Za-z_-]+)''::text', 'g') AS m
    UNION SELECT btrim(x, ' "') FROM unnest(string_to_array(substring(def from '''\{([^}]*)\}'''), ',')) AS x) y WHERE v IS NOT NULL AND v <> '';
  IF vals IS NULL OR NOT ('record' = ANY (vals)) THEN RAISE EXCEPTION 'search_documents: % could not be read: %', cname, def; END IF;
  IF p_type = ANY (vals) THEN RETURN; END IF;
  EXECUTE format('ALTER TABLE search_documents DROP CONSTRAINT %I', cname);
  EXECUTE format('ALTER TABLE search_documents ADD CONSTRAINT %I CHECK (doc_type = ANY (%L::text[]))', cname, array_append(vals, p_type));
END $f$;

-- search_source_all: one branch per registered adapter view (each view may yield several types; rows of a type that is
-- not registered for that adapter are dropped by the registry join in aip_search_select_sql).
CREATE OR REPLACE FUNCTION aip_search_rebuild_union() RETURNS void LANGUAGE plpgsql AS $f$
DECLARE body text;
BEGIN
  SELECT string_agg(format('SELECT %L::text AS adapter, doc_type, doc_id, dataset, title, title_original, title_en, aliases, related, ids, body, summary, country, countries, date, url_path, attrs FROM %I', a.adapter, a.adapter), ' UNION ALL ' ORDER BY a.adapter)
    INTO body FROM (SELECT DISTINCT adapter FROM search_sources) a;
  IF body IS NULL THEN RAISE EXCEPTION 'no search source registered'; END IF;
  EXECUTE 'CREATE OR REPLACE VIEW search_source_all AS ' || body;
END $f$;

-- Register (or update) a search source: the one line a new source needs.
CREATE OR REPLACE FUNCTION aip_search_register(p_doc_type text, p_adapter text, p_dataset text, p_arm text, p_subject_type text, p_position integer DEFAULT 100, p_by text DEFAULT 'migration')
RETURNS void LANGUAGE plpgsql AS $f$
DECLARE known boolean;
BEGIN
  IF to_regclass(p_adapter) IS NULL THEN RAISE EXCEPTION 'search adapter view % does not exist', p_adapter; END IF;
  known := EXISTS (SELECT 1 FROM search_sources WHERE adapter = p_adapter);
  PERFORM aip_search_allow_type(p_doc_type);
  INSERT INTO search_sources (doc_type, adapter, dataset, arm, subject_type, position, registered_by) VALUES (p_doc_type, p_adapter, p_dataset, p_arm, p_subject_type, p_position, p_by)
  ON CONFLICT (doc_type) DO UPDATE SET adapter = EXCLUDED.adapter, dataset = EXCLUDED.dataset, arm = EXCLUDED.arm, subject_type = EXCLUDED.subject_type,
    position = EXCLUDED.position, registered_by = EXCLUDED.registered_by, registered_at = now();
  IF NOT known OR to_regclass('search_source_all') IS NULL THEN PERFORM aip_search_rebuild_union(); END IF;
END $f$;

-- Regions of the countries a document concerns (countries.region; EU and INT carry their own region rows).
CREATE OR REPLACE FUNCTION aip_search_regions(p_countries text[]) RETURNS text[] LANGUAGE sql STABLE PARALLEL SAFE AS $f$
  SELECT coalesce(array_agg(DISTINCT c.region ORDER BY c.region), '{}') FROM countries c WHERE c.code = ANY (coalesce(p_countries, '{}')) AND nullif(c.region, '') IS NOT NULL
$f$;

-- A document date as written ('2024', '2024-05', '2024-05-17', or a longer timestamp) as the first or last day it covers.
CREATE OR REPLACE FUNCTION aip_search_day(d text, upper_end boolean) RETURNS date LANGUAGE plpgsql IMMUTABLE PARALLEL SAFE AS $f$
DECLARE m text[];
BEGIN
  m := regexp_match(coalesce(d, ''), '^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?');
  IF m IS NULL THEN RETURN NULL; END IF;
  IF m[2] IS NULL THEN RETURN make_date(m[1]::int, CASE WHEN upper_end THEN 12 ELSE 1 END, CASE WHEN upper_end THEN 31 ELSE 1 END); END IF;
  IF m[3] IS NULL THEN RETURN CASE WHEN upper_end THEN (make_date(m[1]::int, m[2]::int, 1) + interval '1 month' - interval '1 day')::date ELSE make_date(m[1]::int, m[2]::int, 1) END; END IF;
  RETURN make_date(m[1]::int, m[2]::int, m[3]::int);
EXCEPTION WHEN OTHERS THEN RETURN NULL;
END $f$;

-- The observatory scaffold's adapter (066) gets the same public filter as the common record layer (ke_public_records,
-- 286) and GET /v1/datasets: a published record of a dataset that is listed publicly and in development. (Before, a
-- dataset not yet listed publicly was indexed as soon as it was no longer "planned".) Same columns as before.
CREATE OR REPLACE VIEW obs_search_source AS
  SELECT o.dataset AS doc_type, o.id AS doc_id, o.dataset, o.title, NULL::text AS title_original, NULL::text AS title_en,
    '{}'::text[] AS aliases, aip_search_mention_names(o.record_type, o.id) AS related, ARRAY[o.id] AS ids,
    concat_ws(' ', o.summary, o.search_text) AS body, o.summary, o.country, array_remove(ARRAY[o.country], NULL) || coalesce(o.other_countries, '{}') AS countries,
    o.date_key AS date, coalesce(d.page_url, '/') || 'record/?id=' || o.id AS url_path, o.card AS attrs
  FROM obs_records o JOIN ds_datasets d ON d.id = o.dataset
  WHERE o.state = 'published' AND d.public AND d.status = 'in_development';

-- The existing sources, registered. Arms (DECISIONS 30 Nov 2026, "five public arms"): the ten databases (here: Law &
-- Standards records and institutions, country profiles, Incident Map, Algorithm Register and the five databases on the
-- shared scaffold, Governance Implementation) = databases; news and newsletter editions = news-publications; research
-- outputs = research. The Bias Registry is not a source and never will be.
SELECT aip_search_register('record', 'search_source', 'law-and-standards', 'databases', 'intel_records', 10);
SELECT aip_search_register('institution', 'search_source', 'law-and-standards', 'databases', 'intel_institutions', 20);
SELECT aip_search_register('country', 'search_source', 'countries', 'databases', NULL, 30);
SELECT aip_search_register('news', 'search_source', 'news', 'news-publications', NULL, 40);
SELECT aip_search_register('newsletter', 'search_source', 'weekly', 'news-publications', NULL, 50);
SELECT aip_search_register('research', 'search_source', 'research', 'research', NULL, 60);
SELECT aip_search_register('incident', 'search_source', 'incident-map', 'databases', 'im_cases', 70);
SELECT aip_search_register('algorithm', 'search_source', 'algorithm-register', 'databases', 'algo_systems', 80);
SELECT aip_search_register('enforcement', 'obs_search_source', 'enforcement', 'databases', 'obs_records', 90);
SELECT aip_search_register('impact-assessments', 'obs_search_source', 'impact-assessments', 'databases', 'obs_records', 91);
SELECT aip_search_register('evaluations', 'obs_search_source', 'evaluations', 'databases', 'obs_records', 92);
SELECT aip_search_register('standards-implementation', 'obs_search_source', 'standards-implementation', 'databases', 'obs_records', 93);
SELECT aip_search_register('accountability', 'obs_search_source', 'accountability', 'databases', 'obs_records', 94);
SELECT aip_search_register('governance-implementation', 'gov_search_source', 'governance-implementation', 'databases', NULL, 95);
-- The records of the Observatories arm (Phase 3, WP3.1, migration 290: AI models and research publications on the shared
-- scaffold). Registered here so that they are searchable as soon as their datasets are listed publicly (owner approval);
-- until then the adapter's public filter yields none of them.
SELECT aip_search_register('ai-models', 'obs_search_source', 'ai-models', 'observatories', 'obs_records', 110);
SELECT aip_search_register('research-publications', 'obs_search_source', 'research-publications', 'observatories', 'obs_records', 111);

-- Only registered types are in the index (a type removed from the registry takes its documents with it).
DO $$
BEGIN
  DELETE FROM search_documents d WHERE NOT EXISTS (SELECT 1 FROM search_sources s WHERE s.doc_type = d.doc_type);
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'search_documents_source_fk') THEN
    ALTER TABLE search_documents ADD CONSTRAINT search_documents_source_fk FOREIGN KEY (doc_type) REFERENCES search_sources(doc_type) ON DELETE CASCADE;
  END IF;
END $$;

-- The computed index columns over every adapter, exactly as search_rows (061) computes them.
CREATE OR REPLACE VIEW search_rows_all AS
  SELECT s.adapter, s.doc_type, s.doc_id, s.dataset, s.title, s.title_original, s.title_en, s.aliases, s.related, s.ids, left(s.body, 20000) AS body, left(s.summary, 1000) AS summary,
    s.country, s.countries, s.date, s.url_path, s.attrs, n.names AS names_list, array_to_string(n.names, ' | ') AS names_fold,
    to_tsvector('simple', aip_search_words(concat_ws(' ', s.title, s.title_original, s.title_en, array_to_string(s.aliases, ' '), array_to_string(s.ids, ' ')))) AS name_tsv,
    setweight(to_tsvector('simple', aip_search_words(concat_ws(' ', s.title, s.title_original, s.title_en, array_to_string(s.ids, ' ')))), 'A') ||
    setweight(to_tsvector('simple', aip_search_words(concat_ws(' ', array_to_string(s.aliases, ' '), array_to_string(s.related, ' ')))), 'B') ||
    setweight(to_tsvector('simple', aip_search_words(left(s.body, 20000))), 'C') AS tsv,
    md5((to_jsonb(s) - 'adapter')::text) AS content_hash
  FROM search_source_all s
  CROSS JOIN LATERAL (SELECT coalesce(array_agg(DISTINCT f), '{}') AS names FROM (
    SELECT btrim(aip_search_fold(x)) AS f FROM unnest(ARRAY[s.title, s.title_original, s.title_en] || s.aliases || s.ids) x WHERE nullif(btrim(x), '') IS NOT NULL) y WHERE f <> '') n;

-- The columns of search_documents that the index rows fill (everything but pub_state and indexed_at).
CREATE OR REPLACE FUNCTION aip_search_cols() RETURNS text LANGUAGE sql IMMUTABLE AS $f$
  SELECT 'doc_type, doc_id, dataset, title, title_original, title_en, aliases, related, ids, body, summary, country, countries, date, url_path, attrs, names_list, names_fold, name_tsv, tsv, arm, record_key, evidence_class, regions, date_start, date_end, content_hash'
$f$;

-- The evidence class of one record of the common layer (ke_records, migration 286): the class, 'not_classified', or NULL
-- when the record is not in the layer (or the layer does not exist yet). Static SQL, so its plan is cached per session.
CREATE OR REPLACE FUNCTION aip_search_evidence(p_subject text, p_id text) RETURNS text LANGUAGE plpgsql STABLE AS $f$
DECLARE c text; found_it boolean;
BEGIN
  IF to_regclass('ke_records') IS NULL THEN RETURN NULL; END IF;
  SELECT true, coalesce(k.evidence_class, 'not_classified') INTO found_it, c FROM ke_records k WHERE k.subject_type = p_subject AND k.record_id = p_id LIMIT 1;
  RETURN CASE WHEN found_it THEN c END;
END $f$;

-- The finished index rows of one registered type (p_id NULL) or of one document. Literal values, so that the planner
-- keeps only the adapter's own branch (and, for one document, uses the source table's key). The evidence class is read
-- from ke_records (migration 286) when that view exists.
CREATE OR REPLACE FUNCTION aip_search_select_sql(p_type text, p_id text DEFAULT NULL) RETURNS text LANGUAGE plpgsql STABLE AS $f$
DECLARE s search_sources%ROWTYPE; ev text; one text := '';
BEGIN
  SELECT * INTO s FROM search_sources WHERE doc_type = p_type AND enabled;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF p_id IS NOT NULL THEN one := format(' AND r.doc_id = %L', p_id); END IF;
  IF s.subject_type IS NOT NULL AND s.subject_type <> 'ent_entities' AND to_regclass('ke_records') IS NOT NULL AND p_id IS NOT NULL THEN
    -- one document (row triggers): a cached plan (planning the large view each time would cost more than reading it)
    ev := format('CROSS JOIN LATERAL (SELECT aip_search_evidence(%L, r.doc_id) AS evidence_class) ev', s.subject_type);
  ELSIF s.subject_type IS NOT NULL AND s.subject_type <> 'ent_entities' AND to_regclass('ke_records') IS NOT NULL THEN
    ev := format('LEFT JOIN (SELECT k.record_id, coalesce(k.evidence_class, %L) AS evidence_class FROM ke_records k WHERE k.subject_type = %L) ev ON ev.record_id = r.doc_id',
      'not_classified', s.subject_type);
  ELSE
    ev := 'LEFT JOIN (SELECT NULL::text AS record_id, NULL::text AS evidence_class) ev ON false';
  END IF;
  RETURN format($q$SELECT r.doc_type, r.doc_id, r.dataset, r.title, r.title_original, r.title_en, r.aliases, r.related, r.ids, r.body, r.summary, r.country, r.countries, r.date, r.url_path, r.attrs,
      r.names_list, r.names_fold, r.name_tsv, r.tsv, %1$L::text AS arm, %2$s AS record_key, ev.evidence_class, g.regions,
      aip_search_day(r.date, false) AS date_start, aip_search_day(r.date, true) AS date_end,
      md5(concat_ws('|', r.content_hash, %1$L::text, %2$s, ev.evidence_class, array_to_string(g.regions, ','))) AS content_hash
    FROM search_rows_all r %3$s
    CROSS JOIN LATERAL (SELECT aip_search_regions(r.countries) AS regions) g
    WHERE r.adapter = %4$L AND r.doc_type = %5$L%6$s$q$,
    s.arm, CASE WHEN s.subject_type IS NULL THEN 'NULL::text' ELSE format('(%L || r.doc_id)', s.subject_type || ':') END, ev, s.adapter, s.doc_type, one);
END $f$;

-- One document: removed, then inserted again if its source still publishes it. Static SQL (plans cached per session; a
-- row trigger runs it once per changed row), with the same values and content hash as aip_search_select_sql.
CREATE OR REPLACE FUNCTION aip_search_refresh(p_type text, p_id text) RETURNS void LANGUAGE plpgsql AS $f$
DECLARE s search_sources%ROWTYPE;
BEGIN
  IF p_id IS NULL THEN RETURN; END IF;
  DELETE FROM search_documents WHERE doc_type = p_type AND doc_id = p_id;
  SELECT * INTO s FROM search_sources WHERE doc_type = p_type AND enabled;
  IF NOT FOUND THEN RETURN; END IF;
  INSERT INTO search_documents (doc_type, doc_id, dataset, title, title_original, title_en, aliases, related, ids, body, summary, country, countries, date, url_path, attrs,
      names_list, names_fold, name_tsv, tsv, arm, record_key, evidence_class, regions, date_start, date_end, content_hash)
    SELECT r.doc_type, r.doc_id, r.dataset, r.title, r.title_original, r.title_en, r.aliases, r.related, r.ids, r.body, r.summary, r.country, r.countries, r.date, r.url_path, r.attrs,
      r.names_list, r.names_fold, r.name_tsv, r.tsv, s.arm, x.record_key, x.evidence_class, x.regions, aip_search_day(r.date, false), aip_search_day(r.date, true),
      md5(concat_ws('|', r.content_hash, s.arm, x.record_key, x.evidence_class, array_to_string(x.regions, ',')))
    FROM search_rows_all r
    CROSS JOIN LATERAL (SELECT s.subject_type || ':' || r.doc_id AS record_key,
        CASE WHEN s.subject_type IS NOT NULL AND s.subject_type <> 'ent_entities' THEN aip_search_evidence(s.subject_type, r.doc_id) END AS evidence_class,
        aip_search_regions(r.countries) AS regions) x
    WHERE r.adapter = s.adapter AND r.doc_type = p_type AND r.doc_id = p_id;
END $f$;

-- The observatory scaffold (066) and Governance Implementation (146) refresh through the registry too.
CREATE OR REPLACE FUNCTION aip_obs_search_refresh(p_id text) RETURNS void LANGUAGE plpgsql AS $f$
DECLARE t text;
BEGIN
  IF p_id IS NULL THEN RETURN; END IF;
  FOR t IN SELECT doc_type FROM search_sources WHERE adapter = 'obs_search_source' ORDER BY doc_type LOOP PERFORM aip_search_refresh(t, p_id); END LOOP;
END $f$;
CREATE OR REPLACE FUNCTION aip_gov_search_refresh(p_id text) RETURNS void LANGUAGE plpgsql AS $f$
BEGIN
  PERFORM aip_search_refresh('governance-implementation', p_id);
END $f$;

-- The full rebuild into the temporary table search_new (same columns as aip_search_cols()).
-- One statement per type (planned on its own: one UNION over every type plans far worse on PostgreSQL).
CREATE OR REPLACE FUNCTION aip_search_build_new() RETURNS integer LANGUAGE plpgsql AS $f$
DECLARE t text; n integer;
BEGIN
  DROP TABLE IF EXISTS search_new;
  EXECUTE 'CREATE TEMP TABLE search_new AS ' || aip_search_select_sql((SELECT doc_type FROM search_sources WHERE enabled ORDER BY position, doc_type LIMIT 1)) || ' LIMIT 0';
  FOR t IN SELECT doc_type FROM search_sources WHERE enabled ORDER BY position, doc_type LOOP
    EXECUTE 'INSERT INTO search_new ' || aip_search_select_sql(t);
  END LOOP;
  CREATE INDEX ON search_new (doc_type, doc_id);
  ANALYZE search_new;
  SELECT count(*) INTO n FROM search_new;
  RETURN n;
END $f$;

CREATE INDEX IF NOT EXISTS search_documents_arm_idx ON search_documents (arm);
CREATE INDEX IF NOT EXISTS search_documents_evidence_idx ON search_documents (evidence_class);
CREATE INDEX IF NOT EXISTS search_documents_regions_idx ON search_documents USING gin (regions);
CREATE INDEX IF NOT EXISTS search_documents_dates_idx ON search_documents (date_start, date_end);
CREATE INDEX IF NOT EXISTS search_documents_record_key_idx ON search_documents (record_key);
