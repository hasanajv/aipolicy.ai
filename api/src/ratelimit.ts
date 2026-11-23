import type { Db } from './db.js';
import { hmac } from './crypto.js';

// Fixed-window limiter stored in Postgres. The key is an HMAC of (client IP + UTC day), so the
// table never holds an IP address and keys cannot be linked across days. Rows expire after 24 h.
// M8.4: a request with a valid API key has the client key `apikey:<id>` (set by modules/api/middleware.ts, which also
// refuses that form from anywhere else), and every route limit is multiplied by the key's factor registered here.
const FACTORS = new Map<string, number>();
export function setLimitFactor(clientKey: string, factor: number) { FACTORS.set(clientKey, Math.max(1, Math.floor(factor))); }

export async function hit(db: Db, secret: Buffer, bucket: string, clientKey: string, limit: number, windowMinutes: number): Promise<boolean> {
  limit *= FACTORS.get(clientKey) ?? 1;
  const day = new Date().toISOString().slice(0, 10);
  const keyHash = hmac(secret, `${bucket}|${clientKey}|${day}`);
  const windowStart = new Date(Math.floor(Date.now() / (windowMinutes * 60_000)) * windowMinutes * 60_000);
  const { rows } = await db.query<{ hits: number }>(
    `INSERT INTO rate_limits (bucket, key_hash, window_start, hits) VALUES ($1, $2, $3, 1)
     ON CONFLICT (bucket, key_hash, window_start) DO UPDATE SET hits = rate_limits.hits + 1
     RETURNING hits`,
    [bucket, keyHash, windowStart.toISOString()],
  );
  return (rows[0]?.hits ?? 0) <= limit;
}
