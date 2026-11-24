// Statistical data files as generated text: plain CSV with fixed variable names, and the base-R script that reads them
// with column types, variable labels and value labels. No statistics package, no binary dependency, no server-only
// import, so the admin demo (browser) builds the same files as the API.
//
// Shared by the Research Lab's research exports (experiments/research-export.ts, docs/RESEARCH-LAB.md §4a) and the
// "Download for R" packages of the public datasets (modules/publishing/r-package.ts, docs/DATASETS.md).

export interface ValueLabel {
  /** The value as it is stored in the CSV: a number (coded answers) or a text (a code or a label of a dataset field). */
  value: number | string;
  label: string;
  /** The original code (research exports: the design's option code). */
  code?: string;
}
export type VarType = 'numeric' | 'integer' | 'logical' | 'string' | 'date' | 'datetime';
export interface VarSpec {
  /** The name in the package's files (valid in R, Stata ≤ 32 characters, and SPSS). */
  name: string;
  /** The name used elsewhere (the other exports, the data dictionary). */
  original: string;
  label: string;
  /** How R reads the column. Research exports use only 'numeric' and 'string'. date: YYYY-MM-DD; datetime: ISO 8601 UTC. */
  type: VarType;
  values?: ValueLabel[];
  /** true when the value labels list every value that occurs (R: a factor); false = labels for some values only. */
  complete?: boolean;
  question?: string; questionText?: string;
}
export type Cell = string | number | boolean | null;
export interface DataFile { file: string; title: string; vars: VarSpec[]; rows: Cell[][] }

/** Builds the variable list of one file, giving each variable a safe, unique name (letters, digits, _; ≤ 32 characters). */
export class FileBuilder {
  vars: VarSpec[] = [];
  private taken = new Set<string>();
  constructor(public file: string, public title: string) {}
  add(v: Omit<VarSpec, 'name'>): VarSpec {
    let base = v.original.replace(/[^A-Za-z0-9_]/g, '_');
    if (!/^[A-Za-z]/.test(base)) base = `v${base}`;
    base = base.slice(0, 32);
    let name = base;
    for (let i = 2; this.taken.has(name.toLowerCase()); i++) name = `${base.slice(0, 32 - String(i).length - 1)}_${i}`;
    this.taken.add(name.toLowerCase());
    const spec = { ...v, name };
    this.vars.push(spec);
    return spec;
  }
}

const TEXT_TYPES = new Set<VarType>(['string', 'date', 'datetime']);
/** One CSV cell. Text that a spreadsheet would read as a formula is prefixed with ' (the same guard as every other export). */
export const csvCell = (v: Cell, type: VarType) => {
  if (v == null || v === '') return '';
  if (type === 'logical') return v === true || v === 'TRUE' ? 'TRUE' : 'FALSE';
  if (!TEXT_TYPES.has(type)) return String(v);
  const s = String(v);
  return /[",\n\r]|^[=+\-@\t]/.test(s) ? `"${(/^[=+\-@\t]/.test(s) ? "'" : '') + s.replace(/"/g, '""')}"` : s;
};
/** The CSV of a data file: UTF-8 without byte-order mark, CRLF line ends, the variable names in the first row. */
export const csvOf = (f: DataFile) => [f.vars.map((v) => v.name).join(','), ...f.rows.map((r) => r.map((c, i) => csvCell(c, f.vars[i]!.type)).join(','))].join('\r\n') + '\r\n';

export const clip = (s: string, n: number) => { const t = s.replace(/\s+/g, ' ').trim(); return [...t].length <= n ? t : `${[...t].slice(0, n - 1).join('')}…`; };
export const clipBytes = (s: string, n: number) => { let t = s.replace(/\s+/g, ' ').trim(); const e = new TextEncoder(); while (e.encode(t).length > n) t = [...t].slice(0, -2).join('') + '…'; return t; };

/** An R string literal (double quotes). `ascii`: every character outside printable ASCII as \uXXXX / \UXXXXXXXX, so the
 *  script reads the same in every locale and encoding; control characters (which R refuses as NUL) become spaces. */
export function rStr(s: string, ascii = false): string {
  if (!ascii) return JSON.stringify(s);
  let out = '"';
  for (const ch of s) {
    const cp = ch.codePointAt(0)!;
    if (ch === '"') out += '\\"';
    else if (ch === '\\') out += '\\\\';
    else if (ch === '\n') out += '\\n';
    else if (ch === '\t') out += '\\t';
    else if (cp < 0x20 || cp === 0x7f) out += ' ';
    else if (cp < 0x7f) out += ch;
    else if (cp < 0x10000) out += `\\u${cp.toString(16).padStart(4, '0')}`;
    else out += `\\U${cp.toString(16).padStart(8, '0')}`;
  }
  return `${out}"`;
}

const R_CLASS: Record<VarType, string> = { numeric: 'numeric', integer: 'integer', logical: 'logical', string: 'character', date: 'character', datetime: 'character' };

export interface RScriptOptions {
  /** Comment lines at the top (each starts with #). */
  header: string[];
  /** Lines after the last file (comments, rm(d)). */
  footer: string[];
  /** The list the data frames are put in (aipolicy$<file without .csv>). */
  list?: string;
  /** Escape every non-ASCII character (see rStr). */
  ascii?: boolean;
}

/**
 * Base R (no package): reads every CSV with fixed column classes, converts dates, attaches variable labels (attribute
 * "label") and value labels (a factor where every value that occurs is labelled, attribute "labels" otherwise, as haven
 * does). Run from the folder that holds the CSV files.
 */
export function rLoadScript(files: DataFile[], o: RScriptOptions): string {
  const S = (s: string) => rStr(s, !!o.ascii);
  const list = o.list ?? 'aipolicy';
  const val = (v: number | string) => (typeof v === 'number' ? String(v) : S(v));
  const out = [...o.header, '', `${list} <- list()`];
  for (const f of files) {
    const obj = f.file.replace(/\.csv$/, '');
    out.push('', `# ${f.title.replace(/[\r\n]+/g, ' ')}`, `d <- read.csv(${S(f.file)}, stringsAsFactors = FALSE, na.strings = "", fileEncoding = "UTF-8", check.names = FALSE,`,
      `  colClasses = c(${f.vars.map((v) => `${S(v.name)} = ${S(R_CLASS[v.type])}`).join(', ')}))`);
    for (const v of f.vars) {
      const col = `d[[${S(v.name)}]]`;
      if (v.type === 'date') out.push(`${col} <- as.Date(${col}, format = "%Y-%m-%d")`);
      else if (v.type === 'datetime') out.push(`${col} <- as.POSIXct(${col}, tz = "UTC", format = "%Y-%m-%dT%H:%M:%OS")`);
      if (v.values?.length && v.complete) out.push(`${col} <- factor(${col}, levels = c(${v.values.map((x) => val(x.value)).join(', ')}), labels = c(${v.values.map((x) => S(x.label)).join(', ')}))`);
      else if (v.values?.length) out.push(`attr(${col}, "labels") <- c(${v.values.map((x) => `${S(x.label)} = ${val(x.value)}`).join(', ')})`);
      out.push(`attr(${col}, "label") <- ${S(v.label)}`);
    }
    out.push(`${list}[[${S(obj)}]] <- d`);
  }
  out.push('', ...o.footer);
  return out.join('\n');
}

export async function sha256Hex(data: string | Uint8Array): Promise<string> {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  const h = await globalThis.crypto.subtle.digest('SHA-256', bytes as unknown as ArrayBuffer);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** SHA256SUMS.txt of the given files (the format `sha256sum -c` reads). */
export async function sha256Sums(files: { name: string; text: string }[]): Promise<string> {
  const sums: string[] = [];
  for (const f of files) sums.push(`${await sha256Hex(f.text)}  ${f.name}`);
  return sums.join('\n') + '\n';
}
