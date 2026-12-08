// Applies the final decisions of the independent judges on the 168 held or candidate items of the Commitments Tracker
// (107) and Where to turn (61) — owner decision 17 of 8 Dec 2026: no human review queue; every held or candidate record
// gets a final publish/reject decision from independent judges.
//
//   npx tsx scripts/adjudication-apply-commitments-wtt-2026-12-08.mts --db <DATABASE_URL> [--dry] [--report <file.json>]
//
// Input: data/research-2026-12/adjudication/commitments-wtt-final.jsonl (one decision per item; judges A and B plus the
// tie-breaker; 113 publish, 55 reject). An item is a database record (CT-…, WT-…), a research line already imported as a
// record (its origin_ref), a research line not yet imported (the four Phase 10 Anthropic promises: created here through
// the importer's own mapping, jobs/commitments-tracker-import.ts mapLine + observatory createRecord), or a research lead
// that never became a record (rejected: nothing to write; the decision and its reason are kept in the report).
//
// How it writes (the observatory's own functions, so trails, record versions, claims and the activity log are kept):
//   - publish, not yet published: applyCheckCorrections (the judges' fixes: a trail line and a record version whose note
//     carries the provenance), then publishByOwnerDecision (approval basis owner_decision, reference naming owner decision
//     17: labelled "not yet reviewed by a person"), then its holds (pub_holds) decided 'published'.
//   - publish, already published under decision P: the fixes as a correction of a published record (public change-log
//     line), then recordOwnerDecision (the judges' decision replaces decision P as the record's approval decision; still
//     not reviewed by a person).
//   - reject, candidate: rejectByDecision (rejected with the reason; never deleted); holds decided 'rejected'.
//   - reject, published (duplicates published earlier under decision P): withdrawForAudit, then rejectByDecision
//     (unpublished with the reason, listed publicly as withdrawn; never deleted).
//   - status updates the judges carried on rejected duplicate lines ("CT-….field") are applied to the existing published
//     record as a correction with its evidence (the status history trigger logs the change).
//   - every decision: an activity-log line (admin_audit).
// Fix fields without a column of their own (notes, source_note, scope_note, authority_type_note) are reader notes: they go
// into the record's summary, which the record page shows as its lead. Every fix gets a recorded disposition; a fix with
// none stops the run. Names of private individuals: none listed by the judges (checked against the file).
// Afterwards the unified review list (rev_tasks) and the search index are brought in step; the dataset review screens
// leave out records whose approval decision names owner decision 17 (store.ts NOT_DECIDED_BY_JUDGES).
// Idempotent: a record already in its final state with the values written is left as it is.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../src/db.js';
import { openDb } from '../src/open-db.js';
import { audit } from '../src/admin/auth.js';
import '../src/modules/datasets/index.js';
import { observatory } from '../src/modules/observatory/registry.js';
import { applyCheckCorrections, cleanValue, createRecord, loadRecord, publishByOwnerDecision, recordOwnerDecision, rejectByDecision, withdrawForAudit, ObservatoryError } from '../src/modules/observatory/store.js';
import type { FullRecord, ObservatoryDef, ObsSource } from '../src/modules/observatory/types.js';
import { decideHold } from '../src/modules/publishing/holds.js';
import { DECISION_RELAXED_ITEMS, DECISION_RELAXED_REQUIRED } from '../src/modules/observatory/template-summary.js';
import { decidePair } from '../src/modules/dedup/decide.js';
import { mapLine } from '../src/jobs/commitments-tracker-import.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REL = 'data/research-2026-12/adjudication/commitments-wtt-final.jsonl';
const FINAL = path.resolve(HERE, '..', REL);
const P10 = path.resolve(HERE, '..', 'data/research-2026-12/phase10/commitments-proposed.jsonl');
export const ACTOR = 'import (adjudication 2026-12-08, owner decision 17: independent judges, not yet reviewed by a person)';
const PUBLISHER = 'Adjudication 2026-12-08 publication';   // a bulk actor (ends in "publication"): never a person's review
const STAFF = { id: null as unknown as string, name: ACTOR };
const APPROVER = 'Owner decision 17 of 8 December 2026 (no human review queue: final decision of independent judges)';
const TODAY = '2026-12-08';

interface Fix { field: string; value: unknown; quote?: string }
interface Decision { id: string; dataset: 'commitments-tracker' | 'where-to-turn'; decision: 'publish' | 'reject'; basis: string; reason: string; fixes: Fix[]; redact_names: string[]; line: number }
const readFinal = (): Decision[] => fs.readFileSync(FINAL, 'utf8').split('\n').map((l, i) => [l, i + 1] as const).filter(([l]) => l.trim()).map(([l, line]) => ({ ...JSON.parse(l), line }));
const provenanceOf = (d: Decision) => `owner decision 17 of 8 Dec 2026; ${REL} line ${d.line}; ${d.basis}`;
const referenceOf = (d: Decision) => `docs/prompts/OWNER-DECISIONS-2026-12-08.md, owner decision 17; ${REL} line ${d.line} (judges A and B, tie-breaker)`;

/** A fix's handling, beyond a plain write of a value of the field. */
type Handle =
  | { set: Record<string, unknown>; summary?: string; research?: string; why: string }
  | { summary: string; research?: string; why: string }
  | { research: string; why: string }
  | { already: string };
interface Plan { handle?: Record<string, Handle>; sources?: { match: string; set: Partial<ObsSource> }[]; addSources?: (Partial<ObsSource> & { url: string })[] }

const META_V2 = 'https://ai.meta.com/static-resource/Meta_Advanced-AI-Scaling-Framework-v2';
const META_V21 = 'https://research.meta.ai/static/meta-superintelligence-scaling-framework';
const MS_2026 = 'https://cdn-dynmedia-1.microsoft.com/is/content/microsoftcorp/microsoft/msc/documents/presentations/CSR/Frontier-Governance-Framework-Feb-2026.pdf';
const STOP_QUOTE = 'Critical threshold changed from "Stop" to "Develop with Mitigations."';

const PLANS: Record<string, Plan> = {
  'CT-8102F38A': {
    handle: {
      promise_quote: { set: { promise_quote: STOP_QUOTE }, summary: 'The promise is quoted from Meta\'s own change log in Version 2 of its framework (7 April 2026), which describes the first version; the first version\'s own text could not be opened.',
        why: 'applied: promise_quote is the change-log sentence; the marking "taken from the v2 change log; first version\'s own text not opened" is in the summary (a quotation holds the source\'s words only)' },
      status: { set: { assessed_status: 'withdrawn' }, summary: 'Withdrawn: replaced in Version 2.0 of 7 April 2026 (Meta\'s change log).', why: 'applied: assessed_status "withdrawn" (as before); "replaced in v2.0 of 7 April 2026" in the summary' },
    },
    sources: [{ match: META_V2, set: { quote: STOP_QUOTE } }],
  },
  'CT-A2424DC8': { handle: {
    notes: { summary: 'Kept for the joint promise: the network was launched in November 2024. Nine of the eleven Seoul participants are named as initial members; Germany and Italy are not named.', why: 'applied: in the summary (the record page\'s lead)' },
    assessed_note: { research: 'Assessment note of the independent judges (8 Dec 2026): Nine of the eleven Seoul participants are named initial members; Germany and Italy are not named, and Kenya is a member that was not a Seoul participant.', why: 'applied: in the research notes (internal); the public summary carries the same facts for the Seoul participants' },
  } },
  'p10-ctr-anthropic-p2-release-pause': { handle: { notes: { summary: 'Announced as already in effect in November 2026; the essay gives no date for resumption.', why: 'applied: in the summary' } } },
  'p10-ctr-anthropic-p2-pretraining-delay': { handle: {
    check_by_basis: { set: { check_by_basis: 'report_or_decision_date' }, summary: 'Check-by date: the essay gives no year; January 2027 is aipolicy\'s reading of an essay dated November 2026.',
      why: 'applied: check_by_basis "report or decision date"; the explanation in the summary' },
  } },
};

/** Status updates the judges carried on rejected duplicate lines, applied to the existing published record. */
interface StatusPlan { fields: Record<string, unknown>; summary: string; evidenceSource: Partial<ObsSource> & { url: string } }
const STATUS_UPDATES: Record<string, StatusPlan> = {
  'CT-6FA7F485': {
    fields: { assessed_status: 'kept', assessed_evidence_url: MS_2026, assessed_evidence_quote: 'February 2026 One year update following finalization of the EU Code of Practice for General Purpose AI (CoP), NY RAISE Act and CA Transparency in Frontier Artificial Intelligence Act',
      assessed_evidence_type: 'own_report', assessed_evidence_date: '2026-02', assessed_on: TODAY },
    summary: 'Kept: Microsoft published an updated framework in February 2026, with a change log (Appendix II). The promise is ongoing; status as of 8 December 2026.',
    evidenceSource: { url: MS_2026, title: 'Microsoft Frontier Governance Framework, February 2026 (Appendix II, change log)', source_type: 'organisation_document', role: 'establishes_status',
      quote: 'February 2026 One year update following finalization of the EU Code of Practice for General Purpose AI (CoP), NY RAISE Act and CA Transparency in Frontier Artificial Intelligence Act', date: '2026-02' },
  },
  'CT-56B14DC3': {
    fields: { assessed_status: 'kept', assessed_evidence_url: META_V21, assessed_evidence_quote: 'October 2, 2026 (Meta v2.1)', assessed_evidence_type: 'own_report', assessed_evidence_date: '2026-10-02', assessed_on: TODAY },
    summary: 'Kept for this cycle: Version 2.1 was published on 2 October 2026, within twelve months of Version 2 (7 April 2026). The promise recurs: the next update is due within twelve months of 2 October 2026.',
    evidenceSource: { url: META_V21, title: 'Meta Superintelligence Scaling Framework, Version 2.1 (change log)', source_type: 'organisation_document', role: 'establishes_status', quote: 'October 2, 2026 (Meta v2.1)', date: '2026-10-02' },
  },
  'CT-3992CEDF': {
    fields: { assessed_status: 'partly_kept', assessed_evidence_url: META_V21, assessed_evidence_quote: 'we will not deploy the model externally unless we have strong additional evidence to support the moderate or lower level, with mitigations',
      assessed_evidence_type: 'own_report', assessed_evidence_date: '2026-10-02', assessed_on: TODAY },
    summary: 'Partly kept: an update with a change log was published (Version 2.1, 2 October 2026), but not every change is recorded there and reasons are given only in the preface. The changed high-threshold deployment sentence (Version 2: "strong additional evidence that mitigations are sufficiently robust to adversarial attacks"; Version 2.1: "strong additional evidence to support the moderate or lower level, with mitigations") is not in the change log.',
    evidenceSource: { url: META_V21, title: 'Meta Superintelligence Scaling Framework, Version 2.1', source_type: 'organisation_document', role: 'establishes_status',
      quote: 'we will not deploy the model externally unless we have strong additional evidence to support the moderate or lower level, with mitigations', date: '2026-10-02' },
  },
};

const NOTE_FIELDS = new Set(['notes', 'source_note', 'scope_note', 'authority_type_note']);
const canon = (v: unknown) => JSON.stringify(v ?? null);
const addSentence = (text: string, s: string) => (text.includes(s) ? text : `${text.trim()} ${s}`.trim());

export interface FixOutcome { field: string; disposition: string }
export interface Outcome { item: string; record: string | null; line: number; dataset: string; decision: string; before: string; after: string; changed: string[]; fixes: FixOutcome[]; note?: string }

const defOf = (dataset: string) => observatory(dataset)!;
async function resolveRecord(db: Db, d: Decision): Promise<string | null> {
  if (/^(CT|WT)-/.test(d.id)) return d.id;
  const rows = (await db.query<{ id: string }>(`SELECT id FROM obs_records WHERE dataset = $1 AND origin_ref = $2 ORDER BY id`, [d.dataset, d.id])).rows;
  if (rows.length > 1) throw new Error(`${d.id}: ${rows.length} records carry this research line`);
  return rows[0]?.id ?? null;
}

/** The patch of a publish decision: fields, summary, research notes, sources, and each fix's disposition. */
function planPatch(def: ObservatoryDef, d: Decision, cur: FullRecord) {
  const plan = PLANS[d.id] ?? PLANS[cur.id] ?? {};
  const fieldNames = new Set(def.fields.map((f) => f.name));
  const fields: Record<string, unknown> = {};
  let summary = String(cur.summary ?? '');
  let research = String(cur.research_notes ?? '');
  const fixes: FixOutcome[] = [];
  for (const f of d.fixes) {
    const h = plan.handle?.[f.field];
    const out = (disposition: string) => fixes.push({ field: f.field, disposition });
    if (h) {
      if ('already' in h) { out(`already: ${h.already}`); continue; }
      if ('set' in h) Object.assign(fields, h.set);
      if ('summary' in h && h.summary) summary = addSentence(summary, h.summary);
      if ('research' in h && h.research) research = addSentence(research, h.research);
      out(h.why);
      continue;
    }
    if (NOTE_FIELDS.has(f.field)) { summary = addSentence(summary, String(f.value)); out(`applied: reader note in the summary (the record page's lead): "${String(f.value).slice(0, 120)}"`); continue; }
    if (f.field === 'complaint_page_url' && /^not stated/i.test(String(f.value))) {
      fields.complaint_page_url = null;
      summary = addSentence(summary, `Official complaint page: ${String(f.value)}.`.replace(/\)\.$/, ').'));
      out(`applied: complaint_page_url left empty ("not stated"); the explanation in the summary`);
      continue;
    }
    if (!fieldNames.has(f.field)) throw new Error(`${d.id}: no disposition for the fix "${f.field}"`);
    let v: unknown;
    try { v = cleanValue(def.fields.find((x) => x.name === f.field)!, f.value); } catch (e) { throw new Error(`${d.id}: ${f.field} value is not a value of the field and has no plan (${(e as Error).message})`); }
    fields[f.field] = v;
    out(canon(cur[f.field]) === canon(v) ? 'already: the record holds this value' : `applied: ${f.field} written`);
  }
  if (summary !== String(cur.summary ?? '')) fields.summary = summary;
  if (research !== String(cur.research_notes ?? '')) fields.research_notes = research;
  let sources: ObsSource[] | null = null;
  if (plan.sources?.length || plan.addSources?.length) {
    sources = cur.sources.map((s) => ({ ...s }));
    for (const e of plan.sources ?? []) {
      const i = sources.findIndex((s) => s.url === e.match);
      if (i < 0) throw new Error(`${d.id}: source ${e.match} not found`);
      sources[i] = { ...sources[i]!, ...e.set };
    }
    for (const a of plan.addSources ?? []) if (!sources.some((s) => s.url === a.url)) sources.push({ publisher: null, ok: true, origin: 'research', ...a, position: sources.length } as ObsSource);
    if (canon(sources) === canon(cur.sources)) sources = null;
  }
  for (const k of Object.keys(fields)) if (canon(fields[k]) === canon(cur[k] ?? (Array.isArray(fields[k]) ? [] : null))) delete fields[k];
  return { fields, sources, fixes };
}

const holdsOf = async (db: Db, id: string) => (await db.query<{ id: number; state: string }>(`SELECT id::int AS id, state FROM pub_holds WHERE subject_type = 'obs_records' AND subject_id = $1 ORDER BY id`, [id])).rows;
const BY = { name: ACTOR, staffId: null };

/** The four Phase 10 promises not yet imported: created as candidates through the importer's own mapping. */
async function createFromResearch(db: Db, d: Decision): Promise<string> {
  const line = fs.readFileSync(P10, 'utf8').split('\n').map((l, i) => [l, i + 1] as const).find(([l]) => l.trim() && JSON.parse(l).id === d.id);
  if (!line) throw new Error(`${d.id}: not in ${path.basename(P10)}`);
  const raw = JSON.parse(line[0]);
  const def = defOf('commitments-tracker');
  const m = mapLine(raw, { gate: 'passed' });
  const { id } = await createRecord(db, def, { key: `research:commitments-tracker:${d.id}`, fields: m.fields, sources: m.sources, claims: m.claims, origin: 'research:2026-12', origin_ref: d.id },
    { name: 'commitments-tracker importer', kind: 'system' });
  return id;
}

async function applyOne(db: Db, d: Decision, dry: boolean): Promise<Outcome> {
  const def = defOf(d.dataset);
  let recId = await resolveRecord(db, d);
  const base = { item: d.id, line: d.line, dataset: d.dataset, decision: d.decision };
  const prov = provenanceOf(d);

  if (d.decision === 'reject') {
    const statusFixes = d.fixes.filter((f) => /^CT-[0-9A-F]{8}\./.test(f.field));
    if (d.fixes.length !== statusFixes.length) throw new Error(`${d.id}: a reject with fixes for itself`);
    const extra: string[] = [];
    for (const target of [...new Set(statusFixes.map((f) => f.field.split('.')[0]!))]) extra.push(await applyStatusUpdate(db, d, target, dry));
    if (!recId) {
      return { ...base, record: null, before: 'no database record (research line or lead, not imported)', after: 'not imported (rejected; decision and reason kept in this report)', changed: [], fixes: statusFixes.map((f) => ({ field: f.field, disposition: extra.find((x) => x.startsWith(f.field.split('.')[0]!)) ?? 'applied' })), note: d.reason.slice(0, 300) };
    }
    const cur = (await loadRecord(db, def, recId))!;
    const before = cur.state as string;
    let after = before;
    const reason = `Rejected by the independent judges (owner decision 17 of 8 Dec 2026; kept, not deleted): ${d.reason}`;
    if (!dry && before !== 'rejected' && before !== 'unpublished') {
      if (before === 'published') await withdrawForAudit(db, def, recId, ACTOR, `Withdrawn on the decision of the independent judges (owner decision 17 of 8 Dec 2026): ${d.reason}`.slice(0, 1000));
      after = (await rejectByDecision(db, def, recId, { by: ACTOR, reason, reference: prov })).state;
      await audit({ db }, STAFF, before === 'published'
        ? `unpublished a record of the ${def.plural} with the reason of the independent judges (owner decision 17; kept, not deleted)`
        : `rejected a candidate of the ${def.plural} (independent judges, owner decision 17; kept, not deleted)`, recId, { item: d.id, reason: d.reason.slice(0, 1500), line: d.line, basis: d.basis });
    } else if (dry && before !== 'rejected' && before !== 'unpublished') after = before === 'published' ? 'unpublished' : 'rejected';
    if (!dry) for (const h of await holdsOf(db, recId)) if (h.state !== 'rejected') await decideHold(db, h.id, 'rejected', BY, `Rejected by the independent judges (${prov}).`);
    return { ...base, record: recId, before, after, changed: [], fixes: statusFixes.map((f) => ({ field: f.field, disposition: extra.join(' | ') })), note: d.reason.slice(0, 300) };
  }

  // publish
  let created = false;
  if (!recId) {
    if (!d.id.startsWith('p10-')) throw new Error(`${d.id}: publish, but no record and no research file to create it from`);
    if (dry) return { ...base, record: null, before: 'not imported', after: 'published (created from the research line)', changed: ['(new record)'], fixes: d.fixes.map((f) => ({ field: f.field, disposition: 'applied after creation' })) };
    recId = await createFromResearch(db, d);
    created = true;
  }
  const cur = (await loadRecord(db, def, recId))!;
  const before = created ? 'not imported' : cur.state as string;
  const { fields, sources, fixes } = planPatch(def, d, cur);
  // Where to turn: the database's completeness rule (wtt_route_complete, migration 377) is kept. A route the judges decided
  // to publish that still lacks a way to complain or the legal basis with its quoted words is not published: the judges'
  // fixes are applied, the decision and what is missing are recorded on the record and its hold, and it stays unpublished
  // until the missing part is researched (it is then published under the same decision).
  const merged: Record<string, any> = { ...cur, ...fields };
  const blank = (v: unknown) => ['', 'not stated'].includes(String(v ?? '').trim());
  const missing = d.dataset !== 'where-to-turn' ? [] : [
    ...(blank(merged.complaint_page_url) && blank(merged.channel) ? ['a way to complain (complaint page or channel)'] : []),
    ...(blank(merged.legal_basis_law) ? ['the law'] : []), ...(blank(merged.legal_basis_quote) ? ['the law\'s quoted words'] : [])];
  const blocked = missing.length > 0 && cur.state !== 'published';
  const settle = blocked
    ? `Decided by the independent judges (${prov}): publish. Not published: the route does not yet state ${missing.join(', ')}, which every published route must (database rule wtt_route_complete). Their fixes are applied; publish under the same decision once the missing part is researched from an official source.`
    : `Decided by the independent judges (${prov}): published; not yet reviewed by a person.`;
  if (!String(cur.editor_notes ?? '').includes(settle)) fields.editor_notes = [cur.editor_notes, settle].filter(Boolean).join('\n\n');
  const changed = [...Object.keys(fields).filter((k) => k !== 'editor_notes'), ...(sources ? ['sources'] : [])];
  if (dry) return { ...base, record: recId, before, after: blocked ? `not published (missing: ${missing.join(', ')})` : 'published', changed, fixes };

  const note = `Fixes of the independent judges applied (${prov}). ${changed.length ? `Changed: ${changed.join(', ')}.` : 'No field changed: the record already holds the judges\' values.'} ${fixes.map((f) => `${f.field}: ${f.disposition}`).join('; ')}`.slice(0, 3900);
  const published = cur.state === 'published';
  if (Object.keys(fields).length || sources) await applyCheckCorrections(db, def, recId, { fields, ...(sources ? { sources } : {}) }, ACTOR, note, { allowPublished: published });
  if (blocked) {
    for (const h of await holdsOf(db, recId)) if (h.state === 'held') await decideHold(db, h.id, 'held', BY, `Decided publish by the independent judges (${prov}); not published: the route does not state ${missing.join(', ')} (database rule wtt_route_complete). Research the missing part, then publish.`);
    await audit({ db }, STAFF, `applied the independent judges' fixes to a route of ${def.plural}; decided publish, not published: required part missing (owner decision 17; database rule wtt_route_complete)`, recId, { item: d.id, fields: changed, line: d.line, missing });
    return { ...base, record: recId, before, after: `not published (decided publish; missing: ${missing.join(', ')})`, changed, fixes, note: 'database rule wtt_route_complete' };
  }
  const after = 'published';
  if (!published) {
    try {
      await publishByOwnerDecision(db, def, recId, { approver: APPROVER, publisher: PUBLISHER, checkedOn: TODAY,
        relaxRequired: DECISION_RELAXED_REQUIRED[def.dataset] ?? [], relaxItems: DECISION_RELAXED_ITEMS[def.dataset] ?? [], reference: referenceOf(d),
        note: `Published under owner decision 17 (no human review queue) after the decision of the independent judges: not yet reviewed by a person. ${prov}.` });
    } catch (e) {
      if (e instanceof ObservatoryError) throw new Error(`${d.id} (${recId}): not published: ${e.code} ${JSON.stringify((e.extra as any)?.open ?? e.extra)}`);
      throw e;
    }
  } else {
    const basis = (await db.query<{ approval_basis: string }>(`SELECT approval_basis FROM obs_records WHERE id = $1`, [recId])).rows[0]!.approval_basis;
    if (basis === 'owner_decision') await recordOwnerDecision(db, def, recId, { approver: APPROVER, publisher: PUBLISHER, reference: referenceOf(d),
      note: `Kept published by the decision of the independent judges (owner decision 17, no human review queue; earlier published under decision P): not yet reviewed by a person. ${prov}.` });
  }
  for (const h of await holdsOf(db, recId)) if (h.state !== 'published') await decideHold(db, h.id, 'published', BY, `Published under owner decision 17 (${prov}); not yet reviewed by a person.`);
  await audit({ db }, STAFF, published
    ? `kept a published record of the ${def.plural} on the decision of the independent judges${changed.length ? ', with their fixes' : ''} (owner decision 17; not yet reviewed by a person)`
    : `published a ${created ? 'new research line' : 'candidate'} of the ${def.plural} (independent judges, owner decision 17; not yet reviewed by a person)`, recId, { item: d.id, fields: changed, line: d.line, basis: d.basis });
  return { ...base, record: recId, before, after, changed, fixes };
}

async function applyStatusUpdate(db: Db, d: Decision, target: string, dry: boolean): Promise<string> {
  const p = STATUS_UPDATES[target];
  if (!p) throw new Error(`${d.id}: no plan for the status update of ${target}`);
  const def = defOf('commitments-tracker');
  const cur = await loadRecord(db, def, target);
  if (!cur) throw new Error(`${target}: not in the database`);
  if (cur.state !== 'published') throw new Error(`${target}: expected published, found ${cur.state}`);
  const fields: Record<string, unknown> = { ...p.fields };
  const summary = addSentence(String(cur.summary ?? ''), p.summary);
  if (summary !== String(cur.summary ?? '')) fields.summary = summary;
  for (const k of Object.keys(fields)) if (canon(fields[k]) === canon(cur[k] ?? null)) delete fields[k];
  const sources = cur.sources.some((s) => s.url === p.evidenceSource.url) ? null
    : [...cur.sources.map((s) => ({ ...s })), { publisher: null, ok: true, origin: 'research', ...p.evidenceSource, position: cur.sources.length } as ObsSource];
  const changed = [...Object.keys(fields), ...(sources ? ['sources'] : [])];
  if (!changed.length) return `${target}: already holds the judges' status (${String(p.fields.assessed_status)})`;
  if (!dry) {
    await applyCheckCorrections(db, def, target, { fields, ...(sources ? { sources } : {}) }, ACTOR,
      `Status updated by the independent judges (${provenanceOf(d)}: the research line ${d.id} is the same promise; its status evidence applies here). Changed: ${changed.join(', ')}. Not yet reviewed by a person.`, { allowPublished: true });
    await audit({ db }, STAFF, 'updated the status of a published promise of the Commitments Tracker with the evidence the independent judges re-opened (owner decision 17; not yet reviewed by a person)', target, { item: d.id, line: d.line, fields: changed });
  }
  return `${target}: applied: status ${String(p.fields.assessed_status)} with its evidence (${changed.join(', ')})`;
}

export async function applyCommitmentsWttAdjudication(db: Db, o: { log?: (s: string) => void; dry?: boolean } = {}) {
  const log = o.log ?? (() => {});
  const finals = readFinal();
  if (finals.length !== 168 || new Set(finals.map((x) => x.id)).size !== 168) throw new Error(`expected 168 unique decisions, found ${finals.length}`);
  const pub = finals.filter((x) => x.decision === 'publish').length;
  if (pub !== 113) throw new Error(`expected 113 publish decisions, found ${pub}`);
  if (finals.some((x) => x.redact_names?.length)) throw new Error('names to remove are listed: this script has no redaction plan for them');
  const out: Outcome[] = [];
  for (const d of finals) {
    const r = await applyOne(db, d, !!o.dry);
    out.push(r);
    log(`${d.id}${r.record && r.record !== d.id ? ` (${r.record})` : ''}: ${d.decision} ${r.before} → ${r.after}${r.changed.length ? ` (${r.changed.join(', ')})` : ''}`);
  }
  // Open possible-duplicate pairs touching these records are settled by the same decisions: both published (the judges'
  // publish test includes "not a duplicate") → different; one kept unpublished by the judges as a duplicate of the other
  // (the judges' reason names it) → related (nothing merged). Other pairs are left open and reported.
  const ids = out.map((x) => x.record).filter(Boolean) as string[];
  const pairs = (await db.query<{ id: number; left_id: string; right_id: string; dataset: string }>(`SELECT id::int AS id, left_id, right_id, dataset FROM dd_candidates
      WHERE subject_type = 'obs_records' AND state IN ('open','deferred') AND (left_id = ANY($1::text[]) OR right_id = ANY($1::text[])) ORDER BY id`, [ids])).rows;
  const settled: { pair: string; decision: string }[] = [];
  for (const p of pairs) {
    const st = async (id: string) => (await db.query<{ state: string }>(`SELECT state FROM obs_records WHERE id = $1`, [id])).rows[0]?.state ?? null;
    const [a, b] = [await st(p.left_id), await st(p.right_id)];
    const decOf = (id: string) => out.find((x) => x.record === id);
    let decision: 'different' | 'related' | null = null, reason = '';
    if (a === 'published' && b === 'published' && (decOf(p.left_id)?.decision === 'publish' || decOf(p.right_id)?.decision === 'publish')) {
      decision = 'different';
      reason = `Both published as separate records; the independent judges found the record(s) of ${REL} in scope and not a duplicate (owner decision 17 of 8 Dec 2026).`;
    } else {
      const rej = [p.left_id, p.right_id].map((id) => decOf(id)).find((x) => x?.decision === 'reject');
      const other = rej && (rej.record === p.left_id ? p.right_id : p.left_id);
      const otherItem = other ? out.find((x) => x.record === other)?.item : null;
      const fin = rej ? finals.find((x) => x.id === rej.item)! : null;
      if (fin && other && (fin.reason.includes(other) || (otherItem && fin.reason.includes(otherItem)))) {
        decision = 'related';
        reason = `Kept unpublished by the independent judges as a duplicate of ${other} (owner decision 17 of 8 Dec 2026; ${REL} line ${fin.line}); nothing merged.`;
      }
    }
    if (!decision) { log(`pair ${p.left_id} / ${p.right_id}: left open (${a} / ${b})`); continue; }
    if (!o.dry) {
      await decidePair(db, `rec-${p.id}`, { decision, reason }, { name: ACTOR, staffId: null }, [p.dataset]);
      await audit({ db }, STAFF, `settled a possible-duplicate pair (${decision}) under owner decision 17`, `${p.left_id}/${p.right_id}`, { pair: p.id, reason });
    }
    settled.push({ pair: `${p.left_id}/${p.right_id}`, decision });
    log(`pair ${p.left_id} / ${p.right_id}: ${decision}`);
  }
  return { outcomes: out, pairs: settled, pairs_open: pairs.length - settled.length };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const arg = (name: string) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : undefined; };
  const dry = process.argv.includes('--dry');
  const url = arg('--db') ?? process.env.DATABASE_URL;
  if (!url) { console.error('Give the database with --db or DATABASE_URL.'); process.exit(2); }
  const db = await openDb(url);
  try {
    const { migrate } = await import('../src/migrate.js');
    await migrate(db);   // migration 394: the judges' decision passes the publication rules of 377/378
    const one = async (sql: string, p: unknown[] = []) => (await db.query<any>(sql, p)).rows;
    const countsOf = async () => ({
      records: await one(`SELECT dataset, state, count(*)::int AS n FROM obs_records WHERE dataset IN ('commitments-tracker','where-to-turn') GROUP BY 1,2 ORDER BY 1,2`),
      holds_still_held: (await one(`SELECT count(*)::int AS n FROM pub_holds WHERE dataset IN ('commitments-tracker','where-to-turn') AND state = 'held'`))[0].n,
      decided_by_judges_published: await one(`SELECT dataset, count(*)::int AS n FROM obs_records WHERE dataset IN ('commitments-tracker','where-to-turn') AND state = 'published' AND approval_decision ILIKE '%owner decision 17%' GROUP BY 1 ORDER BY 1`),
    });
    const before = await countsOf();
    const res = await applyCommitmentsWttAdjudication(db, { log: (s) => console.log(s), dry });
    const after: Record<string, unknown> = {};
    if (!dry) {
      const step = async (name: string, f: () => Promise<unknown>) => { try { after[name] = await f(); } catch (e) { after[name] = { error: (e as Error).message.slice(0, 300) }; } };
      await step('review_tasks', async () => { const { syncReview } = await import('../src/modules/review/sync.js'); await syncReview(db, 'adjudication-apply'); return { ok: true }; });
      await step('search', async () => { const { runSearchSync } = await import('../src/jobs/search-sync.js'); await runSearchSync(db, 'adjudication-apply'); return { ok: true }; });
      await step('owner_review_lists', async () => {
        const ids = res.outcomes.map((x) => x.record).filter(Boolean) as string[];
        const { reviewQueue: wtt } = await import('../src/admin/where-to-turn.js');
        const { reviewQueue: ctr } = await import('../src/admin/commitments-tracker.js');
        const w = await wtt(db as any), c = await ctr(db as any);
        return { where_to_turn_listed: w.length, commitments_listed: c.length, of_these_still_listed: [...w, ...c].filter((i) => ids.includes(i.id)).map((i) => `${i.id} (${i.queue})`),
          open_review_tasks_for_these: await one(`SELECT queue, count(*)::int AS n FROM rev_tasks WHERE subject_id = ANY($1::text[]) AND state <> 'resolved' GROUP BY 1`, [ids]) };
      });
    }
    const counts = await countsOf();
    const out = res.outcomes;
    const report = { date: TODAY, dry, actor: ACTOR, publisher: PUBLISHER, input: REL, outcomes: out, pairs: res.pairs, pairs_open: res.pairs_open, after, counts_before: before, counts,
      totals: { publish: out.filter((x) => x.decision === 'publish').length, published: out.filter((x) => x.decision === 'publish' && x.after === 'published').length,
        decided_publish_not_published: out.filter((x) => x.decision === 'publish' && x.after !== 'published').map((x) => `${x.record}: ${x.after}`), reject: out.filter((x) => x.decision === 'reject').length,
        by_dataset: out.reduce((m: Record<string, number>, x) => { const k = `${x.dataset} ${x.decision}`; m[k] = (m[k] ?? 0) + 1; return m; }, {}),
        rejected_without_record: out.filter((x) => !x.record && x.decision === 'reject').length,
        fixes: out.reduce((n, x) => n + x.fixes.length, 0),
        by_disposition: out.flatMap((x) => x.fixes).reduce((m: Record<string, number>, f) => { const k = f.disposition.split(':')[0]!.replace(/^CT-[0-9A-F]{8}/, 'status update'); m[k] = (m[k] ?? 0) + 1; return m; }, {}) } };
    console.log(JSON.stringify({ totals: report.totals, pairs: res.pairs.length, pairs_open: res.pairs_open, counts_before: before, counts, after }, null, 1));
    if (arg('--report')) fs.writeFileSync(arg('--report')!, JSON.stringify(report, null, 1) + '\n');
  } finally { await db.close?.(); }
}
