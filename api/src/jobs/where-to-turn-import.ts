// Importer of the Where to turn research files (Monday prompt of 7 Dec 2026, Phase 2 A and Phase 3; docs/WHERE-TO-TURN.md §5).
//
//   npm run where-to-turn:import -- [file.jsonl …] [--dry-run]
//   (no files: every api/data/research-2026-12/where-to-turn/*.jsonl except *-check.jsonl)
//
// One JSON line = one route, in the research file's own snake_case keys (docs/WHERE-TO-TURN.md §2), plus
//   "quotes"  { field: supporting quote }       → one claim per field (claim:<field>), with the source that holds the words
//   "sources" [{ url, title?, retrieved, quote, licence_or_terms? }]
//   "check"   { status: passed | uncertain | failed, notes }   — or a line { id, status|verdict, notes } in batch-N-check.jsonl
//   "translation" { marked: "translation: aipolicy", fields: { field: English } }, "held_reason", "notes"
// The batch's gate (the 10% check gate) is read from batch-N-check.md or batch-N-check.json beside the file.
//
// DECISION P (owner, 2 Dec 2026): a route is created as a candidate and PUBLISHED by the owner's decision
// (observatory/store.ts publishByOwnerDecision: approval basis 'owner_decision', human_review "bulk-published, not
// individually reviewed" — the not-yet-reviewed label) when ALL of these hold; otherwise it is HELD (pub_holds) for the owner:
//   the record's check status is "passed"; the batch's gate is recorded as passed; no held_reason; no private individual
//   named (names_private_individual); every blocking checklist item closed (authority, kind, way to complain, quoted law).
// Idempotent: the key is research:where-to-turn:<id>; an existing route is never overwritten (a correction is an edit).
// Records are never deleted. After a run that published something, a dated snapshot is taken (ds_snapshots). No AI.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import '../modules/datasets/index.js';
import { WHERE_TO_TURN, codeDecisionAreas, NOT_STATED } from '../modules/datasets/where-to-turn/definition.js';
import { createRecord, loadRecord, publishByOwnerDecision, ObservatoryError, type Actor, type OwnerDecision } from '../modules/observatory/store.js';
import type { ObsClaim, ObsSource } from '../modules/observatory/types.js';
import { addHold } from '../modules/publishing/holds.js';
import { takeSnapshot } from '../modules/api/snapshots.js';

export const RESEARCH_DIR = fileURLToPath(new URL('../../data/research-2026-12/where-to-turn/', import.meta.url));
export const CHECK_NAME = 'independent source check 2026-12 (where to turn)';
export const DECISION: Omit<OwnerDecision, 'checkedOn' | 'note'> = {
  approver: 'Owner decision P of 2 December 2026 (publish first, review later)',
  publisher: 'Where to turn research publication',
  reference: 'docs/architecture/DECISIONS.md, 2 Dec 2026, "Publish first, review later (decision P, owner)"; independent check of the research batch',
};
const SYSTEM: Actor = { name: 'where-to-turn importer', kind: 'system' };

export type Gate = 'passed' | 'failed' | 'not_recorded';
export type CheckStatus = 'passed' | 'uncertain' | 'failed';
export interface ResearchLine {
  id?: string; country?: string; subnational_unit?: string | null; authority_name?: string; authority_name_original?: string | null; authority_website?: string;
  authority_type?: string; what_it_covers?: string; legal_basis?: { right?: string; law?: string; article?: string; quote?: string } | string;
  channel?: string; complaint_page_url?: string; languages_accepted?: string; cost?: string; deadline_to_complain?: string; lawyer_needed?: string; possible_outcomes?: string;
  quotes?: Record<string, string>; sources?: { url: string; title?: string; retrieved?: string; quote?: string; licence_or_terms?: string }[];
  check?: { status?: string; notes?: string }; date_retrieved?: string; translation?: { marked?: string; fields?: Record<string, string> } | null;
  held_reason?: string | null; notes?: string | null; names_private_individual?: boolean;
}
export interface Outcome { file: string; gate: Gate; lines: number; published: string[]; held: { id: string; reason: string }[]; existing: number; invalid: { line: number; error: string }[] }

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const stated = (v: unknown) => str(v) ?? NOT_STATED;
const isUrl = (v: unknown) => typeof v === 'string' && /^https?:\/\/\S+$/i.test(v.trim());
const host = (u: unknown) => { try { return new URL(String(u)).hostname.replace(/^www\./, ''); } catch { return null; } };
/** "data protection" → data_protection; unknown kinds stay empty (a blocking item), never guessed. */
export function authorityType(v: unknown): string | null {
  const k = String(v ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  const alias: Record<string, string> = { data_protection_authority: 'data_protection', dpa: 'data_protection', equality_body: 'equality', regulator: 'sector_regulator', consumer_authority: 'consumer', tribunal: 'court' };
  const t = alias[k] ?? k;
  return ['data_protection', 'consumer', 'equality', 'sector_regulator', 'ombudsman', 'court'].includes(t) ? t : null;
}
export function checkStatus(v: unknown): CheckStatus | null {
  const s = String(v ?? '').trim().toLowerCase();
  if (['passed', 'pass', 'confirmed', 'ok', 'supported'].includes(s)) return 'passed';
  if (['uncertain', 'unclear', 'partly_supported', 'partly supported'].includes(s)) return 'uncertain';
  if (['failed', 'fail', 'rejected', 'contradicted', 'not_supported', 'not supported'].includes(s)) return 'failed';
  return null;
}
const LEGAL_HOSTS = /(publications\.europa\.eu|eur-lex\.europa\.eu|legislation\.gov\.uk|fedlex\.admin\.ch|lovdata\.no|law\.cornell\.edu|ecfr\.gov|govinfo\.gov|uscode\.house\.gov|laws-lois\.justice\.gc\.ca|planalto\.gov\.br|elaws\.e-gov\.go\.jp|law\.go\.kr|indiacode\.nic\.in|legislation\.gov\.au|sso\.agc\.gov\.sg|npc\.gov\.cn|ris\.bka\.gv\.at|gesetze-im-internet\.de|legifrance\.gouv\.fr|boe\.es|normattiva\.it|wetten\.overheid\.nl|riigiteataja\.ee|likumi\.lv|e-seimas\.lrs\.lt|isap\.sejm\.gov\.pl|zakonyprolidi\.cz|slov-lex\.sk|njt\.hu|legislatie\.just\.ro|dre\.pt|retsinformation\.dk|finlex\.fi|riksdagen\.se|irishstatutebook\.ie|legilux\.public\.lu|legislation\.mt|pisrs\.si|nn\.hr|lex\.bg|cylaw\.org|et\.gr|ejustice\.just\.fgov\.be|leginfo\.legislature\.ca\.gov|nysenate\.gov|leg\.colorado\.gov|statutes\.capitol\.texas\.gov|ilga\.gov)/i;
/** The type of a cited source: the authority's own site, an official legal text, or other (never counted as official). */
export function sourceType(url: string, title: string | null, authorityHosts: string[]): string {
  const h = host(url);
  if (h && authorityHosts.some((a) => h === a || h.endsWith(`.${a}`))) return 'authority_page';
  if (LEGAL_HOSTS.test(url) || /\b(regulation|directive|act|law|code|statute|gesetz|loi|ley|legge)\b/i.test(title ?? '') && /\.(gov|gouv|gv|admin|europa|bund|parliament|legislation)\b/i.test(h ?? '')) return 'legal_text';
  return 'other';
}

/** The batch's gate result (the 10% check gate), from batch-N-check.json / .md beside the research file. */
export function readGate(file: string): Gate {
  const base = file.replace(/\.jsonl$/, '');
  try { const j = JSON.parse(fs.readFileSync(`${base}-check.json`, 'utf8')); const g = String(j.gate ?? j.gate_result ?? '').toLowerCase(); if (/fail/.test(g)) return 'failed'; if (/pass/.test(g)) return 'passed'; } catch { /* no json */ }
  try {
    const md = fs.readFileSync(`${base}-check.md`, 'utf8');
    const line = md.split('\n').find((l) => /\bgate\b/i.test(l) && /\b(pass(ed)?|fail(ed)?)\b/i.test(l));
    // "Gate: PASSED. 0 of 9 checked records failed" is a pass: an explicit "gate: <result>" wins over other words on the line
    const explicit = line?.match(/\bgate\b[*_\s]*[:=-]?[*_\s]*(pass(?:ed)?|fail(?:ed)?)\b/i);
    if (explicit) return /^fail/i.test(explicit[1]!) ? 'failed' : 'passed';
    if (line) return /\bfail(ed)?\b/i.test(line) ? 'failed' : 'passed';
  } catch { /* no md */ }
  return 'not_recorded';
}
/** Per-record verdicts of the independent check, from batch-N-check.jsonl ({ id, status|verdict, notes }). */
export function readVerdicts(file: string): Map<string, { status: CheckStatus | null; notes: string | null }> {
  const out = new Map<string, { status: CheckStatus | null; notes: string | null }>();
  const f = file.replace(/\.jsonl$/, '-check.jsonl');
  if (!fs.existsSync(f)) return out;
  for (const l of fs.readFileSync(f, 'utf8').split('\n')) {
    if (!l.trim()) continue;
    try { const v = JSON.parse(l); if (v.id) out.set(String(v.id), { status: checkStatus(v.status ?? v.verdict), notes: str(v.notes ?? v.reason) }); } catch { /* skipped: reported by the checker's own file */ }
  }
  return out;
}

/** One research line → the scaffold's record input, the claims and why it must be held (null: it may be published). */
export function mapLine(x: ResearchLine, o: { gate: Gate; verdict?: { status: CheckStatus | null; notes: string | null } }) {
  const lb = typeof x.legal_basis === 'object' && x.legal_basis ? x.legal_basis : { right: str(x.legal_basis) ?? undefined };
  const type = authorityType(x.authority_type);
  const country = String(x.country ?? '').trim().toUpperCase();
  if (!/^[A-Z]{2}(-[A-Z0-9]{1,3})?$/.test(country)) throw new Error(`country "${x.country}" is not an ISO code`);
  if (!str(x.authority_name)) throw new Error('authority_name is missing');
  const authHosts = [host(x.authority_website), host(x.complaint_page_url)].filter(Boolean) as string[];
  const retrieved = str(x.date_retrieved) ?? x.sources?.map((s) => s.retrieved).find(Boolean) ?? null;
  const sources: ObsSource[] = (x.sources ?? []).filter((s) => isUrl(s.url)).map((s) => {
    const t = sourceType(s.url, str(s.title), authHosts);
    return { url: s.url.trim(), title: str(s.title), publisher: t === 'authority_page' ? str(x.authority_name) : null, source_type: t, role: 'supporting', quote: str(s.quote),
      date: null, ok: true, last_checked: s.retrieved ? `${s.retrieved}T00:00:00Z` : null, origin: 'research' } as ObsSource;
  });
  // the field names of the research file → the record's fields that hold the source's words
  const fieldOf: Record<string, string> = { legal_basis: 'legal_basis_right', legal_basis_right: 'legal_basis_right', legal_basis_quote: 'legal_basis_quote' };
  const known = new Set(WHERE_TO_TURN.fields.map((f) => f.name));
  const sourceIndexFor = (quote: string) => {
    const q = quote.replace(/\s+/g, ' ').trim().slice(0, 60);
    const i = sources.findIndex((s) => (s.quote ?? '').replace(/\s+/g, ' ').includes(q));
    if (i >= 0) return i;
    const page = sources.findIndex((s) => s.url === str(x.complaint_page_url));
    return page >= 0 ? page : sources.length ? 0 : null;
  };
  const claims: ObsClaim[] = [];
  const tr = x.translation?.fields ?? {};
  for (const [k, q] of Object.entries(x.quotes ?? {})) {
    const field = fieldOf[k] ?? k;
    if (!known.has(field) || !str(q)) continue;
    claims.push({ field, quote: q.trim(), statement: tr[k] ? `${tr[k]} (translation: aipolicy)` : null, source_index: sourceIndexFor(q) });
  }
  if (str(lb.quote) && !claims.some((c) => c.field === 'legal_basis_quote')) claims.push({ field: 'legal_basis_quote', quote: lb.quote!.trim(), source_index: sourceIndexFor(lb.quote!) });
  const status = checkStatus(x.check?.status) ?? o.verdict?.status ?? null;
  const fields: Record<string, unknown> = {
    title: `${str(x.authority_name)} (${country}${str(x.subnational_unit) ? `, ${str(x.subnational_unit)}` : ''})`.slice(0, 300),
    country: country.slice(0, 2) === 'EU' ? 'EU' : country.slice(0, 2), subnational_unit: str(x.subnational_unit) ?? (country.length > 2 ? country : null),
    authority_name: str(x.authority_name), authority_name_original: str(x.authority_name_original), authority_website: isUrl(x.authority_website) ? x.authority_website!.trim() : null,
    authority_type: type, what_it_covers: stated(x.what_it_covers), decision_areas: codeDecisionAreas(x.what_it_covers),
    legal_basis_right: stated(lb.right), legal_basis_law: stated(lb.law), legal_basis_article: stated(lb.article), legal_basis_quote: str(lb.quote),
    channel: stated(x.channel), complaint_page_url: isUrl(x.complaint_page_url) ? x.complaint_page_url!.trim() : null, languages_accepted: stated(x.languages_accepted),
    cost: stated(x.cost), deadline_to_complain: stated(x.deadline_to_complain), lawyer_needed: stated(x.lawyer_needed), possible_outcomes: stated(x.possible_outcomes),
    date_retrieved: retrieved && /^\d{4}-\d{2}-\d{2}$/.test(retrieved) ? retrieved : null,
    check_status: status, check_notes: str(x.check?.notes) ?? o.verdict?.notes ?? null, held_reason: str(x.held_reason), research_notes: str(x.notes), research_id: str(x.id),
  };
  const reasons: string[] = [];
  if (str(x.held_reason)) reasons.push(str(x.held_reason)!);
  if (x.names_private_individual) reasons.push('names a private individual');
  if (status !== 'passed') reasons.push(status ? `the independent check: ${status}` : 'no result of the independent check is recorded');
  if (o.gate !== 'passed') reasons.push(o.gate === 'failed' ? 'the batch failed the 10% check gate' : 'the batch\'s check gate is not recorded');
  if (!type) reasons.push(`type of authority "${x.authority_type ?? ''}" is not one of the six kinds`);
  return { fields, sources, claims, holdReason: reasons.length ? reasons.join('; ') : null, checkedOn: (x.check as any)?.date ?? retrieved ?? new Date().toISOString().slice(0, 10) };
}

export function researchFiles(dir = RESEARCH_DIR): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.jsonl') && !f.endsWith('-check.jsonl')).sort().map((f) => path.join(dir, f));
}

export async function importFile(db: Db, file: string, o: { dryRun?: boolean; log?: (s: string) => void } = {}): Promise<Outcome> {
  const log = o.log ?? (() => {});
  const gate = readGate(file), verdicts = readVerdicts(file);
  const out: Outcome = { file: path.basename(file), gate, lines: 0, published: [], held: [], existing: 0, invalid: [] };
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  for (let n = 0; n < lines.length; n++) {
    if (!lines[n]!.trim()) continue;
    out.lines++;
    let x: ResearchLine, m: ReturnType<typeof mapLine>;
    try { x = JSON.parse(lines[n]!); m = mapLine(x, { gate, verdict: x.id ? verdicts.get(String(x.id)) : undefined }); }
    catch (e) { out.invalid.push({ line: n + 1, error: (e as Error).message.slice(0, 300) }); continue; }
    if (o.dryRun) { if (m.holdReason) out.held.push({ id: String(x.id ?? n + 1), reason: m.holdReason }); else out.published.push(String(x.id ?? n + 1)); continue; }
    const key = `research:where-to-turn:${x.id ?? `${path.basename(file)}:${n + 1}`}`;
    let id: string, created: boolean;
    try { ({ id, created } = await createRecord(db, WHERE_TO_TURN, { key, fields: m.fields, sources: m.sources, claims: m.claims, origin: 'research:2026-12', origin_ref: String(x.id ?? '') }, SYSTEM)); }
    catch (e) { out.invalid.push({ line: n + 1, error: (e as Error).message.slice(0, 300) }); continue; }
    if (!created) { out.existing++; continue; }
    const hold = async (reason: string) => {
      await addHold(db, { subject_type: 'obs_records', subject_id: id, dataset: 'where-to-turn', title: String(m.fields.title), check_name: CHECK_NAME, checked_on: m.checkedOn,
        verdict: String(m.fields.check_status ?? 'not_recorded'), reason, checked_urls: m.sources.map((s) => s.url), evidence: (m.fields.check_notes as string | null) ?? null, report: path.basename(file) });
      out.held.push({ id, reason });
    };
    if (m.holdReason) { await hold(m.holdReason); continue; }
    try {
      await publishByOwnerDecision(db, WHERE_TO_TURN, id, { ...DECISION, checkedOn: m.checkedOn, note: `Published under decision P after the independent check (${path.basename(file)}, line ${n + 1}).` });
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
export async function importWhereToTurn(db: Db, files = researchFiles(), o: { dryRun?: boolean; log?: (s: string) => void; snapshotCounts?: { registryPublicMin: number; registryCellMin: number } } = {}) {
  const before = Number((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM obs_records WHERE dataset = 'where-to-turn'`)).rows[0]!.n);
  const outcomes: Outcome[] = [];
  for (const f of files) outcomes.push(await importFile(db, f, o));
  const after = Number((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM obs_records WHERE dataset = 'where-to-turn'`)).rows[0]!.n);
  let snapshot: string | null = null;
  if (!o.dryRun && outcomes.some((x) => x.published.length)) {
    const r = await takeSnapshot(db, 'where-to-turn', { by: SYSTEM.name, dictionaryVersion: null, counts: o.snapshotCounts ?? { registryPublicMin: 50, registryCellMin: 10 } });
    snapshot = r.snapshot.version;
  }
  return { records_before: before, records_after: after, snapshot, files: outcomes };
}

/** Load a record for checks (tests, the admin review export). */
export const loadRoute = (db: Db, id: string) => loadRecord(db, WHERE_TO_TURN, id);

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { openDb } = await import('../open-db.js');
  const { migrate } = await import('../migrate.js');
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const files = args.filter((a) => !a.startsWith('--'));
  const url = process.env.DATABASE_URL;
  if (!url) { console.error('DATABASE_URL is required'); process.exit(2); }
  const db = await openDb(url);
  await migrate(db);
  console.log(JSON.stringify(await importWhereToTurn(db, files.length ? files.map((f) => path.resolve(f)) : researchFiles(), { dryRun }), null, 1));
  await db.close();
}
