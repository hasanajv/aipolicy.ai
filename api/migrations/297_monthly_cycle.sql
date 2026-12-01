-- aipolicy 2.0 Phase 4, WP4.2 — the Mode B monthly cycle (brief Part IV, stages 1–10; docs/AUTOMATION.md §3).
--
--   mb_cycles        one coordinated, dependency-aware cycle: initiation checks, collection (a monthly update run,
--                    mu_runs), processing, verification, integration (the owner's approval gate), Knowledge Engine and
--                    search refresh, analysis refresh, the newsletter DRAFT, the admin report and the shutdown. At most
--                    one cycle runs at a time. ai_state = 'open' is the flag the AI gateway reads: mode-B AI tasks are
--                    refused unless a cycle has its AI window open. hold_entry_id is the cycle's ONE budget reservation
--                    (ai_ledger_entries state 'held', migration 296), released at the shutdown.
--   mb_cycle_stages  the stages of a cycle with their status, result and AI cost.
-- Nothing is deleted. Idempotent. Rollback: drop both tables (no other table references them).
CREATE TABLE IF NOT EXISTS mb_cycles (
  id                   bigserial PRIMARY KEY,
  kind                 text NOT NULL DEFAULT 'monthly' CHECK (kind IN ('monthly','interim')),
  period               text NOT NULL CHECK (period ~ '^\d{4}-\d{2}$'),
  trigger              text NOT NULL CHECK (trigger IN ('schedule','manual')),
  status               text NOT NULL DEFAULT 'running' CHECK (status IN ('running','completed','partial','failed','cancelled')),
  scope                jsonb NOT NULL DEFAULT '{}',
  current_stage        text,
  ai_state             text NOT NULL DEFAULT 'not_opened' CHECK (ai_state IN ('not_opened','open','closed')),
  ai_opened_at         timestamptz,
  ai_closed_at         timestamptz,
  ai_postponed         boolean NOT NULL DEFAULT false,
  ai_postponed_reason  text,
  estimate_usd         numeric(14,6),
  hold_entry_id        bigint,
  hold_usd             numeric(14,6),
  checks               jsonb NOT NULL DEFAULT '{}',
  mu_run_id            bigint,
  report               jsonb,
  next_cycle_at        timestamptz,
  requested_by         text NOT NULL,
  requested_by_id      text,
  started_at           timestamptz NOT NULL DEFAULT now(),
  finished_at          timestamptz,
  last_tick_at         timestamptz,
  cancel_requested_by  text,
  error                text,
  CHECK (status = 'running' OR finished_at IS NOT NULL),
  CHECK (status = 'running' OR ai_state <> 'open')
);
CREATE UNIQUE INDEX IF NOT EXISTS mb_cycles_one_running_idx ON mb_cycles ((true)) WHERE status = 'running';
-- The scheduler starts one monthly cycle per calendar month.
CREATE UNIQUE INDEX IF NOT EXISTS mb_cycles_scheduled_period_idx ON mb_cycles (period) WHERE kind = 'monthly' AND trigger = 'schedule';
CREATE INDEX IF NOT EXISTS mb_cycles_started_idx ON mb_cycles (started_at DESC);

CREATE TABLE IF NOT EXISTS mb_cycle_stages (
  cycle_id     bigint NOT NULL REFERENCES mb_cycles(id),
  key          text NOT NULL CHECK (key ~ '^[a-z][a-z0-9-]{1,40}$'),
  seq          integer NOT NULL,
  stage        integer NOT NULL CHECK (stage BETWEEN 1 AND 10),
  label        text NOT NULL,
  ai           boolean NOT NULL DEFAULT false,
  status       text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','running','waiting','succeeded','failed','skipped','postponed','cancelled')),
  started_at   timestamptz,
  finished_at  timestamptz,
  result       jsonb NOT NULL DEFAULT '{}',
  cost_usd     numeric(14,6),
  error        text,
  PRIMARY KEY (cycle_id, key)
);
