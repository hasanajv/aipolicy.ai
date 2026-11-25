// Publishes the research snapshot in the Intelligence Hub, each record with its real verification label.
//
//   npm run hub:publish-snapshot            (after hub:import-snapshot and hub:import-verification)
//
// What is published: every snapshot proposal still awaiting a decision, EXCEPT those a source check contradicted or
// showed to be outdated, those named in HOLD (reported instruments for which no primary evidence was found), and those
// the source audit of 24 November 2026 held (data/snapshot-2026-11/verification/source-audit-2026-11-24.json). Those
// stay in the review queue for an editor. Publishing does not claim verification: a record whose sources were not read
// is shown as "not verified against the primary source", and "last verified" is set only where a check verified it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import { applyProposal, mergeRecords } from './records.js';
import { SNAPSHOT_ID } from './snapshot.js';
import { applyLawAudit } from '../jobs/accuracy-audit-2026-11-26.js';

const ACTOR = `Snapshot ${SNAPSHOT_ID} publication`;
const HELD_OUTCOMES = ['contradicted', 'outdated'];
/** Reported instruments with no primary evidence (first verification run, November 2026; docs/HUB-VERIFICATION.md): country + title pattern. */
const HOLD: { country: string; title: RegExp }[] = [{ country: 'IR', title: /law/i }];
const VERIFIED = ['verified_primary', 'verified_multiple'];

/**
 * Rows held by the source audit of 24 November 2026 (reports/SOURCE-AUDIT-LAW-2026-11-24.md): every snapshot row whose
 * key facts were not found in a credible, working source. Listed by their stable snapshot key, so a fresh import and
 * publication leave them as pending proposals for an editor instead of publishing them again.
 */
export const SOURCE_AUDIT_FILE = fileURLToPath(new URL('../../data/snapshot-2026-11/verification/source-audit-2026-11-24.json', import.meta.url));
export interface AuditHold { key: string; target_type: 'record' | 'institution'; country: string; title: string; class: string; reason: string }
let auditHolds: Map<string, AuditHold> | null = null;
export function sourceAuditHolds(file = SOURCE_AUDIT_FILE): Map<string, AuditHold> {
  if (file === SOURCE_AUDIT_FILE && auditHolds) return auditHolds;
  const list: AuditHold[] = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')).holds ?? [] : [];
  const m = new Map(list.map((h) => [h.key, h]));
  if (file === SOURCE_AUDIT_FILE) auditHolds = m;
  return m;
}
/** Why a snapshot proposal is held for an editor instead of published, or null. Pure apart from reading the audit file. */
export function holdReason(p: { target_type: string; kind: string | null; country: string | null; title: string; verification_outcome: string | null; key?: string | null }): string | null {
  if (HELD_OUTCOMES.includes(p.verification_outcome ?? '')) return `source check: ${p.verification_outcome}`;
  if (p.target_type === 'record' && p.kind === 'legal' && HOLD.some((h) => h.country === p.country && h.title.test(p.title))) return 'reported only: no primary evidence found';
  const a = p.key ? sourceAuditHolds().get(p.key) : undefined;
  if (a) return `source audit 2026-11-24: ${a.class}`;
  return null;
}

/**
 * Records the final audit of 25 November 2026 found published twice (data/snapshot-2026-11/verification/
 * final-audit-2026-11-25.json, "merges"): after publication the second record is merged into the first by the Hub's
 * own merge (records.ts mergeRecords: its sources and developments move, it is archived with a pointer, so its address
 * forwards to the kept record). Never a deletion. Idempotent: a record already merged is left alone.
 */
export const FINAL_AUDIT_FILE = fileURLToPath(new URL('../../data/snapshot-2026-11/verification/final-audit-2026-11-25.json', import.meta.url));
export interface SnapshotMerge { drop: string; keep: string; reason: string }
export function snapshotMerges(file = FINAL_AUDIT_FILE): SnapshotMerge[] {
  return fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, 'utf8')).merges ?? []) : [];
}
export async function applySnapshotMerges(db: Db, actor = ACTOR, merges = snapshotMerges()): Promise<{ drop: string; keep: string; dropped_id: string; kept_id: string }[]> {
  const done: { drop: string; keep: string; dropped_id: string; kept_id: string }[] = [];
  const idOf = async (key: string) => (await db.query<{ id: string; state: string; merged_into: string | null }>(`SELECT r.id::text AS id, r.state, r.merged_into::text AS merged_into FROM intel_proposals p
    JOIN intel_records r ON r.id::text = p.target_id::text WHERE p.extras->'snapshot'->>'key' = $1 AND p.status = 'approved' AND r.deleted_at IS NULL ORDER BY p.decided_at DESC NULLS LAST LIMIT 1`, [key])).rows[0];
  for (const m of merges) {
    const drop = await idOf(m.drop), keep = await idOf(m.keep);
    if (!drop || !keep || drop.merged_into || keep.merged_into || keep.state !== 'published' || drop.id === keep.id) continue;
    await db.transaction((tx) => mergeRecords(tx, keep.id, drop.id, actor, m.reason));
    done.push({ drop: m.drop, keep: m.keep, dropped_id: drop.id, kept_id: keep.id });
  }
  return done;
}

export interface PublishResult { published: { records: number; institutions: number }; held: { title: string; country: string | null; reason: string }[]; failed: { title: string; error: string }[] }

export async function publishSnapshot(db: Db, opts: { log?: (line: string) => void } = {}): Promise<PublishResult> {
  const out: PublishResult = { published: { records: 0, institutions: 0 }, held: [], failed: [] };
  // Institutions first, so records link to them instead of creating duplicates.
  const rows = (await db.query<any>(`SELECT id, target_type, country, kind, title, verification_outcome, verification_at, extras->'snapshot'->>'key' AS key FROM intel_proposals
    WHERE status = 'pending' AND extras->'snapshot'->>'id' = $1 ORDER BY (target_type = 'institution') DESC, created_at, id`, [SNAPSHOT_ID])).rows;
  for (const p of rows) {
    const reason = holdReason(p);
    if (reason) { out.held.push({ title: p.title, country: p.country, reason }); continue; }
    try {
      const id = await applyProposal(db, p.id, { actor: ACTOR, publish: true, note: `Published from research snapshot ${SNAPSHOT_ID} with its source-check result (${p.verification_outcome ?? 'not checked'}).` });
      // applyProposal stamps "verified now" for an editor's approval; here only a real check counts.
      await db.query(`UPDATE ${p.target_type === 'institution' ? 'intel_institutions' : 'intel_records'} SET last_verified_at = $2 WHERE id = $1`, [id, VERIFIED.includes(p.verification_outcome) ? p.verification_at : null]);
      out.published[p.target_type === 'institution' ? 'institutions' : 'records']++;
    } catch (e) { out.failed.push({ title: p.title, error: (e as Error).message.slice(0, 200) }); }
  }
  const merged = await applySnapshotMerges(db);
  for (const m of merged) opts.log?.(`  merged · ${m.drop} → ${m.keep} (the same instrument; final audit 25 Nov 2026)`);
  // The pre-publication accuracy audit of 26 November 2026: corrections, holds, labels, institutions, developments.
  const audit = await applyLawAudit(db);
  if (audit.changes.length) opts.log?.(`  accuracy audit 26 Nov 2026 · ${audit.changes.length} correction(s), ${audit.held.length} record(s) held for the owner`);
  opts.log?.(`Published ${out.published.records} record(s) and ${out.published.institutions} institution(s). Held for an editor: ${out.held.length}. Could not be applied: ${out.failed.length}.`);
  for (const h of out.held) opts.log?.(`  held · ${h.country ?? 'international'} · ${h.title} · ${h.reason}`);
  for (const f of out.failed) opts.log?.(`  failed · ${f.title} · ${f.error}`);
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { loadConfig } = await import('../config.js');
  const { openDb } = await import('../open-db.js');
  const db = await openDb(loadConfig().databaseUrl);
  await publishSnapshot(db, { log: console.log });
  await db.close();
}
