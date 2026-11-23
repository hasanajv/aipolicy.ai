-- M7.7 AIPolicy Weekly: sections fed by the newly published records of every public database, and the confidentiality
-- gate extended to every dataset (docs/AIPOLICY-WEEKLY.md §3a; weekly/collect.ts, weekly/public-gate.ts).
--
--   newsletter_candidates.module gains 'datasets': records newly published in the period in the Incident Map, the
--   Algorithm Register (grouped per register jurisdiction), the observatories and the Governance indicators, and
--   correction notes published in the period. Law & Standards records keep coming in as 'hub' (unchanged).
--   The public gate (code) checks, at collection, at selection, at approval and again right before sending, that every
--   candidate still is public in its own dataset; the Bias Registry contributes nothing but its published aggregate.
--
-- The CHECK is rebuilt from both stored forms (IN (...) and = ANY ('{...}'::text[])), keeping every value. Additive.
DO $$
DECLARE def text; vals text[]; cname text;
BEGIN
  SELECT pg_get_constraintdef(c.oid), c.conname INTO def, cname FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid
    WHERE t.relname = 'newsletter_candidates' AND c.contype = 'c' AND pg_get_constraintdef(c.oid) LIKE '%module%' LIMIT 1;
  IF def IS NULL OR def NOT LIKE '%datasets%' THEN
    SELECT coalesce(array_agg(DISTINCT m[1]), '{}') INTO vals FROM regexp_matches(coalesce(def, ''), '''([a-z_]+)''', 'g') AS m;
    vals := vals || coalesce((SELECT array_agg(DISTINCT btrim(x)) FROM regexp_matches(coalesce(def, ''), '''\{([^}]*)\}''', 'g') AS b, unnest(string_to_array(b[1], ',')) AS x WHERE btrim(x) ~ '^[a-z_]+$'), '{}');
    vals := vals || ARRAY['news','hub','research','registry','datasets'];
    SELECT array_agg(DISTINCT v ORDER BY v) INTO vals FROM unnest(vals) AS v;
    IF cname IS NOT NULL THEN EXECUTE 'ALTER TABLE newsletter_candidates DROP CONSTRAINT ' || quote_ident(cname); END IF;
    EXECUTE 'ALTER TABLE newsletter_candidates ADD CONSTRAINT newsletter_candidates_module_check CHECK (module IN (' || (SELECT string_agg(quote_literal(v), ',') FROM unnest(vals) AS v) || '))';
  END IF;
END $$;

-- What the gate found at each check (shown in the admin; the edition's selection report also lists it).
ALTER TABLE newsletter_editions ADD COLUMN IF NOT EXISTS public_gate jsonb;
