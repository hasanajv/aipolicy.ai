-- "Download for R" (owner, 24 Nov 2026, finishing package item 4: "Downloads for registered (reader-account) users:
-- Excel and R (data + labelled R load script; also CSV/JSON as now) for every dataset").
--
-- reader_downloads (039) records every bulk download a signed-in reader is served (account/downloads.ts). Two of its
-- lists gain a value:
--   * format   gains 'r': the ZIP for R (data CSV, labelled base-R load.R, codebook, README, checksums;
--              modules/publishing/r-package.ts), for every public dataset;
--   * database gains 'bias-registry': the Bias Registry's published aggregate tables (the figures of /v1/registry/stats,
--              never a report) as CSV, Excel, JSON and R, only once the publication threshold is reached.
-- Each list is read from its constraint in both stored forms (IN (...) / = ANY (ARRAY[...]) as written by 039, and
-- = ANY ('{...}'::text[]) as rebuilt by 066/146), every value is kept, and the migration stops if a list cannot be read
-- (as migrations 140 and 146). Nothing else changes; no row is touched.

DO $$
DECLARE t record; def text; cname text; vals text[];
BEGIN
  FOR t IN SELECT * FROM (VALUES
      ('reader_downloads', 'format', 'r', 'csv'),
      ('reader_downloads', 'database', 'bias-registry', 'intel')) AS v(tbl, col, val, known) LOOP
    SELECT c.conname, pg_get_constraintdef(c.oid) INTO cname, def FROM pg_constraint c
      WHERE c.conrelid = t.tbl::regclass AND c.contype = 'c' AND pg_get_constraintdef(c.oid) ~ ('\(+' || t.col || ' = ANY') ORDER BY c.conname LIMIT 1;
    IF def IS NULL THEN RAISE EXCEPTION 'migration 215: no list constraint found on %.%', t.tbl, t.col; END IF;
    IF position(quote_literal(t.val) IN def) > 0 OR def ~ ('[{,]"?' || t.val || '"?[,}]') THEN CONTINUE; END IF;
    SELECT array_agg(DISTINCT v ORDER BY v) INTO vals FROM (
      SELECT m[1] AS v FROM regexp_matches(def, '''([A-Za-z_-]+)''::text', 'g') AS m
      UNION SELECT btrim(x, ' "') FROM unnest(string_to_array(substring(def from '''\{([^}]*)\}'''), ',')) AS x) y WHERE v IS NOT NULL AND v <> '';
    IF vals IS NULL OR NOT (t.known = ANY (vals)) THEN RAISE EXCEPTION 'migration 215: % could not be read: %', cname, def; END IF;
    EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', t.tbl, cname);
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (%I = ANY (%L::text[]))', t.tbl, cname, t.col, array_append(vals, t.val));
  END LOOP;
END $$;
