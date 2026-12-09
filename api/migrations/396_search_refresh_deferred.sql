-- Bulk writes may defer the per-row search refresh (code audit of 9 Dec 2026; CI: the Register seed import in
-- test/seed-reproduces-audits.test.ts ran past its 10-minute limit).
--
-- Why: the row trigger search_index_trg (migration 061) refreshes one search document per changed row. For a Register
-- entry that refresh reads the evidence class from ke_records (aip_search_evidence, migration 281), and the Register
-- branch of ke_records joins ke_public_records on a computed key, which reads every public Register entry. One row
-- therefore costs time in proportion to the size of the Register, and the import of the 9,821-entry seed costs the square
-- (about 6 minutes on PGlite, more on the CI runner).
--
-- What changes:
--   aip_search_trigger()            does nothing while the transaction-local setting aip.search_deferred is 'on'
--                                   (set_config('aip.search_deferred', 'on', true)); otherwise exactly as before.
--   aip_search_refresh_many(t, ids) the set-based refresh of many documents of one type: removes them, then inserts the
--                                   rows aip_search_select_sql(t) gives for those ids (same values and content hash as
--                                   aip_search_refresh, which is the row-by-row form of the same query). Returns the count.
-- A writer that defers must call aip_search_refresh_many for every id it changed before its transaction ends
-- (src/algorithms/import.ts does). Nothing else changes: no table, row or index.
--
-- Rollback: migrations/down/396_search_refresh_deferred.down.sql (the trigger function as in 061; the new function dropped).

CREATE OR REPLACE FUNCTION aip_search_trigger() RETURNS trigger LANGUAGE plpgsql AS $f$
DECLARE old_id text; new_id text;
BEGIN
  IF current_setting('aip.search_deferred', true) = 'on' THEN RETURN NULL; END IF;
  IF TG_OP IN ('UPDATE','DELETE') THEN old_id := to_jsonb(OLD)->>TG_ARGV[1]; END IF;
  IF TG_OP IN ('INSERT','UPDATE') THEN new_id := to_jsonb(NEW)->>TG_ARGV[1]; END IF;
  IF old_id IS NOT NULL THEN PERFORM aip_search_refresh(TG_ARGV[0], old_id); END IF;
  IF new_id IS NOT NULL AND new_id IS DISTINCT FROM old_id THEN PERFORM aip_search_refresh(TG_ARGV[0], new_id); END IF;
  RETURN NULL;
END $f$;

CREATE OR REPLACE FUNCTION aip_search_refresh_many(p_type text, p_ids text[]) RETURNS integer LANGUAGE plpgsql AS $f$
DECLARE q text; n integer;
BEGIN
  IF p_ids IS NULL OR cardinality(p_ids) = 0 THEN RETURN 0; END IF;
  DELETE FROM search_documents WHERE doc_type = p_type AND doc_id = ANY (p_ids);
  q := aip_search_select_sql(p_type);
  IF q IS NULL THEN RETURN 0; END IF;
  EXECUTE format('INSERT INTO search_documents (%s) SELECT %s FROM (%s) s WHERE s.doc_id = ANY ($1)', aip_search_cols(), aip_search_cols(), q) USING p_ids;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $f$;
