// GET /v1/registry/stats — the only public view of the Registry: totals and trends, never a single report.
// GET /v1/registry/aggregates.csv|.xlsx|.json|.r.zip — the same published aggregate tables as files, for signed-in
//     readers (account/downloads.ts; owner, 24 Nov 2026, finishing package item 4). Built from registryStats() and
//     nothing else, so they hold exactly what /stats shows: 404 `not_published` until the threshold is reached.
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
import ExcelJS from 'exceljs';
import { datasetName, datasetTerms, licenceLink } from '../modules/publishing/datasets.js';
import { rPackage, zipResponseHeaders, type RField } from '../modules/publishing/r-package.js';

const BREAKDOWNS = ['sector', 'decision_outcome', 'bias_basis', 'harm_types', 'system_type', 'severity'] as const;
const RIGHTS = ['disclosure', 'explanation', 'human_review', 'challenge'] as const;

type Cell = { code: string; label: string; n: number | null };

export async function registryStats(db: Db, cfg: Pick<Config, 'registryPublicMin' | 'registryCellMin'>, opts: { preview?: boolean } = {}) {
  const k = cfg.registryCellMin;
  // The ONE definition of "in the public statistics" is the view registry_public_reports (migration 371; owner decision of
  // 1 Dec 2026): consented, not declined or merged, coded by a reviewer, and not coded "Not credible".
  const rows = (await db.query<Row>(`SELECT r.*, r.submitted_on::text AS submitted_on FROM registry_public_reports r`)).rows;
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

// ------------------------------------------------------------------ the published aggregate tables as files
type Agg = Exclude<Awaited<ReturnType<typeof registryStats>>, { live: false }>;
export interface AggregateTable { name: 'counts' | 'monthly' | 'rights'; label: string; fields: RField[]; rows: (string | number | null)[][] }
const questionLabel = (id: string) => byId.get(id)?.label ?? id;

/** The fields of the three aggregate tables (the Bias Registry's data dictionary; labels of the questions from the instrument). */
export function aggregateFields(cellMin: number): Record<AggregateTable['name'], { label: string; fields: RField[] }> {
  const suppressed = `Empty where fewer than ${cellMin}.`;
  return {
    counts: { label: 'Reports by answer', fields: [
      { name: 'breakdown', label: 'Breakdown', type: 'string', description: 'The question the reports are counted by, or region.', values: [...BREAKDOWNS.map((id) => ({ code: id, label: questionLabel(id), definition: null })), { code: 'region', label: 'Region', definition: null }] },
      { name: 'code', label: 'Answer code', type: 'string', description: null },
      { name: 'label', label: 'Answer', type: 'string', description: null },
      { name: 'reports', label: 'Reports', type: 'integer', description: `Reports that qualify for the public statistics with this answer. ${suppressed}` },
    ] },
    monthly: { label: 'Reports by month', fields: [
      { name: 'month', label: 'Month', type: 'string', format: 'year-month', description: 'Month of submission (YYYY-MM), the last twelve months.' },
      { name: 'reports', label: 'Reports', type: 'integer', description: `Reports that qualify for the public statistics submitted in the month. ${suppressed}` },
    ] },
    rights: { label: 'Rights questions: shares of answers', fields: [
      { name: 'question', label: 'Question', type: 'string', description: null, values: RIGHTS.map((id) => ({ code: id, label: questionLabel(id), definition: null })) },
      { name: 'answered', label: 'Answers', type: 'integer', description: `Answers to the question, "don't know" left out. ${suppressed}` },
      { name: 'code', label: 'Answer code', type: 'string', description: null },
      { name: 'label', label: 'Answer', type: 'string', description: null },
      { name: 'percent', label: 'Share of answers (%)', type: 'integer', description: `Rounded to whole per cent. ${suppressed}` },
    ] },
  };
}

/** The rows of the three tables, from the published statistics (never from a report). */
export function aggregateTables(st: Agg, cellMin: number): AggregateTable[] {
  const F = aggregateFields(cellMin);
  const counts = [...BREAKDOWNS.flatMap((id) => st.breakdowns[id].map((x) => [id, x.code, x.label, x.n])), ...st.regions.map((x) => ['region', x.label, x.label, x.n])];
  const monthly = st.monthly.map((m) => [m.month, m.n]);
  const rights = RIGHTS.flatMap((id) => { const r = st.rights[id]!; return r.options.map((o) => [id, r.answered, o.code, o.label, o.pct]); });
  return [{ name: 'counts', ...F.counts, rows: counts }, { name: 'monthly', ...F.monthly, rows: monthly }, { name: 'rights', ...F.rights, rows: rights }];
}

const aggCsvCell = (v: unknown) => { const x = v == null ? '' : String(v); const g = /^[=+\-@\t]/.test(x) ? `'${x}` : x; return /[",\n\r]/.test(g) ? `"${g.replace(/"/g, '""')}"` : g; };

export function registryDownloadRoutes(deps: Deps) {
  const app = new Hono<Env>();
  const DATASET = 'bias-registry';
  const load = async (c: any) => {
    const st = await registryStats(deps.db, deps.cfg);
    if (!st.live) return { error: c.json({ error: 'not_published', threshold: deps.cfg.registryPublicMin }, 404) };
    const terms = await datasetTerms(deps.db, DATASET, { facts: { version: null, data_as_of: st.asOf } });
    const link = licenceLink(terms.licence);
    if (link) c.header('Link', link);
    c.header('X-Content-Type-Options', 'nosniff');
    return { st: st as Agg, tables: aggregateTables(st as Agg, deps.cfg.registryCellMin), terms };
  };
  const file = (ext: string, table?: string) => `attachment; filename="aipolicy-bias-registry-aggregates${table ? `-${table}` : ''}-${new Date().toISOString().slice(0, 10)}.${ext}"`;
  app.get('/aggregates.csv', async (c) => {
    const table = c.req.query('table') ?? 'counts';
    if (!['counts', 'monthly', 'rights'].includes(table)) return c.json({ error: 'invalid', field: 'table' }, 400);
    const x = await load(c);
    if (x.error) return x.error;
    const t = x.tables!.find((y) => y.name === table)!;
    c.header('Content-Type', 'text/csv; charset=utf-8');
    c.header('Content-Disposition', file('csv', table));
    return c.body('\ufeff' + [t.fields.map((f) => f.name).join(','), ...t.rows.map((r) => r.map(aggCsvCell).join(','))].join('\r\n') + '\r\n');
  });
  app.get('/aggregates.json', async (c) => {
    const x = await load(c);
    if (x.error) return x.error;
    c.header('Content-Disposition', file('json'));
    return c.json({ dataset: DATASET, aggregate_only: true, as_of: x.st!.asOf, threshold: x.st!.threshold, cell_min: x.st!.cellMin, total: x.st!.total, licence: x.terms!.licence, citation: x.terms!.citation,
      tables: x.tables!.map((t) => ({ name: t.name, label: t.label, fields: t.fields.map((f) => ({ name: f.name, label: f.label })), rows: t.rows.map((r) => Object.fromEntries(t.fields.map((f, i) => [f.name, r[i] ?? null]))) })) });
  });
  app.get('/aggregates.xlsx', async (c) => {
    const x = await load(c);
    if (x.error) return x.error;
    const wb = new ExcelJS.Workbook();
    wb.creator = 'aipolicy Bias Registry: published aggregate tables';
    const rm = wb.addWorksheet('Read me');
    rm.getColumn(1).width = 120;
    for (const line of [await datasetName(deps.db, DATASET), `Aggregate tables as of ${x.st!.asOf}: ${x.st!.total} reports qualify for the public statistics. Never a single report.`,
      `Any count below ${x.st!.cellMin} is left empty; shares are given only for groups of at least ${x.st!.cellMin} answers.`,
      ...(x.terms!.licence ? [`Licence: ${x.terms!.licence.name ?? x.terms!.licence.id}. ${x.terms!.licence.scope ?? ''}`] : []), ...(x.terms!.citation ? [`Cite as: ${x.terms!.citation.text}`] : [])]) rm.addRow([line]);
    for (const t of x.tables!) {
      const ws = wb.addWorksheet(t.name[0]!.toUpperCase() + t.name.slice(1), { views: [{ state: 'frozen', ySplit: 1 }] });
      ws.columns = t.fields.map((f) => ({ header: f.label, width: Math.max(12, Math.min(60, f.label.length + 6)) }));
      ws.getRow(1).font = { bold: true };
      for (const r of t.rows) ws.addRow(r.map((v) => (typeof v === 'string' && /^[=+\-@\t]/.test(v) ? `'${v}` : v)));
    }
    c.header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    c.header('Content-Disposition', file('xlsx'));
    return c.body(new Uint8Array(Buffer.from(await wb.xlsx.writeBuffer())));
  });
  app.get('/aggregates.r.zip', async (c) => {
    const x = await load(c);
    if (x.error) return x.error;
    const pkg = await rPackage({
      dataset: DATASET, slug: 'bias-registry-aggregates', name: await datasetName(deps.db, DATASET), version: null, dataAsOf: x.st!.asOf, generatedAt: new Date(),
      tables: x.tables!.map((t) => ({ file: `${t.name}.csv`, title: t.label, fields: t.fields, rows: t.rows })),
      filters: {}, licence: x.terms!.licence, citation: x.terms!.citation, sourceLicence: [],
      notes: [`Aggregate tables only: ${x.st!.total} reports qualify for the public statistics (consent to publication of an aggregated summary;`,
        'not declined, merged as duplicates or coded "not credible"). Never a single report, a story or an organisation name.',
        `Any count below ${x.st!.cellMin} is empty (NA in R); shares are given only for groups of at least ${x.st!.cellMin} answers.`],
      methodologyUrl: null,
    });
    return c.body(pkg.zip as unknown as ArrayBuffer, 200, zipResponseHeaders(pkg.filename, x.st!.total));
  });
  return app;
}
