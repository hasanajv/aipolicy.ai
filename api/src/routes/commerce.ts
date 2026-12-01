// Public commerce API, mounted at /v1/commerce (aipolicy 2.0 Phase 6; docs/COMMERCE.md §12). For the site's future
// pricing and account pages and the app. Every text returned to the public is DRAFT wording for the owner's approval
// (docs/WORDING-PACK-COMMERCE.md); answers carry `wording: "draft"` where they contain prose.
//
//   GET  /products                  published products with a price (nothing is published until the owner sets prices)
//   POST /checkout                  { product }  signed-in reader → a Stripe-hosted Checkout address (503 when payments
//                                   are not set up; 409 when the product cannot be sold)
//   GET  /me                        signed-in reader: subscriptions, licence seats, entitlements, recent payments
//   POST /portal                    signed-in reader → a Stripe customer-portal address (card, invoices, receipts)
//   POST /cancel  | /resume         { subscription_id }  cancel at the end of the paid period, or undo that
//   POST /licences/claim            { licence }  a seat on an institutional licence of the reader's e-mail domain
//   GET  /api-keys  POST /api-keys  POST /api-keys/:id/revoke   the reader's own API keys (needs api_access)
//   GET  /api/plan                  PREMIUM (API key with API access): what the key may do
//   POST /webhooks/stripe           Stripe's webhook (raw body, signature verified; not for browsers)
import { Hono, type Context } from 'hono';
import { z } from 'zod';
import type { Deps, Env } from '../app.js';
import { readJson } from '../app.js';
import { hit } from '../ratelimit.js';
import { findReader, type Reader } from '../account/downloads.js';
import { readerEmail } from '../account/alerts.js';
import { entitlementsOf, FEATURE_LABEL, hasEntitlement, type Feature } from '../account/entitlements.js';
import { listProducts, productBy, notPurchasable, publicProduct, readSettings } from '../commerce/catalogue.js';
import { commerceConfigFromEnv, paymentsStatus, providerOf, verifyWebhook, handleWebhookEvent, billingCustomerFor, NOT_SET_UP } from '../commerce/stripe.js';
import { logEvent } from '../commerce/lifecycle.js';
import { assignSeat } from '../commerce/licences.js';
import { keyEntitled } from '../commerce/api-access.js';
import { newApiKey, keyStatus } from '../modules/api/keys.js';
import { log } from '../core/log.js';

type CEnv = { Variables: Env['Variables'] & { reader: Reader } };
const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
const subIdSchema = z.object({ subscription_id: z.number().int().positive() }).strict();
const READER_KEY_LIMIT = 3;
const PRODUCT_NOT_SOLD: Record<string, string> = {
  not_found: 'This product does not exist.', not_published: 'This product is not available yet.', price_not_set: 'This product is not available yet.',
  contact_sales: 'This product is arranged by contract. Please contact us.', not_set_up_for_payment: 'This product cannot be bought online yet.',
};

export function commerceRoutes(deps: Deps) {
  const { db, cfg } = deps;
  const ccfg = deps.commerce ?? commerceConfigFromEnv();
  const app = new Hono<CEnv>();
  const site = cfg.publicSiteUrl.replace(/\/$/, '');

  // ------------------------------------------------------------------ webhook (first: raw body, no reader)
  app.post('/webhooks/stripe', async (c) => {
    const st = paymentsStatus(ccfg);
    if (!st.ready || !st.webhook) return c.json(NOT_SET_UP, 503);
    const sig = c.req.header('stripe-signature');
    if (!sig) return c.json({ error: 'signature_required' }, 400);
    const raw = await c.req.text();
    let event;
    try { event = await verifyWebhook(ccfg, raw, sig); } catch { return c.json({ error: 'invalid_signature' }, 400); }
    if (event.livemode && !ccfg.allowLive) { log('warn', 'commerce: live-mode webhook event refused', { type: event.type }); return c.json({ error: 'live_event_refused' }, 400); }
    const r = await handleWebhookEvent(db, event);
    return c.json(r.body, r.status);
  });

  // ------------------------------------------------------------------ public
  app.get('/products', async (c) => {
    const s = await readSettings(db);
    const products = (await listProducts(db, `status = 'published' AND price_usd IS NOT NULL`)).map((p) => publicProduct(p, s.trials_enabled));
    const st = paymentsStatus(ccfg);
    return c.json({ products, payments_available: st.ready, currency: 'usd', wording: 'draft',
      note: products.length ? 'Prices in US dollars.' : 'Plans and prices have not been published yet.' });
  });

  const signedIn = async (c: Context<CEnv>, next: () => Promise<void>) => {
    const reader = await findReader(deps, c.req.header('authorization'));
    if (!reader) return c.json({ error: 'unauthorized' }, 401);
    c.set('reader', reader);
    await next();
  };
  for (const p of ['/checkout', '/me', '/portal', '/cancel', '/resume', '/licences/claim', '/api-keys', '/api-keys/*']) app.use(p, signedIn);

  app.post('/checkout', async (c) => {
    const body = z.object({ product: z.string().regex(/^[a-z][a-z0-9_-]{1,40}$/) }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const provider = providerOf(ccfg);
    if (!provider) return c.json(NOT_SET_UP, 503);
    const r = c.get('reader');
    if (!(await hit(db, cfg.hashSecret, 'commerce-checkout', r.id, 10, 60))) return c.json({ error: 'rate_limited' }, 429);
    const product = await productBy(db, 'key', body.data.product);
    const why = notPurchasable(product);
    if (why) return c.json({ error: 'product_not_available', reason: why, message: PRODUCT_NOT_SOLD[why] }, 409);
    const p = product!;
    // One live subscription per product and account (changing plan is done in the customer portal: upgrade/downgrade).
    if ((await db.query(`SELECT 1 FROM account_subscriptions WHERE account_id = $1 AND product_id = $2 AND status IN ('trialing','active','past_due','suspended')`, [r.id, p.id])).rows.length)
      return c.json({ error: 'already_subscribed', message: 'You already have this plan. You can manage it in your account.' }, 409);
    const s = await readSettings(db);
    const cust = await billingCustomerFor(db, r.id);
    let session;
    try {
      session = await provider.createCheckoutSession({ priceId: p.stripe_price_id!, mode: p.billing === 'one_time' ? 'payment' : 'subscription', customerRef: cust.id, stripeCustomerId: cust.stripe_customer_id,
        productKey: p.key, successUrl: `${site}/account/?checkout=success`, cancelUrl: `${site}/pricing/?checkout=cancelled`, trialDays: s.trials_enabled ? p.trial_days : 0 });
    } catch (e) {
      log('error', 'commerce: checkout session failed', { error: (e as Error).name });
      return c.json({ error: 'payment_provider_unavailable', message: 'The payment page could not be opened. Please try again later.' }, 502);
    }
    await db.query(`INSERT INTO commerce_checkout_sessions (id, customer_id, product_id) VALUES ($1,$2,$3) ON CONFLICT (id) DO NOTHING`, [session.id, cust.id, p.id]);
    return c.json({ url: session.url });
  });

  app.get('/me', async (c) => {
    const r = c.get('reader');
    const subs = (await db.query<any>(`SELECT s.id::int AS id, s.status, s.plan, p.name AS product_name, p.kind, s.billing_interval, s.current_period_start, s.current_period_end, s.cancel_at_period_end, s.trial_end, s.grace_until, s.provider
        FROM account_subscriptions s LEFT JOIN commerce_products p ON p.id = s.product_id WHERE s.account_id = $1 ORDER BY s.created_at DESC LIMIT 20`, [r.id])).rows;
    const seats = (await db.query<any>(`SELECT l.reference, o.name AS organisation, l.status, l.starts_on, l.ends_on FROM commerce_licence_seats st JOIN commerce_licences l ON l.id = st.licence_id
        JOIN commerce_organisations o ON o.id = l.organisation_id WHERE st.account_id = $1 AND st.released_at IS NULL`, [r.id])).rows;
    const payments = (await db.query<any>(`SELECT p.amount_usd, p.amount_refunded_usd, p.status, p.paid_at, p.failed_at, p.period_start, p.period_end FROM subscription_payments p WHERE p.account_id = $1 ORDER BY coalesce(p.paid_at, p.failed_at, p.created_at) DESC LIMIT 24`, [r.id])).rows;
    const ents = await entitlementsOf(db, r.id);
    const cust = (await db.query<{ stripe_customer_id: string | null }>('SELECT stripe_customer_id FROM commerce_billing_customers WHERE account_id = $1', [r.id])).rows[0];
    return c.json({
      subscriptions: subs.map((s) => ({ id: s.id, status: s.status, plan: s.plan, name: s.product_name ?? s.plan, kind: s.kind, interval: s.billing_interval, period_start: iso(s.current_period_start), period_end: iso(s.current_period_end),
        cancel_at_period_end: s.cancel_at_period_end, trial_end: iso(s.trial_end), grace_until: iso(s.grace_until), managed_by: s.provider === 'stripe' ? 'stripe' : 'aipolicy' })),
      licences: seats.map((l) => ({ reference: l.reference, organisation: l.organisation, status: l.status, starts_on: String(iso(l.starts_on)).slice(0, 10), ends_on: String(iso(l.ends_on)).slice(0, 10) })),
      entitlements: [...new Map(ents.map((e) => [e.feature, { key: e.feature, label: FEATURE_LABEL[e.feature as Feature], source: e.source, until: e.until }])).values()],
      payments: payments.map((p) => ({ amount_usd: Number(p.amount_usd), refunded_usd: Number(p.amount_refunded_usd), status: p.status, at: iso(p.paid_at ?? p.failed_at), period_start: iso(p.period_start), period_end: iso(p.period_end) })),
      portal_available: !!cust?.stripe_customer_id && paymentsStatus(ccfg).ready,
      wording: 'draft',
    });
  });

  app.post('/portal', async (c) => {
    const provider = providerOf(ccfg);
    if (!provider) return c.json(NOT_SET_UP, 503);
    const cust = (await db.query<{ stripe_customer_id: string | null }>('SELECT stripe_customer_id FROM commerce_billing_customers WHERE account_id = $1', [c.get('reader').id])).rows[0];
    if (!cust?.stripe_customer_id) return c.json({ error: 'no_billing_account', message: 'There is no payment account to manage yet.' }, 409);
    try { return c.json({ url: (await provider.createPortalSession({ stripeCustomerId: cust.stripe_customer_id, returnUrl: `${site}/account/` })).url }); }
    catch (e) { log('error', 'commerce: portal session failed', { error: (e as Error).name }); return c.json({ error: 'payment_provider_unavailable' }, 502); }
  });

  // Cancel at the end of the paid period (or undo it). Access continues until then; nothing is refunded automatically.
  const setCancel = (cancel: boolean) => async (c: Context<CEnv>) => {
    const body = subIdSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const r = c.get('reader');
    const s = (await db.query<{ id: number; status: string; provider: string | null; provider_ref: string | null; cancel_at_period_end: boolean }>(
      `SELECT id::int AS id, status, provider, provider_ref, cancel_at_period_end FROM account_subscriptions WHERE id = $1 AND account_id = $2`, [body.data.subscription_id, r.id])).rows[0];
    if (!s) return c.json({ error: 'not_found' }, 404);
    if (!['active', 'trialing', 'past_due'].includes(s.status)) return c.json({ error: 'not_cancellable', message: 'This subscription is not running.' }, 409);
    if (s.cancel_at_period_end === cancel) return c.json({ status: s.status, cancel_at_period_end: cancel });
    if (s.provider === 'stripe' && s.provider_ref && !s.provider_ref.startsWith('one_time:')) {
      const provider = providerOf(ccfg);
      if (!provider) return c.json(NOT_SET_UP, 503);
      try { await provider.setCancelAtPeriodEnd(s.provider_ref, cancel); }
      catch (e) { log('error', 'commerce: cancel at period end failed', { error: (e as Error).name }); return c.json({ error: 'payment_provider_unavailable' }, 502); }
    }
    await db.query('UPDATE account_subscriptions SET cancel_at_period_end = $2, updated_at = now() WHERE id = $1', [s.id, cancel]);
    await logEvent(db, s.id, cancel ? 'cancel_scheduled' : 'cancel_undone', s.status, s.status, { source: 'reader', actor: 'the subscriber' });
    return c.json({ status: s.status, cancel_at_period_end: cancel });
  };
  app.post('/cancel', setCancel(true));
  app.post('/resume', setCancel(false));

  // A seat on an institutional licence through the reader's e-mail domain (licences with auto_join on).
  app.post('/licences/claim', async (c) => {
    const body = z.object({ licence: z.string().regex(/^LIC-[0-9]{4}-[0-9]{4,6}$/) }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const r = c.get('reader');
    if (!(await hit(db, cfg.hashSecret, 'commerce-claim', r.id, 10, 60))) return c.json({ error: 'rate_limited' }, 429);
    const l = (await db.query<{ id: string; domain: string | null; auto_join: boolean; status: string }>('SELECT id, domain, auto_join, status FROM commerce_licences WHERE reference = $1', [body.data.licence])).rows[0];
    const email = r.email_enc ? readerEmail(cfg, r.id, r.email_enc) : null;
    const domain = email?.split('@')[1]?.toLowerCase() ?? null;
    // One answer for "no such licence", "not open to your domain" and "not active", so the route reveals nothing.
    if (!l || !l.auto_join || l.status !== 'active' || !domain || domain !== l.domain) return c.json({ error: 'not_eligible', message: 'This licence is not open to your account.' }, 403);
    const a = await assignSeat(db, l.id, r.id, 'domain', 'the reader (e-mail domain)');
    if (!a.ok) return c.json({ error: a.error, message: a.error === 'seats_full' ? 'All seats of this licence are taken.' : 'You already have a seat.' }, 409);
    return c.json({ status: 'seated' });
  });

  // ------------------------------------------------------------------ the reader's own API keys
  const keyRow = (k: any) => ({ id: k.id, name: k.name, prefix: k.prefix, scopes: k.scopes, status: keyStatus(k), requests_per_minute: k.requests_per_minute, created_at: iso(k.created_at), last_used_at: iso(k.last_used_at), revoked_at: iso(k.revoked_at) });
  app.get('/api-keys', async (c) => {
    const rows = (await db.query<any>(`SELECT * FROM api_keys WHERE account_id = $1 ORDER BY revoked_at IS NOT NULL, created_at DESC`, [c.get('reader').id])).rows;
    return c.json({ keys: rows.map(keyRow), api_access: await hasEntitlement(db, c.get('reader').id, 'api_access'), limit: READER_KEY_LIMIT });
  });
  app.post('/api-keys', async (c) => {
    const body = z.object({ name: z.string().trim().min(1).max(120) }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const r = c.get('reader');
    if (!(await hasEntitlement(db, r.id, 'api_access'))) return c.json({ error: 'subscription_required', message: 'API keys come with an API access plan.' }, 403);
    const n = (await db.query<{ n: number }>('SELECT count(*)::int AS n FROM api_keys WHERE account_id = $1 AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > now())', [r.id])).rows[0]!.n;
    if (n >= READER_KEY_LIMIT) return c.json({ error: 'too_many_keys', message: `At most ${READER_KEY_LIMIT} active keys. Revoke one first.` }, 409);
    const k = newApiKey();
    const row = (await db.query<any>(`INSERT INTO api_keys (name, holder, purpose, prefix, key_hash, created_by_name, scopes, account_id) VALUES ($1, 'reader account', 'self-service (API access plan)', $2, $3, 'reader (self-service)', '{premium}', $4) RETURNING *`,
      [body.data.name, k.prefix, k.hash, r.id])).rows[0];
    return c.json({ key: k.key, shown_once: true, ...keyRow(row) }, 201);
  });
  app.post('/api-keys/:id/revoke', async (c) => {
    const id = c.req.param('id');
    if (!/^[0-9a-f-]{36}$/i.test(id)) return c.json({ error: 'not_found' }, 404);
    const row = (await db.query<any>(`UPDATE api_keys SET revoked_at = now(), revoked_by_name = 'the key holder', revoke_reason = 'revoked by its holder' WHERE id = $1 AND account_id = $2 AND revoked_at IS NULL RETURNING *`, [id, c.get('reader').id])).rows[0];
    if (!row) return c.json({ error: 'not_found' }, 404);
    return c.json(keyRow(row));
  });

  // ------------------------------------------------------------------ premium (the premium gate in app.ts runs first)
  app.get('/api/plan', async (c) => {
    const keyId = c.get('apiKeyId');
    if (!keyId) return c.json({ error: 'api_key_required' }, 401);
    const k = (await db.query<any>('SELECT prefix, scopes, requests_per_minute, route_limit_multiplier, expires_at FROM api_keys WHERE id = $1', [keyId])).rows[0];
    const e = await keyEntitled(db, keyId);
    return c.json({ key: k.prefix, scopes: k.scopes, api_access: e.ok, owner: e.owner, requests_per_minute: k.requests_per_minute, route_limit_multiplier: k.route_limit_multiplier, expires_at: iso(k.expires_at),
      premium_endpoints: ['/v1/commerce/api/plan', ...(await readSettings(db)).premium_endpoints] });
  });

  return app;
}
