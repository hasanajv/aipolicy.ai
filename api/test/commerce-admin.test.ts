// aipolicy 2.0 Phase 6 — institutional licences and their terms, manual invoices, CRM and the Advisory firewall, API keys
// of paying customers and the premium gate, revenue analytics, and role access (docs/COMMERCE.md). No network calls.
import { describe, it, expect, beforeAll } from 'vitest';
import { setup, staffCaller, entitle } from './helpers.js';
import { KEY, WHSEC, fakeProvider, evt, deliver, invoice, reader, type Ctx } from './commerce-helpers.js';
import { hasEntitlement, collectedRevenue } from '../src/account/entitlements.js';
import { hashApiKey } from '../src/modules/api/keys.js';
import { billingCustomerFor } from '../src/commerce/stripe.js';
import { periodOf } from '../src/ai/budget.js';

type Caller = Awaited<ReturnType<typeof staffCaller>>;
const j = async (r: Response | Promise<Response>) => { const res = await r; return { status: res.status, body: await res.json() as any }; };
const today = () => new Date().toISOString().slice(0, 10);
const plusDays = (d: number) => new Date(Date.now() + d * 86400_000).toISOString().slice(0, 10);
const TERMS = { use: 'institutional', redistribution: 'internal', geography: 'worldwide', update_frequency: 'monthly', datasets: [{ dataset: 'incident-map', scope: 'published_records' }, { dataset: 'bias-registry', scope: 'aggregates_only' }] };

describe('commerce admin: licences, invoices, CRM, API keys, revenue, roles', () => {
  let ctx: Ctx; let owner: Caller; let fin: Caller;
  beforeAll(async () => {
    ctx = await setup({}, { commerce: { stripeSecretKey: KEY, stripeWebhookSecret: WHSEC, provider: fakeProvider().p } });
    owner = await staffCaller(ctx, 'super_admin', 'Test owner');
    fin = await staffCaller(ctx, 'finance_admin', 'Test finance');
  });

  it('role access: Finance and Super Administrators only; editors, administrators, analysts, advisors and reviewers are refused', async () => {
    for (const path of ['/commerce/overview', '/commerce/revenue', '/commerce/organisations', '/commerce/deals', '/commerce/subscriptions', '/commerce/licences', '/commerce/invoices', '/commerce/api-keys']) {
      expect((await owner('GET', path)).status, path).toBe(200);
      expect((await fin('GET', path)).status, path).toBe(200);
    }
    for (const role of ['editor', 'admin', 'analyst', 'advisor', 'reviewer', 'researcher'] as const) {
      const call = await staffCaller(ctx, role);
      expect((await call('GET', '/commerce/revenue')).status, role).toBe(403);
      expect((await call('GET', '/commerce/deals')).status, role).toBe(403);
      expect((await call('POST', '/commerce/organisations', { name: 'X Org', segment: 'company' })).status, role).toBe(403);
    }
    expect((await ctx.app.request('/admin/api/commerce/revenue', { headers: { 'x-admin-request': '1' } })).status).toBe(401);
  });

  it('licence terms honour the dataset licences: the Bias Registry only as aggregates; undecided licences refused', async () => {
    const org = await j(fin('POST', '/commerce/organisations', { name: 'Example University', segment: 'academic', country: 'CH', domain: 'uni.example' }));
    expect(org.status).toBe(201);
    const base = { organisation_id: org.body.id, product_key: 'institutional', seats: 2, starts_on: today(), ends_on: plusDays(365), domain: 'uni.example', auto_join: true, contract_value_usd: 1200 };
    const bad = await j(fin('POST', '/commerce/licences', { ...base, terms: { ...TERMS, datasets: [{ dataset: 'bias-registry', scope: 'published_records' }] } }));
    expect(bad.status).toBe(400);
    expect(bad.body.error).toBe('aggregates_only');
    expect((await j(fin('POST', '/commerce/licences', { ...base, terms: { ...TERMS, datasets: [{ dataset: 'no-such-db', scope: 'published_records' }] } }))).body.error).toBe('unknown_dataset');
    const ok = await j(fin('POST', '/commerce/licences', { ...base, terms: TERMS }));
    expect(ok.status).toBe(201);
    expect(ok.body.reference).toMatch(/^LIC-\d{4}-\d{4}$/);
    expect(ok.body.terms.attribution_required).toBe(true);
    expect(ok.body.terms.base_licences['incident-map']).toBe('CC-BY-4.0');
    // The database refuses individual Registry reports under any licence, whatever the code does.
    await expect(ctx.db.query(`UPDATE commerce_licences SET terms = '{"datasets":[{"dataset":"bias-registry","scope":"published_records"}]}'::jsonb WHERE id = $1`, [ok.body.id])).rejects.toThrow();
  });

  it('institutional licence: seats, payment by invoice (contracted → invoiced → collected), access before payment never for Ask', async () => {
    const org = await j(fin('POST', '/commerce/organisations', { name: 'Example Ministry', segment: 'government', domain: 'gov.example' }));
    const lic = await j(fin('POST', '/commerce/licences', { organisation_id: org.body.id, product_key: 'institutional', seats: 1, starts_on: today(), ends_on: plusDays(364), domain: 'gov.example', auto_join: true, contract_value_usd: 2400, terms: TERMS }));
    const L = lic.body.id;
    const a = await reader(ctx, 'analyst@gov.example');
    const b = await reader(ctx, 'other@gov.example');
    const stranger = await reader(ctx, 'someone@elsewhere.example');
    // A seat by e-mail (admin) on a draft licence: no access yet.
    expect((await j(fin('POST', `/commerce/licences/${L}/seats`, { email: 'analyst@gov.example' }))).status).toBe(201);
    expect((await j(fin('POST', `/commerce/licences/${L}/seats`, { email: 'nobody@gov.example' }))).body.error).toBe('no_reader_account');
    expect(await hasEntitlement(ctx.db, a.id, 'advanced_analytics')).toBe(false);
    expect((await j(fin('POST', `/commerce/licences/${L}/status`, { action: 'activate', reason: 'contract signed (test)' }))).status).toBe(200);
    // Active but unpaid: still no access.
    expect(await hasEntitlement(ctx.db, a.id, 'advanced_analytics')).toBe(false);
    // Access before payment is the owner's decision, and never covers Ask aipolicy.
    expect((await fin('POST', `/commerce/licences/${L}/access-before-payment`, { allow: true, reason: 'try' })).status).toBe(403);
    expect((await owner('POST', `/commerce/licences/${L}/access-before-payment`, { allow: true, reason: 'owner decision (test)' })).status).toBe(200);
    expect(await hasEntitlement(ctx.db, a.id, 'advanced_analytics')).toBe(true);
    expect(await hasEntitlement(ctx.db, a.id, 'ask_aipolicy')).toBe(false);
    // Seats are limited; the domain claim needs the right domain and is answered alike otherwise.
    expect((await j(ctx.callAnon('POST', '/v1/commerce/licences/claim', { licence: lic.body.reference }, stranger.auth))).status).toBe(403);
    const full = await j(ctx.callAnon('POST', '/v1/commerce/licences/claim', { licence: lic.body.reference }, b.auth));
    expect(full.status).toBe(409);
    expect(full.body.error).toBe('seats_full');
    // Invoice: draft → issued (invoiced) → paid (collected).
    const period = periodOf();
    const before = await collectedRevenue(ctx.db, period);
    const inv = await j(fin('POST', '/commerce/invoices', { organisation_id: org.body.id, licence_id: L, description: 'Institutional licence, year 1', amount_usd: 2400 }));
    expect(inv.status).toBe(201);
    expect(inv.body.number).toBeNull();
    const issued = await j(fin('POST', `/commerce/invoices/${inv.body.id}/issue`, { due_on: plusDays(30) }));
    expect(issued.body.number).toMatch(/^AIP-\d{4}-\d{4}$/);
    expect(await collectedRevenue(ctx.db, period)).toBeCloseTo(before, 2);        // invoiced is not collected
    expect(await hasEntitlement(ctx.db, a.id, 'ask_aipolicy')).toBe(false);
    // An issued invoice keeps its amount (API and database); invoices are never deleted.
    expect((await fin('PUT', `/commerce/invoices/${inv.body.id}`, { amount_usd: 1 })).status).toBe(409);
    await expect(ctx.db.query('UPDATE commerce_invoices SET amount_usd = 1 WHERE id = $1', [inv.body.id])).rejects.toThrow();
    await expect(ctx.db.query('DELETE FROM commerce_invoices WHERE id = $1', [inv.body.id])).rejects.toThrow();
    expect((await fin('POST', `/commerce/invoices/${inv.body.id}/paid`, { paid_on: plusDays(2), amount_usd: 2400 })).status).toBe(400);   // not in the future
    expect((await fin('POST', `/commerce/invoices/${inv.body.id}/paid`, { paid_on: today(), amount_usd: 2400, reference: 'bank transfer 123' })).status).toBe(200);
    expect(await collectedRevenue(ctx.db, period)).toBeCloseTo(before + 2400, 2);
    expect(await hasEntitlement(ctx.db, a.id, 'ask_aipolicy')).toBe(true);        // paid: Ask too
    // Revenue keeps the four kinds apart.
    const rev = (await j(fin('GET', `/commerce/revenue?period=${period}`))).body;
    expect(rev.actual.invoices_paid_usd).toBeGreaterThanOrEqual(2400);
    expect(rev.invoiced.institutional_invoices_usd).toBeGreaterThanOrEqual(2400);
    expect(rev.contracted.active_contracts_usd).toBeGreaterThanOrEqual(2400);
    expect(rev.contracted.not_yet_invoiced_usd).toBe(0);
    expect(rev.projected.mrr_licences_usd).toBeCloseTo(200, 0);
    expect(rev.projected.note).toMatch(/Never spent against/);
    expect(rev.costs).toHaveProperty('ask_allocation_usd');
    // A partial refund recorded by hand reduces collected revenue this month; more than was paid is refused.
    expect((await fin('POST', `/commerce/invoices/${inv.body.id}/refund`, { amount_usd: 400, reason: 'seat reduction (test)' })).status).toBe(200);
    expect(await collectedRevenue(ctx.db, period)).toBeCloseTo(before + 2000, 2);
    expect((await fin('POST', `/commerce/invoices/${inv.body.id}/refund`, { amount_usd: 2100, reason: 'too much (test)' })).status).toBe(409);
    // Suspension and expiry of the licence remove access.
    expect((await fin('POST', `/commerce/licences/${L}/status`, { action: 'suspend', reason: 'test' })).status).toBe(200);
    expect(await hasEntitlement(ctx.db, a.id, 'advanced_analytics')).toBe(false);
    expect((await fin('POST', `/commerce/licences/${L}/status`, { action: 'reactivate', reason: 'test' })).status).toBe(200);
    expect(await hasEntitlement(ctx.db, a.id, 'advanced_analytics')).toBe(true);
    await ctx.db.query(`UPDATE commerce_licences SET starts_on = current_date - 400, ends_on = current_date - 1 WHERE id = $1`, [L]);
    expect(await hasEntitlement(ctx.db, a.id, 'advanced_analytics')).toBe(false);
    expect((await j(owner('POST', '/commerce/sweep'))).body.licences).toBeGreaterThanOrEqual(1);
    expect((await j(fin('GET', `/commerce/licences/${L}`))).body.status).toBe('expired');
  });

  it('CRM and the Advisory firewall: no Registry or firewall data; an advisory deal is won only after a cleared independence review', async () => {
    const org = await j(fin('POST', '/commerce/organisations', { name: 'Example Vendor AG', segment: 'company', domain: 'vendor.example' }));
    const O = org.body.id;
    // The firewall register names this organisation; Advisory's engagement is on hold.
    await ctx.db.query(`INSERT INTO firewall_entries (organisation, reason, note, report_ref, opened_by) VALUES ('Example Vendor AG', 'registry_investigation', 'Confidential case note', 'AIP-SECRET1', 'analyst')`);
    const eng = (await ctx.db.query<{ id: string }>(`INSERT INTO engagements (client_org, service, created_by, independence, stage) VALUES ('Example Vendor AG', 'Bias audit', 'test', 'held', 'conflict_check') RETURNING id`)).rows[0]!.id;
    expect((await fin('POST', `/commerce/organisations/${O}/contacts`, { name: 'Contact Person', role: 'Procurement', email: 'Contact@Vendor.example' })).status).toBe(201);
    expect((await fin('POST', `/commerce/organisations/${O}/notes`, { body: 'Asked about training.', kind: 'call' })).status).toBe(201);
    const deal = await j(fin('POST', '/commerce/deals', { organisation_id: O, title: 'Bias audit', service: 'advisory', value_usd: 9000, probability_pct: 40, engagement_id: eng }));
    expect(deal.status).toBe(201);
    expect(deal.body.engagement).toEqual({ id: eng, stage: 'conflict_check', independence: 'not_cleared' });
    const won = await j(fin('POST', `/commerce/deals/${deal.body.id}/stage`, { stage: 'won' }));
    expect(won.status).toBe(409);
    expect(won.body.error).toBe('independence_not_cleared');
    // Nothing from the firewall register or the reason of the hold reaches the CRM.
    const view = JSON.stringify((await j(fin('GET', `/commerce/organisations/${O}`))).body) + JSON.stringify((await j(fin('GET', '/commerce/deals'))).body);
    expect(view).not.toMatch(/registry_investigation|Confidential case note|AIP-SECRET1|"held"/i);
    // An engagement link only for advisory deals.
    expect((await fin('POST', '/commerce/deals', { organisation_id: O, title: 'Training', service: 'training', engagement_id: eng })).status).toBe(400);
    // Once Advisory clears the review, the deal can be won (contracted).
    await ctx.db.query(`UPDATE engagements SET independence = 'clear' WHERE id = $1`, [eng]);
    expect((await fin('POST', `/commerce/deals/${deal.body.id}/stage`, { stage: 'won' })).status).toBe(200);
    expect((await fin('POST', `/commerce/deals/${deal.body.id}/stage`, { stage: 'lost', reason: 'x' })).status).toBe(409);   // closed
    // Notes and stage history are append-only; a contact can be erased (personal data), the row stays.
    await expect(ctx.db.query('DELETE FROM commerce_notes WHERE organisation_id = $1', [O])).rejects.toThrow();
    await expect(ctx.db.query('DELETE FROM commerce_deal_events')).rejects.toThrow();
    const contact = (await ctx.db.query<{ id: string; email: string }>('SELECT id, email FROM commerce_contacts WHERE organisation_id = $1', [O])).rows[0]!;
    expect(contact.email).toBe('contact@vendor.example');
    expect((await fin('POST', `/commerce/contacts/${contact.id}/erase`, { reason: 'erasure request (test)' })).status).toBe(200);
    expect((await ctx.db.query('SELECT name, email, erased_at IS NOT NULL AS erased FROM commerce_contacts WHERE id = $1', [contact.id])).rows[0]).toEqual({ name: null, email: null, erased: true });
    // Advisors cannot open the CRM at all.
    const advisor = await staffCaller(ctx, 'advisor');
    expect((await advisor('GET', `/commerce/organisations/${O}`)).status).toBe(403);
  });

  it('API keys: hashed at rest, shown once, scoped; premium endpoints need an entitled key; revocation; free endpoints unchanged', async () => {
    const r = await reader(ctx);
    // Without API access: no self-service key.
    expect((await j(ctx.callAnon('POST', '/v1/commerce/api-keys', { name: 'My key' }, r.auth))).status).toBe(403);
    const sub = await entitle(ctx.db, r.id, { features: ['api_access'], plan: 'api_access_monthly', amountUsd: 5 });
    const made = await j(ctx.callAnon('POST', '/v1/commerce/api-keys', { name: 'My key' }, r.auth));
    expect(made.status).toBe(201);
    expect(made.body.shown_once).toBe(true);
    expect(made.body.scopes).toEqual(['premium']);
    const key: string = made.body.key;
    const stored = (await ctx.db.query<any>('SELECT * FROM api_keys WHERE prefix = $1', [made.body.prefix])).rows[0];
    expect(stored.key_hash).toBe(hashApiKey(key));
    expect(JSON.stringify(stored)).not.toContain(key);
    expect(JSON.stringify((await j(ctx.callAnon('GET', '/v1/commerce/api-keys', undefined, r.auth))).body)).not.toContain(key);
    // The premium endpoint: no key → 401; entitled key → 200.
    expect((await ctx.callAnon('GET', '/v1/commerce/api/plan')).status).toBe(401);
    const plan = await j(ctx.callAnon('GET', '/v1/commerce/api/plan', undefined, { 'x-api-key': key }));
    expect(plan.status).toBe(200);
    expect(plan.body).toMatchObject({ scopes: ['premium'], api_access: true, owner: 'account' });
    // Free endpoints are unchanged, with or without a key.
    expect((await ctx.callAnon('GET', '/v1/datasets')).status).toBe(200);
    expect((await ctx.callAnon('GET', '/v1/datasets', undefined, { 'x-api-key': key })).status).toBe(200);
    // The plan lapses (refund): the key stays, the premium endpoint closes at once.
    await ctx.db.query(`UPDATE account_subscriptions SET status = 'refunded' WHERE id = $1`, [sub]);
    expect((await j(ctx.callAnon('GET', '/v1/commerce/api/plan', undefined, { 'x-api-key': key }))).status).toBe(402);
    await ctx.db.query(`UPDATE account_subscriptions SET status = 'active' WHERE id = $1`, [sub]);
    // A free key without the premium scope never opens a premium endpoint.
    const adminKey = await j(owner('POST', '/commerce/api-keys', { name: 'Org key', account_email: 'nobody-here@example.org' }));
    expect(adminKey.status).toBe(404);
    // The owner gates an existing path: without an entitled key it is refused; the default list is empty.
    expect((await j(fin('GET', '/commerce/settings'))).body.premium_endpoints).toEqual([]);
    expect((await fin('PUT', '/commerce/settings', { premium_endpoints: ['/v1/analysis'], reason: 'try' })).status).toBe(403);
    expect((await owner('PUT', '/commerce/settings', { premium_endpoints: ['/v1/account'], reason: 'invalid' })).status).toBe(400);
    expect((await owner('PUT', '/commerce/settings', { premium_endpoints: ['/v1/analysis'], reason: 'owner decision (test)' })).status).toBe(200);
    expect((await ctx.callAnon('GET', '/v1/analysis/meta')).status).toBe(401);
    expect((await ctx.callAnon('GET', '/v1/analysis/meta', undefined, { 'x-api-key': key })).status).toBe(200);
    expect((await ctx.callAnon('GET', '/v1/datasets')).status).toBe(200);
    await owner('PUT', '/commerce/settings', { premium_endpoints: [], reason: 'back to none (test)' });
    expect((await ctx.callAnon('GET', '/v1/analysis/meta')).status).toBe(200);
    // Revocation: the key no longer works anywhere; another reader cannot revoke it.
    const other = await reader(ctx);
    expect((await ctx.callAnon('POST', `/v1/commerce/api-keys/${made.body.id}/revoke`, {}, other.auth)).status).toBe(404);
    expect((await ctx.callAnon('POST', `/v1/commerce/api-keys/${made.body.id}/revoke`, {}, r.auth)).status).toBe(200);
    expect((await j(ctx.callAnon('GET', '/v1/commerce/api/plan', undefined, { 'x-api-key': key }))).body.error).toBe('invalid_api_key');
    await expect(ctx.db.query('DELETE FROM api_keys WHERE id = $1', [made.body.id])).rejects.toThrow();
    // An organisation key issued by Finance: works while the organisation's licence with api_access is paid.
    const org = await j(fin('POST', '/commerce/organisations', { name: 'Example Data Co', segment: 'company' }));
    const ok = await j(fin('POST', '/commerce/api-keys', { name: 'Data Co key', organisation_id: org.body.id, requests_per_minute: 120 }));
    expect(ok.status).toBe(201);
    expect((await ctx.callAnon('GET', '/v1/commerce/api/plan', undefined, { 'x-api-key': ok.body.key })).status).toBe(402);
    const lic = await j(fin('POST', '/commerce/licences', { organisation_id: org.body.id, product_key: 'api_access_monthly', seats: 1, starts_on: today(), ends_on: plusDays(30), terms: { ...TERMS, datasets: [] } }));
    await fin('POST', `/commerce/licences/${lic.body.id}/status`, { action: 'activate', reason: 'test' });
    const inv = await j(fin('POST', '/commerce/invoices', { organisation_id: org.body.id, licence_id: lic.body.id, description: 'API access', amount_usd: 50 }));
    await fin('POST', `/commerce/invoices/${inv.body.id}/issue`, { due_on: plusDays(10) });
    await fin('POST', `/commerce/invoices/${inv.body.id}/paid`, { paid_on: today(), amount_usd: 50 });
    expect((await ctx.callAnon('GET', '/v1/commerce/api/plan', undefined, { 'x-api-key': ok.body.key })).status).toBe(200);
    expect((await j(fin('POST', `/commerce/api-keys/${ok.body.id}/revoke`, { reason: 'contract ended (test)' }))).body.status).toBe('revoked');
  });

  it('revenue separates actual, invoiced, contracted and projected; failed payments and refunds are counted, never collected', async () => {
    const r = await reader(ctx);
    const cust = await billingCustomerFor(ctx.db, r.id);
    const id = (await ctx.db.query<{ id: string }>(`SELECT id FROM commerce_products WHERE key = 'individual_annual'`)).rows[0]!.id;
    await owner('PUT', `/commerce/products/${id}`, { stripe_price_id: 'price_testAnnual01' });
    await owner('POST', `/commerce/products/${id}/price`, { price_usd: 120, reason: 'test price' });
    const meta = { aip_customer: cust.id, aip_product: 'individual_annual' };
    const period = periodOf();
    const before = (await j(fin('GET', `/commerce/revenue?period=${period}`))).body;
    await deliver(ctx, evt('invoice.payment_failed', invoice('in_rev1', 'sub_rev1', 12000, { meta })));
    let rev = (await j(fin('GET', `/commerce/revenue?period=${period}`))).body;
    expect(rev.actual.total_usd).toBeCloseTo(before.actual.total_usd, 2);
    expect(rev.subscriptions.failed_payments).toBe(before.subscriptions.failed_payments + 1);
    expect(rev.invoiced.stripe_charges_usd).toBeCloseTo(before.invoiced.stripe_charges_usd + 120, 2);
    await deliver(ctx, evt('invoice.paid', invoice('in_rev1', 'sub_rev1', 12000, { to: Math.floor(Date.now() / 1000) + 364 * 86400 })));
    rev = (await j(fin('GET', `/commerce/revenue?period=${period}`))).body;
    expect(rev.actual.subscriptions_usd).toBeCloseTo(before.actual.subscriptions_usd + 120, 2);
    expect(rev.projected.mrr_subscriptions_usd).toBeCloseTo(before.projected.mrr_subscriptions_usd + 10, 2);   // annual ÷ 12
    expect(rev.projected.arr_usd).toBeCloseTo(rev.projected.mrr_usd * 12, 2);
    expect(rev.by_product.find((p: any) => p.key === 'individual_annual').usd).toBeCloseTo(120, 2);
    // The admin's own reconciliation lists nothing wrong for this payment (same as the catalogue price).
    const rec = (await j(fin('GET', '/commerce/reconciliation'))).body;
    expect(rec.price_mismatch.find((x: any) => x.key === 'individual_annual')).toBeUndefined();
    // Freezing a month is append-only.
    expect((await fin('POST', '/commerce/revenue/snapshot', { period, note: 'test' })).status).toBe(201);
    await expect(ctx.db.query('DELETE FROM commerce_revenue_snapshots')).rejects.toThrow();
    expect((await fin('GET', '/commerce/revenue?period=2026-13')).status).toBe(400);
  });
});
