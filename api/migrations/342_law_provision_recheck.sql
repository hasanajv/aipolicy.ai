-- AI Law Provision Matrix: when the Law & Standards record of a coded law changes, the cells that may no longer hold
-- are flagged "re-check" by the database itself (docs/LAW-PROVISION-MATRIX.md §6). A flag changes no value and
-- unpublishes nothing: it asks a person to read the cell against the text again.
--
--   a date of the record changes (in force, applicable, enforcement, end)      → the two date provisions
--   its title, status, bindingness, adoption or publication date, official
--   address or gazette reference changes; it is unpublished, merged or deleted → every cell of the law
--   a relationship "amends / replaces / supersedes / updates" is recorded
--   to or from the record                                                      → every cell of the law
--
-- Rollback: DROP TRIGGER lpm_record_changed ON intel_records; DROP TRIGGER lpm_relationship_added ON intel_relationships;

CREATE OR REPLACE FUNCTION lpm_flag_recheck(rec uuid, why text, only_dates boolean) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE n integer;
BEGIN
  WITH hit AS (
    UPDATE lpm_cells c SET recheck = true, recheck_reason = why, recheck_at = now(), updated_at = now()
     WHERE c.law_id IN (SELECT l.id FROM lpm_laws l WHERE l.record_id = rec)
       AND c.state IN ('candidate','published')
       AND (NOT only_dates OR c.provision_key IN ('entry_into_force','application_dates'))
    RETURNING c.id, c.version)
  , trail AS (
    INSERT INTO lpm_cell_history (cell_id, version, actor, actor_kind, action, note)
    SELECT h.id, h.version, 'Law & Standards record change', 'system', 'recheck_flagged', why FROM hit h RETURNING 1)
  SELECT count(*)::int INTO n FROM trail;
  IF n > 0 THEN
    UPDATE lpm_laws SET recheck_reason = why, recheck_at = now(), updated_at = now() WHERE record_id = rec;
  END IF;
  RETURN n;
END $$;

CREATE OR REPLACE FUNCTION lpm_record_changed() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE whole text[] := '{}'; dates text[] := '{}';
BEGIN
  IF NOT EXISTS (SELECT 1 FROM lpm_laws l WHERE l.record_id = NEW.id) THEN RETURN NULL; END IF;
  IF NEW.title IS DISTINCT FROM OLD.title THEN whole := whole || 'title'; END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN whole := whole || ('status (' || coalesce(OLD.status, 'none') || ' → ' || coalesce(NEW.status, 'none') || ')'); END IF;
  IF NEW.binding IS DISTINCT FROM OLD.binding THEN whole := whole || 'bindingness'; END IF;
  IF NEW.adopted_on IS DISTINCT FROM OLD.adopted_on THEN whole := whole || 'date adopted'; END IF;
  IF NEW.published_on IS DISTINCT FROM OLD.published_on THEN whole := whole || 'date published'; END IF;
  IF NEW.official_url IS DISTINCT FROM OLD.official_url THEN whole := whole || 'official address'; END IF;
  IF NEW.gazette_ref IS DISTINCT FROM OLD.gazette_ref THEN whole := whole || 'gazette reference'; END IF;
  IF NEW.state IS DISTINCT FROM OLD.state AND (OLD.state = 'published' OR NEW.state = 'published') THEN whole := whole || ('publication state (' || OLD.state || ' → ' || NEW.state || ')'); END IF;
  IF NEW.merged_into IS DISTINCT FROM OLD.merged_into THEN whole := whole || 'merged into another record'; END IF;
  IF NEW.deleted_at IS DISTINCT FROM OLD.deleted_at THEN whole := whole || 'deleted or restored'; END IF;
  IF NEW.in_force_on IS DISTINCT FROM OLD.in_force_on THEN dates := dates || ('in force (' || coalesce(OLD.in_force_on, 'none') || ' → ' || coalesce(NEW.in_force_on, 'none') || ')'); END IF;
  IF NEW.applicable_on IS DISTINCT FROM OLD.applicable_on THEN dates := dates || ('applicable (' || coalesce(OLD.applicable_on, 'none') || ' → ' || coalesce(NEW.applicable_on, 'none') || ')'); END IF;
  IF NEW.enforcement_on IS DISTINCT FROM OLD.enforcement_on THEN dates := dates || 'enforcement date'; END IF;
  IF NEW.ends_on IS DISTINCT FROM OLD.ends_on THEN dates := dates || 'end date'; END IF;
  IF cardinality(whole) > 0 THEN
    PERFORM lpm_flag_recheck(NEW.id, 'The Law & Standards record changed: ' || array_to_string(whole || dates, ', ') || '.', false);
  ELSIF cardinality(dates) > 0 THEN
    PERFORM lpm_flag_recheck(NEW.id, 'A date of the Law & Standards record changed: ' || array_to_string(dates, ', ') || '.', true);
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS lpm_record_changed ON intel_records;
CREATE TRIGGER lpm_record_changed AFTER UPDATE OF title, status, binding, adopted_on, published_on, in_force_on, applicable_on, enforcement_on, ends_on, official_url, gazette_ref, state, merged_into, deleted_at
  ON intel_records FOR EACH ROW EXECUTE FUNCTION lpm_record_changed();

CREATE OR REPLACE FUNCTION lpm_relationship_added() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE other text;
BEGIN
  IF NEW.type NOT IN ('amends','replaces','supersedes','updates') THEN RETURN NULL; END IF;
  IF TG_OP = 'UPDATE' AND NEW.type = OLD.type AND NEW.from_id = OLD.from_id AND NEW.to_id = OLD.to_id THEN RETURN NULL; END IF;
  SELECT title INTO other FROM intel_records WHERE id = NEW.from_id;
  PERFORM lpm_flag_recheck(NEW.to_id, 'A Law & Standards record that ' || NEW.type || ' this law was linked: ' || coalesce(left(other, 160), 'untitled') || '.', false);
  SELECT title INTO other FROM intel_records WHERE id = NEW.to_id;
  PERFORM lpm_flag_recheck(NEW.from_id, 'This law was linked as one that ' || NEW.type || ' another record: ' || coalesce(left(other, 160), 'untitled') || '.', false);
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS lpm_relationship_added ON intel_relationships;
CREATE TRIGGER lpm_relationship_added AFTER INSERT OR UPDATE OF type, from_id, to_id ON intel_relationships
  FOR EACH ROW EXECUTE FUNCTION lpm_relationship_added();
