// Publishes the research snapshot in the Intelligence Hub, each record with its real verification label.
//
//   npm run hub:publish-snapshot            (after hub:import-snapshot and hub:import-verification)
//
// What is published: every snapshot proposal still awaiting a decision, EXCEPT those a source check contradicted or
// showed to be outdated, and those named in HOLD (reported instruments for which no primary evidence was found). Those
// stay in the review queue for an editor. Publishing does not claim verification: a record whose sources were not read
// is shown as "not verified against the primary source", and "last verified" is set only where a check verified it.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import { applyProposal } from './records.js';
import { SNAPSHOT_ID } from './snapshot.js';

const ACTOR = `Snapshot ${SNAPSHOT_ID} publication`;
const HELD_OUTCOMES = ['contradicted', 'outdated'];
/** Reported instruments with no primary evidence (see docs/HUB-VERIFICATION-REPORT-2026-11.md): country + title pattern. */
const HOLD: { country: string; title: RegExp }[] = [{ country: 'IR', title: /law/i }];
const VERIFIED = ['verified_primary', 'verified_multiple'];

export interface PublishResult { published: { records: number; institutions: number }; held: { title: string; country: string | null; reason: string }[]; failed: { title: string; error: string }[] }

export async function publishSnapshot(db: Db, opts: { log?: (line: string) => void } = {}): Promise<PublishResult> {
  const out: PublishResult = { published: { records: 0, institutions: 0 }, held: [], failed: [] };
  // Institutions first, so records link to them instead of creating duplicates.
  const rows = (await db.query<any>(`SELECT id, target_type, country, kind, title, verification_outcome, verification_at FROM intel_proposals
    WHERE status = 'pending' AND extras->'snapshot'->>'id' = $1 ORDER BY (target_type = 'institution') DESC, created_at, id`, [SNAPSHOT_ID])).rows;
  for (const p of rows) {
    const reason = HELD_OUTCOMES.includes(p.verification_outcome) ? `source check: ${p.verification_outcome}`
      : p.target_type === 'record' && p.kind === 'legal' && HOLD.some((h) => h.country === p.country && h.title.test(p.title)) ? 'reported only: no primary evidence found' : null;
    if (reason) { out.held.push({ title: p.title, country: p.country, reason }); continue; }
    try {
      const id = await applyProposal(db, p.id, { actor: ACTOR, publish: true, note: `Published from research snapshot ${SNAPSHOT_ID} with its source-check result (${p.verification_outcome ?? 'not checked'}).` });
      // applyProposal stamps "verified now" for an editor's approval; here only a real check counts.
      await db.query(`UPDATE ${p.target_type === 'institution' ? 'intel_institutions' : 'intel_records'} SET last_verified_at = $2 WHERE id = $1`, [id, VERIFIED.includes(p.verification_outcome) ? p.verification_at : null]);
      out.published[p.target_type === 'institution' ? 'institutions' : 'records']++;
    } catch (e) { out.failed.push({ title: p.title, error: (e as Error).message.slice(0, 200) }); }
  }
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
