-- M4.5: the Global Algorithm Register's monthly refresh on the shared job queue.
--
-- The refresh keeps its run envelope (algo_runs, the worker job "register-monthly", its lock and schedule). Inside a
-- run every download is one queue job (intel_jobs type "register_source": one per adapter, i.e. per source, and one
-- for the two sources the US federal inventory feeds from one download), with an idempotency key per source, period
-- and run, retries and the dead letter of the queue, an attempt row per try in src_attempts and the downloaded files
-- stored through the document store (doc_documents / doc_versions, a copy only where the licence permits).
--
-- What a job downloaded is staged here until the run has seen every download: the network circuit breaker needs all
-- of them before anything is written (refresh.ts), and a run taken up again after a crash uses what its earlier
-- attempt already downloaded instead of downloading it again. The register itself is written exactly as before.
CREATE TABLE IF NOT EXISTS algo_refresh_fetches (
  id           bigserial PRIMARY KEY,
  run_key      text NOT NULL,                      -- 'run-<algo_runs.id>' or 'adhoc-<uuid>' (command line, tests)
  run_id       bigint REFERENCES algo_runs(id) ON DELETE SET NULL,
  period       text NOT NULL,                      -- YYYY-MM of the run
  adapter      text NOT NULL,                      -- the adapter's key in adapters/index.ts
  source_ids   text[] NOT NULL,
  position     integer NOT NULL DEFAULT 0,         -- order of the adapters in the run
  job_id       bigint,                             -- intel_jobs.id of the job that downloads it
  status       text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','fetched','failed','applied')),
  error        text,
  error_class  text,
  attempts     integer NOT NULL DEFAULT 0,
  output       jsonb,                              -- {rows: {source: [...]}, entriesInSource, notes}
  network      jsonb,                              -- the job's part of the circuit breaker: {reached: [hosts], failed: {host: kind}}
  documents    jsonb NOT NULL DEFAULT '[]',        -- [{url, document_id, version_no, storage}] stored through the document store
  results      jsonb,                              -- the per-source results once applied (a resumed run reports them again)
  fetched_at   timestamptz,
  applied_at   timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (run_key, adapter)
);
CREATE INDEX IF NOT EXISTS algo_refresh_fetches_run_idx ON algo_refresh_fetches (run_id);

-- The downloaded files of a staged fetch, byte for byte, until the run has archived them under its snapshot
-- (algorithm-register/<snapshot>/raw/…, as before). Deleted once archived; the document store keeps its own copy
-- where the licence permits.
CREATE TABLE IF NOT EXISTS algo_refresh_files (
  fetch_id     bigint NOT NULL REFERENCES algo_refresh_fetches(id) ON DELETE CASCADE,
  position     integer NOT NULL,
  name         text NOT NULL,
  url          text NOT NULL,
  content_type text,
  data         bytea NOT NULL,
  PRIMARY KEY (fetch_id, position)
);
