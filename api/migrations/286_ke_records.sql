-- aipolicy 2.0, Phase 2, WP2.1 — the common record layer of the Knowledge Engine (docs/KNOWLEDGE-ENGINE.md §2;
-- AIPOLICY-2.0-AUDIT.md §7 field mapping; spec Pillar 1 "common data architecture", Pillar 3 "Data quality", Part VIII).
--
--   ke_evidence_classes   the six evidence classes of Pillar 3 / Part VIII, with their definitions (a table, so the wording
--                         can be changed by the owner without touching a rule).
--   aip_ke_evidence_class the ONE rule that gives a record its class, from verification values the platform already keeps
--                         (ev_verification dimensions, migration 048, or the dataset's own labels for records that have no
--                         dimension rows yet). Pure and immutable: the same inputs always give the same class. A record no
--                         rule can classify gets NULL ("not classified"), never a guess. AI output is never "verified".
--   ke_public_records     the public filter of every family in one place (record key + dataset), the same filters the
--                         public routes and GET /v1/datasets use.
--   ke_records            the READ-ONLY UNIFIED VIEW over the five storage families (intel_records + intel_institutions,
--                         im_cases, algo_systems, obs_records, gov_observations) with the Pillar 1 common fields in one
--                         vocabulary. Nothing is copied: the authoritative tables are unchanged and every row is read live.
--
-- The Bias Registry is NOT part of this layer (confidential reports; audit §7 row 2): no reports table is read here.
-- No AI. Additive: no existing table, constraint or row changes.
-- Rollback: DROP VIEW ke_records; DROP VIEW ke_public_records; DROP FUNCTION aip_ke_evidence_class(text,text,text,text,boolean,boolean);
--           DROP TABLE ke_evidence_classes.

CREATE TABLE IF NOT EXISTS ke_evidence_classes (
  code        text PRIMARY KEY,
  position    integer NOT NULL,
  label       text NOT NULL,          -- admin / API label (DRAFT wording: the public site uses none of it before the owner approves)
  definition  text NOT NULL,
  rule        text NOT NULL           -- how the class is derived, in words (mirrors aip_ke_evidence_class)
);
INSERT INTO ke_evidence_classes (code, position, label, definition, rule) VALUES
  ('verified', 1, 'Verified', 'A person reviewed the record individually against its source, and the source supports it.',
   'human review = individually reviewed AND claim-to-source support = supported'),
  ('official_unverified', 2, 'Official, not independently verified', 'Taken from an official source (a government, regulator, court, official register or intergovernmental body); not individually reviewed against that source by a person.',
   'best source authority = tier 1 (official primary) or tier 2 (intergovernmental), and not verified'),
  ('secondary_reporting', 3, 'Secondary reporting', 'Based on press, civil-society or other secondary reporting; not individually verified.',
   'best source authority = tier 3 (reputable secondary) or tier 4 (other), and not verified'),
  ('research_finding', 4, 'Research finding', 'The decisive source is a research publication (a peer-reviewed study); not an official determination.',
   'no official source, and the sources that establish the record are research publications'),
  ('ai_generated_interpretation', 5, 'AI-generated interpretation', 'Classified or summarised with AI assistance, and no source check supports it yet. Never treated as a fact.',
   'classification confidence = AI-suggested AND claim support is neither supported nor partly supported AND not individually reviewed'),
  ('unverified_submission', 6, 'Unverified submission', 'Sent in by a member of the public or an organisation and not yet reviewed by a person.',
   'the record originates from a submission AND not individually reviewed')
ON CONFLICT (code) DO NOTHING;

-- The rule. Inputs are the shared verification vocabulary (migration 048): source_authority, human_review, claim_support,
-- classification_confidence; plus two facts read from the dataset: the decisive source is a research publication, and the
-- record came from a submission. Order matters (first match wins); src/modules/knowledge/records.ts holds the same rule in
-- TypeScript and test/knowledge-engine.test.ts checks that both agree on every combination.
CREATE OR REPLACE FUNCTION aip_ke_evidence_class(authority text, review text, support text, classification text, research boolean, submission boolean)
RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $f$
  SELECT CASE
    WHEN coalesce(submission, false) AND coalesce(review, '') <> 'individually_reviewed' THEN 'unverified_submission'
    WHEN review = 'individually_reviewed' AND support = 'supported' THEN 'verified'
    WHEN classification = 'ai_suggested' AND coalesce(support, 'not_assessed') NOT IN ('supported', 'partly_supported') AND coalesce(review, '') <> 'individually_reviewed' THEN 'ai_generated_interpretation'
    WHEN coalesce(research, false) THEN 'research_finding'
    WHEN authority IN ('tier1_official_primary', 'tier2_igo') THEN 'official_unverified'
    WHEN authority IN ('tier3_reputable_secondary', 'tier4_other') THEN 'secondary_reporting'
    ELSE NULL
  END
$f$;

-- ------------------------------------------------------------------ the public filter, one place
-- record_key = '<subject_type>:<id>' (the same ends as rel_all / rel_end_types; gov_observations is new here).
CREATE OR REPLACE VIEW ke_public_records AS
  SELECT 'intel_records:' || r.id::text AS record_key, 'intel_records'::text AS subject_type, r.id::text AS record_id, 'law-and-standards'::text AS dataset
    FROM intel_records r JOIN ds_datasets d ON d.id = 'law-and-standards' AND d.public AND d.status <> 'planned'
    WHERE r.state = 'published' AND r.deleted_at IS NULL AND r.merged_into IS NULL
  UNION ALL
  SELECT 'intel_institutions:' || i.id::text, 'intel_institutions', i.id::text, 'law-and-standards'
    FROM intel_institutions i JOIN ds_datasets d ON d.id = 'law-and-standards' AND d.public AND d.status <> 'planned'
    WHERE i.state = 'published' AND i.deleted_at IS NULL
  UNION ALL
  SELECT 'im_cases:' || c.id, 'im_cases', c.id, 'incident-map'
    FROM im_cases c JOIN ds_datasets d ON d.id = 'incident-map' AND d.public AND d.status <> 'planned'
    WHERE c.state = 'published' AND c.merged_into IS NULL
  UNION ALL
  SELECT 'algo_systems:' || a.id, 'algo_systems', a.id, 'algorithm-register'
    FROM algo_systems a JOIN ds_datasets d ON d.id = 'algorithm-register' AND d.public AND d.status <> 'planned'
    WHERE a.hidden_at IS NULL AND a.withdrawn_at IS NULL
  UNION ALL
  SELECT 'obs_records:' || o.id, 'obs_records', o.id, o.dataset
    FROM obs_records o JOIN ds_datasets d ON d.id = o.dataset AND d.public AND d.status = 'in_development'
    WHERE o.state = 'published'
  UNION ALL
  SELECT 'gov_observations:' || g.id::text, 'gov_observations', g.id::text, 'governance-implementation'
    FROM gov_public_observations g JOIN ds_datasets d ON d.id = 'governance-implementation' AND d.public;

-- ------------------------------------------------------------------ the unified view
-- Columns (every family gives all of them, NULL where it has no such field):
--   record_key, subject_type, record_id, public_id, dataset, record_type, title, description, country, other_countries,
--   jurisdiction, responsible_institution, organisation, published_on, adopted_on, in_force_on, source_url, source_type
--   (the dataset's own source label, verbatim), source_authority (shared tier vocabulary), verification_status (the
--   dataset's own label, verbatim), human_review, claim_support, classification_confidence, research_source, submission,
--   dims_basis ('verification dimensions' or the fallback used), last_verified_at, pub_state, is_public, provenance (jsonb),
--   updated_at, evidence_class.
-- Related records: rel_all + ke_edges (graph API); history: rec_versions / obs_history / gov_observation_versions (record
-- meta API). They are not columns here, so that a scan of this view stays cheap.
CREATE OR REPLACE VIEW ke_records AS
SELECT x.*, aip_ke_evidence_class(x.source_authority, x.human_review, x.claim_support, x.classification_confidence, x.research_source, x.submission) AS evidence_class
FROM (
  -- Law & Standards records
  SELECT 'intel_records:' || r.id::text AS record_key, 'intel_records'::text AS subject_type, r.id::text AS record_id, coalesce(r.public_key, r.id::text) AS public_id,
    'law-and-standards'::text AS dataset, r.kind AS record_type, r.title, coalesce(r.summary, r.scope) AS description, r.country, NULL::text[] AS other_countries, r.country AS jurisdiction,
    inst.name AS responsible_institution, nullif(array_to_string(r.regulated_entities, '; '), '') AS organisation,
    r.published_on, r.adopted_on, coalesce(r.in_force_on, r.applicable_on) AS in_force_on,
    r.official_url AS source_url, CASE WHEN r.evidence_grade IS NOT NULL THEN 'evidence grade ' || r.evidence_grade END AS source_type,
    coalesce(d.sa, CASE r.evidence_grade WHEN 'A' THEN 'tier1_official_primary' WHEN 'B' THEN 'tier2_igo' WHEN 'C' THEN 'tier3_reputable_secondary' WHEN 'D' THEN 'tier3_reputable_secondary' WHEN 'E' THEN 'tier4_other' END) AS source_authority,
    concat_ws(' / ', r.verification_outcome, r.verification) AS verification_status,
    coalesce(d.hr, 'not_reviewed') AS human_review,
    coalesce(d.cs, CASE r.verification_outcome WHEN 'verified_primary' THEN 'supported' WHEN 'verified_multiple' THEN 'supported' WHEN 'secondary_only' THEN 'supported'
      WHEN 'partially_verified' THEN 'partly_supported' WHEN 'outdated' THEN 'partly_supported' WHEN 'contradicted' THEN 'contradicted' WHEN 'unable_to_verify' THEN 'not_stated' ELSE 'not_assessed' END) AS claim_support,
    coalesce(d.cc, CASE WHEN r.analysis_origin IN ('ai', 'mixed') OR r.origin = 'pipeline' THEN 'ai_suggested' END) AS classification_confidence,
    false AS research_source, false AS submission,
    CASE WHEN d.sa IS NOT NULL THEN 'verification dimensions' ELSE 'dataset labels (no dimension rows: record not published)' END AS dims_basis,
    r.last_verified_at, r.state AS pub_state, (p.record_key IS NOT NULL) AS is_public,
    jsonb_build_object('origin', r.origin, 'analysis_origin', r.analysis_origin, 'created_by', r.created_by, 'verified_by_kind', CASE WHEN r.verified_by IS NULL THEN NULL WHEN r.verified_by ~* '^(snapshot|import)|publication$' THEN 'bulk publication' ELSE 'named' END,
      'version', r.version, 'evidence', (SELECT count(*) FROM intel_evidence e WHERE e.record_id = r.id), 'gazette_ref', r.gazette_ref) AS provenance,
    r.updated_at
  FROM intel_records r
  LEFT JOIN intel_institutions inst ON inst.id = r.institution_id
  LEFT JOIN ke_public_records p ON p.record_key = 'intel_records:' || r.id::text
  LEFT JOIN LATERAL (SELECT max(v.value) FILTER (WHERE v.dimension = 'source_authority') AS sa, max(v.value) FILTER (WHERE v.dimension = 'human_review') AS hr,
      max(v.value) FILTER (WHERE v.dimension = 'claim_support') AS cs, max(v.value) FILTER (WHERE v.dimension = 'classification_confidence') AS cc
    FROM ev_verification v WHERE v.current AND v.subject_type = 'intel_records' AND v.subject_id = r.id::text) d ON true
  WHERE r.deleted_at IS NULL

  UNION ALL
  -- Law & Standards institutions
  SELECT 'intel_institutions:' || i.id::text, 'intel_institutions', i.id::text, i.id::text, 'law-and-standards', 'institution', i.name, i.mandate, i.country, NULL::text[], i.country,
    NULL::text, NULL::text, NULL::text, i.established_on, NULL::text,
    i.website, NULL::text, d.sa, i.verification_outcome, coalesce(d.hr, 'not_reviewed'), coalesce(d.cs, 'not_assessed'), d.cc, false, false,
    CASE WHEN d.sa IS NOT NULL THEN 'verification dimensions' ELSE 'dataset labels (no dimension rows: record not published)' END,
    i.last_verified_at, i.state, (p.record_key IS NOT NULL),
    jsonb_build_object('created_by', i.created_by, 'type', i.type, 'verified_by_kind', CASE WHEN i.verified_by IS NULL THEN NULL WHEN i.verified_by ~* '^(snapshot|import)|publication$' THEN 'bulk publication' ELSE 'named' END),
    i.updated_at
  FROM intel_institutions i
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
    greatest(c.last_checked_at, c.last_reviewed_at), c.state, (p.record_key IS NOT NULL),
    jsonb_build_object('collector', c.collector, 'collector_confidence', c.collector_confidence, 'created_by', c.created_by, 'import_snapshot', c.import_snapshot,
      'imported_at', c.imported_at, 'published_by_kind', CASE WHEN c.published_by IS NULL THEN NULL WHEN c.published_by ~* '^(snapshot|import)|publication$' THEN 'bulk publication' ELSE 'named' END, 'sources', s.n),
    c.updated_at
  FROM im_cases c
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
    a.updated_at
  FROM algo_systems a
  LEFT JOIN ke_public_records p ON p.record_key = 'algo_systems:' || a.id
  LEFT JOIN LATERAL (SELECT max(v.value) FILTER (WHERE v.dimension = 'source_authority') AS sa, max(v.value) FILTER (WHERE v.dimension = 'human_review') AS hr,
      max(v.value) FILTER (WHERE v.dimension = 'claim_support') AS cs, max(v.value) FILTER (WHERE v.dimension = 'classification_confidence') AS cc
    FROM ev_verification v WHERE v.current AND v.subject_type = 'algo_systems' AND v.subject_id = a.id) d ON true

  UNION ALL
  -- Observatory records on the shared scaffold (each dataset's own table supplies institution, organisation and dates)
  SELECT 'obs_records:' || o.id, 'obs_records', o.id, o.id, o.dataset, o.record_type, o.title, o.summary, o.country, o.other_countries, coalesce(o.jurisdiction, o.country),
    coalesce(enf.authority_name, ia.authority_name, acc.institution_name, evo.evaluator_name, std.adopting_body_name),
    coalesce(enf.respondent_name, nullif(concat_ws('; ', evo.developer_name, evo.deployer_name), ''), std.organisation_name, ia.author_name),
    coalesce(ia.published_on, evo.published_on, o.date_key), coalesce(enf.decided_on, ia.assessed_on, std.effective_on), NULL::text,
    s.url, s.source_type,
    coalesce(d.sa, s.tier), concat_ws(' / ', o.state, o.approval_basis), coalesce(d.hr, 'not_reviewed'), coalesce(d.cs, 'not_assessed'), d.cc,
    (s.est > 0 AND s.est = s.est_research), (o.origin LIKE 'submission%'),
    CASE WHEN d.sa IS NOT NULL THEN 'verification dimensions' ELSE 'dataset labels (no dimension rows)' END,
    o.last_checked_at, o.state, (p.record_key IS NOT NULL),
    jsonb_build_object('origin', o.origin, 'origin_ref', o.origin_ref, 'created_by_kind', o.created_by_kind, 'approval_basis', o.approval_basis,
      'record_version', o.record_version, 'source_version', o.source_version, 'sources', s.n),
    o.updated_at
  FROM obs_records o
  LEFT JOIN enf_actions enf ON o.record_type = 'enf_actions' AND enf.id = o.id
  LEFT JOIN ia_assessments ia ON o.record_type = 'ia_assessments' AND ia.id = o.id
  LEFT JOIN acc_mechanisms acc ON o.record_type = 'acc_mechanisms' AND acc.id = o.id
  LEFT JOIN evo_evaluations evo ON o.record_type = 'evo_evaluations' AND evo.id = o.id
  LEFT JOIN std_adoptions std ON o.record_type = 'std_adoptions' AND std.id = o.id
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
    g.updated_at
  FROM gov_observations g
  JOIN gov_indicators i ON i.id = g.indicator_id
  LEFT JOIN ke_public_records p ON p.record_key = 'gov_observations:' || g.id::text
  LEFT JOIN LATERAL (SELECT v.value AS sa FROM intel_records r JOIN ev_verification v ON v.current AND v.subject_type = 'intel_records' AND v.subject_id = r.id::text AND v.dimension = 'source_authority'
    WHERE g.source_url IS NOT NULL AND r.official_url = g.source_url AND r.deleted_at IS NULL ORDER BY v.value LIMIT 1) lr ON true
) x;
