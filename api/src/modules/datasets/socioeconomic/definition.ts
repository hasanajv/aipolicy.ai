// The record types of the AI Socioeconomic Impact Observatory's trackers (docs/OBSERVATORIES.md §30; migrations 318–319):
//   * AI Socioeconomic Evidence (socioeconomic-evidence, SE-…): the evidence CODING of an empirical study — the study
//     itself is its Research Publications record (never repeated here);
//   * AI Socioeconomic Indicators (socioeconomic-indicators, SX-…): an official statistical series, one release, as published;
//   * Public Opinion on AI (public-opinion-ai, PO-…): one published survey result, exactly as published.
// On the shared observatory scaffold. Collectors create CANDIDATES; a person publishes. No AI. Public wording is DRAFT.
import { defineObservatory } from '../../observatory/registry.js';
import type { FieldDef, FullRecord, VocabMap } from '../../observatory/types.js';

export const METHODS: VocabMap = {
  rct: { label: 'Randomised controlled trial', definition: 'Participants are randomly assigned to use AI or not (including field and online experiments).' },
  quasi_experiment: { label: 'Quasi-experiment', definition: 'A natural experiment or a design such as difference-in-differences, regression discontinuity, an event study or a staggered introduction.' },
  survey: { label: 'Survey', definition: 'Results of a survey (of workers, firms or the public), possibly linked to other data, without a causal design.' },
  administrative_data: { label: 'Administrative data', definition: 'Records kept by governments or firms (registers, payroll, platform data), without a causal design.' },
  modelling: { label: 'Modelling', definition: 'Estimates from a model or exposure measure (e.g. task-based or macroeconomic models), not observed outcomes.' },
};
export const OUTCOMES: VocabMap = {
  employment: { label: 'Employment', definition: 'Jobs, hours, hiring, unemployment, demand for work.' },
  productivity: { label: 'Productivity', definition: 'Output, speed, quality or performance at work; firm performance; productivity growth.' },
  wages: { label: 'Wages and earnings' },
  inequality: { label: 'Inequality', definition: 'Differences between groups of workers, firms or countries.' },
  education: { label: 'Education and skills', definition: 'Learning outcomes, skills, students and teachers.' },
  public_services: { label: 'Public services', definition: 'Public administration and public service delivery.' },
  welfare: { label: 'Welfare and social protection' },
};
export const FINDING_BASIS: VocabMap = {
  abstract_quote: { label: 'Quoted from the abstract', definition: 'The abstract\'s own words; quoted because its licence allows reuse (CC BY, CC BY-SA, CC0, public domain).' },
  outcome_description: { label: 'Outcome measured (our description)', definition: 'The abstract\'s licence does not allow reuse: a short neutral description of what the study measures, never of its result. Read the study through its link.' },
};
const SOURCE_TYPES: VocabMap = {
  research_record: { label: 'Research Publications record' }, bibliographic_index: { label: 'Bibliographic index (OpenAlex)' }, statistical_api: { label: 'Official statistical API' },
  official_table: { label: 'Official statistical table' }, survey_report: { label: 'Survey report or topline' }, other: { label: 'Other' },
};
const DATE = /^\d{4}(-\d{2}(-\d{2})?)?$/;

// ------------------------------------------------------------------ evidence (318)
const EVIDENCE_FIELDS: FieldDef[] = [
  { name: 'title', label: 'Title (the publication\'s title)', kind: 'text', table: 'common', required: true, max: 600 },
  { name: 'country', label: 'Main country of the study', kind: 'country', table: 'common' },
  { name: 'date_key', label: 'Main date', kind: 'date', table: 'common' },
  { name: 'publication_id', label: 'Research Publications record (RP-…)', kind: 'text', table: 'specific', required: true, max: 40, visibility: 'identity',
    help: 'Every study is a Research Publications record; its bibliographic details live there and are never repeated here.' },
  { name: 'method', label: 'Method', kind: 'enum', table: 'specific', vocab: METHODS, required: true, filter: true, facet: true },
  { name: 'outcomes', label: 'Outcomes measured', kind: 'list', table: 'specific', required: true },
  { name: 'study_countries', label: 'Countries studied (ISO codes; XX = cross-country)', kind: 'list', table: 'specific' },
  { name: 'sectors', label: 'Sectors or settings (as stated)', kind: 'list', table: 'specific' },
  { name: 'sample_stated', label: 'Sample (as stated)', kind: 'text', table: 'specific', max: 400 },
  { name: 'finding', label: 'Finding', kind: 'longtext', table: 'specific', required: true, max: 1500,
    help: 'Quoted from the abstract only where its licence allows reuse; otherwise a short neutral description of the outcome measured, never of its direction or size.' },
  { name: 'finding_basis', label: 'Basis of the finding', kind: 'enum', table: 'specific', vocab: FINDING_BASIS, required: true, filter: true },
  { name: 'finding_source_url', label: 'Where the finding is read', kind: 'url', table: 'specific' },
  { name: 'first_public_on', label: 'First public release (working paper or preprint)', kind: 'date', table: 'specific', help: 'The date the study first became public (a working paper, a preprint), not the journal date. YYYY, YYYY-MM or YYYY-MM-DD as the source gives it.' },
  { name: 'first_public_url', label: 'Address of the first public release', kind: 'url', table: 'specific' },
  { name: 'first_public_basis', label: 'How the first-release date is known', kind: 'text', table: 'specific', max: 400 },
  { name: 'selection_basis', label: 'Selection basis (internal)', kind: 'text', table: 'specific', public: false },
];
export const SOCIOECONOMIC_EVIDENCE = defineObservatory({
  publicSummary: false,   // a tracker record type: its rows show the coded fields and the source's words, never a summary
  dataset: 'socioeconomic-evidence', recordType: 'sev_studies', prefix: 'SE', label: 'Study', plural: 'AI Socioeconomic Evidence', apiPath: '/v1/socioeconomic-evidence',
  slug: 'socioeconomic-evidence', area: 'observatories', fields: EVIDENCE_FIELDS, sourceTypes: SOURCE_TYPES, officialSourceTypes: ['research_record'], statusField: 'method',
  checklist: (r: FullRecord) => [
    { id: 'publication', ok: /^RP-/.test(r.publication_id ?? ''), blocking: true, text: 'The study points to its Research Publications record' },
    { id: 'outcomes_known', ok: (r.outcomes ?? []).length > 0 && (r.outcomes ?? []).every((x: string) => x in OUTCOMES), blocking: true, text: 'At least one outcome, from the codebook' },
    { id: 'countries_form', ok: (r.study_countries ?? []).every((x: string) => /^[A-Z]{2}$/.test(x)), blocking: true, text: 'Countries are ISO codes (XX for a cross-country study)' },
    { id: 'empirical', ok: true, warn: true, text: 'Only empirical studies: reject a review, a commentary, an opinion piece or a study whose method is not stated.' },
    { id: 'finding_rule', ok: true, warn: true, text: 'A quoted finding only where the abstract\'s licence allows reuse; otherwise describe the outcome measured, never its direction or size.' },
  ],
  normalise: () => ({}),
  searchText: (r) => [r.sample_stated, r.finding, ...(r.sectors ?? [])].filter(Boolean).join(' '),
  card: (r) => ({ method: r.method ?? null, outcomes: r.outcomes ?? [], study_countries: r.study_countries ?? [], publication_id: r.publication_id ?? null }),
  keywords: ['randomized', 'difference-in-differences', 'employment', 'productivity'], staleAfterDays: 730,
  sorts: { method: 'x.method' },
  methodology: {
    wording: 'draft',
    rules: [
      { id: 'reuse', text: 'DRAFT — A study is coded once and points to its Research Publications record; the bibliographic details are never repeated.' },
      { id: 'empirical', text: 'DRAFT — Only empirical studies whose abstract states a method by the written rules (RCT, quasi-experiment, survey, administrative data, modelling); reviews, commentaries and opinion pieces are left out.' },
      { id: 'finding', text: 'DRAFT — A finding is quoted from the abstract only where its licence allows reuse; otherwise it is a neutral description of the outcome measured. Results are never combined, scored or ranked.' },
    ],
    limitations: ['DRAFT — Not a systematic review: it holds what the written queries and rules found, and the evidence in the abstracts as stated.'],
  },
});

// ------------------------------------------------------------------ indicators (319)
const INDICATOR_FIELDS: FieldDef[] = [
  { name: 'title', label: 'Title (indicator — country)', kind: 'text', table: 'common', required: true, max: 400 },
  { name: 'country', label: 'Country', kind: 'country', table: 'common', filter: true },
  { name: 'date_key', label: 'Main date', kind: 'date', table: 'common' },
  { name: 'producer', label: 'Producer', kind: 'text', table: 'specific', required: true, max: 200, visibility: 'identity' },
  { name: 'dataset_code', label: 'Producer\'s dataset code', kind: 'text', table: 'specific', required: true, max: 80 },
  { name: 'series_key', label: 'Series (dataset and dimension codes)', kind: 'text', table: 'specific', required: true, max: 300 },
  { name: 'indicator_label', label: 'Indicator (as the producer labels it)', kind: 'text', table: 'specific', required: true, max: 600 },
  { name: 'unit', label: 'Unit (as the producer labels it)', kind: 'text', table: 'specific', required: true, max: 300 },
  { name: 'geo_code', label: 'Geography code', kind: 'text', table: 'specific', required: true, max: 40 },
  { name: 'geo_label', label: 'Geography (as the producer labels it)', kind: 'text', table: 'specific', required: true, max: 300 },
  { name: 'periods', label: 'Periods', kind: 'list', table: 'specific', required: true },
  { name: 'obs_values', label: 'Values (as published)', kind: 'list', table: 'specific', required: true },
  { name: 'obs_flags', label: 'Flags (as published: period and the producer\'s flag, e.g. 2023:b)', kind: 'list', table: 'specific' },
  { name: 'release_date', label: 'Release (the producer\'s update date)', kind: 'date', table: 'specific', required: true },
  { name: 'source_url', label: 'Read from (API address)', kind: 'url', table: 'specific', required: true },
  { name: 'table_url', label: 'The producer\'s table', kind: 'url', table: 'specific' },
  { name: 'licence_stated', label: 'Licence', kind: 'text', table: 'specific', max: 200 },
  { name: 'selection_basis', label: 'Selection basis (internal)', kind: 'text', table: 'specific', public: false },
];
export const SOCIOECONOMIC_INDICATORS = defineObservatory({
  publicSummary: false,   // a tracker record type: its rows show the coded fields and the source's words, never a summary
  dataset: 'socioeconomic-indicators', recordType: 'sei_series', prefix: 'SX', label: 'Statistical series', plural: 'AI Socioeconomic Indicators', apiPath: '/v1/socioeconomic-indicators',
  slug: 'socioeconomic-indicators', area: 'observatories', fields: INDICATOR_FIELDS, sourceTypes: SOURCE_TYPES, officialSourceTypes: ['statistical_api', 'official_table'], statusField: 'release_date',
  checklist: (r: FullRecord) => [
    { id: 'aligned', ok: (r.periods ?? []).length > 0 && (r.periods ?? []).length === (r.obs_values ?? []).length, blocking: true, text: 'One published value per period' },
    { id: 'as_published', ok: true, warn: true, text: 'Values are the producer\'s strings, unchanged (a missing value stays as the producer marks it). Compare one value with the producer\'s table before publishing.' },
  ],
  normalise: (r) => (r.release_date ? { date_key: String(r.release_date).slice(0, 10) } : {}),
  searchText: (r) => [r.indicator_label, r.geo_label, r.producer, r.dataset_code].filter(Boolean).join(' '),
  card: (r) => ({ producer: r.producer ?? null, indicator_label: r.indicator_label ?? null, geo_label: r.geo_label ?? null, release_date: r.release_date ?? null }),
  keywords: ['artificial intelligence', 'enterprises', 'generative AI'], staleAfterDays: 400,
  sorts: { geo: 'x.geo_label' },
  methodology: {
    wording: 'draft',
    rules: [
      { id: 'published', text: 'DRAFT — Values, units, flags and labels are the producer\'s own, read from its official API; nothing is estimated, filled, adjusted or combined.' },
      { id: 'release', text: 'DRAFT — Each release of the producer is a new item; the page shows, per series, the latest release a person approved.' },
    ],
    limitations: ['DRAFT — Definitions, coverage and breaks in series are the producer\'s: read its metadata through the link.'],
  },
});

// ------------------------------------------------------------------ public opinion (319)
const OPINION_FIELDS: FieldDef[] = [
  { name: 'title', label: 'Title (survey — country — answer)', kind: 'text', table: 'common', required: true, max: 400 },
  { name: 'country', label: 'Country', kind: 'country', table: 'common', filter: true },
  { name: 'date_key', label: 'Main date', kind: 'date', table: 'common' },
  { name: 'survey', label: 'Survey (its own name)', kind: 'text', table: 'specific', required: true, max: 300, visibility: 'identity' },
  { name: 'organisation', label: 'Organisation', kind: 'text', table: 'specific', required: true, max: 300 },
  { name: 'question_key', label: 'Question (key)', kind: 'text', table: 'specific', required: true, max: 120 },
  { name: 'question_wording', label: 'Question (exactly as published)', kind: 'longtext', table: 'specific', required: true, max: 1500 },
  { name: 'answer', label: 'Answer (as published)', kind: 'text', table: 'specific', required: true, max: 300 },
  { name: 'field_start', label: 'Fieldwork from', kind: 'date', table: 'specific' },
  { name: 'field_end', label: 'Fieldwork to', kind: 'date', table: 'specific' },
  { name: 'published_on', label: 'Published', kind: 'date', table: 'specific', required: true },
  { name: 'sample_stated', label: 'Sample (as stated)', kind: 'text', table: 'specific', max: 400 },
  { name: 'result_value', label: 'Result (number)', kind: 'number', table: 'specific' },
  { name: 'result_text', label: 'Result (as published)', kind: 'text', table: 'specific', required: true, max: 120 },
  { name: 'source_url', label: 'Source', kind: 'url', table: 'specific', required: true },
  { name: 'source_quote', label: 'The table row as published', kind: 'longtext', table: 'specific', max: 1500 },
  { name: 'selection_basis', label: 'Selection basis (internal)', kind: 'text', table: 'specific', public: false },
];
export const PUBLIC_OPINION_AI = defineObservatory({
  publicSummary: false,   // a tracker record type: its rows show the coded fields and the source's words, never a summary
  dataset: 'public-opinion-ai', recordType: 'spo_findings', prefix: 'PO', label: 'Survey result', plural: 'Public Opinion on AI', apiPath: '/v1/public-opinion-ai',
  slug: 'public-opinion-ai', area: 'observatories', fields: OPINION_FIELDS, sourceTypes: SOURCE_TYPES, officialSourceTypes: ['survey_report'], statusField: 'result_text',
  checklist: (r: FullRecord) => [
    { id: 'as_published', ok: !!r.question_wording && !!r.answer && !!r.result_text, blocking: true, text: 'Question wording, answer and result exactly as published' },
    { id: 'dates', ok: [r.field_start, r.field_end, r.published_on].every((d) => !d || DATE.test(d)), blocking: true, text: 'Dates read YYYY, YYYY-MM or YYYY-MM-DD' },
    { id: 'no_comparison', ok: true, warn: true, text: 'Results of different surveys are not compared: wording, samples and fieldwork differ.' },
  ],
  normalise: (r) => (r.published_on ? { date_key: r.published_on } : {}),
  searchText: (r) => [r.survey, r.organisation, r.question_wording, r.answer].filter(Boolean).join(' '),
  card: (r) => ({ survey: r.survey ?? null, question_key: r.question_key ?? null, answer: r.answer ?? null, result_text: r.result_text ?? null }),
  keywords: ['survey', 'public opinion', 'artificial intelligence'], staleAfterDays: 730,
  sorts: { country: 'o.country' },
  methodology: {
    wording: 'draft',
    rules: [
      { id: 'published', text: 'DRAFT — Every result is recorded exactly as the survey organisation published it: question wording, answer option, country, fieldwork, sample and result.' },
      { id: 'no_comparison', text: 'DRAFT — Results are compared across countries only within the same survey question; results of different surveys are never set against each other.' },
    ],
    limitations: ['DRAFT — A curated list of major surveys, not every survey on AI.'],
  },
});
