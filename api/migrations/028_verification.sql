-- Intelligence Hub: source verification, verification history, monthly runs and the data archive.
--
-- Principles enforced here, not only in code:
--   * a check row exists only for a check that was actually performed (the engine writes one row per attempt);
--   * a source that could not be retrieved can never carry a "verified" outcome (CHECK constraints below);
--   * results are never overwritten: every run adds rows; the newest row is the current one.

-- One verification or monitoring run (the baseline verification of a dataset, a monthly cycle, a manual recheck).
CREATE TABLE IF NOT EXISTS intel_verification_runs (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind          text NOT NULL CHECK (kind IN ('baseline','monthly','manual','recheck')),
  label         text NOT NULL,
  period        text CHECK (period IS NULL OR period ~ '^\d{4}-\d{2}$'),   -- monthly runs: the month they cover
  status        text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','paused','completed','partial','failed','cancelled')),
  scope         jsonb NOT NULL DEFAULT '{}',     -- what was asked for: countries, record ids, "all"
  progress      jsonb NOT NULL DEFAULT '{}',     -- per-country / per-stage progress, so an interrupted run can resume
  stats         jsonb NOT NULL DEFAULT '{}',     -- counts by outcome, sources checked, failures, AI cost
  error         text,
  requested_by  text NOT NULL,
  engine        text,                            -- e.g. "verify-engine 1.0"
  created_at    timestamptz NOT NULL DEFAULT now(),
  started_at    timestamptz,
  finished_at   timestamptz
);
-- Only one monthly run per month (duplicate-run protection).
CREATE UNIQUE INDEX IF NOT EXISTS intel_verification_runs_month_idx ON intel_verification_runs (period) WHERE kind = 'monthly';
CREATE INDEX IF NOT EXISTS intel_verification_runs_status_idx ON intel_verification_runs (status, created_at DESC);

-- One row per source per run: what was requested, what came back, what the content supports.
CREATE TABLE IF NOT EXISTS intel_source_checks (
  id                  bigserial PRIMARY KEY,
  run_id              uuid NOT NULL REFERENCES intel_verification_runs(id) ON DELETE RESTRICT,
  url                 text NOT NULL,
  final_url           text,
  source_role         text NOT NULL CHECK (source_role IN ('official','secondary','reference')),
  source_tier         smallint CHECK (source_tier BETWEEN 1 AND 4),   -- 1 primary official · 2 international organisation · 3 reputable secondary · 4 other
  proposal_id         uuid REFERENCES intel_proposals(id) ON DELETE SET NULL,
  record_id           uuid REFERENCES intel_records(id) ON DELETE SET NULL,
  institution_id      uuid REFERENCES intel_institutions(id) ON DELETE SET NULL,
  country             text,
  method              text NOT NULL CHECK (method IN ('http','browser','api','manual')),
  checked_at          timestamptz NOT NULL DEFAULT now(),
  http_status         integer,                   -- NULL when no response was received
  access              text NOT NULL CHECK (access IN ('ok','not_found','blocked_robots','blocked_access','challenge','timeout','too_large','refused','error')),
  content_retrieved   boolean NOT NULL DEFAULT false,
  mime                text,
  bytes               integer,
  sha256              text,                      -- of the retrieved body
  page_title          text,
  language            text,
  evidence_path       text,                      -- where the retrieved text is stored (application storage), when kept
  text_chars          integer,
  document_identified boolean,                   -- the retrieved page is (or contains) the instrument it is cited for
  claims              jsonb NOT NULL DEFAULT '[]',  -- [{field, claimed, verdict: supported|contradicted|not_stated, quote, found}]
  outcome             text NOT NULL CHECK (outcome IN ('supports','partly_supports','does_not_support','contradicts','retrieved_not_assessed','access_blocked','broken_link','error')),
  outcome_reason      text,
  process             text NOT NULL,             -- the engine version, or the reviewer's name for a manual check
  ai_model            text,
  -- A source that was not actually retrieved cannot support anything.
  CONSTRAINT source_check_needs_content CHECK (outcome NOT IN ('supports','partly_supports','contradicts','does_not_support') OR (content_retrieved AND sha256 IS NOT NULL AND http_status BETWEEN 200 AND 299)),
  CONSTRAINT source_check_content_means_ok CHECK (NOT content_retrieved OR access = 'ok'),
  -- "supports" needs at least one claim with a quote found in the retrieved text (the engine checks the quote; this keeps the row honest).
  CONSTRAINT source_check_support_needs_claims CHECK (outcome NOT IN ('supports','partly_supports') OR jsonb_array_length(claims) > 0)
);
CREATE INDEX IF NOT EXISTS intel_source_checks_run_idx ON intel_source_checks (run_id);
CREATE INDEX IF NOT EXISTS intel_source_checks_proposal_idx ON intel_source_checks (proposal_id, checked_at DESC);
CREATE INDEX IF NOT EXISTS intel_source_checks_record_idx ON intel_source_checks (record_id, checked_at DESC);
CREATE INDEX IF NOT EXISTS intel_source_checks_url_idx ON intel_source_checks (url, checked_at DESC);

-- The verification decision for one record (or proposal, or institution) in one run. History: never updated in place.
CREATE TABLE IF NOT EXISTS intel_record_verifications (
  id                         bigserial PRIMARY KEY,
  run_id                     uuid NOT NULL REFERENCES intel_verification_runs(id) ON DELETE RESTRICT,
  proposal_id                uuid REFERENCES intel_proposals(id) ON DELETE CASCADE,
  record_id                  uuid REFERENCES intel_records(id) ON DELETE CASCADE,
  institution_id             uuid REFERENCES intel_institutions(id) ON DELETE CASCADE,
  outcome                    text NOT NULL CHECK (outcome IN ('verified_primary','verified_multiple','partially_verified','secondary_only','access_blocked','broken_link','contradicted','outdated','unable_to_verify','not_applicable')),
  -- Three separate confidences: that the instrument exists, that its recorded legal status is current, that its implementation is as described.
  confidence_existence       text NOT NULL DEFAULT 'none' CHECK (confidence_existence IN ('high','medium','low','none')),
  confidence_status          text NOT NULL DEFAULT 'none' CHECK (confidence_status IN ('high','medium','low','none')),
  confidence_implementation  text NOT NULL DEFAULT 'not_assessed' CHECK (confidence_implementation IN ('high','medium','low','none','not_assessed')),
  check_ids                  bigint[] NOT NULL DEFAULT '{}',     -- the source checks this decision rests on
  supported_fields           text[] NOT NULL DEFAULT '{}',
  unresolved_fields          text[] NOT NULL DEFAULT '{}',
  contradictions             jsonb NOT NULL DEFAULT '[]',        -- [{field, recorded, found, source_check_id, quote}]
  proposed_corrections       jsonb NOT NULL DEFAULT '{}',        -- field → value found in a primary source (applied only by a reviewer)
  summary                    text,
  needs_human_review         boolean NOT NULL DEFAULT true,
  decided_by                 text NOT NULL,                       -- "verify-engine 1.0" or a reviewer's name
  created_at                 timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT one_subject CHECK ((proposal_id IS NOT NULL)::int + (record_id IS NOT NULL)::int + (institution_id IS NOT NULL)::int = 1),
  -- A "verified" decision must rest on at least one source check.
  CONSTRAINT verified_needs_checks CHECK (outcome NOT IN ('verified_primary','verified_multiple','partially_verified','contradicted') OR cardinality(check_ids) > 0)
);
CREATE INDEX IF NOT EXISTS intel_record_verifications_proposal_idx ON intel_record_verifications (proposal_id, created_at DESC);
CREATE INDEX IF NOT EXISTS intel_record_verifications_record_idx ON intel_record_verifications (record_id, created_at DESC);
CREATE INDEX IF NOT EXISTS intel_record_verifications_run_idx ON intel_record_verifications (run_id, outcome);

-- The latest decision, copied onto the subject for fast filtering and display (the history stays in the table above).
ALTER TABLE intel_proposals ADD COLUMN IF NOT EXISTS verification_outcome text;
ALTER TABLE intel_proposals ADD COLUMN IF NOT EXISTS verification_at timestamptz;
ALTER TABLE intel_records ADD COLUMN IF NOT EXISTS verification_outcome text;
ALTER TABLE intel_records ADD COLUMN IF NOT EXISTS verification_at timestamptz;
ALTER TABLE intel_institutions ADD COLUMN IF NOT EXISTS verification_outcome text;
ALTER TABLE intel_institutions ADD COLUMN IF NOT EXISTS verification_at timestamptz;
CREATE INDEX IF NOT EXISTS intel_records_verification_idx ON intel_records (verification_outcome);
CREATE INDEX IF NOT EXISTS intel_proposals_verification_idx ON intel_proposals (verification_outcome);

-- Files produced by a run or by an administrator: workbooks, CSV exports, reports, run logs. Stored in application storage.
CREATE TABLE IF NOT EXISTS intel_archives (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id           uuid REFERENCES intel_verification_runs(id) ON DELETE SET NULL,
  period           text,                         -- YYYY-MM the file belongs to
  kind             text NOT NULL CHECK (kind IN ('workbook','csv','verification_report','monthly_report','source_check_report','run_log','protocol','codebook','original_dataset')),
  title            text NOT NULL,
  filename         text NOT NULL,
  storage_path     text NOT NULL,                -- relative to the storage root
  bytes            integer NOT NULL,
  sha256           text NOT NULL,
  dataset_version  text,
  records          integer,
  coverage         jsonb NOT NULL DEFAULT '{}',  -- e.g. {"assessed": 389, "verified_primary": 120}
  internal         boolean NOT NULL DEFAULT true,   -- internal files are never served publicly
  created_by       text NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS intel_archives_period_idx ON intel_archives (period DESC, kind);
