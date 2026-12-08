// AI System Evaluation & Audit Observatory (brief §4.7; M3.13; docs/EVALUATIONS.md) — the fourth observatory on the
// shared scaffold (src/modules/observatory). This file is configuration: vocabularies, fields, the dataset's own
// checklist items and the values that follow by rule.
//
// THE RULES, in code, on every screen and in the database (migration 120):
//   * A result applies only to the version, configuration and date tested. No result, finding or stated outcome until
//     the record says, for each of the three, what the report states or that it does not state it; every record is shown
//     with that scope.
//   * A pass/fail, score or rating is never inferred: only as the report states it, verbatim, with its source, checked by
//     a person. Our own words never report one that is not stated.
//   * Who performed the evaluation and whether it is independent are stated with a source, never assumed; collectors and
//     the seed never fill them.
//   * An evaluation by the developer of the system is labelled "self-reported by the developer" (by rule and by the
//     database); a self-report is never "independent".
//   * Our own text never says a system "is safe / secure / compliant / lawful / fair" (blocking item + database trigger).
//   * Contents (methodology, benchmark, sample, population, task, groups, results, findings, limitations, statistical
//     uncertainty, replication) are quoted with their source, or "not stated in the report". Results are never re-computed
//     or compared across reports: incompatible metrics are never compared.
//   * Links to Algorithm Register entries and impact assessments are proposed (two signals) and confirmed by a person.
// The public texts are approved by the owner's instruction of 18 Nov 2026, evening (DECISIONS.md, Procurement decisions,
// item 1); listed by migration 130 (methodology.wording = 'approved').
import { defineObservatory } from '../../observatory/registry.js';
import type { CheckItem, FieldDef, FullRecord, VocabMap } from '../../observatory/types.js';
import { INITIAL_COLLECTION_BASIS } from '../review-basis.js';

export const TYPE: VocabMap = {
  pre_deployment_test: { label: 'Pre-deployment test', definition: 'A test of a system or model before its release or deployment, for example by an AI safety or security institute with access given by the developer.' },
  post_deployment_test: { label: 'Test of a system in use', definition: 'A test of a system or model after it was released or deployed.' },
  audit: { label: 'Audit', definition: 'An audit of a system or of its use, for example by a public auditor, a regulator or an audit firm.' },
  peer_review: { label: 'Peer review of a system', definition: 'A review of a system by qualified experts, for example a peer review required by Canada’s Directive on Automated Decision-Making.' },
  red_teaming: { label: 'Red-teaming exercise' },
  benchmark_study: { label: 'Benchmark study', definition: 'Results on a named benchmark or test set, as published.' },
  conformity_test: { label: 'Conformity or certification test', definition: 'A test against a standard or a certification scheme. It records a procedure; it is not a finding that the system is safe or lawful.' },
  research_study: { label: 'Research study' },
  regulatory_test: { label: 'Test by a regulator', definition: 'A test carried out by a regulator or supervisory authority, for example in an investigation.' },
  other: { label: 'Other evaluation' },
  not_stated: { label: 'Kind not stated in the sources' },
};
export const BASIS: VocabMap = {
  stated_by_source: { label: 'Stated by the source' },
  keyword_rule: { label: 'Keyword rule (not confirmed by a person)', definition: 'Assigned by a written keyword rule on the source text; a person has not confirmed it.' },
  person: { label: 'Classified by a person' },
};
export const CATEGORY: VocabMap = {
  bias_fairness: { label: 'Bias and fairness' }, disparate_performance: { label: 'Disparate performance across groups' }, robustness: { label: 'Robustness' },
  explainability: { label: 'Explainability and transparency' }, safety: { label: 'Safety' }, security: { label: 'Security and misuse (including cyber capabilities)' },
  privacy: { label: 'Privacy' }, reliability: { label: 'Reliability and accuracy' }, accessibility: { label: 'Accessibility' }, human_oversight: { label: 'Human oversight' },
  sector_performance: { label: 'Performance in a sector' }, other: { label: 'Other' }, not_stated: { label: 'Not stated' },
};
export const SYSTEM_KIND: VocabMap = {
  ai_model: { label: 'AI model', definition: 'A model, such as a general-purpose language model, as released by its developer.' },
  ai_system: { label: 'AI system or product' },
  public_sector_algorithm: { label: 'Algorithmic system used by a public body', definition: 'A system listed in an algorithm register or used by a public body.' },
  not_stated: { label: 'Not stated' },
};
export const SCOPE: VocabMap = {
  stated: { label: 'Stated in the report', definition: 'Quoted as the report states it, with its source. A result applies only to this.' },
  not_stated: { label: 'Not stated in the report', definition: 'The report does not state it. Results cannot be assumed to apply to other versions, configurations or dates.' },
};
export const EVALUATOR_KIND: VocabMap = {
  ai_safety_institute: { label: 'AI safety or security institute' }, regulator: { label: 'Regulator or supervisory authority' }, public_auditor: { label: 'Public auditor (court of audit, audit office)' },
  public_body: { label: 'Other public body' }, independent_auditor: { label: 'Audit firm or independent auditor' }, academic: { label: 'Researchers (university or research institute)' },
  standards_body: { label: 'Standards or testing body' }, civil_society: { label: 'Civil society organisation' },
  developer: { label: 'The developer of the system', definition: 'The organisation that developed the system evaluated it: a self-reported evaluation.' }, other: { label: 'Other' },
};
export const EVALUATOR_BASIS: VocabMap = { stated_by_source: { label: 'Stated by the source' }, person: { label: 'Checked by a person in the report' } };
export const INDEPENDENCE: VocabMap = {
  independent_stated: { label: 'Independent (as stated by a source)', definition: 'A source cited on the record states that the evaluator is independent of the developer and of the organisation using the system.' },
  commissioned: { label: 'Commissioned by the developer or the user', definition: 'A source states that the evaluation was commissioned or paid for by the developer or by the organisation using the system.' },
  joint_with_developer: { label: 'Carried out with the developer', definition: 'A source states that the developer took part, for example by giving access to the model or reviewing the results.' },
  self_reported_by_developer: { label: 'Self-reported by the developer', definition: 'The developer of the system evaluated it and published the results. A self-reported evaluation is not an independent one.' },
  internal_to_deployer: { label: 'Internal to the organisation using the system', definition: 'The organisation that uses the system evaluated it (for example its internal audit).' },
  not_stated: { label: 'Independence not stated', definition: 'The sources do not say whether the evaluator is independent. It is not assumed.' },
};
export const AVAILABILITY: VocabMap = {
  published: { label: 'Report published', definition: 'The evaluation report, or its results, is published at the address given.' },
  summary_published: { label: 'Summary published', definition: 'Only a summary of the evaluation is published.' },
  referenced_not_published: { label: 'Referred to, not published', definition: 'A source refers to the evaluation, but the report is not published.' },
  on_request: { label: 'Available on request' }, not_published: { label: 'Not published' },
  not_stated: { label: 'Availability not stated' },
};
export const OUTCOME_BASIS: VocabMap = { checked_in_document: { label: 'As stated in the report (checked by a person)' } };
export const CONTENT: VocabMap = {
  stated: { label: 'Stated in the report', definition: 'The report addresses this; its text is quoted as published, with its source.' },
  not_stated: { label: 'Not stated in the report', definition: 'The reports consulted do not address this. This does not mean the evaluator did not consider it.' },
};
export const CONTENTS = [
  { key: 'methodology', label: 'Methodology' }, { key: 'benchmark', label: 'Benchmark or test set' }, { key: 'sample', label: 'Sample' }, { key: 'population', label: 'Population' },
  { key: 'task', label: 'Task' }, { key: 'groups', label: 'Groups and fairness dimensions' }, { key: 'results', label: 'Results (performance, safety, robustness, transparency measures)' },
  { key: 'findings', label: 'Main findings' }, { key: 'limitations', label: 'Limitations' }, { key: 'uncertainty', label: 'Statistical uncertainty' }, { key: 'replication', label: 'Replication' },
] as const;
export const SECTOR: VocabMap = {
  health: { label: 'Health' }, welfare: { label: 'Welfare and social services' }, employment: { label: 'Employment' }, education: { label: 'Education' }, migration: { label: 'Migration and borders' },
  policing_justice: { label: 'Policing and justice' }, finance: { label: 'Public finance' }, tax: { label: 'Tax and customs' }, insurance: { label: 'Insurance' }, housing: { label: 'Housing' },
  public_administration: { label: 'Public administration' }, transport: { label: 'Transport' }, defence: { label: 'Defence' }, research: { label: 'Research' },
  general_purpose: { label: 'General-purpose (not one sector)' }, other: { label: 'Other' }, not_stated: { label: 'Not stated' },
};
export const SOURCE_TYPES: VocabMap = {
  evaluation_report: { label: 'Evaluation, test or audit report' }, evaluation_summary: { label: 'Published summary of the evaluation' },
  official_register: { label: 'Official register or open-data record (algorithm register, inventory)' }, authority_publication: { label: 'Publication of a public body' },
  regulator_publication: { label: 'Publication of a regulator or supervisory authority' }, audit_report: { label: 'Report of a public auditor' }, peer_review: { label: 'Peer review report' },
  benchmark_publication: { label: 'Benchmark results published by a public body or testing programme' }, research_paper: { label: 'Research paper' },
  developer_publication: { label: 'Publication of the developer (model card, system card, technical report)', definition: 'A self-report: the developer describes its own evaluation.' },
  press: { label: 'Press' }, other: { label: 'Other' },
};
/** Primary sources of an evaluation (the report itself, its publisher, a register entry, an auditor, a research paper). */
export const OFFICIAL_SOURCE_TYPES = ['evaluation_report', 'evaluation_summary', 'official_register', 'authority_publication', 'regulator_publication', 'audit_report', 'peer_review', 'benchmark_publication', 'research_paper', 'developer_publication'];
/** Source types that can establish that an evaluation exists and what it is. */
export const STATUS_SOURCE_TYPES = OFFICIAL_SOURCE_TYPES;
export const EVENT_TYPES: VocabMap = {
  tested: { label: 'Tested' }, published: { label: 'Report published' }, updated: { label: 'Report updated' }, replicated: { label: 'Replicated or re-tested' },
  responded: { label: 'Response of the developer or user' }, withdrawn: { label: 'Report withdrawn' }, other: { label: 'Other step' },
};

/** Our own words that would certify a system (the same pattern as the database trigger of migration 120). */
export const CERTIFYING = /\b(is|are|was|were|be|been|being|deemed|found|confirmed|proven|shown|declared|certified|rated|judged)\s+(to\s+be\s+|as\s+)?(safe|secure|compliant|lawful|legal|fair|unbiased|bias-free|trustworthy|non-discriminatory)\b/i;
/** Our own words that report a pass/fail, a score or a rating (blocking when the report's outcome is not recorded). */
export const OUTCOME_WORDS = /\b(passed|failed|fails|passes|scored|scores? of|rated|rating of|graded|grade of)\b/i;
/** Our own words that compare (a warning: a comparison states the metric, population, task and context). */
export const COMPARING = /\b(outperform\w*|better than|worse than|more accurate than|less accurate than|ranks?|ranked|compared with|compared to|than other (models|systems))\b/i;
/** Broad quality words in our own text (a warning: quote the report instead). */
export const QUALITY_WORDS = /\b(is|are|was|were|found|shown)\s+(to\s+be\s+)?(robust|accurate|reliable|unreliable|inaccurate)\b/i;

const sameName = (a: unknown, b: unknown) => typeof a === 'string' && typeof b === 'string' && a.trim() !== '' && a.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim() === b.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
/** Whether the record, by rule, is a self-report of the developer (evaluator of kind developer, or the same organisation). */
export const isSelfReport = (r: Record<string, any>) => r.evaluator_kind === 'developer' || (!!r.evaluator_entity_id && r.evaluator_entity_id === r.developer_entity_id) || sameName(r.evaluator_name, r.developer_name);
const hasResult = (r: Record<string, any>) => !!r.outcome_stated || r.results_status === 'stated' || r.findings_status === 'stated';

const contentFields = (): FieldDef[] => CONTENTS.flatMap((c) => [
  { name: `${c.key}_status`, label: c.label, kind: 'enum' as const, table: 'specific' as const, vocab: CONTENT, required: true, filter: c.key === 'groups' || c.key === 'uncertainty', facet: c.key === 'groups' || c.key === 'uncertainty',
    help: 'Stated in the report (quote it) or not stated in the reports consulted. Never inferred.' },
  { name: `${c.key}_text`, label: `${c.label}: text as published`, kind: 'longtext' as const, table: 'specific' as const, max: 6000, required: (r: Record<string, any>) => r[`${c.key}_status`] === 'stated' },
  { name: `${c.key}_source`, label: `${c.label}: source`, kind: 'url' as const, table: 'specific' as const, required: (r: Record<string, any>) => r[`${c.key}_status`] === 'stated' },
]);
const scopeFields = (key: 'version' | 'configuration', label: string, help: string): FieldDef[] => [
  { name: `${key}_status`, label: `${label}: stated?`, kind: 'enum', table: 'specific', vocab: SCOPE, required: true, filter: true, facet: true, help },
  { name: `${key}_tested`, label, kind: 'text', table: 'specific', max: 1000, required: (r) => r[`${key}_status`] === 'stated' },
  { name: `${key}_source`, label: `${label}: source`, kind: 'url', table: 'specific', required: (r) => r[`${key}_status`] === 'stated' },
];
const FIELDS: FieldDef[] = [
  { name: 'title', label: 'Title', kind: 'text', table: 'common', required: true, max: 300, help: 'The evaluator, the kind of evaluation and the system, e.g. "Sample institute — pre-deployment test of a sample model, version 1.0".' },
  { name: 'summary', label: 'Summary', kind: 'longtext', table: 'common', required: true, max: 6000,
    help: 'In our own words: who evaluated which version of which system, how, when and what the report covers. Never "the system is safe/compliant/fair", never a pass/fail or a score the report does not state, never a comparison without metric, population, task and context.' },
  { name: 'country', label: 'Country of the evaluator', kind: 'country', table: 'common', required: true, filter: true, help: 'The country of the evaluator or publishing body (INT for international bodies).' },
  { name: 'other_countries', label: 'Other countries concerned', kind: 'countries', table: 'common' },
  { name: 'jurisdiction', label: 'Region or municipality', kind: 'text', table: 'common', max: 200 },
  { name: 'date_key', label: 'Main date', kind: 'date', table: 'common', help: 'Set from the end of the test period, else its start, else the publication date.' },
  { name: 'evaluation_type', label: 'Kind of evaluation', kind: 'enum', table: 'specific', vocab: TYPE, required: true, filter: true, facet: true },
  { name: 'type_basis', label: 'Kind: basis', kind: 'enum', table: 'specific', vocab: BASIS, required: (r) => !!r.evaluation_type && r.evaluation_type !== 'not_stated' },
  { name: 'category', label: 'Main category', kind: 'enum', table: 'specific', vocab: CATEGORY, required: true, filter: true, facet: true },
  { name: 'category_basis', label: 'Category: basis', kind: 'enum', table: 'specific', vocab: BASIS, required: (r) => !!r.category && r.category !== 'not_stated' },
  { name: 'other_categories', label: 'Other categories', kind: 'list', table: 'specific', help: `Codes from the category list: ${Object.keys(CATEGORY).filter((k) => !['other', 'not_stated'].includes(k)).join(', ')}.` },
  { name: 'system_name', label: 'System or model evaluated (as named)', kind: 'text', table: 'specific', required: true, max: 300 },
  { name: 'system_entity_id', label: 'System or model (entity)', kind: 'entity', table: 'specific', entity: { role: 'ai_system', types: ['SYS', 'MOD'], nameField: 'system_name' } },
  { name: 'system_kind', label: 'Kind of system', kind: 'enum', table: 'specific', vocab: SYSTEM_KIND, required: true, filter: true, facet: true },
  { name: 'developer_name', label: 'Developer (as a source names it)', kind: 'text', table: 'specific', max: 300 },
  { name: 'developer_entity_id', label: 'Developer (entity)', kind: 'entity', table: 'specific', entity: { role: 'developer', types: ['CO', 'ORG', 'INST', 'AUTH', 'DEPT'], nameField: 'developer_name' } },
  { name: 'developer_source', label: 'Developer: source', kind: 'url', table: 'specific', required: (r) => !!r.developer_name },
  { name: 'deployer_name', label: 'Organisation using the system', kind: 'text', table: 'specific', max: 300, help: 'Where the evaluation concerns a system used by a public body or another organisation.' },
  { name: 'deployer_entity_id', label: 'Organisation using the system (entity)', kind: 'entity', table: 'specific', entity: { role: 'deployer', types: ['AUTH', 'INST', 'DEPT', 'ORG', 'CO'], nameField: 'deployer_name' } },
  ...scopeFields('version', 'Version tested', 'The model or system version as the report states it. A result applies only to the version tested.'),
  ...scopeFields('configuration', 'Configuration tested', 'Settings, access, mitigations and context as the report states them. A result applies only to the configuration tested.'),
  { name: 'tested_status', label: 'Test period: stated?', kind: 'enum', table: 'specific', vocab: SCOPE, required: true, filter: true, facet: true, help: 'When the test was carried out, as the report states it. A result applies only to the date tested.' },
  { name: 'tested_from', label: 'Tested from', kind: 'date', table: 'specific', required: (r) => r.tested_status === 'stated' && !r.tested_to },
  { name: 'tested_to', label: 'Tested until', kind: 'date', table: 'specific' },
  { name: 'tested_source', label: 'Test period: source', kind: 'url', table: 'specific', required: (r) => r.tested_status === 'stated' },
  { name: 'evaluator_name', label: 'Evaluator', kind: 'text', table: 'specific', required: true, max: 300, help: 'Who performed the evaluation, as a source states it. Never assumed from the publisher or the address.' },
  { name: 'evaluator_entity_id', label: 'Evaluator (entity)', kind: 'entity', table: 'specific', entity: { role: 'evaluator', types: ['AUTH', 'INST', 'DEPT', 'ORG', 'CO'], nameField: 'evaluator_name' } },
  { name: 'evaluator_kind', label: 'Kind of evaluator', kind: 'enum', table: 'specific', vocab: EVALUATOR_KIND, required: true, filter: true, facet: true },
  { name: 'evaluator_source', label: 'Evaluator: source', kind: 'url', table: 'specific', required: (r) => !!(r.evaluator_name || r.evaluator_kind) },
  { name: 'evaluator_basis', label: 'Evaluator: basis', kind: 'enum', table: 'specific', vocab: EVALUATOR_BASIS, required: (r) => !!r.evaluator_name },
  { name: 'independence', label: 'Independence', kind: 'enum', table: 'specific', vocab: INDEPENDENCE, required: true, filter: true, facet: true, help: 'Only as a source states it. An evaluation by the developer is self-reported.' },
  { name: 'independence_text', label: 'Independence: as the source states it', kind: 'longtext', table: 'specific', max: 2000 },
  { name: 'independence_source', label: 'Independence: source', kind: 'url', table: 'specific', required: (r) => !!r.independence && r.independence !== 'not_stated' },
  { name: 'publisher_name', label: 'Publisher of the report', kind: 'text', table: 'specific', max: 300 },
  { name: 'publisher_entity_id', label: 'Publisher (entity)', kind: 'entity', table: 'specific', entity: { role: 'publisher', types: ['AUTH', 'INST', 'DEPT', 'ORG', 'CO'], nameField: 'publisher_name' } },
  { name: 'published_on', label: 'Publication date', kind: 'date', table: 'specific' },
  { name: 'report_title', label: 'Report title', kind: 'text', table: 'specific', max: 600 },
  { name: 'report_url', label: 'Report address', kind: 'url', table: 'specific', visibility: 'identity', required: (r) => ['published', 'summary_published'].includes(r.report_availability) },
  { name: 'report_availability', label: 'Public availability', kind: 'enum', table: 'specific', vocab: AVAILABILITY, required: true, filter: true, facet: true },
  { name: 'report_language', label: 'Language of the report', kind: 'text', table: 'specific', max: 12 },
  { name: 'outcome_stated', label: 'Pass/fail, score or rating (as stated)', kind: 'text', table: 'specific', visibility: { subset: "x.report_availability IN ('published', 'summary_published')", label: 'whose report or summary is published' }, max: 500, help: 'Verbatim from the report, only where the report states one. Never computed, never inferred.' },
  { name: 'outcome_scheme', label: 'Scale or threshold of the outcome', kind: 'text', table: 'specific', visibility: { subset: "x.report_availability IN ('published', 'summary_published')", label: 'whose report or summary is published' }, max: 300 },
  { name: 'outcome_source', label: 'Outcome: source', kind: 'url', table: 'specific', required: (r) => !!r.outcome_stated },
  { name: 'outcome_basis', label: 'Outcome: basis', kind: 'enum', table: 'specific', vocab: OUTCOME_BASIS, required: (r) => !!r.outcome_stated },
  ...contentFields(),
  { name: 'sector', label: 'Sector', kind: 'enum', table: 'specific', vocab: SECTOR, required: true, filter: true, facet: true },
  { name: 'status_as_of', label: 'Status as of', kind: 'date', table: 'specific', required: true, help: 'The date on which a source last confirmed the report and its availability.' },
  { name: 'selection_basis', label: 'Selection rule (internal)', kind: 'text', table: 'specific', public: false, max: 1000 },
];

const inSources = (r: FullRecord, url: unknown) => typeof url === 'string' && r.sources.some((s) => s.url === url);
const SCOPES = [{ key: 'version', label: 'version', src: 'version_source' }, { key: 'configuration', label: 'configuration', src: 'configuration_source' }, { key: 'tested', label: 'test period', src: 'tested_source' }] as const;

/** The scope sentence shown with every record (public note and checklist). */
export function scopeNote(r: Record<string, any>) {
  const v = r.version_status === 'stated' ? `version ${r.version_tested}` : 'a version not stated in the report';
  const c = r.configuration_status === 'stated' ? `configuration: ${r.configuration_tested}` : 'a configuration not stated in the report';
  const t = r.tested_status === 'stated' ? `tested ${[r.tested_from, r.tested_to].filter(Boolean).join(' to ')}` : 'test date not stated in the report';
  return `This result applies only to the version, configuration and date tested (${v}; ${c}; ${t}).`;
}

function checklist(r: FullRecord): CheckItem[] {
  const own = `${r.title ?? ''} ${r.summary ?? ''}`;
  const result = hasResult(r);
  const self = isSelfReport(r);
  const statusSource = r.sources.some((x) => (x.role === 'establishes_status' || x.role === 'official_decision') && STATUS_SOURCE_TYPES.includes(x.source_type ?? ''));
  const badCats = (Array.isArray(r.other_categories) ? r.other_categories : []).filter((c: string) => !(c in CATEGORY));
  const scopeOpen = SCOPES.filter((s) => !r[`${s.key}_status`]);
  const scopeUnsourced = SCOPES.filter((s) => r[`${s.key}_status`] === 'stated' && !inSources(r, r[s.src]));
  const items: CheckItem[] = [
    { id: 'not_certification', ok: !CERTIFYING.test(own), blocking: true,
      text: !CERTIFYING.test(own) ? 'The title and summary do not say that the system is safe, secure, compliant, lawful or fair' : 'Our own words say that the system is safe, secure, compliant, lawful or fair',
      hint: 'Describe what was tested. Quote the report’s own findings under "Main findings", with its source.' },
    { id: 'no_inferred_outcome', ok: !!r.outcome_stated || !OUTCOME_WORDS.test(own), blocking: true,
      text: r.outcome_stated || !OUTCOME_WORDS.test(own) ? 'No pass/fail, score or rating in our own words beyond what the report states' : 'The title or summary reports a pass/fail, a score or a rating, but no outcome stated by the report is recorded',
      hint: 'Record the outcome verbatim under "Pass/fail, score or rating (as stated)" with the report as its source, or remove it from the summary.' },
    { id: 'scope_answered', ok: !result || !scopeOpen.length, blocking: true,
      text: !result ? 'No result recorded yet' : !scopeOpen.length ? 'The version, configuration and date tested are recorded (stated or not stated)' : `A result applies only to the version, configuration and date tested: say whether the report states the ${scopeOpen.map((s) => s.label).join(', ')}` },
    { id: 'scope_sources', ok: !scopeUnsourced.length, blocking: true,
      text: !scopeUnsourced.length ? 'Each stated version, configuration and date has its source on the record' : `The stated ${scopeUnsourced.map((s) => s.label).join(', ')} needs its source, cited on the record` },
    { id: 'status_source', ok: statusSource, blocking: true, text: statusSource ? 'The evaluation has its source' : 'No report, register entry or publication is marked as establishing the evaluation',
      hint: 'Mark the report (or the register entry that refers to it) as "establishes the status".' },
    { id: 'evaluator_source', ok: !(r.evaluator_name || r.evaluator_kind) || inSources(r, r.evaluator_source), blocking: true,
      text: !(r.evaluator_name || r.evaluator_kind) ? 'Evaluator not yet recorded (never assumed)' : inSources(r, r.evaluator_source) ? 'The evaluator has its source' : 'Who performed the evaluation needs a source, cited on the record, that says so' },
    { id: 'independence_source', ok: !r.independence || r.independence === 'not_stated' || inSources(r, r.independence_source), blocking: true,
      text: !r.independence || r.independence === 'not_stated' ? 'Independence not stated (shown as such; never assumed)' : inSources(r, r.independence_source) ? 'The independence has its source' : 'Independence needs a source, cited on the record, that states it' },
    { id: 'self_report', ok: !self || r.independence === 'self_reported_by_developer', blocking: true,
      text: !self ? 'Not an evaluation by the developer' : r.independence === 'self_reported_by_developer' ? 'Self-reported by the developer (labelled as such)' : 'The evaluator is the developer: the evaluation must be labelled "self-reported by the developer"' },
    { id: 'outcome', ok: !r.outcome_stated || (r.outcome_basis === 'checked_in_document' && inSources(r, r.outcome_source)), blocking: true,
      text: !r.outcome_stated ? 'No pass/fail, score or rating recorded (none is ever inferred)' : inSources(r, r.outcome_source) ? 'The outcome is as stated in the report, with its source' : 'The outcome needs the report as a source cited on the record',
      hint: 'Copy the outcome verbatim from the report. Never compute a score or a pass/fail from the results.' },
    { id: 'developer_source', ok: !r.developer_name || inSources(r, r.developer_source), blocking: true,
      text: !r.developer_name ? 'No developer recorded' : inSources(r, r.developer_source) ? 'The developer has its source' : 'The developer needs a source, cited on the record, that names it' },
    { id: 'report_source', ok: !r.report_url || inSources(r, r.report_url), blocking: true,
      text: !r.report_url ? 'No report address recorded' : inSources(r, r.report_url) ? 'The report is among the sources' : 'The report address must be one of the record’s sources' },
    { id: 'categories', ok: !badCats.length, blocking: true, text: !badCats.length ? 'Other categories are from the category list' : `Not a category code: ${badCats.join(', ')}` },
  ];
  for (const c of CONTENTS) {
    if (r[`${c.key}_status`] === 'stated') items.push({ id: `content_${c.key}`, ok: !!r[`${c.key}_text`] && inSources(r, r[`${c.key}_source`]), blocking: true,
      text: r[`${c.key}_text`] && inSources(r, r[`${c.key}_source`]) ? `${c.label}: quoted with its source` : `${c.label}: stated contents are quoted as published, from a source cited on the record` });
  }
  if (r.type_basis === 'keyword_rule') items.push({ id: 'type_rule', ok: false, warn: true, text: 'The kind of evaluation was assigned by a keyword rule', hint: 'Confirm it from the report and set the basis to "classified by a person" or "stated by the source".' });
  if (r.category_basis === 'keyword_rule') items.push({ id: 'category_rule', ok: false, warn: true, text: 'The category was assigned by a keyword rule', hint: 'Confirm it from the report.' });
  if (COMPARING.test(own)) items.push({ id: 'comparison', ok: false, warn: true, text: 'The title or summary compares systems or results', hint: 'A comparison states the metric, population, task and context, and never compares incompatible metrics. Prefer quoting the report.' });
  if (QUALITY_WORDS.test(own)) items.push({ id: 'quality_words', ok: false, warn: true, text: 'The summary calls the system robust, accurate or reliable in our own words', hint: 'Quote the report’s own finding instead, with the version and date tested.' });
  if (r.independence === 'not_stated' && r.evaluator_name) items.push({ id: 'independence_open', ok: false, warn: true, text: 'Independence is not stated: it is shown as "independence not stated"', hint: 'Record what a source says about the evaluator’s independence, if anything.' });
  items.push({ id: 'notes', ok: true, text: `Shown publicly with the notes: "${scopeNote(r)} It does not show that the system is safe, fair or compliant."${self ? ' "Self-reported by the developer."' : r.independence === 'not_stated' ? ' "Independence not stated."' : ''}` });
  return items;
}

/** What follows by rule (applied before every write). Never fills an evaluator, an outcome, a scope or a content item. */
function normalise(r: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  const d = r.tested_to ?? r.tested_from ?? r.published_on;
  if (d) out.date_key = d;
  if (!r.independence) out.independence = 'not_stated';
  if (!r.report_availability) out.report_availability = 'not_stated';
  // An evaluation by the developer is self-reported: the evaluator's own source states who evaluated, so it is the
  // independence source too. (A person can still record what the source says in independence_text.)
  if (isSelfReport(r) && r.evaluator_source && (!r.independence || r.independence === 'not_stated')) {
    out.independence = 'self_reported_by_developer';
    out.independence_source = r.independence_source ?? r.evaluator_source;
  }
  return out;
}

export const EVALUATIONS = defineObservatory({
  dataset: 'evaluations', recordType: 'evo_evaluations', prefix: 'EV', label: 'Evaluation', plural: 'Evaluations', apiPath: '/v1/evaluations', slug: 'evaluations', area: 'observatories',
  fields: FIELDS, sourceTypes: SOURCE_TYPES, officialSourceTypes: OFFICIAL_SOURCE_TYPES, eventTypes: EVENT_TYPES, statusField: 'report_availability',
  checklist, normalise,
  searchText: (r) => [r.system_name, r.developer_name, r.deployer_name, r.evaluator_name, r.publisher_name, r.report_title, r.version_tested, r.benchmark_text].filter(Boolean).join(' ').slice(0, 4000),
  card: (r) => ({ evaluation_type: r.evaluation_type ?? null, type_label: TYPE[r.evaluation_type]?.label ?? null, category: r.category ?? null, system: r.system_name ?? null, version: r.version_status === 'stated' ? r.version_tested : null,
    evaluator: r.evaluator_name ?? null, independence: r.independence ?? null, self_reported: isSelfReport(r), report_availability: r.report_availability ?? null, scope_only: true, not_certification: true }),
  keywords: ['evaluation', 'evaluating', 'assessment', 'audit', 'auditing', 'testing', 'red teaming', 'red-teaming', 'peer review', 'benchmark'],
  staleAfterDays: 365,
  sorts: { published: 'x.published_on', tested: 'x.tested_to', evaluator: 'lower(x.evaluator_name)', system: 'lower(x.system_name)', type: 'x.evaluation_type', category: 'x.category' },
  methodology: {
    wording: 'approved',   // owner's instruction of 18 Nov 2026, evening (DECISIONS.md, Procurement decisions, item 1); listed by migration 130
    rules: [
      { id: 'scope', text: 'An evaluation result applies only to the version, configuration and date tested. Every record states the version, the configuration and the test period as the report states them, or says that the report does not state them. A result is never carried over to another version, another configuration or a later date.' },
      { id: 'not_inferred', text: 'A pass or fail, a score or a rating is shown only as the report states it, verbatim, with the report as its source. It is never computed from the results or inferred from other facts.' },
      { id: 'evaluator', text: 'Who performed an evaluation, and whether the evaluator is independent, is shown only as a source states it, with that source. It is never assumed from the publisher, the address or the kind of organisation. Where no source says so, the record says "independence not stated".' },
      { id: 'self_report', text: 'An evaluation carried out and published by the developer of the system is labelled "self-reported by the developer". A self-reported evaluation is never shown as independent.' },
      { id: 'not_certification', text: 'An evaluation describes what was tested and what the report found. The database never says that a system is safe, secure, fair, lawful or compliant; where a report reaches a conclusion, it is quoted with its source.' },
      { id: 'no_comparison', text: 'Results are quoted as each report states them and are never re-computed. Results measured with different metrics, on different populations, tasks or versions are not compared; any comparison states the metric, the population, the task and the context.' },
      { id: 'contents', text: 'Methodology, benchmark, sample, population, task, groups, results, findings, limitations, statistical uncertainty and replication are quoted as the report states them, with their source, or marked "not stated in the report". They are never inferred.' },
      { id: 'links', text: 'Links to systems in the Algorithm Register and to impact assessments are proposed by written rules that need two signals (for example the same organisation and the same document) and are shown only after a person confirms them.' },
      { id: 'selection', text: 'Candidates come from free public sources only — evaluations published by AI safety and security institutes, public bodies, independent evaluators and researchers, evaluations developers publish about their own systems (labelled self-reported), and algorithm registers that link to evaluation, audit and peer-review reports — found by written collection and search rules. Every candidate is checked against its sources before it is published; nothing is published automatically.' },
      { id: 'review_basis', wording: 'draft', text: INITIAL_COLLECTION_BASIS },
    ],
    limitations: ['It is not a complete list of AI evaluations. Most evaluations are not published, and many are published by developers about their own systems.',
      'A system or country with more records is not necessarily one that is tested more: it may publish more of its evaluations, or publish them in the places we read.',
      'The database describes reports. It does not repeat the tests, assess the quality of the methods, or verify the results.'],
  },
});
