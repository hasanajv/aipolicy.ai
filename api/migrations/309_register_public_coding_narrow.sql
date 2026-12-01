-- WP7.2 load-test follow-up (docs/OPERATIONS.md §9.8): the same view algo_public_coding (migration 205), cheaper to join.
--
-- Every public reader of the Register joins this view to algo_systems (routes/algorithms.ts, the workbook, the dataset
-- layer). The view reads algo_systems a second time, and its confirmation check algo_source_hash(s) hashes fourteen
-- text columns, so PostgreSQL carried every one of those columns of all 9,821 entries through the join (a 6 MB hash
-- per statement): ~45 ms per statement instead of ~5, and the Register's first page took 0.24 s alone and 0.86 s with
-- eight visitors (0.04 s for the list in November, before migration 205).
--
-- Now the current confirmation of each field is joined by entry and field only (the unique index
-- algo_coding_confirmations_current allows at most one, so each entry still has exactly one row), and whether it still
-- applies (same content_hash, or same source_hash) is decided in the row; the source hash is computed only for an entry
-- that HAS a current confirmation whose content_hash differs, by reading that entry again by its primary key. Same
-- columns, same names, same types, same values for every entry (test: algorithms.test.ts compares it with the
-- definition of migration 205 on confirmations that match by content, match by source text, are stale or superseded).
-- View only: no table, column or stored value changes.
CREATE OR REPLACE VIEW algo_public_coding AS
  SELECT s.id AS system_id,
    CASE WHEN m.p THEN cp.code WHEN s.policy_area_basis IN ('source_field','extracted','not_coded') THEN s.policy_area END AS policy_area,
    CASE WHEN m.p THEN 'human_confirmed' WHEN s.policy_area_basis IN ('source_field','extracted','not_coded') THEN s.policy_area_basis ELSE 'not_checked' END AS policy_area_basis,
    CASE WHEN m.f THEN cf.code WHEN s.function_basis IN ('source_field','extracted','not_coded') THEN s.function END AS function,
    CASE WHEN m.f THEN 'human_confirmed' WHEN s.function_basis IN ('source_field','extracted','not_coded') THEN s.function_basis ELSE 'not_checked' END AS function_basis,
    CASE WHEN m.a THEN ca.code WHEN s.automation_basis IN ('source_field','extracted','not_coded') THEN s.automation_level END AS automation_level,
    CASE WHEN m.a THEN 'human_confirmed' WHEN s.automation_basis IN ('source_field','extracted','not_coded') THEN s.automation_basis ELSE 'not_checked' END AS automation_basis
  FROM algo_systems s
  LEFT JOIN algo_coding_confirmations cp ON cp.system_id = s.id AND cp.field = 'policy_area' AND cp.superseded_at IS NULL
  LEFT JOIN algo_coding_confirmations cf ON cf.system_id = s.id AND cf.field = 'function' AND cf.superseded_at IS NULL
  LEFT JOIN algo_coding_confirmations ca ON ca.system_id = s.id AND ca.field = 'automation_level' AND ca.superseded_at IS NULL
  CROSS JOIN LATERAL (SELECT
    cp.id IS NOT NULL AND coalesce(cp.content_hash = s.content_hash OR cp.source_hash = (SELECT algo_source_hash(x) FROM algo_systems x WHERE x.id = s.id), false) AS p,
    cf.id IS NOT NULL AND coalesce(cf.content_hash = s.content_hash OR cf.source_hash = (SELECT algo_source_hash(x) FROM algo_systems x WHERE x.id = s.id), false) AS f,
    ca.id IS NOT NULL AND coalesce(ca.content_hash = s.content_hash OR ca.source_hash = (SELECT algo_source_hash(x) FROM algo_systems x WHERE x.id = s.id), false) AS a) m;
