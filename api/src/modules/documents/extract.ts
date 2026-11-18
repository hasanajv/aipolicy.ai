// Text extraction for every stored document (M4.4). No AI, no paid service, no new dependency:
//   html   core/html.ts pageText (the Hub's extractor: headings, paragraphs, list items, table cells of <main>/<article>)
//          with the page's declared character set;
//   pdf    unpdf (pdf.js, already used by the Hub crawler and the verification engine), then poppler's pdftotext when
//          installed and unpdf found no text layer; a PDF with pages but (almost) no text is flagged needs_ocr (OCR is
//          not configured);
//   csv    core/tabular.ts parseCsv (the Register adapters' parser; delimiter sniffed from the header line);
//   xlsx   exceljs (already used for every Excel export and the Basque/Register workbooks);
//   json   JSON.parse; rows from `rowsPath` or the first array of objects found;
//   xml    fast-xml-parser (already used for feeds); RSS/Atom items become rows; other XML: rows from `rowsPath`;
//   text   as it is.
// The extracted text is capped at MAX_TEXT characters; tabular rows at MAX_ROWS.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { XMLParser } from 'fast-xml-parser';
import { pageText, pageTitle, htmlLang, isPdf, MAX_TEXT } from '../../core/html.js';
import { parseCsv } from '../../core/tabular.js';

export const MAX_ROWS = 200_000;
export type DocKind = 'html' | 'pdf' | 'csv' | 'xlsx' | 'json' | 'xml' | 'text' | 'other';
export type ExtractionStatus = 'ok' | 'empty' | 'needs_ocr' | 'unsupported' | 'failed';
export interface TabularOptions { sheet?: string | number; rowsPath?: string; delimiter?: string; headerRow?: number }
export interface ExtractedDocument {
  kind: DocKind; status: ExtractionStatus; method: string; title: string | null; text: string; pages: number | null;
  rows: Record<string, unknown>[] | null; declaredLanguage: string | null; error?: string;
}

/** What a body is, from its type, its address and its first bytes. */
export function kindOf(mime: string, url: string, body: Buffer): DocKind {
  const m = (mime || '').toLowerCase(), u = url.toLowerCase().replace(/[?#].*$/, '');
  const head = body.subarray(0, 512).toString('utf8').replace(/^﻿/, '').trimStart();
  if (isPdf(m, url, body)) return 'pdf';
  if (/spreadsheetml|ms-excel/.test(m) || /\.xlsx$/.test(u) || (body[0] === 0x50 && body[1] === 0x4b && /\.xlsx?$/.test(u))) return 'xlsx';
  if (/text\/csv|application\/csv|text\/tab-separated/.test(m) || /\.(csv|tsv)$/.test(u)) return 'csv';
  if (/json/.test(m) || /\.json$/.test(u) || /^[[{]/.test(head)) return 'json';
  if (/html/.test(m) || /^<!doctype html|^<html/i.test(head)) return 'html';
  if (/xml|rss|atom/.test(m) || /\.(xml|rss|atom)$/.test(u) || /^<\?xml|^<(rss|feed|rdf:RDF)\b/i.test(head)) return 'xml';
  if (/<html|<body|<p\b/i.test(body.subarray(0, 5000).toString('utf8'))) return 'html';
  if (/^text\//.test(m)) return 'text';
  return 'other';
}

/** The body as text, decoded with the character set the document declares (HTML meta or the Content-Type), else UTF-8. */
export function decodeBody(body: Buffer, contentType?: string | null): string {
  const declared = (/charset\s*=\s*["']?\s*([\w-]+)/i.exec(contentType ?? '')?.[1] ?? /<meta[^>]+charset\s*=\s*["']?\s*([\w-]+)/i.exec(body.subarray(0, 4096).toString('latin1'))?.[1] ?? 'utf-8').toLowerCase();
  let s: string;
  try { s = new TextDecoder(/^utf-?8$/.test(declared) ? 'utf-8' : declared).decode(body); } catch { s = body.toString('utf8'); }
  return s.replace(/^﻿/, '');
}

/** PDF text with poppler's pdftotext. The file is passed as an argument; nothing is interpreted. '' when not installed. */
async function pdftotext(body: Buffer): Promise<string> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'doc-pdf-'));
  const file = path.join(dir, 'doc.pdf');
  try {
    fs.writeFileSync(file, body);
    return await new Promise<string>((resolve) => execFile('pdftotext', ['-enc', 'UTF-8', '-l', '500', file, '-'], { timeout: 60_000, maxBuffer: 64 * 1024 * 1024 }, (err, out) => resolve(err ? '' : String(out))));
  } catch { return ''; } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

const tidy = (s: string) => s.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
/** Tabular rows as text: the header once, then one line per row (tab-separated), capped. */
function rowsText(rows: Record<string, unknown>[]): string {
  if (!rows.length) return '';
  const keys = [...new Set(rows.slice(0, 50).flatMap((r) => Object.keys(r)))];
  const out: string[] = [keys.join('\t')];
  let len = out[0]!.length;
  for (const r of rows) {
    const line = keys.map((k) => { const v = r[k]; return v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); }).join('\t').replace(/\s*\n\s*/g, ' ');
    len += line.length + 1;
    if (len > MAX_TEXT) break;
    out.push(line);
  }
  return out.join('\n');
}

/** Walks a dot path (a.b.0.c) into a parsed value. */
export function atPath(v: unknown, p: string | undefined): unknown {
  if (!p) return v;
  return p.split('.').filter(Boolean).reduce<unknown>((x, k) => (x != null && typeof x === 'object' ? (x as Record<string, unknown>)[k] : undefined), v);
}
/** The first array of objects in a parsed document (breadth-first), for JSON/XML without a rowsPath. */
function firstRows(v: unknown, depth = 0): Record<string, unknown>[] | null {
  if (Array.isArray(v)) return v.length && v.every((x) => x && typeof x === 'object' && !Array.isArray(x)) ? v as Record<string, unknown>[] : null;
  if (!v || typeof v !== 'object' || depth > 6) return null;
  for (const x of Object.values(v)) if (Array.isArray(x)) { const r = firstRows(x, depth + 1); if (r) return r; }
  for (const x of Object.values(v)) if (x && typeof x === 'object' && !Array.isArray(x)) { const r = firstRows(x, depth + 1); if (r) return r; }
  return null;
}
const asRows = (v: unknown): Record<string, unknown>[] | null => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') as Record<string, unknown>[] : v && typeof v === 'object' ? [v as Record<string, unknown>] : null);
/** All string values of a parsed document, in order (the text of a JSON/XML document that has no rows). */
function stringsOf(v: unknown, out: string[] = [], budget = { n: MAX_TEXT }): string[] {
  if (budget.n <= 0) return out;
  if (typeof v === 'string') { const s = v.trim(); if (s) { out.push(s); budget.n -= s.length; } }
  else if (Array.isArray(v)) for (const x of v) stringsOf(x, out, budget);
  else if (v && typeof v === 'object') for (const x of Object.values(v)) stringsOf(x, out, budget);
  return out;
}

const xml = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@', textNodeName: '#text', trimValues: true, processEntities: true, htmlEntities: true });

/** CSV with the delimiter of the header line (comma, semicolon, tab or pipe) unless one is given. */
export function csvRows(text: string, o: TabularOptions = {}): Record<string, unknown>[] {
  const first = text.split(/\r?\n/, 1)[0] ?? '';
  const delimiter = o.delimiter ?? ([',', ';', '\t', '|'].map((d) => [d, first.split(d).length] as const).sort((a, b) => b[1] - a[1])[0]![0]);
  const all = parseCsv(text, delimiter);
  const h = o.headerRow ?? 0;
  const head = all[h];
  if (!head) return [];
  return all.slice(h + 1, h + 1 + MAX_ROWS).filter((r) => r.some((c) => c.trim() !== '')).map((r) => Object.fromEntries(head.map((k, i) => [k.trim() || `column_${i + 1}`, r[i] ?? null])));
}

/** XLSX rows of one sheet (by name or 1-based number; default the first), keyed by the header row. */
export async function xlsxRows(body: Buffer, o: TabularOptions = {}): Promise<Record<string, unknown>[]> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(body as never);
  const ws = typeof o.sheet === 'string' ? wb.getWorksheet(o.sheet) : wb.worksheets[(typeof o.sheet === 'number' ? o.sheet : 1) - 1];
  if (!ws) return [];
  const cell = (v: unknown): unknown => {
    if (v == null) return null;
    if (v instanceof Date) return v.toISOString();
    if (typeof v === 'object') { const x = v as any; return x.text ?? x.result ?? (Array.isArray(x.richText) ? x.richText.map((t: any) => t.text).join('') : x.hyperlink ?? JSON.stringify(x)); }
    return v;
  };
  const rows: unknown[][] = [];
  ws.eachRow({ includeEmpty: false }, (row) => { if (rows.length <= MAX_ROWS) rows.push((row.values as unknown[]).slice(1).map(cell)); });
  const h = o.headerRow ?? 0;
  const head = (rows[h] ?? []).map((k, i) => String(k ?? '').trim() || `column_${i + 1}`);
  return rows.slice(h + 1).map((r) => Object.fromEntries(head.map((k, i) => [k, r[i] ?? null])));
}

/** JSON or XML rows: from `rowsPath`, else (RSS/Atom) the feed's items, else the first array of objects. */
export function structuredRows(kind: 'json' | 'xml', text: string, o: TabularOptions = {}): { rows: Record<string, unknown>[] | null; strings: string[] } {
  const doc = kind === 'json' ? JSON.parse(text) : xml.parse(text);
  let rows: Record<string, unknown>[] | null = o.rowsPath ? asRows(atPath(doc, o.rowsPath)) : null;
  if (!rows && kind === 'xml') rows = asRows(doc?.rss?.channel?.item ?? doc?.['rdf:RDF']?.item ?? doc?.feed?.entry);
  if (!rows) rows = firstRows(doc);
  return { rows: rows ? rows.slice(0, MAX_ROWS) : null, strings: stringsOf(doc) };
}

/** Extracts text (and rows for tabular documents) from a retrieved body. Never throws: a failure is a status. */
export async function extractDocument(body: Buffer, mime: string, url: string, o: TabularOptions & { contentType?: string | null; contentLanguage?: string | null } = {}): Promise<ExtractedDocument> {
  const kind = kindOf(mime, url, body);
  const base = { kind, title: null, text: '', pages: null, rows: null, declaredLanguage: o.contentLanguage ?? null };
  try {
    if (kind === 'pdf') {
      let text = '', pages: number | null = null, title: string | null = null, method = 'unpdf';
      try {
        const { extractText, getDocumentProxy, getMeta } = await import('unpdf');
        const pdf = await getDocumentProxy(new Uint8Array(body));
        const r = await extractText(pdf, { mergePages: true });
        pages = r.totalPages; text = tidy(String(r.text));
        try { const meta = await getMeta(pdf); title = String((meta.info as any)?.Title ?? '').trim() || null; } catch { /* no metadata */ }
      } catch { /* unreadable for pdf.js: pdftotext may still read it */ }
      if (text.length < 200) { const t = tidy(await pdftotext(body)); if (t.length > text.length) { text = t; method = 'pdftotext'; } }
      const needsOcr = (pages ?? 1) > 0 && text.length < (pages ?? 1) * 80;
      return { ...base, status: needsOcr ? 'needs_ocr' : 'ok', method, title: title || text.split('\n').find((l) => l.trim().length > 10)?.trim().slice(0, 300) || null, text: text.slice(0, MAX_TEXT), pages };
    }
    if (kind === 'xlsx') {
      const rows = await xlsxRows(body, o);
      return { ...base, status: rows.length ? 'ok' : 'empty', method: 'exceljs', rows, text: rowsText(rows) };
    }
    const s = decodeBody(body, o.contentType);
    if (kind === 'csv') {
      const rows = csvRows(s, o);
      return { ...base, status: rows.length ? 'ok' : 'empty', method: 'csv', rows, text: rowsText(rows) };
    }
    if (kind === 'json' || kind === 'xml') {
      const { rows, strings } = structuredRows(kind, s, o);
      const text = rows?.length ? rowsText(rows) : strings.join('\n').slice(0, MAX_TEXT);
      const lang = kind === 'xml' ? /xml:lang=["']([a-z]{2,3})/i.exec(s.slice(0, 4000))?.[1] ?? /<language>\s*([a-z]{2,3})/i.exec(s.slice(0, 4000))?.[1] ?? null : null;
      return { ...base, status: text ? 'ok' : 'empty', method: kind === 'json' ? 'json' : 'fast-xml-parser', rows, text, declaredLanguage: base.declaredLanguage ?? lang };
    }
    if (kind === 'html') {
      const text = pageText(s);
      return { ...base, status: text.trim() ? 'ok' : 'empty', method: 'html pageText', title: pageTitle(s) || null, text, declaredLanguage: htmlLang(s) ?? base.declaredLanguage };
    }
    if (kind === 'text') return { ...base, status: s.trim() ? 'ok' : 'empty', method: 'text', text: s.slice(0, MAX_TEXT) };
    return { ...base, status: 'unsupported', method: 'none' };
  } catch (e) {
    return { ...base, status: 'failed', method: kind, error: (e as Error).message.slice(0, 300) };
  }
}
