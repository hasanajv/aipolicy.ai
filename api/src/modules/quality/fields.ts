// Field rules of the four public datasets, for completeness (verification dimension "completeness", M1.9) and the data
// quality report (M1.14). Field names are the columns of each dataset's table; the controlled vocabularies are added by
// the report job (src/jobs/quality-report.ts), which may read the dataset modules (this module may not, rule R4).
//
// Required fields are those each dataset's own rules already require: the Incident Map specification (validateCase),
// the Register's import rule (validateEntry) and the Law & Standards record (kind, subtype, title — applyProposal — plus
// the status and summary every published record shows). Optional fields are the ones the public pages show when present.
import type { RecordSpec } from './validate.js';

export type DatasetSubject = 'intel_records' | 'intel_institutions' | 'im_cases' | 'algo_systems';
export const SUBJECTS: DatasetSubject[] = ['intel_records', 'intel_institutions', 'im_cases', 'algo_systems'];
export const SUBJECT_LABEL: Record<DatasetSubject, string> = {
  intel_records: 'Law & Standards record', intel_institutions: 'Law & Standards institution', im_cases: 'Incident Map case', algo_systems: 'Algorithm Register entry',
};
/** The dataset (ds_datasets id) and the admin area of each record type. */
export const SUBJECT_DATASET: Record<DatasetSubject, string> = { intel_records: 'law-and-standards', intel_institutions: 'law-and-standards', im_cases: 'incident-map', algo_systems: 'algorithm-register' };

export const FIELD_RULES: Record<DatasetSubject, RecordSpec> = {
  intel_records: {
    title: { required: true }, kind: { required: true }, subtype: { required: true }, status: { required: true }, summary: { required: true },
    country: { kind: 'jurisdiction', when: (r) => r.country != null },
    official_url: { kind: 'url' }, institution_id: {}, original_title: {}, original_language: {},
    adopted_on: { kind: 'date', when: (r) => r.kind === 'legal' }, in_force_on: { kind: 'date', when: (r) => r.in_force_on != null },
    published_on: { kind: 'date', when: (r) => r.published_on != null }, introduced_on: { kind: 'date', when: (r) => r.introduced_on != null },
  },
  intel_institutions: {
    name: { required: true }, type: { required: true }, country: { kind: 'jurisdiction', when: (r) => r.country != null },
    website: { kind: 'url' }, mandate: {}, established_on: { kind: 'date' }, original_name: {},
  },
  im_cases: {
    title: { required: true }, summary: { required: true }, what_the_system_did: { required: true }, country: { required: true, kind: 'country' },
    date_start: { required: true, kind: 'date' }, date_key: { required: true, kind: 'date' }, status_as_of: { required: true, kind: 'date' },
    sector: { required: true }, system_type: { required: true }, ai_involved: { required: true }, deployer: { required: true }, deployer_type: { required: true },
    legal_status: { required: true }, evidence_grade: { required: true }, harm_types: { required: true, kind: 'list' },
    status_source_url: { kind: 'url' }, place: {}, developer: {}, system_name: {}, outcome: {},
    subject_position: { when: (r) => r.status_group != null && r.status_group !== 'established' },
  },
  algo_systems: {
    source_id: { required: true }, entry_url: { required: true, kind: 'url' }, retrieved_at: { required: true }, jurisdiction: { required: true, kind: 'jurisdiction' },
    public_body: { required: true }, name_original: { required: true },
    description_original: {}, developer: {}, start_date: {}, language: {}, name_en: {},
  },
};
