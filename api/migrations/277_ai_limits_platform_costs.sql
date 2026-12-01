-- aipolicy 2.0, Phase 1: token and request limits enforced by the AI gateway (brief Part VI 6.7) and the overall
-- platform cost ledger (Part VI 6.1, 6.9; ledger C of the Cost Control Centre). docs/COST-CONTROLS.md §6–7.
--
-- settings 'ai.limits'  read by api/src/ai/limits.ts; changed in the Cost Control Centre only (audited).
-- platform_costs        fixed monthly costs entered by an administrator: the Claude subscription allocated to aipolicy,
--                       hosting, database, e-mail, domain, external data services, other. AI provider API spending is
--                       NOT entered here (it comes from the two AI ledgers), so nothing is counted twice: the category
--                       list has no AI API entry, and a Claude subscription is a fixed cost, never an API charge.

INSERT INTO settings (key, value, updated_by) VALUES ('ai.limits', '{
  "maxInputTokens": 60000, "maxOutputTokens": 8000, "maxDocumentChars": 200000, "maxDocumentsPerRequest": 20,
  "maxRecordsPerBatch": 100, "maxConcurrent": 4, "maxExecutionMs": 120000, "maxRetries": 1,
  "askRequestsPerUserPerDay": 40, "askRequestsPerUserPerHour": 15, "askRequestsPerIpPerHour": 30, "askConcurrentPerUser": 2
}'::jsonb, 'migration 277') ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS platform_costs (
  id          bigserial PRIMARY KEY,
  period      text NOT NULL CHECK (period ~ '^\d{4}-\d{2}$'),
  category    text NOT NULL CHECK (category IN ('claude_subscription','hosting','database','email','domain','external_data','other')),
  label       text NOT NULL CHECK (char_length(btrim(label)) BETWEEN 2 AND 120),
  amount_usd  numeric(12,2) NOT NULL CHECK (amount_usd >= 0),
  note        text,
  entered_by  text NOT NULL,
  entered_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (period, category, label)
);
CREATE INDEX IF NOT EXISTS platform_costs_period_idx ON platform_costs (period);
