// Where to turn (database 9, group "The consequences"; Monday prompt of 7 Dec 2026, Phase 2 A; docs/WHERE-TO-TURN.md;
// migration 377). Configuration only, on the shared observatory scaffold (modules/observatory): vocabularies, fields, the
// database's own checklist items and the review risk.
//
// ONE RECORD = ONE ROUTE: one country (or sub-national unit), one kind of decision, one authority. Every value is the
// source's: a field the sources do not address reads "not stated" (rule 7). Each field's supporting quote is a claim
// (claim:<field>) on the record. Records are published under decision P after the independent check passed and carry the
// label "not yet reviewed by a person" (verification dimension human_review = bulk_published_no_individual_review) until
// the owner accepts them (admin/where-to-turn.ts). Uncertain or failed routes are held (pub_holds). No AI.
import { defineObservatory } from '../../observatory/registry.js';
import type { CheckItem, FieldDef, FullRecord, VocabMap } from '../../observatory/types.js';

export const NOT_STATED = 'not stated';
export const AUTHORITY_TYPE: VocabMap = {
  data_protection: { label: 'Data protection authority', definition: 'The authority that supervises the use of personal data, including decisions made by automated means.' },
  consumer: { label: 'Consumer authority', definition: 'An authority that protects consumers, for example against unfair or deceptive practices.' },
  equality: { label: 'Equality body', definition: 'A body that deals with discrimination.' },
  sector_regulator: { label: 'Sector regulator', definition: 'A regulator of one sector (for example finance, employment or telecommunications), or the authority that supervises AI systems under an AI law.' },
  ombudsman: { label: 'Ombudsman', definition: 'An ombudsman who handles complaints about public bodies or a sector.' },
  court: { label: 'Court', definition: 'A court or tribunal.' },
};
export const DECISION_AREAS: VocabMap = {
  employment: { label: 'Employment' }, credit: { label: 'Credit' }, public_benefits: { label: 'Public benefits' }, education: { label: 'Education' },
  policing: { label: 'Policing' }, health: { label: 'Health' }, any: { label: 'Any decision', definition: 'The route is not limited to one sector.' },
};
export const SOURCE_TYPES: VocabMap = {
  authority_page: { label: 'Page of the authority' }, legal_text: { label: 'Official text of the law' }, official_guidance: { label: 'Official guidance' },
  official_register: { label: 'Official register or list' }, other: { label: 'Other' },
};
export const OFFICIAL_SOURCE_TYPES = ['authority_page', 'legal_text', 'official_guidance', 'official_register'];

/** The fields that carry the source's words and should each have a supporting quote (docs/WHERE-TO-TURN.md §2). */
export const QUOTED_FIELDS = ['what_it_covers', 'legal_basis_right', 'channel', 'complaint_page_url', 'languages_accepted', 'cost', 'deadline_to_complain', 'lawyer_needed', 'possible_outcomes'] as const;

const FIELDS: FieldDef[] = [
  { name: 'title', label: 'Title', kind: 'text', table: 'common', required: true, max: 300, help: 'The authority and the country, e.g. "Data protection authority (AT): complaint".' },
  { name: 'summary', label: 'Summary', kind: 'longtext', table: 'common', max: 3000, help: 'Not shown publicly; the route speaks through its fields.' },
  { name: 'country', label: 'Country', kind: 'country', table: 'common', required: true, filter: true, help: 'ISO code; "EU" for the European Union level.' },
  { name: 'subnational_unit', label: 'Sub-national unit', kind: 'text', table: 'specific', max: 200, help: 'Where the route is sub-national (a state or region), as the source names it.' },
  { name: 'authority_name', label: 'Authority', kind: 'text', table: 'specific', required: true, max: 300, visibility: 'identity' },
  { name: 'authority_name_original', label: 'Name in the official language', kind: 'text', table: 'specific', max: 300 },
  { name: 'authority_website', label: 'Official website', kind: 'url', table: 'specific', required: true, visibility: 'identity' },
  { name: 'authority_type', label: 'Type of authority', kind: 'enum', table: 'specific', vocab: AUTHORITY_TYPE, required: true, filter: true, facet: true },
  { name: 'what_it_covers', label: 'What it covers', kind: 'longtext', table: 'specific', required: true, max: 3000, help: 'Which decisions or sectors, in the source\'s terms.' },
  { name: 'decision_areas', label: 'Decisions covered', kind: 'list', table: 'specific', help: 'Coded from "What it covers" by a fixed rule: employment, credit, public_benefits, education, policing, health, any.' },
  { name: 'legal_basis_right', label: 'The right relied on', kind: 'longtext', table: 'specific', required: true, max: 2000 },
  { name: 'legal_basis_law', label: 'Law', kind: 'text', table: 'specific', required: true, max: 500 },
  { name: 'legal_basis_article', label: 'Article', kind: 'text', table: 'specific', max: 300 },
  { name: 'legal_basis_quote', label: 'The law\'s words', kind: 'longtext', table: 'specific', required: true, max: 4000 },
  { name: 'channel', label: 'How to complain', kind: 'longtext', table: 'specific', required: true, max: 2000, help: 'Online form, e-mail, post — as the authority states it.' },
  { name: 'complaint_page_url', label: 'Official complaint page', kind: 'url', table: 'specific' },
  { name: 'languages_accepted', label: 'Languages accepted', kind: 'longtext', table: 'specific', required: true, max: 2000 },
  { name: 'cost', label: 'Cost', kind: 'longtext', table: 'specific', required: true, max: 2000 },
  { name: 'deadline_to_complain', label: 'Deadline to complain', kind: 'longtext', table: 'specific', required: true, max: 2000 },
  { name: 'lawyer_needed', label: 'Lawyer needed', kind: 'longtext', table: 'specific', required: true, max: 2000 },
  { name: 'possible_outcomes', label: 'What can come of it', kind: 'longtext', table: 'specific', required: true, max: 4000, help: 'The possible outcomes as the authority states them.' },
  { name: 'date_retrieved', label: 'Date retrieved', kind: 'date', table: 'specific', required: true, visibility: 'identity' },
  { name: 'check_status', label: 'Independent check', kind: 'enum', table: 'specific', public: false, vocab: { passed: { label: 'Passed' }, uncertain: { label: 'Uncertain' }, failed: { label: 'Failed' } } },
  { name: 'check_notes', label: 'Notes of the check', kind: 'longtext', table: 'specific', public: false, max: 4000 },
  { name: 'held_reason', label: 'Why it is held', kind: 'longtext', table: 'specific', public: false, max: 2000 },
  { name: 'research_notes', label: 'Research notes', kind: 'longtext', table: 'specific', public: false, max: 4000 },
  { name: 'research_id', label: 'Research line', kind: 'text', table: 'specific', public: false, max: 120 },
];

const filled = (v: unknown) => typeof v === 'string' ? v.trim() !== '' && v.trim().toLowerCase() !== NOT_STATED : Array.isArray(v) ? v.length > 0 : v != null;
/** Fields with a value but no supporting quote (claim:<field>, or a source quote that supports it). */
export function unquotedFields(r: FullRecord): string[] {
  const quoted = new Set((r.claims ?? []).filter((c: any) => c.quote).map((c: any) => c.field));
  return QUOTED_FIELDS.filter((f) => filled(r[f]) && !quoted.has(f) && !(f === 'complaint_page_url'));
}
const notStatedCount = (r: Record<string, any>) => QUOTED_FIELDS.filter((f) => !filled(r[f])).length;

/** Review risk (the owner's queue is sorted by it): high = held or the check was not passed; medium = a field without its
 *  quote, or four or more fields "not stated"; low otherwise. */
export function reviewRisk(r: Record<string, any>, unquoted: number): { level: 'high' | 'medium' | 'low'; rank: number; reasons: string[] } {
  const reasons: string[] = [];
  if (r.held_reason) reasons.push(`held: ${String(r.held_reason).slice(0, 200)}`);
  if (r.check_status && r.check_status !== 'passed') reasons.push(`independent check: ${r.check_status}`);
  if (!r.check_status) reasons.push('independent check not recorded');
  const high = reasons.length > 0;
  if (unquoted) reasons.push(`${unquoted} field(s) without a supporting quote`);
  const ns = notStatedCount(r);
  if (ns >= 4) reasons.push(`${ns} fields "not stated"`);
  const level = high ? 'high' : reasons.length ? 'medium' : 'low';
  return { level, rank: level === 'high' ? 0 : level === 'medium' ? 1 : 2, reasons };
}

function checklist(r: FullRecord): CheckItem[] {
  const items: CheckItem[] = [];
  const way = filled(r.complaint_page_url) || filled(r.channel);
  items.push({ id: 'way_to_complain', ok: way, blocking: true, text: way ? 'The route says how to complain' : 'Neither the complaint page nor the channel is recorded' });
  const lawQuoted = filled(r.legal_basis_quote) && filled(r.legal_basis_law);
  items.push({ id: 'legal_basis', ok: lawQuoted, blocking: true, text: lawQuoted ? 'The legal basis is quoted' : 'The legal basis needs the law and its quoted words' });
  const unq = unquotedFields(r);
  items.push({ id: 'quotes', ok: !unq.length, warn: true, text: unq.length ? `Fields without a supporting quote: ${unq.join(', ')}` : 'Every field has its supporting quote',
    hint: 'Add the source\'s words for each field (claims), or write "not stated".' });
  if (r.check_status && r.check_status !== 'passed') items.push({ id: 'check', ok: false, warn: true, text: `The independent check was not passed (${r.check_status}): the route is held for the owner` });
  if (r.held_reason) items.push({ id: 'held', ok: false, warn: true, text: `Held for the owner: ${String(r.held_reason).slice(0, 300)}` });
  return items;
}

/** Fixed coding rule for decision_areas (docs/WHERE-TO-TURN.md §3): from the words of "What it covers", never guessed. */
export function codeDecisionAreas(text: string | null | undefined): string[] {
  const t = String(text ?? '').toLowerCase();
  if (!t.trim() || t.trim() === NOT_STATED) return [];
  if (/^any\b/.test(t.trim())) return ['any'];
  const out: string[] = [];
  const rules: [string, RegExp][] = [['employment', /\b(employment|employer|employee|workplace|worker|job|hiring|recruit)/], ['credit', /\b(credit|loan|lending|bank)/],
    ['public_benefits', /\b(public benefit|social benefit|welfare|social security|benefits)\b/], ['education', /\b(education|school|universit|student|exam)/],
    ['policing', /\b(police|policing|law enforcement|criminal)/], ['health', /\b(health|medical|patient|hospital)/]];
  for (const [k, re] of rules) if (re.test(t)) out.push(k);
  return out;
}

function normalise(r: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  if (r.what_it_covers !== undefined && (!Array.isArray(r.decision_areas) || !r.decision_areas.length)) out.decision_areas = codeDecisionAreas(r.what_it_covers);
  if (r.date_retrieved) out.date_key = r.date_retrieved;
  return out;
}

export const WHERE_TO_TURN = defineObservatory({
  dataset: 'where-to-turn', recordType: 'wtt_routes', prefix: 'WT', label: 'Route', plural: 'Where to turn', apiPath: '/v1/where-to-turn', slug: 'where-to-turn', area: 'observatories',
  fields: FIELDS, sourceTypes: SOURCE_TYPES, officialSourceTypes: OFFICIAL_SOURCE_TYPES, statusField: 'authority_type', publicSummary: false,
  checklist, normalise,
  searchText: (r) => [r.authority_name, r.authority_name_original, r.subnational_unit, r.what_it_covers, r.legal_basis_law, r.legal_basis_article, r.legal_basis_right].filter(Boolean).join(' '),
  card: (r) => ({ authority: r.authority_name ?? null, authority_type: r.authority_type ?? null, authority_type_label: AUTHORITY_TYPE[r.authority_type]?.label ?? null,
    subnational_unit: r.subnational_unit ?? null, complaint_page_url: r.complaint_page_url ?? null }),
  keywords: ['complaint', 'complain', 'automated decision', 'automated individual decision', 'profiling', 'artificial intelligence', 'algorithm', 'right to lodge a complaint', 'discrimination'],
  staleAfterDays: 183,
  sorts: { authority: 'lower(x.authority_name)', type: 'x.authority_type', retrieved: 'x.date_retrieved' },
  methodology: {
    wording: 'approved',   // decision P (owner, 2 Dec 2026): published for this job, listed in docs/WORDING-PACK-MONDAY.md for review
    rules: [
      { id: 'one_route', text: 'One record is one route: one country, one kind of decision, one authority.' },
      { id: 'sources', text: 'Every route links to the authority\'s own pages and to the official text of the law. Other trackers and news are never cited as the source.' },
      { id: 'quotes', text: 'Each field gives the source\'s words, with a supporting quote. A field the sources do not address reads "not stated"; we never fill it in.' },
      { id: 'review', text: 'A route is published after an independent check against its sources. Until a person has reviewed it, it is labelled as not yet reviewed by a person. A route the check could not confirm is held back.' },
      { id: 'not_advice', text: 'Where to turn is not legal advice. Check the authority\'s own page before you complain, because procedures change.' },
    ],
    limitations: ['Not every authority of every country is recorded.', 'A route is as stated on the date retrieved; procedures, forms and deadlines change.'],
  },
});
