-- aipolicy 2.0 Phase 6 (commercialisation), part 1 of 6: the product catalogue and the commerce settings
-- (docs/COMMERCE.md §2–§3).
--
-- PRICES ARE THE OWNER'S DECISION. Nothing here has a price: every seeded product is a DRAFT with price "not set"
-- (price_usd NULL), and the database refuses to publish a product without a price (CHECK below). Only a Super
-- Administrator sets a price and publishes (capability commerce:publish, api/src/admin/commerce.ts). Plan names,
-- entitlements and descriptions seeded here are DRAFT proposals for the owner (docs/WORDING-PACK-COMMERCE.md).
--
-- Trials are OFF: commerce_settings.trials_enabled is false and every product has trial_days = 0; a trial needs both a
-- Super Administrator's authorisation on the product and the global switch.
-- Nothing is ever deleted: products are retired; every change is in commerce_product_events (append-only).
-- Rollback: DROP TABLE commerce_settings_history, commerce_settings, commerce_product_events, commerce_products.

CREATE TABLE IF NOT EXISTS commerce_products (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key                  text NOT NULL UNIQUE CHECK (key ~ '^[a-z][a-z0-9_-]{1,40}$'),   -- also account_subscriptions.plan
  name                 text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 120),
  kind                 text NOT NULL CHECK (kind IN ('plan','addon','data_licence','api_access','service')),
  audience             text CHECK (audience IN ('individual','professional','academic','institutional','enterprise','government')),
  billing              text NOT NULL CHECK (billing IN ('month','year','one_time','invoice')),   -- invoice = institutional, paid by invoice
  entitlements         text[] NOT NULL DEFAULT '{}',          -- validated against account/entitlements.ts FEATURES
  allowances           jsonb NOT NULL DEFAULT '{}'::jsonb,     -- usage allowances, e.g. {"seats": 10, "access_days": 365}; owner decisions
  description          text CHECK (description IS NULL OR length(description) <= 2000),
  price_usd            numeric(12,2) CHECK (price_usd IS NULL OR price_usd > 0),   -- NULL = "not set" (owner decision)
  price_set_by         text,
  price_set_at         timestamptz,
  stripe_price_id      text UNIQUE CHECK (stripe_price_id IS NULL OR stripe_price_id ~ '^price_[A-Za-z0-9]{6,80}$'),
  trial_days           integer NOT NULL DEFAULT 0 CHECK (trial_days BETWEEN 0 AND 90),
  trial_authorised_by  text,
  status               text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','retired')),
  published_by         text,
  published_at         timestamptz,
  retired_at           timestamptz,
  sort                 integer NOT NULL DEFAULT 100,
  created_by           text NOT NULL,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT commerce_products_published_has_price CHECK (status <> 'published' OR (price_usd IS NOT NULL AND price_set_by IS NOT NULL)),
  CONSTRAINT commerce_products_trial_authorised CHECK (trial_days = 0 OR trial_authorised_by IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS commerce_products_status_idx ON commerce_products (status, sort);

CREATE TABLE IF NOT EXISTS commerce_product_events (
  id          bigserial PRIMARY KEY,
  product_id  uuid NOT NULL REFERENCES commerce_products(id),
  action      text NOT NULL,          -- created, edited, price_set, published, retired, trial_authorised, trial_withdrawn
  before      jsonb,
  after       jsonb,
  actor       text NOT NULL,
  reason      text,
  at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS commerce_product_events_idx ON commerce_product_events (product_id, at DESC);

-- One row of settings (owner decisions), with its history.
CREATE TABLE IF NOT EXISTS commerce_settings (
  id                  smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  trials_enabled      boolean NOT NULL DEFAULT false,                 -- off by default (owner decision)
  grace_days          integer NOT NULL DEFAULT 0 CHECK (grace_days BETWEEN 0 AND 30),   -- after a failed payment; never for Ask aipolicy
  premium_endpoints   text[] NOT NULL DEFAULT '{}',                    -- public API path prefixes that need a paid API key: NONE by default
  updated_by          text NOT NULL DEFAULT 'migration 301',
  updated_at          timestamptz NOT NULL DEFAULT now()
);
INSERT INTO commerce_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS commerce_settings_history (
  id      bigserial PRIMARY KEY,
  before  jsonb NOT NULL,
  after   jsonb NOT NULL,
  actor   text NOT NULL,
  reason  text NOT NULL,
  at      timestamptz NOT NULL DEFAULT now()
);

-- Append-only guard shared by every commerce history table (301–306).
CREATE OR REPLACE FUNCTION aip_commerce_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'commerce history is append-only (% on %)', TG_OP, TG_TABLE_NAME USING ERRCODE = 'insufficient_privilege';
END $$;
DROP TRIGGER IF EXISTS commerce_product_events_append_only ON commerce_product_events;
CREATE TRIGGER commerce_product_events_append_only BEFORE UPDATE OR DELETE ON commerce_product_events FOR EACH ROW EXECUTE FUNCTION aip_commerce_append_only();
DROP TRIGGER IF EXISTS commerce_settings_history_append_only ON commerce_settings_history;
CREATE TRIGGER commerce_settings_history_append_only BEFORE UPDATE OR DELETE ON commerce_settings_history FOR EACH ROW EXECUTE FUNCTION aip_commerce_append_only();

-- Products are retired, never deleted.
CREATE OR REPLACE FUNCTION aip_commerce_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'commerce records are never deleted (% on %)', TG_OP, TG_TABLE_NAME USING ERRCODE = 'insufficient_privilege';
END $$;
DROP TRIGGER IF EXISTS commerce_products_no_delete ON commerce_products;
CREATE TRIGGER commerce_products_no_delete BEFORE DELETE ON commerce_products FOR EACH ROW EXECUTE FUNCTION aip_commerce_no_delete();

-- DRAFT catalogue for the owner: no prices, nothing published, no trials. Names and entitlements are proposals.
INSERT INTO commerce_products (key, name, kind, audience, billing, entitlements, description, sort, created_by)
SELECT v.key, v.name, v.kind, v.audience, v.billing, v.ents::text[], v.descr, v.sort, 'migration 301 (draft for the owner)'
FROM (VALUES
  ('individual_monthly', 'Individual (monthly)', 'plan', 'individual', 'month', '{ask_aipolicy,advanced_analytics,premium_reports}', 'DRAFT: one reader account, billed monthly. Includes Ask aipolicy (in build).', 10),
  ('individual_annual', 'Individual (annual)', 'plan', 'individual', 'year', '{ask_aipolicy,advanced_analytics,premium_reports}', 'DRAFT: one reader account, billed yearly. Includes Ask aipolicy (in build).', 20),
  ('institutional', 'Institutional licence', 'plan', 'institutional', 'invoice', '{ask_aipolicy,advanced_analytics,premium_reports,premium_downloads,institutional_admin}', 'DRAFT: seats for an organisation, contract and invoice.', 30),
  ('data_licence_institutional', 'Data licence (institutional)', 'data_licence', 'institutional', 'invoice', '{premium_downloads}', 'DRAFT: licence terms for the published data of selected databases (aipolicy''s own work is CC BY 4.0; third-party content keeps its terms; Bias Registry: published aggregates only).', 40),
  ('api_access_monthly', 'API access (monthly)', 'api_access', 'professional', 'month', '{api_access}', 'DRAFT: API keys for premium API endpoints (none are premium yet).', 50)
) AS v(key, name, kind, audience, billing, ents, descr, sort)
WHERE NOT EXISTS (SELECT 1 FROM commerce_products p WHERE p.key = v.key);

INSERT INTO commerce_product_events (product_id, action, after, actor, reason)
SELECT p.id, 'created', jsonb_build_object('key', p.key, 'status', p.status, 'price_usd', p.price_usd), 'migration 301', 'Draft catalogue for the owner: no price, not published'
FROM commerce_products p WHERE p.created_by = 'migration 301 (draft for the owner)'
  AND NOT EXISTS (SELECT 1 FROM commerce_product_events e WHERE e.product_id = p.id);
