-- M1.4: dataset metadata registry (docs/architecture/data-architecture.md §9.9).
--
-- One row per dataset or observatory: what it is, its coverage, update policy, version source, licence, citation,
-- limitations and methodology link. Record counts are NOT stored here: GET /v1/datasets reads them live from the
-- datasets' own tables (src/modules/publishing/datasets.ts), so they can never go stale.
--
-- Wording rule: the texts below are copied verbatim from existing public texts (methodology endpoints and site content
-- files named in each comment; test/datasets.test.ts checks they still match). Where no public text exists yet
-- (licence and citation of the Incident Map and the Register, every text of a planned observatory), the column is NULL
-- or the row is not public. Planned observatories (brief §4, datasets 5–11) are registered with status 'planned',
-- public = false and no counts; listing them publicly is a later owner decision.
--
-- Additive only; rows are inserted once (ON CONFLICT DO NOTHING), so later edits are never overwritten.

CREATE TABLE IF NOT EXISTS ds_datasets (
  id              text PRIMARY KEY,                     -- stable slug, e.g. 'incident-map'
  number          smallint UNIQUE,                      -- the brief's dataset number (1–11); NULL for publications
  name            text NOT NULL,
  short_name      text,
  kind            text NOT NULL CHECK (kind IN ('database','observatory','registry_aggregate','publication')),
  status          text NOT NULL CHECK (status IN ('in_development','planned','retired')),
  public          boolean NOT NULL DEFAULT false,       -- listed by GET /v1/datasets
  aggregate_only  boolean NOT NULL DEFAULT false,       -- only aggregate figures may ever be published (Bias Registry)
  description     text,
  coverage        text,
  update_frequency text CHECK (update_frequency IN ('continuous','daily','weekly','monthly','quarterly','annually','irregular')),
  update_policy   text,
  version_source  text,                                 -- where the version comes from (read live): intel_archives, algo_snapshots, …
  licence         text,                                 -- NULL = not yet decided (owner, migration-plan M8.5)
  citation        text,                                 -- template; {version} and {date} are filled in live
  limitations     jsonb NOT NULL DEFAULT '[]',
  methodology_url text,                                 -- site path of the methodology page
  page_url        text,                                 -- site path of the dataset
  api_url         text,                                 -- public API base
  record_unit     text,                                 -- what one record is: case, record, system, report, article, edition
  position        integer NOT NULL DEFAULT 0,
  updated_by      text NOT NULL DEFAULT 'migration',
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  -- A planned dataset is never listed publicly (migration-plan M1.4). Listing planned observatories is an owner
  -- decision and would be a later migration that relaxes this rule.
  CONSTRAINT ds_datasets_planned_not_public CHECK (status <> 'planned' OR NOT public)
);

-- Reproducible public snapshots (filled from M8.5; the Law DB's monthly public workbook is its first source).
CREATE TABLE IF NOT EXISTS ds_snapshots (
  dataset     text NOT NULL REFERENCES ds_datasets(id),
  version     text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  files       jsonb NOT NULL DEFAULT '[]',              -- [{path, bytes, sha256, format}]
  row_counts  jsonb NOT NULL DEFAULT '{}',
  checksum    text,
  created_by  text NOT NULL,
  PRIMARY KEY (dataset, version)
);

INSERT INTO ds_datasets (id, number, name, short_name, kind, status, public, aggregate_only, description, coverage, update_frequency, update_policy,
  version_source, licence, citation, limitations, methodology_url, page_url, api_url, record_unit, position) VALUES
-- 1. Incident Map. Texts: api/src/incidents/constants.ts METHODOLOGY (what_it_is, what_it_is_not, update.text).
('incident-map', 1, 'AI Incident Map', 'Incident Map', 'database', 'in_development', true, false,
 $t$The AI Incident Map is a sourced record of documented cases in which an automated or AI system harmed people, or is alleged in legal proceedings to have done so. It is being built by aipolicy, a Swiss-based research project, as part of its Bias Registry. One entry is one case: one system, one organisation, one course of events.$t$,
 NULL, 'monthly',
 $t$The map is planned to be updated once a month. Each update lists what was added, updated, corrected or withdrawn. The date of the data is shown on every page.$t$,
 'im_cases', NULL, NULL,
 jsonb_build_array(
   $t$It is not a complete list. It contains the cases we could trace to sources we opened and read. A country with more cases is not necessarily a country with more harm: it may simply publish more court and regulator decisions.$t$,
   $t$It is not a judgment of our own. Each case shows how far the matter has got with a court, a regulator or an inquiry, and nothing beyond that.$t$,
   $t$It is separate from the reports that people send to the Bias Registry. Those reports are confidential and are not shown here.$t$),
 '/registry/incident-map/methodology/', '/registry/incident-map/', '/v1/incidents', 'case', 10),
-- 2. Bias Registry, aggregates only. Texts: site/src/content/services.json (desc), site/src/content/registry-pulse.json (method).
('bias-registry', 2, 'aipolicy Bias Registry', 'Bias Registry', 'registry_aggregate', 'in_development', true, true,
 $t$Real-life reports of unfair automated treatment — collected, verified and analysed before anything is published.$t$,
 NULL, 'continuous', NULL,
 NULL, NULL, NULL,
 jsonb_build_array(
   $t$Counted only from people who agreed to an anonymised summary. Figures based on fewer than {k} people are never shown.$t$),
 '/methodology/', '/registry/', '/v1/registry/stats', 'report', 20),
-- 3. Law & Standards. Texts: site/src/content/hub/ui-register.json (entrance.law.text, .foot, entrance.living.text),
--    api/src/intel/stats.ts COVERAGE_RULE.note, api/src/routes/hub-dataset.ts (verification note),
--    api/src/intel/export-workbook.ts (citation).
('law-and-standards', 3, 'Global AI Law & Standards Database', 'AI Law & Standards', 'database', 'in_development', true, false,
 $t$AI laws, regulations, strategies and institutions around the world. Every record shows its sources and whether it has been checked against the official text.$t$,
 $t$In development, built to cover 100+ jurisdictions in scope.$t$, 'monthly',
 $t$The Intelligence Hub is a living database. It is updated periodically: both databases are built to refresh on the first day of every month. Between one update and the next, records can be added, corrected or withdrawn, so a figure or a record you see today may read differently later. When you cite the Hub, give the date of the data.$t$,
 'intel_archives', NULL,
 $t$aipolicy.ai Intelligence Hub. Global AI Policy and Regulation Database, dataset version {version}, extracted {date}. https://aipolicy.ai/intelligence-hub/$t$,
 jsonb_build_array(
   $t$Coverage measures how well we research a country, never how much regulation it has. A low score means "we know less", not "it does less".$t$,
   $t$Counts of published records. The denominator is every published record in the dataset; "not yet verified" means no check has been made, not a negative result.$t$),
 '/intelligence-hub/methodology/', '/intelligence-hub/law-and-standards/', '/v1/intel', 'record', 30),
-- 4. Algorithm Register. Texts: api/src/routes/algorithms.ts /methodology (what_it_is, caveat, LIMITS),
--    site/src/content/hub/ui-register.json (entrance.living.text).
('algorithm-register', 4, 'Global Algorithm Register', 'Algorithm Register', 'database', 'in_development', true, false,
 $t$A database of algorithmic and AI systems that public bodies themselves have declared in official registers and inventories. One row is one system as described in one source entry.$t$,
 $t$The register shows what public bodies declare, not everything they use.$t$, 'monthly',
 $t$The Intelligence Hub is a living database. It is updated periodically: both databases are built to refresh on the first day of every month. Between one update and the next, records can be added, corrected or withdrawn, so a figure or a record you see today may read differently later. When you cite the Hub, give the date of the data.$t$,
 'algo_snapshots', NULL, NULL,
 jsonb_build_array(
   $t$It is not a list of all algorithms governments use. It contains only what public bodies have chosen, or been required, to declare. A country with many rows is a country that publishes more, not necessarily one that uses more. Bodies exempt from declaring (for example defence and intelligence) are absent.$t$,
   $t$Text in the "as published" fields is copied from the official source in its original language and has not been translated or edited. An empty field means the source does not state it; nothing was guessed.$t$,
   $t$Fields marked "derived" (policy area, what it does, technology, role in decisions) are our classifications. They were assigned only by written keyword and mapping rules, and each has a "basis": source_field (mapped from the source's own category), rule (keyword rule on the source text) or not_coded. They have not been checked row by row by a person.$t$,
   $t$The same system can appear twice when two sources list it (for example a city register and a national one). Such rows are flagged as possibly the same system, not removed.$t$,
   $t$Risk and impact labels are each source's own wording. Labels from different sources are not comparable.$t$,
   $t$Sources without an automatic monthly download are carried forward as they were last retrieved; each source shows its retrieval date.$t$),
 '/intelligence-hub/algorithm-register/methodology/', '/intelligence-hub/algorithm-register/', '/v1/algorithms', 'system', 40),
-- Publications (not datasets of the brief §4; registered for the admin and for M8.5 snapshots; not listed publicly).
('news', NULL, 'AI Policy News', 'News', 'publication', 'in_development', false, false, NULL, NULL, 'daily', NULL, 'news_stories', NULL, NULL, '[]', NULL, '/news/', '/v1/news', 'article', 50),
('weekly', NULL, 'AIPolicy Weekly', 'Weekly', 'publication', 'in_development', false, false, NULL, NULL, 'weekly', NULL, 'newsletter_editions', NULL, NULL, '[]', NULL, '/newsletter/', '/v1/newsletter', 'edition', 60),
-- 5–11. Planned observatories (brief §4). Internal descriptions summarise the brief; not public, no counts.
('impact-assessments', 5, 'AI Impact Assessment Registry', 'Impact Assessments', 'observatory', 'planned', false, false,
 'Planned (brief §4.5): AIAs, FRIAs, DPIAs relevant to AI, equality and human-rights assessments, public-sector AI risk assessments, conformity documentation, independent audits and accountability reports.',
 NULL, NULL, NULL, NULL, NULL, NULL, '["The existence of an assessment does not mean a system is safe, fair or compliant; the registry documents, it never certifies."]', NULL, NULL, NULL, 'assessment', 110),
('procurement', 6, 'AI Procurement & Vendor Database', 'Procurement', 'observatory', 'planned', false, false,
 'Planned (brief §4.6): AI-related tenders, awards and contracts from public procurement portals, with suppliers, values and disclosed oversight clauses.',
 NULL, NULL, NULL, NULL, NULL, NULL, '["A tender is not an award, an award is not a deployment, and a supplier is not necessarily the model developer."]', NULL, NULL, NULL, 'contract', 120),
('evaluations', 7, 'AI System Evaluation & Audit Observatory', 'Evaluations', 'observatory', 'planned', false, false,
 'Planned (brief §4.7): independent evaluations, audits and benchmark studies of AI systems and models, with methodology, populations, findings and limitations.',
 NULL, NULL, NULL, NULL, NULL, NULL, '["Incompatible metrics are never compared; every comparison states metric, population, task and context."]', NULL, NULL, NULL, 'evaluation', 130),
('enforcement', 8, 'AI Regulatory Enforcement & Litigation Tracker', 'Enforcement', 'observatory', 'planned', false, false,
 'Planned (brief §4.8): investigations, complaints, decisions, sanctions and appeals by courts, regulators, DPAs and other authorities concerning AI systems.',
 NULL, NULL, NULL, NULL, NULL, NULL, '["An investigation is never a finding; investigation, complaint, preliminary finding, final decision, appeal and overturned are kept apart."]', NULL, NULL, NULL, 'action', 140),
('accountability', 9, 'AI Accountability & Remedy Observatory', 'Accountability', 'observatory', 'planned', false, false,
 'Planned (brief §4.9): rights to explanation, human review, appeal and complaint channels, remedies and transparency obligations, per jurisdiction and institution.',
 NULL, NULL, NULL, NULL, NULL, NULL, '["A right in law is not necessarily accessible in practice: formal rights, documented procedures and observed implementation are distinguished."]', NULL, NULL, NULL, 'mechanism', 150),
('governance-implementation', 10, 'AI Governance Implementation Observatory', 'Governance Implementation', 'observatory', 'planned', false, false,
 'Planned (brief §4.10): a researcher-controlled indicator framework (de jure, institutional capacity, de facto) built from the other datasets and official reports.',
 NULL, NULL, NULL, NULL, NULL, NULL, '["No composite index without a methodology approved by the researchers."]', NULL, NULL, NULL, 'observation', 160),
('standards-implementation', 11, 'Standards Implementation Tracker', 'Standards Implementation', 'observatory', 'planned', false, false,
 'Planned (brief §4.11): adoption, legal recognition and implementation evidence of AI-relevant technical standards; complements the Law & Standards Database.',
 NULL, NULL, NULL, NULL, NULL, NULL, '["Standards texts are not reproduced unless licensed (metadata and short quotations only)."]', NULL, NULL, NULL, 'adoption', 170)
ON CONFLICT (id) DO NOTHING;
