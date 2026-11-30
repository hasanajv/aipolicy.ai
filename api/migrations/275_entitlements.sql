-- aipolicy 2.0, Phase 1: the minimal subscription entitlement tables (docs/COST-CONTROLS.md §4). Owner decision
-- (30 Nov 2026): "Ask aipolicy chat must be available only to paying subscribers."
--
-- Subscriptions and payments do not exist yet: Phase 6 (commercialisation) will fill these tables from the payment
-- provider (Stripe). Until then they are empty, so NOBODY is entitled to Ask aipolicy, which is correct. The server
-- function hasEntitlement(account, feature) (api/src/account/entitlements.ts) is the only reader:
--   entitled ⇔ an ACTIVE subscription of the account, inside its current period, whose plan includes the feature, AND a
--   successfully PAID payment for that period that has not been refunded or reversed.
-- Expired, cancelled, refunded, unpaid (past_due, incomplete) subscriptions therefore lose access at once.
-- Revenue-backed AI spending (the Ask ledger) counts collected payments only (status 'paid', not refunded).

CREATE TABLE IF NOT EXISTS account_subscriptions (
  id                    bigserial PRIMARY KEY,
  account_id            uuid NOT NULL REFERENCES reader_users(id) ON DELETE CASCADE,
  plan                  text NOT NULL CHECK (plan ~ '^[a-z][a-z0-9_-]{1,40}$'),
  features              text[] NOT NULL DEFAULT '{}',
  status                text NOT NULL CHECK (status IN ('incomplete','active','past_due','cancelled','expired','refunded')),
  current_period_start  timestamptz NOT NULL,
  current_period_end    timestamptz NOT NULL,
  provider              text,                          -- e.g. 'stripe' (Phase 6)
  provider_ref          text UNIQUE,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  CHECK (current_period_end > current_period_start)
);
CREATE INDEX IF NOT EXISTS account_subscriptions_account_idx ON account_subscriptions (account_id, status);

CREATE TABLE IF NOT EXISTS subscription_payments (
  id               bigserial PRIMARY KEY,
  subscription_id  bigint NOT NULL REFERENCES account_subscriptions(id) ON DELETE CASCADE,
  account_id       uuid NOT NULL REFERENCES reader_users(id) ON DELETE CASCADE,
  amount_usd       numeric(12,2) NOT NULL CHECK (amount_usd >= 0),     -- gross amount collected, US$
  status           text NOT NULL CHECK (status IN ('pending','paid','failed','refunded','reversed')),
  period_start     timestamptz NOT NULL,
  period_end       timestamptz NOT NULL,
  paid_at          timestamptz,
  refunded_at      timestamptz,
  provider_ref     text UNIQUE,
  created_at       timestamptz NOT NULL DEFAULT now(),
  CHECK (status <> 'paid' OR paid_at IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS subscription_payments_sub_idx ON subscription_payments (subscription_id, status);
CREATE INDEX IF NOT EXISTS subscription_payments_paid_idx ON subscription_payments (paid_at) WHERE status = 'paid';
