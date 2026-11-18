-- M3.9: AI Impact Assessment Registry (brief §4.5; data-architecture.md §10.2 row 5; docs/IMPACT-ASSESSMENTS.md).
--
-- The third observatory on the shared scaffold (066). Common columns live in obs_records (record_type 'ia_assessments');
-- this table holds the columns of one assessment: an algorithmic impact assessment (Canada AIA), a fundamental-rights
-- impact assessment (EU AI Act Art. 27; NL IAMA), a DPIA or privacy impact assessment about an AI system, an equality or
-- human-rights assessment, a public-sector AI risk assessment, conformity documentation, an independent audit or an
-- accountability report. The migration plan's `ia_assessments` is this one table; the documents are sources
-- (obs_sources → doc_documents), the organisations are entity mentions (ent_mentions).
--
-- THE RULES, enforced here as well as in code and on every screen:
--   * An assessment documents; it never certifies. Its existence is not proof that a system is lawful, safe, fair or
--     compliant. The registry's own words (title, summary) may not say so (trigger ia_documents_never_certifies); the
--     document's own conclusion can only be QUOTED, with its source (ia_conclusion_quoted_with_source).
--   * A risk or impact level is never inferred. It is stored only as the document states it, with the document as its
--     source and the basis on which we hold it (ia_risk_level_never_inferred): "checked in the document" (a person) or
--     "copied from the Algorithm Register's extraction" (a blocking checklist item until a person checks it).
--   * A planned or required assessment is not a completed one. An assessment date, a risk level and a conclusion exist
--     only for a completed assessment (ia_planned_is_not_completed); any stated status needs the source that states it
--     (ia_status_has_its_source).
--   * The contents (risks assessed, affected groups, consultation, mitigation, human oversight, monitoring) are each
--     either stated — the text as published, with its source — or not stated in the document. Never inferred.
--   * A document is "published" only with its address; an address only for a published document or summary.
--   * An independent reviewer only with the source that names them.
-- Links to Algorithm Register entries and to procurement records are PROPOSED (two signals), confirmed by a person
-- (obs_links_confirmed_by_a_person, migration 075).

CREATE TABLE IF NOT EXISTS ia_assessments (
  id                       text PRIMARY KEY REFERENCES obs_records(id) ON DELETE CASCADE,
  assessment_type          text CHECK (assessment_type IN ('algorithmic_impact','fundamental_rights','dpia','privacy_impact','equality','human_rights','ethics','risk_assessment',
                                                           'conformity','independent_audit','accountability_report','other','not_stated')),
  type_basis               text CHECK (type_basis IN ('stated_by_source','keyword_rule','person')),
  legal_framework          text CHECK (legal_framework IN ('eu_ai_act_art27','eu_ai_act_conformity','gdpr_art35','uk_gdpr_art35','ca_directive_adm','us_omb_ai_memo','us_e_government_act_208',
                                                           'uk_equality_duty','national_guidance','other','none_stated')),
  legal_framework_detail   text,          -- as the document names it, e.g. "Directive on Automated Decision-Making, s. 6.1"
  completion_status        text NOT NULL DEFAULT 'not_stated' CHECK (completion_status IN ('planned','required','in_progress','completed','not_stated')),
  completion_basis         text CHECK (completion_basis IN ('stated_by_source','person')),
  completion_source_url    text,          -- the source that states the status (planned, required, in progress, completed)
  assessed_on              text,          -- YYYY, YYYY-MM or YYYY-MM-DD: the date of the completed assessment as the document states it
  published_on             text,          -- the date the document (or the dataset holding it) was published
  authority_name           text,          -- the organisation responsible for the system (deployer, public body), as the source names it
  authority_entity_id      text REFERENCES ent_entities(id) ON DELETE SET NULL,
  author_name              text,          -- who wrote the assessment, where the document says (a unit, a consultancy)
  author_entity_id         text REFERENCES ent_entities(id) ON DELETE SET NULL,
  reviewer_name            text,          -- an independent reviewer (peer review, external audit), only where a source names them
  reviewer_entity_id       text REFERENCES ent_entities(id) ON DELETE SET NULL,
  reviewer_source_url      text,
  ai_system_name           text,          -- the system assessed, as the document names it
  ai_system_entity_id      text REFERENCES ent_entities(id) ON DELETE SET NULL,
  document_title           text,
  document_url             text,          -- the assessment document (or its published summary)
  document_availability    text NOT NULL DEFAULT 'not_stated' CHECK (document_availability IN ('published','summary_published','referenced_not_published','on_request','not_published','not_stated')),
  document_language        text,
  risk_level_stated        text,          -- verbatim, e.g. "Impact Level: 2"; never computed or inferred
  risk_level_scheme        text,          -- the scale it belongs to, e.g. "Canada AIA impact levels I–IV"
  risk_level_source        text,
  risk_level_basis         text CHECK (risk_level_basis IN ('checked_in_document','register_extract')),
  conclusion_stated        text,          -- the document's own conclusion, quoted
  conclusion_source        text,
  risks_status             text CHECK (risks_status IN ('stated','not_stated')),
  risks_text               text,
  risks_source             text,
  affected_groups_status   text CHECK (affected_groups_status IN ('stated','not_stated')),
  affected_groups_text     text,
  affected_groups_source   text,
  consultation_status      text CHECK (consultation_status IN ('stated','not_stated')),
  consultation_text        text,
  consultation_source      text,
  mitigation_status        text CHECK (mitigation_status IN ('stated','not_stated')),
  mitigation_text          text,
  mitigation_source        text,
  oversight_status         text CHECK (oversight_status IN ('stated','not_stated')),
  oversight_text           text,
  oversight_source         text,
  monitoring_status        text CHECK (monitoring_status IN ('stated','not_stated')),
  monitoring_text          text,
  monitoring_source        text,
  sector                   text CHECK (sector IN ('health','welfare','employment','education','migration','policing_justice','finance','tax','insurance','housing','public_administration',
                                                  'transport','defence','research','other','not_stated')),
  status_as_of             text,
  selection_basis          text,          -- internal: which rule created a candidate (register seed, collection)
  -- a planned or required assessment is not a completed one: no assessment date, level or conclusion before completion
  CONSTRAINT ia_planned_is_not_completed CHECK (completion_status = 'completed' OR (assessed_on IS NULL AND risk_level_stated IS NULL AND conclusion_stated IS NULL)),
  CONSTRAINT ia_status_has_its_source CHECK (completion_status = 'not_stated' OR completion_source_url IS NOT NULL),
  -- a risk or impact level only as stated, with its source and basis; never one of them without the others
  CONSTRAINT ia_risk_level_never_inferred CHECK (
        (risk_level_stated IS NULL AND risk_level_scheme IS NULL AND risk_level_source IS NULL AND risk_level_basis IS NULL)
     OR (risk_level_stated IS NOT NULL AND risk_level_source IS NOT NULL AND risk_level_basis IS NOT NULL)),
  -- the document's conclusion is quoted with its source; the registry never states one of its own
  CONSTRAINT ia_conclusion_quoted_with_source CHECK ((conclusion_stated IS NULL) = (conclusion_source IS NULL)),
  -- a document is published only with its address; an address only for a published document or summary
  CONSTRAINT ia_document_with_address CHECK ((document_availability IN ('published','summary_published')) = (document_url IS NOT NULL)),
  CONSTRAINT ia_reviewer_has_its_source CHECK ((reviewer_name IS NULL AND reviewer_entity_id IS NULL) OR reviewer_source_url IS NOT NULL),
  -- contents: stated text with its source, or "not stated" without text; never a text without the status
  CONSTRAINT ia_contents_never_inferred CHECK (
        (risks_status IS DISTINCT FROM 'stated' AND risks_text IS NULL OR risks_status = 'stated' AND risks_text IS NOT NULL AND risks_source IS NOT NULL)
    AND (affected_groups_status IS DISTINCT FROM 'stated' AND affected_groups_text IS NULL OR affected_groups_status = 'stated' AND affected_groups_text IS NOT NULL AND affected_groups_source IS NOT NULL)
    AND (consultation_status IS DISTINCT FROM 'stated' AND consultation_text IS NULL OR consultation_status = 'stated' AND consultation_text IS NOT NULL AND consultation_source IS NOT NULL)
    AND (mitigation_status IS DISTINCT FROM 'stated' AND mitigation_text IS NULL OR mitigation_status = 'stated' AND mitigation_text IS NOT NULL AND mitigation_source IS NOT NULL)
    AND (oversight_status IS DISTINCT FROM 'stated' AND oversight_text IS NULL OR oversight_status = 'stated' AND oversight_text IS NOT NULL AND oversight_source IS NOT NULL)
    AND (monitoring_status IS DISTINCT FROM 'stated' AND monitoring_text IS NULL OR monitoring_status = 'stated' AND monitoring_text IS NOT NULL AND monitoring_source IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS ia_assessments_type_idx ON ia_assessments (assessment_type);
CREATE INDEX IF NOT EXISTS ia_assessments_completion_idx ON ia_assessments (completion_status);
CREATE INDEX IF NOT EXISTS ia_assessments_authority_idx ON ia_assessments (authority_entity_id);
CREATE INDEX IF NOT EXISTS ia_assessments_system_idx ON ia_assessments (ai_system_entity_id);

-- An assessment documents; it never certifies. The registry's own title and summary of an assessment may not present it
-- as proof that a system is lawful, compliant, safe or fair ("is compliant", "deemed safe", "certified as safe" …). Only the
-- dataset's own rows are checked; every other observatory is untouched. Word boundaries \m \M work in PGlite and PostgreSQL.
CREATE OR REPLACE FUNCTION ia_documents_never_certifies() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.dataset = 'impact-assessments' AND (coalesce(NEW.title, '') || ' ' || coalesce(NEW.summary, '')) ~*
     '\m(is|are|was|were|be|been|being|deemed|found|confirmed|proven|shown|declared|certified)\s+(to\s+be\s+|as\s+)?(lawful|legal|compliant|safe|fair|trustworthy|non-discriminatory)\M'
  THEN
    RAISE EXCEPTION 'An impact assessment documents what an organisation examined; it does not show that a system is lawful, safe, fair or compliant. Quote the document''s own conclusion instead. (ia_documents_never_certifies)'
      USING ERRCODE = '23514', CONSTRAINT = 'ia_documents_never_certifies';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS ia_documents_never_certifies ON obs_records;
CREATE TRIGGER ia_documents_never_certifies BEFORE INSERT OR UPDATE OF title, summary ON obs_records
  FOR EACH ROW WHEN (NEW.dataset = 'impact-assessments') EXECUTE FUNCTION ia_documents_never_certifies();

-- ------------------------------------------------------------------ shared layers, extended additively
-- The record type joins the lists of record versions, verification dimensions, reader downloads and the search index.
-- Each list is read from its constraint and extended, so values added by another migration in the meantime are kept
-- (the same block as migration 075).
DO $$
DECLARE t record; def text; vals text[];
BEGIN
  FOR t IN SELECT * FROM (VALUES ('rec_versions','subject_type','ia_assessments'), ('ev_verification','subject_type','ia_assessments'),
      ('reader_downloads','database','impact-assessments'), ('search_documents','doc_type','impact-assessments')) AS v(tbl, col, val) LOOP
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

-- Related records (obs_links): an assessment ASSESSES a system of the Algorithm Register (the link is stored on the
-- assessment); a procurement HAS_ASSESSMENT an assessment (stored on the procurement, migration 075). The relation list
-- is read from its constraint and extended, so values added elsewhere are kept. Proposed only; a person confirms.
DO $$
DECLARE def text; vals text[];
BEGIN
  SELECT pg_get_constraintdef(c.oid) INTO def FROM pg_constraint c WHERE c.conrelid = 'obs_links'::regclass AND c.conname = 'obs_links_relation_check';
  IF def IS NOT NULL AND position('''ASSESSES''' IN def) = 0 THEN
    SELECT array_agg(DISTINCT m[1] ORDER BY m[1]) INTO vals FROM regexp_matches(def, '''([A-Z_]+)''', 'g') AS m;
    ALTER TABLE obs_links DROP CONSTRAINT obs_links_relation_check;
    EXECUTE format('ALTER TABLE obs_links ADD CONSTRAINT obs_links_relation_check CHECK (relation = ANY (%L::text[]))', array_append(vals, 'ASSESSES'));
  END IF;
END $$;

-- The dataset leaves 'planned' (admin workspace, API and unlisted pages exist) but stays NOT public: not listed by
-- GET /v1/datasets, pages not linked, until the owner approves their wording (migration-plan M3.12 [COPY]). Licence and
-- citation per the owner's decision of 18 Nov 2026 (CC BY 4.0 for aipolicy's own work); documents keep their own terms.
UPDATE ds_datasets SET status = 'in_development', public = false,
  update_frequency = 'weekly',
  licence = coalesce(licence, 'CC-BY-4.0'), licence_name = coalesce(licence_name, 'Creative Commons Attribution 4.0 International'),
  licence_url = coalesce(licence_url, 'https://creativecommons.org/licenses/by/4.0/'),
  licence_scope = coalesce(licence_scope, $t$aipolicy's own work in this registry (summaries, classifications, structure and codebook) is available under CC BY 4.0 — reuse with credit to aipolicy. Assessment documents remain their publishers' and keep their own terms; see Sources.$t$),
  citation = coalesce(citation, $t$aipolicy ({year}). AI Impact Assessment Registry, {edition}. A Swiss-based research project. https://aipolicy.ai/impact-assessments/ (accessed {accessed}).$t$),
  methodology_url = coalesce(methodology_url, '/impact-assessments/methodology/'), page_url = coalesce(page_url, '/impact-assessments/'), api_url = coalesce(api_url, '/v1/impact-assessments'),
  record_unit = 'assessment', updated_by = 'migration 105', updated_at = now()
WHERE id = 'impact-assessments' AND status = 'planned';
