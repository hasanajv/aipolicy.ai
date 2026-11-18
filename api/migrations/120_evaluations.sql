-- M3.13: AI System Evaluation & Audit Observatory (brief §4.7; data-architecture.md §10.2 row 7; docs/EVALUATIONS.md).
--
-- The fourth observatory on the shared scaffold (066). Common columns live in obs_records (record_type 'evo_evaluations');
-- this table holds the columns of one evaluation: a test, audit, peer review, red-teaming exercise or benchmark study of an
-- AI system or model, published by an AI safety or security institute, a regulator, a public auditor, a public body, an
-- independent auditor, a standards body, researchers or civil society. The migration plan's `evo_results` is not a
-- separate table: results are quoted as the report states them (results_*, findings_*, outcome_*), never re-computed, so
-- nothing is stored that could be compared across incompatible metrics. Reports are sources (obs_sources → doc_documents),
-- organisations and systems are entity mentions (ent_mentions).
--
-- THE RULES, enforced here as well as in code and on every screen:
--   * A result applies only to the version, configuration and date tested. A result (results, findings or a stated
--     outcome) can be recorded only once the record says, for each of the three, what the report states or that it does
--     not state it (evo_result_bound_to_scope); each stated scope has its text and its source (evo_scope_quoted).
--   * A pass/fail, score or rating is never inferred: it is stored only as the report states it, verbatim, with the report
--     as its source, checked by a person (evo_outcome_never_inferred).
--   * Who performed the evaluation and whether it is independent are stated with a source, never assumed
--     (evo_evaluator_has_its_source, evo_independence_has_its_source).
--   * An evaluation by the developer of the system is labelled as self-reported (evo_self_report_labelled): an evaluator of
--     kind "developer", or the same organisation as the developer (same entity or same name), is self-reported, and a
--     self-reported evaluation is never "independent".
--   * The contents (methodology, benchmark, sample, population, task, groups, results, findings, limitations, statistical
--     uncertainty, replication) are each either stated — the text as published, with its source — or not stated in the
--     report. Never inferred (evo_contents_never_inferred).
--   * A report is "published" only with its address; an address only for a published report or summary.
--   * Our own words never say that a system is safe, secure, compliant, lawful, fair or unbiased (trigger
--     evo_never_certifies on the dataset's own obs_records rows).
-- Links to Algorithm Register entries, procurement records and impact assessments are PROPOSED (two signals), confirmed by
-- a person (obs_links_confirmed_by_a_person, migration 075).

CREATE TABLE IF NOT EXISTS evo_evaluations (
  id                        text PRIMARY KEY REFERENCES obs_records(id) ON DELETE CASCADE,
  evaluation_type           text CHECK (evaluation_type IN ('pre_deployment_test','post_deployment_test','audit','peer_review','red_teaming','benchmark_study','conformity_test',
                                                            'research_study','regulatory_test','other','not_stated')),
  type_basis                text CHECK (type_basis IN ('stated_by_source','keyword_rule','person')),
  category                  text CHECK (category IN ('bias_fairness','disparate_performance','robustness','explainability','safety','security','privacy','reliability','accessibility',
                                                     'human_oversight','sector_performance','other','not_stated')),
  category_basis            text CHECK (category_basis IN ('stated_by_source','keyword_rule','person')),
  other_categories          text[] NOT NULL DEFAULT '{}',
  -- what was evaluated
  system_name               text,          -- the system or model as the report names it
  system_entity_id          text REFERENCES ent_entities(id) ON DELETE SET NULL,
  system_kind               text CHECK (system_kind IN ('ai_model','ai_system','public_sector_algorithm','not_stated')),
  developer_name            text,          -- the developer of the system, as a source names it
  developer_entity_id       text REFERENCES ent_entities(id) ON DELETE SET NULL,
  developer_source          text,
  deployer_name             text,          -- the organisation that uses the system (a public body), where the report concerns one
  deployer_entity_id        text REFERENCES ent_entities(id) ON DELETE SET NULL,
  -- the scope of the test: a result applies only to this version, configuration and period
  version_status            text CHECK (version_status IN ('stated','not_stated')),
  version_tested            text,
  version_source            text,
  configuration_status      text CHECK (configuration_status IN ('stated','not_stated')),
  configuration_tested      text,          -- e.g. access given, mitigations on or off, settings, deployment context
  configuration_source      text,
  tested_status             text CHECK (tested_status IN ('stated','not_stated')),
  tested_from               text,          -- YYYY, YYYY-MM or YYYY-MM-DD as the report states it
  tested_to                 text,
  tested_source             text,
  -- who performed it and whether it is independent
  evaluator_name            text,
  evaluator_entity_id       text REFERENCES ent_entities(id) ON DELETE SET NULL,
  evaluator_kind            text CHECK (evaluator_kind IN ('ai_safety_institute','regulator','public_auditor','public_body','independent_auditor','academic','standards_body',
                                                           'civil_society','developer','other')),
  evaluator_source          text,
  evaluator_basis           text CHECK (evaluator_basis IN ('stated_by_source','person')),
  independence              text NOT NULL DEFAULT 'not_stated' CHECK (independence IN ('independent_stated','commissioned','joint_with_developer','self_reported_by_developer',
                                                                                          'internal_to_deployer','not_stated')),
  independence_text         text,          -- what the source says about independence, quoted
  independence_source       text,
  -- the publication
  publisher_name            text,
  publisher_entity_id       text REFERENCES ent_entities(id) ON DELETE SET NULL,
  published_on              text,
  report_title              text,
  report_url                text,
  report_availability       text NOT NULL DEFAULT 'not_stated' CHECK (report_availability IN ('published','summary_published','referenced_not_published','on_request','not_published','not_stated')),
  report_language           text,
  -- a pass/fail, score or rating only as the report states it
  outcome_stated            text,          -- verbatim, e.g. "did not meet the threshold"; never computed
  outcome_scheme            text,
  outcome_source            text,
  outcome_basis             text CHECK (outcome_basis IN ('checked_in_document')),
  -- contents, quoted or not stated
  methodology_status        text CHECK (methodology_status IN ('stated','not_stated')),  methodology_text  text, methodology_source  text,
  benchmark_status          text CHECK (benchmark_status IN ('stated','not_stated')),    benchmark_text    text, benchmark_source    text,
  sample_status             text CHECK (sample_status IN ('stated','not_stated')),       sample_text       text, sample_source       text,
  population_status         text CHECK (population_status IN ('stated','not_stated')),   population_text   text, population_source   text,
  task_status               text CHECK (task_status IN ('stated','not_stated')),         task_text         text, task_source         text,
  groups_status             text CHECK (groups_status IN ('stated','not_stated')),       groups_text       text, groups_source       text,
  results_status            text CHECK (results_status IN ('stated','not_stated')),      results_text      text, results_source      text,
  findings_status           text CHECK (findings_status IN ('stated','not_stated')),     findings_text     text, findings_source     text,
  limitations_status        text CHECK (limitations_status IN ('stated','not_stated')),  limitations_text  text, limitations_source  text,
  uncertainty_status        text CHECK (uncertainty_status IN ('stated','not_stated')),  uncertainty_text  text, uncertainty_source  text,
  replication_status        text CHECK (replication_status IN ('stated','not_stated')),  replication_text  text, replication_source  text,
  sector                    text CHECK (sector IN ('health','welfare','employment','education','migration','policing_justice','finance','tax','insurance','housing','public_administration',
                                                   'transport','defence','research','general_purpose','other','not_stated')),
  status_as_of              text,
  selection_basis           text,          -- internal: which rule created a candidate (register seed, collection)

  -- each scope item: stated text with its source, or not stated without text
  CONSTRAINT evo_scope_quoted CHECK (
        (version_status IS DISTINCT FROM 'stated' AND version_tested IS NULL OR version_status = 'stated' AND version_tested IS NOT NULL AND version_source IS NOT NULL)
    AND (configuration_status IS DISTINCT FROM 'stated' AND configuration_tested IS NULL OR configuration_status = 'stated' AND configuration_tested IS NOT NULL AND configuration_source IS NOT NULL)
    AND (tested_status IS DISTINCT FROM 'stated' AND tested_from IS NULL AND tested_to IS NULL OR tested_status = 'stated' AND coalesce(tested_from, tested_to) IS NOT NULL AND tested_source IS NOT NULL)),
  -- a result applies only to the version, configuration and date tested: no result before the scope has been answered
  CONSTRAINT evo_result_bound_to_scope CHECK (
        (outcome_stated IS NULL AND results_status IS DISTINCT FROM 'stated' AND findings_status IS DISTINCT FROM 'stated')
     OR (version_status IS NOT NULL AND configuration_status IS NOT NULL AND tested_status IS NOT NULL)),
  -- a pass/fail, score or rating only as stated, with its source and a person's check; never one of them without the others
  CONSTRAINT evo_outcome_never_inferred CHECK (
        (outcome_stated IS NULL AND outcome_scheme IS NULL AND outcome_source IS NULL AND outcome_basis IS NULL)
     OR (outcome_stated IS NOT NULL AND outcome_source IS NOT NULL AND outcome_basis IS NOT NULL)),
  -- who performed it: only with the source that says so
  CONSTRAINT evo_evaluator_has_its_source CHECK ((evaluator_name IS NULL AND evaluator_entity_id IS NULL AND evaluator_kind IS NULL) OR evaluator_source IS NOT NULL),
  CONSTRAINT evo_independence_has_its_source CHECK (independence = 'not_stated' AND independence_text IS NULL OR independence <> 'not_stated' AND independence_source IS NOT NULL),
  CONSTRAINT evo_developer_has_its_source CHECK ((developer_name IS NULL AND developer_entity_id IS NULL) OR developer_source IS NOT NULL),
  -- an evaluation by the developer is self-reported, and labelled so; a self-report is never independent
  CONSTRAINT evo_self_report_labelled CHECK (
        (evaluator_kind IS DISTINCT FROM 'developer' OR independence = 'self_reported_by_developer')
    AND NOT (evaluator_entity_id IS NOT NULL AND evaluator_entity_id = developer_entity_id AND independence <> 'self_reported_by_developer')
    AND NOT (evaluator_name IS NOT NULL AND developer_name IS NOT NULL AND aip_fold(btrim(evaluator_name)) = aip_fold(btrim(developer_name)) AND independence <> 'self_reported_by_developer')),
  -- a report is published only with its address; an address only for a published report or summary
  CONSTRAINT evo_report_with_address CHECK ((report_availability IN ('published','summary_published')) = (report_url IS NOT NULL)),
  -- contents: stated text with its source, or "not stated" without text; never a text without the status
  CONSTRAINT evo_contents_never_inferred CHECK (
        (methodology_status IS DISTINCT FROM 'stated' AND methodology_text IS NULL OR methodology_status = 'stated' AND methodology_text IS NOT NULL AND methodology_source IS NOT NULL)
    AND (benchmark_status IS DISTINCT FROM 'stated' AND benchmark_text IS NULL OR benchmark_status = 'stated' AND benchmark_text IS NOT NULL AND benchmark_source IS NOT NULL)
    AND (sample_status IS DISTINCT FROM 'stated' AND sample_text IS NULL OR sample_status = 'stated' AND sample_text IS NOT NULL AND sample_source IS NOT NULL)
    AND (population_status IS DISTINCT FROM 'stated' AND population_text IS NULL OR population_status = 'stated' AND population_text IS NOT NULL AND population_source IS NOT NULL)
    AND (task_status IS DISTINCT FROM 'stated' AND task_text IS NULL OR task_status = 'stated' AND task_text IS NOT NULL AND task_source IS NOT NULL)
    AND (groups_status IS DISTINCT FROM 'stated' AND groups_text IS NULL OR groups_status = 'stated' AND groups_text IS NOT NULL AND groups_source IS NOT NULL)
    AND (results_status IS DISTINCT FROM 'stated' AND results_text IS NULL OR results_status = 'stated' AND results_text IS NOT NULL AND results_source IS NOT NULL)
    AND (findings_status IS DISTINCT FROM 'stated' AND findings_text IS NULL OR findings_status = 'stated' AND findings_text IS NOT NULL AND findings_source IS NOT NULL)
    AND (limitations_status IS DISTINCT FROM 'stated' AND limitations_text IS NULL OR limitations_status = 'stated' AND limitations_text IS NOT NULL AND limitations_source IS NOT NULL)
    AND (uncertainty_status IS DISTINCT FROM 'stated' AND uncertainty_text IS NULL OR uncertainty_status = 'stated' AND uncertainty_text IS NOT NULL AND uncertainty_source IS NOT NULL)
    AND (replication_status IS DISTINCT FROM 'stated' AND replication_text IS NULL OR replication_status = 'stated' AND replication_text IS NOT NULL AND replication_source IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS evo_evaluations_type_idx ON evo_evaluations (evaluation_type);
CREATE INDEX IF NOT EXISTS evo_evaluations_category_idx ON evo_evaluations (category);
CREATE INDEX IF NOT EXISTS evo_evaluations_system_idx ON evo_evaluations (system_entity_id);
CREATE INDEX IF NOT EXISTS evo_evaluations_evaluator_idx ON evo_evaluations (evaluator_entity_id);
CREATE INDEX IF NOT EXISTS evo_evaluations_deployer_idx ON evo_evaluations (deployer_entity_id);

-- Our own words never certify. The observatory's own title and summary of an evaluation may not say that a system "is
-- safe", "was found compliant", "certified as fair" …; a report's own conclusion can only be quoted, with its source
-- (findings_text, outcome_stated). "found not safe" and "not shown to be fair" are allowed. Only the dataset's own rows
-- are checked; every other observatory is untouched. Word boundaries \m \M work in PGlite and PostgreSQL.
CREATE OR REPLACE FUNCTION evo_never_certifies() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.dataset = 'evaluations' AND (coalesce(NEW.title, '') || ' ' || coalesce(NEW.summary, '')) ~*
     '\m(is|are|was|were|be|been|being|deemed|found|confirmed|proven|shown|declared|certified|rated|judged)\s+(to\s+be\s+|as\s+)?(safe|secure|compliant|lawful|legal|fair|unbiased|bias-free|trustworthy|non-discriminatory)\M'
  THEN
    RAISE EXCEPTION 'An evaluation result applies only to the version, configuration and date tested; our own words never say that a system is safe, secure, compliant, lawful or fair. Quote the report''s own finding instead. (evo_never_certifies)'
      USING ERRCODE = '23514', CONSTRAINT = 'evo_never_certifies';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS evo_never_certifies ON obs_records;
CREATE TRIGGER evo_never_certifies BEFORE INSERT OR UPDATE OF title, summary ON obs_records
  FOR EACH ROW WHEN (NEW.dataset = 'evaluations') EXECUTE FUNCTION evo_never_certifies();

-- ------------------------------------------------------------------ shared layers, extended additively
-- The record type joins the lists of record versions, verification dimensions, reader downloads and the search index.
-- Each list is read from its constraint and extended, so values added by another migration in the meantime are kept
-- (the same block as migrations 075 and 105).
DO $$
DECLARE t record; def text; vals text[];
BEGIN
  FOR t IN SELECT * FROM (VALUES ('rec_versions','subject_type','evo_evaluations'), ('ev_verification','subject_type','evo_evaluations'),
      ('reader_downloads','database','evaluations'), ('search_documents','doc_type','evaluations')) AS v(tbl, col, val) LOOP
    SELECT pg_get_constraintdef(c.oid) INTO def FROM pg_constraint c WHERE c.conrelid = t.tbl::regclass AND c.contype = 'c' AND pg_get_constraintdef(c.oid) LIKE '%' || t.col || '%' LIMIT 1;
    IF def IS NOT NULL AND position(quote_literal(t.val) IN def) = 0 THEN
      SELECT array_agg(DISTINCT v ORDER BY v) INTO vals FROM (
        SELECT m[1] AS v FROM regexp_matches(def, '''([a-z_-]+)''::text', 'g') AS m
        UNION SELECT btrim(x, ' "') FROM unnest(string_to_array(substring(def from '''\{([^}]*)\}'''), ',')) AS x) y WHERE v IS NOT NULL AND v <> '';
      EXECUTE (SELECT 'ALTER TABLE ' || t.tbl || ' DROP CONSTRAINT ' || quote_ident(c.conname) FROM pg_constraint c
        WHERE c.conrelid = t.tbl::regclass AND c.contype = 'c' AND pg_get_constraintdef(c.oid) LIKE '%' || t.col || '%' LIMIT 1);
      EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (%I = ANY (%L::text[]))', t.tbl, t.tbl || '_' || t.col || '_check', t.col, array_append(vals, t.val));
    END IF;
  END LOOP;
END $$;

-- Related records (obs_links): an evaluation EVALUATES a system of the Algorithm Register (stored on the evaluation); it
-- RELATES_TO a procurement record or an impact assessment (stored on the evaluation). The relation list is read from its
-- constraint and extended, so values added elsewhere are kept. Proposed only; a person confirms.
DO $$
DECLARE def text; vals text[];
BEGIN
  SELECT pg_get_constraintdef(c.oid) INTO def FROM pg_constraint c WHERE c.conrelid = 'obs_links'::regclass AND c.conname = 'obs_links_relation_check';
  IF def IS NOT NULL AND position('''EVALUATES''' IN def) = 0 THEN
    -- both forms: IN ('A','B') (migration 075) and = ANY ('{A,B}'::text[]) (migration 105)
    SELECT array_agg(DISTINCT v ORDER BY v) INTO vals FROM (
      SELECT m[1] AS v FROM regexp_matches(def, '''([A-Z_]+)''', 'g') AS m
      UNION SELECT btrim(x, ' "') FROM unnest(string_to_array(substring(def from '''\{([^}]*)\}'''), ',')) AS x) y WHERE v IS NOT NULL AND v <> '';
    IF vals IS NULL OR NOT ('RELATES_TO' = ANY (vals)) THEN RAISE EXCEPTION 'obs_links_relation_check could not be read: %', def; END IF;
    ALTER TABLE obs_links DROP CONSTRAINT obs_links_relation_check;
    EXECUTE format('ALTER TABLE obs_links ADD CONSTRAINT obs_links_relation_check CHECK (relation = ANY (%L::text[]))', array_append(vals, 'EVALUATES'));
  END IF;
END $$;

-- The dataset leaves 'planned' (admin workspace, API and unlisted pages exist) but stays NOT public: not listed by
-- GET /v1/datasets, pages not linked, until the owner approves their wording and the listing (migration-plan M3.16
-- [COPY]). Licence and citation per the owner's decision of 18 Nov 2026 (CC BY 4.0 for aipolicy's own work); reports keep
-- their own terms.
UPDATE ds_datasets SET status = 'in_development', public = false,
  update_frequency = 'weekly',
  licence = coalesce(licence, 'CC-BY-4.0'), licence_name = coalesce(licence_name, 'Creative Commons Attribution 4.0 International'),
  licence_url = coalesce(licence_url, 'https://creativecommons.org/licenses/by/4.0/'),
  licence_scope = coalesce(licence_scope, $t$aipolicy's own work in this observatory (summaries, classifications, structure and codebook) is available under CC BY 4.0 — reuse with credit to aipolicy. Evaluation reports remain their publishers' and keep their own terms; see Sources.$t$),
  citation = coalesce(citation, $t$aipolicy ({year}). AI System Evaluation & Audit Observatory, {edition}. A Swiss-based research project. https://aipolicy.ai/evaluations/ (accessed {accessed}).$t$),
  methodology_url = coalesce(methodology_url, '/evaluations/methodology/'), page_url = coalesce(page_url, '/evaluations/'), api_url = coalesce(api_url, '/v1/evaluations'),
  record_unit = 'evaluation', updated_by = 'migration 120', updated_at = now()
WHERE id = 'evaluations' AND status = 'planned';
