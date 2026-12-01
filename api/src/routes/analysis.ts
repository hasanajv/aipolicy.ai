// Public API of the Analysis engine (aipolicy 2.0 Pillar 4; Research & Analysis, owner decisions of 1 Dec 2026;
// docs/ANALYSIS-METHODOLOGY.md), mounted at /v1/analysis. Read-only; no AI; published records only. Every answer carries
// the output's query version, the content hash of its inputs, when it was computed, coverage and the record keys or
// counts behind each number. Wording is DRAFT (`wording: 'draft'`).
//
// Each public feature has an on/off switch the owner controls (admin "Analysis engine"; definitions.ts FEATURES). A
// feature that is off answers 404 { error: 'not_published' }. Default: Compare, Timeline, Trends and Signals ON; Early
// warning, the policy–technology gap, the benchmark and the effectiveness tables OFF (not defensible with the records
// held today; their code and admin previews stay).
//
//   GET /meta                     features (on/off), the outputs with their last computation and coverage; methodology status
//   GET /jurisdictions            the jurisdictions in scope for the picker: name, region, groups, whether any record is published; groups
//   GET /comparison               ?j=EU,US,GB,CN (one to four codes): rows grouped by topic, a cell per jurisdiction with its
//                                 count, the link to the database's own list with the same filter, and the records behind it
//   GET /comparison.csv           the same as a CSV file
//   GET /timelines                ?j=&via_eu=1&group=&types=&from=&to=&q=&page=&pageSize=   dated events of every database
//   GET /trends                   ?j=&group=&series=   records per year by series, with the coverage caveat
//   GET /signals                  ?rule=&area=&jurisdiction=&month=&since=&until=&recent=1&page=&pageSize=
//   GET /early-warning, /benchmark, /benchmark/ranking, /effectiveness, /policy-technology-gap   (switched off by default)
//   GET /methodology              the methodology document generated from the definitions, with each part's status
import { Hono } from 'hono';
import type { Context } from 'hono';
import type { Deps, Env } from '../app.js';
import { hit } from '../ratelimit.js';
import { getConfig, getFeatures, latestOutput, methodologyStatus, outputOrCompute, rankingPublished, type Computation } from '../modules/analysis/engine.js';
import { benchmarkRanking } from '../modules/analysis/compute.js';
import { selectTimeline, selectTrends } from '../modules/analysis/tools.js';
import {
  BENCHMARK_COMPONENTS, BENCHMARK_DIMENSIONS, COMPARE_SECTIONS, CORRELATION_NOTE, COVERAGE_NOTE, EFFECTIVENESS_RELATIONS, ENGINE_NOTES, ENGINE_VERSION, EW_INDICATORS, FEATURE_OF, FEATURES,
  GAP_NOTE, GAP_STATUS, GAP_TOPICS, NO_RECORD, OUTPUT_LABELS, OUTPUTS, SIGNAL_RULES, TIMELINE_TYPES, TREND_SERIES, type FeatureId, type OutputId,
} from '../modules/analysis/definitions.js';
import { methodologyDocument } from '../modules/analysis/methodology.js';

const num = (v: string | undefined, d: number, max: number) => (v && /^\d{1,5}$/.test(v) ? Math.min(Math.max(Number(v), 1), max) : d);
const CODE = /^[A-Z]{2,3}$/;
const DATE = /^\d{4}(-\d{2}(-\d{2})?)?$/;
const YEAR = /^(19|20)\d{2}$/;
const codesOf = (v: string | undefined) => [...new Set((v ?? '').split(',').map((x) => x.trim().toUpperCase()).filter(Boolean))];

const envelope = (c: Computation, methodology: string) => ({
  wording: 'draft', output: c.output, label: OUTPUT_LABELS[c.output], engine_version: ENGINE_VERSION, query_version: c.query_version, input_hash: c.input_hash,
  reference_month: c.reference_month, computed_at: c.computed_at, last_checked_at: c.last_checked_at, config: c.config, input_counts: c.input_counts, coverage: c.coverage,
  methodology_status: methodology, notes: ENGINE_NOTES,
});
/** CSV cell: quoted, and a leading = + - @ neutralised so a spreadsheet never runs it as a formula. */
const csv = (v: unknown) => { const s = v == null ? '' : String(v); return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };

export function analysisRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono<Env>();
  app.use('*', async (c, next) => {
    if (!(await hit(db, deps.cfg.hashSecret, 'analysis', c.get('clientKey'), 240, 10))) return c.json({ error: 'rate_limited' }, 429);
    await next();
    if (c.res.status === 200) c.header('Cache-Control', 'public, max-age=300');
  });
  const partOf: Record<OutputId, string> = { signals: 'signals', early_warning: 'early_warning', benchmark: 'benchmark', effectiveness: 'effectiveness', policy_tech_gap: 'policy_tech_gap', comparison: 'outputs', timelines: 'outputs', trends: 'outputs' };
  const load = async (id: OutputId) => {
    const comp = await outputOrCompute(db, id);
    const m = (await methodologyStatus(db)).find((x) => x.part === partOf[id]);
    return { comp, head: envelope(comp, m?.status === 'approved' ? 'approved' : 'draft, awaiting the owner\'s approval') };
  };
  /** 404 unless the owner has the feature switched on. */
  const off = async (c: Context<Env>, f: FeatureId) => ((await getFeatures(db))[f] ? null
    : c.json({ error: 'not_published', feature: f, message: `${FEATURES[f].label} is not published.` }, 404));

  app.get('/meta', async (c) => {
    const features = await getFeatures(db);
    const outs = await Promise.all(OUTPUTS.filter((id) => features[FEATURE_OF[id]]).map(async (id) => {
      const l = await latestOutput(db, id, false);
      return { id, label: OUTPUT_LABELS[id], query_version: l?.query_version ?? null, input_hash: l?.input_hash ?? null, computed_at: l?.computed_at ?? null, reference_month: l?.reference_month ?? null, coverage: l?.coverage ?? null };
    }));
    return c.json({ wording: 'draft', engine_version: ENGINE_VERSION, features: Object.fromEntries(Object.entries(FEATURES).map(([k, f]) => [k, { label: f.label, on: features[k as FeatureId] }])),
      outputs: outs, methodology: (await methodologyStatus(db)).map(({ part, version, status, content_hash }) => ({ part, version, status, content_hash })),
      ranking_published: await rankingPublished(db), notes: ENGINE_NOTES });
  });

  // ---------------------------------------------------------------- Compare jurisdictions
  app.get('/jurisdictions', async (c) => {
    const o = await off(c, 'compare'); if (o) return o;
    const { comp, head } = await load('comparison');
    return c.json({ ...head, jurisdictions: comp.result.jurisdictions.map(({ code, name, kind, region, eu_member, groups, has_records }: any) => ({ code, name, kind, region, eu_member, groups, has_records }))
      .sort((a: any, b: any) => a.name.localeCompare(b.name, 'en')), groups: comp.result.groups });
  });
  const compareSelection = async (c: Context<Env>) => {
    const codes = codesOf(c.req.query('j') ?? c.req.query('jurisdictions'));
    if (!codes.length || codes.length > 4 || !codes.every((x) => CODE.test(x))) return { error: c.json({ error: 'invalid', field: 'j', message: 'one to four jurisdiction codes, separated by commas' }, 400) };
    const { comp, head } = await load('comparison');
    const unknown = codes.filter((x) => !comp.result.jurisdictions.some((j: any) => j.code === x));
    if (unknown.length) return { error: c.json({ error: 'invalid', field: 'j', message: `not a jurisdiction in scope: ${unknown.join(', ')}` }, 400) };
    return { codes, comp, head, js: codes.map((x) => comp.result.jurisdictions.find((j: any) => j.code === x)) };
  };
  app.get('/comparison', async (c) => {
    const o = await off(c, 'compare'); if (o) return o;
    const s = await compareSelection(c); if (s.error) return s.error;
    return c.json({ ...s.head, order: 'as requested (never a ranking)', no_record: NO_RECORD, sections: COMPARE_SECTIONS, rows: s.comp.result.rows, jurisdictions: s.js });
  });
  app.get('/comparison.csv', async (c) => {
    const o = await off(c, 'compare'); if (o) return o;
    const s = await compareSelection(c); if (s.error) return s.error;
    const lines = [['section', 'row', 'rule', ...s.js.flatMap((j: any) => [`${j.name} (${j.code}): count`, `${j.name} (${j.code}): records shown`, `${j.name} (${j.code}): database list`])].map(csv).join(',')];
    for (const r of s.comp.result.rows) {
      lines.push([COMPARE_SECTIONS[r.section as keyof typeof COMPARE_SECTIONS], r.label, r.rule, ...s.js.flatMap((j: any) => {
        const cell = j.cells[r.id];
        if (!cell) return ['not applicable', '', ''];
        return [cell.n, cell.items.map((x: any) => [x.title, x.date, x.note].filter(Boolean).join(' — ')).join(' | ') || (cell.n ? '' : NO_RECORD), cell.href ? `https://aipolicy.ai${cell.href}` : ''];
      })].map(csv).join(','));
    }
    lines.push('', csv(`aipolicy Research & Analysis — Compare jurisdictions (DRAFT method). ${s.head.query_version}, inputs ${s.head.input_hash}, computed ${s.head.computed_at}. Counts of published records; not a score or a ranking. ${NO_RECORD}.`));
    c.header('Content-Type', 'text/csv; charset=utf-8');
    c.header('Content-Disposition', `attachment; filename="aipolicy-compare-${s.codes.join('-')}.csv"`);
    return c.body('﻿' + lines.join('\r\n') + '\r\n');
  });

  // ---------------------------------------------------------------- Timeline
  app.get('/timelines', async (c) => {
    const o = await off(c, 'timeline'); if (o) return o;
    const q = c.req.query();
    const js = codesOf(q.j ?? q.jurisdiction);
    if (js.length > 4 || !js.every((x) => CODE.test(x))) return c.json({ error: 'invalid', field: 'j' }, 400);
    const types = (q.types ?? '').split(',').filter(Boolean);
    if (types.some((t) => !(t in TIMELINE_TYPES))) return c.json({ error: 'invalid', field: 'types' }, 400);
    for (const f of ['from', 'to'] as const) if (q[f] && !YEAR.test(q[f]!)) return c.json({ error: 'invalid', field: f }, 400);
    if (q.group && !/^[a-z_]{2,40}$/.test(q.group)) return c.json({ error: 'invalid', field: 'group' }, 400);
    const { comp, head } = await load('timelines');
    let members: string[] | undefined;
    if (q.group) {
      const cmp = await outputOrCompute(db, 'comparison');
      members = cmp.result.groups.find((g: any) => g.code === q.group)?.members;
      if (!members) return c.json({ error: 'invalid', field: 'group' }, 400);
    }
    const sel = selectTimeline(comp.result, { jurisdictions: js.length ? js : members, viaEu: q.via_eu === '1', types, from: q.from ? Number(q.from) : undefined, to: q.to ? Number(q.to) : undefined, q: q.q?.slice(0, 80) });
    const page = num(q.page, 1, 10000), pageSize = num(q.pageSize, 50, 200);
    return c.json({ ...head, types: TIMELINE_TYPES, total: sel.events.length, page, pageSize, years: sel.years, undated: sel.undated,
      undated_note: 'Records without a recorded date are not placed on the timeline; they are counted here by kind.',
      events: sel.events.slice((page - 1) * pageSize, page * pageSize) });
  });

  // ---------------------------------------------------------------- Trends
  app.get('/trends', async (c) => {
    const o = await off(c, 'trends'); if (o) return o;
    const q = c.req.query();
    const js = codesOf(q.j ?? q.jurisdiction);
    if (js.length > 4 || !js.every((x) => CODE.test(x))) return c.json({ error: 'invalid', field: 'j' }, 400);
    const series = (q.series ?? '').split(',').filter(Boolean);
    if (series.some((s) => !(s in TREND_SERIES))) return c.json({ error: 'invalid', field: 'series' }, 400);
    if (q.group && !/^[a-z_]{2,40}$/.test(q.group)) return c.json({ error: 'invalid', field: 'group' }, 400);
    const { comp, head } = await load('trends');
    let members: string[] | undefined, group: any = null;
    if (q.group) {
      const cmp = await outputOrCompute(db, 'comparison');
      group = cmp.result.groups.find((g: any) => g.code === q.group);
      if (!group) return c.json({ error: 'invalid', field: 'group' }, 400);
      members = group.members;
    }
    return c.json({ ...head, statement: COVERAGE_NOTE, selection: { jurisdictions: js, group: group ? { code: group.code, name: group.name } : null },
      series: selectTrends(comp.result, { jurisdictions: js, members, series }) });
  });

  // ---------------------------------------------------------------- Signals
  app.get('/signals', async (c) => {
    const o = await off(c, 'signals'); if (o) return o;
    const q = c.req.query();
    for (const f of ['since', 'until'] as const) if (q[f] && !DATE.test(q[f]!)) return c.json({ error: 'invalid', field: f }, 400);
    if (q.month && !/^\d{4}-(0[1-9]|1[0-2])$/.test(q.month)) return c.json({ error: 'invalid', field: 'month' }, 400);
    if (q.jurisdiction && !CODE.test(q.jurisdiction)) return c.json({ error: 'invalid', field: 'jurisdiction' }, 400);
    if (q.rule && !SIGNAL_RULES.some((r) => r.id === q.rule)) return c.json({ error: 'invalid', field: 'rule' }, 400);
    const { comp, head } = await load('signals');
    const all: any[] = comp.result.signals;
    let s = all;
    if (q.rule) s = s.filter((x) => x.rule === q.rule);
    if (q.area) s = s.filter((x) => x.area === q.area);
    if (q.jurisdiction) s = s.filter((x) => (x.jurisdictions ?? [x.jurisdiction]).includes(q.jurisdiction));
    if (q.month) s = s.filter((x) => String(x.event_date).startsWith(q.month!));
    if (q.since) s = s.filter((x) => x.event_date >= q.since!);
    if (q.until) s = s.filter((x) => x.event_date.slice(0, q.until!.length) <= q.until!);
    if (q.recent === '1') s = s.filter((x) => x.recent);
    // Months that have signals (month-dated events only), newest first: the page's month list.
    const months = new Map<string, number>();
    for (const x of all) { const m = /^\d{4}-\d{2}/.test(x.event_date ?? '') ? x.event_date.slice(0, 7) : null; if (m) months.set(m, (months.get(m) ?? 0) + 1); }
    const page = num(q.page, 1, 10000), pageSize = num(q.pageSize, 50, 200);
    return c.json({ ...head, rules: SIGNAL_RULES, recent_window: comp.result.recent_window, by_rule: comp.result.by_rule, not_assessed: comp.result.not_assessed,
      months: [...months.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([month, n]) => ({ month, n })),
      total: s.length, page, pageSize, items: s.slice((page - 1) * pageSize, page * pageSize) });
  });

  // ---------------------------------------------------------------- switched off by default (not public unless the owner switches them on)
  app.get('/early-warning', async (c) => {
    const o = await off(c, 'early_warning'); if (o) return o;
    const { comp, head } = await load('early_warning');
    const area = c.req.query('area');
    return c.json({ ...head, definitions: EW_INDICATORS, windows: comp.result.windows,
      statement: 'Indicators, not predictions: each is a count of published records in a window compared with the window before, against an explicit threshold.',
      indicators: area ? comp.result.indicators.filter((x: any) => x.area === area) : comp.result.indicators });
  });

  app.get('/benchmark', async (c) => {
    const o = await off(c, 'benchmark'); if (o) return o;
    const j = c.req.query('jurisdiction');
    if (j && !CODE.test(j)) return c.json({ error: 'invalid', field: 'jurisdiction' }, 400);
    const { comp, head } = await load('benchmark');
    return c.json({ ...head, dimensions: BENCHMARK_DIMENSIONS, components: BENCHMARK_COMPONENTS, min_coverage: comp.result.min_coverage,
      ranking: 'not published: dimension values with their coverage only; no overall score or rank (owner approval of the methodology required)',
      jurisdictions: j ? comp.result.jurisdictions.filter((x: any) => x.code === j) : comp.result.jurisdictions });
  });

  app.get('/benchmark/ranking', async (c) => {
    const o = await off(c, 'benchmark'); if (o) return o;
    if (!(await rankingPublished(db))) return c.json({ wording: 'draft', published: false, ranking: null, reason: 'No ranking is published until the owner approves the benchmark methodology and switches the ranking on.' });
    const { comp, head } = await load('benchmark');
    return c.json({ ...head, published: true, ranking: benchmarkRanking(comp.result, await getConfig(db)) });
  });

  app.get('/effectiveness', async (c) => {
    const o = await off(c, 'effectiveness'); if (o) return o;
    const { comp, head } = await load('effectiveness');
    return c.json({ ...head, correlation_not_causation: CORRELATION_NOTE, definitions: EFFECTIVENESS_RELATIONS, population: comp.result.population, relations: comp.result.relations });
  });

  app.get('/policy-technology-gap', async (c) => {
    const o = await off(c, 'policy_tech_gap'); if (o) return o;
    const q = c.req.query();
    if (q.jurisdiction && !CODE.test(q.jurisdiction)) return c.json({ error: 'invalid', field: 'jurisdiction' }, 400);
    if (q.topic && !GAP_TOPICS.some((t) => t.id === q.topic)) return c.json({ error: 'invalid', field: 'topic' }, 400);
    if (q.status && !(q.status in GAP_STATUS)) return c.json({ error: 'invalid', field: 'status' }, 400);
    const { comp, head } = await load('policy_tech_gap');
    let rows: any[] = comp.result.rows;
    if (q.topic) rows = rows.filter((r) => r.topic === q.topic);
    if (q.jurisdiction) rows = rows.filter((r) => r.jurisdiction === q.jurisdiction);
    if (q.status) rows = rows.filter((r) => r.status === q.status);
    return c.json({ ...head, note: GAP_NOTE, topics: GAP_TOPICS, statuses: GAP_STATUS, by_topic: comp.result.by_topic, total: rows.length, rows });
  });

  app.get('/methodology', async (c) => c.json({ wording: 'draft', status: 'DRAFT, awaiting the owner\'s approval where a part is not approved', parts: await methodologyStatus(db).then((m) => m.map(({ part, version, status, content_hash, approved_at }) => ({ part, version, status, content_hash, approved_at }))),
    markdown: methodologyDocument() }));
  return app;
}
