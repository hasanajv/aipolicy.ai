-- aipolicy 2.0 Phase 6, part 4 of 6: institutional and data licences, their seats, and API keys of paying customers
-- (docs/COMMERCE.md §7, §9).
--
-- A licence belongs to a CRM organisation and a catalogue product; it has seats, an optional e-mail domain (readers of
-- that domain may claim a seat themselves when auto_join is on), a term (starts_on … ends_on, inclusive) and per-dataset
-- licence TERMS (use, redistribution, geography, update frequency, datasets with their scope). The terms can never grant
-- more than the dataset licences allow (migrations 065 and 230): aipolicy's own work is CC BY 4.0 (attribution always
-- required), third-party content keeps its source's terms, and for the Bias Registry only the published AGGREGATE
-- tables can be licensed — individual reports are never published or licensed (checked in commerce/licences.ts and by
-- the CHECK below).
--
-- A licence entitles its seat holders only while it is active, inside its term, and either an invoice for it has been
-- PAID or a Super Administrator allowed access before payment (access_before_payment) — never for Ask aipolicy, which
-- always needs collected revenue (brief 6.4).
-- API keys (migration 170) gain scopes and their paying owner (a reader account or a CRM organisation).
-- Rollback: DROP TABLE commerce_licence_events, commerce_licence_seats, commerce_licences; drop the api_keys columns.

CREATE TABLE IF NOT EXISTS commerce_licences (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference              text NOT NULL UNIQUE CHECK (reference ~ '^LIC-[0-9]{4}-[0-9]{4,6}$'),
  organisation_id        uuid NOT NULL REFERENCES commerce_organisations(id),
  product_id             uuid NOT NULL REFERENCES commerce_products(id),
  entitlements           text[] NOT NULL DEFAULT '{}',      -- snapshot of the product's entitlements when the licence was made
  seats                  integer NOT NULL CHECK (seats BETWEEN 1 AND 100000),
  domain                 text CHECK (domain IS NULL OR domain ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$'),
  auto_join              boolean NOT NULL DEFAULT false,
  starts_on              date NOT NULL,
  ends_on                date NOT NULL,
  status                 text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','suspended','expired','cancelled')),
  terms                  jsonb NOT NULL,
  contract_value_usd     numeric(12,2) CHECK (contract_value_usd IS NULL OR contract_value_usd >= 0),   -- contracted (signed) value
  signed_on              date,
  access_before_payment  boolean NOT NULL DEFAULT false,
  created_by             text NOT NULL,
  created_at             timestamptz NOT NULL DEFAULT now(),
  updated_at             timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_on >= starts_on),
  CHECK (auto_join = false OR domain IS NOT NULL),
  -- Bias Registry: aggregates only, under any licence.
  CONSTRAINT commerce_licences_registry_aggregates_only CHECK (NOT jsonb_path_exists(terms, '$.datasets[*] ? (@.dataset == "bias-registry" && @.scope != "aggregates_only")'))
);
CREATE INDEX IF NOT EXISTS commerce_licences_org_idx ON commerce_licences (organisation_id);
DROP TRIGGER IF EXISTS commerce_licences_no_delete ON commerce_licences;
CREATE TRIGGER commerce_licences_no_delete BEFORE DELETE ON commerce_licences FOR EACH ROW EXECUTE FUNCTION aip_commerce_no_delete();

CREATE TABLE IF NOT EXISTS commerce_licence_seats (
  id           bigserial PRIMARY KEY,
  licence_id   uuid NOT NULL REFERENCES commerce_licences(id),
  account_id   uuid REFERENCES reader_users(id) ON DELETE SET NULL,
  how          text NOT NULL CHECK (how IN ('admin','domain')),
  assigned_by  text NOT NULL,
  assigned_at  timestamptz NOT NULL DEFAULT now(),
  released_at  timestamptz,
  released_by  text
);
CREATE UNIQUE INDEX IF NOT EXISTS commerce_licence_seats_one_idx ON commerce_licence_seats (licence_id, account_id) WHERE released_at IS NULL AND account_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS commerce_licence_seats_account_idx ON commerce_licence_seats (account_id) WHERE released_at IS NULL;
DROP TRIGGER IF EXISTS commerce_licence_seats_no_delete ON commerce_licence_seats;
CREATE TRIGGER commerce_licence_seats_no_delete BEFORE DELETE ON commerce_licence_seats FOR EACH ROW EXECUTE FUNCTION aip_commerce_no_delete();

CREATE TABLE IF NOT EXISTS commerce_licence_events (
  id          bigserial PRIMARY KEY,
  licence_id  uuid NOT NULL REFERENCES commerce_licences(id),
  kind        text NOT NULL,   -- created, edited, activate, suspend, reactivate, cancel, expire, seat_assigned, seat_released, access_before_payment
  from_status text,
  to_status   text,
  actor       text NOT NULL,
  reason      text,
  detail      jsonb,
  at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS commerce_licence_events_idx ON commerce_licence_events (licence_id, at);
DROP TRIGGER IF EXISTS commerce_licence_events_append_only ON commerce_licence_events;
CREATE TRIGGER commerce_licence_events_append_only BEFORE UPDATE OR DELETE ON commerce_licence_events FOR EACH ROW EXECUTE FUNCTION aip_commerce_append_only();

-- ---------------------------------------------------------------- API keys of paying customers (migration 170 extended)
-- Keys issued before Phase 6 keep scopes '{}' and no owner: they work exactly as before (higher limits on the free API).
-- A key with the scope 'premium' opens the premium endpoints only while its owner holds the api_access entitlement.
ALTER TABLE api_keys ADD COLUMN IF NOT EXISTS scopes text[] NOT NULL DEFAULT '{}';
ALTER TABLE api_keys ADD COLUMN IF NOT EXISTS account_id uuid REFERENCES reader_users(id) ON DELETE SET NULL;
ALTER TABLE api_keys ADD COLUMN IF NOT EXISTS organisation_id uuid REFERENCES commerce_organisations(id);
ALTER TABLE api_keys DROP CONSTRAINT IF EXISTS api_keys_scopes_known;
ALTER TABLE api_keys ADD CONSTRAINT api_keys_scopes_known CHECK (scopes <@ ARRAY['premium']::text[]);
CREATE INDEX IF NOT EXISTS api_keys_account_idx ON api_keys (account_id) WHERE account_id IS NOT NULL;
