// The observatory registry (M3.0). `defineObservatory` checks a definition once and wires it into the shared layers
// that need to know the record type: record versions (modules/publishing/versions.ts) and the unified review list
// (modules/review/sync.ts). Search, publication states and data quality read obs_records generically.
// The observatories themselves live in src/modules/datasets/<name>/ and are imported by src/modules/datasets/index.ts.
import { registerVersionSubject } from '../publishing/versions.js';
import { registerQueue } from '../review/sync.js';
import { array, registerFieldSpec, text, type FieldRule, type FieldSpec } from '../publishing/field-visibility.js';
import type { FieldDef, ObservatoryDef } from './types.js';

const REGISTRY = new Map<string, ObservatoryDef>();

/** The common columns a definition may list as fields (table 'common'). */
export const COMMON_COLUMNS = ['title', 'summary', 'country', 'other_countries', 'jurisdiction', 'date_key', 'reviewer', 'next_review_at', 'method_note', 'review_note', 'editor_notes'] as const;
/** Common columns a person may set besides the defined fields. Internal ones are never public. */
export const INTERNAL_COMMON = ['reviewer', 'next_review_at', 'method_note', 'review_note', 'editor_notes'] as const;

export const specificFields = (d: ObservatoryDef) => d.fields.filter((f) => f.table === 'specific');
export const commonFields = (d: ObservatoryDef) => d.fields.filter((f) => f.table === 'common');
export const isPublicField = (f: FieldDef) => f.public !== false;
export const isRequired = (f: FieldDef, r: Record<string, any>) => (typeof f.required === 'function' ? f.required(r) : !!f.required);

/** SQL snapshot of one record as versioned: common columns without volatile ones, specific columns, sources, events, links. */
export function snapshotSql(d: ObservatoryDef): string {
  return `SELECT o.id AS id, (to_jsonb(o) - 'updated_at' - 'record_version' - 'pub_state' - 'public_updated_at' - 'last_checked_at' - 'search_text' - 'card')
      || (to_jsonb(x) - 'id') || jsonb_build_object(
      'sources', coalesce((SELECT jsonb_agg(jsonb_build_object('url', s.url, 'title', s.title, 'publisher', s.publisher, 'source_type', s.source_type, 'role', s.role, 'date', s.date,
        'language', s.language, 'quote', s.quote, 'supports', s.supports, 'source_id', s.source_id) ORDER BY s.position, s.id) FROM obs_sources s WHERE s.record_id = o.id), '[]'::jsonb),
      'events', coalesce((SELECT jsonb_agg(jsonb_build_object('date', e.date, 'event_type', e.event_type, 'description', e.description, 'source_index', e.source_index) ORDER BY e.position, e.id) FROM obs_events e WHERE e.record_id = o.id), '[]'::jsonb),
      'links', coalesce((SELECT jsonb_agg(jsonb_build_object('target_type', l.target_type, 'target_id', l.target_id, 'relation', l.relation, 'state', l.state) ORDER BY l.id) FROM obs_links l WHERE l.record_id = o.id), '[]'::jsonb)) AS snap
    FROM obs_records o JOIN ${d.recordType} x ON x.id = o.id WHERE o.record_type = '${d.recordType}'`;
}

/** Common columns that identify a record (title, jurisdiction, main date): always shown by the completeness rule. */
const IDENTITY_COMMON = ['title', 'country', 'other_countries', 'jurisdiction', 'date_key'];
/** The name a field has in public answers and exports (the main date is `date`). */
export const publicNameOf = (f: FieldDef) => (f.name === 'date_key' ? 'date' : f.name);
/** The field a basis or source column goes with: `<x>_basis`, `<x>_source`, `<x>_source_url` of a field `<x>`, `<x>_name`, `<x>_stated`, `<x>_status` or `<x>_text`. */
function companionOf(f: FieldDef, all: FieldDef[]): FieldDef | null {
  if (f.visibility && typeof f.visibility === 'object' && 'with' in f.visibility) { const w = f.visibility.with; return all.find((x) => x.name === w) ?? null; }
  if (f.visibility) return null;
  const m = /^(.+?)_(basis|source|source_url)$/.exec(f.name);
  if (!m) return null;
  return all.find((x) => x !== f && [m[1], `${m[1]}_name`, `${m[1]}_stated`, `${m[1]}_status`, `${m[1]}_text`].includes(x.name) && !/_(basis|source|source_url)$/.test(x.name)) ?? null;
}
/** The completeness-rule spec of an observatory (modules/publishing/field-visibility.ts), built from its definition. */
export function observatoryFieldSpec(d: ObservatoryDef): FieldSpec {
  const pub = d.fields.filter((f) => isPublicField(f) && f.kind !== 'entity');
  const companions = new Map<string, string[]>();
  const rules: FieldRule[] = [];
  for (const f of pub) {
    const host = companionOf(f, pub);
    if (host) { companions.set(host.name, [...(companions.get(host.name) ?? []), f.name, ...(f.kind === 'enum' ? [`${f.name}_label`] : [])]); continue; }
  }
  for (const f of pub) {
    if (companionOf(f, pub)) continue;
    const col = f.table === 'common' ? `o."${f.name}"` : `x."${f.name}"`;
    const filled = f.kind === 'list' || f.kind === 'countries' ? array(col) : text(col);
    const identity = f.visibility === 'identity' || (f.table === 'common' && IDENTITY_COMMON.includes(f.name)) || f.name === d.statusField || f.name === 'status_as_of';
    const sub = f.visibility && typeof f.visibility === 'object' && 'subset' in f.visibility ? f.visibility : null;
    const withNames = [...(f.kind === 'enum' ? [`${f.name}_label`] : []), ...(f.name === 'country' ? ['country_name'] : []), ...(companions.get(f.name) ?? [])];
    rules.push({ name: publicNameOf(f), label: f.label, class: identity ? 'identity' : sub ? 'subset' : 'field', filled, ...(sub ? { subset: { sql: sub.subset, label: sub.label } } : {}),
      ...(withNames.length ? { with: withNames } : {}),
      ...(identity ? { note: f.name === d.statusField ? 'status' : f.name === 'status_as_of' ? 'date of record' : f.visibility === 'identity' ? 'identity or main link' : f.name === 'date_key' ? 'date of record' : f.name === 'title' ? 'title' : 'jurisdiction' } : {}) });
  }
  return { dataset: d.dataset, table: 'records', label: d.plural, from: `obs_records o JOIN ${d.recordType} x ON x.id = o.id`,
    published: `o.dataset = '${d.dataset}' AND o.state = 'published'`, watch: ['obs_records', d.recordType], candidates: `o.dataset = '${d.dataset}' AND o.state IN ('candidate','in_review')`, fields: rules };
}

/** A record held by an independent source check is listed in the review queue publication_held instead (migration 257). */
const HELD = (id: string) => `EXISTS (SELECT 1 FROM pub_holds h WHERE h.subject_type = 'obs_records' AND h.subject_id = ${id} AND h.state = 'held')`;

/** A retired dataset (e.g. Procurement, migration 256) has no review tasks: nothing of it can be published. */
const RETIRED = (dataset: string) => `EXISTS (SELECT 1 FROM ds_datasets r WHERE r.id = '${dataset}' AND r.status = 'retired')`;

export function defineObservatory(d: ObservatoryDef): ObservatoryDef {
  if (!/^[A-Z]{2}$/.test(d.prefix)) throw new Error(`observatory ${d.dataset}: the prefix must be two capital letters`);
  if (!/^[a-z][a-z_]{2,40}$/.test(d.recordType)) throw new Error(`observatory ${d.dataset}: invalid record type`);
  const names = new Set<string>();
  for (const f of d.fields) {
    if (!/^[a-z][a-z0-9_]*$/.test(f.name) || names.has(f.name)) throw new Error(`observatory ${d.dataset}: invalid or duplicate field ${f.name}`);
    if (f.table === 'common' && !(COMMON_COLUMNS as readonly string[]).includes(f.name)) throw new Error(`observatory ${d.dataset}: ${f.name} is not a common column`);
    if (f.kind === 'enum' && !f.vocab) throw new Error(`observatory ${d.dataset}: enum ${f.name} without a vocabulary`);
    names.add(f.name);
  }
  const prev = REGISTRY.get(d.dataset);
  if (prev && prev !== d) throw new Error(`observatory ${d.dataset} is defined twice`);
  if ([...REGISTRY.values()].some((x) => x !== d && (x.prefix === d.prefix || x.recordType === d.recordType))) throw new Error(`observatory ${d.dataset}: prefix or record type already used`);
  REGISTRY.set(d.dataset, d);
  registerFieldSpec(observatoryFieldSpec(d));
  registerVersionSubject(d.recordType, { snap: snapshotSql(d), native: (s) => `${s}->>'state'`, history: 'obs_history' });
  registerQueue({
    queue: `observatory_${d.dataset.replace(/-/g, '_')}`, label: `${d.label}s in review (${d.plural})`, dataset: d.dataset, area: d.area, legacy_table: `obs_records:${d.dataset}`,
    select: `SELECT o.id, '${d.recordType}', o.id, CASE WHEN o.state = 'candidate' THEN 'candidate' ELSE 'new_record' END, o.title, 1,
        CASE WHEN o.created_by_kind = 'system' THEN 'B' ELSE 'C' END, CASE WHEN o.state = 'in_review' THEN 3 ELSE 6 END, 'high',
        array_remove(ARRAY['Names a real organisation: a person checks it against its sources before publication',
          CASE WHEN o.origin LIKE 'seed:%' THEN 'Candidate from our own data (' || substr(o.origin, 6) || ')' WHEN o.origin LIKE 'collector:%' THEN 'Collected from ' || substr(o.origin, 11) END], NULL),
        'open', o.state, o.reviewer, '#/observatory/${d.slug}/record/' || o.id, o.created_at, false
      FROM obs_records o WHERE o.dataset = '${d.dataset}' AND o.state IN ('candidate','in_review') AND NOT ${HELD('o.id')} AND NOT ${RETIRED(d.dataset)}`,
    native: `SELECT count(*)::int AS n FROM obs_records o WHERE o.dataset = '${d.dataset}' AND o.state IN ('candidate','in_review') AND NOT ${HELD('o.id')} AND NOT ${RETIRED(d.dataset)}`,
  });
  return d;
}

export const observatories = () => [...REGISTRY.values()];
export const observatory = (dataset: string) => REGISTRY.get(dataset) ?? null;
export const observatoryBySlug = (slug: string) => [...REGISTRY.values()].find((d) => d.slug === slug) ?? null;
