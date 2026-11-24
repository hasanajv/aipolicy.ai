-- Algorithm Register: keyword-rule codes are not public until a person checks them (owner, 24 Nov 2026: "Hide until a
-- person checks"; docs/architecture/DECISIONS.md, 24 November 2026; docs/ALGORITHM-REGISTER.md "What is public").
--
-- Three coded fields — policy area, function ("what it does") and role in decisions (automation_level) — are shown on the
-- site, in the public API and in the downloads only when the register itself states the value (basis source_field or
-- extracted) or a person has confirmed it (a current row of algo_coding_confirmations, basis human_confirmed). A value
-- from our keyword rules (basis rule, or an AI suggestion) is withheld: code NULL, basis 'not_checked'. "Not coded" /
-- "not stated" (basis not_coded) is no claim and stays as it is. Technology is unchanged. The entries are never edited;
-- the admin keeps every stored value.
--
-- 1. algo_source_hash(row): an md5 of the source's own text fields of an entry (not our derived codes, not the status
--    mapping, not the notes). A confirmation now also stays current while these are unchanged: re-deriving the codes
--    with corrected keyword rules changes content_hash (the codes are compared fields) but not what the person read.
--    algo_coding_confirmations.source_hash records it at confirmation (filled for the current confirmations here).
-- 2. algo_coding_provenance (migration 193) is replaced with the same columns: "current" = same content_hash OR same
--    source_hash.
-- 3. View algo_public_coding: one row per entry, the public value and basis of the three fields.
-- 4. The stored Excel exports were written with the keyword-rule codes: their file rows are removed so that the next
--    download rebuilds the workbook (the file itself is overwritten at the same path).
-- Additive otherwise; no stored value changes.

CREATE OR REPLACE FUNCTION algo_source_hash(s algo_systems) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT md5(concat_ws(chr(31),
    coalesce(s.public_body, chr(30)), coalesce(s.name_original, chr(30)), coalesce(s.name_en, chr(30)), coalesce(s.language, chr(30)),
    coalesce(s.description_original, chr(30)), coalesce(s.src_category, chr(30)), coalesce(s.src_status, chr(30)), coalesce(s.start_date, chr(30)),
    coalesce(s.end_date, chr(30)), coalesce(s.developer, chr(30)), coalesce(s.src_risk_label, chr(30)), coalesce(s.impact_assessment_detail, chr(30)),
    coalesce(s.human_oversight_original, chr(30)), coalesce(s.legal_basis_original, chr(30))))
$$;

ALTER TABLE algo_coding_confirmations ADD COLUMN IF NOT EXISTS source_hash text;
UPDATE algo_coding_confirmations c SET source_hash = algo_source_hash(s)
  FROM algo_systems s WHERE s.id = c.system_id AND c.source_hash IS NULL AND c.superseded_at IS NULL AND c.content_hash = s.content_hash;

CREATE OR REPLACE VIEW algo_coding_provenance AS
  SELECT s.id AS system_id, f.field,
    CASE f.field WHEN 'policy_area' THEN s.policy_area WHEN 'function' THEN s.function WHEN 'technology' THEN s.technology ELSE s.automation_level END AS stored_code,
    CASE f.field WHEN 'policy_area' THEN s.policy_area_basis WHEN 'function' THEN s.function_basis WHEN 'technology' THEN s.technology_basis ELSE s.automation_basis END AS stored_basis,
    c.code AS confirmed_code, c.confirmed_by, c.confirmed_at, c.note AS confirmation_note,
    (c.id IS NOT NULL AND c.content_hash IS DISTINCT FROM s.content_hash AND c.source_hash IS DISTINCT FROM algo_source_hash(s)) AS confirmation_stale,
    CASE WHEN c.id IS NOT NULL AND (c.content_hash = s.content_hash OR c.source_hash = algo_source_hash(s)) THEN c.code
         ELSE CASE f.field WHEN 'policy_area' THEN s.policy_area WHEN 'function' THEN s.function WHEN 'technology' THEN s.technology ELSE s.automation_level END END AS code,
    CASE WHEN c.id IS NOT NULL AND (c.content_hash = s.content_hash OR c.source_hash = algo_source_hash(s)) THEN 'human_confirmed'
         ELSE CASE f.field WHEN 'policy_area' THEN s.policy_area_basis WHEN 'function' THEN s.function_basis WHEN 'technology' THEN s.technology_basis ELSE s.automation_basis END END AS basis
  FROM algo_systems s
  CROSS JOIN (VALUES ('policy_area'), ('function'), ('technology'), ('automation_level')) AS f(field)
  LEFT JOIN algo_coding_confirmations c ON c.system_id = s.id AND c.field = f.field AND c.superseded_at IS NULL;

CREATE OR REPLACE VIEW algo_public_coding AS
  SELECT s.id AS system_id,
    CASE WHEN cp.id IS NOT NULL THEN cp.code WHEN s.policy_area_basis IN ('source_field','extracted','not_coded') THEN s.policy_area END AS policy_area,
    CASE WHEN cp.id IS NOT NULL THEN 'human_confirmed' WHEN s.policy_area_basis IN ('source_field','extracted','not_coded') THEN s.policy_area_basis ELSE 'not_checked' END AS policy_area_basis,
    CASE WHEN cf.id IS NOT NULL THEN cf.code WHEN s.function_basis IN ('source_field','extracted','not_coded') THEN s.function END AS function,
    CASE WHEN cf.id IS NOT NULL THEN 'human_confirmed' WHEN s.function_basis IN ('source_field','extracted','not_coded') THEN s.function_basis ELSE 'not_checked' END AS function_basis,
    CASE WHEN ca.id IS NOT NULL THEN ca.code WHEN s.automation_basis IN ('source_field','extracted','not_coded') THEN s.automation_level END AS automation_level,
    CASE WHEN ca.id IS NOT NULL THEN 'human_confirmed' WHEN s.automation_basis IN ('source_field','extracted','not_coded') THEN s.automation_basis ELSE 'not_checked' END AS automation_basis
  FROM algo_systems s
  LEFT JOIN algo_coding_confirmations cp ON cp.system_id = s.id AND cp.field = 'policy_area' AND cp.superseded_at IS NULL
    AND (cp.content_hash = s.content_hash OR cp.source_hash = algo_source_hash(s))
  LEFT JOIN algo_coding_confirmations cf ON cf.system_id = s.id AND cf.field = 'function' AND cf.superseded_at IS NULL
    AND (cf.content_hash = s.content_hash OR cf.source_hash = algo_source_hash(s))
  LEFT JOIN algo_coding_confirmations ca ON ca.system_id = s.id AND ca.field = 'automation_level' AND ca.superseded_at IS NULL
    AND (ca.content_hash = s.content_hash OR ca.source_hash = algo_source_hash(s));

DELETE FROM algo_files WHERE kind = 'workbook';
