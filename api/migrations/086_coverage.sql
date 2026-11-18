-- M4.11: coverage matrix and population dashboard (brief §19 "coverage matrix per jurisdiction", §27 "per dataset report …
-- population dashboard"; docs/COVERAGE.md).
--
-- Computed by the daily job "coverage" (jobs/coverage.ts) from the real tables only (src_sources, src_attempts,
-- src_suggestions, the datasets' own tables, ev_verification, qa_issues). No number is entered by hand except the
-- free-text coverage limitations. Zero means zero; a cell with no record is shown as "no records collected yet", never as
-- absence of activity. Admin only (no public view: a public coverage page would be a [COPY] milestone).

CREATE TABLE IF NOT EXISTS cov_runs (
  id           bigserial PRIMARY KEY,
  started_at   timestamptz NOT NULL DEFAULT now(),
  finished_at  timestamptz,
  run_by       text NOT NULL,
  ok           boolean,
  error        text,
  stats        jsonb NOT NULL DEFAULT '{}'
);

-- The jurisdictions present: every row of `countries` (countries, EU, INT) and the sub-national units that appear in the
-- data (Register entries' sub-national unit, ISO 3166-2 codes on observatory records and registered sources).
CREATE TABLE IF NOT EXISTS cov_jurisdictions (
  code        text PRIMARY KEY,                       -- ISO 3166-1 alpha-2, EU, INT; sub-national: <CC>-<ISO 3166-2 part> or <CC>:<unit name>
  name        text NOT NULL,
  kind        text NOT NULL CHECK (kind IN ('country','supranational','international','subnational','unrecorded')),   -- unrecorded: records with no jurisdiction
  country     text,                                   -- the country of a sub-national unit
  basis       text NOT NULL,                          -- countries table, algo_systems.subnational_unit, obs_records.jurisdiction, src_sources.jurisdiction
  run_id      bigint REFERENCES cov_runs(id) ON DELETE SET NULL
);

-- The latest matrix: one row per jurisdiction × dataset (replaced by every run; history per dataset in cov_dataset_days).
CREATE TABLE IF NOT EXISTS cov_cells (
  jurisdiction          text NOT NULL,
  dataset               text NOT NULL,
  run_id                bigint NOT NULL REFERENCES cov_runs(id) ON DELETE CASCADE,
  -- sources
  sources_identified    integer NOT NULL DEFAULT 0,   -- registered + pending suggestions proposing this dataset and jurisdiction
  sources_suggested     integer NOT NULL DEFAULT 0,
  sources_registered    integer NOT NULL DEFAULT 0,
  sources_official      integer NOT NULL DEFAULT 0,
  sources_collected     integer NOT NULL DEFAULT 0,   -- registered sources with at least one successful collection attempt (src_attempts)
  sources_success_recorded integer NOT NULL DEFAULT 0,-- registered sources whose collector recorded a success (src_sources.last_success_at)
  sources_not_collected integer NOT NULL DEFAULT 0,   -- registered with access not_collected_* (incl. paid)
  sources_paid          integer NOT NULL DEFAULT 0,   -- "Not collected: paid access"
  languages             text[] NOT NULL DEFAULT '{}',
  -- records (NULL = not applicable to this dataset, never "zero")
  records_collected     integer,
  candidates            integer,
  extracted             integer,
  valid                 integer,                      -- extracted records without an error in the latest data-quality run (NULL: no run)
  verified              jsonb NOT NULL DEFAULT '{}',  -- {dimension: records at its verified value} (ev_verification, current rows)
  verified_human        integer,                      -- human_review = individually_reviewed
  primary_source_records integer,                     -- source_authority = tier1_official_primary
  published             integer,
  awaiting_review       integer,
  rejected              integer,
  unresolved_duplicates integer,
  suppressed            boolean NOT NULL DEFAULT false,   -- Bias Registry cells below the small-count threshold: counts withheld
  last_collection_at    timestamptz,
  primary_source_coverage boolean NOT NULL DEFAULT false,
  PRIMARY KEY (jurisdiction, dataset)
);
CREATE INDEX IF NOT EXISTS cov_cells_dataset_idx ON cov_cells (dataset);

-- The per-dataset population report of each run day (brief §27), kept as history.
CREATE TABLE IF NOT EXISTS cov_dataset_days (
  day      date NOT NULL,
  dataset  text NOT NULL,
  run_id   bigint REFERENCES cov_runs(id) ON DELETE SET NULL,
  report   jsonb NOT NULL,
  PRIMARY KEY (day, dataset)
);

-- Coverage limitations and known gaps written by people (free text). dataset '*' = every dataset of the jurisdiction;
-- jurisdiction '*' = the dataset as a whole (the "known gaps" of its report).
CREATE TABLE IF NOT EXISTS cov_limitations (
  jurisdiction text NOT NULL,
  dataset      text NOT NULL,
  text         text NOT NULL,
  updated_by   text NOT NULL,
  updated_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (jurisdiction, dataset)
);
