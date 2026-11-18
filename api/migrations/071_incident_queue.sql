-- M4.6: the AI Incident Map's monthly intake and link check on the shared job queue.
--
-- The check keeps its run envelope (im_runs, the worker job "incidents-monthly", its lock and schedule) and its four
-- steps. Inside a run, every intake feed is one queue job (intel_jobs type "incident_feed") and the link check is one
-- job per host (type "incident_links"), each with an idempotency key per feed or host, period and run, the queue's
-- retries and dead letter, an attempt row per try in src_attempts (feeds) and the feed stored through the document
-- store. Candidates are never published (the intake writes im_candidates only, as before).
--
-- What a job found is staged here: a feed's result for the run report, and the link results of a host, which the run
-- writes only once it has seen every host (the network circuit breaker: an outage writes nothing).
CREATE TABLE IF NOT EXISTS im_run_items (
  id           bigserial PRIMARY KEY,
  run_key      text NOT NULL,                      -- 'run-<im_runs.id>.<retries>' or 'adhoc-<uuid>'
  run_id       bigint REFERENCES im_runs(id) ON DELETE SET NULL,
  period       text NOT NULL,
  kind         text NOT NULL CHECK (kind IN ('feed','links')),
  item         text NOT NULL,                      -- the feed id, or the host of the link batch
  position     integer NOT NULL DEFAULT 0,
  job_id       bigint,
  status       text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','done','failed')),
  input        jsonb NOT NULL DEFAULT '{}',        -- links: {urls: [...]}
  result       jsonb,                              -- feed: FeedResult and the new candidates; links: {url: verdict}
  network      jsonb,                              -- the job's part of the run's circuit breaker
  error        text,
  attempts     integer NOT NULL DEFAULT 0,
  created_at   timestamptz NOT NULL DEFAULT now(),
  finished_at  timestamptz,
  UNIQUE (run_key, kind, item)
);
CREATE INDEX IF NOT EXISTS im_run_items_run_idx ON im_run_items (run_id);
