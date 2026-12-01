// Sources of Field Developments (docs/OBSERVATORIES.md §6). Free sources only (owner's rule, 18 Nov 2026).
//   * the developers' official newsrooms ALREADY in the registry: linked here and read by their own connector; a post
//     becomes a "compute & infrastructure" candidate only when its TITLE matches the written rule COMPUTE_RULE (collect.ts);
//   * the official pages of the conferences in the curated list CONFERENCES (conferences.ts), read by one registered
//     source (int-observatory-conference-pages): a conference becomes a candidate only when its official page still
//     carries the dates line we checked, word for word.
// Collection runs ONLY inside the monthly cycle (mode B).
import type { Db } from '../../../db.js';

export interface DevelopmentSource { id: string; collect: boolean; observatory: string; actor?: string; country?: string; note?: string }
/** The newsrooms of companies that build or run AI compute (the developers' newsrooms of AI Models, plus the cloud providers). */
export const DEVELOPMENT_SOURCES: DevelopmentSource[] = [
  { id: 'nvidia', collect: true, observatory: 'frontier-ai', actor: 'NVIDIA', country: 'US' },
  { id: 'openai', collect: true, observatory: 'frontier-ai', actor: 'OpenAI', country: 'US' },
  { id: 'anthropic', collect: true, observatory: 'frontier-ai', actor: 'Anthropic', country: 'US' },
  { id: 'google-deepmind', collect: true, observatory: 'frontier-ai', actor: 'Google DeepMind', country: 'GB' },
  { id: 'google-ai', collect: true, observatory: 'frontier-ai', actor: 'Google', country: 'US' },
  { id: 'microsoft-ai', collect: true, observatory: 'frontier-ai', actor: 'Microsoft', country: 'US' },
  { id: 'meta-ai', collect: true, observatory: 'frontier-ai', actor: 'Meta', country: 'US' },
  { id: 'aws-ml', collect: true, observatory: 'frontier-ai', actor: 'Amazon', country: 'US' },
  { id: 'ibm', collect: true, observatory: 'frontier-ai', actor: 'IBM', country: 'US' },
  { id: 'mistral', collect: true, observatory: 'frontier-ai', actor: 'Mistral AI', country: 'FR' },
  { id: 'apple-ml', collect: true, observatory: 'frontier-ai', actor: 'Apple', country: 'US' },
  { id: 'int-observatory-conference-pages', collect: true, observatory: 'ai-research', note: 'official pages of the conferences in the curated list (conferences.ts)' },
];

export async function linkDevelopmentSources(db: Db, by = 'observatory-developments sources') {
  let linked = 0;
  const missing: string[] = [];
  for (const s of DEVELOPMENT_SOURCES) {
    const r = await db.query(`INSERT INTO obs_dataset_sources (dataset, source_id, role, collect, note, added_by) SELECT 'observatory-developments', id, 'official', $2, $3, $4 FROM src_sources WHERE id = $1
      ON CONFLICT (dataset, source_id) DO NOTHING RETURNING source_id`, [s.id, s.collect, s.note ?? (s.actor ? `official newsroom of ${s.actor}: compute and infrastructure rule` : null), by]);
    if (r.rows.length) linked++;
    else if (!(await db.query(`SELECT 1 FROM src_sources WHERE id = $1`, [s.id])).rows.length) missing.push(s.id);
  }
  await db.query(`UPDATE src_sources s SET datasets = ARRAY(SELECT DISTINCT x FROM unnest(s.datasets || ARRAY['observatory-developments']) x ORDER BY 1)
    WHERE s.id IN (SELECT source_id FROM obs_dataset_sources WHERE dataset = 'observatory-developments') AND NOT ('observatory-developments' = ANY(s.datasets))`);
  const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM obs_dataset_sources WHERE dataset = 'observatory-developments'`)).rows[0]!.n;
  return { linked, total, missing };
}
