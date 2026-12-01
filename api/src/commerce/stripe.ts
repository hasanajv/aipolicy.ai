// Payments through Stripe — TEST MODE ONLY until the owner decides otherwise (docs/COMMERCE.md §6).
//
//   * Keys come only from the environment: STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET. Neither is stored in the
//     database, written to a log or shown in the panel. With no key, checkout, the customer portal, cancellation through
//     Stripe and the webhook answer 503 "payments_not_set_up"; everything else works.
//   * A LIVE key (sk_live_/rk_live_) is refused unless the owner sets STRIPE_ALLOW_LIVE=1 — and live-mode webhook
//     events are refused under the same rule. Real payments therefore need two deliberate steps by the owner.
//   * No card data ever reaches aipolicy: Stripe Checkout and the customer portal are Stripe-hosted pages. We send Stripe
//     a pseudonymous billing-customer id (client_reference_id and metadata), never an e-mail address or a name.
//   * Webhooks: the raw body is verified against the Stripe-Signature header (stripe.webhooks.constructEventAsync); each
//     event id is processed once (commerce_webhook_events); events are applied by object and in provider order, so a
//     late or repeated event can never undo a newer state; an event about an object we do not know yet (e.g. invoice.paid
//     before checkout.session.completed) creates it from our metadata, or is DEFERRED (HTTP 409) so Stripe retries it.
//   * The provider is an interface: the Stripe SDK in production, a fake in the tests (no network call in any test).
import Stripe from 'stripe';
import type { Db } from '../db.js';
import { readSettings, productBy, type Product } from './catalogue.js';
import { transition, logEvent, update, changeProduct, sweep, nextStatus, type Who, type SubStatus, type LifecycleEvent } from './lifecycle.js';

// ------------------------------------------------------------------ configuration
export interface PaymentProvider {
  createCheckoutSession(i: { priceId: string; mode: 'subscription' | 'payment'; customerRef: string; stripeCustomerId: string | null; productKey: string; successUrl: string; cancelUrl: string; trialDays: number }): Promise<{ id: string; url: string }>;
  createPortalSession(i: { stripeCustomerId: string; returnUrl: string }): Promise<{ url: string }>;
  setCancelAtPeriodEnd(subscriptionRef: string, cancel: boolean): Promise<void>;
}
export interface CommerceConfig {
  stripeSecretKey?: string;
  stripeWebhookSecret?: string;
  /** STRIPE_ALLOW_LIVE=1: the owner's explicit decision to take real payments. Off by default. */
  allowLive?: boolean;
  /** Tests inject a fake; left out, the Stripe SDK is used with the configured key. */
  provider?: PaymentProvider | null;
}
export function commerceConfigFromEnv(env: NodeJS.ProcessEnv = process.env): CommerceConfig {
  return { stripeSecretKey: env.STRIPE_SECRET_KEY?.trim() || undefined, stripeWebhookSecret: env.STRIPE_WEBHOOK_SECRET?.trim() || undefined, allowLive: env.STRIPE_ALLOW_LIVE === '1' };
}

const KEY_RE = /^(sk|rk)_(test|live)_[A-Za-z0-9]{8,}$/;
export type PaymentsStatus = { ready: true; mode: 'test' | 'live'; webhook: boolean } | { ready: false; reason: 'not_configured' | 'live_key_refused' | 'invalid_key'; webhook: boolean };
/** What the payment set-up allows now. Never returns or logs the key. */
export function paymentsStatus(cfg: CommerceConfig): PaymentsStatus {
  const webhook = !!cfg.stripeWebhookSecret && /^whsec_[A-Za-z0-9]{8,}$/.test(cfg.stripeWebhookSecret);
  const k = cfg.stripeSecretKey;
  if (!k) return { ready: false, reason: 'not_configured', webhook };
  const m = KEY_RE.exec(k);
  if (!m) return { ready: false, reason: 'invalid_key', webhook };
  if (m[2] === 'live' && !cfg.allowLive) return { ready: false, reason: 'live_key_refused', webhook };
  return { ready: true, mode: m[2] as 'test' | 'live', webhook };
}
export const NOT_SET_UP = { error: 'payments_not_set_up', message: 'Payments are not set up yet.' } as const;

const clients = new Map<string, Stripe>();
function stripeClient(key: string): Stripe {
  let c = clients.get(key);
  if (!c) { c = new Stripe(key, { maxNetworkRetries: 1, timeout: 20_000 }); clients.set(key, c); }
  return c;
}

/** The provider for this configuration (the injected one, or Stripe), or null when payments are not ready. */
export function providerOf(cfg: CommerceConfig): PaymentProvider | null {
  const st = paymentsStatus(cfg);
  if (!st.ready) return null;
  if (cfg.provider !== undefined) return cfg.provider;
  const s = stripeClient(cfg.stripeSecretKey!);
  return {
    async createCheckoutSession(i) {
      const meta = { aip_customer: i.customerRef, aip_product: i.productKey };
      const session = await s.checkout.sessions.create({
        mode: i.mode, line_items: [{ price: i.priceId, quantity: 1 }], client_reference_id: i.customerRef, metadata: meta,
        ...(i.stripeCustomerId ? { customer: i.stripeCustomerId } : {}),
        ...(i.mode === 'subscription' ? { subscription_data: { metadata: meta, ...(i.trialDays > 0 ? { trial_period_days: i.trialDays } : {}) } } : { payment_intent_data: { metadata: meta } }),
        success_url: i.successUrl, cancel_url: i.cancelUrl,
      });
      return { id: session.id, url: session.url ?? '' };
    },
    async createPortalSession(i) {
      const p = await s.billingPortal.sessions.create({ customer: i.stripeCustomerId, return_url: i.returnUrl });
      return { url: p.url };
    },
    async setCancelAtPeriodEnd(ref, cancel) { await s.subscriptions.update(ref, { cancel_at_period_end: cancel }); },
  };
}

/** Verify a webhook delivery (raw body + Stripe-Signature) and return the event; throws on a bad signature. No network. */
export async function verifyWebhook(cfg: CommerceConfig, raw: string, signature: string): Promise<Stripe.Event> {
  // Verification needs no API call; a client is made only to reach the helper (any well-formed key works for it).
  const s = stripeClient(cfg.stripeSecretKey && KEY_RE.test(cfg.stripeSecretKey) ? cfg.stripeSecretKey : 'sk_test_verifyonly0000');
  return s.webhooks.constructEventAsync(raw, signature, cfg.stripeWebhookSecret!, 300);
}

// ------------------------------------------------------------------ customers
export async function billingCustomerFor(db: Pick<Db, 'query'>, accountId: string): Promise<{ id: string; stripe_customer_id: string | null }> {
  await db.query(`INSERT INTO commerce_billing_customers (account_id) VALUES ($1) ON CONFLICT (account_id) WHERE account_id IS NOT NULL DO NOTHING`, [accountId]);
  return (await db.query<{ id: string; stripe_customer_id: string | null }>('SELECT id, stripe_customer_id FROM commerce_billing_customers WHERE account_id = $1', [accountId])).rows[0]!;
}

// ------------------------------------------------------------------ event processing
type Outcome = { outcome: 'processed' | 'ignored' | 'deferred'; note?: string };
const ref = (v: unknown): string | null => (typeof v === 'string' ? v : v && typeof v === 'object' && typeof (v as { id?: unknown }).id === 'string' ? (v as { id: string }).id : null);
const ts = (n: unknown): string | null => (typeof n === 'number' && n > 0 ? new Date(n * 1000).toISOString() : null);
const usd = (cents: unknown) => Math.round(Number(cents ?? 0)) / 100;
const UUID = /^[0-9a-f-]{36}$/i;

interface SubRow { id: number; status: SubStatus; account_id: string | null; product_id: string | null; customer_id: string | null; current_period_end: string; provider_event_at: string | null; cancel_at_period_end: boolean }
async function subByRef(db: Pick<Db, 'query'>, r: string | null): Promise<SubRow | null> {
  if (!r) return null;
  return (await db.query<SubRow>(`SELECT id::int AS id, status, account_id, product_id, customer_id, current_period_end, provider_event_at, cancel_at_period_end FROM account_subscriptions WHERE provider_ref = $1 FOR UPDATE`, [r])).rows[0] ?? null;
}

/** Create our subscription row for a provider subscription we have not seen yet, from OUR metadata. */
async function createSub(db: Pick<Db, 'query'>, meta: Record<string, unknown> | null | undefined, subRef: string, who: Who): Promise<SubRow | null> {
  const custId = typeof meta?.aip_customer === 'string' && UUID.test(meta.aip_customer) ? meta.aip_customer : null;
  const product = typeof meta?.aip_product === 'string' ? await productBy(db, 'key', meta.aip_product) : null;
  if (!custId || !product) return null;
  const cust = (await db.query<{ id: string; account_id: string | null }>('SELECT id, account_id FROM commerce_billing_customers WHERE id = $1', [custId])).rows[0];
  if (!cust) return null;
  const id = (await db.query<{ id: number }>(`INSERT INTO account_subscriptions (account_id, customer_id, product_id, plan, features, status, current_period_start, current_period_end, provider, provider_ref, billing_interval)
      VALUES ($1, $2, $3, $4, $5::text[], 'incomplete', now(), now() + interval '1 hour', 'stripe', $6, $7)
      ON CONFLICT (provider_ref) DO NOTHING RETURNING id::int AS id`,
    [cust.account_id, cust.id, product.id, product.key, product.entitlements, subRef, product.billing === 'month' || product.billing === 'year' ? product.billing : null])).rows[0]?.id;
  if (id) await logEvent(db, id, 'created', null, 'incomplete', who, { product: product.key });
  return subByRef(db, subRef);
}

/** A lifecycle event, only when it is allowed from the current status (a webhook never forces a forbidden move). */
async function tryTransition(db: Pick<Db, 'query'>, s: SubRow, ev: LifecycleEvent, who: Who, patch: Record<string, unknown> = {}, detail?: Record<string, unknown>): Promise<boolean> {
  if (!nextStatus(s.status, ev)) { await logEvent(db, s.id, `${ev}_not_applied`, s.status, s.status, who, { ...detail, why: `not possible from ${s.status}` }); return false; }
  s.status = await transition(db, s.id, ev, who, patch, detail);
  return true;
}

const firstLine = (inv: any) => inv?.lines?.data?.[0] ?? null;
function invoiceSubRef(inv: any): string | null {
  const l = firstLine(inv);
  return ref(inv.subscription) ?? ref(inv.parent?.subscription_details?.subscription) ?? ref(l?.subscription) ?? ref(l?.parent?.subscription_item_details?.subscription) ?? null;
}
const invoiceMeta = (inv: any) => inv.subscription_details?.metadata ?? inv.parent?.subscription_details?.metadata ?? firstLine(inv)?.metadata ?? null;
const invoicePriceId = (inv: any): string | null => { const l = firstLine(inv); return ref(l?.price) ?? ref(l?.pricing?.price_details?.price) ?? null; };
function invoicePeriod(inv: any): [string, string] | null {
  const p = firstLine(inv)?.period;
  const a = ts(p?.start) ?? ts(inv.period_start), b = ts(p?.end) ?? ts(inv.period_end);
  return a && b && b > a ? [a, b] : null;
}
const invoicePi = (inv: any) => ref(inv.payment_intent) ?? ref(inv.payments?.data?.[0]?.payment?.payment_intent);
const invoiceCharge = (inv: any) => ref(inv.charge) ?? ref(inv.payments?.data?.[0]?.payment?.charge);
function subPeriod(sub: any): [string, string] | null {
  const it = sub.items?.data?.[0];
  const a = ts(sub.current_period_start) ?? ts(it?.current_period_start), b = ts(sub.current_period_end) ?? ts(it?.current_period_end);
  return a && b && b > a ? [a, b] : null;
}

async function onCheckoutCompleted(db: Pick<Db, 'query'>, o: any, who: Who): Promise<Outcome> {
  const custId = [o.client_reference_id, o.metadata?.aip_customer].find((v) => typeof v === 'string' && UUID.test(v)) as string | undefined;
  const cust = custId ? (await db.query<{ id: string; account_id: string | null; stripe_customer_id: string | null }>('SELECT id, account_id, stripe_customer_id FROM commerce_billing_customers WHERE id = $1', [custId])).rows[0] : undefined;
  if (!cust) return { outcome: 'ignored', note: 'not a checkout started by aipolicy' };
  const stripeCustomer = ref(o.customer);
  if (stripeCustomer && !cust.stripe_customer_id && /^cus_/.test(stripeCustomer)) await db.query('UPDATE commerce_billing_customers SET stripe_customer_id = $2 WHERE id = $1', [cust.id, stripeCustomer]);
  if (typeof o.id === 'string') await db.query('UPDATE commerce_checkout_sessions SET completed_at = coalesce(completed_at, now()) WHERE id = $1', [o.id]);
  const meta = { aip_customer: cust.id, aip_product: o.metadata?.aip_product };
  if (o.mode === 'subscription') {
    const subRef = ref(o.subscription);
    if (!subRef) return { outcome: 'ignored', note: 'no subscription on the session' };
    const s = (await subByRef(db, subRef)) ?? (await createSub(db, meta, subRef, who));
    return s ? { outcome: 'processed' } : { outcome: 'ignored', note: 'unknown product' };
  }
  if (o.mode === 'payment') {
    if (o.payment_status !== 'paid') return { outcome: 'processed', note: 'payment not completed yet' };
    const product = typeof meta.aip_product === 'string' ? await productBy(db, 'key', meta.aip_product) : null;
    if (!product) return { outcome: 'ignored', note: 'unknown product' };
    if ((o.currency ?? 'usd') !== 'usd') return { outcome: 'ignored', note: 'currency not supported (prices are in US$)' };
    const days = Math.max(1, Number((product.allowances as any).access_days ?? 0) || 1);
    const subRef = `one_time:${o.id}`;
    let s = await subByRef(db, subRef);
    if (!s) {
      const id = (await db.query<{ id: number }>(`INSERT INTO account_subscriptions (account_id, customer_id, product_id, plan, features, status, current_period_start, current_period_end, provider, provider_ref, billing_interval)
          VALUES ($1,$2,$3,$4,$5::text[],'incomplete', now(), now() + make_interval(days => $6::int), 'stripe', $7, 'one_time') RETURNING id::int AS id`,
        [cust.account_id, cust.id, product.id, product.key, product.entitlements, days, subRef])).rows[0]!.id;
      await logEvent(db, id, 'created', null, 'incomplete', who, { product: product.key, one_time: true });
      s = (await subByRef(db, subRef))!;
    }
    const pi = ref(o.payment_intent);
    await db.query(`INSERT INTO subscription_payments (subscription_id, account_id, amount_usd, status, period_start, period_end, paid_at, provider_ref, provider_payment_intent, kind, product_id)
        SELECT s.id, s.account_id, $2, 'paid', s.current_period_start, s.current_period_end, now(), $3, $4, 'one_time', s.product_id FROM account_subscriptions s WHERE s.id = $1
        ON CONFLICT (provider_ref) DO NOTHING`, [s.id, usd(o.amount_total), pi ?? o.id, pi]);
    if (s.status === 'incomplete') await tryTransition(db, s, 'activate', who);
    return { outcome: 'processed' };
  }
  return { outcome: 'ignored', note: `checkout mode ${o.mode}` };
}

async function onInvoicePaid(db: Pick<Db, 'query'>, inv: any, who: Who): Promise<Outcome> {
  const subRef = invoiceSubRef(inv);
  if (!subRef) return { outcome: 'ignored', note: 'not a subscription invoice' };
  const s = (await subByRef(db, subRef)) ?? (await createSub(db, invoiceMeta(inv), subRef, who));
  if (!s) return { outcome: 'deferred', note: 'subscription not known yet' };
  if ((inv.currency ?? 'usd') !== 'usd') { await logEvent(db, s.id, 'payment_currency_not_supported', s.status, s.status, who, { currency: inv.currency }); return { outcome: 'ignored', note: 'currency not supported (prices are in US$)' }; }
  const period = invoicePeriod(inv) ?? [new Date().toISOString(), s.current_period_end];
  const amount = usd(inv.amount_paid);
  // One row per provider invoice: a failed attempt that is later paid becomes paid; a paid one never goes back.
  await db.query(`INSERT INTO subscription_payments (subscription_id, account_id, amount_usd, status, period_start, period_end, paid_at, provider_ref, provider_payment_intent, provider_charge, product_id)
      VALUES ($1, $2, $3, 'paid', $4, $5, coalesce($6::timestamptz, now()), $7, $8, $9, $10)
      ON CONFLICT (provider_ref) DO UPDATE SET status = 'paid', amount_usd = EXCLUDED.amount_usd, paid_at = EXCLUDED.paid_at, period_start = EXCLUDED.period_start, period_end = EXCLUDED.period_end,
        provider_payment_intent = coalesce(subscription_payments.provider_payment_intent, EXCLUDED.provider_payment_intent), provider_charge = coalesce(subscription_payments.provider_charge, EXCLUDED.provider_charge)
      WHERE subscription_payments.status IN ('pending','failed')`,
    [s.id, s.account_id, amount, period[0], period[1], ts(inv.status_transitions?.paid_at), inv.id, invoicePi(inv), invoiceCharge(inv), s.product_id]);
  const price = invoicePriceId(inv);
  if (price) { const p = await productBy(db, 'stripe_price_id', price); if (p && p.id !== s.product_id) await changeProduct(db, s.id, p.id, who); }
  // The period only moves forward: a late invoice.paid for an older period records the payment and nothing else.
  const newer = new Date(period[1]) > new Date(s.current_period_end);
  const patch = newer ? { current_period_start: period[0], current_period_end: period[1] } : {};
  if (s.status === 'active' && !newer) return { outcome: 'processed', note: 'payment recorded (period already current)' };
  await tryTransition(db, s, s.status === 'incomplete' || s.status === 'trialing' ? 'activate' : 'renew', who, patch, { invoice: inv.id, amount_usd: amount });
  return { outcome: 'processed' };
}

async function onInvoiceFailed(db: Pick<Db, 'query'>, inv: any, who: Who): Promise<Outcome> {
  const subRef = invoiceSubRef(inv);
  if (!subRef) return { outcome: 'ignored', note: 'not a subscription invoice' };
  const s = (await subByRef(db, subRef)) ?? (await createSub(db, invoiceMeta(inv), subRef, who));
  if (!s) return { outcome: 'deferred', note: 'subscription not known yet' };
  const period = invoicePeriod(inv) ?? [new Date().toISOString(), new Date(Date.now() + 3600_000).toISOString()];
  await db.query(`INSERT INTO subscription_payments (subscription_id, account_id, amount_usd, status, period_start, period_end, failed_at, failure_code, provider_ref, product_id, currency)
      VALUES ($1, $2, $3, 'failed', $4, $5, now(), $6, $7, $8, $9)
      ON CONFLICT (provider_ref) DO UPDATE SET status = 'failed', failed_at = now(), failure_code = EXCLUDED.failure_code WHERE subscription_payments.status IN ('pending','failed')`,
    [s.id, s.account_id, usd(inv.amount_due), period[0], period[1], typeof inv.last_finalization_error?.code === 'string' ? inv.last_finalization_error.code.slice(0, 60) : null, inv.id, s.product_id, inv.currency ?? 'usd']);
  if (s.status === 'past_due') return { outcome: 'processed', note: 'already past due (grace unchanged)' };
  const { grace_days } = await readSettings(db);
  await tryTransition(db, s, 'payment_failed', who, { grace_until: new Date(Date.now() + grace_days * 86400_000).toISOString() }, { invoice: inv.id, grace_days });
  return { outcome: 'processed' };
}

const STRIPE_STATUS: Record<string, LifecycleEvent | null> = { active: 'activate', trialing: 'start_trial', past_due: 'payment_failed', unpaid: 'payment_failed', canceled: 'cancel', incomplete_expired: 'expire', paused: 'suspend', incomplete: null };

async function onSubscription(db: Pick<Db, 'query'>, o: any, created: string | null, deleted: boolean, who: Who): Promise<Outcome> {
  const s = (await subByRef(db, ref(o.id))) ?? (await createSub(db, o.metadata, o.id, who));
  if (!s) return { outcome: 'deferred', note: 'subscription not known yet' };
  if (created && s.provider_event_at && new Date(created) <= new Date(s.provider_event_at)) return { outcome: 'ignored', note: 'older than the state already applied' };
  const patch: Record<string, unknown> = {};
  if (created) patch.provider_event_at = created;
  const period = subPeriod(o);
  if (period && new Date(period[1]) >= new Date(s.current_period_end)) { patch.current_period_start = period[0]; patch.current_period_end = period[1]; }
  if (ts(o.trial_end)) patch.trial_end = ts(o.trial_end);
  const cape = !!o.cancel_at_period_end;
  if (cape !== s.cancel_at_period_end) { patch.cancel_at_period_end = cape; await logEvent(db, s.id, cape ? 'cancel_scheduled' : 'cancel_undone', s.status, s.status, who); }
  await update(db, s.id, patch);
  const price = ref(o.items?.data?.[0]?.price);
  if (price) { const p = await productBy(db, 'stripe_price_id', price); if (p && p.id !== s.product_id) await changeProduct(db, s.id, p.id, who); }
  const ev = deleted ? 'cancel' : STRIPE_STATUS[String(o.status)] ?? null;
  if (!ev) return { outcome: 'processed' };
  if (ev === 'activate' && !['incomplete', 'trialing', 'past_due'].includes(s.status)) return { outcome: 'processed' };   // already active, or suspended by us
  if (ev === 'start_trial') {
    if (s.status !== 'incomplete') return { outcome: 'processed' };
    const st = await readSettings(db);
    const product = s.product_id ? await productBy(db, 'id', s.product_id) : null;
    if (!st.trials_enabled || !product?.trial_days) { await logEvent(db, s.id, 'trial_not_authorised', s.status, s.status, who); return { outcome: 'processed', note: 'trial not authorised: no access' }; }
  }
  if (ev === 'payment_failed' && s.status === 'past_due') return { outcome: 'processed' };
  if ((ev === 'cancel' && ['cancelled', 'expired', 'refunded'].includes(s.status)) || (ev === 'expire' && ['expired', 'refunded'].includes(s.status)) || (ev === 'suspend' && s.status === 'suspended')) return { outcome: 'processed' };
  const extra = ev === 'payment_failed' ? { grace_until: new Date(Date.now() + (await readSettings(db)).grace_days * 86400_000).toISOString() } : {};
  await tryTransition(db, s, ev, who, extra, { stripe_status: o.status });
  return { outcome: 'processed' };
}

async function onChargeRefunded(db: Pick<Db, 'query'>, ch: any, who: Who): Promise<Outcome> {
  const p = (await db.query<{ id: number; subscription_id: number; amount_usd: string; amount_refunded_usd: string; status: string }>(`SELECT id::int AS id, subscription_id::int AS subscription_id, amount_usd, amount_refunded_usd, status FROM subscription_payments
      WHERE provider_charge = $1 OR ($2::text IS NOT NULL AND provider_payment_intent = $2) OR ($3::text IS NOT NULL AND provider_ref = $3) ORDER BY id LIMIT 1 FOR UPDATE`,
    [ch.id, ref(ch.payment_intent), ref(ch.invoice)])).rows[0];
  if (!p) return { outcome: 'deferred', note: 'payment not known yet' };
  const total = usd(ch.amount_refunded), before = Number(p.amount_refunded_usd), amount = Number(p.amount_usd);
  const delta = Math.round((total - before) * 100) / 100;
  if (delta <= 0) return { outcome: 'processed', note: 'refund already recorded' };
  const refundId = ref(ch.refunds?.data?.[0]) ?? `${ch.id}:${Math.round(total * 100)}`;
  await db.query(`INSERT INTO commerce_refunds (payment_id, amount_usd, provider_ref, actor, reason) VALUES ($1,$2,$3,$4,'refunded in Stripe') ON CONFLICT (provider_ref) DO NOTHING`, [p.id, delta, refundId, who.actor]);
  const full = !!ch.refunded || total >= amount;
  await db.query(`UPDATE subscription_payments SET amount_refunded_usd = $2, status = CASE WHEN $3 THEN 'refunded' ELSE status END, refunded_at = CASE WHEN $3 THEN coalesce(refunded_at, now()) ELSE refunded_at END,
      provider_charge = coalesce(provider_charge, $4) WHERE id = $1`, [p.id, Math.min(total, amount), full, ch.id]);
  const s = (await db.query<SubRow>(`SELECT id::int AS id, status, account_id, product_id, customer_id, current_period_end, provider_event_at, cancel_at_period_end FROM account_subscriptions WHERE id = $1 FOR UPDATE`, [p.subscription_id])).rows[0];
  if (s && full) await tryTransition(db, s, 'refund', who, {}, { payment: p.id, amount_usd: delta });
  else if (s) await logEvent(db, s.id, 'partial_refund', s.status, s.status, who, { payment: p.id, amount_usd: delta });
  return { outcome: 'processed' };
}

export const HANDLED_EVENTS = ['checkout.session.completed', 'invoice.paid', 'invoice.payment_failed', 'customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted', 'charge.refunded'] as const;

/** Apply one verified event inside a transaction (the caller holds the idempotency row). */
export async function applyEvent(db: Pick<Db, 'query'>, ev: { id: string; type: string; created?: number; data: { object: any } }): Promise<Outcome> {
  const who: Who = { source: 'stripe', actor: 'Stripe webhook', providerEvent: ev.id };
  const o = ev.data?.object ?? {};
  let out: Outcome;
  switch (ev.type) {
    case 'checkout.session.completed': out = await onCheckoutCompleted(db, o, who); break;
    case 'invoice.paid': out = await onInvoicePaid(db, o, who); break;
    case 'invoice.payment_failed': out = await onInvoiceFailed(db, o, who); break;
    case 'customer.subscription.created':
    case 'customer.subscription.updated': out = await onSubscription(db, o, ts(ev.created), false, who); break;
    case 'customer.subscription.deleted': out = await onSubscription(db, o, ts(ev.created), true, who); break;
    case 'charge.refunded': out = await onChargeRefunded(db, o, who); break;
    default: return { outcome: 'ignored', note: 'event type not used' };
  }
  if (out.outcome === 'processed') await sweep(db);
  return out;
}

/**
 * The webhook, end to end, for a verified event: once per event id. Returns the HTTP status and body.
 * 200 processed / ignored / duplicate; 409 deferred (Stripe retries); 500 failed (nothing applied; Stripe retries).
 */
export async function handleWebhookEvent(db: Db, ev: Stripe.Event | { id: string; type: string; created?: number; livemode?: boolean; data: { object: any } }): Promise<{ status: 200 | 409 | 500; body: Record<string, unknown> }> {
  const objectId = ref((ev.data as { object?: unknown })?.object);
  try {
    return await db.transaction(async (tx) => {
      const row = (await tx.query<{ outcome: string }>(`INSERT INTO commerce_webhook_events (id, type, object_id, livemode, event_created, outcome) VALUES ($1,$2,$3,$4,$5,'processing')
          ON CONFLICT (id) DO UPDATE SET attempts = commerce_webhook_events.attempts + 1 RETURNING outcome`,
        [ev.id, ev.type, objectId, !!ev.livemode, ts(ev.created)])).rows[0]!;
      if (row.outcome === 'processed' || row.outcome === 'ignored') return { status: 200 as const, body: { received: true, duplicate: true } };
      const out = await applyEvent(tx, ev as any);
      await tx.query(`UPDATE commerce_webhook_events SET outcome = $2, note = $3, processed_at = CASE WHEN $2 IN ('processed','ignored') THEN now() END WHERE id = $1`, [ev.id, out.outcome, out.note ?? null]);
      return out.outcome === 'deferred' ? { status: 409 as const, body: { received: true, deferred: true, note: out.note } } : { status: 200 as const, body: { received: true, outcome: out.outcome } };
    });
  } catch (e) {
    await db.query(`INSERT INTO commerce_webhook_events (id, type, object_id, livemode, event_created, outcome, note) VALUES ($1,$2,$3,$4,$5,'failed',$6)
        ON CONFLICT (id) DO UPDATE SET outcome = 'failed', note = EXCLUDED.note, attempts = commerce_webhook_events.attempts + 1 WHERE commerce_webhook_events.outcome NOT IN ('processed','ignored')`,
      [ev.id, ev.type, objectId, !!ev.livemode, ts(ev.created), (e as Error).name.slice(0, 60)]).catch(() => {});
    return { status: 500, body: { error: 'webhook_failed' } };
  }
}

export type { Product };
