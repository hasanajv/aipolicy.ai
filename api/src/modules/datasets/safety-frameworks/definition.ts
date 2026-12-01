// Safety Frameworks (dataset 'safety-frameworks'; migration 312; docs/OBSERVATORIES.md §25). The AI Safety & Alignment
// observatory's framework item: ONE published version of an AI developer's frontier safety framework or policy — name and
// version as the document states them, the date the document (or its official page) states, the risk domains it covers
// (codebook; written keyword rules over the document's quoted words, or a person) and threshold excerpts, verbatim.
// The version history of a developer is the list of its items. Configuration only.
import { defineObservatory } from '../../observatory/registry.js';
import type { CheckItem, FieldDef, FullRecord, VocabMap } from '../../observatory/types.js';
import { RISK_DOMAINS } from './frameworks.js';

export const RISK_DOMAIN_VOCAB: VocabMap = RISK_DOMAINS as unknown as VocabMap;
export const DOMAINS_BASIS: VocabMap = {
  keyword_rule: { label: 'Written keyword rules over the document\'s quoted words' }, person: { label: 'A person\'s reading of the document' },
};
export const DATE_BASIS: VocabMap = {
  stated_in_document: { label: 'Stated in the document' }, developer_page: { label: 'Stated on the developer\'s page' },
  document_metadata: { label: 'From the document\'s metadata', definition: 'The document states no publication date; the date is the PDF\'s own creation date, to the month. A person checks it.' },
  file_name: { label: 'From the file name', definition: 'The document states no date; the developer\'s file name carries one. A person checks it.' },
};
const SOURCE_TYPES: VocabMap = { developer_document: { label: 'The developer\'s own document' }, developer_page: { label: 'The developer\'s own page' }, other: { label: 'Other' } };
const DATE = /^\d{4}(-\d{2}(-\d{2})?)?$/;

const FIELDS: FieldDef[] = [
  { name: 'title', label: 'Title (our neutral words)', kind: 'text', table: 'common', required: true, max: 300, help: 'e.g. "Anthropic — Responsible Scaling Policy, Version 3.0". Never a verdict or a ranking.' },
  { name: 'summary', label: 'Summary (our words, optional)', kind: 'longtext', table: 'common', max: 1500 },
  { name: 'country', label: 'Country of the developer', kind: 'country', table: 'common', filter: true },
  { name: 'date_key', label: 'Main date', kind: 'date', table: 'common', help: 'Set from the date the document states.' },
  { name: 'developer_name', label: 'Developer', kind: 'text', table: 'specific', required: true, max: 200, visibility: 'identity' },
  { name: 'developer_entity_id', label: 'Developer (entity)', kind: 'entity', table: 'specific', entity: { role: 'developer', types: ['CO', 'ORG'], nameField: 'developer_name' } },
  { name: 'framework_name', label: 'Framework (as titled)', kind: 'text', table: 'specific', required: true, max: 300, visibility: 'identity' },
  { name: 'version_label', label: 'Version (as stated)', kind: 'text', table: 'specific', max: 120 },
  { name: 'published_on', label: 'Date (as stated)', kind: 'date', table: 'specific', required: true },
  { name: 'date_quote', label: 'Words stating version and date', kind: 'longtext', table: 'specific', required: true, max: 600 },
  { name: 'date_basis', label: 'How the date is known', kind: 'enum', table: 'specific', vocab: DATE_BASIS },
  { name: 'date_evidence', label: 'Date evidence', kind: 'text', table: 'specific', max: 300 },
  { name: 'needs_person', label: 'Needs a person (internal)', kind: 'text', table: 'specific', public: false, max: 600 },
  { name: 'document_url', label: 'Document', kind: 'url', table: 'specific', required: true, visibility: 'identity' },
  { name: 'landing_url', label: 'Developer\'s page', kind: 'url', table: 'specific' },
  { name: 'risk_domains', label: 'Risk domains covered', kind: 'list', table: 'specific', vocab: RISK_DOMAIN_VOCAB, filter: true, facet: true },
  { name: 'domains_basis', label: 'How the domains were read', kind: 'enum', table: 'specific', vocab: DOMAINS_BASIS },
  { name: 'domain_quotes', label: 'The document\'s words naming its risk domains', kind: 'list', table: 'specific' },
  { name: 'thresholds_stated', label: 'Thresholds as stated (excerpts)', kind: 'list', table: 'specific' },
  { name: 'not_read_note', label: 'Document not read', kind: 'text', table: 'specific', max: 400 },
  { name: 'selection_basis', label: 'Selection basis (internal)', kind: 'text', table: 'specific', public: false },
];

function checklist(r: FullRecord): CheckItem[] {
  return [
    { id: 'quoted', ok: !!(r.document_url ?? '').trim() && !!(r.date_quote ?? '').trim(), blocking: true, text: 'The version has its document\'s address and the words stating its version and date' },
    { id: 'date_form', ok: !r.published_on || DATE.test(r.published_on), blocking: true, text: 'The date reads YYYY, YYYY-MM or YYYY-MM-DD, as the document gives it' },
    { id: 'domains_known', ok: (r.risk_domains ?? []).every((d: string) => d in RISK_DOMAIN_VOCAB), blocking: true, text: 'Risk domains use the codebook' },
    { id: 'domains_words', ok: !(r.risk_domains ?? []).length || (r.domain_quotes ?? []).length + (r.thresholds_stated ?? []).length > 0, blocking: true, text: 'Coded domains come with the document\'s words' },
    { id: 'quote_checked', ok: true, warn: true, text: 'Open the document and check that the quoted words are there, unchanged' },
    ...(r.needs_person ? [{ id: 'needs_person', ok: false, warn: true, text: `Needs a person: ${r.needs_person}` }] : []),
  ];
}

export const SAFETY_FRAMEWORKS = defineObservatory({
  publicSummary: false,   // a tracker record type: its rows show the coded fields and the source's words, never a summary
  dataset: 'safety-frameworks', recordType: 'osf_frameworks', prefix: 'SF', label: 'Framework version', plural: 'Safety Frameworks', apiPath: '/v1/safety-frameworks',
  slug: 'safety-frameworks', area: 'observatories',
  fields: FIELDS, sourceTypes: SOURCE_TYPES, officialSourceTypes: ['developer_document', 'developer_page'], checklist,
  normalise: (r) => (r.published_on ? { date_key: r.published_on } : {}),
  searchText: (r) => [r.developer_name, r.framework_name, r.version_label, ...(r.thresholds_stated ?? [])].filter(Boolean).join(' '),
  card: (r) => ({ developer: r.developer_name ?? null, framework: r.framework_name ?? null, version: r.version_label ?? null, published_on: r.published_on ?? null, risk_domains: r.risk_domains ?? [] }),
  keywords: ['responsible scaling policy', 'frontier safety framework', 'preparedness framework'],
  staleAfterDays: 365,
  sorts: { date: 'x.published_on', developer: 'lower(x.developer_name)' },
  methodology: {
    wording: 'draft',
    rules: [
      { id: 'quoted', text: 'DRAFT — Every version carries its document and the words that state its version and date. Thresholds are excerpts in the document\'s own words.' },
      { id: 'domains', text: 'DRAFT — Risk domains are coded by written keyword rules over the document\'s quoted words (or by a person); the words are shown with them.' },
      { id: 'rules', text: 'DRAFT — The listed documents are read again every month (no AI); a changed or new document is a candidate that is checked against its source before it is published (first release: an independent AI check or a person; monthly updates: approved by a person).' },
    ],
    limitations: ['DRAFT — A framework is shown as its developer writes it; aipolicy does not assess whether it is followed or adequate.'],
  },
});
