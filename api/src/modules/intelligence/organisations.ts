// Organisation profiles (M5.4; brief §5, §9): public authorities and their departments, regulators, institutions,
// organisations and companies (in the roles the records give them: deployer, developer or supplier, respondent …), built
// from the canonical entities (ent_entities, M1.7) and the records that name them — PUBLISHED records only — plus the
// links between those records that a person has CONFIRMED (related.ts). Nothing else of the entity layer is public: no
// identifiers, no internal notes, no duplicate-review items, no names that only an editor typed.
//
// Grouping rule (stated with every profile): an entity joins the records whose name, ignoring capitals and accents, is
// the same for the same kind of body in the same country (entities/sync.ts). Names that only look alike are never joined
// automatically; open duplicate-review pairs stay separate profiles. Merged entities resolve to the kept one.
// An organisation is public only while at least one published record names it. Lists are ordered by name.
import type { Db } from '../../db.js';
import { confirmedLinksAmong } from './related.js';
import { NOTES, WORDING } from './notes.js';

export const ORG_TYPES = ['AUTH', 'DEPT', 'INST', 'ORG', 'CO'] as const;
export const TYPE_LABELS: Record<string, string> = { AUTH: 'Public authority', DEPT: 'Department or unit of a public authority', INST: 'Institution', ORG: 'Organisation', CO: 'Company' };
export const REGULATOR_TYPES = ['ai_regulator', 'data_protection_authority', 'digital_regulator'];
/** Record types of the observatories whose entity fields write mentions (OBSERVATORY_DEFS recordType; checked by the test). */
export const OBS_MENTION_TYPES = ['enf_actions', 'pr_procurements', 'ia_assessments', 'evo_evaluations', 'std_adoptions', 'acc_mechanisms'];
export const ROLE_LABELS: Record<string, string> = {
  public_body: 'Public body', deployer: 'Deployer', developer: 'Developer or supplier', respondent: 'Respondent', authority: 'Authority', institution: 'Institution',
  issuing_institution: 'Issuing institution', institution_record: 'Institution record', supplier: 'Supplier', procuring_body: 'Procuring body', evaluator: 'Evaluator',
  adopting_body: 'Adopting body', organisation: 'Organisation', system: 'System',
};
const PAGE_SIZE = 50;
const RECORDS_PER_DATASET = 50;

/** Every live mention of an organisation entity on a PUBLISHED record of a public database, with the record's dataset, title and page. */
const PUBLISHED_MENTIONS = `
  SELECT m.entity_id, 'incident-map' AS dataset, m.subject_type, m.subject_id, m.role, m.field, coalesce(m.name, m.raw_value) AS name, c.title, c.country,
         '/registry/incident-map/case/?id=' || c.id AS url, coalesce(c.first_published_at, c.published_at) AS at
    FROM ent_mentions m JOIN im_cases c ON c.id = m.subject_id AND c.state = 'published'
    JOIN ds_datasets d ON d.id = 'incident-map' AND d.public AND d.status <> 'planned'
   WHERE m.subject_type = 'im_cases' AND m.gone_at IS NULL AND m.entity_id IS NOT NULL
  UNION ALL
  SELECT m.entity_id, 'algorithm-register', m.subject_type, m.subject_id, m.role, m.field, coalesce(m.name, m.raw_value), coalesce(x.name_en, x.name_original), x.jurisdiction,
         '/intelligence-hub/algorithm-register/system/?id=' || x.id, x.retrieved_at
    FROM ent_mentions m JOIN algo_systems x ON x.id = m.subject_id AND x.hidden_at IS NULL AND x.withdrawn_at IS NULL
    JOIN ds_datasets d ON d.id = 'algorithm-register' AND d.public AND d.status <> 'planned'
   WHERE m.subject_type = 'algo_systems' AND m.gone_at IS NULL AND m.entity_id IS NOT NULL AND m.role <> 'subnational_unit'
  UNION ALL
  SELECT m.entity_id, 'law-and-standards', m.subject_type, m.subject_id, m.role, m.field, coalesce(m.name, m.raw_value), x.title, x.country,
         '/intelligence-hub/record/?id=' || x.id::text, x.published_at
    FROM ent_mentions m JOIN intel_records x ON x.id::text = m.subject_id AND x.state = 'published' AND x.deleted_at IS NULL AND x.merged_into IS NULL
    JOIN ds_datasets d ON d.id = 'law-and-standards' AND d.public AND d.status <> 'planned'
   WHERE m.subject_type = 'intel_records' AND m.gone_at IS NULL AND m.entity_id IS NOT NULL
  UNION ALL
  SELECT m.entity_id, o.dataset, m.subject_type, m.subject_id, m.role, m.field, coalesce(m.name, m.raw_value), o.title, o.country,
         d.page_url || 'record/?id=' || o.id, coalesce(o.first_published_at, o.published_at)
    FROM ent_mentions m JOIN obs_records o ON o.id = m.subject_id AND o.state = 'published'
    JOIN ds_datasets d ON d.id = o.dataset AND d.public AND d.status = 'in_development'
   WHERE m.subject_type = ANY('{${OBS_MENTION_TYPES.join(',')}}'::text[]) AND m.gone_at IS NULL AND m.entity_id IS NOT NULL
  UNION ALL
  -- Law & Standards: an institution entity IS a published institution record, and is the issuing institution of published records.
  SELECT e.id, 'law-and-standards', 'intel_institutions', i.id::text, 'institution_record', 'institution', i.name, i.name, i.country,
         '/intelligence-hub/institution/?id=' || i.id::text, i.published_at
    FROM ent_entities e JOIN intel_institutions i ON e.dataset_ref = 'institutions:' || i.id::text AND i.state = 'published' AND i.deleted_at IS NULL
    JOIN ds_datasets d ON d.id = 'law-and-standards' AND d.public AND d.status <> 'planned'
  UNION ALL
  SELECT e.id, 'law-and-standards', 'intel_records', x.id::text, 'issuing_institution', 'institution_id', i.name, x.title, x.country,
         '/intelligence-hub/record/?id=' || x.id::text, x.published_at
    FROM ent_entities e JOIN intel_institutions i ON e.dataset_ref = 'institutions:' || i.id::text AND i.state = 'published' AND i.deleted_at IS NULL
    JOIN intel_records x ON x.institution_id = i.id AND x.state = 'published' AND x.deleted_at IS NULL AND x.merged_into IS NULL
    JOIN ds_datasets d ON d.id = 'law-and-standards' AND d.public AND d.status <> 'planned'`;

const ENTITY_OK = `e.merged_into IS NULL AND e.status <> 'rejected' AND e.type = ANY('{${ORG_TYPES.join(',')}}'::text[])`;

/** The name shown: the entity's preferred name when a published record gives it (or it is a published institution), else the first name the records give. */
const DISPLAY = `CASE WHEN bool_or(aip_fold(pm.name) = e.name_fold) OR bool_or(pm.subject_type = 'intel_institutions') THEN e.name ELSE min(pm.name) END`;

const regulator = (e: any) => REGULATOR_TYPES.includes(e.native_type ?? '');
export const GROUPING_BASIS = { reviewed: 'reviewed by a person', automatic: 'grouped automatically by the same name in the same scope; not reviewed by a person' };
const grouping = (status: string) => ({ status, reviewed: status === 'active', basis: status === 'active' ? GROUPING_BASIS.reviewed : GROUPING_BASIS.automatic, note: NOTES.organisations });

export interface OrgFilter { q?: string | null; type?: string | null; country?: string | null; role?: string | null; dataset?: string | null; page?: number; pageSize?: number }

export async function organisationList(db: Db, f: OrgFilter = {}) {
  const at = new Date().toISOString();
  const p: unknown[] = [];
  const w = [ENTITY_OK];
  if (f.type) { p.push(f.type); w.push(`e.type = $${p.length}`); }
  if (f.country) { p.push(f.country.toUpperCase()); w.push(`(e.country = $${p.length} OR e.id IN (SELECT entity_id FROM pm WHERE country = $${p.length}))`); }
  if (f.role) { p.push(f.role); w.push(`e.id IN (SELECT entity_id FROM pm WHERE role = $${p.length})`); }
  if (f.dataset) { p.push(f.dataset); w.push(`e.id IN (SELECT entity_id FROM pm WHERE dataset = $${p.length})`); }
  let having = '';
  if (f.q && f.q.trim()) { p.push(`%${f.q.trim().slice(0, 100).replace(/[\\%_]/g, (m) => '\\' + m)}%`); const q = `$${p.length}`;
    // Narrow first (names of mentions and preferred names), then keep only entities a PUBLISHED record names that way.
    w.push(`e.id IN (SELECT mm.entity_id FROM ent_mentions mm WHERE mm.gone_at IS NULL AND aip_fold(coalesce(mm.name, mm.raw_value)) LIKE aip_fold(${q}) UNION SELECT x.id FROM ent_entities x WHERE x.name_fold LIKE aip_fold(${q}))`);
    having = `HAVING bool_or(aip_fold(pm.name) LIKE aip_fold(${q})) OR bool_or(e.name_fold LIKE aip_fold(${q}))`; }
  const rows = (await db.query<any>(`WITH pm AS (${PUBLISHED_MENTIONS})
    SELECT e.id, e.type, e.country, e.status, e.attributes->>'native_type' AS native_type, ${DISPLAY} AS name,
      array_agg(DISTINCT pm.role ORDER BY pm.role) AS roles, array_agg(DISTINCT pm.dataset ORDER BY pm.dataset) AS datasets,
      count(DISTINCT pm.subject_type || ':' || pm.subject_id)::int AS records
    FROM pm JOIN ent_entities e ON e.id = pm.entity_id WHERE ${w.join(' AND ')} GROUP BY e.id ${having}`, p)).rows;
  rows.sort((a, b) => String(a.name).localeCompare(String(b.name), 'en', { sensitivity: 'base' }) || a.id.localeCompare(b.id));
  const dsNames = new Map((await db.query<any>(`SELECT id, name, short_name FROM ds_datasets`)).rows.map((d) => [d.id, d.short_name ?? d.name]));
  const size = Math.min(Math.max(f.pageSize ?? PAGE_SIZE, 1), 100), page = Math.max(f.page ?? 1, 1);
  return {
    wording: WORDING, generated_at: at, order: 'organisations by name', total: rows.length, page, page_size: size,
    notes: { organisations: NOTES.organisations, roles: NOTES.roles, published_only: NOTES.published_only, not_ranking: NOTES.not_ranking },
    types: ORG_TYPES.map((t) => ({ id: t, label: TYPE_LABELS[t] })),
    items: rows.slice((page - 1) * size, page * size).map((e) => ({
      id: e.id, name: e.name, type: e.type, type_label: TYPE_LABELS[e.type], regulator: regulator(e), country: e.country ?? null,
      roles: e.roles.map((r: string) => ({ role: r, label: ROLE_LABELS[r] ?? r })), datasets: e.datasets.map((d: string) => ({ id: d, short_name: dsNames.get(d) ?? d })), published_records: e.records,
      grouping: { status: e.status, reviewed: e.status === 'active' }, profile: `/v1/intelligence/organisations/${e.id}`,
    })),
    provenance: { counted_from: 'ent_entities, ent_mentions and the published records of each database', method: 'read live at the time of the request', counted_at: at },
  };
}

export async function organisationProfile(db: Db, rawId: string) {
  const at = new Date().toISOString();
  const id = rawId.toUpperCase();
  if (!/^E-[A-Z]{2,5}-[0-9A-F]{6,16}$/.test(id)) return null;
  // A merged entity answers with the entity it was merged into (the caller may redirect).
  const head = (await db.query<any>(`SELECT id, merged_into FROM ent_entities WHERE id = $1`, [id])).rows[0];
  if (!head) return null;
  if (head.merged_into) return { moved_to: head.merged_into as string };
  const mentions = (await db.query<any>(`WITH pm AS (${PUBLISHED_MENTIONS}) SELECT pm.* FROM pm JOIN ent_entities e ON e.id = pm.entity_id WHERE e.id = $1 AND ${ENTITY_OK}
    ORDER BY pm.dataset, pm.at DESC NULLS LAST, pm.subject_id`, [id])).rows;
  if (!mentions.length) return null;   // no published record names it: no public profile
  const e = (await db.query<any>(`SELECT e.id, e.type, e.name, e.name_fold, e.country, e.status, e.parent_id, e.attributes->>'native_type' AS native_type, c.name AS country_name
    FROM ent_entities e LEFT JOIN countries c ON c.code = e.country WHERE e.id = $1`, [id])).rows[0];
  const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const names = [...new Set(mentions.map((m) => String(m.name)))].sort((a, b) => a.localeCompare(b, 'en'));
  const name = mentions.some((m) => m.subject_type === 'intel_institutions') || names.some((n) => fold(n) === e.name_fold) ? e.name : names[0];
  const parent = e.parent_id ? (await db.query<any>(`WITH pm AS (${PUBLISHED_MENTIONS}) SELECT e.id, ${DISPLAY} AS name FROM pm JOIN ent_entities e ON e.id = pm.entity_id WHERE e.id = $1 AND ${ENTITY_OK} GROUP BY e.id`, [e.parent_id])).rows[0] ?? null : null;
  const units = (await db.query<any>(`WITH pm AS (${PUBLISHED_MENTIONS}) SELECT e.id, ${DISPLAY} AS name FROM pm JOIN ent_entities e ON e.id = pm.entity_id WHERE e.parent_id = $1 AND ${ENTITY_OK} GROUP BY e.id`, [id])).rows
    .sort((a, b) => String(a.name).localeCompare(String(b.name), 'en'));

  const byDataset = new Map<string, any[]>();
  for (const m of mentions) byDataset.set(m.dataset, [...(byDataset.get(m.dataset) ?? []), m]);
  const dsNames = new Map((await db.query<any>(`SELECT id, name, short_name, number FROM ds_datasets`)).rows.map((d) => [d.id, d]));
  const datasets = [...byDataset.entries()].sort((a, b) => (dsNames.get(a[0])?.number ?? 99) - (dsNames.get(b[0])?.number ?? 99)).map(([d, ms]) => {
    const records = new Map<string, any>();
    for (const m of ms) {
      const k = `${m.subject_type}:${m.subject_id}`;
      const r = records.get(k) ?? { id: m.subject_id, title: m.title, url: m.url, country: m.country, published_at: m.at ? new Date(m.at).toISOString() : null, roles: [] as any[] };
      r.roles.push({ role: m.role, label: ROLE_LABELS[m.role] ?? m.role, field: m.field, name_as_given: m.name });
      records.set(k, r);
    }
    const roles = new Map<string, number>();
    for (const r of records.values()) for (const x of new Set(r.roles.map((y: any) => y.role))) roles.set(x as string, (roles.get(x as string) ?? 0) + 1);
    return { dataset: d, name: dsNames.get(d)?.name ?? d, short_name: dsNames.get(d)?.short_name ?? null, published_records: records.size,
      roles: [...roles.entries()].map(([role, n]) => ({ role, label: ROLE_LABELS[role] ?? role, published_records: n })).sort((a, b) => a.label.localeCompare(b.label, 'en')),
      records: [...records.values()].slice(0, RECORDS_PER_DATASET), more: Math.max(records.size - RECORDS_PER_DATASET, 0),
      provenance: { dataset: d, counted_from: 'ent_mentions on published records', method: 'read live at the time of the request', counted_at: at } };
  });
  const refs = [...new Map(mentions.filter((m) => m.subject_type !== 'intel_institutions').map((m) => {
    const type = OBS_MENTION_TYPES.includes(m.subject_type) ? 'obs_records' : m.subject_type;
    return [`${type}|${m.subject_id}`, { type, id: m.subject_id }];
  })).values()];
  const countries = [...new Set(mentions.map((m) => m.country).filter(Boolean))].sort();
  return {
    wording: WORDING, generated_at: at,
    organisation: { id: e.id, name, type: e.type, type_label: TYPE_LABELS[e.type], regulator: regulator(e), country: e.country ?? null, country_name: e.country_name ?? null,
      names_in_published_records: names, parent, units, record_countries: countries },
    grouping: grouping(e.status),
    notes: { organisations: NOTES.organisations, roles: NOTES.roles, published_only: NOTES.published_only, confirmed_links_only: NOTES.confirmed_links_only, absence: NOTES.absence },
    datasets,
    confirmed_links: await confirmedLinksAmong(db, refs),
  };
}
