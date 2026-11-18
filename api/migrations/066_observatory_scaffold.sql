-- M3.0: the shared observatory scaffold (docs/OBSERVATORY-SCAFFOLD.md; data-architecture.md §10, §10.2).
--
-- Every new observatory (brief §4, datasets 5–11) keeps its dataset-specific columns in its own table (enf_actions for
-- the Enforcement & Litigation Tracker, migration 067; later pr_*, ia_*, evo_*, std_*, acc_*, gov_*) and shares the
-- rest here:
--
--   obs_records          one row per record of every observatory: the stable public id with its prefix (EN-…), the
--                        dataset, the editorial state and the shared publication state, title, summary, country, the
--                        main date, provenance (origin, who created it, person or system), review and check dates,
--                        approval and publication (always by a person: see the constraint), internal notes.
--   obs_sources          the sources of a record, in order, each linked to its document (doc_documents, M1.8/M4.4) and,
--                        when known, to the registered source (src_sources).
--   obs_events           dated procedural steps or milestones of a record (optional per observatory).
--   obs_links            related records in other datasets (an Incident Map case, a Law & Standards record), with the
--                        basis of the link (a shared source document, or a person) and a state: proposed, confirmed,
--                        rejected. Typed relationships with evidence for all datasets follow in M5.1 (rel_relationships).
--   obs_history          the internal audit trail of a record (who did what, field changes).
--   obs_changes          the PUBLIC list of changes (added, updated, status changed, corrected, withdrawn).
--   obs_dataset_sources  which registered sources (src_sources) feed which observatory, whether they are collected
--                        automatically, and the keyword rules that decide which collected items become candidates.
--
-- THE PUBLICATION RULE: nothing is public unless a person approved and published it. The database enforces it: a row
-- can only be in state 'published' with the staff account (staff_users) of the person who approved it and of the person
-- who published it. Collectors, seed steps and AI run without a staff account and can therefore only create candidates.
--
-- Shared layers extended additively: record versions (rec_versions, pub_states, aip_pub_state), verification dimensions
-- (ev_verification), reader downloads (reader_downloads.database) and the search index (search_documents) accept the
-- observatory record types. Existing rows are untouched. Search: observatory records are indexed from the view
-- obs_search_rows (same columns and computation as search_rows of migration 061) by a trigger on obs_records and by
-- the daily search-sync; only published records of a dataset that is not 'planned' are indexed.

CREATE TABLE IF NOT EXISTS obs_records (
  id                 text PRIMARY KEY CHECK (id ~ '^[A-Z]{2}-[0-9A-F]{8,12}$'),   -- e.g. EN-3F2A9C1B; derived from `key`, never changes
  dataset            text NOT NULL REFERENCES ds_datasets(id),
  record_type        text NOT NULL CHECK (record_type ~ '^[a-z][a-z_]{2,40}$'),   -- the dataset table holding the specific columns (enf_actions)
  key                text NOT NULL UNIQUE,                                         -- stable origin key: incident-map:IM-…, url:<address>, manual:<uuid>
  title              text NOT NULL CHECK (btrim(title) <> ''),
  summary            text NOT NULL DEFAULT '',
  country            text,                                                         -- ISO 3166-1 alpha-2, EU or INT
  other_countries    text[] NOT NULL DEFAULT '{}',
  jurisdiction       text,                                                         -- free text or ISO 3166-2 where narrower than the country
  date_key           text,                                                         -- the record's main date (YYYY, YYYY-MM, YYYY-MM-DD)
  year               integer,
  -- editorial state and the shared publication vocabulary (RECORD-VERSIONS.md)
  state              text NOT NULL DEFAULT 'candidate' CHECK (state IN ('candidate','in_review','published','unpublished','rejected','archived')),
  pub_state          text GENERATED ALWAYS AS (CASE state WHEN 'candidate' THEN 'draft' WHEN 'in_review' THEN 'in_review' WHEN 'published' THEN 'published'
                       WHEN 'unpublished' THEN 'unpublished' ELSE 'archived' END) STORED,
  state_reason       text,                                                         -- why rejected, unpublished or archived (internal)
  -- provenance
  origin             text NOT NULL,                                                -- manual | seed:incident-map | seed:law-and-standards | collector:<source id>
  origin_ref         text,                                                         -- e.g. the Incident Map case id, the collected item's address
  created_by         text NOT NULL,
  created_by_kind    text NOT NULL CHECK (created_by_kind IN ('person','system')), -- 'system': a seed step or a collector (never a publisher)
  review_note        text,                                                         -- what the reviewer should check (internal)
  editor_notes       text,                                                         -- internal
  -- brief §4 "common to all": reviewer, last checked, next review, record and source version, method note
  reviewer           text,
  reviewed_at        timestamptz,
  last_checked_at    timestamptz,
  next_review_at     date,
  record_version     integer NOT NULL DEFAULT 0,
  source_version     text,                                                         -- sha256 of the main source's latest stored version, when known
  method_note        text,
  -- approval and publication: by a person, always
  approved_by        text,
  approved_by_staff  uuid REFERENCES staff_users(id),
  approved_at        timestamptz,
  approval_checklist jsonb,                                                        -- the server's checklist as it stood at approval
  published_by       text,
  published_by_staff uuid REFERENCES staff_users(id),
  published_at       timestamptz,
  first_published_at timestamptz,
  public_updated_at  timestamptz,
  edited_fields      text[] NOT NULL DEFAULT '{}',                                 -- fields a person changed (a later seed or collection never overwrites them)
  search_text        text NOT NULL DEFAULT '',                                     -- dataset-specific words for the search index (names, frameworks, outcome)
  card               jsonb NOT NULL DEFAULT '{}',                                  -- public card fields for search results
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT obs_published_by_a_person CHECK (state <> 'published' OR (approved_by_staff IS NOT NULL AND published_by_staff IS NOT NULL AND approved_at IS NOT NULL AND published_at IS NOT NULL)),
  CONSTRAINT obs_country_shape CHECK (country IS NULL OR country ~ '^[A-Z]{2,3}$')
);
CREATE INDEX IF NOT EXISTS obs_records_dataset_state_idx ON obs_records (dataset, state, country);
CREATE INDEX IF NOT EXISTS obs_records_origin_idx ON obs_records (dataset, origin);
CREATE INDEX IF NOT EXISTS obs_records_date_idx ON obs_records (dataset, date_key);

CREATE TABLE IF NOT EXISTS obs_sources (
  id            bigserial PRIMARY KEY,
  record_id     text NOT NULL REFERENCES obs_records(id) ON DELETE CASCADE,
  position      integer NOT NULL,
  url           text NOT NULL,
  document_id   uuid REFERENCES doc_documents(id) ON DELETE SET NULL,
  source_id     text REFERENCES src_sources(id) ON DELETE SET NULL,
  title         text,
  publisher     text,
  source_type   text NOT NULL DEFAULT 'other',                                     -- per observatory vocabulary (enforcement: official_decision, court_judgment, …)
  role          text NOT NULL DEFAULT 'supporting' CHECK (role IN ('official_decision','establishes_status','supporting','background')),
  date          text,
  language      text,
  quote         text,                                                              -- exact quotation, original language
  supports      text,                                                              -- what the source supports, in our words
  http_status   integer,                                                           -- link health as last known (copied with a seed, or from a check)
  ok            boolean,
  last_checked  timestamptz,
  origin        text NOT NULL DEFAULT 'person',
  added_by      text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (record_id, url)
);
CREATE INDEX IF NOT EXISTS obs_sources_record_idx ON obs_sources (record_id, position);
CREATE INDEX IF NOT EXISTS obs_sources_document_idx ON obs_sources (document_id);

CREATE TABLE IF NOT EXISTS obs_events (
  id            bigserial PRIMARY KEY,
  record_id     text NOT NULL REFERENCES obs_records(id) ON DELETE CASCADE,
  position      integer NOT NULL,
  date          text,
  event_type    text NOT NULL,
  description   text NOT NULL CHECK (btrim(description) <> ''),
  source_index  integer
);
CREATE INDEX IF NOT EXISTS obs_events_record_idx ON obs_events (record_id, position);

CREATE TABLE IF NOT EXISTS obs_links (
  id            bigserial PRIMARY KEY,
  record_id     text NOT NULL REFERENCES obs_records(id) ON DELETE CASCADE,
  target_type   text NOT NULL CHECK (target_type IN ('im_cases','intel_records','algo_systems','obs_records')),
  target_id     text NOT NULL,
  relation      text NOT NULL CHECK (relation IN ('RELATES_TO','ADDRESSED_BY','INVESTIGATES','APPLIES')),
  basis         text NOT NULL CHECK (basis IN ('shared_source_document','seed_origin','person')),
  document_id   uuid REFERENCES doc_documents(id) ON DELETE SET NULL,
  state         text NOT NULL DEFAULT 'proposed' CHECK (state IN ('proposed','confirmed','rejected')),
  note          text,
  created_by    text NOT NULL,
  confirmed_by  text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (record_id, target_type, target_id, relation)
);
CREATE INDEX IF NOT EXISTS obs_links_target_idx ON obs_links (target_type, target_id);

CREATE TABLE IF NOT EXISTS obs_history (
  id            bigserial PRIMARY KEY,
  record_id     text NOT NULL REFERENCES obs_records(id) ON DELETE CASCADE,
  at            timestamptz NOT NULL DEFAULT now(),
  actor         text NOT NULL,
  actor_kind    text NOT NULL CHECK (actor_kind IN ('person','system')),
  action        text NOT NULL,                                                     -- created, seeded, collected, edited, submitted, approved_published, unpublished, rejected, reopened, archived
  fields        jsonb NOT NULL DEFAULT '[]',                                       -- [{field, from, to}]
  note          text
);
CREATE INDEX IF NOT EXISTS obs_history_record_idx ON obs_history (record_id, id);

CREATE TABLE IF NOT EXISTS obs_changes (
  id            bigserial PRIMARY KEY,
  record_id     text NOT NULL REFERENCES obs_records(id) ON DELETE CASCADE,
  change        text NOT NULL CHECK (change IN ('added','updated','status_changed','corrected','withdrawn')),
  date          timestamptz NOT NULL DEFAULT now(),
  note          text,
  created_by    text NOT NULL
);
CREATE INDEX IF NOT EXISTS obs_changes_record_idx ON obs_changes (record_id, id);

CREATE TABLE IF NOT EXISTS obs_dataset_sources (
  dataset       text NOT NULL REFERENCES ds_datasets(id),
  source_id     text NOT NULL REFERENCES src_sources(id) ON DELETE CASCADE,
  role          text NOT NULL DEFAULT 'official' CHECK (role IN ('official','court_portal','secondary','discovery')),
  collect       boolean NOT NULL DEFAULT false,                                    -- collected by the observatory's own collection job (candidates)
  keywords      text[] NOT NULL DEFAULT '{}',                                      -- an item becomes a candidate only when it matches (empty: the dataset's default rules)
  note          text,
  added_by      text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (dataset, source_id)
);

-- ------------------------------------------------------------------ shared layers accept observatory record types
-- Record versions: the observatory record tables (one per observatory, added by its own migration).
ALTER TABLE rec_versions DROP CONSTRAINT IF EXISTS rec_versions_subject_type_check;
ALTER TABLE rec_versions ADD CONSTRAINT rec_versions_subject_type_check CHECK (subject_type IN ('intel_records','intel_institutions','im_cases','algo_systems','enf_actions'));
ALTER TABLE ev_verification DROP CONSTRAINT IF EXISTS ev_verification_subject_type_check;
ALTER TABLE ev_verification ADD CONSTRAINT ev_verification_subject_type_check CHECK (subject_type IN ('intel_records','intel_institutions','im_cases','algo_systems','enf_actions'));
ALTER TABLE reader_downloads DROP CONSTRAINT IF EXISTS reader_downloads_database_check;
ALTER TABLE reader_downloads ADD CONSTRAINT reader_downloads_database_check CHECK (database IN ('intel','algorithms','incidents','enforcement'));

-- The shared publication state of a record (049), with one generic branch for observatory records: a snapshot that
-- carries its own record_type maps its state (candidate → draft, in_review, published, unpublished, rejected/archived
-- → archived). The four earlier branches are unchanged.
CREATE OR REPLACE FUNCTION aip_pub_state(t text, r jsonb) RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $f$
  SELECT CASE
    WHEN r IS NULL THEN NULL
    WHEN t IN ('intel_records','intel_institutions') THEN CASE
      WHEN coalesce(r->>'deleted_at', '') <> '' THEN CASE WHEN coalesce(r->>'published_at', '') <> '' THEN 'withdrawn' ELSE 'archived' END
      WHEN r->>'state' = 'published' THEN 'published'
      WHEN r->>'state' IN ('archived','rejected') THEN 'archived'
      WHEN r->>'state' IN ('awaiting_verification','verified') THEN 'in_review'
      ELSE 'draft' END
    WHEN t = 'im_cases' THEN CASE r->>'state'
      WHEN 'published' THEN 'published' WHEN 'unpublished' THEN 'unpublished' WHEN 'in_review' THEN 'in_review' WHEN 'rejected' THEN 'archived' ELSE 'draft' END
    WHEN t = 'algo_systems' THEN CASE
      WHEN coalesce(r->>'hidden_at', '') <> '' THEN 'unpublished' WHEN coalesce(r->>'withdrawn_at', '') <> '' THEN 'archived' ELSE 'published' END
    WHEN r->>'record_type' = t THEN CASE r->>'state'
      WHEN 'candidate' THEN 'draft' WHEN 'in_review' THEN 'in_review' WHEN 'published' THEN 'published' WHEN 'unpublished' THEN 'unpublished' ELSE 'archived' END
  END
$f$;

CREATE OR REPLACE VIEW pub_states AS
  SELECT 'intel_records'::text AS subject_type, r.id::text AS subject_id, r.state AS native_state,
    aip_pub_state('intel_records', jsonb_build_object('state', r.state, 'deleted_at', r.deleted_at, 'published_at', r.published_at)) AS pub_state FROM intel_records r
  UNION ALL SELECT 'intel_institutions', r.id::text, r.state,
    aip_pub_state('intel_institutions', jsonb_build_object('state', r.state, 'deleted_at', r.deleted_at, 'published_at', r.published_at)) FROM intel_institutions r
  UNION ALL SELECT 'im_cases', r.id, r.state || CASE WHEN r.hold_reason IS NOT NULL THEN ' (held)' ELSE '' END,
    aip_pub_state('im_cases', jsonb_build_object('state', r.state)) FROM im_cases r
  UNION ALL SELECT 'algo_systems', r.id, CASE WHEN r.hidden_at IS NOT NULL THEN 'hidden' WHEN r.withdrawn_at IS NOT NULL THEN 'withdrawn by its source' ELSE 'listed' END,
    aip_pub_state('algo_systems', jsonb_build_object('hidden_at', r.hidden_at, 'withdrawn_at', r.withdrawn_at)) FROM algo_systems r
  UNION ALL SELECT o.record_type, o.id, o.state, o.pub_state FROM obs_records o;

-- ------------------------------------------------------------------ search index
-- search_documents.doc_type (061) gains the observatory dataset ids. The existing list is read from the constraint
-- itself, so a type added by a later migration of the search module is kept.
DO $$
DECLARE def text; vals text[];
BEGIN
  SELECT pg_get_constraintdef(c.oid) INTO def FROM pg_constraint c WHERE c.conrelid = 'search_documents'::regclass AND c.contype = 'c' AND pg_get_constraintdef(c.oid) LIKE '%doc_type%';
  IF def IS NOT NULL AND position('''enforcement''' IN def) = 0 THEN
    SELECT array_agg(DISTINCT m[1]) INTO vals FROM regexp_matches(def, '''([a-z_]+)''', 'g') AS m;
    EXECUTE (SELECT 'ALTER TABLE search_documents DROP CONSTRAINT ' || quote_ident(c.conname) FROM pg_constraint c
      WHERE c.conrelid = 'search_documents'::regclass AND c.contype = 'c' AND pg_get_constraintdef(c.oid) LIKE '%doc_type%' LIMIT 1);
    EXECUTE format('ALTER TABLE search_documents ADD CONSTRAINT search_documents_doc_type_check CHECK (doc_type = ANY (%L::text[]))', array_append(vals, 'enforcement'));
  END IF;
END $$;

-- The public observatory rows in the shape of search_source (061): published records of datasets that are not planned.
CREATE OR REPLACE VIEW obs_search_source AS
  SELECT o.dataset AS doc_type, o.id AS doc_id, o.dataset, o.title, NULL::text AS title_original, NULL::text AS title_en,
    '{}'::text[] AS aliases, aip_search_mention_names(o.record_type, o.id) AS related, ARRAY[o.id] AS ids,
    concat_ws(' ', o.summary, o.search_text) AS body, o.summary, o.country, array_remove(ARRAY[o.country], NULL) || coalesce(o.other_countries, '{}') AS countries,
    o.date_key AS date, coalesce(d.page_url, '/') || 'record/?id=' || o.id AS url_path, o.card AS attrs
  FROM obs_records o JOIN ds_datasets d ON d.id = o.dataset
  WHERE o.state = 'published' AND d.status <> 'planned';

-- The computed index columns, exactly as search_rows (061) computes them.
CREATE OR REPLACE VIEW obs_search_rows AS
  SELECT s.doc_type, s.doc_id, s.dataset, s.title, s.title_original, s.title_en, s.aliases, s.related, s.ids, left(s.body, 20000) AS body, left(s.summary, 1000) AS summary,
    s.country, s.countries, s.date, s.url_path, s.attrs, n.names AS names_list, array_to_string(n.names, ' | ') AS names_fold,
    to_tsvector('simple', aip_search_words(concat_ws(' ', s.title, s.title_original, s.title_en, array_to_string(s.aliases, ' '), array_to_string(s.ids, ' ')))) AS name_tsv,
    setweight(to_tsvector('simple', aip_search_words(concat_ws(' ', s.title, s.title_original, s.title_en, array_to_string(s.ids, ' ')))), 'A') ||
    setweight(to_tsvector('simple', aip_search_words(concat_ws(' ', array_to_string(s.aliases, ' '), array_to_string(s.related, ' ')))), 'B') ||
    setweight(to_tsvector('simple', aip_search_words(left(s.body, 20000))), 'C') AS tsv,
    md5(to_jsonb(s)::text) AS content_hash
  FROM obs_search_source s
  CROSS JOIN LATERAL (SELECT coalesce(array_agg(DISTINCT f), '{}') AS names FROM (
    SELECT btrim(aip_search_fold(x)) AS f FROM unnest(ARRAY[s.title, s.title_original, s.title_en] || s.aliases || s.ids) x WHERE nullif(btrim(x), '') IS NOT NULL) y WHERE f <> '') n;

CREATE OR REPLACE FUNCTION aip_obs_search_refresh(p_id text) RETURNS void LANGUAGE plpgsql AS $f$
BEGIN
  IF p_id IS NULL THEN RETURN; END IF;
  DELETE FROM search_documents WHERE doc_id = p_id AND doc_type IN (SELECT id FROM ds_datasets WHERE kind = 'observatory');
  INSERT INTO search_documents (doc_type, doc_id, dataset, title, title_original, title_en, aliases, related, ids, body, summary, country, countries, date, url_path, attrs,
      names_list, names_fold, name_tsv, tsv, content_hash)
    SELECT doc_type, doc_id, dataset, title, title_original, title_en, aliases, related, ids, body, summary, country, countries, date, url_path, attrs,
      names_list, names_fold, name_tsv, tsv, content_hash
    FROM obs_search_rows WHERE doc_id = p_id;
END $f$;
CREATE OR REPLACE FUNCTION aip_obs_search_trigger() RETURNS trigger LANGUAGE plpgsql AS $f$
BEGIN
  IF TG_OP = 'DELETE' THEN PERFORM aip_obs_search_refresh(OLD.id); RETURN OLD; END IF;
  -- Only a published row, or a row that was published, can change the index.
  IF NEW.state = 'published' OR (TG_OP = 'UPDATE' AND OLD.state = 'published') THEN PERFORM aip_obs_search_refresh(NEW.id); END IF;
  RETURN NEW;
END $f$;
DROP TRIGGER IF EXISTS obs_records_search ON obs_records;
CREATE TRIGGER obs_records_search AFTER INSERT OR UPDATE OR DELETE ON obs_records FOR EACH ROW EXECUTE FUNCTION aip_obs_search_trigger();
