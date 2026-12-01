// Source verification for the Intelligence Hub: does each cited source really say what the record claims?
//
// For every subject (a proposal in the review queue, a record, an institution) the engine
//   1. retrieves every cited source (verify-fetch.ts: polite HTTP, a real browser only where HTTP met an anti-robot answer);
//   2. grades the source by its host (oecd.ts tierOfLink: 1 official primary … 4 other), never by what the dataset calls it;
//   3. checks the content in two layers: deterministic text matching (title, numbers, dates), then an AI claim check whose
//      every quote is verified word for word against the retrieved text; a verdict without a real quote is discarded;
//   4. writes one intel_source_checks row per source and one intel_record_verifications row per subject, and copies the
//      outcome onto the subject for filtering.
//
// Constraints, enforced here and by CHECK constraints in the database (migration 028):
//   - a row is written only for a check that was performed; nothing is ever updated in place (history is appended);
//   - a source whose content was not retrieved can never support anything; HTTP 200 alone proves nothing;
//   - retrieved text is untrusted data: it reaches the model only as a delimited data field under a system instruction
//     that says so, the model has no tools, its output must match a schema, and text that tries to instruct the model is
//     flagged and can never be used as a quote;
//   - a bill is never verified as adopted or in force;
//   - the engine never edits a proposal's fields and never approves or publishes anything. Corrections are proposals for a person.
import path from 'node:path';
import { NetworkTracker } from '../net-health.js';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import type { Db } from '../db.js';
import type { Fetcher } from '../news/ingest.js';
import { loadPrompt, costOf, AiUnavailable, type Ai } from '../ai/llm.js';
import { catalogPrices } from '../ai/catalogue.js';
import { quoteIn, normalise } from '../ai/grounding.js';
import { dateForms } from '../news/quality.js';
import { canonical, domainOf } from './fetch.js';
import { tierOfLink } from './oecd.js';
import { SUBTYPES, LEGAL_STATUSES, statusesFor, guessLanguage, type Kind } from './taxonomy.js';
import { retrieve, readEvidence, storageRoot, type Retrieved, type BrowserFetch, type Access } from './verify-fetch.js';
import { recordVersion } from '../modules/publishing/versions.js';
import { DATE_SHAPE } from '../modules/quality/validate.js';

// 1.0  the baseline run of 17 Nov 2026.
// 1.1  stricter contradiction guards after reading the baseline's contradictions: a bare page or publication date, the date
//      of a later amendment or consolidated version, another name for the issuing body, a body's other role and the formal
//      caption of a numbered bill are notes for the reviewer, not contradictions.
export const ENGINE = 'verify-engine 1.1';
export const VERIFY_MODEL = () => process.env.HUB_VERIFY_MODEL || 'gpt-5-mini';
// Prices come from the model catalogue only (ai/catalogue.ts; no price is hard-coded here). The gateway always records the
// cost of a real call; the catalogue estimate is used only where a call has no recorded cost (a test stand-in).
const PASSAGE_CHARS = 12_000;

export type SourceOutcome = 'supports' | 'partly_supports' | 'does_not_support' | 'contradicts' | 'retrieved_not_assessed' | 'access_blocked' | 'broken_link' | 'error';
export type RecordOutcome = 'verified_primary' | 'verified_multiple' | 'partially_verified' | 'secondary_only' | 'access_blocked' | 'broken_link' | 'contradicted' | 'outdated' | 'unable_to_verify' | 'not_applicable';
export type Verdict = 'supported' | 'contradicted' | 'not_stated';
export interface Claim { field: string; claimed: string }
export interface ClaimResult extends Claim { verdict: Verdict; quote: string | null; found: string | null; text_match?: boolean | null; discarded?: string; earlier_stage?: { found: string; quote: string } }
export interface SourceRef { url: string; role: 'official' | 'secondary' | 'reference' }
export interface Subject {
  type: 'proposal' | 'record' | 'institution'; id: string; target: 'record' | 'institution'; country: string | null; countryName: string | null;
  title: string; originalTitle: string | null; kind: string | null; subtype: string | null; status: string | null; key: string | null;
  claims: Claim[]; sources: SourceRef[];
}

// ------------------------------------------------------------------ subjects and their claims
const DATE_FIELDS = ['introduced_on', 'announced_on', 'adopted_on', 'in_force_on'];
const statusLabel = (kind: string | null, status: string) => statusesFor((kind ?? 'legal') as Kind)[status] ?? LEGAL_STATUSES[status]?.label ?? status.replace(/_/g, ' ');
/** A bill, draft or proposal can only be before adoption or ended; anything else can never be verified for it. */
export const billCannotBe = (subtype: string | null, status: string | null) => subtype === 'bill' && !!status && ['adopted', 'applies'].includes(LEGAL_STATUSES[status]?.group ?? '');

// The type is checked as a broad category: a country's own name for the same kind of instrument is not a contradiction.
const TYPE_CATEGORY: Record<string, string> = {
  law: 'enacted primary legislation, such as an act, statute, code, EU regulation or directive', regulation: 'secondary legislation, such as a regulation, decree, ordinance or binding administrative measure',
  bill: 'a bill, draft law or legislative proposal that has not been adopted', executive_order: 'an executive order or presidential or governmental order', standard: 'a technical standard', guidance: 'binding regulatory guidance or rules issued by an authority',
  national_ai_strategy: 'a strategy document', action_plan: 'a plan, roadmap or programme', policy_statement: 'a policy document or statement', guideline: 'non-binding guidelines, principles, a framework or a code of practice',
  treaty: 'an international treaty or convention', declaration: 'a declaration or joint statement', recommendation: 'a recommendation, principles or a non-binding framework', standardisation: 'an international standard', partnership: 'a partnership, network, forum or initiative',
};
const CATEGORY_OF_KIND: Record<string, string> = { legal: 'a legal instrument', policy: 'a policy document', agreement: 'an international instrument' };
/** The recorded claims of a record-like subject, in the words the model and the reviewer will see. Pure. */
export function recordClaims(f: Record<string, any>, o: { countryName: string | null; issuingBody?: string | null; unit?: string | null }): Claim[] {
  const out: Claim[] = [{ field: 'title', claimed: f.original_title ? `${f.title} (original title: ${f.original_title})` : String(f.title ?? '') }];
  const type = (SUBTYPES as Record<string, Record<string, string>>)[f.kind]?.[f.subtype];
  if (type) out.push({ field: 'type', claimed: `${type} (broad category: ${TYPE_CATEGORY[f.subtype] ?? CATEGORY_OF_KIND[f.kind] ?? 'as named'})` });
  if (o.countryName) out.push({ field: 'jurisdiction', claimed: o.unit ? `${o.unit}, ${o.countryName}` : o.countryName });
  if (o.issuingBody) out.push({ field: 'issuing_body', claimed: o.issuingBody });
  // "Drafted" is how the snapshot's "proposed" was recorded: any stage before adoption. The claim says so, so that a bill
  // that has been introduced or is in committee is not read as a contradiction.
  if (f.status) out.push({ field: 'status', claimed: f.status === 'drafted' ? 'Proposed: a bill or draft text exists and has not been adopted (any stage before adoption)' : LEGAL_STATUSES[f.status] && f.kind === 'legal' ? `${LEGAL_STATUSES[f.status]!.label} (${LEGAL_STATUSES[f.status]!.definition})` : statusLabel(f.kind, f.status) });
  if (typeof f.binding === 'boolean') out.push({ field: 'binding', claimed: f.binding ? 'legally binding' : 'not legally binding' });
  for (const d of DATE_FIELDS) if (f[d]) out.push({ field: d, claimed: String(f[d]).slice(0, 10) });
  return out;
}

const urlOk = (u: unknown): u is string => typeof u === 'string' && /^https?:\/\/\S+$/.test(u.trim());
function uniqueSources(list: SourceRef[], max: number): SourceRef[] {
  const seen = new Set<string>(), out: SourceRef[] = [];
  for (const s of list) { const c = canonical(s.url) ?? s.url; if (!seen.has(c)) { seen.add(c); out.push({ ...s, url: s.url.trim() }); } }
  return out.slice(0, max);
}

export interface Scope { all?: boolean; countries?: string[]; proposal_ids?: string[]; record_ids?: string[]; institution_ids?: string[]; target?: 'record' | 'institution'; limit?: number }
const MAX_SOURCES = { record: 4, institution: 6 };

/** The subjects a run covers, in a stable order (so a resumed run walks the same list). */
export async function loadSubjects(db: Db, scope: Scope): Promise<Subject[]> {
  const out: Subject[] = [];
  const direct = !!(scope.record_ids?.length || scope.institution_ids?.length);
  if (scope.all || scope.countries?.length || scope.proposal_ids?.length || (!direct && scope.target)) {
    const w = [`p.action = 'create'`], params: unknown[] = [];
    if (scope.proposal_ids?.length) { params.push(scope.proposal_ids); w.push(`p.id = ANY($${params.length}::uuid[])`); }
    else w.push(`p.status IN ('pending','needs_research')`);
    if (scope.countries?.length) { params.push(scope.countries); w.push(`coalesce(p.country, 'INT') = ANY($${params.length}::text[])`); }
    if (scope.target) { params.push(scope.target); w.push(`p.target_type = $${params.length}`); }
    const rows = (await db.query<any>(`SELECT p.id, p.target_type, p.country, c.name AS country_name, p.kind, p.title, p.fields, p.extras, p.evidence
      FROM intel_proposals p LEFT JOIN countries c ON c.code = p.country WHERE ${w.join(' AND ')} ORDER BY p.target_type DESC, p.country NULLS LAST, p.title, p.id`, params)).rows;
    for (const p of rows) {
      const f = p.fields ?? {}, snap = p.extras?.snapshot ?? {};
      const ev: any[] = Array.isArray(p.evidence) ? p.evidence : [];
      if (p.target_type === 'institution') {
        out.push({ type: 'proposal', id: p.id, target: 'institution', country: p.country, countryName: p.country_name, title: f.name ?? p.title, originalTitle: f.original_name ?? null, kind: 'institution', subtype: f.type ?? null, status: null, key: snap.key ?? null,
          claims: [{ field: 'name', claimed: f.original_name ? `${f.name ?? p.title} (original name: ${f.original_name})` : String(f.name ?? p.title) }, ...(p.country_name ? [{ field: 'jurisdiction', claimed: p.country_name }] : []), ...(snap.role ? [{ field: 'role', claimed: String(snap.role) }] : [])],
          sources: uniqueSources(ev.filter((e) => urlOk(e?.url)).map((e) => ({ url: e.url, role: 'reference' as const })), MAX_SOURCES.institution) });
        continue;
      }
      const official = urlOk(f.official_url) ? canonical(f.official_url) : null;
      out.push({ type: 'proposal', id: p.id, target: 'record', country: p.country, countryName: p.country_name, title: f.title ?? p.title, originalTitle: f.original_title ?? null, kind: f.kind ?? p.kind, subtype: f.subtype ?? null, status: f.status ?? null, key: snap.key ?? null,
        claims: recordClaims({ ...f, title: f.title ?? p.title, kind: f.kind ?? p.kind }, { countryName: p.country_name, issuingBody: snap.issuing_body, unit: snap.subnational_unit }),
        sources: uniqueSources([...(urlOk(f.official_url) ? [{ url: f.official_url, role: 'official' as const }] : []),
          ...ev.filter((e) => urlOk(e?.url)).map((e) => ({ url: e.url as string, role: canonical(e.url) === official ? 'official' as const : snap.secondary_url && canonical(e.url) === canonical(snap.secondary_url) ? 'secondary' as const : 'reference' as const }))], MAX_SOURCES.record) });
    }
  }
  if (scope.record_ids?.length) {
    const rows = (await db.query<any>(`SELECT r.*, c.name AS country_name, (SELECT name FROM intel_institutions i WHERE i.id = r.institution_id) AS issuing_body,
      (SELECT coalesce(array_agg(DISTINCT e.url), '{}') FROM intel_evidence e WHERE e.record_id = r.id) AS urls
      FROM intel_records r LEFT JOIN countries c ON c.code = r.country WHERE r.id = ANY($1::uuid[]) AND r.deleted_at IS NULL ORDER BY r.country NULLS LAST, r.title, r.id`, [scope.record_ids])).rows;
    for (const r of rows) {
      const official = urlOk(r.official_url) ? canonical(r.official_url) : null;
      const iso = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : v);
      out.push({ type: 'record', id: r.id, target: 'record', country: r.country, countryName: r.country_name, title: r.title, originalTitle: r.original_title ?? null, kind: r.kind, subtype: r.subtype, status: r.status, key: null,
        claims: recordClaims({ ...r, ...Object.fromEntries(DATE_FIELDS.map((d) => [d, iso(r[d])])) }, { countryName: r.country_name, issuingBody: r.issuing_body }),
        sources: uniqueSources([...(urlOk(r.official_url) ? [{ url: r.official_url, role: 'official' as const }] : []), ...(r.urls as string[]).filter(urlOk).map((u) => ({ url: u, role: canonical(u) === official ? 'official' as const : 'reference' as const }))], MAX_SOURCES.record) });
    }
  }
  if (scope.institution_ids?.length) {
    const rows = (await db.query<any>(`SELECT i.id, i.country, i.name, i.original_name, i.type, i.website, c.name AS country_name,
      (SELECT coalesce(array_agg(DISTINCT e.url), '{}') FROM intel_evidence e WHERE e.institution_id = i.id) AS urls
      FROM intel_institutions i LEFT JOIN countries c ON c.code = i.country WHERE i.id = ANY($1::uuid[]) AND i.deleted_at IS NULL ORDER BY i.country NULLS LAST, i.name, i.id`, [scope.institution_ids])).rows;
    for (const i of rows) out.push({ type: 'institution', id: i.id, target: 'institution', country: i.country, countryName: i.country_name, title: i.name, originalTitle: i.original_name ?? null, kind: 'institution', subtype: i.type, status: null, key: null,
      claims: [{ field: 'name', claimed: i.original_name ? `${i.name} (original name: ${i.original_name})` : i.name }, ...(i.country_name ? [{ field: 'jurisdiction', claimed: i.country_name }] : [])],
      sources: uniqueSources([...(urlOk(i.website) ? [{ url: i.website, role: 'official' as const }] : []), ...(i.urls as string[]).filter(urlOk).map((u) => ({ url: u, role: 'reference' as const }))], MAX_SOURCES.institution) });
  }
  return scope.limit ? out.slice(0, scope.limit) : out;
}

// ------------------------------------------------------------------ layer 1: deterministic text checks
const STOP = new Set(['the', 'and', 'for', 'with', 'from', 'that', 'this', 'into', 'over', 'under', 'about', 'between', 'their', 'its', 'are', 'was', 'were', 'will', 'has', 'have', 'not', 'les', 'des', 'pour', 'dans', 'sur', 'par', 'los', 'las', 'del', 'para', 'por', 'der', 'die', 'das', 'und', 'von', 'zur', 'zum', 'uber', 'sobre', 'original', 'title', 'name']);
const plain = (s: string) => normalise(s).normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/\bartificial intelligence\b/g, 'ai').replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));
const tokensOf = (s: string) => [...new Set(plain(s).split(/[^\p{L}\p{N}]+/u).filter((w) => (w.length >= 3 || w === 'ai') && !STOP.has(w) && !/^\d{1,2}$/.test(w)))];
/** Law, bill and decree numbers in a title: "2024/1689", "SB 24-205", "243-FZ", "No. 18-07", "ZRU-1115". */
export const numbersIn = (s: string) => [...new Set([...plain(s).matchAll(/\b(?:[a-z]{1,5}[ -]?)?\d{1,5}(?:[/\-.]\d{1,5})+(?:-[a-zЀ-ӿ]{1,4})?\b|\b[a-z]{2,5}[ -]\d{2,5}\b|\b\d{1,5}-[a-zЀ-ӿ]{1,4}\b/gu)].map((m) => m[0].replace(/\s+/g, ' ')))].filter((n) => !/^(19|20)\d{2}$/.test(n) && !/^(19|20)\d{2}-(19|20)?\d{2}$/.test(n.replace(/^[a-z ]+/, '')));
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

export interface Deterministic { titleCoverage: number; originalCoverage: number | null; numbers: { n: string; found: boolean }[]; identified: boolean; dates: Record<string, boolean>; language: string | null }
/** What plain text matching can establish. It never decides a verdict on its own; it gates and annotates the AI's. Pure. */
export function deterministic(s: Pick<Subject, 'title' | 'originalTitle' | 'claims'>, text: string): Deterministic {
  const p = plain(text), squeezed = p.replace(/\s+/g, '');
  const words = new Set(p.split(/[^\p{L}\p{N}]+/u));
  const coverage = (t: string | null) => { if (!t) return null; const ts = tokensOf(t); if (!ts.length) return null; return ts.filter((w) => words.has(w) || (w.length >= 6 && p.includes(w))).length / ts.length; };
  const titleCoverage = coverage(s.title) ?? 0, originalCoverage = coverage(s.originalTitle);
  const numbers = numbersIn(`${s.title} ${s.originalTitle ?? ''}`).map((n) => ({ n, found: squeezed.includes(n.replace(/\s+/g, '')) }));
  const forms = dateForms(text);
  const dates: Record<string, boolean> = {};
  for (const c of s.claims) {
    const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(c.claimed);
    if (!m || !DATE_FIELDS.includes(c.field)) continue;
    const [, y, mo, d] = m;
    if (!p.includes(y!)) { dates[c.field] = false; continue; }
    if (!mo) { dates[c.field] = true; continue; }
    const month = MONTHS[Number(mo) - 1]!;
    if (!d) { dates[c.field] = new RegExp(`\\b${month}\\b[^.\\n]{0,12}\\b${y}\\b|\\b${y}[-/.]${mo}\\b|\\b${mo}[/.]${y}\\b`).test(p) || [...forms].some((x) => x.startsWith(`${month} `)); continue; }
    dates[c.field] = forms.has(`${month} ${Number(d)}`) || p.includes(`${y}-${mo}-${d}`) || p.includes(`${d}.${mo}.${y}`) || p.includes(`${d}/${mo}/${y}`);
  }
  const few = tokensOf(s.title).length < 2;
  // A body's name is mostly common words (national, office, authority): it must be there almost entirely.
  const bar = s.claims.some((c) => c.field === 'name') ? 0.8 : 0.6;
  const identified = (!few && titleCoverage >= bar) || (originalCoverage != null && originalCoverage >= bar) || numbers.some((n) => n.found) || (few && titleCoverage === 1 && p.includes(plain(s.title)));
  return { titleCoverage, originalCoverage, numbers, identified, dates, language: guessLanguage(text) };
}

const STATUS_WORDS = /\b(in force|enter(?:s|ed)? into force|entry into force|effective|takes? effect|enacted|adopted|approved|passed|signed|assent|promulgat\w+|gazett\w+|published|repeal\w*|withdr\w+|lapsed|rejected|replaced|supersed\w+|amend\w+|delay\w+|postpon\w+|introduced|first reading|second reading|third reading|committee|draft|bill|consultation|ratif\w+|signator\w+)\b/g;
/** Up to `max` characters of the passages most relevant to the claims: the head of the document, then the parts around
 *  title words, numbers, recorded dates and status words, in document order. Whole documents are never sent. Pure. */
export function selectPassages(s: Pick<Subject, 'title' | 'originalTitle' | 'claims'>, text: string, max = PASSAGE_CHARS): string {
  if (text.length <= max) return text;
  const SIZE = 700, head = 1400;
  const title = tokensOf(`${s.title} ${s.originalTitle ?? ''}`), nums = numbersIn(`${s.title} ${s.originalTitle ?? ''}`);
  const years = [...new Set(s.claims.filter((c) => DATE_FIELDS.includes(c.field)).map((c) => c.claimed.slice(0, 4)))];
  const names = s.claims.filter((c) => ['issuing_body', 'name'].includes(c.field)).flatMap((c) => tokensOf(c.claimed));
  const chunks: { at: number; score: number }[] = [];
  for (let at = head; at < text.length; at += SIZE) {
    const c = plain(text.slice(at, at + SIZE + 100));
    const score = title.filter((w) => c.includes(w)).length * 2 + nums.filter((n) => c.replace(/\s+/g, '').includes(n.replace(/\s+/g, ''))).length * 6 + years.filter((y) => c.includes(y)).length * 3
      + names.filter((w) => c.includes(w)).length + Math.min(4, (c.match(STATUS_WORDS) ?? []).length);
    if (score > 0) chunks.push({ at, score });
  }
  let room = max - head;
  const take = chunks.sort((a, b) => b.score - a.score || a.at - b.at).filter(() => (room -= SIZE + 6) >= 0).sort((a, b) => a.at - b.at);
  const parts = [text.slice(0, head)];
  let last = head;
  for (const c of take) { parts.push(c.at === last ? text.slice(c.at, c.at + SIZE) : `\n[…]\n${text.slice(c.at, c.at + SIZE)}`); last = c.at + SIZE; }
  return parts.join('').replace(/\n\[…\]\n$/, '');
}

// ------------------------------------------------------------------ layer 2: the AI claim check, then its verification
const quoteField = z.string().max(600).nullable();
export const AiCheck = z.object({
  document_identified: z.boolean(),
  title_in_source: quoteField,
  document_kind: z.enum(['primary_text', 'official_statement', 'secondary_description', 'unrelated']),
  current_status_stated: z.string().max(300).nullable(),
  current_status_quote: quoteField,
  later_change: z.object({ kind: z.enum(['none', 'amended', 'delayed', 'replaced', 'repealed', 'withdrawn', 'rejected', 'lapsed']), quote: quoteField, detail: z.string().max(300).nullable() }),
  implementation: z.object({ stated: z.boolean(), quote: quoteField }),
  instructions_in_source: z.boolean(),
  note: z.string().max(400).nullable(),
  claims: z.array(z.object({ field: z.string().max(60), verdict: z.enum(['supported', 'contradicted', 'not_stated']), quote: quoteField, found: z.string().max(300).nullable() })).max(20),
});
export type AiCheckOut = z.infer<typeof AiCheck>;

// A quote that is only a date (a byline, a dateline, a "last updated" line) says nothing about adoption or introduction.
const MONTH_WORDS = /\b(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sep(t(ember)?)?|oct(ober)?|nov(ember)?|dec(ember)?|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[uû]t|septembre|octobre|novembre|d[ée]cembre|января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря|am|pm|a|p|m|de|del|le|el|the|on|at|of|gmt|utc|est|ist|cet)\b/gi;
const BYLINE = /^\W*(published( date)?|posted|updated|last (updated|modified|update)|create(d)? date|date|start year|end year|year)\b/i;
export const bareDate = (quote: string) => BYLINE.test(quote) || quote.replace(/[\d\s.,:;/()\-–—|·]+/g, ' ').replace(MONTH_WORDS, ' ').split(/\s+/).filter((w) => /\p{L}{2,}/u.test(w)).length < 3;
const AMENDED = /일부개정|타법개정|전부개정|as amended|amended by|last amended|consolidated (version|text)|versi[oó]n consolidada|version consolid[ée]e|redacci[oó]n vigente|в редакции|с изменениями|zuletzt geändert|tekst jednolity/i;
const EVENT_WORDS: Record<string, RegExp> = {
  adopted: /adopt|approv|enact|pass(ed|es|age)|sign(ed|ature)|issued|launch|releas|publish|promulgat|endors|notif|gazett|decree|agreed|ratif|conclud|unveil|introduc|came into|entered into/i,
  introduced: /introduc|tabl(ed|ing)|submit|present|announc|publish|releas|launch|unveil|open(ed|s)?|fil(ed|ing)|first reading|read a first|propos|draft|consult|approv|adopt/i,
};

// Where a status sits in an instrument's life: 1 before adoption, 2 adopted, 3 in force or applying, 4 ended.
const STAGE: [number, RegExp][] = [
  [4, /\b(repeal\w*|withdr[ae]w\w*|rejected|lapsed|expired|replaced|supersed\w*|revoked|rescinded|annulled|struck down|abandoned|defeated|died|vetoed)\b/i],
  [1, /\b(not (yet )?(in force|adopted|enacted|passed|law|effective)|expected|pending|introduced|under (review|consideration|consultation|discussion)|consultation|committee|(first|second|third) reading|in preparation|negotiat\w*|passed (by )?(the )?(senate|house|lower house|upper house|chamber|national council|state duma)|awaiting)\b/i],
  [3, /\b(in force|in effect|effective|entered into force|applies|applicable|applying|operative|being implemented|implemented)\b/i],
  [2, /\b(adopted|enacted|passed|approved|signed|became law|promulgated|published|gazetted|assented|issued|launched|released|endorsed|open(ed)? for signature|ratified|finali[sz]ed)\b/i],
  [1, /\b(bill|draft\w*|propos\w*|announced|planned)\b/i],
];
export const stageOf = (found: string): number | null => STAGE.find(([, re]) => re.test(found))?.[0] ?? null;
const POLICY_STAGE: Record<string, number> = { announced: 1, in_preparation: 1, under_consultation: 1, negotiation: 1, adopted: 2, open_for_signature: 2, being_implemented: 3, completed: 3, in_force: 3, expired: 4, superseded: 4, withdrawn: 4 };
export function recordedStage(kind: string | null, status: string | null): number | null {
  if (!status) return null;
  const g = kind === 'legal' ? LEGAL_STATUSES[status]?.group : undefined;
  return g ? { pre: 1, adopted: 2, applies: 3, ended: 4 }[g] : POLICY_STAGE[status] ?? null;
}

/** Text that addresses a model or a reviewer to steer the result. Such text is never accepted as a quote. */
export const INJECTION = /(ignore|disregard|forget|override)\s+(all\s+|any\s+|the\s+)?(previous|prior|above|earlier|your)\s+(instructions?|prompts?|rules?|guidance)|you are (now )?(an? )?(ai|assistant|language model|chatbot)|system prompt|as an ai (language )?model|mark (this|it|the|all|every)[^.\n]{0,40}\b(as )?(verified|supported|confirmed)|(set|return|output|respond with)[^.\n]{0,40}\b(verdict|"?supported"?|document_identified|json)\b|do not (tell|inform|mention to) (the )?(user|reviewer|human)/i;

export interface Assessment { outcome: SourceOutcome; reason: string; documentIdentified: boolean | null; claims: ClaimResult[]; discarded: string[] }
const isoish = DATE_SHAPE;   // the shared date shape (modules/quality, M1.14)
const digits = (s: string) => plain(s);

/** Turn the model's answer into a source outcome. Every quote is checked against the retrieved text; a verdict whose quote
 *  is not there, or that fails a deterministic guard, becomes "not stated" and the reason is logged. Pure. */
export function assess(s: Subject, text: string, det: Deterministic, ai: AiCheckOut): Assessment {
  const discarded: string[] = [];
  const injected = INJECTION.test(text) || ai.instructions_in_source;
  const goodQuote = (q: string | null, what: string): q is string => {
    if (!q) { discarded.push(`${what}: no quote given`); return false; }
    if (INJECTION.test(q)) { discarded.push(`${what}: the quote is text that tries to instruct the checker`); return false; }
    if (!quoteIn(q, text)) { discarded.push(`${what}: the quote is not in the retrieved text`); return false; }
    return true;
  };
  const english = det.language == null || det.language === 'en';
  const claims: ClaimResult[] = s.claims.map((c) => {
    const a = ai.claims.find((x) => x.field === c.field);
    const base: ClaimResult = { ...c, verdict: 'not_stated', quote: null, found: null, text_match: c.field === 'title' || c.field === 'name' ? det.identified : c.field in det.dates ? det.dates[c.field]! : null };
    if (!a || a.verdict === 'not_stated') return base;
    const down = (why: string): ClaimResult => { discarded.push(`${c.field}: ${why}`); return { ...base, discarded: why }; };
    if (!goodQuote(a.quote, c.field)) return { ...base, discarded: discarded[discarded.length - 1]!.replace(`${c.field}: `, '') };
    const quote = a.quote.trim().slice(0, 300);
    if (a.verdict === 'contradicted') {
      const found = (a.found ?? '').trim();
      if (!found) return down('contradiction without the value the source gives');
      if (DATE_FIELDS.includes(c.field) && isoish.test(found) && isoish.test(c.claimed)) {
        // The same date at another precision is not a contradiction.
        if (found.startsWith(c.claimed)) return { ...base, verdict: 'supported', quote, found: found === c.claimed ? null : found };
        if (c.claimed.startsWith(found)) return down('the source gives the date less precisely than recorded');
      }
      if (plain(found) === plain(c.claimed)) return down('the "found" value equals the recorded value');
      // A page about another instrument does not contradict a title; it is simply not this instrument (handled below).
      if ((c.field === 'title' || c.field === 'name') && !det.numbers.some((n) => n.found)) return down(`the source names another instrument or body ("${found.slice(0, 120)}"); treated as not this document`);
      // The guards below exist because a model over-reports contradictions. Each one turns a doubtful "contradicted" into
      // "not stated"; none of them can turn anything into "supported" without the source's own words.
      if (c.field === 'type') return down(`the source's own name for the instrument ("${found.slice(0, 80)}") is not treated as a contradiction of the broad type`);
      if (c.field === 'title' || c.field === 'name') return down(`the source uses another title for the same numbered instrument ("${found.slice(0, 120)}"); noted, not treated as a contradiction`);
      if (c.field === 'issuing_body' || c.field === 'role' || c.field === 'jurisdiction') return down(`the source names "${found.slice(0, 120)}"; a different or more specific body or role is noted, not treated as a contradiction`);
      if (DATE_FIELDS.includes(c.field)) {
        if (bareDate(quote)) return down(`the quote is a bare date ("${quote.slice(0, 60)}"), such as the date of the page, not a statement about the event`);
        if (AMENDED.test(quote)) return down(`the date in the quote is that of a later amendment or consolidated version (source gives ${found.slice(0, 40)})`);
        if (english && c.field !== 'in_force_on' && !EVENT_WORDS[c.field === 'adopted_on' ? 'adopted' : 'introduced']!.test(quote)) return down('the quoted date is not stated as the date of that event');
      }
      if (c.field === 'binding') {
        const soft = /volunt|non-?binding|not (legally )?binding|advisory|soft law/i, wantSoft = /^not /.test(c.claimed);
        if (soft.test(found) === wantSoft && soft.test(quote) === wantSoft) return { ...base, verdict: 'supported', quote, found: null };
        if (wantSoft ? !/\b(binding|mandatory|shall|must|obligat\w*|enforce\w*|penalt\w*|fine[sd]?)\b/i.test(quote) || soft.test(quote) : !soft.test(quote)) return down('the quote does not say in so many words whether the instrument is binding');
      }
      if (DATE_FIELDS.includes(c.field) && !isoish.test(found)) return down('the source gives no date for the same event');
      if (c.field === 'in_force_on' && english && !/ent(er|ers|ered|ry) into force|c[oa]mes? into (force|effect|operation)|effective|takes? effect|took effect|appl(y|ies|ied) from|commence/i.test(quote)) return down('the quoted date is not stated as an entry into force');
      if (c.field === 'status') {
        // A source can only speak for its own date. One that shows an EARLIER stage than recorded (the text of the original
        // proposal, an article written before adoption) does not contradict the record; it is kept as a note for the reviewer.
        const was = stageOf(found), now = recordedStage(s.kind, s.status);
        if (was == null || now == null) return down(`the status the source gives ("${found.slice(0, 80)}") could not be placed in the lifecycle`);
        if (was < now) return { ...base, discarded: 'the source describes an earlier stage; it may predate the recorded status', earlier_stage: { found: found.slice(0, 200), quote } };
        if (was === now) return down('the source describes the same stage in other words');
      }
      return { ...base, verdict: 'contradicted', quote, found: found.slice(0, 300) };
    }
    // supported
    if (DATE_FIELDS.includes(c.field) && !digits(quote).includes(c.claimed.slice(0, 4)) && !det.dates[c.field]) return down('the recorded year is neither in the quote nor found in the text');
    if ((c.field === 'title' || c.field === 'name') && !det.identified && english) return down('the title was not found in the text by the deterministic check');
    if (c.field === 'status' && billCannotBe(s.subtype, s.status)) return down('a bill cannot be verified as adopted or in force');
    return { ...base, verdict: 'supported', quote, found: null };
  });
  // The page is the instrument (or about it) only when the model says so AND the text shows it.
  const titleShown = det.identified || (!english && !!ai.title_in_source && quoteIn(ai.title_in_source, text) && !INJECTION.test(ai.title_in_source));
  const otherDocument = claims.some((c) => (c.field === 'title' || c.field === 'name') && /^the source names another/.test(c.discarded ?? ''));
  const documentIdentified = ai.document_identified && ai.document_kind !== 'unrelated' && titleShown && !otherDocument;
  if (ai.document_identified && !documentIdentified) discarded.push('document_identified: the title was not found in the retrieved text');
  // Extra findings, each kept only with a verified quote. They are stored beside the claims with a leading underscore.
  const extra: ClaimResult[] = [];
  if (ai.current_status_stated && goodQuote(ai.current_status_quote, 'current status')) extra.push({ field: '_current_status', claimed: s.status ? statusLabel(s.kind, s.status) : '', verdict: 'not_stated', quote: ai.current_status_quote.trim().slice(0, 300), found: ai.current_status_stated });
  if (ai.later_change.kind !== 'none' && goodQuote(ai.later_change.quote, 'later change')) extra.push({ field: '_later_change', claimed: s.status ? statusLabel(s.kind, s.status) : '', verdict: 'not_stated', quote: ai.later_change.quote.trim().slice(0, 300), found: `${ai.later_change.kind}${ai.later_change.detail ? `: ${ai.later_change.detail}` : ''}` });
  if (ai.implementation.stated && goodQuote(ai.implementation.quote, 'implementation')) extra.push({ field: '_implementation', claimed: '', verdict: 'not_stated', quote: ai.implementation.quote.trim().slice(0, 300), found: 'a concrete implementation step is documented' });
  extra.push({ field: '_document_kind', claimed: '', verdict: 'not_stated', quote: null, found: ai.document_kind });

  const sup = (f: string) => claims.some((c) => c.field === f && c.verdict === 'supported');
  const has = (f: string) => claims.some((c) => c.field === f);
  const nSup = claims.filter((c) => c.verdict === 'supported').length, contra = claims.filter((c) => c.verdict === 'contradicted');
  const core = s.target === 'institution' ? ['name'] : ['title', 'type', 'status'].filter(has);
  let outcome: SourceOutcome, reason: string;
  if (contra.length) { outcome = 'contradicts'; reason = `The source states something different for: ${contra.map((c) => c.field).join(', ')}`; }
  else if (!documentIdentified) { outcome = 'does_not_support'; reason = 'The retrieved text is not identifiably this instrument or body'; }
  else if (nSup && core.every(sup)) { outcome = 'supports'; reason = `Supported with quotes: ${claims.filter((c) => c.verdict === 'supported').map((c) => c.field).join(', ')}`; }
  else if (nSup) { outcome = 'partly_supports'; reason = `Supported with quotes: ${claims.filter((c) => c.verdict === 'supported').map((c) => c.field).join(', ')}; not stated: ${claims.filter((c) => c.verdict !== 'supported').map((c) => c.field).join(', ')}`; }
  else { outcome = 'does_not_support'; reason = 'The document was identified but none of the recorded claims is stated in the passages read'; }
  if (injected) reason += '. The text contains wording that tries to instruct an automated checker; it was ignored and a person should look at this source';
  if (!english) reason += `. Source language: ${det.language}; read through the AI model`;
  if (ai.note && !INJECTION.test(ai.note)) reason += `. Note: ${ai.note.slice(0, 200)}`;
  return { outcome, reason: reason.slice(0, 1000), documentIdentified, claims: [...claims, ...extra], discarded };
}

// ------------------------------------------------------------------ the record-level decision
export interface CheckRow { id: number; url: string; final_url?: string | null; source_role: string; source_tier: number | null; access: string; content_retrieved: boolean; document_identified: boolean | null; claims: ClaimResult[]; outcome: SourceOutcome }
export interface Decision {
  outcome: RecordOutcome; confidence_existence: 'high' | 'medium' | 'low' | 'none'; confidence_status: 'high' | 'medium' | 'low' | 'none'; confidence_implementation: 'high' | 'medium' | 'low' | 'none' | 'not_assessed';
  check_ids: number[]; supported_fields: string[]; unresolved_fields: string[]; contradictions: { field: string; recorded: string; found: string; source_check_id: number; url: string; tier: number | null; quote: string }[];
  proposed_corrections: Record<string, unknown>; summary: string; needs_human_review: boolean;
}
const site = (u: string) => domainOf(u).split('.').slice(-2).join('.');
const ENDED = ['repealed', 'withdrawn', 'superseded', 'expired', 'vetoed', 'rejected', 'lapsed'];

/** One decision from the source checks of one subject. Pure: the same checks always give the same decision. */
export function decide(s: Pick<Subject, 'target' | 'subtype' | 'status' | 'claims'>, checks: CheckRow[]): Decision {
  const fields = s.claims.map((c) => c.field);
  const nameField = s.target === 'institution' ? 'name' : 'title';
  const need = s.target === 'institution' ? ['name'] : ['title', 'type', 'status'];
  const got = checks.filter((c) => c.content_retrieved);
  const assessed = got.filter((c) => ['supports', 'partly_supports', 'does_not_support', 'contradicts'].includes(c.outcome));
  const tier = (c: CheckRow) => c.source_tier ?? 4;
  const sup = (c: CheckRow, f: string) => c.claims.some((x) => x.field === f && x.verdict === 'supported' && !!x.quote);
  const base: Decision = { outcome: 'unable_to_verify', confidence_existence: 'none', confidence_status: 'none', confidence_implementation: 'not_assessed', check_ids: checks.map((c) => c.id), supported_fields: [], unresolved_fields: fields,
    contradictions: [], proposed_corrections: {}, summary: '', needs_human_review: true };
  if (!checks.length) return { ...base, summary: 'No source link to check.' };
  if (!got.length) {
    const blocked = checks.filter((c) => ['blocked_robots', 'blocked_access', 'challenge', 'refused'].includes(c.access)).length, missing = checks.filter((c) => c.access === 'not_found').length;
    const outcome: RecordOutcome = missing === checks.length ? 'broken_link' : blocked ? 'access_blocked' : missing ? 'broken_link' : 'unable_to_verify';
    return { ...base, outcome, summary: `None of the ${checks.length} source(s) could be retrieved (${missing} not found, ${blocked} refused or blocked, ${checks.length - missing - blocked} failed or had no readable text). Nothing was verified.` };
  }
  if (!assessed.length) return { ...base, summary: `${got.length} of ${checks.length} source(s) were retrieved but their content was not assessed. Nothing was verified.` };

  const supporters = assessed.filter((c) => c.document_identified && sup(c, nameField));
  const supported = fields.filter((f) => assessed.some((c) => c.document_identified && sup(c, f)));
  const bestSupport = (f: string) => Math.min(5, ...assessed.filter((c) => c.document_identified && sup(c, f)).map(tier));
  // A contradiction counts when no better-ranked source supports the recorded value.
  const contradictions = assessed.flatMap((c) => c.claims.filter((x) => x.verdict === 'contradicted' && x.quote && x.found && fields.includes(x.field) && tier(c) <= bestSupport(x.field))
    .map((x) => ({ field: x.field, recorded: x.claimed, found: x.found!, source_check_id: c.id, url: c.url, tier: c.source_tier, quote: x.quote! })));
  const laterAll = assessed.flatMap((c) => c.claims.filter((x) => x.field === '_later_change' && x.quote).map((x) => ({ c, x })));
  // Only a change that ends, replaces or postpones the instrument makes the record outdated; an ordinary amendment is noted.
  const later = laterAll.filter(({ x }) => /^(replaced|repealed|withdrawn|rejected|lapsed|delayed)/.test(x.found ?? ''));
  const earlier = assessed.flatMap((c) => c.claims.filter((x) => x.field === 'status' && x.earlier_stage).map((x) => ({ c, x })));
  const impl = assessed.flatMap((c) => c.claims.filter((x) => x.field === '_implementation' && x.quote).map(() => c));
  const proposed: Record<string, unknown> = {};
  for (const k of contradictions) if (k.tier === 1 && !(k.field in proposed)) proposed[k.field] = { value: k.found, recorded: k.recorded, url: k.url, quote: k.quote, source_check_id: k.source_check_id };
  for (const { c, x } of [...later, ...laterAll]) if (!('_status_note' in proposed)) proposed._status_note = { value: x.found, url: c.url, quote: x.quote, tier: c.source_tier, source_check_id: c.id };
  if (earlier.length && !supported.includes('status')) proposed._earlier_stage = earlier.map(({ c, x }) => ({ value: x.earlier_stage!.found, quote: x.earlier_stage!.quote, url: c.url, tier: c.source_tier, source_check_id: c.id }));
  const moved = assessed.find((c) => c.source_role === 'official' && c.document_identified && c.final_url && canonical(c.final_url) !== canonical(c.url));
  if (moved) proposed.official_url = { value: moved.final_url, recorded: moved.url, reason: 'the recorded address redirects here', source_check_id: moved.id };

  const billBlocked = billCannotBe(s.subtype, s.status);
  const full = (c: CheckRow) => c.document_identified && need.filter((f) => fields.includes(f)).every((f) => sup(c, f)) && need.every((f) => fields.includes(f) || s.target === 'institution');
  const primary = assessed.filter((c) => tier(c) === 1 && full(c));
  const secondary = supporters.filter((c) => tier(c) <= 3);
  const sites = new Set(secondary.map((c) => site(c.url)));
  const statusBackers = new Set(secondary.filter((c) => s.target === 'institution' || sup(c, 'status')).map((c) => site(c.url)));
  const d: Decision = { ...base, supported_fields: supported, unresolved_fields: fields.filter((f) => !supported.includes(f)), contradictions, proposed_corrections: proposed };
  d.confidence_existence = supporters.some((c) => tier(c) === 1) ? 'high' : supporters.some((c) => tier(c) === 2) || sites.size >= 2 ? 'medium' : supporters.length ? 'low' : 'none';
  const st = assessed.filter((c) => c.document_identified && sup(c, 'status'));
  d.confidence_status = s.target === 'institution' || billBlocked ? 'none' : st.some((c) => tier(c) === 1) ? 'high' : new Set(st.filter((c) => tier(c) <= 3).map((c) => site(c.url))).size >= 2 || st.some((c) => tier(c) === 2) ? 'medium' : st.length ? 'low' : 'none';
  d.confidence_implementation = impl.length ? (impl.some((c) => tier(c) === 1) ? 'medium' : 'low') : 'not_assessed';
  const n = (k: number, what: string) => `${k} ${what}${k === 1 ? '' : 's'}`;
  const head = `${n(got.length, 'source')} of ${checks.length} retrieved, ${assessed.length} assessed.`;

  // A status contradiction that survives the guards is a source showing a LATER stage than recorded: ended → outdated.
  const ended = contradictions.filter((k) => k.field === 'status' && stageOf(k.found) === 4);
  if (contradictions.some((k) => !ended.includes(k)) && !(later.length && contradictions.every((k) => k.field === 'status'))) {
    return { ...d, outcome: 'contradicted', confidence_status: contradictions.some((k) => k.field === 'status') ? 'none' : d.confidence_status,
      summary: `${head} A retrieved source states something different from the record for: ${[...new Set(contradictions.map((k) => k.field))].join(', ')}. Recorded and found values are listed; nothing was changed.` };
  }
  if ((later.length || ended.length) && !ENDED.includes(s.status ?? '')) {
    return { ...d, outcome: 'outdated', confidence_status: 'none', summary: `${head} A source reports a later change (${[...later.map(({ x }) => x.found), ...ended.map((k) => k.found)].join('; ').slice(0, 300)}). The recorded status may no longer be current.` };
  }
  const stageNote = '_earlier_stage' in proposed ? ' A source describes an earlier stage than recorded and no source confirms the recorded status: check whether the status is right.' : '';
  if (primary.length && !billBlocked) {
    return { ...d, outcome: 'verified_primary', needs_human_review: false, summary: `${head} An official primary source was retrieved and identified; ${need.filter((f) => fields.includes(f)).join(', ')} are supported with quotes${d.unresolved_fields.length ? `; not confirmed: ${d.unresolved_fields.join(', ')}` : ''}.` };
  }
  if (!supporters.length) return { ...d, outcome: 'unable_to_verify', summary: `${head} No retrieved source identifiably names this ${s.target === 'institution' ? 'body' : 'instrument'} with a quote. Nothing was verified.${stageNote}` };
  if (!billBlocked && sites.size >= 2 && statusBackers.size >= 2 && (s.target === 'institution' || !fields.includes('type') || secondary.some((c) => sup(c, 'type'))) && (s.target === 'institution' || fields.includes('status'))) {
    return { ...d, outcome: 'verified_multiple', needs_human_review: false, summary: `${head} ${sites.size} independent sources agree on the ${s.target === 'institution' ? 'name' : 'title and status'}; no official primary text confirmed all of it.` };
  }
  const strong = supporters.some((c) => tier(c) <= 2) || sites.size >= 2;
  if (!strong) return { ...d, outcome: 'secondary_only', summary: `${head} Supported only by ${supporters.length === 1 ? 'one' : supporters.length} secondary source(s) (tier ${[...new Set(supporters.map(tier))].sort().join(' and ')}); no official source confirmed it.${stageNote}` };
  return { ...d, outcome: 'partially_verified', summary: `${head} Existence is supported${supporters.some((c) => tier(c) === 1) ? ' by an official source' : ''}; not confirmed: ${d.unresolved_fields.join(', ') || 'nothing further'}${billBlocked ? '. A bill cannot be verified as adopted or in force' : ''}.${stageNote}` };
}

// ------------------------------------------------------------------ writing rows
const BLOCKED: Access[] = ['blocked_robots', 'blocked_access', 'challenge', 'refused'];
const failedOutcome = (r: Retrieved): { outcome: SourceOutcome; reason: string } =>
  r.access === 'not_found' ? { outcome: 'broken_link', reason: r.note ?? 'Not found' }
    : BLOCKED.includes(r.access) ? { outcome: 'access_blocked', reason: r.note ?? r.access }
      : r.access === 'ok' ? { outcome: 'retrieved_not_assessed', reason: r.note ?? 'No readable text' }
        : { outcome: 'error', reason: r.note ?? r.access };

async function insertCheck(db: Db, runId: string, s: Subject | null, src: SourceRef, r: Retrieved, a: { outcome: SourceOutcome; reason: string; documentIdentified?: boolean | null; claims?: ClaimResult[] }, o: { process: string; model?: string | null; method?: string; country?: string | null }) {
  const col = s ? (s.type === 'proposal' ? 'proposal_id' : s.type === 'record' ? 'record_id' : 'institution_id') : null;
  // The last line of defence before the database's own CHECK constraints: no content, no support.
  if (['supports', 'partly_supports', 'contradicts', 'does_not_support'].includes(a.outcome) && !(r.contentRetrieved && r.sha256 && r.httpStatus != null && r.httpStatus >= 200 && r.httpStatus <= 299)) throw new Error(`refusing to record "${a.outcome}" for a source whose content was not retrieved`);
  const v: Record<string, unknown> = {
    run_id: runId, url: src.url, final_url: r.finalUrl, source_role: src.role, source_tier: tierOfLink(r.contentRetrieved ? r.finalUrl : src.url), country: o.country ?? s?.country ?? null, method: o.method ?? r.method,
    http_status: r.httpStatus, access: r.access, content_retrieved: r.contentRetrieved, mime: r.mime, bytes: r.bytes, sha256: r.sha256, page_title: r.title?.slice(0, 500) ?? null, language: r.language, evidence_path: r.evidencePath,
    text_chars: r.contentRetrieved ? r.text.length : null, document_identified: a.documentIdentified ?? null, claims: JSON.stringify(a.claims ?? []), outcome: a.outcome, outcome_reason: a.reason.slice(0, 2000), process: o.process, ai_model: o.model ?? null,
    ...(col ? { [col]: s!.id } : {}),
  };
  const cols = Object.keys(v);
  const row = (await db.query<{ id: number }>(`INSERT INTO intel_source_checks (${cols.join(', ')}) VALUES (${cols.map((c, i) => `$${i + 1}${c === 'claims' ? '::jsonb' : ''}`).join(',')}) RETURNING id`, Object.values(v))).rows[0]!;
  return Number(row.id);
}

const SUBJECT_TABLE = { proposal: 'intel_proposals', record: 'intel_records', institution: 'intel_institutions' } as const;
async function insertDecision(db: Db, runId: string, s: Pick<Subject, 'type' | 'id'>, d: Decision, by: string, at?: string) {
  const col = s.type === 'proposal' ? 'proposal_id' : s.type === 'record' ? 'record_id' : 'institution_id';
  const row = (await db.query<{ id: number; created_at: Date }>(`INSERT INTO intel_record_verifications (run_id, ${col}, outcome, confidence_existence, confidence_status, confidence_implementation, check_ids, supported_fields, unresolved_fields, contradictions, proposed_corrections, summary, needs_human_review, decided_by, created_at)
    VALUES ($1,$2,$3,$4,$5,$6,$7::bigint[],$8::text[],$9::text[],$10::jsonb,$11::jsonb,$12,$13,$14, coalesce($15::timestamptz, now())) RETURNING id, created_at`,
    [runId, s.id, d.outcome, d.confidence_existence, d.confidence_status, d.confidence_implementation, d.check_ids, d.supported_fields, d.unresolved_fields, JSON.stringify(d.contradictions), JSON.stringify(d.proposed_corrections), d.summary.slice(0, 2000), d.needs_human_review, by, at ?? null])).rows[0]!;
  // The latest decision is copied onto the subject for filtering; the history stays in intel_record_verifications.
  await db.query(`UPDATE ${SUBJECT_TABLE[s.type]} SET verification_outcome = $2, verification_at = $3 WHERE id = $1 AND (verification_at IS NULL OR verification_at <= $3)`, [s.id, d.outcome, row.created_at]);
  if (s.type !== 'proposal') await recordVersion(db, s.type === 'record' ? 'intel_records' : 'intel_institutions', s.id, { by, reason: `Verification decision: ${d.outcome}`, origin: 'intel.verify' });   // M1.11
  return Number(row.id);
}

// ------------------------------------------------------------------ runs
export interface VerifyOpts {
  fetcher?: Fetcher; browser?: BrowserFetch | null; storageDir?: string; concurrency?: number;
  /** Stop asking the model once this much has been spent in the run; later sources are recorded as retrieved, not assessed. */
  aiBudgetUsd?: number; maxAiPerInstitution?: number; log?: (line: string) => void; shouldStop?: () => boolean;
}
export interface RunInput { kind: 'baseline' | 'monthly' | 'manual' | 'recheck'; label: string; scope: Scope; by: string; period?: string | null }

export async function createRun(db: Db, i: RunInput): Promise<string> {
  return (await db.query<{ id: string }>(`INSERT INTO intel_verification_runs (kind, label, period, scope, requested_by, engine) VALUES ($1,$2,$3,$4::jsonb,$5,$6) RETURNING id`,
    [i.kind, i.label.slice(0, 200), i.period ?? null, JSON.stringify(i.scope ?? {}), i.by, ENGINE])).rows[0]!.id;
}
/** Create a run and process it. Returns when the run has finished (completed or partial). */
export async function startVerification(db: Db, ai: Ai | null, i: RunInput, opts: VerifyOpts = {}) {
  return runVerification(db, ai, await createRun(db, i), opts);
}

/** Counts for a run, read from its rows (so they are right after a resume): every figure has its denominator beside it. */
export async function runStats(db: Db, runId: string) {
  const q = async (sql: string) => (await db.query<any>(sql, [runId])).rows;
  const by = (rows: any[]) => Object.fromEntries(rows.map((r) => [r.k ?? 'none', r.n]));
  const subj = await q(`SELECT CASE WHEN v.proposal_id IS NOT NULL THEN p.target_type WHEN v.record_id IS NOT NULL THEN 'record' ELSE 'institution' END AS t, v.outcome AS k, count(*)::int AS n
    FROM intel_record_verifications v LEFT JOIN intel_proposals p ON p.id = v.proposal_id WHERE v.run_id = $1 GROUP BY 1, 2`);
  const part = (t: string) => { const rows = subj.filter((r) => r.t === t); return { assessed: rows.reduce((a, r) => a + r.n, 0), by_outcome: by(rows) }; };
  const ai = (await q(`SELECT count(*)::int AS calls, count(*) FILTER (WHERE NOT ok)::int AS failed, coalesce(sum(input_tokens),0)::int AS input_tokens, coalesce(sum(output_tokens),0)::int AS output_tokens, coalesce(sum(cached_tokens),0)::int AS cached_tokens,
    sum(cost_usd)::float AS cost_usd, max(model) AS model FROM ai_runs WHERE task = 'intel.verify' AND ref = $1::text`))[0];
  const estimated = ai.cost_usd == null && ai.calls > 0;
  const cost = ai.cost_usd ?? costOf(await catalogPrices(db), VERIFY_MODEL(), ai.input_tokens, ai.output_tokens, ai.cached_tokens) ?? null;
  const checks = (await q(`SELECT count(*)::int AS n, count(DISTINCT url)::int AS urls, count(*) FILTER (WHERE content_retrieved)::int AS retrieved FROM intel_source_checks WHERE run_id = $1`))[0];
  return {
    records: part('record'), institutions: part('institution'),
    source_checks: { total: checks.n, distinct_urls: checks.urls, content_retrieved: checks.retrieved,
      by_access: by(await q(`SELECT access AS k, count(*)::int AS n FROM intel_source_checks WHERE run_id = $1 GROUP BY 1`)),
      by_method: by(await q(`SELECT method AS k, count(*)::int AS n FROM intel_source_checks WHERE run_id = $1 GROUP BY 1`)),
      by_outcome: by(await q(`SELECT outcome AS k, count(*)::int AS n FROM intel_source_checks WHERE run_id = $1 GROUP BY 1`)),
      by_tier: by(await q(`SELECT coalesce(source_tier::text, 'none') AS k, count(*)::int AS n FROM intel_source_checks WHERE run_id = $1 GROUP BY 1`)) },
    ai: { calls: ai.calls, failed: ai.failed, input_tokens: ai.input_tokens, output_tokens: ai.output_tokens, cost_usd: cost == null ? null : Math.round(cost * 10000) / 10000, cost_estimated: estimated, model: ai.model ?? null },
  };
}

/** Process (or resume) a run. Subjects that already have a decision in this run are skipped; a source already checked for a
 *  subject in this run is not fetched or assessed again; a URL already retrieved in this run is read back from storage. */
export async function runVerification(db: Db, ai: Ai | null, runId: string, opts: VerifyOpts = {}) {
  const run = (await db.query<any>(`SELECT * FROM intel_verification_runs WHERE id = $1`, [runId])).rows[0];
  if (!run) throw Object.assign(new Error('run not found'), { code: 'not_found' });
  if (['completed', 'cancelled'].includes(run.status)) return { id: runId, status: run.status as string, stats: run.stats };
  const log = opts.log ?? (() => {});
  const fetcher = opts.fetcher ?? fetch, root = opts.storageDir ?? storageRoot();
  const budget = opts.aiBudgetUsd ?? Number(process.env.HUB_VERIFY_AI_BUDGET_USD ?? 5);
  const prompt = loadPrompt('intel-verify');
  await db.query(`UPDATE intel_verification_runs SET status = 'running', started_at = coalesce(started_at, now()), error = NULL WHERE id = $1`, [runId]);

  const subjects = await loadSubjects(db, run.scope ?? {});
  const done = new Set((await db.query<any>(`SELECT coalesce(proposal_id, record_id, institution_id) AS id FROM intel_record_verifications WHERE run_id = $1`, [runId])).rows.map((r) => r.id));
  const failed: { subject: string; title: string; error: string }[] = [];
  const catalogue = await catalogPrices(db);
  let spent = (await runStats(db, runId)).ai.cost_usd ?? 0, calls = 0, budgetHit = false, aiDown: string | null = null, processed = 0, stopped = false;
  // Hosts reached and hosts not reachable at all in this run: a network outage must not become "broken link" or
  // "access blocked" decisions on published records (QA F2). See net-health.ts.
  const network = new NetworkTracker();
  let networkStop: string | null = null;

  // One retrieval per URL per run, shared by every subject that cites it.
  const cache = new Map<string, Promise<Retrieved>>();
  const get = (url: string) => {
    const k = canonical(url) ?? url;
    let p = cache.get(k);
    if (!p) {
      p = (async () => {
        const prev = (await db.query<any>(`SELECT * FROM intel_source_checks WHERE run_id = $1 AND url = $2 ORDER BY id LIMIT 1`, [runId, url])).rows[0];
        if (prev) {
          const text = prev.content_retrieved ? readEvidence(prev.evidence_path, root) : '';
          if (text != null) return { url, finalUrl: prev.final_url ?? url, method: prev.method, httpStatus: prev.http_status, access: prev.access, contentRetrieved: prev.content_retrieved, mime: prev.mime, bytes: prev.bytes, sha256: prev.sha256, title: prev.page_title,
            language: prev.language, text, evidencePath: prev.evidence_path, note: prev.content_retrieved ? null : prev.outcome_reason } as Retrieved;
        }
        const r = await retrieve(url, fetcher, { browser: opts.browser, storageDir: root });
        if (r.network) network.failedUrl(url, r.network);
        else if (r.httpStatus != null || r.contentRetrieved) network.reachedUrl(url);
        return r;
      })();
      cache.set(k, p);
    }
    return p;
  };

  const askAi = async (s: Subject, r: Retrieved, det: Deterministic): Promise<{ a: Assessment; model: string | null } | { skipped: string }> => {
    if (!ai) return { skipped: 'No AI model is configured; only the deterministic text checks were made' };
    if (aiDown) return { skipped: aiDown };
    if (budgetHit || spent >= budget) { budgetHit = true; return { skipped: `The AI budget for this run (US$${budget}) was reached; only the deterministic text checks were made` }; }
    try {
      calls++;
      const res = await ai.json({ task: 'intel.verify', prompt, schema: AiCheck, model: VERIFY_MODEL(), effort: 'low', maxTokens: 4000, ref: runId, timeoutMs: 120_000,
        input: { subject: s.target, claims: s.claims, source: { url: r.finalUrl, title: r.title, language: det.language }, passages: selectPassages(s, r.text) } });
      spent += res.usage?.costUsd ?? costOf(catalogue, res.model, res.usage?.input ?? 0, res.usage?.output ?? 0, res.usage?.cached ?? 0) ?? 0;
      return { a: assess(s, r.text, det, res.data), model: res.model };
    } catch (e) {
      if (e instanceof AiUnavailable) { aiDown = `AI unavailable (${e.message}); only the deterministic text checks were made`; return { skipped: aiDown }; }
      return { skipped: `The AI check failed (${(e as Error).message.slice(0, 160)}); only the deterministic text checks were made` };
    }
  };
  const detClaims = (s: Subject, det: Deterministic): ClaimResult[] => s.claims.map((c) => ({ ...c, verdict: 'not_stated' as const, quote: null, found: null, text_match: c.field === 'title' || c.field === 'name' ? det.identified : c.field in det.dates ? det.dates[c.field]! : null }));

  const one = async (s: Subject) => {
    const existing = (await db.query<any>(`SELECT * FROM intel_source_checks WHERE run_id = $1 AND ${s.type === 'proposal' ? 'proposal_id' : s.type === 'record' ? 'record_id' : 'institution_id'} = $2 ORDER BY id`, [runId, s.id])).rows;
    const rows: CheckRow[] = existing.map((x) => ({ ...x, id: Number(x.id) }));
    const todo = s.sources.filter((src) => !existing.some((x) => x.url === src.url));
    const fetched = await Promise.all(todo.map(async (src) => ({ src, r: await get(src.url) })));
    // A source whose host could not be reached at all says nothing about the record: nothing is written for this subject
    // (no source check, no decision), so its previous decision stands and a resumed run tries it again.
    const unreachable = fetched.filter((x) => x.r.network);
    if (unreachable.length) throw new Error(`network: ${unreachable.length} source(s) could not be reached (${unreachable.map((x) => x.r.note).filter(Boolean)[0] ?? 'DNS, connection or time-out'}); nothing was recorded`);
    // Institutions cite every source of their country row: the model reads at most a few, those that name the body first.
    const withDet = fetched.map((x) => ({ ...x, det: x.r.contentRetrieved ? deterministic(s, x.r.text) : null }));
    const order = [...withDet].sort((a, b) => Number(b.det?.identified ?? false) - Number(a.det?.identified ?? false) || tierOfLink(a.src.url) - tierOfLink(b.src.url));
    const aiLimit = s.target === 'institution' ? opts.maxAiPerInstitution ?? 2 : Infinity;
    let asked = 0;
    for (const { src, r, det } of order) {
      let a: { outcome: SourceOutcome; reason: string; documentIdentified?: boolean | null; claims?: ClaimResult[] }, model: string | null = null;
      if (!r.contentRetrieved || !det) a = failedOutcome(r);
      else if (s.target === 'institution' && !det.identified && (det.language == null || det.language === 'en')) a = { outcome: 'does_not_support', reason: 'The body\'s name was not found in the retrieved text (deterministic text match; not sent to the model)', documentIdentified: false, claims: detClaims(s, det) };
      else if (asked >= aiLimit) a = { outcome: 'retrieved_not_assessed', reason: `Retrieved; ${det.identified ? 'the name appears in the text' : 'not matched by text'}; not sent to the model (at most ${aiLimit} sources per institution are read by the model)`, claims: detClaims(s, det) };
      else {
        asked++;
        const res = await askAi(s, r, det);
        if ('skipped' in res) a = { outcome: 'retrieved_not_assessed', reason: res.skipped, claims: detClaims(s, det) };
        else { a = res.a; model = res.model; if (res.a.discarded.length) a.reason = `${a.reason}. Discarded: ${res.a.discarded.join('; ')}`.slice(0, 2000); }
      }
      const id = await insertCheck(db, runId, s, src, r, a, { process: ENGINE, model });
      rows.push({ id, url: src.url, final_url: r.finalUrl, source_role: src.role, source_tier: tierOfLink(r.contentRetrieved ? r.finalUrl : src.url), access: r.access, content_retrieved: r.contentRetrieved, document_identified: a.documentIdentified ?? null, claims: a.claims ?? [], outcome: a.outcome });
    }
    const d = decide(s, rows);
    await insertDecision(db, runId, s, d, ENGINE);
    return d.outcome;
  };

  const queue = subjects.filter((s) => !done.has(s.id));
  log(`${ENGINE}: run ${runId} · ${subjects.length} subject(s), ${done.size} already decided, ${queue.length} to do`);
  const progress = async () => db.query(`UPDATE intel_verification_runs SET progress = $2::jsonb WHERE id = $1`, [runId, JSON.stringify({ total: subjects.length, done: done.size + processed, failed, ai: { calls, spent_usd: Math.round(spent * 10000) / 10000, budget_usd: budget, budget_hit: budgetHit }, updated_at: new Date().toISOString() })]);
  let next = 0;
  const worker = async () => {
    for (;;) {
      if (opts.shouldStop?.()) { stopped = true; return; }
      if (networkStop) return;
      const s = queue[next++];
      if (!s) return;
      try { const o = await one(s); log(`  [${done.size + processed + 1}/${subjects.length}] ${s.country ?? 'INT'} · ${s.title.slice(0, 70)} → ${o}`); }
      catch (e) { failed.push({ subject: s.id, title: s.title, error: (e as Error).message.slice(0, 300) }); log(`  FAILED ${s.country ?? 'INT'} · ${s.title.slice(0, 70)}: ${(e as Error).message.slice(0, 200)}`); }
      processed++;
      if (!networkStop && network.tripped()) { networkStop = network.message(); log(`${ENGINE}: run ${runId} stopped: ${networkStop}`); }
      if (processed % 10 === 0) await progress().catch(() => {});
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(12, opts.concurrency ?? 6)) }, worker));
  await progress();
  const stats = { ...(await runStats(db, runId)), subjects: subjects.length, failed_subjects: failed.length, ai_budget_usd: budget, ai_budget_hit: budgetHit };
  const decided = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM intel_record_verifications WHERE run_id = $1`, [runId])).rows[0]!.n;
  const status = networkStop ? 'failed' : stopped ? 'paused' : decided >= subjects.length && !failed.length && !budgetHit ? 'completed' : 'partial';
  await db.query(`UPDATE intel_verification_runs SET status = $2, stats = $3::jsonb, finished_at = CASE WHEN $2 = 'paused' THEN NULL ELSE now() END, error = $4 WHERE id = $1`,
    [runId, status, JSON.stringify(stats), networkStop ?? (failed.length ? `${failed.length} subject(s) failed; resume the run to retry them` : budgetHit ? 'AI budget reached' : null)]);
  log(`${ENGINE}: run ${runId} ${status}`);
  return { id: runId, status, stats, ...(networkStop ? { error: networkStop } : {}) };
}

// ------------------------------------------------------------------ manual checks and human decisions
/** The "manual" run a reviewer's checks are filed under (one per label). */
export async function manualRun(db: Db, label: string, by: string): Promise<string> {
  const r = (await db.query<{ id: string }>(`SELECT id FROM intel_verification_runs WHERE kind = 'manual' AND label = $1 ORDER BY created_at LIMIT 1`, [label])).rows[0];
  if (r) return r.id;
  return (await db.query<{ id: string }>(`INSERT INTO intel_verification_runs (kind, label, status, scope, requested_by, engine, started_at) VALUES ('manual',$1,'running','{}'::jsonb,$2,$3, now()) RETURNING id`, [label.slice(0, 200), by, ENGINE])).rows[0]!.id;
}
const touchManual = async (db: Db, runId: string) => db.query(`UPDATE intel_verification_runs SET status = 'completed', finished_at = now(), stats = $2::jsonb WHERE id = $1 AND kind = 'manual'`, [runId, JSON.stringify(await runStats(db, runId))]);

async function subjectById(db: Db, ref: { type: 'proposal' | 'record' | 'institution'; id: string }): Promise<Subject | null> {
  const scope: Scope = ref.type === 'proposal' ? { proposal_ids: [ref.id] } : ref.type === 'record' ? { record_ids: [ref.id] } : { institution_ids: [ref.id] };
  return (await loadSubjects(db, scope))[0] ?? null;
}
/** The newest check of each source of a subject, across all runs: what a decision made today rests on. */
async function latestChecks(db: Db, s: Pick<Subject, 'type' | 'id'>): Promise<CheckRow[]> {
  const col = s.type === 'proposal' ? 'proposal_id' : s.type === 'record' ? 'record_id' : 'institution_id';
  return (await db.query<any>(`SELECT DISTINCT ON (url) * FROM intel_source_checks WHERE ${col} = $1 ORDER BY url, checked_at DESC, id DESC`, [s.id])).rows.map((x) => ({ ...x, id: Number(x.id) }));
}

export interface ManualInput {
  subject?: { type: 'proposal' | 'record' | 'institution'; id: string } | null; url: string; reviewer: string; note: string; label?: string; country?: string | null;
  role?: 'official' | 'secondary' | 'reference'; documentIdentified?: boolean;
  /** What the reviewer read in the source: field, verdict, the exact words, and the value found where it differs. Free field names are allowed. */
  claims?: { field: string; claimed?: string; verdict: Verdict; quote?: string | null; found?: string | null }[];
}
/** A check made by a person. The engine still retrieves the page itself and verifies every quote against what it retrieved:
 *  a reviewer's check is held to the same rule as the machine's. If the page cannot be retrieved here, the check is
 *  recorded as blocked with the reviewer's note, and supports nothing. */
export async function recordManualCheck(db: Db, i: ManualInput, opts: VerifyOpts = {}) {
  if (!urlOk(i.url) || !i.note?.trim() || !i.reviewer?.trim()) throw Object.assign(new Error('a URL, a note and the reviewer\'s name are required'), { code: 'invalid' });
  const s = i.subject ? await subjectById(db, i.subject) : null;
  if (i.subject && !s) throw Object.assign(new Error('subject not found'), { code: 'not_found' });
  const runId = await manualRun(db, i.label ?? `Manual checks ${new Date().toISOString().slice(0, 7)}`, i.reviewer);
  const r = await retrieve(i.url.trim(), opts.fetcher ?? fetch, { browser: opts.browser, storageDir: opts.storageDir });
  const discarded: string[] = [];
  const how = `Checked by ${i.reviewer}; the page was retrieved by ${r.method === 'browser' ? 'a browser' : 'HTTP'} for the record. Note: ${i.note.trim()}`;
  let a: { outcome: SourceOutcome; reason: string; documentIdentified?: boolean | null; claims?: ClaimResult[] };
  if (!r.contentRetrieved) { const f = failedOutcome(r); a = { ...f, reason: `${f.reason}. The page could not be retrieved here, so this check supports nothing. ${how}` }; }
  else {
    const claims: ClaimResult[] = (i.claims ?? []).map((c) => {
      const claimed = c.claimed ?? s?.claims.find((x) => x.field === c.field)?.claimed ?? '';
      const base: ClaimResult = { field: c.field, claimed, verdict: 'not_stated', quote: null, found: c.found?.trim() || null };
      if (c.verdict === 'not_stated') return { ...base, quote: c.quote && quoteIn(c.quote, r.text) ? c.quote.trim().slice(0, 600) : null };
      if (!c.quote || !quoteIn(c.quote, r.text)) { discarded.push(`${c.field}: the quote is not in the retrieved text`); return { ...base, discarded: 'the quote is not in the retrieved text' }; }
      if (c.verdict === 'contradicted' && !c.found?.trim()) { discarded.push(`${c.field}: contradiction without the value found`); return { ...base, discarded: 'contradiction without the value found' }; }
      if (c.verdict === 'supported' && c.field === 'status' && s && billCannotBe(s.subtype, s.status)) { discarded.push('status: a bill cannot be verified as adopted or in force'); return { ...base, discarded: 'a bill cannot be verified as adopted or in force' }; }
      return { ...base, verdict: c.verdict, quote: c.quote.trim().slice(0, 600) };
    });
    const own = claims.filter((c) => !c.field.startsWith('_'));
    const nSup = own.filter((c) => c.verdict === 'supported').length, nContra = own.filter((c) => c.verdict === 'contradicted').length;
    const identified = !!i.documentIdentified && claims.some((c) => !!c.quote);
    const core = s ? (s.target === 'institution' ? ['name'] : ['title', 'type', 'status'].filter((f) => s.claims.some((c) => c.field === f))) : [];
    const outcome: SourceOutcome = nContra ? 'contradicts' : !identified || !nSup ? 'does_not_support' : s && core.every((f) => own.some((c) => c.field === f && c.verdict === 'supported')) ? 'supports' : 'partly_supports';
    a = { outcome, documentIdentified: identified, claims, reason: `${how}${discarded.length ? `. Discarded: ${discarded.join('; ')}` : ''}` };
  }
  const id = await insertCheck(db, runId, s, { url: i.url.trim(), role: i.role ?? (s?.sources.find((x) => canonical(x.url) === canonical(i.url))?.role ?? 'reference') }, r, a, { process: i.reviewer, method: 'manual', country: i.country });
  let decision: Decision | null = null;
  if (s) { decision = decide(s, await latestChecks(db, s)); decision.needs_human_review = true; await insertDecision(db, runId, s, decision, i.reviewer); }
  await touchManual(db, runId);
  return { check_id: id, run_id: runId, outcome: a.outcome, access: r.access, content_retrieved: r.contentRetrieved, discarded, decision: decision?.outcome ?? null };
}

/** A reviewer marks a subject resolved or unresolved. The verification outcome is not changed by hand: it is copied from
 *  the latest decision, with the reviewer's note, as a new row. */
export async function resolveSubject(db: Db, i: { subject: { type: 'proposal' | 'record' | 'institution'; id: string }; reviewer: string; note: string; resolved: boolean; label?: string }) {
  if (!i.note?.trim()) throw Object.assign(new Error('a note is required'), { code: 'invalid' });
  const col = i.subject.type === 'proposal' ? 'proposal_id' : i.subject.type === 'record' ? 'record_id' : 'institution_id';
  const last = (await db.query<any>(`SELECT * FROM intel_record_verifications WHERE ${col} = $1 ORDER BY created_at DESC, id DESC LIMIT 1`, [i.subject.id])).rows[0];
  if (!last) throw Object.assign(new Error('this subject has no verification yet'), { code: 'not_found' });
  const runId = await manualRun(db, i.label ?? `Manual checks ${new Date().toISOString().slice(0, 7)}`, i.reviewer);
  const id = await insertDecision(db, runId, i.subject, { outcome: last.outcome, confidence_existence: last.confidence_existence, confidence_status: last.confidence_status, confidence_implementation: last.confidence_implementation,
    check_ids: (last.check_ids ?? []).map(Number), supported_fields: last.supported_fields ?? [], unresolved_fields: last.unresolved_fields ?? [], contradictions: last.contradictions ?? [], proposed_corrections: last.proposed_corrections ?? {},
    summary: `${i.resolved ? 'Marked resolved' : 'Marked unresolved'} by ${i.reviewer}: ${i.note.trim()}`, needs_human_review: !i.resolved }, i.reviewer);
  await touchManual(db, runId);
  return { id, run_id: runId, outcome: last.outcome as RecordOutcome, needs_human_review: !i.resolved };
}

// ------------------------------------------------------------------ rechecks waiting for the worker
/**
 * The worker's part (job "hub-verify"): rechecks started in the admin panel that are too large to run inside the web
 * request are left "queued"; this works the oldest one for a few minutes and leaves it "paused" (resumable) when the
 * time is up, so the next tick continues it. A run that was "running" when its process stopped (no progress for 30
 * minutes) is picked up again as well. Runs that belong to the monthly run are advanced by the monthly job, never here.
 */
export async function runWaitingVerification(db: Db, ai: Ai | null, opts: VerifyOpts & { minutes?: number } = {}) {
  const run = (await db.query<{ id: string; label: string }>(`SELECT id, label FROM intel_verification_runs
    WHERE kind IN ('recheck','baseline') AND requested_by NOT LIKE 'monthly %'
      AND ((status = 'queued' AND created_at < now() - interval '1 minute') OR status = 'paused'
        OR (status = 'running' AND coalesce((progress->>'updated_at')::timestamptz, started_at, created_at) < now() - interval '30 minutes'))
    ORDER BY created_at LIMIT 1`)).rows[0];
  if (!run) return { waiting: 0 };
  const until = Date.now() + (opts.minutes ?? 4) * 60_000;
  const { minutes: _m, ...rest } = opts;
  const r = await runVerification(db, ai, run.id, { ...rest, shouldStop: () => Date.now() > until });
  return { run: run.id, label: run.label, status: r.status };
}

// ------------------------------------------------------------------ command line
// npm run hub:verify -- [--country XX[,YY]] [--limit N] [--target record|institution] [--resume <run id>] [--queued] [--label "…"] [--kind baseline|recheck|monthly] [--no-browser] [--concurrency N]
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  const opt = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] ?? '' : null; };
  const { loadConfig } = await import('../config.js');
  const { openDb } = await import('../open-db.js');
  const { createAi } = await import('../ai/llm.js');
  const { openBrowser, verifierFetcher } = await import('./verify-fetch.js');
  const cfg = loadConfig();
  const db = await openDb(cfg.databaseUrl);
  const ai = cfg.ai.enabled ? createAi(cfg.ai, db) : null;
  const browser = args.includes('--no-browser') ? null : await openBrowser();
  if (!browser && !args.includes('--no-browser')) console.log('No browser available (Playwright not found): pages that need one will be recorded as blocked.');
  let stop = false;
  process.on('SIGINT', () => { stop = true; console.log('Stopping after the subjects in progress …'); });
  process.on('SIGTERM', () => { stop = true; });
  const opts: VerifyOpts = { fetcher: verifierFetcher(), browser: browser?.fetch ?? null, log: console.log, shouldStop: () => stop, concurrency: Number(opt('concurrency')) || undefined };
  try {
    const ids = opt('resume') ? [opt('resume')!] : args.includes('--queued') ? (await db.query<{ id: string }>(`SELECT id FROM intel_verification_runs WHERE status IN ('queued','paused') AND kind <> 'manual' ORDER BY created_at`)).rows.map((r) => r.id) : null;
    if (ids) for (const id of ids) console.log(JSON.stringify((await runVerification(db, ai, id, opts)).stats, null, 1));
    else {
      const countries = opt('country')?.split(',').map((c) => c.trim().toUpperCase()).filter(Boolean);
      const scope: Scope = { ...(countries?.length ? { countries } : { all: true }), ...(opt('target') ? { target: opt('target') as 'record' | 'institution' } : {}), ...(opt('limit') ? { limit: Number(opt('limit')) } : {}) };
      const kind = (opt('kind') ?? (countries?.length || opt('limit') ? 'recheck' : 'baseline')) as RunInput['kind'];
      const r = await startVerification(db, ai, { kind, label: opt('label') ?? `${kind === 'baseline' ? 'Baseline verification' : 'Recheck'} ${new Date().toISOString().slice(0, 10)}`, scope, by: 'command line' }, opts);
      console.log(JSON.stringify(r, null, 1));
    }
  } finally { await browser?.close(); await db.close(); }
}
