-- M1.9: record-level verification dimensions (brief §7; data-architecture.md §6; docs/VERIFICATION-DIMENSIONS.md).
--
-- One row per published record, per dimension: source accessibility, source authority, retrieval, claim-to-source
-- support, completeness, classification confidence, human review and current-status verification. The dimensions are
-- kept apart and never combined into one score. Every value is DERIVED by a fixed rule from what the datasets already
-- record (their own verification outcome, provenance and workflow labels, kept verbatim in `native`) and from the claims
-- of ev_claims (M1.8); no existing column or label is changed. The rows are recomputed by the idempotent job
-- "verification-sync" (src/modules/evidence/verification.ts): an unchanged value keeps its row, a changed value
-- supersedes the old row (kept, current = false), a record that is no longer published loses its current rows.
-- Admin only: no public route reads this table (the public wording is M1.10). Rollback: delete the rows.
CREATE TABLE IF NOT EXISTS ev_verification (
  id             bigserial PRIMARY KEY,
  subject_type   text NOT NULL CHECK (subject_type IN ('intel_records','intel_institutions','im_cases','algo_systems')),
  subject_id     text NOT NULL,
  dimension      text NOT NULL CHECK (dimension IN ('source_accessibility','source_authority','retrieval','claim_support','completeness',
                                                    'classification_confidence','human_review','current_status')),
  value          text NOT NULL,
  basis          text NOT NULL,                     -- the rule that gave the value, in words
  detail         jsonb NOT NULL DEFAULT '{}',       -- e.g. the missing fields, the claim counts the value was derived from
  native         jsonb NOT NULL DEFAULT '{}',       -- the dataset's own labels this value was derived from, verbatim
  method         text NOT NULL DEFAULT 'program' CHECK (method IN ('program','ai_assisted','human')),
  assessed_by    text NOT NULL,
  assessed_at    timestamptz NOT NULL DEFAULT now(),
  value_hash     text NOT NULL,                     -- md5 of value + detail + native: an unchanged derivation keeps its row
  current        boolean NOT NULL DEFAULT true,
  superseded_at  timestamptz,
  CONSTRAINT ev_verification_value_ok CHECK (
       value = 'not_recorded'
    OR (dimension = 'source_accessibility' AND value IN ('retrieved','blocked','broken','error','not_attempted','not_collected_paid'))
    OR (dimension = 'source_authority' AND value IN ('tier1_official_primary','tier2_igo','tier3_reputable_secondary','tier4_other'))
    OR (dimension = 'retrieval' AND value IN ('retrieved_and_read','retrieved_not_readable','retrieved_not_assessed','not_retrieved'))
    OR (dimension = 'claim_support' AND value IN ('supported','partly_supported','not_stated','contradicted','not_assessed'))
    OR (dimension = 'completeness' AND value IN ('complete','missing_required','missing_optional'))
    OR (dimension = 'classification_confidence' AND value IN ('stated_by_source','extracted','keyword_rule','ai_suggested','human_confirmed','not_coded'))
    OR (dimension = 'human_review' AND value IN ('individually_reviewed','bulk_published_no_individual_review','not_reviewed','rejected'))
    OR (dimension = 'current_status' AND (value IN ('possibly_outdated','superseded','not_confirmed','not_checked')
         OR value ~ '^(confirmed_current_at|stated_as_of):[0-9]{4}(-[0-9]{2}(-[0-9]{2})?)?$')))
);
CREATE UNIQUE INDEX IF NOT EXISTS ev_verification_current_idx ON ev_verification (subject_type, subject_id, dimension) WHERE current;
CREATE INDEX IF NOT EXISTS ev_verification_value_idx ON ev_verification (subject_type, dimension, value) WHERE current;
