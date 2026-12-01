// Which records a correction request or an organisation response may concern (M7.5; docs/CORRECTIONS.md §2).
//
// A request is accepted only for a record that is PUBLIC now, in a dataset that is listed publicly (ds_datasets.public,
// not planned) — or a published AIPolicy News article. The public rule of each database is the one its own public route
// uses, taken from the intelligence layer's adapters (modules/intelligence/datasets.ts) where one exists. An unknown, a
// withdrawn and an unpublished record get the same answer (nothing is revealed about records that are not public).
//
// SQL only; no dataset module is imported (scripts/check-boundaries.mjs, R4). No request value is spliced into SQL.
import type { Db } from '../../db.js';
import { ADAPTERS } from '../intelligence/datasets.js';

export interface Subject {
  dataset: string; subject_type: string; subject_id: string; title: string; page_url: string; country: string | null;
  /** where the record's versions are kept (corr_entries.version_source); null: not versioned */
  version_source: 'rec_versions' | 'news_story_versions' | 'gov_indicator_versions' | null;
}
interface Def { dataset: string; subject_type: string; label: string; id: RegExp; sql: string; page: (id: string, r: any) => string; version_source: Subject['version_source'] }
/** Datasets that are not in the catalogue (ds_datasets) and take requests while their own public switch is on (SQL → one boolean). */
const OWN_SWITCH: Record<string, string> = {
  // The matrix takes correction requests once its history is public: a correction is then published as a `correction`
  // version of the answer with its log entry (migration 367; store work: package P1).
  'law-provision-matrix': `SELECT (public_api AND public_api_history) AS open FROM lpm_settings WHERE id`,
  // Duties on the state: off until the first release is approved (migration 369; package P9).
  'state-duties': `SELECT public_api AS open FROM sd_settings WHERE id`,
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fromAdapter = (dataset: string, id: RegExp, label: string): Def => {
  const a = ADAPTERS.find((x) => x.id === dataset)!;
  return { dataset, subject_type: a.recordType, label, id, version_source: 'rec_versions', page: (rid) => a.page(rid),
    sql: `SELECT ${a.idExpr} AS id, ${a.titleExpr} AS title, ${a.countryExpr} AS country FROM ${a.from} WHERE ${a.where} AND ${a.idExpr} = $1` };
};
const OBS_ID = /^[A-Z]{2}-[0-9A-F]{8,12}$/;

/** Every kind of record a request may concern. The first matching definition of a dataset is used. */
export const SUBJECTS: Def[] = [
  fromAdapter('incident-map', /^IM-[0-9A-F]{6,8}$/, 'Incident Map case'),
  fromAdapter('law-and-standards', UUID, 'Law & Standards record'),
  { dataset: 'law-and-standards', subject_type: 'intel_institutions', label: 'Institution (Law & Standards)', id: UUID, version_source: 'rec_versions',
    page: (id) => `/intelligence-hub/institution/?id=${encodeURIComponent(id)}`,
    sql: `SELECT r.id::text AS id, r.name AS title, r.country FROM intel_institutions r WHERE r.state = 'published' AND r.deleted_at IS NULL AND r.id::text = $1` },
  fromAdapter('algorithm-register', /^[A-Za-z0-9][A-Za-z0-9._:-]{1,119}$/, 'Algorithm Register entry'),
  ...ADAPTERS.filter((a) => a.recordType === 'obs_records').map((a) => ({ ...fromAdapter(a.id, OBS_ID, 'Observatory record'),
    // obs_records ids carry the type of the dataset table; the version subject is that table (registerVersionSubject)
    sql: `SELECT r.id AS id, r.title AS title, r.country AS country, r.record_type AS record_type FROM obs_records r WHERE r.dataset = '${a.id}' AND r.state = 'published' AND r.id = $1` })),
  { dataset: 'governance-implementation', subject_type: 'gov_indicators', label: 'Governance indicator', id: /^GOV-[A-Z]{3}-[0-9]{2}$/, version_source: 'gov_indicator_versions',
    page: (id) => `/governance-implementation/indicator/?id=${encodeURIComponent(id)}`,
    sql: `SELECT i.id, i.name AS title, NULL::text AS country FROM gov_indicators i WHERE i.status = 'approved' AND i.id = $1` },
  { dataset: 'news', subject_type: 'news_stories', label: 'aipolicy News article', id: /^[a-z0-9][a-z0-9-]{0,119}$|^[0-9a-f-]{36}$/, version_source: 'news_story_versions',
    page: (_id, r) => `/news/${r.slug}/`,
    sql: `SELECT s.id::text AS id, s.headline AS title, s.jurisdictions[1] AS country, s.slug FROM news_stories s WHERE s.status = 'published' AND s.slug IS NOT NULL AND (s.slug = $1 OR s.id::text = $1)` },
  // AI Law Provision Matrix: one answer, "<law>/<provision>" (design §3.4; its versions are lpm_cell_versions, so no version_source here).
  { dataset: 'law-provision-matrix', subject_type: 'lpm_cell', label: 'Provision Matrix answer', id: /^[a-z0-9][a-z0-9-]{2,59}\/[a-z][a-z0-9_]{2,40}$/, version_source: null,
    page: (id) => `/ai-law-provisions/?law=${encodeURIComponent(id.split('/')[0]!)}&provision=${encodeURIComponent(id.split('/')[1] ?? '')}`,
    sql: `SELECT c.law_id || '/' || c.provision_key AS id, l.short_name || ': ' || p.label AS title, r.country AS country
            FROM lpm_cells c JOIN lpm_laws l ON l.id = c.law_id JOIN lpm_provisions p ON p.codebook_version = c.codebook_version AND p.key = c.provision_key
            JOIN intel_records r ON r.id = l.record_id
           WHERE c.state = 'published' AND r.state = 'published' AND r.deleted_at IS NULL AND c.law_id || '/' || c.provision_key = $1` },
  // Duties on the state: a duty (SD-<law>-<nnn>) and a delivery record (its number). An organisation response about a
  // delivery record is a lead only: the status changes when a reviewer has read an official source (design §3.6).
  { dataset: 'state-duties', subject_type: 'sd_duty', label: 'Duty on the state', id: /^SD-[a-z0-9][a-z0-9-]{2,59}-[0-9]{3}$/, version_source: null,
    page: (_id, r) => `/ai-law-provisions/state-duties/law/?law=${encodeURIComponent(r.law_id)}`,
    sql: `SELECT d.id, left(d.what, 300) AS title, NULL::text AS country, d.law_id FROM sd_duties d WHERE d.state = 'published' AND d.id = $1` },
  { dataset: 'state-duties', subject_type: 'sd_delivery', label: 'Delivery record of a duty on the state', id: /^[0-9]{1,12}$/, version_source: null,
    page: (_id, r) => `/ai-law-provisions/state-duties/law/?law=${encodeURIComponent(r.law_id)}`,
    sql: `SELECT x.id::text AS id, left(d.what, 260) || ' — ' || u.unit_name AS title, u.country AS country, d.law_id
            FROM sd_delivery x JOIN sd_duties d ON d.id = x.duty_id JOIN sd_units u ON u.duty_id = x.duty_id AND u.unit_code = x.unit_code
           WHERE x.state = 'published' AND d.state = 'published' AND x.id::text = $1` },
];

export const CORRECTABLE_DATASETS = [...new Set(SUBJECTS.map((s) => s.dataset))];

/** Datasets that take requests now: listed publicly (news: a publication, not planned). */
export async function openDatasets(db: Db): Promise<string[]> {
  const rows = (await db.query<{ id: string }>(`SELECT id FROM ds_datasets WHERE id = ANY($1::text[]) AND status <> 'planned' AND (public OR kind = 'publication')`, [CORRECTABLE_DATASETS])).rows;
  const open = new Set(rows.map((r) => r.id));
  for (const [d, sql] of Object.entries(OWN_SWITCH)) if ((await db.query<{ open: boolean }>(sql)).rows[0]?.open === true) open.add(d);
  return CORRECTABLE_DATASETS.filter((d) => open.has(d));
}

/** The public record a request concerns, or null (unknown, not public, dataset not listed: one answer). */
export async function resolveSubject(db: Db, dataset: string, id: string, subjectType?: string): Promise<Subject | null> {
  const defs = SUBJECTS.filter((s) => s.dataset === dataset && (!subjectType || s.subject_type === subjectType || (s.subject_type === 'obs_records' && /^[a-z_]+$/.test(subjectType))));
  if (!defs.length || typeof id !== 'string' || id.length > 120) return null;
  if (!(await openDatasets(db)).includes(dataset)) return null;
  for (const d of defs) {
    if (!d.id.test(id)) continue;
    const r = (await db.query<any>(d.sql, [id])).rows[0];
    if (!r) continue;
    const type = d.subject_type === 'obs_records' ? r.record_type : d.subject_type;
    if (subjectType && type !== subjectType) continue;
    return { dataset, subject_type: type, subject_id: String(r.id), title: String(r.title ?? r.id).slice(0, 400), page_url: d.page(String(r.id), r), country: r.country ?? null, version_source: d.version_source };
  }
  return null;
}

/** Is a stored subject still public? (the public history is shown only while it is) */
export const isPublic = async (db: Db, s: { dataset: string; subject_type: string; subject_id: string }) => !!(await resolveSubject(db, s.dataset, s.subject_id, s.subject_type));

/** Organisations the record names (canonical-entity mentions), for the reviewer of an organisation response. */
export async function organisationsNamed(db: Db, subjectType: string, subjectId: string): Promise<{ name: string; role: string; entity_id: string | null }[]> {
  return (await db.query<any>(`SELECT DISTINCT m.name, m.role, m.entity_id FROM ent_mentions m WHERE m.subject_type = $1 AND m.subject_id = $2 AND m.match NOT IN ('not_a_name','person') ORDER BY m.name LIMIT 50`,
    [subjectType, subjectId])).rows;
}

/** Areas of the admin panel whose people review requests about a dataset. */
export const areaOf = (dataset: string) => (['law-and-standards', 'algorithm-register', 'law-provision-matrix', 'state-duties'].includes(dataset) ? 'hub' : dataset === 'incident-map' ? 'incidents' : dataset === 'news' ? 'news' : 'observatories');
