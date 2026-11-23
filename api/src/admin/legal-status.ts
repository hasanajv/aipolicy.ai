// M2.5 admin: the brief's legal status of Law & Standards records (derived; ambiguous ones mapped by a person).
// Mounted at /intel/legal-status (area hub, the route table's /intel row): reading = hub:view, mapping = hub:edit.
// Nothing here changes a record's native status.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { BRIEF_STATUSES, type BriefStatus } from '../intel/review.js';
import { statusBriefSummary, statusBriefList, mapStatusBrief, syncStatusBriefs } from '../intel/status-brief.js';

export function legalStatusAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  app.get('/', async (c) => c.json({ summary: await statusBriefSummary(db),
    ...(await statusBriefList(db, { awaiting: c.req.query('awaiting') !== '0', published: c.req.query('published') === '1', page: Number(c.req.query('page')) || 1 })) }));
  app.post('/sync', async (c) => {
    const r = await syncStatusBriefs(db);
    await audit(deps, c.get('staff'), 'derived the brief legal statuses', `${r.records} records, ${r.ambiguous} ambiguous`);
    return c.json(r);
  });
  app.post('/:id/mapping', async (c) => {
    const b = z.object({ brief_status: z.enum(Object.keys(BRIEF_STATUSES) as [BriefStatus, ...BriefStatus[]]), note: z.string().trim().min(3, 'A note is required').max(2000) }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid', issues: b.error.issues.map((i) => i.message) }, 400);
    if (!(await mapStatusBrief(db, c.req.param('id'), b.data, c.get('staff').name))) return c.json({ error: 'not_found', message: 'No derived status for this record yet: derive first.' }, 404);
    await audit(deps, c.get('staff'), 'mapped a legal status (brief vocabulary)', `${c.req.param('id')}: ${b.data.brief_status} — ${b.data.note}`);
    return c.json({ ok: true });
  });
  return app;
}
