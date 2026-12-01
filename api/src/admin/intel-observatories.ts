// Admin API of the six intelligence observatories (aipolicy 2.0, WP3.1; docs/OBSERVATORIES.md §10). Mounted at
// /admin/api/intel-observatories, area "observatories" (super admins, admins, analysts, editors; advisors 403 — the
// Advisory firewall). Every database keeps its own publication path: nothing here publishes a record.
//
//   GET  /                         the six with their figures (records drawn, public and all; own candidates)
//   GET  /:slug                    one: definition, records per draw (public and all), own records by state, linked sources,
//                                  the monthly AI task (state only)
//   GET  /:slug/trackers/:tracker  a tracker's items for review (state=review: candidates and in review; preview; public)
//   GET  /:slug/feed, /:slug/indicators   What's new and the charts as the review preview shows them (candidates included)
//   (approve / reject: POST /admin/api/workspaces/<observatory id>/approvals/decide with each item's dataset)
//   GET  /:slug/records            internal: every record its draws take (the "Related in our databases" counts) (all publication states; filters as the public list)
//   GET  /:slug/outputs/:output    an output as the public sees it (published records only)
//   GET  /:slug/risk/:key          ai-risk: a record's decisions (history)
//   POST /:slug/risk               ai-risk: a person decides the kind of evidence of a record { record_key, evidence,
//                                  categories?, reason, source_url? } (edit right; audit log). Never AI.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import type { Db } from '../db.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { can, type Capability } from './permissions.js';
import { INTEL_OBSERVATORIES, intelObservatory } from '../modules/observatories/definitions.js';
import { drawCounts, listRecords, ownRecordStates, runOutput, OutputError } from '../modules/observatories/outputs.js';
import { decideRisk, riskDecisions, RiskDecisionError } from '../modules/observatories/risk.js';
import { OBSERVATORY_SOURCES } from '../modules/observatories/sources.js';
import { TOPICS, RISK_EVIDENCE } from '../modules/observatories/taxonomy.js';
import { product } from '../modules/observatories/trackers/registry.js';
import { baseSql, feed, indicators, publicTracker, trackerProfiles, trackerRows, TrackerError, type Mode } from '../modules/observatories/trackers/query.js';

export function intelObservatoriesAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const bad = (c: any, e: unknown) => {
    if (e instanceof OutputError || e instanceof RiskDecisionError || e instanceof TrackerError) return c.json({ error: 'invalid', field: e.field, message: e.message }, 400);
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
    // The observatory's own trackers (owner decision of 1 Dec 2026): items by review state, and the collection runs.
    const p = product(o.slug)!;
    const trackers = [];
    for (const t of p.trackers) {
      const st = t.view === 'profiles' ? [] : (await db.query<{ state: string; n: number }>(`SELECT o.state, count(*)::int AS n ${baseSql(t, 'preview').replace(/o\.state IN \([^)]*\)/, 'true')} GROUP BY 1`)).rows;
      trackers.push({ ...publicTracker(t), dataset: t.dataset, states: Object.fromEntries(st.map((r) => [r.state, r.n])), health: await trackerHealth(db, t.upkeep) });
    }
    const datasets = [...new Set(p.trackers.map((t) => t.dataset))];
    const runs = (await db.query<any>(`SELECT j.id::int AS id, j.type, j.status, j.payload->>'source_id' AS source_id, s.name, j.created_at, j.finished_at, j.stats, j.error, j.idempotency_key
      FROM intel_jobs j LEFT JOIN src_sources s ON s.id = j.payload->>'source_id'
      WHERE j.type = ANY($1::text[]) ORDER BY j.id DESC LIMIT 40`, [['ai_models_collect_source', 'research_publications_collect_source', 'observatory_developments_collect_source', 'safety_frameworks_collect_source', 'safety_commitments_collect_source', 'strategic_measures_collect_source'].filter((x) => datasets.some((d) => x.startsWith(d.replace(/-/g, '_'))))])).rows;
    const attempts = (await db.query<any>(`SELECT a.source_id, s.name, a.started_at, a.ok, a.found, a.new_docs, a.error_class, a.message FROM src_attempts a JOIN src_sources s ON s.id = a.source_id
      WHERE a.kind = 'collection' AND a.source_id IN (SELECT l.source_id FROM obs_dataset_sources l WHERE l.dataset = ANY($1::text[]) AND l.collect) ORDER BY a.started_at DESC LIMIT 40`, [datasets]).catch(() => ({ rows: [] }))).rows;
    return c.json({ observatory: { ...o, topics: TOPICS[o.slug] }, stage: p.stage, tagline: p.tagline, planned: p.planned, trackers, runs, attempts,
      draws: await drawCounts(db, o.slug), own: await ownRecordStates(db, o.slug), sources, sources_defined: OBSERVATORY_SOURCES[o.slug].length,
      ai_task: task, evidence_kinds: o.slug === 'ai-risk' ? RISK_EVIDENCE : null,
      can: { decide_risk: o.slug === 'ai-risk' && can(c.get('staff').accountRole, 'observatories:edit' as Capability) },
      rules: ['An observatory follows its field with its own trackers: models, papers and developments collected by written rules from its own sources. Each item is approved or rejected (with a reason) by a person; items of a monthly update also wait for the owner.',
        'The database draws are internal: they only count the records of the "Related in our databases" box. The public observatory never lists database records.',
        'Topics and the kind of risk evidence follow written rules or a person\'s decision; never AI.'] });
  });

  /** A tracker's items for review: state=review (candidates and in review; default), preview (also published) or public. */
  app.get('/:slug/trackers/:tracker', async (c) => {
    const o = intelObservatory(c.req.param('slug'));
    const t = o && product(o.slug)?.trackers.find((x) => x.key === c.req.param('tracker'));
    if (!o || !t) return c.json({ error: 'not_found' }, 404);
    const { state, ...q } = c.req.query();
    const mode = (['review', 'preview', 'public'].includes(state ?? '') ? state : 'review') as Mode;
    try { return c.json(t.view === 'profiles' ? await trackerProfiles(db, t, q, mode) : await trackerRows(db, t, q, mode)); } catch (e) { return bad(c, e); }
  });
  app.get('/:slug/feed', async (c) => {
    const o = intelObservatory(c.req.param('slug'));
    if (!o) return c.json({ error: 'not_found' }, 404);
    try { return c.json(await feed(db, o.slug, { month: c.req.query('month') }, 'preview')); } catch (e) { return bad(c, e); }
  });
  app.get('/:slug/indicators', async (c) => {
    const o = intelObservatory(c.req.param('slug'));
    if (!o) return c.json({ error: 'not_found' }, 404);
    try { return c.json(await indicators(db, o.slug, 'preview')); } catch (e) { return bad(c, e); }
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

/** A tracker's upkeep health (step 2; docs/OBSERVATORIES.md §25–§27): the last successful and the last failed collection of its
 *  sources, and whether it needs attention (response key `stale`, kept for the admin page) — a point-in-time collection
 *  due for re-compilation, no successful collection for 45 days, or a last attempt that failed. In words, only a TARGET is
 *  "stale" (targets/registry.ts FRESHNESS_VOCABULARY). Shown in the admin; the public page states when the sources were last checked. */
export async function trackerHealth(db: Db, upkeep: { sources: string[]; pointInTime?: { asOf: string; reviewAfterDays: number } } | undefined) {
  if (!upkeep) return null;
  const r = (await db.query<{ last_ok: string | null; last_failed: string | null; last_ok_after_fail: boolean | null }>(`SELECT max(a.started_at) FILTER (WHERE a.ok) AS last_ok, max(a.started_at) FILTER (WHERE NOT a.ok) AS last_failed,
      (max(a.started_at) FILTER (WHERE a.ok) >= coalesce(max(a.started_at) FILTER (WHERE NOT a.ok), '-infinity'::timestamptz)) AS last_ok_after_fail
    FROM src_attempts a WHERE a.kind = 'collection' AND a.source_id = ANY($1::text[])`, [upkeep.sources]).catch(() => ({ rows: [] as any[] }))).rows[0] ?? { last_ok: null, last_failed: null, last_ok_after_fail: null };
  const now = Date.now(), day = 864e5;
  const reasons: string[] = [];
  if (upkeep.pointInTime && now > Date.parse(upkeep.pointInTime.asOf) + upkeep.pointInTime.reviewAfterDays * day) reasons.push(`point-in-time collection of ${upkeep.pointInTime.asOf}, due for re-compilation (its review period of ${upkeep.pointInTime.reviewAfterDays} days has passed): check the sources by hand`);
  if (!r.last_ok) reasons.push('no successful collection yet');
  else if (now - new Date(r.last_ok).getTime() > 45 * day) reasons.push('no successful collection for more than 45 days');
  if (r.last_failed && !r.last_ok_after_fail) reasons.push('the latest collection attempt failed (see Collection runs)');
  return { last_collected: r.last_ok ? new Date(r.last_ok).toISOString() : null, last_failed: r.last_failed ? new Date(r.last_failed).toISOString() : null, stale: reasons.length > 0, reasons, point_in_time: upkeep.pointInTime ?? null };
}
