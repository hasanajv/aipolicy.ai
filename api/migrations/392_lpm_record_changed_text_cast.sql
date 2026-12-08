-- Fixes the trigger function lpm_record_changed (migration 342): `whole := whole || 'title'` concatenates an untyped
-- literal to a text[]; PostgreSQL reads the literal as an array ("malformed array literal") and the UPDATE of any Law &
-- Standards record that a matrix law points to failed whenever its title, dates, official address or gazette reference
-- changed. Found on 8 Dec 2026 while applying the independent judges' decisions (owner decision 17;
-- scripts/adjudication-apply-law-standards-2026-12-08.mts). Every appended element is now typed text; nothing else changes.
--
-- Rollback: migrations/down/392_lpm_record_changed_text_cast.down.sql restores the function of 342 (with the bug).
CREATE OR REPLACE FUNCTION lpm_record_changed() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE whole text[] := '{}'; dates text[] := '{}';
BEGIN
  IF NOT EXISTS (SELECT 1 FROM lpm_laws l WHERE l.record_id = NEW.id) THEN RETURN NULL; END IF;
  IF NEW.title IS DISTINCT FROM OLD.title THEN whole := whole || 'title'::text; END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN whole := whole || ('status (' || coalesce(OLD.status, 'none') || ' → ' || coalesce(NEW.status, 'none') || ')')::text; END IF;
  IF NEW.binding IS DISTINCT FROM OLD.binding THEN whole := whole || 'bindingness'::text; END IF;
  IF NEW.adopted_on IS DISTINCT FROM OLD.adopted_on THEN whole := whole || 'date adopted'::text; END IF;
  IF NEW.published_on IS DISTINCT FROM OLD.published_on THEN whole := whole || 'date published'::text; END IF;
  IF NEW.official_url IS DISTINCT FROM OLD.official_url THEN whole := whole || 'official address'::text; END IF;
  IF NEW.gazette_ref IS DISTINCT FROM OLD.gazette_ref THEN whole := whole || 'gazette reference'::text; END IF;
  IF NEW.state IS DISTINCT FROM OLD.state AND (OLD.state = 'published' OR NEW.state = 'published') THEN whole := whole || ('publication state (' || OLD.state || ' → ' || NEW.state || ')')::text; END IF;
  IF NEW.merged_into IS DISTINCT FROM OLD.merged_into THEN whole := whole || 'merged into another record'::text; END IF;
  IF NEW.deleted_at IS DISTINCT FROM OLD.deleted_at THEN whole := whole || 'deleted or restored'::text; END IF;
  IF NEW.in_force_on IS DISTINCT FROM OLD.in_force_on THEN dates := dates || ('in force (' || coalesce(OLD.in_force_on, 'none') || ' → ' || coalesce(NEW.in_force_on, 'none') || ')')::text; END IF;
  IF NEW.applicable_on IS DISTINCT FROM OLD.applicable_on THEN dates := dates || ('applicable (' || coalesce(OLD.applicable_on, 'none') || ' → ' || coalesce(NEW.applicable_on, 'none') || ')')::text; END IF;
  IF NEW.enforcement_on IS DISTINCT FROM OLD.enforcement_on THEN dates := dates || 'enforcement date'::text; END IF;
  IF NEW.ends_on IS DISTINCT FROM OLD.ends_on THEN dates := dates || 'end date'::text; END IF;
  IF cardinality(whole) > 0 THEN
    PERFORM lpm_flag_recheck(NEW.id, 'The Law & Standards record changed: ' || array_to_string(whole || dates, ', ') || '.', false);
  ELSIF cardinality(dates) > 0 THEN
    PERFORM lpm_flag_recheck(NEW.id, 'A date of the Law & Standards record changed: ' || array_to_string(dates, ', ') || '.', true);
  END IF;
  RETURN NULL;
END $$;
