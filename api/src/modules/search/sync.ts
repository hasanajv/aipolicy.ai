// The search index (M2.12; docs/SEARCH.md; migrations 061, 281–283).
//
// search_documents holds one row per public record of every registered search source (search_sources, migration 281:
// the databases through their own public filters (labelled by the Phase 1 grouping: searchLabelOf), country profiles, news, newsletter editions, research outputs,
// the knowledge-graph entities, and any later source that registers itself with aip_search_register). Row triggers keep
// it in step with each source table (publish, unpublish, edit, delete, hide). This step — job "search-sync", CLI
// `npm run search:sync` — is the full rebuild: it catches what triggers cannot see: names of canonical entities
// (ent_aliases, changed in bulk by entities-sync), new public graph edges (knowledge-sync), evidence classes (verification
// dimensions), tables copied with triggers switched off (a restore), and any drift. In one transaction it rebuilds every
// row whose source differs (content hash), deletes rows that are no longer public, inserts missing ones, and reconciles
// per registered type: documents = public rows of the type's adapter, and no document outside it. A mismatch rolls the
// run back. A second run changes nothing. Reads the dataset tables in SQL only (rule R4), through the registry
// (aip_search_build_new). No AI.
import type { Db } from '../../db.js';
import { RESEARCH_PLACES, databaseOf, groupOf, observatoryByKey, observatoryOfSlug, placeOf, researchPlaceOf } from '../datasets/grouping.js';

/** The result groups of the grouped /v1/search (the website's groups); every other registered type is listed on request. */
export const SEARCH_TYPES = ['record', 'institution', 'country', 'news', 'newsletter', 'research', 'incident', 'algorithm'] as const;
export type SearchType = (typeof SEARCH_TYPES)[number];
/** The dataset each result type belongs to (ds_datasets ids where the dataset is registered). */
export const TYPE_DATASET: Record<SearchType, string> = {
  record: 'law-and-standards', institution: 'law-and-standards', country: 'countries', news: 'news', newsletter: 'weekly', research: 'research', incident: 'incident-map', algorithm: 'algorithm-register',
};
export const SEARCH_DATASETS = [...new Set(Object.values(TYPE_DATASET))];

/**
 * The search label of a dataset under the Phase 1 grouping (7 Dec 2026; modules/datasets/grouping.ts): the database
 * (and its group heading) or the observatory or Research & Analysis place where its records are shown. The dataset id
 * stays the filter value; this is the label only. Null for datasets outside the grouping (news, countries, entities).
 */
export function searchLabelOf(dataset: string | null | undefined): { key: string; name: string; group: string | null } | null {
  if (!dataset) return null;
  const d = databaseOf(dataset);
  if (d) return { key: d.key, name: d.name, group: groupOf(dataset)!.heading };
  const home = placeOf(dataset);
  const o = observatoryOfSlug(dataset) ?? observatoryByKey(home);
  if (o) return { key: o.key, name: o.name, group: 'Observatories' };
  const r = researchPlaceOf(dataset) ?? RESEARCH_PLACES.find((x) => x.key === home);
  return r ? { key: r.key, name: r.name, group: 'Research & Analysis' } : null;
}

const COLS = 'doc_type, doc_id, dataset, title, title_original, title_en, aliases, related, ids, body, summary, country, countries, date, url_path, attrs, names_list, names_fold, name_tsv, tsv, arm, record_key, evidence_class, regions, date_start, date_end, content_hash';

/** Every registered search source (migration 281), in the order of the registry. */
export interface SearchSource { doc_type: string; adapter: string; dataset: string; arm: string | null; subject_type: string | null; position: number }
export async function searchSources(db: Db): Promise<SearchSource[]> {
  return (await db.query<SearchSource>(`SELECT doc_type, adapter, dataset, arm, subject_type, position FROM search_sources WHERE enabled ORDER BY position, doc_type`)).rows;
}

export interface SearchReconciliation { check: string; expected: number; actual: number; ok: boolean }
export class SearchReconciliationError extends Error {
  constructor(public readonly reconciliation: SearchReconciliation[]) { super(`search index reconciliation failed: ${reconciliation.filter((r) => !r.ok).map((r) => r.check).join(', ')}`); }
}
export interface SearchSyncResult {
  stats: { inserted: number; updated: number; deleted: number; unchanged: number; by_type: Record<string, number>; ms: number };
  reconciliation: SearchReconciliation[];
}

const n = async (db: Db, sql: string, p: unknown[] = []) => Number((await db.query<{ n: number }>(sql, p)).rows[0]?.n ?? 0);

/** Bring the index in step with its sources. One transaction; a failed reconciliation rolls it back. */
export async function syncSearch(outer: Db, _by = 'search-sync'): Promise<SearchSyncResult> {
  const t0 = Date.now();
  return outer.transaction(async (db) => {
    await db.query(`SELECT aip_search_build_new()`);
    const deleted = (await db.query(`DELETE FROM search_documents d WHERE NOT EXISTS (SELECT 1 FROM search_new s WHERE s.doc_type = d.doc_type AND s.doc_id = d.doc_id) RETURNING d.doc_id`)).rows.length;
    const updated = (await db.query(`UPDATE search_documents d SET ${COLS.split(', ').slice(2).map((c) => `${c} = s.${c}`).join(', ')}, indexed_at = now()
      FROM search_new s WHERE s.doc_type = d.doc_type AND s.doc_id = d.doc_id AND s.content_hash IS DISTINCT FROM d.content_hash RETURNING d.doc_id`)).rows.length;
    const inserted = (await db.query(`INSERT INTO search_documents (${COLS}) SELECT ${COLS} FROM search_new s
      WHERE NOT EXISTS (SELECT 1 FROM search_documents d WHERE d.doc_type = s.doc_type AND d.doc_id = s.doc_id) RETURNING doc_id`)).rows.length;
    const rec: SearchReconciliation[] = [];
    const push = (check: string, expected: number, actual: number) => rec.push({ check, expected, actual, ok: expected === actual });
    const by_type: Record<string, number> = {};
    for (const { doc_type: t } of await searchSources(db)) {
      const expected = await n(db, `SELECT count(*)::int AS n FROM search_new WHERE doc_type = $1`, [t]);
      by_type[t] = expected;
      push(`${t}: documents = public rows`, expected, await n(db, `SELECT count(*)::int AS n FROM search_documents WHERE doc_type = $1`, [t]));
    }
    push('documents that differ from their source', 0, await n(db, `SELECT count(*)::int AS n FROM search_documents d JOIN search_new s USING (doc_type, doc_id) WHERE s.content_hash IS DISTINCT FROM d.content_hash`));
    push('documents not in the public view', 0, await n(db, `SELECT count(*)::int AS n FROM search_documents d WHERE NOT EXISTS (SELECT 1 FROM search_new s WHERE s.doc_type = d.doc_type AND s.doc_id = d.doc_id)`));
    const total = await n(db, `SELECT count(*)::int AS n FROM search_new`);
    await db.exec(`DROP TABLE IF EXISTS search_new`);
    if (rec.some((r) => !r.ok)) throw new SearchReconciliationError(rec);
    if (inserted + updated + deleted > 500) await db.exec(`ANALYZE search_documents`);
    return { stats: { inserted, updated, deleted, unchanged: total - inserted - updated, by_type, ms: Date.now() - t0 }, reconciliation: rec };
  });
}
