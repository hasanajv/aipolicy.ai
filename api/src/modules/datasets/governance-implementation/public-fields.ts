// AI Governance Implementation Observatory: the completeness rule's spec for the public observations (modules/publishing/
// field-visibility.ts; owner, 24 Nov 2026, finishing package item 3), by the column names of the observations download.
// The codebook (the indicators' definitions) is the dataset's documentation, not records: it is not judged.
import { registerFieldSpec, text, value, type FieldRule } from '../../publishing/field-visibility.js';

const id = (name: string, label: string, note: string, w?: string[], filled = text(`o.${name}`)): FieldRule => ({ name, label, class: 'identity', filled, note, ...(w ? { with: w } : {}) });
const VALUE = `o.value_status = 'value'`;
const valued = (name: string, label: string, filled = text(`o.${name}`)): FieldRule => ({ name, label, class: 'subset', filled, subset: { sql: VALUE, label: 'that carry a value (not a missing-data state)' } });
const field = (name: string, label: string, filled = text(`o.${name}`), w?: string[]): FieldRule => ({ name, label, class: 'field', filled, ...(w ? { with: w } : {}) });

export const GOVERNANCE_OBSERVATION_FIELDS = registerFieldSpec({
  dataset: 'governance-implementation', table: 'observations', label: 'Observations', from: 'gov_public_observations o', published: 'true', watch: ['gov_observations', 'gov_indicators', 'ds_datasets'],
  fields: [
    id('indicator_id', 'Indicator', 'identifier', ['indicator', 'indicator_version', 'url']), id('jurisdiction', 'Jurisdiction', 'jurisdiction', ['jurisdiction_name']),
    id('period', 'Period', 'date of record', ['as_of'], value('o.period')), id('value_status', 'Value status', 'status', ['value_status_label']),
    id('source_url', 'Source', 'source', ['source_licence']), id('confirmed_on', 'Confirmed on', 'date of record', [], value('o.confirmed_at')),
    { name: 'value', label: 'Value', class: 'subset', filled: `(${text('o.value_code')} OR o.value_number IS NOT NULL OR ${text('o.value_date')} OR ${text('o.value_text')})`, subset: { sql: VALUE, label: 'that carry a value (not a missing-data state)' } },
    valued('value_code', 'Value (code)'), valued('value_number', 'Value (number)', value('o.value_number')), valued('value_currency', 'Currency'), valued('value_date', 'Value (date)', value('o.value_date')), valued('value_text', 'Value (text)'),
    field('source_title', 'Source title'), field('source_publisher', 'Source publisher'), field('evidence_quote', 'Evidence (short quotation)'),
    field('evidence_records', 'Evidence records on aipolicy', `coalesce(jsonb_array_length(CASE WHEN jsonb_typeof(o.evidence_refs) = 'array' THEN o.evidence_refs END), 0) > 0`), field('coding_note', 'Coding note'), field('search_note', 'What was searched'),
    field('searched_on', 'Searched on', value('o.searched_on')), field('origin', 'Origin'),
  ],
});
