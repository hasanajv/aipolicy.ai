// API access for paying customers (docs/COMMERCE.md §9). Builds on the public API keys of M8.4 (modules/api/keys.ts,
// migration 170): keys stay hashed at rest (SHA-256), are shown once, have per-key rate limits and are revoked, never
// deleted. Phase 6 adds:
//   * scopes: 'premium' opens the premium endpoints;
//   * an owner: a reader account (self-service, while it holds api_access) or a CRM organisation (licence with api_access);
//   * the premium gate: a request to a PREMIUM endpoint needs an active key with the 'premium' scope whose owner holds the
//     api_access entitlement NOW (a lapsed, refunded or suspended plan closes the endpoints at once, without revoking).
// Which endpoints are premium is the owner's decision. Default: NONE of the existing public endpoints. Built in as
// premium is only the new GET /v1/commerce/api/plan (what the key may do). The owner may list path prefixes in the
// commerce settings (premium_endpoints); the public pages of the site never send keys, so nothing existing breaks
// unless the owner chooses to gate a path.
import type { MiddlewareHandler } from 'hono';
import type { Deps, Env } from '../app.js';
import { readSettings } from './catalogue.js';
import { hasEntitlement, organisationHasEntitlement } from '../account/entitlements.js';

export const BUILT_IN_PREMIUM = ['/v1/commerce/api/plan'];

let cache: { at: number; prefixes: string[]; db: unknown } | null = null;
export const clearPremiumCache = () => { cache = null; };
async function premiumPrefixes(db: Deps['db']): Promise<string[]> {
  if (cache && cache.db === db && Date.now() - cache.at < 15_000) return cache.prefixes;
  const prefixes = [...BUILT_IN_PREMIUM, ...(await readSettings(db)).premium_endpoints];
  cache = { at: Date.now(), prefixes, db };
  return prefixes;
}
export const isPremiumPath = (path: string, prefixes: string[]) => prefixes.some((p) => path === p || path.startsWith(p.endsWith('/') ? p : `${p}/`));

/** Whether the key's owner holds api_access now (a key without an owner never opens a premium endpoint). */
export async function keyEntitled(db: Deps['db'], keyId: string): Promise<{ ok: boolean; scopes: string[]; owner: 'account' | 'organisation' | null }> {
  const k = (await db.query<{ scopes: string[]; account_id: string | null; organisation_id: string | null }>('SELECT scopes, account_id, organisation_id FROM api_keys WHERE id = $1', [keyId])).rows[0];
  if (!k) return { ok: false, scopes: [], owner: null };
  const owner = k.account_id ? 'account' as const : k.organisation_id ? 'organisation' as const : null;
  const ok = k.scopes.includes('premium') && (k.account_id ? await hasEntitlement(db, k.account_id, 'api_access') : await organisationHasEntitlement(db, k.organisation_id, 'api_access'));
  return { ok, scopes: k.scopes, owner };
}

/** Mounted after apiKeys() on /v1/*: refuses a premium path without an entitled premium key (402 api_plan_required). */
export function premiumGate(deps: Pick<Deps, 'db'>): MiddlewareHandler<Env> {
  return async (c, next) => {
    if (c.req.method === 'OPTIONS') return next();
    const prefixes = await premiumPrefixes(deps.db);
    if (!isPremiumPath(c.req.path, prefixes)) return next();
    const keyId = c.get('apiKeyId');
    if (!keyId) return c.json({ error: 'api_key_required', message: 'This endpoint needs an API key with API access.' }, 401);
    const e = await keyEntitled(deps.db, keyId);
    if (!e.ok) return c.json({ error: 'api_plan_required', message: 'This API key has no active API access plan.' }, 402);
    await next();
  };
}
