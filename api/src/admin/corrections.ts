// Admin: corrections and organisation responses (M7.5; docs/CORRECTIONS.md). Mounted at /admin/api/corrections.
// Route table row: dashboard:view / dashboard:edit; inside, every request, entry and response is limited to the datasets
// of the person's areas (Law & Standards and the Register: hub; Incident Map: incidents; News: news; observatories and
// Governance: observatories) — reading needs `<area>:view`, deciding and writing `<area>:edit`. Contact details are shown
// only to people who may decide. Every write is in the activity log.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { can, type Capability } from './permissions.js';
import { areaOf, organisationsNamed, resolveSubject, CORRECTABLE_DATASETS } from '../modules/corrections/subjects.js';
import {
  appealRequest, CorrectionError, createEntry, createRequest, decideRequest, deleteDraftEntry, draftResponse, ENTRY_KINDS, publishEntry, publishResponse, REQUEST_KINDS, STATUS_LABELS,
  updateDraftEntry, withdrawEntry, withdrawResponse,
} from '../modules/corrections/store.js';

const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());
const day = (v: unknown) => (v == null ? null : (v instanceof Date ? v.toISOString() : String(v)).slice(0, 10));
const REQ = 'CR-[0-9A-F]{8}';
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function correctionsAdmin(deps: Deps) {
  const { db, cfg } = deps;
  const app = new Hono<AdminEnv>();
  const may = (c: any, dataset: string, w: 'view' | 'edit') => can(c.get('staff').accountRole, `${areaOf(dataset)}:${w}` as Capability);
  const visible = (c: any) => CORRECTABLE_DATASETS.filter((d) => may(c, d, 'view'));
  const staff = (c: any) => ({ id: c.get('staff').id as string, name: c.get('staff').name as string });
  const fail = (c: any, e: unknown) => {
    if (e instanceof CorrectionError) return c.json({ error: e.code, message: e.message }, e.status);
    if ((e as any)?.code === '23514') return c.json({ error: 'rule', message: (e as Error).message }, 409);
    throw e;
  };
  const isAdmin = (c: any) => ['admin', 'super_admin'].includes(c.get('staff').accountRole);

  app.get('/meta', async (c) => c.json({
    kinds: REQUEST_KINDS, statuses: STATUS_LABELS, entry_kinds: ENTRY_KINDS, datasets: visible(c).map((d) => ({ id: d, area: areaOf(d), may_edit: may(c, d, 'edit') })),
    intake_open: ((await db.query<any>(`SELECT value FROM settings WHERE key = 'corrections.intake'`)).rows[0]?.value?.open ?? true) === true, may_switch_intake: isAdmin(c),
    decisions: { correction: ['in_review', 'needs_information', 'accepted', 'partly_accepted', 'rejected', 'duplicate', 'spam', 'withdrawn'], organisation_response: ['in_review', 'needs_information', 'declined', 'duplicate', 'spam', 'withdrawn'] },
  }));

  app.put('/settings/intake', async (c) => {
    if (!isAdmin(c)) return c.json({ error: 'not_allowed' }, 403);
    const b = z.object({ open: z.boolean() }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    await db.query(`INSERT INTO settings (key, value) VALUES ('corrections.intake', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [JSON.stringify({ open: b.data.open })]);
    await audit(deps, c.get('staff'), b.data.open ? 'opened the public correction and response form' : 'closed the public correction and response form');
    return c.json({ ok: true, open: b.data.open });
  });

  app.get('/', async (c) => {
    const q = c.req.query();
    const ds = visible(c).filter((d) => !q.dataset || d === q.dataset);
    const status = q.status ?? 'open';
    const rows = (await db.query<any>(`SELECT id, kind, dataset, subject_type, subject_id, subject_title, status, organisation, origin, consent_publish, assignee, created_at, decided_at, decided_by, answer_due_on, appeal_requested_at
      FROM corr_requests WHERE dataset = ANY($1::text[]) AND ($2 = 'all' OR ($2 = 'open' AND status IN ('received','in_review','needs_information')) OR status = $2) AND ($3::text IS NULL OR kind = $3)
      ORDER BY created_at DESC LIMIT 500`, [ds, status, q.kind ?? null])).rows;
    return c.json({ items: rows.map((r) => ({ ...r, created_at: iso(r.created_at), decided_at: iso(r.decided_at), answer_due_on: day(r.answer_due_on), appeal_requested_at: iso(r.appeal_requested_at), status_label: STATUS_LABELS[r.status] })) });
  });

  // A request received another way (e-mail, letter), recorded by a person.
  const recordSchema = z.object({ kind: z.enum(['correction', 'organisation_response']), dataset: z.string().max(40), record_id: z.string().trim().min(1).max(120), subject_type: z.string().max(40).optional(),
    part: z.string().max(200).optional(), message: z.string().trim().min(10).max(5000), source_url: z.url({ protocol: /^https?$/ }).max(1000).optional(), organisation: z.string().trim().max(200).optional(),
    name: z.string().trim().max(200).optional(), email: z.email().max(254).optional(), role: z.string().trim().max(200).optional(), consent_publish: z.boolean().optional() }).strict();
  app.post('/', async (c) => {
    const b = recordSchema.safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid', fields: b.error.issues.map((i) => i.path.join('.')) }, 400);
    if (!CORRECTABLE_DATASETS.includes(b.data.dataset) || !may(c, b.data.dataset, 'edit')) return c.json({ error: 'not_allowed' }, 403);
    try {
      const r = await createRequest(db, cfg.hashSecret, b.data, { kind: 'staff', by: c.get('staff').name });
      if (!r) return c.json({ error: 'not_public', message: 'Requests are recorded for public records only.' }, 404);
      await audit(deps, c.get('staff'), `recorded a ${b.data.kind.replace('_', ' ')} received another way`, r.id);
      return c.json({ id: r.id, repeat: r.repeat }, r.repeat ? 200 : 201);
    } catch (e) { return fail(c, e); }
  });

  // ---------------------------------------------------------------- public correction entries
  app.get('/entries', async (c) => {
    const q = c.req.query();
    const ds = visible(c).filter((d) => !q.dataset || d === q.dataset);
    const rows = (await db.query<any>(`SELECT e.*, (SELECT coalesce(r.subject_title, '') FROM corr_requests r WHERE r.id = e.request_id) AS request_title FROM corr_entries e
      WHERE e.dataset = ANY($1::text[]) AND ($2::text IS NULL OR e.subject_id = $2) AND ($3::text IS NULL OR e.state = $3) ORDER BY e.created_at DESC LIMIT 500`, [ds, q.record_id ?? null, q.state ?? null])).rows;
    return c.json({ items: rows.map((e) => ({ ...e, entry_date: day(e.entry_date), created_at: iso(e.created_at), published_at: iso(e.published_at), withdrawn_at: iso(e.withdrawn_at), updated_at: iso(e.updated_at) })) });
  });
  const entrySchema = z.object({ dataset: z.string().max(40), record_id: z.string().trim().min(1).max(120), subject_type: z.string().max(40).optional(), kind: z.enum(['correction', 'clarification', 'update']),
    entry_date: z.string().regex(DATE), summary: z.string().trim().min(5).max(1000), fields: z.array(z.string().trim().min(1).max(80)).max(10).optional(),
    version: z.number().int().min(1).nullable().optional(), request_id: z.string().regex(new RegExp(`^${REQ}$`)).nullable().optional(), high_impact: z.boolean().optional() }).strict();
  app.post('/entries', async (c) => {
    const b = entrySchema.safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid', fields: b.error.issues.map((i) => i.path.join('.')) }, 400);
    if (!CORRECTABLE_DATASETS.includes(b.data.dataset) || !may(c, b.data.dataset, 'edit')) return c.json({ error: 'not_allowed' }, 403);
    try {
      const r = await createEntry(db, b.data.dataset, b.data.record_id, b.data.subject_type, b.data, staff(c));
      await audit(deps, c.get('staff'), 'drafted a public correction entry', `${r.subject.subject_type}:${r.subject.subject_id}`, { entry: r.id });
      return c.json({ id: r.id }, 201);
    } catch (e) { return fail(c, e); }
  });
  const entryOf = async (c: any, w: 'view' | 'edit') => {
    const e = (await db.query<any>(`SELECT * FROM corr_entries WHERE id::text = $1`, [c.req.param('eid')])).rows[0];
    if (!e || !may(c, e.dataset, 'view')) return { res: c.json({ error: 'not_found' }, 404) };
    if (w === 'edit' && !may(c, e.dataset, 'edit')) return { res: c.json({ error: 'not_allowed' }, 403) };
    return { e };
  };
  app.put('/entries/:eid{[0-9]+}', async (c) => {
    const { e, res } = await entryOf(c, 'edit'); if (res) return res;
    const b = entrySchema.omit({ dataset: true, record_id: true, subject_type: true, request_id: true }).partial().strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid', fields: b.error.issues.map((i) => i.path.join('.')) }, 400);
    try { await updateDraftEntry(db, e.id, b.data); await audit(deps, c.get('staff'), 'edited a draft correction entry', `${e.subject_type}:${e.subject_id}`, { entry: e.id }); return c.json({ ok: true }); }
    catch (x) { return fail(c, x); }
  });
  app.post('/entries/:eid{[0-9]+}/publish', async (c) => {
    const { e, res } = await entryOf(c, 'edit'); if (res) return res;
    try { await publishEntry(db, e.id, staff(c)); await audit(deps, c.get('staff'), 'published a correction entry in the public history of a record', `${e.subject_type}:${e.subject_id}`, { entry: e.id }); return c.json({ ok: true }); }
    catch (x) { return fail(c, x); }
  });
  app.post('/entries/:eid{[0-9]+}/withdraw', async (c) => {
    const { e, res } = await entryOf(c, 'edit'); if (res) return res;
    const b = z.object({ note: z.string().trim().min(5).max(500) }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'note_required' }, 400);
    try { await withdrawEntry(db, e.id, b.data.note, staff(c)); await audit(deps, c.get('staff'), 'withdrew a published correction entry (public note)', `${e.subject_type}:${e.subject_id}`, { entry: e.id }); return c.json({ ok: true }); }
    catch (x) { return fail(c, x); }
  });
  app.delete('/entries/:eid{[0-9]+}', async (c) => {
    const { e, res } = await entryOf(c, 'edit'); if (res) return res;
    try { await deleteDraftEntry(db, e.id); await audit(deps, c.get('staff'), 'deleted a draft correction entry', `${e.subject_type}:${e.subject_id}`, { entry: e.id }); return c.json({ ok: true }); }
    catch (x) { return fail(c, x); }
  });

  // ---------------------------------------------------------------- one request
  const requestOf = async (c: any, w: 'view' | 'edit') => {
    const r = (await db.query<any>(`SELECT * FROM corr_requests WHERE id = $1`, [c.req.param('id')])).rows[0];
    if (!r || !may(c, r.dataset, 'view')) return { res: c.json({ error: 'not_found' }, 404) };
    if (w === 'edit' && !may(c, r.dataset, 'edit')) return { res: c.json({ error: 'not_allowed' }, 403) };
    return { r };
  };
  app.get(`/:id{${REQ}}`, async (c) => {
    const { r, res } = await requestOf(c, 'view'); if (res) return res;
    const editor = may(c, r.dataset, 'edit');
    const subject = await resolveSubject(db, r.dataset, r.subject_id, r.subject_type);
    const decisions = (await db.query<any>(`SELECT from_status, to_status, reason, by_name, at FROM corr_decisions WHERE request_id = $1 ORDER BY at, id`, [r.id])).rows;
    const entries = (await db.query<any>(`SELECT * FROM corr_entries WHERE subject_type = $1 AND subject_id = $2 ORDER BY created_at DESC`, [r.subject_type, r.subject_id])).rows;
    const response = (await db.query<any>(`SELECT * FROM corr_responses WHERE request_id = $1`, [r.id])).rows[0] ?? null;
    const versions = r.subject_type === 'news_stories'
      ? (await db.query<any>(`SELECT version, source AS changed_by_kind, editor AS changed_by, note AS reason, at, '[]'::jsonb AS fields FROM news_story_versions WHERE story_id::text = $1 ORDER BY version DESC LIMIT 20`, [r.subject_id])).rows
      : r.subject_type === 'gov_indicators'
        ? (await db.query<any>(`SELECT version, saved_by AS changed_by, change_note AS reason, saved_at AS at, '[]'::jsonb AS fields FROM gov_indicator_versions WHERE indicator_id = $1 ORDER BY version DESC LIMIT 20`, [r.subject_id])).rows
        : (await db.query<any>(`SELECT version, changed_by, reason, at, (SELECT coalesce(jsonb_agg(k), '[]'::jsonb) FROM jsonb_object_keys(changes) k) AS fields FROM rec_versions WHERE subject_type = $1 AND subject_id = $2 ORDER BY version DESC LIMIT 20`, [r.subject_type, r.subject_id])).rows;
    const others = (await db.query<any>(`SELECT id, kind, status, created_at FROM corr_requests WHERE subject_type = $1 AND subject_id = $2 AND id <> $3 ORDER BY created_at DESC LIMIT 20`, [r.subject_type, r.subject_id, r.id])).rows;
    const contact = editor ? { name: r.requester_name, email: r.requester_email, role: r.requester_role, erased_at: iso(r.contact_erased_at) } : { hidden: true, erased_at: iso(r.contact_erased_at) };
    const { requester_name: _n, requester_email: _e, requester_role: _r, fingerprint: _f, ...rest } = r;
    return c.json({
      request: { ...rest, answer_due_on: day(r.answer_due_on), appeal_requested_at: iso(r.appeal_requested_at), appeal_decided_at: iso(r.appeal_decided_at),
        appeal_possible: !r.appeal_requested_at && !!r.decided_at && !['received', 'in_review', 'needs_information', 'spam', 'duplicate', 'withdrawn', 'published'].includes(r.status) && new Date(r.decided_at).getTime() > Date.now() - 30 * 86_400_000,
        created_at: iso(r.created_at), updated_at: iso(r.updated_at), decided_at: iso(r.decided_at), consent_at: iso(r.consent_at), contact_erased_at: iso(r.contact_erased_at), content_erased_at: iso(r.content_erased_at), status_label: STATUS_LABELS[r.status] },
      contact, may_edit: editor,
      record: subject ? { public: true, title: subject.title, page_url: subject.page_url, version_source: subject.version_source } : { public: false, title: r.subject_title, page_url: null },
      organisations_named: r.kind === 'organisation_response' ? await organisationsNamed(db, r.subject_type, r.subject_id) : [],
      decisions: decisions.map((d) => ({ ...d, at: iso(d.at) })),
      versions: versions.map((v) => ({ ...v, at: iso(v.at) })),
      entries: entries.map((e) => ({ ...e, entry_date: day(e.entry_date), created_at: iso(e.created_at), published_at: iso(e.published_at), withdrawn_at: iso(e.withdrawn_at), updated_at: iso(e.updated_at) })),
      response: response ? { ...response, received_on: day(response.received_on), created_at: iso(response.created_at), published_at: iso(response.published_at), withdrawn_at: iso(response.withdrawn_at), updated_at: iso(response.updated_at) } : null,
      other_requests: others.map((o) => ({ ...o, created_at: iso(o.created_at) })),
    });
  });
  app.post(`/:id{${REQ}}/decision`, async (c) => {
    const { r, res } = await requestOf(c, 'edit'); if (res) return res;
    const b = z.object({ status: z.string().max(40), reason: z.string().trim().min(5).max(2000), duplicate_of: z.string().regex(new RegExp(`^${REQ}$`)).optional() }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid', fields: b.error.issues.map((i) => i.path.join('.')) }, 400);
    try {
      const d = await decideRequest(db, r.id, b.data.status, b.data.reason, staff(c), { duplicate_of: b.data.duplicate_of ?? null });
      await audit(deps, c.get('staff'), `decided a ${r.kind.replace('_', ' ')}: ${d.from} → ${d.to}`, r.id);
      return c.json({ ok: true, ...d });
    } catch (e) { return fail(c, e); }
  });
  // One appeal (second review) within 30 days of the decision (owner policy, 24 Nov 2026), recorded by a person.
  app.post(`/:id{${REQ}}/appeal`, async (c) => {
    const { r, res } = await requestOf(c, 'edit'); if (res) return res;
    const b = z.object({ note: z.string().trim().min(5).max(2000) }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'note_required' }, 400);
    try { const d = await appealRequest(db, r.id, b.data.note, staff(c)); await audit(deps, c.get('staff'), 'recorded an appeal (second review) of a correction decision', r.id); return c.json({ ok: true, ...d }); }
    catch (e) { return fail(c, e); }
  });
  const responseSchema = z.object({ public_text: z.string().trim().min(10).max(5000).optional(), edit_note: z.string().trim().max(500).nullable().optional(), source_url: z.url({ protocol: /^https?$/ }).max(1000).nullable().optional(),
    entity_id: z.string().max(80).nullable().optional(), review_note: z.string().max(2000).nullable().optional(), identity_check: z.string().trim().min(5).max(1000).nullable().optional() }).strict();
  app.post(`/:id{${REQ}}/response`, async (c) => {
    const { r, res } = await requestOf(c, 'edit'); if (res) return res;
    const b = responseSchema.safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid', fields: b.error.issues.map((i) => i.path.join('.')) }, 400);
    try { const id = await draftResponse(db, r.id, b.data, staff(c)); await audit(deps, c.get('staff'), 'prepared an organisation response for publication', r.id); return c.json({ id }); }
    catch (e) { return fail(c, e); }
  });
  app.post(`/:id{${REQ}}/response/publish`, async (c) => {
    const { r, res } = await requestOf(c, 'edit'); if (res) return res;
    const b = z.object({ reason: z.string().trim().min(5).max(2000) }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'reason_required' }, 400);
    try { await publishResponse(db, r.id, b.data.reason, staff(c)); await audit(deps, c.get('staff'), 'published an organisation response next to the record', r.id); return c.json({ ok: true }); }
    catch (e) { return fail(c, e); }
  });
  app.post(`/:id{${REQ}}/response/withdraw`, async (c) => {
    const { r, res } = await requestOf(c, 'edit'); if (res) return res;
    const b = z.object({ note: z.string().trim().min(5).max(500) }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'note_required' }, 400);
    try { await withdrawResponse(db, r.id, b.data.note, staff(c)); await audit(deps, c.get('staff'), 'withdrew a published organisation response (public note)', r.id); return c.json({ ok: true }); }
    catch (e) { return fail(c, e); }
  });

  return app;
}

