-- Owner decisions of 30 Nov 2026 (docs/architecture/DECISIONS.md; docs/COST-CONTROLS.md §5):
--
-- 1. Claude (Anthropic) is the PRIMARY AI provider (AI_PROVIDER_ORDER now defaults to "anthropic,openai"); the owner adds
--    his own Anthropic key later. Routing by task: routine tasks (classification, extraction, short summaries, news
--    drafting) → the cheapest current Claude model (claude-haiku-5-5); a task an administrator marks complex →
--    claude-sonnet-5-5; claude-opus-5-5 only when an administrator assigns it to a task by name. No automatic escalation.
--    OpenAI stays supported (embeddings and images are OpenAI only) but is not the default.
-- 2. NO PRICE FROM MEMORY. The Claude models are listed without prices, marked "to be confirmed from the provider's
--    current price list"; a model whose price is not confirmed is refused by the gateway, so a budget is never computed
--    from a guess. A price becomes confirmed when an administrator enters it in the Cost Control Centre. The OpenAI list
--    prices of August 2025 (migration 021, "confirm against your pricing page") are likewise unconfirmed; the two read
--    from OpenAI's page on 18 Nov 2026 and any price an administrator set are confirmed.
-- 3. Hosting: the database runs on the server itself (no Supabase Pro). The platform cost ledger gets STANDING monthly
--    lines (period NULL: every month until changed) for the owner to fill — Claude subscription allocation, Hetzner
--    server, mailbox, domain, e-mail service — with NO amount (NULL = not entered yet), never an invented one.

ALTER TABLE ai_models ADD COLUMN IF NOT EXISTS price_confirmed boolean NOT NULL DEFAULT false;
UPDATE ai_models SET price_confirmed = true
 WHERE input_usd_per_mtok IS NOT NULL AND output_usd_per_mtok IS NOT NULL
   AND (model IN ('gpt-6-luna','gpt-image-2') OR coalesce(updated_by, '') NOT IN ('migration 276', 'system') OR coalesce(price_checked_on, DATE '2025-08-01') > DATE '2025-08-01');
UPDATE ai_models SET note = coalesce(note || ' — ', '') || 'Price to be confirmed from the provider''s current price list (an August 2025 list price): refused until an administrator confirms it.'
 WHERE NOT price_confirmed AND input_usd_per_mtok IS NOT NULL;

INSERT INTO ai_models (model, provider, capabilities, available, status, price_confirmed, note, updated_by) VALUES
  ('claude-haiku-5-5',  'anthropic', ARRAY['text','json'], false, 'active', false, 'Default for routine tasks (owner, 30 Nov 2026). Price to be confirmed from the provider''s current price list: refused until an administrator enters it.', 'migration 280'),
  ('claude-sonnet-5-5', 'anthropic', ARRAY['text','json','reasoning'], false, 'active', false, 'For tasks an administrator marks complex. Price to be confirmed from the provider''s current price list: refused until an administrator enters it.', 'migration 280')
ON CONFLICT (model) DO NOTHING;
UPDATE ai_models SET note = 'Only when an administrator assigns it to a task by name (owner, 30 Nov 2026). Price to be confirmed from the provider''s current price list: refused until an administrator enters it.'
 WHERE model = 'claude-opus-5-5' AND input_usd_per_mtok IS NULL;

-- Routing per task: a model assigned by name (any provider; NULL = the routing default) and the task's complexity.
ALTER TABLE ai_tasks ADD COLUMN IF NOT EXISTS model text CHECK (model IS NULL OR model ~ '^[A-Za-z0-9._:-]{2,80}$');
ALTER TABLE ai_tasks ADD COLUMN IF NOT EXISTS complexity text NOT NULL DEFAULT 'routine';
ALTER TABLE ai_tasks DROP CONSTRAINT IF EXISTS ai_tasks_complexity_check;
ALTER TABLE ai_tasks ADD CONSTRAINT ai_tasks_complexity_check CHECK (complexity IN ('routine','complex'));

INSERT INTO settings (key, value, updated_by) VALUES ('ai.routing', '{"routine": "claude-haiku-5-5", "complex": "claude-sonnet-5-5"}'::jsonb, 'migration 280 (owner: Claude primary)')
ON CONFLICT (key) DO NOTHING;

-- Standing fixed-cost lines, amounts left for the owner to enter.
ALTER TABLE platform_costs ALTER COLUMN period DROP NOT NULL;
ALTER TABLE platform_costs ALTER COLUMN amount_usd DROP NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS platform_costs_standing_idx ON platform_costs (category, label) WHERE period IS NULL;
INSERT INTO platform_costs (period, category, label, amount_usd, note, entered_by)
SELECT NULL, v.category, v.label, NULL, v.note, 'migration 280 (owner to fill)'
  FROM (VALUES ('claude_subscription', 'Claude subscription (share allocated to aipolicy)', 'Enter the monthly amount of the Claude plan allocated to aipolicy. Not an API charge: API spending comes from the AI ledger.'),
               ('hosting', 'Hetzner server (API, worker and database)', 'The database runs on the server itself (owner, 30 Nov 2026).'),
               ('email', 'Mailbox info@aipolicy.ai', NULL),
               ('domain', 'Domain aipolicy.ai (yearly fee ÷ 12)', NULL),
               ('email', 'E-mail sending service', 'Not chosen yet: mail is logged, not sent.')) AS v(category, label, note)
 WHERE NOT EXISTS (SELECT 1 FROM platform_costs p WHERE p.period IS NULL AND p.category = v.category AND p.label = v.label);
