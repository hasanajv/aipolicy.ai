// aipolicy 2.0 Phase 6 — catalogue, payments (Stripe TEST mode, fake provider), webhooks, lifecycle and entitlements
// (docs/COMMERCE.md). NO network call to Stripe: webhook payloads are signed locally with a test secret
// (stripe.webhooks.generateTestHeaderString), and checkout/portal/cancel go to a fake provider.
import { describe, it, expect, beforeAll } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import { KEY, WHSEC, signer, now, DAY, fakeProvider, evt, deliver, invoice, subscription, reader, type Ctx } from './commerce-helpers.js';
import { hasEntitlement, entitledAccounts, collectedRevenue } from '../src/account/entitlements.js';
import { askAllocation, readBudget, periodOf } from '../src/ai/budget.js';
import { nextStatus, sweep } from '../src/commerce/lifecycle.js';
import { paymentsStatus, billingCustomerFor } from '../src/commerce/stripe.js';
import { retryDeletionCancellations } from '../src/commerce/deletion.js';

const subRow = async (ctx: Ctx, ref: string) => (await ctx.db.query<any>('SELECT * FROM account_subscriptions WHERE provider_ref = $1', [ref])).rows[0];
const events = async (ctx: Ctx, id: number) => (await ctx.db.query<{ kind: string }>('SELECT kind FROM subscription_events WHERE subscription_id = $1 ORDER BY id', [id])).rows.map((r) => r.kind);

/** Sets a price, a Stripe test price id and publishes a product, as the Super Administrator. */
async function publish(owner: Awaited<ReturnType<typeof staffCaller>>, ctx: Ctx, key: string, price: number, priceId: string) {
  const id = (await ctx.db.query<{ id: string }>('SELECT id FROM commerce_products WHERE key = $1', [key])).rows[0]!.id;
  expect((await owner('PUT', `/commerce/products/${id}`, { stripe_price_id: priceId })).status).toBe(200);
  expect((await owner('POST', `/commerce/products/${id}/price`, { price_usd: price, reason: 'test price (owner decision in tests only)' })).status).toBe(200);
  expect((await owner('POST', `/commerce/products/${id}/publish`, { reason: 'test publication' })).status).toBe(200);
  return id;
}

describe('commerce: lifecycle state machine', () => {
  it('allows only the defined transitions', () => {
    expect(nextStatus('incomplete', 'activate')).toBe('active');
    expect(nextStatus('active', 'payment_failed')).toBe('past_due');
    expect(nextStatus('past_due', 'renew')).toBe('active');
    expect(nextStatus('active', 'suspend')).toBe('suspended');
    expect(nextStatus('suspended', 'reactivate', 'past_due')).toBe('past_due');
    expect(nextStatus('suspended', 'reactivate', null)).toBe('active');
    expect(nextStatus('expired', 'renew')).toBe('active');           // resubscription with a new paid period
    expect(nextStatus('active', 'refund')).toBe('refunded');
    expect(nextStatus('refunded', 'renew')).toBeNull();
    expect(nextStatus('refunded', 'activate')).toBeNull();
    expect(nextStatus('suspended', 'renew')).toBeNull();               // a payment never lifts an administrator's suspension
    expect(nextStatus('cancelled', 'suspend')).toBeNull();
    expect(nextStatus('active', 'start_trial')).toBeNull();
  });
});

describe('commerce: payments not set up, live keys', () => {
  it('without a key: checkout, portal and webhook answer 503; products and everything else work', async () => {
    const ctx = await setup({}, { commerce: {} });
    const r = await reader(ctx, undefined, false);
    const products = await ctx.callAnon('GET', '/v1/commerce/products');
    expect(products.status).toBe(200);
    const pb = await products.json() as any;
    expect(pb.products).toEqual([]);                  // seeded products are drafts without a price
    expect(pb.payments_available).toBe(false);
    for (const [m, p, b] of [['POST', '/v1/commerce/checkout', { product: 'individual_monthly' }], ['POST', '/v1/commerce/portal', {}]] as const) {
      const res = await ctx.callAnon(m, p, b, r.auth);
      expect(res.status, p).toBe(503);
      expect((await res.json() as any).error).toBe('payments_not_set_up');
    }
    expect((await deliver(ctx, evt('invoice.paid', {}))).status).toBe(503);
    expect((await ctx.callAnon('GET', '/v1/commerce/me', undefined, r.auth)).status).toBe(200);
    expect((await ctx.callAnon('POST', '/v1/commerce/checkout', { product: 'individual_monthly' })).status).toBe(401);   // signed out first
    const fin = await staffCaller(ctx, 'finance_admin');
    const ov = await (await fin('GET', '/commerce/overview')).json() as any;
    expect(ov.payments).toEqual({ ready: false, reason: 'not_configured', webhook: false });
    expect(JSON.stringify(ov)).not.toContain('sk_');
  });

  it('refuses a live key unless the owner sets STRIPE_ALLOW_LIVE=1, and live-mode events', async () => {
    const live = `sk_live_${'x'.repeat(24)}`;
    expect(paymentsStatus({ stripeSecretKey: live, stripeWebhookSecret: WHSEC })).toEqual({ ready: false, reason: 'live_key_refused', webhook: true });
    expect(paymentsStatus({ stripeSecretKey: live, stripeWebhookSecret: WHSEC, allowLive: true })).toEqual({ ready: true, mode: 'live', webhook: true });
    expect(paymentsStatus({ stripeSecretKey: KEY })).toEqual({ ready: true, mode: 'test', webhook: false });
    expect(paymentsStatus({ stripeSecretKey: 'not-a-key' })).toMatchObject({ ready: false, reason: 'invalid_key' });
    const ctx = await setup({}, { commerce: { stripeSecretKey: live, stripeWebhookSecret: WHSEC, provider: fakeProvider().p } });
    const r = await reader(ctx, undefined, false);
    expect((await ctx.callAnon('POST', '/v1/commerce/checkout', { product: 'individual_monthly' }, r.auth)).status).toBe(503);
    const ctx2 = await setup({}, { commerce: { stripeSecretKey: KEY, stripeWebhookSecret: WHSEC, provider: fakeProvider().p } });
    const liveEvent = { ...evt('invoice.paid', {}), livemode: true };
    const res = await deliver(ctx2, liveEvent);
    expect(res.status).toBe(400);
    expect((await res.json() as any).error).toBe('live_event_refused');
  });
});

describe('commerce: catalogue, checkout, webhooks and entitlements', () => {
  let ctx: Ctx; let owner: Awaited<ReturnType<typeof staffCaller>>; let fin: Awaited<ReturnType<typeof staffCaller>>;
  const fake = fakeProvider();
  beforeAll(async () => {
    ctx = await setup({}, { commerce: { stripeSecretKey: KEY, stripeWebhookSecret: WHSEC, provider: fake.p } });
    owner = await staffCaller(ctx, 'super_admin', 'Test owner');
    fin = await staffCaller(ctx, 'finance_admin');
  });

  it('seeds drafts without prices; a product without a price cannot be published or sold; only the Super Administrator decides prices', async () => {
    const list = await (await fin('GET', '/commerce/products')).json() as any;
    expect(list.products.length).toBeGreaterThanOrEqual(5);
    for (const p of list.products) { expect(p.price_usd).toBeNull(); expect(p.status).toBe('draft'); expect(p.trial_days).toBe(0); expect(p.sellable).toBe(false); }
    const id = list.products.find((p: any) => p.key === 'individual_monthly').id;
    // Finance Administrators edit drafts but cannot set prices or publish.
    expect((await fin('PUT', `/commerce/products/${id}`, { description: 'Draft text' })).status).toBe(200);
    expect((await fin('POST', `/commerce/products/${id}/price`, { price_usd: 10, reason: 'try' })).status).toBe(403);
    expect((await fin('POST', `/commerce/products/${id}/publish`, { reason: 'try' })).status).toBe(403);
    // The owner cannot publish without a price; the database refuses it too.
    const pub = await owner('POST', `/commerce/products/${id}/publish`, { reason: 'try' });
    expect(pub.status).toBe(409);
    expect((await pub.json() as any).error).toBe('price_not_set');
    await expect(ctx.db.query(`UPDATE commerce_products SET status = 'published' WHERE id = $1`, [id])).rejects.toThrow();
    // A signed-in reader cannot buy a draft.
    const r = await reader(ctx, undefined, false);
    const co = await ctx.callAnon('POST', '/v1/commerce/checkout', { product: 'individual_monthly' }, r.auth);
    expect(co.status).toBe(409);
    expect((await co.json() as any).reason).toBe('not_published');
    expect(fake.calls.length).toBe(0);
    // Unknown entitlements are refused; products are never deleted.
    expect((await fin('PUT', `/commerce/products/${id}`, { entitlements: ['realtime_alerts'] })).status).toBe(400);
    await expect(ctx.db.query('DELETE FROM commerce_products WHERE id = $1', [id])).rejects.toThrow();
  });

  it('checkout of a published product sends Stripe a pseudonymous customer only; the entitlement comes only after payment', async () => {
    await publish(owner, ctx, 'individual_monthly', 12.5, 'price_testMonthly01');
    const pub = await (await ctx.callAnon('GET', '/v1/commerce/products')).json() as any;
    expect(pub.products.map((p: any) => p.key)).toEqual(['individual_monthly']);
    expect(pub.products[0].price).toEqual({ amount_usd: 12.5, currency: 'usd', interval: 'month' });
    expect(pub.wording).toBe('draft');

    const r = await reader(ctx, 'payer@example.org', false);
    const co = await ctx.callAnon('POST', '/v1/commerce/checkout', { product: 'individual_monthly' }, r.auth);
    expect(co.status).toBe(200);
    expect((await co.json() as any).url).toBe('https://checkout.stripe.test/session');
    const call = fake.calls.find((c) => c.kind === 'checkout')!.args;
    const cust = await billingCustomerFor(ctx.db, r.id);
    expect(call.customerRef).toBe(cust.id);
    expect(call.priceId).toBe('price_testMonthly01');
    expect(call.trialDays).toBe(0);
    expect(JSON.stringify(call)).not.toContain('payer@example.org');
    expect(JSON.stringify(call)).not.toContain(r.id);

    // checkout.session.completed → a subscription row, not paid yet: no entitlement.
    const meta = { aip_customer: cust.id, aip_product: 'individual_monthly' };
    expect((await deliver(ctx, evt('checkout.session.completed', { id: 'cs_test_1', object: 'checkout.session', mode: 'subscription', client_reference_id: cust.id, customer: 'cus_testA1', subscription: 'sub_testA1', metadata: meta, payment_status: 'paid' }))).status).toBe(200);
    let s = await subRow(ctx, 'sub_testA1');
    expect(s.status).toBe('incomplete');
    expect(await hasEntitlement(ctx.db, r.id, 'ask_aipolicy')).toBe(false);
    // Stripe says "active" before the invoice arrives: still no access without a paid payment.
    expect((await deliver(ctx, evt('customer.subscription.updated', subscription('sub_testA1', 'active', { meta })))).status).toBe(200);
    expect(await hasEntitlement(ctx.db, r.id, 'ask_aipolicy')).toBe(false);
    // invoice.paid → paid period → entitled.
    const paid = evt('invoice.paid', invoice('in_testA1', 'sub_testA1', 1250));
    expect((await deliver(ctx, paid)).status).toBe(200);
    s = await subRow(ctx, 'sub_testA1');
    expect(s.status).toBe('active');
    expect(await hasEntitlement(ctx.db, r.id, 'ask_aipolicy')).toBe(true);
    expect(await hasEntitlement(ctx.db, r.id, 'api_access')).toBe(false);   // not in this plan
    // The same event again: answered once, one payment.
    const again = await deliver(ctx, paid);
    expect(again.status).toBe(200);
    expect((await again.json() as any).duplicate).toBe(true);
    expect((await ctx.db.query('SELECT count(*)::int AS n FROM subscription_payments WHERE subscription_id = $1', [s.id])).rows[0]).toEqual({ n: 1 });
    expect((await ctx.db.query(`SELECT attempts FROM commerce_webhook_events WHERE id = $1`, [paid.id])).rows[0]).toEqual({ attempts: 2 });
    // The webhook log holds no payload.
    const cols = (await ctx.db.query<{ column_name: string }>(`SELECT column_name FROM information_schema.columns WHERE table_name = 'commerce_webhook_events'`)).rows.map((x) => x.column_name);
    expect(cols).not.toContain('payload');
    // A second checkout of the same plan is refused.
    expect((await ctx.callAnon('POST', '/v1/commerce/checkout', { product: 'individual_monthly' }, r.auth)).status).toBe(409);
    // The reader's own view.
    const me = await (await ctx.callAnon('GET', '/v1/commerce/me', undefined, r.auth)).json() as any;
    expect(me.subscriptions[0]).toMatchObject({ status: 'active', plan: 'individual_monthly', managed_by: 'stripe' });
    expect(me.entitlements.map((e: any) => e.key)).toContain('ask_aipolicy');
    expect(me.portal_available).toBe(true);
    expect((await (await ctx.callAnon('POST', '/v1/commerce/portal', {}, r.auth)).json() as any).url).toBe('https://billing.stripe.test/portal');
  });

  it('webhook needs a valid signature over the raw body', async () => {
    const e = evt('invoice.paid', invoice('in_sig', 'sub_none', 100));
    const missing = await ctx.app.request('/v1/commerce/webhooks/stripe', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(e) });
    expect(missing.status).toBe(400);
    expect((await missing.json() as any).error).toBe('signature_required');
    expect((await deliver(ctx, e, 'whsec_someoneelse000000')).status).toBe(400);
    // A body changed after signing fails.
    const payload = JSON.stringify(e);
    const header = signer.webhooks.generateTestHeaderString({ payload, secret: WHSEC });
    const tampered = await ctx.app.request('/v1/commerce/webhooks/stripe', { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': header }, body: payload.replace('100', '999') });
    expect(tampered.status).toBe(400);
    expect((await ctx.db.query('SELECT 1 FROM commerce_webhook_events WHERE id = $1', [e.id])).rows.length).toBe(0);
  });

  it('out-of-order events: invoice.paid before checkout, stale subscription updates, deferred unknown objects', async () => {
    const r = await reader(ctx, undefined, false);
    const cust = await billingCustomerFor(ctx.db, r.id);
    const meta = { aip_customer: cust.id, aip_product: 'individual_monthly' };
    // invoice.paid first (carries our metadata) → the subscription is created and paid.
    expect((await deliver(ctx, evt('invoice.paid', invoice('in_testB1', 'sub_testB1', 1250, { meta })))).status).toBe(200);
    expect((await subRow(ctx, 'sub_testB1')).status).toBe('active');
    expect(await hasEntitlement(ctx.db, r.id, 'ask_aipolicy')).toBe(true);
    // checkout.session.completed afterwards: no second subscription.
    expect((await deliver(ctx, evt('checkout.session.completed', { id: 'cs_test_B', mode: 'subscription', client_reference_id: cust.id, customer: 'cus_testB1', subscription: 'sub_testB1', metadata: meta }))).status).toBe(200);
    expect((await ctx.db.query(`SELECT count(*)::int AS n FROM account_subscriptions WHERE provider_ref = 'sub_testB1'`)).rows[0]).toEqual({ n: 1 });
    // A newer "canceled", then an OLDER "active" arriving late: the older one is ignored.
    const t = now();
    expect((await deliver(ctx, evt('customer.subscription.updated', subscription('sub_testB1', 'canceled', { meta }), t + 10))).status).toBe(200);
    expect((await subRow(ctx, 'sub_testB1')).status).toBe('cancelled');
    const late = await deliver(ctx, evt('customer.subscription.updated', subscription('sub_testB1', 'active', { meta }), t + 5));
    expect((await late.json() as any).outcome).toBe('ignored');
    expect((await subRow(ctx, 'sub_testB1')).status).toBe('cancelled');
    expect(await hasEntitlement(ctx.db, r.id, 'ask_aipolicy')).toBe(false);
    // An invoice for a subscription we cannot place (no metadata): deferred with 409 so Stripe retries; nothing written.
    const orphan = evt('invoice.paid', invoice('in_testC1', 'sub_testC1', 1250));
    const d = await deliver(ctx, orphan);
    expect(d.status).toBe(409);
    expect((await ctx.db.query(`SELECT outcome FROM commerce_webhook_events WHERE id = $1`, [orphan.id])).rows[0]).toEqual({ outcome: 'deferred' });
    expect((await ctx.db.query(`SELECT count(*)::int AS n FROM subscription_payments WHERE provider_ref = 'in_testC1'`)).rows[0]).toEqual({ n: 0 });
    // The subscription becomes known; Stripe's retry of the same event is then applied.
    const r2 = await reader(ctx, undefined, false);
    const c2 = await billingCustomerFor(ctx.db, r2.id);
    expect((await deliver(ctx, evt('customer.subscription.created', subscription('sub_testC1', 'incomplete', { meta: { aip_customer: c2.id, aip_product: 'individual_monthly' } })))).status).toBe(200);
    expect((await deliver(ctx, orphan)).status).toBe(200);
    expect(await hasEntitlement(ctx.db, r2.id, 'ask_aipolicy')).toBe(true);
  });

  it('failed payment: no access after the grace period (owner setting, default 0 days); Ask never in grace', async () => {
    const r = await reader(ctx, undefined, false);
    const cust = await billingCustomerFor(ctx.db, r.id);
    const meta = { aip_customer: cust.id, aip_product: 'individual_monthly' };
    expect((await deliver(ctx, evt('invoice.paid', invoice('in_testD1', 'sub_testD1', 1250, { meta, from: now() - 40 * DAY, to: now() - 10 * DAY })))).status).toBe(200);
    expect(await hasEntitlement(ctx.db, r.id, 'ask_aipolicy')).toBe(false);   // that paid period is over
    // The renewal fails: past due, grace 0 → nothing.
    expect((await deliver(ctx, evt('invoice.payment_failed', invoice('in_testD2', 'sub_testD1', 1250)))).status).toBe(200);
    const s = await subRow(ctx, 'sub_testD1');
    expect(s.status).toBe('past_due');
    expect(await hasEntitlement(ctx.db, r.id, 'advanced_analytics')).toBe(false);
    // The owner sets a 7-day grace period (finance cannot): non-Ask features in grace, Ask not.
    expect((await fin('PUT', '/commerce/settings', { grace_days: 7, reason: 'try' })).status).toBe(403);
    expect((await owner('PUT', '/commerce/settings', { grace_days: 7, reason: 'owner decision (test)' })).status).toBe(200);
    expect((await deliver(ctx, evt('invoice.payment_failed', invoice('in_testD3', 'sub_testD1', 1250)))).status).toBe(200);   // already past due: grace unchanged (0)
    await ctx.db.query(`UPDATE account_subscriptions SET grace_until = now() + interval '7 days' WHERE id = $1`, [s.id]);
    expect(await hasEntitlement(ctx.db, r.id, 'advanced_analytics')).toBe(true);
    expect(await hasEntitlement(ctx.db, r.id, 'ask_aipolicy')).toBe(false);
    await ctx.db.query(`UPDATE account_subscriptions SET grace_until = now() - interval '1 minute' WHERE id = $1`, [s.id]);
    expect(await hasEntitlement(ctx.db, r.id, 'advanced_analytics')).toBe(false);
    // The retry is paid: active again, entitled.
    expect((await deliver(ctx, evt('invoice.paid', invoice('in_testD2', 'sub_testD1', 1250)))).status).toBe(200);
    expect((await subRow(ctx, 'sub_testD1')).status).toBe('active');
    expect(await hasEntitlement(ctx.db, r.id, 'ask_aipolicy')).toBe(true);
    expect((await ctx.db.query(`SELECT status FROM subscription_payments WHERE provider_ref = 'in_testD2'`)).rows[0]).toEqual({ status: 'paid' });
    expect(await events(ctx, s.id)).toEqual(expect.arrayContaining(['created', 'activate', 'payment_failed', 'renew']));
    await owner('PUT', '/commerce/settings', { grace_days: 0, reason: 'back to default (test)' });
  });

  it('refunds: a full refund removes access and collected revenue; a partial one keeps access and is netted', async () => {
    const period = periodOf();
    const before = await collectedRevenue(ctx.db, period);
    const r = await reader(ctx, undefined, false);
    const cust = await billingCustomerFor(ctx.db, r.id);
    const meta = { aip_customer: cust.id, aip_product: 'individual_monthly' };
    await deliver(ctx, evt('invoice.paid', invoice('in_testE1', 'sub_testE1', 1250, { meta })));
    expect(await collectedRevenue(ctx.db, period)).toBeCloseTo(before + 12.5, 2);
    // partial refund (US$2.50)
    expect((await deliver(ctx, evt('charge.refunded', { id: 'ch_testE1', object: 'charge', payment_intent: 'pi_testE1', amount_refunded: 250, refunded: false, refunds: { data: [{ id: 're_testE1a', amount: 250 }] } }))).status).toBe(200);
    expect(await hasEntitlement(ctx.db, r.id, 'ask_aipolicy')).toBe(true);
    expect(await collectedRevenue(ctx.db, period)).toBeCloseTo(before + 10, 2);
    // the rest: full refund
    expect((await deliver(ctx, evt('charge.refunded', { id: 'ch_testE1', object: 'charge', payment_intent: 'pi_testE1', amount_refunded: 1250, refunded: true, refunds: { data: [{ id: 're_testE1b', amount: 1000 }] } }))).status).toBe(200);
    expect((await subRow(ctx, 'sub_testE1')).status).toBe('refunded');
    expect(await hasEntitlement(ctx.db, r.id, 'ask_aipolicy')).toBe(false);
    expect(await collectedRevenue(ctx.db, period)).toBeCloseTo(before, 2);
    expect((await ctx.db.query(`SELECT sum(amount_usd)::float AS usd FROM commerce_refunds WHERE payment_id = (SELECT id FROM subscription_payments WHERE provider_ref = 'in_testE1')`)).rows[0]).toEqual({ usd: 12.5 });
    // A refunded subscription is not revived by a later payment event.
    await deliver(ctx, evt('invoice.paid', invoice('in_testE2', 'sub_testE1', 1250)));
    expect((await subRow(ctx, 'sub_testE1')).status).toBe('refunded');
    // A refund of a payment we have not seen yet is deferred.
    expect((await deliver(ctx, evt('charge.refunded', { id: 'ch_unknown', payment_intent: 'pi_unknown', amount_refunded: 100, refunded: true }))).status).toBe(409);
  });

  it('expiry, cancel at period end (reader), suspension and reactivation (admin), plan change', async () => {
    const r = await reader(ctx, undefined, false);
    const cust = await billingCustomerFor(ctx.db, r.id);
    const meta = { aip_customer: cust.id, aip_product: 'individual_monthly' };
    await deliver(ctx, evt('invoice.paid', invoice('in_testF1', 'sub_testF1', 1250, { meta })));
    const s = await subRow(ctx, 'sub_testF1');
    // The reader cancels at period end: Stripe is told (fake), access continues.
    const cancel = await ctx.callAnon('POST', '/v1/commerce/cancel', { subscription_id: Number(s.id) }, r.auth);
    expect(cancel.status).toBe(200);
    expect(fake.calls.at(-1)).toEqual({ kind: 'cancel', args: { ref: 'sub_testF1', cancel: true } });
    expect(await hasEntitlement(ctx.db, r.id, 'ask_aipolicy')).toBe(true);
    // Another reader cannot touch it.
    const other = await reader(ctx, undefined, false);
    expect((await ctx.callAnon('POST', '/v1/commerce/cancel', { subscription_id: Number(s.id) }, other.auth)).status).toBe(404);
    // Admin suspension: no access; reactivation: back.
    expect((await fin('POST', `/commerce/subscriptions/${s.id}/action`, { action: 'suspend', reason: 'payment dispute (test)' })).status).toBe(200);
    expect(await hasEntitlement(ctx.db, r.id, 'ask_aipolicy')).toBe(false);
    expect((await fin('POST', `/commerce/subscriptions/${s.id}/action`, { action: 'suspend', reason: 'again' })).status).toBe(409);
    expect((await fin('POST', `/commerce/subscriptions/${s.id}/action`, { action: 'reactivate', reason: 'resolved (test)' })).status).toBe(200);
    expect(await hasEntitlement(ctx.db, r.id, 'ask_aipolicy')).toBe(true);
    // Plan change (downgrade to a product without Ask): the features follow at once.
    const apiId = await publish(owner, ctx, 'api_access_monthly', 5, 'price_testApi0001');
    expect(apiId).toBeTruthy();
    expect((await fin('POST', `/commerce/subscriptions/${s.id}/action`, { action: 'change_product', product_key: 'api_access_monthly', reason: 'customer asked (test)' })).status).toBe(200);
    expect(await hasEntitlement(ctx.db, r.id, 'ask_aipolicy')).toBe(false);
    expect(await hasEntitlement(ctx.db, r.id, 'api_access')).toBe(true);
    expect(await events(ctx, Number(s.id))).toEqual(expect.arrayContaining(['cancel_scheduled', 'suspend', 'reactivate', 'downgrade']));
    // The paid period ends: the sweep closes it as cancelled (it was set to cancel at period end).
    await ctx.db.query(`UPDATE account_subscriptions SET current_period_start = now() - interval '31 days', current_period_end = now() - interval '1 hour' WHERE id = $1`, [s.id]);
    expect(await hasEntitlement(ctx.db, r.id, 'api_access')).toBe(false);
    expect((await sweep(ctx.db)).cancelled).toBeGreaterThanOrEqual(1);
    expect((await subRow(ctx, 'sub_testF1')).status).toBe('cancelled');
    // History is append-only.
    await expect(ctx.db.query('DELETE FROM subscription_events WHERE subscription_id = $1', [s.id])).rejects.toThrow();
    await expect(ctx.db.query(`UPDATE subscription_events SET kind = 'x' WHERE subscription_id = $1`, [s.id])).rejects.toThrow();
  });

  it('trials: off by default (a trialing subscription gives nothing); when the owner authorises one, non-Ask features only', async () => {
    const r = await reader(ctx, undefined, false);
    const cust = await billingCustomerFor(ctx.db, r.id);
    const meta = { aip_customer: cust.id, aip_product: 'individual_monthly' };
    await deliver(ctx, evt('customer.subscription.created', subscription('sub_testG1', 'trialing', { meta, trialEnd: now() + 7 * DAY })));
    expect((await subRow(ctx, 'sub_testG1')).status).toBe('incomplete');
    expect(await hasEntitlement(ctx.db, r.id, 'advanced_analytics')).toBe(false);
    const id = (await ctx.db.query<{ id: string }>(`SELECT id FROM commerce_products WHERE key = 'individual_monthly'`)).rows[0]!.id;
    expect((await fin('POST', `/commerce/products/${id}/trial`, { days: 7, reason: 'try' })).status).toBe(403);
    expect((await owner('POST', `/commerce/products/${id}/trial`, { days: 7, reason: 'owner decision (test)' })).status).toBe(200);
    expect((await owner('PUT', '/commerce/settings', { trials_enabled: true, reason: 'owner decision (test)' })).status).toBe(200);
    const r2 = await reader(ctx, undefined, false);
    const c2 = await billingCustomerFor(ctx.db, r2.id);
    await deliver(ctx, evt('customer.subscription.created', subscription('sub_testG2', 'trialing', { meta: { ...meta, aip_customer: c2.id }, trialEnd: now() + 7 * DAY })));
    expect((await subRow(ctx, 'sub_testG2')).status).toBe('trialing');
    expect(await hasEntitlement(ctx.db, r2.id, 'advanced_analytics')).toBe(true);
    expect(await hasEntitlement(ctx.db, r2.id, 'ask_aipolicy')).toBe(false);   // Ask needs collected money
    // The public catalogue shows the trial only while the global switch is on.
    expect((await (await ctx.callAnon('GET', '/v1/commerce/products')).json() as any).products.find((p: any) => p.key === 'individual_monthly').trial_days).toBe(7);
    await owner('PUT', '/commerce/settings', { trials_enabled: false, reason: 'back off (test)' });
    expect((await (await ctx.callAnon('GET', '/v1/commerce/products')).json() as any).products.find((p: any) => p.key === 'individual_monthly').trial_days).toBe(0);
  });

  it('the Ask aipolicy allocation follows real collected revenue and paying accounts: min(revenue-backed, paying × US$3)', async () => {
    const period = periodOf();
    const b = await readBudget(ctx.db, true);
    const a = await askAllocation(ctx.db, period, b);
    const revenue = await collectedRevenue(ctx.db, period);
    const paying = await entitledAccounts(ctx.db, 'ask_aipolicy');
    expect(a.revenue).toBeCloseTo(revenue, 2);
    expect(a.payingAccounts).toBe(paying);
    expect(paying).toBeGreaterThan(0);
    const backed = Math.max(0, (revenue - revenue * b.ask.reservePct / 100) * b.ask.revenueSharePct / 100);
    expect(a.allocationUsd).toBeCloseTo(Math.min(backed, paying * b.ask.perUserUsd), 6);
    // A failed payment adds nothing; a new paid one raises revenue and the paying count.
    const r = await reader(ctx, undefined, false);
    const cust = await billingCustomerFor(ctx.db, r.id);
    const meta = { aip_customer: cust.id, aip_product: 'individual_monthly' };
    await deliver(ctx, evt('invoice.payment_failed', invoice('in_testH0', 'sub_testH1', 1250, { meta })));
    expect(await collectedRevenue(ctx.db, period)).toBeCloseTo(revenue, 2);
    expect(await entitledAccounts(ctx.db, 'ask_aipolicy')).toBe(paying);
    await deliver(ctx, evt('invoice.paid', invoice('in_testH1', 'sub_testH1', 1250)));
    const a2 = await askAllocation(ctx.db, period, b);
    expect(a2.revenue).toBeCloseTo(revenue + 12.5, 2);
    expect(a2.payingAccounts).toBe(paying + 1);
  });

  it('billing records survive the erasure of a reader account (pseudonymous, no person)', async () => {
    const r = await reader(ctx, undefined, false);
    const cust = await billingCustomerFor(ctx.db, r.id);
    await deliver(ctx, evt('invoice.paid', invoice('in_testI1', 'sub_testI1', 1250, { meta: { aip_customer: cust.id, aip_product: 'individual_monthly' } })));
    expect((await ctx.callAnon('DELETE', '/v1/account/me', undefined, r.auth)).status).toBe(200);
    const s = await subRow(ctx, 'sub_testI1');
    expect(s.account_id).toBeNull();
    expect(s.customer_id).toBe(cust.id);
    expect((await ctx.db.query(`SELECT account_id, status FROM subscription_payments WHERE provider_ref = 'in_testI1'`)).rows[0]).toEqual({ account_id: null, status: 'paid' });
    // The running Stripe subscription was set to cancel at the end of the paid period (follow-up: account deletion).
    expect(fake.calls.at(-1)).toEqual({ kind: 'cancel', args: { ref: 'sub_testI1', cancel: true } });
    expect(s.cancel_at_period_end).toBe(true);
    expect(await events(ctx, s.id)).toContain('cancel_scheduled');
  });

  it('account deletion never fails because Stripe is down: the cancellation is pending, listed for the admin and retried daily', async () => {
    const r = await reader(ctx, undefined, false);
    const cust = await billingCustomerFor(ctx.db, r.id);
    await deliver(ctx, evt('invoice.paid', invoice('in_testJ1', 'sub_testJ1', 1250, { meta: { aip_customer: cust.id, aip_product: 'individual_monthly' } })));
    const real = fake.p.setCancelAtPeriodEnd;
    fake.p.setCancelAtPeriodEnd = async () => { throw new Error('stripe down'); };
    try { expect((await ctx.callAnon('DELETE', '/v1/account/me', undefined, r.auth)).status).toBe(200); }
    finally { fake.p.setCancelAtPeriodEnd = real; }
    expect((await ctx.db.query('SELECT 1 FROM reader_users WHERE id = $1', [r.id])).rows).toEqual([]);
    const s = await subRow(ctx, 'sub_testJ1');
    expect(s.cancel_at_period_end).toBe(false);
    expect(await events(ctx, s.id)).toContain('cancel_on_deletion_pending');
    const rec = await (await fin('GET', '/commerce/reconciliation')).json() as any;
    expect(rec.deleted_accounts_still_billed.map((x: any) => x.id)).toContain(Number(s.id));
    // The daily job retries it; once Stripe answers, it is no longer pending.
    const out = await retryDeletionCancellations(ctx.db, { stripeSecretKey: KEY, provider: fake.p });
    expect(out.cancelled).toBeGreaterThanOrEqual(1);
    expect((await subRow(ctx, 'sub_testJ1')).cancel_at_period_end).toBe(true);
    const rec2 = await (await fin('GET', '/commerce/reconciliation')).json() as any;
    expect(rec2.deleted_accounts_still_billed.map((x: any) => x.id)).not.toContain(Number(s.id));
    // Without payments set up the retry does nothing (and calls nobody).
    expect(await retryDeletionCancellations(ctx.db, {})).toMatchObject({ retried: 0 });
  });
});
