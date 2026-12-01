// aipolicy 2.0 Phase 7 — security review tests (docs/SECURITY-REVIEW-2.0.md). Each test proves that a class of attack
// on the new 2.0 surface fails: IDOR on the reader's commerce routes, licence-claim domain spoofing, injection and
// oversized paging on the public API, secrets in the frontends, and the Stripe redirect allow-list. No Stripe call
// and no AI call is made. Runs on PGlite (npm test) and PostgreSQL (npm run test:pg).
import { describe, it, expect, beforeAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setup, reader, entitle } from './helpers.js';
import { operations } from '../src/routes/openapi.js';
import { DOWNLOADS } from '../src/account/downloads.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const project = path.resolve(here, '../..');
type Ctx = Awaited<ReturnType<typeof setup>>;

describe('commerce: a reader acts on their own objects only (IDOR)', () => {
  let ctx: Ctx;
  beforeAll(async () => { ctx = await setup(); });

  it('every reader commerce route answers 401 without a session or with a forged one', async () => {
    const routes: [string, string, unknown?][] = [['POST', '/v1/commerce/checkout', { product: 'professional' }], ['GET', '/v1/commerce/me'], ['POST', '/v1/commerce/portal'],
      ['POST', '/v1/commerce/cancel', { subscription_id: 1 }], ['POST', '/v1/commerce/resume', { subscription_id: 1 }], ['POST', '/v1/commerce/licences/claim', { licence: 'LIC-2026-0001' }],
      ['GET', '/v1/commerce/api-keys'], ['POST', '/v1/commerce/api-keys', { name: 'x' }], ['POST', '/v1/commerce/api-keys/00000000-0000-0000-0000-000000000000/revoke']];
    for (const [m, p, b] of routes) {
      expect((await ctx.callAnon(m, p, b)).status, `${m} ${p}`).toBe(401);
      expect((await ctx.callAnon(m, p, b, { authorization: 'Bearer forged-token-0000000000000000000000' })).status, `${m} ${p} forged`).toBe(401);
    }
  });

  it('reader B cannot cancel, resume or see reader A\'s subscription, nor revoke A\'s API key', async () => {
    const a = await reader(ctx, undefined, false), b = await reader(ctx, undefined, false);
    const subA = await entitle(ctx.db, a.id, { features: ['api_access', 'ask_aipolicy'] });
    // A creates an API key
    const k = await ctx.callAnon('POST', '/v1/commerce/api-keys', { name: 'A key' }, a.auth);
    expect(k.status).toBe(201);
    const keyA = (await k.json() as any).id as string;
    // B tries A's objects
    expect((await ctx.callAnon('POST', '/v1/commerce/cancel', { subscription_id: subA }, b.auth)).status).toBe(404);
    expect((await ctx.callAnon('POST', '/v1/commerce/resume', { subscription_id: subA }, b.auth)).status).toBe(404);
    expect((await ctx.callAnon('POST', `/v1/commerce/api-keys/${keyA}/revoke`, undefined, b.auth)).status).toBe(404);
    const meB = await (await ctx.callAnon('GET', '/v1/commerce/me', undefined, b.auth)).json() as any;
    expect(meB.subscriptions).toEqual([]);
    expect(meB.entitlements).toEqual([]);
    const keysB = await (await ctx.callAnon('GET', '/v1/commerce/api-keys', undefined, b.auth)).json() as any;
    expect(keysB.keys).toEqual([]);
    // nothing changed for A
    expect((await ctx.db.query<any>('SELECT cancel_at_period_end FROM account_subscriptions WHERE id = $1', [subA])).rows[0].cancel_at_period_end).toBe(false);
    expect((await ctx.db.query<any>('SELECT revoked_at FROM api_keys WHERE id = $1', [keyA])).rows[0].revoked_at).toBeNull();
    // A can act on its own subscription
    expect((await ctx.callAnon('POST', '/v1/commerce/cancel', { subscription_id: subA }, a.auth)).status).toBe(200);
    // extra fields and wrong types are refused (strict schemas)
    expect((await ctx.callAnon('POST', '/v1/commerce/cancel', { subscription_id: subA, account_id: b.id }, a.auth)).status).toBe(400);
    expect((await ctx.callAnon('POST', '/v1/commerce/cancel', { subscription_id: `${subA} OR 1=1` }, a.auth)).status).toBe(400);
  });

  it('licence claim: only an address of exactly the licence\'s domain gets a seat (no look-alike or subdomain), one answer for every refusal', async () => {
    const ctx = await setup();   // its own database: five sign-ins (the sign-in limit is five a minute per address)
    const org = (await ctx.db.query<{ id: string }>(`INSERT INTO commerce_organisations (name, segment, created_by) VALUES ('University of Example', 'academic', 'test') RETURNING id`)).rows[0]!.id;
    const product = (await ctx.db.query<{ id: string }>(`SELECT id FROM commerce_products ORDER BY key LIMIT 1`)).rows[0]!.id;
    await ctx.db.query(`INSERT INTO commerce_licences (reference, organisation_id, product_id, entitlements, seats, domain, auto_join, starts_on, ends_on, status, terms, created_by)
      VALUES ('LIC-2026-0042', $1, $2, '{api_access}', 5, 'uni-example.edu', true, current_date - 1, current_date + 300, 'active', '{"datasets": []}'::jsonb, 'test')`, [org, product]);
    const answers: { status: number; body: any }[] = [];
    for (const email of ['x@evil-uni-example.edu', 'x@uni-example.edu.evil.org', 'x@cs.uni-example.edu', 'x@uniexample.edu']) {
      const r = await reader(ctx, email, false);
      const res = await ctx.callAnon('POST', '/v1/commerce/licences/claim', { licence: 'LIC-2026-0042' }, r.auth);
      answers.push({ status: res.status, body: await res.json() });
    }
    const unknown = await reader(ctx, 'y@uni-example.edu', false);
    const none = await ctx.callAnon('POST', '/v1/commerce/licences/claim', { licence: 'LIC-2026-9999' }, unknown.auth);
    answers.push({ status: none.status, body: await none.json() });
    for (const a of answers) expect(a).toEqual({ status: 403, body: { error: 'not_eligible', message: 'This licence is not open to your account.' } });
    const ok = await ctx.callAnon('POST', '/v1/commerce/licences/claim', { licence: 'LIC-2026-0042' }, unknown.auth);
    expect(ok.status).toBe(200);
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM commerce_licence_seats WHERE released_at IS NULL`)).rows[0].n).toBe(1);
  });
});

describe('public API: injection and oversized requests never reach the database as SQL or as unbounded work', () => {
  it('every described GET with query parameters answers without a server error to SQL meta-characters, huge numbers and long strings', async () => {
    const ctx = await setup();
    const PAYLOADS = [`' OR 1=1--`, `1; DROP TABLE obs_records; --`, `%' UNION SELECT password_hash FROM staff_users --`, '\\x00', '9'.repeat(40), '-1', 'x'.repeat(5000), '{"$gt":""}'];
    const bad: string[] = [];
    for (const o of operations()) {
      if (o.method !== 'get' || o.path.includes('{') || !o.query?.length || DOWNLOADS[o.path] || /export|\.zip|\.xlsx|\.csv|dataset\/download/.test(o.path)) continue;
      for (const prm of o.query) for (const v of PAYLOADS) {
        const res = await ctx.call('GET', `${o.path}?${encodeURIComponent(prm.name)}=${encodeURIComponent(v)}`);
        if (res.status >= 500) bad.push(`${o.path}?${prm.name}=${v.slice(0, 30)} → ${res.status}`);
        await res.arrayBuffer();
      }
    }
    expect(bad).toEqual([]);
    // the tables are all still there
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM staff_users`)).rows[0].n).toBeGreaterThanOrEqual(0);
  }, 600_000);

  it('page sizes are capped by the server (search, graph entities, dataset records)', async () => {
    const ctx = await setup();
    const s = await ctx.call('GET', '/v1/search?q=ai&page_size=100000');
    expect(s.status).toBe(400);
    const g = await (await ctx.call('GET', '/v1/graph/entities?pageSize=999999')).json() as any;
    expect(g.pageSize).toBeLessThanOrEqual(100);
    const r = await ctx.call('GET', '/v1/enforcement/records?pageSize=999999');
    expect(r.status === 400 || ((await r.json()) as any).pageSize <= 100).toBe(true);
  });
});

describe('frontends: no secret and no payment key in any site or admin file (sources and built bundles)', () => {
  const PATTERNS: [string, RegExp][] = [
    ['Stripe secret or restricted key', /\b(sk|rk)_(live|test)_[A-Za-z0-9]{8,}/],
    ['Stripe webhook secret', /\bwhsec_[A-Za-z0-9]{8,}/],
    ['Anthropic key', /\bsk-ant-[A-Za-z0-9_-]{10,}/],
    ['OpenAI key', /\bsk-(proj-)?[A-Za-z0-9]{20,}/],
    ['private key block', /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/],
    ['server-only variable name', /\b(STRIPE_SECRET_KEY|STRIPE_WEBHOOK_SECRET|HASH_SECRET|REPORT_ENCRYPTION_KEYS|CONFIG_SECRETS_KEY|STAFF_TOTP_KEYS|DATABASE_URL)\b/],
  ];
  const walk = (d: string, out: string[] = []): string[] => {
    if (!fs.existsSync(d)) return out;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p, out);
      else if (/\.(js|mjs|jsx|ts|tsx|astro|html|json|css|txt)$/.test(e.name) && fs.statSync(p).size < 8_000_000) out.push(p);
    }
    return out;
  };
  it('site/ and admin/ (src, public, dist, app-dist)', () => {
    const files = ['site/src', 'site/public', 'site/dist', 'site/app-dist', 'admin/src', 'admin/dist', 'admin/public'].flatMap((d) => walk(path.join(project, d)));
    expect(files.length).toBeGreaterThan(50);
    const hits: string[] = [];
    for (const f of files) {
      const t = fs.readFileSync(f, 'utf8');
      // The admin's configuration centre names the server variables (never their values); only the site must not.
      for (const [name, re] of PATTERNS) if ((name !== 'server-only variable name' || f.includes(`${path.sep}site${path.sep}`)) && re.test(t)) hits.push(`${path.relative(project, f)}: ${name}`);
    }
    expect(hits).toEqual([]);
  });

  it('the Stripe redirect allow-list of the site accepts only https Stripe hosts', async () => {
    const { safeStripeUrl } = await import(path.join(project, 'site/src/components/account/format.js')) as { safeStripeUrl: (u: unknown) => string };
    expect(safeStripeUrl('https://checkout.stripe.com/c/pay/cs_test_1')).toBe('https://checkout.stripe.com/c/pay/cs_test_1');
    expect(safeStripeUrl('https://billing.stripe.com/p/session/x')).toBe('https://billing.stripe.com/p/session/x');
    for (const u of ['http://checkout.stripe.com/x', 'https://stripe.com.evil.org/x', 'https://evilstripe.com/x', 'javascript:alert(1)', '//evil.org', 'https://checkout.stripe.com@evil.org/', null, 42])
      expect(safeStripeUrl(u), String(u)).toBe('');
  });

  it('the checkout success and cancel addresses are built on the server from PUBLIC_SITE_URL, never from the request', () => {
    const src = fs.readFileSync(path.join(project, 'api/src/routes/commerce.ts'), 'utf8');
    expect(src).toMatch(/successUrl: `\$\{site\}\/account\/\?checkout=success`/);
    expect(src).toMatch(/cancelUrl: `\$\{site\}\/pricing\/\?checkout=cancelled`/);
    expect(src).toMatch(/returnUrl: `\$\{site\}\/account\/`/);
  });
});
