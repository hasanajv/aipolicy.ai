-- M2.6: Law & Standards primary-source review by an editor (docs/LAW-REVIEW.md; brief §4 dataset 3, §7, §8).
--
-- The 366 records published in bulk from the November 2026 research snapshot (intel_records.verified_by =
-- 'Snapshot 2026-11 publication') were not reviewed one by one. This migration adds the editor's review workflow next to
-- the record, never inside it (the record row, its versions and the public API are unchanged by this migration):
--
--   law_reviews             one row per bulk-published record: the bulk publication it came from (kept even after a
--                           later edit changes verified_by), the review state (not_started → in_progress → reviewed),
--                           the per-record checklist of the brief's primary-source workflow, the editor's mapping to the
--                           brief's legal-status vocabulary where the native status is ambiguous (a review note; nothing
--                           public reads it: the public status mapping is M2.5), who reviewed it (internal) and when.
--   law_review_claims       the editor's decision on each claim (ev_claims) against the stored official text:
--                           supported / partly supported / not supported / cannot find. History kept (superseded_at).
--   law_review_quotes       exact quotations an editor selected in the stored text of a retrieval (doc_versions), with
--                           their character range; each also becomes a Law & Standards evidence row (intel_evidence).
--   law_review_corrections  field corrections proposed from the review: each is an intel_proposals row decided in Verify
--                           through the existing proposal flow (never a silent overwrite).
--
-- "Mark reviewed" (src/intel/review.ts) sets law_reviews.state = 'reviewed' and writes a record version; the public
-- record page then shows the already-approved editor wording for that record only (routes/intel.ts
-- published_from_snapshot), and the M1.9 human-review dimension becomes "individually reviewed" with the date.
--
-- Idempotent; the seed below adds the bulk-published records that have no review row yet.

-- The worklist order (brief: binding law in force first, then adopted-not-in-force, drafts, strategies; everything
-- else after). Computed from the record's current values, never stored, so a later status change re-sorts it.
CREATE OR REPLACE FUNCTION aip_law_review_group(kind text, subtype text, status text, binding boolean) RETURNS smallint
  LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $f$
  SELECT (CASE
    WHEN kind IN ('legal','agreement') AND binding IS DISTINCT FROM false
         AND coalesce(subtype, '') NOT IN ('guidance','code_of_practice','standard','recommendation','declaration','standardisation')
         AND status IN ('in_force','partially_applicable','fully_applicable','amended') THEN 1
    WHEN kind IN ('legal','agreement') AND binding IS DISTINCT FROM false
         AND coalesce(subtype, '') NOT IN ('guidance','code_of_practice','standard','recommendation','declaration','standardisation')
         AND status IN ('adopted','published','open_for_signature') THEN 2
    WHEN (kind = 'legal' AND status IN ('announced','under_consultation','drafted','introduced','under_review'))
         OR (kind = 'agreement' AND status = 'negotiation') OR kind = 'consultation' THEN 3
    WHEN kind IN ('policy','research') THEN 4
    ELSE 5 END)::smallint
$f$;

CREATE TABLE IF NOT EXISTS law_reviews (
  record_id          uuid PRIMARY KEY REFERENCES intel_records(id) ON DELETE CASCADE,
  bulk_published_by  text NOT NULL,                     -- the bulk publication the record came from, verbatim
  bulk_published_at  timestamptz,
  state              text NOT NULL DEFAULT 'not_started' CHECK (state IN ('not_started','in_progress','reviewed')),
  -- {step: {value: done | not_applicable | problem, note, by, at}}; steps in src/intel/review.ts CHECKLIST
  checklist          jsonb NOT NULL DEFAULT '{}',
  -- The brief's legal-status vocabulary (brief §4, dataset 3), recorded by the editor where the native status is ambiguous.
  brief_status       text CHECK (brief_status IS NULL OR brief_status IN ('in_force','adopted_not_in_force','draft_proposal','repealed','superseded','expired','withdrawn','guidance','standard','strategy_policy')),
  brief_status_note  text,
  brief_status_by    text,
  brief_status_at    timestamptz,
  started_at         timestamptz,
  started_by         text,
  reviewed_at        timestamptz,                       -- public (the date); who reviewed it stays internal
  reviewed_by        text,
  review_note        text,
  reviewed_version   integer,                           -- intel_records.version written by "mark reviewed"
  reopened_at        timestamptz,
  reopened_by        text,
  reopen_reason      text,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT law_reviews_reviewed_has_date CHECK ((state = 'reviewed') = (reviewed_at IS NOT NULL AND reviewed_by IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS law_reviews_state_idx ON law_reviews (state);

CREATE TABLE IF NOT EXISTS law_review_claims (
  id            bigserial PRIMARY KEY,
  record_id     uuid NOT NULL REFERENCES intel_records(id) ON DELETE CASCADE,
  claim_id      bigint REFERENCES ev_claims(id) ON DELETE SET NULL,   -- the claim as shown when decided
  -- the claim's stable origin (ev_claims rows are superseded when their source row changes; the decision follows the origin)
  origin_table  text NOT NULL,
  origin_id     text NOT NULL,
  origin_part   text NOT NULL DEFAULT '',
  field         text NOT NULL,
  decision      text NOT NULL CHECK (decision IN ('supported','partly_supported','not_supported','cannot_find')),
  note          text,
  quote_id      bigint,                                -- law_review_quotes.id when the editor attached a quotation
  decided_by    text NOT NULL,
  decided_at    timestamptz NOT NULL DEFAULT now(),
  superseded_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS law_review_claims_current_idx ON law_review_claims (record_id, origin_table, origin_id, origin_part) WHERE superseded_at IS NULL;

CREATE TABLE IF NOT EXISTS law_review_quotes (
  id            bigserial PRIMARY KEY,
  record_id     uuid NOT NULL REFERENCES intel_records(id) ON DELETE CASCADE,
  document_id   uuid NOT NULL REFERENCES doc_documents(id),
  version_id    bigint NOT NULL REFERENCES doc_versions(id),
  char_start    integer NOT NULL CHECK (char_start >= 0),
  char_end      integer NOT NULL CHECK (char_end > char_start),
  text          text NOT NULL CHECK (btrim(text) <> ''),   -- exactly the stored text between char_start and char_end
  text_sha256   text,                                      -- checksum of the retrieval the text belongs to
  page          integer,
  section       text,
  field         text NOT NULL,                             -- the record field it supports, or 'record'
  evidence_id   bigint REFERENCES intel_evidence(id) ON DELETE SET NULL,
  added_by      text NOT NULL,
  added_at      timestamptz NOT NULL DEFAULT now(),
  withdrawn_at  timestamptz,
  withdrawn_by  text
);
CREATE INDEX IF NOT EXISTS law_review_quotes_record_idx ON law_review_quotes (record_id);

CREATE TABLE IF NOT EXISTS law_review_corrections (
  id            bigserial PRIMARY KEY,
  record_id     uuid NOT NULL REFERENCES intel_records(id) ON DELETE CASCADE,
  proposal_id   uuid NOT NULL REFERENCES intel_proposals(id) ON DELETE CASCADE,
  field         text NOT NULL,
  from_value    jsonb,
  to_value      jsonb,
  reason        text NOT NULL,
  quote_id      bigint REFERENCES law_review_quotes(id) ON DELETE SET NULL,
  created_by    text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS law_review_corrections_record_idx ON law_review_corrections (record_id);

-- The worklist: every bulk-published record still published, with its priority group and progress figures.
CREATE OR REPLACE VIEW law_review_worklist AS
  SELECT lr.record_id, lr.state, lr.bulk_published_by, lr.reviewed_at, lr.started_at, lr.updated_at AS review_updated_at,
    r.title, r.original_title, r.country, r.kind, r.subtype, r.status, r.binding, r.verification_outcome, r.last_verified_at,
    aip_law_review_group(r.kind, r.subtype, r.status, r.binding) AS priority_group
  FROM law_reviews lr JOIN intel_records r ON r.id = lr.record_id
  WHERE r.state = 'published' AND r.deleted_at IS NULL AND r.merged_into IS NULL;

-- Seed: every record bulk-published from a research snapshot (the M1.9 rule for bulk actors).
INSERT INTO law_reviews (record_id, bulk_published_by, bulk_published_at)
  SELECT r.id, r.verified_by, r.published_at FROM intel_records r
  WHERE r.deleted_at IS NULL AND (r.verified_by ILIKE 'snapshot%' AND r.verified_by ILIKE '%publication')
ON CONFLICT (record_id) DO NOTHING;
