// The Excel export of the Global Algorithm Register: an export OF the database (regenerated, never edited by hand).
// Same sheets as the research deliverable (build/build_workbook.py) as far as they apply to a living database:
// Read me, Register, By country, By source, Sources, World landscape, Coverage, Codebook.
// Every text cell passes cell(): control characters removed, very long text cut, and a leading = + - @ neutralised so
// no cell can be read as a formula.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import type { Db } from '../db.js';
import { storageRoot, resolveStored } from '../intel/archive.js';
import { CODEBOOK, EXPORT_COLUMNS, FIELD_LABELS, KINDS, countryName, kindLabel } from './constants.js';
import { REGISTER_FIELDS, codebookShown } from './public-fields.js';
import { computeVisibility, type Visibility } from '../modules/publishing/field-visibility.js';
import { guardFormula } from './merge.js';
import { currentSnapshot, type Snapshot } from './store.js';
import { PUBLIC_COLS, PUBLIC_JOIN, withPublicCoding } from './public-coding.js';
import { scrubContactText } from '../core/contact-scrub.js';
import { datasetTerms } from '../modules/publishing/datasets.js';

const INK = 'FF161A22', RED = 'FFB23B2E', TEAL = 'FF00707B';
const ILLEGAL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g;
export function cell(v: unknown): string | number | null {
  if (v == null) return null;
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 'yes' : 'no';
  if (v instanceof Date) return v.toISOString().replace(/\.\d{3}Z$/, 'Z');
  let s = (typeof v === 'string' ? v : JSON.stringify(v)).replace(ILLEGAL, ' ').trim();
  // No e-mail address or telephone number in any cell of any sheet (owner decision of 1 Dec 2026, core/contact-scrub.ts):
  // the Sources, World landscape and Coverage sheets are written from the source tables, which keep the registers' own
  // words. A cell that is one whole URL is left as it is (a link, never a contact).
  if (!/^https?:\/\/\S+$/.test(s)) s = scrubContactText(s);
  if (s.length > 32000) s = `${s.slice(0, 32000)} […]`;
  return guardFormula(s) || null;
}
const pct = (n: number, d: number) => (d ? Math.round((1000 * n) / d) / 10 : 0);
const stated = (v: unknown) => !(v == null || v === '' || v === 'not_stated' || v === 'not_coded');
const day = (v: unknown) => (v ? new Date(v as string).toISOString().slice(0, 10) : null);

// Entries an admin has hidden from the public site are not exported. Policy area, function and role in decisions are the
// public values (public-coding.ts: a keyword-rule code not yet checked by a person is empty, basis not_checked).
const REGISTER_SQL = `SELECT s.*, ${PUBLIC_COLS}, (SELECT d.id FROM algo_systems d WHERE d.id = s.possible_duplicate_of AND d.hidden_at IS NULL) AS possible_duplicate_of, src.name AS source_name FROM algo_systems s ${PUBLIC_JOIN} JOIN algo_sources src ON src.id = s.source_id WHERE s.hidden_at IS NULL
  ORDER BY s.jurisdiction, s.source_id, s.body_norm, lower(s.name_original), s.id`;
/** One register row as exported (Register sheet and CSV): codes as stored, the kind as its label. */
export function exportRow(r: any): Record<string, unknown> {
  return { ...r, kind: kindLabel(r.kind), country: countryName(r.jurisdiction), retrieved_at: r.retrieved_at ? new Date(r.retrieved_at).toISOString().replace(/\.\d{3}Z$/, 'Z') : null,
    withdrawn_at: day(r.withdrawn_at) };
}

async function buildWorkbook(db: Db, snap: Snapshot, now = new Date(), vis?: Visibility): Promise<{ data: Buffer; rows: number }> {
  // The completeness rule (algorithms/public-fields.ts): fields filled for too few published entries are not exported.
  const v = vis ?? (await computeVisibility(db, REGISTER_FIELDS));
  const COLS = EXPORT_COLUMNS.filter(([f]) => v.shows(f));
  const rows = (await db.query<any>(REGISTER_SQL)).rows.map(withPublicCoding);
  const sources = (await db.query<any>(`SELECT * FROM algo_sources WHERE not_listed_reason IS NULL ORDER BY ingested DESC, jurisdiction, name`)).rows;
  const landscape = (await db.query<any>(`SELECT * FROM algo_landscape ORDER BY country, name`)).rows;
  const coverage = (await db.query<any>(`SELECT * FROM algo_coverage ORDER BY country, coalesce(unit, country)`)).rows;
  const live = rows.filter((r) => !r.withdrawn_at);
  const N = live.length;
  const ingested = sources.filter((s) => s.ingested);
  // The file is stored per snapshot and downloaded later, so the day of access is left for the reader to give.
  const terms = await datasetTerms(db, 'algorithm-register', { facts: { version: snap.id, data_as_of: new Date(snap.data_as_of).toISOString() }, now, accessed: null });

  const wb = new ExcelJS.Workbook();
  wb.creator = 'aipolicy Intelligence Hub: Global Algorithm Register';
  wb.created = now;
  const head = (ws: ExcelJS.Worksheet) => {
    const h = ws.getRow(1);
    h.font = { bold: true, color: { argb: 'FFFFFFFF' }, name: 'Calibri', size: 10 };
    h.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: INK } };
    h.alignment = { vertical: 'middle', wrapText: true };
    h.height = 32;
  };
  const sheet = (title: string, headers: string[], data: unknown[][], widths: number[], o: { filter?: boolean; freeze?: { xSplit?: number; ySplit: number } } = {}) => {
    const ws = wb.addWorksheet(title, { views: [{ state: 'frozen', ySplit: 1, ...(o.freeze ?? {}) }] });
    ws.columns = headers.map((h, i) => ({ header: h, width: widths[i] ?? Math.max(12, Math.min(60, h.length + 4)) }));
    for (const r of data) ws.addRow(r.map(cell));
    head(ws);
    if (o.filter !== false && data.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: data.length + 1, column: headers.length } };
    return ws;
  };

  // ---------- Read me
  const kinds: Record<string, number> = {};
  for (const r of live) kinds[r.kind] = (kinds[r.kind] ?? 0) + 1;
  const readme = wb.addWorksheet('Read me', { properties: { tabColor: { argb: RED } } });
  readme.getColumn(1).width = 34; readme.getColumn(2).width = 110;
  const title = (t: string) => { readme.addRow([t]).font = { bold: true, size: 18, color: { argb: INK } }; };
  const h2 = (t: string) => { readme.addRow([]); readme.addRow([t]).font = { bold: true, size: 12, color: { argb: RED } }; };
  const para = (t: string) => { const r = readme.addRow([t]); readme.mergeCells(r.number, 1, r.number, 2); r.getCell(1).alignment = { wrapText: true, vertical: 'top' }; r.height = Math.max(15, 15 * (Math.floor(t.length / 130) + 1)); };
  const pair = (k: string, v: string | number) => { const r = readme.addRow([cell(k), cell(v)]); r.getCell(1).font = { bold: true }; r.getCell(2).alignment = { wrapText: true, vertical: 'top', horizontal: 'left' }; r.height = Math.max(15, 15 * (Math.floor(String(v).length / 105) + 1)); };
  title('Global Public-Sector Algorithm Register');
  para(`Snapshot ${snap.id} · data as of ${day(snap.data_as_of)} · file written ${day(now)} · aipolicy, a Swiss-based research project`);
  h2('What this is');
  para('A database of algorithmic and AI systems that public bodies themselves have declared in official registers and inventories. One row is one system as described in one official source entry.');
  h2('In numbers');
  pair('Rows in total', N);
  pair('  of which: entries in official registers', kinds.official_register ?? 0);
  for (const [k, n] of Object.entries(kinds).filter(([k]) => k !== 'official_register').sort((a, b) => b[1] - a[1])) pair(`  of which: ${KINDS[k]?.workbook ?? k}`, n);
  pair('Countries with at least one system', new Set(live.map((r) => r.jurisdiction)).size);
  pair('Sources taken into the register', ingested.length);
  pair('Sources found but not copied (licence, format or access)', sources.length - ingested.length);
  pair('Public bodies', new Set(live.map((r) => `${r.jurisdiction}|${r.body_norm}`)).size);
  if (v.shows('possible_duplicate_of')) pair('Rows flagged as possibly the same system in two sources', live.filter((r) => r.possible_duplicate_of).length);
  if (rows.length > N) pair('Rows withdrawn from their source (kept, marked, not counted above)', rows.length - N);
  para('Use the column "Kind of record" in the Register sheet to keep to official register entries only. Research compilations overlap with the official registers and are included for breadth, not for counting.');
  h2('How to read it');
  pair('Register', 'Every system. Filter by country, body, policy area, status. Each row links to the official entry.');
  pair('By country / By source', 'Counts, so the size and shape of the data is visible at a glance.');
  pair('Sources', 'Every register we used or found: owner, licence, legal mandate, how many entries, and whether it is downloaded again automatically each month or carried forward.');
  pair('World landscape', 'Every public-sector algorithm register we could establish worldwide, including ones not ingested.');
  pair('Coverage', 'Country by country (and US state / Canadian province): register found and ingested, found but not ingested, or none found.');
  pair('Codebook', 'What each column means and how derived codes were assigned.');
  h2('What it is not (please read)');
  para('It is not a list of all algorithms governments use. It contains only what public bodies have chosen, or been required, to declare. A country with many rows is a country that publishes more, not necessarily one that uses more. Bodies exempt from declaring (for example defence and intelligence) are absent.');
  para('Names and descriptions in the "as published" columns are taken from the official source\'s own fields, in their original language; nothing is translated. Where a source describes a system in several fields, they are joined into one description, usually each under a label naming the field; formatting such as HTML tags is removed; descriptions longer than about 4,000 characters are cut, and the cut is marked in the text or in the notes. Empty cells mean the source does not state it; nothing was guessed.');
  para('Columns marked "derived" (policy area, what it does, technology, role in decisions) are our classifications. They were assigned only by written keyword and mapping rules, and each has a "basis" column: source_field (mapped from the source\'s own category), rule (keyword rule on the source text) or not_coded; human_confirmed where a person has confirmed the code. They have not been checked row by row by a person.');
  para('Policy area, what it does and role in decisions are given only where the source states them or a person has confirmed them. A code from a keyword rule alone is not given until a person has checked it: the cell is empty and its basis reads not_checked.');
  if (v.shows('possible_duplicate_of')) para('The same system can appear twice when two official sources list it (for example a city register and a national one). Such rows are flagged in "Possibly the same system as", not removed.');
  para('A system that disappears from its source is kept and marked in "Withdrawn from the source" with the date; it is never deleted.');
  if (terms.licence || terms.citation) h2('Licence and citation');
  if (terms.licence) pair('Licence', `${terms.licence.scope ?? ''} ${terms.licence.name} (${terms.licence.id}): ${terms.licence.url}`.trim());
  if (terms.citation) pair('How to cite', terms.citation.text);

  // ---------- Register
  const reg = sheet('Register', COLS.map(([f]) => FIELD_LABELS[f] ?? f), rows.map((r) => { const x = exportRow(r); return COLS.map(([f]) => x[f]); }), COLS.map(([, w]) => w),
    { freeze: { xSplit: 9, ySplit: 1 } });
  reg.properties.tabColor = { argb: TEAL };
  const urlCol = COLS.findIndex(([f]) => f === 'entry_url') + 1;
  rows.forEach((r, i) => {
    const v = r.entry_url;
    if (typeof v === 'string' && /^https?:\/\/\S+$/.test(v) && v.length < 2000 && i < 60000) { const c = reg.getRow(i + 2).getCell(urlCol); c.value = { text: v, hyperlink: v }; c.font = { color: { argb: TEAL }, underline: true }; }
  });

  // ---------- By country
  const group = <T>(xs: T[], key: (x: T) => string) => { const m = new Map<string, T[]>(); for (const x of xs) { const k = key(x); (m.get(k) ?? m.set(k, []).get(k)!).push(x); } return m; };
  const n = (xs: any[], f: string, ...vals: string[]) => xs.filter((x) => vals.includes(x[f])).length;
  sheet('By country', ['Code', 'Country', 'Rows', 'Official register entries', '% of all rows', 'National', 'Regional', 'Local', 'Other public', 'In use', 'In development / pilot / planned', 'Ended', 'Status not stated', 'Public bodies', 'Sources'],
    [...group(live, (r) => r.jurisdiction)].map(([j, es]) => [j, countryName(j), es.length, n(es, 'kind', 'official_register'), pct(es.length, N), n(es, 'level', 'national', 'supranational'), n(es, 'level', 'regional'), n(es, 'level', 'local'),
      n(es, 'level', 'other_public'), n(es, 'status', 'in_use'), n(es, 'status', 'in_development', 'pilot', 'planned'), n(es, 'status', 'decommissioned'), n(es, 'status', 'not_stated'),
      new Set(es.map((e) => e.body_norm)).size, new Set(es.map((e) => e.source_id)).size]).sort((a, b) => (b[2] as number) - (a[2] as number)),
    [7, 28, 10, 12, 9, 10, 10, 10, 11, 10, 16, 9, 12, 12, 9]);

  // ---------- By source
  const bySource = group(live, (r) => r.source_id);
  sheet('By source', ['Source', 'Kind of record', 'Country', 'Level', 'Entries in source', 'Rows here', '% with description', '% with status', '% with start date', '% with developer', '% with risk label',
    '% impact assessment stated', '% personal data stated', '% human oversight text', '% legal basis text', '% policy area coded', '% function coded', '% technology coded'],
    ingested.map((s) => {
      const es = bySource.get(s.id) ?? [];
      const f = (k: string) => pct(es.filter((e) => stated(e[k])).length, es.length || 1);
      return [s.name, KINDS[s.kind]?.workbook ?? s.kind, s.jurisdiction, s.level, s.entries_in_source, es.length, f('description_original'), f('status'), f('start_date'), f('developer'), f('src_risk_label'),
        f('impact_assessment'), f('personal_data'), f('human_oversight_original'), f('legal_basis_original'), f('policy_area'), f('function'), f('technology')];
    }).sort((a, b) => (b[5] as number) - (a[5] as number)), [44, 26, 8, 12, ...Array(14).fill(12)]);

  // ---------- Sources
  sheet('Sources', ['Source ID', 'Name', 'Kind of record', 'Owner', 'Country', 'Level', 'Taken into the register', 'Entries in source', 'Rows in the register', 'If not taken: why', 'Licence / terms',
    'Legal or policy mandate', 'First published', 'Update frequency (stated)', 'Format', 'Machine readable', 'Automatic update feasibility', 'Monthly update', 'Last retrieved (UTC)', 'Landing page', 'Data URL', 'Notes'],
    sources.map((s) => [s.id, s.name, KINDS[s.kind]?.workbook ?? s.kind, s.owner, s.jurisdiction, s.level, s.ingested, s.entries_in_source, (bySource.get(s.id) ?? []).length, s.not_ingested_reason, s.licence, s.mandate,
      s.first_published, s.update_frequency_stated, s.format, s.machine_readable, s.automation_feasibility,
      s.refresh_mode === 'automatic' ? 'automatic' : s.refresh_mode === 'manual' ? 'manual (carried forward)' : null, s.last_refreshed ?? s.retrieved_at, s.url, s.data_url, s.notes]),
    [22, 40, 24, 28, 8, 12, 10, 10, 10, 36, 30, 40, 12, 16, 9, 9, 12, 14, 18, 40, 40, 50]);

  // ---------- World landscape, Coverage
  if (landscape.length) sheet('World landscape', ['Register', 'Owner', 'Country', 'Level', 'Status', 'Started', 'Mandatory or voluntary', 'Legal or policy mandate', 'Entries (as shown by the register)', 'Machine readable', 'Licence', 'URL', 'Evidence URL', 'Notes'],
    landscape.map((r) => [r.name, r.owner, r.country, r.level, r.status, r.year_started, r.mandatory_or_voluntary, r.legal_or_policy_mandate, r.approx_entries, r.machine_readable, r.licence, r.url, r.evidence_url, r.notes]),
    [40, 28, 14, 12, 12, 9, 14, 44, 12, 9, 22, 40, 40, 50]);
  if (coverage.length) sheet('Coverage', ['Country', 'Unit (country, state, province or city)', 'ISO code', 'Level', 'Result', 'Register name', 'Entries', 'Legal mandate', 'URL', 'Notes'],
    coverage.map((r) => [r.country, r.unit ?? r.country, r.iso2, r.level, r.status, r.register_name, r.entries, r.legal_mandate, r.url, r.notes]), [16, 30, 8, 12, 20, 40, 9, 36, 40, 60]);

  sheet('Codebook', ['Column', 'Meaning', 'Kind'], CODEBOOK.filter(([label]) => codebookShown(label, v.hidden)), [32, 120, 12], { filter: false });
  return { data: Buffer.from(await wb.xlsx.writeBuffer()), rows: rows.length };
}

interface StoredFile { id: string; snapshot: string | null; kind: string; filename: string; storage_path: string; bytes: number; sha256: string; created_at: string }
/** Write a file under <storage>/algorithm-register/… and record it (same path again: replaced, same row). */
export async function storeRegisterFile(db: Db, f: { relDir: string; filename: string; data: Buffer; kind: 'workbook' | 'raw' | 'run_log'; snapshot?: string | null; runId?: number | string | null; sourceId?: string | null }, root = storageRoot()): Promise<StoredFile> {
  const safe = (s: string) => s.replace(/[^A-Za-z0-9._-]+/g, '_').slice(0, 160);
  const rel = path.posix.join('algorithm-register', ...f.relDir.split(/[\\/]+/).filter(Boolean).map(safe), safe(f.filename));
  const abs = path.resolve(root, rel);
  if (rel.split('/').includes('..') || !abs.startsWith(path.resolve(root) + path.sep)) throw new Error('invalid storage path');
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(`${abs}.tmp`, f.data);
  fs.renameSync(`${abs}.tmp`, abs);
  const sha = crypto.createHash('sha256').update(f.data).digest('hex');
  return (await db.query<StoredFile>(`INSERT INTO algo_files (snapshot, run_id, kind, source_id, filename, storage_path, bytes, sha256) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
    ON CONFLICT (storage_path) DO UPDATE SET snapshot = EXCLUDED.snapshot, run_id = EXCLUDED.run_id, kind = EXCLUDED.kind, source_id = EXCLUDED.source_id, filename = EXCLUDED.filename, bytes = EXCLUDED.bytes,
      sha256 = EXCLUDED.sha256, created_at = now() RETURNING id::text AS id, snapshot, kind, filename, storage_path, bytes::int AS bytes, sha256, created_at`,
    [f.snapshot ?? null, f.runId ?? null, f.kind, f.sourceId ?? null, safe(f.filename), rel, f.data.length, sha])).rows[0]!;
}

/** Raise when the content rules of a cell change, so files stored under the old rules are never served again. */
const FILE_FORMAT = 'contact-scrub-1';
export const workbookName = (snapshot: string) => `aipolicy-global-algorithm-register-${snapshot}.xlsx`;
/**
 * The Excel export of the current snapshot: the stored file if it is there, otherwise it is built now and stored.
 * (A new server has the database rows before it has the file; the first download writes it.)
 */
export async function ensureWorkbook(db: Db, o: { root?: string; rebuild?: boolean; now?: Date } = {}): Promise<StoredFile> {
  const snap = await currentSnapshot(db);
  if (!snap) throw new Error('the register has not been imported');
  const root = o.root ?? storageRoot();
  // The columns follow the completeness rule: the stored file is kept in a folder named after the hidden columns, so a
  // file written under another set of shown columns is never served (it is written again).
  const v = await computeVisibility(db, REGISTER_FIELDS);
  // FILE_FORMAT is part of the folder name too: a change to what a cell may hold (contact scrub, 4 Dec 2026) makes every
  // stored file stale, so it is written again instead of served.
  const cols = `cols-${crypto.createHash('sha256').update(`${FILE_FORMAT}|${[...v.hidden].sort().join(',')}`).digest('hex').slice(0, 12)}`;
  if (!o.rebuild) {
    const f = (await db.query<StoredFile>(`SELECT id::text AS id, snapshot, kind, filename, storage_path, bytes::int AS bytes, sha256, created_at FROM algo_files WHERE kind = 'workbook' AND snapshot = $1 AND storage_path LIKE $2 ORDER BY created_at DESC LIMIT 1`, [snap.id, `%/${cols}/%`])).rows[0];
    // A person's confirmation after the file was written changes what is public: the file is written again.
    const confirmed = (await db.query<{ at: string | null }>(`SELECT max(greatest(confirmed_at, coalesce(superseded_at, confirmed_at))) AS at FROM algo_coding_confirmations`)).rows[0]?.at;
    const fresh = !confirmed || !f || new Date(f.created_at).getTime() >= new Date(confirmed).getTime();
    if (f && fresh && resolveStored(f.storage_path, root)) return f;
  }
  const { data } = await buildWorkbook(db, snap, o.now, v);
  return storeRegisterFile(db, { relDir: `${snap.id}/${cols}`, filename: workbookName(snap.id), data, kind: 'workbook', snapshot: snap.id }, root);
}
