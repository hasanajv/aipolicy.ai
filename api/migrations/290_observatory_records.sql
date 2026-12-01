-- aipolicy 2.0, Phase 3, WP3.1 — the two record types the six intelligence observatories need that no database holds
-- (spec Pillar 2; audit §8 and R10; docs/OBSERVATORIES.md §2). Both live on the shared observatory scaffold (066), so they
-- inherit provenance, review before publication, record versions, claims, verification dimensions, search, duplicates and
-- relationships; nothing here is a separate database.
--
--   aim_models        AI MODELS (dataset 'ai-models', public ids MD-…): developer, announcement date, modalities, open or
--                     closed weights, and what a source STATES about capabilities, benchmark results and risks — each with
--                     the source that states it (aim_stated_with_source). Benchmark results are kept as stated, never
--                     normalised into a score or ranked (aim_never_ranks on the dataset's own titles and summaries).
--   rp_publications   RESEARCH PUBLICATIONS (dataset 'research-publications', public ids RP-…): bibliographic metadata as
--                     published (title, authors in order, affiliations as given, venue, date, DOI / arXiv id / OpenAlex id,
--                     the abstract as published where its licence allows, the source's own subject categories) and our
--                     topic classification with its basis (the source's category, a written keyword rule, or a person).
--
-- Both datasets leave nothing public: status 'in_development' (admin workspace and API exist), public = false (not listed
-- by GET /v1/datasets) until the owner approves their wording. Collectors and seed steps have no staff account and can only
-- create CANDIDATES (obs_published_by_a_person, 066).
--
-- The six observatories themselves are rows of ds_datasets of a new kind 'intelligence_observatory' (lenses over the shared
-- Knowledge Engine: they hold no records of their own; docs/OBSERVATORIES.md §1). Their public wording is DRAFT.
--
-- Knowledge Engine: ke_records and ke_nodes (286, 288) are re-created with the same columns, adding the two record types
-- (developer → organisation, affiliations → institution, publication = research source; categories ai_models and
-- publications). New relation types: AFFILIATION (publication → research institution as the publication states it) and
-- RISK_STATED (model → risk only where a source states it).
--
-- No AI. Rollback (in this order): DROP TRIGGER aim_never_ranks ON obs_records; re-run the view definitions of 286 and 288;
-- DELETE FROM obs_records WHERE dataset IN ('ai-models','research-publications'); DROP TABLE aim_models, rp_publications;
-- DELETE FROM ds_datasets WHERE kind = 'intelligence_observatory' OR id IN ('ai-models','research-publications');
-- DELETE FROM rel_types WHERE code IN ('AFFILIATION','RISK_STATED') (only while unused).

-- ------------------------------------------------------------------ AI models
CREATE TABLE IF NOT EXISTS aim_models (
  id                      text PRIMARY KEY REFERENCES obs_records(id) ON DELETE CASCADE,
  model_name              text,                          -- as the developer names it
  version_label           text,                          -- version or size as stated (e.g. "8B", "2025-06")
  developer_name          text,                          -- as the source names it
  developer_entity_id     text REFERENCES ent_entities(id) ON DELETE SET NULL,
  announced_on            text,                          -- YYYY, YYYY-MM or YYYY-MM-DD: the date of the developer's announcement or model card
  modalities              text[] NOT NULL DEFAULT '{}',  -- codes below, as the source states them
  modalities_source_url   text,
  weights_access          text NOT NULL DEFAULT 'not_stated' CHECK (weights_access IN ('open_weights','closed_weights','not_stated')),
  weights_source_url      text,
  licence_stated          text,                          -- the licence as the source names it (open weights)
  parameters_stated       text,                          -- as stated, never estimated
  capabilities_stated     text,                          -- what a source states the model can do, quoted
  capabilities_source_url text,
  benchmark_results       text[] NOT NULL DEFAULT '{}',  -- "benchmark — setting — result", each exactly as stated
  benchmarks_source_url   text,
  benchmarks_stated_by    text CHECK (benchmarks_stated_by IN ('developer','third_party')),
  risks_stated            text[] NOT NULL DEFAULT '{}',  -- risk categories of the AI Risk Intelligence Observatory, only where a source states them
  risks_text              text,                          -- the source's words, quoted
  risks_source_url        text,
  model_card_url          text,
  announcement_url        text,
  status_as_of            text,
  selection_basis         text,                          -- internal: which rule created a candidate
  CONSTRAINT aim_modalities_known CHECK (modalities <@ ARRAY['text','code','image','audio','speech','video','3d','robotics_action','embedding','other']::text[]),
  CONSTRAINT aim_risks_known CHECK (risks_stated <@ ARRAY['systemic_risk','cyber_risk','bio_chem_misuse','autonomous_systems_risk','misinformation_manipulation','algorithmic_discrimination','power_concentration','critical_infrastructure','incidents_failures']::text[]),
  -- every statement with the source that states it; nothing inferred
  CONSTRAINT aim_stated_with_source CHECK (
        (cardinality(modalities) = 0 OR modalities_source_url IS NOT NULL)
    AND (weights_access = 'not_stated' OR weights_source_url IS NOT NULL)
    AND (capabilities_stated IS NULL OR capabilities_source_url IS NOT NULL)
    AND (cardinality(benchmark_results) = 0 OR (benchmarks_source_url IS NOT NULL AND benchmarks_stated_by IS NOT NULL))
    AND (cardinality(risks_stated) = 0 OR (risks_source_url IS NOT NULL AND risks_text IS NOT NULL))
    AND (risks_text IS NULL OR risks_source_url IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS aim_models_developer_idx ON aim_models (developer_entity_id);
CREATE INDEX IF NOT EXISTS aim_models_announced_idx ON aim_models (announced_on);

-- Our own words about a model never rank or praise it: no "best", "most capable", "state of the art", "leading", "top",
-- "beats", "outperforms" in the dataset's own title and summary. A source's words are quoted in the stated fields.
CREATE OR REPLACE FUNCTION aim_never_ranks() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.dataset = 'ai-models' AND (coalesce(NEW.title, '') || ' ' || coalesce(NEW.summary, '')) ~*
     '(\m(best|most capable|most powerful|state[- ]of[- ]the[- ]art|sota|leading|top[- ]ranked|number one|world''s first)\M|\m(beats|outperforms|surpasses)\M)'
  THEN
    RAISE EXCEPTION 'Never a ranking: our own words describe a model as its sources state it; a comparison or claim of superiority is quoted from its source in the stated fields. (aim_never_ranks)'
      USING ERRCODE = '23514', CONSTRAINT = 'aim_never_ranks';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS aim_never_ranks ON obs_records;
CREATE TRIGGER aim_never_ranks BEFORE INSERT OR UPDATE OF title, summary ON obs_records
  FOR EACH ROW WHEN (NEW.dataset = 'ai-models') EXECUTE FUNCTION aim_never_ranks();

-- ------------------------------------------------------------------ research publications
CREATE TABLE IF NOT EXISTS rp_publications (
  id                      text PRIMARY KEY REFERENCES obs_records(id) ON DELETE CASCADE,
  authors                 text[] NOT NULL DEFAULT '{}',  -- in the published order, as given
  affiliations            text[] NOT NULL DEFAULT '{}',  -- institutions as the publication or its index gives them
  institution_entity_ids  text[] NOT NULL DEFAULT '{}',  -- canonical entities (ent_entities) of those institutions, where matched by an identifier
  venue                   text,                          -- journal, conference, repository or publisher as given
  publication_type        text CHECK (publication_type IN ('preprint','journal_article','conference_paper','report','working_paper','book_chapter','other')),
  published_on            text,                          -- YYYY, YYYY-MM or YYYY-MM-DD as the source gives it
  doi                     text CHECK (doi IS NULL OR doi ~ '^10\.\d{4,9}/\S+$'),
  arxiv_id                text CHECK (arxiv_id IS NULL OR arxiv_id ~ '^(\d{4}\.\d{4,5}|[a-z-]+(\.[A-Z]{2})?/\d{7})(v\d+)?$'),
  openalex_id             text CHECK (openalex_id IS NULL OR openalex_id ~ '^W\d{4,12}$'),
  landing_url             text,
  abstract                text,                          -- as published, never rewritten; only where its licence allows reuse
  abstract_source_url     text,
  abstract_licence        text,
  source_categories       text[] NOT NULL DEFAULT '{}',  -- the source's own subject categories (arXiv categories, OpenAlex topics), verbatim
  topics                  text[] NOT NULL DEFAULT '{}',  -- the observatories' topic codes (docs/OBSERVATORIES.md §3)
  topics_basis            text CHECK (topics_basis IN ('source_category','keyword_rule','person')),
  open_access             text NOT NULL DEFAULT 'not_stated' CHECK (open_access IN ('yes','no','not_stated')),
  language                text,
  selection_basis         text,                          -- internal: which query or rule created a candidate
  CONSTRAINT rp_abstract_with_source CHECK (abstract IS NULL OR (abstract_source_url IS NOT NULL AND abstract_licence IS NOT NULL)),
  CONSTRAINT rp_topics_with_basis CHECK (cardinality(topics) = 0 OR topics_basis IS NOT NULL)
);
-- A publication is identified (a DOI, an arXiv or OpenAlex identifier, or its address). Checked when the transaction that
-- writes it commits (the scaffold inserts the row first and fills its columns in the same transaction).
CREATE OR REPLACE FUNCTION rp_identified() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM rp_publications p WHERE p.id = NEW.id AND coalesce(p.doi, p.arxiv_id, p.openalex_id, p.landing_url) IS NULL) THEN
    RAISE EXCEPTION 'A research publication needs a DOI, an arXiv or OpenAlex identifier, or its address. (rp_identified)'
      USING ERRCODE = '23514', CONSTRAINT = 'rp_identified';
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS rp_identified ON rp_publications;
CREATE CONSTRAINT TRIGGER rp_identified AFTER INSERT OR UPDATE ON rp_publications DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION rp_identified();
CREATE UNIQUE INDEX IF NOT EXISTS rp_publications_doi_uq ON rp_publications (lower(doi)) WHERE doi IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS rp_publications_arxiv_uq ON rp_publications ((regexp_replace(arxiv_id, 'v\d+$', ''))) WHERE arxiv_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS rp_publications_openalex_uq ON rp_publications (openalex_id) WHERE openalex_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS rp_publications_topics_idx ON rp_publications USING gin (topics);
CREATE INDEX IF NOT EXISTS rp_publications_published_idx ON rp_publications (published_on);

-- ------------------------------------------------------------------ datasets (none listed publicly)
ALTER TABLE ds_datasets DROP CONSTRAINT IF EXISTS ds_datasets_kind_check;
ALTER TABLE ds_datasets ADD CONSTRAINT ds_datasets_kind_check CHECK (kind IN ('database','observatory','registry_aggregate','publication','intelligence_observatory'));

INSERT INTO ds_datasets (id, number, name, short_name, kind, status, public, description, coverage, update_frequency, update_policy, licence, licence_name, licence_url, licence_scope,
    citation, limitations, methodology_url, page_url, api_url, record_unit, position, updated_by) VALUES
  ('ai-models', NULL, 'AI Models', 'AI Models', 'observatory', 'in_development', false,
   $t$DRAFT — wording for the owner's approval. AI models as their developers and other sources state them: developer, announcement date, modalities, open or closed weights, and stated capabilities, benchmark results and risks, each with the source that states it.$t$,
   $t$DRAFT — Models announced by the developers whose official newsrooms and model repositories are registered sources. Not a complete list.$t$,
   'monthly', $t$DRAFT — Collected once a month inside the monthly update; every candidate is checked by a person against its sources before publication.$t$,
   'CC-BY-4.0', 'Creative Commons Attribution 4.0 International', 'https://creativecommons.org/licenses/by/4.0/',
   $t$aipolicy's own work in this dataset (structure, classifications and codebook) is available under CC BY 4.0. Model cards, announcements and benchmark reports remain their authors' and keep their own terms; see Sources.$t$,
   $t$aipolicy ({year}). AI Models, {edition}. https://aipolicy.ai/observatories/ (accessed {accessed}).$t$,
   $j$["DRAFT — Capabilities and benchmark results are stated by their sources (most often the developer) and are not independently verified by aipolicy.", "DRAFT — Results are shown as stated; they are not comparable across different settings and are never combined into a score or a ranking."]$j$::jsonb,
   '/observatories/methodology/', '/observatories/', '/v1/ai-models', 'model', 210, 'migration 290'),
  ('research-publications', NULL, 'Research Publications', 'Research Publications', 'observatory', 'in_development', false,
   $t$DRAFT — wording for the owner's approval. Research publications on AI with their bibliographic metadata as published (title, authors, venue, date, DOI or arXiv identifier, abstract where its licence allows) and a topic classification by written rules or by a person.$t$,
   $t$DRAFT — Publications found through free bibliographic sources (OpenAlex, arXiv) by written topic queries. Not a complete bibliography.$t$,
   'monthly', $t$DRAFT — Collected once a month inside the monthly update; every candidate is checked by a person before publication.$t$,
   'CC-BY-4.0', 'Creative Commons Attribution 4.0 International', 'https://creativecommons.org/licenses/by/4.0/',
   $t$aipolicy's own work in this dataset (topic classification, structure and codebook) is available under CC BY 4.0. Bibliographic metadata from arXiv and OpenAlex is CC0; abstracts and full texts keep their authors' licences.$t$,
   $t$aipolicy ({year}). Research Publications, {edition}. https://aipolicy.ai/observatories/ (accessed {accessed}).$t$,
   $j$["DRAFT — Inclusion follows written topic queries; it is not a measure of a publication's quality or importance.", "DRAFT — A preprint is not peer-reviewed; the publication type says what the source states."]$j$::jsonb,
   '/observatories/methodology/', '/observatories/', '/v1/research-publications', 'publication', 220, 'migration 290')
ON CONFLICT (id) DO NOTHING;

-- The six intelligence observatories (spec Pillar 2, 2.1–2.6): lenses over the shared Knowledge Engine. Their scope,
-- inclusion rules, topic taxonomy, the records they draw and their outputs are defined in code
-- (src/modules/observatories/definitions.ts) and served by GET /v1/observatories. These rows hold the public texts the
-- owner edits in each workspace (Texts & settings) — all DRAFT.
INSERT INTO ds_datasets (id, number, name, short_name, kind, status, public, description, coverage, update_frequency, update_policy, licence, licence_name, licence_url, licence_scope,
    citation, limitations, methodology_url, page_url, api_url, record_unit, position, updated_by) VALUES
  ('frontier-ai-observatory', NULL, 'Frontier AI & Model Intelligence Observatory', 'Frontier AI & Models', 'intelligence_observatory', 'in_development', false,
   $t$DRAFT — Monitors frontier AI models, model releases and developers, stated capabilities and benchmark results, open-weight and multimodal models, AI infrastructure and compute, from the developers' own publications and research.$t$,
   $t$DRAFT — Draws on the AI Models and Research Publications records and on published evaluations of AI models. Collection of new records starts with the first monthly update.$t$,
   'monthly', $t$DRAFT — Updated once a month inside the monthly update. Nothing is published without a person's review.$t$,
   'CC-BY-4.0', 'Creative Commons Attribution 4.0 International', 'https://creativecommons.org/licenses/by/4.0/', $t$aipolicy's own work (selection rules, classifications, tables). Sources keep their own terms.$t$,
   $t$aipolicy ({year}). Frontier AI & Model Intelligence Observatory, {edition}. https://aipolicy.ai/observatories/frontier-ai/ (accessed {accessed}).$t$,
   $j$["DRAFT — Capabilities and benchmark results are shown as their sources state them; they are not verified by aipolicy and never ranked."]$j$::jsonb,
   '/observatories/frontier-ai/methodology/', '/observatories/frontier-ai/', '/v1/observatories/frontier-ai', 'record', 310, 'migration 290'),
  ('ai-safety-observatory', NULL, 'AI Safety & Alignment Observatory', 'AI Safety & Alignment', 'intelligence_observatory', 'in_development', false,
   $t$DRAFT — Monitors AI alignment and safety research, interpretability, robustness, evaluation methods, control and human oversight, agentic AI risks, model evaluations and safety frameworks.$t$,
   $t$DRAFT — Draws on Research Publications, published Evaluations, Standards Implementation records and Law & Standards safety frameworks. Collection of new records starts with the first monthly update.$t$,
   'monthly', $t$DRAFT — Updated once a month inside the monthly update. Nothing is published without a person's review.$t$,
   'CC-BY-4.0', 'Creative Commons Attribution 4.0 International', 'https://creativecommons.org/licenses/by/4.0/', $t$aipolicy's own work (selection rules, classifications, tables). Sources keep their own terms.$t$,
   $t$aipolicy ({year}). AI Safety & Alignment Observatory, {edition}. https://aipolicy.ai/observatories/ai-safety/ (accessed {accessed}).$t$,
   $j$["DRAFT — Topic classification follows written keyword rules or a person's decision; a research record is not an endorsement of its findings."]$j$::jsonb,
   '/observatories/ai-safety/methodology/', '/observatories/ai-safety/', '/v1/observatories/ai-safety', 'record', 320, 'migration 290'),
  ('ai-risk-observatory', NULL, 'AI Risk Intelligence Observatory', 'AI Risk Intelligence', 'intelligence_observatory', 'in_development', false,
   $t$DRAFT — Monitors AI-related risks — systemic, cybersecurity, biological and chemical misuse, autonomous systems, misinformation and manipulation, algorithmic discrimination, concentration of power, critical infrastructure — and AI incidents and failures. Every record says whether it is a documented event, a potential risk or a speculative scenario.$t$,
   $t$DRAFT — Draws on the AI Incident Map, Enforcement & Litigation, Evaluations, risks stated for AI models and risk research. Collection of new records starts with the first monthly update.$t$,
   'monthly', $t$DRAFT — Updated once a month inside the monthly update. Nothing is published without a person's review.$t$,
   'CC-BY-4.0', 'Creative Commons Attribution 4.0 International', 'https://creativecommons.org/licenses/by/4.0/', $t$aipolicy's own work (selection rules, classifications, tables). Sources keep their own terms.$t$,
   $t$aipolicy ({year}). AI Risk Intelligence Observatory, {edition}. https://aipolicy.ai/observatories/ai-risk/ (accessed {accessed}).$t$,
   $j$["DRAFT — Documented events, potential risks and speculative scenarios are kept apart by written rules per database or by a person; never by AI.", "DRAFT — Counts are counts of records we hold, not measures of how often a risk occurs."]$j$::jsonb,
   '/observatories/ai-risk/methodology/', '/observatories/ai-risk/', '/v1/observatories/ai-risk', 'record', 330, 'migration 290'),
  ('ai-geopolitics-observatory', NULL, 'AI Geopolitics & Strategic Intelligence Observatory', 'AI Geopolitics & Strategy', 'intelligence_observatory', 'in_development', false,
   $t$DRAFT — Monitors national AI strategies, AI diplomacy and international cooperation, export controls, semiconductor and compute policy, industrial policy and strategic investment, US–China AI competition and the European AI strategy.$t$,
   $t$DRAFT — Draws on Law & Standards (strategies, agreements, export-control and compute-policy instruments) and on research. Collection of new records starts with the first monthly update.$t$,
   'monthly', $t$DRAFT — Updated once a month inside the monthly update. Nothing is published without a person's review.$t$,
   'CC-BY-4.0', 'Creative Commons Attribution 4.0 International', 'https://creativecommons.org/licenses/by/4.0/', $t$aipolicy's own work (selection rules, classifications, tables). Sources keep their own terms.$t$,
   $t$aipolicy ({year}). AI Geopolitics & Strategic Intelligence Observatory, {edition}. https://aipolicy.ai/observatories/ai-geopolitics/ (accessed {accessed}).$t$,
   $j$["DRAFT — Country profiles and comparisons list the records we hold; they are not rankings and say nothing about a country's strength."]$j$::jsonb,
   '/observatories/ai-geopolitics/methodology/', '/observatories/ai-geopolitics/', '/v1/observatories/ai-geopolitics', 'record', 340, 'migration 290'),
  ('ai-socioeconomic-observatory', NULL, 'AI Socioeconomic Impact Observatory', 'AI Socioeconomic Impact', 'intelligence_observatory', 'in_development', false,
   $t$DRAFT — Monitors AI and employment, productivity, inequality, education, welfare states and social protection, public administration and public services, labour markets and economic growth, and political and societal consequences.$t$,
   $t$DRAFT — Draws on the Algorithm Register (areas the registers state), Impact Assessments, Governance Implementation, AI Incident Map cases in these areas, and research. Collection of new records starts with the first monthly update.$t$,
   'monthly', $t$DRAFT — Updated once a month inside the monthly update. Nothing is published without a person's review.$t$,
   'CC-BY-4.0', 'Creative Commons Attribution 4.0 International', 'https://creativecommons.org/licenses/by/4.0/', $t$aipolicy's own work (selection rules, classifications, tables). Sources keep their own terms.$t$,
   $t$aipolicy ({year}). AI Socioeconomic Impact Observatory, {edition}. https://aipolicy.ai/observatories/ai-socioeconomic/ (accessed {accessed}).$t$,
   $j$["DRAFT — Cross-country comparisons compare the records we hold, which depend on what each country publishes; correlation is not causation."]$j$::jsonb,
   '/observatories/ai-socioeconomic/methodology/', '/observatories/ai-socioeconomic/', '/v1/observatories/ai-socioeconomic', 'record', 350, 'migration 290'),
  ('ai-research-observatory', NULL, 'AI Research Intelligence Observatory', 'AI Research Intelligence', 'intelligence_observatory', 'in_development', false,
   $t$DRAFT — Monitors academic publications, working papers, research reports and conference papers on AI, with their bibliographic metadata as published, a topic classification, research trends and institutional profiles.$t$,
   $t$DRAFT — Draws on the Research Publications records. Collection of new records starts with the first monthly update.$t$,
   'monthly', $t$DRAFT — Updated once a month inside the monthly update. Nothing is published without a person's review.$t$,
   'CC-BY-4.0', 'Creative Commons Attribution 4.0 International', 'https://creativecommons.org/licenses/by/4.0/', $t$aipolicy's own work (topic classification, tables). Bibliographic metadata keeps its source's terms (arXiv and OpenAlex metadata: CC0).$t$,
   $t$aipolicy ({year}). AI Research Intelligence Observatory, {edition}. https://aipolicy.ai/observatories/ai-research/ (accessed {accessed}).$t$,
   $j$["DRAFT — Trends are counts of publications we hold per topic and month; they are not citation counts or measures of importance."]$j$::jsonb,
   '/observatories/ai-research/methodology/', '/observatories/ai-research/', '/v1/observatories/ai-research', 'record', 360, 'migration 290')
ON CONFLICT (id) DO NOTHING;

-- ------------------------------------------------------------------ shared lists, extended additively
-- The two record types join the lists of record versions, verification dimensions, reader downloads and the search index.
-- Each list is READ from its constraint in both stored forms and every value is kept (the block of migration 140); the
-- migration stops if a list cannot be read.
DO $$
DECLARE t record; def text; cname text; vals text[];
BEGIN
  FOR t IN SELECT * FROM (VALUES
      ('rec_versions', 'subject_type', 'aim_models', 'intel_records'),
      ('rec_versions', 'subject_type', 'rp_publications', 'intel_records'),
      ('ev_verification', 'subject_type', 'aim_models', 'intel_records'),
      ('ev_verification', 'subject_type', 'rp_publications', 'intel_records'),
      ('reader_downloads', 'database', 'ai-models', 'intel'),
      ('reader_downloads', 'database', 'research-publications', 'intel'),
      ('search_documents', 'doc_type', 'ai-models', 'record'),
      ('search_documents', 'doc_type', 'research-publications', 'record')) AS v(tbl, col, val, known) LOOP
    SELECT c.conname, pg_get_constraintdef(c.oid) INTO cname, def FROM pg_constraint c
      WHERE c.conrelid = t.tbl::regclass AND c.contype = 'c' AND pg_get_constraintdef(c.oid) ~ ('\(+' || t.col || ' = ANY') ORDER BY c.conname LIMIT 1;
    IF def IS NULL THEN RAISE EXCEPTION 'migration 290: no list constraint found on %.%', t.tbl, t.col; END IF;
    IF position(t.val IN def) > 0 AND (position(quote_literal(t.val) IN def) > 0 OR def ~ ('[{,]"?' || t.val || '"?[,}]')) THEN CONTINUE; END IF;
    SELECT array_agg(DISTINCT v ORDER BY v) INTO vals FROM (
      SELECT m[1] AS v FROM regexp_matches(def, '''([A-Za-z_-]+)''::text', 'g') AS m
      UNION SELECT btrim(x, ' "') FROM unnest(string_to_array(substring(def from '''\{([^}]*)\}'''), ',')) AS x) y WHERE v IS NOT NULL AND v <> '';
    IF vals IS NULL OR NOT (t.known = ANY (vals)) THEN RAISE EXCEPTION 'migration 290: % could not be read: %', cname, def; END IF;
    EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', t.tbl, cname);
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (%I = ANY (%L::text[]))', t.tbl, cname, t.col, array_append(vals, t.val));
  END LOOP;
END $$;

-- ------------------------------------------------------------------ relation types of the knowledge graph
INSERT INTO rel_types (code, in_brief, family, family_reverse, is_symmetric, label, inverse_label, description) VALUES
  ('AFFILIATION', false, 'RELATES_TO', false, false, 'Authors affiliated with', 'Affiliation of authors of', 'A research publication names an institution as the affiliation of its authors (as the publication or its bibliographic index states it).'),
  ('RISK_STATED', false, 'RELATES_TO', false, false, 'Risk stated by its source', 'Stated as a risk of', 'A source of an AI model record (a model card, a system card, an evaluation) states a risk of the model; never inferred.')
ON CONFLICT (code) DO NOTHING;

-- ------------------------------------------------------------------ Knowledge Engine views, re-created with the two record types
-- The same columns as migrations 286 and 288 (CREATE OR REPLACE keeps dependants); only the observatory branch changes:
-- an AI model's developer is its organisation and its announcement date its date; a publication's affiliations are its
-- institutions, its publication date its date, and its own record is a research source (evidence class "research finding"
-- unless a person verified it). ke_nodes: AI model records are in the category ai_models, publications in publications.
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
    o.updated_at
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
    g.updated_at
  FROM gov_observations g
  JOIN gov_indicators i ON i.id = g.indicator_id
  LEFT JOIN ke_public_records p ON p.record_key = 'gov_observations:' || g.id::text
  LEFT JOIN LATERAL (SELECT v.value AS sa FROM intel_records r JOIN ev_verification v ON v.current AND v.subject_type = 'intel_records' AND v.subject_id = r.id::text AND v.dimension = 'source_authority'
    WHERE g.source_url IS NOT NULL AND r.official_url = g.source_url AND r.deleted_at IS NULL ORDER BY v.value LIMIT 1) lr ON true
) x;

CREATE OR REPLACE VIEW ke_nodes AS
  SELECT 'ent_entities:' || e.id AS node_key, 'entity'::text AS kind, 'ent_entities'::text AS node_type, e.id AS node_id, e.type AS entity_type, NULL::text AS dataset,
    e.name AS title, e.country,
    CASE
      WHEN e.type = 'CTRY' OR (e.type = 'JUR' AND e.parent_id IS NULL) THEN 'countries'
      WHEN e.type = 'REG' OR f.regulator THEN 'regulators'
      WHEN e.type = 'IO' OR (e.type IN ('AUTH', 'INST', 'ORG', 'GOV') AND e.country IN ('EU', 'INT')) THEN 'international_organisations'
      WHEN e.type IN ('GOV', 'JUR', 'DEPT', 'AUTH') OR f.ministry THEN 'governments'
      WHEN e.type = 'CO' THEN 'companies'
      WHEN e.type = 'MOD' THEN 'ai_models'
      WHEN e.type = 'RINST' THEN 'research_institutions'
      WHEN e.type = 'PERS' THEN 'researchers'
      WHEN e.type = 'PUB' THEN 'publications'
      WHEN e.type = 'LAW' THEN 'legislation'
      WHEN e.type = 'STD' THEN 'standards'
      WHEN e.type = 'CASE' THEN 'enforcement_decisions'
      WHEN e.type = 'SYS' THEN 'ai_systems'
      WHEN e.type = 'RISK' THEN 'risks'
      WHEN e.type = 'POL' THEN 'policies'
      WHEN e.type = 'TECH' THEN 'technologies'
      ELSE 'organisations'
    END AS category,
    e.status AS state
  FROM ent_entities e
  LEFT JOIN LATERAL (SELECT
      (EXISTS (SELECT 1 FROM enf_actions a WHERE a.authority_entity_id = e.id)
       OR EXISTS (SELECT 1 FROM acc_mechanisms m WHERE m.institution_entity_id = e.id AND m.institution_kind IN ('data_protection_authority', 'ai_or_market_surveillance_authority', 'equality_body', 'ombuds'))
       OR EXISTS (SELECT 1 FROM intel_institutions i WHERE e.dataset_ref = 'institutions:' || i.id::text
                  AND (i.enforcement_powers = 'yes' OR i.supervisory_powers = 'yes'
                       OR i.type IN ('ai_regulator', 'data_protection_authority', 'digital_regulator', 'oversight_body', 'independent_agency')))) AS regulator,
      EXISTS (SELECT 1 FROM intel_institutions i WHERE e.dataset_ref = 'institutions:' || i.id::text AND i.type = 'ministry') AS ministry) f ON true
  WHERE e.status NOT IN ('merged', 'rejected')
UNION ALL
  SELECT 'intel_records:' || r.id::text, 'record', 'intel_records', r.id::text, NULL, 'law-and-standards', r.title, r.country,
    CASE WHEN r.subtype IN ('standard', 'standardisation') THEN 'standards' WHEN r.kind = 'legal' OR r.subtype = 'treaty' THEN 'legislation' ELSE 'policies' END, r.state
  FROM intel_records r WHERE r.deleted_at IS NULL
UNION ALL
  SELECT 'intel_institutions:' || i.id::text, 'record', 'intel_institutions', i.id::text, NULL, 'law-and-standards', i.name, i.country,
    CASE WHEN i.enforcement_powers = 'yes' OR i.supervisory_powers = 'yes'
              OR i.type IN ('ai_regulator', 'data_protection_authority', 'digital_regulator', 'oversight_body', 'independent_agency') THEN 'regulators'
         WHEN i.country IN ('EU', 'INT') THEN 'international_organisations'
         WHEN i.type = 'ministry' THEN 'governments' ELSE 'organisations' END, i.state
  FROM intel_institutions i WHERE i.deleted_at IS NULL
UNION ALL
  SELECT 'im_cases:' || c.id, 'record', 'im_cases', c.id, NULL, 'incident-map', c.title, c.country, 'incidents', c.state FROM im_cases c
UNION ALL
  SELECT 'algo_systems:' || a.id, 'record', 'algo_systems', a.id, NULL, 'algorithm-register', coalesce(a.name_en, a.name_original), a.jurisdiction, 'ai_systems',
    CASE WHEN a.hidden_at IS NOT NULL THEN 'hidden' WHEN a.withdrawn_at IS NOT NULL THEN 'withdrawn_by_source' ELSE 'listed' END FROM algo_systems a
UNION ALL
  SELECT 'obs_records:' || o.id, 'record', 'obs_records', o.id, NULL, o.dataset, o.title, o.country,
    CASE o.dataset WHEN 'ai-models' THEN 'ai_models' WHEN 'research-publications' THEN 'publications' WHEN 'enforcement' THEN 'enforcement_decisions' WHEN 'impact-assessments' THEN 'assessments_and_evaluations' WHEN 'evaluations' THEN 'assessments_and_evaluations' ELSE 'implementation' END, o.state
  FROM obs_records o
UNION ALL
  SELECT 'gov_observations:' || g.id::text, 'record', 'gov_observations', g.id::text, NULL, 'governance-implementation', i.name || ' — ' || g.jurisdiction, g.jurisdiction, 'implementation', g.review_state
  FROM gov_observations g JOIN gov_indicators i ON i.id = g.indicator_id;
