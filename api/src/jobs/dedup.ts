// Worker job "dedup" (daily) → queue job "dedup_run" on the shared queue, and CLI `npm run dedup:run` (M4.9;
// docs/DEDUPLICATION.md). Proposes duplicate pairs in every dataset and among the canonical entities with explained
// scores; nothing is merged (a person decides in the review queue). No network, no AI.
//
//   npm run dedup:run                         every dataset and the entities
//   npm run dedup:run -- --dataset=incident-map --dataset=entities
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import type { Db } from '../db.js';
import { defineJob } from '../modules/jobs/registry.js';
import { runDedup } from '../modules/dedup/engine.js';

export const runDedupJob = (db: Db, by = 'dedup', datasets?: string[]) => runDedup(db, { by, datasets });

const summary = (r: Awaited<ReturnType<typeof runDedup>>) => ({ run_id: r.run_id, ...Object.fromEntries(r.datasets.map((d) => [d.dataset, { records: d.records, proposed: d.proposed, created: d.created, superseded: d.superseded, open: d.open }])) });

/** The daily run as a job of the shared queue (one per day: the idempotency key is the date). */
export const DEDUP_RUN = defineJob({
  type: 'dedup_run', label: 'Deduplication engine: propose duplicate pairs in every dataset and among the canonical entities (rules, no AI; nothing is merged)',
  queue: 'quality', dataset: null, area: 'sources', class: 'A',
  payload: z.object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }), leaseMinutes: 30, maxAttempts: 3, priority: 6,
  idempotencyKey: (p) => `dedup:${p.day}`,
  concurrencyKey: () => 'dedup',
  run: async (ctx) => {
    const r = await runDedup(ctx.db, { by: 'dedup (queue)' });
    await ctx.log('info', r.datasets.map((d) => `${d.dataset}: ${d.open} open (${d.created} new)`).join('; '));
    return summary(r);
  },
});

/** Called by the worker's daily "dedup" job: queue today's run. */
export async function scheduleDedup(db: Db) {
  const r = await DEDUP_RUN.enqueue(db, { day: new Date().toISOString().slice(0, 10) });
  return { queued: r.created, job_id: r.id };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { openDb } = await import('../open-db.js');
  const { migrate } = await import('../migrate.js');
  const url = process.env.DATABASE_URL;
  if (!url) { console.error('DATABASE_URL is required'); process.exit(2); }
  const datasets = process.argv.slice(2).filter((a) => a.startsWith('--dataset=')).map((a) => a.slice(10));
  const db = await openDb(url);
  await migrate(db);
  const r = await runDedupJob(db, 'cli', datasets.length ? datasets : undefined);
  console.log(JSON.stringify(r, null, 1));
  await db.close();
}
