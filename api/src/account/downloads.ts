// Bulk data downloads need a free reader account.
//
// The files of the three public databases (CSV and JSON exports, Excel datasets) are served only to a signed-in
// reader. Everything else stays public: pages, lists, search and the per-record JSON.
//
// Two ways to prove the reader, checked by ONE middleware (requireReader) that app.ts puts in front of every path
// in DOWNLOADS:
//   1. `Authorization: Bearer <session token>`, exactly as the account routes (findReader below is their lookup).
//   2. `?ticket=…`: a short-lived, single-purpose ticket, so that a large file can be fetched by a plain link
//      (a browser navigation cannot send the Authorization header). A signed-in reader asks for one with
//      POST /v1/account/download-ticket. The ticket is an HMAC (HASH_SECRET) over the reader id, the exact path and
//      query, and an expiry two minutes ahead. Nothing is stored; it stops working by itself. A ticket for one file
//      or one filter does not open another, and it dies with the account.
//
// Every download that is served is recorded in reader_downloads (migration 039): reader, database, format, filters,
// time. No IP address. Tickets and tokens are never logged. Formats: csv, json, xlsx and, since migration 215, r (the
// "Download for R" ZIP: data, labelled base-R script, codebook, README, checksums; modules/publishing/r-package.ts).
import crypto from 'node:crypto';
import type { Context, MiddlewareHandler } from 'hono';
import type { Deps, Env } from '../app.js';
import { hmac } from '../crypto.js';
import { hit } from '../ratelimit.js';
import { OBSERVATORY_DEFS } from '../modules/datasets/index.js';
import { log } from '../core/log.js';

export type Reader = { id: string; email_enc: unknown | null; phone_enc: unknown | null; alert_frequency: string; created_at: string; tokenHash: string };

/** How a session token is stored: only as this keyed hash. */
export const readerSessionHash = (secret: Buffer, token: string) => hmac(secret, `reader-session|${token}`);

/** The signed-in reader of a request (`Authorization: Bearer …`), or null. Used by the account routes and by downloads. */
export async function findReader(deps: Pick<Deps, 'db' | 'cfg'>, authorization: string | undefined): Promise<Reader | null> {
  const m = /^Bearer ([A-Za-z0-9_-]{20,200})$/.exec(authorization ?? '');
  if (!m) return null;
  const h = readerSessionHash(deps.cfg.hashSecret, m[1]!);
  const u = (await deps.db.query<Omit<Reader, 'tokenHash'> & { stale: boolean }>(
    `SELECT u.id, u.email_enc, u.phone_enc, u.alert_frequency, u.created_at, s.last_seen_at < now() - interval '1 hour' AS stale
       FROM reader_sessions s JOIN reader_users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > now() AND u.deleted_at IS NULL`, [h])).rows[0];
  if (!u) return null;
  if (u.stale) await deps.db.query('UPDATE reader_sessions SET last_seen_at = now() WHERE token_hash = $1', [h]);
  const { stale: _stale, ...reader } = u;
  return { ...reader, tokenHash: h };
}

// ------------------------------------------------------------------ the gated files
type Format = 'csv' | 'json' | 'xlsx' | 'r';
type Download = { database: 'intel' | 'algorithms' | 'incidents' | 'enforcement' | 'governance-implementation' | 'bias-registry'; format: Format | ((q: URLSearchParams) => Format) };
/** Every bulk download of the public API. A path that is not listed here is not gated and cannot get a ticket. */
export const DOWNLOADS: Record<string, Download> = {
  '/v1/intel/export.csv': { database: 'intel', format: 'csv' },
  '/v1/intel/export.json': { database: 'intel', format: 'json' },
  '/v1/intel/export.r.zip': { database: 'intel', format: 'r' },
  '/v1/intel/institutions/export.json': { database: 'intel', format: 'json' },
  '/v1/intel/dataset/download': { database: 'intel', format: (q) => (q.get('format') === 'csv' ? 'csv' : 'xlsx') },
  '/v1/algorithms/export.csv': { database: 'algorithms', format: 'csv' },
  '/v1/algorithms/export.json': { database: 'algorithms', format: 'json' },
  '/v1/algorithms/export.r.zip': { database: 'algorithms', format: 'r' },
  '/v1/algorithms/dataset': { database: 'algorithms', format: 'xlsx' },
  '/v1/incidents/export.csv': { database: 'incidents', format: 'csv' },
  '/v1/incidents/export.json': { database: 'incidents', format: 'json' },
  '/v1/incidents/export.r.zip': { database: 'incidents', format: 'r' },
  '/v1/incidents/dataset': { database: 'incidents', format: 'xlsx' },
  // Observatories on the shared scaffold (M3.0): reader_downloads.database is the dataset id (migration 066).
  ...Object.fromEntries(OBSERVATORY_DEFS.flatMap((d) => (['csv', 'xlsx', 'json', 'r.zip'] as const).map((f) =>
    [`${d.apiPath}/export.${f}`, { database: d.dataset as 'enforcement', format: f === 'r.zip' ? 'r' as const : f }]))),
  // The AI Governance Implementation Observatory (not on the scaffold; migration 146): its codebook and its confirmed
  // observations, each as CSV, Excel, JSON and R.
  ...Object.fromEntries((['codebook', 'observations'] as const).flatMap((t) => (['csv', 'xlsx', 'json', 'r.zip'] as const).map((f) =>
    [`/v1/governance-implementation/${t}.${f}`, { database: 'governance-implementation' as const, format: f === 'r.zip' ? 'r' as const : f }]))),
  // The Bias Registry: only its published aggregate tables (the same figures as /v1/registry/stats, never a report),
  // and only once the publication threshold is reached (migration 215).
  ...Object.fromEntries((['csv', 'xlsx', 'json', 'r.zip'] as const).map((f) => [`/v1/registry/aggregates.${f}`, { database: 'bias-registry' as const, format: f === 'r.zip' ? 'r' as const : f }])),
};

export const TICKET_SECONDS = 120;
const TICKET = /^([0-9a-f-]{36})\.(\d{10})\.([A-Za-z0-9_-]{43})$/;
// The query in a fixed order, without the ticket itself: what a ticket is bound to.
const canonical = (q: URLSearchParams) => {
  const pairs = [...q.entries()].filter(([k]) => k !== 'ticket').sort(([a, x], [b, y]) => (a === b ? (x < y ? -1 : x > y ? 1 : 0) : a < b ? -1 : 1));
  return new URLSearchParams(pairs).toString();
};
const sign = (secret: Buffer, readerId: string, exp: number, path: string, query: string) => hmac(secret, `download-ticket|${readerId}|${exp}|${path}?${query}`);

/**
 * A ticket address for one download: the given path and query plus `ticket=…`. Returns null when the path is not
 * one of DOWNLOADS. `target` is a path on this API with its query, e.g. "/v1/intel/export.csv?country=DE".
 */
export function ticketUrl(secret: Buffer, readerId: string, target: string, now = Date.now()): string | null {
  let u: URL;
  try { u = new URL(target, 'http://api.invalid'); } catch { return null; }
  if (u.host !== 'api.invalid' || !target.startsWith('/') || !DOWNLOADS[u.pathname]) return null;
  const query = canonical(u.searchParams);
  const exp = Math.floor(now / 1000) + TICKET_SECONDS;
  return `${u.pathname}?${query ? `${query}&` : ''}ticket=${readerId}.${exp}.${sign(secret, readerId, exp, u.pathname, query)}`;
}

/** The reader id a ticket was issued to, when it is genuine, unexpired and for exactly this path and query. */
function ticketReader(secret: Buffer, ticket: string, path: string, q: URLSearchParams, now = Date.now()): string | null {
  const m = TICKET.exec(ticket);
  if (!m) return null;
  const [, readerId, exp, sig] = m as unknown as [string, string, string, string];
  const want = Buffer.from(sign(secret, readerId, Number(exp), path, canonical(q)));
  const got = Buffer.from(sig);
  if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) return null;
  if (Number(exp) * 1000 <= now) return null;
  return readerId;
}

/**
 * In front of every bulk download: 401 `sign_in_required` unless the request carries a reader session or a valid
 * ticket. Limits each reader, keeps the file out of shared caches, and records a download that was served.
 */
export function requireReader(deps: Deps): MiddlewareHandler<Env> {
  const { db, cfg } = deps;
  const refuse = (c: Context<Env>) => c.json({ error: 'sign_in_required' }, 401);
  return async (c, next) => {
    if (c.req.method === 'OPTIONS') return next();
    const url = new URL(c.req.url);
    const spec = DOWNLOADS[url.pathname];
    if (!spec) return next();
    let readerId = (await findReader(deps, c.req.header('authorization')))?.id ?? null;
    if (!readerId) {
      const ticket = url.searchParams.get('ticket');
      const id = ticket ? ticketReader(cfg.hashSecret, ticket, url.pathname, url.searchParams) : null;
      // The ticket outlives neither the account nor its closure.
      if (id && (await db.query('SELECT 1 FROM reader_users WHERE id = $1 AND deleted_at IS NULL', [id])).rows.length) readerId = id;
    }
    if (!readerId) return refuse(c);
    // Per reader, wherever they connect from (the routes keep their own per-address limits as well).
    if (!(await hit(db, cfg.hashSecret, 'reader-download', readerId, 60, 60))) return c.json({ error: 'rate_limited' }, 429);
    await next();
    // Never from a shared cache: the next person asking for the same address may not be signed in.
    c.res.headers.set('Cache-Control', 'private, no-store');
    c.res.headers.append('Vary', 'Authorization');
    if (c.res.status === 200 && c.req.method === 'GET') {
      const filters = Object.fromEntries([...url.searchParams.entries()].filter(([k, v]) => k !== 'ticket' && v).slice(0, 30).map(([k, v]) => [k.slice(0, 40), v.slice(0, 120)]));
      const format = typeof spec.format === 'function' ? spec.format(url.searchParams) : spec.format;
      try {
        await db.query('INSERT INTO reader_downloads (user_id, database, format, filters) VALUES ($1, $2, $3, $4::jsonb)', [readerId, spec.database, format, JSON.stringify(filters)]);
      } catch (e) {
        log('error', 'download not recorded', { component: 'downloads', error: (e as Error).name });   // the reader still gets the file
      }
    }
  };
}
