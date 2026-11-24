// The Excel export of the AI Incident Map: an export OF the database, built from the cases that are published at the
// moment it is asked for (so it can never contain a case that is in review or was unpublished). Sheets: Read me,
// Cases, Sources (one row per source), Timeline, Codebook. Every text cell passes cell(): control characters removed,
// very long text cut, and a leading = + - @ neutralised so no cell can be read as a formula.
import ExcelJS from 'exceljs';
import type { Db } from '../db.js';
import { cell } from '../algorithms/workbook.js';
import { CODEBOOK, EXPORT_COLUMNS, FIELD_LABELS, METHODOLOGY, SECTORS, SYSTEM_TYPES, AI_INVOLVED, DEPLOYER_TYPES, HARM_TYPES, PROTECTED_GROUNDS, LEGAL_STATUSES, EVIDENCE_GRADES, SOURCE_TYPES, STATUS_GROUPS, countryName, labelOf, sanctionCounts,
  type EnumMap } from './constants.js';
import { PUBLISHED, dataAsOf } from './store.js';
import { datasetTerms } from '../modules/publishing/datasets.js';
import { BRIEF_EXPORT_COLUMNS, briefExportValues, briefFieldsPublic } from './brief-fields.js';
import { INCIDENT_FIELDS } from './public-fields.js';
import { computeVisibility } from '../modules/publishing/field-visibility.js';

const INK = 'FF161A22', RED = 'FFB23B2E';
const day = (v: unknown) => (v ? new Date(v as string).toISOString().slice(0, 10) : null);
const many = (m: EnumMap, v: string[] | null) => (v ?? []).map((x) => labelOf(m, x)).join('; ');
export const workbookName = (d = new Date()) => `aipolicy-ai-incident-map-${d.toISOString().slice(0, 10)}.xlsx`;

/** One published case as exported (CSV and the Cases sheet): labels instead of codes, lists joined with "; ". Internal fields are not part of it. */
function exportRow(r: any): Record<string, unknown> {
  return {
    id: r.id, title: r.title, case_name: r.case_name, country: r.country, country_name: countryName(r.country), other_countries: (r.other_countries ?? []).join('; '), place: r.place,
    lat: r.lat == null ? null : Number(r.lat), lon: r.lon == null ? null : Number(r.lon), date_start: r.date_start, date_key: r.date_key, sector: labelOf(SECTORS, r.sector), system_name: r.system_name,
    system_type: labelOf(SYSTEM_TYPES, r.system_type), ai_involved: labelOf(AI_INVOLVED, r.ai_involved), deployer: r.deployer, deployer_type: labelOf(DEPLOYER_TYPES, r.deployer_type), developer: r.developer,
    harm_types: many(HARM_TYPES, r.harm_types), affected_groups: (r.affected_groups ?? []).join('; '), protected_grounds: many(PROTECTED_GROUNDS, r.protected_grounds), people_affected: r.people_affected,
    legal_status: labelOf(LEGAL_STATUSES, r.legal_status), status_group: STATUS_GROUPS.find((g) => g.code === r.status_group)?.label ?? null, status_as_of: r.status_as_of, outcome: r.outcome,
    // Not upheld: an annulled or rejected amount is not a sanction; it is told in the outcome text only.
    sanction_amount: r.sanction_amount == null || !sanctionCounts(r.status_group) ? null : Number(r.sanction_amount), sanction_currency: sanctionCounts(r.status_group) ? r.sanction_currency : null, subject_position: r.subject_position, evidence_grade: r.evidence_grade, summary: r.summary,
    what_the_system_did: r.what_the_system_did, status_source_url: r.status_source_url, sources_count: r.sources_count ?? null, first_source_url: r.first_source_url ?? null, published_at: day(r.first_published_at),
    updated_at: day(r.public_updated_at ?? r.published_at),
  };
}
/** The published cases as export rows. `where` must contain the published condition: it is checked, not assumed. */
export async function exportRows(db: Db, where = PUBLISHED, params: unknown[] = []): Promise<Record<string, unknown>[]> {
  if (!where.includes(PUBLISHED)) throw new Error('exportRows: the published condition is missing');
  const rows = (await db.query<any>(`SELECT c.*, (SELECT count(*)::int FROM im_sources s WHERE s.case_id = c.id) AS sources_count, (SELECT s.url FROM im_sources s WHERE s.case_id = c.id ORDER BY s.position LIMIT 1) AS first_source_url
    FROM im_cases c WHERE ${where} ORDER BY c.country, c.date_key, c.id`, params)).rows;
  const out = rows.map(exportRow);
  // M2.2: the brief fields, appended at the end, only while the publication switch is on (exportColumns below).
  const extra = await briefExportValues(db, rows.map((r) => r.id));
  if (extra) for (const o of out) Object.assign(o, extra.get(o.id as string) ?? {});
  return out;
}
/** The export columns: the existing ones in their order, then the M2.2 brief fields when their switch is on. */
/** Columns of fields filled for too few published cases are left out (the completeness rule, incidents/public-fields.ts). */
export async function exportColumns(db: Db): Promise<string[]> {
  const v = await computeVisibility(db, INCIDENT_FIELDS);
  return ((await briefFieldsPublic(db)) ? [...EXPORT_COLUMNS, ...BRIEF_EXPORT_COLUMNS] : [...EXPORT_COLUMNS]).filter((c) => v.shows(c));
}
const COLUMN_LABEL = (f: string) => FIELD_LABELS[f] ?? ({ sources_count: 'Number of sources', first_source_url: 'First source' } as Record<string, string>)[f] ?? f;

export async function buildWorkbook(db: Db, now = new Date()): Promise<{ data: Buffer; cases: number; sources: number }> {
  const rows = await exportRows(db);
  const sources = (await db.query<any>(`SELECT c.id, c.title, s.position, s.url, s.title AS source_title, s.publisher, s.type, s.date, s.language, s.supports, s.quote, s.retrieved_at, s.last_checked, s.ok, (s.url = c.status_source_url) AS status_source
    FROM im_sources s JOIN im_cases c ON c.id = s.case_id WHERE ${PUBLISHED} ORDER BY c.country, c.date_key, c.id, s.position`)).rows;
  const timeline = (await db.query<any>(`SELECT c.id, c.title, t.date, t.event, src.url FROM im_timeline t JOIN im_cases c ON c.id = t.case_id LEFT JOIN im_sources src ON src.case_id = c.id AND src.position = t.source_index
    WHERE ${PUBLISHED} ORDER BY c.country, c.date_key, c.id, t.position`)).rows;
  const asOf = await dataAsOf(db);
  // Built on request, so the day of access is the day the file is written.
  const terms = await datasetTerms(db, 'incident-map', { facts: { version: null, data_as_of: asOf }, now });

  const wb = new ExcelJS.Workbook();
  wb.creator = 'aipolicy Bias Registry: AI Incident Map';
  wb.created = now;
  const sheet = (title: string, headers: string[], data: unknown[][], widths: number[], filter = true) => {
    const ws = wb.addWorksheet(title, { views: [{ state: 'frozen', ySplit: 1 }] });
    ws.columns = headers.map((h, i) => ({ header: h, width: widths[i] ?? Math.max(12, Math.min(60, h.length + 4)) }));
    const h = ws.getRow(1);
    h.font = { bold: true, color: { argb: 'FFFFFFFF' }, name: 'Calibri', size: 10 };
    h.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: INK } };
    h.alignment = { vertical: 'middle', wrapText: true };
    h.height = 32;
    for (const r of data) ws.addRow(r.map(cell)).alignment = { vertical: 'top', wrapText: false };
    if (filter && data.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: headers.length } };
    return ws;
  };

  // ---------- Read me
  const rm = wb.addWorksheet('Read me');
  rm.getColumn(1).width = 130;
  const line = (text: string, o: { bold?: boolean; size?: number; color?: string } = {}) => { const r = rm.addRow([cell(text)]); r.font = { name: 'Calibri', size: o.size ?? 11, bold: o.bold, color: { argb: o.color ?? INK } }; r.alignment = { wrapText: true, vertical: 'top' }; };
  line('aipolicy AI Incident Map', { bold: true, size: 16 });
  line(`${rows.length} published cases · data as of ${asOf ? asOf.slice(0, 10) : 'not yet published'} · exported ${now.toISOString().slice(0, 10)}`, { color: RED });
  line('');
  line('What this is', { bold: true });
  line(METHODOLOGY.what_it_is);
  line('What it is not', { bold: true });
  for (const t of METHODOLOGY.what_it_is_not) line(`• ${t}`);
  line('How to read a case', { bold: true });
  line('Each case shows its legal status and the date at which the sources establish it, its evidence grade, and its sources. Pending and settled matters are allegations. A settlement is not a finding of wrongdoing. For a matter that is alleged, pending or reported, the organisation\'s position is given. Cases in the group "Not upheld" are shown so the record is complete: they are not findings of harm, and an annulled fine is described in the outcome, not given as a sanction amount.');
  line('Legal statuses', { bold: true });
  for (const g of STATUS_GROUPS) { line(`${g.label}: ${g.definition}`); for (const s of g.statuses) line(`   ${LEGAL_STATUSES[s]!.label}: ${LEGAL_STATUSES[s]!.definition}`); }
  line('Evidence grades', { bold: true });
  for (const v of Object.values(EVIDENCE_GRADES)) line(`${v.label}. ${v.definition}`);
  line('Corrections and right of reply', { bold: true });
  line(METHODOLOGY.corrections.text);
  line(METHODOLOGY.right_of_reply.text);
  if (terms.licence) {
    line('Licence', { bold: true });
    line(`${terms.licence.scope ?? terms.licence.name} ${terms.licence.name} (${terms.licence.id}): ${terms.licence.url}`);
  }
  if (terms.citation) {
    line('How to cite', { bold: true });
    line(terms.citation.text);
  }
  line('Sheets', { bold: true });
  line('Cases: one row per case. Sources: one row per source of a case. Timeline: the key steps of each case. Codebook: what each column means.');

  const cols = await exportColumns(db);
  sheet('Cases', cols.map(COLUMN_LABEL), rows.map((r) => cols.map((f) => r[f])),
    cols.map((f) => (['summary', 'what_the_system_did', 'outcome', 'subject_position'].includes(f) ? 60 : ['title', 'deployer', 'harm_types', 'status_source_url', 'first_source_url'].includes(f) ? 40 : f === 'id' ? 12 : 18)));
  sheet('Sources', ['Case ID', 'Case', 'Source no.', 'Establishes the legal status', 'Type', 'Publisher', 'Title', 'Date', 'Language', 'What it establishes', 'Quote', 'URL', 'Retrieved (UTC)', 'Link last checked (UTC)', 'Link opened at last check'],
    sources.map((s) => [s.id, s.title, s.position + 1, s.status_source ? 'yes' : null, labelOf(SOURCE_TYPES, s.type), s.publisher, s.source_title, s.date, s.language, s.supports, s.quote, s.url, s.retrieved_at, s.last_checked,
      s.ok == null ? null : s.ok ? 'yes' : 'no']), [12, 40, 8, 12, 18, 28, 44, 12, 8, 50, 40, 50, 20, 20, 12]);
  sheet('Timeline', ['Case ID', 'Case', 'Date', 'Event', 'Source'], timeline.map((t) => [t.id, t.title, t.date, t.event, t.url]), [12, 40, 12, 80, 50]);
  sheet('Codebook', ['Column', 'Meaning'], CODEBOOK, [44, 130], false);
  return { data: Buffer.from(await wb.xlsx.writeBuffer()), cases: rows.length, sources: sources.length };
}
