// Admin: AIPolicy News → aipolicy updates (Monday prompt of 7 Dec 2026, Phase 4 item 6; docs/AIPOLICY-NEWS.md §11.2).
// Mounted at /admin/api/news/update-articles (news area). Every update article, with Accept, Edit and Unpublish — never
// delete. A held article (a "not kept" promise, a named private individual, a record held back) is decided by the independent
// judge panel (owner decision 17 of 8 Dec 2026: nothing waits for the owner); POST /:id/panel-decision records that decision.
// Accept (Super Administrator) marks an article as reviewed by a person; editing re-runs the check of every figure against
// the facts; unpublishing needs a reason. Every action is in the activity log. No AI.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { acceptUpdateArticle, decideUpdateArticleByPanel, editUpdateArticle, listUpdateArticles, unpublishUpdateArticle, UpdateArticleError } from '../news/update-articles.js';

export function newsUpdateArticlesAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const fail = (c: any, e: unknown) => { if (e instanceof UpdateArticleError) return c.json({ error: e.code, message: e.message }, e.status as 400); throw e; };
  app.get('/', async (c) => {
    const st = c.req.query('state');
    return c.json({ ...(await listUpdateArticles(db, { state: st && ['published', 'held', 'accepted', 'unpublished'].includes(st) ? st : undefined })), can_accept: c.get('staff').accountRole === 'super_admin' });
  });
  app.post('/:id{[0-9]+}/accept', async (c) => {
    if (c.get('staff').accountRole !== 'super_admin') return c.json({ error: 'owner_only', message: 'Only the owner accepts update articles.' }, 403);
    const b = z.object({ note: z.string().max(1000).optional() }).strict().safeParse((await readJson(c)) ?? {});
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    try { const r = await acceptUpdateArticle(db, Number(c.req.param('id')), c.get('staff').name, b.data.note ?? null); await audit(deps, c.get('staff'), 'news_update.accept', c.req.param('id'), {}); return c.json(r); }
    catch (e) { return fail(c, e); }
  });
  // The final decision of the independent judges on a held article (owner decision 17), recorded by an administrator.
  app.post('/:id{[0-9]+}/panel-decision', async (c) => {
    if (c.get('staff').accountRole !== 'super_admin') return c.json({ error: 'owner_only', message: 'Only an administrator records a decision of the judges.' }, 403);
    const b = z.object({ decision: z.enum(['publish', 'reject']), reason: z.string().trim().min(3).max(2000), panel: z.string().trim().min(3).max(200),
      fixes: z.array(z.object({ from: z.string().min(1).max(2000), to: z.string().max(2000) })).max(20).optional() }).strict().safeParse((await readJson(c)) ?? {});
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    try { const r = await decideUpdateArticleByPanel(db, Number(c.req.param('id')), b.data); await audit(deps, c.get('staff'), 'news_update.panel_decision', c.req.param('id'), { decision: b.data.decision, panel: b.data.panel }); return c.json(r); }
    catch (e) { return fail(c, e); }
  });
  app.post('/:id{[0-9]+}/edit', async (c) => {
    const b = z.object({ headline: z.string().trim().min(5).max(200).optional(), dek: z.string().trim().max(400).optional(), body: z.string().trim().min(50).max(4000).optional() }).strict().safeParse((await readJson(c)) ?? {});
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    try { const r = await editUpdateArticle(db, Number(c.req.param('id')), b.data, c.get('staff').name); await audit(deps, c.get('staff'), 'news_update.edit', c.req.param('id'), { fields: Object.keys(b.data) }); return c.json(r); }
    catch (e) { return fail(c, e); }
  });
  app.post('/:id{[0-9]+}/unpublish', async (c) => {
    const b = z.object({ reason: z.string().trim().min(3).max(1000) }).strict().safeParse((await readJson(c)) ?? {});
    if (!b.success) return c.json({ error: 'reason_required' }, 400);
    try { const r = await unpublishUpdateArticle(db, Number(c.req.param('id')), c.get('staff').name, b.data.reason); await audit(deps, c.get('staff'), 'news_update.unpublish', c.req.param('id'), { reason: b.data.reason }); return c.json(r); }
    catch (e) { return fail(c, e); }
  });
  return app;
}
