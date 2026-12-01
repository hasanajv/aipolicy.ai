-- aipolicy 2.0, Phase 1 follow-up (docs/architecture/AIPOLICY-2.0-AUDIT.md R3, R4, R16, R18; docs/COST-CONTROLS.md):
--
-- 1. ONE operational ledger of US$40. The separate area budgets become SHARES inside it (settings ai.budget.shares),
--    each enforced by its own counter row of the operational ledger (scope 'share:<name>'); the shares can never sum
--    above the cap (checked by the Cost Control Centre). Proposal of the audit, configurable:
--      dailyNews 20 · monthlyCycle 14 · newsletter 1 · manual (Lab, illustrations, briefings, search) 3 · unallocated 2.
--    The stored area budgets are rewritten to fit their share (news 60 → 20 a month, 3 → 0.70 a day; newsletter
--    10 → 1 a month, 2 → 1 an edition); the values before are kept in the activity log.
-- 2. No automatic escalation: a model may name ONE fallback model in the catalogue; the gateway uses it only when it is
--    not more expensive. Without one, a failure is recorded and the request stops.
-- 3. ai_runs.cost_estimated: a timed-out attempt (the provider may have billed it) is recorded with estimated tokens and
--    flagged, instead of 0 tokens and no cost.
-- 4. The Lab benchmark gets a money limit per run (US$2 where none was set), charged to the operational ledger (manual share).

ALTER TABLE ai_budget_counters DROP CONSTRAINT IF EXISTS ai_budget_counters_scope_check;
ALTER TABLE ai_budget_counters ADD CONSTRAINT ai_budget_counters_scope_check CHECK (scope = 'global' OR scope ~ '^account:[0-9a-f-]{36}$' OR scope ~ '^share:[a-zA-Z]{2,40}$');

ALTER TABLE ai_models ADD COLUMN IF NOT EXISTS fallback_model text REFERENCES ai_models(model) ON DELETE SET NULL;
ALTER TABLE ai_models DROP CONSTRAINT IF EXISTS ai_models_fallback_not_self;
ALTER TABLE ai_models ADD CONSTRAINT ai_models_fallback_not_self CHECK (fallback_model IS NULL OR fallback_model <> model);

ALTER TABLE ai_runs ADD COLUMN IF NOT EXISTS cost_estimated boolean NOT NULL DEFAULT false;

UPDATE settings SET value = value || '{"shares": {"dailyNews": 20, "monthlyCycle": 14, "newsletter": 1, "manual": 3}}'::jsonb, updated_by = 'migration 279', updated_at = now()
 WHERE key = 'ai.budget' AND NOT (value ? 'shares');

-- The area budgets inside their shares; the values before go to the activity log (on a database in use: a fresh database
-- has no history and no administrator's value to keep, so its activity log starts empty).
INSERT INTO admin_audit (actor_name, action, target, detail)
SELECT 'migration 279', 'fitted an area AI budget into its share of the US$40 operational ledger', 'settings ' || key, jsonb_build_object('before', value)
  FROM settings
 WHERE ((key = 'news.budget' AND (coalesce(NULLIF(value->>'monthlyUsd', '')::numeric, 1e9) > 20 OR coalesce(NULLIF(value->>'dailyUsd', '')::numeric, 1e9) > 0.70))
    OR (key = 'newsletter.budget' AND (coalesce(NULLIF(value->>'monthlyUsd', '')::numeric, 1e9) > 1 OR coalesce(NULLIF(value->>'perEditionUsd', '')::numeric, 1e9) > 1)))
   AND EXISTS (SELECT 1 FROM admin_audit);
UPDATE settings SET value = value || jsonb_build_object('monthlyUsd', LEAST(20, coalesce(NULLIF(value->>'monthlyUsd', '')::numeric, 20)), 'dailyUsd', LEAST(0.70, coalesce(NULLIF(value->>'dailyUsd', '')::numeric, 0.70))),
       updated_by = 'migration 279 (share of the US$40 ledger)', updated_at = now() WHERE key = 'news.budget';
UPDATE settings SET value = value || jsonb_build_object('monthlyUsd', LEAST(1, coalesce(NULLIF(value->>'monthlyUsd', '')::numeric, 1)), 'perEditionUsd', LEAST(1, coalesce(NULLIF(value->>'perEditionUsd', '')::numeric, 1))),
       updated_by = 'migration 279 (share of the US$40 ledger)', updated_at = now() WHERE key = 'newsletter.budget';

INSERT INTO admin_audit (actor_name, action, target, detail)
SELECT 'migration 279', 'gave the Lab benchmark a money limit of US$2 per run (it had none)', 'settings lab.arm2', jsonb_build_object('before', value)
  FROM settings WHERE key = 'lab.arm2' AND (value->'maxUsdPerRun' IS NULL OR jsonb_typeof(value->'maxUsdPerRun') = 'null') AND EXISTS (SELECT 1 FROM admin_audit);
UPDATE settings SET value = value || '{"maxUsdPerRun": 2}'::jsonb, updated_by = 'migration 279', updated_at = now()
 WHERE key = 'lab.arm2' AND (value->'maxUsdPerRun' IS NULL OR jsonb_typeof(value->'maxUsdPerRun') = 'null');

-- Documentation drift (audit R16): the task registry names Ask Intelligence Hub correctly.
UPDATE ai_tasks SET label = 'Ask Intelligence Hub (an Ask aipolicy chat: paying subscribers only)' WHERE task = 'intel.ask';
UPDATE ai_tasks SET label = 'Ask aipolicy chat (in build; paying subscribers only): answers from published records with citations' WHERE task = 'ask_aipolicy';
