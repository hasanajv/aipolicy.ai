// Which fields of a dataset the public sees: the completeness rule (owner, 24 Nov 2026, finishing package item 3:
// "fields (categories) with so many missing values that they make a dataset look incomplete are removed from public
// views and downloads (kept internally)"; docs/DATASETS.md "Sparse fields"; reports/SPARSE-FIELDS-2026-11-24.md).
//
// THE RULE (lead's rule under the owner's instruction). A field is shown publicly only when it is filled for at least
// the threshold share of the dataset's PUBLISHED records (configuration centre `publication.sparse_field_threshold_percent`,
// default 50: "at least half"). Two exceptions:
//   * identity fields (id, title or name, jurisdiction, source or link, dates of record, status, licence and citation)
//     are always shown;
//   * a field that applies only to a defined subset of records (award fields only for awarded procurement, results
//     only for completed evaluations, a lifecycle date only for records at that stage) is judged within its subset.
// A dataset with NO published record is not judged: every field is kept (its dictionary and codebook still describe
// it), but no page or download shows a column that no published record has — which, with nothing published, is every
// field that is not an identity field.
//
// Computed live from the data (one aggregate query over the published records), so a field comes back on its own the
// moment enough records have it; nothing is stored. The result is kept in memory per database connection only while the
// watched tables are unchanged (their row count and newest row version, `xmin`) and the threshold is the same. Hidden fields are never deleted: the admin, review,
// versions and the data model keep them. Every public surface asks this module — record pages and list columns (via the
// API answers), filters and facets, the API, the data dictionaries and every download (CSV, Excel, JSON, R).
//
// "Filled" is decided per field by its spec (`filled`, SQL over the dataset's own alias). Honest coded values such as
// "not stated" or "not coded" count as filled where the dataset's design defines them as an answer; a column default that
// nobody set (Law & Standards' "unknown" flags) does not.
//
// This module reads the datasets only through the SQL in the specs that the dataset modules register here; it imports
// no dataset module (scripts/check-boundaries.mjs, R4).
import type { Db } from '../../db.js';
import { getSetting } from '../config/store.js';

export const THRESHOLD_SETTING = 'publication.sparse_field_threshold_percent';

/** identity: always shown; subset: judged within `subset`; field: judged over all published records. */
export type FieldClass = 'identity' | 'subset' | 'field';
export interface FieldRule {
  /** The public name (an API key, an export column): what a surface asks about. */
  name: string;
  label: string;
  class: FieldClass;
  /** SQL condition over the spec's aliases: this record has a value. */
  filled: string;
  /** class 'subset': the records the field applies to (SQL condition) and how the report names them. */
  subset?: { sql: string; label: string };
  /** Other public names that go with this field (its label, basis or source column, a derived column). */
  with?: string[];
  /** Why an identity field is one, or how "filled" is read (shown in the report). */
  note?: string;
}
export interface FieldSpec {
  /** ds_datasets id. */
  dataset: string;
  /** The table of the dataset this spec covers ('records' unless the dataset publishes several tables). */
  table: string;
  label: string;
  /** FROM clause with the aliases the conditions use. */
  from: string;
  /** The public condition: exactly the published records the public routes show. */
  published: string;
  /** Records waiting for review (for the report's indication when nothing is published). */
  candidates?: string;
  /** Tables whose change can change the result (default: the first table of `from`). */
  watch?: string[];
  fields: FieldRule[];
}
export interface FieldResult {
  name: string; label: string; class: FieldClass; filled: number; base: number; rate: number | null; shown: boolean; reason: string;
  subset?: string; note?: string; with?: string[];
}
export interface Visibility {
  dataset: string; table: string; threshold: number; published: number;
  /** No published record: nothing is judged; the structure (dictionary, codebook, filters' vocabularies) keeps every field. */
  noData: boolean;
  fields: FieldResult[];
  /** Public names a data surface (record, list, facet, download) leaves out. */
  hidden: Set<string>;
  /** Public names a structure surface (dictionary, /meta, codebook) leaves out: `hidden`, except while nothing is published. */
  hiddenStructure: Set<string>;
  /** Whether a data surface shows this public name (names the spec does not know are shown). */
  shows(name: string): boolean;
  /** Whether a structure surface lists this public name. */
  lists(name: string): boolean;
}

// ------------------------------------------------------------------ filled conditions (helpers for the specs)
/** Text with something in it. */
export const text = (col: string) => `nullif(btrim(${col}::text), '') IS NOT NULL`;
/** A non-empty array. */
export const array = (col: string) => `coalesce(cardinality(${col}), 0) > 0`;
/** Any value (numbers, booleans, dates, timestamps). */
export const value = (col: string) => `${col} IS NOT NULL`;
/** A non-empty JSON array. */
export const jsonArray = (col: string) => `coalesce(jsonb_array_length(CASE WHEN jsonb_typeof(${col}) = 'array' THEN ${col} END), 0) > 0`;
/** Text other than a default that nobody set (e.g. 'unknown'). */
export const textExcept = (col: string, defaults: string[]) => `(${text(col)} AND ${col}::text NOT IN (${defaults.map((d) => `'${d.replace(/'/g, "''")}'`).join(', ')}))`;
export const sqlList = (a: readonly string[]) => a.map((x) => `'${x.replace(/'/g, "''")}'`).join(', ');

// ------------------------------------------------------------------ registry of specs (for the report and the admin)
const SPECS = new Map<string, FieldSpec>();
const keyOf = (dataset: string, table: string) => `${dataset}:${table}`;
export function registerFieldSpec(spec: FieldSpec): FieldSpec {
  const names = new Set<string>();
  for (const f of spec.fields) {
    if (names.has(f.name)) throw new Error(`field spec ${spec.dataset}/${spec.table}: duplicate field ${f.name}`);
    if (f.class === 'subset' && !f.subset) throw new Error(`field spec ${spec.dataset}/${spec.table}: ${f.name} is a subset field without its subset`);
    names.add(f.name);
  }
  SPECS.set(keyOf(spec.dataset, spec.table), spec);
  return spec;
}
export const fieldSpecs = () => [...SPECS.values()];
export const fieldSpec = (dataset: string, table = 'records') => SPECS.get(keyOf(dataset, table)) ?? null;

/** The threshold as a share (0–1). 0 switches the rule off (every field shown, except empty ones while nothing is published). */
export async function threshold(db: Db): Promise<number> {
  const pct = await getSetting<number>(db, THRESHOLD_SETTING).catch(() => 50);
  return Math.min(100, Math.max(0, Number(pct))) / 100;
}

/** Fill counts of a spec's fields over `scope` ('published' or 'candidates'). */
export async function fillCounts(db: Db, spec: FieldSpec, scope: 'published' | 'candidates' = 'published') {
  const where = scope === 'published' ? spec.published : spec.candidates;
  if (!where) return { n: 0, counts: new Map<string, { filled: number; base: number }>() };
  const sel = spec.fields.map((f, i) => {
    const base = f.subset ? `count(*) FILTER (WHERE ${f.subset.sql})::int AS b${i}` : null;
    const filled = `count(*) FILTER (WHERE ${f.subset ? `(${f.subset.sql}) AND ` : ''}(${f.filled}))::int AS f${i}`;
    return [filled, base].filter(Boolean).join(', ');
  });
  const row = (await db.query<Record<string, number>>(`SELECT count(*)::int AS n${sel.length ? ', ' + sel.join(', ') : ''} FROM ${spec.from} WHERE ${where}`)).rows[0]!;
  const n = Number(row.n);
  return { n, counts: new Map(spec.fields.map((f, i) => [f.name, { filled: Number(row[`f${i}`]), base: f.subset ? Number(row[`b${i}`]) : n }])) };
}

const pct = (r: number) => `${Math.round(r * 1000) / 10}%`;

// Results per database object, kept while the watched tables are unchanged (count and newest row version).
const CACHE = new WeakMap<Db, Map<string, { fp: string; v: Visibility }>>();
const watchedTables = (spec: FieldSpec) => spec.watch ?? [/^\s*([a-z_][a-z0-9_]*)/i.exec(spec.from)![1]!];
async function fingerprint(db: Db, spec: FieldSpec, t: number) {
  const parts = watchedTables(spec).map((x) => `(SELECT count(*)::text || ':' || coalesce(max(xmin::text::bigint), 0)::text FROM ${x})`);
  const r = (await db.query<{ fp: string }>(`SELECT ${parts.join(` || '|' || `)} AS fp`)).rows[0]!;
  return `${t}|${r.fp}`;
}

/** Judge every field of a spec on the published records. */
export async function computeVisibility(db: Db, spec: FieldSpec, o: { threshold?: number } = {}): Promise<Visibility> {
  const t = o.threshold ?? (await threshold(db));
  const key = keyOf(spec.dataset, spec.table);
  const fp = await fingerprint(db, spec, t).catch(() => null);
  const hit = fp ? CACHE.get(db)?.get(key) : undefined;
  if (hit && hit.fp === fp) return hit.v;
  const v = await judge(db, spec, t);
  if (fp) { if (!CACHE.has(db)) CACHE.set(db, new Map()); CACHE.get(db)!.set(key, { fp, v }); }
  return v;
}

async function judge(db: Db, spec: FieldSpec, t: number): Promise<Visibility> {
  const { n, counts } = await fillCounts(db, spec, 'published');
  const noData = n === 0;
  const fields: FieldResult[] = spec.fields.map((f) => {
    const c = counts.get(f.name)!;
    const rate = c.base ? c.filled / c.base : null;
    let shown: boolean, reason: string;
    if (f.class === 'identity') { shown = true; reason = `identity field${f.note ? ` (${f.note})` : ''}: always shown`; }
    else if (noData) { shown = false; reason = 'no published record yet: the field is kept and comes back as soon as a published record has it'; }
    else if (!c.base) { shown = false; reason = `no published record in its subset (${f.subset!.label})`; }
    else if (t === 0) { shown = c.filled > 0; reason = shown ? 'rule switched off (threshold 0%)' : 'no published record has it'; }
    else {
      shown = rate! >= t;
      const of = f.class === 'subset' ? ` of the published records ${f.subset!.label} (${c.base})` : ` of the published records (${c.base})`;
      reason = `${shown ? 'filled for' : 'filled for only'} ${pct(rate!)}${of}; threshold ${pct(t)}`;
    }
    return { name: f.name, label: f.label, class: f.class, filled: c.filled, base: c.base, rate, shown, reason,
      ...(f.subset ? { subset: f.subset.label } : {}), ...(f.note ? { note: f.note } : {}), ...(f.with?.length ? { with: f.with } : {}) };
  });
  const hidden = new Set<string>();
  for (const f of fields) if (!f.shown) { hidden.add(f.name); for (const w of f.with ?? []) hidden.add(w); }
  const hiddenStructure = noData ? new Set<string>() : hidden;
  return { dataset: spec.dataset, table: spec.table, threshold: t, published: n, noData, fields, hidden, hiddenStructure,
    shows: (name) => !hidden.has(name), lists: (name) => !hiddenStructure.has(name) };
}

/** The visibility of a registered dataset table (every field shown when the dataset registered no spec). */
export async function fieldVisibility(db: Db, dataset: string, table = 'records'): Promise<Visibility> {
  const spec = fieldSpec(dataset, table);
  if (spec) return computeVisibility(db, spec);
  const none = new Set<string>();
  return { dataset, table, threshold: await threshold(db), published: 0, noData: false, fields: [], hidden: none, hiddenStructure: none, shows: () => true, lists: () => true };
}

/** An object without the keys a data surface hides. */
export function omitHidden<T extends Record<string, unknown>>(v: Visibility, o: T): T {
  if (!v.hidden.size) return o;
  const out: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(o)) if (!v.hidden.has(k)) out[k] = x;
  return out as T;
}

/** A table (head, labels, rows) without the columns a data surface hides. */
export function dropHiddenColumns<T extends { head: string[]; labels: string[]; data: unknown[][] }>(v: Visibility, t: T): T {
  const keep = t.head.map((h, i) => (v.shows(h) ? i : -1)).filter((i) => i >= 0);
  if (keep.length === t.head.length) return t;
  return { ...t, head: keep.map((i) => t.head[i]!), labels: keep.map((i) => t.labels[i]!), data: t.data.map((r) => keep.map((i) => r[i])) };
}

/** The public summary of a dataset's field visibility (GET /v1/datasets/:id/fields; the admin adds the counts). */
export function publicSummary(v: Visibility) {
  return {
    dataset: v.dataset, table: v.table, threshold_percent: Math.round(v.threshold * 100), published_records: v.published, judged: !v.noData,
    fields: v.fields.map((f) => ({ name: f.name, label: f.label, class: f.class, shown: f.shown, filled_percent: f.rate == null ? null : Math.round(f.rate * 1000) / 10, ...(f.subset ? { subset: f.subset } : {}) })),
  };
}
