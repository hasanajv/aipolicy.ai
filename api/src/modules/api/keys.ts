// M8.4 — optional API keys for restricted or high-volume use of the public API (docs/API.md §4; migration 170).
//
//   * Anonymous access is unchanged. A request WITHOUT the `X-API-Key` header is served exactly as before.
//   * A key is issued by an administrator (admin/api-access.ts). It is shown once; only its SHA-256 hash is stored, with a
//     short prefix ("aip_" + 8 characters) so people can tell keys apart. Keys have 256 bits of randomness, so a plain
//     hash is enough (no secret pepper that a key rotation would break).
//   * A request WITH a key that is unknown, revoked or expired is refused (401 `invalid_api_key`): a mistyped key must not
//     silently fall back to anonymous limits. The three cases answer alike, so the answer says nothing about a key.
//   * Per key: a ceiling of requests per minute over the whole API (429 `rate_limited`, `limit: "api_key"`), and the
//     routes' own per-client limits counted per key instead of per address, times the key's multiplier.
//   * Nothing about the caller's address is stored. last_used_at is written at most once a minute per key.
import crypto from 'node:crypto';
import type { Db } from '../../db.js';

export const API_KEY_HEADER = 'X-API-Key';
const KEY_RE = /^aip_[A-Za-z0-9_-]{8}[A-Za-z0-9_-]{35}$/;

export const hashApiKey = (key: string) => crypto.createHash('sha256').update(`aipolicy-api-key|${key}`).digest('hex');

/** A new key: the value to show once, its prefix and its hash (the only parts stored). */
export function newApiKey(): { key: string; prefix: string; hash: string } {
  const key = `aip_${crypto.randomBytes(32).toString('base64url').slice(0, 43)}`;
  return { key, prefix: key.slice(0, 12), hash: hashApiKey(key) };
}

export const looksLikeApiKey = (v: string) => KEY_RE.test(v);

export interface ActiveKey { id: string; requests_per_minute: number; route_limit_multiplier: number; last_used_at: string | null }

/** The active key with this value, or null (unknown, revoked or expired). */
export async function findActiveKey(db: Pick<Db, 'query'>, key: string): Promise<ActiveKey | null> {
  if (!looksLikeApiKey(key)) return null;
  const r = (await db.query<ActiveKey>(`SELECT id, requests_per_minute, route_limit_multiplier, last_used_at FROM api_keys
     WHERE key_hash = $1 AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > now())`, [hashApiKey(key)])).rows[0];
  return r ?? null;
}

export async function touchKey(db: Pick<Db, 'query'>, k: ActiveKey): Promise<void> {
  if (k.last_used_at && Date.now() - new Date(k.last_used_at).getTime() < 60_000) return;
  await db.query(`UPDATE api_keys SET last_used_at = now() WHERE id = $1 AND (last_used_at IS NULL OR last_used_at < now() - interval '1 minute')`, [k.id]);
}

export type KeyStatus = 'active' | 'revoked' | 'expired';
export const keyStatus = (k: { revoked_at: unknown; expires_at: unknown }, now = Date.now()): KeyStatus =>
  (k.revoked_at ? 'revoked' : k.expires_at && new Date(k.expires_at as string).getTime() <= now ? 'expired' : 'active');
