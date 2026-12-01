// Admin API for the Registry (Bias reports): the case queue, the case file, analyst coding, duplicates,
// messages with reporters, the overview and a preview of what the public statistics will show.
//
// Confidentiality: the reporter's own words, the organisation, system and link are decrypted only when a case
// file is opened (and that is logged). Lists, the overview and Excel use coded answers only.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { decrypt, encrypt, encryptOpt } from '../crypto.js';
import { toBuffer } from '../db.js';
import { instrument, byId } from '../instrument.js';
import { answersOf, type Row } from '../routes/research.js';
import { registryStats } from '../routes/registry.js';
import { computePulse, publishPulse, latestPulse } from '../registry/pulse.js';
import { FLAGS } from '../registry/triage.js';
import { workbook, counts, XLSX } from './excel.js';
import { requireArea, audit, AREAS, type AdminEnv, type Role } from './auth.js';

export const STATUSES = ['received', 'screening', 'triage', 'in_review', 'verifying', 'published', 'held', 'merged', 'rejected'] as const;
export const NEEDS_REASON = new Set(['held', 'merged', 'rejected']);
const VERIFICATION = ['unverified', 'plausible', 'corroborated', 'verified', 'not_credible'] as const;
const AI_ROLE = ['unknown', 'likely', 'confirmed', 'not_ai'] as const;
const REGISTRY_FRAMEWORKS: Record<string, string> = {
  eu_ai_act: 'EU AI Act', gdpr_art22: 'GDPR Art. 22 (automated decisions)', gdpr_transparency: 'GDPR Art. 13–15 (information, access)',
  eu_equality: 'EU equality directives', national_equality: 'National equality or anti-discrimination law',
  consumer: 'Consumer protection', sector: 'Sector rules (credit, insurance, health, employment)', human_rights: 'Human rights law (ECHR, ICCPR)',
};
const CLOSED = `('published','merged','rejected')`;
const PAGE = 25;
const HIGH = 7;

const page = (v: string | undefined) => Math.max(1, Math.min(10_000, Number(v) || 1));
const like = (q: string) => `%${q.replace(/[%_\\]/g, (m) => '\\' + m)}%`;
const iso = (d: unknown) => (d == null ? null : new Date(d as string).toISOString());
const labelOf = (id: string, code: string) => byId.get(id)?.options?.find((o) => o.code === code)?.label ?? code;

/** Every answer as {question, answer} grouped by the form's steps (labels from the codebook). */
function answerSections(r: Row) {
  const a = answersOf(r);
  return instrument.steps.slice(0, -1).map((title, i) => ({
    title,
    items: instrument.items.filter((it) => it.step === i + 1 && (it.type === 'single' || it.type === 'multi')).map((it) => {
      const v = a[it.id];
      const codes = Array.isArray(v) ? v : v ? [v] : [];
      return { id: it.id, question: it.label, codes, answer: codes.map((c) => labelOf(it.id, c)), specialCategory: !!it.specialCategory };
    }),
  }));
}

export function registryAdmin(deps: Deps) {
  const { db, cfg } = deps;
  const app = new Hono<AdminEnv>();
  for (const p of ['/reports', '/reports/*', '/reports.xlsx', '/inbox']) app.use(p, requireArea('reports'));
  // Text typed by staff on a case (internal notes, reasons for a hold or a dismissal) is stored encrypted, like the
  // report's own text. Rows written before migration 033, and system-written lines, are in the plain column.
  const sealEventText = (ref: string, text: string | null | undefined) => (text ? encrypt(cfg.reportKeys, text, `${ref}|event`) : null);
  const openEventText = (ref: string, e: { rationale: string | null; rationale_enc?: unknown }) => { const b = toBuffer(e.rationale_enc); return b ? decrypt(cfg.reportKeys, b, `${ref}|event`) : e.rationale; };

  // ------------------------------------------------------------ queue
  const VIEWS: Record<string, string> = {
    open: `r.status NOT IN ${CLOSED}`,
    triage: `r.status = 'received'`,
    high: `r.status NOT IN ${CLOSED} AND r.priority >= ${HIGH}`,
    unassigned: `r.status NOT IN ${CLOSED} AND r.assignee_id IS NULL`,
    waiting: `EXISTS (SELECT 1 FROM report_messages m WHERE m.report_id = r.id AND m.direction = 'inbound' AND m.read_at IS NULL)`,
    help: `r.status NOT IN ${CLOSED} AND r.want_help`,
    closed: `r.status IN ${CLOSED}`,
    all: 'true',
    // the Bias Registry's own sections in the admin (25 Nov 2026): in review, approved for the public statistics, declined or closed
    review: `r.status IN ('screening','triage','in_review','verifying')`,
    approved: `r.status = 'published'`,
    declined: `r.status IN ('held','merged','rejected')`,
  };

  function filters(q: Record<string, string>, staffId: string) {
    const where: string[] = [], params: unknown[] = [];
    const add = (sql: string, v: unknown) => { params.push(v); where.push(sql.replace('?', `$${params.length}`)); };
    if (q.view === 'mine') { add('r.assignee_id = ?', staffId); where.push(`r.status NOT IN ${CLOSED}`); }
    else where.push(VIEWS[q.view ?? 'open'] ?? VIEWS.open!);
    if (q.status && (STATUSES as readonly string[]).includes(q.status)) add('r.status = ?', q.status);
    if (q.sector) add('r.sector = ?', q.sector);
    if (q.country) add('r.country = ?', q.country);
    if (q.basis) add('? = ANY(r.bias_basis)', q.basis);
    if (q.flag && q.flag in FLAGS) add('? = ANY(r.flags)', q.flag);
    if (q.verification && (VERIFICATION as readonly string[]).includes(q.verification)) add(`coalesce(c.verification, 'unverified') = ?`, q.verification);
    if (q.severity && /^[1-5]$/.test(q.severity)) add('r.severity >= ?', Number(q.severity));
    if (q.q) add('r.ref ILIKE ?', like(q.q.trim().toUpperCase().replace(/^AIP-?/, '').slice(0, 20)));
    return { w: 'WHERE ' + where.join(' AND '), params };
  }

  app.get('/reports', async (c) => {
    const q = c.req.query();
    const { w, params } = filters(q, c.get('staff').id);
    const order = q.sort === 'newest' ? 'r.submitted_on DESC, r.ref' : q.sort === 'oldest' ? 'r.submitted_on, r.ref' : 'r.priority DESC, r.submitted_on, r.ref';
    const from = `FROM reports r LEFT JOIN report_coding c ON c.report_id = r.id LEFT JOIN staff_users u ON u.id = r.assignee_id`;
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n ${from} ${w}`, params)).rows[0]!.n;
    const p = page(q.page);
    const { rows } = await db.query(`SELECT r.id, r.ref, r.status, r.priority, r.flags, r.sector, r.decision_outcome, r.country, r.severity, r.bias_basis,
        r.submitted_on::text AS submitted_on, (current_date - r.submitted_on)::int AS age_days, r.want_help, r.redacted_at IS NOT NULL AS redacted,
        u.name AS assignee, coalesce(c.verification, 'unverified') AS verification,
        (SELECT count(*)::int FROM report_messages m WHERE m.report_id = r.id AND m.direction = 'inbound' AND m.read_at IS NULL) AS unread
      ${from} ${w} ORDER BY ${order} LIMIT ${PAGE} OFFSET ${(p - 1) * PAGE}`, params);
    const facet = async (sql: string) => (await db.query<{ v: string }>(sql)).rows.map((r) => r.v);
    return c.json({
      items: rows, total, page: p, pageSize: PAGE,
      sectors: await facet(`SELECT DISTINCT sector AS v FROM reports ORDER BY 1`),
      countries: await facet(`SELECT DISTINCT country AS v FROM reports ORDER BY 1`),
      bases: await facet(`SELECT DISTINCT unnest(bias_basis) AS v FROM reports ORDER BY 1`),
      flags: FLAGS, verification: VERIFICATION,
    });
  });

  /** How many cases are in each queue view (the tabs above the queue). */
  app.get('/reports/views', async (c) => {
    const me = c.get('staff').id;
    const n = async (sql: string, params: unknown[] = []) => (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM reports r WHERE ${sql}`, params)).rows[0]!.n;
    return c.json({
      open: await n(VIEWS.open!), triage: await n(VIEWS.triage!), high: await n(VIEWS.high!), unassigned: await n(VIEWS.unassigned!),
      mine: await n(`r.assignee_id = $1 AND r.status NOT IN ${CLOSED}`, [me]), waiting: await n(VIEWS.waiting!), help: await n(VIEWS.help!),
      closed: await n(VIEWS.closed!), all: await n('true'), review: await n(VIEWS.review!), approved: await n(VIEWS.approved!), declined: await n(VIEWS.declined!),
    });
  });

  // ------------------------------------------------------------ overview
  app.get('/reports/stats', async (c) => {
    const one = async (sql: string) => (await db.query<any>(sql)).rows;
    const coded = (await db.query<Row>(`SELECT r.*, r.submitted_on::text AS submitted_on FROM reports r`)).rows.map((r) => answersOf(r));
    const tally = (id: string) => {
      const t = new Map<string, number>();
      for (const a of coded) { const v = a[id]; for (const code of Array.isArray(v) ? v : v ? [v] : []) t.set(code, (t.get(code) ?? 0) + 1); }
      return [...t].map(([code, n]) => ({ k: labelOf(id, code), code, n })).sort((x, y) => y.n - x.n);
    };
    return c.json({
      total: (await one(`SELECT count(*)::int AS n FROM reports`))[0].n,
      open: (await one(`SELECT count(*)::int AS n FROM reports WHERE status NOT IN ${CLOSED}`))[0].n,
      high: (await one(`SELECT count(*)::int AS n FROM reports WHERE status NOT IN ${CLOSED} AND priority >= ${HIGH}`))[0].n,
      byStatus: await one(`SELECT status AS k, count(*)::int AS n FROM reports GROUP BY 1 ORDER BY 2 DESC`),
      bySector: await one(`SELECT sector AS k, count(*)::int AS n FROM reports GROUP BY 1 ORDER BY 2 DESC LIMIT 10`),
      byCountry: await one(`SELECT country AS k, count(*)::int AS n FROM reports GROUP BY 1 ORDER BY 2 DESC LIMIT 10`),
      byBasis: await one(`SELECT unnest(bias_basis) AS k, count(*)::int AS n FROM reports GROUP BY 1 ORDER BY 2 DESC LIMIT 12`),
      bySeverity: await one(`SELECT severity::text AS k, count(*)::int AS n FROM reports GROUP BY 1 ORDER BY 1`),
      flags: (await one(`SELECT unnest(flags) AS k, count(*)::int AS n FROM reports WHERE status NOT IN ${CLOSED} GROUP BY 1 ORDER BY 2 DESC`))
        .map((f: any) => ({ ...f, label: (FLAGS as Record<string, string>)[f.k] ?? f.k })),
      verification: await one(`SELECT coalesce(c.verification, 'unverified') AS k, count(*)::int AS n FROM reports r LEFT JOIN report_coding c ON c.report_id = r.id GROUP BY 1 ORDER BY 2 DESC`),
      backlog: await one(`SELECT CASE WHEN current_date - submitted_on <= 2 THEN '0–2 days' WHEN current_date - submitted_on <= 7 THEN '3–7 days'
          WHEN current_date - submitted_on <= 30 THEN '8–30 days' ELSE 'over 30 days' END AS k, count(*)::int AS n
        FROM reports WHERE status NOT IN ${CLOSED} GROUP BY 1 ORDER BY min(current_date - submitted_on)`),
      challenge: tally('challenge'), disclosure: tally('disclosure'), explanation: tally('explanation'), harm: tally('harm_types'),
      weekly: await one(`SELECT to_char(d, 'YYYY-MM-DD') AS k, count(r.id)::int AS n FROM generate_series(date_trunc('week', current_date) - interval '11 weeks', date_trunc('week', current_date), interval '1 week') d
        LEFT JOIN reports r ON date_trunc('week', r.submitted_on) = d GROUP BY d ORDER BY d`),
      timing: (await one(`SELECT round(avg(EXTRACT(EPOCH FROM (e.occurred_at - r.submitted_on::timestamptz)) / 86400)::numeric, 1)::float AS first_action_days
        FROM reports r JOIN LATERAL (SELECT occurred_at FROM report_events WHERE report_id = r.id AND action = 'status' ORDER BY occurred_at LIMIT 1) e ON true`))[0],
    });
  });

  /** Exactly what the public Registry statistics would show today, even before the publication threshold. */
  app.get('/reports/public-preview', async (c) => {
    const s = await registryStats(db, cfg, { preview: true });
    const all = (await db.query<{ n: number; consented: number }>(`SELECT count(*)::int AS n, count(*) FILTER (WHERE consent_publish)::int AS consented FROM reports`)).rows[0]!;
    // The effect of the rule "reviewed reports only" (migration 371), for reviewers: what counts now, and what would count
    // once a reviewer has coded it (consented, not declined or merged, no coding saved yet).
    const rule = (await db.query<{ counted: number; waiting: number }>(`SELECT (SELECT count(*)::int FROM registry_public_reports) AS counted,
      (SELECT count(*)::int FROM reports r LEFT JOIN report_coding c ON c.report_id = r.id WHERE r.consent_publish AND r.status NOT IN ('rejected','merged') AND c.coded_at IS NULL) AS waiting`)).rows[0]!;
    return c.json({ ...s, reportsTotal: all.n, reportsConsented: all.consented, inPublicStatistics: rule.counted, receivedNotYetCoded: rule.waiting });
  });

  /** The fortnightly pulse: what is published now, and what the next one would say (threshold ignored for the preview). */
  app.get('/reports/pulse', async (c) => c.json({
    published: await latestPulse(db),
    preview: await computePulse(db, { ...cfg, registryPublicMin: 0 }),
    threshold: cfg.registryPublicMin,
  }));
  app.post('/reports/pulse', async (c) => {
    const p = await publishPulse(db, cfg, c.get('staff').name);
    await audit(deps, c.get('staff'), 'updated the Registry pulse', null, { live: p.live });
    return c.json(p);
  });

  // ------------------------------------------------------------ Excel
  app.get('/reports.xlsx', async (c) => {
    const q = c.req.query();
    const { w, params } = filters({ ...q, view: q.view ?? 'all' }, c.get('staff').id);
    const raw = (await db.query<any>(`SELECT r.*, r.submitted_on::text AS submitted_on, u.name AS assignee, coalesce(c.verification, 'unverified') AS verification,
        coalesce(c.ai_role, 'unknown') AS ai_role, (current_date - r.submitted_on)::int AS days_since_submitted,
        (SELECT max(occurred_at) FROM report_events e WHERE e.report_id = r.id)::text AS last_change
      FROM reports r LEFT JOIN report_coding c ON c.report_id = r.id LEFT JOIN staff_users u ON u.id = r.assignee_id ${w}
      ORDER BY r.submitted_on DESC, r.ref`, params)).rows;
    const coded = instrument.items.filter((it) => it.type === 'single' || it.type === 'multi');
    const rows = raw.map((r) => {
      const a = answersOf(r);
      const out: Record<string, unknown> = {
        ref: r.ref, status: r.status, priority: r.priority, flags: (r.flags as string[]).map((f) => (FLAGS as Record<string, string>)[f] ?? f).join('; '),
        verification: r.verification, ai_role: r.ai_role, submitted_on: r.submitted_on, days_since_submitted: r.days_since_submitted, last_change: r.last_change,
        assignee: r.assignee, want_help: r.want_help, consent_research: r.consent_research, consent_publish: r.consent_publish, consent_share: r.consent_share,
        consent_quote: r.consent_quote, redacted: !!r.redacted_at, instrument_version: r.instrument_version,
      };
      for (const it of coded) { const v = a[it.id]; out[it.id] = (Array.isArray(v) ? v : v ? [v] : []).map((code) => labelOf(it.id, code)).join('; '); }
      return out;
    });
    const refs = raw.map((r) => r.ref);
    const history = refs.length ? (await db.query<any>(`SELECT r.ref, e.occurred_at::text AS at, e.actor, e.action, e.from_status, e.to_status, e.rationale, e.rationale_enc
      FROM report_events e JOIN reports r ON r.id = e.report_id WHERE r.ref = ANY($1::text[]) ORDER BY r.ref, e.occurred_at, e.id`, [refs])).rows
      .map(({ rationale_enc, ...e }: any) => ({ ...e, rationale: openEventText(e.ref, { rationale: e.rationale, rationale_enc }) })) : [];
    const col = (header: string, key: string, width?: number) => ({ header, key, width });
    const file = await workbook('aipolicy Registry: bias reports', [
      'One row per report: handling (status, priority, flags, verification) and every coded answer from the form. Filters applied: ' + (Object.entries(q).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join(', ') || 'none') + '.',
      'Left out on purpose: the reporter’s own words, organisation and system names, links and messages. They stay encrypted in the system.',
      'Internal working file. Do not share outside the Registry team; research use goes through the Research data export (k-anonymity applied).',
    ], [
      { name: 'Reports', rows, columns: [col('Reference', 'ref', 14), col('Status', 'status'), col('Priority (0–10)', 'priority'), col('Flags', 'flags', 40), col('Verification', 'verification', 14),
        col('AI role (analyst)', 'ai_role', 14), col('Submitted', 'submitted_on', 12), col('Days since submitted', 'days_since_submitted'), col('Last change', 'last_change', 20), col('Assigned to', 'assignee', 18),
        ...coded.map((it) => col(it.label.replace(/\?$/, ''), it.id, it.type === 'multi' ? 34 : 24)),
        col('Wants help', 'want_help'), col('Consent: store', 'consent_research'), col('Consent: publish summary', 'consent_publish'), col('Consent: share coded data', 'consent_share'),
        col('Consent: quote', 'consent_quote'), col('Text redacted', 'redacted'), col('Form version', 'instrument_version')] },
      { name: 'Summary', rows: [...counts(rows, 'status', 'Status'), ...counts(rows, 'verification', 'Verification'), ...counts(rows, 'sector', 'Sector'), ...counts(rows, 'country', 'Country'),
        ...counts(rows, 'severity', 'Severity'), ...counts(rows, 'bias_basis', 'Basis of bias')],
        columns: [col('Breakdown', 'breakdown', 16), col('Value', 'value', 40), col('Reports', 'reports'), col('Share (%)', 'share')] },
      { name: 'Change log', rows: history, columns: [col('Reference', 'ref', 14), col('When', 'at', 22), col('Who', 'actor', 18), col('What', 'action', 18), col('From', 'from_status'), col('To', 'to_status'), col('Reason', 'rationale', 60)] },
    ]);
    await audit(deps, c.get('staff'), 'downloaded bias reports (Excel)', null, { rows: rows.length });
    return c.body(new Uint8Array(file), 200, { 'Content-Type': XLSX, 'Content-Disposition': `attachment; filename="aipolicy-bias-reports-${new Date().toISOString().slice(0, 10)}.xlsx"` });
  });

  // ------------------------------------------------------------ messages
  app.get('/inbox', async (c) => {
    const { rows } = await db.query(`SELECT r.id, r.ref, r.status, r.sector, r.priority, count(m.id)::int AS unread, max(m.sent_at) AS last_at
      FROM report_messages m JOIN reports r ON r.id = m.report_id
      WHERE m.direction = 'inbound' AND m.read_at IS NULL GROUP BY r.id ORDER BY max(m.sent_at) DESC`);
    const recent = (await db.query(`SELECT r.id, r.ref, r.status, r.sector, max(m.sent_at) AS last_at, count(m.id)::int AS messages
      FROM report_messages m JOIN reports r ON r.id = m.report_id GROUP BY r.id ORDER BY max(m.sent_at) DESC LIMIT 30`)).rows;
    return c.json({ items: rows.map((r: any) => ({ ...r, last_at: iso(r.last_at) })), recent: recent.map((r: any) => ({ ...r, last_at: iso(r.last_at) })) });
  });

  // ------------------------------------------------------------ the case file
  async function loadReport(id: string) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    return (await db.query<any>(`SELECT r.*, r.submitted_on::text AS submitted_on, r.expires_on::text AS expires_on FROM reports r WHERE r.id = $1`, [id])).rows[0] ?? null;
  }

  app.get('/reports/:id', async (c) => {
    const r = await loadReport(c.req.param('id'));
    if (!r) return c.json({ error: 'not_found' }, 404);
    const dec = (col: string, field: string) => { const b = toBuffer(r[col]); return b ? decrypt(cfg.reportKeys, b, `${r.ref}|${field}`) : null; };
    const events = (await db.query<any>('SELECT actor, action, from_status, to_status, rationale, rationale_enc, occurred_at FROM report_events WHERE report_id = $1 ORDER BY occurred_at, id', [r.id])).rows
      .map(({ rationale_enc, ...e }: any) => ({ ...e, rationale: openEventText(r.ref, { rationale: e.rationale, rationale_enc }) }));
    const messages = (await db.query<any>('SELECT id, direction, body_enc, sent_at, read_at FROM report_messages WHERE report_id = $1 ORDER BY sent_at, id', [r.id])).rows;
    await db.query(`UPDATE report_messages SET read_at = now() WHERE report_id = $1 AND direction = 'inbound' AND read_at IS NULL`, [r.id]);
    await audit(deps, c.get('staff'), 'opened report', r.ref);
    const assignee = r.assignee_id ? (await db.query<{ id: string; name: string }>('SELECT id, name FROM staff_users WHERE id = $1', [r.assignee_id])).rows[0] ?? null : null;
    const coding = (await db.query<any>(`SELECT c.*, d.ref AS duplicate_ref FROM report_coding c LEFT JOIN reports d ON d.id = c.duplicate_of WHERE c.report_id = $1`, [r.id])).rows[0];
    const related = async (sql: string, v: unknown) => v == null ? [] : (await db.query<any>(`SELECT id, ref, status, submitted_on::text AS submitted_on, sector FROM reports WHERE ${sql} AND id <> $2 ORDER BY submitted_on DESC LIMIT 20`, [v, r.id])).rows;
    return c.json({
      id: r.id, ref: r.ref, status: r.status, submittedOn: r.submitted_on, expiresOn: r.expires_on, redacted: !!r.redacted_at,
      instrumentVersion: r.instrument_version, assignee, priority: r.priority,
      flags: (r.flags as string[]).map((f) => ({ code: f, label: (FLAGS as Record<string, string>)[f] ?? f })),
      sections: answerSections(r),
      text: { story: dec('story_enc', 'story'), notes: dec('notes_enc', 'notes'), org: dec('org_enc', 'org'), system: dec('system_enc', 'system'), link: dec('link_enc', 'link') },
      consents: { research: r.consent_research, publish: r.consent_publish, share: r.consent_share, quote: r.consent_quote, version: r.consent_version },
      wantHelp: r.want_help,
      meta: { channel: r.meta?.channel ?? null, minutes: r.meta?.durationBucketSec != null ? Math.round(r.meta.durationBucketSec / 60) : null },
      coding: {
        verification: coding?.verification ?? 'unverified', aiRole: coding?.ai_role ?? 'unknown', frameworks: coding?.frameworks ?? [], tags: coding?.tags ?? [],
        duplicateOf: coding?.duplicate_ref ?? null, summary: coding?.summary_enc ? decrypt(cfg.reportKeys, toBuffer(coding.summary_enc)!, `${r.ref}|summary`) : '',
        updatedBy: coding?.updated_by ?? null, updatedAt: iso(coding?.updated_at),
      },
      related: { sameOrganisation: await related('org_key = $1', r.org_key), sameText: await related('story_fingerprint = $1', r.story_fingerprint) },
      events: events.map((e) => ({ ...e, occurred_at: iso(e.occurred_at) })),
      messages: messages.map((m) => ({ id: m.id, from: m.direction === 'inbound' ? 'reporter' : 'aipolicy', body: decrypt(cfg.reportKeys, toBuffer(m.body_enc)!, `${r.ref}|message`), sentAt: iso(m.sent_at), readAt: iso(m.read_at) })),
      options: { statuses: STATUSES, needsReason: [...NEEDS_REASON], verification: VERIFICATION, aiRole: AI_ROLE, frameworks: REGISTRY_FRAMEWORKS },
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
    await db.query('INSERT INTO report_events (report_id, actor, action, from_status, to_status, rationale_enc) VALUES ($1,$2,$3,$4,$5,$6)',
      [r.id, s.name, 'status', r.status, body.data.to, sealEventText(r.ref, body.data.reason)]);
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
    await db.query('INSERT INTO report_events (report_id, actor, action, rationale_enc) VALUES ($1,$2,$3,$4)', [r.id, c.get('staff').name, 'note', sealEventText(r.ref, body.data.text)]);
    await audit(deps, c.get('staff'), 'added an internal note', r.ref);
    return c.json({ ok: true });
  });

  /** The analyst's coding: verification, the role AI played, legal frameworks, tags and a de-identified summary. */
  app.put('/reports/:id/coding', async (c) => {
    const body = z.object({
      verification: z.enum(VERIFICATION), aiRole: z.enum(AI_ROLE),
      frameworks: z.array(z.enum(Object.keys(REGISTRY_FRAMEWORKS) as [string, ...string[]])).max(8),
      tags: z.array(z.string().trim().toLowerCase().min(1).max(40)).max(12),
      summary: z.string().trim().max(1500),
    }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const r = await loadReport(c.req.param('id'));
    if (!r) return c.json({ error: 'not_found' }, 404);
    const d = body.data, s = c.get('staff');
    const before = (await db.query<any>('SELECT verification FROM report_coding WHERE report_id = $1', [r.id])).rows[0]?.verification ?? 'unverified';
    // coded_at / coded_by: the first time a reviewer saved a coding (migration 371). Only this route sets them; the
    // duplicate route below does not, so a report counts in the public statistics only after a reviewer coded it.
    await db.query(`INSERT INTO report_coding (report_id, verification, ai_role, frameworks, tags, summary_enc, updated_by, updated_at, coded_at, coded_by)
      VALUES ($1,$2,$3,$4,$5,$6,$7, now(), now(), $7) ON CONFLICT (report_id) DO UPDATE SET verification = EXCLUDED.verification, ai_role = EXCLUDED.ai_role,
        frameworks = EXCLUDED.frameworks, tags = EXCLUDED.tags, summary_enc = EXCLUDED.summary_enc, updated_by = EXCLUDED.updated_by, updated_at = now(),
        coded_at = coalesce(report_coding.coded_at, now()), coded_by = coalesce(report_coding.coded_by, EXCLUDED.coded_by)`,
      [r.id, d.verification, d.aiRole, [...new Set(d.frameworks)], [...new Set(d.tags)], encryptOpt(cfg.reportKeys, d.summary || undefined, `${r.ref}|summary`), s.name]);
    await db.query('INSERT INTO report_events (report_id, actor, action, rationale) VALUES ($1,$2,$3,$4)',
      [r.id, s.name, 'coded', before !== d.verification ? `verification: ${before} → ${d.verification}` : 'coding updated']);
    await audit(deps, s, 'updated the coding of a report', r.ref);
    return c.json({ ok: true });
  });

  /** Marks a report as a duplicate of another (by reference) and closes it as merged. */
  app.post('/reports/:id/duplicate', async (c) => {
    const body = z.object({ of: z.string().trim().toUpperCase().max(40) }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const r = await loadReport(c.req.param('id'));
    if (!r) return c.json({ error: 'not_found' }, 404);
    const m = /^AIP-?([0-9A-Z]{6})/.exec(body.data.of.replace(/\s/g, ''));   // the reference (AIP-XXXXXX); anything after it is ignored
    const target = m ? (await db.query<{ id: string; ref: string }>('SELECT id, ref FROM reports WHERE ref = $1', [`AIP-${m[1]}`])).rows[0] : undefined;
    if (!target || target.id === r.id) return c.json({ error: 'not_found' }, 404);
    const s = c.get('staff');
    await db.query(`INSERT INTO report_coding (report_id, duplicate_of, updated_by) VALUES ($1,$2,$3)
      ON CONFLICT (report_id) DO UPDATE SET duplicate_of = EXCLUDED.duplicate_of, updated_by = EXCLUDED.updated_by, updated_at = now()`, [r.id, target.id, s.name]);
    await db.query('UPDATE reports SET status = $2 WHERE id = $1', [r.id, 'merged']);
    await db.query('INSERT INTO report_events (report_id, actor, action, from_status, to_status, rationale) VALUES ($1,$2,$3,$4,$5,$6)',
      [r.id, s.name, 'status', r.status, 'merged', `duplicate of ${target.ref}`]);
    await audit(deps, s, 'marked a report as a duplicate', r.ref, { of: target.ref });
    return c.json({ ok: true, of: target.ref });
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

  return app;
}
