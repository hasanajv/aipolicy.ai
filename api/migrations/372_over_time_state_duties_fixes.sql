-- Changes over time (S2) and duties on the state (S3), package P0, second pass: the lead decisions of the release-1
-- content run (api/data/state-duties/release-1/LEAD-DECISIONS.md) in the exact form the lead set, and the fixes of the
-- P0 review of migrations 367 and 369 (docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md §2.2, §3.3, §3.7).
-- Additive: no row is changed or removed; no constraint is relaxed.
--
--   1. aip_date_basis + 'not_established' (lead decisions 1–2: "New date basis `not_established` (delivered_on NULL)").
--      On sd_delivery and sd_delivery_versions the basis and the flag delivered_on_not_established of migration 369 are
--      one fact: a trigger keeps them together, a CHECK refuses the basis with a date. Elsewhere the basis says how a date
--      that IS stated was read, so 'not_established' is refused on due_on / evidence_date / deadline_on.
--      (Every comparison below casts to text: a value added to an enum cannot be used as an enum constant in the
--      transaction that adds it, and the migrations run in one transaction.)
--   2. lpm_law_links.relationship_id was typed uuid, but intel_relationships.id is bigint: the link could never name its
--      relationship. New column intel_relationship_id → intel_relationships ON DELETE RESTRICT; the uuid column stays
--      (additive) and is refused (always NULL).
--   3. Law links are gated under the target law-text-versions with the item id 'link:<id>' (they shared the id space of
--      the ledger rows, so an item approval of answer version 5 would also have released link 5).
--   4. RESTRICT foreign keys that were missing: lpm_cell_versions.reconstructed_from → lpm_cell_history.
--   5. superseded_by names a version OF THE SAME answer / duty / delivery record, never the row itself.
--   6. lpm_text_files is evidence: the file it names (name, hash, size, storage, text version) never changes.
--   7. sd_search_places.duty_ids names existing duties (a mistyped id would make a required place silently optional,
--      and "no official notice found" could then be said without reading it). Places are loaded after their duties.
--   8. The view aip_public_deadlines (design §3.7, the Deadlines Calendar): kind 'duty_on_government' now; the kind
--      'applies_to_regulated' joins when provision application dates exist as rows (roadmap B2).
--
-- Rollback: DROP VIEW aip_public_deadlines; drop the triggers named below; the columns and the enum value may stay.

-- ------------------------------------------------------------------ 1. date basis not_established
ALTER TYPE aip_date_basis ADD VALUE IF NOT EXISTS 'not_established';

CREATE OR REPLACE FUNCTION sd_delivered_on_not_established() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- Only what is unambiguous is completed; a contradiction (the flag with a stated date or basis) is left for the CHECKs
  -- to refuse. A writer that finds the date later sets the date, its basis AND clears the flag.
  IF NEW.delivered_on_basis::text = 'not_established' THEN
    NEW.delivered_on_not_established := true;
  ELSIF NEW.delivered_on_not_established AND NEW.delivered_on_basis IS NULL THEN
    NEW.delivered_on_basis := 'not_established';
  END IF;
  RETURN NEW;
END $$;
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['sd_delivery','sd_delivery_versions'] LOOP
    -- named so that it fires before the guards (BEFORE triggers run in name order)
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON %I', t || '_a_not_established', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE INSERT OR UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION sd_delivered_on_not_established()', t || '_a_not_established', t);
    EXECUTE format('ALTER TABLE %I DROP CONSTRAINT IF EXISTS %I', t, t || '_not_established_basis_fits');
    -- the basis not_established ⇔ the flag (rows of migration 369 written with the flag alone get the basis on their next write)
    EXECUTE format($c$ALTER TABLE %I ADD CONSTRAINT %I CHECK ((coalesce(delivered_on_basis::text, '') <> 'not_established' OR (delivered_on IS NULL AND delivered_on_not_established))
      AND (NOT delivered_on_not_established OR delivered_on_basis IS NULL OR delivered_on_basis::text = 'not_established'))$c$, t, t || '_not_established_basis_fits');
    EXECUTE format('ALTER TABLE %I DROP CONSTRAINT IF EXISTS %I', t, t || '_stated_dates_are_established');
    EXECUTE format($c$ALTER TABLE %I ADD CONSTRAINT %I CHECK (coalesce(due_on_basis::text, '') <> 'not_established' AND coalesce(evidence_date_basis::text, '') <> 'not_established')$c$, t, t || '_stated_dates_are_established');
  END LOOP;
  FOREACH t IN ARRAY ARRAY['sd_duties','sd_duty_versions'] LOOP
    EXECUTE format('ALTER TABLE %I DROP CONSTRAINT IF EXISTS %I', t, t || '_stated_dates_are_established');
    EXECUTE format($c$ALTER TABLE %I ADD CONSTRAINT %I CHECK (coalesce(deadline_on_basis::text, '') <> 'not_established')$c$, t, t || '_stated_dates_are_established');
  END LOOP;
END $$;

-- ------------------------------------------------------------------ 2. lpm_law_links names its intel_relationships row
ALTER TABLE lpm_law_links ADD COLUMN IF NOT EXISTS intel_relationship_id bigint REFERENCES intel_relationships(id) ON DELETE RESTRICT;
ALTER TABLE lpm_law_links DROP CONSTRAINT IF EXISTS lpm_law_links_relationship_id_unused;
ALTER TABLE lpm_law_links ADD CONSTRAINT lpm_law_links_relationship_id_unused CHECK (relationship_id IS NULL);
COMMENT ON COLUMN lpm_law_links.relationship_id IS 'Unused (typed uuid by mistake in migration 367; intel_relationships.id is bigint). Use intel_relationship_id.';
COMMENT ON COLUMN lpm_law_links.intel_relationship_id IS 'The intel_relationships row the link is derived from, when both laws have Law & Standards records (never typed twice).';

-- ------------------------------------------------------------------ 3. law links: their own item ids under the gate
CREATE OR REPLACE FUNCTION lpm_law_links_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.state = 'published' AND (TG_OP = 'INSERT' OR OLD.state IS DISTINCT FROM 'published') THEN
    IF NEW.approval_basis = 'first_release_ai_checked' OR EXISTS (SELECT 1 FROM staff_users WHERE id = NEW.approved_by_staff AND account_kind = 'ai_check') THEN
      RAISE EXCEPTION 'first_release_guard: a link between two laws is published by a person, never by the AI-check account' USING ERRCODE = 'check_violation';
    END IF;
    NEW.published_at := coalesce(NEW.published_at, now());
    PERFORM aip_gate_assert('law-text-versions', NEW.run_id, 'link:' || NEW.id, NULL, NEW.created_at);
  END IF;
  IF TG_OP = 'UPDATE' THEN NEW.updated_at := now(); END IF;
  RETURN NEW;
END $$;

-- ------------------------------------------------------------------ 4. RESTRICT where a reference had none
ALTER TABLE lpm_cell_versions DROP CONSTRAINT IF EXISTS lpm_cell_versions_reconstructed_from_fk;
ALTER TABLE lpm_cell_versions ADD CONSTRAINT lpm_cell_versions_reconstructed_from_fk FOREIGN KEY (reconstructed_from) REFERENCES lpm_cell_history(id) ON DELETE RESTRICT;

-- ------------------------------------------------------------------ 5. superseded by a version of the same thing
CREATE OR REPLACE FUNCTION aip_superseded_by_same() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE k text := TG_ARGV[0]; ok boolean;
BEGIN
  IF NEW.superseded_by IS NULL OR NEW.superseded_by IS NOT DISTINCT FROM OLD.superseded_by THEN RETURN NEW; END IF;
  IF NEW.superseded_by = NEW.id THEN RAISE EXCEPTION 'superseded_by: version % cannot supersede itself', NEW.id USING ERRCODE = 'check_violation'; END IF;
  IF TG_TABLE_NAME = 'lpm_cell_versions' THEN
    SELECT EXISTS (SELECT 1 FROM lpm_cell_versions s WHERE s.id = NEW.superseded_by AND s.law_id = NEW.law_id AND s.provision_key = NEW.provision_key) INTO ok;
  ELSE
    EXECUTE format('SELECT EXISTS (SELECT 1 FROM %I s WHERE s.id = $1 AND s.%I::text = $2)', TG_TABLE_NAME, k) INTO ok USING NEW.superseded_by, (to_jsonb(NEW) ->> k);
  END IF;
  IF NOT ok THEN
    RAISE EXCEPTION 'superseded_by: version % of % is superseded only by a version of the same %', NEW.id, TG_TABLE_NAME, CASE WHEN TG_TABLE_NAME = 'lpm_cell_versions' THEN 'answer' ELSE replace(k, '_id', '') END USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS lpm_cell_versions_superseded_by_same ON lpm_cell_versions;
CREATE TRIGGER lpm_cell_versions_superseded_by_same BEFORE UPDATE OF superseded_by ON lpm_cell_versions FOR EACH ROW EXECUTE FUNCTION aip_superseded_by_same('law_id');
DROP TRIGGER IF EXISTS sd_duty_versions_superseded_by_same ON sd_duty_versions;
CREATE TRIGGER sd_duty_versions_superseded_by_same BEFORE UPDATE OF superseded_by ON sd_duty_versions FOR EACH ROW EXECUTE FUNCTION aip_superseded_by_same('duty_id');
DROP TRIGGER IF EXISTS sd_delivery_versions_superseded_by_same ON sd_delivery_versions;
CREATE TRIGGER sd_delivery_versions_superseded_by_same BEFORE UPDATE OF superseded_by ON sd_delivery_versions FOR EACH ROW EXECUTE FUNCTION aip_superseded_by_same('delivery_id');

-- ------------------------------------------------------------------ 6. the saved text named by a row never changes
CREATE OR REPLACE FUNCTION lpm_text_files_frozen() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.text_version_id, NEW.file_name, NEW.sha256, NEW.bytes, NEW.storage, NEW.retrieved_at) IS DISTINCT FROM (OLD.text_version_id, OLD.file_name, OLD.sha256, OLD.bytes, OLD.storage, OLD.retrieved_at) THEN
    RAISE EXCEPTION 'text_file_frozen: saved text % of % is evidence; a new copy is a new row', OLD.id, OLD.text_version_id USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS lpm_text_files_frozen ON lpm_text_files;
CREATE TRIGGER lpm_text_files_frozen BEFORE UPDATE ON lpm_text_files FOR EACH ROW EXECUTE FUNCTION lpm_text_files_frozen();

-- ------------------------------------------------------------------ 7. duty_ids name existing duties
CREATE OR REPLACE FUNCTION sd_search_places_duties_exist() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE missing text;
BEGIN
  IF NEW.duty_ids IS NOT NULL THEN
    IF cardinality(NEW.duty_ids) = 0 THEN RAISE EXCEPTION 'sd_search_places: place % has an empty duty_ids list (NULL means every duty of the unit)', NEW.id USING ERRCODE = 'check_violation'; END IF;
    SELECT string_agg(x, ', ' ORDER BY x) INTO missing FROM unnest(NEW.duty_ids) x WHERE NOT EXISTS (SELECT 1 FROM sd_duties d WHERE d.id = x);
    IF missing IS NOT NULL THEN
      RAISE EXCEPTION 'sd_search_places: place % names duties that do not exist (%); load the duties first', NEW.id, missing USING ERRCODE = 'foreign_key_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS sd_search_places_duties_exist ON sd_search_places;
CREATE TRIGGER sd_search_places_duties_exist BEFORE INSERT OR UPDATE OF duty_ids ON sd_search_places FOR EACH ROW EXECUTE FUNCTION sd_search_places_duties_exist();

-- ------------------------------------------------------------------ 8. the Deadlines Calendar's view (design §3.7)
-- Published duties only, with a stated or computed deadline (none_stated is listed on the law's page, never here). One
-- row per duty × unit × period; a unit without a published delivery record is shown as not assessed (never hidden).
CREATE OR REPLACE VIEW aip_public_deadlines AS
  SELECT 'duty_on_government'::text AS kind, l.jurisdiction, d.law_id, d.id AS duty_id, d.duty_type, d.deadline_kind, d.deadline_computed,
         u.unit_code, u.unit_name, u.jurisdiction AS unit_jurisdiction, u.tracked,
         coalesce(x.period, 'once') AS period, coalesce(x.due_on, d.deadline_on) AS due_on, aip_date_precision(coalesce(x.due_on, d.deadline_on)) AS due_on_precision,
         coalesce(x.status, 'not_assessed') AS status, x.as_of, x.id AS delivery_id
    FROM sd_duties d
    JOIN lpm_laws l ON l.id = d.law_id
    JOIN sd_units u ON u.duty_id = d.id
    LEFT JOIN sd_delivery x ON x.duty_id = d.id AND x.unit_code = u.unit_code AND x.state = 'published'
   WHERE d.state = 'published' AND d.deadline_kind <> 'none_stated' AND coalesce(x.due_on, d.deadline_on) IS NOT NULL;
COMMENT ON VIEW aip_public_deadlines IS 'Deadlines Calendar (design §3.7): kind duty_on_government (published duties on the state × units × periods). The kind applies_to_regulated joins when provision application dates are rows (roadmap B2). Always labelled by kind.';
