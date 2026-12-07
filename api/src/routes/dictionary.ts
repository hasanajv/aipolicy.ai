// M8.5 (machine-readable part) — one data dictionary per public dataset, served at <dataset API>/dictionary.json
// (docs/API.md §6). Brief §16: "each dataset: data dictionary".
//
// NOTHING HERE IS NEW WORDING. Every name, label, type, definition and list of values is read from the code that already
// defines the dataset and already serves it publicly:
//   * observatories     their definition.ts (FieldDef label, kind, help, vocabularies) and the export's own columns
//                       (modules/observatory/public.ts exportRows, called with no rows);
//   * Incident Map      incidents/constants.ts (EXPORT_COLUMNS, FIELD_LABELS, CODEBOOK, the vocabularies of /meta);
//   * Algorithm Register algorithms/constants.ts (EXPORT_COLUMNS, FIELD_LABELS, CODEBOOK, the vocabularies of /meta);
//   * Law & Standards   intel/export-workbook.ts (the column definitions of the public workbook, "also the data dictionary");
//   * Governance Implementation  its export tables (codebook and observations) and the value statuses of its codebook.
// A column for which the code holds no definition has `description: null` (never an invented one).
// `dictionary_version` is a hash of the dictionary's content: it changes exactly when a definition changes, and every
// snapshot (routes/public-api.ts) records the version it was taken under.
import crypto from 'node:crypto';
import type { Db } from '../db.js';
import { DOWNLOADS } from '../account/downloads.js';
import { OBSERVATORY_DEFS } from '../modules/datasets/index.js';
import { PUB, exportRows, publicFields, vocabList } from '../modules/observatory/public.js';
import type { FieldDef, ObservatoryDef, VocabMap } from '../modules/observatory/types.js';
import * as IM from '../incidents/constants.js';
import * as AL from '../algorithms/constants.js';
import { RECORD_COLS, INSTITUTION_COLS, lawWorkbookVisibility, publicColumns, type Column } from '../intel/export-workbook.js';
import { ENUM_FILTERS as IM_FILTERS } from './incidents.js';
import { ENUM_CODES as AL_CODES } from './algorithms.js';
import { codebookTable, observationsTable } from '../modules/datasets/governance-implementation/export.js';
import { VALUE_STATUSES } from '../modules/datasets/governance-implementation/codebook.js';
import { aggregateFields } from './registry.js';
import { computeVisibility } from '../modules/publishing/field-visibility.js';
import { INCIDENT_FIELDS as INCIDENT_SPEC } from '../incidents/public-fields.js';
import { REGISTER_FIELDS as REGISTER_SPEC } from '../algorithms/public-fields.js';

export type JsonType = 'string' | 'integer' | 'number' | 'boolean' | 'array';
export interface DictValue { code: string; label: string; definition: string | null }
export interface DictField { name: string; label: string; type: JsonType; format?: string; description: string | null; values?: DictValue[] }
export interface DictTable { name: string; label: string; downloads: string[]; fields: DictField[] }
export interface Dictionary { dataset: string; api: string; tables: DictTable[] }

/** The datasets with a dictionary: ds_datasets id → public API root. The Bias Registry: its published aggregate tables only. */
/** Datasets on the scaffold that are not listed publicly yet, by design (owner's approval pending; docs/OBSERVATORIES.md §11). */
export const UNLISTED_BY_DESIGN = ['ai-models', 'research-publications', 'observatory-developments', 'safety-commitments', 'safety-frameworks', 'strategic-measures', 'ai-risk-register', 'ai-security-incidents', 'ai-risk-assessments', 'socioeconomic-evidence', 'socioeconomic-indicators', 'public-opinion-ai', 'where-to-turn', 'commitments-tracker', 'public-procurement'];   // where-to-turn: listed at its go-live threshold (jobs/where-to-turn-live.ts). + Field Developments (migration 310): shown on the observatory pages only
export const DICTIONARY_DATASETS: { dataset: string; api: string }[] = [
  { dataset: 'incident-map', api: '/v1/incidents' },
  { dataset: 'law-and-standards', api: '/v1/intel' },
  { dataset: 'algorithm-register', api: '/v1/algorithms' },
  // The two record datasets of the intelligence observatories (migration 290) get their dictionary when the owner lists
  // them (a dictionary is served for listed datasets only): remove them from UNLISTED_BY_DESIGN in the same change.
  ...OBSERVATORY_DEFS.filter((d) => !UNLISTED_BY_DESIGN.includes(d.dataset)).map((d) => ({ dataset: d.dataset, api: d.apiPath })),
  { dataset: 'governance-implementation', api: '/v1/governance-implementation' },
  { dataset: 'bias-registry', api: '/v1/registry' },
];

const DOWNLOAD_DB: Record<string, string> = { intel: 'law-and-standards', algorithms: 'algorithm-register', incidents: 'incident-map' };
const downloadsOf = (dataset: string, filter: (path: string) => boolean = () => true) =>
  Object.entries(DOWNLOADS).filter(([p, s]) => (DOWNLOAD_DB[s.database] ?? s.database) === dataset && filter(p)).map(([p]) => p).sort();

const values = (m: Record<string, unknown> | undefined): DictValue[] | undefined => m && Object.entries(m).map(([code, v]) => (typeof v === 'string'
  ? { code, label: v, definition: null }
  : { code, label: String((v as { label?: unknown }).label ?? code), definition: ((v as { definition?: unknown }).definition as string | undefined) ?? null }));

// ------------------------------------------------------------------ observatories
const OBS_TYPE: Record<string, { type: JsonType; format?: string }> = {
  text: { type: 'string' }, longtext: { type: 'string' }, enum: { type: 'string' }, url: { type: 'string', format: 'uri' }, entity: { type: 'string' },
  country: { type: 'string', format: 'country-code' }, countries: { type: 'string', format: 'list' }, list: { type: 'string', format: 'list' },
  date: { type: 'string', format: 'partial-date' }, number: { type: 'number' }, currency: { type: 'string', format: 'currency-code' },
};
const OBS_FIXED: Record<string, { type: JsonType; format?: string }> = {
  id: { type: 'string' }, date: { type: 'string', format: 'partial-date' }, sources_count: { type: 'integer' }, official_source_url: { type: 'string', format: 'uri' },
  published_at: { type: 'string', format: 'date' }, updated_at: { type: 'string', format: 'date' }, url: { type: 'string', format: 'uri' },
};

async function observatoryDictionary(db: Db, d: ObservatoryDef): Promise<DictTable[]> {
  const t = await exportRows(db, d, `${PUB} AND false`, [], () => null, null, 'structure');
  const byName = new Map<string, FieldDef>(publicFields(d).map((f) => [f.name === 'date_key' ? 'date' : f.name, f]));
  const fields = t.head.map((name, i): DictField => {
    const f = byName.get(name);
    const ty = f ? OBS_TYPE[f.kind] ?? { type: 'string' as const } : OBS_FIXED[name] ?? { type: 'string' as const };
    return { name, label: t.labels[i]!, ...ty, description: f?.help ?? null, ...(f?.kind === 'enum' && f.vocab ? { values: vocabList(f.vocab as VocabMap) } : {}) };
  });
  return [{ name: 'records', label: d.plural, downloads: downloadsOf(d.dataset), fields }];
}

// ------------------------------------------------------------------ codebook matching (Incident Map, Register)
/** The codebook entry for a column label: entries name one or several labels ("Country code / Country", "Place, Latitude, Longitude"). */
function codebookMeaning(entries: readonly (readonly string[])[], label: string): string | null {
  const parts = (s: string) => s.split(/\s+\/\s+|,\s+/).map((x) => x.trim());
  const exact = entries.find((e) => parts(e[0]!).includes(label));
  if (exact) return exact[1]!;
  const prefix = entries.find((e) => parts(e[0]!).some((p) => label.startsWith(`${p} `) || label.startsWith(`${p}(`)));
  return prefix ? prefix[1]! : null;
}

async function incidentDictionary(db: Db): Promise<DictTable[]> {
  const v = await computeVisibility(db, INCIDENT_SPEC);
  const enums: Record<string, Record<string, unknown>> = { evidence_grade: IM.EVIDENCE_GRADES };
  for (const f of Object.values(IM_FILTERS)) enums[f.col.replace(/^c\./, '')] = f.labels;
  const arrays = new Set<string>(IM.ARRAY_FIELDS), numbers = new Set<string>(IM.NUMBER_FIELDS);
  const partial = new Set(['date_start', 'date_key', 'status_as_of']);
  const fields = IM.EXPORT_COLUMNS.filter((name) => v.lists(name)).map((name): DictField => {
    const label = IM.FIELD_LABELS[name] ?? name;
    const ty: Pick<DictField, 'type' | 'format'> = arrays.has(name) ? { type: 'string', format: 'list' } : numbers.has(name) ? { type: 'number' } : name === 'sources_count' ? { type: 'integer' }
      : partial.has(name) ? { type: 'string', format: 'partial-date' } : /_url$/.test(name) ? { type: 'string', format: 'uri' } : { type: 'string' };
    return { name, label, ...ty, description: codebookMeaning(IM.CODEBOOK, label), ...(enums[name] ? { values: values(enums[name]) } : {}) };
  });
  return [{ name: 'cases', label: 'Cases', downloads: downloadsOf('incident-map'), fields }];
}

async function registerDictionary(db: Db): Promise<DictTable[]> {
  const v = await computeVisibility(db, REGISTER_SPEC);
  const column: Record<string, string> = { role: 'automation_level' };
  const enums: Record<string, Record<string, unknown>> = { developer_type: AL.DEVELOPER_TYPES, public_body_type: AL.BODY_TYPES };
  for (const [param, codes] of Object.entries(AL_CODES)) enums[column[param] ?? param] = codes;
  const fields = AL.EXPORT_COLUMNS.filter(([name]) => v.lists(name)).map(([name]): DictField => {
    const label = AL.FIELD_LABELS[name] ?? name;
    const ty: Pick<DictField, 'type' | 'format'> = /_url$/.test(name) ? { type: 'string', format: 'uri' } : name === 'retrieved_at' ? { type: 'string', format: 'date-time' } : { type: 'string' };
    return { name, label, ...ty, description: codebookMeaning(AL.CODEBOOK, label), ...(enums[name] ? { values: values(enums[name]) } : {}) };
  });
  return [{ name: 'systems', label: 'Register entries', downloads: downloadsOf('algorithm-register'), fields }];
}

// ------------------------------------------------------------------ Law & Standards (the public workbook's columns)
const fromColumns = (cols: Column[]): DictField[] => cols.filter((c) => !c.internal).map((c) => ({
  name: c.header, label: c.header, type: 'string',
  ...(c.link ? { format: 'uri' } : /_on$/.test(c.key) || c.key === 'date' ? { format: 'partial-date' } : {}),
  description: c.desc,
}));
async function lawDictionary(db: Db): Promise<DictTable[]> {
  const v = await lawWorkbookVisibility(db);
  return [
    { name: 'records', label: 'Policy and Regulatory Records', downloads: downloadsOf('law-and-standards', (p) => !p.includes('/institutions/')), fields: fromColumns(publicColumns('records', RECORD_COLS, v, 'structure')) },
    { name: 'institutions', label: 'Institutional Developments', downloads: downloadsOf('law-and-standards', (p) => p.endsWith('/dataset/download') || p.includes('/institutions/') || p.endsWith('/export.r.zip')), fields: fromColumns(publicColumns('institutions', INSTITUTION_COLS, v, 'structure')) },
  ];
}

// ------------------------------------------------------------------ Governance Implementation (codebook and observations)
async function governanceDictionary(db: Db): Promise<DictTable[]> {
  const asFields = (t: { head: string[]; labels: string[] }): DictField[] => t.head.map((name, i) => ({
    name, label: t.labels[i]!, type: /^value_number$/.test(name) ? 'number' : 'string',
    ...(/url$/.test(name) ? { format: 'uri' } : /(_on|_date|^as_of)$/.test(name) ? { format: 'date' } : {}),
    description: null, ...(name === 'value_status' ? { values: values(VALUE_STATUSES as unknown as Record<string, unknown>) } : {}),
  }));
  const codebook = await codebookTable(db, null);
  const obs = await observationsTable(db, null, 'structure');
  return [
    { name: 'codebook', label: 'Codebook', downloads: downloadsOf('governance-implementation', (p) => p.includes('/codebook.')), fields: asFields(codebook) },
    { name: 'observations', label: 'Observations', downloads: downloadsOf('governance-implementation', (p) => p.includes('/observations.')), fields: asFields(obs) },
  ];
}

// ------------------------------------------------------------------ Bias Registry (the published aggregate tables only)
function registryDictionary(cellMin: number): DictTable[] {
  const F = aggregateFields(cellMin);
  return (Object.keys(F) as (keyof typeof F)[]).map((name) => ({ name, label: F[name].label, downloads: downloadsOf('bias-registry'),
    fields: F[name].fields.map((f) => ({ name: f.name, label: f.label, type: f.type as JsonType, ...(f.format ? { format: f.format } : {}), description: f.description ?? null,
      ...(f.values ? { values: f.values.map((v) => ({ code: v.code, label: v.label, definition: v.definition ?? null })) } : {}) })) }));
}

/** The tables of one dataset's dictionary (null: the dataset has none). */
export async function dictionaryTables(db: Db, dataset: string, cellMin = 10): Promise<DictTable[] | null> {
  const obs = OBSERVATORY_DEFS.find((d) => d.dataset === dataset);
  if (obs) return observatoryDictionary(db, obs);
  if (dataset === 'incident-map') return incidentDictionary(db);
  if (dataset === 'algorithm-register') return registerDictionary(db);
  if (dataset === 'law-and-standards') return lawDictionary(db);
  if (dataset === 'governance-implementation') return governanceDictionary(db);
  if (dataset === 'bias-registry') return registryDictionary(cellMin);
  return null;
}

/** sha256 of the canonical JSON of the tables, shortened: the version of a dictionary. */
export const dictionaryVersion = (tables: DictTable[]) => `sha256:${crypto.createHash('sha256').update(JSON.stringify(tables)).digest('hex').slice(0, 16)}`;

/**
 * The dictionary's description of the columns of one download table, in the order of `head` (the export's own column
 * names): what the "Download for R" packages type and label their columns from. A column the dictionary does not list
 * (e.g. one behind a publication switch) is text, labelled with the export's own label.
 */
export async function fieldsFor(db: Db, dataset: string, table: string, head: string[], labels: string[] = []): Promise<DictField[]> {
  const t = (await dictionaryTables(db, dataset))?.find((x) => x.name === table);
  const byName = new Map((t?.fields ?? []).map((f) => [f.name, f]));
  return head.map((name, i) => byName.get(name) ?? { name, label: labels[i] ?? name, type: 'string', description: null });
}
