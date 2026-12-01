// Linking registered sources to an observatory record type (obs_dataset_sources) and tagging them (step 2;
// docs/OBSERVATORIES.md §25–§26). Shared by Safety Frameworks, Safety Commitments and Strategic Measures. Idempotent.
import type { Db } from '../../db.js';

/** Link registered sources to a dataset (obs_dataset_sources) and tag them. */
export async function linkSources(db: Db, dataset: string, list: { id: string; collect: boolean; note: string }[], by: string) {
  let linked = 0; const missing: string[] = [];
  for (const s of list) {
    const r = await db.query(`INSERT INTO obs_dataset_sources (dataset, source_id, role, collect, note, added_by) SELECT $5, id, 'official', $2, $3, $4 FROM src_sources WHERE id = $1
      ON CONFLICT (dataset, source_id) DO UPDATE SET collect = EXCLUDED.collect, note = EXCLUDED.note RETURNING source_id`, [s.id, s.collect, s.note, by, dataset]);
    if (r.rows.length) linked++; else missing.push(s.id);
  }
  await db.query(`UPDATE src_sources s SET datasets = ARRAY(SELECT DISTINCT x FROM unnest(s.datasets || ARRAY[$1]) x ORDER BY 1)
    WHERE s.id IN (SELECT source_id FROM obs_dataset_sources WHERE dataset = $1) AND NOT ($1 = ANY(s.datasets))`, [dataset]);
  return { linked, missing };
}
