// AI Incident Map: the completeness rule's spec (modules/publishing/field-visibility.ts; owner, 24 Nov 2026, finishing
// package item 3). One rule per public field, by the name it has in the API and the downloads; companions go with it.
import { array, jsonArray, registerFieldSpec, text, value, type FieldRule } from '../modules/publishing/field-visibility.js';
import { FIELD_LABELS } from './constants.js';

const L = (n: string) => FIELD_LABELS[n] ?? n;
const id = (name: string, note: string, filled = text(`c.${name}`), w?: string[]): FieldRule => ({ name, label: L(name), class: 'identity', filled, note, ...(w ? { with: w } : {}) });
const field = (name: string, filled = text(`c.${name}`), w?: string[]): FieldRule => ({ name, label: L(name), class: 'field', filled, ...(w ? { with: w } : {}) });
/** Legal statuses where a sanction is possible: a decision of a court or regulator, or a settlement (never "not upheld"). */
const SANCTION_STATUSES = ['final_court_ruling', 'court_ruling_under_appeal', 'regulator_decision', 'regulator_decision_under_appeal', 'settlement_no_admission'];

export const INCIDENT_FIELDS = registerFieldSpec({
  dataset: 'incident-map', table: 'records', label: 'Cases', from: 'im_cases c', published: `c.state = 'published'`, candidates: `c.state IN ('candidate','in_review')`,
  fields: [
    id('id', 'identifier'), id('title', 'title'), id('country', 'jurisdiction', text('c.country'), ['country_name']), id('other_countries', 'jurisdiction (further countries; empty = none)', array('c.other_countries')),
    id('date_key', 'date of record (the date that places the case on the timeline)'), id('legal_status', 'status', text('c.legal_status'), ['status_group']),
    id('status_as_of', 'date of record of the status'), id('status_source_url', 'source of the status'),
    id('sources', 'sources', `EXISTS (SELECT 1 FROM im_sources s WHERE s.case_id = c.id)`, ['sources_count', 'first_source_url']),
    id('timeline', 'dated events of the record', `EXISTS (SELECT 1 FROM im_timeline t WHERE t.case_id = c.id)`),
    id('related', 'links to related records (empty = none confirmed)', jsonArray('c.related')),
    field('case_name'), field('summary'), field('what_the_system_did'), field('place'), field('date_start'), field('sector'), field('system_name'), field('system_type'),
    field('ai_involved'), field('deployer'), field('deployer_type'), field('developer'), field('harm_types', array('c.harm_types')), field('affected_groups', array('c.affected_groups')),
    field('protected_grounds', array('c.protected_grounds')), field('people_affected'), field('outcome'), field('evidence_grade'),
    { name: 'lat', label: 'Latitude and longitude', class: 'subset', filled: `c.lat IS NOT NULL AND c.lon IS NOT NULL`, with: ['lon', 'has_point'],
      subset: { sql: text('c.place'), label: 'that concern a specific place (place given)' } },
    { name: 'subject_position', label: L('subject_position'), class: 'subset', filled: text('c.subject_position'),
      subset: { sql: `c.status_group IN ('alleged_or_pending', 'reported')`, label: 'that are alleged, pending or reported (where the position is required)' } },
    { name: 'sanction_amount', label: 'Sanction amount and currency', class: 'subset', filled: value('c.sanction_amount'), with: ['sanction_currency'],
      subset: { sql: `c.legal_status IN (${SANCTION_STATUSES.map((s) => `'${s}'`).join(', ')})`, label: 'decided by a court or regulator, or settled' } },
    // M2.2 brief fields (public behind `publication.incident_brief_fields_public`).
    { ...field('region'), label: 'Region' }, { ...field('city'), label: 'City' }, { ...field('investigation_date'), label: 'Date the investigation opened' },
    { ...field('proceeding'), label: 'Proceeding' }, { ...field('subject_position_date'), label: 'Date of the organisation\'s position' },
    { name: 'authority', label: 'Court, regulator or inquiry body', class: 'field', filled: text('c.authority_entity_id'), with: ['authority_name', 'authority_entity_id', 'authority_role'] },
  ],
});
