// Importer of the Public AI Procurement Database research files (Monday prompt of 7 Dec 2026, Phase 2 C and Phase 3;
// docs/PROCUREMENT.md §5). NOT RUN in Phase 2: the first batch is loaded at the start of Phase 3.
//
//   npm run public-procurement:import -- [file.jsonl …] [--dry-run]
//   (no files: every api/data/research-2026-12/procurement/*.jsonl except *-check.jsonl)
//
// One JSON line = one contract award or tender, in snake_case keys (docs/PROCUREMENT.md §2), plus
//   "quotes"  { field: supporting quote }       → one claim per field (claim:<field>)
//   "sources" [{ url, title?, retrieved, quote, licence_or_terms? }]
//   "check"   { status: passed | uncertain | failed, notes }   — or a line { id, status|verdict, notes } in batch-N-check.jsonl
// Nested forms are read too: buyer { name, country, level, level_stated }, purpose { quote, summary },
// money { value, currency, label }, process { procedure_type, notice_date, award_date, contract_start, contract_end, period },
// identification { notice_id, notice_url, classification_codes, why_ai_quote, matched_terms }.
// The batch's gate (10% check gate) comes from batch-N-check.md / .json; search coverage (what the run covered) from
// batch-N-coverage.json ([{ jurisdiction, portal, notice_kind, period_from, period_to, rules_version, searched_on, complete,
// candidates, records, excluded, note }]) — recorded in ppr_search_coverage, read by the go-live threshold.
//
// DECISION P (owner, 2 Dec 2026): a record is PUBLISHED by the owner's decision (not-yet-reviewed label) only when its check
// passed, the batch gate passed, it has no held_reason, names no private individual (e.g. a sole-trader supplier) and every
// blocking checklist item is closed (notice id and link, purpose quoted, the AI words quoted). Otherwise it is HELD.
// "Bought but not registered" (register_status not_found) never holds a record and is never published: it is a lead in
// admin only (GET /admin/api/public-procurement/leads). Idempotent (key research:public-procurement:<id>); never overwrites,
// never deletes. A dated snapshot is taken after a run that published something. No AI.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import '../modules/datasets/index.js';
import { PUBLIC_PROCUREMENT, PORTAL, cpvFamilies, NOT_STATED } from '../modules/datasets/public-procurement/definition.js';
import { createRecord, loadRecord, publishByOwnerDecision, ObservatoryError, type Actor, type OwnerDecision } from '../modules/observatory/store.js';
import type { ObsClaim, ObsSource } from '../modules/observatory/types.js';
import { addHold, decideHold } from '../modules/publishing/holds.js';
import { takeSnapshot } from '../modules/api/snapshots.js';
import { readGate, readVerdicts, checkStatus, type Gate, type CheckStatus } from './where-to-turn-import.js';

export { readGate, readVerdicts, checkStatus };
export const RESEARCH_DIR = fileURLToPath(new URL('../../data/research-2026-12/procurement/', import.meta.url));
export const CHECK_NAME = 'independent source check 2026-12 (public procurement)';
export const DECISION: Omit<OwnerDecision, 'checkedOn' | 'note'> = {
  approver: 'Owner decision P of 2 December 2026 (publish first, review later)',
  publisher: 'Public AI Procurement research publication',
  reference: 'docs/architecture/DECISIONS.md, 2 Dec 2026, "Publish first, review later (decision P, owner)"; independent check of the research batch',
};
const SYSTEM: Actor = { name: 'public-procurement importer', kind: 'system' };

export interface Outcome { file: string; gate: Gate; lines: number; published: string[]; held: { id: string; reason: string }[]; existing: number; invalid: { line: number; error: string }[]; leads: number; coverage: number }

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : null);
const isUrl = (v: unknown) => typeof v === 'string' && /^https?:\/\/\S+$/i.test(v.trim());
const host = (u: unknown) => { try { return new URL(String(u)).hostname.replace(/^www\./, ''); } catch { return null; } };
const day = (v: unknown) => { const s = str(v); const m = s?.match(/^(\d{4}-\d{2}-\d{2})/); return m ? m[1]! : null; };
const list = (v: unknown): string[] => (Array.isArray(v) ? v : v == null || v === '' ? [] : [v]).map((x) => (typeof x === 'object' && x ? str((x as any).name ?? (x as any).code ?? (x as any).id) : str(x))).filter(Boolean) as string[];
const pick = (...v: unknown[]) => v.find((x) => x !== undefined && x !== null && x !== '');

const PORTAL_HOSTS: [RegExp, string][] = [[/(^|\.)ted\.europa\.eu$/, 'ted'], [/(^|\.)sam\.gov$/, 'sam_gov'], [/(^|\.)usaspending\.gov$/, 'usaspending'],
  [/(^|\.)contractsfinder\.service\.gov\.uk$/, 'contracts_finder'], [/(^|\.)find-tender\.service\.gov\.uk$/, 'find_a_tender'],
  [/(^|\.)tenders\.gov\.au$/, 'other_official']];   // AusTender (Australian Government, Department of Finance): round 2, 8 Dec 2026
export function portalOf(v: unknown, url?: unknown): string | null {
  const k = String(v ?? '').trim().toLowerCase().replace(/[\s.-]+/g, '_');
  const alias: Record<string, string> = { tenders_electronic_daily: 'ted', samgov: 'sam_gov', sam: 'sam_gov', usa_spending: 'usaspending', contractsfinder: 'contracts_finder', findatender: 'find_a_tender', find_tender: 'find_a_tender', fts: 'find_a_tender', cf: 'contracts_finder', austender: 'other_official' };
  const t = alias[k] ?? k;
  if (['ted', 'sam_gov', 'usaspending', 'contracts_finder', 'find_a_tender', 'other_official'].includes(t)) return t;
  const h = host(url);
  return h ? PORTAL_HOSTS.find(([re]) => re.test(h))?.[1] ?? null : null;
}
export function noticeKind(v: unknown): 'award' | 'tender' | null {
  const s = String(v ?? '').toLowerCase();
  if (/without an? award|no award|not awarded/.test(s)) return 'tender';   // a tender that closed without an award is still a tender
  if (/award|contract details|awarded|contract notice of award/.test(s)) return 'award';
  if (/tender|opportunit|contract notice|solicitation|pre-?solicitation|open/.test(s)) return 'tender';
  return null;
}
export function buyerLevel(v: unknown): string | null {
  const s = String(v ?? '').toLowerCase().trim();
  if (!s || s === 'not stated') return null;
  if (/\bregional or local\b/.test(s) && !/national|federal/.test(s)) return null;   // the notice does not say which: never guessed
  if (/supranational|eu institution|european union|international/.test(s)) return 'supranational';
  if (/national|federal|central|ministry|department/.test(s)) return 'national';
  if (/sub-central/.test(s)) return null;
  if (/regional|state|province|devolved|county/.test(s)) return 'regional';
  if (/local|municipal|city|council|borough|district/.test(s)) return 'local';
  if (s === 'other') return 'other';
  return null;
}
/** Country names the research files write out → ISO codes (only names that occur; anything else stays as written and fails the ISO check). */
const COUNTRY_NAMES: Record<string, string> = { 'UNITED KINGDOM': 'GB', UK: 'GB', 'GREAT BRITAIN': 'GB', 'UNITED STATES': 'US', USA: 'US', 'UNITED STATES OF AMERICA': 'US', 'EUROPEAN UNION': 'EU',
  AUSTRIA: 'AT', BELGIUM: 'BE', BULGARIA: 'BG', CROATIA: 'HR', CYPRUS: 'CY', CZECHIA: 'CZ', 'CZECH REPUBLIC': 'CZ', DENMARK: 'DK', ESTONIA: 'EE', FINLAND: 'FI', FRANCE: 'FR', GERMANY: 'DE', GREECE: 'GR',
  HUNGARY: 'HU', IRELAND: 'IE', ITALY: 'IT', LATVIA: 'LV', LITHUANIA: 'LT', LUXEMBOURG: 'LU', MALTA: 'MT', NETHERLANDS: 'NL', POLAND: 'PL', PORTUGAL: 'PT', ROMANIA: 'RO', SLOVAKIA: 'SK', SLOVENIA: 'SI', SPAIN: 'ES', SWEDEN: 'SE', NORWAY: 'NO',
  AUSTRALIA: 'AU', ICELAND: 'IS', SWITZERLAND: 'CH', MOLDOVA: 'MD', 'REPUBLIC OF MOLDOVA': 'MD' };
export const isoCountry = (v: unknown) => { const s = String(v ?? '').trim().toUpperCase(); return /^[A-Z]{2}$/.test(s) ? s : COUNTRY_NAMES[s] ?? s; };
const JURISDICTIONS: Record<string, string> = { 'UNITED KINGDOM': 'UK', UK: 'UK', GB: 'UK', 'UNITED STATES': 'US', US: 'US', 'EUROPEAN UNION': 'EU', EU: 'EU', 'EUROPEAN UNION (TED)': 'EU', AUSTRALIA: 'AU', 'AUSTRALIA (FEDERAL)': 'AU', AU: 'AU' };
const JURISDICTION_OF: Record<string, string> = { ted: 'EU', sam_gov: 'US', usaspending: 'US', contracts_finder: 'UK', find_a_tender: 'UK' };

export interface ResearchLine { [k: string]: any }

/** One research line → the scaffold's record input, the claims and why it must be held (null: it may be published). */
export function mapLine(x: ResearchLine, o: { gate: Gate; verdict?: { status: CheckStatus | null; notes: string | null }; registerIds?: Set<string> }) {
  const b = typeof x.buyer === 'object' && x.buyer ? x.buyer : {}, p = typeof x.purpose === 'object' && x.purpose ? x.purpose : {};
  const m = typeof x.money === 'object' && x.money ? x.money : {}, pr = typeof x.process === 'object' && x.process ? x.process : {};
  const id = typeof x.identification === 'object' && x.identification ? x.identification : {};
  const noticeUrl = str(pick(x.notice_url, id.notice_url, id.url));
  const portal = portalOf(pick(x.portal, id.portal), noticeUrl);
  const country = isoCountry(pick(x.country, x.buyer_country, b.country));
  if (!/^[A-Z]{2}$/.test(country)) throw new Error(`country "${pick(x.country, x.buyer_country, b.country) ?? ''}" is not an ISO code`);
  const buyer = str(pick(x.buyer_name, b.name, typeof x.buyer === 'string' ? x.buyer : null));
  if (!buyer) throw new Error('buyer_name is missing');
  if (!portal) throw new Error(`portal "${x.portal ?? ''}" is not one of the official portals`);
  const sources: ObsSource[] = (x.sources ?? []).filter((s: any) => isUrl(s?.url)).map((s: any) => {
    const h = host(s.url) ?? '';
    const official = PORTAL_HOSTS.some(([re]) => re.test(h));
    const t = official ? (s.url.trim() === noticeUrl ? 'official_notice' : 'official_portal_record') : /\.(gov|gouv|gv|europa)(\.|$)|\.gov\.uk$|\.nhs\.uk$/.test(h) ? 'buyer_page' : 'other';
    return { url: s.url.trim(), title: str(s.title), publisher: official ? (PORTAL[portal]?.label ?? null) : null, source_type: t, role: 'supporting', quote: str(s.quote),
      date: null, ok: true, last_checked: day(s.retrieved) ? `${day(s.retrieved)}T00:00:00Z` : null, origin: 'research' } as ObsSource;
  });
  if (noticeUrl && !sources.some((s) => s.url === noticeUrl)) sources.unshift({ url: noticeUrl, title: str(pick(x.title, id.notice_id)), publisher: PORTAL[portal]?.label ?? null, source_type: 'official_notice', role: 'supporting', quote: null, date: null, ok: true, last_checked: null, origin: 'research' } as ObsSource);
  const known = new Set(PUBLIC_PROCUREMENT.fields.map((f) => f.name));
  const fieldOf: Record<string, string> = { buyer: 'buyer_name', purpose: 'purpose_quote', value: 'value_amount', money: 'value_amount', supplier: 'suppliers', procedure: 'procedure_type', why_ai: 'why_ai_quote' };
  const sourceIndexFor = (q: string) => {
    const s = q.replace(/\s+/g, ' ').trim().slice(0, 60);
    const i = sources.findIndex((x) => (x.quote ?? '').replace(/\s+/g, ' ').includes(s));
    if (i >= 0) return i;
    const n = sources.findIndex((x) => x.source_type === 'official_notice');
    return n >= 0 ? n : sources.length ? 0 : null;
  };
  const claims: ObsClaim[] = [];
  for (const [k, q] of Object.entries((x.quotes ?? {}) as Record<string, unknown>)) {
    const field = fieldOf[k] ?? k;
    if (!known.has(field) || !str(q)) continue;
    claims.push({ field, quote: str(q)!, source_index: sourceIndexFor(str(q)!) });
  }
  const purposeQuote = str(pick(x.purpose_quote, p.quote, typeof x.purpose === 'string' ? x.purpose : null));
  const whyAi = str(pick(x.why_ai_quote, id.why_ai_quote, x.why_ai));
  for (const [f, q] of [['purpose_quote', purposeQuote], ['why_ai_quote', whyAi]] as const) if (q && !claims.some((c) => c.field === f)) claims.push({ field: f, quote: q, source_index: sourceIndexFor(q) });
  // Money as stated: one value (flat, money.value/amount/awarded_value, or a single money.values[] entry). Several values are
  // never added up: the amount stays empty and the label lists them as stated. Round 2 (8 Dec 2026) forms: TED
  // notice_result_value (labelled), estimated_values_by_lot[], winning_tender_values[]; AusTender contract_value; a Find a
  // Tender value whose net amount is "not stated" but whose gross amount is given. A figure of 1 or less is a placeholder in
  // the notice data (independent check, 8 Dec 2026), never shown as a price.
  const cur0 = str(m.currency);
  let vals: any[] = Array.isArray(m.values) ? m.values.filter((v: any) => v && (typeof v.amount === 'number' || typeof v.amount_gross === 'number'))
    .map((v: any) => (typeof v.amount === 'number' ? v : { ...v, amount: v.amount_gross, label: `${v.label ?? 'value'} including VAT (gross), as stated; the net value is not stated` })) : [];
  if (!vals.length && Array.isArray(m.estimated_values_by_lot)) vals = m.estimated_values_by_lot.filter((v: any) => typeof v === 'number').map((a: number, k: number, all: number[]) => ({ amount: a, currency: cur0, label: all.length > 1 ? `lot ${k + 1}` : null }));
  const winning = Array.isArray(m.winning_tender_values) ? m.winning_tender_values.filter((v: any) => typeof v === 'number') : [];
  const winCur = Array.isArray(m.winning_tender_currency) && m.winning_tender_currency.length === 1 ? str(m.winning_tender_currency[0]) : null;
  const onlyWinning = !vals.length && winning.length && pick(x.value_amount, m.value, m.amount, m.awarded_value, m.notice_result_value, m.contract_value) === undefined;
  if (onlyWinning) vals = winning.map((a: number, k: number, all: number[]) => ({ amount: a, currency: winCur, label: all.length > 1 ? `winning tender ${k + 1}` : 'value of the winning tender, as stated in the notice' }));
  const one = vals.length === 1 ? vals[0] : null;
  const amountRaw = pick(x.value_amount, m.value, m.amount, m.awarded_value, m.notice_result_value, m.contract_value, one?.amount, typeof x.value === 'number' || typeof x.value === 'string' ? x.value : null);
  let amount = amountRaw == null || amountRaw === 'not stated' ? null : Number(String(amountRaw).replace(/[,\s]/g, ''));
  const currency = str(pick(x.value_currency, m.currency, one?.currency, x.currency, winCur))?.toUpperCase() ?? null;
  const stated = str(pick(x.value_label, typeof m.label === 'string' ? m.label : null, one?.label, m.awarded_value != null ? 'awarded value' : null));
  const several = vals.length > 1 ? `several values, not added up: ${vals.map((v) => `${v.label ?? 'value'} ${v.amount} ${v.currency ?? ''}`.trim()).join('; ')}` : null;
  let valueLabel = amount == null && several ? several : stated ?? several;
  let moneyNote: string | null = null;
  if (amount != null && Number.isFinite(amount) && amount <= 1) { moneyNote = `The notice data gives ${amount} as the value: a placeholder, not a price${stated ? ` (label: ${stated})` : ''}.`; valueLabel = `placeholder figure in the notice data (${amount}); not a price`; amount = null; }
  if (valueLabel && valueLabel.length > 200) {   // the field holds 200 characters: cut at a clause, keep the full text in the notes
    moneyNote = [moneyNote, `Value as stated in full: ${valueLabel}.`].filter(Boolean).join(' ');
    const cut = valueLabel.slice(0, 199); const k = Math.max(cut.lastIndexOf('; '), cut.lastIndexOf('. '));
    valueLabel = k >= 60 ? `${cut.slice(0, k)} (see notes)`.slice(0, 200) : `${cut.slice(0, 186).replace(/\s+\S*$/, '')}… (see notes)`;
  }
  const rawCodes: any = pick(x.classification_codes, id.classification_codes, x.cpv_codes);
  const codes = rawCodes && !Array.isArray(rawCodes) && Array.isArray(rawCodes.codes)
    ? rawCodes.codes.map((c: any) => [rawCodes.scheme, c?.code ?? c, c?.description ? `(${c.description})` : null].filter(Boolean).join(' ')).filter(Boolean) as string[]
    : list(rawCodes);
  // register_link (research files): an AR-… id when the same system was found; otherwise the words of the search
  const regText = typeof x.register_link === 'string' ? x.register_link.trim() : '';
  const regId = str(pick(x.register_entry_id, x.register_id, regText.match(/\bAR-[0-9a-fA-F]{6,}\b/)?.[0]));
  const regNotFound = /none found|not found/i.test(regText);
  const regOk = regId && (!o.registerIds || o.registerIds.has(regId));
  const status = checkStatus(x.check?.status) ?? o.verdict?.status ?? null;
  const kind = noticeKind(pick(x.notice_kind, id.notice_kind, x.notice_type, x.record_kind));
  const notes = [str(x.notes), b.level_basis && b.level ? `Buyer level "${b.level}" (${b.level_basis}).` : null, regId && !regOk ? `Register entry ${regId} was named but is not in the Register; not linked.` : null, moneyNote].filter(Boolean).join(' ') || null;
  const fields: Record<string, unknown> = {
    title: (str(x.title) ?? `${buyer}: ${(purposeQuote ?? 'notice').slice(0, 120)}`).slice(0, 300),
    country, notice_kind: kind, portal, search_jurisdiction: JURISDICTIONS[String(pick(x.search_jurisdiction, x.jurisdiction) ?? '').trim().toUpperCase()] ?? JURISDICTION_OF[portal] ?? null,
    buyer_name: buyer, buyer_level: buyerLevel(pick(x.buyer_level, b.level)), buyer_level_stated: str(pick(x.buyer_level_stated, b.level_stated, b.type, b.level_basis ? null : b.level === 'not stated' ? null : b.level)),
    suppliers: list(pick(x.suppliers, x.supplier)), purpose_quote: purposeQuote, purpose_summary: str(pick(x.purpose_summary, p.summary, x.summary_aipolicy)),
    value_amount: amount != null && Number.isFinite(amount) ? amount : null, value_currency: currency && /^[A-Z]{3}$/.test(currency) ? currency : null,
    value_label: valueLabel ?? (amount == null ? NOT_STATED : null),
    procedure_type: str(pick(x.procedure_type, pr.procedure_type)) ?? NOT_STATED, notice_date: day(pick(x.notice_date, pr.notice_date)), award_date: day(pick(x.award_date, pr.award_date)),
    contract_start: day(pick(x.contract_start, pr.contract_start, pr.contract_period?.start)), contract_end: day(pick(x.contract_end, pr.contract_end, pr.contract_period?.end)),
    contract_period: str(pick(x.contract_period, pr.period, typeof pr.contract_period === 'string' ? pr.contract_period : null)),
    notice_id: str(pick(x.notice_id, id.notice_id)), notice_url: isUrl(noticeUrl) ? noticeUrl : null, related_notice_ids: list(pick(x.related_notice_ids, id.earlier_notices_same_procurement)),
    classification_codes: codes, cpv_families: cpvFamilies(codes), why_ai_quote: whyAi, matched_terms: list(pick(x.matched_terms, id.matched_terms)),
    search_rules_version: str(x.search_rules_version), register_entry_id: regOk ? regId : null,
    register_status: regOk ? 'linked' : ['not_found', 'not_checked'].includes(String(x.register_status)) ? x.register_status : regNotFound ? 'not_found' : 'not_checked',
    register_note: str(pick(x.register_note, regText || null, Array.isArray(x.register_candidates) && x.register_candidates.length ? `candidates: ${JSON.stringify(x.register_candidates).slice(0, 1500)}` : null)),
    possible_duplicate_of: str(x.possible_duplicate_of), date_retrieved: day(pick(x.date_retrieved, x.sources?.[0]?.retrieved)),
    check_status: status, check_notes: str(x.check?.notes) ?? o.verdict?.notes ?? null, held_reason: str(x.held_reason), research_notes: notes, research_id: str(x.id),
  };
  const reasons: string[] = [];
  if (str(x.held_reason)) reasons.push(str(x.held_reason)!);
  if (x.names_private_individual) reasons.push('names a private individual');
  if (status !== 'passed') reasons.push(status ? `the independent check: ${status}` : 'no result of the independent check is recorded');
  if (o.gate !== 'passed') reasons.push(o.gate === 'failed' ? 'the batch failed the 10% check gate' : 'the batch\'s check gate is not recorded');
  if (!kind) reasons.push(`kind of notice "${pick(x.notice_kind, x.notice_type, x.record_kind) ?? ''}" is neither an award nor a tender`);
  return { fields, sources, claims, lead: fields.register_status === 'not_found', holdReason: reasons.length ? reasons.join('; ') : null, checkedOn: day(x.check?.date) ?? (fields.date_retrieved as string | null) ?? new Date().toISOString().slice(0, 10) };
}

export function researchFiles(dir = RESEARCH_DIR): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.jsonl') && !f.endsWith('-check.jsonl')).sort().map((f) => path.join(dir, f));
}

/** The search coverage of a batch (batch-N-coverage.json), recorded once (never changed). */
export async function recordCoverage(db: Db, file: string, by = SYSTEM.name): Promise<number> {
  const f = file.replace(/\.jsonl$/, '-coverage.json');
  if (!fs.existsSync(f)) return 0;
  const rows = JSON.parse(fs.readFileSync(f, 'utf8'));
  let n = 0;
  for (const c of Array.isArray(rows) ? rows : rows.runs ?? []) {
    const r = await db.query(`INSERT INTO ppr_search_coverage (jurisdiction, portal, notice_kind, period_from, period_to, rules_version, searched_on, complete, candidates, records, excluded, note, recorded_by)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) ON CONFLICT DO NOTHING RETURNING id`, [String(c.jurisdiction).toUpperCase(), portalOf(c.portal), noticeKind(c.notice_kind), c.period_from, c.period_to, c.rules_version, c.searched_on,
      c.complete === true, c.candidates ?? null, c.records ?? null, c.excluded ?? null, str(c.note), by]);
    n += r.rows.length;
  }
  return n;
}

export async function importFile(db: Db, file: string, o: { dryRun?: boolean; log?: (s: string) => void } = {}): Promise<Outcome> {
  const log = o.log ?? (() => {});
  const gate = readGate(file), verdicts = readVerdicts(file);
  const registerIds = new Set((await db.query<{ id: string }>(`SELECT id FROM algo_systems`)).rows.map((r) => r.id));
  const out: Outcome = { file: path.basename(file), gate, lines: 0, published: [], held: [], existing: 0, invalid: [], leads: 0, coverage: 0 };
  if (!o.dryRun) out.coverage = await recordCoverage(db, file);
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  for (let n = 0; n < lines.length; n++) {
    if (!lines[n]!.trim()) continue;
    out.lines++;
    let x: ResearchLine, m: ReturnType<typeof mapLine>;
    try { x = JSON.parse(lines[n]!); m = mapLine(x, { gate, verdict: x.id ? verdicts.get(String(x.id)) : undefined, registerIds }); }
    catch (e) { out.invalid.push({ line: n + 1, error: (e as Error).message.slice(0, 300) }); continue; }
    if (m.lead) out.leads++;
    if (o.dryRun) { if (m.holdReason) out.held.push({ id: String(x.id ?? n + 1), reason: m.holdReason }); else out.published.push(String(x.id ?? n + 1)); continue; }
    const key = `research:public-procurement:${x.id ?? `${path.basename(file)}:${n + 1}`}`;
    let id: string, created: boolean;
    try { ({ id, created } = await createRecord(db, PUBLIC_PROCUREMENT, { key, fields: m.fields, sources: m.sources, claims: m.claims, origin: 'research:2026-12', origin_ref: String(x.id ?? '') }, SYSTEM)); }
    catch (e) { out.invalid.push({ line: n + 1, error: (e as Error).message.slice(0, 300) }); continue; }
    if (!created) { out.existing++; continue; }
    if (m.fields.register_entry_id) {
      await db.query(`INSERT INTO obs_links (record_id, target_type, target_id, relation, basis, state, note, created_by) VALUES ($1,'algo_systems',$2,'RELATES_TO','seed_origin','proposed',$3,$4) ON CONFLICT DO NOTHING`,
        [id, m.fields.register_entry_id, 'Same system, as the research line states; confirm in review.', SYSTEM.name]);
    }
    const hold = async (reason: string) => {
      await addHold(db, { subject_type: 'obs_records', subject_id: id, dataset: 'public-procurement', title: String(m.fields.title), check_name: CHECK_NAME, checked_on: m.checkedOn,
        verdict: String(m.fields.check_status ?? 'not_recorded'), reason, checked_urls: m.sources.map((s) => s.url), evidence: (m.fields.check_notes as string | null) ?? null, report: path.basename(file) });
      out.held.push({ id, reason });
    };
    if (m.holdReason) { await hold(m.holdReason); continue; }
    try {
      await publishByOwnerDecision(db, PUBLIC_PROCUREMENT, id, { ...DECISION, checkedOn: m.checkedOn, note: `Published under decision P after the independent check (${path.basename(file)}, line ${n + 1}).` });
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
export async function importPublicProcurement(db: Db, files = researchFiles(), o: { dryRun?: boolean; log?: (s: string) => void; snapshotCounts?: { registryPublicMin: number; registryCellMin: number } } = {}) {
  const count = async () => Number((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM obs_records WHERE dataset = 'public-procurement'`)).rows[0]!.n);
  const before = await count();
  const outcomes: Outcome[] = [];
  for (const f of files) outcomes.push(await importFile(db, f, o));
  const after = await count();
  let snapshot: string | null = null;
  if (!o.dryRun && outcomes.some((x) => x.published.length)) {
    const r = await takeSnapshot(db, 'public-procurement', { by: SYSTEM.name, dictionaryVersion: null, counts: o.snapshotCounts ?? { registryPublicMin: 50, registryCellMin: 10 } });
    snapshot = r.snapshot.version;
  }
  return { records_before: before, records_after: after, snapshot, files: outcomes };
}

/**
 * Retries publication of records this importer held ONLY because the publication checklist failed ("not published:
 * checklist_open: …") — the check passed, the gate passed and nothing else held them. Used after a checklist rule is
 * corrected (7 Dec 2026: notice_date is not required for publication, docs/PROCUREMENT.md §2). A record that still fails
 * stays held; a published one closes its hold as "published" with a dated note. Nothing is deleted. No AI.
 */
export async function recheckChecklistHolds(db: Db) {
  const rows = (await db.query<{ id: number; subject_id: string; checked_on: string }>(`SELECT id, subject_id, checked_on::text AS checked_on FROM pub_holds WHERE dataset = 'public-procurement' AND state = 'held'
      AND check_name = $1 AND reason LIKE 'not published: checklist_open:%' ORDER BY id`, [CHECK_NAME])).rows;
  let published = 0, still = 0;
  for (const h of rows) {
    try {
      await publishByOwnerDecision(db, PUBLIC_PROCUREMENT, h.subject_id, { ...DECISION, checkedOn: String(h.checked_on).slice(0, 10), note: 'Published under decision P after the independent check; held earlier only by a checklist rule since corrected (notice date not required).' });
      await decideHold(db, Number(h.id), 'published', { name: SYSTEM.name, staffId: null }, 'checklist rule corrected (notice date not required for publication); published under decision P, not yet reviewed by a person');
      published++;
    } catch (e) { if (!(e instanceof ObservatoryError)) throw e; still++; }
  }
  return { holds: rows.length, published, still_held: still };
}

export const loadContract = (db: Db, id: string) => loadRecord(db, PUBLIC_PROCUREMENT, id);

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { openDb } = await import('../open-db.js');
  const { migrate } = await import('../migrate.js');
  const args = process.argv.slice(2);
  const files = args.filter((a) => !a.startsWith('--'));
  const url = process.env.DATABASE_URL;
  if (!url) { console.error('DATABASE_URL is required'); process.exit(2); }
  const db = await openDb(url);
  await migrate(db);
  if (args.includes('--recheck-holds')) console.log(JSON.stringify(await recheckChecklistHolds(db)));
  else console.log(JSON.stringify(await importPublicProcurement(db, files.length ? files.map((f) => path.resolve(f)) : researchFiles(), { dryRun: args.includes('--dry-run') }), null, 1));
  await db.close();
}
