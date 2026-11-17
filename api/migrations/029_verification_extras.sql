-- Intelligence Hub verification: one more guard on source checks.
--
-- Migration 028 requires "http_status BETWEEN 200 AND 299" for a check that supports or contradicts anything. In SQL a
-- CHECK passes when its condition is NULL, so a row with no HTTP status at all (no response received) slipped through.
-- A check with no response cannot support anything: state it explicitly.
ALTER TABLE intel_source_checks DROP CONSTRAINT IF EXISTS source_check_needs_status;
ALTER TABLE intel_source_checks ADD CONSTRAINT source_check_needs_status
  CHECK (outcome NOT IN ('supports','partly_supports','contradicts','does_not_support') OR (http_status IS NOT NULL AND content_retrieved IS TRUE AND sha256 IS NOT NULL));
-- Listing a subject's checks newest first, per subject type.
CREATE INDEX IF NOT EXISTS intel_source_checks_institution_idx ON intel_source_checks (institution_id, checked_at DESC);
CREATE INDEX IF NOT EXISTS intel_record_verifications_institution_idx ON intel_record_verifications (institution_id, created_at DESC);
