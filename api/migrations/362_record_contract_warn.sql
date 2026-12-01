-- The record contract, WARN MODE (technical backbone review of 1 Dec 2026, §1 "Record contract" and §7 item 11: start in
-- warn mode, enforce later). Nothing here changes a row or a constraint of an existing table:
--   aip_record_types  every family of public fact-bearing rows: code, the table, the id prefix of its platform ids, the
--                     target (aip_targets) it belongs to, and whether it is a database or an observatory view (the
--                     dividing rule). test/record-contract.test.ts and `npm run contract:report` read it and REPORT (not
--                     fail) every table that is not registered and every rule of the contract a table does not keep yet;
--                     the report is docs/architecture/RECORD-CONTRACT-STATUS.md.
--   aip_date_basis    the one vocabulary of date bases (contract D12). New date-basis columns use it; the existing free-text
--                     and per-table enums are mapped later (never by guessing: an unmappable basis becomes NULL plus a review
--                     task).
-- Rollback: DROP TABLE aip_record_types; DROP TYPE aip_date_basis;
DO $$ BEGIN
  CREATE TYPE aip_date_basis AS ENUM ('stated_in_document','official_announcement','publication_metadata','page_modified','repository_created','file_name','registry_entry','person_entered');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS aip_record_types (
  code                 text PRIMARY KEY CHECK (code ~ '^[a-z][a-z0-9_]{1,62}$'),   -- the table holding the type's own fields
  family_table         text NOT NULL,                                              -- where its state, publication and provenance live
  id_prefix            text,                                                       -- pid = <prefix>-<id> (NULL: uuid ids, prefix to assign)
  dataset_id           text REFERENCES aip_targets(id) ON DELETE RESTRICT,
  is_database          boolean NOT NULL,
  is_observatory_view  boolean NOT NULL DEFAULT false,
  note                 text,
  CONSTRAINT aip_record_types_dividing_rule CHECK (NOT (is_database AND is_observatory_view))
);

INSERT INTO aip_record_types (code, family_table, id_prefix, dataset_id, is_database, is_observatory_view, note) VALUES
  ('intel_records',        'intel_records',        NULL,  'law-and-standards',         true,  false, 'uuid ids; prefix to be assigned (contract A1)'),
  ('intel_institutions',   'intel_institutions',   NULL,  'law-and-standards',         true,  false, 'uuid ids'),
  ('im_cases',             'im_cases',             'IM',  'incident-map',              true,  false, NULL),
  ('algo_systems',         'algo_systems',         NULL,  'algorithm-register',        true,  false, 'bigserial ids'),
  ('gov_observations',     'gov_observations',     NULL,  'governance-implementation', true,  false, 'bigserial ids'),
  ('lpm_cells',            'lpm_cells',            NULL,  'law-provision-matrix',      true,  false, 'pid lpm:<law>/<provision> in aip_verdicts'),
  ('lpm_threshold_values', 'lpm_threshold_values', 'TV',  'law-thresholds',            true,  false, NULL),
  ('enf_actions',          'obs_records', 'EN', 'enforcement',              true,  false, NULL),
  ('ia_assessments',       'obs_records', 'IA', 'impact-assessments',       true,  false, NULL),
  ('evo_evaluations',      'obs_records', 'EV', 'evaluations',              true,  false, NULL),
  ('std_adoptions',        'obs_records', 'ST', 'standards-implementation', true,  false, NULL),
  ('acc_mechanisms',       'obs_records', 'AM', 'accountability',           true,  false, NULL),
  ('aim_models',           'obs_records', 'MD', 'ai-models',                false, false, NULL),
  ('rp_publications',      'obs_records', 'RP', 'research-publications',    false, false, NULL),
  ('obd_developments',     'obs_records', 'OD', 'observatory-developments', false, false, NULL),
  ('osc_commitments',      'obs_records', 'SC', 'safety-commitments',       false, false, NULL),
  ('osf_frameworks',       'obs_records', 'SF', 'safety-frameworks',        false, false, NULL),
  ('ogm_measures',         'obs_records', 'GM', 'strategic-measures',       false, false, 'investments only since migration 355'),
  ('arr_statements',       'obs_records', 'RR', 'ai-risk-register',         false, false, NULL),
  ('asi_incidents',        'obs_records', 'SI', 'ai-security-incidents',    false, false, NULL),
  ('ara_assessments',      'obs_records', 'RA', 'ai-risk-assessments',      false, false, NULL),
  ('sev_studies',          'obs_records', 'SE', 'socioeconomic-evidence',   false, false, NULL),
  ('sei_series',           'obs_records', 'SX', 'socioeconomic-indicators', false, false, NULL),
  ('spo_findings',         'obs_records', 'PO', 'public-opinion-ai',        false, false, NULL)
ON CONFLICT (code) DO NOTHING;
