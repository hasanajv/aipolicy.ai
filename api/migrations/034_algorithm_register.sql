-- Global Algorithm Register: the second database of the Intelligence Hub (docs/ALGORITHM-REGISTER.md).
-- Algorithmic and AI systems that public bodies have declared in official registers and inventories. It is kept apart
-- from the Hub's law and standards tables (intel_*): nothing here references them and nothing there references this.
-- Rows are copied from their sources in the original language; a row is never deleted, only marked withdrawn.

-- One row per monthly state of the register: the baseline import, then one per refresh.
CREATE TABLE IF NOT EXISTS algo_snapshots (
  id            text PRIMARY KEY,                               -- '2026-11', '2026-12', '2026-12-r2' (a second run in a month)
  kind          text NOT NULL CHECK (kind IN ('baseline','refresh')),
  data_as_of    timestamptz NOT NULL,                           -- the latest retrieval time in the snapshot
  built_at      timestamptz,
  imported_at   timestamptz NOT NULL DEFAULT now(),
  manifest      jsonb NOT NULL DEFAULT '{}',                    -- counts and file checksums of the imported snapshot
  stats         jsonb NOT NULL DEFAULT '{}',                    -- rows, new, changed, withdrawn, sources refreshed / failed
  failed        jsonb NOT NULL DEFAULT '[]',                    -- pages and files that could not be retrieved [{url, status, reason}]
  created_by    text NOT NULL DEFAULT 'import'
);

-- Every register or publication that was used or found (ingested or not).
CREATE TABLE IF NOT EXISTS algo_sources (
  id                      text PRIMARY KEY,
  name                    text NOT NULL,
  owner                   text,
  jurisdiction            text,                                 -- ISO code, or the source's wording ("international", "multiple (…)")
  level                   text,
  kind                    text NOT NULL DEFAULT 'official_register',
  url                     text,
  data_url                text,
  format                  text,
  licence                 text,
  mandate                 text,
  first_published         text,
  update_frequency_stated text,
  entries_in_source       integer,
  entries_ingested        integer NOT NULL DEFAULT 0,
  ingested                boolean NOT NULL DEFAULT false,
  not_ingested_reason     text,
  retrieved_at            timestamptz,                          -- when the rows now in the register were retrieved
  sha256                  text,
  machine_readable        boolean,
  automation_feasibility  text,
  fields_available        jsonb,
  notes                   text,
  collector               text,
  extra                   jsonb NOT NULL DEFAULT '{}',          -- the collectors' other notes (field coverage, spot checks)
  position                integer NOT NULL DEFAULT 0,
  -- Monthly refresh: 'automatic' = an adapter downloads the source again; 'manual' = rows are carried forward and their
  -- retrieval date is shown; 'none' = the source is not in the register.
  refresh_mode            text NOT NULL DEFAULT 'none' CHECK (refresh_mode IN ('automatic','manual','none')),
  last_refreshed          timestamptz,
  last_refresh_status     text CHECK (last_refresh_status IN ('baseline','ok','failed','carried_forward')),
  last_refresh_error      text,
  last_refresh_snapshot   text,
  last_refresh_stats      jsonb NOT NULL DEFAULT '{}',
  updated_at              timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS algo_systems (
  id                        text PRIMARY KEY,                   -- 'AR-' + 10 hex of sha256(source_id, source_record_id): stable across snapshots
  workbook_id               text,                               -- sequential id of the 2026-11 Excel deliverable (traceability only)
  kind                      text NOT NULL,
  source_id                 text NOT NULL REFERENCES algo_sources(id),
  source_record_id          text NOT NULL,
  entry_url                 text NOT NULL,
  retrieved_at              timestamptz NOT NULL,
  source_updated            text,
  jurisdiction              text NOT NULL,
  level                     text NOT NULL,
  subnational_unit          text,
  public_body               text NOT NULL,
  public_body_type          text,
  name_original             text NOT NULL,
  name_en                   text,
  language                  text,
  description_original      text,
  src_category              text,
  src_status                text,
  status                    text NOT NULL DEFAULT 'not_stated',
  start_date                text,
  end_date                  text,
  developer                 text,
  developer_type            text NOT NULL DEFAULT 'not_stated',
  src_risk_label            text,
  impact_assessment         text NOT NULL DEFAULT 'not_stated',
  impact_assessment_detail  text,
  personal_data             text NOT NULL DEFAULT 'not_stated',
  human_oversight_original  text,
  legal_basis_original      text,
  contact_original          text,
  policy_area               text NOT NULL DEFAULT 'not_coded',
  policy_area_basis         text NOT NULL DEFAULT 'not_coded',
  function                  text NOT NULL DEFAULT 'not_coded',
  function_basis            text NOT NULL DEFAULT 'not_coded',
  technology                text NOT NULL DEFAULT 'not_stated',
  technology_basis          text NOT NULL DEFAULT 'not_coded',
  automation_level          text NOT NULL DEFAULT 'not_stated',
  automation_basis          text NOT NULL DEFAULT 'not_coded',
  notes                     text,
  -- ours
  possible_duplicate_of     text,                               -- id of a row with the same country, body and name in another source
  start_year                integer,                            -- first year in start_date, for filtering
  body_norm                 text NOT NULL DEFAULT '',           -- normalised public body, for counting bodies
  content_hash              text NOT NULL DEFAULT '',           -- hash of the compared fields
  first_seen                text NOT NULL REFERENCES algo_snapshots(id),
  last_seen                 text NOT NULL REFERENCES algo_snapshots(id),
  withdrawn_at              timestamptz,                        -- set when a refresh no longer finds the entry in its source
  created_at                timestamptz NOT NULL DEFAULT now(),
  updated_at                timestamptz NOT NULL DEFAULT now(),
  -- Word search in the original language ('simple': no stemming, works for every language and in PGlite).
  search                    tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('simple', coalesce(name_original,'') || ' ' || coalesce(name_en,'')), 'A') ||
    setweight(to_tsvector('simple', coalesce(public_body,'') || ' ' || coalesce(subnational_unit,'') || ' ' || coalesce(developer,'')), 'B') ||
    setweight(to_tsvector('simple', left(coalesce(description_original,''), 6000)), 'C')) STORED,
  UNIQUE (source_id, source_record_id)
);
CREATE INDEX IF NOT EXISTS algo_systems_search_idx ON algo_systems USING gin (search);
CREATE INDEX IF NOT EXISTS algo_systems_country_idx ON algo_systems (jurisdiction, kind);
CREATE INDEX IF NOT EXISTS algo_systems_source_idx ON algo_systems (source_id);
CREATE INDEX IF NOT EXISTS algo_systems_kind_idx ON algo_systems (kind);
CREATE INDEX IF NOT EXISTS algo_systems_level_idx ON algo_systems (level);
CREATE INDEX IF NOT EXISTS algo_systems_status_idx ON algo_systems (status);
CREATE INDEX IF NOT EXISTS algo_systems_policy_idx ON algo_systems (policy_area);
CREATE INDEX IF NOT EXISTS algo_systems_function_idx ON algo_systems (function);
CREATE INDEX IF NOT EXISTS algo_systems_technology_idx ON algo_systems (technology);
CREATE INDEX IF NOT EXISTS algo_systems_role_idx ON algo_systems (automation_level);
CREATE INDEX IF NOT EXISTS algo_systems_year_idx ON algo_systems (start_year);
CREATE INDEX IF NOT EXISTS algo_systems_body_idx ON algo_systems (jurisdiction, body_norm);
CREATE INDEX IF NOT EXISTS algo_systems_name_idx ON algo_systems (lower(name_original));
CREATE INDEX IF NOT EXISTS algo_systems_withdrawn_idx ON algo_systems (withdrawn_at) WHERE withdrawn_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS algo_systems_dup_idx ON algo_systems (possible_duplicate_of) WHERE possible_duplicate_of IS NOT NULL;

-- Country by country (and US state, Canadian province, city): what was found and what was not.
CREATE TABLE IF NOT EXISTS algo_coverage (
  id             serial PRIMARY KEY,
  position       integer NOT NULL DEFAULT 0,
  collector      text,
  iso2           text,
  country        text NOT NULL,
  unit           text,
  level          text,
  status         text NOT NULL,                                 -- the researchers' wording
  result         text NOT NULL,                                 -- ingested | found_not_ingested | none_found | not_checked
  register_name  text,
  url            text,
  legal_mandate  text,
  entries        integer,
  notes          text,
  extra          jsonb NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS algo_coverage_iso_idx ON algo_coverage (iso2);

-- Public-sector algorithm registers worldwide, including ones not taken in.
CREATE TABLE IF NOT EXISTS algo_landscape (
  id                       serial PRIMARY KEY,
  position                 integer NOT NULL DEFAULT 0,
  name                     text NOT NULL,
  owner                    text,
  country                  text,
  level                    text,
  status                   text,
  year_started             text,
  mandatory_or_voluntary   text,
  legal_or_policy_mandate  text,
  approx_entries           integer,
  machine_readable         boolean,
  licence                  text,
  url                      text,
  evidence_url             text,
  notes                    text
);

-- What each monthly update found: new, changed (with the old and new value of each field) and withdrawn systems.
-- The baseline import writes no rows here: its systems are the starting point, not news.
CREATE TABLE IF NOT EXISTS algo_changes (
  id          bigserial PRIMARY KEY,
  snapshot    text NOT NULL REFERENCES algo_snapshots(id),
  system_id   text NOT NULL REFERENCES algo_systems(id),
  source_id   text NOT NULL,
  change      text NOT NULL CHECK (change IN ('new','changed','withdrawn')),
  fields      jsonb NOT NULL DEFAULT '[]',                      -- [{field, from, to}]
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS algo_changes_snapshot_idx ON algo_changes (snapshot, change);
CREATE INDEX IF NOT EXISTS algo_changes_system_idx ON algo_changes (system_id, id);

-- Refresh runs. A run asked for in the admin panel waits here as 'queued' until the worker takes it.
CREATE TABLE IF NOT EXISTS algo_runs (
  id            bigserial PRIMARY KEY,
  period        text NOT NULL,                                  -- the month the run belongs to (UTC), e.g. '2026-12'
  trigger       text NOT NULL CHECK (trigger IN ('scheduled','manual','command_line')),
  status        text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','completed','partial','failed')),
  only_sources  text[],                                         -- null = every automatic source
  snapshot      text REFERENCES algo_snapshots(id),
  requested_by  text NOT NULL,
  requested_at  timestamptz NOT NULL DEFAULT now(),
  started_at    timestamptz,
  finished_at   timestamptz,
  stats         jsonb NOT NULL DEFAULT '{}',
  sources       jsonb NOT NULL DEFAULT '[]',                    -- per source: status, rows, new, changed, withdrawn, error
  log           jsonb NOT NULL DEFAULT '[]',
  error         text
);
-- One scheduled run per month, whatever else was started by hand.
CREATE UNIQUE INDEX IF NOT EXISTS algo_runs_scheduled_idx ON algo_runs (period) WHERE trigger = 'scheduled';
CREATE INDEX IF NOT EXISTS algo_runs_status_idx ON algo_runs (status, requested_at);

-- Files kept under the Hub storage volume (HUB_STORAGE_DIR): the Excel export of each snapshot, the raw files each
-- refresh downloaded, the run log. Paths are relative to the storage root and start with 'algorithm-register/'.
CREATE TABLE IF NOT EXISTS algo_files (
  id            bigserial PRIMARY KEY,
  snapshot      text REFERENCES algo_snapshots(id),
  run_id        bigint REFERENCES algo_runs(id),
  kind          text NOT NULL CHECK (kind IN ('workbook','raw','run_log')),
  source_id     text,
  filename      text NOT NULL,
  storage_path  text NOT NULL UNIQUE,
  bytes         bigint NOT NULL,
  sha256        text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS algo_files_snapshot_idx ON algo_files (snapshot, kind);
