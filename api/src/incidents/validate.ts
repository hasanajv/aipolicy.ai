// Validation of one collected case against the data specification (research_notes/Incident map/SPEC.md).
// A row with an error is skipped and reported; a row with warnings only is kept and the warnings are reported.
// Nothing is guessed: an unknown code is an error (single-value fields) or dropped with a warning (lists).
import crypto from 'node:crypto';
import { SECTORS, SYSTEM_TYPES, AI_INVOLVED, DEPLOYER_TYPES, HARM_TYPES, PROTECTED_GROUNDS, LEGAL_STATUSES, EVIDENCE_GRADES, SOURCE_TYPES, RELATED_KINDS, CONFIDENCE, statusGroupOf, positionRequired, sanctionCounts, type EnumMap } from './constants.js';

export interface CaseSource { url: string; title: string | null; publisher: string | null; type: string | null; date: string | null; language: string | null; retrieved_at: string | null; http_status: number | null;
  supports: string | null; quote: string | null }
export interface CaseEvent { date: string | null; event: string; source: number | null }
export interface CaseRelated { kind: string; note: string | null; url: string | null }
export interface CaseRow {
  id: string; key: string; collector: string | null;
  title: string; case_name: string | null; summary: string; what_the_system_did: string; country: string; other_countries: string[]; place: string | null; lat: number | null; lon: number | null;
  date_start: string; date_key: string; sector: string; system_name: string | null; system_type: string; ai_involved: string; deployer: string; deployer_type: string; developer: string | null;
  harm_types: string[]; affected_groups: string[]; protected_grounds: string[]; people_affected: string | null; legal_status: string; status_as_of: string; outcome: string | null;
  sanction_amount: number | null; sanction_currency: string | null; subject_position: string | null; evidence_grade: string; timeline: CaseEvent[]; sources: CaseSource[]; related: CaseRelated[];
  collector_confidence: string | null; review_note: string | null;
  /** Set by the snapshot build from <research folder>/build/hold.json: the case must stay in review until an editor decides. */
  hold_reason?: string | null;
}
export interface Validation { case: CaseRow | null; errors: string[]; warnings: string[] }

/** The public id: IM- and the first six hexadecimal characters of the SHA-256 of the key. The same on every server. */
export const publicId = (key: string, length = 6) => `IM-${crypto.createHash('sha256').update(key).digest('hex').slice(0, length).toUpperCase()}`;
export const slugOf = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 90);
export const words = (s: string | null | undefined) => (s ?? '').trim().split(/\s+/).filter(Boolean).length;
export const ISO_DATE = /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/;
export const httpUrl = (v: unknown): string | null => {
  if (typeof v !== 'string') return null;
  // http(s) only, and never with a user name or password in it (http://user:pw@host/ would be published as written).
  try { const u = new URL(v.trim()); return (u.protocol === 'http:' || u.protocol === 'https:') && !u.username && !u.password ? u.toString() : null; } catch { return null; }
};

const str = (v: unknown): string | null => {
  if (v == null) return null;
  const s = (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ').trim();
  return s || null;
};
/** A date as the specification allows it: a year, a year and month, or a day. A full timestamp is cut to its day. */
const date = (v: unknown): string | null => {
  const s = str(v);
  if (!s) return null;
  const d = /^\d{4}-\d{2}-\d{2}[T ]/.test(s) ? s.slice(0, 10) : s;
  return ISO_DATE.test(d) ? d : null;
};
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
const strings = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.map(str).filter((x): x is string => !!x))] : typeof v === 'string' && v.trim() ? [v.trim()] : []);

export function validateCase(raw: unknown, collector: string | null = null): Validation {
  const errors: string[] = [], warnings: string[] = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { case: null, errors: ['not a JSON object'], warnings };
  const r = raw as Record<string, unknown>;
  const key = str(r.key);
  if (!key) errors.push('key is missing');
  else if (!/^[a-z0-9][a-z0-9-]{2,119}$/.test(key)) errors.push(`key "${key.slice(0, 60)}" is not a slug (lower-case letters, digits and hyphens)`);
  const need = (f: string) => { const v = str(r[f]); if (!v) errors.push(`${f} is missing`); return v ?? ''; };
  const code = (f: string, m: EnumMap) => { const v = need(f); if (v && !m[v]) errors.push(`${f}: unknown value "${v.slice(0, 60)}"`); return v; };
  const codes = (f: string, m: EnumMap) => strings(r[f]).filter((v) => { if (m[v]) return true; warnings.push(`${f}: unknown value "${v.slice(0, 60)}" dropped`); return false; });
  const needDate = (f: string) => { const v = need(f); if (v && !date(v)) errors.push(`${f}: "${v.slice(0, 30)}" is not a date (YYYY, YYYY-MM or YYYY-MM-DD)`); return date(v) ?? ''; };

  const title = need('title'), summary = need('summary'), what = need('what_the_system_did');
  if (title.length > 90) warnings.push(`title has ${title.length} characters (the specification allows 90)`);
  if (words(summary) > 125) warnings.push(`summary has ${words(summary)} words (the specification allows about 110)`);
  if (words(what) > 60) warnings.push(`what_the_system_did has ${words(what)} words (the specification allows 50)`);
  const country = (str(r.country) ?? '').toUpperCase();
  if (!/^[A-Z]{2}$/.test(country)) errors.push(`country: "${String(r.country ?? '').slice(0, 20)}" is not an ISO 3166-1 alpha-2 code`);
  const other = strings(r.other_countries).map((c) => c.toUpperCase()).filter((c) => { if (/^[A-Z]{2}$/.test(c)) return c !== country; warnings.push(`other_countries: "${c.slice(0, 20)}" dropped (not a two-letter code)`); return false; });
  let lat = num(r.lat), lon = num(r.lon);
  if ((lat == null) !== (lon == null) || (lat != null && (Math.abs(lat) > 90 || Math.abs(lon!) > 180))) { warnings.push('lat/lon incomplete or out of range: the case is counted on its country, without a point'); lat = lon = null; }
  if (lat != null && !str(r.place)) { warnings.push('lat/lon given without a place: the case is counted on its country, without a point'); lat = lon = null; }
  const date_start = needDate('date_start'), date_key = needDate('date_key'), status_as_of = needDate('status_as_of');
  const sector = code('sector', SECTORS), system_type = code('system_type', SYSTEM_TYPES), ai_involved = code('ai_involved', AI_INVOLVED), deployer_type = code('deployer_type', DEPLOYER_TYPES);
  const deployer = need('deployer');
  const legal_status = code('legal_status', LEGAL_STATUSES), evidence_grade = code('evidence_grade', EVIDENCE_GRADES);
  const harm_types = codes('harm_types', HARM_TYPES);
  if (!harm_types.length) errors.push('harm_types: at least one known type of harm is needed');
  const protected_grounds = codes('protected_grounds', PROTECTED_GROUNDS);
  const confidence = str(r.collector_confidence);
  if (confidence && !CONFIDENCE[confidence]) warnings.push(`collector_confidence: unknown value "${confidence.slice(0, 20)}"`);

  // Sources: at least one with a web address. The first is the strongest.
  const sources: CaseSource[] = [];
  const kept: (number | null)[] = [];   // index in the collector's list → index in ours (for the timeline)
  (Array.isArray(r.sources) ? r.sources : []).forEach((s: any, i: number) => {
    const url = httpUrl(s?.url);
    if (!url) { warnings.push(`sources[${i}]: no http(s) address, dropped`); kept.push(null); return; }
    const dup = sources.findIndex((x) => x.url === url);
    if (dup >= 0) { kept.push(dup); return; }
    let type = str(s.type);
    if (type && !SOURCE_TYPES[type]) { warnings.push(`sources[${i}]: unknown type "${type.slice(0, 30)}"`); type = null; }
    const retrieved = str(s.retrieved_at);
    kept.push(sources.length);
    sources.push({ url, title: str(s.title), publisher: str(s.publisher), type, date: date(s.date), language: str(s.language)?.toLowerCase().slice(0, 12) ?? null,
      retrieved_at: retrieved && !Number.isNaN(Date.parse(retrieved)) ? new Date(retrieved).toISOString() : null, http_status: Number.isInteger(num(s.http_status)) ? num(s.http_status) : null,
      supports: str(s.supports), quote: str(s.quote) });
    if (words(str(s.quote)) > 30) warnings.push(`sources[${i}]: the quote has ${words(str(s.quote))} words (the specification allows 25)`);
  });
  if (!sources.length) errors.push('sources: at least one source with a web address is needed');
  const timeline: CaseEvent[] = [];
  (Array.isArray(r.timeline) ? r.timeline : []).forEach((t: any, i: number) => {
    const event = str(t?.event);
    if (!event) { warnings.push(`timeline[${i}]: no event text, dropped`); return; }
    const src = Number.isInteger(t.source) ? kept[t.source as number] ?? null : null;
    if (t.source != null && src == null) warnings.push(`timeline[${i}]: its source index does not point to a source`);
    if (t.date != null && !date(t.date)) warnings.push(`timeline[${i}]: "${String(t.date).slice(0, 30)}" is not a date`);
    timeline.push({ date: date(t.date), event, source: src });
  });
  const related: CaseRelated[] = (Array.isArray(r.related) ? r.related : []).map((x: any) => ({ kind: RELATED_KINDS[str(x?.kind) ?? ''] ? str(x.kind)! : 'other', note: str(x?.note), url: httpUrl(x?.url) })).filter((x) => x.note || x.url);
  const subject_position = str(r.subject_position);
  if (legal_status && positionRequired(statusGroupOf(legal_status)) && !subject_position) warnings.push('subject_position is empty although the matter is not established (specification rule 5)');
  if (evidence_grade === 'C' && legal_status && legal_status !== 'reported_only') warnings.push(`evidence grade C with legal status ${legal_status}: the status is shown as the press or NGO sources report it`);
  const amount = num(r.sanction_amount);
  if (amount != null && legal_status && !sanctionCounts(statusGroupOf(legal_status))) warnings.push(`sanction_amount with legal status ${legal_status}: the amount is not listed as a sanction; state the annulled or rejected amount in outcome`);
  if (amount != null && !str(r.sanction_currency)) warnings.push('sanction_amount without sanction_currency');

  if (errors.length) return { case: null, errors, warnings };
  return { errors, warnings, case: {
    id: publicId(key!), key: key!, collector, title, case_name: str(r.case_name), summary, what_the_system_did: what, country, other_countries: other, place: str(r.place), lat, lon, date_start, date_key, sector,
    system_name: str(r.system_name), system_type, ai_involved, deployer, deployer_type, developer: str(r.developer), harm_types, affected_groups: strings(r.affected_groups), protected_grounds,
    people_affected: str(r.people_affected), legal_status, status_as_of, outcome: str(r.outcome), sanction_amount: amount, sanction_currency: str(r.sanction_currency)?.toUpperCase().slice(0, 8) ?? null, subject_position,
    evidence_grade, timeline, sources, related, collector_confidence: confidence && CONFIDENCE[confidence] ? confidence : null, review_note: str(r.review_note),
  } };
}
