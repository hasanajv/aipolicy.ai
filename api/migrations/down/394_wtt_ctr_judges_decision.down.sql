-- Reverses 394: restores the publication rules of migrations 377 and 378 (an owner-decision publication needs check_status passed).
-- Records already published by the judges' decision stay published (the rules run only when a record is published); nothing is deleted.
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
  IF NEW.approval_basis = 'owner_decision' AND r.check_status IS DISTINCT FROM 'passed' THEN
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
  IF NEW.approval_basis = 'owner_decision' AND r.check_status IS DISTINCT FROM 'passed' THEN
    RAISE EXCEPTION 'Under decision P a promise is published only after the independent check passed; an uncertain or failed promise is held for the owner. (ctr_owner_decision_needs_passed_check)'
      USING ERRCODE = '23514', CONSTRAINT = 'ctr_owner_decision_needs_passed_check';
  END IF;
  RETURN NEW;
END $$;
