// Duplicate detection for Incident Map discovery (M2.3; brief §8 "dedup by identifiers, URLs, normalised titles,
// names/aliases, organisations, dates … never auto-merge uncertain").
//
// Two strengths, never a merge:
//   exact     the candidate's address is already a source of a case or another candidate (as written, or after
//             normalisation: the document store's url_key, aip_url_key — lower-case scheme and host, no fragment, no
//             trailing slash), or the document behind it (doc_documents) is already a case's source or another
//             candidate's document. No candidate is created: the intake counts it as "already known", a manual
//             submission is answered with the match.
//   possible  the same normalised title as a case or an open candidate (trigram similarity ≥ 0.72 where pg_trgm exists),
//             or the deployer of a case — its name, or a name or alias of the canonical entity the case mentions as
//             deployer (M1.7) — appears in the candidate's text and the candidate's date falls within the date window
//             (settings "incidents.settings".duplicateWindowDays, default 180) of the case's dates. The candidate is
//             created with the matches listed; the reviewer decides. Promoting it asks for a confirmation.
import type { Db } from '../db.js';
import { extensions } from '../core/extensions.js';

export interface DupMatch { kind: 'url' | 'url_key' | 'document' | 'title' | 'deployer_date'; case_id?: string; candidate_id?: number; detail: string }
export interface DupResult { exact: DupMatch | null; possible: DupMatch[] }
export const DUPLICATE_WINDOW_DAYS = 180;
/** Names shorter than this are not matched in free text (too many false hits: "Uber" is kept, "IBM" is not). */
const MIN_NAME = 4;

export async function findDuplicates(db: Db, c: { url?: string | null; documentId?: string | null; title?: string | null; text?: string | null; date?: Date | null },
  o: { windowDays?: number; excludeCandidate?: number | null } = {}): Promise<DupResult> {
  const ex = o.excludeCandidate ?? 0;
  if (c.url) {
    const same = (await db.query<{ case_id: string | null; candidate_id: number | null; exact: boolean }>(`
      SELECT s.case_id, NULL::int AS candidate_id, s.url = $1 AS exact FROM im_sources s WHERE aip_url_key(s.url) = aip_url_key($1)
      UNION ALL SELECT NULL, k.id::int, k.url = $1 FROM im_candidates k WHERE aip_url_key(k.url) = aip_url_key($1) AND k.id <> $2
      ORDER BY 3 DESC LIMIT 1`, [c.url, ex])).rows[0];
    if (same) return { exact: { kind: same.exact ? 'url' : 'url_key', ...(same.case_id ? { case_id: same.case_id } : { candidate_id: same.candidate_id! }),
      detail: same.case_id ? `already a source of case ${same.case_id}` : `already a candidate (${same.candidate_id})` }, possible: [] };
  }
  if (c.documentId) {
    const d = (await db.query<{ case_id: string | null; candidate_id: number | null }>(`
      SELECT s.case_id, NULL::int AS candidate_id FROM doc_documents d JOIN im_sources s ON aip_url_key(s.url) = d.url_key WHERE d.id = $1::uuid
      UNION ALL SELECT NULL, k.id::int FROM im_candidates k WHERE k.document_id = $1::uuid AND k.id <> $2 LIMIT 1`, [c.documentId, ex])).rows[0];
    if (d) return { exact: { kind: 'document', ...(d.case_id ? { case_id: d.case_id } : { candidate_id: d.candidate_id! }),
      detail: d.case_id ? `the same document is a source of case ${d.case_id}` : `the same document is already a candidate (${d.candidate_id})` }, possible: [] };
  }
  const possible: DupMatch[] = [];
  const title = (c.title ?? '').trim();
  if (title.length >= 12) {
    const ext = await extensions(db);
    const norm = (col: string) => `regexp_replace(aip_fold(${col}), '[^a-z0-9]+', '', 'g')`;
    const sim = ext.pg_trgm ? ` OR similarity(aip_fold(x.title), aip_fold($1)) >= 0.72` : '';
    const rows = (await db.query<{ case_id: string | null; candidate_id: number | null; title: string }>(`
      SELECT * FROM (SELECT c.id AS case_id, NULL::int AS candidate_id, c.title FROM im_cases c WHERE c.state <> 'rejected'
        UNION ALL SELECT NULL, k.id::int, k.title FROM im_candidates k WHERE k.state = 'new' AND k.id <> $2) x
      WHERE ${norm('x.title')} = ${norm('$1')}${sim} LIMIT 5`, [title, ex])).rows;
    for (const r of rows) possible.push({ kind: 'title', ...(r.case_id ? { case_id: r.case_id } : { candidate_id: r.candidate_id! }), detail: `similar title: "${r.title.slice(0, 160)}"` });
  }
  const text = `${title} ${c.text ?? ''}`.trim();
  if (text.length >= MIN_NAME) {
    const window = o.windowDays ?? DUPLICATE_WINDOW_DAYS;
    const at = (c.date ?? new Date()).toISOString().slice(0, 10);
    // The deployer as the case names it, and the names and aliases of the entity the case mentions as its deployer.
    const rows = (await db.query<{ case_id: string; name: string }>(`
      WITH names AS (
        SELECT c.id AS case_id, c.deployer AS name FROM im_cases c WHERE c.state <> 'rejected' AND length(btrim(c.deployer)) >= ${MIN_NAME}
        UNION SELECT m.subject_id, e.name FROM ent_mentions m JOIN ent_entities e ON e.id = m.entity_id WHERE m.subject_type = 'im_cases' AND m.field = 'deployer' AND length(e.name) >= ${MIN_NAME}
        UNION SELECT m.subject_id, a.alias FROM ent_mentions m JOIN ent_aliases a ON a.entity_id = m.entity_id WHERE m.subject_type = 'im_cases' AND m.field = 'deployer' AND length(a.alias) >= ${MIN_NAME})
      SELECT DISTINCT ON (n.case_id) n.case_id, n.name FROM names n JOIN im_cases c ON c.id = n.case_id AND c.state <> 'rejected'
      WHERE ' ' || regexp_replace(aip_fold($1), '[^a-z0-9]+', ' ', 'g') || ' ' LIKE '% ' || btrim(regexp_replace(aip_fold(n.name), '[^a-z0-9]+', ' ', 'g')) || ' %'
        AND EXISTS (SELECT 1 FROM unnest(ARRAY[c.status_as_of, c.date_key, c.date_start]) d
          WHERE d ~ '^\\d{4}' AND abs(rpad(substring(d from '^\\d{4}(?:-\\d{2}(?:-\\d{2})?)?'), 10, '-01')::date - $2::date) <= $3)
      ORDER BY n.case_id, length(n.name) DESC LIMIT 5`, [text, at, window])).rows;
    for (const r of rows) if (!possible.some((p) => p.case_id === r.case_id)) possible.push({ kind: 'deployer_date', case_id: r.case_id, detail: `names ${r.name.slice(0, 120)}, the deployer of case ${r.case_id}, within ${window} days of its dates` });
  }
  return { exact: null, possible };
}
