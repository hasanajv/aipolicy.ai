-- The owner's "Run monthly update" (owner, 24 Nov 2026, finishing package item 7; docs/MONTHLY-UPDATE.md).
--
-- One run = every update step of the eleven datasets, in a fixed order, started by a person (Super Administrator or
-- Administrator) in Settings → Monthly update. Each step is one job of the shared queue (intel_jobs, type
-- monthly_update_step, idempotency key monthly-update:<run>:<step>); this table pair holds the run's plan, where each
-- step stands, what it started (so a restart takes it up again) and the plain-English report written at the end.
-- Nothing here publishes: new and changed items go to the review queues of their datasets.
--
--   mu_runs    one row per run; at most one run is open (queued, running or cancelling) at any time: unique index.
--   mu_steps   the plan of a run, one row per step, in order (seq) and phase; AI steps are stored as
--              'waiting_for_ai' while AI is paused (they never run inside a run while paused).
--
-- Idempotent; rollback: DROP TABLE mu_steps, mu_runs (no other table refers to them).
CREATE TABLE IF NOT EXISTS mu_runs (
  id                   bigserial PRIMARY KEY,
  status               text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','cancelling','cancelled','completed','partial','failed')),
  requested_by         text NOT NULL,                       -- the person's name as shown in the panel
  requested_by_id      uuid REFERENCES staff_users(id) ON DELETE SET NULL,
  requested_at         timestamptz NOT NULL DEFAULT now(),
  started_at           timestamptz,
  finished_at          timestamptz,
  cancel_requested_by  text,
  cancel_requested_at  timestamptz,
  ai_paused            boolean NOT NULL,                    -- AI was paused when the run was planned (AI steps: waiting for the AI switch)
  options              jsonb NOT NULL DEFAULT '{}',
  baseline             jsonb NOT NULL DEFAULT '{}',         -- per dataset at the start: published records, open review tasks
  report               jsonb,                               -- the run report (per dataset), written by the last step
  notice               jsonb,                               -- the e-mail notice: sent or logged (never the address)
  last_tick_at         timestamptz,
  error                text,
  CHECK (status NOT IN ('cancelled','completed','partial','failed') OR finished_at IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS mu_runs_one_open_idx ON mu_runs ((true)) WHERE status IN ('queued','running','cancelling');
CREATE INDEX IF NOT EXISTS mu_runs_requested_idx ON mu_runs (requested_at DESC);

CREATE TABLE IF NOT EXISTS mu_steps (
  run_id       bigint NOT NULL REFERENCES mu_runs(id) ON DELETE CASCADE,
  key          text NOT NULL CHECK (key ~ '^[a-z][a-z0-9-]{1,60}$'),
  seq          integer NOT NULL,
  phase        smallint NOT NULL CHECK (phase BETWEEN 1 AND 20),
  phase_label  text NOT NULL,
  dataset      text,                                        -- ds_datasets id; NULL = the shared layers of the platform
  label        text NOT NULL,
  kind         text NOT NULL CHECK (kind IN ('collect','discover','verify','sync','detect','dedup','relationships','quality','coverage','reconcile','snapshot','report','ai')),
  status       text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','queued','running','waiting','succeeded','failed','skipped','waiting_for_ai','timed_out','cancelled')),
  job_id       bigint,                                      -- intel_jobs id of the step's queue job
  started_at   timestamptz,
  finished_at  timestamptz,
  wait_until   timestamptz,                                 -- a waiting step gives up (timed_out) after this moment
  state        jsonb NOT NULL DEFAULT '{}',                 -- what the step started (sub-jobs, run ids): a restart takes it up again
  result       jsonb NOT NULL DEFAULT '{}',                 -- the step's outcome: summary, sources, counts, notes, errors
  error        text,
  PRIMARY KEY (run_id, key),
  UNIQUE (run_id, seq)
);
CREATE INDEX IF NOT EXISTS mu_steps_status_idx ON mu_steps (run_id, status);
