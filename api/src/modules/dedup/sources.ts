// What the deduplication engine reads from each dataset (M4.9): one loader per dataset turns its records into the same
// shape — jurisdiction, kind, titles, date, official identifiers, addresses, the canonical entities it names, its
// publication state. Read in SQL only (boundary rule R4); nothing in a dataset is changed here.
import type { Db } from '../../db.js';
import { identifierKey, identifiersInUrl, urlKey } from './normalise.js';

export interface DedupRecord {
  id: string;
  dataset: string;
  subject_type: string;
  /** Kind of record inside the dataset (legal / policy / agreement; observatory record type): different kinds count against a pair. */
  kind: string | null;
  jurisdiction: string | null;
  title: string;
  /** Other names of the same record (original-language title, English name, case name). */
  titles: string[];
  date: string | null;
  identifiers: { scheme: string; value: string }[];
  urls: string[];
  /** Canonical entities the record names, as "role:entity id" (merged entities resolved to the entity kept). */
  entities: string[];
  /** The organisation as the record writes it (Register public body, Incident Map deployer). */
  org: string | null;
  /** Register: the source that lists the entry. */
  source: string | null;
  /** Register: the entry its own rule flagged as "possibly the same system". */
  flagged_with: string | null;
  pub_state: string;
}

const arr = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.trim() !== '') : []);
const ids = (list: { scheme: string; value: string | null | undefined }[]) =>
  list.map((x) => ({ scheme: x.scheme, value: identifierKey(x.value) })).filter((x): x is { scheme: string; value: string } => !!x.value);

/** The entity a mention points at, after merges ("role:id"). */
const MENTIONS = (subject: string, idExpr: string) => `coalesce((SELECT array_agg(DISTINCT m.role || ':' || coalesce(e.merged_into, e.id)) FROM ent_mentions m JOIN ent_entities e ON e.id = m.entity_id
  WHERE m.subject_type = '${subject}' AND m.subject_id = ${idExpr} AND m.gone_at IS NULL), '{}')`;

export interface DatasetSource {
  dataset: string; subject_type: string; label: string;
  load: (db: Db) => Promise<DedupRecord[]>;
}

export const LAW: DatasetSource = {
  dataset: 'law-and-standards', subject_type: 'intel_records', label: 'Law & Standards',
  load: async (db) => (await db.query<any>(`SELECT r.id::text AS id, r.kind, r.subtype, r.country, r.title, r.original_title, r.official_url, r.gazette_ref, r.state,
      coalesce(r.adopted_on, r.published_on, r.introduced_on, r.announced_on, r.in_force_on) AS date, r.institution_id::text AS inst
    FROM intel_records r WHERE r.deleted_at IS NULL AND r.merged_into IS NULL AND r.state <> 'rejected' ORDER BY r.id`)).rows.map((r) => ({
    id: r.id, dataset: 'law-and-standards', subject_type: 'intel_records', kind: r.kind, jurisdiction: r.country ?? null, title: r.title ?? '', titles: arr([r.original_title]),
    date: r.date ?? null, identifiers: [...ids([{ scheme: 'gazette', value: r.gazette_ref }]), ...identifiersInUrl(r.official_url)],
    urls: arr([urlKey(r.official_url)]), entities: r.inst ? [`issuing_institution:inst:${r.inst}`] : [], org: null, source: null, flagged_with: null,
    pub_state: r.state === 'published' ? 'published' : r.state === 'archived' ? 'archived' : 'in_review',
  })),
};

export const INCIDENTS: DatasetSource = {
  dataset: 'incident-map', subject_type: 'im_cases', label: 'Incident Map',
  load: async (db) => (await db.query<any>(`SELECT c.id, c.country, c.title, c.case_name, c.system_name, c.deployer, c.state, coalesce(nullif(c.date_key, ''), c.date_start) AS date,
      coalesce((SELECT array_agg(s.url ORDER BY s.position) FROM im_sources s WHERE s.case_id = c.id), '{}') AS urls, ${MENTIONS('im_cases', 'c.id')} AS entities
    FROM im_cases c WHERE c.state <> 'rejected' AND c.merged_into IS NULL ORDER BY c.id`)).rows.map((c) => ({
    id: c.id, dataset: 'incident-map', subject_type: 'im_cases', kind: null, jurisdiction: c.country ?? null, title: c.title ?? '', titles: arr([c.case_name]),
    date: c.date ?? null, identifiers: [], urls: arr((c.urls as string[]).map((u) => urlKey(u))), entities: arr(c.entities), org: c.deployer ?? null, source: null, flagged_with: null,
    pub_state: c.state === 'published' ? 'published' : c.state === 'unpublished' ? 'unpublished' : 'in_review',
  })),
};

export const REGISTER: DatasetSource = {
  dataset: 'algorithm-register', subject_type: 'algo_systems', label: 'Algorithm Register',
  load: async (db) => (await db.query<any>(`SELECT a.id, a.jurisdiction, a.name_original, a.name_en, a.public_body, a.source_id, a.entry_url, a.start_date, a.possible_duplicate_of,
      ${MENTIONS('algo_systems', 'a.id')} AS entities
    FROM algo_systems a WHERE a.hidden_at IS NULL AND a.withdrawn_at IS NULL ORDER BY a.id`)).rows.map((a) => ({
    id: a.id, dataset: 'algorithm-register', subject_type: 'algo_systems', kind: null, jurisdiction: a.jurisdiction ?? null, title: a.name_original ?? a.name_en ?? '', titles: arr([a.name_en]),
    date: a.start_date ?? null, identifiers: [], urls: arr([urlKey(a.entry_url)]), entities: arr(a.entities).filter((e) => e.startsWith('public_body:')),
    org: a.public_body ?? null, source: a.source_id ?? null, flagged_with: a.possible_duplicate_of ?? null, pub_state: 'published',
  })),
};

/** Observatory record tables' identifier columns (read when the table has them; procurement and enforcement today). */
const OBS_IDENTIFIERS = ['case_reference', 'procurement_id', 'notice_id', 'contract_id'];
const OBS_ENTITIES = ['authority_entity_id', 'respondent_entity_id', 'procuring_org_entity_id', 'supplier_entity_id', 'ai_system_entity_id',
  'system_entity_id', 'deployer_entity_id', 'evaluator_entity_id',   // + Evaluations (M3.13)
  'adopting_body_entity_id', 'organisation_entity_id',   // + Standards Implementation (M3.17)
  'institution_entity_id'];   // + Accountability & Remedy (M3.21)

/** Every observatory (one dataset per ds_datasets row with records in obs_records). */
export async function observatorySources(db: Db): Promise<DatasetSource[]> {
  const rows = (await db.query<{ dataset: string; record_type: string }>(`SELECT DISTINCT dataset, record_type FROM obs_records ORDER BY 1`)).rows;
  const out: DatasetSource[] = [];
  for (const { dataset, record_type } of rows) {
    if (!/^[a-z][a-z_]{2,40}$/.test(record_type)) continue;
    const exists = (await db.query<{ t: string | null }>(`SELECT to_regclass($1)::text AS t`, [record_type])).rows[0]?.t;
    out.push({
      dataset, subject_type: 'obs_records', label: dataset,
      load: async (d) => (await d.query<any>(`SELECT o.id, o.record_type, o.country, o.jurisdiction, o.title, o.date_key, o.key, o.state, ${exists ? 'to_jsonb(x)' : `'{}'::jsonb`} AS spec,
          coalesce((SELECT array_agg(s.url ORDER BY s.position) FROM obs_sources s WHERE s.record_id = o.id), '{}') AS urls
        FROM obs_records o ${exists ? `LEFT JOIN ${record_type} x ON x.id = o.id` : ''} WHERE o.dataset = $1 AND o.state NOT IN ('rejected','archived') ORDER BY o.id`, [dataset])).rows.map((o) => {
        const spec = (o.spec ?? {}) as Record<string, unknown>;
        return {
          id: o.id, dataset, subject_type: 'obs_records', kind: o.record_type, jurisdiction: o.country ?? null, title: o.title ?? '', titles: [], date: o.date_key ?? null,
          identifiers: ids(OBS_IDENTIFIERS.map((k) => ({ scheme: k, value: typeof spec[k] === 'string' ? (spec[k] as string) : null }))),
          urls: arr((o.urls as string[]).map((u) => urlKey(u))), entities: OBS_ENTITIES.filter((k) => typeof spec[k] === 'string').map((k) => `${k}:${spec[k]}`),
          org: null, source: null, flagged_with: null, pub_state: o.state === 'published' ? 'published' : o.state === 'unpublished' ? 'unpublished' : 'in_review',
        };
      }),
    });
  }
  return out;
}

export async function datasetSources(db: Db): Promise<DatasetSource[]> {
  return [LAW, INCIDENTS, REGISTER, ...(await observatorySources(db))];
}
