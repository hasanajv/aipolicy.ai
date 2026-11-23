// M8.4 — API usage analytics (docs/API.md §5; migration 170, api_usage_daily).
//
// Counted per UTC day, method, route PATTERN (e.g. /v1/enforcement/records/:id — never the address as sent, its query or
// any value in it) and API key (none = anonymous). Nothing else: no IP address, no hash of one, no user agent, no reader
// account, no referrer. Health and readiness polls are not counted (an uptime monitor would drown everything else).
//
// Requests are added up in memory and written in one statement at most every FLUSH_MS (or when the buffer is large), so a
// request never waits for an analytics write. The admin view flushes first. A write that fails is dropped (analytics are
// not worth an error for a reader) and reported once in the log.
import type { Db } from '../../db.js';
import { log } from '../../core/log.js';

const FLUSH_MS = 30_000;
const MAX_ENTRIES = 500;
export const NOT_COUNTED = new Set(['/v1/health', '/v1/ready']);

interface Entry { day: string; method: string; route: string; keyId: string | null; requests: number; client: number; limited: number; server: number }

export class UsageRecorder {
  private buf = new Map<string, Entry>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private warned = false;
  constructor(private db: Pick<Db, 'query'>) {}

  record(method: string, route: string, keyId: string | null, status: number, now = new Date()) {
    if (NOT_COUNTED.has(route) || method === 'OPTIONS') return;
    const day = now.toISOString().slice(0, 10);
    const k = `${day}|${method}|${route}|${keyId ?? ''}`;
    let e = this.buf.get(k);
    if (!e) { e = { day, method, route, keyId, requests: 0, client: 0, limited: 0, server: 0 }; this.buf.set(k, e); }
    e.requests++;
    if (status === 429) e.limited++; else if (status >= 500) e.server++; else if (status >= 400) e.client++;
    if (this.buf.size >= MAX_ENTRIES) void this.flush();
    else if (!this.timer) { this.timer = setTimeout(() => { this.timer = null; void this.flush(); }, FLUSH_MS); this.timer.unref?.(); }
  }

  /** Writes what is buffered. Safe to call at any time (the admin view calls it before reading). */
  async flush(): Promise<number> {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    if (!this.buf.size) return 0;
    const rows = [...this.buf.values()];
    this.buf = new Map();
    try {
      await this.db.query(`INSERT INTO api_usage_daily (day, method, route, key_id, requests, client_errors, rate_limited, server_errors)
        SELECT * FROM unnest($1::date[], $2::text[], $3::text[], $4::uuid[], $5::bigint[], $6::bigint[], $7::bigint[], $8::bigint[])
        ON CONFLICT ON CONSTRAINT api_usage_daily_one_row DO UPDATE SET requests = api_usage_daily.requests + EXCLUDED.requests,
          client_errors = api_usage_daily.client_errors + EXCLUDED.client_errors, rate_limited = api_usage_daily.rate_limited + EXCLUDED.rate_limited,
          server_errors = api_usage_daily.server_errors + EXCLUDED.server_errors`,
      [rows.map((r) => r.day), rows.map((r) => r.method), rows.map((r) => r.route), rows.map((r) => r.keyId), rows.map((r) => r.requests),
        rows.map((r) => r.client), rows.map((r) => r.limited), rows.map((r) => r.server)]);
      return rows.length;
    } catch (e) {
      if (!this.warned) { this.warned = true; log('warn', 'api usage not recorded', { error: (e as Error).name }); }
      return 0;
    }
  }
}

/** The route pattern as counted: a /v1 or /v2 pattern, else "(no route)" (an address that matched no route). */
export function countedRoute(pattern: string | undefined | null): string {
  if (!pattern || !/^\/v[12]\//.test(pattern) || pattern.includes('*') || pattern.length > 200) return '(no route)';
  return pattern;
}

export interface UsageQuery { days: number; keyId?: string | 'anonymous' | null }

/** The admin report: per day, per endpoint, per key, and per endpoint and day — counts only. */
export async function usageReport(db: Pick<Db, 'query'>, q: UsageQuery) {
  const days = Math.max(1, Math.min(366, Math.floor(q.days) || 30));
  const params: unknown[] = [days];
  let keyCond = '';
  if (q.keyId === 'anonymous') keyCond = ' AND u.key_id IS NULL';
  else if (q.keyId) { params.push(q.keyId); keyCond = ` AND u.key_id = $2::uuid`; }
  const where = `u.day > (now() AT TIME ZONE 'UTC')::date - $1::int${keyCond}`;
  const sums = `sum(u.requests)::bigint AS requests, sum(u.client_errors)::bigint AS client_errors, sum(u.rate_limited)::bigint AS rate_limited, sum(u.server_errors)::bigint AS server_errors`;
  const n = (r: any) => ({ requests: Number(r.requests), client_errors: Number(r.client_errors), rate_limited: Number(r.rate_limited), server_errors: Number(r.server_errors) });
  const totals = (await db.query<any>(`SELECT ${sums} FROM api_usage_daily u WHERE ${where}`, params)).rows[0];
  const byDay = (await db.query<any>(`SELECT to_char(u.day, 'YYYY-MM-DD') AS day, ${sums} FROM api_usage_daily u WHERE ${where} GROUP BY u.day ORDER BY u.day`, params)).rows;
  const byEndpoint = (await db.query<any>(`SELECT u.method, u.route, ${sums}, count(DISTINCT u.day)::int AS days_used FROM api_usage_daily u WHERE ${where}
    GROUP BY u.method, u.route ORDER BY sum(u.requests) DESC, u.route, u.method LIMIT 500`, params)).rows;
  const byKey = (await db.query<any>(`SELECT u.key_id, k.name, k.prefix, ${sums} FROM api_usage_daily u LEFT JOIN api_keys k ON k.id = u.key_id WHERE ${where}
    GROUP BY u.key_id, k.name, k.prefix ORDER BY sum(u.requests) DESC`, params)).rows;
  const byDayEndpoint = (await db.query<any>(`SELECT to_char(u.day, 'YYYY-MM-DD') AS day, u.method, u.route, ${sums} FROM api_usage_daily u WHERE ${where}
    GROUP BY u.day, u.method, u.route ORDER BY u.day DESC, sum(u.requests) DESC, u.route LIMIT 2000`, params)).rows;
  return {
    days, key: q.keyId ?? null,
    totals: n(totals ?? {}),
    by_day: byDay.map((r) => ({ day: r.day, ...n(r) })),
    by_endpoint: byEndpoint.map((r) => ({ method: r.method, route: r.route, days_used: r.days_used, ...n(r) })),
    by_key: byKey.map((r) => ({ key_id: r.key_id, name: r.key_id ? r.name : null, prefix: r.key_id ? r.prefix : null, anonymous: !r.key_id, ...n(r) })),
    by_day_endpoint: byDayEndpoint.map((r) => ({ day: r.day, method: r.method, route: r.route, ...n(r) })),
    privacy: 'Counts per day, method, route pattern and API key only. No IP address, user agent, reader account or query is stored.',
  };
}
