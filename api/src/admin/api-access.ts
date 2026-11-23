// M8.4 — Settings → Public API: API keys and usage analytics (docs/API.md §4–§5), mounted at /admin/api/api-access.
// Area 'config' (Administrators and the Super Administrator): read = config:view, every change = config:edit
// (ROUTE_CAPABILITIES in permissions.ts).
//
//   GET  /api-access/keys                    every key (never its value or hash): status, limits, last use, requests (30 days, total)
//   POST /api-access/keys                    { name, holder?, purpose?, requests_per_minute?, route_limit_multiplier?, expires_at? }
//                                            → the key's value, shown ONCE, and the row
//   PUT  /api-access/keys/:id/limits         { requests_per_minute?, route_limit_multiplier?, expires_at? } (an active key)
//   POST /api-access/keys/:id/revoke         { reason? } — permanent
//   GET  /api-access/usage?days=&key=        requests per endpoint and day, per key (key = a key id or "anonymous")
//   GET  /api-access/overview                what the page shows on top: the OpenAPI description's size, the rules, the anonymous limits
// Every change is written to the activity log (admin_audit) with the key's prefix, never its value.
import { Hono, type Context } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { keyStatus, newApiKey, API_KEY_HEADER } from '../modules/api/keys.js';
import { usageReport } from '../modules/api/usage.js';
import { buildOpenApi, NOT_DESCRIBED } from '../routes/openapi.js';

const UUID = /^[0-9a-f-]{36}$/i;
const limits = {
  requests_per_minute: z.number().int().min(1).max(100000).optional(),
  route_limit_multiplier: z.number().int().min(1).max(100).optional(),
  expires_at: z.string().datetime({ offset: true }).nullable().optional(),
};
const createSchema = z.object({ name: z.string().trim().min(1).max(120), holder: z.string().trim().max(200).optional(), purpose: z.string().trim().max(1000).optional(), ...limits }).strict();
const limitsSchema = z.object(limits).strict();
const revokeSchema = z.object({ reason: z.string().trim().max(300).optional() }).strict();

const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);

export function apiAccessAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const staff = (c: Context<AdminEnv>) => c.get('staff');

  const keyRows = async (where = 'true', params: unknown[] = []) => (await db.query<any>(`SELECT k.id, k.name, k.holder, k.purpose, k.prefix, k.requests_per_minute, k.route_limit_multiplier,
      k.expires_at, k.created_at, k.created_by_name, k.revoked_at, k.revoked_by_name, k.revoke_reason, k.last_used_at,
      coalesce((SELECT sum(u.requests) FROM api_usage_daily u WHERE u.key_id = k.id AND u.day > (now() AT TIME ZONE 'UTC')::date - 30), 0)::bigint AS requests_30d,
      coalesce((SELECT sum(u.requests) FROM api_usage_daily u WHERE u.key_id = k.id), 0)::bigint AS requests_total
    FROM api_keys k WHERE ${where} ORDER BY k.revoked_at IS NOT NULL, k.created_at DESC`, params)).rows.map((r) => ({
    id: r.id, name: r.name, holder: r.holder, purpose: r.purpose, prefix: r.prefix, status: keyStatus(r),
    requests_per_minute: r.requests_per_minute, route_limit_multiplier: r.route_limit_multiplier, expires_at: iso(r.expires_at),
    created_at: iso(r.created_at), created_by: r.created_by_name, revoked_at: iso(r.revoked_at), revoked_by: r.revoked_by_name, revoke_reason: r.revoke_reason,
    last_used_at: iso(r.last_used_at), requests_30d: Number(r.requests_30d), requests_total: Number(r.requests_total),
  }));

  app.get('/overview', async (c) => {
    await deps.usage?.flush();
    const spec = buildOpenApi(deps.cfg.publicApiUrl) as { paths: Record<string, Record<string, unknown>>; info: { version: string } };
    const operations = Object.values(spec.paths).reduce((n, p) => n + Object.keys(p).length, 0);
    return c.json({
      openapi: { url: '/v1/openapi.json', version: spec.info.version, paths: Object.keys(spec.paths).length, operations, not_described: NOT_DESCRIBED.map((x) => x.reason) },
      header: API_KEY_HEADER,
      rules: [
        'Anonymous access needs no key and is unchanged; a key is optional.',
        'A key is shown once, when it is issued. Only its hash is stored; a lost key is revoked and a new one issued.',
        'Per key: a ceiling of requests per minute over the whole API, and every route\'s own limit counted per key, times the multiplier.',
        'A request with an unknown, revoked or expired key is refused; it does not fall back to anonymous access.',
        'Bulk downloads still need a reader account; a key does not replace it.',
        'Usage is counted per day, method, route pattern and key. No IP address, user agent, reader account or query is stored.',
      ],
    });
  });

  app.get('/keys', async (c) => {
    await deps.usage?.flush();
    return c.json({ items: await keyRows() });
  });

  app.post('/keys', async (c) => {
    const b = createSchema.safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid', message: b.error.issues[0]?.message }, 400);
    if (b.data.expires_at && new Date(b.data.expires_at).getTime() <= Date.now()) return c.json({ error: 'invalid', message: 'The expiry date must be in the future.' }, 400);
    const k = newApiKey();
    const id = (await db.query<{ id: string }>(`INSERT INTO api_keys (name, holder, purpose, prefix, key_hash, requests_per_minute, route_limit_multiplier, expires_at, created_by, created_by_name)
      VALUES ($1, $2, $3, $4, $5, coalesce($6, 600), coalesce($7, 10), $8, $9, $10) RETURNING id`,
    [b.data.name, b.data.holder || null, b.data.purpose || null, k.prefix, k.hash, b.data.requests_per_minute ?? null, b.data.route_limit_multiplier ?? null, b.data.expires_at ?? null, staff(c).id, staff(c).name])).rows[0]!.id;
    await audit(deps, staff(c), 'api_key.issue', id, { prefix: k.prefix, name: b.data.name });
    return c.json({ key: k.key, note: 'Shown once. Only its hash is stored.', item: (await keyRows('k.id = $1', [id]))[0] }, 201);
  });

  app.put('/keys/:id/limits', async (c) => {
    const id = c.req.param('id');
    if (!UUID.test(id)) return c.json({ error: 'not_found' }, 404);
    const b = limitsSchema.safeParse(await readJson(c));
    if (!b.success || !Object.keys(b.data).length) return c.json({ error: 'invalid', message: b.success ? 'Nothing to change.' : b.error.issues[0]?.message }, 400);
    const cur = (await db.query<any>(`SELECT requests_per_minute, route_limit_multiplier, expires_at, revoked_at, prefix FROM api_keys WHERE id = $1`, [id])).rows[0];
    if (!cur) return c.json({ error: 'not_found' }, 404);
    if (cur.revoked_at) return c.json({ error: 'revoked', message: 'A revoked key cannot be changed.' }, 409);
    const next = { requests_per_minute: b.data.requests_per_minute ?? cur.requests_per_minute, route_limit_multiplier: b.data.route_limit_multiplier ?? cur.route_limit_multiplier,
      expires_at: b.data.expires_at === undefined ? iso(cur.expires_at) : b.data.expires_at };
    await db.query(`UPDATE api_keys SET requests_per_minute = $2, route_limit_multiplier = $3, expires_at = $4 WHERE id = $1`, [id, next.requests_per_minute, next.route_limit_multiplier, next.expires_at]);
    await audit(deps, staff(c), 'api_key.limits', id, { prefix: cur.prefix, before: { requests_per_minute: cur.requests_per_minute, route_limit_multiplier: cur.route_limit_multiplier, expires_at: iso(cur.expires_at) }, after: next });
    return c.json({ item: (await keyRows('k.id = $1', [id]))[0] });
  });

  app.post('/keys/:id/revoke', async (c) => {
    const id = c.req.param('id');
    if (!UUID.test(id)) return c.json({ error: 'not_found' }, 404);
    const b = revokeSchema.safeParse((await readJson(c)) ?? {});
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const r = (await db.query<{ prefix: string }>(`UPDATE api_keys SET revoked_at = now(), revoked_by = $2, revoked_by_name = $3, revoke_reason = $4 WHERE id = $1 AND revoked_at IS NULL RETURNING prefix`,
      [id, staff(c).id, staff(c).name, b.data.reason || null])).rows[0];
    if (!r) {
      const exists = (await db.query('SELECT 1 FROM api_keys WHERE id = $1', [id])).rows.length;
      return exists ? c.json({ error: 'revoked', message: 'The key was already revoked.' }, 409) : c.json({ error: 'not_found' }, 404);
    }
    await audit(deps, staff(c), 'api_key.revoke', id, { prefix: r.prefix, reason: b.data.reason || null });
    return c.json({ item: (await keyRows('k.id = $1', [id]))[0] });
  });

  app.get('/usage', async (c) => {
    await deps.usage?.flush();
    const key = c.req.query('key');
    if (key && key !== 'anonymous' && !UUID.test(key)) return c.json({ error: 'invalid', field: 'key' }, 400);
    const days = Number(c.req.query('days') ?? 30);
    if (!Number.isFinite(days) || days < 1 || days > 366) return c.json({ error: 'invalid', field: 'days' }, 400);
    return c.json(await usageReport(db, { days, keyId: key || null }));
  });

  return app;
}
