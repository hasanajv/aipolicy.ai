// Global AI Law & Standards Database: the completeness rule's specs (modules/publishing/field-visibility.ts; owner,
// 24 Nov 2026, finishing package item 3). Three published tables: records, institutions and developments. Rules are
// named by the record's own column names (the API returns them as they are) and list the other names a field has in the
// API and the workbook columns (`with`).
//
// "Filled": the nine framework flags (f_*) and the institutions' powers default to "unknown" when nobody has assessed
// them (column default, never a coder's answer): "unknown" does not count. The lifecycle dates are judged within the
// records at the stage each date belongs to, as the record page expects them (site RecordPage "key dates").
import { array, registerFieldSpec, sqlList, text, textExcept, value, type FieldRule } from '../modules/publishing/field-visibility.js';
import { LEGAL_STATUSES } from './taxonomy.js';

const id = (name: string, label: string, note: string, w?: string[], filled = text(`r.${name}`)): FieldRule => ({ name, label, class: 'identity', filled, note, ...(w ? { with: w } : {}) });
const field = (name: string, label: string, w?: string[], filled = text(`r.${name}`)): FieldRule => ({ name, label, class: 'field', filled, ...(w ? { with: w } : {}) });
const stage = (name: string, label: string, statuses: string[], subset: string, kindLegal = true): FieldRule => ({ name, label, class: 'subset', filled: text(`r.${name}`),
  subset: { sql: `${kindLegal ? `r.kind = 'legal' AND ` : ''}r.status IN (${sqlList(statuses)})`, label: subset } });
const group = (g: string) => Object.entries(LEGAL_STATUSES).filter(([, v]) => v.group === g).map(([k]) => k);
const FLAGS: [string, string][] = [['f_risk_based', 'Risk-based regulation'], ['f_transparency', 'Transparency requirements'], ['f_human_oversight', 'Human oversight requirement'], ['f_data_governance', 'Data governance requirement'],
  ['f_accountability', 'Accountability requirement'], ['f_rights', 'Fundamental rights protections'], ['f_penalties', 'Penalties'], ['f_public_sector', 'Public-sector AI governance'], ['f_sandbox', 'Regulatory sandbox']];
const FACTS: [string, string][] = [['regulated_entities', 'Regulated entities'], ['technologies', 'Technologies covered'], ['risk_classification', 'Risk classification'], ['main_obligations', 'Main obligations'],
  ['transparency', 'Transparency'], ['human_oversight', 'Human oversight'], ['data_governance', 'Data governance'], ['accountability', 'Accountability'], ['rights_implications', 'Rights implications'], ['penalties', 'Penalties (text)'],
  ['objectives', 'Objectives'], ['budget', 'Budget (as stated)'], ['responsibilities', 'Responsibilities'], ['speaker', 'Speaker'], ['position_type', 'Kind of position'], ['main_positions', 'Main positions'],
  ['summary_detail', 'Detailed summary'], ['key_provisions', 'Key provisions'], ['implications', 'Implications'], ['gazette_ref', 'Official gazette reference']];
const ARRAYS = new Set(['regulated_entities', 'technologies']);

export const LAW_RECORD_FIELDS = registerFieldSpec({
  dataset: 'law-and-standards', table: 'records', label: 'Policy and regulatory records', from: 'intel_records r',
  published: `r.state = 'published' AND r.deleted_at IS NULL AND r.merged_into IS NULL`, candidates: `r.state = 'awaiting_verification' AND r.deleted_at IS NULL AND r.merged_into IS NULL`,
  fields: [
    id('id', 'Identifier', 'identifier', ['public_key']), id('kind', 'Record class', 'kind of record'), id('subtype', 'Record type', 'kind of record', ['type', 'type_code', 'type_label']),
    id('country', 'Country', 'jurisdiction (empty = international instrument)', ['country_code', 'country_name', 'country_slug']), id('title', 'Title', 'title', ['title_machine_translated']),
    id('original_title', 'Title in the original language', 'title (the official title in its own language, where it differs)'),
    id('status', 'Status', 'status', ['status_code', 'status_label']), id('official_url', 'Official text', 'link to the official text'),
    id('verification_outcome', 'Verification outcome', 'status of the verification', ['verification_at', 'verification_label', 'last_verified', 'verification', 'last_verified_at'], value('r.verification_outcome')),
    id('updated_at', 'Last change', 'date of record', ['version', 'published_at', 'created_at'], value('r.updated_at')),
    field('ai_relation', 'Relation to AI'), field('binding', 'Binding', ['binding_if_adopted'], value('r.binding')), field('adopted_on', 'Adopted on'),
    stage('in_force_on', 'In force on', [...group('applies'), ...group('adopted'), 'repealed'], 'adopted, in force, applicable, amended or repealed (legal instruments)'),
    stage('introduced_on', 'Introduced on', ['introduced', 'under_review'], 'introduced in or under review by a legislature (legal instruments)'),
    stage('announced_on', 'Announced on', ['announced', 'in_preparation'], 'announced or in preparation', false),
    stage('published_on', 'Officially published on', ['published'], 'with the status "published" (legal instruments)'),
    stage('applicable_on', 'Applicable from', ['partially_applicable', 'fully_applicable'], 'partially or fully applicable (legal instruments)'),
    stage('ends_on', 'Ended on', ['repealed'], 'repealed (legal instruments)'),
    field('enforcement_on', 'Enforcement from'), field('scope', 'Scope'), field('summary', 'Summary', ['analysis_origin']),
    field('sectors', 'Sectors', [], array('r.sectors')), field('themes', 'Themes', [], array('r.themes')), field('tags', 'Tags', [], array('r.tags')),
    field('evidence_grade', 'Evidence grade'), field('confidence', 'Extraction confidence'), field('original_language', 'Original language'),
    field('institution_id', 'Responsible institution', ['institution', 'institution_name', 'institution_ref'], value('r.institution_id')),
    ...FACTS.map(([n, l]) => field(n, l, [], ARRAYS.has(n) ? array(`r.${n}`) : text(`r.${n}`))),
    field('budget_amount', 'Budget amount', ['budget_currency'], value('r.budget_amount')),
    ...FLAGS.map(([n, l]) => field(n, l, [], textExcept(`r.${n}`, ['unknown']))),
  ],
});

export const LAW_INSTITUTION_FIELDS = registerFieldSpec({
  dataset: 'law-and-standards', table: 'institutions', label: 'Institutions', from: 'intel_institutions i', published: `i.state = 'published' AND i.deleted_at IS NULL`,
  candidates: `i.state = 'awaiting_verification' AND i.deleted_at IS NULL`,
  fields: [
    { name: 'id', label: 'Identifier', class: 'identity', filled: value('i.id'), note: 'identifier' },
    { name: 'name', label: 'Name', class: 'identity', filled: text('i.name'), note: 'name', with: [] },
    { name: 'original_name', label: 'Name in the original language', class: 'identity', filled: text('i.original_name'), note: 'name in its own language' },
    { name: 'country', label: 'Country', class: 'identity', filled: text('i.country'), note: 'jurisdiction', with: ['country_name', 'country_slug'] },
    { name: 'type', label: 'Type', class: 'identity', filled: text('i.type'), note: 'kind of institution', with: ['type_label'] },
    { name: 'status', label: 'Status', class: 'identity', filled: text('i.status'), note: 'status' },
    { name: 'website', label: 'Website', class: 'identity', filled: text('i.website'), note: 'link' },
    { name: 'verification_outcome', label: 'Verification outcome', class: 'identity', filled: value('i.verification_outcome'), note: 'status of the verification', with: ['verification_at', 'verification_label', 'last_verified_at'] },
    { name: 'mandate', label: 'Mandate', class: 'field', filled: text('i.mandate') },
    { name: 'legal_basis', label: 'Legal basis', class: 'field', filled: text('i.legal_basis') },
    { name: 'responsibilities', label: 'Responsibilities', class: 'field', filled: text('i.responsibilities') },
    { name: 'supervisory_powers', label: 'Supervisory powers', class: 'field', filled: textExcept('i.supervisory_powers', ['unknown']) },
    { name: 'enforcement_powers', label: 'Enforcement powers', class: 'field', filled: textExcept('i.enforcement_powers', ['unknown']) },
    { name: 'powers_note', label: 'Powers: note', class: 'field', filled: text('i.powers_note') },
    { name: 'established_on', label: 'Established on', class: 'field', filled: text('i.established_on') },
    { name: 'confidence', label: 'Extraction confidence', class: 'field', filled: text('i.confidence') },
  ],
});

export const LAW_DEVELOPMENT_FIELDS = registerFieldSpec({
  dataset: 'law-and-standards', table: 'developments', label: 'Developments', from: 'intel_public_developments d', published: 'true', watch: ['intel_developments', 'intel_records'],
  fields: [
    { name: 'id', label: 'Identifier', class: 'identity', filled: value('d.id'), note: 'identifier' },
    { name: 'headline', label: 'Headline', class: 'identity', filled: text('d.headline'), note: 'title' },
    { name: 'country', label: 'Country', class: 'identity', filled: text('d.country'), note: 'jurisdiction', with: ['country_name', 'country_slug'] },
    { name: 'category', label: 'Category', class: 'identity', filled: text('d.category'), note: 'kind of development', with: ['category_label'] },
    { name: 'event_on', label: 'Date of the event', class: 'identity', filled: text('d.event_on'), note: 'date of record', with: ['published_on'] },
    { name: 'record_id', label: 'Record concerned', class: 'identity', filled: value('d.record_id'), note: 'link to the record', with: ['record_title'] },
    { name: 'source_url', label: 'Source', class: 'identity', filled: text('d.source_url'), note: 'source', with: ['source_title'] },
    { name: 'summary', label: 'Summary', class: 'field', filled: text('d.summary') },
    { name: 'significance', label: 'Significance', class: 'field', filled: text('d.significance') },
    { name: 'status_after', label: 'Status after the event', class: 'field', filled: text('d.status_after') },
    { name: 'grade', label: 'Source grade', class: 'field', filled: text('d.grade') },
    { name: 'confidence', label: 'Extraction confidence', class: 'field', filled: text('d.confidence') },
    { name: 'sectors', label: 'Sectors', class: 'field', filled: array('d.sectors') },
    { name: 'institution_id', label: 'Institution', class: 'field', filled: `(d.institution_id IS NOT NULL OR ${text('d.institution_name')})`, with: ['institution', 'institution_name'] },
  ],
});
