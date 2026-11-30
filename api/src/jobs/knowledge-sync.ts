// Knowledge Engine sync (aipolicy 2.0 Phase 2, WP2.2 + WP2.4; docs/KNOWLEDGE-ENGINE.md §6): CLI `npm run knowledge:sync`
// and the admin "Run now" (POST /admin/api/knowledge/run). No AI, no network.
//
//   1. the vocabulary entities (risks = Incident Map harm types; technologies = Algorithm Register technologies) with the
//      labels of each database's own codebook;
//   2. the stated edges of the graph (ke_edges), refreshed by the fixed rules;
//   3. cross-database duplicate candidates for a person to review (ke_cross_candidates).
// Not scheduled by the worker yet: the worker's job table belongs to the Phase 4 automation package (WP4.1); the hand-over
// is one line in its schedule (docs/KNOWLEDGE-ENGINE.md §6). Until then it runs from the admin page or the command line.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import { syncGraph, type Vocabulary } from '../modules/knowledge/graph.js';
import { runCrossDuplicates } from '../modules/dedup/cross.js';
import { HARM_TYPES } from '../incidents/constants.js';
import { TECHNOLOGIES } from '../algorithms/constants.js';
import { RISK_LABELS } from '../modules/observatories/taxonomy.js';

/** The coding vocabularies that become entities, with each database's own labels. */
export function knowledgeVocabularies(): Vocabulary[] {
  return [
    { key: 'im_cases.harm_types', type: 'RISK', labels: Object.fromEntries(Object.entries(HARM_TYPES).map(([k, v]) => [k, v.label])) },
    { key: 'algo_systems.technology', type: 'TECH', labels: { ...TECHNOLOGIES } },
    // aipolicy 2.0 Phase 3: the risk categories of the AI Risk Intelligence Observatory (a model's stated risks, RISK_STATED)
    { key: 'obsv.risk_category', type: 'RISK', labels: { ...RISK_LABELS } },
  ];
}

export async function runKnowledgeSync(db: Db, by = 'knowledge-sync', o: { duplicates?: boolean } = {}) {
  const graph = await syncGraph(db, { by, vocabularies: knowledgeVocabularies() });
  const duplicates = o.duplicates === false ? null : await runCrossDuplicates(db, { by });
  return { graph, duplicates };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { openDb } = await import('../open-db.js');
  const { migrate } = await import('../migrate.js');
  const url = process.env.DATABASE_URL;
  if (!url) { console.error('DATABASE_URL is required'); process.exit(2); }
  const db = await openDb(url);
  await migrate(db);
  console.log(JSON.stringify(await runKnowledgeSync(db, 'cli'), null, 1));
  await db.close();
}
