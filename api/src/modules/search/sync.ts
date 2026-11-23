// The search index (M2.12; docs/SEARCH.md; migration 061_search_documents.sql).
//
// search_documents holds one row per public record of every public dataset. Row triggers keep it in step with each
// source table (publish, unpublish, edit, delete, hide). This step — job "search-sync", CLI `npm run search:sync` —
// catches what triggers cannot see: names of canonical entities (ent_aliases, changed in bulk by entities-sync),
// tables copied with triggers switched off (a restore), and any drift. In one transaction it rebuilds every row whose
// source differs (content hash), deletes rows that are no longer public, inserts missing ones, and reconciles per type:
// documents = public rows of the source view, and no document outside it. A mismatch rolls the run back. A second run
// changes nothing. Reads the dataset tables in SQL only (rule R4), through the view search_source, and the observatory
// records (M3.0) through obs_search_rows (migration 066), and the Governance Implementation codebook's indicators
// through gov_search_rows (migration 146). The public /v1/search lists only SEARCH_TYPES; observatory
// documents are indexed for the admin and for later public groups (their result labels are a [COPY] decision).
import type { Db } from '../../db.js';

export const SEARCH_TYPES = ['record', 'institution', 'country', 'news', 'newsletter', 'research', 'incident', 'algorithm'] as const;
export type SearchType = (typeof SEARCH_TYPES)[number];
/** The dataset each result type belongs to (ds_datasets ids where the dataset is registered). */
export const TYPE_DATASET: Record<SearchType, string> = {
  record: 'law-and-standards', institution: 'law-and-standards', country: 'countries', news: 'news', newsletter: 'weekly', research: 'research', incident: 'incident-map', algorithm: 'algorithm-register',
};
export const SEARCH_DATASETS = [...new Set(Object.values(TYPE_DATASET))];

const COLS = 'doc_type, doc_id, dataset, title, title_original, title_en, aliases, related, ids, body, summary, country, countries, date, url_path, attrs, names_list, names_fold, name_tsv, tsv, content_hash';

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
    await db.exec(`DROP TABLE IF EXISTS search_new; CREATE TEMP TABLE search_new AS SELECT ${COLS} FROM search_rows UNION ALL SELECT ${COLS} FROM obs_search_rows UNION ALL SELECT ${COLS} FROM gov_search_rows; CREATE INDEX ON search_new (doc_type, doc_id); ANALYZE search_new`);
    const deleted = (await db.query(`DELETE FROM search_documents d WHERE NOT EXISTS (SELECT 1 FROM search_new s WHERE s.doc_type = d.doc_type AND s.doc_id = d.doc_id) RETURNING d.doc_id`)).rows.length;
    const updated = (await db.query(`UPDATE search_documents d SET ${COLS.split(', ').slice(2).map((c) => `${c} = s.${c}`).join(', ')}, indexed_at = now()
      FROM search_new s WHERE s.doc_type = d.doc_type AND s.doc_id = d.doc_id AND s.content_hash IS DISTINCT FROM d.content_hash RETURNING d.doc_id`)).rows.length;
    const inserted = (await db.query(`INSERT INTO search_documents (${COLS}) SELECT ${COLS} FROM search_new s
      WHERE NOT EXISTS (SELECT 1 FROM search_documents d WHERE d.doc_type = s.doc_type AND d.doc_id = s.doc_id) RETURNING doc_id`)).rows.length;
    const rec: SearchReconciliation[] = [];
    const push = (check: string, expected: number, actual: number) => rec.push({ check, expected, actual, ok: expected === actual });
    const by_type: Record<string, number> = {};
    for (const t of SEARCH_TYPES) {
      const expected = await n(db, `SELECT count(*)::int AS n FROM search_new WHERE doc_type = $1`, [t]);
      by_type[t] = expected;
      push(`${t}: documents = public rows`, expected, await n(db, `SELECT count(*)::int AS n FROM search_documents WHERE doc_type = $1`, [t]));
    }
    // Observatory records (M3.0, view obs_search_rows of migration 066): one type per observatory dataset.
    for (const t of (await db.query<{ t: string }>(`SELECT DISTINCT doc_type AS t FROM search_new WHERE doc_type <> ALL($1::text[]) ORDER BY 1`, [SEARCH_TYPES])).rows.map((r) => r.t)) {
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

/** Counts per type and dataset (admin and reports). */
export async function searchTotals(db: Db) {
  return (await db.query<{ doc_type: string; dataset: string; n: number }>(`SELECT doc_type, dataset, count(*)::int AS n FROM search_documents GROUP BY 1, 2 ORDER BY 1`)).rows;
}
