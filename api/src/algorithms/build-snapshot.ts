// Build the repository snapshot of the Global Algorithm Register from the research folder.
//
//   npm run register:build-snapshot -- "<path to research_notes/Algorithm register>" [snapshot id] [output folder]
//
// Reads <root>/<collector>/{entries.jsonl,sources.json,coverage.json,failed.json,landscape.json} for the collectors
// europe, north_america and rest_of_world, applies the merge rules of merge.ts (those of build/build_workbook.py) and
// writes api/data/algorithm-register/snapshot-<id>/: entries.jsonl.gz, sources.json, coverage.json, landscape.json,
// failed.json and manifest.json (counts, sha256 of each file, built_at). It only merges, validates and counts.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { BASELINE_SNAPSHOT, kindOf, countryName } from './constants.js';
import { validateEntry, dedupeWithinSource, toRegisterRows, type Entry, type Problem } from './merge.js';

export const COLLECTORS = ['europe', 'north_america', 'rest_of_world'];
export const DATA_DIR = fileURLToPath(new URL('../../data/algorithm-register', import.meta.url));
export const snapshotDir = (id: string, base = DATA_DIR) => path.join(base, `snapshot-${id}`);

const load = (file: string): any[] => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : []);
const sha = (b: Buffer | string) => crypto.createHash('sha256').update(b).digest('hex');
const count = <T>(xs: T[], key: (x: T) => string) => { const m: Record<string, number> = {}; for (const x of xs) m[key(x)] = (m[key(x)] ?? 0) + 1; return m; };

export function buildSnapshot(root: string, id = BASELINE_SNAPSHOT, outBase = DATA_DIR) {
  const sources: any[] = [], coverage: any[] = [], landscape: any[] = [], failed: any[] = [], problems: Problem[] = [];
  const entries: Entry[] = [];
  const skipped: Record<string, number> = {};
  let read = 0, missing = 0, workbookRows = 0;
  for (const c of COLLECTORS) {
    const d = path.join(root, c);
    for (const s of load(path.join(d, 'sources.json'))) {
      if (sources.some((x) => x.id === s.id)) continue;      // a source taken by two collectors is used once: the first collector wins
      sources.push({ ...s, collector: c, kind: kindOf(s.id) });
    }
    const owned = new Set(sources.filter((s) => s.collector === c).map((s) => s.id));
    for (const f of load(path.join(d, 'failed.json'))) failed.push({ ...f, collector: c });
    for (const r of load(path.join(d, 'coverage.json'))) coverage.push({ ...r, collector: c });
    for (const r of load(path.join(d, 'landscape.json'))) landscape.push(r);
    const p = path.join(d, 'entries.jsonl');
    if (!fs.existsSync(p)) continue;
    fs.readFileSync(p, 'utf8').split('\n').forEach((line, n) => {
      line = line.trim();
      if (!line) return;
      let raw: any;
      try { raw = JSON.parse(line); } catch (e) { problems.push({ source_id: c, source_record_id: String(n + 1), problem: `bad JSON: ${(e as Error).message}` }); return; }
      read++;
      if (!owned.has(raw.source_id)) { skipped[raw.source_id] = (skipped[raw.source_id] ?? 0) + 1; return; }
      const e = validateEntry(raw, problems);
      if (!e) { missing++; return; }
      if (!sources.some((s) => s.id === e.source_id)) problems.push({ source_id: e.source_id, source_record_id: e.source_record_id, problem: 'source not in sources.json' });
      entries.push(e);
    });
  }
  const { kept, dropped } = dedupeWithinSource(entries);
  const rows = toRegisterRows(kept);
  // The sequential id of the Excel deliverable (row order), kept only so a row can be traced back to that file.
  rows.forEach((r) => { r.workbook_id = `AR-${String(++workbookRows).padStart(6, '0')}`; });
  const ids = new Set(rows.map((r) => r.id));
  if (ids.size !== rows.length) throw new Error('two rows share a stable id: lengthen the id in merge.ts stableId()');

  const out = snapshotDir(id, outBase);
  fs.mkdirSync(out, { recursive: true });
  const files: Record<string, { bytes: number; sha256: string }> = {};
  const write = (name: string, data: Buffer | string) => { fs.writeFileSync(path.join(out, name), data); const b = Buffer.isBuffer(data) ? data : Buffer.from(data); files[name] = { bytes: b.length, sha256: sha(b) }; };
  const jsonl = rows.map((r) => JSON.stringify(r)).join('\n') + '\n';
  write('entries.jsonl.gz', zlib.gzipSync(Buffer.from(jsonl, 'utf8'), { level: 9 }));
  write('sources.json', JSON.stringify(sources, null, 1) + '\n');
  write('coverage.json', JSON.stringify(coverage, null, 1) + '\n');
  write('landscape.json', JSON.stringify(landscape, null, 1) + '\n');
  write('failed.json', JSON.stringify(failed, null, 1) + '\n');
  const ingested = sources.filter((s) => s.ingested);
  const manifest = {
    snapshot: id, built_at: new Date().toISOString(), built_by: 'npm run register:build-snapshot',
    data_as_of: rows.reduce((m, r) => (r.retrieved_at! > m ? r.retrieved_at! : m), ''),
    entries_sha256_uncompressed: sha(jsonl),
    counts: {
      rows_read: read, rows: rows.length, countries: new Set(rows.map((r) => r.jurisdiction)).size, sources: sources.length, sources_ingested: ingested.length,
      coverage: coverage.length, landscape: landscape.length, failed: failed.length, possible_duplicates: rows.filter((r) => r.possible_duplicate_of).length,
      dropped_missing_required: missing, dropped_duplicate_within_source: dropped, skipped_second_copy_of_source: skipped, validation_notes: problems.length,
      by_kind: count(rows, (r) => r.kind), by_source: count(rows, (r) => r.source_id), by_country: count(rows, (r) => r.jurisdiction!),
    },
    country_names: Object.fromEntries([...new Set(rows.map((r) => r.jurisdiction!))].sort().map((c) => [c, countryName(c)])),
    validation_notes: problems.slice(0, 300),
    files,
  };
  fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 1) + '\n');
  return { out, manifest, rows };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const [root, id, outBase] = process.argv.slice(2);
  if (!root || !fs.existsSync(path.join(root, 'SPEC.md'))) {
    console.error('Usage: npm run register:build-snapshot -- "<path to the research folder: research_notes/Algorithm register>" [snapshot id] [output folder]');
    process.exit(1);
  }
  const { out, manifest } = buildSnapshot(path.resolve(root), id || BASELINE_SNAPSHOT, outBase ? path.resolve(outBase) : DATA_DIR);
  const { by_source: _s, by_country: _c, ...counts } = manifest.counts;
  console.log(`Snapshot ${manifest.snapshot} written to ${out}`);
  console.log(JSON.stringify(counts, null, 1));
}
