// Public shapes of the AI Governance Implementation Observatory. Values come ONLY from the view gov_public_observations
// (confirmed by a person, indicator approved, coded under its approved version). Never a score, an index, a rank, a
// total across indicators or an order of jurisdictions by value: jurisdictions are always listed by name, and each value
// is shown per indicator. A missing-data state carries no value (value null) and its own label — never 0 or "no".
// Staff names are internal: the public sees that a researcher approved, when, and under which methodology reference.
import type { Db } from '../../../db.js';
import { LAYERS, VALUE_STATUSES, type AllowedValue } from './codebook.js';
import { RULES } from './derive.js';

const day = (v: unknown) => (v ? new Date(v as string).toISOString().slice(0, 10) : null);
export const STATUS_LABEL: Record<string, string> = { draft: 'Draft — awaiting a researcher\'s approval', approved: 'Approved by a researcher', withdrawn: 'Withdrawn' };

export function publicIndicator(i: any) {
  return {
    id: i.id, name: i.name, dimension: i.dimension, dimension_label: i.dimension_label ?? null, layer: i.layer, layer_label: LAYERS[i.layer as keyof typeof LAYERS]?.label ?? i.layer,
    concept: i.concept, operational_definition: i.operational_definition, unit: i.unit, value_type: i.value_type, allowed_values: (i.allowed_values ?? []) as AllowedValue[],
    source: i.source_description, coding_rules: i.coding_rules, evidence_requirements: i.evidence_requirements, missing_data_treatment: i.missing_data_treatment,
    update_frequency: i.update_frequency, limitations: i.limitations,
    derived_from_platform_data: i.derivation ? (RULES[i.derivation]?.label ?? null) : null,
    version: i.version, status: i.status, status_label: STATUS_LABEL[i.status] ?? i.status,
    approval: i.status === 'approved' ? { version: i.approved_version, approved_on: day(i.approved_at), methodology_ref: i.methodology_ref } : null,
  };
}

const refOut = (r: any) => ({ type: r.type ?? null, dataset: r.dataset ?? null, id: r.id ?? null, title: r.title ?? null, official_url: r.official_url ?? null, page: r.page ?? null,
  ...(r.entries_held != null ? { entries_held: r.entries_held } : {}) });

export function publicObservation(o: any, ind: { value_type: string; allowed_values: AllowedValue[] }) {
  const isValue = o.value_status === 'value';
  let label: string = VALUE_STATUSES[o.value_status as keyof typeof VALUE_STATUSES]?.label ?? o.value_status;
  if (isValue) {
    if (ind.value_type === 'categorical') label = ind.allowed_values.find((a) => a.code === o.value_code)?.label ?? o.value_code;
    else if (ind.value_type === 'count') label = String(Number(o.value_number));
    else if (ind.value_type === 'amount') label = `${Number(o.value_number)} ${o.value_currency}`;
    else if (ind.value_type === 'date') label = o.value_date;
    else label = o.value_text;
  }
  return {
    id: Number(o.id), indicator_id: o.indicator_id, indicator_version: o.indicator_version, jurisdiction: o.jurisdiction, jurisdiction_name: o.jurisdiction_name ?? null,
    period: o.period, as_of: o.as_of, value_status: o.value_status, value_status_label: VALUE_STATUSES[o.value_status as keyof typeof VALUE_STATUSES]?.label ?? o.value_status,
    value_label: label,
    value_code: isValue ? o.value_code : null, value_number: isValue && o.value_number != null ? Number(o.value_number) : null, value_currency: isValue ? o.value_currency : null,
    value_date: isValue ? o.value_date : null, value_text: isValue ? o.value_text : null,
    source: o.source_url ? { url: o.source_url, title: o.source_title, publisher: o.source_publisher } : null,
    evidence_quote: o.evidence_quote, evidence_records: ((o.evidence_refs ?? []) as any[]).map(refOut), coding_note: o.coding_note,
    search_note: o.value_status === 'no_evidence_found' ? o.search_note : null, searched_on: o.value_status === 'no_evidence_found' ? o.searched_on : null,
    origin: String(o.origin).startsWith('derived:') ? 'derived_from_platform_data' : 'coded_by_a_person',
    derivation: String(o.origin).startsWith('derived:') ? (RULES[String(o.origin).slice(8)]?.label ?? null) : null,
    confirmed_on: day(o.confirmed_at),
  };
}

/** The not-collected default for an approved indicator without an observation (never a value). */
export const notCollected = (indicatorId: string, jurisdiction: string, name: string | null) => ({
  id: null, indicator_id: indicatorId, jurisdiction, jurisdiction_name: name, period: null, as_of: null, value_status: 'not_collected', value_status_label: VALUE_STATUSES.not_collected.label,
  value_label: VALUE_STATUSES.not_collected.label, value_code: null, value_number: null, value_currency: null, value_date: null, value_text: null, source: null, evidence_quote: null,
  evidence_records: [], coding_note: null, search_note: null, searched_on: null, origin: null, derivation: null, confirmed_on: null,
});

export async function indicatorRows(db: Db, f: { dimension?: string; layer?: string; status?: string } = {}) {
  const w = [`i.status <> 'withdrawn'`], p: unknown[] = [];
  for (const k of ['dimension', 'layer', 'status'] as const) if (f[k]) { p.push(f[k]); w.push(`i.${k} = $${p.length}`); }
  return (await db.query<any>(`SELECT i.*, d.label AS dimension_label FROM gov_indicators i JOIN gov_dimensions d ON d.id = i.dimension WHERE ${w.join(' AND ')}
    ORDER BY d.position, i.position, i.id`, p)).rows;
}

/** Public observations of the jurisdiction or of the indicator, ordered by jurisdiction NAME and period (never by value). */
export async function publicObservations(db: Db, f: { indicator?: string; jurisdiction?: string }) {
  const w: string[] = [], p: unknown[] = [];
  if (f.indicator) { p.push(f.indicator); w.push(`o.indicator_id = $${p.length}`); }
  if (f.jurisdiction) { p.push(f.jurisdiction); w.push(`o.jurisdiction = $${p.length}`); }
  return (await db.query<any>(`SELECT o.*, c.name AS jurisdiction_name FROM gov_public_observations o JOIN countries c ON c.code = o.jurisdiction
    ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY c.name COLLATE "C", o.jurisdiction, o.indicator_id, o.period DESC, o.id`, p)).rows;
}
