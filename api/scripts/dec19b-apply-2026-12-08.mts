// Applies the decision-17 panel of 8 Dec 2026, second round (dec19b), under owner decision 19 with its corrections
// (docs/prompts/OWNER-DECISIONS-2026-12-08.md): the open scope questions of the core-countries round 2 checks, the 140 AI
// Models candidates collected without a run stamp, and the correction of the Chile Law 21.719 record.
//
//   npx tsx scripts/dec19b-apply-2026-12-08.mts --db <DATABASE_URL> [--dry] [--report <file.json>]
//
// Input: data/research-2026-12/adjudication/dec19b-final.jsonl (two independent judges, a third on a tie; separate
// Claude Opus 5.5 sessions). The research lines the panel published were imported by the research importer as published
// (their check status set by scripts/p4-apply-check-fixes-2026-12-08.py --judges); the lines it rejected or merged were
// imported unpublished with the panel's reason. This script settles those:
//   - Law & Standards, "merge" (round-1 lines repeating a published record): no second record. The pending proposal becomes
//     an update of the existing record (intel/records.ts applyProposal: the record's new version names the proposal, its
//     primary-source quotes are stored as evidence), as scripts/law-r2-holds-apply-2026-12-08.mts did for 6be7665f. The
//     fields the judges named are set; the line's own fields stay on the proposal (extras.merged_from).
//   - Law & Standards, "reject": rejectProposal (kept, unpublished, never deleted).
//   - Enforcement, "reject": rejectByDecision (kept, never deleted) and its holds decided 'rejected'.
//   - Chile Law 21.719 (record 95a0a3d8): in force 15 Oct 2027 under Law 21.855 (r2 Americas check, fix line 10), applied as
//     an update proposal with the Ley 21.855 quote as evidence. Backfill line lawbf-2026-12-b1-344 was corrected in its file.
//   - AI Models candidates (collector, no run stamp): exactly as scripts/dec19-apply-2026-12-08.mts did for its observatory
//     items. Reject: rejectByDecision. Publish: the panel's fixes through applyCheckCorrections, the December 2026 monthly
//     update (#1, opened and cancelled by dec19, carrying adopted items only) takes the items, then the approval of AI Models by the
//     delegated account "Claude (AI model): December 2026 monthly approval delegated by the owner (decision 19)" with the
//     note "approved by Claude under owner decision 19 (...)" is recorded, then publishByOwnerDecision
//     (labelled "not yet reviewed by a person"). The publication checklist is a blocking rule and is never bypassed: an item
//     it refuses ends rejected with that reason (owner: nothing left pending).
// Idempotent: an item already in its final state is left as it is.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../src/db.js';
import { openDb } from '../src/open-db.js';
import { audit } from '../src/admin/auth.js';
import '../src/modules/datasets/index.js';
import { observatory } from '../src/modules/observatory/registry.js';
import { applyCheckCorrections, cleanValue, loadRecord, proposeLink, publishByOwnerDecision, rejectByDecision, withdrawForAudit, ObservatoryError } from '../src/modules/observatory/store.js';
import type { FullRecord, ObservatoryDef, ObsSource } from '../src/modules/observatory/types.js';
import { decideHold } from '../src/modules/publishing/holds.js';
import { adoptIntoRun, gateVerdict } from '../src/modules/publishing/monthly-gate.js';
import { DECISION_RELAXED_ITEMS, DECISION_RELAXED_REQUIRED } from '../src/modules/observatory/template-summary.js';
import { applyProposal, rejectProposal } from '../src/intel/records.js';
import { decideDataset } from '../src/jobs/monthly-update-approve.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const API = path.resolve(HERE, '..');
const ADJ = 'data/research-2026-12/adjudication';
const REL = `${ADJ}/dec19b-final.jsonl`;
const TODAY = '2026-12-08';
const DECISION = 'owner decision 19 of 8 Dec 2026 (decision-17 panel, round dec19b)';
export const ACTOR = 'import (owner decision 19, 8 Dec 2026, panel round dec19b: two independent judges, a third on a tie; approved by Claude, AI model, for the December 2026 update)';
const PUBLISHER = 'Decision 19 publication';   // a bulk actor (ends in "publication"): never a person's review
const STAFF_LOG = { id: null as unknown as string, name: ACTOR };
const APPROVER = 'Owner decision 19 of 8 December 2026: approved by Claude (AI model) after a panel of two independent judges; owner: approvals by the owner start with the January 2027 update';
// the same account and note as scripts/dec19-apply-2026-12-08.mts (created there; reused here)
const NOTE = 'approved by Claude under owner decision 19 (owner: approvals by the owner start with the January 2027 update)';
const DELEGATE = { email: 'owner-decision-19@aipolicy.invalid', name: 'Claude (AI model): December 2026 monthly approval delegated by the owner (decision 19)' };
const EXPECT = 159;

interface Fix { field: string; value?: any }
interface Decision { id: string; dataset: string; set: string; decision: 'publish' | 'reject' | 'merge'; basis: string; reason: string; fixes: Fix[]; file?: string; line: number }
const readFinal = (): Decision[] => fs.readFileSync(path.join(API, REL), 'utf8').split('\n').map((l, i) => [l, i + 1] as const).filter(([l]) => l.trim())
  .map(([l, line]) => ({ ...JSON.parse(l), line }) as Decision);
const prov = (d: Decision) => `${DECISION}; ${REL} line ${d.line}; ${d.basis}`;
const canon = (v: unknown) => JSON.stringify(v ?? null);
const norm = (u: string) => u.replace(/\/$/, '');
export interface Outcome { id: string; dataset: string; line: number; decision: string; before: string; after: string; record?: string; changed?: string[]; note?: string; adopted_run?: number }

// ------------------------------------------------------------------ AI Models (observatory records)
const MODEL_FIELDS = new Set(['model_name', 'announced_on', 'announced_basis', 'announcement_url', 'weights_access', 'modalities', 'model_card_url']);
async function modelPatch(_db: Db, def: ObservatoryDef, d: Decision, cur: FullRecord) {
  const fields: Record<string, unknown> = {};
  let sources: ObsSource[] | null = null;
  const done: string[] = [], notes: string[] = [];
  const fd = (n: string) => def.fields.find((f) => f.name === n);
  for (const f of d.fixes) {
    if (MODEL_FIELDS.has(f.field) || f.field === 'title') {
      if (!fd(f.field)) throw new Error(`${d.id}: ${f.field} is not a field of ${def.dataset}`);
      fields[f.field] = cleanValue(fd(f.field)!, f.value); done.push(`${f.field} = ${JSON.stringify(f.value)}`);
    } else if (f.field === 'source_quote' || f.field === 'sources[0].quote') {
      sources ??= cur.sources.map((s) => ({ ...s }));
      sources[0]!.quote = f.value; done.push('source quote re-read');
    } else if (f.field === 'editor_note') { notes.push(String(f.value)); done.push('editor note'); }
    else throw new Error(`${d.id}: no disposition for the fix "${f.field}"`);
  }
  // re-based on the official repository card (judge A re-opened it): the card is added as a source, the blog stays
  const card = d.fixes.find((f) => f.field === 'announcement_url' && /huggingface\.co/.test(String(f.value)));
  if (card) {
    sources ??= cur.sources.map((s) => ({ ...s }));
    if (!sources.some((s) => norm(s.url) === norm(card.value))) sources.push({ url: card.value, title: 'Official Hugging Face model card (developer organisation)', publisher: sources[0]!.publisher ?? null,
      source_type: 'model_repository', role: sources[0]!.role === 'primary' ? 'supporting' : sources[0]!.role ?? null, quote: null } as ObsSource);
  }
  // a stated fact carries the source that states it (aim_stated_with_source): the page the panel read for it
  const src = String(card?.value ?? (fields.announcement_url as string | undefined) ?? (cur as any).announcement_url ?? cur.sources[0]?.url ?? '');
  if ('weights_access' in fields && fields.weights_access !== 'not_stated' && !(cur as any).weights_source_url && fd('weights_source_url')) fields.weights_source_url = src;
  if ('modalities' in fields && (fields.modalities as unknown[]).length && !(cur as any).modalities_source_url && fd('modalities_source_url')) fields.modalities_source_url = src;
  if (sources && canon(sources) === canon(cur.sources)) sources = null;
  for (const k of Object.keys(fields)) if (canon(fields[k]) === canon((cur as any)[k])) delete fields[k];
  return { fields, sources, done, notes };
}

async function applyModel(db: Db, d: Decision, dry: boolean, adopt: string[], phase: 'first' | 'adopted', runId?: number): Promise<Outcome> {
  const def = observatory(d.dataset)!;
  const cur = await loadRecord(db, def, d.id);
  if (!cur) throw new Error(`${d.id}: not in the database`);
  const before = cur.state as string;
  const p = prov(d);
  const holds = (await db.query<{ id: number; state: string }>(`SELECT id::int AS id, state FROM pub_holds WHERE subject_type = 'obs_records' AND subject_id = $1 ORDER BY id`, [d.id])).rows;
  const by = { name: ACTOR, staffId: null };
  const base = { id: d.id, dataset: d.dataset, line: d.line, decision: d.decision, before };
  const reject = async (reason: string) => {
    let after = before === 'unpublished' || before === 'rejected' ? before : 'rejected';
    if (!dry && after !== before) {
      after = (await rejectByDecision(db, def, d.id, { by: ACTOR, reason: `Rejected by the panel of two independent judges (${DECISION}; not published, kept): ${reason}`, reference: p })).state;
      await audit({ db }, STAFF_LOG, `rejected a candidate of the ${def.plural} observatory (panel, owner decision 19; kept, not deleted)`, d.id, { reason: reason.slice(0, 1500), line: d.line });
    }
    if (!dry) for (const h of holds) if (h.state === 'held') await decideHold(db, h.id, 'rejected', by, `Rejected by the panel (${p}).`);
    return { ...base, after, note: reason.slice(0, 300) };
  };
  if (d.decision === 'reject') {
    if (before === 'published') throw new Error(`${d.id}: published; a reject would need an unpublish with a reason`);
    return reject(d.reason);
  }
  if (before === 'published') {
    // The approval of AI Models for update #1 (decideDataset) publishes the items a run carries through the normal path as the
    // approving account's own review (approval basis 'person'). The delegated account is Claude, not a person: such an item
    // is withdrawn to review with the reason, gets the panel's fixes, and is published again by owner decision 19, labelled
    // "not yet reviewed by a person". The checklist is not relaxed by this step (publishByOwnerDecision runs it again).
    const ap = (await db.query<{ approval_basis: string; approved_by_staff: string | null }>(`SELECT approval_basis, approved_by_staff FROM obs_records WHERE id = $1`, [d.id])).rows[0]!;
    const delegate = (await db.query<{ id: string }>(`SELECT id FROM staff_users WHERE email = $1`, [DELEGATE.email])).rows[0]?.id;
    if (ap.approval_basis !== 'person' || !delegate || ap.approved_by_staff !== delegate) return { ...base, after: 'published', changed: [], note: 'already published' };
    if (dry) return { ...base, after: 'published', note: 'to be relabelled: published by the update approval as a person\'s review' };
    runId ??= await decemberRun(db);
    await withdrawForAudit(db, def, d.id, ACTOR, `Correction (${DECISION}): published by the approval of monthly update #${runId} as if a person had reviewed it; the approving account is Claude (AI model) under owner decision 19. Published again by that decision with the panel's fixes, labelled not yet reviewed by a person.`);
    return applyModel(db, d, dry, adopt, 'adopted', runId);
  }
  if (before !== 'candidate' && before !== 'in_review') return { ...base, after: before, note: `state ${before}: left as it is` };
  const gate = await gateVerdict(db, def.dataset, d.id);
  if (gate && phase === 'first') {
    if (!('stampMissing' in gate)) throw new Error(`${d.id}: waits for monthly update #${(gate as any).run}, not adopted here`);
    adopt.push(d.id);
    return { ...base, after: dry ? 'to adopt' : before, note: 'collected without a run stamp: adopted into the December 2026 update' };
  }
  const { fields, sources, done, notes } = await modelPatch(db, def, d, cur);
  const settle = `Decided by the panel of two independent judges (${p}): published; approved by Claude under owner decision 19, not yet reviewed by a person.${notes.length ? ` ${notes.join(' ')}` : ''}`;
  if (!String(cur.editor_notes ?? '').includes(settle.slice(0, 120))) fields.editor_notes = [cur.editor_notes, settle].filter(Boolean).join('\n\n');
  const changed = [...Object.keys(fields).filter((k) => k !== 'editor_notes'), ...(sources ? ['sources'] : [])];
  if (dry) return { ...base, after: 'published', changed };
  if (Object.keys(fields).length || sources) await applyCheckCorrections(db, def, d.id, { fields, ...(sources ? { sources } : {}) }, ACTOR,
    `Fixes of the panel applied (${p}). ${changed.length ? `Changed: ${changed.join(', ')}.` : 'No field changed.'} ${done.join('; ')}`.slice(0, 3900));
  try {
    await publishByOwnerDecision(db, def, d.id, { approver: APPROVER, publisher: PUBLISHER, checkedOn: TODAY,
      relaxRequired: DECISION_RELAXED_REQUIRED[def.dataset] ?? [], relaxItems: DECISION_RELAXED_ITEMS[def.dataset] ?? [],
      reference: `docs/prompts/OWNER-DECISIONS-2026-12-08.md, decision 19; ${REL} line ${d.line}${runId ? `; monthly update #${runId} (December 2026), approved under decision 19` : ''}`,
      note: `Published under owner decision 19 after the decision of the panel of two independent judges; approved by Claude (AI model), not yet reviewed by a person. ${p}.` });
  } catch (e) {
    if (!(e instanceof ObservatoryError)) throw e;
    // the publication checklist is a blocking rule of the system: the item ends rejected with what it refused
    const open = JSON.stringify((e.extra as any)?.open ?? e.extra ?? e.message);
    const r = await reject(`The panel decided to publish, but the publication checklist (a blocking rule of the system) refused it: ${e.code} ${open}. The panel found the record in scope; it is kept unpublished, never deleted, and can be reopened once the missing item is supplied from an official source.`);
    return { ...r, decision: 'publish', changed };
  }
  for (const h of holds) if (h.state === 'held') await decideHold(db, h.id, 'published', by, `Published under owner decision 19 (${p}); not yet reviewed by a person.`);
  await audit({ db }, STAFF_LOG, `published a candidate of the ${def.plural} observatory (panel, owner decision 19; not yet reviewed by a person)`, d.id, { fields: changed, line: d.line, run: runId ?? null });
  return { ...base, after: 'published', changed, ...(runId ? { adopted_run: runId } : {}) };
}

async function delegateAccount(db: Db) {
  const r = (await db.query<{ id: string }>(`SELECT id FROM staff_users WHERE email = $1`, [DELEGATE.email])).rows[0];
  if (!r) throw new Error(`the delegated account ${DELEGATE.email} (created by dec19-apply) is missing`);
  return { id: r.id, name: DELEGATE.name, role: 'super_admin' as const };
}
async function decemberRun(db: Db) {
  const mine = (await db.query<{ id: number; status: string }>(`SELECT id::int AS id, status FROM mu_runs WHERE requested_by = $1 ORDER BY id DESC LIMIT 1`, [DELEGATE.name])).rows[0];
  if (!mine || !['completed', 'partial', 'failed', 'cancelled'].includes(mine.status)) throw new Error('the December 2026 update opened by dec19-apply (#1) is not found or not closed');
  return mine.id;
}

// ------------------------------------------------------------------ Law & Standards
const lawKey = (id: string) => `research:law-standards:${id}`;
const MERGE_TARGET: Record<string, string> = {
  'P4-LAW-CO-001': 'e186eec6-3043-4673-83c8-b4cd683e8c66', 'P4-LAW-PE-001': 'c5c7fc47-60bd-41c3-a8a3-0660a4b1a63d',
  'P4-LAW-VN-001': '34cf6944-a48b-4fbe-9ade-31b581adeb5f', 'P4-LAW-KE-001': '5f08a6b7-f575-4097-a51a-abaab9361b1a',
};
const RECORD_FIELD: Record<string, string> = { official_url: 'official_url', introduced_on: 'introduced_on', adopted_on: 'adopted_on', published_on: 'published_on', in_force_on: 'in_force_on',
  applicable_on: 'applicable_on', status: 'status', title: 'title', penalties: 'penalties', responsible_body: 'responsibilities', reference_number: 'gazette_ref' };
const isDate = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

async function applyLaw(db: Db, d: Decision, dry: boolean): Promise<Outcome> {
  const p = (await db.query<any>(`SELECT * FROM intel_proposals WHERE extras->'research'->>'key' = $1 ORDER BY created_at DESC LIMIT 1`, [lawKey(d.id)])).rows[0];
  if (!p) throw new Error(`${d.id}: no imported proposal (run the research import first)`);
  const base = { id: d.id, dataset: d.dataset, line: d.line, decision: d.decision, before: p.status };
  if (d.decision === 'publish') return { ...base, after: p.status, record: p.target_id ?? undefined, note: p.target_id ? 'published by the import' : 'NOT published by the import' };
  if (p.status !== 'pending') return { ...base, after: p.status, record: p.target_id ?? undefined, note: 'already decided' };
  if (d.decision === 'reject') {
    if (!dry) {
      await rejectProposal(db, p.id, ACTOR, `Rejected by the decision-17 panel (${prov(d)}): ${d.reason} Kept unpublished, never deleted.`);
      await audit({ db }, STAFF_LOG, 'rejected a Law & Standards research proposal (panel, owner decision 19; unpublished, kept)', p.id, { research_id: d.id, line: d.line });
    }
    return { ...base, after: dry ? 'pending' : 'rejected', note: d.reason.slice(0, 300) };
  }
  // merge: the existing record gets a new version from this primary-source line
  const target = MERGE_TARGET[d.id];
  const rec = (await db.query<any>(`SELECT * FROM intel_records WHERE id = $1`, [target])).rows[0];
  if (!rec || rec.state !== 'published' || rec.deleted_at) throw new Error(`${target}: not a published record`);
  const patch: Record<string, unknown> = {};
  const detail: string[] = [];
  for (const f of d.fixes) {
    const col = RECORD_FIELD[f.field];
    if (col && (!/_on$/.test(col) || isDate(f.value))) { if (canon(rec[col]) !== canon(f.value)) patch[col] = f.value; }
    else if (f.field === 'summary_add') { const s = String(rec.summary ?? '').trim(); if (!s.includes(f.value)) patch.summary = `${s}${s ? ' ' : ''}${f.value}`; }
    else if (f.field === 'notes' || f.field === 'applicable_on') detail.push(String(f.value));
    else if (f.field === 'quotes') { /* the line's quotes are the proposal's evidence, stored below */ }
    else throw new Error(`${d.id}: no disposition for the fix "${f.field}"`);
  }
  if (detail.length) { const sd = String(rec.summary_detail ?? '').trim(); const add = detail.join(' '); if (!sd.includes(add)) patch.summary_detail = `${sd}${sd ? ' ' : ''}${add}`; }
  const previous = Object.fromEntries(Object.keys(patch).map((k) => [k, rec[k] ?? null]));
  const note = `Merged under ${DECISION}: the panel decided this primary-source line repeats record ${target}; applied as a new version of that record (${REL} line ${d.line}), no separate record created. Not yet reviewed by a person.`;
  if (!dry) {
    await db.query(`UPDATE intel_proposals SET action = 'update', target_id = $2, fields = $3::jsonb, previous = $4::jsonb,
        extras = coalesce(extras, '{}'::jsonb) || jsonb_build_object('merged_from', jsonb_build_object('action', action, 'fields', fields, 'decided', $5::text)) WHERE id = $1 AND status = 'pending'`,
      [p.id, target, JSON.stringify(patch), JSON.stringify(previous), `merged into ${target} (${DECISION})`]);
    const rid = await applyProposal(db, p.id, { actor: ACTOR, automatic: true, publish: true, note });
    if (rid !== target) throw new Error(`applyProposal returned ${rid}`);
    await audit({ db }, STAFF_LOG, 'merged a Law & Standards research proposal into a published record as a new version (panel, owner decision 19; not yet reviewed by a person)', p.id, { research_id: d.id, record: target, fields: Object.keys(patch) });
  }
  return { ...base, after: dry ? 'pending' : 'approved', record: target, changed: Object.keys(patch), note };
}

// Chile Law 21.719: r2 Americas check, fix line 10 (EXISTING 95a0a3d8 ...)
const CHILE = '95a0a3d8-3a7b-444b-9d10-b90eff84fab4';
const CHILE_QUOTE = 'Sustitúyese, en el artículo primero transitorio, la frase "día primero del mes vigésimo cuarto posterior a la publicación de esta ley en el Diario Oficial" por "15 de octubre de 2027".';
const CHILE_URL = 'https://www.leychile.cl/Consulta/obtxml?opt=7&idLey=21855';
const CHILE_LAST = 'Promulgated on 25 November 2024 and published in the Diario Oficial on 13 December 2024; Law 21.855 (Diario Oficial, 23 November 2026) moved its entry into force to 15 October 2027.';
async function applyChile(db: Db, dry: boolean): Promise<Outcome> {
  const rec = (await db.query<any>(`SELECT * FROM intel_records WHERE id = $1`, [CHILE])).rows[0];
  if (!rec) throw new Error('Chile record not found');
  const base = { id: CHILE, dataset: 'law-standards', line: 0, decision: 'correct', before: String(rec.in_force_on ?? 'null') };
  if (String(rec.in_force_on ?? '').startsWith('2027-10-15') && String(rec.summary ?? '').includes('15 October 2027')) return { ...base, after: '2027-10-15', note: 'already corrected' };
  const sentences = String(rec.summary ?? '').trim().split(/(?<=\.)\s+/);
  const summary = sentences.length > 1 ? [...sentences.slice(0, -1), CHILE_LAST].join(' ') : `${rec.summary ?? ''} ${CHILE_LAST}`.trim();
  const patch = { in_force_on: '2027-10-15', summary };
  const previous = { in_force_on: rec.in_force_on ?? null, summary: rec.summary ?? null };
  const evidence = [{ field: 'in_force_on', quote: CHILE_QUOTE, url: CHILE_URL, source_title: 'Ley 21.855 (Diario Oficial, 23 Nov 2026), Artículo único N° 2', publisher: 'Biblioteca del Congreso Nacional de Chile (Ley Chile)', published_on: '2026-11-23',
    translation: "In the first transitional article, the phrase 'first day of the twenty-fourth month after the publication of this law in the Official Gazette' is replaced by '15 October 2027'." }];
  const note = `Correction from the r2 Americas independent check (p4-core-countries/r2-americas-law-standards-check.jsonl line 10, 8 Dec 2026): Law 21.855 moved the entry into force of Law 21.719 to 15 October 2027; the old rule (first day of the 24th month after publication, i.e. 1 Dec 2026) no longer applies. Status stays adopted. Not yet reviewed by a person.`;
  if (!dry) {
    const pid = (await db.query<{ id: string }>(`INSERT INTO intel_proposals (target_type, action, target_id, country, kind, title, fields, previous, extras, evidence, checks, confidence, impact, review_reasons, status, origin)
      VALUES ('record','update',$1,'CL',$2,$3,$4::jsonb,$5::jsonb,$6::jsonb,$7::jsonb,$8::jsonb,'high','normal',$9,'pending','import:research-2026-12') RETURNING id::text AS id`,
      [CHILE, rec.kind, rec.title, JSON.stringify(patch), JSON.stringify(previous), JSON.stringify({ research: { key: 'research:law-standards:EXISTING-95a0a3d8-law-21-855', dataset: 'law-standards', file: 'r2-americas-law-standards-check.jsonl', line: 10 } }),
        JSON.stringify(evidence), JSON.stringify({ independent_check: 'passed', notes: 'r2 Americas check: Ley 21.855 and the consolidated Ley 21.719 read on leychile.cl', checked_on: TODAY }), ['Correction: entry into force moved by Law 21.855']])).rows[0]!.id;
    const rid = await applyProposal(db, pid, { actor: ACTOR, automatic: true, publish: true, note });
    if (rid !== CHILE) throw new Error(`applyProposal returned ${rid}`);
    await audit({ db }, STAFF_LOG, 'corrected a Law & Standards record from the independent check (Law 21.719 in force 15 Oct 2027 under Law 21.855; not yet reviewed by a person)', CHILE, { proposal: pid });
  }
  return { ...base, after: '2027-10-15', changed: Object.keys(patch), note };
}

// ------------------------------------------------------------------ Enforcement rejects
async function applyEnforcement(db: Db, d: Decision, dry: boolean): Promise<Outcome> {
  const def = observatory('enforcement')!;
  const row = (await db.query<{ id: string; state: string }>(`SELECT id, state FROM obs_records WHERE key = $1 OR key LIKE $2 ORDER BY created_at DESC LIMIT 1`, [`research:enforcement:${d.id}`, `research:enforcement:%:${d.id}`])).rows[0];
  if (!row) throw new Error(`${d.id}: not imported`);
  const base = { id: d.id, dataset: d.dataset, line: d.line, decision: d.decision, before: row.state, record: row.id };
  if (d.decision === 'publish') return { ...base, after: row.state, note: row.state === 'published' ? 'published by the import' : 'NOT published by the import' };
  if (row.state === 'rejected' || row.state === 'unpublished') return { ...base, after: row.state, note: 'already decided' };
  if (row.state === 'published') throw new Error(`${d.id}: published; a reject would need an unpublish with a reason`);
  let after = 'rejected';
  if (!dry) {
    after = (await rejectByDecision(db, def, row.id, { by: ACTOR, reason: `Rejected by the panel (${DECISION}; not published, kept): ${d.reason}`, reference: prov(d) })).state;
    const holds = (await db.query<{ id: number; state: string }>(`SELECT id::int AS id, state FROM pub_holds WHERE subject_type = 'obs_records' AND subject_id = $1`, [row.id])).rows;
    for (const h of holds) if (h.state === 'held') await decideHold(db, h.id, 'rejected', { name: ACTOR, staffId: null }, `Rejected by the panel (${prov(d)}).`);
    await audit({ db }, STAFF_LOG, 'rejected an enforcement research record (panel, owner decision 19; kept, not deleted)', row.id, { research_id: d.id, line: d.line });
  }
  return { ...base, after, note: d.reason.slice(0, 300) };
}

// BR-002 (ANPD measure on World ID payments) and the incident map case IM-0A115D describe the same matter: cross-linked,
// not merged (r2 Americas check, line 2). A system step only PROPOSES a link; a person confirms it.
async function crossLinkBR002(db: Db, dry: boolean): Promise<Outcome> {
  const def = observatory('enforcement')!;
  const rec = (await db.query<{ id: string }>(`SELECT id FROM obs_records WHERE key = 'research:enforcement:P4-ENF-BR-002'`)).rows[0];
  const im = (await db.query<{ id: string }>(`SELECT id FROM im_cases WHERE id = 'IM-0A115D'`)).rows[0];
  if (!rec || !im) throw new Error('BR-002 or IM-0A115D not found');
  const base = { id: 'P4-ENF-BR-002', dataset: 'enforcement', line: 0, decision: 'cross-link', before: 'no link', record: rec.id };
  if (dry) return { ...base, after: 'link proposed' };
  const added = await proposeLink(db, def, rec.id, { target_type: 'im_cases', target_id: im.id, relation: 'RELATES_TO', basis: 'shared_entity_and_name',
    note: 'Same matter as the incident map case (ANPD measures on World ID iris-scan payments; the case cites the CD-10/2025 votes, this record the CD-17/2025 votes). Cross-linked, not merged: r2 Americas independent check, 8 Dec 2026.' } as any, { name: ACTOR, kind: 'system' } as any);
  return { ...base, after: added ? 'link proposed' : 'link already there' };
}

export async function applyDec19b(db: Db, o: { dry?: boolean; log?: (s: string) => void } = {}) {
  const log = o.log ?? (() => {});
  const dry = !!o.dry;
  const finals = readFinal();
  if (finals.length !== EXPECT || new Set(finals.map((x) => x.id)).size !== EXPECT) throw new Error(`expected ${EXPECT} unique decisions, found ${finals.length}`);
  const out: Outcome[] = [];
  const push = (r: Outcome) => { out.push(r); log(`${r.id}: ${r.decision} ${r.before} → ${r.after}${r.changed?.length ? ` (${r.changed.join(', ')})` : ''}${r.note ? ` [${r.note.slice(0, 160)}]` : ''}`); };
  for (const d of finals.filter((x) => x.dataset === 'law-standards')) push(await applyLaw(db, d, dry));
  for (const d of finals.filter((x) => x.dataset === 'enforcement')) push(await applyEnforcement(db, d, dry));
  push(await applyChile(db, dry));
  push(await crossLinkBR002(db, dry));
  const models = finals.filter((x) => x.dataset === 'ai-models');
  const adopt: string[] = [];
  for (const d of models) push(await applyModel(db, d, dry, adopt, 'first'));
  let runId: number | null = null;
  const approval: Record<string, unknown> = {};
  if (!adopt.length && !dry) {
    // a re-run: items the approval published as a person's review are corrected (see applyModel)
    runId = await decemberRun(db);
    for (const d of models.filter((x) => x.decision === 'publish')) {
      const r = await applyModel(db, d, false, adopt, 'adopted', runId);
      if (r.note !== 'already published') { out[out.findIndex((x) => x.id === d.id)] = r; log(`${d.id}: corrected ${r.before} → ${r.after}${r.changed?.length ? ` (${r.changed.join(', ')})` : ''}${r.note ? ` [${r.note.slice(0, 160)}]` : ''}`); }
    }
  }
  if (!dry && runId) {
    const fixed = (await db.query<{ id: string }>(`SELECT DISTINCT o.id FROM obs_records o JOIN obs_history h ON h.record_id = o.id WHERE o.dataset = 'ai-models' AND o.run_id = $1 AND h.action = 'unpublished' AND h.note LIKE 'Correction (%' AND o.approval_basis = 'owner_decision'`, [runId])).rows.map((r) => r.id);
    if (fixed.length) await db.query(`UPDATE mu_dataset_approvals SET outcome = coalesce(outcome, '{}'::jsonb) || $3::jsonb WHERE run_id = $1 AND dataset = $2`, [runId, 'ai-models', JSON.stringify({
      relabelled_owner_decision: fixed.length, relabel_note: 'The approval published the adopted items through the normal path as a person\'s review; the approving account is Claude under owner decision 19, so each was withdrawn to review, given the panel\'s fixes and published again by owner decision 19 (not yet reviewed by a person).' })]);
  }
  if (adopt.length && !dry) {
    runId = await decemberRun(db);
    const staff = await delegateAccount(db);
    const cur = (await db.query<{ decision: string }>(`SELECT decision FROM mu_dataset_approvals WHERE run_id = $1 AND dataset = 'ai-models'`, [runId])).rows[0];
    // update #1 was opened (by dec19) for six other databases: AI Models is in it only once it carries items, so the panel's
    // items are adopted first and the approval is recorded right after (decideDataset refuses a database a run never touched)
    const n = await adoptIntoRun(db, 'ai-models', adopt, runId);
    if (!cur) await decideDataset(db, runId, 'ai-models', 'approve', staff, `${NOTE}. Items: the ${adopt.length} AI Models records the decision-17 panel (round dec19b) decided to publish, adopted into this update right before this approval (${REL}).`);
    log(`ai-models: ${n} item(s) adopted into monthly update #${runId}; approval recorded`);
    for (const d of models.filter((x) => adopt.includes(x.id))) {
      const r = await applyModel(db, d, false, adopt, 'adopted', runId);
      out[out.findIndex((x) => x.id === d.id)] = r;
      log(`${d.id}: publish (adopted into #${runId}) ${r.before} → ${r.after}${r.note ? ` [${r.note.slice(0, 200)}]` : ''}`);
    }
    const published = out.filter((x) => adopt.includes(x.id) && x.after === 'published').map((x) => x.id);
    const refused = out.filter((x) => adopt.includes(x.id) && x.after !== 'published').map((x) => ({ id: x.id, reason: x.note ?? '' }));
    await db.query(`UPDATE mu_dataset_approvals SET outcome = coalesce(outcome, '{}'::jsonb) || $3::jsonb WHERE run_id = $1 AND dataset = $2`, [runId, 'ai-models',
      JSON.stringify({ adopted_after_approval: adopt.length, published_under_decision_19: published, rejected_by_the_publication_checklist: refused, basis: `${DECISION}: ${REL}` })]);
    approval['ai-models'] = { run: runId, adopted: adopt.length, published: published.length, refused_by_checklist: refused };
  } else if (adopt.length) approval['ai-models'] = { would_adopt: adopt.length };
  return { outcomes: out, run: runId, approval };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const arg = (name: string) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : undefined; };
  const dry = process.argv.includes('--dry');
  const url = arg('--db') ?? process.env.DATABASE_URL;
  if (!url) { console.error('Give the database with --db or DATABASE_URL.'); process.exit(2); }
  let db: Db | undefined;
  for (let i = 0; ; i++) {
    try { db = await openDb(url); break; } catch (e: any) { if (e?.code !== 'pglite_locked' || i > 900) throw e; await new Promise((r) => setTimeout(r, 2000)); }
  }
  try {
    const one = async (sql: string, p: unknown[] = []) => (await db!.query<any>(sql, p)).rows;
    const counts = async () => ({
      obs: await one(`SELECT dataset, state, count(*)::int AS n FROM obs_records WHERE dataset IN ('ai-models','enforcement','observatory-developments') GROUP BY 1, 2 ORDER BY 1, 2`),
      law: await one(`SELECT state, count(*)::int AS n FROM intel_records WHERE deleted_at IS NULL GROUP BY 1 ORDER BY 1`),
      approvals: await one(`SELECT run_id::int AS run_id, dataset, decision, staff_name FROM mu_dataset_approvals ORDER BY run_id, dataset`),
    });
    if (!dry) { const { migrate } = await import('../src/migrate.js'); await migrate(db); }
    const before = await counts();
    const res = await applyDec19b(db, { dry, log: (s) => console.log(s) });
    const after: Record<string, unknown> = {};
    if (!dry) {
      const step = async (name: string, f: () => Promise<unknown>) => { try { after[name] = await f(); } catch (e) { after[name] = { error: (e as Error).message.slice(0, 300) }; } };
      await step('review_tasks', async () => { const { syncReview } = await import('../src/modules/review/sync.js'); await syncReview(db!, 'dec19b-apply'); return { ok: true }; });
      await step('search', async () => { const { runSearchSync } = await import('../src/jobs/search-sync.js'); await runSearchSync(db!, 'dec19b-apply'); return { ok: true }; });
    }
    const o = res.outcomes;
    const totals = { by: o.reduce((m: Record<string, number>, x) => { const k = `${x.dataset} ${x.decision} → ${x.after}`; m[k] = (m[k] ?? 0) + 1; return m; }, {}) };
    const report = { date: TODAY, dry, actor: ACTOR, input: REL, totals, run: res.run, approval: res.approval, after, counts_before: before, counts: await counts(), outcomes: o };
    console.log(JSON.stringify({ totals, run: res.run, approval: res.approval, after, counts: report.counts }, null, 1));
    if (arg('--report')) fs.writeFileSync(arg('--report')!, JSON.stringify(report, null, 1) + '\n');
  } finally { await db!.close?.(); }
}
