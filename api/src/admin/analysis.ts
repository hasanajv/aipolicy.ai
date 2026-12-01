// Admin: the Analysis engine page (aipolicy 2.0 Phase 3, WP3.3; docs/ANALYSIS-METHODOLOGY.md). Mounted at
// /admin/api/analysis behind the evidence-core area 'sources'. No AI.
//
//   GET  /summary                                 every output: last computation, input hash, query version, coverage; runs;
//                                                 configuration; switches; methodology parts with their status; the AI task
//   GET  /outputs/:id                             the latest stored result of one output (as the public API serves it)
//   GET  /benchmark/ranking-preview               INTERNAL preview of the ordering for the staff of the area (never published while the switch is off)
//   POST /recompute { force? }                    administrators: refresh now (recomputes only outputs whose inputs changed)
//   PUT  /config { …settings }                    administrators: thresholds and minimums (validated ranges)
//   PUT  /switches/:id { on }                     Super Administrator only; benchmark_ranking needs the approved methodology
//   PUT  /features/:id { on }                     Super Administrator only: a public feature of Research & Analysis on or off
//   GET  /methodology/:part/:version              the text of one methodology version
//   POST /methodology/:part/:version/approve      Super Administrator (the owner) only, with a note
import { Hono } from 'hono';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, isAdminRole, type AdminEnv } from './auth.js';
import {
  AnalysisError, approveMethodology, getConfig, getFeatures, getSwitches, setFeature, lastRuns, latestOutput, methodologyBody, methodologyStatus, rankingPublished, refreshAnalysis, setConfig, setSwitch, syncMethodologies,
} from '../modules/analysis/engine.js';
import { benchmarkRanking } from '../modules/analysis/compute.js';
import { CONFIG_LIMITS, DEFAULT_CONFIG, FEATURES, OUTPUT_LABELS, OUTPUTS, type OutputId } from '../modules/analysis/definitions.js';

export function analysisAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const fail = (c: any, e: unknown) => {
    if (e instanceof AnalysisError) return c.json({ error: e.code, message: e.message }, e.status);
    throw e;
  };

  app.get('/summary', async (c) => {
    const s = c.get('staff');
    await syncMethodologies(db);
    const outputs = await Promise.all(OUTPUTS.map(async (id) => {
      const l = await latestOutput(db, id, false);
      const n = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM an_computations WHERE output = $1`, [id])).rows[0]!.n;
      return { id, label: OUTPUT_LABELS[id], last: l, stored_versions: n };
    }));
    const task = (await db.query<any>(`SELECT task, label, enabled, mode, note FROM ai_tasks WHERE task = 'analysis.summary'`)).rows[0] ?? null;
    const on = await getFeatures(db);
    const features = Object.entries(FEATURES).map(([id, f]) => ({ id, label: f.label, on: on[id as keyof typeof on], default: f.default, outputs: f.outputs }));
    return c.json({ outputs, features, runs: await lastRuns(db), config: await getConfig(db), config_defaults: DEFAULT_CONFIG, config_limits: CONFIG_LIMITS, switches: await getSwitches(db),
      ranking_published: await rankingPublished(db), methodology: await methodologyStatus(db), ai_task: task,
      can_recompute: isAdminRole(s.role), can_configure: isAdminRole(s.role), can_approve: s.superAdmin === true, sample: false });
  });

  app.get('/outputs/:id', async (c) => {
    const id = c.req.param('id') as OutputId;
    if (!OUTPUTS.includes(id)) return c.json({ error: 'not_found' }, 404);
    const l = await latestOutput(db, id);
    return l ? c.json(l) : c.json({ error: 'not_computed', message: 'Not computed yet: use "Recompute".' }, 404);
  });

  app.get('/benchmark/ranking-preview', async (c) => {
    const l = await latestOutput(db, 'benchmark');
    return c.json({ published: await rankingPublished(db), preview_only: true, note: 'INTERNAL PREVIEW — not published. No ranking is published until the owner approves the benchmark methodology and switches the ranking on.',
      ranking: l ? benchmarkRanking(l.result, await getConfig(db)) : [] });
  });

  app.post('/recompute', async (c) => {
    const s = c.get('staff');
    if (!isAdminRole(s.role)) return c.json({ error: 'forbidden', message: 'Administrators only' }, 403);
    const b = ((await readJson(c)) ?? {}) as { force?: boolean };
    try {
      const r = await refreshAnalysis(db, { by: s.name, mode: 'manual', force: b.force === true });
      await audit(deps, s, 'recomputed the Analysis engine', String(r.run_id), { recomputed: Object.entries(r.outputs).filter(([, v]) => v.recomputed).map(([k]) => k), force: b.force === true });
      return c.json(r);
    } catch (e) { return fail(c, e); }
  });

  app.put('/config', async (c) => {
    const s = c.get('staff');
    if (!isAdminRole(s.role)) return c.json({ error: 'forbidden', message: 'Administrators only' }, 403);
    const b = await readJson(c);
    if (!b || typeof b !== 'object' || Array.isArray(b)) return c.json({ error: 'invalid', message: 'an object of settings is required' }, 400);
    try {
      const before = await getConfig(db);
      const after = await setConfig(db, b as Record<string, unknown>, s.name);
      await audit(deps, s, 'changed the Analysis engine settings', 'analysis.config', { before, after });
      return c.json({ config: after });
    } catch (e) { return fail(c, e); }
  });

  app.put('/switches/:id', async (c) => {
    const s = c.get('staff');
    if (!s.superAdmin) return c.json({ error: 'super_admin_only', message: 'Only a Super Administrator (the owner) changes an analysis switch.' }, 403);
    const b = (await readJson(c)) as { on?: unknown } | undefined;
    if (!b || typeof b.on !== 'boolean') return c.json({ error: 'invalid', message: '{ on: true | false } is required' }, 400);
    try {
      const sw = await setSwitch(db, c.req.param('id'), b.on, s.name);
      await audit(deps, s, `switched the analysis switch ${c.req.param('id')} ${b.on ? 'on' : 'off'}`, c.req.param('id'), { on: b.on });
      return c.json({ switches: sw, ranking_published: await rankingPublished(db) });
    } catch (e) { return fail(c, e); }
  });

  app.put('/features/:id', async (c) => {
    const s = c.get('staff');
    if (!s.superAdmin) return c.json({ error: 'super_admin_only', message: 'Only a Super Administrator (the owner) publishes or withdraws an analysis feature.' }, 403);
    const b = (await readJson(c)) as { on?: unknown } | undefined;
    if (!b || typeof b.on !== 'boolean') return c.json({ error: 'invalid', message: '{ on: true | false } is required' }, 400);
    try {
      const f = await setFeature(db, c.req.param('id'), b.on, s.name);
      await audit(deps, s, `switched the public analysis feature ${c.req.param('id')} ${b.on ? 'on' : 'off'}`, c.req.param('id'), { on: b.on });
      return c.json({ features: f });
    } catch (e) { return fail(c, e); }
  });

  app.get('/methodology/:part/:version', async (c) => {
    const body = await methodologyBody(db, c.req.param('part'), Number(c.req.param('version')) || 0);
    return body == null ? c.json({ error: 'not_found' }, 404) : c.json({ part: c.req.param('part'), version: Number(c.req.param('version')), body });
  });

  app.post('/methodology/:part/:version/approve', async (c) => {
    const s = c.get('staff');
    if (!s.superAdmin) return c.json({ error: 'super_admin_only', message: 'Only the owner (a Super Administrator) approves a methodology.' }, 403);
    const b = (await readJson(c)) as { note?: unknown } | undefined;
    try {
      const r = await approveMethodology(db, c.req.param('part'), Number(c.req.param('version')) || 0, { id: s.id, name: s.name }, typeof b?.note === 'string' ? b.note : '');
      if (!r.already) await audit(deps, s, `approved the analysis methodology ${c.req.param('part')} v${c.req.param('version')}`, c.req.param('part'), { note: b?.note });
      return c.json({ ok: true, ...r, methodology: await methodologyStatus(db) });
    } catch (e) { return fail(c, e); }
  });
  return app;
}
