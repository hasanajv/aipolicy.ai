-- aipolicy 2.0 Phase 5 — Ask aipolicy (the research assistant chat, paying subscribers only): usage and refusal log
-- (docs/RESEARCH-ASSISTANT.md §8; docs/COST-CONTROLS.md §3). The money is NOT here: AI cost is reserved and settled in the
-- Ask ledger (ai_ledger_entries / ai_budget_counters, migration 274). These two tables only count what happened, so the
-- Cost Control Centre can report per month and per account, including the evidence-only answers that cost nothing.
--
-- PRIVACY: no question text, no filter value, no IP address, no answer text is ever stored here (or anywhere: the
-- assistant keeps no transcript). An account appears by its id only; the admin page shows a pseudonym of it.
--   ask_requests   one row per answered request: account, channel (research arm box, Hub alias), mode (evidence_only/ai),
--                  records shown, the ledger entry of its AI call (if any)
--   ask_refusals   one row per refused request: account (NULL when signed out), channel, reason code
-- Append-only. Rollback: DROP TABLE ask_refusals; DROP TABLE ask_requests.

CREATE TABLE IF NOT EXISTS ask_requests (
  id          bigserial PRIMARY KEY,
  at          timestamptz NOT NULL DEFAULT now(),
  period      text NOT NULL CHECK (period ~ '^\d{4}-\d{2}$'),
  account_id  uuid NOT NULL REFERENCES reader_users(id) ON DELETE CASCADE,
  channel     text NOT NULL CHECK (channel IN ('research', 'hub')),
  mode        text NOT NULL CHECK (mode IN ('evidence_only', 'ai')),
  records     integer NOT NULL DEFAULT 0 CHECK (records >= 0),
  cost_usd    numeric(12,6) NOT NULL DEFAULT 0 CHECK (cost_usd >= 0)
);
CREATE INDEX IF NOT EXISTS ask_requests_period_idx ON ask_requests (period, account_id);
CREATE INDEX IF NOT EXISTS ask_requests_at_idx ON ask_requests (at);

CREATE TABLE IF NOT EXISTS ask_refusals (
  id          bigserial PRIMARY KEY,
  at          timestamptz NOT NULL DEFAULT now(),
  period      text NOT NULL CHECK (period ~ '^\d{4}-\d{2}$'),
  account_id  uuid REFERENCES reader_users(id) ON DELETE CASCADE,
  channel     text NOT NULL CHECK (channel IN ('research', 'hub')),
  reason      text NOT NULL CHECK (reason ~ '^[a-z][a-z_]{2,40}$')
);
CREATE INDEX IF NOT EXISTS ask_refusals_period_idx ON ask_refusals (period, reason);
