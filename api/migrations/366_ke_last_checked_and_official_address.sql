-- Knowledge Engine record layer: truthful "last checked" dates and official source addresses (accuracy recheck of
-- 1 Dec 2026, api/data/releases/2026-12-01/accuracy-recheck/code-fixes.md §4). The view ke_records is re-created with the
-- same columns in the same order (CREATE OR REPLACE keeps dependants) and ONE new column at the end, last_verified_basis.
--
--   Law & Standards (records and institutions)
--     last_verified_at  was read from last_verified_at alone, which is filled only for the outcomes verified_primary /
--                       verified_multiple; the other rows have verification_at (the time their verification run reached
--                       its outcome). Now coalesce(last_verified_at, verification_at); the basis says which:
--                       'verified' or 'verification_run' (the outcome is served beside it, so a date next to
--                       "secondary_only" reads as "last checked", never as "verified").
--     source_url        official_url / website; where that is empty, the address of the best OFFICIAL evidence row
--                       (grade A or B) linked to the record, shown with source_type 'evidence grade <grade>'. Secondary
--                       (C, D, E) and ungraded evidence is never shown as the source address: those rows stay empty for
--                       a person. Nothing is copied into intel_records.official_url or intel_institutions.website
--                       (those fields mean "the official text" and "the institution's own site").
--   Incident Map
--     last_verified_at  greatest(last_checked_at, last_reviewed_at) as before; where neither exists (the monthly link
--                       check has not run and no person has marked the case reviewed), the latest retrieval date of
--                       the case's sources, with the basis 'sources_last_read'. The public label for that basis is
--                       "Sources last read", never "verified".
--   The other branches are unchanged; their basis names the column they already used.
-- View only: no table, row or stored value changes.

CREATE OR REPLACE VIEW ke_records AS
SELECT x.record_key, x.subject_type, x.record_id, x.public_id, x.dataset, x.record_type, x.title, x.description, x.country, x.other_countries, x.jurisdiction, x.responsible_institution, x.organisation, x.published_on, x.adopted_on, x.in_force_on, x.source_url, x.source_type, x.source_authority, x.verification_status, x.human_review, x.claim_support, x.classification_confidence, x.research_source, x.submission, x.dims_basis, x.last_verified_at, x.pub_state, x.is_public, x.provenance, x.updated_at,
  aip_ke_evidence_class(x.source_authority, x.human_review, x.claim_support, x.classification_confidence, x.research_source, x.submission) AS evidence_class,
  x.last_verified_basis
FROM (
  -- Law & Standards records
  SELECT 'intel_records:' || r.id::text AS record_key, 'intel_records'::text AS subject_type, r.id::text AS record_id, coalesce(r.public_key, r.id::text) AS public_id,
    'law-and-standards'::text AS dataset, r.kind AS record_type, r.title, coalesce(r.summary, r.scope) AS description, r.country, NULL::text[] AS other_countries, r.country AS jurisdiction,
    inst.name AS responsible_institution, nullif(array_to_string(r.regulated_entities, '; '), '') AS organisation,
    r.published_on, r.adopted_on, coalesce(r.in_force_on, r.applicable_on) AS in_force_on,
    coalesce(nullif(btrim(r.official_url), ''), be.url) AS source_url,
    CASE WHEN nullif(btrim(r.official_url), '') IS NULL AND be.url IS NOT NULL THEN 'evidence grade ' || be.grade WHEN r.evidence_grade IS NOT NULL THEN 'evidence grade ' || r.evidence_grade END AS source_type,
    coalesce(d.sa, CASE r.evidence_grade WHEN 'A' THEN 'tier1_official_primary' WHEN 'B' THEN 'tier2_igo' WHEN 'C' THEN 'tier3_reputable_secondary' WHEN 'D' THEN 'tier3_reputable_secondary' WHEN 'E' THEN 'tier4_other' END) AS source_authority,
    concat_ws(' / ', r.verification_outcome, r.verification) AS verification_status,
    coalesce(d.hr, 'not_reviewed') AS human_review,
    coalesce(d.cs, CASE r.verification_outcome WHEN 'verified_primary' THEN 'supported' WHEN 'verified_multiple' THEN 'supported' WHEN 'secondary_only' THEN 'supported'
      WHEN 'partially_verified' THEN 'partly_supported' WHEN 'outdated' THEN 'partly_supported' WHEN 'contradicted' THEN 'contradicted' WHEN 'unable_to_verify' THEN 'not_stated' ELSE 'not_assessed' END) AS claim_support,
    coalesce(d.cc, CASE WHEN r.analysis_origin IN ('ai', 'mixed') OR r.origin = 'pipeline' THEN 'ai_suggested' END) AS classification_confidence,
    false AS research_source, false AS submission,
    CASE WHEN d.sa IS NOT NULL THEN 'verification dimensions' ELSE 'dataset labels (no dimension rows: record not published)' END AS dims_basis,
    coalesce(r.last_verified_at, r.verification_at) AS last_verified_at, r.state AS pub_state, (p.record_key IS NOT NULL) AS is_public,
    jsonb_build_object('origin', r.origin, 'analysis_origin', r.analysis_origin, 'created_by', r.created_by, 'verified_by_kind', CASE WHEN r.verified_by IS NULL THEN NULL WHEN r.verified_by ~* '^(snapshot|import)|publication$' THEN 'bulk publication' ELSE 'named' END,
      'version', r.version, 'evidence', (SELECT count(*) FROM intel_evidence e WHERE e.record_id = r.id), 'gazette_ref', r.gazette_ref) AS provenance,
    r.updated_at,
    CASE WHEN r.last_verified_at IS NOT NULL THEN 'verified' WHEN r.verification_at IS NOT NULL THEN 'verification_run' END AS last_verified_basis
  FROM intel_records r
  LEFT JOIN intel_institutions inst ON inst.id = r.institution_id
  LEFT JOIN LATERAL (SELECT e.url, e.grade FROM intel_evidence e WHERE e.record_id = r.id AND e.grade IN ('A', 'B') AND nullif(btrim(e.url), '') IS NOT NULL
      ORDER BY e.grade, e.quote_found DESC NULLS LAST, e.id LIMIT 1) be ON true
  LEFT JOIN ke_public_records p ON p.record_key = 'intel_records:' || r.id::text
  LEFT JOIN LATERAL (SELECT max(v.value) FILTER (WHERE v.dimension = 'source_authority') AS sa, max(v.value) FILTER (WHERE v.dimension = 'human_review') AS hr,
      max(v.value) FILTER (WHERE v.dimension = 'claim_support') AS cs, max(v.value) FILTER (WHERE v.dimension = 'classification_confidence') AS cc
    FROM ev_verification v WHERE v.current AND v.subject_type = 'intel_records' AND v.subject_id = r.id::text) d ON true
  WHERE r.deleted_at IS NULL

  UNION ALL
  -- Law & Standards institutions
  SELECT 'intel_institutions:' || i.id::text, 'intel_institutions', i.id::text, i.id::text, 'law-and-standards', 'institution', i.name, i.mandate, i.country, NULL::text[], i.country,
    NULL::text, NULL::text, NULL::text, i.established_on, NULL::text,
    coalesce(nullif(btrim(i.website), ''), be.url), CASE WHEN nullif(btrim(i.website), '') IS NULL AND be.url IS NOT NULL THEN 'evidence grade ' || be.grade END, d.sa, i.verification_outcome, coalesce(d.hr, 'not_reviewed'), coalesce(d.cs, 'not_assessed'), d.cc, false, false,
    CASE WHEN d.sa IS NOT NULL THEN 'verification dimensions' ELSE 'dataset labels (no dimension rows: record not published)' END,
    coalesce(i.last_verified_at, i.verification_at), i.state, (p.record_key IS NOT NULL),
    jsonb_build_object('created_by', i.created_by, 'type', i.type, 'verified_by_kind', CASE WHEN i.verified_by IS NULL THEN NULL WHEN i.verified_by ~* '^(snapshot|import)|publication$' THEN 'bulk publication' ELSE 'named' END),
    i.updated_at,
    CASE WHEN i.last_verified_at IS NOT NULL THEN 'verified' WHEN i.verification_at IS NOT NULL THEN 'verification_run' END
  FROM intel_institutions i
  LEFT JOIN LATERAL (SELECT e.url, e.grade FROM intel_evidence e WHERE e.institution_id = i.id AND e.grade IN ('A', 'B') AND nullif(btrim(e.url), '') IS NOT NULL
      ORDER BY e.grade, e.quote_found DESC NULLS LAST, e.id LIMIT 1) be ON true
  LEFT JOIN ke_public_records p ON p.record_key = 'intel_institutions:' || i.id::text
  LEFT JOIN LATERAL (SELECT max(v.value) FILTER (WHERE v.dimension = 'source_authority') AS sa, max(v.value) FILTER (WHERE v.dimension = 'human_review') AS hr,
      max(v.value) FILTER (WHERE v.dimension = 'claim_support') AS cs, max(v.value) FILTER (WHERE v.dimension = 'classification_confidence') AS cc
    FROM ev_verification v WHERE v.current AND v.subject_type = 'intel_institutions' AND v.subject_id = i.id::text) d ON true
  WHERE i.deleted_at IS NULL

  UNION ALL
  -- Incident Map cases
  SELECT 'im_cases:' || c.id, 'im_cases', c.id, c.id, 'incident-map', 'case', c.title, c.summary, c.country, c.other_countries, coalesce(c.region, c.country),
    auth.name, nullif(concat_ws('; ', c.deployer, c.developer), ''), coalesce(nullif(c.date_key, ''), c.date_start), NULL::text, NULL::text,
    coalesce(c.status_source_url, s.url), s.type,
    coalesce(d.sa, s.tier), 'evidence grade ' || coalesce(c.evidence_grade, '-') || ' / ' || c.state, coalesce(d.hr, 'not_reviewed'), coalesce(d.cs, 'not_assessed'), d.cc,
    (s.tier IS DISTINCT FROM 'tier1_official_primary' AND s.studies > 0 AND s.studies = s.n) AS research_source, false,
    CASE WHEN d.sa IS NOT NULL THEN 'verification dimensions' ELSE 'dataset labels (no dimension rows: record not published)' END,
    coalesce(greatest(c.last_checked_at, c.last_reviewed_at), sr.read_at), c.state, (p.record_key IS NOT NULL),
    jsonb_build_object('collector', c.collector, 'collector_confidence', c.collector_confidence, 'created_by', c.created_by, 'import_snapshot', c.import_snapshot,
      'imported_at', c.imported_at, 'published_by_kind', CASE WHEN c.published_by IS NULL THEN NULL WHEN c.published_by ~* '^(snapshot|import)|publication$' THEN 'bulk publication' ELSE 'named' END, 'sources', s.n),
    c.updated_at,
    CASE WHEN greatest(c.last_checked_at, c.last_reviewed_at) IS NOT NULL THEN 'link_check_or_review' WHEN sr.read_at IS NOT NULL THEN 'sources_last_read' END
  FROM im_cases c
  LEFT JOIN LATERAL (SELECT max(x.retrieved_at) AS read_at FROM im_sources x WHERE x.case_id = c.id) sr ON true
  LEFT JOIN ent_entities auth ON auth.id = c.authority_entity_id
  LEFT JOIN ke_public_records p ON p.record_key = 'im_cases:' || c.id
  LEFT JOIN LATERAL (SELECT (SELECT x.url FROM im_sources x WHERE x.case_id = c.id ORDER BY x.position LIMIT 1) AS url,
      (SELECT x.type FROM im_sources x WHERE x.case_id = c.id ORDER BY x.position LIMIT 1) AS type,
      count(*)::int AS n, count(*) FILTER (WHERE y.type = 'peer_reviewed_study')::int AS studies,
      CASE WHEN bool_or(y.type IN ('court_ruling', 'regulator_decision', 'official_report', 'legislative_record')) THEN 'tier1_official_primary'
           WHEN bool_or(y.type IN ('peer_reviewed_study', 'press', 'ngo_report')) THEN 'tier3_reputable_secondary'
           WHEN bool_or(y.type = 'operator_statement') THEN 'tier4_other' END AS tier
    FROM im_sources y WHERE y.case_id = c.id) s ON true
  LEFT JOIN LATERAL (SELECT max(v.value) FILTER (WHERE v.dimension = 'source_authority') AS sa, max(v.value) FILTER (WHERE v.dimension = 'human_review') AS hr,
      max(v.value) FILTER (WHERE v.dimension = 'claim_support') AS cs, max(v.value) FILTER (WHERE v.dimension = 'classification_confidence') AS cc
    FROM ev_verification v WHERE v.current AND v.subject_type = 'im_cases' AND v.subject_id = c.id) d ON true

  UNION ALL
  -- Algorithm Register entries (each exactly as its official register publishes it)
  SELECT 'algo_systems:' || a.id, 'algo_systems', a.id, a.id, 'algorithm-register', a.kind, coalesce(a.name_en, a.name_original), a.description_original, a.jurisdiction, NULL::text[],
    coalesce(a.subnational_unit, a.jurisdiction), a.public_body, a.developer, a.start_date, a.start_date, NULL::text,
    a.entry_url, 'register:' || a.source_id, d.sa, a.src_status, coalesce(d.hr, 'not_reviewed'), coalesce(d.cs, 'not_assessed'), d.cc, false, false,
    CASE WHEN d.sa IS NOT NULL THEN 'verification dimensions' ELSE 'no dimension rows' END,
    a.retrieved_at, CASE WHEN a.hidden_at IS NOT NULL THEN 'hidden' WHEN a.withdrawn_at IS NOT NULL THEN 'withdrawn_by_source' ELSE 'listed' END, (p.record_key IS NOT NULL),
    jsonb_build_object('source_id', a.source_id, 'source_record_id', a.source_record_id, 'retrieved_at', a.retrieved_at, 'content_hash', a.content_hash, 'first_seen', a.first_seen, 'last_seen', a.last_seen),
    a.updated_at, CASE WHEN a.retrieved_at IS NOT NULL THEN 'register_retrieved' END
  FROM algo_systems a
  LEFT JOIN ke_public_records p ON p.record_key = 'algo_systems:' || a.id
  LEFT JOIN LATERAL (SELECT max(v.value) FILTER (WHERE v.dimension = 'source_authority') AS sa, max(v.value) FILTER (WHERE v.dimension = 'human_review') AS hr,
      max(v.value) FILTER (WHERE v.dimension = 'claim_support') AS cs, max(v.value) FILTER (WHERE v.dimension = 'classification_confidence') AS cc
    FROM ev_verification v WHERE v.current AND v.subject_type = 'algo_systems' AND v.subject_id = a.id) d ON true

  UNION ALL
  -- Observatory records on the shared scaffold (each dataset's own table supplies institution, organisation and dates)
  SELECT 'obs_records:' || o.id, 'obs_records', o.id, o.id, o.dataset, o.record_type, o.title, o.summary, o.country, o.other_countries, coalesce(o.jurisdiction, o.country),
    coalesce(enf.authority_name, ia.authority_name, acc.institution_name, evo.evaluator_name, std.adopting_body_name, nullif(array_to_string(rp.affiliations, '; '), '')),
    coalesce(enf.respondent_name, nullif(concat_ws('; ', evo.developer_name, evo.deployer_name), ''), std.organisation_name, ia.author_name, aim.developer_name),
    coalesce(ia.published_on, evo.published_on, aim.announced_on, rp.published_on, o.date_key), coalesce(enf.decided_on, ia.assessed_on, std.effective_on), NULL::text,
    s.url, s.source_type,
    coalesce(d.sa, s.tier), concat_ws(' / ', o.state, o.approval_basis), coalesce(d.hr, 'not_reviewed'), coalesce(d.cs, 'not_assessed'), d.cc,
    ((s.est > 0 AND s.est = s.est_research) OR o.record_type = 'rp_publications'), (o.origin LIKE 'submission%'),
    CASE WHEN d.sa IS NOT NULL THEN 'verification dimensions' ELSE 'dataset labels (no dimension rows)' END,
    o.last_checked_at, o.state, (p.record_key IS NOT NULL),
    jsonb_build_object('origin', o.origin, 'origin_ref', o.origin_ref, 'created_by_kind', o.created_by_kind, 'approval_basis', o.approval_basis,
      'record_version', o.record_version, 'source_version', o.source_version, 'sources', s.n),
    o.updated_at, CASE WHEN o.last_checked_at IS NOT NULL THEN 'link_check' END
  FROM obs_records o
  LEFT JOIN enf_actions enf ON o.record_type = 'enf_actions' AND enf.id = o.id
  LEFT JOIN ia_assessments ia ON o.record_type = 'ia_assessments' AND ia.id = o.id
  LEFT JOIN acc_mechanisms acc ON o.record_type = 'acc_mechanisms' AND acc.id = o.id
  LEFT JOIN evo_evaluations evo ON o.record_type = 'evo_evaluations' AND evo.id = o.id
  LEFT JOIN std_adoptions std ON o.record_type = 'std_adoptions' AND std.id = o.id
  LEFT JOIN aim_models aim ON o.record_type = 'aim_models' AND aim.id = o.id
  LEFT JOIN rp_publications rp ON o.record_type = 'rp_publications' AND rp.id = o.id
  LEFT JOIN ke_public_records p ON p.record_key = 'obs_records:' || o.id
  LEFT JOIN LATERAL (SELECT
      (SELECT x.url FROM obs_sources x WHERE x.record_id = o.id ORDER BY (x.role = 'establishes_status') DESC, x.position LIMIT 1) AS url,
      (SELECT x.source_type FROM obs_sources x WHERE x.record_id = o.id ORDER BY (x.role = 'establishes_status') DESC, x.position LIMIT 1) AS source_type,
      count(*)::int AS n, count(*) FILTER (WHERE y.role = 'establishes_status')::int AS est,
      count(*) FILTER (WHERE y.role = 'establishes_status' AND y.source_type = 'peer_review')::int AS est_research,
      (SELECT CASE min(z.authority_tier) WHEN 1 THEN 'tier1_official_primary' WHEN 2 THEN 'tier2_igo' WHEN 3 THEN 'tier3_reputable_secondary' WHEN 4 THEN 'tier4_other' END
         FROM obs_sources w JOIN src_sources z ON z.id = w.source_id WHERE w.record_id = o.id) AS tier
    FROM obs_sources y WHERE y.record_id = o.id) s ON true
  LEFT JOIN LATERAL (SELECT max(v.value) FILTER (WHERE v.dimension = 'source_authority') AS sa, max(v.value) FILTER (WHERE v.dimension = 'human_review') AS hr,
      max(v.value) FILTER (WHERE v.dimension = 'claim_support') AS cs, max(v.value) FILTER (WHERE v.dimension = 'classification_confidence') AS cc
    FROM ev_verification v WHERE v.current AND v.subject_type = o.record_type AND v.subject_id = o.id) d ON true

  UNION ALL
  -- Governance Implementation observations (indicator values; the observatory keeps its own approval tables)
  SELECT 'gov_observations:' || g.id::text, 'gov_observations', g.id::text, g.indicator_id || '/' || g.jurisdiction || '/' || g.period, 'governance-implementation', 'observation',
    i.name || ' — ' || g.jurisdiction, coalesce(g.value_text, g.value_code, g.value_number::text, g.value_date, g.value_status), g.jurisdiction, NULL::text[], g.jurisdiction,
    NULL::text, NULL::text, g.as_of, NULL::text, NULL::text,
    g.source_url, g.source_publisher,
    lr.sa,
    concat_ws(' / ', g.review_state, g.confirmation_basis),
    CASE WHEN g.review_state = 'confirmed' AND g.confirmation_basis = 'person' THEN 'individually_reviewed' WHEN g.review_state = 'confirmed' THEN 'bulk_published_no_individual_review' ELSE 'not_reviewed' END,
    CASE WHEN g.review_state = 'confirmed' AND g.confirmation_basis = 'person' THEN 'supported' ELSE 'not_assessed' END,
    NULL::text, false, false,
    CASE WHEN lr.sa IS NOT NULL THEN 'source authority of the Law & Standards record at the same address' ELSE 'source authority not recorded' END,
    g.confirmed_at, g.review_state, (p.record_key IS NOT NULL),
    jsonb_build_object('origin', g.origin, 'indicator_id', g.indicator_id, 'indicator_version', g.indicator_version, 'confirmation_basis', g.confirmation_basis, 'searched_on', g.searched_on),
    g.updated_at, CASE WHEN g.confirmed_at IS NOT NULL THEN 'confirmed' END
  FROM gov_observations g
  JOIN gov_indicators i ON i.id = g.indicator_id
  LEFT JOIN ke_public_records p ON p.record_key = 'gov_observations:' || g.id::text
  LEFT JOIN LATERAL (SELECT v.value AS sa FROM intel_records r JOIN ev_verification v ON v.current AND v.subject_type = 'intel_records' AND v.subject_id = r.id::text AND v.dimension = 'source_authority'
    WHERE g.source_url IS NOT NULL AND r.official_url = g.source_url AND r.deleted_at IS NULL ORDER BY v.value LIMIT 1) lr ON true
) x;
