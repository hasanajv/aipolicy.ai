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
// (Phase 4 did: monthly-update.ts observatory-datasets-collect; since 1 Dec 2026 also Field Developments, the
// observatories' own trackers) and adds 'ai-models' and 'research-publications' to RUN_DATASETS (their items then wait for the owner's approval of the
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
import { DEVELOPMENTS_COLLECT, collectDevelopments, developmentSourcesToCollect, prepareDevelopments } from '../modules/datasets/observatory-developments/index.js';
import { FRAMEWORKS_COLLECT, collectFrameworks, frameworkSourcesToCollect, prepareFrameworks } from '../modules/datasets/safety-frameworks/index.js';
import { COMMITMENTS_COLLECT, collectCommitments, commitmentSourcesToCollect, prepareCommitments } from '../modules/datasets/safety-commitments/index.js';
import { MEASURES_COLLECT, collectMeasures, measureSourcesToCollect, prepareMeasures, GOVERNANCE_FEED_COLLECT, collectGovernanceFeed, governanceFeedSourcesToCollect } from '../modules/datasets/strategic-measures/index.js';
import { RISK_COLLECT, collectRisk, riskSourcesToCollect, prepareRisk } from '../modules/datasets/ai-risk/index.js';
import { SOCIO_COLLECT, collectSocio, socioSourcesToCollect, prepareSocio } from '../modules/datasets/socioeconomic/index.js';
import { linkObservatorySources } from '../modules/observatories/sources.js';
import { OBSERVATORY_COLLECT_STEP, SCAFFOLD_DATASETS, OBSERVATORY_VIEWS, targetsOfStep } from '../modules/targets/registry.js';
import './collect.js';   // registers the newsroom's connector (developers' newsrooms are news sources)
import '../modules/datasets/index.js';   // every record type, and the Research Publications port of the evidence tracker (§30)

/** Link every source of AI Models, Research Publications and the six observatories (idempotent). */
export async function prepareObservatories(db: Db) {
  return { 'ai-models': await prepareModels(db), 'research-publications': await preparePublications(db), 'observatory-developments': await prepareDevelopments(db),
    'safety-frameworks': await prepareFrameworks(db), 'safety-commitments': await prepareCommitments(db), 'strategic-measures': await prepareMeasures(db),
    'ai-risk': await prepareRisk(db), 'ai-socioeconomic': await prepareSocio(db), observatories: await linkObservatorySources(db) };
}

/** The collector jobs scheduleObservatoryCollection queues (test/target-registry.test.ts: each is worked and counted by its step). */
export const OBSERVATORY_COLLECT_JOBS = [MODELS_COLLECT, PUBLICATIONS_COLLECT, DEVELOPMENTS_COLLECT, FRAMEWORKS_COLLECT, COMMITMENTS_COLLECT, MEASURES_COLLECT, GOVERNANCE_FEED_COLLECT, RISK_COLLECT, SOCIO_COLLECT];
/** The record datasets this collection fills and the observatories whose sources it links (Target Registry). */
const STEP_DATASETS = () => targetsOfStep(OBSERVATORY_COLLECT_STEP).map((t) => t.id).filter((d) => SCAFFOLD_DATASETS.includes(d));

/** Queue one collection job per collected source of the two datasets (the monthly cycle calls this once per run). */
export async function scheduleObservatoryCollection(db: Db, o: { runId?: number | null } = {}) {
  const tag = o.runId ? `:run-${o.runId}` : '';
  let queued = 0;
  const models = await modelSourcesToCollect(db), pubs = await publicationSourcesToCollect(db), devs = await developmentSourcesToCollect(db);
  for (const id of models) if ((await MODELS_COLLECT.enqueue(db, { source_id: id }, { sourceRegistryId: id, ...(tag ? { idempotencyKey: `ai-models-collect:${id}${tag}` } : {}) })).created) queued++;
  for (const id of pubs) if ((await PUBLICATIONS_COLLECT.enqueue(db, { source_id: id }, { sourceRegistryId: id, ...(tag ? { idempotencyKey: `research-publications-collect:${id}${tag}` } : {}) })).created) queued++;
  for (const id of devs) if ((await DEVELOPMENTS_COLLECT.enqueue(db, { source_id: id }, { sourceRegistryId: id, ...(tag ? { idempotencyKey: `observatory-developments-collect:${id}${tag}` } : {}) })).created) queued++;
  // step 2 (docs/OBSERVATORIES.md §25–§26): frameworks before commitments (the delivery rule reads the frameworks)
  const fws = await frameworkSourcesToCollect(db), cms = await commitmentSourcesToCollect(db), mss = await measureSourcesToCollect(db);
  for (const id of fws) if ((await FRAMEWORKS_COLLECT.enqueue(db, { source_id: id }, { sourceRegistryId: id, ...(tag ? { idempotencyKey: `safety-frameworks-collect:${id}${tag}` } : {}) })).created) queued++;
  for (const id of cms) if ((await COMMITMENTS_COLLECT.enqueue(db, { source_id: id }, { sourceRegistryId: id, ...(tag ? { idempotencyKey: `safety-commitments-collect:${id}${tag}` } : {}) })).created) queued++;
  for (const id of mss) if ((await MEASURES_COLLECT.enqueue(db, { source_id: id }, { sourceRegistryId: id, ...(tag ? { idempotencyKey: `strategic-measures-collect:${id}${tag}` } : {}) })).created) queued++;
  // the governance feed of Law & Standards (migration 355): thresholds, export controls and chip measures
  const gov = await governanceFeedSourcesToCollect(db);
  for (const id of gov) if ((await GOVERNANCE_FEED_COLLECT.enqueue(db, { source_id: id }, { sourceRegistryId: id, ...(tag ? { idempotencyKey: `law-standards-governance-feed:${id}${tag}` } : {}) })).created) queued++;
  // step 2 (docs/OBSERVATORIES.md §29–§30): the AI Risk and AI Socioeconomic trackers, one job per source
  const rks = await riskSourcesToCollect(db), scs = await socioSourcesToCollect(db);
  for (const id of rks) if ((await RISK_COLLECT.enqueue(db, { source_id: id }, { sourceRegistryId: id, ...(tag ? { idempotencyKey: `ai-risk-collect:${id}${tag}` } : {}) })).created) queued++;
  for (const id of scs) if ((await SOCIO_COLLECT.enqueue(db, { source_id: id }, { sourceRegistryId: id, ...(tag ? { idempotencyKey: `socioeconomic-collect:${id}${tag}` } : {}) })).created) queued++;
  return { sources: models.length + pubs.length + devs.length + fws.length + cms.length + mss.length + rks.length + scs.length + gov.length, queued, ai_models: models, research_publications: pubs, observatory_developments: devs,
    safety_frameworks: fws, safety_commitments: cms, strategic_measures: mss, ai_risk: rks, ai_socioeconomic: scs, law_standards_governance_feed: gov };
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
  for (const id of await developmentSourcesToCollect(db)) if (!o.source || o.source === id) {
    try { out.push({ dataset: 'observatory-developments', ...(await collectDevelopments(db, id, { fetcher: o.fetcher })) }); } catch (e) { out.push({ dataset: 'observatory-developments', source_id: id, ok: false, error: (e as Error).message, detail: (e as { extra?: unknown }).extra ?? null }); }
  }
  const one = async (dataset: string, ids: string[], f: (id: string) => Promise<unknown>) => {
    for (const id of ids) if (!o.source || o.source === id) {
      try { out.push({ dataset, ...(await f(id) as object) }); } catch (e) { out.push({ dataset, source_id: id, ok: false, error: (e as Error).message }); }
    }
  };
  await one('safety-frameworks', await frameworkSourcesToCollect(db), () => collectFrameworks(db, { fetcher: o.fetcher }));
  await one('safety-commitments', await commitmentSourcesToCollect(db), () => collectCommitments(db, { fetcher: o.fetcher }));
  await one('strategic-measures', await measureSourcesToCollect(db), (id) => collectMeasures(db, id, { fetcher: o.fetcher }));
  await one('law-and-standards', await governanceFeedSourcesToCollect(db), (id) => collectGovernanceFeed(db, id, { fetcher: o.fetcher }));
  await one('ai-risk', await riskSourcesToCollect(db), (id) => collectRisk(db, id, { fetcher: o.fetcher }));
  await one('ai-socioeconomic', await socioSourcesToCollect(db), (id) => collectSocio(db, id, { fetcher: o.fetcher }));
  return out;
}

export async function observatoryStatus(db: Db) {
  return {
    records: (await db.query(`SELECT dataset, state, count(*)::int AS n FROM obs_records WHERE dataset = ANY($1::text[]) GROUP BY 1, 2 ORDER BY 1, 2`, [STEP_DATASETS()])).rows,
    sources: (await db.query(`SELECT l.dataset, count(*)::int AS linked, count(*) FILTER (WHERE l.collect)::int AS collected FROM obs_dataset_sources l
      WHERE l.dataset = ANY($1::text[]) GROUP BY 1 ORDER BY 1`, [[...STEP_DATASETS(), ...OBSERVATORY_VIEWS.map((o) => o.id)]])).rows,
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
