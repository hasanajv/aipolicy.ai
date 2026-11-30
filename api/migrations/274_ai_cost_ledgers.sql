-- aipolicy 2.0, Phase 1 (financial safeguards; docs/COST-CONTROLS.md). Two separate AI cost ledgers, reserved before
-- every provider request by the central AI gateway (api/src/ai/llm.ts → api/src/ai/budget.ts):
--
--   operational  daily news, the monthly update, the newsletter, extraction, classification, verification and every
--                other operational AI workflow. Cap: the owner's US$40 per calendar month (UTC), owner decision of
--                30 Nov 2026, replacing the brief's US$50. The cap is ai.control.monthlyUsd (the existing master control).
--   ask          Ask aipolicy (paying subscribers only): US$3 per paying account per calendar month, and a global
--                revenue-backed allocation. Never mixed with the operational ledger.
--
--   ai_budget_counters   one row per (ledger, month, scope). scope = 'global', or 'account:<reader uuid>' for the Ask
--                        per-account allowance. A reservation is ONE conditional UPDATE of these rows (row lock), so
--                        parallel requests cannot overspend on PostgreSQL or PGlite.
--   ai_ledger_entries    one row per provider request: estimate reserved, actual cost reconciled from the provider's
--                        usage, the unused part released (also on failure or timeout); attribution to workflow, agent,
--                        pillar, model, provider and (Ask) the authenticated account; optional idempotency key.
--
-- Additive. Existing ai_runs rows count as the operational ledger (the default) and are carried into a month's counter
-- when its row is first created, so spend recorded before this migration is not forgotten.

ALTER TABLE ai_runs ADD COLUMN IF NOT EXISTS ledger text NOT NULL DEFAULT 'operational';
ALTER TABLE ai_runs ADD COLUMN IF NOT EXISTS account_id uuid;
ALTER TABLE ai_runs ADD COLUMN IF NOT EXISTS ledger_entry_id bigint;
ALTER TABLE ai_runs DROP CONSTRAINT IF EXISTS ai_runs_ledger_check;
ALTER TABLE ai_runs ADD CONSTRAINT ai_runs_ledger_check CHECK (ledger IN ('operational','ask'));
CREATE INDEX IF NOT EXISTS ai_runs_ledger_at_idx ON ai_runs (ledger, at DESC);

-- Attribution and policy per task (the AI task registry of migration 192 is extended, not duplicated).
ALTER TABLE ai_tasks ADD COLUMN IF NOT EXISTS ledger text NOT NULL DEFAULT 'operational';
ALTER TABLE ai_tasks ADD COLUMN IF NOT EXISTS workflow text;           -- daily_news, monthly_update, newsletter, extraction, verification, research_lab, ask_aipolicy, search
ALTER TABLE ai_tasks ADD COLUMN IF NOT EXISTS agent text;              -- the logical agent of brief Part V 5.1
ALTER TABLE ai_tasks ADD COLUMN IF NOT EXISTS pillar text;             -- 1–7 of the seven pillars, as text ('1' … '7')
ALTER TABLE ai_tasks ADD COLUMN IF NOT EXISTS essential boolean NOT NULL DEFAULT false;              -- still runs between 85 % and 95 %
ALTER TABLE ai_tasks ADD COLUMN IF NOT EXISTS essential_authorised boolean NOT NULL DEFAULT false;   -- explicitly authorised to run between 95 % and 100 %
ALTER TABLE ai_tasks ADD COLUMN IF NOT EXISTS approved_until timestamptz;                           -- manual approval window (when manual approval is required)
ALTER TABLE ai_tasks DROP CONSTRAINT IF EXISTS ai_tasks_ledger_check;
ALTER TABLE ai_tasks ADD CONSTRAINT ai_tasks_ledger_check CHECK (ledger IN ('operational','ask'));
ALTER TABLE ai_tasks DROP CONSTRAINT IF EXISTS ai_tasks_essential_authorised_check;
ALTER TABLE ai_tasks ADD CONSTRAINT ai_tasks_essential_authorised_check CHECK (essential OR NOT essential_authorised);

UPDATE ai_tasks SET ledger = 'ask', workflow = 'ask_aipolicy', agent = 'research_assistant', pillar = '5' WHERE task IN ('ask_aipolicy', 'intel.ask');
UPDATE ai_tasks SET workflow = 'daily_news', agent = 'daily_news', pillar = '6', essential = true WHERE task IN ('news.assess','news.daily','news.write','news.verify');
UPDATE ai_tasks SET workflow = 'daily_news', agent = 'daily_news', pillar = '6' WHERE task IN ('news.image','news.embed');
UPDATE ai_tasks SET workflow = 'monthly_update', agent = 'collection_extraction', pillar = '1' WHERE task IN ('intel.extract','incidents.draft');
UPDATE ai_tasks SET workflow = 'monthly_update', agent = 'verification_classification', pillar = '1' WHERE task IN ('intel.verify','register.suggest');
UPDATE ai_tasks SET workflow = 'search', agent = 'knowledge_engine', pillar = '3' WHERE task IN ('intel.search','intel.embed');
UPDATE ai_tasks SET workflow = 'monthly_update', agent = 'intelligence_analysis', pillar = '4' WHERE task = 'intel.briefing';
UPDATE ai_tasks SET workflow = 'newsletter', agent = 'monthly_newsletter', pillar = '6' WHERE task IN ('weekly.select','weekly.section','weekly.write');
UPDATE ai_tasks SET workflow = 'research_lab', agent = 'research_intelligence', pillar = '5' WHERE task IN ('experiments.summary','experiments.arm2');

CREATE TABLE IF NOT EXISTS ai_budget_counters (
  ledger        text NOT NULL CHECK (ledger IN ('operational','ask')),
  period        text NOT NULL CHECK (period ~ '^\d{4}-\d{2}$'),          -- calendar month, UTC
  scope         text NOT NULL CHECK (scope = 'global' OR scope ~ '^account:[0-9a-f-]{36}$'),
  reserved_usd  numeric(14,6) NOT NULL DEFAULT 0 CHECK (reserved_usd >= 0),
  spent_usd     numeric(14,6) NOT NULL DEFAULT 0 CHECK (spent_usd >= 0),
  in_flight     integer NOT NULL DEFAULT 0 CHECK (in_flight >= 0),
  requests      integer NOT NULL DEFAULT 0,
  updated_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (ledger, period, scope)
);

CREATE TABLE IF NOT EXISTS ai_ledger_entries (
  id               bigserial PRIMARY KEY,
  ledger           text NOT NULL CHECK (ledger IN ('operational','ask')),
  period           text NOT NULL CHECK (period ~ '^\d{4}-\d{2}$'),
  account_id       uuid,                                                  -- Ask: the authenticated reader account
  task             text NOT NULL,
  workflow         text,
  agent            text,
  pillar           text,
  provider         text NOT NULL,
  model            text,
  essential        boolean NOT NULL DEFAULT false,
  idempotency_key  text UNIQUE CHECK (idempotency_key IS NULL OR char_length(idempotency_key) BETWEEN 8 AND 200),
  ref              text,
  state            text NOT NULL DEFAULT 'reserved' CHECK (state IN ('reserved','settled','released','expired')),
  reserved_usd     numeric(14,6) NOT NULL CHECK (reserved_usd >= 0),
  actual_usd       numeric(14,6) CHECK (actual_usd IS NULL OR actual_usd >= 0),
  input_tokens     integer,
  output_tokens    integer,
  error            text,
  reviewed_by      text,
  reviewed_at      timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  settled_at       timestamptz,
  CONSTRAINT ai_ledger_ask_has_account CHECK (ledger <> 'ask' OR account_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS ai_ledger_entries_period_idx ON ai_ledger_entries (ledger, period);
CREATE INDEX IF NOT EXISTS ai_ledger_entries_open_idx ON ai_ledger_entries (created_at) WHERE state = 'reserved';
CREATE INDEX IF NOT EXISTS ai_ledger_entries_account_idx ON ai_ledger_entries (account_id, created_at) WHERE account_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ai_ledger_entries_failed_idx ON ai_ledger_entries (created_at DESC) WHERE error IS NOT NULL;

-- Budget alerts (50/70/85/95/100 %) use the existing admin notifications (sys_alerts, e-mailed by the system-health job).
ALTER TABLE sys_alerts DROP CONSTRAINT IF EXISTS sys_alerts_category_check;
ALTER TABLE sys_alerts ADD CONSTRAINT sys_alerts_category_check CHECK (category IN ('jobs','security','platform','budget'));

-- The owner's cap: US$40 a month for operational AI (30 Nov 2026). A lower value an administrator already set is kept.
-- The value before is kept in the activity log (on a database in use; a fresh database has no history and no
-- administrator's value to keep, so its activity log starts empty).
INSERT INTO admin_audit (actor_name, action, target, detail)
SELECT 'migration 274', 'set the operational AI cap to the owner''s US$40 (was ' || coalesce(value->>'monthlyUsd', 'none') || ')', 'settings ai.control',
       jsonb_build_object('before', value, 'owner_decision', '30 Nov 2026: operational AI at most US$40 a month')
  FROM settings WHERE key = 'ai.control' AND coalesce(NULLIF(value->>'monthlyUsd', '')::numeric, 1e9) > 40 AND EXISTS (SELECT 1 FROM admin_audit);
UPDATE settings SET value = jsonb_set(value, '{monthlyUsd}', to_jsonb(LEAST(40, coalesce(NULLIF(value->>'monthlyUsd', '')::numeric, 40)))), updated_by = 'migration 274 (owner: operational AI cap US$40)', updated_at = now()
  WHERE key = 'ai.control';

-- Ledger policy (thresholds, safety margin, Ask allowance and revenue allocation, global switches). Read by
-- api/src/ai/budget.ts; changed only in the Cost Control Centre (Super, Platform and Finance Administrators), audited.
INSERT INTO settings (key, value, updated_by) VALUES ('ai.budget', '{
  "thresholds": {"inform": 50, "warn": 70, "stopNonessential": 85, "essentialOnly": 95, "hardStop": 100},
  "safetyMarginUsd": 2,
  "ask": {"perUserUsd": 3, "revenueSharePct": 30, "reservePct": 25},
  "platform": {"ceilingUsd": 70, "externalDataUsd": 0},
  "controls": {"operationalOff": false, "dailyNewsOff": false, "monthlyUpdatePostponedUntil": null, "askOff": false, "requireManualApproval": false}
}'::jsonb, 'migration 274') ON CONFLICT (key) DO NOTHING;
