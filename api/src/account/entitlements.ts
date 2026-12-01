// Subscription and licence entitlements, checked on the server (migrations 275, 301–305; docs/COMMERCE.md §5;
// docs/COST-CONTROLS.md §4).
//
// An account holds a feature when ONE of these is true now:
//   1. Individual subscription: a subscription of the account whose features include it, status 'active', inside its
//      current period, with a successfully PAID payment for that period that has not been refunded or reversed.
//      Grace (non-Ask features only): status 'past_due' after a failed renewal, until grace_until (the owner's grace
//      period, default 0 days), if the subscription was ever paid. Trial (non-Ask features only): status 'trialing'
//      until trial_end (trials exist only where the owner authorised them; off by default).
//   2. Institutional licence: an active seat on a licence that is 'active', inside its term (ends_on inclusive),
//      includes the feature, and has a PAID invoice — or, for non-Ask features only, a Super Administrator allowed
//      access before payment.
// Expired, cancelled, refunded, suspended and unpaid (incomplete, past_due after grace) give nothing. Ask aipolicy
// ALWAYS needs collected money (brief 6.4: "active, successfully paid subscription"; owner, 30 Nov 2026).
//
// The same SQL (ENTITLED) answers hasEntitlement (one account) and entitledAccounts (the paying accounts the Ask
// ledger multiplies by US$3), so the two can never disagree. collectedRevenue is the Ask ledger's revenue source.
import type { Db } from '../db.js';

export const FEATURES = ['ask_aipolicy', 'premium_databases', 'advanced_analytics', 'premium_downloads', 'premium_reports', 'api_access', 'institutional_admin'] as const;
export type Feature = (typeof FEATURES)[number];
export const isFeature = (f: string): f is Feature => (FEATURES as readonly string[]).includes(f);

/** Plain-language names (DRAFT wording for the owner, docs/WORDING-PACK-COMMERCE.md). */
export const FEATURE_LABEL: Record<Feature, string> = {
  ask_aipolicy: 'Ask aipolicy research assistant (in build)',
  premium_databases: 'Premium database views',
  advanced_analytics: 'Advanced analytics',
  premium_downloads: 'Premium downloads and data licence files',
  premium_reports: 'Premium intelligence reports',
  api_access: 'API access (premium endpoints, own API keys)',
  institutional_admin: 'Institutional administration (seats)',
};

// Every (account, feature, source) that holds now. $1 = the feature. Features that need collected money: ask_aipolicy.
const ENTITLED = `
  SELECT s.account_id, 'subscription'::text AS source, s.id::text AS source_id, s.current_period_end AS until
    FROM account_subscriptions s JOIN reader_users u ON u.id = s.account_id AND u.deleted_at IS NULL
   WHERE $1 = ANY(s.features) AND (
         (s.status = 'active' AND s.current_period_start <= now() AND s.current_period_end > now()
           AND EXISTS (SELECT 1 FROM subscription_payments p WHERE p.subscription_id = s.id AND p.status = 'paid' AND p.refunded_at IS NULL
                         AND p.period_start <= now() AND p.period_end > now()))
      OR ($1 <> 'ask_aipolicy' AND s.status = 'past_due' AND s.grace_until > now()
           AND EXISTS (SELECT 1 FROM subscription_payments p WHERE p.subscription_id = s.id AND p.status = 'paid' AND p.refunded_at IS NULL))
      OR ($1 <> 'ask_aipolicy' AND s.status = 'trialing' AND s.trial_end > now()))
  UNION ALL
  SELECT st.account_id, 'licence'::text, l.id::text, (l.ends_on + 1)::timestamptz
    FROM commerce_licence_seats st JOIN commerce_licences l ON l.id = st.licence_id
    JOIN reader_users u ON u.id = st.account_id AND u.deleted_at IS NULL
   WHERE st.released_at IS NULL AND l.status = 'active' AND $1 = ANY(l.entitlements)
     AND l.starts_on <= (now() AT TIME ZONE 'UTC')::date AND l.ends_on >= (now() AT TIME ZONE 'UTC')::date
     AND (EXISTS (SELECT 1 FROM commerce_invoices i WHERE i.licence_id = l.id AND i.status = 'paid')
          OR ($1 <> 'ask_aipolicy' AND l.access_before_payment))`;

const UUID = /^[0-9a-f-]{36}$/i;

export async function hasEntitlement(db: Db, accountId: string | null | undefined, feature: Feature): Promise<boolean> {
  if (!accountId || !UUID.test(accountId) || !isFeature(feature)) return false;
  const r = await db.query(`SELECT 1 FROM (${ENTITLED}) e WHERE e.account_id = $2 LIMIT 1`, [feature, accountId]).catch(() => ({ rows: [] }));
  return r.rows.length > 0;
}

/** Everything an account holds now, with where it comes from (for GET /v1/commerce/me and the admin). */
export async function entitlementsOf(db: Db, accountId: string): Promise<{ feature: Feature; source: string; source_id: string; until: string }[]> {
  if (!UUID.test(accountId)) return [];
  const out: { feature: Feature; source: string; source_id: string; until: string }[] = [];
  for (const f of FEATURES) {
    const rows = (await db.query<{ source: string; source_id: string; until: string }>(`SELECT source, source_id, until FROM (${ENTITLED}) e WHERE e.account_id = $2`, [f, accountId]).catch(() => ({ rows: [] as any[] }))).rows;
    for (const r of rows) out.push({ feature: f, source: r.source, source_id: r.source_id, until: new Date(r.until).toISOString() });
  }
  return out;
}

/** Number of accounts entitled to a feature now (for Ask: the paying subscribers × US$3; Cost Control Centre). */
export async function entitledAccounts(db: Db, feature: Feature): Promise<number> {
  const r = await db.query<{ n: number }>(`SELECT count(DISTINCT account_id)::int AS n FROM (${ENTITLED}) e`, [feature]).catch(() => ({ rows: [{ n: 0 }] }));
  return r.rows[0]?.n ?? 0;
}

/** Whether a CRM organisation holds a feature through one of its licences (organisation API keys). */
export async function organisationHasEntitlement(db: Db, organisationId: string | null | undefined, feature: Feature): Promise<boolean> {
  if (!organisationId || !UUID.test(organisationId) || !isFeature(feature)) return false;
  const r = await db.query(`SELECT 1 FROM commerce_licences l WHERE l.organisation_id = $2 AND l.status = 'active' AND $1 = ANY(l.entitlements)
      AND l.starts_on <= (now() AT TIME ZONE 'UTC')::date AND l.ends_on >= (now() AT TIME ZONE 'UTC')::date
      AND (EXISTS (SELECT 1 FROM commerce_invoices i WHERE i.licence_id = l.id AND i.status = 'paid') OR ($1 <> 'ask_aipolicy' AND l.access_before_payment)) LIMIT 1`, [feature, organisationId])
    .catch(() => ({ rows: [] }));
  return r.rows.length > 0;
}

/**
 * Collected revenue of a calendar month (UTC), US$ — what the Ask ledger may spend against (brief 6.4). Counts money
 * actually received: Stripe payments with status 'paid' (net of their partial refunds; fully refunded or reversed ones
 * count nothing) and institutional invoices marked paid that month, minus refunds made that month on money received in
 * an earlier month. Never projected revenue, unpaid invoices, failed payments or expected subscriptions. Never below 0.
 */
export async function collectedRevenue(db: Db, period: string): Promise<number> {
  const r = await db.query<{ usd: string | null }>(`SELECT
      coalesce((SELECT sum(p.amount_usd - p.amount_refunded_usd) FROM subscription_payments p
                 WHERE p.status = 'paid' AND p.refunded_at IS NULL AND p.currency = 'usd' AND to_char(p.paid_at AT TIME ZONE 'UTC', 'YYYY-MM') = $1), 0)
    + coalesce((SELECT sum(i.paid_amount_usd) FROM commerce_invoices i WHERE i.status = 'paid' AND to_char(i.paid_on, 'YYYY-MM') = $1), 0)
    - coalesce((SELECT sum(f.amount_usd) FROM commerce_refunds f
                  LEFT JOIN subscription_payments p ON p.id = f.payment_id LEFT JOIN commerce_invoices i ON i.id = f.invoice_id
                 WHERE to_char(f.at AT TIME ZONE 'UTC', 'YYYY-MM') = $1
                   -- invoice refunds count in the month they are made; a partial refund of an earlier month's Stripe payment
                   -- too (this month's payments are already counted net, fully refunded ones count nothing in their month)
                   AND (i.id IS NOT NULL OR (p.status = 'paid' AND p.refunded_at IS NULL AND to_char(p.paid_at AT TIME ZONE 'UTC', 'YYYY-MM') < $1))), 0) AS usd`, [period])
    .catch(() => ({ rows: [] as { usd: string | null }[] }));
  return Math.max(0, Math.round(Number(r.rows[0]?.usd ?? 0) * 100) / 100);
}
