// Admin API for the AI Incident Map (/admin/api/incidents). Area "reports" (the Bias Registry: admins and analysts).
//
// Roles mirror the Bias Reports: an analyst reviews, edits and publishes like an admin. Three things are admin only,
// as in the study plan: publishing a case although its checklist has open items ("Publish anyway", logged), deleting
// a case, removing a public correction, saving an edit that would leave a PUBLISHED case with a newly open checklist
// item ("Save anyway", logged), and unpublishing several cases at once. Every change writes the case's own audit trail (im_history) and the
// panel's activity log; every change the public can see on a published case writes the public list of changes.
// The monthly check is never run in the web request: it is queued (im_runs) and the worker carries it out.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import type { AdminEnv } from './auth.js';
import { audit } from './auth.js';
import { monthlySettings, nextScheduled } from '../intel/monthly.js';
import { SECTORS, SYSTEM_TYPES, AI_INVOLVED, DEPLOYER_TYPES, HARM_TYPES, PROTECTED_GROUNDS, LEGAL_STATUSES, SOURCE_TYPES, RELATED_KINDS, CONFIDENCE, STATES, STATUS_GROUPS, FIELD_LABELS,
  adminMeta, countryName, labelOf } from '../incidents/constants.js';
import { recordVersion } from '../modules/publishing/versions.js';
import { EDITABLE_FIELDS, PUBLIC_FIELDS, EditorialError, addChange, addHistory, checklist, diffFields, ensureFeeds, incidentSettings, setIncidentSettings, iso, loadCase, moveCase, publishCase, replaceSources, replaceTimeline, setFields,
  sourceContent, eventContent, reachable, caseAfter, guardPublished, type FieldDiff, type CheckItem } from '../incidents/store.js';
import { hit } from '../ratelimit.js';
import { publicHttpUrl } from '../news/web.js';
import { ISO_DATE, httpUrl, publicId, slugOf } from '../incidents/validate.js';
import { INCIDENTS_JOB, RUN_COLS, queueRun, shapeRun, checkCaseLinks, type RunRow } from '../incidents/monthly.js';
import { publicCase } from '../routes/incidents.js';
import { AREAS } from './auth.js';
import { markReviewed, setReviewer, refreshReviewSchedule } from '../incidents/review.js';
import { submitCandidate, SubmitError, UPLOAD_TYPES } from '../incidents/submit.js';
import { findDuplicates } from '../incidents/dedup.js';

const ID = /^IM-[0-9A-F]{4,12}$/;
const PAGE = 30;
const likeOf = (q: string) => `%${q.replace(/[%_\\]/g, (m) => '\\' + m)}%`;
const str = (max: number) => z.string().trim().max(max).nullable().optional();
const isoDate = z.string().trim().regex(ISO_DATE).nullable().optional();
const codeOf = (m: Record<string, unknown>) => z.string().refine((v) => v in m).nullable().optional();
const fieldsSchema = z.object({
  key: z.string().trim().regex(/^[a-z0-9][a-z0-9-]{2,119}$/).optional(),
  title: z.string().trim().min(1).max(300).optional(), case_name: str(500), summary: z.string().trim().max(6000).optional(), what_the_system_did: z.string().trim().max(3000).optional(),
  country: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).optional(), other_countries: z.array(z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/)).max(60).optional(), place: str(200),
  lat: z.number().min(-90).max(90).nullable().optional(), lon: z.number().min(-180).max(180).nullable().optional(), date_start: isoDate, date_key: isoDate,
  sector: codeOf(SECTORS), system_name: str(300), system_type: codeOf(SYSTEM_TYPES), ai_involved: codeOf(AI_INVOLVED), deployer: z.string().trim().max(400).optional(), deployer_type: codeOf(DEPLOYER_TYPES), developer: str(400),
  harm_types: z.array(z.string().refine((v) => v in HARM_TYPES)).max(20).optional(), affected_groups: z.array(z.string().trim().min(1).max(200)).max(40).optional(),
  protected_grounds: z.array(z.string().refine((v) => v in PROTECTED_GROUNDS)).max(20).optional(), people_affected: str(600), status_as_of: isoDate, outcome: str(4000),
  sanction_amount: z.number().min(0).max(1e15).nullable().optional(), sanction_currency: str(8), subject_position: str(4000), evidence_grade: z.enum(['A', 'B', 'C']).nullable().optional(),
  related: z.array(z.object({ kind: z.string().refine((v) => v in RELATED_KINDS), note: str(600), url: z.string().trim().max(2000).nullable().optional() }).strict()).max(30).optional(),
  collector_confidence: codeOf(CONFIDENCE), review_note: str(4000), editor_notes: str(20000), hold_reason: str(1000), status_source_url: z.string().trim().max(2000).nullable().optional(),

  // M2.2 brief fields (migration 191)
  region: str(200), city: str(200), investigation_date: isoDate, proceeding: str(600), subject_position_date: isoDate,
  authority_entity_id: z.string().trim().regex(/^E-[A-Z]+-[0-9A-Fa-f]{6,16}$/).nullable().optional(), authority_role: z.enum(['court', 'regulator', 'inquiry', 'ombudsman', 'other']).nullable().optional(),
}).strict();
const sourceSchema = z.object({ url: z.string().trim().max(2000), title: str(600), publisher: str(300), type: codeOf(SOURCE_TYPES), date: isoDate, language: str(12), supports: str(1200), quote: str(1200) }).strict();
const eventSchema = z.object({ date: isoDate, event: z.string().trim().min(1).max(1200), source: z.number().int().min(0).max(200).nullable().optional() }).strict();
/** A feed is fetched by the worker from inside our network: its address must be a public one (no localhost, no private or link-local address). */
const feedUrl = (v: unknown): string | null => { const u = httpUrl(v); return u && publicHttpUrl(u) ? u : null; };
const NOT_PUBLIC = 'A feed needs a name and a public web address (not localhost or an internal address).';
const NO_LEGAL_STATUS = 'The legal status is changed with its own action, which asks for the source of the new status.';

export function incidentsAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const body = async (c: any) => c.req.json().catch(() => null);
  const isAdmin = (c: any) => c.get('staff').role === 'admin';
  const fail = (c: any, e: unknown) => {
    if (e instanceof EditorialError) return c.json({ error: e.code, ...e.extra }, e.status as 400);
    throw e;
  };
  const meta = () => adminMeta(EDITABLE_FIELDS);
  /** A case for the panel: everything, with its checklist and trails. */
  const full = async (id: string) => {
    const cse = await loadCase(db, id);
    if (!cse) return null;
    const history = (await db.query<any>(`SELECT id::int AS id, at, actor, action, fields, note FROM im_history WHERE case_id = $1 ORDER BY id DESC LIMIT 400`, [id])).rows;
    const corrections = (await db.query<any>(`SELECT id::int AS id, to_char(date, 'YYYY-MM-DD') AS date, note, created_by, created_at FROM im_corrections WHERE case_id = $1 ORDER BY date DESC, id DESC`, [id])).rows;
    const changes = (await db.query<any>(`SELECT id::int AS id, change, date, note, created_by FROM im_changes WHERE case_id = $1 ORDER BY id DESC LIMIT 200`, [id])).rows;
    const candidate = (await db.query<any>(`SELECT id::int AS id, title, url, publisher FROM im_candidates WHERE promoted_case_id = $1 ORDER BY id LIMIT 5`, [id])).rows;
    const list = checklist(cse);
    return { ...cse, country_name: countryName(cse.country), created_at: iso(cse.created_at), updated_at: iso(cse.updated_at), published_at: iso(cse.published_at), first_published_at: iso(cse.first_published_at),
      public_updated_at: iso(cse.public_updated_at), edited_at: iso(cse.edited_at), imported_at: iso(cse.imported_at),
      last_reviewed_at: iso(cse.last_reviewed_at), next_review_at: iso(cse.next_review_at), last_checked_at: iso(cse.last_checked_at),
      sources: cse.sources.map((s: any) => ({ ...s, retrieved_at: iso(s.retrieved_at), last_checked: iso(s.last_checked), reachable: reachable(s) })),
      checklist: list, checklist_open: list.filter((x) => !x.ok).length,
      history: history.map((h) => ({ ...h, at: iso(h.at), fields: (h.fields ?? []).map((f: FieldDiff) => ({ ...f, label: FIELD_LABELS[f.field] ?? f.field })) })),
      corrections: corrections.map((x) => ({ ...x, created_at: iso(x.created_at) })), changes: changes.map((x) => ({ ...x, date: iso(x.date) })), from_candidates: candidate,
      labels: { legal_status: labelOf(LEGAL_STATUSES, cse.legal_status), status_group: STATUS_GROUPS.find((g) => g.code === cse.status_group)?.label ?? null, sector: labelOf(SECTORS, cse.sector) } };
  };
  const exists = async (id: string) => (ID.test(id) ? (await db.query<any>(`SELECT id, title, state, key FROM im_cases WHERE id = $1`, [id])).rows[0] ?? null : null);

  // ---------------------------------------------------------------- overview
  app.get('/', async (c) => {
    await ensureFeeds(db);
    const settings = await monthlySettings(db);
    const own = await incidentSettings(db);
    const states = (await db.query<{ state: string; n: number }>(`SELECT state, count(*)::int AS n FROM im_cases GROUP BY 1`)).rows;
    const groups = (await db.query<any>(`SELECT status_group AS code, count(*)::int AS n, count(*) FILTER (WHERE state = 'published')::int AS published FROM im_cases WHERE state NOT IN ('rejected') GROUP BY 1`)).rows;
    const att = (await db.query<any>(`SELECT
        (SELECT count(*)::int FROM im_cases WHERE status_review_due AND state IN ('published','in_review','candidate')) AS status_review_due,
        (SELECT count(DISTINCT s.case_id)::int FROM im_sources s JOIN im_cases c ON c.id = s.case_id WHERE c.state = 'published' AND s.ok = false) AS broken_links,
        (SELECT count(*)::int FROM im_cases WHERE dead_primary_source AND state = 'published') AS dead_primary_source,
        (SELECT count(*)::int FROM im_candidates WHERE state = 'new') AS candidates,
        (SELECT count(*)::int FROM im_cases WHERE import_pending IS NOT NULL AND state = 'published') AS import_pending,
        (SELECT count(*)::int FROM im_cases WHERE hold_reason IS NOT NULL AND state <> 'published') AS held,
        (SELECT count(*)::int FROM im_cases WHERE state = 'in_review') AS in_review,
        (SELECT count(*)::int FROM im_cases WHERE review_overdue AND state = 'published') AS review_overdue,
        (SELECT count(*)::int FROM im_candidates WHERE state = 'new' AND jsonb_array_length(possible_duplicates) > 0) AS candidates_possible_duplicates`)).rows[0];
    const runs = (await db.query<RunRow>(`SELECT ${RUN_COLS} FROM im_runs ORDER BY id DESC LIMIT 12`)).rows;
    const open = runs.find((r) => r.status === 'queued' || r.status === 'running'), last = runs.find((r) => !['queued', 'running'].includes(r.status));
    const worker = (await db.query<any>(`SELECT max(started_at) AS at, max(started_at) FILTER (WHERE ok) AS ok_at FROM job_runs WHERE job = $1`, [INCIDENTS_JOB])).rows[0];
    const paused = ((await db.query<{ value: string[] }>(`SELECT value FROM settings WHERE key = 'jobs.paused'`)).rows[0]?.value ?? []).includes(INCIDENTS_JOB);
    const imp = (await db.query<{ value: any }>(`SELECT value FROM settings WHERE key = 'incidents.import'`)).rows[0]?.value ?? null;
    const recent = (await db.query<any>(`SELECT h.at, h.actor, h.action, h.note, c.id, c.title FROM im_history h JOIN im_cases c ON c.id = h.case_id WHERE h.action NOT IN ('imported','import_update','link_check') ORDER BY h.id DESC LIMIT 10`)).rows;
    const files = (await db.query<any>(`SELECT id::int AS id, period, kind, filename, bytes::int AS bytes, cases, created_at FROM im_files WHERE kind <> 'run_log' ORDER BY created_at DESC LIMIT 8`)).rows;
    return c.json({
      counts: { total: states.reduce((n, s) => n + s.n, 0), by_state: Object.keys(STATES).map((code) => ({ code, label: STATES[code]!.label, n: states.find((s) => s.state === code)?.n ?? 0 })),
        by_status_group: STATUS_GROUPS.map((g) => ({ code: g.code, label: g.label, n: groups.find((x) => x.code === g.code)?.n ?? 0, published: groups.find((x) => x.code === g.code)?.published ?? 0 })) },
      attention: att, import: imp,
      schedule: { enabled: settings.enabled, day: settings.day, hour_utc: settings.hour, next_scheduled: iso(nextScheduled(new Date(), settings)), status_review_months: own.statusReviewMonths,
        review_months: own.reviewMonths, duplicate_window_days: own.duplicateWindowDays,
        note: 'Same day and hour as the Intelligence Hub monthly run (its schedule settings). The check is run by the worker service; no AI is used and nothing is published by it.' },
      worker: { last_tick: iso(worker?.at), last_ok_tick: iso(worker?.ok_at), job_paused: paused },
      current: open ? shapeRun(open, true) : null, last_run: last ? shapeRun(last, true) : null, runs: runs.map((r) => { const { log: _l, feeds: _f, ...rest } = shapeRun(r); return rest; }),
      recent: recent.map((r) => ({ ...r, at: iso(r.at) })), files: files.map((f) => ({ ...f, created_at: iso(f.created_at) })),
      can: { publish: true, publish_anyway: isAdmin(c), save_anyway: isAdmin(c), bulk_unpublish: isAdmin(c), delete: isAdmin(c) },
    });
  });
  app.get('/meta', (c) => c.json(meta()));

  app.post('/run', async (c) => {
    const r = await queueRun(db, { by: c.get('staff').name, trigger: 'manual' });
    if (r.created) await audit(deps, c.get('staff'), 'queued the monthly check of the AI Incident Map', String(r.run.id));
    return c.json({ created: r.created, run: shapeRun(r.run) }, r.created ? 201 : 200);
  });
  app.get('/runs/:id', async (c) => {
    if (!/^\d{1,12}$/.test(c.req.param('id'))) return c.json({ error: 'not_found' }, 404);
    const r = (await db.query<RunRow>(`SELECT ${RUN_COLS} FROM im_runs WHERE id = $1`, [Number(c.req.param('id'))])).rows[0];
    if (!r) return c.json({ error: 'not_found' }, 404);
    // M4.6: the run's queue jobs (one per feed, one per host of the link check).
    const jobs = (await db.query<any>(`SELECT i.kind, i.item, i.status, i.error, i.attempts, j.id::int AS job_id, j.status AS job_status, j.dead_at IS NOT NULL AS dead, j.last_error_class
      FROM im_run_items i LEFT JOIN intel_jobs j ON j.id = i.job_id WHERE i.run_id = $1 ORDER BY i.run_key DESC, i.kind, i.position`, [r.id])).rows;
    return c.json({ ...shapeRun(r, true), jobs });
  });

  // ---------------------------------------------------------------- cases: list
  const ATTENTION = `(c.status_review_due OR c.dead_primary_source OR c.import_pending IS NOT NULL OR EXISTS (SELECT 1 FROM im_sources s WHERE s.case_id = c.id AND s.ok = false))`;
  app.get('/cases', async (c) => {
    const q = c.req.query();
    const where: string[] = ['true'], params: unknown[] = [];
    const p = (v: unknown) => { params.push(v); return `$${params.length}`; };
    if (q.state && STATES[q.state]) where.push(`c.state = ${p(q.state)}`);
    if (q.state === 'open') where.push(`c.state IN ('candidate','in_review')`);
    if (q.country && /^[A-Za-z]{2}$/.test(q.country)) where.push(`c.country = ${p(q.country.toUpperCase())}`);
    if (q.status && LEGAL_STATUSES[q.status]) where.push(`c.legal_status = ${p(q.status)}`);
    if (q.status_group && STATUS_GROUPS.some((g) => g.code === q.status_group)) where.push(`c.status_group = ${p(q.status_group)}`);
    if (q.grade && /^[ABC]$/.test(q.grade)) where.push(`c.evidence_grade = ${p(q.grade)}`);
    if (q.confidence && CONFIDENCE[q.confidence]) where.push(`c.collector_confidence = ${p(q.confidence)}`);
    if (q.sector && SECTORS[q.sector]) where.push(`c.sector = ${p(q.sector)}`);
    if (q.attention === '1') where.push(ATTENTION);
    if (q.held === '1') where.push('c.hold_reason IS NOT NULL');
    if (q.review === 'overdue') where.push(`c.review_overdue AND c.state = 'published'`);
    if (q.reviewer?.trim()) where.push(`c.reviewer = ${p(q.reviewer.trim().slice(0, 120))}`);
    const text = q.q?.trim().slice(0, 120);
    if (text) { const like = p(likeOf(text)); where.push(`(aip_fold(c.title) ILIKE aip_fold(${like}) OR aip_fold(c.deployer) ILIKE aip_fold(${like}) OR aip_fold(c.case_name) ILIKE aip_fold(${like}) OR c.key ILIKE ${like} OR c.id = upper(${p(text)}))`); }
    const page = Math.max(1, Math.min(10_000, Number(q.page) || 1));
    const sorts: Record<string, string> = { updated: 'c.updated_at DESC', date: 'c.date_key DESC NULLS LAST', title: 'lower(c.title)', country: 'c.country, lower(c.title)', status: 'c.legal_status, lower(c.title)', grade: 'c.evidence_grade, lower(c.title)',
      state: 'c.state, lower(c.title)' };
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM im_cases c WHERE ${where.join(' AND ')}`, params)).rows[0]!.n;
    const rows = (await db.query<any>(`SELECT c.id, c.key, c.title, c.country, c.deployer, c.sector, c.date_key, c.legal_status, c.status_group, c.status_as_of, c.evidence_grade, c.collector_confidence, c.state, c.collector, c.review_note, c.hold_reason,
        c.status_review_due, c.dead_primary_source, c.import_pending IS NOT NULL AS import_pending, c.reviewer, c.next_review_at, c.review_overdue, c.last_checked_at, c.published_at, c.published_by, c.updated_at, c.edited_at, c.edited_by, c.subject_position IS NOT NULL AS has_position,
        (SELECT count(*)::int FROM im_sources s WHERE s.case_id = c.id) AS sources, (SELECT count(*)::int FROM im_sources s WHERE s.case_id = c.id AND s.ok = false) AS broken_sources
      FROM im_cases c WHERE ${where.join(' AND ')} ORDER BY ${sorts[q.sort ?? ''] ?? `(c.state = 'in_review') DESC, c.country, lower(c.title)`}, c.id LIMIT ${PAGE} OFFSET ${(page - 1) * PAGE}`, params)).rows;
    const states = (await db.query<{ state: string; n: number }>(`SELECT state, count(*)::int AS n FROM im_cases GROUP BY 1`)).rows;
    const countries = (await db.query<{ code: string; n: number }>(`SELECT country AS code, count(*)::int AS n FROM im_cases GROUP BY 1 ORDER BY 1`)).rows;
    const attention = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM im_cases c WHERE ${ATTENTION}`)).rows[0]!.n;
    return c.json({ total, page, pageSize: PAGE, items: rows.map((r) => ({ ...r, country_name: countryName(r.country), published_at: iso(r.published_at), updated_at: iso(r.updated_at), edited_at: iso(r.edited_at),
        next_review_at: iso(r.next_review_at), last_checked_at: iso(r.last_checked_at),
        review_note: r.review_note ? String(r.review_note).slice(0, 240) : null,
        labels: { legal_status: labelOf(LEGAL_STATUSES, r.legal_status), status_group: STATUS_GROUPS.find((g) => g.code === r.status_group)?.label ?? null, sector: labelOf(SECTORS, r.sector) } })),
      can: { publish_anyway: isAdmin(c), bulk_unpublish: isAdmin(c) },
      counts: { by_state: Object.fromEntries(states.map((s) => [s.state, s.n])), attention, held: (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM im_cases WHERE hold_reason IS NOT NULL`)).rows[0]!.n }, countries: countries.map((x) => ({ code: x.code, name: countryName(x.code), n: x.n })) });
  });

  // ---------------------------------------------------------------- cases: create
  app.post('/cases', async (c) => {
    const b = z.object({ title: z.string().trim().min(3).max(300), country: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/), key: z.string().trim().regex(/^[a-z0-9][a-z0-9-]{2,119}$/).optional(),
      candidate_id: z.number().int().positive().optional(), confirm_not_duplicate: z.boolean().optional() }).strict().safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid', fields: b.error.issues.map((i) => i.path.join('.')) }, 400);
    const s = c.get('staff');
    const cand = b.data.candidate_id ? (await db.query<any>(`SELECT * FROM im_candidates WHERE id = $1`, [b.data.candidate_id])).rows[0] : null;
    if (b.data.candidate_id && !cand) return c.json({ error: 'not_found' }, 404);
    if (cand?.state === 'promoted' && cand.promoted_case_id) return c.json({ error: 'already_promoted', id: cand.promoted_case_id }, 409);
    // M2.3: duplicate ingestion never creates a second case. An address that is a source of a case by now is refused;
    // a candidate listed as a possible duplicate needs the reviewer's confirmation that it is a different matter.
    if (cand) {
      const now = await findDuplicates(db, { url: /^https?:/i.test(cand.url) ? cand.url : null, documentId: cand.document_id ?? null }, { excludeCandidate: cand.id });
      if (now.exact?.case_id) return c.json({ error: 'duplicate', message: now.exact.detail, match: now.exact }, 409);
      if ((cand.possible_duplicates ?? []).length && !b.data.confirm_not_duplicate) return c.json({ error: 'possible_duplicate', matches: cand.possible_duplicates }, 409);
    }
    let key = b.data.key ?? `${b.data.country.toLowerCase()}-${slugOf(b.data.title)}`.slice(0, 110);
    for (let n = 2; (await db.query(`SELECT 1 FROM im_cases WHERE key = $1`, [key])).rows.length; n++) {
      if (b.data.key) return c.json({ error: 'key_taken' }, 409);
      key = `${b.data.country.toLowerCase()}-${slugOf(b.data.title)}`.slice(0, 106) + `-${n}`;
    }
    let id = publicId(key);
    if ((await db.query(`SELECT 1 FROM im_cases WHERE id = $1`, [id])).rows.length) id = publicId(key, 8);
    await db.transaction(async (tx) => {
      // A case made by hand starts as a candidate: it has to be filled in and sent to review before it can be published.
      await tx.query(`INSERT INTO im_cases (id, key, title, country, state, created_by, edited_at, edited_by, status_source_url) VALUES ($1,$2,$3,$4,'candidate',$5,now(),$5,$6)`,
        [id, key, b.data.title, b.data.country, s.name, cand?.url ?? null]);
      await addHistory(tx, id, s.name, 'created', [], cand ? (cand.origin === 'manual' ? `Started from a source submitted by hand (${cand.submitted_by ?? 'staff'}): ${cand.url}${cand.document_id ? ` (stored document ${cand.document_id})` : ''}`
        : `Started from a candidate of the monthly intake: ${cand.url}`) : 'Started from scratch in the admin panel.');
      if (cand && (cand.possible_duplicates ?? []).length) await addHistory(tx, id, s.name, 'note', [], `Confirmed as a different matter from the possible duplicates: ${(cand.possible_duplicates as any[]).map((d) => d.case_id ?? `candidate ${d.candidate_id}`).join(', ')}.`);
      if (cand && !/^https?:/i.test(cand.url)) {   // an uploaded document has no public address: the editor adds the public source
        await tx.query(`UPDATE im_cases SET status_source_url = NULL WHERE id = $1`, [id]);
        await tx.query(`UPDATE im_candidates SET state = 'promoted', promoted_case_id = $2, decided_by = $3, decided_at = now() WHERE id = $1`, [cand.id, id, s.name]);
      } else if (cand) {
        await replaceSources(tx, id, [{ url: cand.url, title: cand.title, publisher: cand.publisher, type: null, date: cand.published_at ? new Date(cand.published_at).toISOString().slice(0, 10) : null, language: null, supports: null, quote: null,
          retrieved_at: iso(cand.fetched_at), http_status: 200 }]);
        await tx.query(`UPDATE im_candidates SET state = 'promoted', promoted_case_id = $2, decided_by = $3, decided_at = now() WHERE id = $1`, [cand.id, id, s.name]);
      }
    });
    await audit(deps, s, 'started a case in the AI Incident Map', id, { title: b.data.title, from_candidate: cand?.url ?? null });
    return c.json({ id }, 201);
  });

  // ---------------------------------------------------------------- one case
  app.get('/cases/:id', async (c) => {
    const item = ID.test(c.req.param('id')) ? await full(c.req.param('id')) : null;
    return item ? c.json({ ...item, can: { publish: true, publish_anyway: isAdmin(c), save_anyway: isAdmin(c), delete: isAdmin(c) && !item.first_published_at } }) : c.json({ error: 'not_found' }, 404);
  });
  /** "Preview as public": the exact shape the public API would return for this case, whatever its state. */
  app.get('/cases/:id/preview', async (c) => {
    const item = await publicCase(db, c.req.param('id'), { preview: true });
    return item ? c.json(item) : c.json({ error: 'not_found' }, 404);
  });

  /**
   * Edit any field, the sources and the timeline. On a published case a public change is listed publicly, and an edit
   * that would open a checklist item (the sources emptied, the summary emptied, the organisation's position removed
   * from a matter that is not established …) is refused with 409 "checklist_would_open": the case would stay public
   * without satisfying the rule it was published under. An admin may send `anyway: true`; that is logged.
   */
  const overrideNote = (open: CheckItem[]) => `Saved although the checklist of this published case now has open items: ${open.map((x) => x.text).join(' | ')}`;
  app.put('/cases/:id', async (c) => {
    const raw = await body(c);
    if (raw == null || typeof raw !== 'object' || Array.isArray(raw) || (raw.fields !== undefined && (raw.fields == null || typeof raw.fields !== 'object' || Array.isArray(raw.fields)))) return c.json({ error: 'invalid', fields: ['fields'] }, 400);
    if (raw.fields && 'legal_status' in raw.fields) return c.json({ error: 'use_status_change', message: NO_LEGAL_STATUS }, 400);
    const b = z.object({ fields: fieldsSchema.optional(), sources: z.array(sourceSchema).max(60).optional(), timeline: z.array(eventSchema).max(80).optional(), public_note: z.string().trim().max(600).optional(), anyway: z.boolean().optional() }).strict().safeParse(raw);
    if (!b.success) return c.json({ error: 'invalid', fields: [...new Set(b.error.issues.map((i) => i.path.slice(0, 2).join('.')))] }, 400);
    const cur = ID.test(c.req.param('id')) ? await loadCase(db, c.req.param('id')) : null;
    if (!cur) return c.json({ error: 'not_found' }, 404);
    const s = c.get('staff');
    const patch: Record<string, unknown> = { ...(b.data.fields ?? {}) };
    if (patch.status_source_url) { const u = httpUrl(patch.status_source_url); if (!u) return c.json({ error: 'invalid', fields: ['fields.status_source_url'] }, 400); patch.status_source_url = u; }
    // The key is the collector's stable slug: the import finds the case by it. Changing it would make the next import add the case a second time.
    if (patch.key !== undefined && patch.key !== cur.key) return c.json({ error: 'key_immutable', message: 'The key of a case cannot be changed after it is created: the import recognises the case by it.' }, 400);
    delete patch.key;
    // M2.2: the court / regulator / inquiry body is a canonical entity with its role (both or neither).
    if ('authority_entity_id' in patch || 'authority_role' in patch) {
      const ent = 'authority_entity_id' in patch ? patch.authority_entity_id ?? null : cur.authority_entity_id ?? null, role = 'authority_role' in patch ? patch.authority_role ?? null : cur.authority_role ?? null;
      if ((ent == null) !== (role == null)) return c.json({ error: 'invalid', fields: ['fields.authority_role'], message: 'The court, regulator or inquiry body needs its role (and a role needs the body).' }, 400);
      if (ent && !(await db.query(`SELECT 1 FROM ent_entities WHERE id = $1`, [ent])).rows.length) return c.json({ error: 'invalid', fields: ['fields.authority_entity_id'], message: 'No such entity.' }, 400);
    }
    for (const r of (patch.related as any[] | undefined) ?? []) { if (r.url) { r.url = httpUrl(r.url); if (!r.url) return c.json({ error: 'invalid', fields: ['fields.related'] }, 400); } r.note = r.note ?? null; r.url = r.url ?? null; }
    let sources: any[] | undefined;
    if (b.data.sources) {
      sources = [];
      for (const x of b.data.sources) { const url = httpUrl(x.url); if (!url) return c.json({ error: 'invalid', fields: ['sources'], message: `Not a web address: ${x.url.slice(0, 80)}` }, 400); if (!sources.some((y) => y.url === url)) sources.push({ ...x, url }); }
    }
    const diff = diffFields(cur, patch);
    const srcChanged = !!sources && JSON.stringify(cur.sources.map(sourceContent)) !== JSON.stringify(sources.map(sourceContent));
    const tlChanged = !!b.data.timeline && JSON.stringify(cur.timeline.map(eventContent)) !== JSON.stringify(b.data.timeline.map(eventContent));
    if (srcChanged) diff.push({ field: 'sources', from: cur.sources.map((x: any) => x.url), to: sources!.map((x) => x.url) });
    if (tlChanged) diff.push({ field: 'timeline', from: cur.timeline.map((t: any) => `${t.date ?? ''} ${t.event}`.trim()), to: b.data.timeline!.map((t) => `${t.date ?? ''} ${t.event}`.trim()) });
    if (!diff.length) return c.json({ ok: true, changed: [] });
    const changed = diff.map((d) => d.field);
    const values = Object.fromEntries(diff.filter((d) => d.field !== 'sources' && d.field !== 'timeline').map((d) => [d.field, d.to]));
    let overridden: CheckItem[] = [], state = cur.state as string;
    try {
      await db.transaction(async (tx) => {
        // The row as it is NOW, locked: the checklist of the resulting case is judged before anything is written.
        await tx.query(`SELECT 1 FROM im_cases WHERE id = $1 FOR UPDATE`, [cur.id]);
        const now = await loadCase(tx, cur.id);
        if (!now) throw new EditorialError('not_found', 404);
        state = now.state;
        overridden = guardPublished(now, caseAfter(now, values, srcChanged ? sources : undefined), { anyway: b.data.anyway, canOverride: isAdmin(c) });
        const edited = [...new Set([...(cur.edited_fields ?? []), ...changed])];
        await tx.query(`UPDATE im_cases SET edited_fields = $2::text[], edited_at = now(), edited_by = $3, updated_at = now() WHERE id = $1`, [cur.id, edited, s.name]);
        await setFields(tx, cur.id, values);
        if (srcChanged) await replaceSources(tx, cur.id, sources!);
        if (tlChanged) await replaceTimeline(tx, cur.id, b.data.timeline!.map((t) => ({ date: t.date ?? null, event: t.event, source: t.source ?? null })));
        await addHistory(tx, cur.id, s.name, overridden.length ? 'edited_anyway' : 'edited', diff, [b.data.public_note, overridden.length ? overrideNote(overridden) : null].filter(Boolean).join(' — ') || null);
        const pub = changed.filter((f) => PUBLIC_FIELDS.includes(f));
        if (state === 'published' && pub.length) await addChange(tx, cur.id, 'updated', b.data.public_note || `Updated: ${pub.map((f) => (FIELD_LABELS[f] ?? f).toLowerCase()).join(', ')}.`, s.name);
      });
    } catch (e) { return fail(c, e); }
    await audit(deps, s, overridden.length ? 'edited a published case of the AI Incident Map although its checklist now has open items' : state === 'published' ? 'edited a published case of the AI Incident Map' : 'edited a case of the AI Incident Map', cur.id,
      { fields: changed, ...(overridden.length ? { open: overridden.map((x) => x.text) } : {}) });
    return c.json({ ok: true, changed, ...(overridden.length ? { open: overridden.map((x) => x.text) } : {}) });
  });

  /** Change (or confirm) the legal status. Always asks for the source that establishes it; on a published case the change is public (and judged against the checklist like any edit). */
  app.post('/cases/:id/status', async (c) => {
    const b = z.object({ legal_status: z.string().refine((v) => v in LEGAL_STATUSES), status_as_of: z.string().trim().regex(ISO_DATE), source_url: z.string().trim().min(8).max(2000), source_title: str(600), source_publisher: str(300),
      source_type: codeOf(SOURCE_TYPES), source_date: isoDate, note: z.string().trim().max(600).optional(), subject_position: str(4000), outcome: str(4000), anyway: z.boolean().optional() }).strict().safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid', fields: b.error.issues.map((i) => i.path.join('.')) }, 400);
    const url = httpUrl(b.data.source_url);
    if (!url) return c.json({ error: 'invalid', fields: ['source_url'], message: 'The source of the new status must be a web address.' }, 400);
    const cur = ID.test(c.req.param('id')) ? await loadCase(db, c.req.param('id')) : null;
    if (!cur) return c.json({ error: 'not_found' }, 404);
    const s = c.get('staff');
    const changedStatus = cur.legal_status !== b.data.legal_status;
    const patch: Record<string, unknown> = { legal_status: b.data.legal_status, status_as_of: b.data.status_as_of, status_source_url: url };
    if (b.data.subject_position !== undefined) patch.subject_position = b.data.subject_position;
    if (b.data.outcome !== undefined) patch.outcome = b.data.outcome;
    const diff = diffFields(cur, patch);
    const newSource = !cur.sources.some((x: any) => x.url === url);
    const added = { url, title: b.data.source_title ?? null, publisher: b.data.source_publisher ?? null, type: b.data.source_type ?? null, date: b.data.source_date ?? b.data.status_as_of, language: null,
      supports: `Establishes the legal status: ${LEGAL_STATUSES[b.data.legal_status]!.label}.`, quote: null, retrieved_at: new Date().toISOString(), http_status: null };
    let overridden: CheckItem[] = [], state = cur.state as string;
    try {
      await db.transaction(async (tx) => {
        await tx.query(`SELECT 1 FROM im_cases WHERE id = $1 FOR UPDATE`, [cur.id]);
        const now = await loadCase(tx, cur.id);
        if (!now) throw new EditorialError('not_found', 404);
        state = now.state;
        overridden = guardPublished(now, caseAfter(now, patch, newSource ? [...now.sources, added] : undefined), { anyway: b.data.anyway, canOverride: isAdmin(c) });
        await setFields(tx, cur.id, patch, 'status_review_due = false');
        const edited = [...new Set([...(cur.edited_fields ?? []), ...diff.map((d) => d.field), ...(newSource ? ['sources'] : [])])];
        await tx.query(`UPDATE im_cases SET edited_fields = $2::text[], edited_at = now(), edited_by = $3 WHERE id = $1`, [cur.id, edited, s.name]);
        if (newSource) {
          await replaceSources(tx, cur.id, [...cur.sources, added]);
          diff.push({ field: 'sources', from: `${cur.sources.length} sources`, to: `${cur.sources.length + 1} sources (added ${url})` });
        }
        await addHistory(tx, cur.id, s.name, changedStatus ? 'status_changed' : 'status_confirmed', diff, [b.data.note, overridden.length ? overrideNote(overridden) : null].filter(Boolean).join(' — ') || null);
        if (state === 'published' && changedStatus) await addChange(tx, cur.id, 'status_changed',
          `Legal status changed from "${labelOf(LEGAL_STATUSES, cur.legal_status) ?? 'not set'}" to "${LEGAL_STATUSES[b.data.legal_status]!.label}" (as of ${b.data.status_as_of}).${b.data.note ? ` ${b.data.note}` : ''}`, s.name);
        else if (state === 'published' && diff.length) await addChange(tx, cur.id, 'updated', b.data.note || `Legal status confirmed as of ${b.data.status_as_of}.`, s.name);
      });
    } catch (e) { return fail(c, e); }
    await audit(deps, s, changedStatus ? 'changed the legal status of a case in the AI Incident Map' : 'confirmed the legal status of a case in the AI Incident Map', cur.id,
      { from: cur.legal_status, to: b.data.legal_status, source: url, ...(overridden.length ? { open: overridden.map((x) => x.text), anyway: true } : {}) });
    return c.json({ ok: true, changed: changedStatus, ...(overridden.length ? { open: overridden.map((x) => x.text) } : {}) });
  });

  /**
   * "Check links now": open every source of this case once (politely, public addresses only) and record whether it
   * opens. For a case made by hand, or one whose sources were replaced, this is how "a source that opens" gets known
   * without waiting for the monthly check. It changes nothing else, and nothing public except the link result.
   */
  app.post('/cases/:id/check-links', async (c) => {
    const cur = await exists(c.req.param('id'));
    if (!cur) return c.json({ error: 'not_found' }, 404);
    if (!(await hit(db, deps.cfg.hashSecret, 'im-check-links', String(c.get('staff').id ?? c.get('staff').name), 30, 10))) return c.json({ error: 'rate_limited', message: 'Too many link checks in a short time. Wait a few minutes.' }, 429);
    const r = await checkCaseLinks(db, cur.id, { fetcher: deps.newsFetcher, ...(deps.cfg.env === 'test' ? { gapMs: 0 } : {}) }, c.get('staff').name);
    await audit(deps, c.get('staff'), 'checked the links of a case of the AI Incident Map', cur.id, { ok: r.ok, broken: r.broken, unknown: r.unknown });
    const item = await full(cur.id);
    return c.json({ ...r, sources: item?.sources ?? [], checklist: item?.checklist ?? [], checklist_open: item?.checklist_open ?? 0 });
  });

  /** A public correction note. */
  app.post('/cases/:id/corrections', async (c) => {
    const b = z.object({ note: z.string().trim().min(10).max(1500), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }).strict().safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const cur = await exists(c.req.param('id'));
    if (!cur) return c.json({ error: 'not_found' }, 404);
    const s = c.get('staff');
    await db.transaction(async (tx) => {
      await tx.query(`INSERT INTO im_corrections (case_id, date, note, created_by) VALUES ($1, coalesce($2::date, current_date), $3, $4)`, [cur.id, b.data.date ?? null, b.data.note, s.name]);
      await addHistory(tx, cur.id, s.name, 'corrected', [], b.data.note);
      if (cur.state === 'published') await addChange(tx, cur.id, 'corrected', b.data.note, s.name);
    });
    await audit(deps, s, 'added a public correction to a case of the AI Incident Map', cur.id);
    return c.json({ ok: true }, 201);
  });
  app.delete('/cases/:id/corrections/:cid', async (c) => {
    if (!isAdmin(c)) return c.json({ error: 'not_allowed' }, 403);
    const cur = await exists(c.req.param('id'));
    if (!cur || !/^\d{1,12}$/.test(c.req.param('cid'))) return c.json({ error: 'not_found' }, 404);
    const gone = (await db.query<any>(`DELETE FROM im_corrections WHERE id = $1 AND case_id = $2 RETURNING note`, [Number(c.req.param('cid')), cur.id])).rows[0];
    if (!gone) return c.json({ error: 'not_found' }, 404);
    await addHistory(db, cur.id, c.get('staff').name, 'correction_removed', [], gone.note);
    await audit(deps, c.get('staff'), 'removed a public correction from a case of the AI Incident Map', cur.id);
    return c.json({ ok: true });
  });
  /** An internal note in the case's trail. Never public. */
  app.post('/cases/:id/notes', async (c) => {
    const b = z.object({ text: z.string().trim().min(1).max(4000) }).strict().safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const cur = await exists(c.req.param('id'));
    if (!cur) return c.json({ error: 'not_found' }, 404);
    await addHistory(db, cur.id, c.get('staff').name, 'note', [], b.data.text);
    return c.json({ ok: true }, 201);
  });

  // ---------------------------------------------------------------- editorial moves
  app.post('/cases/:id/publish', async (c) => {
    const b = z.object({ anyway: z.boolean().optional() }).strict().safeParse((await body(c)) ?? {});
    if (!b.success || !ID.test(c.req.param('id'))) return c.json({ error: b.success ? 'not_found' : 'invalid' }, b.success ? 404 : 400);
    const s = c.get('staff');
    try {
      const r = await db.transaction((tx) => publishCase(tx, c.req.param('id'), { by: s.name, anyway: b.data.anyway, canOverride: isAdmin(c) }));
      if (!r.already) await audit(deps, s, r.open.length ? 'published a case of the AI Incident Map although its checklist had open items' : 'published a case of the AI Incident Map', r.id, r.open.length ? { open: r.open } : undefined);
      return c.json(r);
    } catch (e) { return fail(c, e); }
  });
  for (const [path, to, needsReason] of [['unpublish', 'unpublished', true], ['reject', 'rejected', true], ['reopen', 'in_review', false], ['to-candidate', 'candidate', false]] as const) {
    app.post(`/cases/:id/${path}`, async (c) => {
      const b = z.object({ reason: z.string().trim().max(1500).optional() }).strict().safeParse((await body(c)) ?? {});
      if (!b.success) return c.json({ error: 'invalid' }, 400);
      if (needsReason && !(b.data.reason && b.data.reason.length >= 5)) return c.json({ error: 'reason_required' }, 400);
      if (!ID.test(c.req.param('id'))) return c.json({ error: 'not_found' }, 404);
      const s = c.get('staff');
      try {
        const r = await db.transaction((tx) => moveCase(tx, c.req.param('id'), to, { by: s.name, reason: b.data.reason ?? null }));
        await audit(deps, s, `${path === 'unpublish' ? 'unpublished' : path === 'reject' ? 'rejected' : 'reopened'} a case of the AI Incident Map`, r.id, b.data.reason ? { reason: b.data.reason } : undefined);
        return c.json(r);
      } catch (e) { return fail(c, e); }
    });
  }
  /**
   * Bulk actions on the list. `dry: true` answers what would happen, for the confirmation that lists what becomes public
   * (or, for "unpublish", what leaves the public site). Unpublishing several cases at once is for an admin only and
   * asks for a reason: it is the way back from a mistaken mass publication (for example an import with a preview flag).
   */
  app.post('/cases/bulk', async (c) => {
    const b = z.object({ ids: z.array(z.string().regex(ID)).min(1).max(100), action: z.enum(['publish', 'reject', 'reopen', 'unpublish']), dry: z.boolean().optional(), anyway: z.boolean().optional(), reason: z.string().trim().max(1500).optional() })
      .strict().safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    if (b.data.action === 'unpublish' && !isAdmin(c)) return c.json({ error: 'not_allowed', message: 'Only an admin can unpublish several cases at once.' }, 403);
    if ((b.data.action === 'reject' || b.data.action === 'unpublish') && !b.data.dry && !(b.data.reason && b.data.reason.length >= 5)) return c.json({ error: 'reason_required' }, 400);
    const s = c.get('staff'), override = isAdmin(c);
    const target = { reject: 'rejected', reopen: 'in_review', unpublish: 'unpublished' } as const;
    const results: { id: string; title: string | null; deployer?: string | null; legal_status?: string | null; state: string | null; ok: boolean; open: string[]; error?: string }[] = [];
    for (const id of [...new Set(b.data.ids)]) {
      const cur = await loadCase(db, id);
      if (!cur) { results.push({ id, title: null, state: null, ok: false, open: [], error: 'not_found' }); continue; }
      const base = { id, title: cur.title as string, deployer: cur.deployer as string, legal_status: labelOf(LEGAL_STATUSES, cur.legal_status), state: cur.state as string };
      if (b.data.action === 'publish') {
        const open = checklist(cur).filter((x) => !x.ok).map((x) => x.text);
        if (cur.state === 'published') { results.push({ ...base, ok: false, open: [], error: 'already_published' }); continue; }
        if (open.length && !(b.data.anyway && override)) { results.push({ ...base, ok: false, open, error: 'checklist_open' }); continue; }
        if (!b.data.dry) await db.transaction((tx) => publishCase(tx, id, { by: s.name, anyway: b.data.anyway, canOverride: override }));
        results.push({ ...base, ok: true, open, state: b.data.dry ? base.state : 'published' });
      } else {
        const to = target[b.data.action];
        try {
          if (to === 'unpublished' ? cur.state !== 'published' : cur.state === 'published') throw new EditorialError('wrong_state');
          if (!b.data.dry) await db.transaction((tx) => moveCase(tx, id, to, { by: s.name, reason: b.data.reason ?? null }));
          results.push({ ...base, ok: true, open: [], state: b.data.dry ? base.state : to });
        } catch (e) { results.push({ ...base, ok: false, open: [], error: e instanceof EditorialError ? e.code : 'failed' }); }
      }
    }
    const done = results.filter((r) => r.ok);
    const verb = { publish: 'published', reject: 'rejected', reopen: 'reopened', unpublish: 'unpublished' }[b.data.action];
    if (!b.data.dry && done.length) await audit(deps, s, `${verb} ${done.length} cases of the AI Incident Map`, done.map((r) => r.id).join(', ').slice(0, 400),
      { ids: done.map((r) => r.id), anyway: !!b.data.anyway, ...(b.data.reason ? { reason: b.data.reason } : {}) });
    return c.json({ dry: !!b.data.dry, action: b.data.action, done: done.length, skipped: results.length - done.length, results, can_override: override });
  });
  /** Apply (or set aside) what a later snapshot of the researchers changed on a published case. A person decides, never the import. */
  app.post('/cases/:id/import-pending', async (c) => {
    const b = z.object({ action: z.enum(['apply', 'dismiss']), anyway: z.boolean().optional() }).strict().safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const cur = ID.test(c.req.param('id')) ? await loadCase(db, c.req.param('id')) : null;
    if (!cur) return c.json({ error: 'not_found' }, 404);
    const p = cur.import_pending;
    if (!p) return c.json({ error: 'nothing_pending' }, 409);
    const s = c.get('staff');
    let overridden: CheckItem[] = [];
    try { await db.transaction(async (tx) => {
      if (b.data.action === 'apply') {
        // Applying the researchers' version is an edit of a published case like any other: it must not open the checklist.
        overridden = guardPublished(cur, caseAfter(cur, p.values ?? {}, p.sources ?? undefined), { anyway: b.data.anyway, canOverride: isAdmin(c) });
        await setFields(tx, cur.id, p.values ?? {});
        if (p.sources) await replaceSources(tx, cur.id, p.sources);
        if (p.timeline) await replaceTimeline(tx, cur.id, p.timeline);
        await addHistory(tx, cur.id, s.name, overridden.length ? 'edited_anyway' : 'edited', p.fields ?? [], `Applied the researchers' snapshot ${p.snapshot}.${overridden.length ? ` ${overrideNote(overridden)}` : ''}`);
        const fields = (p.fields ?? []).map((f: FieldDiff) => f.field);
        if (cur.state === 'published') await addChange(tx, cur.id, fields.includes('legal_status') ? 'status_changed' : 'updated', `Updated: ${fields.map((f: string) => (FIELD_LABELS[f] ?? f).toLowerCase()).join(', ')}.`, s.name);
      } else await addHistory(tx, cur.id, s.name, 'note', [], `Set aside the differences of the researchers' snapshot ${p.snapshot}.`);
      await tx.query(`UPDATE im_cases SET import_pending = NULL WHERE id = $1`, [cur.id]);
    }); } catch (e) { return fail(c, e); }
    await audit(deps, s, b.data.action === 'apply' ? 'applied a snapshot update to a published case of the AI Incident Map' : 'set aside a snapshot update of the AI Incident Map', cur.id,
      overridden.length ? { open: overridden.map((x) => x.text), anyway: true } : undefined);
    return c.json({ ok: true });
  });
  /** Clear a flag of the monthly check once a person has looked. */
  app.post('/cases/:id/flags', async (c) => {
    const b = z.object({ clear: z.enum(['status_review_due']) }).strict().safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const cur = await exists(c.req.param('id'));
    if (!cur) return c.json({ error: 'not_found' }, 404);
    await db.query(`UPDATE im_cases SET status_review_due = false WHERE id = $1`, [cur.id]);
    await addHistory(db, cur.id, c.get('staff').name, 'flag', [], 'Status review flag cleared without a change. It returns at the next monthly check unless the status date is updated.');
    return c.json({ ok: true });
  });
  app.delete('/cases/:id', async (c) => {
    if (!isAdmin(c)) return c.json({ error: 'not_allowed' }, 403);
    const cur = ID.test(c.req.param('id')) ? (await db.query<any>(`SELECT id, key, title, state, first_published_at FROM im_cases WHERE id = $1`, [c.req.param('id')])).rows[0] : null;
    if (!cur) return c.json({ error: 'not_found' }, 404);
    // A case that was ever public is kept (unpublished), so its public history stays explainable.
    if (cur.first_published_at) return c.json({ error: 'was_published', message: 'A case that was public is unpublished, not deleted.' }, 409);
    await db.query(`DELETE FROM im_cases WHERE id = $1`, [cur.id]);
    await recordVersion(db, 'im_cases', cur.id, { by: c.get('staff').name, reason: 'Deleted (never published)', origin: 'admin.incidents.delete' });   // M1.11
    await audit(deps, c.get('staff'), 'deleted a never-published case of the AI Incident Map', cur.id, { title: cur.title, key: cur.key, state: cur.state });
    return c.json({ ok: true });
  });

  // ---------------------------------------------------------------- candidates (monthly intake)
  app.get('/candidates', async (c) => {
    const q = c.req.query();
    const state = ['new', 'dismissed', 'promoted'].includes(q.state ?? '') ? q.state! : 'new';
    const where = ['k.state = $1'], params: unknown[] = [state];
    if (q.feed && /^[a-z0-9-]{2,60}$/.test(q.feed)) { params.push(q.feed); where.push(`k.feed_id = $${params.length}`); }
    if (q.origin === 'manual' || q.origin === 'feed') { params.push(q.origin); where.push(`k.origin = $${params.length}`); }
    if (q.duplicates === '1') where.push(`jsonb_array_length(k.possible_duplicates) > 0`);
    if (q.q?.trim()) { params.push(likeOf(q.q.trim().slice(0, 120))); where.push(`(k.title ILIKE $${params.length} OR k.url ILIKE $${params.length} OR k.publisher ILIKE $${params.length})`); }
    const page = Math.max(1, Math.min(10_000, Number(q.page) || 1));
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM im_candidates k WHERE ${where.join(' AND ')}`, params)).rows[0]!.n;
    const rows = (await db.query<any>(`SELECT k.id::int AS id, k.title, k.url, k.summary, k.publisher, k.feed_id, f.name AS feed_name, f.country, k.matched_keywords, k.published_at, k.fetched_at, k.state, k.promoted_case_id, k.decided_by, k.decided_at,
        k.origin, k.document_id, k.possible_duplicates, k.submitted_by, k.note
      FROM im_candidates k LEFT JOIN im_feeds f ON f.id = k.feed_id WHERE ${where.join(' AND ')} ORDER BY coalesce(k.published_at, k.fetched_at) DESC, k.id DESC LIMIT ${PAGE} OFFSET ${(page - 1) * PAGE}`, params)).rows;
    const counts = (await db.query<{ state: string; n: number }>(`SELECT state, count(*)::int AS n FROM im_candidates GROUP BY 1`)).rows;
    const feeds = (await db.query<any>(`SELECT f.id, f.name, count(k.id)::int AS n FROM im_feeds f JOIN im_candidates k ON k.feed_id = f.id AND k.state = $1 GROUP BY f.id, f.name ORDER BY 3 DESC`, [state])).rows;
    return c.json({ total, page, pageSize: PAGE, state, items: rows.map((r) => ({ ...r, published_at: iso(r.published_at), fetched_at: iso(r.fetched_at), decided_at: iso(r.decided_at) })),
      counts: Object.fromEntries(counts.map((x) => [x.state, x.n])), feeds });
  });
  app.post('/candidates/decide', async (c) => {
    const b = z.object({ ids: z.array(z.number().int().positive()).min(1).max(200), action: z.enum(['dismiss', 'restore']) }).strict().safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const s = c.get('staff');
    const rows = (await db.query<any>(b.data.action === 'dismiss'
      ? `UPDATE im_candidates SET state = 'dismissed', decided_by = $2, decided_at = now() WHERE id = ANY($1::bigint[]) AND state = 'new' RETURNING id`
      : `UPDATE im_candidates SET state = 'new', decided_by = $2, decided_at = now() WHERE id = ANY($1::bigint[]) AND state = 'dismissed' RETURNING id`, [b.data.ids, s.name])).rows;
    if (rows.length) await audit(deps, s, `${b.data.action === 'dismiss' ? 'dismissed' : 'restored'} ${rows.length} candidates of the AI Incident Map intake`);
    return c.json({ ok: true, changed: rows.length });
  });

  // ---------------------------------------------------------------- manual sources (M2.3; admin panel only)
  const submitFail = (c: any, e: unknown) => {
    if (e instanceof SubmitError) return c.json({ error: e.code, message: e.message, ...e.extra }, e.status);
    throw e;
  };
  app.post('/candidates/submit', async (c) => {
    const b = z.object({ url: z.string().trim().min(8).max(2000), title: str(400), publisher: str(300), note: str(2000), published: isoDate, keep_copy: z.boolean().optional() }).strict().safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid', message: 'A public web address is needed.' }, 400);
    const s = c.get('staff');
    try {
      const r = await submitCandidate(db, { actor: s.name, url: b.data.url, title: b.data.title, publisher: b.data.publisher, note: b.data.note, published: b.data.published, keepCopy: b.data.keep_copy, fetcher: deps.newsFetcher });
      await audit(deps, s, 'submitted a source to the AI Incident Map intake', String(r.id), { url: r.url, storage: r.storage, possible_duplicates: r.possible_duplicates.length });
      return c.json(r, 201);
    } catch (e) { return submitFail(c, e); }
  });
  app.post('/candidates/upload', async (c) => {
    const mime = (c.req.header('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
    if (!UPLOAD_TYPES[mime]) return c.json({ error: 'unsupported_type', allowed: Object.keys(UPLOAD_TYPES) }, 415);
    const data = new Uint8Array(await c.req.arrayBuffer());
    const q = c.req.query();
    const clip = (v: string | undefined, n: number) => (v ? v.normalize('NFKC').replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, n) || null : null);
    const published = q.published && ISO_DATE.test(q.published) ? q.published : null;
    const s = c.get('staff');
    try {
      const r = await submitCandidate(db, { actor: s.name, file: { data, mime, name: clip(q.name, 200) }, title: clip(q.title, 400) ?? clip(q.name, 200), publisher: clip(q.publisher, 300), note: clip(q.note, 2000), published });
      await audit(deps, s, 'uploaded a document to the AI Incident Map intake', String(r.id), { bytes: data.length, type: mime, possible_duplicates: r.possible_duplicates.length });
      return c.json(r, 201);
    } catch (e) { return submitFail(c, e); }
  });

  // ---------------------------------------------------------------- periodic review (M2.1)
  app.get('/reviewers', async (c) => {
    const rows = (await db.query<any>(`SELECT id::text AS id, name, role FROM staff_users WHERE active AND role = ANY($1::text[]) ORDER BY name`, [[...AREAS.reports]])).rows;
    return c.json({ items: rows });
  });
  app.put('/cases/:id/reviewer', async (c) => {
    const cur = await exists(c.req.param('id'));
    if (!cur) return c.json({ error: 'not_found' }, 404);
    const b = z.object({ reviewer_id: z.string().uuid().nullable() }).strict().safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const who = b.data.reviewer_id ? (await db.query<any>(`SELECT name FROM staff_users WHERE id = $1 AND active AND role = ANY($2::text[])`, [b.data.reviewer_id, [...AREAS.reports]])).rows[0] : null;
    if (b.data.reviewer_id && !who) return c.json({ error: 'invalid', message: 'The reviewer must be an active member of staff with access to the Incident Map.' }, 400);
    const changed = await setReviewer(db, cur.id, who?.name ?? null, c.get('staff').name);
    if (changed) await audit(deps, c.get('staff'), 'assigned the reviewer of a case of the AI Incident Map', cur.id, { reviewer: who?.name ?? null });
    return c.json({ ok: true, reviewer: who?.name ?? null });
  });
  app.post('/cases/:id/reviewed', async (c) => {
    const cur = await exists(c.req.param('id'));
    if (!cur) return c.json({ error: 'not_found' }, 404);
    const b = z.object({ note: str(1500) }).strict().safeParse((await body(c)) ?? {});
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const r = await markReviewed(db, cur.id, c.get('staff').name, b.data.note ?? null);
    await audit(deps, c.get('staff'), 'marked a case of the AI Incident Map reviewed', cur.id);
    return c.json({ ok: true, ...r, last_reviewed_at: iso(r.last_reviewed_at), next_review_at: iso(r.next_review_at) });
  });

  // ---------------------------------------------------------------- feeds and settings
  app.get('/feeds', async (c) => {
    await ensureFeeds(db);
    const feeds = (await db.query<any>(`SELECT f.*, (SELECT count(*)::int FROM im_candidates k WHERE k.feed_id = f.id) AS candidates, (SELECT count(*)::int FROM im_candidates k WHERE k.feed_id = f.id AND k.state = 'new') AS waiting
      FROM im_feeds f ORDER BY f.enabled DESC, f.position, f.id`)).rows;
    return c.json({ feeds: feeds.map((f) => ({ ...f, last_fetched_at: iso(f.last_fetched_at), created_at: iso(f.created_at) })), settings: await incidentSettings(db) });
  });
  const feedSchema = z.object({ name: z.string().trim().min(2).max(200), url: z.string().trim().max(2000), kind: z.enum(['rss', 'html']), publisher: str(300), country: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).nullable().optional(),
    language: str(12), enabled: z.boolean().optional(), disabled_reason: str(600) }).strict();
  app.post('/feeds', async (c) => {
    const b = feedSchema.safeParse(await body(c));
    const url = b.success ? feedUrl(b.data.url) : null;
    if (!b.success || !url) return c.json({ error: 'invalid', message: NOT_PUBLIC }, 400);
    let id = slugOf(`${b.data.country ?? 'int'}-${b.data.name}`).slice(0, 56) || 'feed';
    for (let n = 2; (await db.query(`SELECT 1 FROM im_feeds WHERE id = $1`, [id])).rows.length; n++) id = `${id.replace(/-\d+$/, '')}-${n}`;
    if ((await db.query(`SELECT 1 FROM im_feeds WHERE url = $1`, [url])).rows.length) return c.json({ error: 'already_there' }, 409);
    await db.query(`INSERT INTO im_feeds (id, name, publisher, url, kind, country, language, enabled, position, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,(SELECT coalesce(max(position), 0) + 1 FROM im_feeds),$9)`,
      [id, b.data.name, b.data.publisher ?? null, url, b.data.kind, b.data.country ?? null, b.data.language ?? null, b.data.enabled ?? true, c.get('staff').name]);
    await audit(deps, c.get('staff'), 'added a feed to the AI Incident Map intake', b.data.name, { url });
    return c.json({ id }, 201);
  });
  app.put('/feeds/:id', async (c) => {
    const b = feedSchema.partial().safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const cur = (await db.query<any>(`SELECT * FROM im_feeds WHERE id = $1`, [c.req.param('id')])).rows[0];
    if (!cur) return c.json({ error: 'not_found' }, 404);
    const url = b.data.url !== undefined ? feedUrl(b.data.url) : cur.url;
    if (!url) return c.json({ error: 'invalid', message: NOT_PUBLIC }, 400);
    const next = { ...cur, ...b.data, url };
    await db.query(`UPDATE im_feeds SET name = $2, publisher = $3, url = $4, kind = $5, country = $6, language = $7, enabled = $8, disabled_reason = $9 WHERE id = $1`,
      [cur.id, next.name, next.publisher ?? null, url, next.kind, next.country ?? null, next.language ?? null, next.enabled, next.enabled ? null : next.disabled_reason ?? cur.disabled_reason ?? `Switched off by ${c.get('staff').name}.`]);
    await audit(deps, c.get('staff'), b.data.enabled === undefined ? 'changed a feed of the AI Incident Map intake' : b.data.enabled ? 'switched on a feed of the AI Incident Map intake' : 'switched off a feed of the AI Incident Map intake', cur.name);
    return c.json({ ok: true });
  });
  app.delete('/feeds/:id', async (c) => {
    const gone = (await db.query<any>(`DELETE FROM im_feeds WHERE id = $1 RETURNING name`, [c.req.param('id')])).rows[0];
    if (!gone) return c.json({ error: 'not_found' }, 404);
    await audit(deps, c.get('staff'), 'removed a feed from the AI Incident Map intake', gone.name);
    return c.json({ ok: true });
  });
  app.put('/settings', async (c) => {
    const months = z.number().int().min(1).max(120).optional();
    const b = z.object({ keywords: z.array(z.string().trim().min(2).max(80)).min(1).max(400).optional(), statusReviewMonths: z.number().int().min(1).max(60).optional(),
      reviewMonths: z.object({ established: months, alleged_or_pending: months, reported: months, not_upheld: months }).strict().optional(),
      duplicateWindowDays: z.number().int().min(1).max(3650).optional() }).strict().safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    // The review intervals decide when a case is due for review: admins only (an analyst may change keywords and the status flag).
    if ((b.data.reviewMonths || b.data.duplicateWindowDays) && !['admin', 'super_admin'].includes(c.get('staff').role)) return c.json({ error: 'not_allowed', message: 'Review intervals are changed by an administrator.' }, 403);
    const { reviewMonths, ...rest } = b.data;
    const settings = await setIncidentSettings(db, { ...rest, ...(reviewMonths ? { reviewMonths: Object.fromEntries(Object.entries(reviewMonths).filter(([, v]) => v != null)) } : {}) }, c.get('staff').name);
    if (reviewMonths) await refreshReviewSchedule(db);
    await audit(deps, c.get('staff'), 'changed the settings of the AI Incident Map monthly check', null, { keywords: settings.keywords.length, statusReviewMonths: settings.statusReviewMonths, reviewMonths: settings.reviewMonths, duplicateWindowDays: settings.duplicateWindowDays });
    return c.json({ ok: true, settings });
  });

  return app;
}
// Kept in one place so a test can assert that every route answers 401 without a session.
export const INCIDENT_ADMIN_ROUTES: [string, string][] = [['GET', ''], ['GET', '/meta'], ['POST', '/run'], ['GET', '/runs/1'], ['GET', '/cases'], ['POST', '/cases'], ['GET', '/cases/IM-000000'], ['GET', '/cases/IM-000000/preview'],
  ['PUT', '/cases/IM-000000'], ['POST', '/cases/IM-000000/status'], ['POST', '/cases/IM-000000/check-links'], ['POST', '/cases/IM-000000/corrections'], ['DELETE', '/cases/IM-000000/corrections/1'], ['POST', '/cases/IM-000000/notes'], ['POST', '/cases/IM-000000/publish'],
  ['POST', '/cases/IM-000000/unpublish'], ['POST', '/cases/IM-000000/reject'], ['POST', '/cases/IM-000000/reopen'], ['POST', '/cases/IM-000000/to-candidate'], ['POST', '/cases/bulk'], ['POST', '/cases/IM-000000/import-pending'],
  ['POST', '/cases/IM-000000/flags'], ['DELETE', '/cases/IM-000000'], ['GET', '/candidates'], ['POST', '/candidates/decide'], ['GET', '/feeds'], ['POST', '/feeds'], ['PUT', '/feeds/x'], ['DELETE', '/feeds/x'], ['PUT', '/settings'],
  ['POST', '/candidates/submit'], ['POST', '/candidates/upload'], ['GET', '/reviewers'], ['PUT', '/cases/IM-000000/reviewer'], ['POST', '/cases/IM-000000/reviewed']];
