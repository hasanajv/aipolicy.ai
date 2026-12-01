// Subscription lifecycle (docs/COMMERCE.md §4): ONE state machine for every subscription, whoever moves it (a Stripe
// webhook, an administrator, the reader, the expiry sweep). Every transition is checked here and written to
// subscription_events (append-only) with its source, actor and reason. Nothing is deleted.
//
//   incomplete ──activate──▶ active ──payment_failed──▶ past_due ──renew──▶ active
//        │                    │  ▲                         │
//        └─start_trial─▶ trialing ─activate─┘              └─(grace ends: no entitlement; Stripe then cancels)
//   active/trialing/past_due ──cancel──▶ cancelled      (cancel at period end = a flag; the sweep ends it at period end)
//   active/trialing/past_due/cancelled ──expire──▶ expired
//   active/past_due/cancelled/expired ──refund──▶ refunded   (a FULL refund; a partial refund changes no state)
//   active/trialing/past_due ──suspend──▶ suspended ──reactivate──▶ the status before the suspension
//   cancelled/expired ──renew (a new paid period)──▶ active                                     (resubscription)
//   upgrade / downgrade: a product change; the status stays, the features follow the new product.
// The entitlement itself is never read from the status alone (account/entitlements.ts also needs a paid period).
import type { Db } from '../db.js';

export const STATUSES = ['incomplete', 'trialing', 'active', 'past_due', 'suspended', 'cancelled', 'expired', 'refunded'] as const;
export type SubStatus = (typeof STATUSES)[number];
export type LifecycleEvent = 'activate' | 'start_trial' | 'renew' | 'payment_failed' | 'cancel' | 'expire' | 'refund' | 'suspend' | 'reactivate';

const T: Record<LifecycleEvent, { from: SubStatus[]; to: SubStatus | 'previous' }> = {
  activate: { from: ['incomplete', 'trialing', 'past_due', 'active'], to: 'active' },
  start_trial: { from: ['incomplete'], to: 'trialing' },
  renew: { from: ['active', 'past_due', 'trialing', 'cancelled', 'expired', 'incomplete'], to: 'active' },
  payment_failed: { from: ['active', 'trialing', 'past_due', 'incomplete'], to: 'past_due' },
  cancel: { from: ['incomplete', 'trialing', 'active', 'past_due', 'suspended'], to: 'cancelled' },
  expire: { from: ['incomplete', 'trialing', 'active', 'past_due', 'cancelled', 'suspended'], to: 'expired' },
  refund: { from: ['active', 'past_due', 'cancelled', 'expired', 'suspended', 'trialing'], to: 'refunded' },
  suspend: { from: ['trialing', 'active', 'past_due'], to: 'suspended' },
  reactivate: { from: ['suspended'], to: 'previous' },
};

export class LifecycleError extends Error {
  constructor(public code: 'transition_not_allowed' | 'not_found', message: string) { super(message); }
}

/** The status after an event, or null when the event is not allowed from `from`. Pure; unit-tested. */
export function nextStatus(from: SubStatus, event: LifecycleEvent, previous?: string | null): SubStatus | null {
  const t = T[event];
  if (!t.from.includes(from)) return null;
  if (t.to !== 'previous') return t.to;
  return previous && (STATUSES as readonly string[]).includes(previous) && previous !== 'suspended' ? previous as SubStatus : 'active';
}

export interface Who { source: 'stripe' | 'admin' | 'reader' | 'system'; actor: string; providerEvent?: string | null; reason?: string | null }

/** Write one history row (also for non-status events: cancel_scheduled, upgrade, provider_update …). */
export async function logEvent(db: Pick<Db, 'query'>, subId: number, kind: string, from: string | null, to: string | null, who: Who, detail?: Record<string, unknown>) {
  await db.query(`INSERT INTO subscription_events (subscription_id, kind, from_status, to_status, source, actor, provider_event, detail) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)`,
    [subId, kind, from, to, who.source, who.actor, who.providerEvent ?? null, JSON.stringify({ ...(detail ?? {}), ...(who.reason ? { reason: who.reason } : {}) })]);
}

/**
 * Apply a lifecycle event to a subscription: checks the transition, updates the row (and the fields `patch` names),
 * writes the history. Throws LifecycleError when not allowed. Returns the new status.
 */
export async function transition(db: Pick<Db, 'query'>, subId: number, event: LifecycleEvent, who: Who, patch: Record<string, unknown> = {}, detail?: Record<string, unknown>): Promise<SubStatus> {
  const s = (await db.query<{ status: SubStatus; suspended_from: string | null }>('SELECT status, suspended_from FROM account_subscriptions WHERE id = $1 FOR UPDATE', [subId])).rows[0];
  if (!s) throw new LifecycleError('not_found', 'no such subscription');
  const to = nextStatus(s.status, event, s.suspended_from);
  if (!to) throw new LifecycleError('transition_not_allowed', `"${event}" is not possible from "${s.status}"`);
  const fields: Record<string, unknown> = { ...patch, status: to };
  if (event === 'suspend') fields.suspended_from = s.status;
  if (event === 'reactivate') fields.suspended_from = null;
  if (['cancel', 'expire', 'refund'].includes(event) && !('ended_at' in fields)) fields.ended_at = new Date().toISOString();
  if (['activate', 'renew'].includes(event)) { fields.grace_until = null; if (!('ended_at' in fields)) fields.ended_at = null; }
  await update(db, subId, fields);
  await logEvent(db, subId, event, s.status, to, who, detail);
  return to;
}

const COLUMNS = new Set(['status', 'suspended_from', 'ended_at', 'grace_until', 'current_period_start', 'current_period_end', 'cancel_at_period_end', 'trial_end',
  'product_id', 'plan', 'features', 'billing_interval', 'provider_event_at', 'customer_id', 'provider', 'provider_ref', 'account_id']);
export async function update(db: Pick<Db, 'query'>, subId: number, fields: Record<string, unknown>) {
  const keys = Object.keys(fields).filter((k) => COLUMNS.has(k));
  if (!keys.length) return;
  const sets = keys.map((k, i) => (k === 'features' ? `${k} = $${i + 2}::text[]` : `${k} = $${i + 2}`));
  await db.query(`UPDATE account_subscriptions SET ${sets.join(', ')}, updated_at = now() WHERE id = $1`, [subId, ...keys.map((k) => fields[k])]);
}

/** Change the product of a subscription (upgrade or downgrade); the status stays, the features follow the product. */
export async function changeProduct(db: Pick<Db, 'query'>, subId: number, productId: string, who: Who, direction?: 'upgrade' | 'downgrade') {
  const s = (await db.query<{ status: string; product_id: string | null; old_price: string | null }>(`SELECT s.status, s.product_id, op.price_usd AS old_price FROM account_subscriptions s
      LEFT JOIN commerce_products op ON op.id = s.product_id WHERE s.id = $1 FOR UPDATE OF s`, [subId])).rows[0];
  if (!s) throw new LifecycleError('not_found', 'no such subscription');
  if (s.product_id === productId) return;
  if (!['active', 'trialing', 'past_due'].includes(s.status)) throw new LifecycleError('transition_not_allowed', `a ${s.status} subscription cannot change plan`);
  const p = (await db.query<{ key: string; entitlements: string[]; price_usd: string | null; billing: string }>('SELECT key, entitlements, price_usd, billing FROM commerce_products WHERE id = $1', [productId])).rows[0];
  if (!p) throw new LifecycleError('not_found', 'no such product');
  const dir = direction ?? (Number(p.price_usd ?? 0) >= Number(s.old_price ?? 0) ? 'upgrade' : 'downgrade');
  await update(db, subId, { product_id: productId, plan: p.key, features: p.entitlements, ...(p.billing === 'month' || p.billing === 'year' ? { billing_interval: p.billing } : {}) });
  await logEvent(db, subId, dir, s.status, s.status, who, { from_product: s.product_id, to_product: productId });
}

/**
 * The expiry sweep (idempotent; the admin runs it, and every webhook runs it after its event): subscriptions whose
 * period has ended are closed — cancelled when they were set to cancel at period end, expired when nothing renewed them
 * within two days (a renewal webhook can arrive a little late; access already stopped at the period end). Licences past
 * their end date expire. Returns what changed.
 */
export async function sweep(db: Pick<Db, 'query'>, now = new Date()) {
  const who: Who = { source: 'system', actor: 'expiry sweep' };
  let cancelled = 0, expired = 0, licences = 0;
  const atEnd = (await db.query<{ id: number }>(`SELECT id::int AS id FROM account_subscriptions WHERE status IN ('active','trialing','past_due') AND cancel_at_period_end AND current_period_end <= $1`, [now])).rows;
  for (const r of atEnd) { await transition(db, r.id, 'cancel', { ...who, reason: 'cancelled at the end of the paid period' }, { ended_at: now.toISOString() }); cancelled++; }
  const lapsed = (await db.query<{ id: number }>(`SELECT id::int AS id FROM account_subscriptions WHERE status IN ('active','trialing','past_due','incomplete') AND current_period_end <= $1::timestamptz - interval '2 days'`, [now])).rows;
  for (const r of lapsed) { await transition(db, r.id, 'expire', { ...who, reason: 'period ended without a renewal' }); expired++; }
  const ended = (await db.query<{ id: string; status: string }>(`UPDATE commerce_licences SET status = 'expired', updated_at = now() WHERE status IN ('active','suspended') AND ends_on < ($1::timestamptz AT TIME ZONE 'UTC')::date RETURNING id, 'active' AS status`, [now])).rows;
  for (const l of ended) { await db.query(`INSERT INTO commerce_licence_events (licence_id, kind, from_status, to_status, actor, reason) VALUES ($1,'expire',$2,'expired','expiry sweep','the licence term ended')`, [l.id, l.status]); licences++; }
  return { cancelled, expired, licences };
}
