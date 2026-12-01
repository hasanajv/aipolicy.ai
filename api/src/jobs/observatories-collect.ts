// The collectors of the six intelligence observatories (aipolicy 2.0, WP3.1/WP3.2; docs/OBSERVATORIES.md §7).
//
// MONTHLY CYCLE ONLY (mode B). Nothing here is on a timer and api/src/worker.ts is not touched (Phase 4 owns schedules).
// Phase 4 wires the collection into the monthly update with ONE call per run, for example as a step of
// jobs/monthly-update.ts after the other collectors:
//
//     import { prepareObservatories, scheduleObservatoryCollection } from './observatories-collect.js';
//     await prepareObservatories(db);                                    // links sources (idempotent)
//     const q = await scheduleObservatoryCollection(db, { runId });      // queues ai_models_collect_source and
//                                                                         // research_publications_collect_source, one job per source
// and adds 'ai-models' and 'research-publications' to RUN_DATASETS (their items then wait for the owner's approval of the
// run: both are in GATED_DATASETS, modules/publishing/monthly-gate.ts). The job types are registered by importing
// modules/datasets/index.ts (the worker already does).
//
// Everything a collector finds is a CANDIDATE; a person publishes. No AI.
//
// CLI (an engineer's tool for a first collection on request, never scheduled):
//   npm run observatories:collect -- prepare            link the sources of the two datasets and the six observatories
//   npm run observatories:collect -- status             candidates and sources per dataset
//   npm run observatories:collect -- run [--source <id>] --confirm
//                                                        collect now, in this process (every collected source, or one)
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import type { Fetcher } from '../core/http.js';
import { MODELS_COLLECT, collectModels, modelSourcesToCollect, prepareModels } from '../modules/datasets/ai-models/index.js';
import { PUBLICATIONS_COLLECT, collectPublications, publicationSourcesToCollect, preparePublications } from '../modules/datasets/research-publications/index.js';
import { linkObservatorySources } from '../modules/observatories/sources.js';
import './collect.js';   // registers the newsroom's connector (developers' newsrooms are news sources)

/** Link every source of AI Models, Research Publications and the six observatories (idempotent). */
export async function prepareObservatories(db: Db) {
  return { 'ai-models': await prepareModels(db), 'research-publications': await preparePublications(db), observatories: await linkObservatorySources(db) };
}

/** Queue one collection job per collected source of the two datasets (the monthly cycle calls this once per run). */
export async function scheduleObservatoryCollection(db: Db, o: { runId?: number | null } = {}) {
  const tag = o.runId ? `:run-${o.runId}` : '';
  let queued = 0;
  const models = await modelSourcesToCollect(db), pubs = await publicationSourcesToCollect(db);
  for (const id of models) if ((await MODELS_COLLECT.enqueue(db, { source_id: id }, { sourceRegistryId: id, ...(tag ? { idempotencyKey: `ai-models-collect:${id}${tag}` } : {}) })).created) queued++;
  for (const id of pubs) if ((await PUBLICATIONS_COLLECT.enqueue(db, { source_id: id }, { sourceRegistryId: id, ...(tag ? { idempotencyKey: `research-publications-collect:${id}${tag}` } : {}) })).created) queued++;
  return { sources: models.length + pubs.length, queued, ai_models: models, research_publications: pubs };
}

/** Collect now, in this process (CLI only). */
export async function collectNow(db: Db, o: { source?: string; fetcher?: Fetcher } = {}) {
  const out: Record<string, unknown>[] = [];
  for (const id of await modelSourcesToCollect(db)) if (!o.source || o.source === id) {
    try { out.push({ dataset: 'ai-models', ...(await collectModels(db, id, { fetcher: o.fetcher })) }); } catch (e) { out.push({ dataset: 'ai-models', source_id: id, ok: false, error: (e as Error).message, detail: (e as { extra?: unknown }).extra ?? null }); }
  }
  for (const id of await publicationSourcesToCollect(db)) if (!o.source || o.source === id) {
    try { out.push({ dataset: 'research-publications', ...(await collectPublications(db, id, { fetcher: o.fetcher })) }); } catch (e) { out.push({ dataset: 'research-publications', source_id: id, ok: false, error: (e as Error).message, detail: (e as { extra?: unknown }).extra ?? null }); }
  }
  return out;
}

export async function observatoryStatus(db: Db) {
  return {
    records: (await db.query(`SELECT dataset, state, count(*)::int AS n FROM obs_records WHERE dataset IN ('ai-models','research-publications') GROUP BY 1, 2 ORDER BY 1, 2`)).rows,
    sources: (await db.query(`SELECT l.dataset, count(*)::int AS linked, count(*) FILTER (WHERE l.collect)::int AS collected FROM obs_dataset_sources l
      WHERE l.dataset IN ('ai-models','research-publications','frontier-ai-observatory','ai-safety-observatory','ai-risk-observatory','ai-geopolitics-observatory','ai-socioeconomic-observatory','ai-research-observatory')
      GROUP BY 1 ORDER BY 1`)).rows,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { loadConfig } = await import('../config.js');
  const { openDb } = await import('../open-db.js');
  const db = await openDb(loadConfig().databaseUrl);
  const [cmd = 'status', ...rest] = process.argv.slice(2);
  const arg = (k: string) => { const i = rest.indexOf(k); return i >= 0 ? rest[i + 1] : undefined; };
  let out: unknown;
  if (cmd === 'prepare') out = await prepareObservatories(db);
  else if (cmd === 'run') {
    if (!rest.includes('--confirm')) { console.error('Collection belongs to the monthly cycle. Add --confirm to collect now, by hand.'); process.exit(2); }
    out = await collectNow(db, { source: arg('--source') });
  } else out = await observatoryStatus(db);
  console.log(JSON.stringify(out, null, 2));
  await db.close?.();
  process.exit(0);
}
