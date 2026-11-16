// The Registry pulse: a handful of headline figures, refreshed every two weeks (worker job "pulse").
// Same rules as the public statistics (routes/registry.ts): only reports whose author agreed to an aggregated
// summary; nothing until registryPublicMin reports qualify; no figure based on fewer than registryCellMin people.
import type { Db } from '../db.js';
import type { Config } from '../config.js';
import { byId } from '../instrument.js';
import { answersOf, type Row } from '../routes/research.js';

type Cfg = Pick<Config, 'registryPublicMin' | 'registryCellMin'>;
const DAY = 864e5;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const label = (id: string, code: string) => byId.get(id)?.options?.find((o) => o.code === code)?.label ?? code;

/** Share of people (among those who answered, "don't know" excluded) whose answer is one of `hit`. */
const FACTS: { id: string; item: string; hit: string[]; exclude: string[] }[] = [
  { id: 'not_told', item: 'disclosure', hit: ['no', 'on_request', 'after'], exclude: ['dk'] },
  { id: 'no_reasons', item: 'explanation', hit: ['none', 'refused', 'generic'], exclude: ['not_asked'] },
  { id: 'no_human', item: 'human_review', hit: ['no', 'offered_not_done'], exclude: ['dk'] },
  { id: 'no_route', item: 'challenge', hit: ['no_route'], exclude: [] },
  { id: 'ongoing', item: 'ongoing', hit: ['yes'], exclude: ['dk'] },
];

export async function computePulse(db: Db, cfg: Cfg, now = new Date()) {
  const k = cfg.registryCellMin;
  const rows = (await db.query<Row>(`SELECT r.*, r.submitted_on::text AS submitted_on FROM reports r
      LEFT JOIN report_coding c ON c.report_id = r.id
     WHERE r.consent_publish AND r.status NOT IN ('rejected','merged') AND coalesce(c.verification, '') <> 'not_credible'`)).rows;
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const start = new Date(end.getTime() - 13 * DAY), prevStart = new Date(end.getTime() - 27 * DAY);   // 14 days each, today included
  const base = { periodStart: iso(start), periodEnd: iso(end), nextUpdate: iso(new Date(end.getTime() + 14 * DAY)), threshold: cfg.registryPublicMin, cellMin: k };
  if (rows.length < cfg.registryPublicMin) return { live: false as const, ...base };

  const all = rows.map((r) => ({ a: answersOf(r), on: r.submitted_on }));
  const inPeriod = all.filter((x) => x.on >= base.periodStart && x.on <= base.periodEnd);
  const inPrev = all.filter((x) => x.on >= iso(prevStart) && x.on < base.periodStart);
  const pct = (n: number, d: number) => Math.round((n / d) * 100);
  const tally = (list: typeof all, id: string) => {
    const t = new Map<string, number>();
    for (const { a } of list) for (const c of [a[id]].flat()) if (c && !['pnts', 'other', 'unmapped', 'dk'].includes(c as string)) t.set(c as string, (t.get(c as string) ?? 0) + 1);
    return [...t].sort((x, y) => y[1] - x[1]);
  };

  const topSectors = tally(all, 'sector').filter(([, n]) => n >= k).slice(0, 3).map(([c, n]) => ({ label: label('sector', c), pct: pct(n, all.length) }));
  const ground = tally(all, 'bias_basis').find(([, n]) => n >= k);
  // The sector that grew most since the previous fortnight (both fortnights need enough reports to compare).
  const now2 = new Map(tally(inPeriod, 'sector')), prev = new Map(tally(inPrev, 'sector'));
  const rising = [...now2].filter(([c, n]) => n >= k && (prev.get(c) ?? 0) >= k && n > prev.get(c)!)
    .sort((x, y) => y[1] / prev.get(y[0])! - x[1] / prev.get(x[0])!)[0];
  const facts = FACTS.map((f) => {
    const answered = all.map(({ a }) => a[f.item]).filter((v): v is string => typeof v === 'string' && v !== '' && !f.exclude.includes(v));
    const n = answered.filter((v) => f.hit.includes(v)).length;
    return answered.length >= k && n >= k ? { id: f.id, pct: pct(n, answered.length), of: answered.length } : null;
  }).filter((f): f is NonNullable<typeof f> => !!f);

  return {
    live: true as const, ...base,
    total: all.length,
    newInPeriod: inPeriod.length >= k ? inPeriod.length : null,
    topSectors,
    topGround: ground ? { label: label('bias_basis', ground[0]), pct: pct(ground[1], all.length) } : null,
    rising: rising ? { label: label('sector', rising[0]), changePct: pct(rising[1] - prev.get(rising[0])!, prev.get(rising[0])!) } : null,
    facts,
  };
}

/** Computes and stores a new snapshot. Returns it. */
export async function publishPulse(db: Db, cfg: Cfg, by = 'schedule', now = new Date()) {
  const p = await computePulse(db, cfg, now);
  await db.query(`INSERT INTO registry_pulse (period_start, period_end, data, created_by) VALUES ($1, $2, $3::jsonb, $4)`, [p.periodStart, p.periodEnd, JSON.stringify(p), by]);
  return p;
}

export async function latestPulse(db: Db) {
  const r = (await db.query<{ data: Record<string, unknown>; created_at: string }>(`SELECT data, created_at FROM registry_pulse ORDER BY created_at DESC, id DESC LIMIT 1`)).rows[0];
  return r ? { ...r.data, publishedAt: new Date(r.created_at).toISOString() } : null;
}
