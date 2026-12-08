// The office lookup's commands (Monday prompt of 7 Dec 2026, Phase 9 A; docs/OFFICE-LOOKUP.md).
//
//   npm run office-lookup -- build                 rebuild the institution index from the register (and the coverage notes)
//   npm run office-lookup -- templates             load api/data/office-lookup/letter-templates.json (never sets one live)
//   npm run office-lookup -- check <template> <law|translation> <passed|failed|doubt> "<by>" ["notes"]
//                                                  record one independent check; live only when both passed
//   npm run office-lookup -- merges-export <file>  the automatic merges waiting for the checker (JSON lines)
//   npm run office-lookup -- merges-import <file>  the checker's verdicts: {"id", "status": checked_same|checked_different|unclear, "by", "note"}
//   npm run office-lookup:live [-- <site file>] [--dry-run]   apply the go-live threshold (writes the site's switch file)
// Read-only on the register and Where to turn.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import { buildIndex } from '../algorithms/office-lookup/build.js';
import { loadTemplates, recordCheck } from '../algorithms/office-lookup/templates.js';
import { applyLive } from '../algorithms/office-lookup/live.js';

export async function exportMerges(db: Db, file: string) {
  const rows = (await db.query(`SELECT id, jurisdiction, variant_a, variant_b, kind FROM ofl_merges WHERE status = 'unchecked' ORDER BY kind, jurisdiction, id`)).rows;
  fs.writeFileSync(file, rows.map((r) => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : ''));
  return rows.length;
}
export async function importMergeVerdicts(db: Db, file: string) {
  let n = 0;
  for (const line of fs.readFileSync(file, 'utf8').split('\n').filter((l) => l.trim())) {
    const v = JSON.parse(line) as { id: number; status: string; by: string; note?: string };
    if (!['checked_same', 'checked_different', 'unclear'].includes(v.status) || !v.by) throw new Error(`bad verdict line: ${line.slice(0, 120)}`);
    const r = await db.query(`UPDATE ofl_merges SET status = $2, checked_by = $3, note = coalesce($4, note), checked_at = now() WHERE id = $1 AND status = 'unchecked' RETURNING body_id`, [v.id, v.status, v.by, v.note ?? null]);
    if (r.rows.length) {
      await db.query(`INSERT INTO ofl_changes (body_id, field, new, by, note) VALUES ($1, 'merge', $2::jsonb, $3, $4)`, [(r.rows[0] as any).body_id, JSON.stringify({ id: v.id, status: v.status }), v.by, v.note ?? null]);
      n++;
    }
  }
  return n;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { openDb } = await import('../open-db.js');
  const { migrate } = await import('../migrate.js');
  const url = process.env.DATABASE_URL;
  if (!url) { console.error('DATABASE_URL is required'); process.exit(2); }
  const db = await openDb(url);
  await migrate(db);
  const [cmd, ...rest] = process.argv.slice(2).filter((a) => a !== '--');
  const live = process.argv.includes('--live') || cmd === 'live';
  let out: unknown;
  if (live) {
    const file = rest.find((a) => !a.startsWith('--'));
    out = await applyLive(db, { file: file ? path.resolve(file) : undefined, dryRun: process.argv.includes('--dry-run') });
  } else if (cmd === 'build') out = await buildIndex(db, { by: 'command line' });
  else if (cmd === 'templates') out = await loadTemplates(db);
  else if (cmd === 'check') {
    const [id, kind, status, by, notes] = rest;
    if (!id || !['law', 'translation'].includes(kind!) || !['passed', 'failed', 'doubt'].includes(status!) || !by) { console.error('usage: check <template> <law|translation> <passed|failed|doubt> "<by>" ["notes"]'); process.exit(2); }
    out = await recordCheck(db, id, kind as 'law' | 'translation', { status: status as any, by, date: new Date().toISOString().slice(0, 10), notes });
  } else if (cmd === 'merges-export') out = { exported: await exportMerges(db, path.resolve(rest[0] ?? 'office-merges.jsonl')) };
  else if (cmd === 'merges-import') out = { recorded: await importMergeVerdicts(db, path.resolve(rest[0]!)) };
  else { console.error('commands: build | templates | check | merges-export | merges-import | live'); process.exit(2); }
  console.log(JSON.stringify(out, null, 1));
  await db.close();
}
