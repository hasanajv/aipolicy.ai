// M6.4 — source health dashboard (brief §14.3 "source health dashboard"; docs/ADMIN-CONTROL-CENTRE.md §8).
//
//   GET /source-health    ?dataset=&health=&access=&key=waiting&q=&country=&origin=&sort=&page=
//                         per source: last attempt and success, collection attempts and success rate in 30 days
//                         (src_attempts), consecutive failures, robots.txt / terms / licence state, the run-level network
//                         circuit breaker of the collector that reads it, the key it needs (waiting for a key: e.g.
//                         SAM.gov until the api.data.gov key is stored), and why it is not collected; per dataset: the
//                         same summed. Each row links to the source record (#/sources/<id>).
//
// Area "sources" (permissions.ts). Read-only; every figure is read from src_sources, src_attempts, automation_runs and the
// secret STATUS (set or not — never a value) when the page opens. One health state per source, first rule that applies:
//   not_collected   access is not public / free registration (paid, terms, robots.txt, login, technical, scope)
//   waiting_for_key the source needs a key (connector secret or a free account) that is not available yet
//   manual          read by a person (collection manual) or nothing can collect it (collection none)
//   off             switched off
//   failing         switched on, and the last attempt failed (consecutive failures, last error or status error/failed)
//   never           switched on, never a recorded success
//   overdue         last success older than three times its frequency
//   ok              everything else
import { Hono } from 'hono';
import type { Deps } from '../app.js';
import type { AdminEnv } from './auth.js';
import { secretStatus } from '../modules/config/store.js';
import { networkHealth } from '../modules/health/report.js';
import { accessLabel } from '../modules/sources/vocab.js';

const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());
const like = (q: string) => `%${q.replace(/[%_\\]/g, (m) => '\\' + m)}%`;
const PAGE = 50;
export const HEALTH_STATES = {
  failing: 'Failing', waiting_for_key: 'Waiting for a key or account', never: 'No success yet', overdue: 'Overdue', ok: 'Healthy',
  not_collected: 'Not collected', manual: 'Read by a person', off: 'Switched off',
} as const;
/** The run-level network circuit breaker (net-health.ts) applies to these collectors' runs. */
const BREAKER_RUNS: Record<string, string> = { 'algorithm-register': 'algo_runs', 'incident-map': 'im_runs', 'law-and-standards': 'intel_verification_runs' };

const KEY = `nullif(coalesce(s.connector_config->>'secret', s.auth_secret_name), '')`;
const KEY_STATE = `CASE WHEN ${KEY} IS NOT NULL THEN (CASE WHEN ${KEY} = ANY($1::text[]) THEN 'available' ELSE 'missing' END)
  WHEN s.access = 'free_registration' THEN 'account_needed' ELSE 'not_needed' END`;
const FAILING = `(s.consecutive_failures > 0 OR s.last_error IS NOT NULL OR s.last_status IN ('error','failed'))`;
const HEALTH = `CASE WHEN s.access NOT IN ('public','free_registration') THEN 'not_collected'
  WHEN (${KEY_STATE}) IN ('missing','account_needed') THEN 'waiting_for_key'
  WHEN s.collection IN ('manual','none') THEN 'manual'
  WHEN NOT s.enabled THEN 'off'
  WHEN ${FAILING} THEN 'failing'
  WHEN s.last_success_at IS NULL THEN 'never'
  WHEN s.frequency_hours IS NOT NULL AND s.last_success_at < now() - make_interval(hours => 3 * s.frequency_hours) THEN 'overdue'
  ELSE 'ok' END`;
const BASE = `WITH a AS (SELECT source_id, count(*)::int AS n, count(*) FILTER (WHERE ok)::int AS ok, max(started_at) AS last_at,
      (array_agg(error_class ORDER BY started_at DESC))[1] AS last_class
    FROM src_attempts WHERE kind = 'collection' AND started_at > now() - interval '30 days' GROUP BY source_id),
  h AS (SELECT s.*, ${HEALTH} AS health, ${KEY_STATE} AS key_state, ${KEY} AS key_name, coalesce(a.n, 0) AS attempts_30d, coalesce(a.ok, 0) AS ok_30d,
      a.last_at AS last_collection_at, a.last_class FROM src_sources s LEFT JOIN a ON a.source_id = s.id)`;

export interface HealthQuery { dataset?: string; health?: string; access?: string; key?: string; q?: string; country?: string; origin?: string; sort?: string; page?: string }

export function sourceHealthAdmin(deps: Deps) {
  const { db, cfg } = deps;
  const app = new Hono<AdminEnv>();

  app.get('/', async (c) => {
    const q = c.req.query() as HealthQuery;
    const keys = await secretStatus(db, cfg);
    const available = keys.items.filter((k) => k.effective !== 'none').map((k) => k.name);
    const params: unknown[] = [available];
    const p = (v: unknown) => { params.push(v); return `$${params.length}`; };
    const w: string[] = [];
    if (q.dataset && /^[a-z-]{2,40}$/.test(q.dataset)) w.push(`${p(q.dataset)} = ANY(h.datasets)`);
    if (q.health && q.health in HEALTH_STATES) w.push(`h.health = ${p(q.health)}`);
    if (q.access === 'not_collected') w.push(`h.access NOT IN ('public','free_registration')`);
    else if (q.access && /^[a-z_]{3,40}$/.test(q.access)) w.push(`h.access = ${p(q.access)}`);
    if (q.key === 'waiting') w.push(`h.key_state IN ('missing','account_needed')`);
    if (q.country && /^([A-Z]{2}|EU|INT)$/.test(q.country)) w.push(`h.country = ${p(q.country)}`);
    if (q.origin && /^[a-z_]{3,20}$/.test(q.origin)) w.push(`h.origin = ${p(q.origin)}`);
    if (q.q && q.q.trim().length >= 2) {
      const e = `h.name || ' ' || h.id || ' ' || coalesce(h.institution, '') || ' ' || coalesce(h.website, '')`, x = p(like(q.q.trim().slice(0, 100)));
      w.push(`(lower(${e}) LIKE aip_fold(${x}::text) OR (${e} ~ '[^\\x01-\\x7f]' AND aip_fold(${e}) LIKE aip_fold(${x}::text)))`);
    }
    const where = w.length ? `WHERE ${w.join(' AND ')}` : '';
    const page = Math.max(1, Math.min(1000, Number(q.page) || 1));
    const order = q.sort === 'name' ? 'lower(h.name), h.id'
      : q.sort === 'rate' ? `CASE WHEN h.attempts_30d = 0 THEN 2 ELSE 1 END, h.ok_30d::real / greatest(h.attempts_30d, 1), lower(h.name)`
      : q.sort === 'last_attempt' ? 'h.last_attempt_at DESC NULLS LAST, lower(h.name)'
      : `array_position(ARRAY['failing','waiting_for_key','never','overdue','ok','off','manual','not_collected'], h.health), h.consecutive_failures DESC, lower(h.name)`;
    const total = (await db.query<{ n: number }>(`${BASE} SELECT count(*)::int AS n FROM h ${where}`, params)).rows[0]!.n;
    const rows = (await db.query<any>(`${BASE} SELECT h.id, h.name, h.country, h.datasets, h.origin, h.connector, h.collection, h.access, h.access_note, h.enabled, h.official, h.authority_tier,
        h.licence, h.terms_note, h.robots_policy, h.frequency_hours, h.last_attempt_at, h.last_success_at, h.last_status, h.last_error, h.consecutive_failures, h.reliability,
        h.attempts_total, h.failures_total, h.health, h.key_state, h.key_name, h.attempts_30d, h.ok_30d, h.last_collection_at, h.last_class
      FROM h ${where} ORDER BY ${order} LIMIT ${PAGE} OFFSET ${(page - 1) * PAGE}`, params)).rows;

    const net = await networkHealth(db);
    const breakerOf = (datasets: string[]) => {
      const runs = datasets.map((d) => BREAKER_RUNS[d]).filter(Boolean).map((t) => net.runs.find((r) => r.table === t)!).filter(Boolean);
      if (!runs.length) return { state: 'not_applicable', label: 'No run-level breaker: each collection is its own queue job; its failures count on the source.' };
      const tripped = runs.find((r) => r.tripped_last_run);
      return tripped ? { state: 'tripped', label: `Tripped in the last run of “${tripped.label}” (${tripped.last_run_at?.slice(0, 10) ?? '—'}): a network outage, nothing about links was written.` }
        : { state: 'closed', label: runs.map((r) => `${r.label}: ${r.last_status === 'never' ? 'no run yet' : `last run ${r.last_status}`}${r.trips_30d ? `, tripped ${r.trips_30d}× in 30 days` : ''}`).join(' · ') };
    };
    const keyLabel = (name: string | null) => (name ? keys.items.find((k) => k.name === name)?.label ?? name : null);
    const notCollected = (r: any) => r.health === 'not_collected' ? `${accessLabel(r.access)}${r.access_note ? ` — ${r.access_note}` : ''}`
      : r.health === 'waiting_for_key' ? (r.key_state === 'missing' ? `Waiting for the ${keyLabel(r.key_name)} (Settings → Configuration → Secrets); nothing is requested until it is stored.` : `Needs a free account or key that the owner creates${r.access_note ? ` — ${String(r.access_note).replace(/[.\s]+$/, '')}` : ''}.`)
      : r.health === 'manual' ? (r.collection === 'none' ? 'No connector can collect it (collection: none); read by a person if at all.' : 'Read by a person (collection: manual).')
      : r.health === 'off' ? 'Switched off.' : null;

    const items = rows.map((r: any) => ({
      id: r.id, name: r.name, country: r.country, datasets: r.datasets, origin: r.origin, connector: r.connector, collection: r.collection, enabled: r.enabled, official: r.official, authority_tier: r.authority_tier,
      health: r.health, health_label: HEALTH_STATES[r.health as keyof typeof HEALTH_STATES] ?? r.health,
      last_attempt_at: iso(r.last_attempt_at), last_success_at: iso(r.last_success_at), last_status: r.last_status, last_error: r.last_error ? String(r.last_error).slice(0, 300) : null,
      consecutive_failures: r.consecutive_failures, reliability: r.reliability, attempts_total: r.attempts_total, failures_total: r.failures_total,
      attempts_30d: r.attempts_30d, ok_30d: r.ok_30d, success_rate_30d: r.attempts_30d ? Math.round((r.ok_30d / r.attempts_30d) * 1000) / 1000 : null, last_collection_at: iso(r.last_collection_at),
      access: r.access, access_label: accessLabel(r.access), not_collected_reason: notCollected(r),
      robots: { state: r.access === 'not_collected_robots' ? 'refused' : r.last_class === 'robots' ? 'refused_last_attempt' : r.robots_policy ? 'recorded' : 'not_recorded', note: r.robots_policy },
      terms: { state: r.access === 'not_collected_terms' ? 'refused' : r.terms_note ? 'recorded' : 'not_recorded', note: r.terms_note },
      licence: { state: r.licence ? 'recorded' : 'not_recorded', licence: r.licence },
      key: { state: r.key_state, name: r.key_name, label: keyLabel(r.key_name) },
      breaker: breakerOf(r.datasets ?? []),
      link: `#/sources/${encodeURIComponent(r.id)}`,
    }));

    const summary = (await db.query<any>(`${BASE} SELECT h.health, count(*)::int AS n FROM h GROUP BY 1`, [available])).rows;
    const byDataset = (await db.query<any>(`${BASE} SELECT d AS dataset, count(*)::int AS sources,
        count(*) FILTER (WHERE h.health = 'ok')::int AS ok, count(*) FILTER (WHERE h.health = 'failing')::int AS failing, count(*) FILTER (WHERE h.health = 'never')::int AS never,
        count(*) FILTER (WHERE h.health = 'overdue')::int AS overdue, count(*) FILTER (WHERE h.health = 'waiting_for_key')::int AS waiting_for_key,
        count(*) FILTER (WHERE h.health = 'not_collected')::int AS not_collected, count(*) FILTER (WHERE h.health IN ('manual','off'))::int AS manual_or_off,
        sum(h.attempts_30d)::int AS attempts_30d, sum(h.ok_30d)::int AS ok_30d, max(h.last_attempt_at) AS last_attempt_at, max(h.last_success_at) AS last_success_at,
        max(h.consecutive_failures)::int AS max_consecutive_failures
      FROM h CROSS JOIN LATERAL unnest(h.datasets) AS d GROUP BY d ORDER BY d`, [available])).rows
      .map((r: any) => ({ ...r, success_rate_30d: r.attempts_30d ? Math.round((r.ok_30d / r.attempts_30d) * 1000) / 1000 : null, last_attempt_at: iso(r.last_attempt_at), last_success_at: iso(r.last_success_at),
        breaker: breakerOf([r.dataset]).state, link: `#/source-health?dataset=${encodeURIComponent(r.dataset)}` }));
    const usedKeys = new Set((await db.query<{ k: string }>(`SELECT DISTINCT ${KEY} AS k FROM src_sources s WHERE ${KEY} IS NOT NULL`)).rows.map((r) => r.k));
    const names = new Map((await db.query<any>(`SELECT id, name FROM ds_datasets`)).rows.map((r: any) => [r.id, r.name]));
    return c.json({
      items, total, page, pageSize: PAGE,
      summary: Object.fromEntries(Object.keys(HEALTH_STATES).map((k) => [k, summary.find((x: any) => x.health === k)?.n ?? 0])),
      datasets: byDataset.map((r: any) => ({ ...r, name: names.get(r.dataset) ?? r.dataset })),
      states: HEALTH_STATES, network: { rule: net.rule, runs: net.runs },
      keys: keys.items.filter((k) => usedKeys.has(k.name)).map((k) => ({ name: k.name, label: k.label, available: k.effective !== 'none' })),
      generated_at: new Date().toISOString(),
    });
  });
  return app;
}
