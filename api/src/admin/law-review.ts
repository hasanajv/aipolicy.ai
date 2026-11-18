// Admin API of the Law & Standards primary-source review (M2.6; intel/review.ts; docs/LAW-REVIEW.md), mounted at
// /admin/api/intel/law-review behind the Hub area (editors, admins, super admins; checked server-side by requireArea in
// admin/routes.ts). Reopening a closed review is for administrators only. Every action is written to the activity log.
// Nothing here fetches a page: the review reads the official texts the platform already stored.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import type { AdminEnv } from './auth.js';
import { audit, isAdminRole } from './auth.js';
import { worklist, reviewDetail, storedText, setChecklist, decideClaim, addQuote, withdrawQuote, proposeCorrection, setStatusNote, markReviewed, reopenReview, progress,
  CHECK_VALUES, DECISIONS, BRIEF_STATUSES, type BriefStatus, type Decision } from '../intel/review.js';

const uuid = /^[0-9a-f-]{36}$/;
const STATUS: Record<string, number> = { not_found: 404, reviewed: 409, not_reviewed: 409, not_published: 409, not_ready: 409, selection_mismatch: 400, note_required: 400, unchanged: 400, no_text: 400, too_long: 400 };
const fail = (c: any, e: any) => c.json({ error: e.code ?? 'failed', message: e.message, ...(e.blockers ? { blockers: e.blockers } : {}) }, (STATUS[e.code] ?? 400) as any);

export function lawReviewAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const body = async (c: any) => c.req.json().catch(() => null);
  const who = (c: any) => c.get('staff').name as string;
  app.use('/:id/*', async (c, next) => (c.req.param('id') === 'progress' || uuid.test(c.req.param('id')) ? next() : c.json({ error: 'invalid' }, 400)));

  app.get('/', async (c) => c.json(await worklist(db, c.req.query())));
  app.get('/progress', async (c) => c.json(await progress(db)));
  app.get('/:id', async (c) => {
    if (!uuid.test(c.req.param('id'))) return c.json({ error: 'invalid' }, 400);
    try { return c.json(await reviewDetail(db, c.req.param('id'))); } catch (e) { return fail(c, e); }
  });
  app.get('/:id/text/:version', async (c) => {
    const v = Number(c.req.param('version'));
    if (!Number.isInteger(v)) return c.json({ error: 'invalid' }, 400);
    try { return c.json(await storedText(db, c.req.param('id'), v)); } catch (e) { return fail(c, e); }
  });

  const act = (path: string, schema: z.ZodTypeAny, run: (c: any, b: any) => Promise<unknown>, what: string) =>
    app.post(path, async (c) => {
      const b = schema.safeParse(await body(c) ?? {});
      if (!b.success) return c.json({ error: 'invalid', message: b.error.issues[0]?.message }, 400);
      try {
        const out = await run(c, b.data);
        await audit(deps, c.get('staff'), what, c.req.param('id'), { ...(b.data as object), ...(out && typeof out === 'object' ? { result: out } : {}) });
        return c.json({ ok: true, ...(out && typeof out === 'object' ? out : {}) });
      } catch (e) { return fail(c, e); }
    });

  act('/:id/checklist', z.object({ step: z.string().max(40), value: z.enum(['open', ...Object.keys(CHECK_VALUES)] as [string, ...string[]]), note: z.string().trim().max(2000).optional() }).strict(),
    (c, b) => setChecklist(db, c.req.param('id'), b.step, b.value, b.note ?? null, who(c)), 'law review: answered a checklist step');
  act('/:id/claims', z.object({ origin_table: z.string().max(60), origin_id: z.string().max(80), origin_part: z.string().max(40).optional(), decision: z.enum(Object.keys(DECISIONS) as [Decision, ...Decision[]]),
    note: z.string().trim().max(2000).optional(), quote_id: z.number().int().positive().nullable().optional() }).strict(),
    (c, b) => decideClaim(db, c.req.param('id'), b, who(c)), 'law review: decided a claim against the official text');
  act('/:id/quotes', z.object({ version_id: z.number().int().positive(), char_start: z.number().int().min(0), char_end: z.number().int().positive(), text: z.string().min(1).max(2000),
    field: z.string().max(40), page: z.number().int().positive().nullable().optional(), section: z.string().trim().max(200).nullable().optional() }).strict(),
    (c, b) => addQuote(db, c.req.param('id'), b, who(c)), 'law review: added an exact quotation from the stored official text');
  app.post('/:id/quotes/:qid/withdraw', async (c) => {
    const q = Number(c.req.param('qid'));
    if (!Number.isInteger(q)) return c.json({ error: 'invalid' }, 400);
    try { await withdrawQuote(db, c.req.param('id'), q, who(c)); } catch (e) { return fail(c, e); }
    await audit(deps, c.get('staff'), 'law review: withdrew a quotation', c.req.param('id'), { quote: q });
    return c.json({ ok: true });
  });
  act('/:id/corrections', z.object({ field: z.string().max(40), value: z.union([z.string().max(20000), z.number(), z.boolean(), z.null(), z.array(z.string().max(200)).max(50)]),
    reason: z.string().trim().min(5, 'A reason is required').max(2000), quote_id: z.number().int().positive().nullable().optional() }).strict(),
    (c, b) => proposeCorrection(db, c.req.param('id'), b, who(c)), 'law review: proposed a field correction (decided in Verify)');
  act('/:id/status-note', z.object({ brief_status: z.enum(Object.keys(BRIEF_STATUSES) as [BriefStatus, ...BriefStatus[]]), note: z.string().trim().min(3, 'A note is required').max(2000) }).strict(),
    (c, b) => setStatusNote(db, c.req.param('id'), b, who(c)), 'law review: recorded the legal-status mapping (review note)');
  act('/:id/reviewed', z.object({ note: z.string().trim().max(2000).optional() }).strict(),
    (c, b) => markReviewed(db, c.req.param('id'), b, who(c)), 'law review: marked a record reviewed by an editor');
  app.post('/:id/reopen', async (c) => {
    if (!isAdminRole(c.get('staff').accountRole)) return c.json({ error: 'not_allowed', message: 'Only an administrator can reopen a review.' }, 403);
    const b = z.object({ reason: z.string().trim().min(5).max(2000) }).strict().safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid', message: 'A reason is required' }, 400);
    try { await reopenReview(db, c.req.param('id'), b.data.reason, who(c)); } catch (e) { return fail(c, e); }
    await audit(deps, c.get('staff'), 'law review: reopened a review (record back to the bulk-publication wording)', c.req.param('id'), { reason: b.data.reason });
    return c.json({ ok: true });
  });
  return app;
}
