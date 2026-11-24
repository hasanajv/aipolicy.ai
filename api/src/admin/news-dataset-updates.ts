// Admin: AIPolicy News → Dataset updates (M7.6). Mounted at /admin/api/news/dataset-updates (news area: news:view to read,
// news:edit to refresh, add to the stories or dismiss). Every decision is in the activity log.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { dismissUpdate, listDatasetUpdates, offerToNewsroom, refreshDatasetUpdates, UpdateError } from '../news/dataset-updates.js';

export function newsDatasetUpdatesAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const fail = (c: any, e: unknown) => { if (e instanceof UpdateError) return c.json({ error: e.code, message: e.message }, e.status); throw e; };
  app.get('/', async (c) => {
    const q = c.req.query();
    const state = ['new', 'offered', 'dismissed', 'withdrawn', 'all'].includes(q.state ?? '') ? q.state : 'new';
    return c.json(await listDatasetUpdates(db, { state, dataset: q.dataset && /^[a-z-]{2,40}$/.test(q.dataset) ? q.dataset : null }));
  });
  app.post('/refresh', async (c) => c.json(await refreshDatasetUpdates(db)));
  app.post('/:id{[0-9]+}/offer', async (c) => {
    try {
      const r = await offerToNewsroom(db, c.req.param('id'), c.get('staff').name);
      await audit(deps, c.get('staff'), 'added a dataset update to the AI Policy News stories (not drafted, not published)', r.story_id, { update: c.req.param('id') });
      return c.json({ ok: true, ...r });
    } catch (e) { return fail(c, e); }
  });
  app.post('/:id{[0-9]+}/dismiss', async (c) => {
    const b = z.object({ reason: z.string().trim().min(3).max(500) }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'reason_required' }, 400);
    try {
      await dismissUpdate(db, c.req.param('id'), b.data.reason, c.get('staff').name);
      await audit(deps, c.get('staff'), 'set aside a dataset update for AI Policy News', null, { update: c.req.param('id') });
      return c.json({ ok: true });
    } catch (e) { return fail(c, e); }
  });
  return app;
}
