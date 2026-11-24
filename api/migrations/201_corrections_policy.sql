-- The corrections policy approved by the owner on 24 November 2026 (approval pack A4.1, "All recommended";
-- docs/CORRECTIONS-POLICY-DRAFT.md, every *Proposed* choice; docs/CORRECTIONS.md §10). What migration 185 did not
-- already enforce:
--
--   1. Answer time. corr_requests.answer_due_on: 10 working days (Monday–Friday) after receipt; 3 working days for an
--      organisation's response about an Incident Map case or an enforcement record. Set on insert by a trigger (so a
--      request recorded by a person gets it too); open requests received before this migration are back-filled from
--      their date of receipt. Shown in the admin and in the review task's reasons. No public statement of the times.
--   2. High-impact corrections need a second person. corr_entries.high_impact (a person marks an entry that changes a
--      legal status, an incident's status group or evidence grade, or a finding about a named organisation; the
--      admin proposes it for Incident Map and enforcement records): such an entry is published only by someone other
--      than the person who wrote it (constraint corr_entry_high_impact_second_person).
--   3. One appeal (second review) within 30 days of the decision, decided by another person:
--      corr_requests.appeal_requested_at / appeal_note / appeal_original_decider / appeal_decided_at.
--   4. An organisation's response is published only after its identity is checked: corr_responses.identity_check
--      (internal note: how a person checked that it comes from the organisation; constraint
--      corr_response_published_after_identity_check, NOT VALID for rows published before this migration).
-- Already enforced by 185 and unchanged: scope (records of public datasets and News articles; never Bias Registry
-- reports or Lab results), kinds (correction, clarification, update; withdrawal recorded with its reason; typo fixes
-- are not listed), a person decides every request with a reason, a dated public history that never names a requester,
-- responses only with consent, contact details erased 90 days after a decision (36 months if never decided).
-- Additive; no published row changes.

CREATE OR REPLACE FUNCTION aip_add_working_days(d date, n integer) RETURNS date LANGUAGE sql IMMUTABLE AS $$
  SELECT max(x)::date FROM (
    SELECT x FROM generate_series((d + 1)::timestamp, (d + n * 2 + 14)::timestamp, interval '1 day') AS g(x)
    WHERE extract(isodow FROM x) < 6 ORDER BY x LIMIT n) y
$$;

ALTER TABLE corr_requests ADD COLUMN IF NOT EXISTS answer_due_on date;
ALTER TABLE corr_requests ADD COLUMN IF NOT EXISTS appeal_requested_at timestamptz;
ALTER TABLE corr_requests ADD COLUMN IF NOT EXISTS appeal_note text CHECK (appeal_note IS NULL OR char_length(btrim(appeal_note)) BETWEEN 5 AND 2000);
ALTER TABLE corr_requests ADD COLUMN IF NOT EXISTS appeal_original_decider text;
ALTER TABLE corr_requests ADD COLUMN IF NOT EXISTS appeal_decided_at timestamptz;

CREATE OR REPLACE FUNCTION corr_answer_days(p_kind text, p_dataset text) RETURNS integer LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p_kind = 'organisation_response' AND p_dataset IN ('incident-map','enforcement') THEN 3 ELSE 10 END
$$;
CREATE OR REPLACE FUNCTION corr_set_answer_due() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.answer_due_on IS NULL THEN
    NEW.answer_due_on := aip_add_working_days(coalesce(NEW.created_at, now())::date, corr_answer_days(NEW.kind, NEW.dataset));
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS corr_requests_answer_due ON corr_requests;
CREATE TRIGGER corr_requests_answer_due BEFORE INSERT ON corr_requests FOR EACH ROW EXECUTE FUNCTION corr_set_answer_due();
UPDATE corr_requests SET answer_due_on = aip_add_working_days(created_at::date, corr_answer_days(kind, dataset))
  WHERE answer_due_on IS NULL AND status IN ('received','in_review','needs_information');

ALTER TABLE corr_entries ADD COLUMN IF NOT EXISTS high_impact boolean NOT NULL DEFAULT false;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'corr_entry_high_impact_second_person') THEN
    ALTER TABLE corr_entries ADD CONSTRAINT corr_entry_high_impact_second_person
      CHECK (NOT high_impact OR state = 'draft' OR published_by IS DISTINCT FROM created_by);
  END IF;
END $$;

ALTER TABLE corr_responses ADD COLUMN IF NOT EXISTS identity_check text CHECK (identity_check IS NULL OR char_length(btrim(identity_check)) BETWEEN 5 AND 1000);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'corr_response_published_after_identity_check') THEN
    ALTER TABLE corr_responses ADD CONSTRAINT corr_response_published_after_identity_check
      CHECK (state <> 'published' OR identity_check IS NOT NULL) NOT VALID;   -- rows published before 201 are not checked; a withdrawal is always possible
  END IF;
END $$;
-- The final-row trigger of 185 compares whole rows; identity_check is part of the published row like every other column.
