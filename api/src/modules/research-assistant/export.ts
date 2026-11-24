// "Ask aipolicy": the reader's export of a guided query (docs/RESEARCH-ASSISTANT.md §4). Signed-in readers only (the
// route checks the reader session, like every bulk download). The same formats as the databases' downloads: CSV (UTF-8
// with BOM, a text that a spreadsheet would read as a formula is prefixed with '), Excel (a "Read me" sheet with the
// query, licence, citation and limits, then the records), JSON, and R (a zip with the CSV and a base-R load script that
// attaches variable labels). One row per published record; two licences per row (aipolicy's work, the source content).
import ExcelJS from 'exceljs';
import { zipStore } from '../../core/zip.js';

export const EXPORT_FORMATS = ['csv', 'xlsx', 'json', 'r'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export const COLUMNS: [string, string][] = [
  ['dataset', 'Database (identifier)'], ['dataset_name', 'Database'], ['id', 'Record identifier'], ['title', 'Title'], ['country', 'Jurisdiction code'],
  ['country_name', 'Jurisdiction'], ['year', 'Year (as the database defines it)'], ['record_page', 'Record page'], ['source_1', 'Source 1'], ['source_2', 'Source 2'],
  ['source_3', 'Source 3'], ['licence', 'Licence of aipolicy\'s work'], ['source_licence', 'Licence of the source content'], ['published_at', 'Published'],
  ['updated_at', 'Last updated'], ['citation', 'How to cite'],
];

export interface ExportBlock { dataset: string; name: string; records: any[] }
export function rowsOf(blocks: ExportBlock[]): (string | number | null)[][] {
  return blocks.flatMap((b) => b.records.map((r) => [b.dataset, b.name, r.id, r.title, r.country, r.country_name, r.year, r.url, r.sources[0]?.url ?? null, r.sources[1]?.url ?? null,
    r.sources[2]?.url ?? null, r.licence, r.source_licence, r.published_at?.slice(0, 10) ?? null, r.updated_at?.slice(0, 10) ?? null, r.citation]));
}

const safe = (v: unknown) => { const s = v == null ? '' : String(v); return /^[=+\-@\t]/.test(s) ? `'${s}` : s; };
export function csv(rows: (string | number | null)[][]): string {
  const c = (v: unknown) => { const x = safe(v); return /[",\n\r]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x; };
  return '﻿' + [COLUMNS.map(([n]) => n).join(','), ...rows.map((r) => r.map(c).join(','))].join('\r\n') + '\r\n';
}

export async function xlsx(rows: (string | number | null)[][], readme: string[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'aipolicy: Ask aipolicy (in build)';
  const rm = wb.addWorksheet('Read me');
  rm.getColumn(1).width = 120;
  for (const l of readme) rm.addRow([l]).alignment = { wrapText: true };
  const ws = wb.addWorksheet('Records', { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = COLUMNS.map(([key, header]) => ({ key, header, width: Math.min(60, Math.max(12, header.length + 2)) }));
  for (const r of rows) ws.addRow(r.map((v) => (typeof v === 'string' ? safe(v) : v)));
  ws.getRow(1).font = { bold: true };
  if (rows.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: COLUMNS.length } };
  return Buffer.from(await wb.xlsx.writeBuffer());
}

const rStr = (s: string) => JSON.stringify(s);
export function rScript(readme: string[]): string {
  return [...readme.map((l) => `# ${l}`), '', '# Base R only. Run from the folder that holds research_records.csv.',
    `d <- read.csv("research_records.csv", stringsAsFactors = FALSE, na.strings = "", fileEncoding = "UTF-8-BOM", check.names = FALSE,`,
    `  colClasses = c(${COLUMNS.map(([n]) => `${rStr(n)} = ${rStr(n === 'year' ? 'integer' : 'character')}`).join(', ')}))`,
    ...COLUMNS.map(([n, l]) => `attr(d[[${rStr(n)}]], "label") <- ${rStr(l)}`), 'aipolicy_research <- d', 'rm(d)', ''].join('\n');
}

export async function file(format: ExportFormat, rows: (string | number | null)[][], readme: string[], json: unknown): Promise<{ body: Uint8Array | string; mime: string; name: string }> {
  if (format === 'csv') return { body: csv(rows), mime: 'text/csv; charset=utf-8', name: 'aipolicy-research.csv' };
  if (format === 'xlsx') return { body: new Uint8Array(await xlsx(rows, readme)), mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', name: 'aipolicy-research.xlsx' };
  if (format === 'json') return { body: JSON.stringify(json, null, 2), mime: 'application/json; charset=utf-8', name: 'aipolicy-research.json' };
  return { body: zipStore([{ name: 'aipolicy-research/research_records.csv', data: csv(rows) }, { name: 'aipolicy-research/load.R', data: rScript(readme) },
    { name: 'aipolicy-research/README.txt', data: readme.join('\n') + '\n' }]), mime: 'application/zip', name: 'aipolicy-research-R.zip' };
}
