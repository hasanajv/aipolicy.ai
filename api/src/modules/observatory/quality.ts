// Data-quality rules of the observatories (M3.0) for the daily quality report (modules/quality/report.ts): the field
// rules come from each definition (kinds, vocabularies, required and conditionally required fields), the sources from
// obs_sources, the last check from obs_records.last_checked_at. Rejected and archived records are not checked.
import type { ExtraQuality } from '../quality/report.js';
import { observatories } from './registry.js';
import { recordSpec } from './store.js';

export function observatoryQuality(): ExtraQuality[] {
  return observatories().map((d) => ({
    subject_type: d.recordType, dataset: d.dataset,
    load: `SELECT o.*, x.*, o.id AS _id, o.title AS _title, o.pub_state AS _pub_state, (SELECT count(*)::int FROM obs_sources s WHERE s.record_id = o.id) AS _sources,
        o.last_checked_at AS _last_checked, false AS _flag_outdated
      FROM obs_records o JOIN ${d.recordType} x ON x.id = o.id WHERE o.dataset = '${d.dataset}' AND o.pub_state NOT IN ('archived','withdrawn')`,
    spec: { rules: () => ({ title: { required: true }, summary: { required: true }, country: { kind: 'jurisdiction', when: (r) => r.country != null }, ...recordSpec(d), ...Object.fromEntries(Object.entries(d.extraVocab ?? {}).map(([f, v]) => [f, { vocab: v }])) }),
      staleAfterDays: d.staleAfterDays, lastChecked: 'the last check by a person (obs_records.last_checked_at, set when a person approves or re-checks the record)' },
  }));
}
