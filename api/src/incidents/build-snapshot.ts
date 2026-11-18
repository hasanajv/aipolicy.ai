// Build the repository snapshot of the AI Incident Map from the research folder.
//
//   npm run incidents:build-snapshot -- "<path to research_notes/Incident map>" [snapshot id] [output folder]
//
// Reads <root>/<collector>/cases.jsonl for the collectors of constants.ts, validates every row against the data
// specification (validate.ts) and writes api/data/incident-map/snapshot-<id>/: cases.json.gz (the valid cases),
// validation-report.json (every skipped row with its reasons, every warning, duplicates), demo-cases.json (a few
// decided cases and up to two that were not upheld, used only as sample data by the admin panel's demo build) and manifest.json (counts, sha256 of each
// file). Safe to run again while the collectors are still writing: an invalid or half-written line is skipped and
// reported, never fatal. An optional <root>/build/hold.json ([{ key, reason }]) is copied into the snapshot (hold.json) and
// onto its cases (hold_reason): those cases stay in review whatever import flag is used. Helper fields the collectors
// leave on a row or a source (for example raw_extract) are not part of the specification and are not copied. One case per key: within a collector the last line with a key wins (an appended correction);
// across collectors the first collector in the list wins.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { COLLECTORS, SNAPSHOT_ID, STATUS_GROUPS, FEED_SEEDS, DEFAULT_KEYWORDS, adminMeta, countryName, statusGroupOf } from './constants.js';
import { validateCase, type CaseRow } from './validate.js';

export const DATA_DIR = fileURLToPath(new URL('../../data/incident-map', import.meta.url));
export const snapshotDir = (id: string, base = DATA_DIR) => path.join(base, `snapshot-${id}`);
const sha = (b: Buffer | string) => crypto.createHash('sha256').update(b).digest('hex');
const count = <T>(xs: T[], key: (x: T) => string) => { const m: Record<string, number> = {}; for (const x of xs) m[key(x)] = (m[key(x)] ?? 0) + 1; return Object.fromEntries(Object.entries(m).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))); };
const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim();

export interface ReportRow { collector: string; line: number; key: string | null; errors?: string[]; warnings?: string[]; note?: string }
/** Would this case be published by `import --publish-established` (preview and demo databases only)? */
export const isEstablishedForPreview = (c: Pick<CaseRow, 'evidence_grade' | 'collector_confidence' | 'legal_status'>) =>
  c.evidence_grade === 'A' && c.collector_confidence === 'high' && statusGroupOf(c.legal_status) === 'established';

export function buildSnapshot(root: string, id = SNAPSHOT_ID, outBase = DATA_DIR, now = new Date()) {
  const cases = new Map<string, CaseRow>();
  const skipped: ReportRow[] = [], warned: ReportRow[] = [], duplicates: ReportRow[] = [];
  const perCollector: Record<string, { file: boolean; lines: number; valid: number; skipped: number; duplicates: number }> = {};
  for (const c of COLLECTORS) {
    const stat = (perCollector[c] = { file: false as boolean, lines: 0, valid: 0, skipped: 0, duplicates: 0 });
    const p = path.join(root, c, 'cases.jsonl');
    if (!fs.existsSync(p)) continue;
    stat.file = true;
    const own = new Map<string, CaseRow>();
    fs.readFileSync(p, 'utf8').split('\n').forEach((line, n) => {
      line = line.trim();
      if (!line) return;
      stat.lines++;
      let raw: unknown;
      try { raw = JSON.parse(line); } catch (e) { stat.skipped++; skipped.push({ collector: c, line: n + 1, key: null, errors: [`bad JSON: ${(e as Error).message.slice(0, 120)}`] }); return; }
      const v = validateCase(raw, c);
      const key = v.case?.key ?? (typeof (raw as any)?.key === 'string' ? (raw as any).key.slice(0, 120) : null);
      if (!v.case) { stat.skipped++; skipped.push({ collector: c, line: n + 1, key, errors: v.errors, ...(v.warnings.length ? { warnings: v.warnings } : {}) }); return; }
      if (v.warnings.length) warned.push({ collector: c, line: n + 1, key, warnings: v.warnings });
      if (own.has(v.case.key)) { stat.duplicates++; duplicates.push({ collector: c, line: n + 1, key, note: 'the same key appears earlier in this file: this later line is used' }); }
      own.set(v.case.key, v.case);
    });
    for (const [key, row] of own) {
      if (cases.has(key)) { stat.duplicates++; duplicates.push({ collector: c, line: 0, key, note: `already collected by ${cases.get(key)!.collector}: that case is used` }); continue; }
      cases.set(key, row);
      stat.valid++;
    }
  }
  const rows = [...cases.values()].sort((a, b) => a.key.localeCompare(b.key));
  // The hold list: cases that must wait for an editorial decision, even in the preview.
  const hold: { key: string; reason: string }[] = [], holdProblems: string[] = [];
  const holdFile = path.join(root, 'build', 'hold.json');
  if (fs.existsSync(holdFile)) {
    try {
      const raw = JSON.parse(fs.readFileSync(holdFile, 'utf8'));
      for (const h of Array.isArray(raw) ? raw : []) {
        const key = typeof h?.key === 'string' ? h.key.trim() : '';
        if (!key) { holdProblems.push('an entry without a key was ignored'); continue; }
        const row = cases.get(key);
        if (!row) { holdProblems.push(`"${key.slice(0, 80)}" is not the key of a case in this snapshot`); continue; }
        if (hold.some((x) => x.key === key)) continue;
        const reason = (typeof h.reason === 'string' && h.reason.trim() ? h.reason.trim() : 'No reason given').slice(0, 1000);
        row.hold_reason = reason;
        hold.push({ key, reason });
      }
    } catch (e) { holdProblems.push(`build/hold.json could not be read: ${(e as Error).message.slice(0, 120)}`); }
  }
  const ids = new Map<string, string>();
  for (const r of rows) { if (ids.has(r.id)) throw new Error(`two keys share the id ${r.id} (${ids.get(r.id)} and ${r.key}): lengthen publicId() in validate.ts`); ids.set(r.id, r.key); }
  // Not removed, only pointed out for the reviewers: two keys that may describe the same course of events.
  const possible: { a: string; b: string; why: string }[] = [];
  const seen = new Map<string, CaseRow>();
  for (const r of rows) {
    const k = `${r.country}|${norm(r.deployer)}|${r.system_type}`;
    if (seen.has(k)) possible.push({ a: seen.get(k)!.key, b: r.key, why: 'same country, organisation and type of system' }); else seen.set(k, r);
  }
  // Sample data for the admin demo build: decided cases with an official document (real cases, facts as collected).
  // Two cases of the group "not upheld" are added when the research files have them, so the demo shows all four groups.
  const bySources = (a: CaseRow, b: CaseRow) => b.sources.length - a.sources.length || a.key.localeCompare(b.key);
  const demo = [...rows.filter((r) => !r.hold_reason && r.evidence_grade === 'A' && statusGroupOf(r.legal_status) === 'established').sort(bySources).slice(0, 10),
    ...rows.filter((r) => !r.hold_reason && r.evidence_grade !== 'C' && statusGroupOf(r.legal_status) === 'not_upheld').sort(bySources).slice(0, 2)];

  const out = snapshotDir(id, outBase);
  fs.mkdirSync(out, { recursive: true });
  const files: Record<string, { bytes: number; sha256: string }> = {};
  const write = (name: string, data: Buffer | string) => { fs.writeFileSync(path.join(out, name), data); const b = Buffer.isBuffer(data) ? data : Buffer.from(data); files[name] = { bytes: b.length, sha256: sha(b) }; };
  const json = JSON.stringify(rows);
  write('cases.json.gz', zlib.gzipSync(Buffer.from(json, 'utf8'), { level: 9 }));
  write('validation-report.json', JSON.stringify({ snapshot: id, built_at: now.toISOString(), collectors: perCollector, skipped, warnings: warned, duplicates, possible_duplicates: possible, hold_list_problems: holdProblems }, null, 1) + '\n');
  write('hold.json', JSON.stringify(hold, null, 1) + '\n');
  write('demo-cases.json', JSON.stringify(demo, null, 1) + '\n');
  write('demo-meta.json', JSON.stringify({ ...adminMeta(), feeds: FEED_SEEDS, keywords: DEFAULT_KEYWORDS, country_names: Object.fromEntries([...new Set(demo.map((r) => r.country))].map((c) => [c, countryName(c)])) }, null, 1) + '\n');
  const retrieved = rows.flatMap((r) => r.sources.map((s) => s.retrieved_at)).filter((x): x is string => !!x).sort();
  const manifest = {
    snapshot: id, built_at: now.toISOString(), built_by: 'npm run incidents:build-snapshot', data_as_of: retrieved.at(-1) ?? now.toISOString(), cases_sha256_uncompressed: sha(json),
    counts: {
      lines_read: Object.values(perCollector).reduce((n, c) => n + c.lines, 0), cases: rows.length, skipped_invalid: skipped.length, duplicates_by_key: duplicates.length, cases_with_warnings: warned.length,
      possible_duplicates: possible.length, countries: new Set(rows.map((r) => r.country)).size, sources: rows.reduce((n, r) => n + r.sources.length, 0), with_point: rows.filter((r) => r.lat != null).length,
      held_for_editorial_decision: hold.length, hold_list_problems: holdProblems.length,
      would_publish_with_publish_established: rows.filter((r) => !r.hold_reason && isEstablishedForPreview(r)).length,
      by_collector: Object.fromEntries(Object.entries(perCollector).map(([c, s]) => [c, s.valid])), by_status_group: Object.fromEntries(STATUS_GROUPS.map((g) => [g.code, rows.filter((r) => statusGroupOf(r.legal_status) === g.code).length])),
      by_legal_status: count(rows, (r) => r.legal_status), by_evidence_grade: count(rows, (r) => r.evidence_grade), by_confidence: count(rows, (r) => r.collector_confidence ?? 'not_stated'), by_sector: count(rows, (r) => r.sector),
      by_country: count(rows, (r) => r.country),
    },
    collectors_without_file: Object.entries(perCollector).filter(([, s]) => !s.file).map(([c]) => c),
    country_names: Object.fromEntries([...new Set(rows.map((r) => r.country))].sort().map((c) => [c, countryName(c)])),
    files,
  };
  fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 1) + '\n');
  return { out, manifest, rows, skipped, warnings: warned, duplicates, possible, hold, holdProblems };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const [root, id, outBase] = process.argv.slice(2);
  if (!root || !fs.existsSync(path.join(root, 'SPEC.md'))) {
    console.error('Usage: npm run incidents:build-snapshot -- "<path to the research folder: research_notes/Incident map>" [snapshot id] [output folder]');
    process.exit(1);
  }
  const r = buildSnapshot(path.resolve(root), id || SNAPSHOT_ID, outBase ? path.resolve(outBase) : DATA_DIR);
  const { by_country: _c, ...counts } = r.manifest.counts;
  console.log(`AI Incident Map: snapshot ${r.manifest.snapshot} written to ${r.out}`);
  console.log(JSON.stringify(counts, null, 1));
  if (r.manifest.collectors_without_file.length) console.log(`No cases.jsonl yet from: ${r.manifest.collectors_without_file.join(', ')}`);
  for (const s of r.skipped.slice(0, 40)) console.log(`  SKIPPED ${s.collector} line ${s.line}${s.key ? ` (${s.key})` : ''}: ${s.errors!.join('; ')}`);
  if (r.skipped.length > 40) console.log(`  … and ${r.skipped.length - 40} more skipped rows: see validation-report.json`);
  if (r.hold.length || r.holdProblems.length) console.log(`  Hold list: ${r.hold.length} cases held for an editorial decision${r.holdProblems.length ? `; ${r.holdProblems.length} entries ignored: ${r.holdProblems.slice(0, 5).join('; ')}` : ''}`);
  if (r.warnings.length) console.log(`  ${r.warnings.length} cases have warnings (kept): see validation-report.json`);
}
