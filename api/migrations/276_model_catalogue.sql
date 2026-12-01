-- aipolicy 2.0, Phase 1: the model catalogue (brief Part VI 6.5; docs/COST-CONTROLS.md §5). One row per model the
-- gateway may call: provider, list prices per million tokens, context limit, capabilities, availability, status and the
-- date its price was last checked. It REPLACES settings 'ai.prices' as the price source of the AI gateway (that setting
-- is copied here once and is no longer read). Nothing is hard-coded in the code any more: a model without a price, or
-- not available, or not 'active', is refused by the gateway (its cost could not be counted).
--
-- Seeded from the existing configuration: the prices in settings 'ai.prices' (OpenAI list prices of August 2025 from
-- migration 021; the two list prices read on 18 Nov 2026 that start-up added; any price an administrator set), with the
-- date each was last checked. The default Anthropic model is listed WITHOUT a price and unavailable: no price for it was
-- ever configured, so it stays refused until an administrator enters its current list price.

CREATE TABLE IF NOT EXISTS ai_models (
  model                text PRIMARY KEY CHECK (model ~ '^[A-Za-z0-9._:-]{2,80}$'),
  provider             text NOT NULL CHECK (provider IN ('openai','anthropic')),
  input_usd_per_mtok   numeric(12,4) CHECK (input_usd_per_mtok IS NULL OR input_usd_per_mtok >= 0),
  output_usd_per_mtok  numeric(12,4) CHECK (output_usd_per_mtok IS NULL OR output_usd_per_mtok >= 0),
  cached_usd_per_mtok  numeric(12,4) CHECK (cached_usd_per_mtok IS NULL OR cached_usd_per_mtok >= 0),
  per_image_usd        numeric(10,4) CHECK (per_image_usd IS NULL OR per_image_usd >= 0),
  context_limit        integer CHECK (context_limit IS NULL OR context_limit > 0),
  max_output_tokens    integer CHECK (max_output_tokens IS NULL OR max_output_tokens > 0),
  capabilities         text[] NOT NULL DEFAULT '{}',
  available            boolean NOT NULL DEFAULT true,
  status               text NOT NULL DEFAULT 'active' CHECK (status IN ('active','deprecated','disabled')),
  price_checked_on     date,
  note                 text,
  updated_by           text,
  updated_at           timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ai_models_priced_when_available CHECK (NOT available OR (input_usd_per_mtok IS NOT NULL AND output_usd_per_mtok IS NOT NULL))
);

INSERT INTO ai_models (model, provider, input_usd_per_mtok, output_usd_per_mtok, cached_usd_per_mtok, per_image_usd, capabilities, available, status, price_checked_on, note, updated_by)
SELECT p.key,
       CASE WHEN p.key LIKE 'claude%' THEN 'anthropic' ELSE 'openai' END,
       (p.value->>'input')::numeric, (p.value->>'output')::numeric, NULLIF(p.value->>'cached', '')::numeric, NULLIF(p.value->>'per_image', '')::numeric,
       CASE WHEN p.key LIKE '%embedding%' THEN ARRAY['embeddings'] WHEN p.key LIKE '%image%' THEN ARRAY['image'] ELSE ARRAY['text','json'] END,
       (p.value ? 'input' AND p.value ? 'output'), 'active',
       CASE WHEN p.key IN ('gpt-6-luna','gpt-image-2') THEN DATE '2026-11-18' WHEN s.updated_by = 'system' THEN DATE '2025-08-01' ELSE s.updated_at::date END,
       'Copied from settings ai.prices by migration 276', 'migration 276'
  FROM settings s, jsonb_each(s.value) p
 WHERE s.key = 'ai.prices' AND p.key ~ '^[A-Za-z0-9._:-]{2,80}$' AND jsonb_typeof(p.value) = 'object'
ON CONFLICT (model) DO NOTHING;

-- The list prices read on 18 Nov 2026 (reports/AI-COST-ESTIMATE-2026-11.md §5) for a database where start-up has not added them yet.
INSERT INTO ai_models (model, provider, input_usd_per_mtok, output_usd_per_mtok, cached_usd_per_mtok, per_image_usd, capabilities, price_checked_on, note, updated_by) VALUES
  ('gpt-6-luna',  'openai', 0.10, 0.50, 0.01, NULL,  ARRAY['text','json','reasoning'], DATE '2026-11-18', 'OpenAI list price read 18 Nov 2026', 'migration 276'),
  ('gpt-image-2', 'openai', 5.00, 30.00, 1.25, 0.042, ARRAY['image'],                  DATE '2026-11-18', 'OpenAI list price read 18 Nov 2026; about US$0.042 per 1536x1024 medium image', 'migration 276')
ON CONFLICT (model) DO NOTHING;

INSERT INTO ai_models (model, provider, capabilities, available, status, note, updated_by) VALUES
  ('claude-opus-5-5', 'anthropic', ARRAY['text','json','reasoning'], false, 'active', 'Default Anthropic model (ANTHROPIC_MODEL). No price has ever been configured: refused until an administrator enters the current list price.', 'migration 276')
ON CONFLICT (model) DO NOTHING;
