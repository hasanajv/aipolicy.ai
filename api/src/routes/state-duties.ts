// Public API of "Duties on the state" (S3; docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md §3.7), mounted at
// /v1/state-duties. Package P9. Read-only; open without an account (CC BY data; owner decision of 1 Dec 2026).
//
// THE SWITCH: sd_settings.public_api, default false until the first release is approved (content rule 1: what cannot
// operate is not shown). Off → every route answers 404 { error: 'not_published' }.
//
//   GET /meta                               laws covered, duties per type, delivery counts per status (units), "as of" range, codebook version, limits
//   GET /codebook                           inclusion rule, duty types, deadline kinds, statuses with definitions
//   GET /laws/{id}                          the law's duties with deadline, quotation, and per unit the delivery status
//   GET /duties/{id}, /duties/{id}/history  one duty; its versions and every delivery version (the time series)
//   GET /deadlines?from=&to=&status=&jurisdiction=&type=&law=   one row per duty × unit × period (view aip_public_deadlines)
//   GET /deadlines.ics                      iCal of due dates (day-precision dates only)
//   GET /duties.csv, /delivery.csv, /delivery-history.csv, /searches.csv   open downloads, formula-safe, notice in line 1
//
// RULES: published rows only; approver names are never returned (decision D5: basis and date only); the status SENTENCE
// is built in one place on the site (components/state-duties/StatusLine.jsx) from these fields — the API sends codes,
// dates and the sources' own words, never a judging word (test/state-duties-wording.test.ts).
import { Hono } from 'hono';
import type { Deps, Env } from '../app.js';
import type { Db } from '../db.js';
import { hit } from '../ratelimit.js';
import { DEADLINE_ANCHORS, DEADLINE_KINDS, DELIVERY_STATUSES, DUTY_TYPES, EVIDENCE_KINDS, INCLUSION_RULE, STATE_DUTIES_CODEBOOK_VERSION, deadlinePassed } from '../modules/datasets/state-duties/codebook.js';
import { NOTICE, deadlineGroups, lawDuties } from '../modules/datasets/state-duties/store.js';
import { deliveryHistory } from '../modules/datasets/state-duties/delivery.js';

// ------------------------------------------------------------------ public JSON (P9 → the site components of P10)
// Every response also carries { wording: 'draft', notice } (and /meta the limits, design §3.10). Published rows only.
/** One unit's delivery line (GET /laws/{id}, GET /duties/{id}). `delivery_id` is null for a unit without a published
 *  record (shown "Not yet checked by aipolicy", never hidden). */
export interface DeliveryOut {
  delivery_id: string | null; unit_code: string; unit_name: string; tracked: boolean; period: string;
  due_on: string | null; due_on_precision: 'year' | 'month' | 'day' | null; deadline_passed: boolean;
  status: 'done' | 'done_after_deadline' | 'partly' | 'as_reported_by_commission' | 'no_official_notice_found' | 'not_yet_due' | 'not_assessed';
  delivered_on: string | null; delivered_on_precision: 'year' | 'month' | 'day' | null; date_not_established: boolean; date_note: string | null;
  evidence: { url: string; title: string | null; publisher: string | null; kind: string; quote: string; language: string | null; translation: string | null; page_dated: string | null; retrieved_at: string } | null;
  part_note: string | null; as_of: string | null; possibly_outdated: boolean;
  places_searched: { place: string; name: string; body: string; url: string; kind: string; required: boolean; searched_on: string; result: 'nothing_found' | 'possible_notice' | 'unreachable' }[];
}
export interface DutyOut {
  id: string; law: string; text_version: string; duty_type: string; addressee_as_written: string; addressee_kind: 'single_body' | 'each_of_group'; addressee_group: string | null;
  what: string; articles: string; quote: string; quote_language: string | null; quote_translation: string | null; translation_status: string | null; source_url: string; note: string | null;
  deadline: { kind: 'absolute' | 'relative' | 'recurring' | 'none_stated'; on: string | null; precision: 'year' | 'month' | 'day' | null; computed_by_aipolicy: boolean; rule_text: string | null; recurrence: string | null; quote: string | null; articles: string | null };
  version: number; approval_basis: string | null; published_on: string | null;
  units: DeliveryOut[];
}
/** GET /deadlines → { rows: DeadlineRowOut[] }: one row per duty × unit × period (kind 'duty_on_government' of the view aip_public_deadlines). */
export interface DeadlineRowOut { duty_id: string; law: string; law_name: string; jurisdiction: string; duty_type: string; what: string; articles: string; unit_code: string; unit_name: string; tracked: boolean; period: string;
  due_on: string | null; due_on_precision: 'year' | 'month' | 'day' | null; deadline_passed: boolean; computed_by_aipolicy: boolean; status: DeliveryOut['status']; as_of: string | null; delivery_id: string | null;
  /** what the status sentence needs (the sentence itself is built on the site) */
  delivered_on: string | null; date_not_established: boolean; part_note: string | null; evidence: { url: string; title: string | null; publisher: string | null; page_dated: string | null; retrieved_at: string } | null }
const EVIDENCED = new Set(['done', 'done_after_deadline', 'partly', 'as_reported_by_commission']);

export const STATE_DUTIES_ROUTES = ['/meta', '/codebook', '/laws/:id', '/duties/:id', '/duties/:id/history', '/deadlines', '/deadlines.ics', '/duties.csv', '/delivery.csv', '/delivery-history.csv', '/searches.csv'] as const;

/** The ten limits of the method (design §3.10; docs/STATE-DUTIES-METHOD.md §9). DRAFT. */
export const LIMITS = [
  '"No official notice found as of [date]" means aipolicy did not find one in the places listed, on the date shown. It does not mean the act was not done.',
  'Notices that are not online, or that a program cannot read, are not found until a person or the authority points to them.',
  '"Done" means an official source shows the act, for example a designation or a published rule. It says nothing about whether the body works well, is funded, or is independent.',
  '"Partly" and computed deadlines involve a reading by aipolicy; the rule and the arithmetic are always shown.',
  'Only duties written in the coded law are listed. Duties set in implementing rules or other laws are not, unless that text is coded too.',
  'For EU countries, "As reported by the European Commission" is the Commission\'s statement, not the country\'s own notice.',
  'Sources in other languages are read in the original. Quotations carry an aipolicy working translation, which is not official.',
  'The first release of each law was checked by a program and an independent AI reading. Every later change is approved by a person. No lawyer of the jurisdiction has reviewed the rows.',
  'Coverage is the laws listed on the page, not every law of a jurisdiction.',
  'Dates are compared at their own precision.',
] as const;

const DEADLINE_KIND_TEXT: Record<string, string> = {
  absolute: 'A date written in the text, shown with the words that set it.',
  relative: 'A period counted from an event ("within twelve months of entry into force"): the rule as written, and the date computed by aipolicy from it.',
  recurring: 'A duty that comes back every period: the first due date and the period; each period has its own delivery record.',
  none_stated: 'No deadline in the text: the duty is listed on its law\'s page, never in the deadline lists.',
};

/** Is the public API of the state duties switched on? (SQL only.) */
export async function stateDutiesPublicOn(db: Pick<Db, 'query'>): Promise<boolean> {
  return (await db.query<{ on: boolean }>(`SELECT public_api AS on FROM sd_settings WHERE id`)).rows[0]?.on === true;
}

/** CSV cell: quoted, and a leading = + - @ (or a tab or return) neutralised so a spreadsheet never runs it as a formula. */
export const csvCell = (v: unknown) => { const s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
const csvFile = (head: string[], rows: unknown[][]) => '\ufeff' + [`"${NOTICE.replace(/"/g, '""')} Licence: CC BY 4.0 (aipolicy); quotations keep the terms of their sources."`, head.map(csvCell).join(','), ...rows.map((r) => r.map(csvCell).join(','))].join('\r\n') + '\r\n';
/** iCal text: escapes and folding (RFC 5545 §3.1, §3.3.11). */
const icsText = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const icsFold = (line: string) => { const out: string[] = []; let l = line; while (Buffer.byteLength(l) > 74) { let n = 74; while (Buffer.byteLength(l.slice(0, n)) > 74) n--; out.push(l.slice(0, n)); l = ' ' + l.slice(n); } out.push(l); return out.join('\r\n'); };

const DATE = /^[0-9]{4}(-[0-9]{2}(-[0-9]{2})?)?$/;
const today = () => new Date().toISOString().slice(0, 10);
const PAGE = (law: string) => `/ai-law-provisions/state-duties/law/?law=${encodeURIComponent(law)}`;

export function stateDutiesRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono<Env>();
  app.use('*', async (c, next) => {
    if (!(await hit(db, deps.cfg.hashSecret, 'state-duties', c.get('clientKey'), 240, 10))) return c.json({ error: 'rate_limited' }, 429);
    if (!(await stateDutiesPublicOn(db))) return c.json({ error: 'not_published' }, 404);
    await next();
    if (c.res.status === 200) c.header('Cache-Control', 'public, max-age=300');
  });
  const head = () => ({ wording: 'draft', notice: NOTICE, codebook_version: STATE_DUTIES_CODEBOOK_VERSION });

  /** The laws with at least one published duty (the law's own names from the matrix). */
  const laws = async () => (await db.query<any>(`SELECT l.id, l.short_name, l.jurisdiction, l.text_version, l.source_url, l.record_id, r.state = 'published' AND r.deleted_at IS NULL AS record_public,
      (SELECT count(*)::int FROM sd_duties d WHERE d.law_id = l.id AND d.state = 'published') AS duties
    FROM sd_law_scope s JOIN lpm_laws l ON l.id = s.law_id LEFT JOIN intel_records r ON r.id = l.record_id
    WHERE EXISTS (SELECT 1 FROM sd_duties d WHERE d.law_id = l.id AND d.state = 'published') ORDER BY l.position NULLS LAST, l.id`)).rows
    .map((l) => ({ id: l.id, short_name: l.short_name, jurisdiction: l.jurisdiction, text_version: l.text_version, source_url: l.source_url, duties: l.duties, page: PAGE(l.id),
      matrix_page: `/ai-law-provisions/?law=${encodeURIComponent(l.id)}`, record_id: l.record_public ? l.record_id : null, record_page: l.record_public ? `/intelligence-hub/record/?id=${encodeURIComponent(l.record_id)}` : null }));

  /** Rows of the deadlines view, published duties only (the view's own rule), with the duty's words. */
  const deadlineRows = async (q: { from?: string; to?: string; status?: string; jurisdiction?: string; type?: string; law?: string }) => {
    const where: string[] = [`v.kind = 'duty_on_government'`], p: unknown[] = [];
    if (q.from) { p.push(q.from); where.push(`aip_partial_date_cmp(v.due_on, $${p.length}) >= 0`); }
    if (q.to) { p.push(q.to); where.push(`aip_partial_date_cmp(v.due_on, $${p.length}) <= 0`); }
    if (q.status) { p.push(q.status.split(',')); where.push(`v.status = ANY($${p.length}::text[])`); }
    if (q.jurisdiction) { p.push(q.jurisdiction); where.push(`(v.jurisdiction = $${p.length} OR v.unit_jurisdiction = $${p.length})`); }
    if (q.type) { p.push(q.type.split(',')); where.push(`v.duty_type = ANY($${p.length}::text[])`); }
    if (q.law) { p.push(q.law); where.push(`v.law_id = $${p.length}`); }
    const t = today();
    return (await db.query<any>(`SELECT v.*, l.short_name, d.what, d.articles, x.delivered_on, x.delivered_on_not_established, x.part_note, x.evidence_url, x.evidence_title, x.evidence_publisher, x.evidence_date, x.evidence_retrieved_at
      FROM aip_public_deadlines v JOIN lpm_laws l ON l.id = v.law_id JOIN sd_duties d ON d.id = v.duty_id LEFT JOIN sd_delivery x ON x.id = v.delivery_id AND x.state = 'published'
      WHERE ${where.join(' AND ')} ORDER BY v.due_on, v.law_id, v.duty_id, (v.unit_code = 'self') DESC, v.unit_name`, p)).rows.map((r): DeadlineRowOut => ({
      duty_id: r.duty_id, law: r.law_id, law_name: r.short_name, jurisdiction: r.jurisdiction, duty_type: r.duty_type, what: r.what, articles: r.articles, unit_code: r.unit_code, unit_name: r.unit_name, tracked: r.tracked,
      period: r.period, due_on: r.due_on, due_on_precision: r.due_on_precision, deadline_passed: deadlinePassed(r.due_on, t), computed_by_aipolicy: r.deadline_computed === true, status: r.status,
      as_of: r.as_of ? String(r.as_of instanceof Date ? r.as_of.toISOString() : r.as_of).slice(0, 10) : null, delivery_id: r.delivery_id != null ? String(r.delivery_id) : null,
      delivered_on: r.delivered_on ?? null, date_not_established: r.delivered_on_not_established === true, part_note: r.status === 'partly' ? r.part_note ?? null : null,
      evidence: r.evidence_url && EVIDENCED.has(r.status) ? { url: r.evidence_url, title: r.evidence_title ?? null, publisher: r.evidence_publisher ?? null, page_dated: r.evidence_date ?? null,
        retrieved_at: r.evidence_retrieved_at instanceof Date ? r.evidence_retrieved_at.toISOString() : r.evidence_retrieved_at } : null }));
  };
  const badQuery = (q: Record<string, string | undefined>) => {
    for (const k of ['from', 'to']) if (q[k] && !DATE.test(q[k]!)) return `${k} is YYYY, YYYY-MM or YYYY-MM-DD`;
    if (q.status && q.status.split(',').some((s) => !DELIVERY_STATUSES.some((x) => x.key === s))) return 'unknown status';
    if (q.type && q.type.split(',').some((s) => !DUTY_TYPES.some((x) => x.key === s))) return 'unknown duty type';
    if (q.law && !/^[a-z0-9][a-z0-9-]{1,60}$/.test(q.law)) return 'law is a matrix key';
    return null;
  };

  app.get('/meta', async (c) => {
    const ls = await laws();
    const rows = await deadlineRows({});
    // every unit of every published duty, with its status (none_stated duties too: they are counted, never listed by date)
    const units = (await db.query<{ status: string; duty_type: string; law_id: string; tracked: boolean }>(`SELECT coalesce(x.status, 'not_assessed') AS status, d.duty_type, d.law_id, u.tracked
        FROM sd_duties d JOIN sd_units u ON u.duty_id = d.id LEFT JOIN sd_delivery x ON x.duty_id = d.id AND x.unit_code = u.unit_code AND x.state = 'published' WHERE d.state = 'published'`)).rows;
    const byStatus = Object.fromEntries(DELIVERY_STATUSES.map((s) => [s.key, 0])) as Record<string, number>;
    for (const u of units) byStatus[u.status] = (byStatus[u.status] ?? 0) + 1;
    const byType = Object.fromEntries(DUTY_TYPES.map((t) => [t.key, 0])) as Record<string, number>;
    const kinds = (await db.query<{ duty_type: string; deadline_kind: string; n: number }>(`SELECT duty_type, deadline_kind, count(*)::int AS n FROM sd_duties WHERE state = 'published' GROUP BY 1, 2`)).rows;
    for (const k of kinds) byType[k.duty_type] = (byType[k.duty_type] ?? 0) + k.n;
    const byDeadlineKind = kinds.reduce((a: Record<string, number>, k) => ((a[k.deadline_kind] = (a[k.deadline_kind] ?? 0) + k.n), a), {});
    const asOf = (await db.query<{ min: string | null; max: string | null }>(`SELECT min(as_of)::text AS min, max(as_of)::text AS max FROM sd_delivery WHERE state = 'published' AND as_of IS NOT NULL`)).rows[0]!;
    const first = (await db.query<{ d: string | null }>(`SELECT min(first_published_at)::date::text AS d FROM sd_duties WHERE state = 'published'`)).rows[0]!.d;
    return c.json({ ...head(), laws: ls, duties: kinds.reduce((a, k) => a + k.n, 0), units: units.length, units_tracked: units.filter((u) => u.tracked).length,
      duties_by_type: byType, duties_by_deadline_kind: byDeadlineKind, units_by_status: byStatus, deadline_groups: deadlineGroups(rows, today()), as_of: { from: asOf.min, to: asOf.max }, first_published_on: first, today: today(),
      counts_note: 'Units, not duties: a duty on each of the 27 EU Member States counts 27 units. Units not yet checked by aipolicy are counted apart and never added to another group. No score, ranking or percentage per government is computed.',
      limits: LIMITS, method_page: '/ai-law-provisions/state-duties/methodology/' });
  });

  app.get('/codebook', (c) => c.json({ ...head(), inclusion_rule: INCLUSION_RULE, duty_types: DUTY_TYPES,
    deadline_kinds: DEADLINE_KINDS.map((k) => ({ key: k, definition: DEADLINE_KIND_TEXT[k] })), deadline_anchors: DEADLINE_ANCHORS,
    statuses: DELIVERY_STATUSES.map((s) => ({ key: s.key, shown_as: s.label, needs: s.needs })), evidence_kinds: EVIDENCE_KINDS,
    evidence_rule: 'Only official sources establish delivery: an official gazette, the body\'s own site, a parliament\'s record, or an EU institution\'s page (for a Member State: "as reported by the European Commission"). News and law-firm notes may be leads for a reviewer, never evidence.' }));

  app.get('/laws/:id', async (c) => {
    const law = (await laws()).find((l) => l.id === c.req.param('id'));
    if (!law) return c.json({ error: 'not_found' }, 404);
    const duties = await lawDuties(db, law.id, { publishedOnly: true, today: today() });
    return c.json({ ...head(), today: today(), law, duties });
  });

  app.get('/duties/:id', async (c) => {
    const d = (await db.query<{ law_id: string }>(`SELECT law_id FROM sd_duties WHERE id = $1 AND state = 'published'`, [c.req.param('id')])).rows[0];
    if (!d) return c.json({ error: 'not_found' }, 404);
    const [duty] = await lawDuties(db, d.law_id, { publishedOnly: true, dutyIds: [c.req.param('id')], today: today() });
    return c.json({ ...head(), today: today(), law: (await laws()).find((l) => l.id === d.law_id) ?? null, duty });
  });

  app.get('/duties/:id/history', async (c) => {
    const id = c.req.param('id');
    if (!(await db.query(`SELECT 1 FROM sd_duties WHERE id = $1 AND state = 'published'`, [id])).rows.length) return c.json({ error: 'not_found' }, 404);
    const versions = (await db.query<any>(`SELECT version_no, change_kind, text_version_id AS text_version, codebook_version, content, change_reason, state, approval_basis, published_at::date::text AS published_on,
        superseded_at::date::text AS superseded_on, review_note AS withdrawal_note
      FROM sd_duty_versions WHERE duty_id = $1 AND state IN ('published','withdrawn') ORDER BY version_no`, [id])).rows.map((v) => (v.state === 'withdrawn' ? v : { ...v, withdrawal_note: undefined }));
    const recs = (await db.query<{ id: string; unit_code: string; unit_name: string; period: string }>(`SELECT x.id::text AS id, x.unit_code, u.unit_name, x.period FROM sd_delivery x JOIN sd_units u ON u.duty_id = x.duty_id AND u.unit_code = x.unit_code
      WHERE x.duty_id = $1 AND x.state = 'published' ORDER BY (x.unit_code = 'self') DESC, u.unit_name, x.period`, [id])).rows;
    const delivery = [];
    for (const r of recs) delivery.push({ delivery_id: r.id, unit_code: r.unit_code, unit_name: r.unit_name, period: r.period, versions: (await deliveryHistory(db, r.id, { publishedOnly: true })).map((v: any) => ({ ...v, run_id: undefined })) });
    const corrections = (await db.query<any>(`SELECT subject_type, subject_id, entry_date::text AS entry_date, summary FROM corr_entries WHERE dataset = 'state-duties' AND state = 'published'
      AND ((subject_type = 'sd_duty' AND subject_id = $1) OR (subject_type = 'sd_delivery' AND subject_id = ANY($2::text[]))) ORDER BY entry_date, id`, [id, recs.map((r) => r.id)])).rows;
    return c.json({ ...head(), duty_id: id, versions, delivery, corrections,
      history_note: 'Every published state is kept. "text_change": the law\'s text changed; "correction": aipolicy corrected its own reading of the same text; "as_of_renewal": the places were searched again on a later date and nothing was found.' });
  });

  app.get('/deadlines', async (c) => {
    const q = c.req.query();
    const bad = badQuery(q);
    if (bad) return c.json({ error: 'invalid', message: bad }, 400);
    const rows = await deadlineRows(q);
    return c.json({ ...head(), today: today(), kind: 'duty_on_government', kind_label: 'Duty on the government', groups: deadlineGroups(rows, today()), rows });
  });

  app.get('/deadlines.ics', async (c) => {
    const q = c.req.query();
    const bad = badQuery(q);
    if (bad) return c.json({ error: 'invalid', message: bad }, 400);
    const rows = (await deadlineRows(q)).filter((r) => r.due_on_precision === 'day');
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
    const site = deps.cfg.publicSiteUrl.replace(/\/$/, '');
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//aipolicy//Duties on the state//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:aipolicy: deadlines for governments',
      `X-WR-CALDESC:${icsText('Due dates the text of a law sets for a government (duty on the government). Information, not legal advice.')}`];
    for (const r of rows) {
      const day = r.due_on!.replace(/-/g, '');
      const next = new Date(Date.parse(r.due_on!) + 86_400_000).toISOString().slice(0, 10).replace(/-/g, '');
      lines.push('BEGIN:VEVENT', `UID:${r.duty_id}.${r.unit_code}.${r.period}@aipolicy.ai`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${day}`, `DTEND;VALUE=DATE:${next}`,
        `SUMMARY:${icsText(`Duty on the government: ${r.what} (${r.unit_name})`)}`,
        `DESCRIPTION:${icsText(`${r.law_name}, ${r.articles}. ${r.computed_by_aipolicy ? 'Date computed by aipolicy from the rule in the text. ' : ''}Status and sources: ${site}${PAGE(r.law)}`)}`,
        `URL:${site}${PAGE(r.law)}`, 'CATEGORIES:Duty on the government', 'TRANSP:TRANSPARENT', 'END:VEVENT');
    }
    lines.push('END:VCALENDAR');
    return c.body(lines.map(icsFold).join('\r\n') + '\r\n', 200, { 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': 'attachment; filename="aipolicy-deadlines-for-governments.ics"' });
  });

  const file = (c: any, name: string, body: string) => c.body(body, 200, { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="aipolicy-state-duties-${name}.csv"` });
  app.get('/duties.csv', async (c) => {
    const rows = (await db.query<any>(`SELECT d.*, l.short_name, l.jurisdiction FROM sd_duties d JOIN lpm_laws l ON l.id = d.law_id WHERE d.state = 'published' ORDER BY d.law_id, d.id`)).rows;
    return file(c, 'duties', csvFile(['duty_id', 'law', 'law_name', 'jurisdiction', 'text_version', 'codebook_version', 'duty_type', 'addressee_as_written', 'addressee_kind', 'addressee_group', 'what', 'articles', 'quote', 'quote_language',
      'working_translation_not_official', 'source_url', 'deadline_kind', 'deadline_on', 'deadline_precision', 'deadline_computed_by_aipolicy', 'deadline_rule_text', 'deadline_anchor', 'deadline_offset', 'deadline_articles', 'deadline_quote',
      'recurrence', 'note', 'coded_on', 'version', 'approval_basis', 'first_published_on'],
      rows.map((d) => [d.id, d.law_id, d.short_name, d.jurisdiction, d.text_version_id, d.codebook_version, d.duty_type, d.addressee_as_written, d.addressee_kind, d.addressee_group, d.what, d.articles, d.quote, d.quote_language, d.quote_translation,
        d.source_url, d.deadline_kind, d.deadline_on, d.deadline_on_precision, d.deadline_computed ? 'yes' : 'no', d.deadline_rule_text, d.deadline_anchor, d.deadline_offset, d.deadline_articles, d.deadline_quote, d.recurrence, d.note,
        String(d.coded_on instanceof Date ? d.coded_on.toISOString() : d.coded_on).slice(0, 10), d.version, d.approval_basis, d.first_published_at ? new Date(d.first_published_at).toISOString().slice(0, 10) : ''])));
  });
  const DELIVERY_COLS = ['status', 'due_on', 'due_on_precision', 'delivered_on', 'delivered_on_precision', 'delivered_on_not_established', 'delivered_on_note', 'evidence_url', 'evidence_title', 'evidence_publisher', 'evidence_kind', 'evidence_quote',
    'evidence_language', 'evidence_translation', 'evidence_date', 'evidence_retrieved_at', 'part_note', 'as_of'];
  const val = (v: unknown) => (v instanceof Date ? v.toISOString() : typeof v === 'boolean' ? (v ? 'yes' : 'no') : v);
  app.get('/delivery.csv', async (c) => {
    // every unit of every published duty: a unit without a published record is a row "not_assessed" (shown, never hidden)
    const rows = (await db.query<any>(`SELECT d.law_id, d.id AS duty_id, u.unit_code, u.unit_name, u.tracked, coalesce(x.period, 'once') AS period, x.id::text AS delivery_id, coalesce(x.status, 'not_assessed') AS status,
        coalesce(x.due_on, CASE WHEN d.deadline_kind <> 'none_stated' THEN d.deadline_on END) AS due_on, x.due_on_precision, x.delivered_on, x.delivered_on_precision, x.delivered_on_not_established, x.delivered_on_note, x.evidence_url, x.evidence_title,
        x.evidence_publisher, x.evidence_kind, x.evidence_quote, x.evidence_language, x.evidence_translation, x.evidence_date, x.evidence_retrieved_at, x.part_note, x.as_of::text AS as_of, x.version, x.approval_basis
      FROM sd_duties d JOIN sd_units u ON u.duty_id = d.id LEFT JOIN sd_delivery x ON x.duty_id = d.id AND x.unit_code = u.unit_code AND x.state = 'published'
      WHERE d.state = 'published' ORDER BY d.law_id, d.id, (u.unit_code = 'self') DESC, u.unit_name, x.period`)).rows;
    return file(c, 'delivery', csvFile(['law', 'duty_id', 'unit_code', 'unit_name', 'tracked', 'period', 'delivery_id', ...DELIVERY_COLS, 'version', 'approval_basis'],
      rows.map((r) => [r.law_id, r.duty_id, r.unit_code, r.unit_name, val(r.tracked), r.period, r.delivery_id, ...DELIVERY_COLS.map((k) => val(r[k])), r.version, r.approval_basis])));
  });
  app.get('/delivery-history.csv', async (c) => {
    const rows = (await db.query<any>(`SELECT d.law_id, x.duty_id, x.unit_code, x.period, v.delivery_id::text AS delivery_id, v.version_no, v.change_kind, v.change_reason, v.state, v.approval_basis, v.published_at, v.superseded_at,
        ${DELIVERY_COLS.map((k) => (k === 'as_of' ? 'v.as_of::text AS as_of' : `v.${k}`)).join(', ')}
      FROM sd_delivery_versions v JOIN sd_delivery x ON x.id = v.delivery_id JOIN sd_duties d ON d.id = x.duty_id
      WHERE v.state IN ('published','withdrawn') AND x.state = 'published' AND d.state = 'published' ORDER BY d.law_id, x.duty_id, x.unit_code, x.period, v.version_no`)).rows;
    return file(c, 'delivery-history', csvFile(['law', 'duty_id', 'unit_code', 'period', 'delivery_id', 'version_no', 'change_kind', 'change_reason', 'state', 'approval_basis', 'published_at', 'superseded_at', ...DELIVERY_COLS],
      rows.map((r) => [r.law_id, r.duty_id, r.unit_code, r.period, r.delivery_id, r.version_no, r.change_kind, r.change_reason, r.state, r.approval_basis, val(r.published_at), val(r.superseded_at), ...DELIVERY_COLS.map((k) => val(r[k]))])));
  });
  app.get('/searches.csv', async (c) => {
    const rows = (await db.query<any>(`SELECT d.law_id, x.duty_id, x.unit_code, x.period, s.delivery_id::text AS delivery_id, s.place_id, p.body, p.name, p.url, p.kind, p.required, s.searched_on::text AS searched_on, s.terms, s.result, s.http_status, s.page_sha256
      FROM sd_searches s JOIN sd_delivery x ON x.id = s.delivery_id JOIN sd_duties d ON d.id = x.duty_id JOIN sd_search_places p ON p.id = s.place_id
      WHERE x.state = 'published' AND d.state = 'published' ORDER BY d.law_id, x.duty_id, x.unit_code, s.searched_on, s.place_id, s.id`)).rows;
    return file(c, 'searches', csvFile(['law', 'duty_id', 'unit_code', 'period', 'delivery_id', 'place_id', 'body', 'place_name', 'place_url', 'place_kind', 'required', 'searched_on', 'terms', 'result', 'http_status', 'page_sha256'],
      rows.map((r) => [r.law_id, r.duty_id, r.unit_code, r.period, r.delivery_id, r.place_id, r.body, r.name, r.url, r.kind, val(r.required), r.searched_on, (r.terms ?? []).join('; '), r.result, r.http_status, r.page_sha256])));
  });
  return app;
}
