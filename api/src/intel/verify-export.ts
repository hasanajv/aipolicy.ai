// Verification results as a file: export the runs of one database, load them into another.
//
// The results of verifying a research snapshot must not stay in the database they were produced in. The export holds the
// run, every source check (without the retrieved text, which stays in application storage) and every decision, keyed by
// the stable key each snapshot proposal carries in extras.snapshot.key. The import recreates them after the snapshot
// import, as the same runs with their original identifiers and timestamps. Importing twice changes nothing.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import { SNAPSHOT_ID } from './snapshot.js';

export const VERIFICATION_FORMAT = 'aipolicy-hub-verification/1';
export const BASELINE_FILE = fileURLToPath(new URL(`../../data/snapshot-${SNAPSHOT_ID}/verification/baseline-${SNAPSHOT_ID}.json`, import.meta.url));
const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);

const CHECK_COLS = ['url', 'final_url', 'source_role', 'source_tier', 'country', 'method', 'http_status', 'access', 'content_retrieved', 'mime', 'bytes', 'sha256', 'page_title', 'language', 'evidence_path', 'text_chars',
  'document_identified', 'claims', 'outcome', 'outcome_reason', 'process', 'ai_model'] as const;
const DECISION_COLS = ['outcome', 'confidence_existence', 'confidence_status', 'confidence_implementation', 'supported_fields', 'unresolved_fields', 'contradictions', 'proposed_corrections', 'summary', 'needs_human_review', 'decided_by'] as const;

export interface VerificationFile {
  format: string; snapshot: string; exported_at: string; note: string;
  runs: Record<string, unknown>[]; source_checks: Record<string, unknown>[]; record_verifications: Record<string, unknown>[];
}

/** Everything the given runs produced (all finished runs when none is named), for proposals that carry a snapshot key. */
export async function exportVerification(db: Db, runIds?: string[]): Promise<VerificationFile> {
  const runs = (await db.query<any>(`SELECT id, kind, label, period, status, scope, progress, stats, error, requested_by, engine, created_at, started_at, finished_at FROM intel_verification_runs
    WHERE ${runIds?.length ? 'id = ANY($1::uuid[])' : `status IN ('completed','partial') AND $1::uuid[] IS NULL`} ORDER BY created_at`, [runIds?.length ? runIds : null])).rows;
  const ids = runs.map((r) => r.id);
  const checks = (await db.query<any>(`SELECT c.*, p.extras->'snapshot'->>'key' AS subject_key FROM intel_source_checks c LEFT JOIN intel_proposals p ON p.id = c.proposal_id WHERE c.run_id = ANY($1::uuid[]) ORDER BY c.id`, [ids])).rows;
  const decisions = (await db.query<any>(`SELECT v.*, p.extras->'snapshot'->>'key' AS subject_key FROM intel_record_verifications v JOIN intel_proposals p ON p.id = v.proposal_id WHERE v.run_id = ANY($1::uuid[]) ORDER BY v.id`, [ids])).rows;
  return {
    format: VERIFICATION_FORMAT, snapshot: SNAPSHOT_ID, exported_at: new Date().toISOString(),
    note: 'Source checks and verification decisions for the research snapshot. Each check row describes a check that was performed; the retrieved text is kept in application storage (evidence_path) and is not part of this file.',
    runs: runs.map((r) => ({ ...r, created_at: iso(r.created_at), started_at: iso(r.started_at), finished_at: iso(r.finished_at) })),
    source_checks: checks.map((c) => ({ ref: Number(c.id), run_id: c.run_id, subject_key: c.subject_key ?? null, checked_at: iso(c.checked_at), ...Object.fromEntries(CHECK_COLS.map((k) => [k, c[k]])) })),
    record_verifications: decisions.filter((v) => v.subject_key).map((v) => ({ run_id: v.run_id, subject_key: v.subject_key, created_at: iso(v.created_at), check_refs: (v.check_ids ?? []).map(Number), ...Object.fromEntries(DECISION_COLS.map((k) => [k, v[k]])) })),
  };
}

export interface ImportResult { runs: number; skippedRuns: number; checks: number; decisions: number; unmatched: string[] }
/** Load an export. A run that already exists (same id) is left exactly as it is, so this can be run any number of times. */
export async function importVerification(db: Db, file: string | VerificationFile = BASELINE_FILE, opts: { log?: (line: string) => void } = {}): Promise<ImportResult> {
  const data: VerificationFile = typeof file === 'string' ? JSON.parse(fs.readFileSync(file, 'utf8')) : file;
  if (data.format !== VERIFICATION_FORMAT) throw new Error(`not a verification export (format "${data.format}")`);
  const out: ImportResult = { runs: 0, skippedRuns: 0, checks: 0, decisions: 0, unmatched: [] };
  const byKey = new Map((await db.query<{ id: string; k: string }>(`SELECT id, extras->'snapshot'->>'key' AS k FROM intel_proposals WHERE extras->'snapshot'->>'key' IS NOT NULL`)).rows.map((r) => [r.k, r.id]));
  for (const run of data.runs as any[]) {
    if ((await db.query(`SELECT 1 FROM intel_verification_runs WHERE id = $1`, [run.id])).rows.length) { out.skippedRuns++; continue; }
    await db.transaction(async (tx) => {
      await tx.query(`INSERT INTO intel_verification_runs (id, kind, label, period, status, scope, progress, stats, error, requested_by, engine, created_at, started_at, finished_at) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8::jsonb,$9,$10,$11,$12,$13,$14)`,
        [run.id, run.kind, run.label, run.period ?? null, run.status, JSON.stringify(run.scope ?? {}), JSON.stringify(run.progress ?? {}), JSON.stringify(run.stats ?? {}), run.error ?? null, run.requested_by, run.engine ?? null, run.created_at, run.started_at, run.finished_at]);
      const idOf = new Map<number, number>();
      for (const c of (data.source_checks as any[]).filter((x) => x.run_id === run.id)) {
        const proposal = c.subject_key ? byKey.get(c.subject_key) ?? null : null;
        if (c.subject_key && !proposal && !out.unmatched.includes(c.subject_key)) out.unmatched.push(c.subject_key);
        const cols = ['run_id', 'proposal_id', 'checked_at', ...CHECK_COLS];
        const vals = [run.id, proposal, c.checked_at, ...CHECK_COLS.map((k) => (k === 'claims' ? JSON.stringify(c[k] ?? []) : c[k] ?? null))];
        const row = (await tx.query<{ id: number }>(`INSERT INTO intel_source_checks (${cols.join(', ')}) VALUES (${cols.map((k, i) => `$${i + 1}${k === 'claims' ? '::jsonb' : ''}`).join(',')}) RETURNING id`, vals)).rows[0]!;
        idOf.set(Number(c.ref), Number(row.id));
        out.checks++;
      }
      for (const v of (data.record_verifications as any[]).filter((x) => x.run_id === run.id)) {
        const proposal = byKey.get(v.subject_key);
        if (!proposal) { if (!out.unmatched.includes(v.subject_key)) out.unmatched.push(v.subject_key); continue; }
        await tx.query(`INSERT INTO intel_record_verifications (run_id, proposal_id, outcome, confidence_existence, confidence_status, confidence_implementation, check_ids, supported_fields, unresolved_fields, contradictions, proposed_corrections, summary, needs_human_review, decided_by, created_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7::bigint[],$8::text[],$9::text[],$10::jsonb,$11::jsonb,$12,$13,$14,$15)`,
          [run.id, proposal, v.outcome, v.confidence_existence, v.confidence_status, v.confidence_implementation, (v.check_refs as number[]).map((r) => idOf.get(r)).filter((x) => x != null), v.supported_fields ?? [], v.unresolved_fields ?? [],
            JSON.stringify(v.contradictions ?? []), JSON.stringify(v.proposed_corrections ?? {}), v.summary ?? null, v.needs_human_review, v.decided_by, v.created_at]);
        await tx.query(`UPDATE intel_proposals SET verification_outcome = $2, verification_at = $3 WHERE id = $1 AND (verification_at IS NULL OR verification_at <= $3)`, [proposal, v.outcome, v.created_at]);
        out.decisions++;
      }
    });
    out.runs++;
  }
  opts.log?.(`Verification import: ${out.runs} run(s) loaded (${out.checks} source checks, ${out.decisions} decisions); ${out.skippedRuns} run(s) already present${out.unmatched.length ? `; ${out.unmatched.length} snapshot key(s) not found in this database` : ''}.`);
  return out;
}

// CLI: npm run hub:export-verification [-- <run id> …] [--out <file>]   ·   npm run hub:import-verification [-- <file>]
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const [cmd, ...rest] = process.argv.slice(2);
  const { loadConfig } = await import('../config.js');
  const { openDb } = await import('../open-db.js');
  const db = await openDb(loadConfig().databaseUrl);
  try {
    if (cmd === 'export') {
      const o = rest.indexOf('--out');
      const target = path.resolve(o >= 0 ? rest[o + 1]! : BASELINE_FILE);
      const data = await exportVerification(db, rest.filter((a, i) => /^[0-9a-f-]{36}$/.test(a) && i !== o + 1));
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, `${JSON.stringify(data, null, 1)}\n`);
      console.log(`Wrote ${target}: ${data.runs.length} run(s), ${data.source_checks.length} source checks, ${data.record_verifications.length} decisions.`);
    } else if (cmd === 'import') await importVerification(db, rest[0] ? path.resolve(rest[0]) : BASELINE_FILE, { log: console.log });
    else console.log('usage: verify-export.ts export [<run id> …] [--out <file>] | import [<file>]');
  } finally { await db.close(); }
}
