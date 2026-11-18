// Admin API of change detection (M4.8) and the Law & Standards legal timeline (M2.7); docs/CHANGE-DETECTION.md.
//
//   /admin/api/changes            evidence-core area (admins, analysts, editors; advisors have no access). Each person
//                                 sees the suggestions of the datasets their role opens; deciding one needs that
//                                 dataset's area too. "Run now" (scan + routing, no network) is for administrators.
//   /admin/api/intel/timeline     the Hub area (behind the /intel guard): one record's or institution's legal timeline.
// Nothing here edits a record: a suggestion is applied in the record's own editor or by approving its proposal in Verify.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import type { AdminEnv } from './auth.js';
import { audit, areasFor, isAdminRole } from './auth.js';
import { changeSummary, listChanges, changeDetail, listSuggestions, decideSuggestion, DecisionError } from '../modules/changes/detect.js';
import { runChangeDetection } from '../jobs/change-detect.js';
import { legalTimeline } from '../intel/change-monitor.js';
import { observatories } from '../modules/observatory/registry.js';

/** The datasets whose suggestions a role may see: the dataset's admin area must be one of the role's areas. */
function datasetsFor(c: any): string[] {
  const areas = areasFor(c.get('staff').accountRole) as string[];
  const out: string[] = [];
  if (areas.includes('hub')) out.push('law-and-standards', 'algorithm-register');
  if (areas.includes('reports') || areas.includes('incidents')) out.push('incident-map');
  for (const o of observatories()) if (areas.includes(o.area)) out.push(o.dataset);
  return out;
}

export function changesAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  app.get('/', async (c) => {
    const ds = datasetsFor(c);
    return c.json({ summary: await changeSummary(db, ds), ...(await listChanges(db, c.req.query(), ds)), datasets: ds });
  });
  app.get('/suggestions', async (c) => c.json(await listSuggestions(db, c.req.query(), datasetsFor(c))));
  app.get('/:id{[0-9]+}', async (c) => {
    const r = await changeDetail(db, Number(c.req.param('id')), datasetsFor(c));
    return r ? c.json(r) : c.json({ error: 'not_found' }, 404);
  });
  const decision = z.object({ decision: z.enum(['applied', 'dismissed']), note: z.string().max(2000).optional().nullable() });
  app.post('/suggestions/:id{[0-9]+}/decide', async (c) => {
    const b = decision.safeParse(await c.req.json().catch(() => ({})));
    if (!b.success) return c.json({ error: 'invalid', message: b.error.issues[0]?.message }, 400);
    const id = Number(c.req.param('id'));
    const s = (await db.query<{ dataset: string; subject_type: string; subject_id: string }>(`SELECT dataset, subject_type, subject_id FROM chg_suggestions WHERE id = $1`, [id])).rows[0];
    if (!s || !datasetsFor(c).includes(s.dataset)) return c.json({ error: 'not_found' }, 404);
    try {
      const r = await decideSuggestion(db, id, { decision: b.data.decision, note: b.data.note, actor: c.get('staff').name });
      await audit(deps, c.get('staff'), `${b.data.decision === 'applied' ? 'marked applied' : 'dismissed'} a change-detection suggestion`, `${s.subject_type}:${s.subject_id}`, { suggestion: id, note: b.data.note ?? null });
      return c.json(r);
    } catch (e) {
      if (e instanceof DecisionError) return c.json({ error: e.code, message: e.message }, e.code === 'not_found' ? 404 : e.code === 'decided' ? 409 : 400);
      throw e;
    }
  });
  app.post('/run', async (c) => {
    if (!isAdminRole(c.get('staff').role)) return c.json({ error: 'forbidden', message: 'Administrators only' }, 403);
    const r = await runChangeDetection(db);
    await audit(deps, c.get('staff'), 'ran change detection (scan and routing)', null, { changes: r.scan.content_changes, unavailable: r.scan.unavailable, proposals: r.routed.proposed });
    return c.json(r);
  });
  return app;
}

/** Mounted at /admin/api/intel/timeline (Hub area). */
export function lawTimelineAdmin(deps: Deps) {
  const app = new Hono<AdminEnv>();
  app.get('/:type{intel_records|intel_institutions}/:id', async (c) => {
    const id = c.req.param('id');
    if (!/^[0-9a-f-]{36}$/.test(id)) return c.json({ error: 'not_found' }, 404);
    const r = await legalTimeline(deps.db, c.req.param('type') as 'intel_records' | 'intel_institutions', id);
    return r ? c.json(r) : c.json({ error: 'not_found' }, 404);
  });
  return app;
}
