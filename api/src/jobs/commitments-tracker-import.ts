// Importer of the Commitments Tracker research files (Monday prompt of 7 Dec 2026, Phase 2 B and Phase 10 A;
// docs/COMMITMENTS-TRACKER.md §5). NOT run by the build: the owner's workflow runs it at the start of Phase 3.
//
//   npm run commitments-tracker:import -- [file.jsonl …] [--dry-run]
//   (no files: every api/data/research-2026-12/commitments/*.jsonl except *-check.jsonl)
//
// One JSON line = one single promise, in the snake_case keys of docs/COMMITMENTS-TRACKER.md §2, plus
//   "quotes"  { field: supporting quote }  → one claim per field (claim:<field>)
//   "sources" [{ url, title?, type?, retrieved?, quote? }]
//   "check"   { status: passed | uncertain | failed, notes, date? } — or a line { id, status|verdict, notes } in batch-N-check.jsonl
// The batch's gate (the 10% check gate) is read from batch-N-check.md / .json beside the file (as Where to turn).
//
// DECISION P (owner, 2 Dec 2026): a promise is PUBLISHED by the owner's decision (label "not yet reviewed by a person")
// when its check passed, the batch's gate passed, nothing holds it and no private individual is named; otherwise it is
// HELD (pub_holds). A status of "not kept" does NOT hold the record: the record is published and shows "not yet assessed"
// (database trigger ctr_promise_status) until the owner accepts "not kept" in the review queue; its evidence is kept in the
// internal assessed_* fields only (never as a public source or claim before the acceptance).
// Rule 7: a status that needs evidence (kept, partly kept, not kept, withdrawn, extended) but has none is recorded as
// "not yet assessed"; "extended" needs the later date and the announcement; "not yet due" needs a check-by date.
// Idempotent: the key is research:commitments-tracker:<id>; an existing promise is never overwritten. Nothing is deleted.
// After a run that published something, a dated snapshot is taken (ds_snapshots). No AI.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import '../modules/datasets/index.js';
import { COMMITMENTS_TRACKER, EVIDENCED, NONE_STATED } from '../modules/datasets/commitments-tracker/definition.js';
import { createRecord, publishByOwnerDecision, ObservatoryError, type Actor, type OwnerDecision } from '../modules/observatory/store.js';
import type { ObsClaim, ObsSource } from '../modules/observatory/types.js';
import { addHold } from '../modules/publishing/holds.js';
import { takeSnapshot } from '../modules/api/snapshots.js';
import { checkStatus, readGate, readVerdicts, type CheckStatus, type Gate } from './where-to-turn-import.js';

export const RESEARCH_DIR = fileURLToPath(new URL('../../data/research-2026-12/commitments/', import.meta.url));
export const CHECK_NAME = 'independent source check 2026-12 (commitments tracker)';
export const DECISION: Omit<OwnerDecision, 'checkedOn' | 'note'> = {
  approver: 'Owner decision P of 2 December 2026 (publish first, review later)',
  publisher: 'Commitments Tracker research publication',
  reference: 'docs/architecture/DECISIONS.md, 2 Dec 2026, "Publish first, review later (decision P, owner)"; independent check of the research batch',
};
const SYSTEM: Actor = { name: 'commitments-tracker importer', kind: 'system' };

interface Evidence { url?: string; quote?: string; type?: string; date?: string; title?: string }
export interface ResearchLine {
  id?: string; organisation_name?: string; organisation?: string; organisation_type?: string; country?: string;
  instrument_name?: string; instrument?: string; instrument_type?: string; instrument_key?: string; instrument_item?: string | number; instrument_date?: string; instrument_url?: string;
  promise_quote?: string; promise_summary?: string; topic?: string; due_date?: string | null; due_quote?: string | null;
  check_by_date?: string | null; check_by_basis?: string | null; check_by_quote?: string | null; what_would_show_kept?: string | null;
  status?: string; evidence?: Evidence[] | Evidence | null; evidence_url?: string; evidence_quote?: string; evidence_type?: string; evidence_date?: string; date_assessed?: string | null;
  extended_to?: string | null; extension_url?: string | null; extension_quote?: string | null;
  disputed?: boolean | string | null; organisation_position?: string | null; organisation_position_url?: string | null;
  quotes?: Record<string, string>; sources?: { url: string; title?: string; type?: string; retrieved?: string; quote?: string }[];
  check?: { status?: string; notes?: string; date?: string }; date_retrieved?: string; held_reason?: string | null; notes?: string | null; names_private_individual?: boolean;
}
export interface Outcome { file: string; gate: Gate; lines: number; published: string[]; held: { id: string; reason: string }[]; not_kept_waiting: string[]; downgraded: { id: string; from: string; why: string }[]; existing: number; invalid: { line: number; error: string }[] }

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : null);
const isUrl = (v: unknown) => typeof v === 'string' && /^https?:\/\/\S+$/i.test(v.trim());
const host = (u: unknown) => { try { return new URL(String(u)).hostname.replace(/^www\./, ''); } catch { return null; } };
const DATE = /^\d{4}(-\d{2}(-\d{2})?)?$/;
const date = (v: unknown) => { const s = str(v); return s && DATE.test(s) ? s : null; };
const key = (v: unknown) => String(v ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
const oneOf = (v: unknown, list: string[], alias: Record<string, string> = {}) => { const k = key(v); const t = alias[k] ?? k; return list.includes(t) ? t : null; };

export const orgType = (v: unknown) => oneOf(v, ['company', 'government', 'international_group'], { international: 'international_group', international_organisation: 'international_group', international_organization: 'international_group', summit: 'international_group', group: 'international_group' });
export const instrumentType = (v: unknown) => oneOf(v, ['voluntary_commitment', 'safety_framework', 'summit_declaration', 'other'], { voluntary_commitments: 'voluntary_commitment', framework: 'safety_framework', declaration: 'summit_declaration' });
export const topic = (v: unknown) => oneOf(v, ['security_testing', 'information_sharing', 'transparency', 'watermarking', 'risk_thresholds', 'incident_reporting', 'other']);
/** "partly kept" → partly_kept; unknown words are null (never guessed). */
export const status = (v: unknown) => oneOf(v, ['kept', 'partly_kept', 'not_kept', 'withdrawn', 'not_yet_assessed', 'not_yet_due', 'extended'], { partially_kept: 'partly_kept', partial: 'partly_kept', broken: 'not_kept', not_assessed: 'not_yet_assessed', unassessed: 'not_yet_assessed' });
const evidenceType = (v: unknown) => oneOf(v, ['own_report', 'official_evaluation', 'regulator_finding', 'official_statement', 'other'], { organisation_report: 'own_report', company_report: 'own_report', regulator: 'regulator_finding', evaluation: 'official_evaluation' });
const SOURCE_OF_EVIDENCE: Record<string, string> = { own_report: 'organisation_document', official_evaluation: 'official_evaluation', regulator_finding: 'regulator', official_statement: 'official_record', other: 'other' };
const SOURCE_TYPES = ['instrument', 'organisation_document', 'official_evaluation', 'regulator', 'official_record', 'news', 'other'];

/** The instrument keys the go-live threshold counts, from the instrument's name and date (research files may omit them). */
export function instrumentKeyOf(name: string | null, date: string | null): string | null {
  const n = String(name ?? '').toLowerCase();
  if (/frontier ai safety commitments/.test(n)) return 'seoul_frontier_2024';
  if (/voluntary (ai )?commitments/.test(n) && String(date ?? '').startsWith('2023')) return 'us_voluntary_2023';
  return null;
}

/** The shape the research helpers write (Phase 2 B research of 7 Dec 2026) → the flat keys of docs/COMMITMENTS-TRACKER.md §2:
 *  `instrument` { name, type, date, url, issuer }, `promise_number`, `summary_aipolicy`, evidence { document, document_date },
 *  quotes keyed `organisation` / `promise` / `status`, and a free-text check_by_basis (kept in the internal notes). */
export function flatten(raw: Record<string, any>): ResearchLine {
  const x: Record<string, any> = { ...raw };
  const inst = raw.instrument && typeof raw.instrument === 'object' ? raw.instrument : null;
  if (inst) {
    x.instrument_name ??= inst.name; x.instrument_type ??= inst.type; x.instrument_date ??= inst.date; x.instrument_url ??= inst.url;
    delete x.instrument;
  }
  x.instrument_item ??= raw.promise_number;
  if (x.promise_summary == null && typeof raw.summary_aipolicy === 'string') x.promise_summary = raw.summary_aipolicy.replace(/\s*\(summary: aipolicy\)\s*$/i, '').trim();
  x.instrument_key ??= instrumentKeyOf(x.instrument_name ?? null, x.instrument_date ?? null);
  if (Array.isArray(raw.evidence)) x.evidence = raw.evidence.map((e: any) => ({ ...e, title: e.title ?? e.document, date: e.date ?? e.document_date }));
  if (raw.quotes && typeof raw.quotes === 'object') {
    const alias: Record<string, string> = { organisation: 'organisation_name', promise: 'promise_quote', status: 'evidence_quote' };
    x.quotes = Object.fromEntries(Object.entries(raw.quotes).map(([k, v]) => [alias[k] ?? k, v]));
  }
  const basis = typeof raw.check_by_basis === 'string' ? raw.check_by_basis.trim() : '';
  if (basis && !['due_date', 'report_or_decision_date', 'none_stated'].includes(basis)) {
    x.check_by_basis = /^no date stated/i.test(basis) || !raw.check_by_date ? 'none_stated' : raw.due_date && raw.due_date === raw.check_by_date ? 'due_date' : 'report_or_decision_date';
    x.notes = [raw.notes, `Check-by basis (research): ${basis}`].filter(Boolean).join(' ');
  }
  if (raw.organisation_type_note) x.notes = [x.notes, `Kind of organisation: ${raw.organisation_type_note}`].filter(Boolean).join(' ');
  if (raw.possible_duplicate_of) x.notes = [x.notes, `Possible duplicate of: ${raw.possible_duplicate_of}`].filter(Boolean).join(' ');
  return x as ResearchLine;
}

/** One research line → the scaffold's record input, the claims, why it must be held (null: it may be published). */
export function mapLine(x0: ResearchLine, o: { gate: Gate; verdict?: { status: CheckStatus | null; notes: string | null } }) {
  const x = flatten(x0 as Record<string, any>);
  const org = str(x.organisation_name) ?? str(x.organisation);
  if (!org) throw new Error('organisation_name is missing');
  if (!str(x.promise_quote)) throw new Error('promise_quote is missing');
  if (!isUrl(x.instrument_url)) throw new Error('instrument_url is missing or not a web address');
  const instrumentUrl = x.instrument_url!.trim();
  const oType = orgType(x.organisation_type), iType = instrumentType(x.instrument_type), tp = topic(x.topic);
  const reasons: string[] = [], notes: string[] = [];

  // the status and its evidence (rule 7: never a status without evidence)
  const ev: Evidence[] = (Array.isArray(x.evidence) ? x.evidence : x.evidence ? [x.evidence] : []).filter((e) => e && isUrl(e.url));
  if (!ev.length && isUrl(x.evidence_url)) ev.push({ url: x.evidence_url, quote: x.evidence_quote, type: x.evidence_type, date: x.evidence_date });
  const first = ev.find((e) => str(e.quote)) ?? null;
  const given = status(x.status ?? 'not_yet_assessed');
  let st = given ?? 'not_yet_assessed';
  let downgraded: { from: string; why: string } | null = null;
  if (!given) { downgraded = { from: String(x.status), why: 'not one of the seven statuses' }; reasons.push(`status "${x.status}" is not one of the seven statuses`); }
  const extendedTo = date(x.extended_to), checkBy = date(x.check_by_date);
  if (EVIDENCED.includes(st) && !first) { downgraded = { from: st, why: 'no evidence (address and words)' }; st = 'not_yet_assessed'; }
  if (st === 'extended' && !(extendedTo && isUrl(x.extension_url))) { downgraded = { from: st, why: 'no later date or no announcement' }; st = 'not_yet_assessed'; }
  if (st === 'not_yet_due' && !checkBy) { downgraded = { from: st, why: 'no check-by date' }; st = 'not_yet_assessed'; }
  if (downgraded) notes.push(`Status "${downgraded.from}" recorded as "not yet assessed": ${downgraded.why} (rule 7).`);
  const masked = st === 'not_kept';   // shown as "not yet assessed" until the owner accepts it: its evidence stays internal

  // sources: the instrument itself always; research sources; the evidence (unless masked)
  const instHost = host(instrumentUrl);
  const typeOf = (url: string, t?: string) => oneOf(t, SOURCE_TYPES, { organisation: 'organisation_document', own_report: 'organisation_document', regulator_finding: 'regulator', official: 'official_record' })
    ?? (url === instrumentUrl || (instHost && host(url) === instHost) ? 'instrument' : 'other');
  const sources: ObsSource[] = [];
  const add = (s: ObsSource) => { if (!sources.some((y) => y.url === s.url)) sources.push(s); };
  add({ url: instrumentUrl, title: str(x.instrument_name) ?? str(x.instrument), publisher: null, source_type: 'instrument', role: 'supporting', quote: str(x.promise_quote), date: date(x.instrument_date), ok: true, origin: 'research' } as ObsSource);
  const evUrls = new Set(ev.map((e) => e.url!.trim()));
  for (const s of x.sources ?? []) {
    if (!isUrl(s.url) || (masked && evUrls.has(s.url.trim()))) continue;
    add({ url: s.url.trim(), title: str(s.title), publisher: null, source_type: typeOf(s.url.trim(), s.type), role: 'supporting', quote: str(s.quote), date: null, ok: true,
      last_checked: s.retrieved ? `${s.retrieved}T00:00:00Z` : null, origin: 'research' } as ObsSource);
  }
  if (!masked) for (const e of ev) add({ url: e.url!.trim(), title: str(e.title), publisher: null, source_type: SOURCE_OF_EVIDENCE[evidenceType(e.type) ?? 'other'] ?? 'other', role: 'supporting', quote: str(e.quote), date: date(e.date), ok: true, origin: 'research' } as ObsSource);
  if (isUrl(x.extension_url)) add({ url: x.extension_url!.trim(), title: null, publisher: null, source_type: 'organisation_document', role: 'supporting', quote: str(x.extension_quote), date: null, ok: true, origin: 'research' } as ObsSource);
  if (isUrl(x.organisation_position_url)) add({ url: x.organisation_position_url!.trim(), title: null, publisher: null, source_type: 'organisation_document', role: 'supporting', quote: str(x.organisation_position), date: null, ok: true, origin: 'research' } as ObsSource);

  // claims: one per quoted field; never the evidence of a masked status
  const known = new Set(COMMITMENTS_TRACKER.fields.filter((f) => f.public !== false).map((f) => f.name));
  const hidden = masked ? new Set(['status', 'evidence_url', 'evidence_quote', 'evidence_date', 'date_assessed', 'evidence']) : new Set<string>();
  const sourceIndexFor = (q: string) => { const k = q.replace(/\s+/g, ' ').trim().slice(0, 60); const i = sources.findIndex((s) => (s.quote ?? '').replace(/\s+/g, ' ').includes(k)); return i >= 0 ? i : 0; };
  const claims: ObsClaim[] = [{ field: 'promise_quote', quote: x.promise_quote!.trim(), source_index: 0 }];
  for (const [k0, q] of Object.entries(x.quotes ?? {})) {
    const k = k0 === 'evidence' ? 'evidence_quote' : k0;
    if (!known.has(k) || hidden.has(k) || hidden.has(k0) || !str(q) || k === 'promise_quote') continue;
    claims.push({ field: k, quote: q.trim(), source_index: sourceIndexFor(q) });
  }

  const check = checkStatus(x.check?.status) ?? o.verdict?.status ?? null;
  const country = String(x.country ?? '').trim().toUpperCase();
  const item = str(x.instrument_item);
  const summary = str(x.promise_summary);
  const due = str(x.due_date);
  const fields: Record<string, unknown> = {
    title: `${org} — ${str(x.instrument_name) ?? str(x.instrument) ?? 'instrument'}${item ? ` (${item})` : ''}: ${summary ?? x.promise_quote!.trim().slice(0, 120)}`.slice(0, 300),
    country: /^([A-Z]{2}|INT|EU)$/.test(country) ? country : oType === 'international_group' ? 'INT' : null,
    organisation_name: org, organisation_type: oType, instrument_name: str(x.instrument_name) ?? str(x.instrument), instrument_type: iType ?? 'other',
    instrument_key: str(x.instrument_key) && /^[a-z0-9_]{3,60}$/.test(x.instrument_key!.trim()) ? x.instrument_key!.trim() : null, instrument_item: item,
    instrument_date: date(x.instrument_date), instrument_url: instrumentUrl, promise_quote: x.promise_quote!.trim(), promise_summary: summary, topic: tp,
    due_date: due && DATE.test(due) ? due : NONE_STATED, due_quote: str(x.due_quote),
    check_by_date: checkBy, check_by_basis: oneOf(x.check_by_basis, ['due_date', 'report_or_decision_date', 'none_stated'], { report_date: 'report_or_decision_date', decision_date: 'report_or_decision_date', none: 'none_stated' }) ?? (checkBy ? null : 'none_stated'),
    check_by_quote: str(x.check_by_quote), what_would_show_kept: str(x.what_would_show_kept),
    assessed_status: st, assessed_evidence_url: st === 'not_yet_assessed' || st === 'not_yet_due' ? null : first?.url?.trim() ?? null,
    assessed_evidence_quote: st === 'not_yet_assessed' || st === 'not_yet_due' ? null : str(first?.quote), assessed_evidence_type: st === 'not_yet_assessed' || st === 'not_yet_due' ? null : evidenceType(first?.type),
    assessed_evidence_date: st === 'not_yet_assessed' || st === 'not_yet_due' ? null : date(first?.date), assessed_on: date(x.date_assessed) && /^\d{4}-\d{2}-\d{2}$/.test(x.date_assessed!) ? x.date_assessed : null,
    extended_to: extendedTo, extension_url: isUrl(x.extension_url) ? x.extension_url!.trim() : null, extension_quote: str(x.extension_quote),
    disputed: x.disputed === true || key(x.disputed) === 'yes' || key(x.disputed) === 'true' ? 'yes' : x.disputed === false || key(x.disputed) === 'no' ? 'no' : null,
    organisation_position: str(x.organisation_position), organisation_position_url: isUrl(x.organisation_position_url) ? x.organisation_position_url!.trim() : null,
    date_retrieved: date(x.date_retrieved) && /^\d{4}-\d{2}-\d{2}$/.test(x.date_retrieved!) ? x.date_retrieved : null,
    check_status: check, check_notes: [str(x.check?.notes) ?? o.verdict?.notes ?? null, ...notes].filter(Boolean).join(' ').slice(0, 4000) || null, held_reason: str(x.held_reason)?.slice(0, 2000) ?? null, research_notes: str(x.notes)?.slice(0, 4000) ?? null, research_id: str(x.id),
  };
  if (str(x.held_reason)) reasons.push(str(x.held_reason)!);
  if (x.names_private_individual) reasons.push('names a private individual');
  if (check !== 'passed') reasons.push(check ? `the independent check: ${check}` : 'no result of the independent check is recorded');
  if (o.gate !== 'passed') reasons.push(o.gate === 'failed' ? 'the batch failed the 10% check gate' : 'the batch\'s check gate is not recorded');
  if (!oType) reasons.push(`kind of organisation "${x.organisation_type ?? ''}" is not company, government or international group`);
  if (!tp) reasons.push(`topic "${x.topic ?? ''}" is not one of the seven topics`);
  if (fields.disputed === 'yes' && !fields.organisation_position) reasons.push('disputed, but the organisation\'s own position is not recorded');
  return { fields, sources, claims, masked, downgraded, holdReason: reasons.length ? reasons.join('; ') : null, checkedOn: x.check?.date ?? str(x.date_retrieved) ?? new Date().toISOString().slice(0, 10) };
}

export function researchFiles(dir = RESEARCH_DIR): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.jsonl') && !f.endsWith('-check.jsonl')).sort().map((f) => path.join(dir, f));
}

export async function importFile(db: Db, file: string, o: { dryRun?: boolean; log?: (s: string) => void } = {}): Promise<Outcome> {
  const log = o.log ?? (() => {});
  const gate = readGate(file), verdicts = readVerdicts(file);
  const out: Outcome = { file: path.basename(file), gate, lines: 0, published: [], held: [], not_kept_waiting: [], downgraded: [], existing: 0, invalid: [] };
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  for (let n = 0; n < lines.length; n++) {
    if (!lines[n]!.trim()) continue;
    out.lines++;
    let x: ResearchLine, m: ReturnType<typeof mapLine>;
    try { x = JSON.parse(lines[n]!); m = mapLine(x, { gate, verdict: x.id ? verdicts.get(String(x.id)) : undefined }); }
    catch (e) { out.invalid.push({ line: n + 1, error: (e as Error).message.slice(0, 300) }); continue; }
    const ref = String(x.id ?? n + 1);
    if (m.downgraded) out.downgraded.push({ id: ref, ...m.downgraded });
    if (o.dryRun) { if (m.holdReason) out.held.push({ id: ref, reason: m.holdReason }); else out.published.push(ref); if (m.masked) out.not_kept_waiting.push(ref); continue; }
    const k = `research:commitments-tracker:${x.id ?? `${path.basename(file)}:${n + 1}`}`;
    let id: string, created: boolean;
    try { ({ id, created } = await createRecord(db, COMMITMENTS_TRACKER, { key: k, fields: m.fields, sources: m.sources, claims: m.claims, origin: 'research:2026-12', origin_ref: String(x.id ?? '') }, SYSTEM)); }
    catch (e) { out.invalid.push({ line: n + 1, error: (e as Error).message.slice(0, 300) }); continue; }
    if (!created) { out.existing++; continue; }
    if (m.masked) out.not_kept_waiting.push(id);
    const hold = async (reason: string) => {
      await addHold(db, { subject_type: 'obs_records', subject_id: id, dataset: 'commitments-tracker', title: String(m.fields.title), check_name: CHECK_NAME, checked_on: m.checkedOn,
        verdict: String(m.fields.check_status ?? 'not_recorded'), reason, checked_urls: m.sources.map((s) => s.url), evidence: (m.fields.check_notes as string | null) ?? null, report: path.basename(file) });
      out.held.push({ id, reason });
    };
    if (m.holdReason) { await hold(m.holdReason); continue; }
    try {
      await publishByOwnerDecision(db, COMMITMENTS_TRACKER, id, { ...DECISION, checkedOn: m.checkedOn, note: `Published under decision P after the independent check (${path.basename(file)}, line ${n + 1}).` });
      out.published.push(id);
    } catch (e) {
      const why = e instanceof ObservatoryError ? `${e.code}: ${((e.extra as any)?.open ?? []).join(' | ') || e.message}` : (e as Error).message;
      await hold(`not published: ${why}`.slice(0, 1000));
    }
    log(`${id} ${out.published.includes(id) ? 'published' : 'held'}`);
  }
  return out;
}

/** Import every file; take a dated snapshot when something was published. */
export async function importCommitments(db: Db, files = researchFiles(), o: { dryRun?: boolean; log?: (s: string) => void; snapshotCounts?: { registryPublicMin: number; registryCellMin: number } } = {}) {
  const count = async () => Number((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM obs_records WHERE dataset = 'commitments-tracker'`)).rows[0]!.n);
  const before = await count();
  const outcomes: Outcome[] = [];
  for (const f of files) outcomes.push(await importFile(db, f, o));
  const after = await count();
  let snapshot: string | null = null;
  if (!o.dryRun && outcomes.some((x) => x.published.length)) {
    const r = await takeSnapshot(db, 'commitments-tracker', { by: SYSTEM.name, dictionaryVersion: null, counts: o.snapshotCounts ?? { registryPublicMin: 50, registryCellMin: 10 } });
    snapshot = r.snapshot.version;
  }
  return { records_before: before, records_after: after, snapshot, files: outcomes };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { openDb } = await import('../open-db.js');
  const { migrate } = await import('../migrate.js');
  const args = process.argv.slice(2);
  const files = args.filter((a) => !a.startsWith('--'));
  const url = process.env.DATABASE_URL;
  if (!url) { console.error('DATABASE_URL is required'); process.exit(2); }
  const db = await openDb(url);
  await migrate(db);
  console.log(JSON.stringify(await importCommitments(db, files.length ? files.map((f) => path.resolve(f)) : researchFiles(), { dryRun: args.includes('--dry-run') }), null, 1));
  await db.close();
}
