// Admin: AIPolicy Weekly newsletter centre, mounted at /admin/api/newsletter (area "newsletter").
// Approval, scheduling, sending, test sends, record approvals and money settings are admin-only. Long steps
// (preparing, rewriting a section) are recorded as requests and run by the worker within a minute.
import { Hono } from 'hono';
import { z } from 'zod';
import { diffWords } from 'diff';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { createEdition, current, approve, schedule, testSend, deliverability, renderPdfFor, approvalHolds } from '../weekly/editions.js';
import { editionSchema, saveVersion, textOf, SECTION_IDS } from '../weekly/generate.js';
import { renderContext, renderEmail, renderWeb, renderText } from '../weekly/render.js';
import { weeklySettings, setWeeklySetting, WEEKLY_DEFAULTS, type WeeklySettings } from '../weekly/settings.js';
import { noMailService, NO_MAIL_MESSAGE } from '../weekly/run.js';
import { CLASSES, scan } from '../weekly/confidential.js';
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
  const edOut = (e: any) => ({ ...e, pdf: undefined, has_pdf: !!e.pdf, period_start: day(e.period_start), period_end: day(e.period_end), created_at: iso(e.created_at), updated_at: iso(e.updated_at),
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
    const history = (await db.query<any>(`SELECT id, number, status, period_start, period_end, distributed_at, recipients, failures, pages, created_at, (SELECT content->>'headline' FROM newsletter_versions v WHERE v.edition_id = e.id AND v.version = e.current_version) AS headline
      FROM newsletter_editions e ORDER BY created_at DESC LIMIT 30`)).rows.map(edOut);
    const s = await weeklySettings(db);
    return c.json({ subscribers: { ...subs, ...ev, suppressed }, last: last ? edOut(last) : null, next: next ? edOut(next) : null, current: open ? { ...edOut(open), candidates: cand } : null, history, schedule: s.schedule });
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
    return c.json({ edition: edOut(x.ed), content: x.content, version: x.v ? { version: x.v.version, source: x.v.source, words: x.v.words, checks: x.v.checks, gen: x.v.gen, hash: x.v.content_hash } : null,
      approvalHolds: await approvalHolds(db, id), versions, candidates, costs: { runs, totalUsd: runs.some((r) => r.cost_usd != null) ? runs.reduce((a, r) => a + (r.cost_usd ?? 0), 0) : null }, deliveries, tests, staff, sections: SECTION_IDS, classes: CLASSES });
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
  app.post('/editions/:id/:what{prepare|select|section}', async (c) => {
    const x = await load(c.req.param('id'));
    if (!x) return c.json({ error: 'not_found' }, 404);
    if (['sending', 'distributed', 'archived'].includes(x.ed.status)) return c.json({ error: 'wrong_status' }, 409);
    const what = c.req.param('what');
    let arg: any = null;
    if (what === 'section') {
      const b = z.object({ section: z.enum(SECTION_IDS), instruction: z.string().trim().min(5).max(500) }).strict().safeParse(await readJson(c));
      if (!b.success) return c.json({ error: 'invalid' }, 400);
      if (!x.content) return c.json({ error: 'no_version' }, 409);
      arg = b.data;
    }
    await db.query(`UPDATE newsletter_editions SET request = $2, request_arg = $3::jsonb, request_by = $4, requested_at = now(), last_error = NULL WHERE id = $1`, [x.ed.id, what, arg ? JSON.stringify(arg) : null, by(c)]);
    await audit(deps, c.get('staff'), `asked for a newsletter ${what === 'prepare' ? 'preparation' : what === 'select' ? 'selection' : 'section rewrite'}`, x.ed.id, arg);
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
    const b = z.object({ content: editionSchema, note: z.string().trim().max(300).optional() }).strict().safeParse(await readJson(c));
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
    return c.body(Buffer.from(pdf.pdf), 200, { 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="aipolicy-weekly-draft.pdf"`, 'X-Pages': String(pdf.pages), 'Access-Control-Expose-Headers': 'X-Pages' });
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

  // ---------------------------------------------------------------- research outputs (classification by staff)
  const roSchema = z.object({ kind: z.enum(['publication', 'working_paper', 'preprint', 'report', 'dataset', 'project_update', 'finding', 'event', 'partnership', 'resource', 'methodology', 'debate']),
    title: z.string().trim().min(3).max(300), authors: z.string().max(400).nullable().optional(), institution: z.string().max(200).nullable().optional(), published_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    topic: z.string().max(80).nullable().optional(), summary: z.string().max(2000).nullable().optional(), key_findings: z.string().max(1500).nullable().optional(), url: z.string().url().max(500).nullable().optional(),
    peer_review: z.enum(['peer_reviewed', 'submitted', 'preprint', 'working_paper', 'not_peer_reviewed', 'not_applicable']).optional(), status: z.enum(['planned', 'in_progress', 'published', 'completed', 'cancelled']).optional(),
    classification: z.enum(['public', 'public_with_approval', 'internal', 'confidential', 'restricted']).optional(),
    // Research library (migration 027): what the public page shows besides the fields above.
    abstract: z.string().max(6000).nullable().optional(), doi: z.string().trim().regex(/^10\.\d{4,9}\/\S+$/).max(200).nullable().optional(), publisher: z.string().max(200).nullable().optional(),
    countries: z.array(z.string().regex(/^[A-Z]{2}$/)).max(40).optional(), topics: z.array(z.string().trim().toLowerCase().min(2).max(60)).max(12).optional(),
    related_record_ids: z.array(z.string().uuid()).max(20).optional(), ai_summary: z.boolean().optional(), updated_note: z.string().max(1000).nullable().optional() }).strict();
  /** On the website? The same rule as the public API (LIBRARY in routes/research.ts). */
  const roLive = (r: any) => !!r.published_at && !!r.slug && r.classification === 'public' && ['published', 'completed'].includes(r.status);
  const roScan = (r: any) => scan([r.title, r.abstract, r.summary, r.key_findings, r.updated_note].filter(Boolean).join(' '));
  /** Linked Hub records must exist (a mistyped id would silently show nothing). */
  const unknownRecords = async (ids?: string[]) => {
    if (!ids?.length) return [];
    const found = new Set((await db.query<{ id: string }>(`SELECT id FROM intel_records WHERE id = ANY($1::uuid[])`, [ids])).rows.map((r) => r.id));
    return ids.filter((i) => !found.has(i.toLowerCase()));
  };
  const noRecord = (c: any, ids: string[]) => c.json({ error: 'unknown_record', message: `No Intelligence Hub record has this id: ${ids.join(', ')}` }, 400);
  app.get('/research-outputs', async (c) => c.json({ items: (await db.query<any>(`SELECT * FROM research_outputs ORDER BY coalesce(published_on, created_at::date) DESC LIMIT 200`)).rows.map((r) => ({ ...r, published_on: day(r.published_on), created_at: iso(r.created_at), updated_at: iso(r.updated_at), classified_at: iso(r.classified_at),
    published_at: iso(r.published_at), reviewed_at: iso(r.reviewed_at), live: roLive(r), scan: roScan(r) })) }));
  app.post('/research-outputs', async (c) => {
    const b = roSchema.safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid', fields: b.error.issues.map((i) => i.path.join('.')) }, 400);
    const d = b.data;
    const missing = await unknownRecords(d.related_record_ids);
    if (missing.length) return noRecord(c, missing);
    const r = await db.query<{ id: string }>(`INSERT INTO research_outputs (kind, title, authors, institution, published_on, topic, summary, key_findings, url, peer_review, status, classification, classified_by, classified_at, created_by,
        abstract, doi, publisher, countries, topics, related_record_ids, ai_summary, updated_note)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19::text[],$20::text[],$21::uuid[],$22,$23) RETURNING id`,
      [d.kind, d.title, d.authors ?? null, d.institution ?? null, d.published_on ?? null, d.topic ?? null, d.summary ?? null, d.key_findings ?? null, d.url ?? null, d.peer_review ?? 'not_applicable', d.status ?? 'planned',
        d.classification ?? 'internal', d.classification ? by(c) : null, d.classification ? new Date() : null, by(c),
        d.abstract ?? null, d.doi ?? null, d.publisher ?? null, d.countries ?? [], d.topics ?? [], d.related_record_ids ?? [], d.ai_summary ?? false, d.updated_note ?? null]);
    await audit(deps, c.get('staff'), 'added a research output', d.title.slice(0, 120), { classification: d.classification ?? 'internal' });
    return c.json({ id: r.rows[0]!.id }, 201);
  });
  app.put('/research-outputs/:id', async (c) => {
    const b = roSchema.partial().safeParse(await readJson(c));
    if (!b.success || !uuid.test(c.req.param('id'))) return c.json({ error: 'invalid' }, 400);
    const d: any = { ...b.data };
    if (d.classification) { if (['public', 'public_with_approval'].includes(d.classification) && !admin(c)) return c.json({ error: 'forbidden', message: 'Only admins classify a record as public.' }, 403); d.classified_by = by(c); d.classified_at = new Date(); }
    const missing = await unknownRecords(d.related_record_ids);
    if (missing.length) return noRecord(c, missing);
    const cols = Object.keys(d);
    if (!cols.length) return c.json({ ok: true });
    const cast: Record<string, string> = { countries: '::text[]', topics: '::text[]', related_record_ids: '::uuid[]' };
    const r = await db.query(`UPDATE research_outputs SET ${cols.map((k, i) => `${k} = $${i + 2}${cast[k] ?? ''}`).join(', ')}, updated_at = now() WHERE id = $1 RETURNING id`, [c.req.param('id'), ...cols.map((k) => d[k])]);
    if (!r.rows.length) return c.json({ error: 'not_found' }, 404);
    await audit(deps, c.get('staff'), 'edited a research output', c.req.param('id'), { fields: cols, classification: d.classification ?? null });
    return c.json({ ok: true });
  });
  // Research library: an admin puts a Public, published/completed output on the website, or takes it off again.
  // Publishing is the editorial review: it records who reviewed the entry (never shown publicly) and when.
  const roSlug = async (title: string, id: string) => {
    const base = title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80).replace(/-$/, '') || 'output';
    for (let i = 0; ; i++) {
      const slug = i ? `${base}-${i + 1}` : base;
      if (!(await db.query(`SELECT 1 FROM research_outputs WHERE slug = $1 AND id <> $2`, [slug, id])).rows.length) return slug;
    }
  };
  app.post('/research-outputs/:id/publish', async (c) => {
    if (!admin(c)) return c.json({ error: 'forbidden', message: 'Only admins publish to the Research library.' }, 403);
    if (!uuid.test(c.req.param('id'))) return c.json({ error: 'invalid' }, 400);
    const r = (await db.query<any>(`SELECT * FROM research_outputs WHERE id = $1`, [c.req.param('id')])).rows[0];
    if (!r) return c.json({ error: 'not_found' }, 404);
    if (r.classification !== 'public') return c.json({ error: 'not_public', message: 'Only an output classified Public can be shown on the website.' }, 409);
    if (!['published', 'completed'].includes(r.status)) return c.json({ error: 'not_ready', message: 'Set the status to Published or Completed first.' }, 409);
    const found = roScan(r);
    if (found.length) return c.json({ error: 'scan', message: `The text contains personal or internal details (${found.join(', ')}). Fix the text first.` }, 409);
    const slug = r.slug ?? await roSlug(r.title, r.id);
    await db.query(`UPDATE research_outputs SET slug = $2, published_at = coalesce(published_at, now()), reviewed_by = $3, reviewed_at = now(), updated_at = now() WHERE id = $1`, [r.id, slug, by(c)]);
    await audit(deps, c.get('staff'), 'published a research output to the library', r.id, { slug });
    return c.json({ ok: true, slug, path: `/research/output/?slug=${slug}` });
  });
  app.post('/research-outputs/:id/unpublish', async (c) => {
    if (!admin(c)) return c.json({ error: 'forbidden', message: 'Only admins remove an output from the Research library.' }, 403);
    if (!uuid.test(c.req.param('id'))) return c.json({ error: 'invalid' }, 400);
    // The slug is kept, so the address stays the same if the output is published again.
    const r = await db.query<{ slug: string | null }>(`UPDATE research_outputs SET published_at = NULL, updated_at = now() WHERE id = $1 RETURNING slug`, [c.req.param('id')]);
    if (!r.rows.length) return c.json({ error: 'not_found' }, 404);
    await audit(deps, c.get('staff'), 'removed a research output from the library', c.req.param('id'), { slug: r.rows[0]!.slug });
    return c.json({ ok: true });
  });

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

  // ---------------------------------------------------------------- settings and prompts
  app.get('/settings', async (c) => c.json({ settings: await weeklySettings(db), defaults: WEEKLY_DEFAULTS }));
  const sch: { [K in keyof WeeklySettings]: z.ZodType<WeeklySettings[K]> } = {
    weights: z.object({ global: z.number().min(0).max(100), policy: z.number().min(0).max(100), research: z.number().min(0).max(100), society: z.number().min(0).max(100), novelty: z.number().min(0).max(100), international: z.number().min(0).max(100), evidence: z.number().min(0).max(100) }),
    schedule: z.object({ weekday: z.number().int().min(0).max(6), prepareAt: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), sendAt: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), windowDays: z.number().int().min(3).max(31), targetPages: z.number().int().min(2).max(6), language: z.string().regex(/^[a-z]{2}$/), notify: z.boolean() }),
    models: z.object({ select: z.string().max(80).nullable(), write: z.string().max(80).nullable(), complex: z.string().max(80).nullable(), maxCalls: z.number().int().min(1).max(30), maxOutputTokens: z.number().int().min(2000).max(64000), fallback: z.boolean() }),
    budget: z.object({ perEditionUsd: z.number().min(0).max(1000).nullable(), monthlyUsd: z.number().min(0).max(10000).nullable() }),
  };
  app.put('/settings/:key', async (c) => {
    const k = c.req.param('key') as keyof WeeklySettings;
    if (!sch[k]) return c.json({ error: 'not_found' }, 404);
    if (['models', 'budget'].includes(k) && !admin(c)) return c.json({ error: 'forbidden' }, 403);
    const b = sch[k].safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid', issues: b.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) }, 400);
    await setWeeklySetting(db, k, b.data as any, by(c));
    await audit(deps, c.get('staff'), 'changed AIPolicy Weekly settings', k, b.data);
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
