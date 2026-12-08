// Applies the final decisions of the independent judges on the 615 held or candidate records of the Public AI Procurement
// Database (ppr_contracts) — owner decision 17 of 8 Dec 2026: no human review queue; every held or candidate record gets a
// final publish/reject decision from independent judges.
//
//   npx tsx scripts/adjudication-apply-procurement-2026-12-08.mts --db <DATABASE_URL> [--dry] [--report <file.json>]
//
// Input: data/research-2026-12/adjudication/procurement-final.jsonl (one decision per record: 86 publish, 529 reject; judges
// A and B plus the tie-breaker, who re-opened the source of all 100 tie-break records). Ids are either the record id (PP-…)
// or the research line id (proc-2026-12-r2-…), which the record carries as research_id (imported held on 8 Dec 2026).
//
// How it writes (the observatory's own functions, so trails, record versions, claims and the activity log are kept):
//   - publish: observatory/store.ts applyCheckCorrections writes the judges' fixes as a new record version whose note
//     carries the provenance (file and line), with the supporting quotations (claims) of the fixed fields; the notes of the
//     judges that have no field of their own (scope, value, lots, why it counts as AI, buyer, procedure, status) are added
//     to the plain summary (ours, marked "summary: aipolicy"); the record's independent check is recorded as passed by the
//     judges (check_status 'passed', check_notes say so: the database lets decision-based publication follow only a passed
//     check, ppr_owner_decision_needs_passed_check). Then publishByOwnerDecision by a bulk actor ending in "publication"
//     (approval basis owner_decision: labelled "not yet reviewed by a person"); the holds (pub_holds) are decided 'published'.
//   - reject: rejectByDecision (state rejected with the reason; never deleted); holds decided 'rejected'.
//   - names of private individuals (redact_names, 10 records): removed from every field, claim and source of the record
//     before the decision (a correction version), whatever the decision; checked after the write.
//   - every decision: an activity-log line (admin_audit).
// The owner's review list of the database (admin/public-procurement.ts /review, also read by the monthly review) leaves out
// records decided by the judges (approval_decision names owner decision 17); the unified review list (rev_tasks) and the
// search index are brought in step afterwards.
// Idempotent: a record already in its final state with the values written is left as it is.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../src/db.js';
import { openDb } from '../src/open-db.js';
import { audit } from '../src/admin/auth.js';
import '../src/modules/datasets/index.js';
import { observatory } from '../src/modules/observatory/registry.js';
import { applyCheckCorrections, loadRecord, publishByOwnerDecision, rejectByDecision, ObservatoryError } from '../src/modules/observatory/store.js';
import type { FullRecord, ObsClaim, ObsSource } from '../src/modules/observatory/types.js';
import { decideHold } from '../src/modules/publishing/holds.js';
import { DECISION_RELAXED_ITEMS, DECISION_RELAXED_REQUIRED } from '../src/modules/observatory/template-summary.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REL = 'data/research-2026-12/adjudication/procurement-final.jsonl';
const FINAL = path.resolve(HERE, '..', REL);
export const ACTOR = 'import (adjudication 2026-12-08, owner decision 17: independent judges, not yet reviewed by a person)';
const PUBLISHER = 'Adjudication 2026-12-08 publication';   // a bulk actor (ends in "publication"): never a person's review
const STAFF = { id: null as unknown as string, name: ACTOR };
const APPROVER = 'Owner decision 17 of 8 December 2026 (no human review queue: final decision of independent judges)';
const TODAY = '2026-12-08';
const WITHHELD = '[name withheld: private individual]';
const def = () => observatory('public-procurement')!;

interface Fix { field: string; value: unknown; quote?: string }
interface Decision { id: string; decision: 'publish' | 'reject'; basis: string; reason: string; fixes: Fix[]; redact_names: string[]; decided_by: string; line: number }
const readFinal = (): Decision[] => fs.readFileSync(FINAL, 'utf8').split('\n').map((l, i) => [l, i + 1] as const).filter(([l]) => l.trim()).map(([l, line]) => ({ ...JSON.parse(l), line }));
const provenanceOf = (d: Decision) => `owner decision 17 of 8 Dec 2026; ${REL} line ${d.line}; ${d.basis} (${d.decided_by})`;

/** Supplier fixes written as prose by the tie-breaker: the list they describe (the qualifier goes to the notes). */
const SUPPLIERS: Record<string, string[]> = {
  'proc-2026-12-r2-uk-fts-0050': ['Waracle Limited', 'Methods Business and Digital Technology Ltd', 'Axiologik Limited', 'Atos IT Services UK Ltd'],
  'proc-2026-12-r2-eu-0191': ['VAN-TEC MEDICAL s.r.o. (part 3)'],
  'proc-2026-12-r2-eu-0206': ['Trusted Software Services Sp. z o.o. (package 2)'],
  'proc-2026-12-r2-eu-0233': ['KONSULTANT IT SP. Z O.O. (consortium leader)', 'MEDCORE PROJECT Sp. z o.o. (consortium member)'],
  'proc-2026-12-r2-eu-0234': ['TECHNET Sp. z o. o. (lot 3)', 'AIGORITHMICS Sp. z o. o. (lot 4)'],
  'proc-2026-12-r2-eu-0248': ['ALTERIS S.A. (package 3)'],
  'proc-2026-12-r2-eu-0326': ['Alteris S.A. (task 4)'],
  'proc-2026-12-r2-eu-0094': ['CAPGEMINI Engineering Research and Development SAS (lot 2)', 'DScience LTD (lot 2)'],
  'proc-2026-12-r2-eu-0075': ['GOV-IS SISTEMSKE INTEGRACIJE D.O.O. (lot 2)'],
  'proc-2026-12-r2-eu-0278': ['SIA "Adaptive" (lot 2)'],
};
/** Extra public notes where the prose of a supplier fix carries a qualifier. */
const EXTRA_NOTES: Record<string, string[]> = {
  'proc-2026-12-r2-eu-0234': ['Suppliers: winners are paired with lots by the order in which TED lists winners and tenders.'],
  'proc-2026-12-r2-eu-0278': ['Suppliers: the winner is paired with lot 2 by the order in which TED lists winners and tenders.'],
};
/** What the value is, where the judges changed the value and gave no label (the record's old label described the old figure). */
const LOT_LABEL = 'value of the lot(s) in scope, as stated in the result notice (not the notice total; see the lot note in the summary)';
const LABELS: Record<string, string> = {
  'PP-4506859F': LOT_LABEL, 'PP-6583F75A': LOT_LABEL, 'PP-B770C326': LOT_LABEL, 'PP-CFFB0AAB': LOT_LABEL,
  'proc-2026-12-r2-eu-0129': LOT_LABEL, 'proc-2026-12-r2-eu-0191': LOT_LABEL, 'proc-2026-12-r2-eu-0206': LOT_LABEL, 'proc-2026-12-r2-eu-0233': LOT_LABEL,
  'proc-2026-12-r2-eu-0234': LOT_LABEL, 'proc-2026-12-r2-eu-0248': LOT_LABEL, 'proc-2026-12-r2-eu-0271': LOT_LABEL, 'proc-2026-12-r2-eu-0326': LOT_LABEL,
  'proc-2026-12-r2-eu-0075': LOT_LABEL, 'proc-2026-12-r2-eu-0080': LOT_LABEL, 'proc-2026-12-r2-eu-0278': LOT_LABEL,
  'proc-2026-12-r2-eu-0310': 'value of this lot, as stated in the result notice (not the framework total; see the note in the summary)',
  'proc-2026-12-r2-eu-0311': 'value of this lot, as stated in the result notice (not the framework total; see the note in the summary)',
  'proc-2026-12-r2-eu-0315': 'value of this lot, as stated in the result notice (not the framework total; see the note in the summary)',
  'proc-2026-12-r2-eu-0320': 'value of this lot, as stated in the result notice (not the framework total; see the note in the summary)',
  'proc-2026-12-r2-eu-0373': 'winning tender value, as stated in the result notice (not the notice\'s total value)',
  'PP-2B6EEE87': 'award amount, as stated in the notice data (SAM.gov)',
  'proc-2026-12-r2-eu-0007': 'not stated (the notice\'s figures disagree; see the note in the summary)',
  'PP-8B7D2D02': 'not stated (the figure in the notice cannot be the contract value; see the note in the summary)',
  'proc-2026-12-r2-eu-0302': 'not stated (the notice publishes no value)',
};
const KEEP_LABEL = /^TED total-value:/;   // the value is the notice's total value: the record's label already says so
const NOTE_PREFIX: Record<string, string> = {
  scope_note: 'Scope', value_note: 'Value', lots_note: 'Lots', ai_basis_note: 'Why it counts as AI', buyer_note: 'Buyer', procedure_note: 'Procedure',
  status_note: 'Status', title_note: 'Title', suppliers_note: 'Supplier', description: 'What is bought',
};
const MARK = ' (summary: aipolicy)';
const canon = (v: unknown) => JSON.stringify(v ?? null);
const sentence = (s: string) => (/[.!?)"]$/.test(s.trim()) ? s.trim() : `${s.trim()}.`);

/** Replace every name (longest first, case-insensitive) in a string. */
function redact(s: string, names: string[]): string {
  let out = s;
  for (const n of [...names].sort((a, b) => b.length - a.length)) {
    const re = new RegExp(n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    out = out.replace(re, WITHHELD);
  }
  return out;
}
const redactAny = (v: unknown, names: string[]): unknown => typeof v === 'string' ? redact(v, names) : Array.isArray(v) ? v.map((x) => redactAny(x, names)) : v;

export interface Outcome { id: string; record_id: string; line: number; decision: string; before: string; after: string; changed: string[]; fixes: { field: string; disposition: string }[]; redacted?: string[]; note?: string }

async function idOf(db: Db, key: string): Promise<string> {
  if (key.startsWith('PP-')) return key;
  const r = (await db.query<{ id: string }>(`SELECT id FROM ppr_contracts WHERE research_id = $1`, [key])).rows;
  if (r.length !== 1) throw new Error(`${key}: ${r.length} records carry this research line`);
  return r[0]!.id;
}

/** The redaction patch of a record (fields, claims, sources) — empty when no name is in it. */
function redaction(cur: FullRecord, names: string[]) {
  const D = def();
  const fields: Record<string, unknown> = {};
  const hit: string[] = [];
  for (const f of D.fields) {
    const v = cur[f.name];
    if (v == null) continue;
    const r = redactAny(v, names);
    if (canon(r) !== canon(v)) { fields[f.name] = r; hit.push(f.name); }
  }
  let claims: ObsClaim[] | null = cur.claims.map((c) => ({ ...c, quote: c.quote == null ? c.quote : redact(c.quote, names), statement: c.statement == null ? c.statement : redact(c.statement, names) }));
  if (canon(claims) === canon(cur.claims)) claims = null; else hit.push('claims');
  let sources: ObsSource[] | null = cur.sources.map((s) => ({ ...s, title: s.title == null ? s.title : redact(s.title, names), quote: s.quote == null ? s.quote : redact(s.quote, names), supports: s.supports == null ? s.supports : redact(s.supports, names) }));
  if (canon(sources) === canon(cur.sources)) sources = null; else hit.push('sources');
  return { fields, claims, sources, hit };
}

function summaryWith(cur: FullRecord, suppliers: string[] | null, notes: string[]): string {
  let s = String(cur.purpose_summary ?? '').trim();
  const marked = s.endsWith(MARK.trim());
  if (marked) s = s.slice(0, -MARK.trim().length).trim();
  if (suppliers) {
    const m = /(; (?:winners?|suppliers?|awardees?): )(.*)$/s.exec(s);
    if (m) s = `${s.slice(0, m.index)}${m[1]}${suppliers.join(', ')}.`;
    else for (const old of (cur.suppliers as string[] | null) ?? []) if (!suppliers.includes(old) && s.includes(old)) throw new Error(`${cur.id}: the summary names a supplier the judges removed (${old})`);
  }
  for (const n of notes) if (!s.includes(n)) s = `${s} ${n}`;
  return `${s}${MARK}`;
}

async function applyOne(db: Db, d: Decision, dry: boolean): Promise<Outcome> {
  const D = def();
  const id = await idOf(db, d.id);
  const cur = await loadRecord(db, D, id);
  if (!cur) throw new Error(`${d.id}: not in the database`);
  const before = cur.state as string;
  const prov = provenanceOf(d);
  const holds = (await db.query<{ id: number; state: string }>(`SELECT id::int AS id, state FROM pub_holds WHERE subject_type = 'obs_records' AND subject_id = $1 ORDER BY id`, [id])).rows;
  const by = { name: ACTOR, staffId: null };
  const names = d.redact_names ?? [];
  const out: Outcome = { id: d.id, record_id: id, line: d.line, decision: d.decision, before, after: before, changed: [], fixes: [] };

  if (d.decision === 'reject') {
    if (d.fixes.length) throw new Error(`${d.id}: a reject with fixes`);
    if (before === 'published') throw new Error(`${d.id}: published; a reject would need an unpublish with a reason`);
    const red = names.length ? redaction(cur, names) : null;
    if (red?.hit.length) out.redacted = red.hit;
    if (dry) return { ...out, after: before === 'unpublished' || before === 'rejected' ? before : 'rejected', note: d.reason.slice(0, 300) };
    if (red?.hit.length) {
      await applyCheckCorrections(db, D, id, { fields: red.fields, ...(red.sources ? { sources: red.sources } : {}), ...(red.claims ? { claims: red.claims } : {}) }, ACTOR,
        `Names of private individuals removed before the judges' decision (${prov}): ${red.hit.join(', ')}.`);
    }
    let after = before;
    if (before !== 'rejected' && before !== 'unpublished') {
      after = (await rejectByDecision(db, D, id, { by: ACTOR, reason: `Rejected by the independent judges (owner decision 17 of 8 Dec 2026; not published, kept): ${d.reason}`, reference: prov })).state;
      await audit({ db }, STAFF, 'rejected a candidate of the Public AI Procurement Database (independent judges, owner decision 17; kept, not deleted)', id,
        { research_line: d.id, reason: d.reason.slice(0, 1500), line: d.line, basis: d.basis });
    }
    for (const h of holds) if (h.state !== 'rejected') await decideHold(db, h.id, 'rejected', by, `Rejected by the independent judges (${prov}).`);
    return { ...out, after, note: d.reason.slice(0, 300) };
  }

  // publish: the judges' fixes
  const fields: Record<string, unknown> = {};
  const notes: string[] = [];
  const quotes: Record<string, string> = {};
  let suppliers: string[] | null = null;
  const fixes = d.fixes.map((f) => {
    const disp = (s: string) => ({ field: f.field, disposition: s });
    const v = f.value;
    switch (f.field) {
      case 'value_amount': {
        const n = String(v).trim().toLowerCase() === 'not stated' ? null : Number(String(v).replace(/,/g, ''));
        if (n != null && !Number.isFinite(n)) throw new Error(`${d.id}: value_amount ${String(v)}`);
        fields.value_amount = n;
        if (f.quote && n != null) quotes.value_amount = f.quote;
        return disp(n == null ? 'applied: value_amount empty ("not stated")' : `applied: value_amount ${n}`);
      }
      case 'value_currency': case 'currency': fields.value_currency = String(v).trim().toUpperCase(); return disp(`applied: value_currency ${String(v)}`);
      case 'value_label': fields.value_label = String(v).slice(0, 200); return disp('applied: value_label');
      case 'suppliers': {
        const s = String(v).trim();
        suppliers = s.startsWith('["') ? (JSON.parse(s) as string[]) : /^\[name withheld/.test(s) ? [s] : SUPPLIERS[d.id] ?? (() => { throw new Error(`${d.id}: suppliers written as prose without a list`); })();
        fields.suppliers = suppliers;
        if (f.quote) quotes.suppliers = f.quote;
        return disp(`applied: suppliers ${suppliers.join('; ')}`);
      }
      case 'why_ai_quote': case 'purpose_quote': fields[f.field] = String(v); quotes[f.field] = String(v); return disp(`applied: ${f.field}`);
      default: {
        const p = NOTE_PREFIX[f.field];
        if (!p) throw new Error(`${d.id}: no disposition for the fix "${f.field}"`);
        notes.push(sentence(`${p}: ${String(v)}`));
        return disp('applied: added to the plain summary (ours), as the judges\' note');
      }
    }
  });
  notes.push(...(EXTRA_NOTES[d.id] ?? []));
  if ('value_amount' in fields && !('value_label' in fields)) {
    const q = d.fixes.find((f) => f.field === 'value_amount')!.quote ?? '';
    if (LABELS[d.id]) fields.value_label = LABELS[d.id];
    else if (fields.value_amount != null && KEEP_LABEL.test(q)) { /* the record's label (total value of the result notice) stays right */ }
    else throw new Error(`${d.id}: value changed without a label`);
  }
  if (suppliers || notes.length) {
    const s = summaryWith({ ...cur, ...fields } as FullRecord & { suppliers: string[] }, suppliers, notes);
    if (s.length > 1000) throw new Error(`${d.id}: summary too long (${s.length})`);
    fields.purpose_summary = s;
  }
  // the independent check: recorded as passed by the judges' decision
  const checkLine = `Independent check under owner decision 17 (8 Dec 2026): judges A and B re-opened the official source${d.basis === 'tie-break' ? ' and the tie-breaker re-opened it again' : ''}; final decision publish (${REL} line ${d.line}). Recorded as the passed check; not yet reviewed by a person.`;
  if (cur.check_status !== 'passed') fields.check_status = 'passed';
  if (!String(cur.check_notes ?? '').includes(checkLine)) {
    const old = String(cur.check_notes ?? '').trim();
    fields.check_notes = old ? `${checkLine} Earlier: ${old}`.slice(0, 4000) : checkLine;
  }
  const settle = `Decided by the independent judges (${prov}): published; not yet reviewed by a person.`;
  if (!String(cur.editor_notes ?? '').includes(settle)) fields.editor_notes = [cur.editor_notes, settle].filter(Boolean).join('\n\n');
  // claims (supporting quotations) of the fixed fields
  let claims: ObsClaim[] | null = null;
  const touched = new Set(['value_amount', 'suppliers', 'why_ai_quote', 'purpose_quote'].filter((k) => k in fields));
  if (touched.size) {
    claims = cur.claims.filter((c) => !(touched.has(c.field) && (fields[c.field] == null || quotes[c.field]))).map((c) => ({ ...c }));
    for (const k of touched) if (fields[k] != null && quotes[k]) claims.push({ field: k, statement: null, quote: quotes[k]!, page: null, section: null, source_index: 0 } as ObsClaim);
  }
  // names of private individuals: out of every field, claim and source
  let sources: ObsSource[] | null = null;
  if (names.length) {
    for (const k of Object.keys(fields)) fields[k] = redactAny(fields[k], names);
    if (claims) claims = claims.map((c) => ({ ...c, quote: c.quote == null ? c.quote : redact(c.quote, names) }));
    const red = redaction({ ...cur, ...fields, ...(claims ? { claims } : {}) } as FullRecord, names);
    Object.assign(fields, red.fields);
    if (red.claims) claims = red.claims;
    if (red.sources) sources = red.sources;
    out.redacted = red.hit;
  }
  for (const k of Object.keys(fields)) if (canon(fields[k]) === canon(cur[k] ?? (Array.isArray(fields[k]) ? [] : null))) delete fields[k];
  const claimKey = (l: ObsClaim[]) => canon(l.map((c) => `${c.field}|${c.quote ?? ''}|${c.statement ?? ''}`).sort());
  if (claims && claimKey(claims) === claimKey(cur.claims)) claims = null;
  const changed = [...Object.keys(fields).filter((k) => k !== 'editor_notes'), ...(claims ? ['claims'] : []), ...(sources ? ['sources'] : [])];
  out.changed = changed; out.fixes = fixes;
  if (dry) return { ...out, after: 'published', note: String(fields.purpose_summary ?? '').slice(0, 1000) || undefined };

  if (Object.keys(fields).length || claims || sources) {
    const note = `Fixes of the independent judges applied (${prov}). Changed: ${changed.join(', ') || 'none'}. ${fixes.map((f) => `${f.field}: ${f.disposition}`).join('; ')}`.slice(0, 3900);
    await applyCheckCorrections(db, D, id, { fields, ...(sources ? { sources } : {}), ...(claims ? { claims } : {}) }, ACTOR, note, { allowPublished: before === 'published' });
  }
  if (before !== 'published') {
    try {
      await publishByOwnerDecision(db, D, id, { approver: APPROVER, publisher: PUBLISHER, checkedOn: TODAY,
        relaxRequired: DECISION_RELAXED_REQUIRED[D.dataset] ?? [], relaxItems: DECISION_RELAXED_ITEMS[D.dataset] ?? [],
        reference: `docs/prompts/OWNER-DECISIONS-2026-12-08.md, owner decision 17; ${REL} line ${d.line} (judges A and B, tie-breaker)`,
        note: `Published under owner decision 17 (no human review queue) after the decision of the independent judges: not yet reviewed by a person. ${prov}.` });
    } catch (e) {
      if (e instanceof ObservatoryError) throw new Error(`${d.id}: not published: ${e.code} ${JSON.stringify((e.extra as any)?.open ?? e.extra)}`);
      throw e;
    }
  }
  for (const h of holds) if (h.state !== 'published') await decideHold(db, h.id, 'published', by, `Published under owner decision 17 (${prov}); not yet reviewed by a person.`);
  if (before !== 'published') await audit({ db }, STAFF, 'published a candidate of the Public AI Procurement Database (independent judges, owner decision 17; not yet reviewed by a person)', id,
    { research_line: d.id, fields: changed, line: d.line, basis: d.basis });
  return { ...out, after: 'published' };
}

/** No private individual's name in any record of the file that carries names to remove (fields, sources, claims). */
async function checkNames(db: Db, finals: Decision[]) {
  const hits: string[] = [];
  for (const d of finals.filter((x) => x.redact_names?.length)) {
    const r = await loadRecord(db, def(), await idOf(db, d.id));
    const text = JSON.stringify(r).toLowerCase();
    for (const n of d.redact_names) if (text.includes(n.toLowerCase())) hits.push(`${d.id}: ${n}`);
  }
  return hits;
}

export async function applyProcurementAdjudication(db: Db, o: { log?: (s: string) => void; dry?: boolean } = {}) {
  const log = o.log ?? (() => {});
  const finals = readFinal();
  if (finals.length !== 615 || new Set(finals.map((x) => x.id)).size !== 615) throw new Error(`expected 615 unique decisions, found ${finals.length}`);
  const out: Outcome[] = [];
  for (const d of finals) {
    const r = await applyOne(db, d, !!o.dry);
    out.push(r);
    log(`${d.id} (${r.record_id}): ${d.decision} ${r.before} → ${r.after}${r.changed.length ? ` (${r.changed.join(', ')})` : ''}${r.redacted?.length ? ` [names removed: ${r.redacted.join(', ')}]` : ''}`);
  }
  if (!o.dry) {
    const names = await checkNames(db, finals);
    if (names.length) throw new Error(`private names found: ${names.length} (${names.map((x) => x.split(':')[0]).join(', ')})`);
  }
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const arg = (name: string) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : undefined; };
  const dry = process.argv.includes('--dry');
  const url = arg('--db') ?? process.env.DATABASE_URL;
  if (!url) { console.error('Give the database with --db or DATABASE_URL.'); process.exit(2); }
  const db = await openDb(url);
  try {
    const one = async (sql: string, p: unknown[] = []) => (await db.query<any>(sql, p)).rows;
    const ids = async () => Promise.all(readFinal().map((x) => idOf(db, x.id)));
    const countsOf = async () => {
      const all = await ids();
      return {
        public_procurement: await one(`SELECT state, count(*)::int AS n FROM obs_records WHERE dataset = 'public-procurement' GROUP BY 1 ORDER BY 1`),
        holds_still_held: (await one(`SELECT count(*)::int AS n FROM pub_holds WHERE subject_type = 'obs_records' AND subject_id = ANY($1::text[]) AND state = 'held'`, [all]))[0].n,
        open_review_tasks: await one(`SELECT queue, count(*)::int AS n FROM rev_tasks WHERE subject_id = ANY($1::text[]) AND state <> 'resolved' GROUP BY 1`, [all]),
      };
    };
    const before = await countsOf();
    const out = await applyProcurementAdjudication(db, { log: (s) => console.log(s), dry });
    const after: Record<string, unknown> = {};
    if (!dry) {
      const step = async (name: string, f: () => Promise<unknown>) => { try { after[name] = await f(); } catch (e) { after[name] = { error: (e as Error).message.slice(0, 300) }; } };
      await step('review_tasks', async () => { const { syncReview } = await import('../src/modules/review/sync.js'); await syncReview(db, 'adjudication-apply'); return { ok: true }; });
      await step('search', async () => { const { runSearchSync } = await import('../src/jobs/search-sync.js'); await runSearchSync(db, 'adjudication-apply'); return { ok: true }; });
      await step('owner_review_list', async () => {
        const { reviewQueue } = await import('../src/admin/public-procurement.js');
        const all = new Set(await ids());
        const q = await reviewQueue(db);
        return { listed: q.length, of_this_file: q.filter((i) => all.has(i.id)).length };
      });
    }
    const counts = await countsOf();
    const report = { date: TODAY, dry, actor: ACTOR, publisher: PUBLISHER, input: REL, counts_before: before, counts, after,
      totals: { publish: out.filter((x) => x.decision === 'publish').length, reject: out.filter((x) => x.decision === 'reject').length,
        published_now: out.filter((x) => x.decision === 'publish' && x.after === 'published').length, rejected_now: out.filter((x) => x.decision === 'reject' && x.after === 'rejected').length,
        fixes: out.reduce((n, x) => n + x.fixes.length, 0), records_with_names_removed: out.filter((x) => x.redacted?.length).map((x) => x.id) },
      outcomes: out };
    console.log(JSON.stringify({ totals: report.totals, counts_before: before, counts, after }, null, 1));
    if (arg('--report')) fs.writeFileSync(arg('--report')!, JSON.stringify(report, null, 1) + '\n');
  } finally { await db.close?.(); }
}
