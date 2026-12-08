// Risk profiles: the independent link check (Monday prompt of 7 Dec 2026, Phase 8 A2; docs/IN-NUMBERS.md §4).
//
//   npm run risk-profiles -- status                    every risk: links, checked, error rate, live or why not
//   npm run risk-profiles -- sample <file.jsonl>       the checker's sample: >= 20% of each risk's links, spread over the
//                                                      steps, plus every link behind a gap figure (only unchecked links)
//   npm run risk-profiles -- live [--dry-run]           writes site/src/content/risk-profiles-live.json: the profiles that
//                                                      passed their gate (the switch riskProfiles of the site follows it)
//   npm run risk-profiles -- import <file.jsonl> "<checker>"   the verdicts: one line {risk, record_key, verdict, note}
//                                                      (verdict ok | wrong | unclear); kept forever, the latest counts
// The checker (Fable 5.2) reads each record against the risk's definition and says whether the record addresses the
// risk. Unclear links are left out, never guessed. No AI runs on the platform.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import { checkSample, profiles, recordCheck } from '../modules/numbers/risk-profiles.js';
import { TOPIC_INDEX } from '../modules/observatories/taxonomy.js';

export async function exportSample(db: Db, file: string) {
  const xs = await checkSample(db);
  fs.writeFileSync(file, xs.map((l) => JSON.stringify({ risk: l.risk, risk_label: TOPIC_INDEX.get(l.risk)?.label, risk_definition: TOPIC_INDEX.get(l.risk)?.definition, step: l.step,
    record_key: l.record_key, dataset: l.dataset, public_id: l.public_id, title: l.title, country: l.country, basis: l.basis, verdict: null, note: null })).join('\n') + (xs.length ? '\n' : ''));
  return { exported: xs.length, file };
}
export async function importVerdicts(db: Db, file: string, checker: string) {
  let recorded = 0; const errors: string[] = [];
  for (const [i, line] of fs.readFileSync(file, 'utf8').split('\n').entries()) {
    if (!line.trim()) continue;
    const x = JSON.parse(line);
    if (!x.verdict) continue;
    try { await recordCheck(db, { risk: x.risk, record_key: x.record_key, verdict: x.verdict, note: x.note ?? null }, { name: checker, kind: 'independent_check' }); recorded++; }
    catch (e) { errors.push(`line ${i + 1}: ${(e as Error).message}`); }
  }
  return { recorded, errors };
}

export const LIVE_FILE = fileURLToPath(new URL('../../../site/src/content/risk-profiles-live.json', import.meta.url));
export async function writeLive(db: Db, o: { dryRun?: boolean; file?: string } = {}) {
  const { statuses } = await profiles(db);
  const risks = statuses.filter((s) => s.live).map((s) => ({ risk: s.risk, label: s.label }));
  const body = { _note: 'Written by `npm run risk-profiles -- live` (api/src/jobs/risk-profiles.ts): the risk profiles of the AI Safety & Risk Observatory that passed their gate (two chain steps with records, at least 20% of links checked, under 10% wrong). Empty before. features.json "riskProfiles" is on exactly while `risks` has an entry (onWhenData). Do not edit by hand.',
    data_date: risks.length ? new Date().toISOString().slice(0, 10) : null, risks };
  if (!o.dryRun) fs.writeFileSync(o.file ?? LIVE_FILE, JSON.stringify(body, null, 1) + '\n');
  return { live: risks.length, risks: risks.map((r) => r.risk), not_live: statuses.filter((s) => !s.live).map((s) => ({ risk: s.risk, reasons: s.reasons })) };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { openDb } = await import('../open-db.js');
  const { migrate } = await import('../migrate.js');
  const url = process.env.DATABASE_URL;
  if (!url) { console.error('DATABASE_URL is required'); process.exit(2); }
  const db = await openDb(url);
  await migrate(db);
  const [cmd, ...rest] = process.argv.slice(2).filter((a) => a !== '--');
  let out: unknown;
  if (cmd === 'status') out = (await profiles(db)).statuses.map(({ per_step, ...s }) => ({ ...s, per_step }));
  else if (cmd === 'sample') out = await exportSample(db, path.resolve(rest[0] ?? 'risk-profile-sample.jsonl'));
  else if (cmd === 'live') out = await writeLive(db, { dryRun: process.argv.includes('--dry-run') });
  else if (cmd === 'import' && rest[0] && rest[1]) out = await importVerdicts(db, path.resolve(rest[0]), rest[1]);
  else { console.error('commands: status | sample <file> | import <file> "<checker>" | live [--dry-run]'); process.exit(2); }
  console.log(JSON.stringify(out, null, 1));
  await db.close();
}
