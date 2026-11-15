// Admin panel API, mounted at /admin/api. Every route needs a signed-in staff member; each area is limited
// to the roles in AREAS (auth.ts). Reading a report's protected text, changing anything, and exporting
// data each write one line to the activity log.
import crypto from 'node:crypto';
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { decrypt, encrypt, hashSecret } from '../crypto.js';
import { toBuffer } from '../db.js';
import { ingestSource } from '../news/ingest.js';
import { JURISDICTIONS, TOPICS } from '../news/classify.js';
import { exportCsv } from '../routes/research.js';
import { DOC_TYPES, STAGES } from '../routes/hub.js';
import { FRAMEWORKS } from './hub.js';
import { SERVICES, STEPS } from './advisory.js';
import { experimentsAdmin } from './experiments.js';
import { hubAdmin } from './hub.js';
import { advisoryAdmin } from './advisory.js';
import { newsDesk } from './newsdesk.js';
import { policyDesk } from './policydesk.js';
import { briefingsAdmin } from './briefings.js';
import { automationAdmin } from './automation.js';
import { newsroomAdmin } from './newsroom.js';
import { audienceAdmin } from './audience.js';
import { workbook, counts, XLSX } from './excel.js';
import { authRoutes, csrfGuard, requireStaff, requireArea, audit, areasFor, AREAS, MIN_PASSWORD, type AdminEnv, type Role } from './auth.js';

export const STATUSES = ['received', 'screening', 'triage', 'in_review', 'verifying', 'published', 'held', 'merged', 'rejected'] as const;
/** Moving a report to one of these needs a written reason (methodology: every dismissal is recorded with a reason). */
const NEEDS_REASON = new Set(['held', 'merged', 'rejected']);
const PAGE = 25;
/** Enquiries are routed by what the person picked on the contact form. Advisory requests (prospective clients)
 *  go to advisors and admins only; everything else to analysts and editors. Keeps client contacts out of Research. */
const ADVISORY_INTEREST = `coalesce(interest, '') ILIKE '%advisory%'`;
const enquiryScope = (role: Role) => (role === 'admin' ? 'true' : role === 'advisor' ? ADVISORY_INTEREST : `NOT ${ADVISORY_INTEREST}`);

const page = (v: string | undefined) => Math.max(1, Math.min(10_000, Number(v) || 1));
const like = (q: string) => `%${q.replace(/[%_\\]/g, (m) => '\\' + m)}%`;
const iso = (d: unknown) => (d == null ? null : new Date(d as string).toISOString());
/** Temporary passwords: 4 groups of 4 from an unambiguous alphabet, e.g. "k7mq-x2wp-9rtd-vh3n". */
const tempPassword = () => {
  const a = 'abcdefghjkmnpqrstuvwxyz23456789';
  return Array.from({ length: 4 }, () => Array.from(crypto.randomBytes(4), (b) => a[b % a.length]).join('')).join('-');
};

export function adminApi(deps: Deps) {
  const { db, cfg } = deps;
  const app = new Hono<AdminEnv>();

  app.use('*', csrfGuard);
  app.route('/auth', authRoutes(deps));
  app.use('*', requireStaff(deps));

  // ---------------------------------------------------------------- overview
  app.get('/dashboard', async (c) => {
    const s = c.get('staff');
    const areas = areasFor(s.role);
    const one = async <T>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows[0]!;
    const out: Record<string, unknown> = { name: s.name };
    if (areas.includes('reports')) {
      out.reports = await one(`SELECT
          count(*) FILTER (WHERE status = 'received')::int AS new,
          count(*) FILTER (WHERE status IN ('screening','triage','in_review','verifying'))::int AS in_progress,
          count(*) FILTER (WHERE status = 'held')::int AS held,
          count(*) FILTER (WHERE status = 'published')::int AS published,
          count(*) FILTER (WHERE assignee_id = $1 AND status NOT IN ('published','merged','rejected'))::int AS mine,
          count(*) FILTER (WHERE want_help AND status NOT IN ('published','merged','rejected'))::int AS want_help,
          count(*) FILTER (WHERE submitted_on > current_date - 7)::int AS last7
        FROM reports`, [s.id]);
      out.unreadMessages = (await one<{ n: number }>(`SELECT count(DISTINCT report_id)::int AS n FROM report_messages WHERE direction = 'inbound' AND read_at IS NULL`)).n;
      out.weekly = (await db.query(`SELECT to_char(d, 'YYYY-MM-DD') AS week, count(r.id)::int AS n
          FROM generate_series(date_trunc('week', current_date) - interval '7 weeks', date_trunc('week', current_date), interval '1 week') d
          LEFT JOIN reports r ON date_trunc('week', r.submitted_on) = d GROUP BY d ORDER BY d`)).rows;
    }
    if (areas.includes('enquiries')) out.openEnquiries = (await one<{ n: number }>(`SELECT count(*)::int AS n FROM contact_enquiries WHERE handled_at IS NULL AND ${enquiryScope(s.role)}`)).n;
    if (areas.includes('experiments')) out.experiments = await one(`SELECT
        count(*) FILTER (WHERE status = 'live')::int AS live,
        count(*) FILTER (WHERE status = 'review')::int AS review,
        count(*) FILTER (WHERE status = 'review' AND coalesce(submitted_by, '') <> $1)::int AS to_approve,
        count(*) FILTER (WHERE status = 'draft')::int AS drafts,
        (SELECT count(*)::int FROM experiment_responses r JOIN experiments x ON x.id = r.experiment_id WHERE x.status = 'live') AS responses,
        (SELECT count(*)::int FROM experiment_responses WHERE submitted_on > current_date - 7) AS responses7
      FROM experiments`, [s.name]);
    if (areas.includes('hub')) out.hub = await one(`SELECT
        (SELECT count(*)::int FROM news_items WHERE review = 'new') AS to_review,
        (SELECT count(*)::int FROM hub_documents WHERE published) AS published,
        (SELECT count(*)::int FROM hub_documents WHERE NOT published) AS drafts,
        (SELECT count(*)::int FROM hub_documents WHERE summary = '') AS no_summary,
        (SELECT max(last_fetched_at) FROM news_sources) AS last_crawl`);
    // Work waiting for a person in the automated pipelines.
    out.queues = await one(`SELECT
        ${areas.includes('news') ? "(SELECT count(*)::int FROM news_stories WHERE status = 'proposed')" : 'NULL::int'} AS stories,
        ${areas.includes('hub') ? "(SELECT count(*)::int FROM policy_proposals WHERE status = 'pending')" : 'NULL::int'} AS policy,
        ${areas.includes('newsletter') ? "(SELECT count(*)::int FROM briefings WHERE status = 'draft')" : 'NULL::int'} AS briefings,
        ${areas.includes('automation') ? "(SELECT count(*)::int FROM (SELECT DISTINCT ON (job) ok FROM job_runs ORDER BY job, started_at DESC) j WHERE j.ok = false)" : 'NULL::int'} AS failing_jobs`);
    if (areas.includes('advisory')) out.advisory = await one(`SELECT
        count(*) FILTER (WHERE stage IN ('enquiry','scoping','proposal'))::int AS pipeline,
        count(*) FILTER (WHERE stage = 'active')::int AS active,
        count(*) FILTER (WHERE independence = 'held')::int AS holds,
        count(*) FILTER (WHERE stage = 'active' AND due_on < current_date + 14)::int AS due_soon
      FROM engagements`);
    if (areas.includes('firewall')) out.firewallOpen = (await one<{ n: number }>('SELECT count(*)::int AS n FROM firewall_entries WHERE closed_at IS NULL')).n;
    // Advisors must not learn about holds from counts (they only see their own "under review" items).
    if (out.advisory && s.role !== 'admin') delete (out.advisory as Record<string, unknown>).holds;
    if (areas.includes('newsletter')) out.newsletter = await one(`SELECT count(*) FILTER (WHERE status = 'confirmed')::int AS confirmed,
        count(*) FILTER (WHERE status = 'pending')::int AS pending,
        count(*) FILTER (WHERE status = 'confirmed' AND confirmed_at > now() - interval '30 days')::int AS new30 FROM subscriptions`);
    if (areas.includes('news')) out.news = await one(`SELECT
        (SELECT count(*)::int FROM news_items WHERE fetched_at > now() - interval '7 days') AS items7,
        (SELECT count(*)::int FROM news_sources WHERE active AND feed_url IS NOT NULL) AS active_sources,
        (SELECT count(*)::int FROM news_sources WHERE active AND last_status IS NOT NULL AND last_status NOT IN ('ok','not_modified')) AS failing`);
    if (areas.includes('activity')) out.activity = (await db.query('SELECT actor_name, action, target, at FROM admin_audit ORDER BY at DESC, id DESC LIMIT 8')).rows.map((r: any) => ({ ...r, at: iso(r.at) }));
    return c.json(out);
  });

  app.get('/meta', (c) => c.json({ hubTypes: DOC_TYPES, hubStages: STAGES, frameworks: FRAMEWORKS, services: SERVICES, steps: STEPS, statuses: STATUSES, needsReason: [...NEEDS_REASON], areas: AREAS, minPassword: MIN_PASSWORD, jurisdictions: Object.keys(JURISDICTIONS), topics: Object.keys(TOPICS) }));

  // ---------------------------------------------------------------- the arms' own areas
  app.use('/experiments/*', requireArea('experiments'));
  app.use('/experiments', requireArea('experiments'));
  app.route('/experiments', experimentsAdmin(deps));
  app.use('/hub/*', requireArea('hub'));
  app.route('/hub', hubAdmin(deps));
  app.route('/', advisoryAdmin(deps));
  app.use('/policy/*', requireArea('hub'));
  app.route('/policy', policyDesk(deps));
  app.use('/automation/*', requireArea('automation'));
  app.use('/automation', requireArea('automation'));
  app.route('/automation', automationAdmin(deps));
  app.use('/briefings/*', requireArea('newsletter'));
  app.use('/briefings', requireArea('newsletter'));
  app.route('/briefings', briefingsAdmin(deps));
  app.use('/audience', requireArea('audience'));
  app.route('/audience', audienceAdmin(deps));
  app.use('/newsroom/*', requireArea('news'));
  app.route('/newsroom', newsroomAdmin(deps));
  app.use('/desk/*', requireArea('news'));
  app.route('/desk', newsDesk(deps));   // /engagements (advisory) and /firewall (registry & research)

  // ---------------------------------------------------------------- reports
  app.use('/reports/*', requireArea('reports'));
  app.use('/reports', requireArea('reports'));
  app.use('/inbox', requireArea('reports'));
  app.use('/reports.xlsx', requireArea('reports'));

  app.get('/reports', async (c) => {
    const q = c.req.query();
    const where: string[] = [], params: unknown[] = [];
    const add = (sql: string, v: unknown) => { params.push(v); where.push(sql.replace('?', `$${params.length}`)); };
    if (q.status === 'open') where.push(`r.status NOT IN ('published','merged','rejected')`);
    else if (q.status && (STATUSES as readonly string[]).includes(q.status)) add('r.status = ?', q.status);
    if (q.sector) add('r.sector = ?', q.sector);
    if (q.country) add('r.country = ?', q.country);
    if (q.severity && /^[1-5]$/.test(q.severity)) add('r.severity >= ?', Number(q.severity));
    if (q.assigned === 'me') add('r.assignee_id = ?', c.get('staff').id);
    if (q.assigned === 'none') where.push('r.assignee_id IS NULL');
    if (q.help === '1') where.push('r.want_help');
    if (q.q) add('r.ref ILIKE ?', like(q.q.trim().toUpperCase().slice(0, 20)));
    const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM reports r ${w}`, params)).rows[0]!.n;
    const p = page(q.page);
    const { rows } = await db.query(`SELECT r.id, r.ref, r.status, r.sector, r.country, r.severity, r.submitted_on::text AS submitted_on,
        r.want_help, r.redacted_at IS NOT NULL AS redacted, u.name AS assignee,
        (SELECT count(*)::int FROM report_messages m WHERE m.report_id = r.id AND m.direction = 'inbound' AND m.read_at IS NULL) AS unread
      FROM reports r LEFT JOIN staff_users u ON u.id = r.assignee_id ${w}
      ORDER BY (r.status = 'received') DESC, r.submitted_on DESC, r.ref LIMIT ${PAGE} OFFSET ${(p - 1) * PAGE}`, params);
    const facets = async (col: string) => (await db.query<{ v: string }>(`SELECT DISTINCT ${col} AS v FROM reports WHERE ${col} IS NOT NULL ORDER BY 1`)).rows.map((r) => r.v);
    return c.json({ items: rows, total, page: p, pageSize: PAGE, sectors: await facets('sector'), countries: await facets('country') });
  });

  /** Overview for the Bias reports page: where reports stand and what they are about. */
  app.get('/reports/stats', async (c) => {
    const one = async (sql: string) => (await db.query<any>(sql)).rows;
    return c.json({
      byStatus: await one(`SELECT status AS k, count(*)::int AS n FROM reports GROUP BY 1 ORDER BY 2 DESC`),
      bySector: await one(`SELECT sector AS k, count(*)::int AS n FROM reports GROUP BY 1 ORDER BY 2 DESC LIMIT 8`),
      byCountry: await one(`SELECT country AS k, count(*)::int AS n FROM reports GROUP BY 1 ORDER BY 2 DESC LIMIT 8`),
      bySeverity: await one(`SELECT severity::text AS k, count(*)::int AS n FROM reports GROUP BY 1 ORDER BY 1`),
      weekly: await one(`SELECT to_char(d, 'YYYY-MM-DD') AS k, count(r.id)::int AS n FROM generate_series(date_trunc('week', current_date) - interval '11 weeks', date_trunc('week', current_date), interval '1 week') d
        LEFT JOIN reports r ON date_trunc('week', r.submitted_on) = d GROUP BY d ORDER BY d`),
      timing: (await one(`SELECT round(avg(EXTRACT(EPOCH FROM (e.occurred_at - r.submitted_on::timestamptz)) / 86400)::numeric, 1)::float AS first_action_days
        FROM reports r JOIN LATERAL (SELECT occurred_at FROM report_events WHERE report_id = r.id AND action = 'status' ORDER BY occurred_at LIMIT 1) e ON true`))[0],
      total: (await one(`SELECT count(*)::int AS n FROM reports`))[0].n,
    });
  });

  /** Excel: every report's coded answers, a summary and the full history. Never the narrative, names or contact details. */
  app.get('/reports.xlsx', async (c) => {
    const q = c.req.query();
    const where: string[] = [], params: unknown[] = [];
    const add = (sql: string, v: unknown) => { params.push(v); where.push(sql.replace('?', `$${params.length}`)); };
    if (q.status === 'open') where.push(`r.status NOT IN ('published','merged','rejected')`);
    else if (q.status && (STATUSES as readonly string[]).includes(q.status)) add('r.status = ?', q.status);
    if (q.sector) add('r.sector = ?', q.sector);
    if (q.country) add('r.country = ?', q.country);
    const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const rows = (await db.query<any>(`SELECT r.ref, r.status, r.submitted_on::text AS submitted_on, r.sector, r.decision_outcome, r.country, r.timing, r.ai_involvement, r.confidence,
        r.reporter_role, r.age_band, r.gender, r.people_affected, r.human_review, r.severity, r.bias_basis, r.evidence_types, r.desired_outcomes, r.want_help,
        r.consent_research, r.consent_publish, r.redacted_at IS NOT NULL AS redacted, u.name AS assignee,
        (current_date - r.submitted_on)::int AS days_since_submitted,
        (SELECT max(occurred_at) FROM report_events e WHERE e.report_id = r.id)::text AS last_change
      FROM reports r LEFT JOIN staff_users u ON u.id = r.assignee_id ${w} ORDER BY r.submitted_on DESC, r.ref`, params)).rows;
    const refs = rows.map((r) => r.ref);
    const history = refs.length ? (await db.query<any>(`SELECT r.ref, e.occurred_at::text AS at, e.actor, e.action, e.from_status, e.to_status, e.rationale
      FROM report_events e JOIN reports r ON r.id = e.report_id WHERE r.ref = ANY($1::text[]) ORDER BY r.ref, e.occurred_at, e.id`, [refs])).rows : [];
    const col = (header: string, key: string, width?: number) => ({ header, key, width });
    const file = await workbook('aipolicy Registry: bias reports', [
      'One row per report with its coded answers, status and handling. Filters applied: ' + (Object.entries(q).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join(', ') || 'none') + '.',
      'Left out on purpose: the reporter’s own words, organisation and system names, links and contact details. They stay encrypted in the system.',
      'Internal working file. Do not share outside the Registry team; research use goes through the Research data export (k-anonymity applied).',
    ], [
      { name: 'Reports', rows, columns: [col('Reference', 'ref', 14), col('Status', 'status'), col('Submitted', 'submitted_on', 12), col('Days since submitted', 'days_since_submitted'), col('Last change', 'last_change', 20),
        col('Assigned to', 'assignee', 18), col('Sector', 'sector', 30), col('Decision outcome', 'decision_outcome', 34), col('Country', 'country', 16), col('When it happened', 'timing', 20),
        col('AI involvement', 'ai_involvement', 40), col('Reporter confidence', 'confidence'), col('Reporter role', 'reporter_role', 26), col('Age band', 'age_band'), col('Gender', 'gender'),
        col('People affected', 'people_affected'), col('Human review', 'human_review', 24), col('Severity (1–5)', 'severity'), col('Basis of bias', 'bias_basis', 34), col('Evidence', 'evidence_types', 30),
        col('Outcome wanted', 'desired_outcomes', 34), col('Wants help', 'want_help'), col('Consent: research', 'consent_research'), col('Consent: publish', 'consent_publish'), col('Narrative redacted', 'redacted')] },
      { name: 'Summary', rows: [...counts(rows, 'status', 'Status'), ...counts(rows, 'sector', 'Sector'), ...counts(rows, 'country', 'Country'), ...counts(rows, 'severity', 'Severity'), ...counts(rows, 'bias_basis', 'Basis of bias')],
        columns: [col('Breakdown', 'breakdown', 16), col('Value', 'value', 40), col('Reports', 'reports'), col('Share (%)', 'share')] },
      { name: 'Change log', rows: history, columns: [col('Reference', 'ref', 14), col('When', 'at', 22), col('Who', 'actor', 18), col('What', 'action', 18), col('From', 'from_status'), col('To', 'to_status'), col('Reason', 'rationale', 60)] },
    ]);
    await audit(deps, c.get('staff'), 'downloaded bias reports (Excel)', null, { rows: rows.length });
    return c.body(new Uint8Array(file), 200, { 'Content-Type': XLSX, 'Content-Disposition': `attachment; filename="aipolicy-bias-reports-${new Date().toISOString().slice(0, 10)}.xlsx"` });
  });

  app.get('/inbox', async (c) => {
    const { rows } = await db.query(`SELECT r.id, r.ref, r.status, r.sector, count(m.id)::int AS unread, max(m.sent_at) AS last_at
      FROM report_messages m JOIN reports r ON r.id = m.report_id
      WHERE m.direction = 'inbound' AND m.read_at IS NULL GROUP BY r.id ORDER BY max(m.sent_at) DESC`);
    return c.json({ items: rows.map((r: any) => ({ ...r, last_at: iso(r.last_at) })) });
  });

  async function loadReport(id: string) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    return (await db.query<any>('SELECT r.*, r.submitted_on::text AS submitted_on, r.expires_on::text AS expires_on FROM reports r WHERE r.id = $1', [id])).rows[0] ?? null;
  }

  app.get('/reports/:id', async (c) => {
    const r = await loadReport(c.req.param('id'));
    if (!r) return c.json({ error: 'not_found' }, 404);
    const dec = (col: string, field: string) => { const b = toBuffer(r[col]); return b ? decrypt(cfg.reportKeys, b, `${r.ref}|${field}`) : null; };
    const events = (await db.query<any>('SELECT actor, action, from_status, to_status, rationale, occurred_at FROM report_events WHERE report_id = $1 ORDER BY occurred_at, id', [r.id])).rows;
    const messages = (await db.query<any>('SELECT id, direction, body_enc, sent_at, read_at FROM report_messages WHERE report_id = $1 ORDER BY sent_at, id', [r.id])).rows;
    await db.query(`UPDATE report_messages SET read_at = now() WHERE report_id = $1 AND direction = 'inbound' AND read_at IS NULL`, [r.id]);
    await audit(deps, c.get('staff'), 'opened report', r.ref);
    const assignee = r.assignee_id ? (await db.query<{ id: string; name: string }>('SELECT id, name FROM staff_users WHERE id = $1', [r.assignee_id])).rows[0] ?? null : null;
    return c.json({
      id: r.id, ref: r.ref, status: r.status, submittedOn: r.submitted_on, expiresOn: r.expires_on, redacted: !!r.redacted_at,
      instrumentVersion: r.instrument_version, assignee,
      facts: {
        sector: r.sector, decisionOutcome: r.decision_outcome, country: r.country, timing: r.timing, aiInvolvement: r.ai_involvement,
        confidence: r.confidence, role: r.reporter_role, age: r.age_band, gender: r.gender, peopleAffected: r.people_affected,
        humanReview: r.human_review, severity: r.severity, biasBasis: r.bias_basis, evidence: r.evidence_types, desiredOutcomes: r.desired_outcomes,
      },
      text: { story: dec('story_enc', 'story'), notes: dec('notes_enc', 'notes'), org: dec('org_enc', 'org'), system: dec('system_enc', 'system'), link: dec('link_enc', 'link'),
        contact: r.consent_contact ? dec('contact_enc', 'contact') : null },
      consents: { research: r.consent_research, publish: r.consent_publish, contact: r.consent_contact, share: r.consent_share, quote: r.consent_quote, version: r.consent_version },
      wantHelp: r.want_help,
      events: events.map((e) => ({ ...e, occurred_at: iso(e.occurred_at) })),
      messages: messages.map((m) => ({ id: m.id, from: m.direction === 'inbound' ? 'reporter' : 'aipolicy', body: decrypt(cfg.reportKeys, toBuffer(m.body_enc)!, `${r.ref}|message`), sentAt: iso(m.sent_at), readAt: iso(m.read_at) })),
    });
  });

  app.post('/reports/:id/status', async (c) => {
    const body = z.object({ to: z.enum(STATUSES), reason: z.string().trim().max(2000).optional() }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const r = await loadReport(c.req.param('id'));
    if (!r) return c.json({ error: 'not_found' }, 404);
    if (r.status === body.data.to) return c.json({ ok: true });
    if (NEEDS_REASON.has(body.data.to) && !body.data.reason) return c.json({ error: 'reason_required' }, 400);
    const s = c.get('staff');
    await db.query('UPDATE reports SET status = $2 WHERE id = $1', [r.id, body.data.to]);
    await db.query('INSERT INTO report_events (report_id, actor, action, from_status, to_status, rationale) VALUES ($1,$2,$3,$4,$5,$6)',
      [r.id, s.name, 'status', r.status, body.data.to, body.data.reason || null]);
    await audit(deps, s, `moved report to ${body.data.to}`, r.ref, { from: r.status });
    return c.json({ ok: true });
  });

  app.post('/reports/:id/assign', async (c) => {
    const body = z.object({ userId: z.string().uuid().nullable() }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const r = await loadReport(c.req.param('id'));
    if (!r) return c.json({ error: 'not_found' }, 404);
    let name: string | null = null;
    if (body.data.userId) {
      const u = (await db.query<{ name: string; role: Role }>('SELECT name, role FROM staff_users WHERE id = $1 AND active', [body.data.userId])).rows[0];
      if (!u || !(AREAS.reports as readonly Role[]).includes(u.role)) return c.json({ error: 'invalid_assignee' }, 400);
      name = u.name;
    }
    await db.query('UPDATE reports SET assignee_id = $2 WHERE id = $1', [r.id, body.data.userId]);
    await db.query('INSERT INTO report_events (report_id, actor, action, rationale) VALUES ($1,$2,$3,$4)', [r.id, c.get('staff').name, 'assigned', name ? `to ${name}` : 'unassigned']);
    await audit(deps, c.get('staff'), name ? `assigned report to ${name}` : 'unassigned report', r.ref);
    return c.json({ ok: true });
  });

  app.post('/reports/:id/note', async (c) => {
    const body = z.object({ text: z.string().trim().min(1).max(4000) }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const r = await loadReport(c.req.param('id'));
    if (!r) return c.json({ error: 'not_found' }, 404);
    await db.query('INSERT INTO report_events (report_id, actor, action, rationale) VALUES ($1,$2,$3,$4)', [r.id, c.get('staff').name, 'note', body.data.text]);
    await audit(deps, c.get('staff'), 'added an internal note', r.ref);
    return c.json({ ok: true });
  });

  app.post('/reports/:id/messages', async (c) => {
    const body = z.object({ body: z.string().trim().min(1).max(5000) }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const r = await loadReport(c.req.param('id'));
    if (!r) return c.json({ error: 'not_found' }, 404);
    if (r.redacted_at) return c.json({ error: 'redacted' }, 400);
    await db.query('INSERT INTO report_messages (report_id, direction, body_enc) VALUES ($1,$2,$3)', [r.id, 'outbound', encrypt(cfg.reportKeys, body.data.body, `${r.ref}|message`)]);
    await audit(deps, c.get('staff'), 'sent a message to the reporter', r.ref);
    return c.json({ ok: true }, 201);
  });

  // ---------------------------------------------------------------- enquiries
  app.use('/enquiries/*', requireArea('enquiries'));
  app.use('/enquiries', requireArea('enquiries'));
  app.get('/enquiries', async (c) => {
    const state = c.req.query('state') === 'done' ? 'done' : c.req.query('state') === 'all' ? 'all' : 'open';
    const where = [state === 'open' ? 'handled_at IS NULL' : state === 'done' ? 'handled_at IS NOT NULL' : 'true', enquiryScope(c.get('staff').role)];
    const { rows } = await db.query(`SELECT id, name, email, organisation, country, interest, message, note, handled_at, handled_by, created_at FROM contact_enquiries WHERE ${where.join(' AND ')} ORDER BY created_at DESC LIMIT 200`);
    return c.json({ items: rows.map((r: any) => ({ ...r, created_at: iso(r.created_at), handled_at: iso(r.handled_at) })) });
  });
  app.post('/enquiries/:id', async (c) => {
    const body = z.object({ done: z.boolean().optional(), note: z.string().trim().max(2000).optional() }).strict().safeParse(await readJson(c));
    const id = Number(c.req.param('id'));
    if (!body.success || !Number.isInteger(id)) return c.json({ error: 'invalid' }, 400);
    const s = c.get('staff');
    const mine = await db.query(`SELECT 1 FROM contact_enquiries WHERE id = $1 AND ${enquiryScope(s.role)}`, [id]);
    if (!mine.rows.length) return c.json({ error: 'not_found' }, 404);
    if (body.data.done !== undefined) await db.query('UPDATE contact_enquiries SET handled_at = CASE WHEN $2 THEN now() ELSE NULL END, handled_by = CASE WHEN $2 THEN $3 ELSE NULL END WHERE id = $1', [id, body.data.done, s.name]);
    if (body.data.note !== undefined) await db.query('UPDATE contact_enquiries SET note = $2 WHERE id = $1', [id, body.data.note || null]);
    await audit(deps, s, body.data.done === true ? 'marked enquiry done' : body.data.done === false ? 'reopened enquiry' : 'edited enquiry note', `enquiry #${id}`);
    return c.json({ ok: true });
  });

  // ---------------------------------------------------------------- newsletter
  app.use('/subscribers/*', requireArea('newsletter'));
  app.use('/subscribers', requireArea('newsletter'));
  app.use('/subscribers.csv', requireArea('newsletter'));
  /** The Subscribers page: totals, growth week by week, and the state of this week's issue. */
  app.get('/subscribers/overview', async (c) => {
    const one = async (sql: string) => (await db.query<any>(sql)).rows[0];
    const totals = await one(`SELECT count(*) FILTER (WHERE status = 'confirmed')::int AS confirmed, count(*) FILTER (WHERE status = 'pending')::int AS pending,
        count(*) FILTER (WHERE status = 'confirmed' AND confirmed_at > now() - interval '7 days')::int AS new7,
        (SELECT count(*)::int FROM suppressions) AS unsubscribed, (SELECT count(*)::int FROM suppressions WHERE created_at > now() - interval '7 days') AS unsubscribed7 FROM subscriptions`);
    const weeks = (await db.query<any>(`SELECT to_char(w, 'YYYY-MM-DD') AS week, (SELECT count(*)::int FROM subscriptions s WHERE s.confirmed_at >= w AND s.confirmed_at < w + interval '7 days') AS joined,
        (SELECT count(*)::int FROM suppressions x WHERE x.created_at >= w AND x.created_at < w + interval '7 days') AS left
      FROM generate_series(date_trunc('week', now()) - interval '11 weeks', date_trunc('week', now()), interval '1 week') w ORDER BY w`)).rows;
    const sources = (await db.query<any>(`SELECT coalesce(split_part(source, ':', 2), source, 'unknown') AS k, count(*)::int AS n FROM subscriptions WHERE status = 'confirmed' GROUP BY 1 ORDER BY 2 DESC LIMIT 8`)).rows;
    const latest = (await db.query<any>(`SELECT id, title, status, week_start::text, week_end::text, send_after, sent_at, recipients, created_at FROM briefings ORDER BY week_start DESC, created_at DESC LIMIT 1`)).rows[0] ?? null;
    return c.json({ totals, weeks, sources, latest: latest && { ...latest, send_after: iso(latest.send_after), sent_at: iso(latest.sent_at), created_at: iso(latest.created_at) } });
  });

  app.get('/subscribers', async (c) => {
    const q = c.req.query();
    const where: string[] = [], params: unknown[] = [];
    if (q.status === 'confirmed' || q.status === 'pending') { params.push(q.status); where.push(`status = $${params.length}`); }
    if (q.q) { params.push(like(q.q.trim().toLowerCase().slice(0, 100))); where.push(`email ILIKE $${params.length}`); }
    const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM subscriptions ${w}`, params)).rows[0]!.n;
    const p = page(q.page);
    const { rows } = await db.query(`SELECT id, email, status, source, created_at, confirmed_at FROM subscriptions ${w} ORDER BY created_at DESC LIMIT ${PAGE} OFFSET ${(p - 1) * PAGE}`, params);
    return c.json({ items: rows.map((r: any) => ({ ...r, created_at: iso(r.created_at), confirmed_at: iso(r.confirmed_at) })), total, page: p, pageSize: PAGE });
  });
  app.get('/subscribers.csv', async (c) => {
    const { rows } = await db.query<{ email: string; confirmed_at: unknown; source: string | null }>(`SELECT email, confirmed_at, source FROM subscriptions WHERE status = 'confirmed' ORDER BY confirmed_at`);
    await audit(deps, c.get('staff'), 'downloaded the confirmed subscriber list', null, { rows: rows.length });
    const cell = (v: string) => (/[",\n\r]|^[=+\-@]/.test(v) ? `"${(/^[=+\-@]/.test(v) ? "'" : '') + v.replace(/"/g, '""')}"` : v);
    const csv = ['email,confirmed_at,source', ...rows.map((r) => [cell(r.email), iso(r.confirmed_at) ?? '', cell(r.source ?? '')].join(','))].join('\r\n') + '\r\n';
    return c.body(csv, 200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="aipolicy-subscribers-${new Date().toISOString().slice(0, 10)}.csv"` });
  });
  app.delete('/subscribers/:id', async (c) => {
    const id = Number(c.req.param('id'));
    if (!Number.isInteger(id)) return c.json({ error: 'invalid' }, 400);
    const { rows } = await db.query<{ email_hash: string }>('DELETE FROM subscriptions WHERE id = $1 RETURNING email_hash', [id]);
    if (!rows[0]) return c.json({ error: 'not_found' }, 404);
    // Keep only a hash so the address is never re-added by mistake.
    await db.query('INSERT INTO suppressions (email_hash) VALUES ($1) ON CONFLICT DO NOTHING', [rows[0].email_hash]);
    await audit(deps, c.get('staff'), 'removed a subscriber', `subscriber #${id}`);
    return c.body(null, 204);
  });

  // ---------------------------------------------------------------- news
  app.use('/news/*', requireArea('news'));
  app.get('/news/items', async (c) => {
    const q = c.req.query();
    const where: string[] = [], params: unknown[] = [];
    if (q.show === 'hidden') where.push('n.hidden'); else if (q.show !== 'all') where.push('NOT n.hidden');
    if (q.q) { params.push(like(q.q.trim().slice(0, 100))); where.push(`n.title ILIKE $${params.length}`); }
    if (q.source) { params.push(q.source); where.push(`n.source_id = $${params.length}`); }
    const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM news_items n ${w}`, params)).rows[0]!.n;
    const p = page(q.page);
    const { rows } = await db.query(`SELECT n.id, n.title, n.url, n.published_at, n.jurisdictions, n.topics, n.hidden, s.name AS source
      FROM news_items n JOIN news_sources s ON s.id = n.source_id ${w} ORDER BY n.published_at DESC, n.id DESC LIMIT ${PAGE} OFFSET ${(p - 1) * PAGE}`, params);
    return c.json({ items: rows.map((r: any) => ({ ...r, published_at: iso(r.published_at) })), total, page: p, pageSize: PAGE });
  });
  app.post('/news/items/:id', async (c) => {
    const body = z.object({ hidden: z.boolean() }).strict().safeParse(await readJson(c));
    if (!body.success || !/^[0-9a-f]{32}$/.test(c.req.param('id'))) return c.json({ error: 'invalid' }, 400);
    const { rows } = await db.query<{ title: string }>('UPDATE news_items SET hidden = $2 WHERE id = $1 RETURNING title', [c.req.param('id'), body.data.hidden]);
    if (!rows[0]) return c.json({ error: 'not_found' }, 404);
    await audit(deps, c.get('staff'), body.data.hidden ? 'hid a headline' : 'restored a headline', rows[0].title.slice(0, 120));
    return c.json({ ok: true });
  });
  app.get('/news/sources', async (c) => {
    const { rows } = await db.query(`SELECT s.id, s.name, s.homepage, s.kind, s.feed_url, s.query, s.to_newsroom, s.jurisdiction, s.ai_only, s.active, s.last_fetched_at, s.last_status, s.last_error,
        (SELECT count(*)::int FROM news_items n WHERE n.source_id = s.id) AS items FROM news_sources s ORDER BY s.kind, s.name`);
    return c.json({ items: rows.map((r: any) => ({ ...r, last_fetched_at: iso(r.last_fetched_at) })) });
  });
  const httpsUrl = z.string().trim().max(500).refine((u) => { try { return new URL(u).protocol === 'https:'; } catch { return false; } }, 'https url');
  // Source kinds: an official RSS/Atom feed; a GDELT world-news search (press coverage); a US Federal Register search.
  const sourceSchema = z.object({
    name: z.string().trim().min(2).max(120), homepage: httpsUrl, kind: z.enum(['rss', 'gdelt', 'federal_register']).default('rss'),
    feedUrl: httpsUrl.or(z.literal('')).default(''), query: z.string().trim().max(400).default(''), toNewsroom: z.boolean().optional(),
    jurisdiction: z.enum(Object.keys(JURISDICTIONS) as [string, ...string[]]).nullable(), aiOnly: z.boolean(), active: z.boolean(),
  }).strict();
  /** A source can only be switched on when it has what its kind needs. Press searches never feed the public newsroom. */
  const ready = (kind: string, feed: string | null, query: string | null) => (kind === 'rss' ? !!feed : !!query);
  const newsroomDefault = (kind: string) => kind !== 'gdelt';
  app.post('/news/sources', async (c) => {
    const body = sourceSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid', fields: body.error.issues.map((i) => i.path.join('.')) }, 400);
    const d = body.data;
    const id = d.name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'source';
    const feed = d.kind === 'rss' ? d.feedUrl || null : null, query = d.kind === 'rss' ? null : d.query || null;
    const toNewsroom = d.kind === 'gdelt' ? false : d.toNewsroom ?? newsroomDefault(d.kind);
    const { rows } = await db.query<{ id: string }>(`INSERT INTO news_sources (id, name, homepage, kind, feed_url, query, to_newsroom, jurisdiction, ai_only, active, managed_in_admin)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,true) ON CONFLICT (id) DO NOTHING RETURNING id`,
      [id, d.name, d.homepage, d.kind, feed, query, toNewsroom, d.jurisdiction, d.aiOnly, d.active && ready(d.kind, feed, query)]);
    if (!rows[0]) return c.json({ error: 'exists' }, 409);
    await audit(deps, c.get('staff'), 'added a news source', d.name);
    return c.json({ id }, 201);
  });
  app.post('/news/sources/:id', async (c) => {
    const body = sourceSchema.partial().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid', fields: body.error.issues.map((i) => i.path.join('.')) }, 400);
    const d = body.data;
    const cur = (await db.query<any>('SELECT * FROM news_sources WHERE id = $1', [c.req.param('id')])).rows[0];
    if (!cur) return c.json({ error: 'not_found' }, 404);
    const kind = d.kind ?? cur.kind;
    const feed = kind === 'rss' ? (d.feedUrl !== undefined ? d.feedUrl || null : cur.feed_url) : null;
    const query = kind === 'rss' ? null : (d.query !== undefined ? d.query || null : cur.query);
    const toNewsroom = kind === 'gdelt' ? false : d.toNewsroom ?? (d.kind ? newsroomDefault(kind) : cur.to_newsroom);
    const active = (d.active ?? cur.active) && ready(kind, feed, query);
    await db.query(`UPDATE news_sources SET name = $2, homepage = $3, kind = $4, feed_url = $5, query = $6, to_newsroom = $7, jurisdiction = $8, ai_only = $9, active = $10, managed_in_admin = true,
        etag = CASE WHEN $5 IS DISTINCT FROM feed_url THEN NULL ELSE etag END, last_modified = CASE WHEN $5 IS DISTINCT FROM feed_url THEN NULL ELSE last_modified END WHERE id = $1`,
      [cur.id, d.name ?? cur.name, d.homepage ?? cur.homepage, kind, feed, query, toNewsroom, d.jurisdiction !== undefined ? d.jurisdiction : cur.jurisdiction, d.aiOnly ?? cur.ai_only, active]);
    await audit(deps, c.get('staff'), 'edited a news source', d.name ?? cur.name, { active });
    return c.json({ ok: true });
  });
  app.post('/news/sources/:id/fetch', async (c) => {
    const src = (await db.query<any>('SELECT id, name, kind, feed_url, query, jurisdiction, ai_only, etag, last_modified FROM news_sources WHERE id = $1', [c.req.param('id')])).rows[0];
    if (!src) return c.json({ error: 'not_found' }, 404);
    if (!ready(src.kind, src.feed_url, src.query)) return c.json({ error: 'no_feed' }, 400);
    const { added } = await ingestSource(db, src, deps.newsFetcher);
    const after = (await db.query<any>('SELECT last_status, last_error FROM news_sources WHERE id = $1', [src.id])).rows[0];
    await audit(deps, c.get('staff'), 'fetched a news source now', src.name, { added, status: after.last_status });
    return c.json({ added, status: after.last_status, error: after.last_error });
  });

  // ---------------------------------------------------------------- research data
  app.use('/research/*', requireArea('research'));
  app.get('/research/exports', async (c) => {
    const { rows } = await db.query('SELECT id, scope, k, row_count, purpose, exported_by, exported_at FROM research_exports ORDER BY exported_at DESC LIMIT 100');
    const eligible = (await db.query<{ internal: number; external: number }>(`SELECT
        count(*) FILTER (WHERE consent_research AND status <> 'rejected')::int AS internal,
        count(*) FILTER (WHERE consent_research AND consent_share AND status NOT IN ('rejected','merged'))::int AS external FROM reports`)).rows[0];
    return c.json({ items: rows.map((r: any) => ({ ...r, exported_at: iso(r.exported_at) })), eligible });
  });
  app.post('/research/export', async (c) => {
    const body = z.object({ scope: z.enum(['internal', 'external']), k: z.number().int().min(3).max(50), purpose: z.string().trim().min(10).max(300) }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid', fields: body.error.issues.map((i) => i.path.join('.')) }, 400);
    const s = c.get('staff');
    const csv = await exportCsv(db, body.data.scope, body.data.k, body.data.purpose, s.name);
    await audit(deps, s, `exported research data (${body.data.scope}, k=${body.data.k})`, null, { purpose: body.data.purpose });
    return c.body(csv, 200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="aipolicy-registry-${body.data.scope}-${new Date().toISOString().slice(0, 10)}.csv"` });
  });

  // ---------------------------------------------------------------- team
  app.get('/assignees', requireArea('reports'), async (c) => {
    const { rows } = await db.query(`SELECT id, name FROM staff_users WHERE active AND role IN ('admin','analyst') ORDER BY name`);
    return c.json({ items: rows });
  });
  app.use('/team/*', requireArea('team'));
  app.use('/team', requireArea('team'));
  app.get('/team', async (c) => {
    const { rows } = await db.query(`SELECT id, email, name, role, active, totp_enabled, must_change_password, created_at, last_login_at,
        (locked_until IS NOT NULL AND locked_until > now()) AS locked FROM staff_users ORDER BY active DESC, name`);
    return c.json({ items: rows.map((r: any) => ({ ...r, created_at: iso(r.created_at), last_login_at: iso(r.last_login_at) })) });
  });
  const roleEnum = z.enum(['admin', 'analyst', 'editor', 'advisor']);
  app.post('/team', async (c) => {
    const body = z.object({ email: z.email().max(254), name: z.string().trim().min(2).max(120), role: roleEnum }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid', fields: body.error.issues.map((i) => i.path.join('.')) }, 400);
    const password = tempPassword();
    const { rows } = await db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash) VALUES ($1,$2,$3,$4) ON CONFLICT (email) DO NOTHING RETURNING id`,
      [body.data.email.toLowerCase(), body.data.name, body.data.role, await hashSecret(password)]);
    if (!rows[0]) return c.json({ error: 'exists' }, 409);
    await audit(deps, c.get('staff'), `added team member (${body.data.role})`, body.data.email.toLowerCase());
    return c.json({ id: rows[0].id, temporaryPassword: password }, 201);
  });
  /** Never leave the panel without an active admin. */
  const otherActiveAdmins = async (id: string) => (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM staff_users WHERE role = 'admin' AND active AND id <> $1`, [id])).rows[0]!.n;
  app.post('/team/:id', async (c) => {
    const body = z.object({ role: roleEnum.optional(), active: z.boolean().optional(), name: z.string().trim().min(2).max(120).optional() }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const id = c.req.param('id');
    const u = (await db.query<{ id: string; email: string; role: Role; active: boolean }>('SELECT id, email, role, active FROM staff_users WHERE id = $1', [id])).rows[0];
    if (!u) return c.json({ error: 'not_found' }, 404);
    const s = c.get('staff');
    if (id === s.id && (body.data.active === false || (body.data.role && body.data.role !== 'admin'))) return c.json({ error: 'not_on_yourself' }, 400);
    if (u.role === 'admin' && (body.data.active === false || (body.data.role && body.data.role !== 'admin')) && (await otherActiveAdmins(id)) === 0) return c.json({ error: 'last_admin' }, 400);
    await db.query('UPDATE staff_users SET role = COALESCE($2, role), active = COALESCE($3, active), name = COALESCE($4, name) WHERE id = $1', [id, body.data.role ?? null, body.data.active ?? null, body.data.name ?? null]);
    if (body.data.active === false) await db.query('DELETE FROM staff_sessions WHERE user_id = $1', [id]);
    await audit(deps, s, body.data.active === false ? 'deactivated team member' : body.data.active === true ? 'reactivated team member' : 'changed team member', u.email, body.data);
    return c.json({ ok: true });
  });
  app.post('/team/:id/reset-password', async (c) => {
    const id = c.req.param('id');
    const password = tempPassword();
    const { rows } = await db.query<{ email: string }>(`UPDATE staff_users SET password_hash = $2, must_change_password = true, failed_logins = 0, locked_until = NULL WHERE id = $1 RETURNING email`, [id, await hashSecret(password)]);
    if (!rows[0]) return c.json({ error: 'not_found' }, 404);
    await db.query('DELETE FROM staff_sessions WHERE user_id = $1', [id]);
    await audit(deps, c.get('staff'), 'reset a password', rows[0].email);
    return c.json({ temporaryPassword: password });
  });
  app.post('/team/:id/reset-two-step', async (c) => {
    const { rows } = await db.query<{ email: string }>('UPDATE staff_users SET totp_enabled = false, totp_secret_enc = NULL WHERE id = $1 RETURNING email', [c.req.param('id')]);
    if (!rows[0]) return c.json({ error: 'not_found' }, 404);
    await audit(deps, c.get('staff'), 'reset two-step sign-in', rows[0].email);
    return c.json({ ok: true });
  });

  // ---------------------------------------------------------------- activity log
  app.get('/activity', requireArea('activity'), async (c) => {
    const q = c.req.query();
    const params: unknown[] = [];
    let w = '';
    if (q.q) { params.push(like(q.q.trim().slice(0, 100))); w = `WHERE actor_name ILIKE $1 OR action ILIKE $1 OR target ILIKE $1`; }
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM admin_audit ${w}`, params)).rows[0]!.n;
    const p = page(q.page);
    const { rows } = await db.query(`SELECT id, actor_name, action, target, at FROM admin_audit ${w} ORDER BY at DESC, id DESC LIMIT 50 OFFSET ${(p - 1) * 50}`, params);
    return c.json({ items: rows.map((r: any) => ({ ...r, at: iso(r.at) })), total, page: p, pageSize: 50 });
  });

  app.notFound((c) => c.json({ error: 'not_found' }, 404));
  return app;
}
