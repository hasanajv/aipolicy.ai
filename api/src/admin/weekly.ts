// Admin: aipolicy Monthly newsletter centre (formerly the Weekly), mounted at /admin/api/newsletter (area "newsletter").
// Monthly (migration 245): the automatic draft after each monthly update run, with the run it came from; "Draft again"
// (request 'regenerate') builds the draft again from what is published now.
// Approval, scheduling, sending, test sends, record approvals and money settings are admin-only. Long steps
// (preparing, rewriting a section) are recorded as requests and run by the worker within a minute.
import { Hono } from 'hono';
import { z } from 'zod';
import { diffWords } from 'diff';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { nextAutoSend, changeAutoSend, AutoSendError, autoSendState } from '../weekly/auto-send.js';
import { runsWaitingForApprovals } from '../weekly/monthly.js';
import { createEdition, current, approve, schedule, testSend, deliverability, renderPdfFor, approvalHolds } from '../weekly/editions.js';
import { contentSchema, saveVersion, textOf, SECTION_IDS } from '../weekly/generate.js';
import { renderContext, renderEmail, renderWeb, renderText } from '../weekly/render.js';
import { weeklySettings, setWeeklySetting, WEEKLY_DEFAULTS, type WeeklySettings } from '../weekly/settings.js';
import { noMailService, NO_MAIL_MESSAGE } from '../weekly/run.js';
import { CLASSES } from '../weekly/confidential.js';
import { getPrompt, promptHistory, savePrompt, activatePrompt } from '../ai/prompts.js';

const iso = (d: unknown) => (d == null ? null : new Date(d as string).toISOString());
const day = (d: unknown) => (d == null ? null : (d instanceof Date ? d.toISOString() : String(d)).slice(0, 10));
const uuid = /^[0-9a-f-]{36}$/i;
const PROMPTS = ['weekly-editor', 'weekly-selector'];

export function weeklyAdmin(deps: Deps) {
  const { db, cfg } = deps;
  const app = new Hono<AdminEnv>();
  const by = (c: any) => c.get('staff').name as string;
  const admin = (c: any) => c.get('staff').role === 'admin';
  const site = cfg.publicSiteUrl.replace(/\/$/, '');
  const one = async <T = any>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows[0]!;
  const edOut = (e: any) => ({ ...e, pdf: undefined, has_pdf: !!e.pdf, mu_run_id: e.mu_run_id == null ? null : Number(e.mu_run_id), run_link: e.mu_run_id == null ? null : `#/monthly-update/${Number(e.mu_run_id)}`, period_start: day(e.period_start), period_end: day(e.period_end), created_at: iso(e.created_at), updated_at: iso(e.updated_at),
    approved_at: iso(e.approved_at), scheduled_for: iso(e.scheduled_for), distributed_at: iso(e.distributed_at), requested_at: iso(e.requested_at) });

  // ---------------------------------------------------------------- 8.1 dashboard
  app.get('/overview', async (c) => {
    const subs = await one(`SELECT count(*)::int AS total, count(*) FILTER (WHERE status = 'confirmed')::int AS active, count(*) FILTER (WHERE status = 'pending')::int AS pending,
        count(*) FILTER (WHERE confirmed_at > now() - interval '30 days')::int AS new_30d, count(*) FILTER (WHERE 'test' = ANY(segments))::int AS test_group FROM subscriptions`);
    const ev = await one(`SELECT count(*) FILTER (WHERE kind = 'unsubscribed')::int AS unsubscribed, count(*) FILTER (WHERE kind = 'bounced')::int AS bounced, count(*) FILTER (WHERE kind = 'complained')::int AS complained
      FROM newsletter_events WHERE at > now() - interval '30 days'`);
    const suppressed = (await one<{ n: number }>(`SELECT count(*)::int AS n FROM suppressions`)).n;
    const last = (await db.query<any>(`SELECT * FROM newsletter_editions WHERE status = 'distributed' ORDER BY distributed_at DESC LIMIT 1`)).rows[0];
    const next = (await db.query<any>(`SELECT * FROM newsletter_editions WHERE status = 'scheduled' ORDER BY scheduled_for LIMIT 1`)).rows[0];
    const open = (await db.query<any>(`SELECT * FROM newsletter_editions WHERE status NOT IN ('distributed','archived') ORDER BY created_at DESC LIMIT 1`)).rows[0];
    const cand = open ? await one(`SELECT count(*)::int AS total, count(*) FILTER (WHERE eligible)::int AS eligible, count(*) FILTER (WHERE NOT eligible)::int AS excluded, count(*) FILTER (WHERE included)::int AS included,
        count(*) FILTER (WHERE classification = 'public_with_approval' AND approved_by IS NULL)::int AS pending_records FROM newsletter_candidates WHERE edition_id = $1`, [open.id]) : null;
    const history = (await db.query<any>(`SELECT id, number, status, cadence, mu_run_id, period_start, period_end, distributed_at, recipients, failures, pages, created_at, (SELECT content->>'headline' FROM newsletter_versions v WHERE v.edition_id = e.id AND v.version = e.current_version) AS headline
      FROM newsletter_editions e ORDER BY created_at DESC LIMIT 30`)).rows.map(edOut);
    const s = await weeklySettings(db);
    // The latest monthly update runs the newsletter handled (or has still to handle), newest first.
    const autoDrafts = (await db.query<any>(`SELECT r.id::int AS run_id, r.status AS run_status, r.finished_at, a.outcome, a.note, a.edition_id, a.at FROM mu_runs r LEFT JOIN newsletter_auto_drafts a ON a.run_id = r.id
        WHERE r.status IN ('completed','partial') ORDER BY r.finished_at DESC NULLS LAST LIMIT 5`)).rows.map((r) => ({ ...r, finished_at: iso(r.finished_at), at: iso(r.at), run_link: `#/monthly-update/${r.run_id}`, pending: !r.outcome }));
    return c.json({ publication: 'aipolicy Monthly', cadence: 'monthly', subscribers: { ...subs, ...ev, suppressed }, last: last ? edOut(last) : null, next: next ? edOut(next) : null, current: open ? { ...edOut(open), candidates: cand } : null, history, schedule: s.schedule, autoDrafts, autoSend: await nextAutoSend(db) });
  });

  // ---------------------------------------------------------------- 8.2 editions
  const createSchema = z.object({ start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), targetPages: z.number().int().min(2).max(6).optional(),
    language: z.string().regex(/^[a-z]{2}$/).optional(), categories: z.array(z.enum(['policy', 'research', 'society', 'watch'])).min(1).optional(), note: z.string().max(800).nullable().optional() }).strict();
  app.get('/editions', async (c) => c.json({ items: (await db.query<any>(`SELECT e.*, (SELECT content->>'headline' FROM newsletter_versions v WHERE v.edition_id = e.id AND v.version = e.current_version) AS headline FROM newsletter_editions e ORDER BY created_at DESC LIMIT 100`)).rows.map(edOut) }));
  app.post('/editions', async (c) => {
    const b = createSchema.safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    if ((b.data.start && !b.data.end) || (b.data.start && b.data.end && b.data.start > b.data.end)) return c.json({ error: 'invalid_period' }, 400);
    const id = await createEdition(db, by(c), b.data);
    await audit(deps, c.get('staff'), 'created a newsletter edition', id);
    return c.json({ id }, 201);
  });
  const load = async (id: string) => (uuid.test(id) ? await current(db, id) : null);
  app.get('/editions/:id', async (c) => {
    const x = await load(c.req.param('id'));
    if (!x) return c.json({ error: 'not_found' }, 404);
    const id = x.ed.id;
    const versions = (await db.query<any>(`SELECT version, source, editor, note, words, content_hash, checks->>'ok' AS ok, gen, at FROM newsletter_versions WHERE edition_id = $1 ORDER BY version DESC`, [id])).rows.map((v) => ({ ...v, ok: v.ok === 'true', at: iso(v.at) }));
    const candidates = (await db.query<any>(`SELECT * FROM newsletter_candidates WHERE edition_id = $1 ORDER BY included DESC, eligible DESC, score DESC NULLS LAST, module`, [id])).rows.map((r) => ({ ...r, event_date: day(r.event_date), published_date: day(r.published_date),
      // internal and confidential records are listed by reference only
      title: ['public', 'public_with_approval'].includes(r.classification) ? r.title : `(${r.classification} record)`, summary: ['public', 'public_with_approval'].includes(r.classification) ? r.summary : null }));
    const runs = (await db.query<any>(`SELECT task, model, input_tokens, output_tokens, cost_usd, ms, ok, at FROM ai_runs WHERE ref = $1 AND task LIKE 'weekly.%' ORDER BY at`, [id])).rows.map((r) => ({ ...r, cost_usd: r.cost_usd == null ? null : Number(r.cost_usd), at: iso(r.at) }));
    const deliveries = await one(`SELECT count(*) FILTER (WHERE status = 'sent')::int AS sent, count(*) FILTER (WHERE status = 'failed')::int AS failed FROM newsletter_deliveries WHERE edition_id = $1 AND kind = 'subscriber'`, [id]);
    const tests = (await db.query<any>(`SELECT version, to_staff, sent_by, ok, error, at FROM newsletter_test_sends WHERE edition_id = $1 ORDER BY at DESC LIMIT 20`, [id])).rows.map((t) => ({ ...t, at: iso(t.at) }));
    const staff = admin(c) ? (await db.query<any>(`SELECT id, name, role FROM staff_users WHERE active ORDER BY name`)).rows : [];
    const run = x.ed.mu_run_id ? (await db.query<any>(`SELECT id::int AS id, status, requested_by, finished_at FROM mu_runs WHERE id = $1`, [x.ed.mu_run_id])).rows[0] ?? null : null;
    return c.json({ edition: edOut(x.ed), monthlyUpdate: run ? { ...run, finished_at: iso(run.finished_at), link: `#/monthly-update/${run.id}` } : null, content: x.content, version: x.v ? { version: x.v.version, source: x.v.source, words: x.v.words, checks: x.v.checks, gen: x.v.gen, hash: x.v.content_hash } : null,
      approvalHolds: await approvalHolds(db, id), autoSend: await autoSendState(db, id), versions, candidates, costs: { runs, totalUsd: runs.some((r) => r.cost_usd != null) ? runs.reduce((a, r) => a + (r.cost_usd ?? 0), 0) : null }, deliveries, tests, staff, sections: SECTION_IDS, classes: CLASSES });
  });
  app.put('/editions/:id/settings', async (c) => {
    const x = await load(c.req.param('id'));
    if (!x) return c.json({ error: 'not_found' }, 404);
    if (['sending', 'distributed', 'archived'].includes(x.ed.status)) return c.json({ error: 'wrong_status' }, 409);
    const b = createSchema.extend({ excluded_refs: z.array(z.string().max(120)).max(500).optional(), forced_refs: z.array(z.string().max(120)).max(100).optional() }).safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const d = b.data, set: string[] = [], p: unknown[] = [x.ed.id];
    const put = (col: string, v: unknown) => { p.push(v); set.push(`${col} = $${p.length}`); };
    if (d.start) put('period_start', d.start); if (d.end) put('period_end', d.end); if (d.targetPages) put('target_pages', d.targetPages); if (d.language) put('language', d.language);
    if (d.categories) put('categories', d.categories); if (d.note !== undefined) put('editorial_note', d.note); if (d.excluded_refs) put('excluded_refs', d.excluded_refs); if (d.forced_refs) put('forced_refs', d.forced_refs);
    if (set.length) await db.query(`UPDATE newsletter_editions SET ${set.join(', ')}, updated_at = now() WHERE id = $1`, p);
    await audit(deps, c.get('staff'), 'changed newsletter edition settings', x.ed.id, { fields: Object.keys(d) });
    return c.json({ ok: true, note: 'Run the selection again for the change to apply.' });
  });
  app.post('/editions/:id/:what{prepare|select|section|regenerate}', async (c) => {
    const x = await load(c.req.param('id'));
    if (!x) return c.json({ error: 'not_found' }, 404);
    if (['sending', 'distributed', 'archived'].includes(x.ed.status)) return c.json({ error: 'wrong_status' }, 409);
    const what = c.req.param('what');
    if (what === 'regenerate' && x.ed.cadence !== 'monthly') return c.json({ error: 'not_monthly', message: 'Only a monthly edition is drafted from the template.' }, 409);
    if (what === 'regenerate' && ['approved', 'scheduled'].includes(x.ed.status)) return c.json({ error: 'wrong_status', message: 'The edition is approved. Drafting it again would remove the approval: withdraw the schedule first, or edit it.' }, 409);
    let arg: any = null;
    if (what === 'section') {
      const b = z.object({ section: z.enum(SECTION_IDS), instruction: z.string().trim().min(5).max(500) }).strict().safeParse(await readJson(c));
      if (!b.success) return c.json({ error: 'invalid' }, 400);
      if (!x.content) return c.json({ error: 'no_version' }, 409);
      arg = b.data;
    }
    await db.query(`UPDATE newsletter_editions SET request = $2, request_arg = $3::jsonb, request_by = $4, requested_at = now(), last_error = NULL WHERE id = $1`, [x.ed.id, what, arg ? JSON.stringify(arg) : null, by(c)]);
    await audit(deps, c.get('staff'), `asked for a newsletter ${what === 'prepare' ? 'preparation' : what === 'select' ? 'selection' : what === 'regenerate' ? 'new draft' : 'section rewrite'}`, x.ed.id, arg);
    return c.json({ queued: true, message: 'The worker picks this up within a minute.' });
  });
  // Candidates: an editor includes or excludes; an admin approves a "public with approval" record. Nothing here can
  // make an internal, confidential or restricted record eligible.
  app.post('/editions/:id/candidates/:action{include|exclude|reset|approve-record}', async (c) => {
    const x = await load(c.req.param('id'));
    const b = z.object({ ref: z.string().max(120) }).strict().safeParse(await readJson(c));
    if (!x || !b.success) return c.json({ error: x ? 'invalid' : 'not_found' }, x ? 400 : 404);
    const cand = (await db.query<any>(`SELECT * FROM newsletter_candidates WHERE edition_id = $1 AND ref = $2`, [x.ed.id, b.data.ref])).rows[0];
    if (!cand) return c.json({ error: 'not_found' }, 404);
    const a = c.req.param('action');
    if (a === 'approve-record') {
      if (!admin(c)) return c.json({ error: 'forbidden' }, 403);
      if (cand.classification !== 'public_with_approval') return c.json({ error: 'not_approvable', message: `A ${cand.classification} record cannot be approved for publication here.` }, 400);
      if (cand.pii?.length) return c.json({ error: 'blocked', message: `Blocked by the scan: ${cand.pii.join(', ')}` }, 400);
      await db.query(`UPDATE newsletter_candidates SET approved_by = $3, eligible = true, eligibility_reason = $4 WHERE edition_id = $1 AND ref = $2`, [x.ed.id, cand.ref, by(c), `Public with approval (approved by ${by(c)})`]);
    } else {
      if (a === 'include' && !cand.eligible) return c.json({ error: 'not_eligible', message: `Manual inclusion never overrides confidentiality: ${cand.eligibility_reason}` }, 400);
      const ex = new Set<string>(x.ed.excluded_refs ?? []), fo = new Set<string>(x.ed.forced_refs ?? []);
      ex.delete(cand.ref); fo.delete(cand.ref);
      if (a === 'include') fo.add(cand.ref); if (a === 'exclude') ex.add(cand.ref);
      await db.query(`UPDATE newsletter_editions SET excluded_refs = $2, forced_refs = $3, updated_at = now() WHERE id = $1`, [x.ed.id, [...ex], [...fo]]);
    }
    await audit(deps, c.get('staff'), `newsletter record: ${a}`, cand.ref);
    return c.json({ ok: true, note: a === 'approve-record' ? null : 'Run the selection again for the change to apply.' });
  });

  // ---------------------------------------------------------------- 8.5 editing
  app.put('/editions/:id/content', async (c) => {
    const x = await load(c.req.param('id'));
    if (!x) return c.json({ error: 'not_found' }, 404);
    if (['sending', 'distributed', 'archived'].includes(x.ed.status)) return c.json({ error: 'wrong_status' }, 409);
    const b = z.object({ content: contentSchema, note: z.string().trim().max(300).optional() }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid', issues: b.error.issues.slice(0, 5).map((i) => `${i.path.join('.')}: ${i.message}`) }, 400);
    const r = await saveVersion(db, x.ed.id, b.data.content, 'editor', by(c), b.data.note ?? 'Edited');
    await renderPdfFor(db, x.ed.id, cfg).catch(() => null);
    await audit(deps, c.get('staff'), 'edited a newsletter edition', x.ed.id, { version: r.version, approvalRemoved: !!x.ed.approved_version });
    return c.json({ version: r.version, checks: r.checks, approvalRemoved: !!x.ed.approved_version });
  });
  app.get('/editions/:id/versions/:v', async (c) => {
    const r = (await db.query<any>(`SELECT * FROM newsletter_versions WHERE edition_id = $1 AND version = $2`, [c.req.param('id'), Number(c.req.param('v'))])).rows[0];
    return r ? c.json({ ...r, at: iso(r.at) }) : c.json({ error: 'not_found' }, 404);
  });
  app.get('/editions/:id/compare', async (c) => {
    const id = c.req.param('id'), a = Number(c.req.query('a')), b = Number(c.req.query('b'));
    const vs = (await db.query<any>(`SELECT version, content FROM newsletter_versions WHERE edition_id = $1 AND version = ANY($2::int[])`, [id, [a, b]])).rows;
    const A = vs.find((v) => v.version === a), B = vs.find((v) => v.version === b);
    if (!A || !B) return c.json({ error: 'not_found' }, 404);
    return c.json({ a, b, parts: diffWords(textOf(A.content), textOf(B.content)).map((p) => ({ value: p.value, added: !!p.added, removed: !!p.removed })) });
  });

  // ---------------------------------------------------------------- 8.6 previews (the real templates)
  app.get('/editions/:id/preview/:format{email|web|text}', async (c) => {
    const x = await load(c.req.param('id'));
    if (!x?.content) return c.json({ error: 'not_found' }, 404);
    const v = Number(c.req.query('version')) || x.ed.current_version;
    const content = v === x.ed.current_version ? x.content : (await db.query<any>(`SELECT content FROM newsletter_versions WHERE edition_id = $1 AND version = $2`, [x.ed.id, v])).rows[0]?.content;
    if (!content) return c.json({ error: 'not_found' }, 404);
    const ctx = await renderContext(db, x.ed.id, site, { unsubscribe: `${site}/newsletter/unsubscribe/?token=preview`, preferences: `${site}/newsletter/preferences/?token=preview` }, cfg.publicApiUrl);
    const f = c.req.param('format');
    if (f === 'text') return c.text(renderText(content, ctx));
    return c.html(f === 'email' ? renderEmail(content, ctx) : renderWeb(content, ctx), 200, { 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src https: data:; frame-ancestors 'self'" });
  });
  app.get('/editions/:id/pdf', async (c) => {
    const x = await load(c.req.param('id'));
    if (!x?.content) return c.json({ error: 'not_found' }, 404);
    if (!x.ed.pdf || x.ed.pdf_version !== x.ed.current_version) { const r = await renderPdfFor(db, x.ed.id, cfg); if (!r) return c.json({ error: 'pdf_unavailable', message: 'No browser is available to render the PDF (set PDF_CHROMIUM_PATH or install Playwright).' }, 503); }
    const pdf = (await db.query<{ pdf: Uint8Array; pages: number }>(`SELECT pdf, pages FROM newsletter_editions WHERE id = $1`, [x.ed.id])).rows[0]!;
    return c.body(Buffer.from(pdf.pdf), 200, { 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="aipolicy-${x.ed.cadence === 'weekly' ? 'weekly' : 'monthly'}-draft.pdf"`, 'X-Pages': String(pdf.pages), 'Access-Control-Expose-Headers': 'X-Pages' });
  });

  // ---------------------------------------------------------------- 8.7 approval and distribution (admins)
  app.post('/editions/:id/approve', async (c) => {
    if (!admin(c)) return c.json({ error: 'forbidden', message: 'Only admins approve an edition for sending.' }, 403);
    const b = z.object({ version: z.number().int().min(1) }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'version_required' }, 400);
    try { const r = await approve(db, c.req.param('id'), b.data.version, by(c)); await audit(deps, c.get('staff'), 'approved a newsletter edition', c.req.param('id'), r); return c.json(r); }
    catch (e: any) { return c.json({ error: e.code ?? 'failed', message: e.message }, 409); }
  });
  app.post('/editions/:id/schedule', async (c) => {
    if (!admin(c)) return c.json({ error: 'forbidden' }, 403);
    const b = z.object({ at: z.string().datetime().optional(), now: z.boolean().optional(), segment: z.enum(['all', 'test', 'topics']).default('all') }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const at = b.data.now ? new Date() : b.data.at ? new Date(b.data.at) : null;
    if (!at) return c.json({ error: 'time_required' }, 400);
    // Without an e-mail service nothing would leave the server, yet the edition would be recorded as sent and appear in the public archive.
    if (noMailService(cfg)) return c.json({ error: 'no_mail_service', message: NO_MAIL_MESSAGE }, 409);
    try { await schedule(db, c.req.param('id'), at, b.data.segment); } catch (e: any) { return c.json({ error: e.code ?? 'failed', message: e.message }, 409); }
    await audit(deps, c.get('staff'), b.data.now ? 'started sending a newsletter edition' : 'scheduled a newsletter edition', c.req.param('id'), { at: at.toISOString(), segment: b.data.segment });
    return c.json({ status: 'scheduled', at: at.toISOString(), segment: b.data.segment, message: b.data.now ? 'Sending starts within a minute.' : null });
  });
  app.post('/editions/:id/unschedule', async (c) => {
    if (!admin(c)) return c.json({ error: 'forbidden' }, 403);
    const r = await db.query(`UPDATE newsletter_editions SET status = 'approved', scheduled_for = NULL WHERE id = $1 AND status = 'scheduled' RETURNING id`, [c.req.param('id')]);
    return r.rows.length ? c.json({ ok: true }) : c.json({ error: 'not_scheduled' }, 409);
  });
  app.post('/editions/:id/test', async (c) => {
    if (!admin(c)) return c.json({ error: 'forbidden' }, 403);
    const b = z.object({ staff_ids: z.array(z.string().regex(uuid)).min(1).max(10) }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    try { const r = await testSend(db, deps.mail, cfg, c.req.param('id'), b.data.staff_ids, by(c)); await audit(deps, c.get('staff'), 'sent a test newsletter', c.req.param('id'), { to: r.map((x) => x.to) }); return c.json({ results: r }); }
    catch (e: any) { return c.json({ error: e.code ?? 'failed', message: e.message }, 409); }
  });
  app.post('/editions/:id/archive', async (c) => {
    if (!admin(c)) return c.json({ error: 'forbidden' }, 403);
    await db.query(`UPDATE newsletter_editions SET status = 'archived', scheduled_for = NULL, updated_at = now() WHERE id = $1 AND status NOT IN ('sending')`, [c.req.param('id')]);
    await audit(deps, c.get('staff'), 'archived a newsletter edition', c.req.param('id'));
    return c.json({ ok: true });
  });

  // Research outputs moved to the Research area on 23 Nov 2026 (M7.3): /admin/api/research-outputs (admin/research-outputs.ts).
  // The newsletter still draws on the outputs classified for it (weekly/collect.ts).

  // ---------------------------------------------------------------- subscribers: groups; deliverability
  app.put('/subscribers/:id/segments', async (c) => {
    if (!admin(c)) return c.json({ error: 'forbidden' }, 403);
    const b = z.object({ segments: z.array(z.enum(['test'])).max(1) }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const r = await db.query(`UPDATE subscriptions SET segments = $2 WHERE id = $1 RETURNING id`, [Number(c.req.param('id')), b.data.segments]);
    await audit(deps, c.get('staff'), 'changed a subscriber’s group', `subscriber #${c.req.param('id')}`, b.data);
    return r.rows.length ? c.json({ ok: true }) : c.json({ error: 'not_found' }, 404);
  });
  app.get('/deliverability', async (c) => c.json(await deliverability(cfg)));

  // ---------------------------------------------------------------- automatic sending (owner decision of 25 Nov 2026)
  app.get('/automation', async (c) => {
    const s = await weeklySettings(db);
    return c.json({ settings: { autoSend: s.schedule.autoSend, reviewHours: s.schedule.reviewHours, sendDay: s.schedule.sendDay, sendAt: s.schedule.sendAt, afterMonthlyUpdate: s.schedule.afterMonthlyUpdate },
      next: await nextAutoSend(db), waiting_for_approvals: (await runsWaitingForApprovals(db)).map((id) => ({ run_id: id, link: `#/monthly-update/${id}` })),
      mail_configured: !!cfg.mail?.smtpUrl, can_change: admin(c),
      recent: (await db.query<any>(`SELECT a.edition_id, a.state, a.note, a.drafted_at, a.sent_at, e.number, e.period_start::text AS period_start, e.period_end::text AS period_end FROM newsletter_auto_sends a JOIN newsletter_editions e ON e.id = a.edition_id ORDER BY a.drafted_at DESC LIMIT 12`)).rows
        .map((r) => ({ ...r, drafted_at: iso(r.drafted_at), sent_at: iso(r.sent_at) })),
      rules: ['After a monthly update has finished and you have decided every database of it, the edition is drafted by itself from what was published (records and the month’s AI Policy News articles), with fixed sentences: no AI.',
        'It is checked (citations, the public check of every item) and waits for the review window. During the window you can open it, edit it, pause or cancel the automatic send.',
        'When the window has passed and the send time comes, the current version is approved on your standing decision of 25 Nov 2026 and sent to confirmed subscribers. Nothing unpublished can be included: every item is checked again right before sending.',
        'Without an e-mail service on the server nothing is sent: the edition is held and you are told here and on Home.'] });
  });
  app.post('/editions/:id/auto-send/:action{pause|resume|cancel}', async (c) => {
    const b = (await readJson(c).catch(() => null)) as any;
    const note = typeof b?.note === 'string' && b.note.trim() ? b.note.trim().slice(0, 500) : null;
    const action = c.req.param('action') as 'pause' | 'resume' | 'cancel';
    try {
      const r = await changeAutoSend(db, c.req.param('id'), action, by(c), note);
      await audit(deps, c.get('staff'), action === 'pause' ? 'paused the automatic send of aipolicy Monthly' : action === 'resume' ? 'resumed the automatic send of aipolicy Monthly' : 'cancelled the automatic send of aipolicy Monthly', c.req.param('id'), note ? { note } : undefined);
      return c.json({ ok: true, auto_send: r });
    } catch (e) {
      if (e instanceof AutoSendError) return c.json({ error: e.code, message: e.message }, e.code === 'not_found' ? 404 : 409);
      throw e;
    }
  });

  // ---------------------------------------------------------------- settings and prompts
  app.get('/settings', async (c) => c.json({ settings: await weeklySettings(db), defaults: WEEKLY_DEFAULTS }));
  const sch: { [K in keyof WeeklySettings]: z.ZodType<WeeklySettings[K]> } = {
    weights: z.object({ global: z.number().min(0).max(100), policy: z.number().min(0).max(100), research: z.number().min(0).max(100), society: z.number().min(0).max(100), novelty: z.number().min(0).max(100), international: z.number().min(0).max(100), evidence: z.number().min(0).max(100) }),
    schedule: z.object({ cadence: z.literal('monthly').default('monthly'), afterMonthlyUpdate: z.boolean(), monthDay: z.number().int().min(1).max(28).nullable(), prepareAt: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), sendAt: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), targetPages: z.number().int().min(2).max(6), language: z.string().regex(/^[a-z]{2}$/), notify: z.boolean(),
      autoSend: z.boolean().optional(), reviewHours: z.number().int().min(1).max(720).optional(), sendDay: z.number().int().min(1).max(28).nullable().optional() }) as unknown as z.ZodType<WeeklySettings['schedule']>,
    models: z.object({ select: z.string().max(80).nullable(), write: z.string().max(80).nullable(), complex: z.string().max(80).nullable(), maxCalls: z.number().int().min(1).max(30), maxOutputTokens: z.number().int().min(2000).max(64000), fallback: z.boolean() }),
    budget: z.object({ perEditionUsd: z.number().min(0).max(1000).nullable(), monthlyUsd: z.number().min(0).max(10000).nullable() }),
  };
  app.put('/settings/:key', async (c) => {
    const k = c.req.param('key') as keyof WeeklySettings;
    if (!sch[k]) return c.json({ error: 'not_found' }, 404);
    if (['models', 'budget'].includes(k) && !admin(c)) return c.json({ error: 'forbidden' }, 403);
    const b = sch[k].safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid', issues: b.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) }, 400);
    let value: any = b.data;
    if (k === 'schedule') {
      // The automatic sending (autoSend, reviewHours, sendDay) is kept unless given, and changed by administrators only.
      const cur = (await weeklySettings(db)).schedule;
      const v = b.data as WeeklySettings['schedule'];
      const touched = (['autoSend', 'reviewHours', 'sendDay'] as const).some((x) => v[x] !== undefined && v[x] !== cur[x]);
      if (touched && !admin(c)) return c.json({ error: 'forbidden', message: 'Only an administrator changes the automatic sending.' }, 403);
      value = { ...cur, ...Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined)) };
    }
    await setWeeklySetting(db, k, value, by(c));
    await audit(deps, c.get('staff'), 'changed aipolicy Monthly settings', k, b.data);
    return c.json({ ok: true });
  });
  app.get('/prompts/:name', async (c) => {
    const n = c.req.param('name');
    if (!PROMPTS.includes(n)) return c.json({ error: 'not_found' }, 404);
    return c.json({ ...(await promptHistory(db, n)), current: await getPrompt(db, n) });
  });
  app.post('/prompts/:name', async (c) => {
    const n = c.req.param('name');
    if (!PROMPTS.includes(n)) return c.json({ error: 'not_found' }, 404);
    const b = z.object({ text: z.string().trim().min(200).max(20000).optional(), note: z.string().max(300).optional(), activate: z.number().int().nullable().optional() }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    if (b.data.activate !== undefined) { await activatePrompt(db, n, b.data.activate).catch(() => null); return c.json({ ok: true }); }
    if (!b.data.text) return c.json({ error: 'invalid' }, 400);
    const v = await savePrompt(db, n, b.data.text, b.data.note ?? null, by(c));
    await audit(deps, c.get('staff'), 'saved a new newsletter prompt version', `${n} v${v}`);
    return c.json({ version: v });
  });

  return app;
}
