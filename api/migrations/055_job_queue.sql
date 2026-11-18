-- M4.1 — the shared job queue (docs/architecture/automation-architecture.md §2).
--
-- The existing intel_jobs queue (FOR UPDATE SKIP LOCKED claims, leases, attempts with backoff, migrations 017/018/021)
-- is extended in place, so every existing job keeps working; nothing is moved onto it yet (the Register refresh and the
-- Incident Map intake keep their own run envelopes until M4.5/M4.6).
--
--   job_types        the typed job registry in the database: one row per job type (the old CHECK list of 14 types
--                    becomes rows; code registers new types with their queue, dataset, lease and attempts). A per-type
--                    `enabled` flag pauses a type: its queued jobs wait.
--   idempotency_key  a job enqueued twice with the same key is one job (unique while it is not cancelled or discarded)
--   dead letter      after max_attempts (or a permanent error) a job is `failed` with `dead_at` and its last error kept
--                    (`error`, `last_error_class`) until a person retries or discards it (discarded_at / by / note)
--   heartbeat        `heartbeat_at`, and `claim_token` (who holds the lease): a long job pushes its lease forward; a
--                    worker that lost its lease can no longer finish or fail the job
--   concurrency      `concurrency_key` (e.g. "host:example.org" or "source:<id>") and job_concurrency (limit per key,
--                    default 1): at most that many jobs with the key run at once; other keys are not held up
-- Idempotent (IF NOT EXISTS / ON CONFLICT); applied migrations are not edited.

CREATE TABLE IF NOT EXISTS job_types (
  type            text PRIMARY KEY CHECK (type ~ '^[a-z][a-z0-9_]{1,60}$'),
  queue           text NOT NULL DEFAULT 'default',           -- collect, process, ai, verify, export, notify, control …
  dataset         text,                                      -- ds_datasets id where the type belongs to one dataset
  label           text NOT NULL,
  class           text NOT NULL DEFAULT 'A' CHECK (class IN ('A','B','C')),   -- automation class (brief §18)
  lease_minutes   smallint NOT NULL DEFAULT 20 CHECK (lease_minutes BETWEEN 1 AND 720),
  max_attempts    smallint NOT NULL DEFAULT 3 CHECK (max_attempts BETWEEN 1 AND 20),
  enabled         boolean NOT NULL DEFAULT true,             -- false: queued jobs of this type wait (Pause in the automation centre)
  origin          text NOT NULL DEFAULT 'legacy',            -- legacy (the Hub/News runner) or registry (modules/jobs)
  updated_by      text,
  updated_at      timestamptz NOT NULL DEFAULT now()
);
INSERT INTO job_types (type, queue, dataset, label, class, lease_minutes) VALUES
  ('crawl_source',     'collect', 'law-and-standards', 'Intelligence Hub: crawl one source', 'A', 20),
  ('process_document', 'process', 'law-and-standards', 'Intelligence Hub: process one document (extraction, verification queue)', 'B', 20),
  ('discover',         'collect', 'law-and-standards', 'Intelligence Hub: bring in news and promote domains', 'A', 120),
  ('discover_sources', 'collect', 'law-and-standards', 'Intelligence Hub: discover a country''s sources', 'A', 120),
  ('import_external',  'collect', 'law-and-standards', 'Intelligence Hub: import OECD.AI and STIP Compass', 'A', 120),
  ('recheck',          'collect', 'law-and-standards', 'Intelligence Hub: queue re-reading of official pages', 'A', 20),
  ('embed',            'process', 'law-and-standards', 'Intelligence Hub: search embeddings', 'B', 20),
  ('coverage',         'process', 'law-and-standards', 'Intelligence Hub: coverage snapshot', 'A', 20),
  ('briefing',         'ai',      'law-and-standards', 'Intelligence Hub: AI briefing draft', 'B', 20),
  ('news_crawl',       'collect', 'news', 'AIPolicy News: crawl one source', 'A', 20),
  ('news_cycle',       'process', 'news', 'AIPolicy News: news cycle (normalise, dedupe, assess, select)', 'B', 20),
  ('news_write',       'ai',      'news', 'AIPolicy News: write one article', 'B', 20),
  ('news_research',    'collect', 'news', 'AIPolicy News: research one story', 'A', 20),
  ('news_discover',    'collect', 'news', 'AIPolicy News: suggest new sources', 'A', 20)
ON CONFLICT (type) DO NOTHING;

ALTER TABLE intel_jobs ADD COLUMN IF NOT EXISTS queue              text NOT NULL DEFAULT 'default';
ALTER TABLE intel_jobs ADD COLUMN IF NOT EXISTS dataset            text;
ALTER TABLE intel_jobs ADD COLUMN IF NOT EXISTS idempotency_key    text CHECK (idempotency_key IS NULL OR length(idempotency_key) BETWEEN 1 AND 300);
ALTER TABLE intel_jobs ADD COLUMN IF NOT EXISTS payload            jsonb NOT NULL DEFAULT '{}';
ALTER TABLE intel_jobs ADD COLUMN IF NOT EXISTS lease_minutes      smallint CHECK (lease_minutes IS NULL OR lease_minutes BETWEEN 1 AND 720);
ALTER TABLE intel_jobs ADD COLUMN IF NOT EXISTS claim_token        uuid;
ALTER TABLE intel_jobs ADD COLUMN IF NOT EXISTS heartbeat_at       timestamptz;
ALTER TABLE intel_jobs ADD COLUMN IF NOT EXISTS concurrency_key    text;
ALTER TABLE intel_jobs ADD COLUMN IF NOT EXISTS source_registry_id text REFERENCES src_sources(id) ON DELETE SET NULL;
ALTER TABLE intel_jobs ADD COLUMN IF NOT EXISTS dead_at            timestamptz;
ALTER TABLE intel_jobs ADD COLUMN IF NOT EXISTS last_error_class   text;
ALTER TABLE intel_jobs ADD COLUMN IF NOT EXISTS discarded_at       timestamptz;
ALTER TABLE intel_jobs ADD COLUMN IF NOT EXISTS discarded_by       text;
ALTER TABLE intel_jobs ADD COLUMN IF NOT EXISTS discard_note       text;

-- The CHECK list of types becomes the job_types table.
ALTER TABLE intel_jobs DROP CONSTRAINT IF EXISTS intel_jobs_type_check;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'intel_jobs_type_fk') THEN
    ALTER TABLE intel_jobs ADD CONSTRAINT intel_jobs_type_fk FOREIGN KEY (type) REFERENCES job_types(type);
  END IF;
END $$;

-- One job per idempotency key, unless it was cancelled or discarded from the dead letter.
CREATE UNIQUE INDEX IF NOT EXISTS intel_jobs_idem_idx ON intel_jobs (idempotency_key)
  WHERE idempotency_key IS NOT NULL AND status <> 'cancelled' AND discarded_at IS NULL;
CREATE INDEX IF NOT EXISTS intel_jobs_type_created_idx ON intel_jobs (type, created_at DESC);
CREATE INDEX IF NOT EXISTS intel_jobs_running_key_idx ON intel_jobs (concurrency_key) WHERE status = 'running' AND concurrency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS intel_jobs_dead_idx ON intel_jobs (type, dead_at DESC) WHERE status = 'failed' AND discarded_at IS NULL;

-- Jobs that failed before this migration were already terminal after their last attempt: they are the dead letter.
UPDATE intel_jobs SET dead_at = coalesce(finished_at, created_at) WHERE status = 'failed' AND dead_at IS NULL;

-- Concurrency limit per key (host or source). Keys without a row run one job at a time.
CREATE TABLE IF NOT EXISTS job_concurrency (
  key          text PRIMARY KEY CHECK (length(key) BETWEEN 1 AND 200),
  max_running  smallint NOT NULL DEFAULT 1 CHECK (max_running BETWEEN 1 AND 50),
  note         text,
  updated_by   text,
  updated_at   timestamptz NOT NULL DEFAULT now()
);

-- The dead letter: failed after every attempt (or a permanent error), waiting for "retry" or "discard with note".
CREATE OR REPLACE VIEW dead_letter AS
  SELECT j.id, j.type, j.queue, coalesce(j.dataset, t.dataset) AS dataset, j.idempotency_key, j.payload, j.source_id, j.document_id, j.record_id, j.story_id,
    j.country, j.concurrency_key, j.attempts, j.max_attempts, j.error, j.last_error_class, j.dead_at, j.created_at, j.started_at, j.requested_by
  FROM intel_jobs j JOIN job_types t ON t.type = j.type
  WHERE j.status = 'failed' AND j.discarded_at IS NULL;

-- ai_runs.ref names what a call was for (a verification run, an edition, a story): the automation view sums cost by it.
CREATE INDEX IF NOT EXISTS ai_runs_ref_idx ON ai_runs (ref) WHERE ref IS NOT NULL;
