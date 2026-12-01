-- aipolicy 2.0 Phase 6, part 2 of 6: subscriptions, payments, Stripe customers and webhook events (docs/COMMERCE.md §4–§6).
--
-- Extends the Phase 1 tables of migration 275 (account_subscriptions, subscription_payments); nothing is recreated.
--   * Billing records outlive a reader account: the account link becomes ON DELETE SET NULL (it was CASCADE), so
--     erasing an account (DELETE /v1/account/me) keeps the financial history under the pseudonymous billing customer
--     (commerce_billing_customers.id) and removes the person. Finding of the 2.0 audit ("Retention of billing records
--     after account deletion": conflict).
--   * The lifecycle gains trialing and suspended; cancel at period end, grace period after a failed payment, the
--     product, and the order of provider events (provider_event_at) so an older webhook never overwrites a newer state.
--   * subscription_events: the append-only history of every transition (who, what, from, to, why).
--   * commerce_webhook_events: one row per Stripe event id (idempotency); only the id, type, object id and outcome are
--     kept, never the payload (no personal data, no card data; Stripe holds those).
-- No card data is ever stored. Rollback: drop the new tables and columns; restore the 275 constraints.

-- ---------------------------------------------------------------- the pseudonymous billing customer
CREATE TABLE IF NOT EXISTS commerce_billing_customers (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),          -- pseudonymous; sent to Stripe as client_reference_id
  account_id          uuid REFERENCES reader_users(id) ON DELETE SET NULL,  -- NULL once the reader erased the account
  stripe_customer_id  text UNIQUE CHECK (stripe_customer_id IS NULL OR stripe_customer_id ~ '^cus_[A-Za-z0-9]{4,80}$'),
  created_at          timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS commerce_billing_customers_account_idx ON commerce_billing_customers (account_id) WHERE account_id IS NOT NULL;

-- ---------------------------------------------------------------- account_subscriptions (275) extended
ALTER TABLE account_subscriptions ALTER COLUMN account_id DROP NOT NULL;
ALTER TABLE account_subscriptions DROP CONSTRAINT IF EXISTS account_subscriptions_account_id_fkey;
ALTER TABLE account_subscriptions ADD CONSTRAINT account_subscriptions_account_id_fkey FOREIGN KEY (account_id) REFERENCES reader_users(id) ON DELETE SET NULL;
ALTER TABLE account_subscriptions DROP CONSTRAINT IF EXISTS account_subscriptions_status_check;
ALTER TABLE account_subscriptions ADD CONSTRAINT account_subscriptions_status_check
  CHECK (status IN ('incomplete','trialing','active','past_due','suspended','cancelled','expired','refunded'));
ALTER TABLE account_subscriptions ADD COLUMN IF NOT EXISTS product_id uuid REFERENCES commerce_products(id);
ALTER TABLE account_subscriptions ADD COLUMN IF NOT EXISTS customer_id uuid REFERENCES commerce_billing_customers(id);
ALTER TABLE account_subscriptions ADD COLUMN IF NOT EXISTS billing_interval text CHECK (billing_interval IS NULL OR billing_interval IN ('month','year','one_time'));
ALTER TABLE account_subscriptions ADD COLUMN IF NOT EXISTS cancel_at_period_end boolean NOT NULL DEFAULT false;
ALTER TABLE account_subscriptions ADD COLUMN IF NOT EXISTS trial_end timestamptz;
ALTER TABLE account_subscriptions ADD COLUMN IF NOT EXISTS grace_until timestamptz;
ALTER TABLE account_subscriptions ADD COLUMN IF NOT EXISTS suspended_from text;       -- the status before a suspension (reactivation goes back to it)
ALTER TABLE account_subscriptions ADD COLUMN IF NOT EXISTS ended_at timestamptz;
ALTER TABLE account_subscriptions ADD COLUMN IF NOT EXISTS provider_event_at timestamptz;   -- creation time of the newest provider event applied
CREATE INDEX IF NOT EXISTS account_subscriptions_customer_idx ON account_subscriptions (customer_id);

-- ---------------------------------------------------------------- subscription_payments (275) extended
ALTER TABLE subscription_payments ALTER COLUMN account_id DROP NOT NULL;
ALTER TABLE subscription_payments DROP CONSTRAINT IF EXISTS subscription_payments_account_id_fkey;
ALTER TABLE subscription_payments ADD CONSTRAINT subscription_payments_account_id_fkey FOREIGN KEY (account_id) REFERENCES reader_users(id) ON DELETE SET NULL;
ALTER TABLE subscription_payments ADD COLUMN IF NOT EXISTS amount_refunded_usd numeric(12,2) NOT NULL DEFAULT 0 CHECK (amount_refunded_usd >= 0);
ALTER TABLE subscription_payments ADD COLUMN IF NOT EXISTS currency text NOT NULL DEFAULT 'usd';
ALTER TABLE subscription_payments ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'subscription' CHECK (kind IN ('subscription','one_time'));
ALTER TABLE subscription_payments ADD COLUMN IF NOT EXISTS failed_at timestamptz;
ALTER TABLE subscription_payments ADD COLUMN IF NOT EXISTS failure_code text;
ALTER TABLE subscription_payments ADD COLUMN IF NOT EXISTS provider_payment_intent text;
ALTER TABLE subscription_payments ADD COLUMN IF NOT EXISTS provider_charge text;
ALTER TABLE subscription_payments ADD COLUMN IF NOT EXISTS product_id uuid REFERENCES commerce_products(id);
CREATE INDEX IF NOT EXISTS subscription_payments_pi_idx ON subscription_payments (provider_payment_intent) WHERE provider_payment_intent IS NOT NULL;
CREATE INDEX IF NOT EXISTS subscription_payments_charge_idx ON subscription_payments (provider_charge) WHERE provider_charge IS NOT NULL;

-- ---------------------------------------------------------------- history (append-only)
CREATE TABLE IF NOT EXISTS subscription_events (
  id               bigserial PRIMARY KEY,
  subscription_id  bigint NOT NULL REFERENCES account_subscriptions(id),
  kind             text NOT NULL,     -- activate, start_trial, renew, payment_failed, cancel_scheduled, cancel_undone, cancel, expire, refund, suspend, reactivate, upgrade, downgrade, provider_update
  from_status      text,
  to_status        text,
  source           text NOT NULL CHECK (source IN ('stripe','admin','reader','system')),
  actor            text NOT NULL,
  provider_event   text,              -- the Stripe event id, when it came from one
  detail           jsonb,
  at               timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS subscription_events_sub_idx ON subscription_events (subscription_id, at);
CREATE INDEX IF NOT EXISTS subscription_events_at_idx ON subscription_events (at);
DROP TRIGGER IF EXISTS subscription_events_append_only ON subscription_events;
CREATE TRIGGER subscription_events_append_only BEFORE UPDATE OR DELETE ON subscription_events FOR EACH ROW EXECUTE FUNCTION aip_commerce_append_only();

-- ---------------------------------------------------------------- checkout sessions started (reconciliation)
CREATE TABLE IF NOT EXISTS commerce_checkout_sessions (
  id            text PRIMARY KEY,     -- the provider's session id (cs_test_…)
  customer_id   uuid NOT NULL REFERENCES commerce_billing_customers(id),
  product_id    uuid NOT NULL REFERENCES commerce_products(id),
  created_at    timestamptz NOT NULL DEFAULT now(),
  completed_at  timestamptz
);

-- ---------------------------------------------------------------- webhook idempotency
CREATE TABLE IF NOT EXISTS commerce_webhook_events (
  id            text PRIMARY KEY CHECK (id ~ '^evt_[A-Za-z0-9_]{4,120}$'),
  type          text NOT NULL,
  object_id     text,
  livemode      boolean NOT NULL DEFAULT false,
  event_created timestamptz,
  received_at   timestamptz NOT NULL DEFAULT now(),
  attempts      integer NOT NULL DEFAULT 1,
  outcome       text NOT NULL CHECK (outcome IN ('processing','processed','ignored','deferred','failed')),
  note          text,
  processed_at  timestamptz
);
CREATE INDEX IF NOT EXISTS commerce_webhook_events_received_idx ON commerce_webhook_events (received_at DESC);
