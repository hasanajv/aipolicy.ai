// Commerce in the admin panel (aipolicy 2.0 Phase 6; docs/COMMERCE.md), mounted at /admin/api/commerce. The route table
// guards it with the `commerce` area: reading = commerce:view, every change = commerce:edit — Finance Administrators and
// the Super Administrator only (no editor, analyst, researcher, advisor or reviewer). The OWNER'S DECISIONS need
// commerce:publish (Super Administrator): setting a price, publishing or retiring a product, authorising a trial, the
// settings (trials on/off, grace period, premium API endpoints) and access to a licence before its invoice is paid.
// Every change needs a reason where it matters, is written to the activity log, and to the record's own append-only
// history. Nothing is deleted.
//
//   GET  /overview                         payments set-up (never a key), counts, settings
//   GET  /settings  PUT /settings          owner: trials, grace period, premium API endpoints
//   GET  /products  POST /products  GET|PUT /products/:id
//   POST /products/:id/price|publish|retire|trial       owner
//   GET  /subscriptions  GET /subscriptions/:id  POST /subscriptions/:id/action   suspend, reactivate, cancel, expire, change_product
//   GET  /reconciliation  POST /sweep  GET /webhook-events
//   GET|POST /organisations  GET|PUT /organisations/:id  POST /organisations/:id/archive|contacts|notes  POST /contacts/:id/erase
//   GET|POST /deals  PUT /deals/:id  POST /deals/:id/stage
//   GET|POST /licences  GET|PUT /licences/:id  POST /licences/:id/status|seats|access-before-payment  POST /licences/:id/seats/:seat/release
//   GET|POST /invoices  PUT /invoices/:id  POST /invoices/:id/issue|paid|void|write-off|refund
//   GET|POST /api-keys  POST /api-keys/:id/revoke
//   GET /revenue  GET /revenue/snapshots  POST /revenue/snapshot
//
// Advisory firewall (CLAUDE.md rule 8): nothing here reads Bias Registry cases, unpublished research or the firewall
// register. An advisory deal shows its engagement's stage and whether the independence review is cleared — nothing else
// — and cannot be won before it is cleared.
import { Hono, type Context } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { can } from './permissions.js';
import { hmac } from '../crypto.js';
import { FEATURES } from '../account/entitlements.js';
import { listProducts, productBy, readSettings, checkProduct, notPurchasable, validPremiumPrefix, KINDS, AUDIENCES, BILLINGS } from '../commerce/catalogue.js';
import { commerceConfigFromEnv, paymentsStatus, HANDLED_EVENTS } from '../commerce/stripe.js';
import { transition, changeProduct, sweep, LifecycleError, type LifecycleEvent } from '../commerce/lifecycle.js';
import { checkTerms, nextLicenceRef, assignSeat, seatsUsed, LICENCE_ACTIONS, THIRD_PARTY_NOTE } from '../commerce/licences.js';
import { revenueReport } from '../commerce/revenue.js';
import { PENDING_SQL } from '../commerce/deletion.js';
import { clearPremiumCache } from '../commerce/api-access.js';
import { newApiKey, keyStatus } from '../modules/api/keys.js';

const UUID = /^[0-9a-f-]{36}$/i;
const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
const day = (v: unknown) => (v ? (v instanceof Date ? v.toISOString() : String(v)).slice(0, 10) : null);
const num = (v: unknown) => (v == null ? null : Number(v));
const reason = z.string().trim().min(3).max(500);
const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const PERIOD = /^\d{4}-(0[1-9]|1[0-2])$/;
const DOMAIN = z.string().trim().toLowerCase().regex(/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/).max(200);
const SEGMENTS = ['individual', 'professional', 'academic', 'institutional', 'enterprise', 'government', 'international_org', 'civil_society', 'company'] as const;
const SERVICES = ['institutional_subscription', 'enterprise', 'data_licence', 'api_access', 'training', 'research_service', 'advisory', 'sponsorship', 'report'] as const;
const STAGES = ['lead', 'qualified', 'proposal', 'negotiation', 'won', 'lost'] as const;

const productFields = {
  name: z.string().trim().min(2).max(120), kind: z.enum(KINDS), audience: z.enum(AUDIENCES).nullable(), billing: z.enum(BILLINGS),
  entitlements: z.array(z.string()).max(FEATURES.length), allowances: z.record(z.string(), z.number()), description: z.string().trim().max(2000).nullable(),
  stripe_price_id: z.string().regex(/^price_[A-Za-z0-9]{6,80}$/).nullable(), sort: z.number().int().min(0).max(10000),
};
const productCreate = z.object({ key: z.string().regex(/^[a-z][a-z0-9_-]{1,40}$/), ...productFields, audience: productFields.audience.optional(), entitlements: productFields.entitlements.default([]),
  allowances: productFields.allowances.default({}), description: productFields.description.optional(), stripe_price_id: productFields.stripe_price_id.optional(), sort: productFields.sort.optional() }).strict();
const productEdit = z.object(Object.fromEntries(Object.entries(productFields).map(([k, v]) => [k, (v as z.ZodTypeAny).optional()]))).strict();

const orgFields = { name: z.string().trim().min(2).max(200), kind: z.enum(['organisation', 'individual']), segment: z.enum(SEGMENTS), country: z.string().regex(/^[A-Z]{2}$/).nullable(), domain: DOMAIN.nullable(), renewal_owner: z.string().trim().max(120).nullable() };
const orgCreate = z.object({ ...orgFields, kind: orgFields.kind.optional(), country: orgFields.country.optional(), domain: orgFields.domain.optional(), renewal_owner: orgFields.renewal_owner.optional() }).strict();
const orgEdit = z.object(Object.fromEntries(Object.entries(orgFields).map(([k, v]) => [k, (v as z.ZodTypeAny).optional()]))).strict();
const dealFields = { title: z.string().trim().min(2).max(200), service: z.enum(SERVICES), value_usd: z.number().min(0).max(1e9).nullable(), probability_pct: z.number().int().min(0).max(100).nullable(),
  expected_close: DATE.nullable(), engagement_id: z.string().regex(UUID).nullable(), owner_name: z.string().trim().max(120).nullable() };
const licenceFields = { seats: z.number().int().min(1).max(100000), domain: DOMAIN.nullable(), auto_join: z.boolean(), starts_on: DATE, ends_on: DATE, terms: z.unknown(),
  contract_value_usd: z.number().min(0).max(1e9).nullable(), signed_on: DATE.nullable() };

export function commerceAdmin(deps: Deps) {
  const { db, cfg } = deps;
  const ccfg = deps.commerce ?? commerceConfigFromEnv();
  const app = new Hono<AdminEnv>();
  const staff = (c: Context<AdminEnv>) => c.get('staff');
  const owner = (c: Context<AdminEnv>) => can(staff(c).accountRole, 'commerce:publish');
  const NOT_OWNER = { error: 'not_allowed', capability: 'commerce:publish', message: 'Prices, publishing, trials, the grace period and premium endpoints are the owner’s decisions (Super Administrator).' };
  const body = async <T extends z.ZodTypeAny>(c: Context<AdminEnv>, s: T): Promise<z.infer<T> | null> => { const r = s.safeParse(await readJson(c)); return r.success ? r.data : null; };
  const accountByEmail = async (email: string) => (await db.query<{ id: string }>('SELECT id FROM reader_users WHERE email_hash = $1 AND deleted_at IS NULL', [hmac(cfg.hashSecret, `email|${email.trim().toLowerCase()}`)])).rows[0]?.id ?? null;
  const pseudonym = (id: string | null) => (id ? `reader ${id.slice(0, 8)}` : 'erased account');

  // ------------------------------------------------------------------ overview and settings
  app.get('/overview', async (c) => {
    const st = paymentsStatus(ccfg);
    const counts = (await db.query<any>(`SELECT
        (SELECT count(*)::int FROM commerce_products WHERE status = 'published') AS published, (SELECT count(*)::int FROM commerce_products WHERE status = 'draft') AS drafts,
        (SELECT count(*)::int FROM commerce_products WHERE price_usd IS NULL AND status <> 'retired') AS without_price,
        (SELECT count(*)::int FROM account_subscriptions WHERE status IN ('active','trialing','past_due')) AS running,
        (SELECT count(*)::int FROM commerce_organisations WHERE archived_at IS NULL) AS customers, (SELECT count(*)::int FROM commerce_licences WHERE status = 'active') AS licences,
        (SELECT count(*)::int FROM commerce_invoices WHERE status = 'issued') AS open_invoices, (SELECT count(*)::int FROM commerce_webhook_events WHERE outcome IN ('deferred','failed')) AS webhook_attention`)).rows[0];
    return c.json({
      payments: st.ready ? { ready: true, mode: st.mode, webhook: st.webhook } : { ready: false, reason: st.reason, webhook: st.webhook },
      payments_help: st.ready ? (st.mode === 'test' ? 'Stripe TEST mode: no real money moves.' : 'Stripe LIVE mode (allowed by the owner with STRIPE_ALLOW_LIVE=1).')
        : st.reason === 'live_key_refused' ? 'A live Stripe key is set but refused: live payments need the owner’s STRIPE_ALLOW_LIVE=1.' : st.reason === 'invalid_key' ? 'STRIPE_SECRET_KEY is not a Stripe secret key.' : 'Payments are not set up: STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET are not in the server environment. Everything else works.',
      handled_events: HANDLED_EVENTS, counts, settings: await readSettings(db), can_decide: owner(c),
    });
  });
  app.get('/settings', async (c) => c.json({ ...(await readSettings(db)), can_decide: owner(c) }));
  app.put('/settings', async (c) => {
    if (!owner(c)) return c.json(NOT_OWNER, 403);
    const b = await body(c, z.object({ trials_enabled: z.boolean().optional(), grace_days: z.number().int().min(0).max(30).optional(), premium_endpoints: z.array(z.string()).max(50).optional(), reason }).strict());
    if (!b) return c.json({ error: 'invalid' }, 400);
    if (b.premium_endpoints && !b.premium_endpoints.every(validPremiumPrefix)) return c.json({ error: 'invalid_premium_endpoint', message: 'A premium endpoint is a /v1/ path prefix of the data API (not the account, commerce, health or form routes).' }, 400);
    const before = await readSettings(db);
    const after = { trials_enabled: b.trials_enabled ?? before.trials_enabled, grace_days: b.grace_days ?? before.grace_days, premium_endpoints: [...new Set(b.premium_endpoints ?? before.premium_endpoints)] };
    await db.query(`UPDATE commerce_settings SET trials_enabled = $1, grace_days = $2, premium_endpoints = $3::text[], updated_by = $4, updated_at = now() WHERE id = 1`, [after.trials_enabled, after.grace_days, after.premium_endpoints, staff(c).name]);
    const b4 = { trials_enabled: before.trials_enabled, grace_days: before.grace_days, premium_endpoints: before.premium_endpoints };
    await db.query(`INSERT INTO commerce_settings_history (before, after, actor, reason) VALUES ($1::jsonb, $2::jsonb, $3, $4)`, [JSON.stringify(b4), JSON.stringify(after), staff(c).name, b.reason]);
    await audit(deps, staff(c), 'changed commerce settings', 'commerce', { before: b4, after, reason: b.reason });
    clearPremiumCache();
    return c.json(await readSettings(db));
  });

  // ------------------------------------------------------------------ catalogue
  const productOut = async (id: string) => {
    const p = await productBy(db, 'id', id);
    if (!p) return null;
    const history = (await db.query<any>('SELECT action, before, after, actor, reason, at FROM commerce_product_events WHERE product_id = $1 ORDER BY at DESC, id DESC LIMIT 100', [id])).rows.map((r) => ({ ...r, at: iso(r.at) }));
    return { ...p, sellable: notPurchasable(p) === null, not_sellable_because: notPurchasable(p), history };
  };
  const productEvent = (id: string, action: string, before: unknown, after: unknown, who: string, why?: string | null) =>
    db.query(`INSERT INTO commerce_product_events (product_id, action, before, after, actor, reason) VALUES ($1,$2,$3::jsonb,$4::jsonb,$5,$6)`, [id, action, JSON.stringify(before ?? null), JSON.stringify(after ?? null), who, why ?? null]);
  app.get('/products', async (c) => c.json({ products: (await listProducts(db)).map((p) => ({ ...p, sellable: notPurchasable(p) === null, not_sellable_because: notPurchasable(p) })), features: FEATURES, can_decide: owner(c),
    note: 'Prices are the owner’s decision: a product without a price cannot be published or sold.' }));
  app.get('/products/:id', async (c) => { const p = await productOut(c.req.param('id')); return p ? c.json(p) : c.json({ error: 'not_found' }, 404); });
  app.post('/products', async (c) => {
    const b = await body(c, productCreate);
    if (!b) return c.json({ error: 'invalid' }, 400);
    const bad = checkProduct(b);
    if (bad) return c.json({ error: bad }, 400);
    if (await productBy(db, 'key', b.key)) return c.json({ error: 'duplicate_key' }, 409);
    const id = (await db.query<{ id: string }>(`INSERT INTO commerce_products (key, name, kind, audience, billing, entitlements, allowances, description, stripe_price_id, sort, created_by)
        VALUES ($1,$2,$3,$4,$5,$6::text[],$7::jsonb,$8,$9,$10,$11) RETURNING id`,
      [b.key, b.name, b.kind, b.audience ?? null, b.billing, b.entitlements, JSON.stringify(b.allowances), b.description ?? null, b.stripe_price_id ?? null, b.sort ?? 100, staff(c).name])).rows[0]!.id;
    await productEvent(id, 'created', null, { key: b.key, name: b.name }, staff(c).name, 'new draft product (no price)');
    await audit(deps, staff(c), 'created commerce product', b.key, { status: 'draft' });
    return c.json(await productOut(id), 201);
  });
  app.put('/products/:id', async (c) => {
    const b = await body(c, productEdit) as Record<string, any> | null;
    if (!b || !Object.keys(b).length) return c.json({ error: 'invalid' }, 400);
    const bad = checkProduct(b);
    if (bad) return c.json({ error: bad }, 400);
    const p = await productBy(db, 'id', c.req.param('id'));
    if (!p) return c.json({ error: 'not_found' }, 404);
    if (p.status === 'retired') return c.json({ error: 'retired', message: 'A retired product is not edited.' }, 409);
    // What a buyer gets cannot change silently on a published product: entitlements and billing change on a draft only.
    if (p.status === 'published' && (b.entitlements || b.billing || b.kind || b.stripe_price_id !== undefined) && !owner(c)) return c.json(NOT_OWNER, 403);
    const keys = Object.keys(b);
    const sets = keys.map((k, i) => `${k} = $${i + 2}${k === 'entitlements' ? '::text[]' : k === 'allowances' ? '::jsonb' : ''}`);
    await db.query(`UPDATE commerce_products SET ${sets.join(', ')}, updated_at = now() WHERE id = $1`, [p.id, ...keys.map((k) => (k === 'allowances' ? JSON.stringify(b[k]) : b[k]))]);
    await productEvent(p.id, 'edited', Object.fromEntries(keys.map((k) => [k, (p as any)[k]])), b, staff(c).name);
    await audit(deps, staff(c), 'edited commerce product', p.key, { fields: keys });
    return c.json(await productOut(p.id));
  });
  app.post('/products/:id/price', async (c) => {
    if (!owner(c)) return c.json(NOT_OWNER, 403);
    const b = await body(c, z.object({ price_usd: z.number().positive().max(1e7).multipleOf(0.01).nullable(), reason }).strict());
    if (!b) return c.json({ error: 'invalid' }, 400);
    const p = await productBy(db, 'id', c.req.param('id'));
    if (!p) return c.json({ error: 'not_found' }, 404);
    if (b.price_usd == null && p.status === 'published') return c.json({ error: 'published_needs_price', message: 'Retire the product before clearing its price.' }, 409);
    await db.query(`UPDATE commerce_products SET price_usd = $2, price_set_by = CASE WHEN $2::numeric IS NULL THEN NULL ELSE $3 END, price_set_at = CASE WHEN $2::numeric IS NULL THEN NULL ELSE now() END, updated_at = now() WHERE id = $1`, [p.id, b.price_usd, staff(c).name]);
    await productEvent(p.id, 'price_set', { price_usd: p.price_usd }, { price_usd: b.price_usd }, staff(c).name, b.reason);
    await audit(deps, staff(c), 'set commerce product price', p.key, { before: p.price_usd, after: b.price_usd, reason: b.reason });
    return c.json(await productOut(p.id));
  });
  app.post('/products/:id/publish', async (c) => {
    if (!owner(c)) return c.json(NOT_OWNER, 403);
    const b = await body(c, z.object({ reason }).strict());
    if (!b) return c.json({ error: 'invalid' }, 400);
    const p = await productBy(db, 'id', c.req.param('id'));
    if (!p) return c.json({ error: 'not_found' }, 404);
    if (p.status !== 'draft') return c.json({ error: 'not_draft' }, 409);
    if (p.price_usd == null) return c.json({ error: 'price_not_set', message: 'Set a price before publishing.' }, 409);
    await db.query(`UPDATE commerce_products SET status = 'published', published_by = $2, published_at = now(), updated_at = now() WHERE id = $1`, [p.id, staff(c).name]);
    await productEvent(p.id, 'published', { status: 'draft' }, { status: 'published', price_usd: p.price_usd }, staff(c).name, b.reason);
    await audit(deps, staff(c), 'published commerce product', p.key, { price_usd: p.price_usd, reason: b.reason });
    return c.json(await productOut(p.id));
  });
  app.post('/products/:id/retire', async (c) => {
    if (!owner(c)) return c.json(NOT_OWNER, 403);
    const b = await body(c, z.object({ reason }).strict());
    if (!b) return c.json({ error: 'invalid' }, 400);
    const p = await productBy(db, 'id', c.req.param('id'));
    if (!p) return c.json({ error: 'not_found' }, 404);
    if (p.status === 'retired') return c.json({ error: 'already_retired' }, 409);
    await db.query(`UPDATE commerce_products SET status = 'retired', retired_at = now(), updated_at = now() WHERE id = $1`, [p.id]);
    await productEvent(p.id, 'retired', { status: p.status }, { status: 'retired' }, staff(c).name, b.reason);
    await audit(deps, staff(c), 'retired commerce product', p.key, { reason: b.reason, note: 'existing subscriptions continue' });
    return c.json(await productOut(p.id));
  });
  app.post('/products/:id/trial', async (c) => {
    if (!owner(c)) return c.json(NOT_OWNER, 403);
    const b = await body(c, z.object({ days: z.number().int().min(0).max(90), reason }).strict());
    if (!b) return c.json({ error: 'invalid' }, 400);
    const p = await productBy(db, 'id', c.req.param('id'));
    if (!p) return c.json({ error: 'not_found' }, 404);
    if (b.days > 0 && !['month', 'year'].includes(p.billing)) return c.json({ error: 'trial_not_possible', message: 'Trials exist for monthly or annual plans only.' }, 409);
    await db.query(`UPDATE commerce_products SET trial_days = $2, trial_authorised_by = CASE WHEN $2 > 0 THEN $3 END, updated_at = now() WHERE id = $1`, [p.id, b.days, staff(c).name]);
    await productEvent(p.id, b.days > 0 ? 'trial_authorised' : 'trial_withdrawn', { trial_days: p.trial_days }, { trial_days: b.days }, staff(c).name, b.reason);
    await audit(deps, staff(c), b.days > 0 ? 'authorised commerce trial' : 'withdrew commerce trial', p.key, { days: b.days, reason: b.reason, note: 'trials also need the global switch (settings)' });
    return c.json(await productOut(p.id));
  });

  // ------------------------------------------------------------------ subscriptions
  const subOut = (s: any) => ({ id: Number(s.id), account: pseudonym(s.account_id), status: s.status, plan: s.plan, product: s.product_name ?? null, features: s.features, interval: s.billing_interval,
    period_start: iso(s.current_period_start), period_end: iso(s.current_period_end), cancel_at_period_end: s.cancel_at_period_end, trial_end: iso(s.trial_end), grace_until: iso(s.grace_until),
    provider: s.provider, provider_ref: s.provider_ref, created_at: iso(s.created_at), ended_at: iso(s.ended_at), paid_now: !!s.paid_now });
  const SUB_SQL = `SELECT s.*, p.name AS product_name, EXISTS (SELECT 1 FROM subscription_payments x WHERE x.subscription_id = s.id AND x.status = 'paid' AND x.refunded_at IS NULL AND x.period_start <= now() AND x.period_end > now()) AS paid_now
    FROM account_subscriptions s LEFT JOIN commerce_products p ON p.id = s.product_id`;
  app.get('/subscriptions', async (c) => {
    const status = c.req.query('status');
    const rows = (await db.query<any>(`${SUB_SQL} WHERE ($1::text IS NULL OR s.status = $1) ORDER BY s.updated_at DESC LIMIT 500`, [status && /^[a-z_]{3,20}$/.test(status) ? status : null])).rows;
    return c.json({ subscriptions: rows.map(subOut), privacy: 'Subscribers are shown by a pseudonym; no e-mail address, no card data (Stripe holds payment details).' });
  });
  app.get('/subscriptions/:id', async (c) => {
    const id = Number(c.req.param('id'));
    if (!Number.isInteger(id) || id <= 0) return c.json({ error: 'not_found' }, 404);
    const s = (await db.query<any>(`${SUB_SQL} WHERE s.id = $1`, [id])).rows[0];
    if (!s) return c.json({ error: 'not_found' }, 404);
    const events = (await db.query<any>('SELECT kind, from_status, to_status, source, actor, provider_event, detail, at FROM subscription_events WHERE subscription_id = $1 ORDER BY at, id', [id])).rows.map((e) => ({ ...e, at: iso(e.at) }));
    const payments = (await db.query<any>('SELECT id::int AS id, amount_usd, amount_refunded_usd, status, kind, period_start, period_end, paid_at, failed_at, refunded_at, provider_ref FROM subscription_payments WHERE subscription_id = $1 ORDER BY coalesce(paid_at, failed_at, created_at)', [id])).rows
      .map((p) => ({ ...p, amount_usd: num(p.amount_usd), amount_refunded_usd: num(p.amount_refunded_usd), period_start: iso(p.period_start), period_end: iso(p.period_end), paid_at: iso(p.paid_at), failed_at: iso(p.failed_at), refunded_at: iso(p.refunded_at) }));
    return c.json({ ...subOut(s), events, payments });
  });
  app.post('/subscriptions/:id/action', async (c) => {
    const id = Number(c.req.param('id'));
    const b = await body(c, z.object({ action: z.enum(['suspend', 'reactivate', 'cancel', 'expire', 'change_product']), product_key: z.string().optional(), reason }).strict());
    if (!b || !Number.isInteger(id) || id <= 0) return c.json({ error: 'invalid' }, 400);
    const who = { source: 'admin' as const, actor: staff(c).name, reason: b.reason };
    try {
      if (b.action === 'change_product') {
        const p = b.product_key ? await productBy(db, 'key', b.product_key) : null;
        if (!p || p.status === 'retired') return c.json({ error: 'invalid_product' }, 400);
        await changeProduct(db, id, p.id, who);
      } else await transition(db, id, b.action as LifecycleEvent, who);
    } catch (e) {
      if (e instanceof LifecycleError) return c.json({ error: e.code, message: e.message }, e.code === 'not_found' ? 404 : 409);
      throw e;
    }
    await audit(deps, staff(c), `subscription ${b.action}`, String(id), { reason: b.reason, ...(b.product_key ? { product: b.product_key } : {}),
      note: b.action === 'cancel' ? 'Stripe-managed subscriptions must also be cancelled in Stripe (the webhook then confirms it).' : undefined });
    return c.json((await db.query<any>(`${SUB_SQL} WHERE s.id = $1`, [id])).rows.map(subOut)[0]);
  });
  app.post('/sweep', async (c) => { const r = await sweep(db); await audit(deps, staff(c), 'ran the commerce expiry sweep', 'commerce', r); return c.json(r); });
  app.get('/webhook-events', async (c) => c.json({ events: (await db.query<any>('SELECT id, type, object_id, livemode, outcome, note, attempts, received_at, processed_at FROM commerce_webhook_events ORDER BY received_at DESC LIMIT 200')).rows
    .map((e) => ({ ...e, received_at: iso(e.received_at), processed_at: iso(e.processed_at) })), note: 'Only the event id, type, object id and outcome are kept; never the content.' }));
  app.get('/reconciliation', async (c) => {
    const priceMismatch = (await db.query<any>(`SELECT p.id::int AS id, p.subscription_id::int AS subscription_id, pr.key, pr.price_usd, p.amount_usd, p.paid_at FROM subscription_payments p JOIN commerce_products pr ON pr.id = p.product_id
        WHERE p.status IN ('paid','refunded') AND pr.price_usd IS NOT NULL AND p.amount_usd <> pr.price_usd AND p.kind = 'subscription' ORDER BY p.paid_at DESC LIMIT 100`)).rows.map((r) => ({ ...r, price_usd: num(r.price_usd), amount_usd: num(r.amount_usd), paid_at: iso(r.paid_at) }));
    const activeUnpaid = (await db.query<any>(`SELECT s.id::int AS id, s.plan, s.current_period_end FROM account_subscriptions s WHERE s.status = 'active' AND s.current_period_end > now()
        AND NOT EXISTS (SELECT 1 FROM subscription_payments p WHERE p.subscription_id = s.id AND p.status = 'paid' AND p.refunded_at IS NULL AND p.period_start <= now() AND p.period_end > now()) LIMIT 100`)).rows.map((r) => ({ ...r, current_period_end: iso(r.current_period_end) }));
    const webhooks = (await db.query<any>(`SELECT id, type, outcome, note, attempts FROM commerce_webhook_events WHERE outcome IN ('deferred','failed') ORDER BY received_at DESC LIMIT 100`)).rows;
    const licencesUnpaid = (await db.query<any>(`SELECT l.reference, o.name AS organisation, l.access_before_payment FROM commerce_licences l JOIN commerce_organisations o ON o.id = l.organisation_id
        WHERE l.status = 'active' AND NOT EXISTS (SELECT 1 FROM commerce_invoices i WHERE i.licence_id = l.id AND i.status = 'paid')`)).rows;
    // Subscriptions of deleted reader accounts that Stripe has not yet confirmed as cancelling (commerce/deletion.ts; retried daily).
    const deletionPending = (await db.query<any>(PENDING_SQL)).rows.map((r) => ({ id: r.id, plan: r.plan, status: r.status, current_period_end: iso(r.current_period_end) }));
    return c.json({ price_mismatch: priceMismatch, active_without_paid_period: activeUnpaid, webhook_events_to_check: webhooks, active_licences_without_paid_invoice: licencesUnpaid,
      deleted_accounts_still_billed: deletionPending,
      note: 'An amount that differs from the catalogue price (discount, tax, proration) is listed for a person to check. "Active without a paid period" gives no access. "Deleted accounts still billed" are retried daily; cancel them in Stripe if they stay.' });
  });

  // ------------------------------------------------------------------ CRM
  const engagementView = (e: any) => (e?.engagement_id ? { id: e.engagement_id, stage: e.eng_stage ?? null,
    independence: ['clear', 'cleared_by_director'].includes(e.eng_independence) ? 'cleared' : e.eng_independence === 'pending' ? 'pending' : e.eng_independence ? 'not_cleared' : null } : null);
  const DEAL_SQL = `SELECT d.*, o.name AS organisation, e.stage AS eng_stage, e.independence AS eng_independence FROM commerce_deals d JOIN commerce_organisations o ON o.id = d.organisation_id LEFT JOIN engagements e ON e.id = d.engagement_id`;
  const dealOut = (d: any) => ({ id: d.id, organisation_id: d.organisation_id, organisation: d.organisation, title: d.title, service: d.service, stage: d.stage, value_usd: num(d.value_usd), probability_pct: d.probability_pct,
    expected_close: day(d.expected_close), owner_name: d.owner_name, engagement: engagementView(d), created_at: iso(d.created_at), closed_at: iso(d.closed_at) });
  const orgOut = (o: any) => ({ id: o.id, name: o.name, kind: o.kind, segment: o.segment, country: o.country, domain: o.domain, renewal_owner: o.renewal_owner, created_at: iso(o.created_at), archived_at: iso(o.archived_at) });

  app.get('/organisations', async (c) => {
    const q = (c.req.query('q') ?? '').trim().slice(0, 80);
    const rows = (await db.query<any>(`SELECT o.*, (SELECT count(*)::int FROM commerce_licences l WHERE l.organisation_id = o.id AND l.status = 'active') AS active_licences,
        (SELECT count(*)::int FROM commerce_deals d WHERE d.organisation_id = o.id AND d.stage NOT IN ('won','lost')) AS open_deals,
        (SELECT coalesce(sum(i.amount_usd), 0) FROM commerce_invoices i WHERE i.organisation_id = o.id AND i.status = 'issued') AS outstanding_usd
      FROM commerce_organisations o WHERE ($1 = '' OR o.name ILIKE '%' || $1 || '%' OR o.domain ILIKE '%' || $1 || '%') ORDER BY o.archived_at IS NOT NULL, lower(o.name) LIMIT 500`, [q])).rows;
    return c.json({ organisations: rows.map((o) => ({ ...orgOut(o), active_licences: o.active_licences, open_deals: o.open_deals, outstanding_usd: num(o.outstanding_usd) })), segments: SEGMENTS });
  });
  app.post('/organisations', async (c) => {
    const b = await body(c, orgCreate);
    if (!b) return c.json({ error: 'invalid' }, 400);
    const o = (await db.query<any>(`INSERT INTO commerce_organisations (name, kind, segment, country, domain, renewal_owner, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [b.name, b.kind ?? 'organisation', b.segment, b.country ?? null, b.domain ?? null, b.renewal_owner ?? null, staff(c).name])).rows[0];
    await audit(deps, staff(c), 'added a CRM customer', o.id, { segment: b.segment });
    return c.json(orgOut(o), 201);
  });
  app.get('/organisations/:id', async (c) => {
    const id = c.req.param('id');
    if (!UUID.test(id)) return c.json({ error: 'not_found' }, 404);
    const o = (await db.query<any>('SELECT * FROM commerce_organisations WHERE id = $1', [id])).rows[0];
    if (!o) return c.json({ error: 'not_found' }, 404);
    const contacts = (await db.query<any>('SELECT id, name, role, email, created_at, erased_at FROM commerce_contacts WHERE organisation_id = $1 ORDER BY created_at', [id])).rows.map((x) => ({ ...x, created_at: iso(x.created_at), erased_at: iso(x.erased_at) }));
    const notes = (await db.query<any>('SELECT id::int AS id, kind, body, author, deal_id, at FROM commerce_notes WHERE organisation_id = $1 ORDER BY at DESC LIMIT 200', [id])).rows.map((n) => ({ ...n, at: iso(n.at) }));
    const deals = (await db.query<any>(`${DEAL_SQL} WHERE d.organisation_id = $1 ORDER BY d.created_at DESC`, [id])).rows.map(dealOut);
    const licences = (await db.query<any>(`SELECT l.id, l.reference, l.status, l.seats, l.starts_on, l.ends_on, l.contract_value_usd, p.name AS product FROM commerce_licences l JOIN commerce_products p ON p.id = l.product_id WHERE l.organisation_id = $1 ORDER BY l.created_at DESC`, [id])).rows
      .map((l) => ({ ...l, starts_on: day(l.starts_on), ends_on: day(l.ends_on), contract_value_usd: num(l.contract_value_usd) }));
    const invoices = (await db.query<any>('SELECT id, number, status, amount_usd, issued_on, due_on, paid_on FROM commerce_invoices WHERE organisation_id = $1 ORDER BY created_at DESC', [id])).rows
      .map((i) => ({ ...i, amount_usd: num(i.amount_usd), issued_on: day(i.issued_on), due_on: day(i.due_on), paid_on: day(i.paid_on) }));
    return c.json({ ...orgOut(o), contacts, notes, deals, licences, invoices });
  });
  app.put('/organisations/:id', async (c) => {
    const b = await body(c, orgEdit) as Record<string, unknown> | null;
    const id = c.req.param('id');
    if (!b || !Object.keys(b).length || !UUID.test(id)) return c.json({ error: 'invalid' }, 400);
    const keys = Object.keys(b);
    const o = (await db.query<any>(`UPDATE commerce_organisations SET ${keys.map((k, i) => `${k} = $${i + 2}`).join(', ')}, updated_at = now() WHERE id = $1 RETURNING *`, [id, ...keys.map((k) => b[k])])).rows[0];
    if (!o) return c.json({ error: 'not_found' }, 404);
    await audit(deps, staff(c), 'edited a CRM customer', id, { fields: keys });
    return c.json(orgOut(o));
  });
  app.post('/organisations/:id/archive', async (c) => {
    const b = await body(c, z.object({ reason }).strict());
    const id = c.req.param('id');
    if (!b || !UUID.test(id)) return c.json({ error: 'invalid' }, 400);
    const o = (await db.query<any>('UPDATE commerce_organisations SET archived_at = coalesce(archived_at, now()), updated_at = now() WHERE id = $1 RETURNING *', [id])).rows[0];
    if (!o) return c.json({ error: 'not_found' }, 404);
    await audit(deps, staff(c), 'archived a CRM customer', id, { reason: b.reason });
    return c.json(orgOut(o));
  });
  app.post('/organisations/:id/contacts', async (c) => {
    const b = await body(c, z.object({ name: z.string().trim().min(1).max(160), role: z.string().trim().max(120).optional(), email: z.email().max(254).optional() }).strict());
    const id = c.req.param('id');
    if (!b || !UUID.test(id)) return c.json({ error: 'invalid' }, 400);
    const x = (await db.query<any>('INSERT INTO commerce_contacts (organisation_id, name, role, email, created_by) VALUES ($1,$2,$3,$4,$5) RETURNING id, name, role, email, created_at', [id, b.name, b.role ?? null, b.email?.toLowerCase() ?? null, staff(c).name])).rows[0];
    await audit(deps, staff(c), 'added a CRM contact', id, { contact: x.id });
    return c.json({ ...x, created_at: iso(x.created_at) }, 201);
  });
  app.post('/contacts/:id/erase', async (c) => {
    const b = await body(c, z.object({ reason }).strict());
    const id = c.req.param('id');
    if (!b || !UUID.test(id)) return c.json({ error: 'invalid' }, 400);
    const x = (await db.query<any>('UPDATE commerce_contacts SET name = NULL, email = NULL, role = NULL, erased_at = now() WHERE id = $1 AND erased_at IS NULL RETURNING id, organisation_id', [id])).rows[0];
    if (!x) return c.json({ error: 'not_found' }, 404);
    await audit(deps, staff(c), 'erased a CRM contact', x.organisation_id, { contact: id, reason: b.reason });
    return c.json({ id, erased: true });
  });
  app.post('/organisations/:id/notes', async (c) => {
    const b = await body(c, z.object({ body: z.string().trim().min(1).max(4000), kind: z.enum(['note', 'call', 'email', 'meeting', 'renewal']).optional(), deal_id: z.string().regex(UUID).optional() }).strict());
    const id = c.req.param('id');
    if (!b || !UUID.test(id)) return c.json({ error: 'invalid' }, 400);
    const n = (await db.query<any>('INSERT INTO commerce_notes (organisation_id, deal_id, kind, body, author) VALUES ($1,$2,$3,$4,$5) RETURNING id::int AS id, kind, body, author, deal_id, at', [id, b.deal_id ?? null, b.kind ?? 'note', b.body, staff(c).name])).rows[0];
    await audit(deps, staff(c), 'added a CRM note', id, { kind: n.kind });
    return c.json({ ...n, at: iso(n.at) }, 201);
  });

  app.get('/deals', async (c) => {
    const rows = (await db.query<any>(`${DEAL_SQL} ORDER BY d.stage IN ('won','lost'), d.expected_close NULLS LAST, d.created_at DESC LIMIT 500`)).rows.map(dealOut);
    return c.json({ deals: rows, stages: STAGES, services: SERVICES,
      firewall: 'Advisory deals show only whether the Advisory independence review is cleared; a deal cannot be won before it is. The CRM holds no Registry case or research data.' });
  });
  app.post('/deals', async (c) => {
    const b = await body(c, z.object({ organisation_id: z.string().regex(UUID), ...dealFields, value_usd: dealFields.value_usd.optional(), probability_pct: dealFields.probability_pct.optional(),
      expected_close: dealFields.expected_close.optional(), engagement_id: dealFields.engagement_id.optional(), owner_name: dealFields.owner_name.optional() }).strict());
    if (!b) return c.json({ error: 'invalid' }, 400);
    if (b.engagement_id && b.service !== 'advisory') return c.json({ error: 'engagement_only_for_advisory' }, 400);
    const d = (await db.query<{ id: string }>(`INSERT INTO commerce_deals (organisation_id, title, service, value_usd, probability_pct, expected_close, engagement_id, owner_name, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
      [b.organisation_id, b.title, b.service, b.value_usd ?? null, b.probability_pct ?? null, b.expected_close ?? null, b.engagement_id ?? null, b.owner_name ?? null, staff(c).name])).rows[0]!;
    await db.query(`INSERT INTO commerce_deal_events (deal_id, from_stage, to_stage, actor, reason) VALUES ($1, NULL, 'lead', $2, 'created')`, [d.id, staff(c).name]);
    await audit(deps, staff(c), 'added a CRM deal', d.id, { service: b.service });
    return c.json(dealOut((await db.query<any>(`${DEAL_SQL} WHERE d.id = $1`, [d.id])).rows[0]), 201);
  });
  app.put('/deals/:id', async (c) => {
    const b = await body(c, z.object(Object.fromEntries(Object.entries(dealFields).filter(([k]) => k !== 'service').map(([k, v]) => [k, (v as z.ZodTypeAny).optional()]))).strict()) as Record<string, unknown> | null;
    const id = c.req.param('id');
    if (!b || !Object.keys(b).length || !UUID.test(id)) return c.json({ error: 'invalid' }, 400);
    const d = (await db.query<any>('SELECT service FROM commerce_deals WHERE id = $1', [id])).rows[0];
    if (!d) return c.json({ error: 'not_found' }, 404);
    if (b.engagement_id && d.service !== 'advisory') return c.json({ error: 'engagement_only_for_advisory' }, 400);
    const keys = Object.keys(b);
    await db.query(`UPDATE commerce_deals SET ${keys.map((k, i) => `${k} = $${i + 2}`).join(', ')}, updated_at = now() WHERE id = $1`, [id, ...keys.map((k) => b[k])]);
    await audit(deps, staff(c), 'edited a CRM deal', id, { fields: keys });
    return c.json(dealOut((await db.query<any>(`${DEAL_SQL} WHERE d.id = $1`, [id])).rows[0]));
  });
  app.post('/deals/:id/stage', async (c) => {
    const b = await body(c, z.object({ stage: z.enum(STAGES), reason: z.string().trim().max(500).optional() }).strict());
    const id = c.req.param('id');
    if (!b || !UUID.test(id)) return c.json({ error: 'invalid' }, 400);
    const d = (await db.query<any>(`${DEAL_SQL} WHERE d.id = $1`, [id])).rows[0];
    if (!d) return c.json({ error: 'not_found' }, 404);
    if (['won', 'lost'].includes(d.stage)) return c.json({ error: 'deal_closed' }, 409);
    if (b.stage === d.stage) return c.json(dealOut(d));
    if (b.stage === 'lost' && !b.reason) return c.json({ error: 'reason_required' }, 400);
    // The firewall: an advisory deal is won only through a cleared Advisory independence review.
    if (b.stage === 'won' && d.service === 'advisory' && engagementView(d)?.independence !== 'cleared')
      return c.json({ error: 'independence_not_cleared', message: 'An advisory deal can be won only after its Advisory engagement’s independence review is cleared.' }, 409);
    await db.query(`UPDATE commerce_deals SET stage = $2, closed_at = CASE WHEN $2 IN ('won','lost') THEN now() END, updated_at = now() WHERE id = $1`, [id, b.stage]);
    await db.query(`INSERT INTO commerce_deal_events (deal_id, from_stage, to_stage, actor, reason) VALUES ($1,$2,$3,$4,$5)`, [id, d.stage, b.stage, staff(c).name, b.reason ?? null]);
    await audit(deps, staff(c), 'moved a CRM deal', id, { from: d.stage, to: b.stage, reason: b.reason });
    return c.json(dealOut((await db.query<any>(`${DEAL_SQL} WHERE d.id = $1`, [id])).rows[0]));
  });

  // ------------------------------------------------------------------ licences
  const LIC_SQL = `SELECT l.*, o.name AS organisation, p.key AS product_key, p.name AS product_name,
      (SELECT count(*)::int FROM commerce_licence_seats s WHERE s.licence_id = l.id AND s.released_at IS NULL AND s.account_id IS NOT NULL) AS seats_used,
      EXISTS (SELECT 1 FROM commerce_invoices i WHERE i.licence_id = l.id AND i.status = 'paid') AS paid
    FROM commerce_licences l JOIN commerce_organisations o ON o.id = l.organisation_id JOIN commerce_products p ON p.id = l.product_id`;
  const licOut = (l: any) => ({ id: l.id, reference: l.reference, organisation_id: l.organisation_id, organisation: l.organisation, product: l.product_key, product_name: l.product_name, entitlements: l.entitlements,
    seats: l.seats, seats_used: l.seats_used, domain: l.domain, auto_join: l.auto_join, starts_on: day(l.starts_on), ends_on: day(l.ends_on), status: l.status, terms: l.terms,
    contract_value_usd: num(l.contract_value_usd), signed_on: day(l.signed_on), access_before_payment: l.access_before_payment, paid: l.paid,
    gives_access: l.status === 'active' && (l.paid || l.access_before_payment), created_at: iso(l.created_at) });
  const licEvent = (id: string, kind: string, from: string | null, to: string | null, who: string, why?: string | null, detail?: unknown) =>
    db.query(`INSERT INTO commerce_licence_events (licence_id, kind, from_status, to_status, actor, reason, detail) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb)`, [id, kind, from, to, who, why ?? null, detail ? JSON.stringify(detail) : null]);
  const licenceById = async (id: string) => (UUID.test(id) ? (await db.query<any>(`${LIC_SQL} WHERE l.id = $1`, [id])).rows[0] ?? null : null);

  app.get('/licences', async (c) => c.json({ licences: (await db.query<any>(`${LIC_SQL} ORDER BY l.status <> 'active', l.ends_on`)).rows.map(licOut), third_party: THIRD_PARTY_NOTE }));
  app.get('/licences/:id', async (c) => {
    const l = await licenceById(c.req.param('id'));
    if (!l) return c.json({ error: 'not_found' }, 404);
    const seats = (await db.query<any>('SELECT id::int AS id, account_id, how, assigned_by, assigned_at, released_at FROM commerce_licence_seats WHERE licence_id = $1 ORDER BY assigned_at', [l.id])).rows
      .map((s) => ({ id: s.id, account: pseudonym(s.account_id), how: s.how, assigned_by: s.assigned_by, assigned_at: iso(s.assigned_at), released_at: iso(s.released_at) }));
    const events = (await db.query<any>('SELECT kind, from_status, to_status, actor, reason, detail, at FROM commerce_licence_events WHERE licence_id = $1 ORDER BY at, id', [l.id])).rows.map((e) => ({ ...e, at: iso(e.at) }));
    const invoices = (await db.query<any>('SELECT id, number, status, amount_usd, issued_on, paid_on FROM commerce_invoices WHERE licence_id = $1 ORDER BY created_at', [l.id])).rows.map((i) => ({ ...i, amount_usd: num(i.amount_usd), issued_on: day(i.issued_on), paid_on: day(i.paid_on) }));
    return c.json({ ...licOut(l), seat_holders: seats, events, invoices });
  });
  app.post('/licences', async (c) => {
    const b = await body(c, z.object({ organisation_id: z.string().regex(UUID), product_key: z.string(), ...licenceFields, domain: licenceFields.domain.optional(), auto_join: licenceFields.auto_join.optional(),
      contract_value_usd: licenceFields.contract_value_usd.optional(), signed_on: licenceFields.signed_on.optional() }).strict());
    if (!b) return c.json({ error: 'invalid' }, 400);
    const p = await productBy(db, 'key', b.product_key);
    if (!p || p.status === 'retired' || !['plan', 'data_licence', 'api_access', 'addon'].includes(p.kind)) return c.json({ error: 'invalid_product' }, 400);
    if (b.ends_on < b.starts_on) return c.json({ error: 'invalid_dates' }, 400);
    if (b.auto_join && !b.domain) return c.json({ error: 'domain_required' }, 400);
    const t = await checkTerms(db, b.terms);
    if (!t.ok) return c.json({ error: t.error, detail: t.detail }, 400);
    if (!(await db.query('SELECT 1 FROM commerce_organisations WHERE id = $1', [b.organisation_id])).rows.length) return c.json({ error: 'not_found' }, 404);
    const ref = await nextLicenceRef(db);
    const id = (await db.query<{ id: string }>(`INSERT INTO commerce_licences (reference, organisation_id, product_id, entitlements, seats, domain, auto_join, starts_on, ends_on, terms, contract_value_usd, signed_on, created_by)
        VALUES ($1,$2,$3,$4::text[],$5,$6,$7,$8,$9,$10::jsonb,$11,$12,$13) RETURNING id`,
      [ref, b.organisation_id, p.id, p.entitlements, b.seats, b.domain ?? null, b.auto_join ?? false, b.starts_on, b.ends_on, JSON.stringify(t.terms), b.contract_value_usd ?? null, b.signed_on ?? null, staff(c).name])).rows[0]!.id;
    await licEvent(id, 'created', null, 'draft', staff(c).name, null, { product: p.key, seats: b.seats });
    await audit(deps, staff(c), 'created a licence', ref, { organisation: b.organisation_id, product: p.key });
    return c.json(licOut(await licenceById(id)), 201);
  });
  app.put('/licences/:id', async (c) => {
    const b = await body(c, z.object(Object.fromEntries(Object.entries(licenceFields).map(([k, v]) => [k, (v as z.ZodTypeAny).optional()]))).strict()) as Record<string, any> | null;
    const l = await licenceById(c.req.param('id'));
    if (!l) return c.json({ error: 'not_found' }, 404);
    if (!b || !Object.keys(b).length) return c.json({ error: 'invalid' }, 400);
    // A running licence keeps its terms; seats, end date and the contract value may change (a renewal or an amendment).
    const DRAFT_ONLY = ['terms', 'starts_on', 'domain', 'auto_join'];
    if (l.status !== 'draft' && Object.keys(b).some((k) => DRAFT_ONLY.includes(k))) return c.json({ error: 'licence_running', message: 'Terms, start date and domain change on a draft licence only.' }, 409);
    if (b.terms !== undefined) { const t = await checkTerms(db, b.terms); if (!t.ok) return c.json({ error: t.error, detail: t.detail }, 400); b.terms = JSON.stringify(t.terms); }
    if (b.seats !== undefined && b.seats < l.seats_used) return c.json({ error: 'seats_in_use' }, 409);
    const next = { starts_on: b.starts_on ?? day(l.starts_on), ends_on: b.ends_on ?? day(l.ends_on) };
    if (next.ends_on! < next.starts_on!) return c.json({ error: 'invalid_dates' }, 400);
    if ((b.auto_join ?? l.auto_join) && !(b.domain !== undefined ? b.domain : l.domain)) return c.json({ error: 'domain_required' }, 400);
    const keys = Object.keys(b);
    await db.query(`UPDATE commerce_licences SET ${keys.map((k, i) => `${k} = $${i + 2}${k === 'terms' ? '::jsonb' : ''}`).join(', ')}, updated_at = now() WHERE id = $1`, [l.id, ...keys.map((k) => b[k])]);
    await licEvent(l.id, 'edited', l.status, l.status, staff(c).name, null, { fields: keys });
    await audit(deps, staff(c), 'edited a licence', l.reference, { fields: keys });
    return c.json(licOut(await licenceById(l.id)));
  });
  app.post('/licences/:id/status', async (c) => {
    const b = await body(c, z.object({ action: z.enum(['activate', 'suspend', 'reactivate', 'cancel', 'expire']), reason }).strict());
    const l = await licenceById(c.req.param('id'));
    if (!l) return c.json({ error: 'not_found' }, 404);
    if (!b) return c.json({ error: 'invalid' }, 400);
    const a = LICENCE_ACTIONS[b.action]!;
    if (!a.from.includes(l.status)) return c.json({ error: 'transition_not_allowed', message: `"${b.action}" is not possible from "${l.status}"` }, 409);
    await db.query('UPDATE commerce_licences SET status = $2, updated_at = now() WHERE id = $1', [l.id, a.to]);
    await licEvent(l.id, b.action, l.status, a.to, staff(c).name, b.reason);
    await audit(deps, staff(c), `licence ${b.action}`, l.reference, { reason: b.reason });
    return c.json(licOut(await licenceById(l.id)));
  });
  app.post('/licences/:id/access-before-payment', async (c) => {
    if (!owner(c)) return c.json(NOT_OWNER, 403);
    const b = await body(c, z.object({ allow: z.boolean(), reason }).strict());
    const l = await licenceById(c.req.param('id'));
    if (!l) return c.json({ error: 'not_found' }, 404);
    if (!b) return c.json({ error: 'invalid' }, 400);
    await db.query('UPDATE commerce_licences SET access_before_payment = $2, updated_at = now() WHERE id = $1', [l.id, b.allow]);
    await licEvent(l.id, 'access_before_payment', l.status, l.status, staff(c).name, b.reason, { allow: b.allow, note: 'never for Ask aipolicy (needs a paid invoice)' });
    await audit(deps, staff(c), b.allow ? 'allowed licence access before payment' : 'withdrew licence access before payment', l.reference, { reason: b.reason });
    return c.json(licOut(await licenceById(l.id)));
  });
  app.post('/licences/:id/seats', async (c) => {
    const b = await body(c, z.object({ email: z.email().max(254) }).strict());
    const l = await licenceById(c.req.param('id'));
    if (!l) return c.json({ error: 'not_found' }, 404);
    if (!b) return c.json({ error: 'invalid' }, 400);
    if (['cancelled', 'expired'].includes(l.status)) return c.json({ error: 'licence_closed' }, 409);
    const account = await accountByEmail(b.email);
    if (!account) return c.json({ error: 'no_reader_account', message: 'No reader account with this e-mail address. The person signs up first (free reader account).' }, 404);
    const r = await assignSeat(db, l.id, account, 'admin', staff(c).name);
    if (!r.ok) return c.json({ error: r.error }, r.error === 'not_found' ? 404 : 409);
    await audit(deps, staff(c), 'assigned a licence seat', l.reference, { seat: r.id });
    return c.json({ seat: r.id, seats_used: await seatsUsed(db, l.id) }, 201);
  });
  app.post('/licences/:id/seats/:seat/release', async (c) => {
    const l = await licenceById(c.req.param('id'));
    const seat = Number(c.req.param('seat'));
    if (!l || !Number.isInteger(seat)) return c.json({ error: 'not_found' }, 404);
    const r = (await db.query('UPDATE commerce_licence_seats SET released_at = now(), released_by = $3 WHERE id = $1 AND licence_id = $2 AND released_at IS NULL RETURNING id', [seat, l.id, staff(c).name])).rows[0];
    if (!r) return c.json({ error: 'not_found' }, 404);
    await licEvent(l.id, 'seat_released', l.status, l.status, staff(c).name, null, { seat });
    await audit(deps, staff(c), 'released a licence seat', l.reference, { seat });
    return c.json({ released: seat, seats_used: await seatsUsed(db, l.id) });
  });

  // ------------------------------------------------------------------ invoices (institutional, recorded by hand)
  const INV_SQL = `SELECT i.*, o.name AS organisation, l.reference AS licence FROM commerce_invoices i JOIN commerce_organisations o ON o.id = i.organisation_id LEFT JOIN commerce_licences l ON l.id = i.licence_id`;
  const invOut = (i: any) => ({ id: i.id, number: i.number, organisation_id: i.organisation_id, organisation: i.organisation, licence_id: i.licence_id, licence: i.licence, deal_id: i.deal_id, description: i.description,
    amount_usd: num(i.amount_usd), service_start: day(i.service_start), service_end: day(i.service_end), status: i.status, issued_on: day(i.issued_on), due_on: day(i.due_on), paid_on: day(i.paid_on),
    paid_amount_usd: num(i.paid_amount_usd), payment_reference: i.payment_reference, closed_reason: i.closed_reason, overdue: i.status === 'issued' && !!i.due_on && day(i.due_on)! < new Date().toISOString().slice(0, 10), created_at: iso(i.created_at) });
  const invById = async (id: string) => (UUID.test(id) ? (await db.query<any>(`${INV_SQL} WHERE i.id = $1`, [id])).rows[0] ?? null : null);
  const invEvent = (id: string, kind: string, who: string, why?: string | null, detail?: unknown) =>
    db.query('INSERT INTO commerce_invoice_events (invoice_id, kind, actor, reason, detail) VALUES ($1,$2,$3,$4,$5::jsonb)', [id, kind, who, why ?? null, detail ? JSON.stringify(detail) : null]);

  app.get('/invoices', async (c) => {
    const status = c.req.query('status');
    const rows = (await db.query<any>(`${INV_SQL} WHERE ($1::text IS NULL OR i.status = $1) ORDER BY i.created_at DESC LIMIT 500`, [status && /^[a-z_]{3,20}$/.test(status) ? status : null])).rows;
    return c.json({ invoices: rows.map(invOut), note: 'Contracted (licence value) → invoiced (issued) → collected (paid). Invoices are voided or written off, never deleted.' });
  });
  app.get('/invoices/:id', async (c) => {
    const i = await invById(c.req.param('id'));
    if (!i) return c.json({ error: 'not_found' }, 404);
    const events = (await db.query<any>('SELECT kind, actor, reason, detail, at FROM commerce_invoice_events WHERE invoice_id = $1 ORDER BY at, id', [i.id])).rows.map((e) => ({ ...e, at: iso(e.at) }));
    const refunds = (await db.query<any>('SELECT amount_usd, reason, actor, at FROM commerce_refunds WHERE invoice_id = $1 ORDER BY at', [i.id])).rows.map((r) => ({ ...r, amount_usd: num(r.amount_usd), at: iso(r.at) }));
    return c.json({ ...invOut(i), events, refunds });
  });
  app.post('/invoices', async (c) => {
    const b = await body(c, z.object({ organisation_id: z.string().regex(UUID), licence_id: z.string().regex(UUID).optional(), deal_id: z.string().regex(UUID).optional(), description: z.string().trim().min(2).max(500),
      amount_usd: z.number().positive().max(1e9).multipleOf(0.01), service_start: DATE.optional(), service_end: DATE.optional() }).strict());
    if (!b) return c.json({ error: 'invalid' }, 400);
    if (b.licence_id && !(await db.query('SELECT 1 FROM commerce_licences WHERE id = $1 AND organisation_id = $2', [b.licence_id, b.organisation_id])).rows.length) return c.json({ error: 'licence_of_another_customer' }, 400);
    const id = (await db.query<{ id: string }>(`INSERT INTO commerce_invoices (organisation_id, licence_id, deal_id, description, amount_usd, service_start, service_end, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
      [b.organisation_id, b.licence_id ?? null, b.deal_id ?? null, b.description, b.amount_usd, b.service_start ?? null, b.service_end ?? null, staff(c).name])).rows[0]!.id;
    await invEvent(id, 'created', staff(c).name, null, { amount_usd: b.amount_usd });
    await audit(deps, staff(c), 'created a draft invoice', id, { amount_usd: b.amount_usd });
    return c.json(invOut(await invById(id)), 201);
  });
  app.put('/invoices/:id', async (c) => {
    const b = await body(c, z.object({ description: z.string().trim().min(2).max(500).optional(), amount_usd: z.number().positive().max(1e9).multipleOf(0.01).optional(), service_start: DATE.nullable().optional(), service_end: DATE.nullable().optional() }).strict()) as Record<string, unknown> | null;
    const i = await invById(c.req.param('id'));
    if (!i) return c.json({ error: 'not_found' }, 404);
    if (!b || !Object.keys(b).length) return c.json({ error: 'invalid' }, 400);
    if (i.status !== 'draft') return c.json({ error: 'invoice_issued', message: 'An issued invoice is not changed; void it and issue a new one.' }, 409);
    const keys = Object.keys(b);
    await db.query(`UPDATE commerce_invoices SET ${keys.map((k, n) => `${k} = $${n + 2}`).join(', ')}, updated_at = now() WHERE id = $1`, [i.id, ...keys.map((k) => b[k])]);
    await invEvent(i.id, 'edited', staff(c).name, null, { fields: keys });
    await audit(deps, staff(c), 'edited a draft invoice', i.id, { fields: keys });
    return c.json(invOut(await invById(i.id)));
  });
  app.post('/invoices/:id/issue', async (c) => {
    const b = await body(c, z.object({ issued_on: DATE.optional(), due_on: DATE }).strict());
    const i = await invById(c.req.param('id'));
    if (!i) return c.json({ error: 'not_found' }, 404);
    if (!b) return c.json({ error: 'invalid' }, 400);
    if (i.status !== 'draft') return c.json({ error: 'not_draft' }, 409);
    const issued = b.issued_on ?? new Date().toISOString().slice(0, 10);
    if (b.due_on < issued) return c.json({ error: 'invalid_dates' }, 400);
    const number = `AIP-${issued.slice(0, 4)}-${String((await db.query<{ n: string }>(`SELECT nextval('commerce_invoice_number_seq') AS n`)).rows[0]!.n).padStart(4, '0')}`;
    await db.query(`UPDATE commerce_invoices SET status = 'issued', number = $2, issued_on = $3, due_on = $4, updated_at = now() WHERE id = $1`, [i.id, number, issued, b.due_on]);
    await invEvent(i.id, 'issued', staff(c).name, null, { number, due_on: b.due_on });
    await audit(deps, staff(c), 'issued an invoice', number, { amount_usd: num(i.amount_usd) });
    return c.json(invOut(await invById(i.id)));
  });
  app.post('/invoices/:id/paid', async (c) => {
    const b = await body(c, z.object({ paid_on: DATE, amount_usd: z.number().positive().max(1e9).multipleOf(0.01), reference: z.string().trim().max(120).optional() }).strict());
    const i = await invById(c.req.param('id'));
    if (!i) return c.json({ error: 'not_found' }, 404);
    if (!b) return c.json({ error: 'invalid' }, 400);
    if (i.status !== 'issued') return c.json({ error: 'not_issued' }, 409);
    if (b.paid_on > new Date().toISOString().slice(0, 10)) return c.json({ error: 'paid_in_future', message: 'A payment is recorded once it has been received.' }, 400);
    await db.query(`UPDATE commerce_invoices SET status = 'paid', paid_on = $2, paid_amount_usd = $3, payment_reference = $4, updated_at = now() WHERE id = $1`, [i.id, b.paid_on, b.amount_usd, b.reference ?? null]);
    await invEvent(i.id, 'paid', staff(c).name, null, { paid_on: b.paid_on, amount_usd: b.amount_usd, differs: b.amount_usd !== num(i.amount_usd) });
    await audit(deps, staff(c), 'recorded an invoice payment', i.number, { amount_usd: b.amount_usd, paid_on: b.paid_on });
    return c.json(invOut(await invById(i.id)));
  });
  for (const [path, to, label] of [['void', 'void', 'voided'], ['write-off', 'written_off', 'wrote off']] as const) {
    app.post(`/invoices/:id/${path}`, async (c) => {
      const b = await body(c, z.object({ reason }).strict());
      const i = await invById(c.req.param('id'));
      if (!i) return c.json({ error: 'not_found' }, 404);
      if (!b) return c.json({ error: 'invalid' }, 400);
      const from = to === 'void' ? ['draft', 'issued'] : ['issued'];
      if (!from.includes(i.status)) return c.json({ error: 'transition_not_allowed' }, 409);
      await db.query(`UPDATE commerce_invoices SET status = $2, closed_reason = $3, updated_at = now() WHERE id = $1`, [i.id, to, b.reason]);
      await invEvent(i.id, to, staff(c).name, b.reason);
      await audit(deps, staff(c), `${label} an invoice`, i.number ?? i.id, { reason: b.reason });
      return c.json(invOut(await invById(i.id)));
    });
  }
  app.post('/invoices/:id/refund', async (c) => {
    const b = await body(c, z.object({ amount_usd: z.number().positive().max(1e9).multipleOf(0.01), reason }).strict());
    const i = await invById(c.req.param('id'));
    if (!i) return c.json({ error: 'not_found' }, 404);
    if (!b) return c.json({ error: 'invalid' }, 400);
    if (i.status !== 'paid') return c.json({ error: 'not_paid' }, 409);
    const done = Number((await db.query<{ usd: string }>('SELECT coalesce(sum(amount_usd), 0) AS usd FROM commerce_refunds WHERE invoice_id = $1', [i.id])).rows[0]!.usd);
    if (done + b.amount_usd > Number(i.paid_amount_usd) + 0.001) return c.json({ error: 'refund_exceeds_payment' }, 409);
    await db.query('INSERT INTO commerce_refunds (invoice_id, amount_usd, reason, actor) VALUES ($1,$2,$3,$4)', [i.id, b.amount_usd, b.reason, staff(c).name]);
    await invEvent(i.id, 'refunded', staff(c).name, b.reason, { amount_usd: b.amount_usd });
    await audit(deps, staff(c), 'recorded an invoice refund', i.number, { amount_usd: b.amount_usd, reason: b.reason });
    return c.json(invOut(await invById(i.id)));
  });

  // ------------------------------------------------------------------ API keys of paying customers
  const keyOut = (k: any) => ({ id: k.id, name: k.name, prefix: k.prefix, scopes: k.scopes, owner: k.organisation ? `organisation: ${k.organisation}` : k.account_id ? pseudonym(k.account_id) : 'none (free API key)',
    status: keyStatus(k), requests_per_minute: k.requests_per_minute, created_at: iso(k.created_at), created_by: k.created_by_name, last_used_at: iso(k.last_used_at), revoked_at: iso(k.revoked_at) });
  app.get('/api-keys', async (c) => c.json({ keys: (await db.query<any>(`SELECT k.*, o.name AS organisation FROM api_keys k LEFT JOIN commerce_organisations o ON o.id = k.organisation_id
      WHERE k.account_id IS NOT NULL OR k.organisation_id IS NOT NULL OR cardinality(k.scopes) > 0 ORDER BY k.revoked_at IS NOT NULL, k.created_at DESC LIMIT 500`)).rows.map(keyOut),
    premium_endpoints: ['/v1/commerce/api/plan', ...(await readSettings(db)).premium_endpoints], note: 'Keys are stored as a hash; a key is shown once, when it is made. Free keys without an owner stay under Settings → Public API.' }));
  app.post('/api-keys', async (c) => {
    const b = await body(c, z.object({ name: z.string().trim().min(1).max(120), organisation_id: z.string().regex(UUID).optional(), account_email: z.email().max(254).optional(),
      requests_per_minute: z.number().int().min(1).max(100000).optional(), expires_at: z.string().datetime({ offset: true }).optional() }).strict());
    if (!b || (!b.organisation_id === !b.account_email)) return c.json({ error: 'invalid', message: 'A customer key belongs to one organisation or one reader account.' }, 400);
    const account = b.account_email ? await accountByEmail(b.account_email) : null;
    if (b.account_email && !account) return c.json({ error: 'no_reader_account' }, 404);
    const org = b.organisation_id ? (await db.query<{ name: string }>('SELECT name FROM commerce_organisations WHERE id = $1', [b.organisation_id])).rows[0] : null;
    if (b.organisation_id && !org) return c.json({ error: 'not_found' }, 404);
    const k = newApiKey();
    const row = (await db.query<any>(`INSERT INTO api_keys (name, holder, purpose, prefix, key_hash, requests_per_minute, expires_at, created_by, created_by_name, scopes, account_id, organisation_id)
        VALUES ($1,$2,'API access plan',$3,$4,coalesce($5,600),$6,$7,$8,'{premium}',$9,$10) RETURNING *`,
      [b.name, org?.name ?? 'reader account', k.prefix, k.hash, b.requests_per_minute ?? null, b.expires_at ?? null, staff(c).id, staff(c).name, account, b.organisation_id ?? null])).rows[0];
    await audit(deps, staff(c), 'issued a customer API key', k.prefix, { owner: b.organisation_id ? 'organisation' : 'account', scopes: ['premium'] });
    return c.json({ key: k.key, shown_once: true, ...keyOut({ ...row, organisation: org?.name }) }, 201);
  });
  app.post('/api-keys/:id/revoke', async (c) => {
    const b = await body(c, z.object({ reason }).strict());
    const id = c.req.param('id');
    if (!b || !UUID.test(id)) return c.json({ error: 'invalid' }, 400);
    const row = (await db.query<any>(`UPDATE api_keys SET revoked_at = now(), revoked_by = $2, revoked_by_name = $3, revoke_reason = $4 WHERE id = $1 AND revoked_at IS NULL RETURNING *`, [id, staff(c).id, staff(c).name, b.reason])).rows[0];
    if (!row) return c.json({ error: 'not_found' }, 404);
    await audit(deps, staff(c), 'revoked a customer API key', row.prefix, { reason: b.reason });
    return c.json(keyOut(row));
  });

  // ------------------------------------------------------------------ revenue
  app.get('/revenue', async (c) => {
    const period = c.req.query('period') ?? new Date().toISOString().slice(0, 7);
    if (!PERIOD.test(period)) return c.json({ error: 'invalid' }, 400);
    return c.json(await revenueReport(db, period));
  });
  app.get('/revenue/snapshots', async (c) => c.json({ snapshots: (await db.query<any>('SELECT id::int AS id, period, note, taken_by, taken_at FROM commerce_revenue_snapshots ORDER BY taken_at DESC LIMIT 100')).rows.map((s) => ({ ...s, taken_at: iso(s.taken_at) })) }));
  app.post('/revenue/snapshot', async (c) => {
    const b = await body(c, z.object({ period: z.string().regex(PERIOD), note: z.string().trim().max(500).optional() }).strict());
    if (!b) return c.json({ error: 'invalid' }, 400);
    const figures = await revenueReport(db, b.period);
    const id = (await db.query<{ id: number }>('INSERT INTO commerce_revenue_snapshots (period, figures, note, taken_by) VALUES ($1,$2::jsonb,$3,$4) RETURNING id::int AS id', [b.period, JSON.stringify(figures), b.note ?? null, staff(c).name])).rows[0]!.id;
    await audit(deps, staff(c), 'froze revenue figures', b.period, { snapshot: id });
    return c.json({ id, period: b.period }, 201);
  });

  return app;
}

