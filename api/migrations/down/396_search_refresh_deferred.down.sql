-- Reverses 396: the search trigger function as migration 061 wrote it (no deferral); the set-based refresh is dropped.
CREATE OR REPLACE FUNCTION aip_search_trigger() RETURNS trigger LANGUAGE plpgsql AS $f$
DECLARE old_id text; new_id text;
BEGIN
  IF TG_OP IN ('UPDATE','DELETE') THEN old_id := to_jsonb(OLD)->>TG_ARGV[1]; END IF;
  IF TG_OP IN ('INSERT','UPDATE') THEN new_id := to_jsonb(NEW)->>TG_ARGV[1]; END IF;
  IF old_id IS NOT NULL THEN PERFORM aip_search_refresh(TG_ARGV[0], old_id); END IF;
  IF new_id IS NOT NULL AND new_id IS DISTINCT FROM old_id THEN PERFORM aip_search_refresh(TG_ARGV[0], new_id); END IF;
  RETURN NULL;
END $f$;
DROP FUNCTION IF EXISTS aip_search_refresh_many(text, text[]);
