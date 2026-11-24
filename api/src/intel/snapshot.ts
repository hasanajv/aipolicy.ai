// Import of a research snapshot ("Global AI Policy Country Database") into the verification queue.
//
// The snapshot is sourced but NOT verified against primary texts, so it enters the Hub only as proposals:
//   - every instrument row becomes ONE pending proposal for a new record; every named lead body, supervisory authority
//     and safety institute becomes a pending proposal for a new institution;
//   - nothing is written to intel_records or intel_institutions, the automatic-approval rules are never consulted,
//     and every proposal carries review reasons, so a person has to open the source and approve it;
//   - the snapshot's own vocabulary is translated to the Hub's (taxonomy.ts). Where a value has no clean equivalent
//     the most cautious Hub value is used (or the field is left empty) and the choice is written into the review reasons;
//   - no quotations are invented: the evidence is the snapshot's source links, without quotes, unless the row carries
//     its own evidence list (below), whose passages were quoted from the opened source pages by the source repairs;
//   - running it again creates nothing new (a stable key per row in extras.snapshot.key; also skipped when a record or
//     an open proposal with the same country and title exists).
//
// Optional per-row extensions (all backward compatible: a row without them is imported exactly as before):
//   - `key`: the row's stable snapshot key. Set where a correction changed the English title, so that the row keeps the
//     key it was first imported, verified and audited under (the hold list and the stored source checks use that key).
//   - `evidence`: EVERY source of the row, as [{ url, field?, claim?, quote?, source_title?, publisher?, published_on?,
//     grade? }]. When present it replaces the one or two links derived from official_url / secondary_url / url. A quote
//     is only ever a passage copied from the source page (the source repairs of 24 November 2026).
//   - `hub`: values in the Hub's own vocabulary that the snapshot's coarser columns cannot express (status such as
//     "announced" or "under review", the date of publication, an official link that is not the official text, ...):
//     { status?, announced_on?, introduced_on?, adopted_on?, published_on?, in_force_on?, official_url?, original_language? }.
//     A value of null clears the field. Each value is checked (a status of the record's kind, and never an adopted or
//     in-force status for a bill; a date; a link); one that fails is left out and written into the review reasons.
//   - international rows: `title_original`, as in the regional files.
//   - jurisdiction rows: `institution_details`: { "<institution name as named in the row>": { website?, original_name?,
//     type?, evidence? } } — the same, for the institutions the row names.
// None of this publishes anything or relaxes a hold: publication stays with hub:publish-snapshot and its hold rules.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import { INSTITUTION_TYPES, LEGAL_STATUSES, SECTORS, THEMES, slugOf, statusesFor, type Kind } from './taxonomy.js';
import { sameInstitution, titleSimilarity } from './process.js';
import { DATE_SHAPE } from '../modules/quality/validate.js';

export const SNAPSHOT_ID = '2026-11';
export const SNAPSHOT_REASON = `From the ${SNAPSHOT_ID} research snapshot, not verified against the primary text`;
const ACTOR = `research snapshot ${SNAPSHOT_ID}`;
const DATE = DATE_SHAPE;   // the shared date shape (modules/quality, M1.14)

// ---------------------------------------------------------------- vocabulary (snapshot value → Hub value)
// instrument_type → kind and subtype. `note` is set where the Hub has no exact equivalent.
type KindMap = { kind: 'legal' | 'policy' | 'agreement'; subtype: string; note?: string };
const TYPES: Record<string, KindMap> = {
  law: { kind: 'legal', subtype: 'law' },
  regulation_or_decree: { kind: 'legal', subtype: 'regulation', note: 'snapshot type "regulation or decree" recorded as a regulation; check whether it is a decree or a ministerial regulation' },
  bill: { kind: 'legal', subtype: 'bill' },
  executive_order: { kind: 'legal', subtype: 'executive_order' },
  standard: { kind: 'legal', subtype: 'standard' },
  treaty: { kind: 'agreement', subtype: 'treaty' },
  other: { kind: 'policy', subtype: 'policy_statement', note: 'snapshot type "other" has no equivalent; recorded as a policy statement, choose the right type' },
};
function typeOf(r: any): KindMap {
  if (r.instrument_type === 'strategy_or_plan') {
    if (r.level === 'national' && /strateg/i.test(r.title_en)) return { kind: 'policy', subtype: 'national_ai_strategy' };
    if (/\b(action plan|plan|roadmap)\b/i.test(r.title_en)) return { kind: 'policy', subtype: 'action_plan' };
    return { kind: 'policy', subtype: 'policy_statement', note: 'snapshot type "strategy or plan", but the title names neither a national strategy nor a plan; recorded as a policy statement, choose the right type' };
  }
  if (r.instrument_type === 'guideline_or_framework') {
    return r.bindingness === 'binding' ? { kind: 'legal', subtype: 'guidance', note: 'binding guideline or framework recorded as regulatory guidance; check its legal nature' } : { kind: 'policy', subtype: 'guideline' };
  }
  return TYPES[r.instrument_type] ?? TYPES.other!;
}
// international.json uses its own types; all become agreements.
const INTL_TYPES: Record<string, { subtype: string; note?: string }> = {
  treaty: { subtype: 'treaty' },
  declaration_or_statement: { subtype: 'declaration' },
  recommendation_or_principles: { subtype: 'recommendation' },
  standard: { subtype: 'standardisation' },
  network_or_partnership: { subtype: 'partnership' },
  process_or_forum: { subtype: 'partnership', note: 'snapshot type "process or forum" recorded as a partnership or initiative' },
  regional_framework: { subtype: 'recommendation', note: 'snapshot type "regional framework" recorded as a recommendation; choose the right type' },
};

// status → Hub status, per kind. null = no cautious equivalent: the status is left empty for the reviewer.
// A bill can only be at a pre-adoption stage or ended; it never maps to adopted, in force or applicable.
const STATUS: Record<string, Record<string, { status: string | null; note?: string }>> = {
  bill: {
    proposed: { status: 'drafted', note: 'snapshot status "proposed" recorded as drafted (the earliest stage with a text); check whether it has been introduced in the legislature' },
    repealed_or_withdrawn: { status: 'withdrawn' },
    lapsed: { status: null, note: 'snapshot status "lapsed" has no Hub equivalent for a bill; status left empty' },
    adopted: { status: null, note: 'the snapshot codes this bill as "adopted": contradictory, status left empty' },
    in_force: { status: null, note: 'the snapshot codes this bill as "in force": contradictory, status left empty' },
    partially_applicable: { status: null, note: 'the snapshot codes this bill as "partially applicable": contradictory, status left empty' },
  },
  legal: {
    proposed: { status: 'drafted', note: 'snapshot status "proposed" recorded as drafted (the earliest stage with a text)' },
    adopted: { status: 'adopted' },
    in_force: { status: 'in_force' },
    partially_applicable: { status: 'partially_applicable' },
    repealed_or_withdrawn: { status: 'repealed', note: 'snapshot status "repealed or withdrawn" recorded as repealed; check which' },
    lapsed: { status: null, note: 'snapshot status "lapsed" has no Hub equivalent for a legal instrument; status left empty' },
  },
  policy: {
    proposed: { status: 'in_preparation' },
    adopted: { status: 'adopted' },
    in_force: { status: 'adopted', note: 'snapshot status "in force" recorded as adopted or published (implementation is not established)' },
    partially_applicable: { status: 'adopted', note: 'snapshot status "partially applicable" recorded as adopted or published' },
    repealed_or_withdrawn: { status: 'withdrawn' },
    lapsed: { status: 'expired' },
  },
  agreement: {
    proposed: { status: 'negotiation' },
    adopted: { status: 'adopted' },
    in_force: { status: 'in_force' },
    partially_applicable: { status: 'adopted', note: 'snapshot status "partially applicable" recorded as adopted' },
    repealed_or_withdrawn: { status: null, note: 'snapshot status "repealed or withdrawn" has no Hub equivalent for an agreement; status left empty' },
    lapsed: { status: null, note: 'snapshot status "lapsed" has no Hub equivalent for an agreement; status left empty' },
  },
};

// scope → AI relation (only where the snapshot is clear), a scope note, and themes or sectors.
const SCOPES: Record<string, { ai: string | null; label: string; themes?: string[]; sectors?: string[] }> = {
  horizontal: { ai: 'ai_specific', label: 'Horizontal: applies across sectors' },
  genai_specific: { ai: 'ai_specific', label: 'Generative AI', themes: ['generative_ai'] },
  frontier_models: { ai: 'ai_specific', label: 'Frontier and general-purpose models', themes: ['ai_safety'] },
  sectoral: { ai: null, label: 'Sectoral' },
  public_sector: { ai: null, label: 'Public sector', themes: ['public_sector_ai'], sectors: ['public_administration'] },
  data_or_related: { ai: 'indirect', label: 'Data protection or related law (not AI-specific)' },
};

// topics → Hub themes and sectors. Topics without an equivalent stay as tags only.
const TOPIC_THEMES: Record<string, string> = {
  high_risk_systems: 'risk_based', transparency_disclosure: 'transparency', synthetic_content_labelling: 'transparency', general_purpose_frontier_models: 'generative_ai',
  safety_testing_evaluation: 'ai_safety', accountability_liability: 'accountability', human_oversight: 'human_oversight', data_governance_privacy: 'data_governance',
  public_sector_use: 'public_sector_ai', procurement: 'public_sector_ai', biometric_surveillance: 'biometrics', compute_infrastructure: 'innovation', talent_skills: 'innovation',
  r_and_d_funding: 'innovation', innovation_sandboxes: 'sandbox', standards_conformity: 'standards', institutional_setup: 'institutions',
};
const TOPIC_SECTORS: Record<string, string> = {
  employment_hr: 'employment', health: 'healthcare', finance: 'finance', education: 'education', elections_deepfakes: 'elections', national_security_defence: 'defence', environment_energy: 'energy_climate',
};
const known = (list: readonly (readonly string[])[], xs: string[]) => [...new Set(xs)].filter((x) => list.some(([c]) => c === x));

const cap = (c: string | undefined) => (c === 'high' || c === 'medium' ? 'medium' : 'low');   // never "high": nothing here was checked against the primary text
const clean = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const isUrl = (v: unknown) => /^https?:\/\/\S+$/.test(clean(v));
const key = (...parts: string[]) => [SNAPSHOT_ID, ...parts].join('/');
/** The row's own stable key (see the header), or the derived one. */
const keyOf = (r: any, derived: string) => (typeof r?.key === 'string' && r.key.startsWith(`${SNAPSHOT_ID}/`) ? r.key.trim() : derived);
const GRADES = ['A', 'B', 'C', 'D', 'E'];

/** A row's own evidence list (every source, with quoted passages), or null when the row has none. Pure. */
export function rowEvidence(list: unknown, defaultField: string): Record<string, unknown>[] | null {
  if (!Array.isArray(list)) return null;
  const out = list.filter((e: any) => e && isUrl(e.url)).map((e: any) => {
    const quote = clean(e.quote) || null;
    return {
      field: (clean(e.field) || defaultField).slice(0, 40), claim: clean(e.claim) || null, quote, quote_found: quote ? true : null, url: clean(e.url),
      source_title: clean(e.source_title) || null, publisher: clean(e.publisher) || null, published_on: DATE.test(clean(e.published_on)) ? clean(e.published_on) : null,
      grade: GRADES.includes(e.grade) ? e.grade : null,
    };
  });
  return out.length ? out : null;
}

const HUB_DATES = ['announced_on', 'introduced_on', 'adopted_on', 'published_on', 'in_force_on'];
/** Applies a row's `hub` values to the mapped fields (see the header); what fails its check goes into `notes`. */
function applyHub(fields: Record<string, unknown>, hub: any, kind: Kind, bill: boolean, notes: string[]) {
  if (!hub || typeof hub !== 'object') return;
  if ('status' in hub) {
    const v = hub.status;
    const ok = v === null || (typeof v === 'string' && Object.prototype.hasOwnProperty.call(statusesFor(kind), v) && !(bill && !['pre', 'ended'].includes(LEGAL_STATUSES[v]?.group ?? '')));
    if (ok) fields.status = v; else notes.push(`row status "${String(v)}" is not a status a ${bill ? 'bill' : kind} record can have; the mapped status was kept`);
  }
  for (const d of HUB_DATES) {
    if (!(d in hub)) continue;
    const v = hub[d];
    if (v === null) delete fields[d];
    else if (typeof v === 'string' && DATE.test(v.trim())) fields[d] = v.trim();
    else notes.push(`row ${d} "${String(v)}" is not a date; left out`);
  }
  if ('official_url' in hub) {
    if (hub.official_url === null) delete fields.official_url;
    else if (isUrl(hub.official_url)) fields.official_url = clean(hub.official_url);
    else notes.push('row official_url is not a link; left out');
  }
  if ('original_language' in hub) {
    if (hub.original_language === null) delete fields.original_language;
    else if (typeof hub.original_language === 'string' && /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(hub.original_language)) fields.original_language = hub.original_language;
  }
}

interface Proposal {
  key: string; target_type: 'record' | 'institution'; country: string | null; kind: string; title: string; fields: Record<string, unknown>;
  evidence: Record<string, unknown>[]; confidence: 'medium' | 'low'; reasons: string[]; snapshot: Record<string, unknown>;
}
type Mapped = { proposal: Proposal } | { unmapped: string };

function recordReasons(kind: string, confidence: string, notes: string[], official: boolean, quoted = false) {
  return [SNAPSHOT_REASON, ...(kind === 'legal' ? ['New legal instrument'] : []), `Confidence ${confidence}`,
    quoted ? 'Quoted passages from the source repair of 24 November 2026: check each against its page' : 'No verbatim quotes: the evidence is source links only',
    ...(official ? [] : ['No official source link: secondary source only']), ...notes.map((n) => `Mapping: ${n}`)];
}
const linkEvidence = (official: string, secondary: string) => [
  ...(isUrl(official) ? [{ field: 'record', quote: null, quote_found: null, url: official, source_title: `Official text or page, as listed in the ${SNAPSHOT_ID} research snapshot`, grade: 'A' }] : []),
  ...(isUrl(secondary) ? [{ field: 'record', quote: null, quote_found: null, url: secondary, source_title: `Secondary description, as listed in the ${SNAPSHOT_ID} research snapshot`, grade: 'E' }] : []),
];

/** One instrument row of a regional file → a proposal for a new record. Pure. */
export function mapInstrument(r: any, file: string, countries: Set<string>, confidenceOfCountry: Map<string, string>): Mapped {
  const title = clean(r.title_en);
  if (!title) return { unmapped: 'no English title' };
  if (!countries.has(r.jurisdiction)) return { unmapped: `unknown jurisdiction "${r.jurisdiction}"` };
  if (!isUrl(r.official_url) && !isUrl(r.secondary_url) && !rowEvidence(r.evidence, 'record')) return { unmapped: 'no source link' };
  const notes: string[] = [];
  const t = typeOf(r);
  if (t.note) notes.push(t.note);
  const st = (r.instrument_type === 'bill' ? STATUS.bill! : STATUS[t.kind]!)[r.status];
  if (!st) notes.push(`snapshot status "${r.status}" is not in the coding specification; status left empty`);
  else if (st.note) notes.push(st.note);
  const sc = SCOPES[r.scope];
  if (!sc) notes.push(`snapshot scope "${r.scope}" is not in the coding specification; AI relation left empty`);
  const subnational = r.level === 'subnational';
  const unit = clean(r.subnational_unit);
  // A supranational text coded under a member state (for example an African Union strategy under Ethiopia) is not that
  // country's instrument: it is proposed as an international record.
  const international = r.level === 'supranational' && (r.jurisdiction !== 'EU' || t.kind === 'agreement');
  if (international) notes.push(`supranational instrument (coded under ${r.jurisdiction} in the snapshot) proposed as an international record without a country`);
  let ai = sc?.ai ?? null;
  if (sc && !sc.ai) notes.push(`AI relation left empty: snapshot scope "${r.scope}" does not say whether the instrument is AI-specific`);
  if (subnational) { ai = null; notes.push(`subnational instrument (${unit || 'unit not named'}): recorded under the country with the AI relation left empty, so that it does not count as national law in the country indicators`); }
  const topics: string[] = Array.isArray(r.topics) ? r.topics.filter((x: unknown) => typeof x === 'string') : [];
  const fields: Record<string, unknown> = {
    kind: t.kind, subtype: t.subtype, title, status: st?.status ?? null,
    scope: [subnational ? `Subnational: ${unit || 'unit not named'}` : null, sc?.label].filter(Boolean).join('. ') || null,
    summary: clean(r.summary) || null,
    themes: known(THEMES, [...(sc?.themes ?? []), ...topics.map((x) => TOPIC_THEMES[x] ?? '')]),
    sectors: known(SECTORS, [...(sc?.sectors ?? []), ...topics.map((x) => TOPIC_SECTORS[x] ?? '')]),
    tags: [...new Set([...topics, ...(subnational ? ['subnational'] : [])])],
  };
  if (ai) fields.ai_relation = ai;
  if (r.bindingness === 'binding' || r.bindingness === 'non_binding') fields.binding = r.bindingness === 'binding';
  if (clean(r.title_original) && clean(r.title_original) !== title) fields.original_title = clean(r.title_original);
  if (isUrl(r.official_url)) fields.official_url = clean(r.official_url);
  // Dates. "date_proposed" is the introduction of a bill; for everything else it is recorded as the announcement.
  const dates: [string, string][] = [['date_proposed', r.instrument_type === 'bill' ? 'introduced_on' : 'announced_on'], ['date_adopted', 'adopted_on'], ['date_in_force', 'in_force_on']];
  for (const [from, to] of dates) {
    const v = clean(r[from]);
    if (!v) continue;
    if (!DATE.test(v)) { notes.push(`${from} "${v}" is not a date; left out`); continue; }
    if (r.instrument_type === 'bill' && to !== 'introduced_on') { notes.push(`${from} ${v} left out: a bill has no adoption or entry-into-force date`); continue; }
    fields[to] = v;
    if (from === 'date_proposed') notes.push(`snapshot "date proposed" ${v} recorded as ${to === 'introduced_on' ? 'the date of introduction' : 'the date of announcement'}; check what happened on that date`);
  }
  applyHub(fields, r.hub, t.kind, r.instrument_type === 'bill', notes);
  const confidence = cap(confidenceOfCountry.get(r.jurisdiction));
  const own = rowEvidence(r.evidence, 'record');
  return { proposal: {
    key: keyOf(r, key('instrument', r.jurisdiction, slugOf(unit), slugOf(title))), target_type: 'record', country: international ? null : r.jurisdiction, kind: t.kind, title, fields,
    evidence: own ?? linkEvidence(r.official_url, r.secondary_url), confidence, reasons: recordReasons(t.kind, confidence, notes, !!fields.official_url, !!own?.some((e) => e.quote)),
    snapshot: { file, instrument_type: r.instrument_type, status: r.status, scope: r.scope, level: r.level, subnational_unit: unit || null, jurisdiction: r.jurisdiction, issuing_body: clean(r.issuing_body) || null,
      application_milestones: clean(r.application_milestones) || null, notes: clean(r.notes) || null, secondary_url: clean(r.secondary_url) || null },
  } };
}

/** One instrument row of international.json → a proposal for a new international agreement record. Pure. */
export function mapInternational(r: any, file: string): Mapped {
  const title = clean(r.name);
  if (!title) return { unmapped: 'no name' };
  if (r.type === 'country_group') return { unmapped: 'a country group (membership list), not an instrument' };
  const t = INTL_TYPES[r.type];
  if (!t) return { unmapped: `type "${r.type}" has no Hub equivalent` };
  if (r.type === 'regional_framework' && r.binding === 'binding') return { unmapped: 'a binding regional framework belongs under its own jurisdiction (regional files), not among international agreements' };
  if (!isUrl(r.url) && !rowEvidence(r.evidence, 'record')) return { unmapped: 'no source link' };
  const notes: string[] = t.note ? [t.note] : [];
  const fields: Record<string, unknown> = { kind: 'agreement', subtype: t.subtype, title, summary: clean(r.summary) || null, themes: [], sectors: [], tags: [] };
  if (r.binding === 'binding' || r.binding === 'non_binding') fields.binding = r.binding === 'binding';
  if (clean(r.title_original) && clean(r.title_original) !== title) fields.original_title = clean(r.title_original);   // optional column, as in the regional files
  const adopted = clean(r.date_adopted), inForce = clean(r.date_in_force);
  if (DATE.test(adopted)) fields.adopted_on = adopted;
  // The international file has no status column. "In force" only for a binding text with an entry-into-force date.
  if (DATE.test(inForce) && r.binding === 'binding') { fields.in_force_on = inForce; fields.status = 'in_force'; notes.push('status "in force" derived from the snapshot\'s entry-into-force date'); }
  else if (DATE.test(adopted)) { fields.status = 'adopted'; notes.push('status "adopted" derived from the snapshot\'s adoption date (the snapshot gives no status for international instruments)'); }
  else { fields.status = null; notes.push('no status or adoption date in the snapshot; status left empty'); }
  notes.push('AI relation left empty: the snapshot gives no scope for international instruments');
  applyHub(fields, r.hub, 'agreement', false, notes);
  // The linked page is the adopting body's own page for most rows but not all, so its grade is left open.
  const own = rowEvidence(r.evidence, 'record');
  const evidence = own ?? [{ field: 'record', quote: null, quote_found: null, url: clean(r.url), source_title: `Source page, as listed in the ${SNAPSHOT_ID} research snapshot`, publisher: clean(r.body) || null, grade: null }];
  return { proposal: { key: keyOf(r, key('international', String(r.id ?? slugOf(title)))), target_type: 'record', country: null, kind: 'agreement', title, fields, evidence, confidence: 'low',
    reasons: recordReasons('agreement', 'low', notes, true, !!own?.some((e) => e.quote)),
    snapshot: { file, instrument_type: r.type, issuing_body: clean(r.body) || null, notes: clean(r.status_note) || null, membership_source_url: clean(r.membership_source_url) || null } } };
}

// ---------------------------------------------------------------- institutions named in the jurisdiction rows
const ROLES: [string, string][] = [['lead_ai_body', 'lead AI policy body'], ['ai_supervisory_authority', 'AI supervisory authority'], ['ai_safety_institute', 'AI safety institute']];
const NO_NAME = /^(none|unknown|n\/a|not |no )|none designated|none identified/i;
const UNSURE = /not verified|not formally|to be specified|per draft|proposed as|planned/i;
/** The first body named in a free-text field, or why there is none. Pure. */
export function institutionName(value: unknown): { name: string } | { skip: true } | { unmapped: string } {
  const v = clean(value);
  if (!v || NO_NAME.test(v)) return { skip: true };
  if (UNSURE.test(v)) return { unmapped: 'the snapshot marks this body as planned, proposed or not verified' };
  const first = v.split(';')[0]!.trim();
  if (first.includes(' / ')) return { unmapped: 'several bodies named together; no single name' };
  const name = first.split(/ \(|, with |, under |, as |, designated|, launched|, NIST| - | with /)[0]!.trim();
  if (name.length < 3 || name.length > 110 || /^\d/.test(name) || /market surveillance|single point of contact|sectoral/i.test(name)) return { unmapped: 'a description, not the name of one body' };
  return { name };
}

function mapInstitutions(j: any, file: string): { role: string; mapped: Mapped | { skip: true } }[] {
  const evidence = (Array.isArray(j.sources) ? j.sources : []).filter((s: any) => isUrl(s?.url)).map((s: any) => ({ field: 'name', quote: null, quote_found: null, url: clean(s.url), source_title: clean(s.title) || null, publisher: clean(s.publisher) || null, published_on: DATE.test(clean(s.date)) ? clean(s.date) : null, grade: null }));
  return ROLES.map(([field, role]) => {
    const n = institutionName(j[field]);
    if (!('name' in n)) return { role, mapped: n };
    if (!evidence.length && !rowEvidence(j.institution_details?.[n.name]?.evidence, 'name')) return { role, mapped: { unmapped: 'no source link in the jurisdiction row' } };
    const ministry = /\b(ministry|ministerio|department)\b/i.test(n.name);
    const confidence = cap(j.confidence);
    // The row's details for this institution (see the header): its own sources, website, original name and type.
    const d = j.institution_details && typeof j.institution_details === 'object' ? j.institution_details[n.name] : undefined;
    const fields: Record<string, unknown> = { name: n.name, type: ministry ? 'ministry' : 'other' };
    if (d && typeof d.type === 'string' && Object.prototype.hasOwnProperty.call(INSTITUTION_TYPES, d.type)) fields.type = d.type;
    if (d && isUrl(d.website)) fields.website = clean(d.website);
    if (d && clean(d.original_name)) fields.original_name = clean(d.original_name);
    const own = rowEvidence(d?.evidence, 'name');
    const typed = fields.type !== 'other' || ministry;
    return { role, mapped: { proposal: {
      key: keyOf(d, key('institution', j.code, slugOf(n.name))), target_type: 'institution' as const, country: j.code, kind: 'institution', title: n.name, fields,
      evidence: own ?? evidence, confidence,
      reasons: [SNAPSHOT_REASON, 'New institution', `Confidence ${confidence}`, own?.some((e) => e.quote) ? 'Quoted passages from the source repair of 24 November 2026: check each against its page' : 'No verbatim quotes: the evidence is source links only', `Named in the snapshot as ${role}: "${clean(j[field])}"; check the exact official name`,
        ...(typed ? [] : ['Mapping: the snapshot does not code the type of body; recorded as "other", choose the right type'])],
      snapshot: { file, role, source_text: clean(j[field]), jurisdiction: j.code, notes: clean(j.notes) || null },
    } } };
  });
}

// ---------------------------------------------------------------- the import
export interface SnapshotResult {
  created: { records: number; institutions: number; byRegion: Record<string, { records: number; institutions: number }> };
  duplicates: number;
  unmapped: { file: string; row: string; reason: string }[];
  notImported: { memberships: number };
}

export async function importSnapshot(db: Db, dir: string, opts: { log?: (line: string) => void } = {}): Promise<SnapshotResult> {
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
  if (!files.length) throw new Error(`no .json files in ${dir}`);
  const data = files.map((f) => ({ file: f, region: f.replace(/\.json$/, ''), json: JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) }));
  const countries = new Set((await db.query<{ code: string }>('SELECT code FROM countries')).rows.map((r) => r.code));
  const confidenceOfCountry = new Map<string, string>(data.flatMap((d) => (d.json.jurisdictions ?? []).map((j: any) => [j.code, j.confidence] as [string, string])));

  // What is already there: earlier imports (by key, whatever was decided about them), records, and open proposals.
  const keys = new Set((await db.query<{ k: string }>(`SELECT extras->'snapshot'->>'key' AS k FROM intel_proposals WHERE extras->'snapshot'->>'key' IS NOT NULL`)).rows.map((r) => r.k));
  const titleKey = (country: string | null, title: string) => `${country ?? 'INT'}|${slugOf(title)}`;
  const titles = new Set((await db.query<{ country: string | null; title: string }>(`SELECT country, title FROM intel_records WHERE deleted_at IS NULL AND state <> 'rejected'
    UNION ALL SELECT country, title FROM intel_proposals WHERE target_type = 'record' AND action = 'create' AND status IN ('pending','needs_research')`)).rows.map((r) => titleKey(r.country, r.title)));
  const institutions = new Map<string, string[]>();
  for (const r of (await db.query<{ country: string | null; n: string }>(`SELECT country, name AS n FROM intel_institutions WHERE deleted_at IS NULL
    UNION ALL SELECT country, original_name FROM intel_institutions WHERE deleted_at IS NULL AND original_name IS NOT NULL
    UNION ALL SELECT country, title FROM intel_proposals WHERE target_type = 'institution' AND status IN ('pending','needs_research')`)).rows) institutions.set(r.country ?? 'INT', [...(institutions.get(r.country ?? 'INT') ?? []), r.n]);

  const out: SnapshotResult = { created: { records: 0, institutions: 0, byRegion: {} }, duplicates: 0, unmapped: [], notImported: { memberships: 0 } };
  // Proposals are inserted directly as pending. The automatic-approval rules (records.ts passesAutoRules) are not
  // called here and could not pass anyway: every proposal has review reasons.
  const insert = async (p: Proposal, region: string) => {
    await db.query(`INSERT INTO intel_proposals (target_type, action, country, kind, title, fields, extras, evidence, checks, confidence, impact, review_reasons, status, auto)
      VALUES ($1,'create',$2,$3,$4,$5::jsonb,$6::jsonb,$7::jsonb,$8::jsonb,$9,$10,$11,'pending',false)`,
      [p.target_type, p.country, p.kind, p.title.slice(0, 500), JSON.stringify(p.fields), JSON.stringify({ snapshot: { id: SNAPSHOT_ID, key: p.key, ...p.snapshot } }), JSON.stringify(p.evidence),
        JSON.stringify({ origin: ACTOR, verified: false, dropped: [], unknownNumbers: [] }), p.confidence, p.kind === 'legal' ? 'high' : 'normal', p.reasons]);
    keys.add(p.key);
    const r = (out.created.byRegion[region] ??= { records: 0, institutions: 0 });
    if (p.target_type === 'record') { out.created.records++; r.records++; } else { out.created.institutions++; r.institutions++; }
  };
  const record = async (m: Mapped, d: { file: string; region: string }, row: string) => {
    if ('unmapped' in m) { out.unmapped.push({ file: d.file, row, reason: m.unmapped }); return; }
    const tk = titleKey(m.proposal.country, m.proposal.title);
    if (keys.has(m.proposal.key) || titles.has(tk)) { out.duplicates++; return; }
    await insert(m.proposal, d.region);
    titles.add(tk);
  };

  // Regional files first, so that an instrument listed both under its jurisdiction and in the international file
  // (the EU AI Act, the African Union strategy) is proposed once, under its jurisdiction.
  const regional = data.filter((d) => Array.isArray(d.json.jurisdictions));
  const regionalTitles: string[] = regional.flatMap((d) => (d.json.instruments ?? []).map((r: any) => clean(r.title_en)));
  for (const d of regional) {
    for (const r of d.json.instruments ?? []) await record(mapInstrument(r, d.file, countries, confidenceOfCountry), d, `${r.jurisdiction}: ${r.title_en}`);
    for (const j of d.json.jurisdictions) {
      if (!countries.has(j.code)) { out.unmapped.push({ file: d.file, row: `${j.code}: jurisdiction row`, reason: `unknown jurisdiction "${j.code}"` }); continue; }
      for (const { role, mapped } of mapInstitutions(j, d.file)) {
        if ('skip' in mapped) continue;
        if ('unmapped' in mapped) { out.unmapped.push({ file: d.file, row: `${j.code}: ${role}`, reason: mapped.unmapped }); continue; }
        const p = mapped.proposal, names = institutions.get(j.code) ?? [];
        if (keys.has(p.key) || names.some((n) => sameInstitution(n, p.title))) { out.duplicates++; continue; }
        await insert(p, d.region);
        institutions.set(j.code, [...names, p.title]);
      }
    }
  }
  for (const d of data.filter((x) => !regional.includes(x))) {
    out.notImported.memberships += (d.json.memberships ?? []).length;   // commitments have no proposal type: entered by editors once the agreement is verified
    for (const r of d.json.instruments ?? []) {
      const m = mapInternational(r, d.file);
      if ('proposal' in m && !keys.has(m.proposal.key) && regionalTitles.some((t) => titleSimilarity(t, m.proposal.title) >= 0.72)) { out.duplicates++; continue; }
      await record(m, d, String(r.id ?? r.name));
    }
  }
  opts.log?.(report(out));
  return out;
}

export function report(r: SnapshotResult): string {
  const why = new Map<string, number>();
  for (const u of r.unmapped) why.set(u.reason, (why.get(u.reason) ?? 0) + 1);
  return [
    `Research snapshot ${SNAPSHOT_ID}: ${r.created.records + r.created.institutions} proposal(s) created, all pending verification. Nothing was published.`,
    `  records: ${r.created.records}   institutions: ${r.created.institutions}`,
    ...Object.entries(r.created.byRegion).map(([region, n]) => `  ${region}: ${n.records} record(s), ${n.institutions} institution(s)`),
    `Skipped as duplicates (already imported, or the same country and title exists): ${r.duplicates}`,
    `Rows that could not be mapped: ${r.unmapped.length}`,
    ...[...why].map(([reason, n]) => `  ${n} × ${reason}`),
    ...r.unmapped.map((u) => `    ${u.file} · ${u.row}: ${u.reason}`),
    `Not imported: ${r.notImported.memberships} membership row(s) (commitments are entered by editors once the agreement itself is verified)`,
  ].join('\n');
}

// CLI: npm run hub:import-snapshot [-- <folder>]
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { loadConfig } = await import('../config.js');
  const { openDb } = await import('../open-db.js');
  const dir = path.resolve(process.argv[2] ?? fileURLToPath(new URL(`../../data/snapshot-${SNAPSHOT_ID}`, import.meta.url)));
  const db = await openDb(loadConfig().databaseUrl);
  await importSnapshot(db, dir, { log: console.log });
  await db.close();
}
