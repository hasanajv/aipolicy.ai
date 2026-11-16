// GET /v1/registry/stats — the only public view of the Registry: totals and trends, never a single report.
//
// Rules (also shown on the admin "Public summary" page):
//   * Only reports whose author agreed to publication of an aggregated summary are counted, and never reports
//     that were declined, merged as duplicates, or coded "not credible".
//   * Nothing is published until registryPublicMin reports qualify (live: false until then).
//   * Any count below registryCellMin is replaced by null ("fewer than N"), and shares are only given when the
//     group they describe has at least registryCellMin answers.
//   * Only coded answers are used. Stories, organisation names and other free text are never read here.
import { Hono } from 'hono';
import type { Db } from '../db.js';
import type { Config } from '../config.js';
import type { Deps, Env } from '../app.js';
import { byId } from '../instrument.js';
import { answersOf, type Row } from './research.js';
import { latestPulse } from '../registry/pulse.js';

const BREAKDOWNS = ['sector', 'decision_outcome', 'bias_basis', 'harm_types', 'system_type', 'severity'] as const;
const RIGHTS = ['disclosure', 'explanation', 'human_review', 'challenge'] as const;

type Cell = { code: string; label: string; n: number | null };

export async function registryStats(db: Db, cfg: Pick<Config, 'registryPublicMin' | 'registryCellMin'>, opts: { preview?: boolean } = {}) {
  const k = cfg.registryCellMin;
  const rows = (await db.query<Row>(`SELECT r.*, r.submitted_on::text AS submitted_on FROM reports r
      LEFT JOIN report_coding c ON c.report_id = r.id
     WHERE r.consent_publish AND r.status NOT IN ('rejected','merged') AND coalesce(c.verification, '') <> 'not_credible'`)).rows;
  const asOf = new Date().toISOString().slice(0, 10);
  const base = { threshold: cfg.registryPublicMin, cellMin: k, asOf };
  if (rows.length < cfg.registryPublicMin && !opts.preview) return { live: false as const, ...base };

  const answers = rows.map((r) => ({ a: answersOf(r), month: r.submitted_on.slice(0, 7) }));
  const hide = (n: number) => (n < k ? null : n);

  const count = (id: string): Cell[] => {
    const it = byId.get(id)!;
    const tally = new Map<string, number>();
    for (const { a } of answers) {
      const v = a[id];
      for (const code of Array.isArray(v) ? v : v ? [v] : []) tally.set(code, (tally.get(code) ?? 0) + 1);
    }
    return (it.options ?? []).filter((o) => !['pnts', 'other', 'unmapped'].includes(o.code))
      .map((o) => ({ code: o.code, label: o.label, n: hide(tally.get(o.code) ?? 0) }))
      .sort((x, y) => (y.n ?? -1) - (x.n ?? -1));
  };

  const regionTally = new Map<string, number>();
  for (const { a } of answers) {
    const region = byId.get('country')!.options?.find((o) => o.code === a.country)?.region;
    if (region) regionTally.set(region, (regionTally.get(region) ?? 0) + 1);
  }

  // Shares of answers to the "rights" questions (told? reasons? human review? challenged?), "don't know" excluded.
  const shares = (id: string) => {
    const it = byId.get(id)!;
    const answered = answers.map(({ a }) => a[id]).filter((v): v is string => typeof v === 'string' && v !== '' && v !== 'dk');
    if (answered.length < k) return { answered: null, options: [] };
    return {
      answered: answered.length,
      options: (it.options ?? []).filter((o) => o.code !== 'dk').map((o) => {
        const n = answered.filter((v) => v === o.code).length;
        return { code: o.code, label: o.label, pct: n < k ? null : Math.round((n / answered.length) * 100) };
      }),
    };
  };

  const months: { month: string; n: number | null }[] = [];
  const d = new Date(); d.setUTCDate(1);
  for (let i = 11; i >= 0; i--) {
    const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)).toISOString().slice(0, 7);
    months.push({ month: m, n: hide(answers.filter((x) => x.month === m).length) });
  }

  return {
    live: rows.length >= cfg.registryPublicMin, ...base,
    total: rows.length,
    breakdowns: Object.fromEntries(BREAKDOWNS.map((id) => [id, count(id)])) as Record<(typeof BREAKDOWNS)[number], Cell[]>,
    regions: [...regionTally].map(([label, n]) => ({ label, n: hide(n) })).sort((x, y) => (y.n ?? -1) - (x.n ?? -1)),
    monthly: months,
    rights: Object.fromEntries(RIGHTS.map((id) => [id, shares(id)])),
  };
}

export function registryRoutes(deps: Deps) {
  const app = new Hono<Env>();
  app.get('/stats', async (c) => {
    c.header('Cache-Control', 'public, max-age=3600');
    return c.json(await registryStats(deps.db, deps.cfg));
  });
  /** The fortnightly Registry pulse (headline figures for the report page and the app). */
  app.get('/pulse', async (c) => {
    c.header('Cache-Control', 'public, max-age=3600');
    const p = await latestPulse(deps.db);
    return c.json(p && (p as { live?: boolean }).live ? p : { live: false });
  });
  return app;
}
