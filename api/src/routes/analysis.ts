// Public API of the Analysis engine (aipolicy 2.0 Phase 3, WP3.3; spec Pillar 4; docs/ANALYSIS-METHODOLOGY.md), mounted at
// /v1/analysis. Read-only; no AI; published records only. Every answer carries the output's query version, the content
// hash of its inputs, when it was computed, the configuration used, coverage and the record keys or counts behind each
// number. The website uses none of this wording before the owner approves it (`wording: 'draft'`).
//
//   GET /meta                     the outputs with their last computation, input hash, coverage; methodology status; notes
//   GET /signals                  ?rule=&area=&jurisdiction=&since=&until=&recent=1&page=&pageSize=
//   GET /early-warning            ?area=
//   GET /benchmark                dimension values with coverage, per jurisdiction ?jurisdiction= — NEVER ranks
//   GET /benchmark/ranking        published:false unless the owner approved the methodology AND switched the ranking on
//   GET /effectiveness            descriptive two-by-two tables ("correlation, not causation")
//   GET /policy-technology-gap    ?topic=&jurisdiction=&status=
//   GET /comparison               ?jurisdictions=NL,DE (two to six; default: all, in code order)
//   GET /timelines                ?jurisdiction=&event=&page=&pageSize=
//   GET /trends
//   GET /methodology              the methodology document generated from the definitions, with each part's status
import { Hono } from 'hono';
import type { Deps, Env } from '../app.js';
import { hit } from '../ratelimit.js';
import { getConfig, latestOutput, methodologyStatus, outputOrCompute, rankingPublished, type Computation } from '../modules/analysis/engine.js';
import { benchmarkRanking } from '../modules/analysis/compute.js';
import {
  BENCHMARK_COMPONENTS, BENCHMARK_DIMENSIONS, CORRELATION_NOTE, EFFECTIVENESS_RELATIONS, ENGINE_NOTES, ENGINE_VERSION, EW_INDICATORS, GAP_NOTE, GAP_STATUS, GAP_TOPICS, OUTPUT_LABELS, OUTPUTS,
  SIGNAL_RULES, type OutputId,
} from '../modules/analysis/definitions.js';
import { methodologyDocument } from '../modules/analysis/methodology.js';

const num = (v: string | undefined, d: number, max: number) => (v && /^\d{1,5}$/.test(v) ? Math.min(Math.max(Number(v), 1), max) : d);
const CODE = /^[A-Z]{2,3}$/;
const DATE = /^\d{4}(-\d{2}(-\d{2})?)?$/;

const envelope = (c: Computation, methodology: string) => ({
  wording: 'draft', output: c.output, label: OUTPUT_LABELS[c.output], engine_version: ENGINE_VERSION, query_version: c.query_version, input_hash: c.input_hash,
  reference_month: c.reference_month, computed_at: c.computed_at, last_checked_at: c.last_checked_at, config: c.config, input_counts: c.input_counts, coverage: c.coverage,
  methodology_status: methodology, notes: ENGINE_NOTES,
});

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

  app.get('/meta', async (c) => {
    const outs = await Promise.all(OUTPUTS.map(async (id) => {
      const l = await latestOutput(db, id, false);
      return { id, label: OUTPUT_LABELS[id], query_version: l?.query_version ?? null, input_hash: l?.input_hash ?? null, computed_at: l?.computed_at ?? null, reference_month: l?.reference_month ?? null, coverage: l?.coverage ?? null };
    }));
    return c.json({ wording: 'draft', engine_version: ENGINE_VERSION, outputs: outs, methodology: (await methodologyStatus(db)).map(({ part, version, status, content_hash }) => ({ part, version, status, content_hash })),
      ranking_published: await rankingPublished(db), notes: ENGINE_NOTES });
  });

  app.get('/signals', async (c) => {
    const q = c.req.query();
    for (const f of ['since', 'until'] as const) if (q[f] && !DATE.test(q[f]!)) return c.json({ error: 'invalid', field: f }, 400);
    if (q.jurisdiction && !CODE.test(q.jurisdiction)) return c.json({ error: 'invalid', field: 'jurisdiction' }, 400);
    if (q.rule && !SIGNAL_RULES.some((r) => r.id === q.rule)) return c.json({ error: 'invalid', field: 'rule' }, 400);
    const { comp, head } = await load('signals');
    let s: any[] = comp.result.signals;
    if (q.rule) s = s.filter((x) => x.rule === q.rule);
    if (q.area) s = s.filter((x) => x.area === q.area);
    if (q.jurisdiction) s = s.filter((x) => x.jurisdiction === q.jurisdiction);
    if (q.since) s = s.filter((x) => x.event_date >= q.since!);
    if (q.until) s = s.filter((x) => x.event_date.slice(0, q.until!.length) <= q.until!);
    if (q.recent === '1') s = s.filter((x) => x.recent);
    const page = num(q.page, 1, 10000), pageSize = num(q.pageSize, 50, 200);
    return c.json({ ...head, rules: SIGNAL_RULES, recent_window: comp.result.recent_window, by_rule: comp.result.by_rule, not_assessed: comp.result.not_assessed,
      total: s.length, page, pageSize, items: s.slice((page - 1) * pageSize, page * pageSize) });
  });

  app.get('/early-warning', async (c) => {
    const { comp, head } = await load('early_warning');
    const area = c.req.query('area');
    return c.json({ ...head, definitions: EW_INDICATORS, windows: comp.result.windows,
      statement: 'Indicators, not predictions: each is a count of published records in a window compared with the window before, against an explicit threshold.',
      indicators: area ? comp.result.indicators.filter((x: any) => x.area === area) : comp.result.indicators });
  });

  app.get('/benchmark', async (c) => {
    const j = c.req.query('jurisdiction');
    if (j && !CODE.test(j)) return c.json({ error: 'invalid', field: 'jurisdiction' }, 400);
    const { comp, head } = await load('benchmark');
    return c.json({ ...head, dimensions: BENCHMARK_DIMENSIONS, components: BENCHMARK_COMPONENTS, min_coverage: comp.result.min_coverage,
      ranking: 'not published: dimension values with their coverage only; no overall score or rank (owner approval of the methodology required)',
      jurisdictions: j ? comp.result.jurisdictions.filter((x: any) => x.code === j) : comp.result.jurisdictions });
  });

  app.get('/benchmark/ranking', async (c) => {
    if (!(await rankingPublished(db))) return c.json({ wording: 'draft', published: false, ranking: null, reason: 'No ranking is published until the owner approves the benchmark methodology and switches the ranking on.' });
    const { comp, head } = await load('benchmark');
    return c.json({ ...head, published: true, ranking: benchmarkRanking(comp.result, await getConfig(db)) });
  });

  app.get('/effectiveness', async (c) => {
    const { comp, head } = await load('effectiveness');
    return c.json({ ...head, correlation_not_causation: CORRELATION_NOTE, definitions: EFFECTIVENESS_RELATIONS, population: comp.result.population, relations: comp.result.relations });
  });

  app.get('/policy-technology-gap', async (c) => {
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

  app.get('/comparison', async (c) => {
    const raw = c.req.query('jurisdictions');
    const codes = raw ? raw.split(',').map((x) => x.trim().toUpperCase()).filter(Boolean) : null;
    if (codes && (codes.length < 2 || codes.length > 6 || !codes.every((x) => CODE.test(x)))) return c.json({ error: 'invalid', field: 'jurisdictions', message: 'two to six codes, separated by commas' }, 400);
    const { comp, head } = await load('comparison');
    const rows = codes ? codes.map((code) => comp.result.jurisdictions.find((x: any) => x.code === code) ?? { code, name: null, figures: null }) : comp.result.jurisdictions;
    return c.json({ ...head, order: codes ? 'as requested' : 'jurisdiction code (never a ranking)', jurisdictions: rows });
  });

  app.get('/timelines', async (c) => {
    const q = c.req.query();
    if (q.jurisdiction && !CODE.test(q.jurisdiction)) return c.json({ error: 'invalid', field: 'jurisdiction' }, 400);
    if (q.event && !['adopted', 'in_force', 'enforcement_decision'].includes(q.event)) return c.json({ error: 'invalid', field: 'event' }, 400);
    const { comp, head } = await load('timelines');
    let ev: any[] = comp.result.events;
    if (q.jurisdiction) ev = ev.filter((e) => e.jurisdiction === q.jurisdiction);
    if (q.event) ev = ev.filter((e) => e.event === q.event);
    const page = num(q.page, 1, 10000), pageSize = num(q.pageSize, 100, 500);
    return c.json({ ...head, total: ev.length, page, pageSize, events: ev.slice((page - 1) * pageSize, page * pageSize) });
  });

  app.get('/trends', async (c) => {
    const { comp, head } = await load('trends');
    return c.json({ ...head, statement: 'Records per year of the event: a trend in what the databases hold, not a trend in events. The reference year is partial.', series: comp.result.series });
  });

  app.get('/methodology', async (c) => c.json({ wording: 'draft', status: 'DRAFT, awaiting the owner\'s approval where a part is not approved', parts: await methodologyStatus(db).then((m) => m.map(({ part, version, status, content_hash, approved_at }) => ({ part, version, status, content_hash, approved_at }))),
    markdown: methodologyDocument() }));
  return app;
}
