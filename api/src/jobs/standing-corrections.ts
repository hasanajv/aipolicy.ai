// The `standing-corrections` step of a data release (api/src/jobs/data-release.ts): corrections of what the platform
// says about the legal standing of a law (in force, replaced, repealed, when), applied to RELEASED data reproducibly.
// First use: corrections C1–C5 and N1–N5 of 1 Dec 2026 (api/data/law-provisions/text-versions/wave-a-blind/STANDING.md;
// file api/data/releases/2026-12-01/standing-corrections/corrections.json).
//
// Rules (the persona-review-corrections pattern; CLAUDE.md rule 7; docs/architecture/DECISIONS.md, 1 Dec 2026):
//   * the file is sealed by its sha256 in the manifest; a sealed release file is never edited, the database is corrected;
//   * nothing is deleted: a text is replaced only while it still holds the words the check read (`from`), or is left
//     alone when it already holds the corrected words (`to`); anything else is a conflict and is left alone, so a replay
//     changes nothing;
//   * a law's description (text version, source note) through correctLawText: a line in the activity log with the text
//     before and after and the reason;
//   * the NOTE of a published matrix answer through correctPublishedCellNote: an `edited` trail line whose note starts
//     "Correction:" and gives the reason, which the text-versions data move (migration 368, step text-versions-backfill)
//     rebuilds as a `correction` version of the answer with that reason. So this step runs BEFORE that move; once an
//     answer has its ledger row a person applies the correction in the admin ("Correct", with its corrections-log entry);
//   * a Law & Standards record through the Hub's updateRecord(…, { correction: true }): record history and a new record
//     version name the reason; a correction is not an event, so no development is written; sources are added with their
//     quotation (never removed), and only while the record still holds the values the check read (`expect`).
// SQL and the platform's own functions only; no AI, no network.
import crypto from 'node:crypto';
import fs from 'node:fs';
import type { Db } from '../db.js';
import { updateRecord } from '../intel/records.js';
import { recordVersion } from '../modules/publishing/versions.js';
import { correctLawText, correctPublishedCellNote, type FixOutcome } from '../modules/datasets/law-provisions/store.js';

interface LawTextFix { item: string; law: string; field: string; from: string; to: string; reason: string }
interface CellNoteFix { item: string; law: string; provision: string; from: string; to: string; reason: string }
interface Ev { url: string; field?: string; source_title?: string; publisher?: string; grade?: string; quote?: string }
interface RecordFix { item: string; dataset: 'law-and-standards'; key: string; title: string; expect: Record<string, unknown>; set: Record<string, unknown>; add_evidence?: Ev[]; reason: string }
export interface StandingCorrections { law_texts?: LawTextFix[]; cell_notes?: CellNoteFix[]; records?: RecordFix[] }
export interface StandingStep { file: string; sha256?: string; by?: string; basis: string }
type Outcome = FixOutcome | 'refused';
export interface StandingResult {
  file: string; basis: string; applied: number; already_applied: number; conflicts: number; left_for_a_person: number; refused: number;
  details: { item: string; target: string; outcome: Outcome; reason?: string }[];
}

const canon = (v: unknown) => JSON.stringify(v ?? null);
const day = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : v);

/** The Law & Standards record built from a snapshot row, by the row's stable key (as the accuracy audit finds it). */
const recordOf = async (db: Db, key: string) => (await db.query<any>(`SELECT r.* FROM intel_proposals p JOIN intel_records r ON r.id::text = p.target_id::text
  WHERE p.extras->'snapshot'->>'key' = $1 AND p.target_type = 'record' AND p.status = 'approved' AND r.deleted_at IS NULL ORDER BY p.decided_at DESC NULLS LAST LIMIT 1`, [key])).rows[0];

export async function applyStandingCorrections(db: Db, step: StandingStep, o: { file: string }): Promise<StandingResult> {
  if (step.sha256) {
    const sha = crypto.createHash('sha256').update(fs.readFileSync(o.file)).digest('hex');
    if (sha !== step.sha256) throw new Error(`${step.file} differs from the manifest (sha256)`);
  }
  if (!step.basis?.trim()) throw new Error('standing-corrections: the step must name its basis for the audit trail');
  const c = JSON.parse(fs.readFileSync(o.file, 'utf8')) as StandingCorrections;
  const by = step.by ?? 'standing-corrections';
  const res: StandingResult = { file: step.file, basis: step.basis, applied: 0, already_applied: 0, conflicts: 0, left_for_a_person: 0, refused: 0, details: [] };
  const say = (item: string, target: string, outcome: Outcome, reason?: string) => {
    res.details.push({ item, target, outcome, ...(reason ? { reason } : {}) });
    if (outcome === 'applied') res.applied++;
    else if (outcome === 'already_applied') res.already_applied++;
    else if (outcome === 'conflict') res.conflicts++;
    else if (outcome === 'refused') res.refused++;
    else res.left_for_a_person++;   // not_found, not_published, needs_person
  };
  const why = (r: string) => `${step.basis}: ${r}`;

  for (const f of c.law_texts ?? []) {
    try { const r = await correctLawText(db, f.law, f.field, { from: f.from, to: f.to }, { by, reason: why(f.reason) }); say(f.item, `lpm_laws:${f.law}.${f.field}`, r.outcome, r.reason); }
    catch (e) { say(f.item, `lpm_laws:${f.law}.${f.field}`, 'refused', (e as Error).message.slice(0, 300)); }
  }
  for (const f of c.cell_notes ?? []) {
    try { const r = await correctPublishedCellNote(db, f.law, f.provision, { from: f.from, to: f.to }, { by, reason: why(f.reason) }); say(f.item, `lpm_cells:${f.law}/${f.provision}`, r.outcome, r.reason); }
    catch (e) { say(f.item, `lpm_cells:${f.law}/${f.provision}`, 'refused', (e as Error).message.slice(0, 300)); }
  }
  for (const f of c.records ?? []) {
    const target = `${f.dataset}:${f.key}`;
    if (f.dataset !== 'law-and-standards') { say(f.item, target, 'refused', `unknown database ${f.dataset}`); continue; }
    const r = await recordOf(db, f.key);
    if (!r || r.merged_into) { say(f.item, target, 'not_found', 'the record is not in this database'); continue; }
    const now = (k: string) => day(r[k] ?? null);
    const done = Object.entries(f.set).every(([k, v]) => canon(now(k)) === canon(v));
    const evMissing = [];
    for (const e of f.add_evidence ?? []) if (!(await db.query(`SELECT 1 FROM intel_evidence WHERE record_id = $1 AND url = $2 LIMIT 1`, [r.id, e.url])).rows.length) evMissing.push(e);
    if (done && !evMissing.length) { say(f.item, target, 'already_applied'); continue; }
    if (!done) {
      const off = Object.entries(f.expect).filter(([k, v]) => canon(now(k)) !== canon(v) && canon(now(k)) !== canon(f.set[k]));
      if (off.length) { say(f.item, target, 'conflict', `the record now holds ${off.map(([k]) => `${k} = ${canon(now(k)).slice(0, 80)}`).join('; ')}, not the value the check read`); continue; }
    }
    try {
      const reason = why(f.reason);
      if (!done) await updateRecord(db, r.id, f.set, { actor: by, reason, correction: true });
      for (const e of evMissing) await db.query(`INSERT INTO intel_evidence (record_id, field, quote, url, source_title, publisher, grade, retrieved_at, quote_found, human_verified, verified_by) VALUES ($1,$2,$3,$4,$5,$6,$7,now(),$8,false,$9)`,
        [r.id, e.field ?? 'record', e.quote ?? null, e.url, e.source_title ?? null, e.publisher ?? null, e.grade ?? null, e.quote ? true : null, by]);
      if (evMissing.length) await recordVersion(db, 'intel_records', r.id, { by, reason, origin: by });
      say(f.item, target, 'applied');
    } catch (e) { say(f.item, target, 'refused', `not applied: ${(e as Error).message.slice(0, 300)}`); }
  }
  return res;
}
