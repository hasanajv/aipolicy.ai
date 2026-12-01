// Safety Commitments (dataset 'safety-commitments'; migration 311; docs/OBSERVATORIES.md §25). The AI Safety & Alignment
// observatory's commitments-vs-delivery item: ONE public promise of ONE AI developer — the instrument's own words, the words
// that name the developer, the date, the due date where the instrument sets one, and the evidence of delivery as a public
// source states it, with that source's words. On the shared scaffold (sources, claims, versions, verification, review, the
// monthly gate). Configuration only.
//
// THE RULES (also enforced by the database, migration 311): every promise carries the instrument's address and words and
// the words naming the developer (osc_quoted); done / done after the stated date / partial need the evidence's address and
// words (osc_delivery_evidenced); our title never ranks or passes a verdict (osc_never_ranks). "No public evidence found"
// means none was found where we looked. Collectors create CANDIDATES only; a person publishes. Public wording is DRAFT.
import { defineObservatory } from '../../observatory/registry.js';
import type { CheckItem, FieldDef, FullRecord, VocabMap } from '../../observatory/types.js';
import { CHECKED_BEFORE_PUBLICATION } from '../review-basis.js';

export const INSTRUMENT_VOCAB: VocabMap = {
  seoul_frontier_2024: { label: 'Frontier AI Safety Commitments (Seoul, 2024)', definition: 'The commitments agreed by organisations at the AI Seoul Summit, May 2024, as published by the UK government.' },
  us_voluntary_2023: { label: 'US voluntary commitments (2023)', definition: 'Voluntary commitments of AI companies announced by the White House in July and September 2023.' },
  eu_gpai_code_2025: { label: 'EU General-Purpose AI Code of Practice (2025)', definition: 'The code published by the European Commission in July 2025; signatories as listed on the Commission\'s page.' },
  developer_framework: { label: 'The developer\'s own framework', definition: 'A promise a developer makes in its own published safety framework or policy.' },
  other: { label: 'Other' },
};
export const DELIVERY_VOCAB: VocabMap = {
  done: { label: 'Done', definition: 'A public source shows the promised deliverable, on or before the stated date (or no date was set).' },
  done_after_due: { label: 'Done after the stated date', definition: 'A public source shows the promised deliverable, dated after the date the instrument set.' },
  partial: { label: 'Partial', definition: 'A public source shows part of the promised deliverable (a person\'s decision, with the source\'s words).' },
  no_public_evidence: { label: 'No public evidence found', definition: 'A person looked in the places named in Sources & method and found none. It does not mean nothing was done.' },
  not_yet_due: { label: 'Not yet due', definition: 'The date the instrument set has not been reached.' },
  not_assessed: { label: 'Not yet assessed', definition: 'Nobody has checked the delivery yet, or the promise has no dated public deliverable.' },
};
export const SOURCE_TYPES: VocabMap = {
  official_page: { label: 'Official page of the government or body' }, developer_document: { label: 'The developer\'s own document or page' },
  official_record: { label: 'Official record' }, other: { label: 'Other' },
};
const DATE = /^\d{4}(-\d{2}(-\d{2})?)?$/;

const FIELDS: FieldDef[] = [
  { name: 'title', label: 'Title (our neutral words)', kind: 'text', table: 'common', required: true, max: 300, help: 'e.g. "Anthropic — Frontier AI Safety Commitments (Seoul, 2024): publish a safety framework". Never a verdict or a ranking.' },
  { name: 'summary', label: 'Summary (our words, optional)', kind: 'longtext', table: 'common', max: 1500 },
  { name: 'country', label: 'Country of the developer', kind: 'country', table: 'common', filter: true },
  { name: 'date_key', label: 'Main date', kind: 'date', table: 'common', help: 'Set from the date the promise was made.' },
  { name: 'developer_name', label: 'Developer (as the instrument names it)', kind: 'text', table: 'specific', required: true, max: 200, visibility: 'identity' },
  { name: 'developer_entity_id', label: 'Developer (entity)', kind: 'entity', table: 'specific', entity: { role: 'developer', types: ['CO', 'ORG'], nameField: 'developer_name' } },
  { name: 'instrument', label: 'Instrument', kind: 'enum', table: 'specific', vocab: INSTRUMENT_VOCAB, required: true, filter: true, facet: true, visibility: 'identity' },
  { name: 'instrument_title', label: 'Instrument (as titled)', kind: 'text', table: 'specific', max: 400 },
  { name: 'promise_quote', label: 'The promise, in the instrument\'s words', kind: 'longtext', table: 'specific', required: true, max: 2000 },
  { name: 'promise_url', label: 'Instrument (address)', kind: 'url', table: 'specific', required: true },
  { name: 'named_quote', label: 'Words naming the developer', kind: 'longtext', table: 'specific', required: true, max: 1200 },
  { name: 'made_on', label: 'Date of the instrument', kind: 'date', table: 'specific', required: true, help: 'The date the instrument was published or the list updated — NOT a signature date unless the source states one.' },
  { name: 'made_on_basis', label: 'What this date is', kind: 'text', table: 'specific', max: 300 },
  { name: 'signed_on', label: 'Signature date (only when a source states it)', kind: 'date', table: 'specific' },
  { name: 'signed_on_note', label: 'Signature date note', kind: 'text', table: 'specific', max: 300 },
  { name: 'due_on', label: 'Due by (as the instrument sets it)', kind: 'date', table: 'specific' },
  { name: 'due_quote', label: 'Words that set the due date', kind: 'longtext', table: 'specific', max: 600 },
  { name: 'due_url', label: 'Source of the due date', kind: 'url', table: 'specific' },
  { name: 'delivery_status', label: 'Evidence of delivery', kind: 'enum', table: 'specific', vocab: DELIVERY_VOCAB, required: true, filter: true, facet: true },
  { name: 'delivery_url', label: 'Evidence (address)', kind: 'url', table: 'specific' },
  { name: 'delivery_quote', label: 'Evidence, in its source\'s words', kind: 'longtext', table: 'specific', max: 1200 },
  { name: 'delivery_on', label: 'Date of the evidence', kind: 'date', table: 'specific' },
  { name: 'delivery_checked_on', label: 'Delivery last checked', kind: 'date', table: 'specific' },
  { name: 'delivery_on_basis', label: 'How the evidence\'s date is known', kind: 'text', table: 'specific', max: 300 },
  { name: 'needs_person', label: 'Needs a person (internal)', kind: 'text', table: 'specific', public: false, max: 600 },
  { name: 'delivery_basis', label: 'How the status was set (internal)', kind: 'text', table: 'specific', public: false },
  { name: 'selection_basis', label: 'Selection basis (internal)', kind: 'text', table: 'specific', public: false },
];

function checklist(r: FullRecord): CheckItem[] {
  const evidenced = ['done', 'done_after_due', 'partial'].includes(r.delivery_status);
  return [
    { id: 'promise', ok: !!(r.promise_quote ?? '').trim() && !!(r.promise_url ?? '').trim() && !!(r.named_quote ?? '').trim(), blocking: true, text: 'The promise has the instrument\'s address and words and the words naming the developer' },
    { id: 'dates', ok: [r.made_on, r.due_on, r.delivery_on].every((d) => !d || DATE.test(d)), blocking: true, text: 'Dates read YYYY, YYYY-MM or YYYY-MM-DD, as the source gives them' },
    { id: 'evidence', ok: !evidenced || (!!(r.delivery_url ?? '').trim() && !!(r.delivery_quote ?? '').trim()), blocking: true, text: 'A status of delivery has the evidence\'s address and words' },
    { id: 'due', ok: r.delivery_status !== 'done_after_due' || !!r.due_on, blocking: true, text: '"Done after the stated date" needs the due date and its source' },
    { id: 'quote_checked', ok: true, warn: true, text: 'Open the instrument and the evidence and check that the quoted words are there, unchanged' },
    ...(r.needs_person ? [{ id: 'needs_person', ok: false, warn: true, text: `Needs a person: ${r.needs_person}` }] : []),
    { id: 'neutral', ok: true, text: 'Shown as what the sources state. "No public evidence found" only after a person looked in the places named in Sources & method.' },
  ];
}

export const SAFETY_COMMITMENTS = defineObservatory({
  publicSummary: false,   // a tracker record type: its rows show the coded fields and the source's words, never a summary
  dataset: 'safety-commitments', recordType: 'osc_commitments', prefix: 'SC', label: 'Commitment', plural: 'Safety Commitments', apiPath: '/v1/safety-commitments',
  slug: 'safety-commitments', area: 'observatories',
  fields: FIELDS, sourceTypes: SOURCE_TYPES, officialSourceTypes: ['official_page', 'official_record', 'developer_document'], statusField: 'delivery_status', checklist,
  normalise: (r) => (r.made_on ? { date_key: r.made_on } : {}),
  searchText: (r) => [r.developer_name, r.instrument_title, r.promise_quote, r.delivery_quote].filter(Boolean).join(' '),
  card: (r) => ({ developer: r.developer_name ?? null, instrument: r.instrument ?? null, instrument_label: INSTRUMENT_VOCAB[r.instrument]?.label ?? null, made_on: r.made_on ?? null, due_on: r.due_on ?? null,
    delivery_status: r.delivery_status ?? null }),
  keywords: ['commitment', 'safety framework', 'code of practice'],
  staleAfterDays: 365,
  sorts: { date: 'x.made_on', developer: 'lower(x.developer_name)' },
  methodology: {
    wording: 'draft',
    rules: [
      { id: 'quoted', text: 'DRAFT — Every promise is quoted from its instrument, with the words that name the developer. Our title is neutral and never passes a verdict.' },
      { id: 'delivery', text: 'DRAFT — The evidence of delivery is what a public source shows, quoted. For the Seoul commitments a written rule proposes it from the developer\'s published safety frameworks (date of the first version against the summit date); a person decides.' },
      { id: 'rules', text: `DRAFT — Candidates come from the instruments' official pages by written rules (no AI in the collection); ${CHECKED_BEFORE_PUBLICATION}.` },
    ],
    limitations: ['DRAFT — "No public evidence found" means none was found where we looked; it does not mean nothing was done. Not an assessment of any developer.'],
  },
});
