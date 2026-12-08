// "Download for R" (owner, 24 Nov 2026, finishing package item 4): one ZIP per public dataset download with
//   <table>.csv      the data, UTF-8, one row per record, the variable names in the first row
//   load.R           base R only (no package): reads each CSV with fixed column types, dates as Date / POSIXct, categories
//                    as factors with their labels where every value that occurs is labelled (attribute "labels"
//                    otherwise), and the variable label of every column (attribute "label") from the data dictionary
//   codebook.csv     every variable: name, the dictionary's name, label, R type, definition, values and their labels
//   README.txt       dataset, version, date of the data, generated, filters, contents, licence lines, citation, use
//   SHA256SUMS.txt   the SHA-256 of every other file
//
// The rows are exactly those of the dataset's CSV/JSON/Excel download with the same filters (the routes pass them in):
// only published records, withheld fields withheld, short quotations where the source's licence requires them. This
// module adds nothing to the data; it decides only how R reads each column, and only from what the values allow — a
// column is numeric, a Date or a factor only when every value that occurs fits, otherwise it stays text (never a
// silent NA in R). The writers are shared with the Research Lab's exports (core/stat-files.ts).
import { scrubContactText } from '../../core/contact-scrub.js';
import { FileBuilder, csvCell, csvOf, rLoadScript, sha256Sums, type Cell, type DataFile, type ValueLabel, type VarSpec, type VarType } from '../../core/stat-files.js';
import { zipStore } from '../../core/zip.js';
import type { Citation, Licence } from './datasets.js';

/** A column as the data dictionary describes it (routes/dictionary.ts DictField). */
export interface RField { name: string; label: string; type?: string; format?: string; description?: string | null; values?: { code: string; label: string; definition?: string | null }[] }
export interface RTable { file: string; title: string; fields: RField[]; rows: unknown[][] }
export interface RPackageInput {
  dataset: string; name: string;
  /** The folder and file name part (default: the dataset id), e.g. "governance-implementation-observations". */
  slug?: string;
  version: string | null; dataAsOf: string | null; generatedAt: Date;
  tables: RTable[];
  /** The filters of the request (as in the other downloads); empty = every published record. */
  filters: Record<string, string>;
  licence: Licence | null; citation: Citation | null;
  /** How the licence of third-party content is given per row (e.g. "column source_licence"), or a sentence. */
  sourceLicence: string[];
  /** Further lines under "What the data are". */
  notes?: string[];
  methodologyUrl?: string | null;
}
export interface RPackageFile { name: string; text: string }

const NUM = /^-?(\d+(\.\d*)?|\.\d+)([eE][-+]?\d+)?$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const STAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

/** One value as text or number: arrays joined with "; " (as the CSV downloads), dates as ISO 8601. */
function normalise(v: unknown, format?: string): Cell {
  if (v == null || v === '') return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : format === 'date' || format === 'partial-date' ? v.toISOString().slice(0, 10) : v.toISOString();
  if (Array.isArray(v)) return v.length ? v.map((x) => (x == null ? '' : typeof x === 'object' ? JSON.stringify(x) : String(x))).join('; ') : null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

/** How R reads one column: decided from the dictionary and checked against every value that occurs. */
export function columnSpec(f: RField, cells: Cell[]): { type: VarType; values?: ValueLabel[]; complete?: boolean; cell: (c: Cell) => Cell } {
  const present = cells.filter((c): c is string | number | boolean => c != null);
  const asText = (c: Cell) => (c == null ? null : typeof c === 'boolean' ? (c ? 'true' : 'false') : c);
  if (f.type === 'number' || f.type === 'integer') {
    if (present.every((c) => typeof c === 'number' || (typeof c === 'string' && NUM.test(c.trim())))) {
      const nums = present.map(Number);
      const integer = f.type === 'integer' && nums.every((n) => Number.isInteger(n) && Math.abs(n) < 2147483647);
      return { type: integer ? 'integer' : 'numeric', cell: (c) => (c == null ? null : Number(c)) };
    }
    return { type: 'string', cell: asText };
  }
  if (f.type === 'boolean' && present.every((c) => typeof c === 'boolean' || c === 'true' || c === 'false')) return { type: 'logical', cell: (c) => (c == null ? null : c === true || c === 'true') };
  if (f.format === 'date' && present.every((c) => typeof c === 'string' && DAY.test(c))) return { type: 'date', cell: asText };
  if (f.format === 'date-time' && present.every((c) => typeof c === 'string' && STAMP.test(c))) return { type: 'datetime', cell: asText };
  const vals = (f.values ?? []).filter((v) => v.code !== '');
  if (vals.length && f.format !== 'list') {
    const texts = present.map(String);
    const codes = new Set(vals.map((v) => v.code)), labels = new Set(vals.map((v) => v.label));
    // The column holds the codes: a factor with the labels. It holds the labels: a factor of the labels, in the codebook's order.
    if (texts.every((t) => codes.has(t))) return { type: 'string', values: vals.map((v) => ({ value: v.code, label: v.label, code: v.code })), complete: true, cell: asText };
    if (texts.every((t) => labels.has(t))) {
      const seen = new Set<string>(), levels: ValueLabel[] = [];
      for (const v of vals) if (!seen.has(v.label)) { seen.add(v.label); levels.push({ value: v.label, label: v.label, code: v.code }); }
      return { type: 'string', values: levels, complete: true, cell: asText };
    }
  }
  // Other values occur (or several codes per cell): text, with the known codes as labels.
  return { type: 'string', ...(vals.length ? { values: vals.map((v) => ({ value: v.code, label: v.label, code: v.code })), complete: false } : {}), cell: asText };
}

/**
 * Personal contact data never leaves in a download (owner decision of 1 Dec 2026; core/contact-scrub.ts). The ZIP is
 * binary, so the /v1 text middleware does not see it: every text cell (a whole URL excepted) and every README line is
 * scrubbed here, whatever dataset builds the package.
 */
const scrubCell = (v: unknown) => (typeof v === 'string' && !/^https?:\/\/\S+$/.test(v) ? scrubContactText(v) : v);

/** The data file of one table: safe variable names, the type of each column, the rows. */
export function rDataFile(t: RTable): DataFile & { fields: RField[] } {
  const b = new FileBuilder(t.file, t.title);
  const raw = t.rows.map((r) => t.fields.map((f, i) => normalise(scrubCell(r[i]), f.format)));
  const specs = t.fields.map((f, i) => columnSpec(f, raw.map((r) => r[i]!)));
  t.fields.forEach((f, i) => {
    const s = specs[i]!;
    b.add({ original: f.name, label: f.label || f.name, type: s.type, ...(s.values ? { values: s.values, complete: s.complete } : {}) });
  });
  return { file: t.file, title: t.title, vars: b.vars, rows: raw.map((r) => r.map((c, i) => specs[i]!.cell(c))), fields: t.fields };
}

/** ASCII-only comment text (the script then reads the same in every locale). */
const comment = (s: string) => s.replace(/[—–]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\x20-\x7e]/g, '?');
const filterText = (f: Record<string, string>) => (Object.keys(f).length ? Object.entries(f).map(([k, v]) => `${k}=${v}`).join('; ') : 'none (every published record)');

const R_TYPE: Record<VarType, string> = { numeric: 'numeric', integer: 'integer', logical: 'logical', string: 'character', date: 'Date', datetime: 'POSIXct (UTC)' };

/** codebook.csv: one row per variable, and one per value where the variable has labelled values. */
export function rCodebook(files: (DataFile & { fields: RField[] })[]): string {
  const head = ['file', 'variable', 'dictionary_name', 'label', 'r_type', 'factor', 'description', 'value', 'value_label', 'value_definition'];
  const cell = (v: unknown) => csvCell(v == null ? null : String(v), 'string');
  const lines = [head.join(',')];
  for (const f of files) f.vars.forEach((v: VarSpec, i) => {
    const fd = f.fields[i]!;
    const base = [f.file, v.name, v.original, v.label, R_TYPE[v.type], v.values?.length ? (v.complete ? 'yes' : 'no (labels attribute)') : '', fd.description ?? ''];
    if (!v.values?.length) lines.push([...base, '', '', ''].map(cell).join(','));
    else for (const x of v.values) lines.push([...base, x.value, x.label, fd.values?.find((y) => y.code === x.code)?.definition ?? ''].map(cell).join(','));
  });
  return lines.join('\r\n') + '\r\n';
}

/** All files of the package, in order (README first, checksums last). */
export async function rPackageFiles(p: RPackageInput): Promise<RPackageFile[]> {
  const files = p.tables.map(rDataFile);
  const at = p.generatedAt.toISOString().slice(0, 16).replace('T', ' ');
  const header = [
    `# aipolicy - ${comment(p.name)} (${p.dataset})`,
    `# ${p.version ? `Version ${comment(p.version)}` : 'No version number'}${p.dataAsOf ? `; data as of ${p.dataAsOf.slice(0, 10)}` : ''}. Generated ${at} UTC.`,
    `# Filters: ${comment(filterText(p.filters))}`,
    '# Base R only (no package). Run it from the folder that holds the CSV files: source("load.R"). See README.txt and codebook.csv.',
  ];
  const objects = files.map((f) => `aipolicy$${f.file.replace(/\.csv$/, '')}`).join(', ');
  const script = rLoadScript(files, { header, footer: ['rm(d)', `# The data frames: ${objects}.`, ''], ascii: true });
  const lic = p.licence;
  const readme = [
    `aipolicy - ${p.name}`,
    'Download for R: the data as CSV (UTF-8), a script that loads it into R with column types and labels, and a codebook.',
    '',
    `Dataset:       ${p.name} (${p.dataset})`,
    `Version:       ${p.version ?? 'no version number'}`,
    `Data as of:    ${p.dataAsOf ? p.dataAsOf.slice(0, 10) : 'not stated'}`,
    `Generated:     ${at} UTC`,
    `Filters:       ${filterText(p.filters)}`,
    '',
    'Contents',
    '  README.txt        this file',
    ...files.map((f) => `  ${f.file.padEnd(17)} ${f.title} (${f.rows.length} rows, ${f.vars.length} variables)`),
    '  codebook.csv      every variable: name, name in the data dictionary, label, R type, definition, values and their labels',
    '  load.R            reads the CSV files into R with column types, factor labels and variable labels (base R, no package)',
    '  SHA256SUMS.txt    checksums of the other files (sha256sum -c SHA256SUMS.txt)',
    '',
    'What the data are',
    '  The records published at the moment of the download, with the same rows, fields and rules as the CSV, Excel and',
    '  JSON downloads of the same filters. Fields that are withheld there are withheld here.',
    ...(p.notes ?? []).map((n) => `  ${scrubContactText(n)}`),
    '',
    'Licence',
    lic ? `  aipolicy's own work in this dataset: ${lic.name ?? lic.id}${lic.url ? ` (${lic.url})` : ''}.${lic.scope ? ` ${lic.scope}` : ''}` : '  No licence is recorded for this dataset.',
    ...p.sourceLicence.map((l) => `  ${scrubContactText(l)}`),
    '',
    'How to cite',
    `  ${p.citation?.text ?? `AIPolicy. ${p.name}${p.dataAsOf ? `, data as of ${p.dataAsOf.slice(0, 10)}` : ''}.`}`,
    '',
    'Use',
    '  In R, from this folder:  source("load.R")',
    `  The data frames are then ${objects}. Variable labels are in attr(x, "label"); categories are factors with`,
    '  their labels where every value that occurs is labelled, and carry attr(x, "labels") otherwise; dates are Date.',
    '  Texts that begin with =, +, - or @ carry a leading \' (as in the CSV download), so that spreadsheets do not read them as formulas.',
    ...(p.methodologyUrl ? [`  Methodology and definitions: ${p.methodologyUrl}`] : []),
    '',
  ].join('\n');
  const out: RPackageFile[] = [
    { name: 'README.txt', text: readme },
    ...files.map((f) => ({ name: f.file, text: csvOf(f) })),
    { name: 'codebook.csv', text: rCodebook(files) },
    { name: 'load.R', text: script },
  ];
  out.push({ name: 'SHA256SUMS.txt', text: await sha256Sums(out) });
  return out;
}

/** The ZIP: every file in one folder named after the dataset and the day. */
export async function rPackage(p: RPackageInput): Promise<{ zip: Uint8Array; folder: string; filename: string; files: RPackageFile[] }> {
  const files = await rPackageFiles(p);
  const folder = `aipolicy-${p.slug ?? p.dataset}-r-${p.generatedAt.toISOString().slice(0, 10)}`;
  return { zip: zipStore(files.map((f) => ({ name: `${folder}/${f.name}`, data: f.text })), p.generatedAt), folder, filename: `${folder}.zip`, files };
}

/** The filters of a download request as the package records them (paging, sorting and the ticket are not filters). */
export const exportFilters = (q: Record<string, string>) => Object.fromEntries(Object.entries(q).filter(([k, v]) => v && !['page', 'pageSize', 'sort', 'ticket', 'facets'].includes(k)).slice(0, 30).map(([k, v]) => [k.slice(0, 40), String(v).slice(0, 120)]));

/** The HTTP answer for a package (the routes add the Link licence header and caching). */
export function zipResponseHeaders(filename: string, rows: number): Record<string, string> {
  return { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="${filename}"`, 'X-Content-Type-Options': 'nosniff', 'X-Total-Count': String(rows) };
}
