// Weekly Briefing in the admin panel. Mounted at /admin/api/briefings (roles: admin, editor).
// Editors and admins can generate and edit drafts; only an admin can approve, send a test or send to subscribers.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { briefingSchema, checkBriefing, generateBriefing, render, sendBriefing, lastWeek } from '../briefing/briefing.js';

/** The issue goes out on the Monday after the week it covers, at 08:00 UTC (09:00 in Bern in winter, 10:00 in summer).
 *  If the admin approves later than that, it goes out straight away. */
export function sendTimeFor(weekEnd: string, now = new Date()) {
  const d = new Date(weekEnd + 'T08:00:00Z'); d.setUTCDate(d.getUTCDate() + 1);   // the Monday after the Sunday the week ends on
  return (d > now ? d : now).toISOString();
}
const iso = (d: unknown) => (d == null ? null : new Date(d as string).toISOString());

export function briefingsAdmin(deps: Deps) {
  const { db, cfg } = deps;
  const app = new Hono<AdminEnv>();
  const adminOnly = (c: { get: (k: 'staff') => { role: string } }) => c.get('staff').role === 'admin';
  const load = async (id: string) => (/^[0-9a-f-]{36}$/i.test(id) ? (await db.query<any>('SELECT * FROM briefings WHERE id = $1', [id])).rows[0] ?? null : null);

  app.get('/', async (c) => {
    const { rows } = await db.query<any>(`SELECT id, week_start::text, week_end::text, status, title, grounding, created_by, created_at, edited_by, approved_by, approved_at, send_after, sent_at, recipients, failures, ai_model
      FROM briefings ORDER BY week_start DESC, created_at DESC LIMIT 60`);
    const subscribers = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM subscriptions WHERE status = 'confirmed'`)).rows[0]!.n;
    return c.json({ items: rows.map((r) => ({ ...r, created_at: iso(r.created_at), approved_at: iso(r.approved_at), send_after: iso(r.send_after), sent_at: iso(r.sent_at) })), subscribers, nextWeek: lastWeek(), ai: deps.ai?.status() ?? null });
  });

  app.post('/generate', async (c) => {
    if (!deps.ai) return c.json({ error: 'ai_unavailable' }, 503);
    const body = z.object({ week_start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }).strict().safeParse((await readJson(c)) ?? {});
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    let week = lastWeek();
    if (body.data.week_start) { const s = new Date(body.data.week_start + 'T00:00:00Z'); const e = new Date(s); e.setUTCDate(s.getUTCDate() + 6); week = { start: body.data.week_start, end: e.toISOString().slice(0, 10) }; }
    try {
      const r = await generateBriefing(db, deps.ai, c.get('staff').name, week);
      await audit(deps, c.get('staff'), 'generated a Weekly Briefing draft', `${week.start} to ${week.end}`);
      return c.json(r, 201);
    } catch { return c.json({ error: 'ai_failed' }, 503); }
  });

  app.get('/:id', async (c) => {
    const b = await load(c.req.param('id'));
    if (!b) return c.json({ error: 'not_found' }, 404);
    const preview = render(b.content, b.data_pack, { site: cfg.publicSiteUrl, unsubscribe: `${cfg.publicSiteUrl.replace(/\/$/, '')}/newsletter/unsubscribe/?token=…` });
    const deliveries = (await db.query<{ status: string; n: number }>(`SELECT status, count(*)::int AS n FROM briefing_deliveries WHERE briefing_id = $1 GROUP BY status`, [b.id])).rows;
    return c.json({ ...b, week_start: iso(b.week_start)?.slice(0, 10), week_end: iso(b.week_end)?.slice(0, 10), created_at: iso(b.created_at), edited_at: iso(b.edited_at), approved_at: iso(b.approved_at), send_after: iso(b.send_after), sent_at: iso(b.sent_at),
      preview: preview.html, deliveries: Object.fromEntries(deliveries.map((d) => [d.status, d.n])) });
  });

  app.put('/:id', async (c) => {
    const b = await load(c.req.param('id'));
    if (!b) return c.json({ error: 'not_found' }, 404);
    if (b.status !== 'draft') return c.json({ error: 'locked' }, 409);
    const body = z.object({ content: briefingSchema }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid', fields: body.error.issues.map((i) => i.path.join('.')) }, 400);
    const grounding = checkBriefing(body.data.content, b.data_pack);
    await db.query(`UPDATE briefings SET content = $2::jsonb, title = $3, grounding = $4::jsonb, edited_by = $5, edited_at = now() WHERE id = $1`, [b.id, JSON.stringify(body.data.content), body.data.content.title, JSON.stringify(grounding), c.get('staff').name]);
    return c.json({ ok: true, grounding });
  });

  app.post('/:id/approve', async (c) => {
    if (!adminOnly(c)) return c.json({ error: 'not_allowed' }, 403);
    const b = await load(c.req.param('id'));
    if (!b || b.status !== 'draft') return c.json({ error: b ? 'wrong_status' : 'not_found' }, b ? 409 : 404);
    // send_after: when the worker sends it (ISO time; omitted = Monday 08:00 UTC, or now if that has passed; null = only on "Send now").
    const body = z.object({ send_after: z.iso.datetime({ offset: true }).nullable().optional() }).strict().safeParse((await readJson(c)) ?? {});
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const at = body.data.send_after === undefined ? sendTimeFor(iso(b.week_end)!.slice(0, 10)) : body.data.send_after;
    await db.query(`UPDATE briefings SET status = 'approved', approved_by = $2, approved_at = now(), send_after = $3 WHERE id = $1`, [b.id, c.get('staff').name, at]);
    await audit(deps, c.get('staff'), 'approved a Weekly Briefing', b.title, { grounding_ok: b.grounding?.ok ?? null });
    return c.json({ ok: true, send_after: at });
  });

  app.post('/:id/reopen', async (c) => {
    if (!adminOnly(c)) return c.json({ error: 'not_allowed' }, 403);
    const b = await load(c.req.param('id'));
    if (!b || b.status !== 'approved') return c.json({ error: b ? 'wrong_status' : 'not_found' }, b ? 409 : 404);
    await db.query(`UPDATE briefings SET status = 'draft', approved_by = NULL, approved_at = NULL, send_after = NULL WHERE id = $1`, [b.id]);
    await audit(deps, c.get('staff'), 'reopened a Weekly Briefing for editing', b.title);
    return c.json({ ok: true });
  });

  app.post('/:id/cancel', async (c) => {
    if (!adminOnly(c)) return c.json({ error: 'not_allowed' }, 403);
    const { rows } = await db.query<{ title: string }>(`UPDATE briefings SET status = 'cancelled' WHERE id = $1 AND status IN ('draft','approved') RETURNING title`, [c.req.param('id')]);
    if (!rows[0]) return c.json({ error: 'wrong_status' }, 409);
    await audit(deps, c.get('staff'), 'cancelled a Weekly Briefing', rows[0].title);
    return c.json({ ok: true });
  });

  /** Sends one copy to the signed-in admin's own address, so it can be checked in a real mailbox first. */
  app.post('/:id/test', async (c) => {
    if (!adminOnly(c)) return c.json({ error: 'not_allowed' }, 403);
    const b = await load(c.req.param('id'));
    if (!b) return c.json({ error: 'not_found' }, 404);
    const s = c.get('staff');
    const body = render(b.content, b.data_pack, { site: cfg.publicSiteUrl, unsubscribe: `${cfg.publicSiteUrl}/newsletter/unsubscribe/` });
    await deps.mail({ to: s.email, subject: `[Test] ${b.title}`, text: body.text, html: body.html });
    await audit(deps, s, 'sent a test copy of a Weekly Briefing to themselves', b.title);
    return c.json({ ok: true, to: s.email });
  });

  /** Starts sending in the background; progress shows on the briefing. Resumes if interrupted. */
  app.post('/:id/send', async (c) => {
    if (!adminOnly(c)) return c.json({ error: 'not_allowed' }, 403);
    const b = await load(c.req.param('id'));
    if (!b || !['approved', 'sending'].includes(b.status)) return c.json({ error: b ? 'not_approved' : 'not_found' }, b ? 409 : 404);
    const n = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM subscriptions WHERE status = 'confirmed'`)).rows[0]!.n;
    await audit(deps, c.get('staff'), 'sent a Weekly Briefing to subscribers', b.title, { recipients: n });
    const job = sendBriefing(db, deps.mail, cfg, b.id).catch((e) => console.error('[briefing] send failed:', (e as Error).message));
    if (c.req.query('wait') === '1') await job;   // used by tests
    return c.json({ queued: n }, 202);
  });

  return app;
}
