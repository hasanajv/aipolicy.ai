-- M1.11: record versions and publication states (data-architecture.md §7, §8.1; docs/RECORD-VERSIONS.md).
--
--   rec_versions  one row per stored state of a record of the four public datasets (Law & Standards records and
--                 institutions, Incident Map cases, Algorithm Register entries): the full JSON snapshot of the row (volatile
--                 columns such as search vectors and updated_at left out), the field diff against the previous version,
--                 who changed it and why, when, and the shared publication state at that version.
--   pub_events    each change of publication state between two versions (feeds the dataset change logs later).
--
-- Versions are written by src/modules/publishing/versions.ts, called from each dataset's existing write functions
-- after they have written (the functions themselves are unchanged), and by the idempotent job "versions-sync", which
-- writes version 1 of every record (the backfill) and records any change made by a path without a hook as
-- "unattributed". The existing history tables (intel_record_versions, im_history, algo_changes) stay as they are.
--
-- The publication-state vocabulary is shared; each dataset's own state column is unchanged and only MAPPED (function
-- aip_pub_state, view pub_states).
CREATE TABLE IF NOT EXISTS rec_versions (
  id            bigserial PRIMARY KEY,
  subject_type  text NOT NULL CHECK (subject_type IN ('intel_records','intel_institutions','im_cases','algo_systems')),
  subject_id    text NOT NULL,
  version       integer NOT NULL CHECK (version >= 1),
  snapshot      jsonb,                                -- the record as stored; NULL when the record was deleted
  changes       jsonb NOT NULL DEFAULT '{}',          -- {field: {"from": …, "to": …}} against the previous version ('{}' for version 1)
  content_hash  text NOT NULL,                        -- md5 of the snapshot (or 'deleted')
  pub_state     text CHECK (pub_state IN ('draft','in_review','published','unpublished','withdrawn','archived')),   -- NULL when deleted
  native_state  text,                                 -- the dataset's own state label at that version, verbatim
  changed_by    text NOT NULL,
  reason        text,
  origin        text NOT NULL,                        -- the write function that recorded it, 'backfill' or 'sweep'
  at            timestamptz NOT NULL DEFAULT now(),
  UNIQUE (subject_type, subject_id, version)
);
CREATE INDEX IF NOT EXISTS rec_versions_at_idx ON rec_versions (at DESC);

CREATE TABLE IF NOT EXISTS pub_events (
  id            bigserial PRIMARY KEY,
  subject_type  text NOT NULL,
  subject_id    text NOT NULL,
  version       integer NOT NULL,
  from_state    text,
  to_state      text,
  changed_by    text NOT NULL,
  reason        text,
  at            timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pub_events_subject_idx ON pub_events (subject_type, subject_id, version);

-- The shared publication state of a record from its own columns (a snapshot or a row as jsonb). Mapping only:
--   Law & Standards records and institutions (state): discovered/retrieved/processing/classified → draft;
--     awaiting_verification/verified → in_review; published → published; archived, rejected → archived;
--     deleted (deleted_at) → withdrawn when it had been published, else archived.
--   Incident Map cases (state): candidate → draft; in_review → in_review (also when held); published → published;
--     unpublished → unpublished; rejected → archived.
--   Register entries: hidden (hidden_at) → unpublished; withdrawn by its source (withdrawn_at) → archived (still
--     readable by its id as a historical entry); otherwise published.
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
  END
$f$;

-- The current publication state of every record, next to its own state label.
CREATE OR REPLACE VIEW pub_states AS
  SELECT 'intel_records'::text AS subject_type, r.id::text AS subject_id, r.state AS native_state,
    aip_pub_state('intel_records', jsonb_build_object('state', r.state, 'deleted_at', r.deleted_at, 'published_at', r.published_at)) AS pub_state FROM intel_records r
  UNION ALL SELECT 'intel_institutions', r.id::text, r.state,
    aip_pub_state('intel_institutions', jsonb_build_object('state', r.state, 'deleted_at', r.deleted_at, 'published_at', r.published_at)) FROM intel_institutions r
  UNION ALL SELECT 'im_cases', r.id, r.state || CASE WHEN r.hold_reason IS NOT NULL THEN ' (held)' ELSE '' END,
    aip_pub_state('im_cases', jsonb_build_object('state', r.state)) FROM im_cases r
  UNION ALL SELECT 'algo_systems', r.id, CASE WHEN r.hidden_at IS NOT NULL THEN 'hidden' WHEN r.withdrawn_at IS NOT NULL THEN 'withdrawn by its source' ELSE 'listed' END,
    aip_pub_state('algo_systems', jsonb_build_object('hidden_at', r.hidden_at, 'withdrawn_at', r.withdrawn_at)) FROM algo_systems r;
