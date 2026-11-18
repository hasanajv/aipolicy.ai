// Change detection (M4.8) and Law & Standards change monitoring (M2.7): the composition point (docs/CHANGE-DETECTION.md).
//
//   change-detect  worker, daily 03:25 UTC (after evidence-sync, which copies the verification engine's retrievals):
//                  scan the versions recorded since the last run (modules/changes scanChanges), read the documents the
//                  Hub crawler holds from official legislative sources, route suggestions (Law & Standards → proposals),
//                  take decided proposals back. CLI `npm run changes:detect [-- --backfill]`.
//   law-monitor    worker, every 6 hours: keep the watches in step with the published records and institutions, re-read
//                  the due ones (weekly per address), queue one `law_listing` job per official legislative source and
//                  week, route. No AI; free public sources only (the connector layer's guard); nothing is overwritten.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import type { Db } from '../db.js';
import type { Fetcher } from '../core/http.js';
import { defineJob } from '../modules/jobs/registry.js';
import { PermanentJobError } from '../modules/jobs/queue.js';
import { collectSource, NotCollectableError } from '../modules/connectors/registry.js';
import { scanChanges, routeChanges } from '../modules/changes/detect.js';
import { syncWatches, runWatches, processListedItems, processCrawlerDocuments } from '../intel/change-monitor.js';
import './collect.js';   // the dataset connectors (news sources, Register adapters, Incident Map feeds) are registered there
import '../modules/datasets/index.js';   // the observatories register their record types (subjects of suggestions)

const week = (d = new Date()) => {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear();
  return `${y}-W${String(Math.ceil(((t.getTime() - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7)).padStart(2, '0')}`;
};

/** One official legislative source read through its connector; its listed items go through the legal-change rules. */
export const LAW_LISTING = defineJob<z.ZodObject<{ source_id: z.ZodString }>, { fetcher?: Fetcher }>({
  type: 'law_listing', label: 'Law & Standards: read one official legislative source (gazette, parliament) for legal changes (rules, no AI)', queue: 'collect',
  dataset: 'law-and-standards', area: 'hub', class: 'A',
  payload: z.object({ source_id: z.string().min(1).max(200) }), leaseMinutes: 20, maxAttempts: 3, priority: 6,
  idempotencyKey: (p) => `law-listing:${p.source_id}:${week()}`,
  concurrencyKey: (p) => `source:${p.source_id}`,
  run: async (ctx, p) => {
    let r;
    try { r = await collectSource(ctx.db, p.source_id, { fetcher: ctx.deps?.fetcher, jobId: ctx.job.id, actor: 'law-monitor', keepItems: true }); }
    catch (e) { if (e instanceof NotCollectableError) throw new PermanentJobError(e.message, 'validation'); throw e; }
    if (!r.ok) {
      await ctx.log('warn', `${r.error_class}: ${r.error}`);
      if (r.error_class === 'network' || r.error_class === 'http_5xx') throw Object.assign(new Error(r.error ?? 'collection failed'), { errorClass: r.error_class });
      return { ok: false, error_class: r.error_class };
    }
    const l = await processListedItems(ctx.db, { sourceId: p.source_id, items: (r.all ?? []).map((x) => ({ url: x.url, title: x.title, summary: x.summary ?? null, published: x.published })) });
    const routed = await routeChanges(ctx.db);
    await ctx.log('info', `${r.items} items: ${l.matched} tied to records, ${l.events} legal events, ${l.new_instruments} possible new instruments, ${l.proposals + routed.proposed} proposals`);
    return { ...l, items_listed: r.items, proposals_from_events: routed.proposed };
  },
});

/** The official legislative sources whose listings are read (registered, free public, collectable, Law & Standards). */
export async function scheduleListings(db: Db) {
  const rows = (await db.query<{ id: string }>(`SELECT id FROM src_sources WHERE 'law-and-standards' = ANY(datasets) AND category IN ('gazette','parliament') AND enabled
      AND access IN ('public','free_registration') AND auth_secret_name IS NULL AND collection <> 'none' AND connector <> 'manual' AND coalesce(trusted, true) ORDER BY id`)).rows;
  let queued = 0;
  for (const s of rows) if ((await LAW_LISTING.enqueue(db, { source_id: s.id }, { sourceRegistryId: s.id })).created) queued++;
  return { sources: rows.length, queued };
}

export async function runChangeDetection(db: Db, o: { backfill?: boolean; root?: string } = {}) {
  const scan = await scanChanges(db, { backfill: o.backfill, root: o.root });
  const crawler = await processCrawlerDocuments(db, { backfill: o.backfill });
  const routed = await routeChanges(db);
  return { scan, crawler_documents: crawler.documents, crawler: crawler.result, routed };
}

export async function runLawMonitor(db: Db, o: { fetcher?: Fetcher; limit?: number; gapMs?: number; root?: string; listings?: boolean } = {}) {
  const watches = await syncWatches(db);
  const checked = await runWatches(db, { fetcher: o.fetcher, limit: o.limit, gapMs: o.gapMs, root: o.root });
  const listings = o.listings === false ? null : await scheduleListings(db);
  const routed = await routeChanges(db);
  return { watches, checked, listings, routed };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { openDb } = await import('../open-db.js');
  const { migrate } = await import('../migrate.js');
  const url = process.env.DATABASE_URL;
  if (!url) { console.error('DATABASE_URL is required'); process.exit(2); }
  const db = await openDb(url);
  await migrate(db);
  const r = process.argv.includes('--watches') ? { watches: await syncWatches(db) } : await runChangeDetection(db, { backfill: process.argv.includes('--backfill') });
  console.log(JSON.stringify(r, null, 1));
  await db.close();
}
