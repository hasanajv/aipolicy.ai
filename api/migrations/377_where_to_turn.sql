-- Where to turn (database 9, group "The consequences"; Monday prompt of 7 Dec 2026, Phase 2 A; docs/WHERE-TO-TURN.md).
-- Approved name and description: "Where to turn" — "Who oversees AI where you live, and how to challenge a decision made
-- about you by an automated system."
--
-- ONE RECORD = ONE ROUTE: one country (or sub-national unit), one kind of decision, one authority. Built on the shared
-- observatory scaffold (066): obs_records holds state, publication, provenance; wtt_routes holds the route's own fields.
-- Every field keeps the source's words: a field with no support in the source reads "not stated" (rule 7, never guessed);
-- the supporting quote of each field is an ev_claims row (claim:<field>), written by the scaffold on every write.
--
--   wtt_routes   ROUTES (dataset 'where-to-turn', public ids WT-…): record versions (rec_versions), verification
--                dimensions, review list, search, dated snapshots (ds_snapshots, from the first record) — all shared layers.
--
-- Hard rules here:
--   * wtt_owner_decision_needs_passed_check: a route is published by the owner's decision P (publish first, review later,
--     2 Dec 2026) only when the independent check passed. Uncertain or failed routes are HELD for the owner (rule 6); a
--     person may still publish one after review (approval_basis 'person').
--   * wtt_route_complete: a published route names its authority, its kind, a way to complain (complaint page or channel)
--     and the legal basis with its quoted words.
-- The ds_datasets row is in development and NOT public: the public pages stay hidden (site feature whereToTurn) until the
-- go-live threshold (20 jurisdictions with at least 2 checked routes each) is reached (jobs/where-to-turn-live.ts).
-- No AI. Nothing is deleted.
--
-- ROLLBACK (reversible; the same statements are in migrations/down/377_where_to_turn.down.sql):
--   DROP TRIGGER IF EXISTS wtt_publish_rules ON obs_records; DROP FUNCTION IF EXISTS wtt_publish_rules();
--   UPDATE obs_records SET state = 'archived' WHERE dataset = 'where-to-turn' AND state IN ('candidate','in_review','unpublished','rejected');
--   UPDATE obs_records SET state = 'unpublished', state_reason = 'migration 377 rolled back' WHERE dataset = 'where-to-turn' AND state = 'published';
--   UPDATE ds_datasets SET status = 'retired', public = false WHERE id = 'where-to-turn'   (every public route answers 404);
--   the table, its rows and the list-constraint values stay (records are never deleted).

CREATE TABLE IF NOT EXISTS wtt_routes (
  id                       text PRIMARY KEY REFERENCES obs_records(id) ON DELETE CASCADE,
  subnational_unit         text,                     -- ISO 3166-2 code or name, where the route is sub-national
  authority_name           text,                     -- as the platform's institutions data or the authority itself names it
  authority_name_original  text,                     -- in the official language, where it differs
  authority_website        text,
  authority_type           text CHECK (authority_type IS NULL OR authority_type IN ('data_protection','consumer','equality','sector_regulator','ombudsman','court')),
  what_it_covers           text,                     -- which decisions or sectors, in the source's terms
  decision_areas           text[] NOT NULL DEFAULT '{}' CHECK (decision_areas <@ ARRAY['employment','credit','public_benefits','education','policing','health','any']::text[]),
  legal_basis_right        text,                     -- the right relied on
  legal_basis_law          text,
  legal_basis_article      text,
  legal_basis_quote        text,                     -- the law's own words
  channel                  text,                     -- online form, e-mail, post — as stated
  complaint_page_url       text,                     -- the official complaint page
  languages_accepted       text,
  cost                     text,
  deadline_to_complain     text,
  lawyer_needed            text,
  possible_outcomes        text,                     -- as stated by the authority
  date_retrieved           text CHECK (date_retrieved IS NULL OR date_retrieved ~ '^\d{4}-\d{2}-\d{2}$'),
  check_status             text CHECK (check_status IS NULL OR check_status IN ('passed','uncertain','failed')),   -- the independent check (internal)
  check_notes              text,                     -- internal
  held_reason              text,                     -- internal: why the route waits for the owner (rule 6)
  research_notes           text,                     -- internal: the researcher's notes
  research_id              text                      -- internal: the line id in the research file
);
CREATE INDEX IF NOT EXISTS wtt_routes_authority_idx ON wtt_routes (lower(authority_name), authority_type);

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
DROP TRIGGER IF EXISTS wtt_publish_rules ON obs_records;
CREATE TRIGGER wtt_publish_rules BEFORE INSERT OR UPDATE OF state, approval_basis ON obs_records
  FOR EACH ROW WHEN (NEW.dataset = 'where-to-turn') EXECUTE FUNCTION wtt_publish_rules();

INSERT INTO ds_datasets (id, number, name, short_name, kind, status, public, description, coverage, update_frequency, update_policy, licence, licence_name, licence_url, licence_scope,
    citation, limitations, methodology_url, page_url, api_url, record_unit, position, updated_by) VALUES
  ('where-to-turn', NULL, 'Where to turn', 'Where to turn', 'observatory', 'in_development', false,
   $t$Who oversees AI where you live, and how to challenge a decision made about you by an automated system.$t$,
   $t$Complaint routes in the 27 EU countries and at EU level, the United Kingdom, Switzerland, Norway, the United States (federal and five states), Canada, Brazil, Japan, Korea, India, Australia, Singapore and China, as they are recorded. Not every authority of every country.$t$,
   'monthly', $t$Checked once a month: the authorities' official pages are read again. A new route is published after an independent check against its sources and shows that it has not yet been reviewed by a person.$t$,
   'CC-BY-4.0', 'Creative Commons Attribution 4.0 International', 'https://creativecommons.org/licenses/by/4.0/',
   $t$aipolicy's own work (selection, structure, codebook) is available under CC BY 4.0. Quoted words of laws and authorities remain their authors' and keep their own terms; see each source.$t$,
   $t$aipolicy ({year}). Where to turn, {edition}. https://aipolicy.ai/where-to-turn/ (accessed {accessed}).$t$,
   $j$["A route says what the authority's own pages and the law say, on the date retrieved. It is not legal advice.", "A field the sources do not address reads \"not stated\"; it does not mean the answer is no.", "Not every authority of every country is recorded."]$j$::jsonb,
   '/where-to-turn/methodology/', '/where-to-turn/', '/v1/where-to-turn', 'route', 95, 'migration 377')
ON CONFLICT (id) DO NOTHING;

-- The target (aip_targets, seeded from modules/targets/registry.ts at start-up; inserted here so the record type below can
-- refer to it). Research runs bring the routes; nothing is collected automatically; not gated by a monthly run.
INSERT INTO aip_targets (id, kind, label, ds_dataset, record_tables, collector, run, gated, default_frequency, label_follows_schedule, sla_days, expected_items_per_run, min_precision, datasets, first_release_open, fail_closed)
VALUES ('where-to-turn', 'database', 'Where to turn', true, '{obs_records,wtt_routes}', '{"kind":"admin_entry"}'::jsonb, false, false, 'monthly', true, 40, NULL, 0.95, '{}', true, false)
ON CONFLICT (id) DO NOTHING;
INSERT INTO aip_record_types (code, family_table, id_prefix, dataset_id, is_database, is_observatory_view, note)
VALUES ('wtt_routes', 'obs_records', 'WT', 'where-to-turn', true, false, 'one route: one country, one kind of decision, one authority')
ON CONFLICT (code) DO NOTHING;

-- Its record type in the shared list constraints (as migration 311).
DO $$
DECLARE t record; def text; cname text; vals text[];
BEGIN
  FOR t IN SELECT * FROM (VALUES
      ('rec_versions', 'subject_type', 'wtt_routes', 'intel_records'),
      ('ev_verification', 'subject_type', 'wtt_routes', 'intel_records'),
      ('reader_downloads', 'database', 'where-to-turn', 'intel'),
      ('search_documents', 'doc_type', 'where-to-turn', 'record')) AS v(tbl, col, val, known) LOOP
    SELECT c.conname, pg_get_constraintdef(c.oid) INTO cname, def FROM pg_constraint c
      WHERE c.conrelid = t.tbl::regclass AND c.contype = 'c' AND pg_get_constraintdef(c.oid) ~ ('\(+' || t.col || ' = ANY') ORDER BY c.conname LIMIT 1;
    IF def IS NULL THEN CONTINUE; END IF;   -- no list constraint on this column any more
    IF position(t.val IN def) > 0 AND (position(quote_literal(t.val) IN def) > 0 OR def ~ ('[{,]"?' || t.val || '"?[,}]')) THEN CONTINUE; END IF;
    SELECT array_agg(DISTINCT v ORDER BY v) INTO vals FROM (
      SELECT m[1] AS v FROM regexp_matches(def, '''([A-Za-z_-]+)''::text', 'g') AS m
      UNION SELECT btrim(x, ' "') FROM unnest(string_to_array(substring(def from '''\{([^}]*)\}'''), ',')) AS x) y WHERE v IS NOT NULL AND v <> '';
    IF vals IS NULL OR NOT (t.known = ANY (vals)) THEN RAISE EXCEPTION 'migration 377: % could not be read: %', cname, def; END IF;
    EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', t.tbl, cname);
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (%I = ANY (%L::text[]))', t.tbl, cname, t.col, array_append(vals, t.val));
  END LOOP;
END $$;

-- Site search: published routes of a listed dataset only (obs_search_source's own filter), so nothing is indexed before
-- the go-live threshold lists the database.
SELECT aip_search_register('where-to-turn', 'obs_search_source', 'where-to-turn', 'observatories', 'obs_records', 122);
