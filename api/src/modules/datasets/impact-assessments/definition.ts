// AI Impact Assessment Registry (brief §4.5; M3.9; docs/IMPACT-ASSESSMENTS.md) — the third observatory on the shared
// scaffold (src/modules/observatory). This file is configuration: vocabularies, fields, the dataset's own checklist
// items and the values that follow by rule.
//
// THE RULES, in code, on every screen and in the database (migration 105):
//   * An assessment documents; it never certifies. Its existence does not show that a system is lawful, safe, fair or
//     compliant. Our own title and summary may not say so (blocking item + database trigger); the document's own
//     conclusion is only quoted, with its source.
//   * A risk or impact level is never inferred: only as the document states it, with the document as its source; a level
//     copied from the Algorithm Register's extraction blocks publication until a person checks it in the document.
//   * A planned or required assessment is not a completed one: no assessment date, level or conclusion before
//     completion; every stated status has the source that states it.
//   * The six contents (risks, affected groups, consultation, mitigation, human oversight, monitoring) are quoted with
//     their source, or "not stated in the document". Never inferred; collectors never fill them.
//   * Links to Algorithm Register entries are proposed (two signals) and confirmed by a person.
// The texts that the public will read are DRAFTS until the owner approves them (methodology.wording = 'draft').
import { defineObservatory } from '../../observatory/registry.js';
import type { CheckItem, FieldDef, FullRecord, VocabMap } from '../../observatory/types.js';
import { INITIAL_COLLECTION_BASIS } from '../review-basis.js';

export const TYPE: VocabMap = {
  algorithmic_impact: { label: 'Algorithmic or AI impact assessment', definition: 'An assessment of the impacts of an automated decision system or AI system, such as the Canadian Algorithmic Impact Assessment or a US federal AI impact assessment.' },
  fundamental_rights: { label: 'Fundamental-rights impact assessment', definition: 'An assessment of the impact of an AI system on fundamental or human rights, such as a FRIA under Article 27 of the EU AI Act or a Dutch IAMA.' },
  dpia: { label: 'Data protection impact assessment (DPIA)', definition: 'An assessment of the risks of processing personal data (for example Article 35 GDPR) for a process that uses an AI or algorithmic system.' },
  privacy_impact: { label: 'Privacy impact assessment (PIA)', definition: 'A privacy impact assessment of a system that includes an AI or algorithmic component (for example under section 208 of the US E-Government Act).' },
  equality: { label: 'Equality impact assessment', definition: 'An assessment of effects on equality and non-discrimination, such as a UK public sector equality duty analysis.' },
  human_rights: { label: 'Human-rights impact assessment' },
  ethics: { label: 'Ethics assessment', definition: 'An assessment against an ethics framework or checklist (for example DEDA or a data ethics framework).' },
  risk_assessment: { label: 'Public-sector AI risk assessment' },
  conformity: { label: 'Conformity assessment documentation', definition: 'Documentation of a conformity assessment. It records a procedure; it is not a finding that the system is safe or lawful.' },
  independent_audit: { label: 'Independent audit' },
  accountability_report: { label: 'Accountability report' },
  other: { label: 'Other assessment' },
  not_stated: { label: 'Kind not stated in the sources' },
};
export const TYPE_BASIS: VocabMap = {
  stated_by_source: { label: 'Stated by the source' },
  keyword_rule: { label: 'Keyword rule (not confirmed by a person)', definition: 'Assigned by a written keyword rule on the source text; a person has not confirmed it.' },
  person: { label: 'Classified by a person' },
};
export const FRAMEWORK: VocabMap = {
  eu_ai_act_art27: { label: 'EU AI Act, Article 27 (fundamental-rights impact assessment)' }, eu_ai_act_conformity: { label: 'EU AI Act, conformity assessment (Article 43)' },
  gdpr_art35: { label: 'GDPR, Article 35 (DPIA)' }, uk_gdpr_art35: { label: 'UK GDPR, Article 35 (DPIA)' }, ca_directive_adm: { label: 'Canada, Directive on Automated Decision-Making' },
  us_omb_ai_memo: { label: 'United States, OMB memorandum on federal AI use (AI impact assessment)' }, us_e_government_act_208: { label: 'United States, E-Government Act, section 208 (privacy impact assessment)' },
  uk_equality_duty: { label: 'United Kingdom, public sector equality duty' }, national_guidance: { label: 'National guidance or framework (not a legal duty)' }, other: { label: 'Other' },
  none_stated: { label: 'No legal framework stated' },
};
export const COMPLETION: VocabMap = {
  planned: { label: 'Planned', definition: 'The source says the assessment will be carried out. A planned assessment is not a completed one.' },
  required: { label: 'Required', definition: 'A rule requires the assessment. A required assessment is not a completed one.' },
  in_progress: { label: 'In progress', definition: 'The source says the assessment is being carried out. It is not completed.' },
  completed: { label: 'Completed (as stated by a source)', definition: 'A source cited on the record states that the assessment was completed. This does not show that the system is lawful, safe or fair.' },
  not_stated: { label: 'Completion not stated in the sources', definition: 'The sources do not say whether the assessment was completed.' },
};
export const COMPLETION_BASIS: VocabMap = { stated_by_source: { label: 'Stated by the source' }, person: { label: 'Checked by a person in the document' } };
export const AVAILABILITY: VocabMap = {
  published: { label: 'Document published', definition: 'The assessment document, or its results, is published at the address given.' },
  summary_published: { label: 'Summary published', definition: 'Only a summary of the assessment is published.' },
  referenced_not_published: { label: 'Referred to, not published', definition: 'A source refers to the assessment, but the document is not published.' },
  on_request: { label: 'Available on request', definition: 'The organisation says the document can be requested; it is not published.' },
  not_published: { label: 'Not published', definition: 'The organisation says the document is not published.' },
  not_stated: { label: 'Availability not stated', definition: 'The sources do not say whether the document is available.' },
};
export const LEVEL_BASIS: VocabMap = {
  checked_in_document: { label: 'As stated in the document (checked in the document)', definition: 'Compared word for word with the document: by a person, or by the independent source check of 24 Nov 2026 (records published by the owner\u2019s decision).' },
  register_extract: { label: 'Copied from the Algorithm Register’s extraction (not yet checked)', definition: 'The Algorithm Register read the level from the document by a written rule. A person checks it in the document before publication.' },
};
export const CONTENT: VocabMap = {
  stated: { label: 'Stated in the document', definition: 'The document addresses this; its text is quoted as published, with its source.' },
  not_stated: { label: 'Not stated in the document', definition: 'The documents consulted do not address this. This does not mean the organisation did not consider it.' },
};
export const CONTENTS = [
  { key: 'risks', label: 'Risks assessed' }, { key: 'affected_groups', label: 'Affected groups' }, { key: 'consultation', label: 'Consultation' },
  { key: 'mitigation', label: 'Mitigation measures' }, { key: 'oversight', label: 'Human oversight' }, { key: 'monitoring', label: 'Monitoring' },
] as const;
export const SECTOR: VocabMap = {
  health: { label: 'Health' }, welfare: { label: 'Welfare and social services' }, employment: { label: 'Employment' }, education: { label: 'Education' }, migration: { label: 'Migration and borders' },
  policing_justice: { label: 'Policing and justice' }, finance: { label: 'Public finance' }, tax: { label: 'Tax and customs' }, insurance: { label: 'Insurance' }, housing: { label: 'Housing' },
  public_administration: { label: 'Public administration' }, transport: { label: 'Transport' }, defence: { label: 'Defence' }, research: { label: 'Research' }, other: { label: 'Other' }, not_stated: { label: 'Not stated' },
};
export const SOURCE_TYPES: VocabMap = {
  assessment_document: { label: 'Assessment document (or its published results)' }, assessment_summary: { label: 'Published summary of the assessment' },
  official_register: { label: 'Official register or open-data record (algorithm register, open-government portal)' }, authority_publication: { label: 'Publication of the organisation' },
  regulator_publication: { label: 'Publication of a regulator or data-protection authority' }, peer_review: { label: 'Peer review or independent review' }, audit_report: { label: 'Audit report' },
  legal_text: { label: 'Law, regulation or directive' }, press: { label: 'Press' }, research: { label: 'Research' }, other: { label: 'Other' },
};
export const OFFICIAL_SOURCE_TYPES = ['assessment_document', 'assessment_summary', 'official_register', 'authority_publication', 'regulator_publication', 'peer_review', 'audit_report', 'legal_text'];
/** Source types that can establish the status of an assessment (a document, its summary, an official register entry, an audit). */
export const STATUS_SOURCE_TYPES = ['assessment_document', 'assessment_summary', 'official_register', 'authority_publication', 'regulator_publication', 'audit_report', 'peer_review'];
export const EVENT_TYPES: VocabMap = {
  required: { label: 'Assessment required' }, started: { label: 'Assessment started' }, completed: { label: 'Assessment completed' }, reviewed: { label: 'Independent review' },
  published: { label: 'Document published' }, updated: { label: 'Assessment updated' }, withdrawn: { label: 'Document withdrawn' }, other: { label: 'Other step' },
};

/** Our own words that would present an assessment as proof (the same pattern as the database trigger of migration 105). */
export const CERTIFYING = /\b(is|are|was|were|be|been|being|deemed|found|confirmed|proven|shown|declared|certified)\s+(to\s+be\s+|as\s+)?(lawful|legal|compliant|safe|fair|trustworthy|non-discriminatory)\b/i;
/** Words that say an assessment is planned or under way (a warning when the record calls it completed). */
export const PLANNED_WORDS = /\b(will be (carried out|conducted|completed|done|undertaken)|to be (carried out|conducted|completed|posted)|is being (carried out|conducted|prepared)|planned|pending|in progress|wordt uitgevoerd|voert .{0,40}\buit\b|in voorbereiding|gepland)\b/i;

const completed = (r: Record<string, any>) => r.completion_status === 'completed';
const contentFields = (): FieldDef[] => CONTENTS.flatMap((c) => [
  { name: `${c.key}_status`, label: c.label, kind: 'enum' as const, table: 'specific' as const, vocab: CONTENT, required: true, filter: true, facet: true,
    help: 'Stated in the document (quote it) or not stated in the documents consulted. Never inferred.' },
  { name: `${c.key}_text`, label: `${c.label}: text as published`, kind: 'longtext' as const, table: 'specific' as const, max: 6000, required: (r: Record<string, any>) => r[`${c.key}_status`] === 'stated' },
  { name: `${c.key}_source`, label: `${c.label}: source`, kind: 'url' as const, table: 'specific' as const, required: (r: Record<string, any>) => r[`${c.key}_status`] === 'stated' },
]);
const FIELDS: FieldDef[] = [
  { name: 'title', label: 'Title', kind: 'text', table: 'common', required: true, max: 300, help: 'The organisation, the kind of assessment and the system, e.g. "Sample agency — algorithmic impact assessment of a triage tool".' },
  { name: 'summary', label: 'Summary', kind: 'longtext', table: 'common', required: true, max: 6000, help: 'In our own words: who assessed which system, under which framework, and what the document covers. Never "the system is safe/lawful/compliant".' },
  { name: 'country', label: 'Country', kind: 'country', table: 'common', required: true, filter: true },
  { name: 'other_countries', label: 'Other countries concerned', kind: 'countries', table: 'common' },
  { name: 'jurisdiction', label: 'Region or municipality', kind: 'text', table: 'common', max: 200 },
  { name: 'date_key', label: 'Main date', kind: 'date', table: 'common', help: 'Set from the assessment date, else the publication date.' },
  { name: 'assessment_type', label: 'Kind of assessment', kind: 'enum', table: 'specific', vocab: TYPE, required: true, filter: true, facet: true },
  { name: 'type_basis', label: 'Kind: basis', kind: 'enum', table: 'specific', vocab: TYPE_BASIS, required: (r) => !!r.assessment_type && r.assessment_type !== 'not_stated' },
  { name: 'legal_framework', label: 'Legal framework', kind: 'enum', table: 'specific', vocab: FRAMEWORK, required: true, filter: true, facet: true },
  { name: 'legal_framework_detail', label: 'Legal framework (as the document names it)', kind: 'text', table: 'specific', max: 500 },
  { name: 'completion_status', label: 'Completion', kind: 'enum', table: 'specific', vocab: COMPLETION, required: true, filter: true, facet: true, help: 'Only as a source states it. A planned or required assessment is not a completed one.' },
  { name: 'completion_basis', label: 'Completion: basis', kind: 'enum', table: 'specific', vocab: COMPLETION_BASIS, required: (r) => !!r.completion_status && r.completion_status !== 'not_stated' },
  { name: 'completion_source_url', label: 'Completion: source', kind: 'url', table: 'specific', required: (r) => !!r.completion_status && r.completion_status !== 'not_stated' },
  { name: 'assessed_on', label: 'Assessment date', kind: 'date', table: 'specific', help: 'Only for a completed assessment, as the document states it.' },
  { name: 'published_on', label: 'Publication date', kind: 'date', table: 'specific' },
  { name: 'authority_name', label: 'Organisation responsible for the system', kind: 'text', table: 'specific', required: true, max: 300 },
  { name: 'authority_entity_id', label: 'Organisation (entity)', kind: 'entity', table: 'specific', entity: { role: 'authority', types: ['AUTH', 'INST', 'DEPT', 'ORG', 'CO'], nameField: 'authority_name' } },
  { name: 'author_name', label: 'Author of the assessment', kind: 'text', table: 'specific', max: 300, help: 'Only where the document names the unit or firm that wrote it.' },
  { name: 'author_entity_id', label: 'Author (entity)', kind: 'entity', table: 'specific', entity: { role: 'author', types: ['AUTH', 'INST', 'DEPT', 'ORG', 'CO'], nameField: 'author_name' } },
  { name: 'reviewer_name', label: 'Independent reviewer', kind: 'text', table: 'specific', max: 300, help: 'Only where a source names the reviewer (peer review, external audit).' },
  { name: 'reviewer_entity_id', label: 'Independent reviewer (entity)', kind: 'entity', table: 'specific', entity: { role: 'independent_reviewer', types: ['AUTH', 'INST', 'DEPT', 'ORG', 'CO'], nameField: 'reviewer_name' } },
  { name: 'reviewer_source_url', label: 'Independent reviewer: source', kind: 'url', table: 'specific', required: (r) => !!r.reviewer_name },
  { name: 'ai_system_name', label: 'System assessed (as named)', kind: 'text', table: 'specific', max: 300 },
  { name: 'ai_system_entity_id', label: 'System assessed (entity)', kind: 'entity', table: 'specific', entity: { role: 'ai_system', types: ['SYS', 'MOD'], nameField: 'ai_system_name' } },
  { name: 'document_title', label: 'Document title', kind: 'text', table: 'specific', max: 600 },
  { name: 'document_url', label: 'Document address', kind: 'url', table: 'specific', visibility: 'identity', required: (r) => ['published', 'summary_published'].includes(r.document_availability) },
  { name: 'document_availability', label: 'Public availability', kind: 'enum', table: 'specific', vocab: AVAILABILITY, required: true, filter: true, facet: true },
  { name: 'document_language', label: 'Language of the document', kind: 'text', table: 'specific', max: 12 },
  { name: 'risk_level_stated', label: 'Risk or impact level (as stated)', kind: 'text', table: 'specific', max: 200, help: 'Verbatim from the document. Never computed from answers or inferred.' },
  { name: 'risk_level_scheme', label: 'Scale of the level', kind: 'text', table: 'specific', max: 200 },
  { name: 'risk_level_source', label: 'Level: source', kind: 'url', table: 'specific', required: (r) => !!r.risk_level_stated },
  { name: 'risk_level_basis', label: 'Level: basis', kind: 'enum', table: 'specific', vocab: LEVEL_BASIS, required: (r) => !!r.risk_level_stated },
  { name: 'conclusion_stated', label: 'Conclusion (quoted from the document)', kind: 'longtext', table: 'specific', visibility: { subset: "x.completion_status = 'completed'", label: 'completed (as a source states)' }, max: 4000, help: 'The document’s own words, in quotation. Not our assessment.' },
  { name: 'conclusion_source', label: 'Conclusion: source', kind: 'url', table: 'specific', required: (r) => !!r.conclusion_stated },
  ...contentFields(),
  { name: 'sector', label: 'Sector', kind: 'enum', table: 'specific', vocab: SECTOR, required: true, filter: true, facet: true },
  { name: 'status_as_of', label: 'Status as of', kind: 'date', table: 'specific', required: true, help: 'The date on which a source last confirmed the completion status and availability.' },
  { name: 'selection_basis', label: 'Selection rule (internal)', kind: 'text', table: 'specific', public: false, max: 1000 },
];

const inSources = (r: FullRecord, url: unknown) => typeof url === 'string' && r.sources.some((s) => s.url === url);
/** Words that say the assessment was completed (a warning when the record does not say so). */
const DONE_WORDS = /\b(was|were|has been|have been) (completed|carried out|conducted|undertaken|signed off)\b|\buitgevoerd\b/i;

function checklist(r: FullRecord): CheckItem[] {
  const own = `${r.title ?? ''} ${r.summary ?? ''}`;
  const done = completed(r);
  const statusSource = r.sources.some((x) => (x.role === 'establishes_status' || x.role === 'official_decision') && STATUS_SOURCE_TYPES.includes(x.source_type ?? ''));
  const items: CheckItem[] = [
    { id: 'not_certification', ok: !CERTIFYING.test(own), blocking: true,
      text: !CERTIFYING.test(own) ? 'The title and summary do not present the assessment as proof that the system is lawful, safe or fair' : 'An assessment is not proof: the title or summary says the system is lawful, compliant, safe or fair',
      hint: 'Describe what was assessed. Quote the document’s own conclusion under "Conclusion (quoted from the document)", with its source.' },
    { id: 'planned_not_completed', ok: done || (!r.assessed_on && !r.risk_level_stated && !r.conclusion_stated), blocking: true,
      text: done || (!r.assessed_on && !r.risk_level_stated && !r.conclusion_stated) ? 'No results recorded for an assessment that is not stated as completed' : 'A planned or required assessment is not a completed one: an assessment date, a level or a conclusion is recorded without a source stating completion' },
    { id: 'status_source', ok: statusSource, blocking: true, text: statusSource ? 'The status has its source' : 'No assessment document, summary, register entry or official publication is marked as establishing the status',
      hint: 'Mark the document (or the register entry that states the assessment) as "establishes the status".' },
    { id: 'completion_source', ok: r.completion_status === 'not_stated' || inSources(r, r.completion_source_url), blocking: true,
      text: r.completion_status === 'not_stated' ? 'Completion not stated (shown as such)' : inSources(r, r.completion_source_url) ? 'The completion status has its source' : 'The completion status needs a source, cited on the record, that states it' },
    { id: 'risk_level', ok: !r.risk_level_stated || (r.risk_level_basis === 'checked_in_document' && inSources(r, r.risk_level_source)), blocking: true,
      text: !r.risk_level_stated ? 'No level recorded (none is ever inferred)' : r.risk_level_basis !== 'checked_in_document' ? 'The level was copied from the Algorithm Register’s extraction: check it in the document' : inSources(r, r.risk_level_source) ? 'The level is as stated in the document, with its source' : 'The level needs the document as a source cited on the record',
      hint: 'Open the document, compare the level verbatim and set the basis to "as stated in the document". Never compute a level from questionnaire answers.' },
    { id: 'conclusion_source', ok: !r.conclusion_stated || inSources(r, r.conclusion_source), blocking: true,
      text: !r.conclusion_stated ? 'No conclusion quoted' : inSources(r, r.conclusion_source) ? 'The conclusion is quoted with its source' : 'A quoted conclusion needs its source, cited on the record' },
    { id: 'document_source', ok: !r.document_url || inSources(r, r.document_url), blocking: true,
      text: !r.document_url ? 'No document address recorded' : inSources(r, r.document_url) ? 'The document is among the sources' : 'The document address must be one of the record’s sources' },
    { id: 'reviewer_rule', ok: !r.reviewer_name || inSources(r, r.reviewer_source_url), blocking: true,
      text: !r.reviewer_name ? 'No independent reviewer recorded' : inSources(r, r.reviewer_source_url) ? 'The independent reviewer has its source' : 'An independent reviewer needs a source, cited on the record, that names them' },
  ];
  for (const c of CONTENTS) {
    if (r[`${c.key}_status`] === 'stated') items.push({ id: `content_${c.key}`, ok: !!r[`${c.key}_text`] && inSources(r, r[`${c.key}_source`]), blocking: true,
      text: r[`${c.key}_text`] && inSources(r, r[`${c.key}_source`]) ? `${c.label}: quoted with its source` : `${c.label}: stated contents are quoted as published, from a source cited on the record` });
  }
  if (r.type_basis === 'keyword_rule') items.push({ id: 'type_rule', ok: false, warn: true, text: 'The kind of assessment was assigned by a keyword rule', hint: 'Confirm it from the document and set the basis to "classified by a person" or "stated by the source".' });
  if (done && PLANNED_WORDS.test(own)) items.push({ id: 'planned_wording', ok: false, warn: true, text: 'The record says "completed" but the title or summary speaks of a planned or ongoing assessment', hint: 'A planned assessment is not a completed one: check the status in the source.' });
  if (!done && DONE_WORDS.test(own)) items.push({ id: 'done_wording', ok: false, warn: true, text: 'The summary says the assessment was carried out, but the completion status does not say so', hint: 'Record "completed" only with the source that states it, or reword the summary.' });
  items.push({ id: 'notes', ok: true, text: `Shown publicly with the notes: "An assessment documents what an organisation examined; it does not show that the system is lawful, safe or fair."${done ? '' : ' "Not stated as completed."'}` });
  return items;
}

/** What follows by rule (applied before every write). Never fills a level, a conclusion, a content item or a completion. */
function normalise(r: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  if (r.assessed_on || r.published_on) out.date_key = r.assessed_on ?? r.published_on;
  if (!r.completion_status) out.completion_status = 'not_stated';
  if (!r.document_availability) out.document_availability = 'not_stated';
  return out;
}

export const IMPACT_ASSESSMENTS = defineObservatory({
  dataset: 'impact-assessments', recordType: 'ia_assessments', prefix: 'IA', label: 'Impact assessment', plural: 'Impact Assessments', apiPath: '/v1/impact-assessments', slug: 'impact-assessments', area: 'observatories',
  fields: FIELDS, sourceTypes: SOURCE_TYPES, officialSourceTypes: OFFICIAL_SOURCE_TYPES, eventTypes: EVENT_TYPES, statusField: 'completion_status',
  checklist, normalise,
  searchText: (r) => [r.authority_name, r.author_name, r.reviewer_name, r.ai_system_name, r.legal_framework_detail, r.document_title, r.risk_level_stated].filter(Boolean).join(' '),
  card: (r) => ({ assessment_type: r.assessment_type ?? null, type_label: TYPE[r.assessment_type]?.label ?? null, authority: r.authority_name ?? null, system: r.ai_system_name ?? null,
    completion_status: r.completion_status ?? null, document_availability: r.document_availability ?? null, not_completed: r.completion_status !== 'completed', not_proof: true }),
  keywords: [],   // the selection rules are in seed.ts (Algorithm Register) and collect.ts (Canada's AIA collection)
  staleAfterDays: 365,
  sorts: { published: 'x.published_on', assessed: 'x.assessed_on', authority: 'lower(x.authority_name)', type: 'x.assessment_type', completion: 'x.completion_status' },
  methodology: {
    wording: 'approved',   // owner's instruction of 18 Nov 2026, evening (DECISIONS.md, Procurement decisions, item 1); listed by migration 125
    rules: [
      { id: 'not_proof', text: 'An impact assessment documents what an organisation examined. Its existence does not show that a system is lawful, safe, fair or compliant, and the registry never says so. Where a document reaches a conclusion, it is quoted with its source.' },
      { id: 'level_not_inferred', text: 'A risk or impact level is shown only as the document states it, with the document as its source. It is never computed from questionnaire answers or inferred from other facts.' },
      { id: 'planned_not_completed', text: 'A planned or required assessment is not a completed one. An assessment is shown as completed only where a source cited on the record states it; an assessment date, a level and a conclusion are shown only for completed assessments.' },
      { id: 'contents', text: 'Risks assessed, affected groups, consultation, mitigation, human oversight and monitoring are quoted as the document states them, with their source, or marked "not stated in the document". They are never inferred. "Not stated" describes the document, not what the organisation did.' },
      { id: 'links', text: 'Links to systems in the Algorithm Register are proposed by written rules that need two signals (for example the same organisation and the same document) and are shown only after a person confirms them.' },
      { id: 'selection', text: 'Candidates come from free public sources only — algorithm registers that state assessments and open-government portals that publish them — found by written collection and search rules. Every candidate is checked against its sources before it is published; nothing is published automatically.' },
      { id: 'review_basis', wording: 'draft', text: INITIAL_COLLECTION_BASIS },
    ],
    limitations: ['It is not a complete list of AI impact assessments. Most assessments are not published; many registers only say that one exists.',
      'A country or organisation with more records is not necessarily one that assesses more: it may publish more of its assessments, or publish them in the places we read.',
      'The registry describes documents. It does not evaluate their quality, and it does not verify that the measures they describe were taken.'],
  },
});
