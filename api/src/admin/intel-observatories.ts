// Admin API of the six intelligence observatories (aipolicy 2.0, WP3.1; docs/OBSERVATORIES.md §10). Mounted at
// /admin/api/intel-observatories, area "observatories" (super admins, admins, analysts, editors; advisors 403 — the
// Advisory firewall). Every database keeps its own publication path: nothing here publishes a record.
//
//   GET  /                         the six with their figures (records drawn, public and all; own candidates)
//   GET  /:slug                    one: definition, records per draw (public and all), own records by state, linked sources,
//                                  the monthly AI task (state only)
//   GET  /:slug/records            every record it draws (all publication states; filters as the public list)
//   GET  /:slug/outputs/:output    an output as the public sees it (published records only)
//   GET  /:slug/risk/:key          ai-risk: a record's decisions (history)
//   POST /:slug/risk               ai-risk: a person decides the kind of evidence of a record { record_key, evidence,
//                                  categories?, reason, source_url? } (edit right; audit log). Never AI.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { can, type Capability } from './permissions.js';
import { INTEL_OBSERVATORIES, intelObservatory } from '../modules/observatories/definitions.js';
import { drawCounts, listRecords, ownRecordStates, runOutput, OutputError } from '../modules/observatories/outputs.js';
import { decideRisk, riskDecisions, RiskDecisionError } from '../modules/observatories/risk.js';
import { OBSERVATORY_SOURCES } from '../modules/observatories/sources.js';
import { TOPICS, RISK_EVIDENCE } from '../modules/observatories/taxonomy.js';

export function intelObservatoriesAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const bad = (c: any, e: unknown) => {
    if (e instanceof OutputError || e instanceof RiskDecisionError) return c.json({ error: 'invalid', field: e.field, message: e.message }, 400);
    throw e;
  };

  app.get('/', async (c) => {
    const items = [];
    for (const o of INTEL_OBSERVATORIES) {
      const ds = (await db.query<any>(`SELECT name, status, public FROM ds_datasets WHERE id = $1`, [o.id])).rows[0];
      const draws = await drawCounts(db, o.slug);
      const own = await ownRecordStates(db, o.slug);
      items.push({ slug: o.slug, id: o.id, name: ds?.name ?? o.name, status: ds?.status ?? null, listed: ds?.public ?? false, records_public: draws.reduce((a, d) => a + d.public, 0),
        records_all: draws.reduce((a, d) => a + d.all, 0), own_candidates: own.filter((x) => ['candidate', 'in_review'].includes(x.state)).reduce((a, x) => a + x.n, 0), link: `#/db/${o.id}` });
    }
    return c.json({ items, note: 'Records are counted once per draw; a record drawn by two draws is one record in the observatory.' });
  });

  app.get('/:slug', async (c) => {
    const o = intelObservatory(c.req.param('slug'));
    if (!o) return c.json({ error: 'not_found' }, 404);
    const sources = (await db.query<any>(`SELECT l.source_id, l.role, l.collect, l.note, s.name, s.access, s.collection, s.enabled, s.last_success_at FROM obs_dataset_sources l JOIN src_sources s ON s.id = l.source_id
      WHERE l.dataset = $1 ORDER BY s.name`, [o.id])).rows;
    const task = (await db.query<any>(`SELECT task, enabled, mode, label FROM ai_tasks WHERE task = $1`, [o.aiTask])).rows[0] ?? null;
    return c.json({ observatory: { ...o, topics: TOPICS[o.slug] }, draws: await drawCounts(db, o.slug), own: await ownRecordStates(db, o.slug), sources, sources_defined: OBSERVATORY_SOURCES[o.slug].length,
      ai_task: task, evidence_kinds: o.slug === 'ai-risk' ? RISK_EVIDENCE : null,
      can: { decide_risk: o.slug === 'ai-risk' && can(c.get('staff').accountRole, 'observatories:edit' as Capability) },
      rules: ['An observatory publishes nothing itself: its records are published by their own databases (AI Models and Research Publications for its new records).',
        'Topics and the kind of risk evidence follow written rules or a person\'s decision; never AI.'] });
  });

  app.get('/:slug/records', async (c) => {
    const o = intelObservatory(c.req.param('slug'));
    if (!o) return c.json({ error: 'not_found' }, 404);
    try { return c.json(await listRecords(db, o.slug, c.req.query(), { pub: false })); } catch (e) { return bad(c, e); }
  });

  app.get('/:slug/outputs/:output', async (c) => {
    const o = intelObservatory(c.req.param('slug'));
    if (!o || !o.outputs.some((x) => x.id === c.req.param('output'))) return c.json({ error: 'not_found' }, 404);
    try { return c.json(await runOutput(db, o.slug, c.req.param('output'), c.req.query())); } catch (e) { return bad(c, e); }
  });

  app.get('/:slug/risk/:key', async (c) => {
    if (c.req.param('slug') !== 'ai-risk') return c.json({ error: 'not_found' }, 404);
    return c.json({ record_key: c.req.param('key'), decisions: await riskDecisions(db, c.req.param('key')) });
  });

  const body = z.object({ record_key: z.string().min(3).max(200), evidence: z.enum(['documented_event', 'potential_risk', 'speculative_scenario']), categories: z.array(z.string().max(60)).max(9).optional(),
    reason: z.string().trim().min(10).max(2000), source_url: z.string().url().max(2000).nullable().optional() }).strict();
  app.post('/:slug/risk', async (c) => {
    if (c.req.param('slug') !== 'ai-risk') return c.json({ error: 'not_found' }, 404);
    const s = c.get('staff');
    if (!can(s.accountRole, 'observatories:edit' as Capability)) return c.json({ error: 'forbidden' }, 403);
    const b = body.safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid', fields: b.error.issues.map((i) => i.path.join('.')) }, 400);
    try {
      const r = await decideRisk(db, b.data, { id: s.id, name: s.name });
      await audit(deps, s, 'decided the kind of risk evidence of a record (AI Risk Intelligence Observatory)', b.data.record_key, { evidence: b.data.evidence, categories: b.data.categories ?? [], reason: b.data.reason });
      return c.json({ ok: true, ...r });
    } catch (e) { return bad(c, e); }
  });
  return app;
}
