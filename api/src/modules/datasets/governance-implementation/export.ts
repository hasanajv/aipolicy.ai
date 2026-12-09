// Bulk downloads of the AI Governance Implementation Observatory (migration 146; docs/GOVERNANCE-IMPLEMENTATION.md §7):
// served by routes/governance.ts behind the shared download middleware (account/downloads.ts: readerDownload, free with a reader account since 8 Dec 2026,
// reader_downloads). Two tables, each as CSV, Excel and JSON:
//
//   codebook      every indicator of the public codebook (withdrawn entries excluded, as in GET /indicators), with its
//                 status — a draft is marked "Draft — awaiting a researcher's approval" — and every codebook field.
//                 One licence column: the codebook is aipolicy's own work.
//   observations  ONLY the public observations (gov_public_observations: confirmed by a person, indicator approved, coded
//                 under its approved version), one row per indicator, jurisdiction and period, ordered by jurisdiction
//                 NAME, indicator and period — never by value. Two licence columns: aipolicy's coding (CC BY 4.0) and the
//                 licence of the source content (from the source registry by the source's address, "the source's own
//                 terms" where it records none). The evidence quotation is exported only as a short quotation
//                 (EXPORT_QUOTE characters) next to its source address, as the Accountability observatory does.
//
// NEVER: a score, an index, a rank, a total or count across indicators or jurisdictions, a weighting, an order by value
// (test/governance-implementation.test.ts walks every key and every row of the three formats).
import ExcelJS from 'exceljs';
import type { Db } from '../../../db.js';
import { csvOf, safeCell, shortQuote, SOURCE_LICENCE_SQL } from '../../observatory/public.js';
import { LAYERS, VALUE_STATUSES } from './codebook.js';
import { RULES } from './derive.js';
import { STATUS_LABEL, indicatorRows, publicObservation } from './public.js';
import { computeVisibility, dropHiddenColumns } from '../../publishing/field-visibility.js';
import { GOVERNANCE_OBSERVATION_FIELDS } from './public-fields.js';

/** Longest third-party quotation an export carries (the evidence quote of an observation). */
export const EXPORT_QUOTE = 300;
const SITE = 'https://aipolicy.ai';
const day = (v: unknown) => (v ? new Date(v as string).toISOString().slice(0, 10) : null);

export interface GovTable { head: string[]; labels: string[]; data: unknown[][] }

export async function codebookTable(db: Db, ownLicence: string | null): Promise<GovTable> {
  const rows = await indicatorRows(db);
  const cols: [string, string, (i: any) => unknown][] = [
    ['id', 'Identifier', (i) => i.id],
    ['name', 'Indicator', (i) => i.name],
    ['status', 'Status', (i) => i.status],
    ['status_label', 'Status (label)', (i) => STATUS_LABEL[i.status] ?? i.status],
    ['version', 'Version', (i) => i.version],
    ['approved_version', 'Approved version', (i) => (i.status === 'approved' ? i.approved_version : null)],
    ['approved_on', 'Approved on', (i) => (i.status === 'approved' ? day(i.approved_at) : null)],
    ['methodology_ref', 'Methodology reference', (i) => (i.status === 'approved' ? i.methodology_ref : null)],
    ['dimension', 'Dimension', (i) => i.dimension_label ?? i.dimension],
    ['layer', 'Layer', (i) => LAYERS[i.layer as keyof typeof LAYERS]?.label ?? i.layer],
    ['concept', 'Concept', (i) => i.concept],
    ['operational_definition', 'Operational definition', (i) => i.operational_definition],
    ['unit', 'Unit', (i) => i.unit],
    ['value_type', 'Value type', (i) => i.value_type],
    ['allowed_values', 'Values', (i) => ((i.allowed_values ?? []) as any[]).map((a) => `${a.code}: ${a.label} — ${a.definition}`).join('; ') || null],
    ['source', 'Source', (i) => i.source_description],
    ['coding_rules', 'Coding rules', (i) => i.coding_rules],
    ['evidence_requirements', 'Evidence requirements', (i) => i.evidence_requirements],
    ['missing_data_treatment', 'Missing data', (i) => i.missing_data_treatment],
    ['update_frequency', 'Update frequency', (i) => i.update_frequency],
    ['limitations', 'Limitations', (i) => i.limitations],
    ['derived_from_platform_data', 'Proposed from the platform\'s published data by the rule', (i) => (i.derivation ? (RULES[i.derivation]?.label ?? null) : null)],
    ['licence', 'Licence of aipolicy\'s work', () => ownLicence],
    ['url', 'Indicator page', (i) => `${SITE}/governance-implementation/indicator/?id=${i.id}`],
  ];
  return { head: cols.map((c) => c[0]), labels: cols.map((c) => c[1]), data: rows.map((i) => cols.map((c) => c[2](i) ?? null)) };
}

/** `use` 'data' (a download): the completeness rule leaves out columns no published observation has, or too few
 *  (./public-fields.ts); 'structure' (the data dictionary) lists every column while nothing is published. */
export async function observationsTable(db: Db, ownLicence: string | null, use: 'data' | 'structure' = 'data'): Promise<GovTable> {
  const ind = Object.fromEntries((await indicatorRows(db, { status: 'approved' })).map((i) => [i.id, i]));
  // The source content's licence from the source registry, matched by the address's host (as recorded there).
  const host = (col: string) => `lower(substring(${col} from '^[a-z]+://(?:www\\.)?([^/:?#]+)'))`;
  const rows = (await db.query<any>(`SELECT o.*, c.name AS jurisdiction_name,
      (SELECT string_agg(DISTINCT ${SOURCE_LICENCE_SQL}, '; ') FROM src_sources src WHERE src.website IS NOT NULL AND ${host('src.website')} = ${host('o.source_url')}) AS source_licence
    FROM gov_public_observations o JOIN countries c ON c.code = o.jurisdiction
    ORDER BY c.name COLLATE "C", o.jurisdiction, o.indicator_id, o.period DESC, o.id`)).rows;
  const head = ['indicator_id', 'indicator', 'indicator_version', 'jurisdiction', 'jurisdiction_name', 'period', 'as_of', 'value_status', 'value_status_label', 'value',
    'value_code', 'value_number', 'value_currency', 'value_date', 'value_text', 'source_url', 'source_title', 'source_publisher', 'evidence_quote', 'evidence_records',
    'coding_note', 'search_note', 'searched_on', 'origin', 'confirmed_on', 'licence', 'source_licence', 'url'];
  const labels = ['Indicator', 'Indicator name', 'Indicator version', 'Jurisdiction (code)', 'Jurisdiction', 'Period', 'As of', 'Value status', 'Value status (label)', 'Value',
    'Value (code)', 'Value (number)', 'Currency', 'Value (date)', 'Value (text)', 'Source', 'Source title', 'Source publisher', 'Evidence (short quotation)', 'Evidence records on aipolicy',
    'Coding note', 'What was searched', 'Searched on', 'Origin', 'Confirmed on', 'Licence of aipolicy\'s work', 'Licence of the source content', 'Indicator page'];
  const data = rows.filter((o) => ind[o.indicator_id]).map((o) => {
    const p = publicObservation(o, ind[o.indicator_id]);
    const refs = p.evidence_records.map((r) => [r.title, r.page ? `${SITE}${r.page}` : r.official_url].filter(Boolean).join(' — ')).join('; ') || null;
    return [p.indicator_id, ind[o.indicator_id].name, p.indicator_version, p.jurisdiction, p.jurisdiction_name, p.period, p.as_of ? String(p.as_of).slice(0, 10) : null,
      p.value_status, VALUE_STATUSES[p.value_status as keyof typeof VALUE_STATUSES]?.label ?? p.value_status, p.value_status === 'value' ? p.value_label : null,
      p.value_code, p.value_number, p.value_currency, p.value_date ? String(p.value_date).slice(0, 10) : null, p.value_text,
      p.source?.url ?? null, p.source?.title ?? null, p.source?.publisher ?? null, shortQuote(p.evidence_quote, EXPORT_QUOTE), refs,
      p.coding_note, p.search_note, p.searched_on ? String(p.searched_on).slice(0, 10) : null,
      p.origin === 'derived_from_platform_data' ? `Proposed from the platform's published data (${p.derivation ?? 'rule'}) and confirmed by a person` : 'Coded by a person',
      p.confirmed_on, ownLicence, p.source ? (o.source_licence ?? 'the source\'s own terms') : null, `${SITE}/governance-implementation/indicator/?id=${p.indicator_id}`];
  });
  const v = await computeVisibility(db, GOVERNANCE_OBSERVATION_FIELDS);
  if (use === 'structure') { const keep = head.map((h, i) => (v.lists(h) ? i : -1)).filter((i) => i >= 0); return { head: keep.map((i) => head[i]!), labels: keep.map((i) => labels[i]!), data: data.map((r) => keep.map((i) => r[i])) }; }
  return dropHiddenColumns(v, { head, labels, data });
}

export const govCsv = (t: GovTable) => csvOf(t);
export const govJson = (t: GovTable) => t.data.map((r) => Object.fromEntries(t.head.map((h, i) => [h, r[i] ?? null])));

export async function govWorkbook(t: GovTable, sheet: string, about: string[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'aipolicy: AI Governance Implementation Observatory';
  const rm = wb.addWorksheet('Read me');
  rm.getColumn(1).width = 120;
  for (const line of about) rm.addRow([safeCell(line)]).alignment = { wrapText: true, vertical: 'top' };
  const ws = wb.addWorksheet(sheet, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = t.labels.map((h) => ({ header: h, width: Math.max(12, Math.min(60, h.length + 6)) }));
  ws.getRow(1).font = { bold: true };
  for (const r of t.data) ws.addRow(r.map((v) => (typeof v === 'number' ? v : safeCell(v))));
  if (t.data.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: t.labels.length } };
  const st = wb.addWorksheet('Value states');
  st.columns = [{ header: 'Code', width: 22 }, { header: 'Label', width: 24 }, { header: 'Definition', width: 110 }];
  for (const [code, s] of Object.entries(VALUE_STATUSES)) st.addRow([code, s.label, s.definition]);
  for (const [code, l] of Object.entries(LAYERS)) st.addRow([`layer: ${code}`, l.label, l.definition]);
  return Buffer.from(await wb.xlsx.writeBuffer());
}
