// AI Accountability & Remedy Observatory (brief §4.9; M3.21; docs/ACCOUNTABILITY-REMEDY.md) — the sixth observatory on the
// shared scaffold (src/modules/observatory). This file is configuration: vocabularies, fields, the dataset's own checklist
// items and the values that follow by rule.
//
// THE RULES, in code, on every screen and in the database (migration 140):
//   * A mechanism that exists in law is not evidence that it is available or effective in practice. The legal basis
//     (formal right) and the practical availability (documented procedure, observed in use) are separate fields, each with
//     its own source; the practical source is never the legal text.
//   * Eligibility, procedure, time limits, costs, human review, appeal, remedies, languages and accessibility only as a
//     source states them (quoted, with the source) or "not stated" — never inferred.
//   * Evidence of use (case numbers, decisions, complaints) only with its source and the period it covers.
//   * Never legal advice: our own words never address the reader or say what a person is entitled to or should do
//     (blocking item + database trigger); every public page carries a standing note that points to the official body.
//   * Links to Law & Standards records (legal basis), Enforcement records and Incident Map cases are proposed (two
//     signals) and confirmed by a person.
// The public texts are approved (owner's instruction of 18 Nov 2026, evening) and the pages listed (migration 141). Exports carry
// texts quoted from institution pages and reports only as short quotations (EXPORT_QUOTE); since 23 Nov 2026 those texts are
// short quotations at entry as well unless their source is openly licensed (quoteLimit; migration 142).
import { defineObservatory } from '../../observatory/registry.js';
import type { CheckItem, FieldDef, FullRecord, VocabMap } from '../../observatory/types.js';
import { INITIAL_COLLECTION_BASIS } from '../review-basis.js';

export const TYPE: VocabMap = {
  right_to_explanation: { label: 'Right to an explanation', definition: 'A right to obtain an explanation of a decision, or of the role of an automated system in it, as the source states it.' },
  human_review: { label: 'Human review or intervention', definition: 'A right to have a decision reviewed by a person, or to obtain human intervention, as the source states it.' },
  contest_or_object: { label: 'Right to contest or object', definition: 'A right to contest a decision, to express a point of view or to object to processing, as the source states it.' },
  information_notice: { label: 'Right to be informed', definition: 'An obligation to inform a person that a system is used or that a decision concerns them.' },
  access_to_information: { label: 'Access to information', definition: 'A right of access to information about the processing or the logic involved, or a freedom-of-information route.' },
  transparency_obligation: { label: 'Transparency obligation', definition: 'An obligation on providers, deployers or public bodies to disclose that, or how, a system is used.' },
  administrative_complaint: { label: 'Complaint to an authority', definition: 'A complaint route to a supervisory authority such as a data protection authority or a market surveillance authority.' },
  administrative_appeal: { label: 'Administrative appeal or internal review', definition: 'An appeal or review within the administration that took the decision.' },
  judicial_remedy: { label: 'Judicial remedy', definition: 'A route to a court or tribunal.' },
  ombuds_complaint: { label: 'Complaint to an ombuds', definition: 'A complaint route to an ombuds institution about the conduct of public bodies.' },
  equality_body_complaint: { label: 'Report or complaint to an equality body', definition: 'A route to an equality body or a human-rights institution about discrimination.' },
  compensation: { label: 'Compensation', definition: 'A right to compensation for damage, as the source states it.' },
  public_reporting: { label: 'Public reporting', definition: 'A route to report an infringement or a concern publicly or to an oversight body.' },
  opt_out: { label: 'Opt-out', definition: 'A right to opt out of an automated process or of profiling, as the source states it.' },
  other: { label: 'Other mechanism' },
  not_stated: { label: 'Kind not stated in the sources' },
};
export const BASIS: VocabMap = {
  stated_by_source: { label: 'Stated by the source' },
  keyword_rule: { label: 'Keyword rule (not confirmed by a person)', definition: 'Assigned by a written keyword rule on the source text; a person has not confirmed it.' },
  page_title: { label: 'Read from the official page title (not confirmed by a person)', definition: 'Assigned from the title of the official page; a person has not confirmed it.' },
  person: { label: 'Classified by a person' },
};
export const INSTITUTION_STATUS: VocabMap = {
  named: { label: 'Named by a source', definition: 'A source cited on the record names the institution that handles the mechanism.' },
  kind_only: { label: 'Kind of body only', definition: 'The source designates a kind of body (for example "the supervisory authority") without naming one.' },
  not_stated: { label: 'Institution not stated' },
};
export const INSTITUTION_KIND: VocabMap = {
  data_protection_authority: { label: 'Data protection authority' }, ombuds: { label: 'Ombuds institution' }, equality_body: { label: 'Equality body' },
  human_rights_institution: { label: 'National human-rights institution' }, ai_or_market_surveillance_authority: { label: 'AI or market surveillance authority' },
  sector_regulator: { label: 'Sector regulator' }, court_or_tribunal: { label: 'Court or tribunal' },
  deploying_organisation: { label: 'The organisation that uses the system', definition: 'For example the deployer that has to give an explanation or a human review.' },
  other_public_body: { label: 'Other public body' }, not_named: { label: 'Not named' },
};
export const LEGAL_BASIS: VocabMap = {
  quoted: { label: 'Quoted from the official text', definition: 'The instrument, the provision and its text as published, with the official text as its source.' },
  named: { label: 'Named by a source, not yet quoted', definition: 'A source names the law or instrument; the provision has not been quoted from the official text.' },
  none_stated: { label: 'No legal basis stated', definition: 'The source describes the mechanism without naming a legal basis.' },
  not_checked: { label: 'Not yet checked', definition: 'Nobody has yet checked the legal basis.' },
};
export const FORMAL_STATUS: VocabMap = {
  in_force: { label: 'In force (as stated)' }, adopted_not_yet_applicable: { label: 'Adopted, not yet applicable (as stated)' }, proposed: { label: 'Proposed (as stated)' },
  repealed: { label: 'Repealed (as stated)' }, not_stated: { label: 'Status not stated' },
};
export const PRACTICAL: VocabMap = {
  documented_procedure: { label: 'Procedure documented by the institution', definition: 'An official page or guidance describes how the mechanism is used. This shows that a procedure is documented, not that it works well.' },
  observed_in_use: { label: 'Use documented by a source', definition: 'A source with its period (an annual report, decisions) shows that the mechanism has been used.' },
  reported_unavailable: { label: 'Reported as not available in practice', definition: 'A source reports that the mechanism is not available or not used in practice.' },
  not_assessed: { label: 'Practical availability not assessed', definition: 'Nobody has yet checked whether, or how, the mechanism is available in practice. A right in law is not evidence that it is.' },
};
export const SECTOR_SCOPE: VocabMap = { all_sectors: { label: 'All sectors (as stated)' }, specific_sectors: { label: 'Specific sectors (as stated)' }, not_stated: { label: 'Sectors not stated' } };
export const SECTOR: VocabMap = {
  health: { label: 'Health' }, welfare: { label: 'Welfare and social services' }, employment: { label: 'Employment' }, education: { label: 'Education' }, migration: { label: 'Migration and borders' },
  policing_justice: { label: 'Policing and justice' }, finance: { label: 'Finance and credit' }, tax: { label: 'Tax and customs' }, insurance: { label: 'Insurance' }, housing: { label: 'Housing' },
  public_administration: { label: 'Public administration' }, transport: { label: 'Transport' }, online_platforms: { label: 'Online platforms' }, other: { label: 'Other' },
};
export const CONTENT: VocabMap = {
  stated: { label: 'Stated by the source', definition: 'The source addresses this; its text is quoted as published, with its source.' },
  not_stated: { label: 'Not stated by the source', definition: 'The sources consulted do not address this. It is not inferred.' },
};
export const CONTENTS = [
  { key: 'eligibility', label: 'Who may use it (eligible persons)' }, { key: 'procedure', label: 'Procedure' }, { key: 'time_limits', label: 'Time limits' }, { key: 'costs', label: 'Costs' },
  { key: 'human_review', label: 'Human review' }, { key: 'appeal', label: 'Appeal rights' }, { key: 'remedies', label: 'Remedies and possible outcomes' },
  { key: 'languages', label: 'Languages' }, { key: 'accessibility', label: 'Accessibility' },
] as const;
export const REMEDY_TYPES: VocabMap = {
  explanation_given: { label: 'Explanation' }, decision_reviewed: { label: 'Review of the decision' }, decision_annulled: { label: 'Decision annulled or changed' }, order_to_comply: { label: 'Order to comply or stop' },
  fine_or_sanction: { label: 'Fine or sanction on the organisation' }, compensation_paid: { label: 'Compensation' }, recommendation: { label: 'Recommendation' }, finding_published: { label: 'Finding or opinion published' },
  mediation: { label: 'Mediation or settlement' }, other: { label: 'Other' },
};
/** Outcomes: what people got back (owner decision 6 of 8 Dec 2026; migration 391). One main code, further codes in a list. */
export const OUTCOME_TYPE: VocabMap = {
  compensation: { label: 'Compensation', definition: 'Money paid or offered to the people affected for the damage, as the source states it.' },
  settlement: { label: 'Settlement', definition: 'A case or complaint ended by agreement (a consent order or decree, a settlement approved by a court).' },
  refund: { label: 'Refund or repayment', definition: 'Fines, recoveries or charges reversed and paid back.' },
  reinstatement: { label: 'Reinstatement', definition: 'A benefit, account, job or status given back.' },
  apology: { label: 'Apology', definition: 'A public apology by the body responsible.' },
  policy_change: { label: 'Policy change', definition: 'A system taken out of use, a practice stopped or changed, data deleted, as the source states it.' },
  other: { label: 'Other outcome' },
};
/** The subset of records the outcome fields apply to (the completeness rule judges them within it). */
const OUTCOME_SUBSET = { subset: 'x.outcome_type IS NOT NULL', label: 'records of an outcome (what people got back)' };
export const USE: VocabMap = { stated: { label: 'Evidence of use stated', definition: 'A source states how often the mechanism was used, for a stated period.' }, not_stated: { label: 'No evidence of use recorded' } };
export const SOURCE_TYPES: VocabMap = {
  official_legal_text: { label: 'Official text of a law or treaty' }, official_gazette: { label: 'Official journal or gazette' },
  institution_page: { label: 'Official page of the institution (complaint or guidance page)' }, official_guidance: { label: 'Official guidance of a public body' },
  annual_report: { label: 'Annual report or statistics of the institution' }, decision: { label: 'Decision of an authority, ombuds or court' },
  law_database_record: { label: 'Record of the Law & Standards Database', definition: 'Our own record of the law; its summary is AI-assisted research, not the law. The official text is cited separately.' },
  research: { label: 'Research or civil-society report' }, press: { label: 'Press' }, other: { label: 'Other' },
};
/** Primary sources of a mechanism. */
export const OFFICIAL_SOURCE_TYPES = ['official_legal_text', 'official_gazette', 'institution_page', 'official_guidance', 'annual_report', 'decision'];
export const STATUS_SOURCE_TYPES = OFFICIAL_SOURCE_TYPES;
export const EVENT_TYPES: VocabMap = {
  adopted: { label: 'Adopted' }, entered_into_force: { label: 'Entered into force' }, applicable: { label: 'Applicable from' }, amended: { label: 'Amended' },
  procedure_changed: { label: 'Procedure changed' }, repealed: { label: 'Repealed' }, other: { label: 'Other step' },
};

/** Our own words that advise or address the reader (the same pattern as the database trigger of migration 140). */
export const ADVICE = /(\b(you|your|yours|yourself)\b|\b(should|must|need to|ought to)\s+(file|lodge|submit|complain|appeal|contact|apply|seek|use|go|write|ask|request)\b|\bwe\s+(recommend|advise|suggest)\b|\b(is|are)\s+(guaranteed|entitled)\b|\bguarantees?\b|\bwill\s+(get|receive|obtain|win)\b)/i;
/** Our own words that say a mechanism works or is available in practice (blocking without practical evidence, a warning with it). */
export const EFFECT_WORDS = /\b(is|are|was|were|proved|proven|shown to be|works|work)\s+(effective|ineffective|accessible|inaccessible|available in practice|easy to use|working|successful|well)\b|\b(effective|accessible) in practice\b|\bwidely used\b/i;

/** Exports (CSV, Excel, JSON) carry texts quoted from institution pages, guidance and reports only as short quotations of at
 *  most this many characters, with the field's own source address beside them: several sources are CC BY-ND or "all rights
 *  reserved" (sources.ts), so a download never redistributes their text beyond a quotation. The legal-basis text (quoted
 *  from the official text of a law, whose source must be that official text) and our own words are exported in full.
 *  Since 23 Nov 2026 the same limit applies AT ENTRY (`quoteLimit`, modules/observatory/licence.ts; migration 142): the
 *  practical-availability text, the nine content texts and the evidence-of-use text have at most this many characters
 *  unless the source they cite is openly licensed in the source registry (EU reuse, OGL, CC0, CC BY, public domain …), so
 *  the record pages follow the same rule as the downloads. */
export const EXPORT_QUOTE = 300;
const inSources = (r: FullRecord, url: unknown) => typeof url === 'string' && r.sources.some((s) => s.url === url);

const contentFields = (): FieldDef[] => CONTENTS.flatMap((c) => [
  { name: `${c.key}_status`, label: c.label, kind: 'enum' as const, table: 'specific' as const, vocab: CONTENT, required: true, filter: ['time_limits', 'costs', 'languages', 'accessibility'].includes(c.key),
    facet: ['time_limits', 'costs', 'languages', 'accessibility'].includes(c.key), help: 'Stated by the source (quote it) or not stated in the sources consulted. Never inferred.' },
  { name: `${c.key}_text`, label: `${c.label}: text as published`, kind: 'longtext' as const, table: 'specific' as const, max: 4000, exportQuote: EXPORT_QUOTE, quoteLimit: { max: EXPORT_QUOTE, source: `${c.key}_source` }, required: (r: Record<string, any>) => r[`${c.key}_status`] === 'stated' },
  { name: `${c.key}_source`, label: `${c.label}: source`, kind: 'url' as const, table: 'specific' as const, required: (r: Record<string, any>) => r[`${c.key}_status`] === 'stated' },
]);
const FIELDS: FieldDef[] = [
  { name: 'title', label: 'Title', kind: 'text', table: 'common', required: true, max: 300, help: 'The institution or law, and the mechanism, e.g. "Sample authority — complaint route (sample)". Never addresses the reader.' },
  { name: 'summary', label: 'Summary', kind: 'longtext', table: 'common', required: true, max: 6000,
    help: 'In our own words: what the mechanism is, who handles it and what the sources state. Never "you can/should …", never what a person is entitled to, never that it works or is available in practice unless a source with its date shows it.' },
  { name: 'country', label: 'Country or jurisdiction', kind: 'country', table: 'common', required: true, filter: true, help: 'The country (EU for an EU instrument, INT for a treaty).' },
  { name: 'other_countries', label: 'Other countries concerned', kind: 'countries', table: 'common' },
  { name: 'jurisdiction', label: 'Region or municipality', kind: 'text', table: 'common', max: 200 },
  // Not public: a mechanism has no single date of its own, and the day its status was last confirmed ("status as of")
  // is a date of our work. Whatever this column holds is never shown, exported or counted as the record's date or
  // year (final audit, 26 Nov 2026).
  { name: 'date_key', label: 'Main date', kind: 'date', table: 'common', public: false, help: 'The date of the instrument or mechanism, when a source gives it. Never the day the entry was checked.' },
  { name: 'mechanism_type', label: 'Kind of mechanism', kind: 'enum', table: 'specific', vocab: TYPE, required: true, filter: true, facet: true },
  { name: 'type_basis', label: 'Kind: basis', kind: 'enum', table: 'specific', vocab: BASIS, required: (r) => !!r.mechanism_type && r.mechanism_type !== 'not_stated' },
  { name: 'other_types', label: 'Other kinds', kind: 'list', table: 'specific', help: `Codes from the list: ${Object.keys(TYPE).filter((k) => !['other', 'not_stated'].includes(k)).join(', ')}.` },
  { name: 'institution_status', label: 'Institution', kind: 'enum', table: 'specific', vocab: INSTITUTION_STATUS, required: true, filter: true, facet: true },
  { name: 'institution_name', label: 'Institution (as a source names it)', kind: 'text', table: 'specific', max: 300, required: (r) => r.institution_status === 'named' },
  { name: 'institution_entity_id', label: 'Institution (entity)', kind: 'entity', table: 'specific', entity: { role: 'institution', types: ['AUTH', 'INST', 'DEPT', 'ORG'], nameField: 'institution_name' } },
  { name: 'institution_kind', label: 'Kind of institution', kind: 'enum', table: 'specific', vocab: INSTITUTION_KIND, required: true, filter: true, facet: true },
  { name: 'institution_source', label: 'Institution: source', kind: 'url', table: 'specific', required: (r) => r.institution_status === 'named' },
  { name: 'legal_basis_status', label: 'Legal basis', kind: 'enum', table: 'specific', vocab: LEGAL_BASIS, required: true, filter: true, facet: true, help: 'A right in law is the FORMAL side only. It is never evidence that the mechanism is available in practice.' },
  { name: 'legal_basis_instrument', label: 'Law or instrument (as the source names it)', kind: 'text', table: 'specific', max: 400, required: (r) => ['quoted', 'named'].includes(r.legal_basis_status) },
  { name: 'legal_basis_provision', label: 'Provision (article, section)', kind: 'text', table: 'specific', max: 200, required: (r) => r.legal_basis_status === 'quoted' },
  { name: 'legal_basis_text', label: 'Provision: text as published', kind: 'longtext', table: 'specific', max: 6000, required: (r) => r.legal_basis_status === 'quoted' },
  { name: 'legal_basis_source', label: 'Legal basis: source (official text)', kind: 'url', table: 'specific', required: (r) => r.legal_basis_status !== 'not_checked' },
  { name: 'formal_status', label: 'Status of the legal basis', kind: 'enum', table: 'specific', vocab: FORMAL_STATUS, required: true, filter: true, facet: true },
  { name: 'formal_status_source', label: 'Status: source', kind: 'url', table: 'specific', required: (r) => !!r.formal_status && r.formal_status !== 'not_stated' },
  { name: 'practical_status', label: 'Practical availability', kind: 'enum', table: 'specific', vocab: PRACTICAL, required: true, filter: true, facet: true,
    help: 'Its own source, never the legal text: an official page that documents the procedure, or evidence of use with its period.' },
  { name: 'practical_text', label: 'Practical availability: as the source states it', kind: 'longtext', table: 'specific', max: 3000, exportQuote: EXPORT_QUOTE, quoteLimit: { max: EXPORT_QUOTE, source: 'practical_source' } },
  { name: 'practical_source', label: 'Practical availability: source', kind: 'url', table: 'specific', required: (r) => !!r.practical_status && r.practical_status !== 'not_assessed' },
  { name: 'practical_checked_on', label: 'Practical availability: checked on', kind: 'date', table: 'specific', required: (r) => !!r.practical_status && r.practical_status !== 'not_assessed' },
  { name: 'guidance_url', label: 'Official guidance or complaint page', kind: 'url', table: 'specific', visibility: 'identity', required: (r) => r.practical_status === 'documented_procedure' },
  { name: 'guidance_language', label: 'Language of the guidance', kind: 'text', table: 'specific', max: 12 },
  { name: 'sector_scope', label: 'Sectors', kind: 'enum', table: 'specific', vocab: SECTOR_SCOPE, required: true, filter: true, facet: true },
  { name: 'sectors', label: 'Sectors (codes)', kind: 'list', table: 'specific', help: `Codes: ${Object.keys(SECTOR).join(', ')}.` },
  { name: 'sector_source', label: 'Sectors: source', kind: 'url', table: 'specific', required: (r) => !!r.sector_scope && r.sector_scope !== 'not_stated' },
  ...contentFields(),
  { name: 'remedy_types', label: 'Remedy types (codes, only as stated)', kind: 'list', table: 'specific', help: `Codes: ${Object.keys(REMEDY_TYPES).join(', ')}. Only when "Remedies and possible outcomes" is stated.` },
  { name: 'language_codes', label: 'Languages (codes, only as stated)', kind: 'list', table: 'specific', help: 'ISO 639-1 codes, only when "Languages" is stated.' },
  { name: 'use_status', label: 'Evidence of use', kind: 'enum', table: 'specific', vocab: USE, required: true, filter: true, facet: true, help: 'Only with its source and the period it covers.' },
  { name: 'use_text', label: 'Evidence of use: as the source states it', kind: 'longtext', table: 'specific', max: 2000, exportQuote: EXPORT_QUOTE, quoteLimit: { max: EXPORT_QUOTE, source: 'use_source' }, required: (r) => r.use_status === 'stated' },
  { name: 'use_count', label: 'Number (as stated)', kind: 'number', table: 'specific' },
  { name: 'use_unit', label: 'What is counted (as stated)', kind: 'text', table: 'specific', max: 200, required: (r) => r.use_count != null },
  { name: 'use_period_from', label: 'Period from', kind: 'date', table: 'specific', required: (r) => r.use_status === 'stated' && !r.use_period_to },
  { name: 'use_period_to', label: 'Period until', kind: 'date', table: 'specific' },
  { name: 'use_source', label: 'Evidence of use: source', kind: 'url', table: 'specific', required: (r) => r.use_status === 'stated' },
  // Outcome (owner decision 6 of 8 Dec 2026; migration 391): only on a record of what people got back, with its official source and a quotation
  { name: 'outcome_type', label: 'Outcome', kind: 'enum', table: 'specific', vocab: OUTCOME_TYPE, filter: true, facet: true, visibility: OUTCOME_SUBSET,
    help: 'Only for a record of an outcome (compensation, settlement, refund, reinstatement, apology, policy change), with its official source and a quotation. Empty for a route to a remedy.' },
  { name: 'outcome_other_types', label: 'Other kinds of outcome', kind: 'list', table: 'specific', visibility: { with: 'outcome_type' }, help: `Codes: ${Object.keys(OUTCOME_TYPE).join(', ')}.` },
  { name: 'outcome_amount', label: 'Amount (as stated)', kind: 'number', table: 'specific', visibility: OUTCOME_SUBSET, help: 'As the source states it, never converted. Say in the note what the amount is.' },
  { name: 'outcome_currency', label: 'Currency', kind: 'currency', table: 'specific', visibility: { with: 'outcome_amount' }, required: (r) => r.outcome_amount != null },
  { name: 'outcome_amount_note', label: 'What the amount is', kind: 'text', table: 'specific', max: 600, visibility: { with: 'outcome_amount' }, help: 'In the source\'s terms: a total reserved, an expected cost, a sum per person, money paid to an authority.' },
  { name: 'outcome_people_covered', label: 'People covered (as stated)', kind: 'number', table: 'specific', visibility: OUTCOME_SUBSET },
  { name: 'outcome_people_note', label: 'People covered: as the source puts it', kind: 'text', table: 'specific', max: 600, visibility: { with: 'outcome_people_covered' } },
  { name: 'outcome_date', label: 'Date of the outcome', kind: 'date', table: 'specific', visibility: OUTCOME_SUBSET, required: (r) => !!r.outcome_type },
  { name: 'outcome_status', label: 'Where the outcome stands', kind: 'text', table: 'specific', max: 600, visibility: OUTCOME_SUBSET, help: 'As the sources read show it, e.g. "offer announced; payments made so far not stated", "proposed order".' },
  { name: 'outcome_source_url', label: 'Outcome: official source', kind: 'url', table: 'specific', visibility: { with: 'outcome_type' }, required: (r) => !!r.outcome_type },
  { name: 'outcome_source_quote', label: 'Outcome: quotation from the source', kind: 'longtext', table: 'specific', max: 1000, exportQuote: EXPORT_QUOTE, quoteLimit: { max: EXPORT_QUOTE, source: 'outcome_source_url' }, visibility: { with: 'outcome_type' }, required: (r) => !!r.outcome_type },
  { name: 'outcome_quote_translation', label: 'Outcome: quotation translated (translation: aipolicy)', kind: 'longtext', table: 'specific', max: 1000, visibility: { with: 'outcome_type' } },
  { name: 'status_as_of', label: 'Last verified', kind: 'date', table: 'specific', required: true, help: 'The date on which a source last confirmed the mechanism.' },
  { name: 'selection_basis', label: 'Selection rule (internal)', kind: 'text', table: 'specific', public: false, max: 1000 },
];

/** The standing note shown with every record (public note and checklist). */
export function standingNote(r: Record<string, any>) {
  const body = r.institution_status === 'named' && r.institution_name ? r.institution_name : 'the official body concerned';
  return `A right in law is not evidence that it is available or effective in practice (practical availability: ${(PRACTICAL[r.practical_status] ?? PRACTICAL.not_assessed!).label.toLowerCase()}). This is not legal advice; for a specific situation, ${body} is the place to ask.`;
}

function checklist(r: FullRecord): CheckItem[] {
  const own = `${r.title ?? ''} ${r.summary ?? ''}`;
  const statusSource = r.sources.some((x) => (x.role === 'establishes_status' || x.role === 'official_decision') && STATUS_SOURCE_TYPES.includes(x.source_type ?? ''));
  const practiced = !!r.practical_status && r.practical_status !== 'not_assessed';
  const badTypes = (Array.isArray(r.other_types) ? r.other_types : []).filter((c: string) => !(c in TYPE));
  const badRemedies = (Array.isArray(r.remedy_types) ? r.remedy_types : []).filter((c: string) => !(c in REMEDY_TYPES));
  const badSectors = (Array.isArray(r.sectors) ? r.sectors : []).filter((c: string) => !(c in SECTOR));
  const items: CheckItem[] = [
    { id: 'not_advice', ok: !ADVICE.test(own), blocking: true,
      text: !ADVICE.test(own) ? 'The title and summary describe the mechanism; they do not address the reader or advise' : 'Our own words address the reader or say what a person is entitled to or should do',
      hint: 'Describe what the sources state ("Article 77 provides that …", "the authority’s page describes …"). Never "you can", "you should", "is entitled to", "guaranteed".' },
    { id: 'law_not_practice', ok: !EFFECT_WORDS.test(own) || practiced, blocking: true,
      text: !EFFECT_WORDS.test(own) ? 'Our own words do not say that the mechanism works or is available in practice' : practiced ? 'Our own words describe practice; a source on practice is recorded' : 'Our own words say the mechanism works or is available in practice, but its practical availability is not assessed',
      hint: 'A right in law is not evidence that it is available or effective. Record the practical availability with its own source, or remove the claim.' },
    // a record of an OUTCOME (what people got back) rests on the outcome's official source and quotation (item outcome_source):
    // its legal basis not yet checked is a warning there, shown as such, never filled in (owner decision 6 of 8 Dec 2026)
    { id: 'legal_basis_checked', ok: r.legal_basis_status !== 'not_checked', ...(r.outcome_type ? { warn: true } : { blocking: true }),
      text: r.legal_basis_status !== 'not_checked' ? 'The legal basis is recorded (quoted, named by a source, or none stated)' : 'The legal basis has not been checked: quote the provision from the official text, or record that the source names none' },
    { id: 'legal_basis_source', ok: r.legal_basis_status === 'not_checked' || inSources(r, r.legal_basis_source), blocking: true,
      text: r.legal_basis_status === 'not_checked' ? 'No legal basis recorded yet' : inSources(r, r.legal_basis_source) ? 'The legal basis has its source on the record' : 'The legal basis needs its source (the official text), cited on the record' },
    { id: 'practice_source', ok: !practiced || (inSources(r, r.practical_source) && r.practical_source !== r.legal_basis_source), blocking: true,
      text: !practiced ? 'Practical availability not assessed (shown as such; never assumed from the law)' : r.practical_source === r.legal_basis_source ? 'The law is not evidence of practice: the practical availability needs its own source' : inSources(r, r.practical_source) ? 'The practical availability has its own source' : 'The practical availability needs its source, cited on the record' },
    { id: 'use_source', ok: r.use_status !== 'stated' || inSources(r, r.use_source), blocking: true,
      text: r.use_status !== 'stated' ? 'No evidence of use recorded (none is inferred)' : inSources(r, r.use_source) ? 'The evidence of use has its source and period' : 'The evidence of use needs its source, cited on the record' },
    { id: 'institution_source', ok: r.institution_status !== 'named' || inSources(r, r.institution_source), blocking: true,
      text: r.institution_status !== 'named' ? 'No institution named (never assumed)' : inSources(r, r.institution_source) ? 'The institution has its source' : 'The institution needs a source, cited on the record, that names it' },
    { id: 'formal_status_source', ok: !r.formal_status || r.formal_status === 'not_stated' || inSources(r, r.formal_status_source), blocking: true,
      text: !r.formal_status || r.formal_status === 'not_stated' ? 'Status of the legal basis not stated' : inSources(r, r.formal_status_source) ? 'The status of the legal basis has its source' : 'The status of the legal basis needs its source, cited on the record' },
    { id: 'status_source', ok: statusSource, blocking: true, text: statusSource ? 'The mechanism has its primary source' : 'No official text, institution page or report is marked as establishing the mechanism',
      hint: 'Mark the official text or the institution’s page as "establishes the status". A record of the Law & Standards Database is not the law.' },
    { id: 'codes', ok: !badTypes.length && !badRemedies.length && !badSectors.length, blocking: true,
      text: !badTypes.length && !badRemedies.length && !badSectors.length ? 'Kinds, remedy types and sectors are codes from the lists' : `Not a code: ${[...badTypes, ...badRemedies, ...badSectors].join(', ')}` },
  ];
  if (r.outcome_type) {
    const badOutcome = (Array.isArray(r.outcome_other_types) ? r.outcome_other_types : []).filter((c: string) => !(c in OUTCOME_TYPE));
    const src = r.sources.find((x) => x.url === r.outcome_source_url);
    items.push({ id: 'outcome_source', ok: !!src && OFFICIAL_SOURCE_TYPES.includes(src.source_type ?? '') && !!r.outcome_source_quote, blocking: true,
      text: src && OFFICIAL_SOURCE_TYPES.includes(src.source_type ?? '') && r.outcome_source_quote ? 'The outcome has its official source and a quotation from it' : 'The outcome needs an official source cited on the record and a quotation from it' });
    items.push({ id: 'outcome_codes', ok: !badOutcome.length, blocking: true, text: !badOutcome.length ? 'Kinds of outcome are codes from the list' : `Not an outcome code: ${badOutcome.join(', ')}` });
  }
  for (const c of CONTENTS) {
    if (r[`${c.key}_status`] === 'stated') items.push({ id: `content_${c.key}`, ok: !!r[`${c.key}_text`] && inSources(r, r[`${c.key}_source`]), blocking: true,
      text: r[`${c.key}_text`] && inSources(r, r[`${c.key}_source`]) ? `${c.label}: quoted with its source` : `${c.label}: stated contents are quoted as published, from a source cited on the record` });
  }
  if (r.type_basis === 'keyword_rule' || r.type_basis === 'page_title') items.push({ id: 'type_rule', ok: false, warn: true, text: 'The kind of mechanism was assigned by a written rule', hint: 'Confirm it from the source and set the basis to "classified by a person" or "stated by the source".' });
  if (r.legal_basis_status === 'named') items.push({ id: 'legal_basis_named', ok: false, warn: true, text: 'The legal basis is named but its provision is not quoted', hint: 'Quote the provision from the official text, with its address.' });
  if (EFFECT_WORDS.test(own) && practiced) items.push({ id: 'effect_words', ok: false, warn: true, text: 'Our own words describe how well the mechanism works', hint: 'Prefer quoting the source on practice, with its date.' });
  if (r.sources.some((x) => x.source_type === 'law_database_record' && x.role === 'establishes_status')) items.push({ id: 'law_db_not_law', ok: false, warn: true, text: 'A Law & Standards Database record is marked as establishing the mechanism', hint: 'Cite the official text itself; our record’s summary is AI-assisted research.' });
  const open = CONTENTS.filter((c) => !r[`${c.key}_status`]).map((c) => c.label.toLowerCase());
  if (open.length) items.push({ id: 'contents_open', ok: false, warn: true, text: `Not yet answered (stated or not stated): ${open.join(', ')}`, hint: 'Required fields: each must be marked stated (quoted) or not stated.' });
  items.push({ id: 'notes', ok: true, text: `Shown publicly with the note: "${standingNote(r)}"` });
  return items;
}

/** What follows by rule (applied before every write). Never fills a legal basis, a practical availability, a content item or a use. */
function normalise(r: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  // (the status date is the day the entry was last checked, not the date of the instrument: it is never the record's main date; accuracy audit 26 Nov 2026)
  for (const [k, v] of [['institution_status', 'not_stated'], ['legal_basis_status', 'not_checked'], ['formal_status', 'not_stated'], ['practical_status', 'not_assessed'], ['sector_scope', 'not_stated'], ['use_status', 'not_stated']] as const)
    if (!r[k]) out[k] = v;
  return out;
}

export const ACCOUNTABILITY = defineObservatory({
  dataset: 'accountability', recordType: 'acc_mechanisms', prefix: 'AM', label: 'Mechanism', plural: 'Accountability & Remedy', apiPath: '/v1/accountability', slug: 'accountability', area: 'observatories',
  fields: FIELDS, sourceTypes: SOURCE_TYPES, officialSourceTypes: OFFICIAL_SOURCE_TYPES, eventTypes: EVENT_TYPES, statusField: 'practical_status',
  checklist, normalise,
  searchText: (r) => [r.institution_name, r.legal_basis_instrument, r.legal_basis_provision, TYPE[r.mechanism_type]?.label].filter(Boolean).join(' ').slice(0, 4000),
  card: (r) => ({ mechanism_type: r.mechanism_type ?? null, type_label: TYPE[r.mechanism_type]?.label ?? null, institution: r.institution_status === 'named' ? r.institution_name : null, institution_kind: r.institution_kind ?? null,
    legal_basis: r.legal_basis_status ?? null, instrument: r.legal_basis_instrument ?? null, provision: r.legal_basis_provision ?? null, practical_status: r.practical_status ?? null, outcome_type: r.outcome_type ?? null, outcome_label: OUTCOME_TYPE[r.outcome_type]?.label ?? null, outcome_amount: r.outcome_amount ?? null, outcome_currency: r.outcome_currency ?? null, outcome_people_covered: r.outcome_people_covered ?? null, outcome_date: r.outcome_date ?? null, not_legal_advice: true, law_is_not_practice: true }),
  keywords: ['complaint', 'complain', 'appeal', 'redress', 'remedy', 'explanation', 'human review', 'ombudsman', 'contest', 'object'],
  staleAfterDays: 365,
  sorts: { type: 'x.mechanism_type', institution: 'lower(x.institution_name)', instrument: 'lower(x.legal_basis_instrument)', verified: 'x.status_as_of' },
  methodology: {
    wording: 'approved',   // owner's instruction of 18 Nov 2026, evening (DECISIONS.md, Procurement decisions, item 1); listed by migration 141
    rules: [
      { id: 'law_not_practice', text: 'A mechanism that exists in law is not evidence that it is available or effective in practice. Every record keeps the legal basis (the formal right) and the practical availability (a procedure documented by the institution, or evidence of use) apart, each with its own source. The source of the practical availability is never the legal text itself.' },
      { id: 'as_stated', text: 'Who may use a mechanism, the procedure, time limits, costs, human review, appeal rights, possible outcomes, languages and accessibility are shown only as a source states them, quoted with that source, or marked "not stated". They are never inferred.' },
      { id: 'use', text: 'Evidence of use — numbers of complaints, requests or decisions — is shown only with its source and the period it covers.' },
      { id: 'outcomes', text: 'Some records describe an outcome: what the people affected got back (compensation, a settlement, a refund, reinstatement, an apology or a policy change such as a system taken out of use). An outcome is recorded only with its official source and a quotation from it. Amounts and numbers of people are shown as the source states them, with what they are; they are never converted between currencies or added together. Where it stands (an offer announced, an order proposed) is shown as the sources read show it.' },
      { id: 'not_advice', text: 'The database describes mechanisms; it is not legal advice. It never says what any person is entitled to or should do. For a specific situation, the official body named on the record is the place to ask.' },
      { id: 'legal_basis', text: 'A legal basis is quoted from the official text, with its provision and address, or recorded as named by a source and not yet quoted. A record of the Law & Standards Database is never the legal basis itself.' },
      { id: 'links', text: 'Links to Law & Standards records, Enforcement records and Incident Map cases are proposed by written rules that need two signals (for example the same institution and a document on its official site) and are shown only after a person confirms them.' },
      { id: 'selection', text: 'Candidates come from free public sources only — the official texts of laws, the complaint and guidance pages of data protection authorities, ombuds institutions and equality bodies, and laws already described in the Law & Standards Database — found by written collection and search rules. Every candidate is checked against its sources before it is published; nothing is published automatically.' },
      { id: 'review_basis', wording: 'draft', text: INITIAL_COLLECTION_BASIS },
    ],
    limitations: ['It is not a complete list of accountability mechanisms. It starts with a small number of jurisdictions and institutions.',
      'A country with more records does not necessarily offer more or better remedies: it may publish more, or publish in the places and languages we read.',
      'The database does not test whether a mechanism works, how long it takes or whether it succeeds. It shows what the sources state, with their dates.'],
  },
});
