-- M2.12: one search index over every public dataset (docs/SEARCH.md; brief §15 global search, §17 search).
--
--   search_documents  one row per PUBLIC record: Law & Standards records and institutions, countries, AIPolicy News
--                     articles, AIPolicy Weekly editions, research outputs, AI Incident Map cases, Algorithm Register
--                     entries. Record type and id, dataset, title(s) (original-language and English where the dataset
--                     has them), the record's own entity aliases (ent_aliases, M1.7), names of the entities it mentions,
--                     body text, country (and every country it concerns), date, the public address and the display
--                     fields of the card; folded names, a word index (tsvector, 'simple' configuration over folded text:
--                     aip_fold + unaccent where available) and, where pg_trgm exists, a trigram index on the names.
--
-- What is in it: ONLY rows that the dataset's own public route serves (the same filters: published, not deleted, not
-- merged; distributed Weekly editions; research outputs classified public and published to the library; published
-- Incident Map cases; Register entries neither hidden nor withdrawn). Never: Bias Registry reports (no table of the
-- Registry is read here), internal notes (editor notes, hold reasons, internal register notes, research notes, the
-- Weekly editorial note, entity notes), unpublished or held cases, hidden or withdrawn register entries. pub_state is
-- always 'published' (CHECK).
--
-- Maintenance: AFTER row triggers on every source table refresh the one document concerned (insert, update, delete,
-- publish, unpublish, hide). Entity names change in bulk in the nightly entities-sync, so aliases are refreshed by the
-- job "search-sync" (src/modules/search/sync.ts), which also rebuilds any row that differs from its source and
-- reconciles (documents = public rows, per type). The view search_source is the single definition of what is indexed.

-- Folding for search: unaccent (two-argument form, schema-qualified, so it works where the extension lives in another
-- schema, e.g. Supabase's "extensions") followed by aip_fold (migration 037). Without unaccent: aip_fold alone.
CREATE OR REPLACE FUNCTION aip_search_fold(t text) RETURNS text LANGUAGE sql STABLE PARALLEL SAFE AS $f$ SELECT aip_fold(coalesce(t, '')) $f$;
DO $$
DECLARE s text;
BEGIN
  SELECT n.nspname INTO s FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace WHERE e.extname = 'unaccent';
  IF s IS NOT NULL THEN
    BEGIN
      EXECUTE format('CREATE OR REPLACE FUNCTION aip_search_fold(t text) RETURNS text LANGUAGE sql STABLE PARALLEL SAFE AS $q$ SELECT aip_fold(%I.unaccent(%L::regdictionary, coalesce(t, %L))) $q$',
        s, s || '.unaccent', '');
      PERFORM aip_search_fold('Ångström ĳ Œuvre');
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'unaccent not usable (%): search folding uses aip_fold()', SQLERRM;
      CREATE OR REPLACE FUNCTION aip_search_fold(t text) RETURNS text LANGUAGE sql STABLE PARALLEL SAFE AS $q$ SELECT aip_fold(coalesce(t, '')) $q$;
    END;
  END IF;
END $$;

-- The text as the word index sees it: folded, with punctuation turned into spaces, so the words of the index are the
-- words a reader types ("DA-2026" is the words "da" and "2026"; the query side removes punctuation the same way).
CREATE OR REPLACE FUNCTION aip_search_words(t text) RETURNS text LANGUAGE sql STABLE PARALLEL SAFE AS $f$
  SELECT regexp_replace(aip_search_fold(t), '[-‐‑‒–—_/\\.,;:!?''"’‘“”()\[\]{}<>«»|+*&^%$#@~=]+', ' ', 'g')
$f$;

-- Names of a record's own entity (dataset_ref / identifier) or of the entities a record mentions (ent_mentions).
-- Rejected entities are left out. Entity notes and attributes are never read.
CREATE OR REPLACE FUNCTION aip_search_entity_names(p_ref text, p_scheme text, p_value text) RETURNS text[] LANGUAGE sql STABLE AS $f$
  SELECT coalesce(array_agg(DISTINCT a.alias), '{}') FROM ent_aliases a JOIN ent_entities e ON e.id = a.entity_id
  WHERE e.status <> 'rejected' AND e.id IN (
    SELECT x.id FROM ent_entities x WHERE p_ref IS NOT NULL AND x.dataset_ref = p_ref
    UNION SELECT i.entity_id FROM ent_identifiers i WHERE p_scheme IS NOT NULL AND i.scheme = p_scheme AND i.value = p_value)
$f$;
CREATE OR REPLACE FUNCTION aip_search_mention_names(p_type text, p_id text) RETURNS text[] LANGUAGE sql STABLE AS $f$
  SELECT coalesce(array_agg(DISTINCT a.alias), '{}') FROM ent_mentions m JOIN ent_entities e ON e.id = m.entity_id JOIN ent_aliases a ON a.entity_id = e.id
  WHERE m.subject_type = p_type AND m.subject_id = p_id AND m.gone_at IS NULL AND e.status <> 'rejected'
$f$;

-- What is indexed: one branch per type, each with the public filter of the type's own route.
--   title / title_original / title_en   weight A, also exact names
--   aliases                             the record's own entity names: weight B, also exact names
--   related                             other names (bodies, deployers, places; names of mentioned entities): weight B
--   ids                                 extra exact names (country code, case or entry id)
--   body                                weight C (public text fields only)
CREATE OR REPLACE VIEW search_source AS
  SELECT 'record'::text AS doc_type, r.id::text AS doc_id, 'law-and-standards'::text AS dataset,
    r.title AS title, r.original_title AS title_original, NULL::text AS title_en,
    aip_search_entity_names('legal:' || r.id::text, NULL, NULL) AS aliases, '{}'::text[] AS related, '{}'::text[] AS ids,
    concat_ws(' ', r.summary, r.scope, r.main_obligations, r.objectives, r.summary_detail, r.key_provisions, r.main_positions) AS body,
    r.summary AS summary, r.country AS country, array_remove(ARRAY[r.country], NULL) AS countries,
    coalesce(r.in_force_on, r.adopted_on, r.published_on, r.introduced_on, r.announced_on) AS date,
    '/intelligence-hub/record/?id=' || r.id::text AS url_path, jsonb_build_object('kind', r.kind, 'status', r.status) AS attrs
  FROM intel_records r WHERE r.state = 'published' AND r.deleted_at IS NULL AND r.merged_into IS NULL
  UNION ALL
  SELECT 'institution', i.id::text, 'law-and-standards', i.name, i.original_name, NULL,
    aip_search_entity_names('institutions:' || i.id::text, NULL, NULL), '{}'::text[], '{}'::text[],
    i.mandate, i.mandate, i.country, array_remove(ARRAY[i.country], NULL), NULL,
    '/intelligence-hub/institution/?id=' || i.id::text, jsonb_build_object('type', i.type)
  FROM intel_institutions i WHERE i.state = 'published' AND i.deleted_at IS NULL
  UNION ALL
  SELECT 'country', c.code, 'countries', c.name, NULL, NULL,
    aip_search_entity_names(NULL, 'aipolicy:country', c.code), '{}'::text[], ARRAY[c.code],
    NULL, CASE WHEN c.subregion = c.region THEN c.region ELSE concat_ws(', ', c.subregion, c.region) END, c.code, ARRAY[c.code], NULL,
    '/intelligence-hub/countries/' || c.slug || '/', jsonb_build_object('slug', c.slug, 'region', c.region, 'subregion', c.subregion)
  FROM countries c WHERE c.slug IS NOT NULL
  UNION ALL
  SELECT 'news', s.id::text, 'news', coalesce(s.headline, ''), NULL, NULL,
    '{}'::text[], '{}'::text[], '{}'::text[],
    concat_ws(' ', s.dek, s.body, array_to_string(s.tags, ' ')), coalesce(nullif(s.dek, ''), s.body), s.jurisdictions[1], coalesce(s.jurisdictions, '{}'),
    to_char(s.published_at AT TIME ZONE 'UTC', 'YYYY-MM-DD'), '/news/' || s.slug || '/', jsonb_build_object('slug', s.slug, 'published_at', s.published_at)
  FROM news_stories s WHERE s.status = 'published' AND s.slug IS NOT NULL
  UNION ALL
  SELECT 'newsletter', e.id::text, 'weekly', coalesce(v.content->>'headline', 'AIPolicy Weekly ' || e.number), NULL, NULL,
    '{}'::text[], '{}'::text[], '{}'::text[],
    (SELECT string_agg(x #>> '{}', ' ') FROM jsonb_path_query(v.content, 'strict $.** ? (@.type() == "string")') x), v.content->>'intro', NULL, '{}'::text[],
    to_char(e.distributed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD'), '/newsletter/edition/?n=' || e.number, jsonb_build_object('number', e.number)
  FROM newsletter_editions e JOIN newsletter_versions v ON v.edition_id = e.id AND v.version = e.approved_version
  WHERE e.status = 'distributed' AND e.number IS NOT NULL
  UNION ALL
  SELECT 'research', o.id::text, 'research', o.title, NULL, NULL,
    '{}'::text[], array_remove(ARRAY[o.authors, o.institution], NULL), '{}'::text[],
    concat_ws(' ', o.summary, o.topic), o.summary, (coalesce(o.countries, '{}'))[1], coalesce(o.countries, '{}'),
    to_char(o.published_on, 'YYYY-MM-DD'), '/research/output/?slug=' || o.slug,
    jsonb_build_object('slug', o.slug, 'external_url', CASE WHEN o.url ~ '^https://' THEN o.url END)
  FROM research_outputs o WHERE o.status IN ('published','completed') AND o.classification = 'public' AND o.published_at IS NOT NULL AND o.slug IS NOT NULL
  UNION ALL
  SELECT 'incident', c.id, 'incident-map', c.title, c.case_name, NULL,
    '{}'::text[], array_remove(ARRAY[c.system_name, c.deployer, c.developer, c.place], NULL) || aip_search_mention_names('im_cases', c.id), ARRAY[c.id],
    concat_ws(' ', c.summary, c.what_the_system_did, c.outcome), c.summary, c.country, array_remove(ARRAY[c.country], NULL) || coalesce(c.other_countries, '{}'),
    c.date_key, '/registry/incident-map/case/?id=' || c.id,
    jsonb_build_object('legal_status', c.legal_status, 'status_group', c.status_group, 'deployer', c.deployer)
  FROM im_cases c WHERE c.state = 'published'
  UNION ALL
  SELECT 'algorithm', s.id, 'algorithm-register', coalesce(s.name_original, s.name_en, s.id), CASE WHEN s.name_en IS NOT NULL THEN s.name_original END, s.name_en,
    '{}'::text[], array_remove(ARRAY[s.public_body, s.subnational_unit, s.developer], NULL) || aip_search_mention_names('algo_systems', s.id), ARRAY[s.id],
    left(s.description_original, 6000), left(s.description_original, 1000), s.jurisdiction, array_remove(ARRAY[s.jurisdiction], NULL), NULL,
    '/intelligence-hub/algorithm-register/system/?id=' || s.id, jsonb_build_object('kind', s.kind, 'public_body', s.public_body)
  FROM algo_systems s WHERE s.hidden_at IS NULL AND s.withdrawn_at IS NULL;

-- The computed index columns, from search_source.
CREATE OR REPLACE VIEW search_rows AS
  SELECT s.doc_type, s.doc_id, s.dataset, s.title, s.title_original, s.title_en, s.aliases, s.related, s.ids, left(s.body, 20000) AS body, left(s.summary, 1000) AS summary,
    s.country, s.countries, s.date, s.url_path, s.attrs, n.names AS names_list, array_to_string(n.names, ' | ') AS names_fold,
    to_tsvector('simple', aip_search_words(concat_ws(' ', s.title, s.title_original, s.title_en, array_to_string(s.aliases, ' '), array_to_string(s.ids, ' ')))) AS name_tsv,
    setweight(to_tsvector('simple', aip_search_words(concat_ws(' ', s.title, s.title_original, s.title_en, array_to_string(s.ids, ' ')))), 'A') ||
    setweight(to_tsvector('simple', aip_search_words(concat_ws(' ', array_to_string(s.aliases, ' '), array_to_string(s.related, ' ')))), 'B') ||
    setweight(to_tsvector('simple', aip_search_words(left(s.body, 20000))), 'C') AS tsv,
    md5(to_jsonb(s)::text) AS content_hash
  FROM search_source s
  CROSS JOIN LATERAL (SELECT coalesce(array_agg(DISTINCT f), '{}') AS names FROM (
    SELECT btrim(aip_search_fold(x)) AS f FROM unnest(ARRAY[s.title, s.title_original, s.title_en] || s.aliases || s.ids) x WHERE nullif(btrim(x), '') IS NOT NULL) y WHERE f <> '') n;

CREATE TABLE IF NOT EXISTS search_documents (
  doc_type       text NOT NULL CHECK (doc_type IN ('record','institution','country','news','newsletter','research','incident','algorithm')),
  doc_id         text NOT NULL,
  dataset        text NOT NULL,
  pub_state      text NOT NULL DEFAULT 'published' CHECK (pub_state = 'published'),
  title          text NOT NULL,
  title_original text,
  title_en       text,
  aliases        text[] NOT NULL DEFAULT '{}',
  related        text[] NOT NULL DEFAULT '{}',
  ids            text[] NOT NULL DEFAULT '{}',
  body           text,
  summary        text,
  country        text,
  countries      text[] NOT NULL DEFAULT '{}',
  date           text,
  url_path       text NOT NULL,
  attrs          jsonb NOT NULL DEFAULT '{}',
  names_list     text[] NOT NULL DEFAULT '{}',
  names_fold     text NOT NULL DEFAULT '',
  name_tsv       tsvector NOT NULL,
  tsv            tsvector NOT NULL,
  content_hash   text NOT NULL,
  indexed_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (doc_type, doc_id)
);
CREATE OR REPLACE FUNCTION aip_search_refresh(p_type text, p_id text) RETURNS void LANGUAGE plpgsql AS $f$
BEGIN
  IF p_id IS NULL THEN RETURN; END IF;
  DELETE FROM search_documents WHERE doc_type = p_type AND doc_id = p_id;
  INSERT INTO search_documents (doc_type, doc_id, dataset, title, title_original, title_en, aliases, related, ids, body, summary, country, countries, date, url_path, attrs,
      names_list, names_fold, name_tsv, tsv, content_hash)
    SELECT doc_type, doc_id, dataset, title, title_original, title_en, aliases, related, ids, body, summary, country, countries, date, url_path, attrs,
      names_list, names_fold, name_tsv, tsv, content_hash
    FROM search_rows WHERE doc_type = p_type AND doc_id = p_id;
END $f$;

-- One trigger function for every source table: TG_ARGV[0] = document type, TG_ARGV[1] = the column holding its id.
CREATE OR REPLACE FUNCTION aip_search_trigger() RETURNS trigger LANGUAGE plpgsql AS $f$
DECLARE old_id text; new_id text;
BEGIN
  IF TG_OP IN ('UPDATE','DELETE') THEN old_id := to_jsonb(OLD)->>TG_ARGV[1]; END IF;
  IF TG_OP IN ('INSERT','UPDATE') THEN new_id := to_jsonb(NEW)->>TG_ARGV[1]; END IF;
  IF old_id IS NOT NULL THEN PERFORM aip_search_refresh(TG_ARGV[0], old_id); END IF;
  IF new_id IS NOT NULL AND new_id IS DISTINCT FROM old_id THEN PERFORM aip_search_refresh(TG_ARGV[0], new_id); END IF;
  RETURN NULL;
END $f$;

DROP TRIGGER IF EXISTS search_index_trg ON intel_records;
CREATE TRIGGER search_index_trg AFTER INSERT OR UPDATE OR DELETE ON intel_records FOR EACH ROW EXECUTE FUNCTION aip_search_trigger('record', 'id');
DROP TRIGGER IF EXISTS search_index_trg ON intel_institutions;
CREATE TRIGGER search_index_trg AFTER INSERT OR UPDATE OR DELETE ON intel_institutions FOR EACH ROW EXECUTE FUNCTION aip_search_trigger('institution', 'id');
DROP TRIGGER IF EXISTS search_index_trg ON countries;
CREATE TRIGGER search_index_trg AFTER INSERT OR UPDATE OR DELETE ON countries FOR EACH ROW EXECUTE FUNCTION aip_search_trigger('country', 'code');
DROP TRIGGER IF EXISTS search_index_trg ON news_stories;
CREATE TRIGGER search_index_trg AFTER INSERT OR UPDATE OR DELETE ON news_stories FOR EACH ROW EXECUTE FUNCTION aip_search_trigger('news', 'id');
DROP TRIGGER IF EXISTS search_index_trg ON newsletter_editions;
CREATE TRIGGER search_index_trg AFTER INSERT OR UPDATE OR DELETE ON newsletter_editions FOR EACH ROW EXECUTE FUNCTION aip_search_trigger('newsletter', 'id');
DROP TRIGGER IF EXISTS search_index_trg ON newsletter_versions;
CREATE TRIGGER search_index_trg AFTER INSERT OR UPDATE OR DELETE ON newsletter_versions FOR EACH ROW EXECUTE FUNCTION aip_search_trigger('newsletter', 'edition_id');
DROP TRIGGER IF EXISTS search_index_trg ON research_outputs;
CREATE TRIGGER search_index_trg AFTER INSERT OR UPDATE OR DELETE ON research_outputs FOR EACH ROW EXECUTE FUNCTION aip_search_trigger('research', 'id');
DROP TRIGGER IF EXISTS search_index_trg ON im_cases;
CREATE TRIGGER search_index_trg AFTER INSERT OR UPDATE OR DELETE ON im_cases FOR EACH ROW EXECUTE FUNCTION aip_search_trigger('incident', 'id');
DROP TRIGGER IF EXISTS search_index_trg ON algo_systems;
CREATE TRIGGER search_index_trg AFTER INSERT OR UPDATE OR DELETE ON algo_systems FOR EACH ROW EXECUTE FUNCTION aip_search_trigger('algorithm', 'id');

-- First fill (a fresh database: empty; an existing one: every public row).
INSERT INTO search_documents (doc_type, doc_id, dataset, title, title_original, title_en, aliases, related, ids, body, summary, country, countries, date, url_path, attrs,
    names_list, names_fold, name_tsv, tsv, content_hash)
  SELECT doc_type, doc_id, dataset, title, title_original, title_en, aliases, related, ids, body, summary, country, countries, date, url_path, attrs,
    names_list, names_fold, name_tsv, tsv, content_hash FROM search_rows
ON CONFLICT (doc_type, doc_id) DO NOTHING;
-- Indexes after the first fill (building a GIN index once is much faster than filling it row by row).
CREATE INDEX IF NOT EXISTS search_documents_tsv_idx ON search_documents USING gin (tsv);
CREATE INDEX IF NOT EXISTS search_documents_name_tsv_idx ON search_documents USING gin (name_tsv);
CREATE INDEX IF NOT EXISTS search_documents_names_idx ON search_documents USING gin (names_list);
CREATE INDEX IF NOT EXISTS search_documents_ids_idx ON search_documents USING gin (ids);
CREATE INDEX IF NOT EXISTS search_documents_countries_idx ON search_documents USING gin (countries);
CREATE INDEX IF NOT EXISTS search_documents_dataset_idx ON search_documents (dataset, doc_type);
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm') THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS search_documents_trgm_idx ON search_documents USING gin (names_fold gin_trgm_ops)';
  END IF;
END $$;

ANALYZE search_documents;
