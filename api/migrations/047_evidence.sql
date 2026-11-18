-- M1.8: documents, passages and claims (brief §6, §7; data-architecture.md §4–§6; docs/ENTITIES-AND-EVIDENCE.md).
--
--   doc_documents  one row per cited or retrieved resource (URL without its #fragment), with its source in the
--                  registry, licence and how it came to us;
--   doc_versions   each observed retrieval of a document: when, HTTP status and headers, checksum, size, type, where the
--                  extracted text is stored, and who retrieved it — copied from the row that recorded the retrieval;
--   doc_passages   text excerpts of a document (quotations) with their location (page, section, character range);
--   ev_claims      one statement about one field of one dataset record, with the document, passage, quotation,
--                  location, the extraction method and the verification dimensions, each copied from what the existing
--                  tables record (nothing is upgraded: an empty quote stays empty; a bulk publication is not a review).
--
-- The existing evidence tables (intel_evidence, im_sources, intel_source_checks, algo_systems' provenance columns,
-- intel_documents) are not changed and stay authoritative, as does the public API that reads them. These tables are
-- filled by the idempotent sync step (src/modules/evidence/sync.ts, worker job "evidence-sync", CLI
-- `npm run evidence:sync`) with reconciliation counts; a mismatch rolls the run back.

-- The matching key of a URL: no #fragment, scheme and host in lower case, no trailing slash. Plain SQL (PostgreSQL and
-- PGlite alike). A text that is not an absolute URL is only trimmed and lower-cased.
CREATE OR REPLACE FUNCTION aip_url_key(u text) RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $k$
  SELECT CASE WHEN u IS NULL OR btrim(u) = '' THEN NULL
    WHEN split_part(btrim(u), '#', 1) ~* '^[a-z][a-z0-9+.-]*://[^/?#]+'
      THEN rtrim(lower(substring(split_part(btrim(u), '#', 1) from '^[A-Za-z][A-Za-z0-9+.-]*://[^/?#]+'))
             || coalesce(substring(split_part(btrim(u), '#', 1) from '^[A-Za-z][A-Za-z0-9+.-]*://[^/?#]+(.*)$'), ''), '/')
    ELSE lower(split_part(btrim(u), '#', 1)) END
$k$;

CREATE TABLE IF NOT EXISTS doc_documents (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  url               text NOT NULL,                      -- as first cited, without the #fragment
  url_key           text NOT NULL UNIQUE,               -- normalised for matching: lower-case scheme and host, no fragment, no trailing slash
  title             text,
  publisher         text,
  language          text,
  licence           text,                               -- only when a source states it (Register: algo_sources.licence)
  source_id         text REFERENCES src_sources(id) ON DELETE SET NULL,   -- the registry source it belongs to, when known
  collection_method text NOT NULL CHECK (collection_method IN ('register_dataset','snapshot_citation','verification_check','crawler','manual')),
  storage_class     text NOT NULL DEFAULT 'public_source' CHECK (storage_class IN ('public_source','restricted')),
  retrieval_state   text NOT NULL DEFAULT 'cited_not_retrieved' CHECK (retrieval_state IN ('retrieved','retrieval_failed','cited_not_retrieved')),
  legacy            jsonb NOT NULL DEFAULT '{}',        -- {intel_documents: id} where the crawler already holds it
  first_seen_at     timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  synced_at         timestamptz
);
CREATE INDEX IF NOT EXISTS doc_documents_source_idx ON doc_documents (source_id);

CREATE TABLE IF NOT EXISTS doc_versions (
  id                bigserial PRIMARY KEY,
  document_id       uuid NOT NULL REFERENCES doc_documents(id) ON DELETE CASCADE,
  retrieved_at      timestamptz,                        -- when the recording row says it was retrieved
  retrieved_by      text NOT NULL,                      -- verify-engine 1.0, incident snapshot builder, register snapshot, crawler, …
  http_status       integer,
  access            text,                               -- the recorder's own label, verbatim (ok, blocked_robots, challenge, not_found, …)
  content_retrieved boolean,
  final_url         text,
  http_headers      jsonb NOT NULL DEFAULT '{}',        -- what was kept: etag, last_modified, content_type
  mime              text,
  bytes             bigint,
  checksum_sha256   text,                               -- sha256 of the retrieved body, when recorded
  storage_path      text,                               -- raw bytes under the storage root, when kept
  text_path         text,                               -- extracted text under the storage root, when kept (evidence/<sha256>.txt)
  text_chars        integer,
  extraction_method text,
  language          text,
  page_title        text,
  source_updated    text,                               -- the source's own "last updated" statement (Register)
  origin_table      text NOT NULL,                      -- intel_source_checks, im_sources, algo_systems, intel_documents, intel_document_versions
  origin_id         text NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (origin_table, origin_id)
);
CREATE INDEX IF NOT EXISTS doc_versions_doc_idx ON doc_versions (document_id, retrieved_at DESC);
CREATE INDEX IF NOT EXISTS doc_versions_checksum_idx ON doc_versions (checksum_sha256) WHERE checksum_sha256 IS NOT NULL;

CREATE TABLE IF NOT EXISTS doc_passages (
  id            bigserial PRIMARY KEY,
  document_id   uuid NOT NULL REFERENCES doc_documents(id) ON DELETE CASCADE,
  version_id    bigint REFERENCES doc_versions(id) ON DELETE SET NULL,
  page          integer,
  section       text,
  char_start    integer CHECK (char_start IS NULL OR char_start >= 0),
  char_end      integer CHECK (char_end IS NULL OR char_end >= char_start),
  text          text NOT NULL CHECK (btrim(text) <> ''),
  language      text,
  located_by    text,                                   -- how char_start/char_end were found: program:exact, program:whitespace, not_found_in_text, no_text
  origin_table  text NOT NULL,
  origin_id     text NOT NULL,
  origin_part   text NOT NULL DEFAULT '',
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (origin_table, origin_id, origin_part)
);
CREATE INDEX IF NOT EXISTS doc_passages_doc_idx ON doc_passages (document_id);

-- Claims. The verification dimensions are those of data-architecture.md §6.1 that apply to a single claim; each value is
-- derived from a recorded fact by a fixed rule (src/modules/evidence/vocab.ts) and the rule is named in
-- verification_basis. NULL means "not recorded" (never a guess). Record-level dimensions (completeness, current status)
-- come with M1.9.
CREATE TABLE IF NOT EXISTS ev_claims (
  id                    bigserial PRIMARY KEY,
  subject_type          text NOT NULL,                  -- intel_records, intel_institutions, intel_proposals, im_cases, algo_systems
  subject_id            text NOT NULL,
  field                 text NOT NULL,                  -- the field the claim is about, or 'record' (the record as a whole)
  claim_text            text,                           -- the statement, as recorded (NULL when the source row has none)
  value                 jsonb,                          -- the value the claim supports, when recorded
  document_id           uuid REFERENCES doc_documents(id) ON DELETE SET NULL,
  version_id            bigint REFERENCES doc_versions(id) ON DELETE SET NULL,
  passage_id            bigint REFERENCES doc_passages(id) ON DELETE SET NULL,
  url                   text,                           -- as cited, even when no document was retrieved
  quote                 text CHECK (quote IS NULL OR btrim(quote) <> ''),   -- exact quotation, original language; empty stays NULL
  page                  integer,
  section               text,
  location              text,                           -- other location as the source gives it (e.g. #record=… of a dataset file)
  method                text NOT NULL CHECK (method IN ('source_field','keyword_rule','ai','human','imported_snapshot')),
  method_note           text,                           -- e.g. verify-engine 1.0 with gpt-5-mini-2025-08-07; the snapshot name
  ai_operation_id       bigint,                         -- ai_operations (M4.7) when method = ai
  -- verification dimensions (data-architecture.md §6.1)
  source_accessibility  text CHECK (source_accessibility IN ('retrieved','blocked','broken','error','not_attempted','not_collected_paid')),
  source_authority      text CHECK (source_authority IN ('tier1_official_primary','tier2_igo','tier3_reputable_secondary','tier4_other')),
  retrieval             text CHECK (retrieval IN ('retrieved_and_read','retrieved_not_readable','retrieved_not_assessed','not_retrieved')),
  claim_support         text CHECK (claim_support IN ('supported','partly_supported','not_stated','contradicted','not_assessed')),
  claim_support_method  text CHECK (claim_support_method IN ('program','ai_assisted','human')),
  quote_found           boolean,                        -- the quotation appears in the retrieved text (program check); NULL = not checked
  quote_found_basis     text,                           -- legacy column it was copied from, or program:evidence_text
  value_in_text         boolean,                        -- the claimed value (title, name or date) was identified in the retrieved text by the
                                                        -- verification engine's deterministic check (intel_source_checks.claims[].text_match); NULL = not checked
  classification_confidence text CHECK (classification_confidence IN ('stated_by_source','extracted','keyword_rule','ai_suggested','human_confirmed','not_coded')),
  human_review          text CHECK (human_review IN ('individually_reviewed','bulk_published_no_individual_review','not_reviewed','rejected')),
  verification_basis    jsonb NOT NULL DEFAULT '{}',    -- {dimension: rule and source field}
  native                jsonb NOT NULL DEFAULT '{}',    -- the existing labels, verbatim (grade, human_verified, verified_by, verdict, text_match, …)
  recorded_at           timestamptz,                    -- when the source row was written (not a retrieval time)
  origin_table          text NOT NULL,
  origin_id             text NOT NULL,
  origin_part           text NOT NULL DEFAULT '',
  origin_hash           text NOT NULL,                  -- md5 of the source row's content; a change supersedes the claim
  superseded_at         timestamptz,
  superseded_by         bigint REFERENCES ev_claims(id),
  legacy_missing_at     timestamptz,                    -- the source row disappeared (the claim is kept)
  created_by            text NOT NULL,
  created_at            timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ev_claims_subject_idx ON ev_claims (subject_type, subject_id, field);
CREATE INDEX IF NOT EXISTS ev_claims_document_idx ON ev_claims (document_id);
CREATE UNIQUE INDEX IF NOT EXISTS ev_claims_origin_current_idx ON ev_claims (origin_table, origin_id, origin_part) WHERE superseded_at IS NULL;
