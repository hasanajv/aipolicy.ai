// Cross-database related records (brief §5, §15; M5.2): only links a PERSON has confirmed, and only when BOTH records are
// public. Since M5.1 they are read from the unified relationship layer (`rel_all`, migration 175): the observatory links
// (obs_links; the database refuses a confirmed link without a person, migration 075) and the cross-database
// relationships made in the layer itself (rel_relationships; the database refuses a decision without a staff account).
// A link proposed by a rule (status 'proposed') or rejected is never returned. Links are read in both directions: a
// Register entry shows the impact assessment that assesses it, as the assessment shows the entry.
//
// Only relation types with a public name in this module's wording (RELATION_LABELS, DRAFT for the owner) are listed, so
// the layer adds no new public text. Within-database links (Law & Standards relationships, the deduplication engine's
// 'related'/'same_system' decisions) belong to their own database's pages and are not cross-database records; they are
// not part of this list (a layer relationship between two records of the same database is left out too).
import type { Db } from '../../db.js';
import { RELATION_LABELS } from './notes.js';

export const RECORD_TYPES = ['im_cases', 'intel_records', 'algo_systems', 'obs_records'] as const;
export type RecordType = typeof RECORD_TYPES[number];

/** Origins of the unified layer that can hold cross-database links between public records. */
const PUBLIC_ORIGINS = ['obs_links', 'rel_relationships'];

export interface RecordRef { type: string; id: string }
export interface PublicEnd { type: string; id: string; dataset: string; title: string; url: string; country: string | null }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The public face of records (title, dataset, page) — only those that are published; the others are left out. */
export async function publicEnds(db: Db, refs: RecordRef[]): Promise<Map<string, PublicEnd>> {
  const out = new Map<string, PublicEnd>();
  const ids = (t: string) => [...new Set(refs.filter((r) => r.type === t).map((r) => r.id))];
  const put = (type: string, rows: any[]) => { for (const r of rows) out.set(`${type}|${r.id}`, { type, id: r.id, dataset: r.dataset, title: r.title, url: r.url, country: r.country ?? null }); };
  const im = ids('im_cases');
  if (im.length) put('im_cases', (await db.query(`SELECT c.id, 'incident-map' AS dataset, c.title, c.country, '/registry/incident-map/case/?id=' || c.id AS url FROM im_cases c
      JOIN ds_datasets d ON d.id = 'incident-map' AND d.public AND d.status <> 'planned' WHERE c.id = ANY($1::text[]) AND c.state = 'published'`, [im])).rows);
  const law = ids('intel_records').filter((x) => UUID.test(x));
  if (law.length) put('intel_records', (await db.query(`SELECT x.id::text AS id, 'law-and-standards' AS dataset, x.title, x.country, '/intelligence-hub/record/?id=' || x.id::text AS url FROM intel_records x
      JOIN ds_datasets d ON d.id = 'law-and-standards' AND d.public AND d.status <> 'planned'
      WHERE x.id = ANY($1::uuid[]) AND x.state = 'published' AND x.deleted_at IS NULL AND x.merged_into IS NULL`, [law])).rows);
  const reg = ids('algo_systems');
  if (reg.length) put('algo_systems', (await db.query(`SELECT x.id, 'algorithm-register' AS dataset, coalesce(x.name_en, x.name_original) AS title, x.jurisdiction AS country,
      '/intelligence-hub/algorithm-register/system/?id=' || x.id AS url FROM algo_systems x JOIN ds_datasets d ON d.id = 'algorithm-register' AND d.public AND d.status <> 'planned'
      WHERE x.id = ANY($1::text[]) AND x.hidden_at IS NULL AND x.withdrawn_at IS NULL`, [reg])).rows.map((r: any) => ({ ...r, url: `/intelligence-hub/algorithm-register/system/?id=${encodeURIComponent(r.id)}` })));
  const obs = ids('obs_records');
  if (obs.length) put('obs_records', (await db.query(`SELECT o.id, o.dataset, o.title, o.country, d.page_url || 'record/?id=' || o.id AS url FROM obs_records o
      JOIN ds_datasets d ON d.id = o.dataset AND d.public AND d.status = 'in_development' WHERE o.id = ANY($1::text[]) AND o.state = 'published'`, [obs])).rows);
  return out;
}

export interface RelatedLink { direction: 'outgoing' | 'incoming'; relation: string; relation_label: string; record: PublicEnd; basis: string; confirmed: true }

/** Confirmed links of one record, both directions, to public records only. Empty when the record itself is not public. */
export async function relatedRecords(db: Db, type: string, id: string, o: { selfMustBePublic?: boolean } = {}): Promise<{ record: PublicEnd | null; links: RelatedLink[] }> {
  if (!(RECORD_TYPES as readonly string[]).includes(type)) return { record: null, links: [] };
  const self = (await publicEnds(db, [{ type, id }])).get(`${type}|${id}`) ?? null;
  // The admin's "preview as public" of a record not yet published still shows what its public page would list.
  if (!self && o.selfMustBePublic !== false) return { record: null, links: [] };
  const rows = (await db.query<any>(`
      SELECT 'outgoing' AS direction, l.key, l.origin, l.native_relation AS relation, l.basis, l.to_type AS type, l.to_id AS ref FROM rel_all l
        WHERE l.status = 'confirmed' AND l.origin = ANY($3::text[]) AND l.from_type = $1 AND l.from_id = $2 AND l.to_type = ANY($4::text[])
      UNION ALL
      SELECT 'incoming', l.key, l.origin, l.native_relation, l.basis, l.from_type, l.from_id FROM rel_all l
        WHERE l.status = 'confirmed' AND l.origin = ANY($3::text[]) AND l.to_type = $1 AND l.to_id = $2 AND l.from_type = ANY($4::text[])
      ORDER BY 2`, [type, id, PUBLIC_ORIGINS, RECORD_TYPES])).rows.filter((r) => RELATION_LABELS[r.relation]);
  const ends = await publicEnds(db, rows.map((r) => ({ type: r.type, id: r.ref })));
  const links: RelatedLink[] = [];
  for (const r of rows) {
    const e = ends.get(`${r.type}|${r.ref}`);
    if (!e) continue;   // the other record is not public (in review, unpublished, hidden, or its database unlisted)
    if (r.origin !== 'obs_links' && (!self || e.dataset === self.dataset)) continue;   // the layer's own links: cross-database only
    links.push({ direction: r.direction, relation: r.relation, relation_label: RELATION_LABELS[r.relation]?.[r.direction as 'outgoing' | 'incoming'] ?? r.relation, record: e,
      basis: r.basis === 'person' ? 'entered by a person' : 'proposed by a rule and confirmed by a person', confirmed: true });
  }
  // By database, then title: never by any measure of importance.
  links.sort((a, b) => a.record.dataset.localeCompare(b.record.dataset) || a.record.title.localeCompare(b.record.title, 'en'));
  return { record: self, links };
}

/** Confirmed links among a set of records (organisation profiles): every link with at least one end in the set, both ends public. */
export async function confirmedLinksAmong(db: Db, refs: RecordRef[]) {
  if (!refs.length) return [];
  const keys = refs.map((r) => `${r.type}|${r.id}`);
  const rows = (await db.query<any>(`SELECT l.key, l.origin, l.native_relation AS relation, l.from_type, l.from_id, l.to_type, l.to_id FROM rel_all l
      WHERE l.status = 'confirmed' AND l.origin = ANY($2::text[]) AND l.from_type = ANY($3::text[]) AND l.to_type = ANY($3::text[])
        AND ((l.from_type || '|' || l.from_id) = ANY($1::text[]) OR (l.to_type || '|' || l.to_id) = ANY($1::text[])) ORDER BY l.key`, [keys, PUBLIC_ORIGINS, RECORD_TYPES])).rows.filter((r) => RELATION_LABELS[r.relation]);
  const ends = await publicEnds(db, rows.flatMap((r) => [{ type: r.from_type, id: r.from_id }, { type: r.to_type, id: r.to_id }]));
  return rows.flatMap((r) => {
    const from = ends.get(`${r.from_type}|${r.from_id}`), to = ends.get(`${r.to_type}|${r.to_id}`);
    return from && to && (r.origin === 'obs_links' || from.dataset !== to.dataset) ? [{ relation: r.relation, relation_label: RELATION_LABELS[r.relation]?.outgoing ?? r.relation, from, to, confirmed: true as const }] : [];
  });
}
