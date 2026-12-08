-- Where to turn and the Commitments Tracker: publication by the recorded decision of the independent judges (owner decision
-- 17 of 8 Dec 2026, docs/prompts/OWNER-DECISIONS-2026-12-08.md: "no human review queue"; every held or candidate record gets
-- a final publish/reject decision from independent judges). Found while applying the judges' decisions
-- (scripts/adjudication-apply-commitments-wtt-2026-12-08.mts): the publication rules of migrations 377 and 378 let a record
-- published by an owner decision through only when the batch's first independent check passed, so a record that check had
-- held ("uncertain") could never be published without a person, although two independent judges re-opened its sources
-- and decided to publish it.
--
-- Now an owner-decision publication also passes when its recorded decision (obs_records.approval_decision) names owner
-- decision 17, i.e. the judges' final decision. Nothing else changes: the completeness rules (wtt_route_complete,
-- ctr_promise_complete) still refuse an incomplete record, the first check's result stays in check_status, and the public
-- label stays "not yet reviewed by a person" (approval basis owner_decision).
--
-- Rollback: migrations/down/394_wtt_ctr_judges_decision.down.sql restores the functions of 377 and 378 (it does not
-- unpublish anything; a record published this way stays published, nothing is deleted).
CREATE OR REPLACE FUNCTION wtt_publish_rules() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r wtt_routes%ROWTYPE;
BEGIN
  IF NEW.state <> 'published' OR (TG_OP = 'UPDATE' AND OLD.state = 'published' AND NEW.approval_basis IS NOT DISTINCT FROM OLD.approval_basis) THEN RETURN NEW; END IF;
  SELECT * INTO r FROM wtt_routes WHERE id = NEW.id;
  IF NOT FOUND OR coalesce(btrim(r.authority_name), '') = '' OR r.authority_type IS NULL
     OR (coalesce(btrim(r.complaint_page_url), '') = '' AND coalesce(btrim(r.channel), '') IN ('', 'not stated'))
     OR coalesce(btrim(r.legal_basis_law), '') IN ('', 'not stated') OR coalesce(btrim(r.legal_basis_quote), '') IN ('', 'not stated') THEN
    RAISE EXCEPTION 'A published route names its authority and its kind, a way to complain (the complaint page or the channel) and the legal basis with its quoted words. (wtt_route_complete)'
      USING ERRCODE = '23514', CONSTRAINT = 'wtt_route_complete';
  END IF;
  IF NEW.approval_basis = 'owner_decision' AND r.check_status IS DISTINCT FROM 'passed' AND coalesce(NEW.approval_decision, '') NOT ILIKE '%owner decision 17%' THEN
    RAISE EXCEPTION 'Under decision P a route is published only after the independent check passed; an uncertain or failed route is held for the owner. (wtt_owner_decision_needs_passed_check)'
      USING ERRCODE = '23514', CONSTRAINT = 'wtt_owner_decision_needs_passed_check';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION ctr_publish_rules() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r ctr_promises%ROWTYPE;
BEGIN
  IF NEW.state <> 'published' OR (TG_OP = 'UPDATE' AND OLD.state = 'published' AND NEW.approval_basis IS NOT DISTINCT FROM OLD.approval_basis) THEN RETURN NEW; END IF;
  SELECT * INTO r FROM ctr_promises WHERE id = NEW.id;
  IF NOT FOUND OR coalesce(btrim(r.organisation_name), '') = '' OR r.organisation_type IS NULL OR coalesce(btrim(r.instrument_name), '') = ''
     OR coalesce(btrim(r.instrument_url), '') = '' OR coalesce(btrim(r.promise_quote), '') = '' OR r.topic IS NULL THEN
    RAISE EXCEPTION 'A published promise names who made it and its kind, the instrument with its official link, the promise in its own words and its topic. (ctr_promise_complete)'
      USING ERRCODE = '23514', CONSTRAINT = 'ctr_promise_complete';
  END IF;
  IF NEW.approval_basis = 'owner_decision' AND r.check_status IS DISTINCT FROM 'passed' AND coalesce(NEW.approval_decision, '') NOT ILIKE '%owner decision 17%' THEN
    RAISE EXCEPTION 'Under decision P a promise is published only after the independent check passed; an uncertain or failed promise is held for the owner. (ctr_owner_decision_needs_passed_check)'
      USING ERRCODE = '23514', CONSTRAINT = 'ctr_owner_decision_needs_passed_check';
  END IF;
  RETURN NEW;
END $$;
