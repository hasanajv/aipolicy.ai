import type { Db } from './db.js';
import { hmac } from './crypto.js';

// Fixed-window limiter stored in Postgres. The key is an HMAC of (client IP + UTC day), so the
// table never holds an IP address and keys cannot be linked across days. Rows expire after 24 h.
export async function hit(db: Db, secret: Buffer, bucket: string, clientKey: string, limit: number, windowMinutes: number): Promise<boolean> {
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
