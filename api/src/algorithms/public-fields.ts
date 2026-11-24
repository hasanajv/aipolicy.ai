// Global Algorithm Register: the completeness rule's spec (modules/publishing/field-visibility.ts; owner, 24 Nov 2026,
// finishing package item 3). One rule per public field, by its name in the export (algorithms/constants.ts
// EXPORT_COLUMNS); `with` lists the other names the same field has in the API (list items, labels, bases).
//
// "Filled" follows the register's design: the coded answers "not_stated" (status, technology, impact assessment,
// personal data, developed, role in decisions) and "not_coded" (policy area, function) are answers of the coding, so
// they count as filled. A policy area, function or role withheld because only a keyword rule gave it (migration 205) is
// empty for the public, so it does not count. Published = what the public lists by default (not hidden, not withdrawn).
import { registerFieldSpec, text, type FieldRule } from '../modules/publishing/field-visibility.js';
import { FIELD_LABELS } from './constants.js';
import { PUBLIC_JOIN } from './public-coding.js';

const L = (n: string) => FIELD_LABELS[n] ?? n;
const id = (name: string, note: string, w?: string[], filled = text(`s.${name}`)): FieldRule => ({ name, label: L(name), class: 'identity', filled, note, ...(w ? { with: w } : {}) });
const field = (name: string, w?: string[], filled = text(`s.${name}`)): FieldRule => ({ name, label: L(name), class: 'field', filled, ...(w ? { with: w } : {}) });

export const REGISTER_FIELDS = registerFieldSpec({
  dataset: 'algorithm-register', table: 'records', label: 'Register entries', from: `algo_systems s ${PUBLIC_JOIN}`,
  published: `s.hidden_at IS NULL AND s.withdrawn_at IS NULL`, watch: ['algo_systems', 'algo_coding_confirmations'],
  fields: [
    id('id', 'identifier'), id('kind', 'kind of source the entry comes from', ['kind_label']), id('jurisdiction', 'jurisdiction', ['country', 'country_name']),
    id('name_original', 'title (system name as published)', ['name']), id('source_name', 'source', ['source'], text('s.source_id')), id('source_id', 'source'), id('source_record_id', 'identifier in the source'),
    id('entry_url', 'link to the entry'), id('source_updated', 'date of record (the source\'s own date)'), id('retrieved_at', 'date of record (retrieval)'),
    id('first_seen', 'date of record (first snapshot)'), id('last_seen', 'date of record (latest snapshot)'), id('withdrawn_at', 'status (withdrawn from the source)'),
    id('status', 'status', ['src_status']),
    field('level'), { name: 'subnational_unit', label: L('subnational_unit'), class: 'subset', filled: text('s.subnational_unit'), subset: { sql: `s.level IN ('regional', 'local')`, label: 'of regional or local bodies' } },
    field('public_body'), field('public_body_type'), field('name_en'), field('language', ['language_name']), field('description_original'),
    field('start_date', ['start_year']),
    { name: 'end_date', label: L('end_date'), class: 'subset', filled: text('s.end_date'), subset: { sql: `s.status = 'decommissioned'`, label: 'that are decommissioned' } },
    field('policy_area', ['policy_area_basis'], text('pc.policy_area')), field('function', ['function_basis'], text('pc.function')),
    field('technology', ['technology_basis']), field('automation_level', ['automation_basis', 'role', 'role_basis'], text('pc.automation_level')),
    field('src_category'), field('src_risk_label'), field('impact_assessment'),
    { name: 'impact_assessment_detail', label: L('impact_assessment_detail'), class: 'subset', filled: text('s.impact_assessment_detail'),
      subset: { sql: `s.impact_assessment IN ('yes', 'no')`, label: 'whose source states whether an impact assessment was made' } },
    field('personal_data'), field('human_oversight_original'), field('legal_basis_original'), field('developer'), field('developer_type'), field('contact_original'),
    field('possible_duplicate_of', ['possible_duplicates']), field('notes'),
  ],
});

/** A codebook entry names one or several columns by label ("Human oversight / Legal basis"); it is left out when every
 *  column it names is hidden (a label part matches a hidden field's label exactly or as its beginning). */
export function codebookShown(entryLabel: string, hidden: Set<string>): boolean {
  const hiddenLabels = [...hidden].map((n) => FIELD_LABELS[n]).filter((x): x is string => !!x);
  const parts = entryLabel.split(/\s+\/\s+|,\s+/).map((x) => x.trim()).filter(Boolean);
  return !parts.length || !parts.every((p) => hiddenLabels.some((l) => l === p || l.startsWith(`${p} `) || l.startsWith(`${p}(`)));
}
