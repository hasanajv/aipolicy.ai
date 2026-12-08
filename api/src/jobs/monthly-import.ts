// The one-command monthly import (Monday prompt of 7 Dec 2026, Phase 5 step 3a; docs/HOW-MONTHLY-UPDATES-WORK.md).
//
//   npm run monthly:import [-- --dry-run] [--dir <folder>]      (on the server: bash deploy/monthly-import.sh, which
//                                                                 bash deploy/update.sh runs after every update)
//
// The monthly research session (docs/prompts/MONTHLY-RESEARCH.md) commits its checked records as data files in
// api/data/monthly/<YYYY-MM>/, with a manifest.json that lists them in the order they are loaded:
//
//   { "month": "2027-01", "steps": [
//       { "id": "enforcement-1", "importer": "research", "dataset": "enforcement", "file": "enforcement/batch-1.jsonl" },
//       { "id": "commitments-1", "importer": "commitments-tracker", "file": "commitments/batch-1.jsonl" },
//       { "id": "where-to-turn-1", "importer": "where-to-turn", "file": "where-to-turn/batch-1.jsonl" },
//       { "id": "procurement-1", "importer": "public-procurement", "file": "procurement/batch-1.jsonl" },
//       { "id": "update-launch-x", "importer": "update-article", "file": "update-articles/launch-x.json" } ] }
//
// An "update-article" step writes one "aipolicy update" article (api/src/news/update-articles.ts) from a JSON file
// { "kind", "subject_key", "publish_at"?, "hold"?, "facts" }: built from its fixed template and checked against the facts;
// passed → published, or scheduled when "publish_at" is still ahead (the news publisher releases it then); held kinds, and
// an article with a "hold" reason (the session's own doubt), wait for the owner. A step the weekly limit refuses is recorded with that reason (choose a later "publish_at" under a new id).
//
// Each file keeps its independent check beside it (batch-N-check.md / .json / .jsonl), exactly as for the research
// importers. This command loads every step that has not been loaded yet, ONCE: a step is recorded in the ledger (settings
// key monthly_import.ledger: month/id → the file's SHA-256, when, and the importer's counts) only after it succeeded, so a
// second run changes nothing. A file that was changed after it was loaded is run again; the importers skip every line
// they already hold (each line has a stable key), so only its new lines arrive. A step that fails stops the run; nothing
// of it is recorded and the next run tries it again.
//
// Decision P (owner, 2 Dec 2026) is applied by the importers themselves: a record whose check passed is published with
// the label "not yet reviewed by a person" and stays in the owner's review list; uncertain or sensitive ones are held; a
// record the checker contradicted is dropped and reported. No feature switch is changed, the platform's AI is never
// called, nothing is fetched from the web and nothing is e-mailed. No database password is ever needed by the research
// session: it only commits files; the server loads them.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';

export const MONTHLY_DIR = fileURLToPath(new URL('../../data/monthly', import.meta.url));
export const LEDGER_KEY = 'monthly_import.ledger';
export const IMPORTERS = ['research', 'commitments-tracker', 'where-to-turn', 'public-procurement', 'update-article'] as const;
type Importer = (typeof IMPORTERS)[number];
export type Step = { id: string; importer: Importer; dataset?: string; file: string };
export type MonthManifest = { month: string; steps: Step[] };
type LedgerEntry = { sha256: string; at: string; importer: string; file: string; counts: Record<string, unknown> };
type Ledger = Record<string, LedgerEntry>;

/** Every month folder with a manifest, oldest first; each manifest checked before anything is loaded. */
export function readMonths(dir = MONTHLY_DIR): { dir: string; manifest: MonthManifest }[] {
  if (!fs.existsSync(dir)) return [];
  const out: { dir: string; manifest: MonthManifest }[] = [];
  for (const name of fs.readdirSync(dir).sort()) {
    const mdir = path.join(dir, name);
    const file = path.join(mdir, 'manifest.json');
    if (!fs.statSync(mdir).isDirectory() || !fs.existsSync(file)) continue;
    const m = JSON.parse(fs.readFileSync(file, 'utf8')) as MonthManifest;
    const problems: string[] = [];
    if (!/^\d{4}-\d{2}$/.test(String(m.month ?? ''))) problems.push('"month" must be YYYY-MM');
    if (!Array.isArray(m.steps)) problems.push('"steps" must be a list');
    const ids = new Set<string>();
    for (const s of m.steps ?? []) {
      if (!s.id || ids.has(s.id)) problems.push(`step id "${s.id ?? ''}" missing or used twice`);
      ids.add(s.id);
      if (!IMPORTERS.includes(s.importer)) problems.push(`${s.id}: importer must be one of ${IMPORTERS.join(', ')}`);
      if (s.importer === 'research' && !s.dataset) problems.push(`${s.id}: a research step needs "dataset"`);
      if (!s.file || path.isAbsolute(s.file) || s.file.split(/[\\/]/).includes('..')) problems.push(`${s.id}: "file" must be a path inside the month folder`);
      else if (!fs.existsSync(path.join(mdir, s.file))) problems.push(`${s.id}: ${s.file} does not exist`);
    }
    if (problems.length) throw new Error(`${path.relative(process.cwd(), file)}:\n  ${problems.join('\n  ')}`);
    out.push({ dir: mdir, manifest: m });
  }
  return out;
}

async function readLedger(db: Db): Promise<Ledger> {
  const r = (await db.query<{ value: Ledger }>(`SELECT value FROM settings WHERE key = $1`, [LEDGER_KEY])).rows[0];
  return r?.value ?? {};
}
async function writeLedger(db: Db, ledger: Ledger) {
  await db.query(`INSERT INTO settings (key, value, updated_by, updated_at) VALUES ($1, $2::jsonb, 'monthly import', now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`, [LEDGER_KEY, JSON.stringify(ledger)]);
}

/** The importer's counts, without the per-record lists (those are in the admin panel's review lists). */
function counts(x: unknown, depth = 0): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!x || typeof x !== 'object') return out;
  for (const [k, v] of Object.entries(x as Record<string, unknown>)) {
    if (typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean' || v === null) out[k] = v;
    else if (Array.isArray(v)) out[k] = depth < 1 && v.every((e) => e && typeof e === 'object') && v.length <= 20 ? v.map((e) => counts(e, depth + 1)) : v.length;
    else if (depth < 1) out[k] = counts(v, depth + 1);
  }
  return out;
}

async function runStep(db: Db, file: string, s: Step, log: (s: string) => void): Promise<unknown> {
  switch (s.importer) {
    case 'research': {
      const { runResearchImport, RESEARCH_DATASETS } = await import('./research-import.js');
      if (!(RESEARCH_DATASETS as readonly string[]).includes(s.dataset!)) throw new Error(`${s.id}: dataset must be one of ${RESEARCH_DATASETS.join(', ')}`);
      const { results: _r, ...summary } = await runResearchImport(db, s.dataset as (typeof RESEARCH_DATASETS)[number], file, { report: false, log });
      return summary;
    }
    case 'commitments-tracker': return (await import('./commitments-tracker-import.js')).importCommitments(db, [file], { log });
    case 'where-to-turn': return (await import('./where-to-turn-import.js')).importWhereToTurn(db, [file], { log });
    case 'public-procurement': return (await import('./public-procurement-import.js')).importPublicProcurement(db, [file], { log });
    case 'update-article': {
      const { writeUpdateArticle, UPDATE_KINDS } = await import('../news/update-articles.js');
      const a = JSON.parse(fs.readFileSync(file, 'utf8')) as { kind: string; subject_key: string; publish_at?: string | null; hold?: string | null; facts: unknown };
      if (!(UPDATE_KINDS as readonly string[]).includes(a.kind) || a.kind === 'roundup') throw new Error(`${s.id}: "kind" must be one of ${UPDATE_KINDS.filter((k) => k !== 'roundup').join(', ')} (the round-up is written when the owner approves the update)`);
      if (!a.subject_key || !a.facts) throw new Error(`${s.id}: "subject_key" and "facts" are required`);
      const at = a.publish_at ? new Date(a.publish_at) : null;
      if (at && Number.isNaN(at.getTime())) throw new Error(`${s.id}: "publish_at" is not a date`);
      const r = await writeUpdateArticle(db, a.kind as never, a.subject_key, a.facts, { by: 'monthly import', scheduledFor: at, heldReason: a.hold?.trim() || null });
      const state = r.article ? (r.article.state === 'published' && at && at.getTime() > Date.now() ? 'scheduled' : r.article.state) : null;
      log(`  ${a.subject_key}: ${r.created ? state : r.skipped ?? `already written (${state})`}`);
      return { created: r.created, state, held_reason: r.article?.held_reason ?? null, skipped: r.skipped };
    }
  }
}

export type ImportReport = { loaded: { key: string; counts: Record<string, unknown> }[]; skipped: string[]; pending: string[] };

/** Loads every monthly step not yet loaded (or whose file changed since). Idempotent. */
export async function monthlyImport(db: Db, o: { dir?: string; dryRun?: boolean; log?: (s: string) => void } = {}): Promise<ImportReport> {
  const log = o.log ?? (() => {});
  const months = readMonths(o.dir ?? MONTHLY_DIR);
  const ledger = await readLedger(db);
  const report: ImportReport = { loaded: [], skipped: [], pending: [] };
  for (const { dir, manifest } of months) {
    for (const s of manifest.steps) {
      const key = `${manifest.month}/${s.id}`;
      const file = path.join(dir, s.file);
      const sha = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
      if (ledger[key]?.sha256 === sha) { report.skipped.push(key); continue; }
      if (o.dryRun) { report.pending.push(`${key}${ledger[key] ? ' (file changed since it was loaded: only its new lines would arrive)' : ''}`); continue; }
      log(`${key}: ${s.importer}${s.dataset ? ` (${s.dataset})` : ''} ← ${s.file}`);
      const result = await runStep(db, file, s, log);
      ledger[key] = { sha256: sha, at: new Date().toISOString(), importer: s.importer, file: `${manifest.month}/${s.file}`, counts: counts(result) };
      await writeLedger(db, ledger);
      report.loaded.push({ key, counts: ledger[key]!.counts });
    }
  }
  return report;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  const i = args.indexOf('--dir');
  const dir = i >= 0 ? path.resolve(args[i + 1] ?? '') : MONTHLY_DIR;
  const url = process.env.DATABASE_URL;
  if (!url) { console.error('DATABASE_URL is required'); process.exit(2); }
  process.env.AI_ENABLED = '0';   // the platform's AI stays off
  const { openDb } = await import('../open-db.js');
  const { pendingMigrations } = await import('../migrate.js');
  const db = await openDb(url);
  try {
    // The server applies migrations when it starts (bash deploy/update.sh starts it before this runs). Not migrating here
    // keeps a run that finds nothing new truly without any write.
    const pending = await pendingMigrations(db);
    if (pending.length) throw new Error(`the database has ${pending.length} migration(s) not yet applied (${pending.slice(0, 3).join(', ')}): start the server first (bash deploy/update.sh), or run npm run migrate`);
    // Monthly files build on the data baseline: before it is loaded (bash deploy/first-data.sh) nothing is imported.
    const held = (await db.query<{ n: number }>(`SELECT (SELECT count(*) FROM obs_records) + (SELECT count(*) FROM algo_systems) AS n`)).rows[0]!;
    if (!Number(held.n)) { console.log('No data loaded yet: the monthly files are loaded after the first data load (bash deploy/first-data.sh). Nothing imported.'); process.exit(0); }
    const r = await monthlyImport(db, { dir, dryRun: args.includes('--dry-run'), log: (s) => console.log(s) });
    if (args.includes('--dry-run')) console.log(r.pending.length ? `Would load:\n  ${r.pending.join('\n  ')}` : 'Nothing new to load.');
    else if (!r.loaded.length) console.log(`Nothing new to load (${r.skipped.length} monthly file(s) already loaded).`);
    else { console.log(`Loaded ${r.loaded.length} monthly file(s); ${r.skipped.length} were already loaded.`); console.log(JSON.stringify(r.loaded, null, 1)); }
  } catch (e) {
    console.error(`✗ ${(e as Error).message}`); process.exitCode = 1;
  } finally { await db.close(); }
}
