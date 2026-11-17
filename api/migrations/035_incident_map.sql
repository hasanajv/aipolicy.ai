-- AI Incident Map: a database of the Bias Registry arm (docs/INCIDENT-MAP.md).
-- A sourced record of documented cases in which an automated or AI system harmed people. Cases name real
-- organisations, so NOTHING is public automatically: every case has an editorial state and the public API returns
-- only state = 'published'. Every publish, edit and unpublish is recorded (im_history). Its tables all start with im_.

CREATE TABLE IF NOT EXISTS im_cases (
  id                  text PRIMARY KEY,                    -- public id, 'IM-' + 6 hex characters of the hash of the key; never changes
  key                 text NOT NULL UNIQUE,                -- the collector's stable slug (import upserts by it)
  -- the fields of the data specification
  title               text NOT NULL,
  case_name           text,
  summary             text NOT NULL DEFAULT '',
  what_the_system_did text NOT NULL DEFAULT '',
  country             text NOT NULL,                       -- ISO 3166-1 alpha-2, where the harm occurred
  other_countries     text[] NOT NULL DEFAULT '{}',
  place               text,
  lat                 double precision,                    -- only for a specific place; a country centroid is never stored
  lon                 double precision,
  date_start          text,                                -- YYYY, YYYY-MM or YYYY-MM-DD
  date_key            text,
  year                integer,                             -- of date_key (else date_start); kept by the application
  sector              text,
  system_name         text,
  system_type         text,
  ai_involved         text,
  deployer            text NOT NULL DEFAULT '',
  deployer_type       text,
  developer           text,
  harm_types          text[] NOT NULL DEFAULT '{}',
  affected_groups     text[] NOT NULL DEFAULT '{}',
  protected_grounds   text[] NOT NULL DEFAULT '{}',
  people_affected     text,
  legal_status        text,
  status_group        text GENERATED ALWAYS AS (CASE
                        WHEN legal_status IN ('final_court_ruling','regulator_decision','official_inquiry_finding','acknowledged_by_operator') THEN 'established'
                        WHEN legal_status IN ('court_ruling_under_appeal','regulator_decision_under_appeal','settlement_no_admission','pending_litigation','regulator_investigation_open') THEN 'alleged_or_pending'
                        WHEN legal_status IN ('study_or_audit_finding','reported_only') THEN 'reported' END) STORED,
  status_as_of        text,
  status_source_url   text,                                -- the source that establishes the legal status (import: the first source)
  outcome             text,
  sanction_amount     numeric,
  sanction_currency   text,
  subject_position    text,
  evidence_grade      text CHECK (evidence_grade IS NULL OR evidence_grade IN ('A','B','C')),
  related             jsonb NOT NULL DEFAULT '[]',         -- [{kind, note, url}]
  -- internal: never returned by the public API
  collector           text,
  collector_confidence text,
  review_note         text,
  editor_notes        text,
  -- editorial state
  state               text NOT NULL DEFAULT 'in_review' CHECK (state IN ('candidate','in_review','published','rejected','unpublished')),
  state_reason        text,                                -- why it was rejected or unpublished (internal)
  published_at        timestamptz,                         -- of the current publication
  published_by        text,
  first_published_at  timestamptz,
  public_updated_at   timestamptz,                         -- last change to what the public sees
  -- what an editor changed by hand: a later import never overwrites these fields ('sources' and 'timeline' count as one field each)
  edited_fields       text[] NOT NULL DEFAULT '{}',
  edited_at           timestamptz,
  edited_by           text,
  -- import bookkeeping
  import_snapshot     text,
  imported_at         timestamptz,
  import_pending      jsonb,                               -- a later snapshot differs from this PUBLISHED case: kept here for a person to apply
  -- flags set by the monthly check
  status_review_due   boolean NOT NULL DEFAULT false,
  dead_primary_source boolean NOT NULL DEFAULT false,
  created_by          text NOT NULL DEFAULT 'import',
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  search              tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('simple', coalesce(title,'') || ' ' || coalesce(case_name,'') || ' ' || coalesce(system_name,'')), 'A') ||
    setweight(to_tsvector('simple', coalesce(deployer,'') || ' ' || coalesce(developer,'') || ' ' || coalesce(place,'')), 'B') ||
    setweight(to_tsvector('simple', coalesce(summary,'') || ' ' || coalesce(what_the_system_did,'') || ' ' || coalesce(outcome,'')), 'C')) STORED
);
CREATE INDEX IF NOT EXISTS im_cases_state_idx ON im_cases (state, country);
CREATE INDEX IF NOT EXISTS im_cases_search_idx ON im_cases USING gin (search);
CREATE INDEX IF NOT EXISTS im_cases_date_idx ON im_cases (date_key);

-- Sources of a case, in order (position 0 is the strongest). http_status, last_checked and ok are the link health:
-- at import the collector's own retrieval, afterwards the monthly check. ok = null means "could not be judged"
-- (not checked yet, blocked for automated readers, or robots.txt does not allow the check).
CREATE TABLE IF NOT EXISTS im_sources (
  id            bigserial PRIMARY KEY,
  case_id       text NOT NULL REFERENCES im_cases(id) ON DELETE CASCADE,
  position      integer NOT NULL,
  url           text NOT NULL,
  title         text,
  publisher     text,
  type          text,
  date          text,
  language      text,
  retrieved_at  timestamptz,
  supports      text,
  quote         text,
  http_status   integer,
  last_checked  timestamptz,
  ok            boolean,
  check_note    text
);
CREATE INDEX IF NOT EXISTS im_sources_case_idx ON im_sources (case_id, position);
CREATE INDEX IF NOT EXISTS im_sources_url_idx ON im_sources (url);

CREATE TABLE IF NOT EXISTS im_timeline (
  id            bigserial PRIMARY KEY,
  case_id       text NOT NULL REFERENCES im_cases(id) ON DELETE CASCADE,
  position      integer NOT NULL,
  date          text,
  event         text NOT NULL,
  source_index  integer                                    -- position of the source in im_sources, or null
);
CREATE INDEX IF NOT EXISTS im_timeline_case_idx ON im_timeline (case_id, position);

-- Corrections are public: a dated note shown on the case page.
CREATE TABLE IF NOT EXISTS im_corrections (
  id            bigserial PRIMARY KEY,
  case_id       text NOT NULL REFERENCES im_cases(id) ON DELETE CASCADE,
  date          date NOT NULL DEFAULT current_date,
  note          text NOT NULL,
  created_by    text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS im_corrections_case_idx ON im_corrections (case_id, date);

-- Internal audit trail of a case: who did what and when, with the old and the new value of every field.
CREATE TABLE IF NOT EXISTS im_history (
  id            bigserial PRIMARY KEY,
  case_id       text NOT NULL REFERENCES im_cases(id) ON DELETE CASCADE,
  at            timestamptz NOT NULL DEFAULT now(),
  actor         text NOT NULL,
  action        text NOT NULL,                             -- imported, created, edited, published, published_anyway, unpublished, rejected, reopened, status_changed, corrected, note, import_update, link_check, flag
  fields        jsonb NOT NULL DEFAULT '[]',               -- [{field, from, to}]
  note          text
);
CREATE INDEX IF NOT EXISTS im_history_case_idx ON im_history (case_id, id);

-- The public list of changes. Shown only for cases that are published at the time of the request.
CREATE TABLE IF NOT EXISTS im_changes (
  id            bigserial PRIMARY KEY,
  case_id       text NOT NULL REFERENCES im_cases(id) ON DELETE CASCADE,
  change        text NOT NULL CHECK (change IN ('added','updated','status_changed','corrected','withdrawn')),
  date          timestamptz NOT NULL DEFAULT now(),
  note          text,
  created_by    text NOT NULL
);
CREATE INDEX IF NOT EXISTS im_changes_case_idx ON im_changes (case_id, id);
CREATE INDEX IF NOT EXISTS im_changes_date_idx ON im_changes (date);

-- Official feeds and pages the monthly intake reads.
CREATE TABLE IF NOT EXISTS im_feeds (
  id              text PRIMARY KEY,
  name            text NOT NULL,
  publisher       text,
  url             text NOT NULL,
  kind            text NOT NULL DEFAULT 'rss' CHECK (kind IN ('rss','html')),
  country         text,
  language        text,
  enabled         boolean NOT NULL DEFAULT true,
  disabled_reason text,
  position        integer NOT NULL DEFAULT 0,
  last_fetched_at timestamptz,
  last_status     text,                                    -- ok | failed
  last_error      text,
  last_items      integer,
  last_matches    integer,
  created_by      text NOT NULL DEFAULT 'system',
  created_at      timestamptz NOT NULL DEFAULT now()
);

-- Monthly intake: items from the feeds that match the keyword rules. A candidate is never public; a person
-- dismisses it or starts a case from it.
CREATE TABLE IF NOT EXISTS im_candidates (
  id               bigserial PRIMARY KEY,
  url              text NOT NULL UNIQUE,
  title            text NOT NULL,
  summary          text,
  publisher        text,
  feed_id          text REFERENCES im_feeds(id) ON DELETE SET NULL,
  matched_keywords text[] NOT NULL DEFAULT '{}',
  published_at     timestamptz,
  fetched_at       timestamptz NOT NULL DEFAULT now(),
  run_id           bigint,
  state            text NOT NULL DEFAULT 'new' CHECK (state IN ('new','dismissed','promoted')),
  promoted_case_id text REFERENCES im_cases(id) ON DELETE SET NULL,
  decided_by       text,
  decided_at       timestamptz
);
CREATE INDEX IF NOT EXISTS im_candidates_state_idx ON im_candidates (state, fetched_at);

-- Runs of the monthly check. One scheduled run per month; "run now" in the admin panel adds a manual one.
CREATE TABLE IF NOT EXISTS im_runs (
  id            bigserial PRIMARY KEY,
  period        text NOT NULL,
  trigger       text NOT NULL CHECK (trigger IN ('scheduled','manual','command_line')),
  status        text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','completed','partial','failed')),
  requested_by  text NOT NULL,
  requested_at  timestamptz NOT NULL DEFAULT now(),
  started_at    timestamptz,
  finished_at   timestamptz,
  stats         jsonb NOT NULL DEFAULT '{}',
  feeds         jsonb NOT NULL DEFAULT '[]',
  log           jsonb NOT NULL DEFAULT '[]',
  error         text
);
CREATE UNIQUE INDEX IF NOT EXISTS im_runs_scheduled_idx ON im_runs (period) WHERE trigger = 'scheduled';
CREATE INDEX IF NOT EXISTS im_runs_status_idx ON im_runs (status, requested_at);

-- Files kept under the Hub storage volume (HUB_STORAGE_DIR/incident-map/…): the monthly Excel and JSON snapshot of
-- the published cases and the run log.
CREATE TABLE IF NOT EXISTS im_files (
  id            bigserial PRIMARY KEY,
  run_id        bigint REFERENCES im_runs(id),
  period        text,
  kind          text NOT NULL CHECK (kind IN ('workbook','json','run_log')),
  filename      text NOT NULL,
  storage_path  text NOT NULL UNIQUE,
  bytes         bigint NOT NULL,
  sha256        text NOT NULL,
  cases         integer,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------------------------------------------
-- Global Algorithm Register: administration (Task B). An entry can be hidden from the public site with a reason
-- (for example after a complaint): hidden entries are left out of every public endpoint and export, the monthly
-- refresh never un-hides them, and every hide and unhide is recorded. A source's automatic refresh can be switched
-- off. Internal notes never leave the admin panel.
ALTER TABLE algo_systems ADD COLUMN IF NOT EXISTS hidden_at timestamptz;
ALTER TABLE algo_systems ADD COLUMN IF NOT EXISTS hidden_by text;
ALTER TABLE algo_systems ADD COLUMN IF NOT EXISTS hidden_reason text;
ALTER TABLE algo_systems ADD COLUMN IF NOT EXISTS internal_note text;
CREATE INDEX IF NOT EXISTS algo_systems_hidden_idx ON algo_systems (hidden_at) WHERE hidden_at IS NOT NULL;
ALTER TABLE algo_sources ADD COLUMN IF NOT EXISTS refresh_enabled boolean NOT NULL DEFAULT true;
CREATE TABLE IF NOT EXISTS algo_admin_log (
  id          bigserial PRIMARY KEY,
  system_id   text REFERENCES algo_systems(id) ON DELETE CASCADE,
  source_id   text,
  at          timestamptz NOT NULL DEFAULT now(),
  actor       text NOT NULL,
  action      text NOT NULL,                               -- hidden, unhidden, note, source_refresh_off, source_refresh_on
  note        text
);
CREATE INDEX IF NOT EXISTS algo_admin_log_system_idx ON algo_admin_log (system_id, id);
