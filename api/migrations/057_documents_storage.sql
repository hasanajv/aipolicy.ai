-- M4.3/M4.4: connectors write documents; raw document storage, text extraction, language detection, change detection
-- (brief §6; automation-architecture.md §3, §5, §7; docs/ENTITIES-AND-EVIDENCE.md "Raw storage").
--
--   * doc_documents gains collection method 'connector' (documents fetched by the connector framework, M4.3) and the
--     state of its latest content (checksum, last retrieval, last change, number of content versions).
--   * doc_versions gains what a connector records with each retrieval: the address asked for, the storage decision
--     (raw bytes kept, or metadata and checksum only when the source's licence/terms do not permit keeping a copy or
--     are unknown), the content version number (a new number only when the checksum changes), ETag/Last-Modified,
--     extraction status, language method and confidence, the collection attempt.
--   * doc_raw_files: one row per stored raw file (content-addressed: the same bytes are stored once, whatever document
--     or source they came from), for the storage report and for checking files against their checksums.
--   * src_sources.raw_storage: a person's decision about keeping copies of a source's documents ('auto' = decided by the
--     licence and terms fields; 'permitted' = the terms allow it, recorded in terms_note; 'metadata_only' = never keep).
-- Retention: no time limit (owner decision, DECISIONS.md, 18 Nov 2026, item 4); nothing here deletes raw files.
-- Idempotent; applied migrations are not edited.

ALTER TABLE doc_documents DROP CONSTRAINT IF EXISTS doc_documents_collection_method_check;
ALTER TABLE doc_documents ADD CONSTRAINT doc_documents_collection_method_check
  CHECK (collection_method IN ('register_dataset','snapshot_citation','verification_check','crawler','manual','connector'));
ALTER TABLE doc_documents ADD COLUMN IF NOT EXISTS current_checksum  text;          -- sha256 of the latest content version
ALTER TABLE doc_documents ADD COLUMN IF NOT EXISTS last_retrieved_at timestamptz;   -- latest connector retrieval (changed or not)
ALTER TABLE doc_documents ADD COLUMN IF NOT EXISTS last_changed_at   timestamptz;   -- latest retrieval that found new content
ALTER TABLE doc_documents ADD COLUMN IF NOT EXISTS content_versions  integer NOT NULL DEFAULT 0;

ALTER TABLE doc_versions ADD COLUMN IF NOT EXISTS version_no         integer;       -- content version (1, 2, …) per document; NULL for rows copied by the evidence sync
ALTER TABLE doc_versions ADD COLUMN IF NOT EXISTS request_url        text;
ALTER TABLE doc_versions ADD COLUMN IF NOT EXISTS storage_policy     text;
ALTER TABLE doc_versions ADD COLUMN IF NOT EXISTS storage_basis      text;          -- why: licence:CC-BY-4.0, raw_storage:permitted, licence unknown, …
ALTER TABLE doc_versions ADD COLUMN IF NOT EXISTS etag               text;
ALTER TABLE doc_versions ADD COLUMN IF NOT EXISTS last_modified      text;
ALTER TABLE doc_versions ADD COLUMN IF NOT EXISTS extraction_status  text;          -- ok, empty, needs_ocr, unsupported, failed, not_stored
ALTER TABLE doc_versions ADD COLUMN IF NOT EXISTS language_method    text;          -- franc-min 6.2, html lang, …
ALTER TABLE doc_versions ADD COLUMN IF NOT EXISTS language_confidence real;
ALTER TABLE doc_versions ADD COLUMN IF NOT EXISTS rows_extracted     integer;       -- tabular documents: rows read
ALTER TABLE doc_versions ADD COLUMN IF NOT EXISTS connector          text;          -- the connector (src_sources.connector) that fetched it
ALTER TABLE doc_versions ADD COLUMN IF NOT EXISTS attempt_id         bigint REFERENCES src_attempts(id) ON DELETE SET NULL;
DO $$ BEGIN
  ALTER TABLE doc_versions ADD CONSTRAINT doc_versions_storage_policy_check CHECK (storage_policy IS NULL OR storage_policy IN ('raw_stored','metadata_only'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE UNIQUE INDEX IF NOT EXISTS doc_versions_content_no_idx ON doc_versions (document_id, version_no) WHERE version_no IS NOT NULL;

CREATE TABLE IF NOT EXISTS doc_raw_files (
  sha256          text PRIMARY KEY CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  storage_path    text NOT NULL,                       -- raw/<2 hex>/<sha256> under HUB_STORAGE_DIR
  bytes           bigint NOT NULL CHECK (bytes >= 0),
  mime            text,
  first_stored_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at    timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE src_sources ADD COLUMN IF NOT EXISTS raw_storage text NOT NULL DEFAULT 'auto';
DO $$ BEGIN
  ALTER TABLE src_sources ADD CONSTRAINT src_sources_raw_storage_check CHECK (raw_storage IN ('auto','permitted','metadata_only'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- The connector job type (M4.3) is registered in code (modules/jobs/registry.ts); nothing to insert here.
