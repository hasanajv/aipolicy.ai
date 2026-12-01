// AI Models (aipolicy 2.0, Phase 3, WP3.1; docs/OBSERVATORIES.md §2.1; migration 290) — one of the two record types the
// intelligence observatories need that no database held. Built on the shared scaffold (src/modules/observatory), so a
// model record has sources, claims, versions, verification dimensions, review before publication and search like any
// observatory record. This file is configuration.
//
// THE RULES (also enforced by the database, migration 290):
//   * Capabilities, benchmark results, risks, modalities and openness are recorded only as a SOURCE states them, each
//     with that source (aim_stated_with_source). "Stated by the developer" is not independent verification.
//   * Benchmark results are kept as stated ("benchmark — setting — result"); never normalised, combined into a score or
//     ranked; our own words never praise or rank a model (aim_never_ranks).
//   * A risk is linked to a model only where a source states it (graph relation RISK_STATED); never inferred.
// Public wording is DRAFT until the owner approves it.
import { defineObservatory } from '../../observatory/registry.js';
import type { CheckItem, FieldDef, FullRecord, VocabMap } from '../../observatory/types.js';
import { RISK_LABELS } from '../../observatories/taxonomy.js';
import { FIRST_RELEASE_BASIS } from '../review-basis.js';

export const MODALITIES: VocabMap = {
  text: { label: 'Text' }, code: { label: 'Code' }, image: { label: 'Images' }, audio: { label: 'Audio' }, speech: { label: 'Speech' }, video: { label: 'Video' },
  '3d': { label: '3D' }, robotics_action: { label: 'Robot actions' }, embedding: { label: 'Embeddings' }, other: { label: 'Other' },
};
export const WEIGHTS: VocabMap = {
  open_weights: { label: 'Open weights', definition: 'The developer publishes the model weights for download (under the licence it states; access may require accepting the licence).' },
  closed_weights: { label: 'Closed weights', definition: 'The developer states that the model is available only through its products or API; the weights are not published.' },
  not_stated: { label: 'Not stated', definition: 'The sources consulted do not state whether the weights are published.' },
};
export const STATED_BY: VocabMap = {
  developer: { label: 'Stated by the developer', definition: 'The developer reports the result itself (model card, technical report, announcement). Not independently verified.' },
  third_party: { label: 'Stated by a third party', definition: 'An evaluator other than the developer reports the result; independence only as that source states it.' },
};
export const RISKS: VocabMap = Object.fromEntries(Object.entries(RISK_LABELS).map(([k, label]) => [k, { label }]));
export const SOURCE_TYPES: VocabMap = {
  model_card: { label: 'Model card or system card (developer)' }, developer_announcement: { label: 'Announcement by the developer' }, technical_report: { label: 'Technical report (developer)' },
  model_repository: { label: 'Model repository of the developer (e.g. its official Hugging Face organisation)' }, official_evaluation: { label: 'Evaluation by a public body (e.g. an AI safety institute)' },
  research: { label: 'Research publication' }, press: { label: 'Press' }, other: { label: 'Other' },
};
/** The developer's own publications are the primary sources of what it states about its model; a public evaluator's report too. */
export const OFFICIAL_SOURCE_TYPES = ['model_card', 'developer_announcement', 'technical_report', 'model_repository', 'official_evaluation'];

const FIELDS: FieldDef[] = [
  { name: 'title', label: 'Title', kind: 'text', table: 'common', required: true, max: 300, help: 'The model as its developer names it, e.g. "Mistral Large 4 (Mistral AI)". Never a ranking or praise.' },
  { name: 'summary', label: 'Summary', kind: 'longtext', table: 'common', max: 3000, help: 'Our own neutral words; what a source claims is quoted in the stated fields.' },
  { name: 'country', label: 'Country of the developer', kind: 'country', table: 'common', filter: true },
  { name: 'date_key', label: 'Main date', kind: 'date', table: 'common', help: 'Set from the announcement date.' },
  { name: 'model_name', label: 'Model name', kind: 'text', table: 'specific', required: true, max: 300, visibility: 'identity' },
  { name: 'version_label', label: 'Version or size (as stated)', kind: 'text', table: 'specific', max: 120 },
  { name: 'developer_name', label: 'Developer', kind: 'text', table: 'specific', required: true, max: 300, visibility: 'identity' },
  { name: 'developer_entity_id', label: 'Developer (entity)', kind: 'entity', table: 'specific', entity: { role: 'developer', types: ['CO', 'ORG', 'RINST', 'INST'], nameField: 'developer_name' } },
  { name: 'announced_on', label: 'Announced', kind: 'date', table: 'specific', required: true, help: 'The date of the developer\'s first public announcement (newsroom, blog, release notes, the model card\'s release date), as the source gives it.' },
  { name: 'announced_basis', label: 'Basis of the date', kind: 'enum', table: 'specific', vocab: { announcement: { label: 'Announcement' }, repository_created: { label: 'Repository created (no dated announcement found)' } },
    help: 'Announcement whenever a dated announcement exists; the repository\'s creation time only as a fallback (migration 336).' },
  { name: 'modalities', label: 'Modalities (as stated)', kind: 'list', table: 'specific', help: `Codes: ${Object.keys(MODALITIES).join(', ')}.` },
  { name: 'modalities_source_url', label: 'Source of the modalities', kind: 'url', table: 'specific' },
  { name: 'weights_access', label: 'Weights', kind: 'enum', table: 'specific', vocab: WEIGHTS, required: true, filter: true, facet: true },
  { name: 'weights_source_url', label: 'Source of the weights statement', kind: 'url', table: 'specific' },
  { name: 'licence_stated', label: 'Licence (as stated)', kind: 'text', table: 'specific', max: 300 },
  { name: 'parameters_stated', label: 'Parameters (as stated)', kind: 'text', table: 'specific', max: 120, help: 'Only where a source states it; never estimated.' },
  { name: 'capabilities_stated', label: 'Capabilities (as stated)', kind: 'longtext', table: 'specific', max: 3000, help: 'Quoted from the source; add a claim with the exact quotation.' },
  { name: 'capabilities_source_url', label: 'Source of the capabilities', kind: 'url', table: 'specific' },
  { name: 'benchmark_results', label: 'Benchmark results (as stated)', kind: 'list', table: 'specific', help: 'One per line: "benchmark — setting — result", exactly as the source states it.' },
  { name: 'benchmarks_source_url', label: 'Source of the benchmark results', kind: 'url', table: 'specific' },
  { name: 'benchmarks_stated_by', label: 'Benchmark results stated by', kind: 'enum', table: 'specific', vocab: STATED_BY, filter: true },
  { name: 'risks_stated', label: 'Risks stated by a source', kind: 'list', table: 'specific', help: `Risk categories: ${Object.keys(RISK_LABELS).join(', ')} — only where a source states the risk.` },
  { name: 'risks_text', label: 'Risks (the source\'s words)', kind: 'longtext', table: 'specific', max: 3000 },
  { name: 'risks_source_url', label: 'Source of the risks', kind: 'url', table: 'specific' },
  { name: 'model_card_url', label: 'Model card', kind: 'url', table: 'specific', visibility: 'identity' },
  { name: 'announcement_url', label: 'Announcement', kind: 'url', table: 'specific' },
  { name: 'status_as_of', label: 'Status as of', kind: 'date', table: 'specific', required: true },
  { name: 'selection_basis', label: 'Selection basis (internal)', kind: 'text', table: 'specific', public: false },
  // Model Disclosure (migration 335): what the developer published, each fact with its source and words (disclosure.ts).
  { name: 'disclosure_checked_on', label: 'Disclosure checked on', kind: 'date', table: 'specific', help: 'The day you read the developer\'s materials for the disclosure items. An item left empty then reads "not found in the materials checked, as of this date".' },
  { name: 'disclosure_materials', label: 'Disclosure: materials read', kind: 'list', table: 'specific', help: 'One address per line: the announcement, the model or system card, the safety report you read.' },
  { name: 'disclosure_unread', label: 'Disclosure: materials linked but not read', kind: 'list', table: 'specific', help: 'One address per line (e.g. a PDF too large to fetch); shown so the public sees what "not found" rests on.' },
  { name: 'compute_stated', label: 'Training compute (as stated)', kind: 'text', table: 'specific', max: 1000, help: 'The developer\'s exact words, e.g. "FLOPS: 6.4e23".' },
  { name: 'compute_source_url', label: 'Source of the training compute', kind: 'url', table: 'specific' },
  { name: 'needs_person', label: 'Needs a person (internal)', kind: 'text', table: 'specific', public: false, max: 1200 },
  { name: 'compute_detail', label: 'Training compute: what is stated', kind: 'enum', table: 'specific', vocab: { training_compute: { label: 'The compute (FLOP, GPU-hours)' }, hardware_only: { label: 'Hardware only (partly stated)' } } },
  { name: 'evals_stated', label: 'Safety evaluation results (as stated)', kind: 'longtext', table: 'specific', max: 2000, help: 'The developer\'s exact words about its safety or dangerous-capability evaluation results.' },
  { name: 'evals_domains', label: 'Evaluation domains (as stated)', kind: 'list', table: 'specific', help: 'Codes: bio, cyber, autonomy, other — only the domains the developer names.' },
  { name: 'evals_source_url', label: 'Source of the evaluation results', kind: 'url', table: 'specific' },
  { name: 'external_testing_stated', label: 'External or government testing (as stated)', kind: 'longtext', table: 'specific', max: 2000 },
  { name: 'external_testing_source_url', label: 'Source of the external testing', kind: 'url', table: 'specific' },
  { name: 'framework_stated', label: 'Safety framework referred to (as stated)', kind: 'longtext', table: 'specific', max: 2000 },
  { name: 'framework_source_url', label: 'Source of the framework reference', kind: 'url', table: 'specific' },
  { name: 'legal_regimes_stated', label: 'Legal regimes the developer names (as stated)', kind: 'longtext', table: 'specific', max: 2000 },
  { name: 'legal_regimes_source_url', label: 'Source of the legal regimes', kind: 'url', table: 'specific' },
];

const BENCH_LINE = /^.+\s[—-]\s.+\s[—-]\s.+$/;
function checklist(r: FullRecord): CheckItem[] {
  const claimsOn = (f: string) => r.claims.some((c) => c.field === f && (c.quote ?? '').trim());
  const items: CheckItem[] = [
    { id: 'modalities_known', ok: (r.modalities ?? []).every((m: string) => m in MODALITIES), blocking: true, text: 'Modalities use the codebook codes', hint: Object.keys(MODALITIES).join(', ') },
    { id: 'risks_known', ok: (r.risks_stated ?? []).every((m: string) => m in RISKS), blocking: true, text: 'Stated risks use the risk categories', hint: Object.keys(RISKS).join(', ') },
    { id: 'benchmark_form', ok: (r.benchmark_results ?? []).every((b: string) => BENCH_LINE.test(b)), blocking: true, text: 'Each benchmark result reads "benchmark — setting — result" as stated' },
    { id: 'eval_domains_known', ok: (r.evals_domains ?? []).every((m: string) => ['bio', 'cyber', 'autonomy', 'other'].includes(m)), blocking: true, text: 'Evaluation domains use the codes bio, cyber, autonomy, other' },
    ...(r.needs_person ? [{ id: 'needs_person', ok: false, warn: true, text: `Needs a person: ${r.needs_person}`, hint: 'Decide it from the sources, then clear "Needs a person".' }] : []),
    { id: 'disclosure_checked', ok: !!r.disclosure_checked_on, warn: true, text: 'Disclosure items checked from the developer\'s materials (Model Disclosure tracker; not blocking)', hint: 'Set "Disclosure checked on" and list the materials read.' },
  ];
  if ((r.benchmark_results ?? []).length) items.push({ id: 'benchmark_quote', ok: claimsOn('benchmark_results'), blocking: true, text: 'The benchmark results have a claim with the exact quotation from their source' });
  if (r.capabilities_stated) items.push({ id: 'capabilities_quote', ok: claimsOn('capabilities_stated'), blocking: true, text: 'The stated capabilities have a claim with the exact quotation from their source' });
  if ((r.risks_stated ?? []).length) items.push({ id: 'risks_quote', ok: claimsOn('risks_stated') || claimsOn('risks_text'), blocking: true, text: 'The stated risks have a claim with the exact quotation from their source' });
  if (r.benchmarks_stated_by === 'developer') items.push({ id: 'self_reported', ok: true, text: 'Shown publicly with the note: "Results stated by the developer; not independently verified."' });
  return items;
}

function normalise(r: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  if (r.announced_on) out.date_key = r.announced_on;
  return out;
}

export const AI_MODELS = defineObservatory({
  publicSummary: false,   // a tracker record type: its rows show the coded fields and the source's words, never a summary
  dataset: 'ai-models', recordType: 'aim_models', prefix: 'MD', label: 'AI model', plural: 'AI Models', apiPath: '/v1/ai-models', slug: 'ai-models', area: 'observatories',
  fields: FIELDS, sourceTypes: SOURCE_TYPES, officialSourceTypes: OFFICIAL_SOURCE_TYPES, statusField: 'weights_access', checklist, normalise,
  searchText: (r) => [r.model_name, r.version_label, r.developer_name, r.licence_stated, ...(r.modalities ?? []), ...(r.benchmark_results ?? [])].filter(Boolean).join(' '),
  card: (r) => ({ developer: r.developer_name ?? null, announced_on: r.announced_on ?? null, weights_access: r.weights_access ?? null, weights_label: WEIGHTS[r.weights_access]?.label ?? null,
    modalities: r.modalities ?? [], self_reported: r.benchmarks_stated_by === 'developer' }),
  keywords: ['introducing', 'announcing', 'release', 'releasing', 'launch', 'launching', 'now available', 'model card', 'system card', 'open-weight', 'open weights', 'model', 'models'],
  staleAfterDays: 183,
  sorts: { announced: 'x.announced_on', developer: 'lower(x.developer_name)', name: 'lower(x.model_name)' },
  methodology: {
    wording: 'draft',
    rules: [
      { id: 'stated', text: 'DRAFT — Capabilities, benchmark results, risks, modalities and whether the weights are published are recorded only as a source states them, each with that source. A statement by the developer is not independent verification.' },
      { id: 'never_ranked', text: 'DRAFT — Benchmark results are shown exactly as stated, with their setting and source. They are never combined into a score, normalised or ranked; results under different settings are not comparable.' },
      { id: 'risk', text: 'DRAFT — A risk is linked to a model only where a source states it.' },
      { id: 'review', text: FIRST_RELEASE_BASIS },
    ],
    limitations: ['DRAFT — Not a complete list of models: it holds models announced through the registered sources (developers\' newsrooms and official model repositories).'],
  },
});
