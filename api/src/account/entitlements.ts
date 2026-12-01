// Subscription entitlements, checked on the server (migration 275; docs/COST-CONTROLS.md §4).
//
// hasEntitlement(account, feature) is true only for an ACTIVE subscription of that reader account, inside its current
// period, whose plan includes the feature, with a successfully PAID payment for that period that has not been refunded
// or reversed. Expired, cancelled, refunded and unpaid subscriptions (incomplete, past_due) give nothing. Subscriptions
// and payments do not exist yet: Phase 6 (Stripe) will write these tables; until then nobody is entitled, which is
// correct (owner, 30 Nov 2026: "Ask aipolicy chat must be available only to paying subscribers").
import type { Db } from '../db.js';

export type Feature = 'ask_aipolicy';
export const FEATURES: readonly Feature[] = ['ask_aipolicy'];

export async function hasEntitlement(db: Db, accountId: string | null | undefined, feature: Feature): Promise<boolean> {
  if (!accountId || !/^[0-9a-f-]{36}$/i.test(accountId)) return false;
  const r = await db.query(`SELECT 1 FROM account_subscriptions s JOIN reader_users u ON u.id = s.account_id AND u.deleted_at IS NULL
     WHERE s.account_id = $1 AND s.status = 'active' AND $2 = ANY(s.features)
       AND s.current_period_start <= now() AND s.current_period_end > now()
       AND EXISTS (SELECT 1 FROM subscription_payments p WHERE p.subscription_id = s.id AND p.status = 'paid' AND p.refunded_at IS NULL
                     AND p.period_start <= now() AND p.period_end > now())
     LIMIT 1`, [accountId, feature]).catch(() => ({ rows: [] }));
  return r.rows.length > 0;
}

/** Collected subscription revenue of a calendar month (UTC), US$: paid payments only, never refunded or reversed ones. */
export async function collectedRevenue(db: Db, period: string): Promise<number> {
  const r = await db.query<{ usd: string | null }>(`SELECT sum(amount_usd) AS usd FROM subscription_payments
     WHERE status = 'paid' AND refunded_at IS NULL AND to_char(paid_at AT TIME ZONE 'UTC', 'YYYY-MM') = $1`, [period]).catch(() => ({ rows: [] as { usd: string | null }[] }));
  return Number(r.rows[0]?.usd ?? 0);
}

/** Number of accounts entitled to a feature now (paying subscribers), for the Cost Control Centre. */
export async function entitledAccounts(db: Db, feature: Feature): Promise<number> {
  const r = await db.query<{ n: number }>(`SELECT count(DISTINCT s.account_id)::int AS n FROM account_subscriptions s
     WHERE s.status = 'active' AND $1 = ANY(s.features) AND s.current_period_start <= now() AND s.current_period_end > now()
       AND EXISTS (SELECT 1 FROM subscription_payments p WHERE p.subscription_id = s.id AND p.status = 'paid' AND p.refunded_at IS NULL AND p.period_start <= now() AND p.period_end > now())`, [feature])
    .catch(() => ({ rows: [{ n: 0 }] }));
  return r.rows[0]?.n ?? 0;
}
