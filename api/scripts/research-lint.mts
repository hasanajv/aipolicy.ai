// npx tsx scripts/research-lint.mts [--dir data/research-2026-12] [--json <report.json>] [--issues]
//
// Checks every batch file of a research round against the collection rules (docs/DATA-SCIENCE-REVIEW.md, part C) and
// prints one coverage line per batch: lines, ids, countries, date range, sources with retrieval day and archived copy,
// check verdicts, rule breaks. Backfill files (one filled field per line, Track B1) are linted as such. Read-only: never changes a research file, never imports. Leads, excluded and unread
// candidate files are skipped (they are not records).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lintBatch } from '../src/modules/research-data/lint.js';

const API = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const dir = path.resolve(API, arg('--dir') ?? 'data/research-2026-12');
const SKIP = /(leads|excluded|unread|candidates|verdicts|flags)/;   // not record or field lines

const files: string[] = [];
for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
  if (!d.isDirectory()) continue;
  for (const f of fs.readdirSync(path.join(dir, d.name))) if (f.endsWith('.jsonl') && !SKIP.test(f)) files.push(path.join(d.name, f));
}
files.sort();
const blocked = fs.existsSync(path.join(dir, 'BLOCKED.md')) ? fs.readFileSync(path.join(dir, 'BLOCKED.md'), 'utf8') : '';
const report: unknown[] = [];
let totals = { lines: 0, errors: 0, warnings: 0, sources: 0, archived: 0 };
for (const f of files) {
  const lines = fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l) as Record<string, unknown>);
  const { issues, summary } = lintBatch(f, lines);
  const folder = path.dirname(f);
  const rulesFile = fs.readdirSync(path.join(dir, folder)).filter((x) => /^SEARCH-RULES/.test(x));
  const checkFile = f.replace(/\.jsonl$/, '-check.md');
  const gate = fs.existsSync(path.join(dir, checkFile)) ? (/\*\*Gate:\s*([^*]+)\*\*/.exec(fs.readFileSync(path.join(dir, checkFile), 'utf8'))?.[1]?.trim() ?? 'stated in prose') : null;
  const blockedHosts = blocked.split('\n').filter((l) => l.startsWith('- ') && l.toLowerCase().includes(folder.replace(/^p3-/, '').replace(/-/g, ' ').split(' ')[0]!)).length;
  const manifest = { ...summary, searchRules: rulesFile, checkFile: gate === null ? null : checkFile, gate, blockedHostsNoted: blockedHosts };
  report.push(process.argv.includes('--issues') ? { ...manifest, issues } : manifest);
  totals = { lines: totals.lines + summary.lines, errors: totals.errors + summary.errors, warnings: totals.warnings + summary.warnings, sources: totals.sources + summary.sources, archived: totals.archived + summary.sourcesArchived };
  console.log(`${f}: ${summary.lines} lines (${summary.withId} with id) · ${summary.countries.length} countries · dates ${summary.dateRange?.join('..') ?? '—'} · sources ${summary.sources} (retrieved ${summary.sourcesRetrieved}, archived ${summary.sourcesArchived}) · rules ${rulesFile.length ? 'yes' : 'no'} · gate ${gate ?? '—'} · ${summary.errors} errors, ${summary.warnings} warnings ${JSON.stringify(summary.byRule)}`);
}
console.log(`TOTAL ${files.length} batches · ${totals.lines} lines · ${totals.errors} errors · ${totals.warnings} warnings · sources ${totals.sources}, archived ${totals.archived}`);
const out = arg('--json');
if (out) fs.writeFileSync(path.resolve(out), JSON.stringify({ dir: path.relative(API, dir), generated_at: new Date().toISOString(), totals, batches: report }, null, 2) + '\n');
