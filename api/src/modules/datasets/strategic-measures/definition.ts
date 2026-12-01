// Strategic Measures (dataset 'strategic-measures'; migration 313; docs/OBSERVATORIES.md §26). The AI Geopolitics &
// Strategic Intelligence observatory's item: ONE dated public measure of a state or union on one of three tracks — a legal
// THRESHOLD that triggers obligations, an EXPORT CONTROL or chip-policy measure, a public AI INVESTMENT (amount and
// currency as stated: never converted, never summed across currencies). National strategies and agreements are records
// of the Global AI Law & Standards Database and are only LINKED (ls_record_id), never copied. Configuration only.
import { defineObservatory } from '../../observatory/registry.js';
import type { CheckItem, FieldDef, FullRecord, VocabMap } from '../../observatory/types.js';

export const TRACK_VOCAB: VocabMap = {
  threshold: { label: 'Threshold in law', definition: 'A number written in a law, regulation, executive order or official guidance that triggers obligations or a legal presumption.' },
  export_control: { label: 'Export control & chip policy', definition: 'An export-control rule, an entity listing affecting AI chips, a chip subsidy or industrial-policy measure.' },
  investment: { label: 'Public AI investment', definition: 'A government-announced AI investment, with its amount and currency as stated.' },
};
export const MEASURE_TYPES: VocabMap = {
  compute_threshold: { label: 'Compute threshold' }, other_threshold: { label: 'Other threshold (users, revenue …)' },
  export_rule: { label: 'Export-control rule' }, entity_listing: { label: 'Entity listing' }, licence_policy: { label: 'Licensing policy' },
  equipment_control: { label: 'Control on chip-making equipment' }, subsidy_industrial: { label: 'Chip subsidy or industrial policy' },
  public_investment: { label: 'Public investment' }, public_private_mobilisation: { label: 'Investment to mobilise (public and private)' },
};
export const MEASURE_STATUS: VocabMap = {
  in_force: { label: 'In force' }, applies_from: { label: 'Applies from the stated date' }, adopted: { label: 'Adopted' }, announced: { label: 'Announced' },
  guidance: { label: 'Guidance (not binding)' }, revoked: { label: 'Revoked' }, rescinded: { label: 'Rescinded' },
};
export const THRESHOLD_UNITS: VocabMap = {
  training_operations: { label: 'Operations used for training (FLOP)', definition: 'Integer or floating-point operations used to train a model.' },
  operations_per_second: { label: 'Computing capacity (operations per second)', definition: 'Theoretical maximum operations per second of a computing cluster.' },
  business_users: { label: 'Registered business users' }, revenue: { label: 'Revenue' }, other: { label: 'Other' },
};
export const EVIDENCE_STATUS: VocabMap = {
  official_record: { label: 'Official record', definition: 'The body\'s own legal text, gazette or official page.' },
  announced_by_actor: { label: 'Announced by the government', definition: 'The government says so itself; amounts and plans as announced, not audited.' },
  reported_by_third_party: { label: 'Reported by a third party' }, scheduled_by_organiser: { label: 'Scheduled by its organiser' },
};
const SOURCE_TYPES: VocabMap = { official_record: { label: 'Official record (gazette, register, legal text)' }, official_page: { label: 'Official page of the government or body' }, other: { label: 'Other' } };
const DATE = /^\d{4}(-\d{2}(-\d{2})?)?$/;

const FIELDS: FieldDef[] = [
  { name: 'title', label: 'Title (our neutral words)', kind: 'text', table: 'common', required: true, max: 300 },
  { name: 'summary', label: 'Summary (our words, optional)', kind: 'longtext', table: 'common', max: 1500 },
  { name: 'country', label: 'Country', kind: 'country', table: 'common', filter: true },
  { name: 'date_key', label: 'Main date', kind: 'date', table: 'common' },
  { name: 'track', label: 'Track', kind: 'enum', table: 'specific', vocab: TRACK_VOCAB, required: true, filter: true, facet: true, visibility: 'identity' },
  { name: 'jurisdiction', label: 'Jurisdiction', kind: 'text', table: 'specific', required: true, max: 8, visibility: 'identity', help: 'ISO 3166 alpha-2 code, or EU.' },
  { name: 'measure_type', label: 'Type of measure', kind: 'enum', table: 'specific', vocab: MEASURE_TYPES, filter: true, facet: true },
  { name: 'instrument_title', label: 'Instrument (as named)', kind: 'text', table: 'specific', max: 500 },
  { name: 'issuing_body', label: 'Issuing body', kind: 'text', table: 'specific', max: 300 },
  { name: 'event_date', label: 'Date', kind: 'date', table: 'specific' },
  { name: 'effective_date', label: 'Takes effect', kind: 'date', table: 'specific' },
  { name: 'status', label: 'Status', kind: 'enum', table: 'specific', vocab: MEASURE_STATUS, filter: true },
  { name: 'status_quote', label: 'Words stating the status', kind: 'longtext', table: 'specific', max: 800 },
  { name: 'status_url', label: 'Source of the status', kind: 'url', table: 'specific' },
  { name: 'threshold_text', label: 'Threshold (as written)', kind: 'text', table: 'specific', max: 400 },
  { name: 'threshold_log10', label: 'Threshold (power of ten)', kind: 'number', table: 'specific', help: 'log10 of the value: 10^25 → 25; 10,000 → 4.' },
  { name: 'threshold_unit', label: 'Unit', kind: 'enum', table: 'specific', vocab: THRESHOLD_UNITS },
  { name: 'threshold_triggers', label: 'What it triggers', kind: 'longtext', table: 'specific', max: 800 },
  { name: 'article', label: 'Article', kind: 'text', table: 'specific', max: 200 },
  { name: 'amount_text', label: 'Amount (as stated)', kind: 'text', table: 'specific', max: 200 },
  { name: 'amount_value', label: 'Amount (number, in its own currency)', kind: 'number', table: 'specific' },
  { name: 'currency', label: 'Currency', kind: 'text', table: 'specific', max: 3 },
  { name: 'purpose', label: 'Purpose (as stated)', kind: 'longtext', table: 'specific', max: 800 },
  { name: 'ls_record_id', label: 'Law & Standards record (link only)', kind: 'text', table: 'specific', max: 64 },
  { name: 'source_url', label: 'Source', kind: 'url', table: 'specific', required: true, visibility: 'identity' },
  { name: 'source_publisher', label: 'Publisher of the source', kind: 'text', table: 'specific', max: 300 },
  { name: 'source_quote', label: 'The source\'s own words', kind: 'longtext', table: 'specific', required: true, max: 1600 },
  { name: 'evidence_status', label: 'Evidence status', kind: 'enum', table: 'specific', vocab: EVIDENCE_STATUS, required: true, filter: true },
  { name: 'fr_document_number', label: 'Federal Register document', kind: 'text', table: 'specific', max: 40 },
  { name: 'selection_basis', label: 'Selection basis (internal)', kind: 'text', table: 'specific', public: false },
];

function checklist(r: FullRecord): CheckItem[] {
  return [
    { id: 'quote', ok: !!(r.source_quote ?? '').trim() && !!(r.source_url ?? '').trim(), blocking: true, text: 'The measure has its source address and the source\'s own words' },
    { id: 'dates', ok: [r.event_date, r.effective_date].every((d) => !d || DATE.test(d)), blocking: true, text: 'Dates read YYYY, YYYY-MM or YYYY-MM-DD, as the source gives them' },
    { id: 'threshold', ok: r.track !== 'threshold' || (r.threshold_log10 != null && !!r.threshold_unit && !!(r.article ?? '').trim()), blocking: true, text: 'A threshold has its value, unit and article' },
    { id: 'investment', ok: r.track !== 'investment' || (r.amount_value != null && /^[A-Z]{3}$/.test(r.currency ?? '') && !!(r.amount_text ?? '').trim()), blocking: true, text: 'An investment has its amount as stated and its currency (never converted)' },
    { id: 'status', ok: !r.status || !['revoked', 'rescinded'].includes(r.status) || (!!(r.status_quote ?? '').trim() && !!(r.status_url ?? '').trim()), blocking: true, text: 'A revoked or rescinded measure has the words and source that say so' },
    { id: 'quote_checked', ok: true, warn: true, text: 'Open the source and check that the quoted words are there, unchanged' },
  ];
}

export const STRATEGIC_MEASURES = defineObservatory({
  publicSummary: false,   // a tracker record type: its rows show the coded fields and the source's words, never a summary
  dataset: 'strategic-measures', recordType: 'ogm_measures', prefix: 'GM', label: 'Measure', plural: 'Strategic Measures', apiPath: '/v1/strategic-measures',
  slug: 'strategic-measures', area: 'observatories',
  fields: FIELDS, sourceTypes: SOURCE_TYPES, officialSourceTypes: ['official_record', 'official_page'], statusField: 'status', checklist,
  normalise: (r) => (r.event_date ? { date_key: r.event_date } : r.effective_date ? { date_key: r.effective_date } : {}),
  searchText: (r) => [r.jurisdiction, r.instrument_title, r.issuing_body, r.source_quote, r.article].filter(Boolean).join(' '),
  card: (r) => ({ track: r.track ?? null, jurisdiction: r.jurisdiction ?? null, measure_type: r.measure_type ?? null, event_date: r.event_date ?? null, status: r.status ?? null }),
  keywords: ['export control', 'advanced computing', 'entity list', 'FLOP', 'investment'],
  staleAfterDays: 365,
  sorts: { date: 'x.event_date', jurisdiction: 'x.jurisdiction' },
  methodology: {
    wording: 'draft',
    rules: [
      { id: 'quoted', text: 'DRAFT — Every measure carries its official source and the source\'s own words; thresholds with their article; amounts as stated.' },
      { id: 'currencies', text: 'DRAFT — Amounts are never converted and never added up across currencies.' },
      { id: 'no_repetition', text: 'DRAFT — National strategies, action plans and agreements are records of the Global AI Law & Standards Database; a measure links to the record of its instrument and copies nothing.' },
    ],
    limitations: ['DRAFT — Not a complete record of any country\'s measures: it holds what the registered official sources show and the written rules select.'],
  },
});
