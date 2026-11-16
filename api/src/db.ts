// Minimal database interface so the app runs on node-postgres in production and on PGlite in tests.
import fs from 'node:fs';
import tls from 'node:tls';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

export interface Db {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
  exec(sql: string): Promise<void>;
  transaction<R>(fn: (tx: Db) => Promise<R>): Promise<R>;
  close(): Promise<void>;
}

// Hosted databases (Supabase and similar) need an encrypted connection checked against their own root certificate.
// DATABASE_SSL_CA: a PEM certificate or a path to one. On Supabase the bundled Supabase root is used automatically;
// the system's public roots are always trusted too (for poolers with public certificates).
const BUNDLED_SUPABASE_CA = fileURLToPath(new URL('../certs/supabase-root-2021.crt', import.meta.url));
export function poolOptions(connectionString: string, env: NodeJS.ProcessEnv = process.env): pg.PoolConfig {
  let host = '';
  try { host = new URL(connectionString).hostname; } catch {}
  const supabase = /(^|\.)supabase\.(co|com|net)$/.test(host);
  const max = Number(env.DATABASE_POOL_MAX) || (supabase ? 5 : 10); // Supabase's pooler allows few connections per project
  const caSetting = env.DATABASE_SSL_CA?.trim() || (supabase ? BUNDLED_SUPABASE_CA : '');
  if (!caSetting) return { connectionString, max };
  const ca = caSetting.includes('BEGIN CERTIFICATE') ? caSetting : fs.readFileSync(caSetting, 'utf8');
  // SSL settings in the address would override these options: drop them, the certificate check below replaces them.
  const u = new URL(connectionString);
  for (const k of ['sslmode', 'sslrootcert', 'sslcert', 'sslkey', 'ssl', 'uselibpqcompat']) u.searchParams.delete(k);
  return { connectionString: u.toString(), max, ssl: { ca: [ca, ...tls.rootCertificates], rejectUnauthorized: true } };
}

export function pgDb(connectionString: string): Db {
  const pool = new pg.Pool(poolOptions(connectionString));
  const wrap = (client: pg.PoolClient | pg.Pool): Db => ({
    query: async (sql, params) => ({ rows: (await client.query(sql, params as unknown[])).rows }),
    exec: async (sql) => { await client.query(sql); },
    transaction: async () => { throw new Error('nested transactions are not supported'); },
    close: async () => {},
  });
  return {
    ...wrap(pool),
    async transaction(fn) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const r = await fn(wrap(client));
        await client.query('COMMIT');
        return r;
      } catch (e) {
        await client.query('ROLLBACK');
        throw e;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}

/** bytea comes back as Buffer (pg) or Uint8Array (PGlite). */
export const toBuffer = (v: unknown): Buffer | null => (v == null ? null : Buffer.from(v as Uint8Array));
