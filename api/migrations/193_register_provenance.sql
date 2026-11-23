-- M2.10 Algorithm Register: provenance values of the derived codes (docs/ALGORITHM-REGISTER.md "Provenance values").
--
-- The four coded fields (policy_area, function, technology, automation_level) carry a basis column whose stored values
-- today are source_field (mapped from the source's own category), rule (keyword rule) and not_coded. The brief adds
-- three provenance values:
--   extracted        taken from a structured source field by the adapter (no mapping table involved)
--   ai_suggested     suggested by AI — NEVER a source statement; kept as a suggestion (ai_operations, migration 192)
--   human_confirmed  confirmed by a person
-- 1. The four basis columns get a CHECK with the six values (existing rows hold only the first three; the CHECK is
--    validated only when no stored value falls outside it, else it stays NOT VALID and the migration reports it).
-- 2. algo_coding_confirmations: a person's confirmation (or correction) of one coded field of one entry, with a note.
--    Entries are never edited by it (they stay as the source and the rules give them; the monthly refresh is
--    unchanged). A confirmation applies while the entry's compared content is the one it was made for.
-- 3. view algo_coding_provenance: per entry and field, the code and basis in force (a current confirmation →
--    human_confirmed; otherwise the stored code and basis). Internal: no public route reads it until the owner
--    approves the provenance labels (site/src/content/drafts/public-fields.json).
-- No AI suggestion is made (AI is off). Additive.

DO $$
DECLARE col text; bad int;
BEGIN
  FOREACH col IN ARRAY ARRAY['policy_area_basis','function_basis','technology_basis','automation_basis'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'algo_systems_' || col || '_values') THEN
      EXECUTE format('ALTER TABLE algo_systems ADD CONSTRAINT %I CHECK (%I IN (''source_field'',''rule'',''not_coded'',''extracted'',''ai_suggested'',''human_confirmed'')) NOT VALID',
        'algo_systems_' || col || '_values', col);
      EXECUTE format('SELECT count(*) FROM algo_systems WHERE %I NOT IN (''source_field'',''rule'',''not_coded'',''extracted'',''ai_suggested'',''human_confirmed'')', col) INTO bad;
      IF bad = 0 THEN
        EXECUTE format('ALTER TABLE algo_systems VALIDATE CONSTRAINT %I', 'algo_systems_' || col || '_values');
      ELSE
        RAISE NOTICE 'algo_systems.%: % stored values outside the provenance vocabulary; constraint left NOT VALID', col, bad;
      END IF;
    END IF;
  END LOOP;
END $$;

CREATE TABLE IF NOT EXISTS algo_coding_confirmations (
  id             bigserial PRIMARY KEY,
  system_id      text NOT NULL REFERENCES algo_systems(id) ON DELETE CASCADE,
  field          text NOT NULL CHECK (field IN ('policy_area','function','technology','automation_level')),
  code           text NOT NULL CHECK (char_length(code) BETWEEN 2 AND 60),
  previous_code  text,
  previous_basis text,
  note           text NOT NULL CHECK (char_length(btrim(note)) >= 3),
  content_hash   text NOT NULL,                         -- the entry's compared content when confirmed
  confirmed_by   text NOT NULL,
  confirmed_at   timestamptz NOT NULL DEFAULT now(),
  superseded_at  timestamptz,
  ai_operation_id bigint REFERENCES ai_operations(id)    -- set only when a person confirmed an AI suggestion (none while AI is off)
);
CREATE UNIQUE INDEX IF NOT EXISTS algo_coding_confirmations_current ON algo_coding_confirmations (system_id, field) WHERE superseded_at IS NULL;

CREATE OR REPLACE VIEW algo_coding_provenance AS
  SELECT s.id AS system_id, f.field,
    CASE f.field WHEN 'policy_area' THEN s.policy_area WHEN 'function' THEN s.function WHEN 'technology' THEN s.technology ELSE s.automation_level END AS stored_code,
    CASE f.field WHEN 'policy_area' THEN s.policy_area_basis WHEN 'function' THEN s.function_basis WHEN 'technology' THEN s.technology_basis ELSE s.automation_basis END AS stored_basis,
    c.code AS confirmed_code, c.confirmed_by, c.confirmed_at, c.note AS confirmation_note,
    (c.id IS NOT NULL AND c.content_hash IS DISTINCT FROM s.content_hash) AS confirmation_stale,
    CASE WHEN c.id IS NOT NULL AND c.content_hash = s.content_hash THEN c.code
         ELSE CASE f.field WHEN 'policy_area' THEN s.policy_area WHEN 'function' THEN s.function WHEN 'technology' THEN s.technology ELSE s.automation_level END END AS code,
    CASE WHEN c.id IS NOT NULL AND c.content_hash = s.content_hash THEN 'human_confirmed'
         ELSE CASE f.field WHEN 'policy_area' THEN s.policy_area_basis WHEN 'function' THEN s.function_basis WHEN 'technology' THEN s.technology_basis ELSE s.automation_basis END END AS basis
  FROM algo_systems s
  CROSS JOIN (VALUES ('policy_area'), ('function'), ('technology'), ('automation_level')) AS f(field)
  LEFT JOIN algo_coding_confirmations c ON c.system_id = s.id AND c.field = f.field AND c.superseded_at IS NULL;
