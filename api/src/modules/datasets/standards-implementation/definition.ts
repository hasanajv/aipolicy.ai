// Standards Implementation Tracker (brief §4.11; M3.17; docs/STANDARDS-IMPLEMENTATION.md) — the fifth observatory on the
// shared scaffold (src/modules/observatory). It complements the Global AI Law & Standards Database (dataset 3), which holds
// a standard as an instrument: this tracker holds the EVIDENCE of what happened to a standard version afterwards — a
// harmonised reference in the EU Official Journal, a reference in a law, an adoption by another standards body, official
// guidance, a public body stating that it applies the standard to a system, a certification or a declaration of conformity
// stated by a named body. This file is configuration: vocabularies, fields, the dataset's own checklist items and the values
// that follow by rule.
//
// THE RULES, in code, on every screen and in the database (migration 135):
//   * A standard's publication is not its adoption; the body that publishes a standard does not "adopt" it by publishing it.
//   * An adoption, application, certification or conformity claim only with a source that names the adopting body, and the
//     source's own words quoted. It is never inferred that an organisation complies with or implements a standard.
//   * A harmonised or referenced status in law only with the official reference (act, address, source); the link to the
//     Law & Standards record of that law is proposed (two signals) and confirmed by a person.
//   * Versions are separate: a record names the version its source states, or says the source does not state it.
//   * Our own text never says that something "complies" or "conforms" (blocking item + database trigger).
//   * No standard text is ever copied: only free public metadata and short passages of the evidence (laws, decisions,
//     register entries) are recorded.
// The public texts are approved by the owner's instruction of 18 Nov 2026, evening (DECISIONS.md, Procurement decisions,
// item 1); listed by migration 136 (methodology.wording = 'approved').
import { defineObservatory } from '../../observatory/registry.js';
import type { CheckItem, FieldDef, FullRecord, VocabMap } from '../../observatory/types.js';
import { INITIAL_COLLECTION_BASIS } from '../review-basis.js';

export const STANDARD_KIND: VocabMap = {
  international_standard: { label: 'International standard (for example ISO, IEC, ISO/IEC)' },
  european_standard: { label: 'European standard (CEN, CENELEC, ETSI)' },
  harmonised_standard: { label: 'Harmonised European standard', definition: 'A European standard drafted on a request of the European Commission whose reference is published in the Official Journal.' },
  national_standard: { label: 'National standard' },
  framework_or_guidance: { label: 'Framework or guidance document of a public body (for example the NIST AI RMF)' },
  technical_specification: { label: 'Technical specification' }, technical_report: { label: 'Technical report' },
  web_standard: { label: 'Web standard (for example a W3C Recommendation)' }, other: { label: 'Other' }, not_stated: { label: 'Not stated' },
};
export const STANDARD_SCOPE: VocabMap = {
  ai_specific: { label: 'AI-specific standard' },
  general_standard: { label: 'General standard applied to an AI system', definition: 'A standard that is not specific to AI (for example on accessibility, information security or risk management) named by a source for an AI or algorithmic system.' },
};
export const VERSION: VocabMap = {
  stated: { label: 'Stated by the source', definition: 'The source names the version (for example the year of the edition). The record concerns that version only.' },
  not_stated: { label: 'Not stated by the source', definition: 'The source does not name the version. The record is not linked to any one edition.' },
};
export const TEXT_ACCESS: VocabMap = {
  paid: { label: 'Text sold by its publisher', definition: 'The standard’s own text is sold. The tracker records only free public metadata and never reproduces it.' },
  free: { label: 'Text free to read', definition: 'The publisher makes the text available free of charge. The tracker links to it and does not reproduce it.' },
  not_stated: { label: 'Access to the text not stated' },
};
export const EVIDENCE_TYPE: VocabMap = {
  legal_recognition: { label: 'Recognition in law', definition: 'A law or an official act references the standard: a harmonised-standard reference published in the Official Journal, a reference in a law or regulation, a requirement or a presumption.' },
  national_adoption: { label: 'Adoption by another standards body', definition: 'A national or regional standards body adopts the standard as its own (for example an international standard adopted as a European or national standard).' },
  public_sector_application: { label: 'Use stated by a public body', definition: 'A public body states, for example in its algorithm register entry, that a standard is used for a system.' },
  policy_reference: { label: 'Reference in policy', definition: 'A government strategy, policy or procurement rule refers to the standard.' },
  implementation_guidance: { label: 'Official implementation guidance', definition: 'A public body publishes guidance on implementing the standard.' },
  certification_scheme: { label: 'Certification or accreditation scheme', definition: 'A certification or accreditation scheme is set up for the standard.' },
  certification_stated: { label: 'Certification stated', definition: 'A named body states that a certificate against the standard was issued. The tracker does not check certificates.' },
  conformity_declared: { label: 'Declaration of conformity stated', definition: 'A named body states that it declared conformity with the standard. A declaration is a statement of that body, not a finding.' },
  other: { label: 'Other evidence' }, not_stated: { label: 'Kind not stated' },
};
export const BASIS: VocabMap = {
  stated_by_source: { label: 'Stated by the source' },
  keyword_rule: { label: 'Keyword rule (not confirmed by a person)', definition: 'Assigned by a written rule on the source text; a person has not confirmed it.' },
  person: { label: 'Classified by a person' },
};
export const ADOPTION_STATUS: VocabMap = {
  stated_referenced: { label: 'Referenced in law (as the official act states)', definition: 'An official act references the standard. Shown only with the official reference.' },
  stated_required: { label: 'Required by law (as the official act states)', definition: 'A law makes the standard mandatory. Shown only with the official reference.' },
  stated_adopted: { label: 'Adopted (as the adopting body states)', definition: 'A standards body or a public body states that it adopted the standard.' },
  stated_recommended: { label: 'Recommended (as the body states)' },
  stated_applied: { label: 'Use stated by the body', definition: 'The body states that it uses or applies the standard. The tracker does not check how, or whether the system meets it.' },
  stated_certified: { label: 'Certification stated', definition: 'A named body states that a certificate was issued; shown with the certifying body.' },
  stated_conformity_declared: { label: 'Conformity declared by the body (its own statement)' },
  stated_planned: { label: 'Planned (as the body states)', definition: 'A plan or an intention. A plan is not an adoption.' },
  stated_withdrawn: { label: 'Withdrawn or replaced (as the body states)' },
  not_determined: { label: 'No claim recorded yet', definition: 'A person has not yet recorded what the source states.' },
};
export const RECOGNITION: VocabMap = {
  harmonised_reference_published: { label: 'Harmonised-standard reference published in the Official Journal', definition: 'The Official Journal publishes the reference of a harmonised standard. The law says what follows from that; the tracker does not say that anyone complies.' },
  referenced_in_law: { label: 'Referenced in a law or regulation' },
  mandatory_by_law: { label: 'Made mandatory by a law or regulation' },
  presumption_or_safe_harbour: { label: 'Basis of a legal presumption or defence', definition: 'The law attaches a presumption, a defence or a safe harbour to following the standard. What follows is decided by the law and the courts.' },
  recommended_in_official_guidance: { label: 'Recommended in official guidance' },
};
export const ADOPTER_KIND: VocabMap = {
  standards_body: { label: 'International or regional standards body' }, national_standards_body: { label: 'National standards body' }, legislature: { label: 'Legislature' },
  government: { label: 'Government or executive (for example the European Commission)' }, regulator: { label: 'Regulator or supervisory authority' }, public_body: { label: 'Other public body' },
  certification_body: { label: 'Certification body' }, accreditation_body: { label: 'Accreditation body' }, company: { label: 'Company' }, other: { label: 'Other' },
};
export const ADOPTER_BASIS: VocabMap = { stated_by_source: { label: 'Named by the source' }, person: { label: 'Checked by a person in the source' } };
export const SECTOR: VocabMap = {
  health: { label: 'Health' }, welfare: { label: 'Welfare and social services' }, employment: { label: 'Employment' }, education: { label: 'Education' }, migration: { label: 'Migration and borders' },
  policing_justice: { label: 'Policing and justice' }, finance: { label: 'Public finance' }, tax: { label: 'Tax and customs' }, insurance: { label: 'Insurance' }, housing: { label: 'Housing' },
  public_administration: { label: 'Public administration' }, transport: { label: 'Transport' }, defence: { label: 'Defence' }, research: { label: 'Research' },
  cross_sector: { label: 'Not one sector' }, other: { label: 'Other' }, not_stated: { label: 'Not stated' },
};
export const SOURCE_TYPES: VocabMap = {
  official_journal: { label: 'Official journal or gazette (an official act)' }, legislation: { label: 'Law, regulation or bill (official text)' },
  official_register: { label: 'Official register or open-data record (algorithm register, inventory)' }, authority_publication: { label: 'Publication of a public body' },
  regulator_publication: { label: 'Publication of a regulator or supervisory authority' },
  standards_body_publication: { label: 'Free public page of a standards body (catalogue entry, news)', definition: 'Metadata only: the standard’s own text is never copied.' },
  certification_register: { label: 'Public register of certificates or accreditations' },
  organisation_statement: { label: 'Statement of the organisation itself', definition: 'The organisation describes its own use, certification or declaration.' },
  law_and_standards_record: { label: 'aipolicy Law & Standards record' }, press: { label: 'Press' }, other: { label: 'Other' },
};
/** Primary sources (official acts, laws, registers, public bodies, standards bodies' own free pages, certificate registers). */
export const OFFICIAL_SOURCE_TYPES = ['official_journal', 'legislation', 'official_register', 'authority_publication', 'regulator_publication', 'standards_body_publication', 'certification_register', 'organisation_statement'];
export const STATUS_SOURCE_TYPES = OFFICIAL_SOURCE_TYPES;
export const EVENT_TYPES: VocabMap = {
  standard_published: { label: 'Standard published (by its body; not an adoption)' }, act_adopted: { label: 'Official act adopted' }, reference_published: { label: 'Reference published' },
  adopted: { label: 'Adopted (as stated)' }, applied_from: { label: 'Applied from (as stated)' }, certificate_issued: { label: 'Certificate issued (as stated)' },
  withdrawn: { label: 'Withdrawn or replaced' }, other: { label: 'Other step' },
};

/** Our own words that would say something complies or conforms (the same pattern as the database trigger of migration 135). */
export const COMPLIES = /\b(complies|comply|complied|complying|compliant|in compliance with|conforms|conformed|conforming|conformant|in conformity with|meets the requirements of|fulfil+s the requirements of)\b/i;
/** Our own words that report an adoption, use or certification (blocking without a recorded claim; otherwise say who states it). */
export const ADOPTION_WORDS = /\b(has adopted|have adopted|adopted|adopts|implements|implemented|implementing|applies|applied|uses|used|is certified|are certified|certified)\b/i;
/** Words that attribute a statement to its source (our summary says who states it). */
export const ATTRIBUTION = /\b(states?|stated|according to|reports?|reported|says|said|declares?|declared|publishes|published|names|named|lists|listed|refers? to|referred to|references)\b/i;
/** Hosts of standards bodies' stores: a quotation is a passage of the evidence, never the text of a standard. */
export const STANDARDS_STORES = /(^|\.)(iso\.org|iec\.ch|webstore\.iec\.ch|cencenelec\.eu|standards\.ieee\.org|ieeexplore\.ieee\.org|etsi\.org|bsigroup\.com|din\.de|beuth\.de|dinmedia\.de|afnor\.org|nen\.nl|snv\.ch|ansi\.org)$/i;

const CLAIMS_NEEDING_ADOPTER = (s: unknown) => !!s && s !== 'not_determined';
const FIELDS: FieldDef[] = [
  { name: 'title', label: 'Title', kind: 'text', table: 'common', required: true, max: 300, help: 'Who states what about which standard version, e.g. "Sample body — use of Sample Standard 1:2024 stated in its register entry".' },
  { name: 'summary', label: 'Summary', kind: 'longtext', table: 'common', required: true, max: 6000,
    help: 'In our own words: who states what about which version of which standard, where and when. Never "X complies with / conforms to / implements the standard"; say "the register entry states that …" and quote the source.' },
  { name: 'country', label: 'Country (of the body or law)', kind: 'country', table: 'common', required: true, filter: true, help: 'EU for Union acts, INT for international bodies.' },
  { name: 'other_countries', label: 'Other countries concerned', kind: 'countries', table: 'common' },
  { name: 'jurisdiction', label: 'Region or municipality', kind: 'text', table: 'common', max: 200 },
  { name: 'date_key', label: 'Main date', kind: 'date', table: 'common', help: 'Set from the date the source gives for the reference, adoption or use.' },
  { name: 'standard_reference', label: 'Standard (as the source names it)', kind: 'text', table: 'specific', visibility: 'identity', required: true, max: 300, help: 'Verbatim, e.g. "EN 18286:2026", "NIST AI RMF 1.0", "ISO 42001".' },
  { name: 'standard_id', label: 'Catalogue entry (one version)', kind: 'text', table: 'specific', max: 80, help: 'The catalogue entry of the version the source states (std_standards). Left empty when the source does not state the version.' },
  { name: 'standard_title', label: 'Title of the standard', kind: 'text', table: 'specific', max: 600, help: 'The official title (free public metadata). Never the text of the standard.' },
  { name: 'standard_body', label: 'Body that publishes the standard', kind: 'text', table: 'specific', required: true, max: 300 },
  { name: 'standard_kind', label: 'Kind of standard', kind: 'enum', table: 'specific', vocab: STANDARD_KIND, required: true, filter: true, facet: true },
  { name: 'standard_scope', label: 'AI-specific or general', kind: 'enum', table: 'specific', vocab: STANDARD_SCOPE, required: true, filter: true, facet: true },
  { name: 'version_status', label: 'Version: stated?', kind: 'enum', table: 'specific', vocab: VERSION, required: true, filter: true, facet: true, help: 'Versions are separate. Stated only when the source names it.' },
  { name: 'standard_version', label: 'Version (as stated)', kind: 'text', table: 'specific', max: 60, required: (r) => r.version_status === 'stated' },
  { name: 'version_source', label: 'Version: source', kind: 'url', table: 'specific', required: (r) => r.version_status === 'stated' },
  { name: 'standard_published_on', label: 'Standard published on (by its body)', kind: 'date', table: 'specific', help: 'The standard’s own publication date. A publication is not an adoption.' },
  { name: 'text_access', label: 'Access to the standard’s text', kind: 'enum', table: 'specific', vocab: TEXT_ACCESS, required: true, filter: true, facet: true },
  { name: 'evidence_type', label: 'Kind of evidence', kind: 'enum', table: 'specific', vocab: EVIDENCE_TYPE, required: true, filter: true, facet: true },
  { name: 'evidence_basis', label: 'Kind: basis', kind: 'enum', table: 'specific', vocab: BASIS, required: (r) => !!r.evidence_type && r.evidence_type !== 'not_stated' },
  { name: 'adoption_status', label: 'What the source states', kind: 'enum', table: 'specific', vocab: ADOPTION_STATUS, required: true, filter: true, facet: true,
    help: 'Only what a source states, with the body it names. Never inferred; a plan is not an adoption; a publication is not an adoption.' },
  { name: 'recognition_kind', label: 'Recognition in law', kind: 'enum', table: 'specific', vocab: RECOGNITION, filter: true, facet: true,
    required: (r) => ['stated_referenced', 'stated_required'].includes(r.adoption_status) },
  { name: 'official_reference', label: 'Official reference (the act)', kind: 'longtext', table: 'specific', max: 1000, required: (r) => !!r.recognition_kind, help: 'The act as the official text titles it, e.g. "Commission Implementing Decision (EU) 2026/2274 …".' },
  { name: 'official_reference_url', label: 'Official reference: address', kind: 'url', table: 'specific', required: (r) => !!r.recognition_kind },
  { name: 'official_reference_source', label: 'Official reference: source', kind: 'url', table: 'specific', required: (r) => !!r.recognition_kind },
  { name: 'adopting_body_name', label: 'Body that adopts, references, applies or certifies (as the source names it)', kind: 'text', table: 'specific', max: 300, required: (r) => CLAIMS_NEEDING_ADOPTER(r.adoption_status),
    help: 'Only as a source names it. Never assumed from the organisation the evidence concerns.' },
  { name: 'adopting_body_entity_id', label: 'That body (entity)', kind: 'entity', table: 'specific', entity: { role: 'adopting_body', types: ['AUTH', 'INST', 'DEPT', 'ORG', 'CO'], nameField: 'adopting_body_name' } },
  { name: 'adopting_body_kind', label: 'Kind of body', kind: 'enum', table: 'specific', vocab: ADOPTER_KIND, filter: true, facet: true },
  { name: 'adopter_source', label: 'That body: source', kind: 'url', table: 'specific', required: (r) => !!(r.adopting_body_name || r.adopting_body_kind) },
  { name: 'adopter_basis', label: 'That body: basis', kind: 'enum', table: 'specific', vocab: ADOPTER_BASIS, required: (r) => !!r.adopting_body_name },
  { name: 'evidence_text', label: 'The source’s own words', kind: 'longtext', table: 'specific', max: 1500, required: (r) => CLAIMS_NEEDING_ADOPTER(r.adoption_status),
    help: 'A short passage of the evidence (the law, the decision, the register entry), verbatim. Never the text of a standard.' },
  { name: 'evidence_source', label: 'The source’s own words: source', kind: 'url', table: 'specific', required: (r) => !!r.evidence_text },
  { name: 'certification_body_name', label: 'Certifying body (as stated)', kind: 'text', table: 'specific', max: 300, required: (r) => r.adoption_status === 'stated_certified' },
  { name: 'certificate_reference', label: 'Certificate reference (as stated)', kind: 'text', table: 'specific', max: 300 },
  { name: 'certification_source', label: 'Certification: source', kind: 'url', table: 'specific', required: (r) => !!(r.certification_body_name || r.certificate_reference) },
  { name: 'organisation_name', label: 'Organisation the evidence concerns (as named)', kind: 'text', table: 'specific', max: 300, help: 'For example the public body whose register entry names the standard. Not an adoption claim by itself.' },
  { name: 'organisation_entity_id', label: 'Organisation (entity)', kind: 'entity', table: 'specific', entity: { role: 'organisation', types: ['AUTH', 'INST', 'DEPT', 'ORG', 'CO'], nameField: 'organisation_name' } },
  { name: 'system_name', label: 'System concerned (as named)', kind: 'text', table: 'specific', max: 300 },
  { name: 'system_entity_id', label: 'System (entity)', kind: 'entity', table: 'specific', entity: { role: 'ai_system', types: ['SYS', 'MOD'], nameField: 'system_name' } },
  { name: 'effective_on', label: 'Date (as stated)', kind: 'date', table: 'specific', help: 'The date the source gives for the reference, adoption, use or certificate.' },
  { name: 'effective_source', label: 'Date: source', kind: 'url', table: 'specific', required: (r) => !!r.effective_on },
  { name: 'sector', label: 'Sector', kind: 'enum', table: 'specific', vocab: SECTOR, filter: true, facet: true },
  { name: 'status_as_of', label: 'Status as of', kind: 'date', table: 'specific', required: true, help: 'The date on which a source last confirmed the evidence.' },
  { name: 'selection_basis', label: 'Selection rule (internal)', kind: 'text', table: 'specific', public: false, max: 1000 },
];

const inSources = (r: FullRecord, url: unknown) => typeof url === 'string' && r.sources.some((s) => s.url === url);
const hostOf = (u: unknown) => { try { return new URL(String(u)).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; } };

/** The standing note shown with every record (public note and checklist). */
export function standingNote(r: Record<string, any>) {
  const v = r.version_status === 'stated' ? `version ${r.standard_version}` : 'a version not stated by the source';
  const who = r.adopting_body_name ? `what ${r.adopting_body_name} states` : 'what the source states';
  return `This record shows ${who} about ${r.standard_reference ?? 'a standard'} (${v}), with its source. A standard’s publication is not its adoption, and this record does not show that anyone complies with the standard.`;
}

function checklist(r: FullRecord): CheckItem[] {
  const own = `${r.title ?? ''} ${r.summary ?? ''}`;
  const claim = CLAIMS_NEEDING_ADOPTER(r.adoption_status);
  const statusSource = r.sources.some((x) => (x.role === 'establishes_status' || x.role === 'official_decision') && STATUS_SOURCE_TYPES.includes(x.source_type ?? ''));
  const recognition = !!r.recognition_kind || ['stated_referenced', 'stated_required'].includes(r.adoption_status);
  const samePublisher = claim && r.adopting_body_name && r.standard_body && String(r.adopting_body_name).trim().toLowerCase() === String(r.standard_body).trim().toLowerCase()
    && ['stated_adopted', 'stated_applied', 'stated_certified', 'stated_conformity_declared'].includes(r.adoption_status);
  const items: CheckItem[] = [
    { id: 'never_complies', ok: !COMPLIES.test(own), blocking: true,
      text: !COMPLIES.test(own) ? 'The title and summary do not say that anything complies with or conforms to a standard' : 'Our own words say that something complies with or conforms to a standard',
      hint: 'Say who states what ("the register entry states that …") and quote the source under "The source’s own words".' },
    { id: 'claim_recorded', ok: claim, blocking: true,
      text: claim ? 'What the source states is recorded, with the body it names' : 'No claim recorded yet: record what the source states (referenced, adopted, use stated, certification stated …) with the body it names, or reject the candidate' },
    { id: 'no_inferred_adoption', ok: claim || !ADOPTION_WORDS.test(own), blocking: true,
      text: claim || !ADOPTION_WORDS.test(own) ? 'No adoption, use or certification in our own words beyond what a source states' : 'The title or summary reports an adoption, a use or a certification, but no claim stated by a source is recorded',
      hint: 'A standard’s publication is not its adoption; never infer that an organisation implements a standard.' },
    { id: 'publication_not_adoption', ok: !samePublisher && (!claim || (!!r.evidence_type && r.evidence_type !== 'not_stated')), blocking: true,
      text: samePublisher ? 'The body that publishes the standard is recorded as adopting or applying it: a standard’s publication is not its adoption' : 'A claim rests on evidence other than the standard’s own publication' },
    { id: 'adopter_source', ok: !(r.adopting_body_name || r.adopting_body_kind) || inSources(r, r.adopter_source), blocking: true,
      text: !(r.adopting_body_name || r.adopting_body_kind) ? 'No adopting body recorded (never assumed)' : inSources(r, r.adopter_source) ? 'The body has the source that names it' : 'The adopting body needs a source, cited on the record, that names it' },
    { id: 'evidence_quoted', ok: !claim || (!!r.evidence_text && inSources(r, r.evidence_source)), blocking: true,
      text: !claim ? 'No claim recorded' : r.evidence_text && inSources(r, r.evidence_source) ? 'The source’s own words are quoted, with the source on the record' : 'Quote the source’s own words, from a source cited on the record' },
    { id: 'official_reference', ok: !recognition || (!!r.official_reference && inSources(r, r.official_reference_url) && inSources(r, r.official_reference_source)), blocking: true,
      text: !recognition ? 'No recognition in law recorded' : r.official_reference && inSources(r, r.official_reference_url) ? 'The recognition in law has its official reference among the sources' : 'A harmonised or referenced status in law needs the official reference (the act and its address) among the sources' },
    { id: 'version_source', ok: r.version_status !== 'stated' || inSources(r, r.version_source), blocking: true,
      text: r.version_status !== 'stated' ? 'Version not stated by the source (the record is linked to no edition)' : inSources(r, r.version_source) ? 'The stated version has its source' : 'The stated version needs its source, cited on the record' },
    { id: 'certification_source', ok: !(r.certification_body_name || r.certificate_reference) || inSources(r, r.certification_source), blocking: true,
      text: !(r.certification_body_name || r.certificate_reference) ? 'No certification recorded' : inSources(r, r.certification_source) ? 'The certification has its source' : 'A certification needs the source that states it, cited on the record' },
    { id: 'status_source', ok: statusSource, blocking: true, text: statusSource ? 'The evidence has its primary source' : 'No official act, law, register entry or publication is marked as establishing the evidence',
      hint: 'Mark the official act, the law or the register entry as "establishes the status".' },
  ];
  if (r.evidence_source && STANDARDS_STORES.test(hostOf(r.evidence_source))) items.push({ id: 'not_standard_text', ok: false, warn: true,
    text: 'The quotation comes from a standards body’s site', hint: 'Quote the evidence (a law, a decision, a register entry, a news page), never the text of a standard.' });
  if (r.evidence_basis === 'keyword_rule') items.push({ id: 'type_rule', ok: false, warn: true, text: 'The kind of evidence was assigned by a written rule', hint: 'Confirm it from the source and set the basis to "classified by a person" or "stated by the source".' });
  if (claim && ADOPTION_WORDS.test(own) && !ATTRIBUTION.test(own)) items.push({ id: 'attribution', ok: false, warn: true, text: 'The summary reports an adoption or a use without saying who states it',
    hint: 'Write "the register entry states that …", "the decision publishes the reference of …".' });
  if (r.adoption_status === 'stated_planned') items.push({ id: 'planned', ok: false, warn: true, text: 'A plan is recorded: it is shown as a plan, never as an adoption' });
  items.push({ id: 'notes', ok: true, text: `Shown publicly with the note: "${standingNote(r)}"` });
  return items;
}

/** What follows by rule (applied before every write). Never fills an adopter, a claim, a version or a reference. */
function normalise(r: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  const d = r.effective_on ?? r.standard_published_on;
  if (r.effective_on) out.date_key = r.effective_on; else if (!r.date_key && d) out.date_key = d;
  if (!r.adoption_status) out.adoption_status = 'not_determined';
  if (!r.text_access) out.text_access = 'not_stated';
  return out;
}

export const STANDARDS_IMPLEMENTATION = defineObservatory({
  dataset: 'standards-implementation', recordType: 'std_adoptions', prefix: 'ST', label: 'Implementation record', plural: 'Standards Implementation', apiPath: '/v1/standards-implementation',
  slug: 'standards-implementation', area: 'observatories',
  fields: FIELDS, sourceTypes: SOURCE_TYPES, officialSourceTypes: OFFICIAL_SOURCE_TYPES, eventTypes: EVENT_TYPES, statusField: 'adoption_status',
  checklist, normalise,
  searchText: (r) => [r.standard_reference, r.standard_title, r.standard_body, r.adopting_body_name, r.organisation_name, r.system_name, r.official_reference, r.certification_body_name].filter(Boolean).join(' ').slice(0, 4000),
  card: (r) => ({ standard: r.standard_reference ?? null, version: r.version_status === 'stated' ? r.standard_version : null, evidence_type: r.evidence_type ?? null, type_label: EVIDENCE_TYPE[r.evidence_type]?.label ?? null,
    adoption_status: r.adoption_status ?? null, adopting_body: r.adopting_body_name ?? null, recognition_kind: r.recognition_kind ?? null, not_compliance: true }),
  keywords: ['harmonised standard', 'harmonised standards', 'implementing decision', 'standard', 'standards'],
  staleAfterDays: 365,
  sorts: { standard: 'lower(x.standard_reference)', body: 'lower(x.adopting_body_name)', type: 'x.evidence_type', status: 'x.adoption_status', effective: 'x.effective_on' },
  methodology: {
    wording: 'approved',   // owner's instruction of 18 Nov 2026, evening (DECISIONS.md, Procurement decisions, item 1); listed by migration 136
    rules: [
      { id: 'not_adoption', text: 'A standard’s publication is not its adoption. The tracker records evidence of what happened to a standard after its publication — a reference in law, an adoption by another standards body, official guidance, a use stated by a public body, a certification or a declaration stated by a named body. The body that publishes a standard is never shown as adopting it by publishing it.' },
      { id: 'named_body', text: 'An adoption, a use, a certification or a declaration of conformity is shown only with a source that names the body concerned, and with that source’s own words quoted. It is never inferred that an organisation complies with, or implements, a standard.' },
      { id: 'official_reference', text: 'A harmonised or referenced status in law is shown only with the official reference: the act, its address and the source that shows it. Links to the Law & Standards record of that law are proposed by written rules that need two signals and are shown only after a person confirms them.' },
      { id: 'versions', text: 'Versions are separate. A record concerns the version its source names; where the source names none, the record says so and is linked to no edition.' },
      { id: 'never_complies', text: 'The tracker never says that something complies with or conforms to a standard. Where a body states that it applies a standard, holds a certificate or declared conformity, that is shown as its statement, quoted with its source.' },
      { id: 'no_text', text: 'Standards are often sold by their publishers. The tracker records only free public metadata (reference, version, title, body, date) and short passages of the evidence; it never reproduces the text of a standard.' },
      { id: 'selection', text: 'Candidates come from free public sources only — official acts in the EU Official Journal, the European Commission’s page on AI Act standardisation, algorithm registers whose entries name a standard, and free public pages of standards bodies read by a person — found by written collection and search rules. Every candidate is checked against its sources before it is published; nothing is published automatically.' },
      { id: 'review_basis', wording: 'draft', text: INITIAL_COLLECTION_BASIS },
    ],
    limitations: ['It is not a complete list of standards adoptions. Most uses of standards are not published, and certificates are often not public.',
      'A country or body with more records is not necessarily one that uses standards more: it may publish more, or publish in the places we read.',
      'The tracker describes statements and official acts. It does not check certificates, audit implementations or assess whether anything meets a standard.'],
  },
});
