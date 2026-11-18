// Collection by connector (M4.3/M4.4): the composition point. It registers the dataset connectors (which live in their
// own folders and implement modules/connectors/types.ts) next to the generic ones, defines the queue job type
// `collect_source` (one job per source and hour: idempotent; one running job per source: concurrency key), and the
// scheduler that queues registry-managed sources whose next run is due.
//
// Which sources the scheduler collects: sources added in the registry (origin 'registry') — enabled, trusted, automatic,
// free public access, and a method a generic connector serves. Sources of the existing collectors (news_sources,
// algo_sources, im_feeds) keep their own schedules (news every 10 minutes, the monthly Register refresh and Incident
// Map check) until M4.5/M4.6 move those onto the queue; they can be collected through their connector by hand
// ("Collect now" in the source registry), which stores documents and reports items but writes no dataset record.
import { z } from 'zod';
import type { Db } from '../db.js';
import type { Fetcher } from '../core/http.js';
import { defineJob } from '../modules/jobs/registry.js';
import { PermanentJobError } from '../modules/jobs/queue.js';
import { collectSource, configurableMethods, registerConnector, NotCollectableError } from '../modules/connectors/registry.js';
import { registerAdapterConnector } from '../algorithms/connector.js';
import { incidentFeedConnector } from '../incidents/connector.js';
import { newsSourceConnector } from '../news/connector.js';

registerConnector(registerAdapterConnector);
registerConnector(incidentFeedConnector);
registerConnector(newsSourceConnector);

const TRANSIENT = new Set(['network', 'http_5xx']);

export const COLLECT_SOURCE = defineJob<z.ZodObject<{ source_id: z.ZodString; actor: z.ZodOptional<z.ZodString> }>, { fetcher?: Fetcher }>({
  type: 'collect_source', label: 'Collect one registered source (connector; documents stored)', queue: 'collect', area: 'sources', class: 'A',
  payload: z.object({ source_id: z.string().min(1).max(200), actor: z.string().max(120).optional() }),
  leaseMinutes: 20, maxAttempts: 3, priority: 5,
  idempotencyKey: (p) => `collect:${p.source_id}:${new Date().toISOString().slice(0, 13)}`,
  concurrencyKey: (p) => `source:${p.source_id}`,
  run: async (ctx, p) => {
    let r;
    try { r = await collectSource(ctx.db, p.source_id, { fetcher: ctx.deps?.fetcher, jobId: ctx.job.id, actor: p.actor ?? 'scheduler' }); }
    catch (e) { if (e instanceof NotCollectableError) throw new PermanentJobError(e.message, 'validation'); throw e; }
    await ctx.log(r.ok ? 'info' : 'warn', r.ok ? `${r.items} items, ${r.documents} documents (${r.changed} changed, ${r.unchanged + r.not_modified} unchanged)` : `${r.error_class}: ${r.error}`);
    // Network failures and server errors are tried again with the queue's backoff; anything else is recorded on the
    // source (attempt, health) and the job ends: a broken source is a fact about the source, not a job to retry.
    if (!r.ok && TRANSIENT.has(r.error_class ?? '')) throw Object.assign(new Error(r.error ?? 'collection failed'), { errorClass: r.error_class });
    const { sample: _sample, notes: _notes, ...stats } = r;
    return stats;
  },
});

/** Queues every registry-managed source whose next run is due. Returns how many jobs were created. */
export async function scheduleDueCollections(db: Db, o: { limit?: number } = {}) {
  const due = (await db.query<{ id: string }>(`SELECT id FROM src_sources WHERE origin = 'registry' AND enabled AND trusted AND collection = 'automatic'
      AND access IN ('public','free_registration') AND auth_secret_name IS NULL AND connector = ANY($1::text[]) AND (next_run_at IS NULL OR next_run_at <= now())
    ORDER BY priority, next_run_at NULLS FIRST, id LIMIT $2`, [configurableMethods(), o.limit ?? 50])).rows;
  let queued = 0;
  for (const s of due) if ((await COLLECT_SOURCE.enqueue(db, { source_id: s.id }, { sourceRegistryId: s.id })).created) queued++;
  return { due: due.length, queued };
}
