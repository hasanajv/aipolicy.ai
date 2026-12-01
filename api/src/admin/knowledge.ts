// Admin: the Knowledge Engine page (aipolicy 2.0 Phase 2; docs/KNOWLEDGE-ENGINE.md §7). Mounted at /admin/api/knowledge
// behind the evidence-core area 'sources'. Every figure is read live from the database; nothing is hard-coded.
//
//   GET  /summary                      records per database and evidence class (all and public), data-quality gaps of the
//                                      public records, graph nodes/edges (public and all), relationships by origin and status,
//                                      the cross-database duplicate queue, the last runs and the graph's content hash
//   GET  /cross-duplicates             pairs ?state=open|deferred|same|different|related|superseded|all&band=&page=
//   GET  /cross-duplicates/:id         both records side by side in the common shape, with the reasons
//   POST /cross-duplicates/:id/decide  { decision: same|related|different|defer, reason } — the edit right of BOTH databases
//   POST /run                          the sync now (administrators): vocabularies, stated edges, cross-database pairs
// No AI. A decision never merges records of two databases (docs/KNOWLEDGE-ENGINE.md §5).
import { Hono } from 'hono';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, isAdminRole, type AdminEnv, type Staff } from './auth.js';
import { can, type Capability } from './permissions.js';
import { evidenceSummary, evidenceClassDefinitions } from '../modules/knowledge/records.js';
import { graphFigures, graphHash } from '../modules/knowledge/graph.js';
import { CROSS_DECISIONS, crossPair, decideCross, listCross, type CrossDecision } from '../modules/dedup/cross.js';
import { areaOfDataset, DedupError } from '../modules/dedup/decide.js';
import { runKnowledgeSync } from '../jobs/knowledge-sync.js';

const canArea = (s: Staff, area: string, kind: 'view' | 'edit') => can(s.accountRole, `${area}:${kind}` as Capability);
const areaOf = (d: string) => (d === 'governance-implementation' ? 'observatories' : areaOfDataset(d));
const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : v == null ? null : String(v));

export function knowledgeAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  // The record databases of the common layer whose admin area the person's role opens (never the Bias Registry).
  const visible = async (s: Staff) => (await db.query<{ id: string }>(`SELECT id FROM ds_datasets WHERE kind IN ('database','observatory') AND status <> 'retired' ORDER BY id`)).rows
    .map((r) => r.id).filter((d) => d !== 'bias-registry' && canArea(s, areaOf(d), 'view'));

  app.get('/summary', async (c) => {
    const records = await evidenceSummary(db, { publicOnly: false });
    const graph = await graphFigures(db, { includeInternal: true });
    const cross = (await db.query<any>(`SELECT state, band, count(*)::int AS n FROM ke_cross_candidates GROUP BY 1, 2 ORDER BY 1, 2`)).rows;
    const runs = (await db.query<any>(`SELECT DISTINCT ON (kind) id, kind, run_by, started_at, finished_at, stats, error FROM ke_runs ORDER BY kind, id DESC`)).rows
      .map((r) => ({ ...r, started_at: iso(r.started_at), finished_at: iso(r.finished_at) }));
    const withinDb = (await db.query<any>(`SELECT dataset, state, count(*)::int AS n FROM dd_candidates GROUP BY 1, 2 ORDER BY 1, 2`)).rows;
    const proposals = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM rel_all WHERE status = 'proposed' AND NOT gone`)).rows[0]!.n;
    return c.json({ evidence_classes: await evidenceClassDefinitions(db), records, graph, graph_hash: await graphHash(db), cross_duplicates: cross, within_database_duplicates: withinDb,
      relationship_proposals_waiting: proposals, runs, counted_at: new Date().toISOString(),
      can_run: isAdminRole(c.get('staff').role) });
  });

  app.get('/cross-duplicates', async (c) => c.json(await listCross(db, c.req.query(), await visible(c.get('staff')))));

  app.get('/cross-duplicates/:id', async (c) => {
    const id = Number(c.req.param('id'));
    if (!Number.isInteger(id) || id < 1) return c.json({ error: 'not_found' }, 404);
    const r = await crossPair(db, id);
    const v = await visible(c.get('staff'));
    if (!r || !v.includes(r.pair.left_dataset) || !v.includes(r.pair.right_dataset)) return c.json({ error: 'not_found' }, 404);
    return c.json(r);
  });

  app.post('/cross-duplicates/:id/decide', async (c) => {
    const id = Number(c.req.param('id'));
    const b = (await readJson(c)) as { decision?: string; reason?: string } | undefined;
    if (!b || !CROSS_DECISIONS.includes(b.decision as CrossDecision) || typeof b.reason !== 'string') return c.json({ error: 'invalid', message: 'decision (same, related, different or defer) and reason are required' }, 400);
    const s = c.get('staff');
    const r0 = Number.isInteger(id) && id > 0 ? await crossPair(db, id) : null;
    const v = await visible(s);
    if (!r0 || !v.includes(r0.pair.left_dataset) || !v.includes(r0.pair.right_dataset)) return c.json({ error: 'not_found' }, 404);
    for (const d of [r0.pair.left_dataset, r0.pair.right_dataset]) {
      if (!canArea(s, areaOf(d), 'edit')) return c.json({ error: 'forbidden', message: 'Deciding needs the edit right of both databases.' }, 403);
    }
    try {
      const r = await decideCross(db, id, b.decision as CrossDecision, b.reason, { name: s.name, staffId: s.id });
      await audit(deps, s, `decided a cross-database duplicate pair: ${b.decision}`, `${r0.pair.left_type}:${r0.pair.left_id}|${r0.pair.right_type}:${r0.pair.right_id}`,
        { decision: b.decision, reason: b.reason, relationship: r.relationship });
      return c.json(r);
    } catch (e) {
      if (e instanceof DedupError) return c.json({ error: e.code, ...e.extra }, e.status);
      throw e;
    }
  });

  app.post('/run', async (c) => {
    const s = c.get('staff');
    if (!isAdminRole(s.role)) return c.json({ error: 'forbidden', message: 'Administrators only' }, 403);
    const r = await runKnowledgeSync(db, s.name);
    await audit(deps, s, 'ran the Knowledge Engine sync', String(r.graph.run_id), { edges: r.graph.edges_current, cross_open: r.duplicates?.open ?? null });
    return c.json(r);
  });
  return app;
}
