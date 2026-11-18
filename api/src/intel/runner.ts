// Runs Intelligence Hub jobs from the queue (called by the worker; never inside a web request).
import type { Db } from '../db.js';
import type { Ai } from '../ai/llm.js';
import type { Fetcher } from '../news/ingest.js';
import { claim, finish, fail, log, enqueue, scheduleDue, type Job, type JobType } from './queue.js';
import { crawlSource, bridgeNews } from './crawler.js';
import { processDocument } from './process.js';
import { embedJob } from './search.js';
import { snapshotCoverage } from './stats.js';
import { generateBriefing } from './assist.js';
import { canonical } from './fetch.js';
import { syncHubSources } from './sources.js';
import { discoverCountry, promoteDomains, syncSearchSources } from './discovery.js';
import { importExternal } from './oecd.js';
import { leaseHeartbeat } from '../modules/jobs/queue.js';
import { newsCrawl, newsCycle, newsWrite, newsResearch, newsDiscover } from '../news/jobs.js';

async function runOne(db: Db, ai: Ai | null, job: Job, fetcher: Fetcher = fetch) {
  // A long job (an OECD import, a big crawl) keeps its lease alive while it works (M4.1); a dead worker stops beating
  // and the lease expires, so the job is reclaimed.
  const hb = job.claim_token ? leaseHeartbeat(db, { id: job.id, claim_token: job.claim_token, lease_minutes: job.lease_minutes ?? 20 }) : null;
  try { return await runOneInner(db, ai, job, fetcher); } finally { await hb?.stop(); }
}
async function runOneInner(db: Db, ai: Ai | null, job: Job, fetcher: Fetcher) {
  try {
    let stats: any;
    switch (job.type) {
      case 'crawl_source': stats = await crawlSource(db, job, fetcher); break;
      case 'process_document': stats = await processDocument(db, ai, job, fetcher); break;
      case 'embed': stats = await embedJob(db, ai, job); break;
      case 'coverage': stats = await snapshotCoverage(db); break;
      case 'discover': stats = { ...(await bridgeNews(db)), promoted: await promoteDomains(db) }; break;
      case 'discover_sources': stats = await discoverCountry(db, job, fetcher); break;
      case 'import_external': stats = await importExternal(db, job, fetcher); break;
      case 'news_crawl': stats = await newsCrawl(db, job, fetcher); break;
      case 'news_cycle': stats = await newsCycle(db, ai, job, fetcher); break;
      case 'news_write': stats = await newsWrite(db, ai, job, fetcher); break;
      case 'news_research': stats = await newsResearch(db, job, fetcher); break;
      case 'news_discover': stats = await newsDiscover(db, job); break;
      case 'recheck': stats = await recheck(db, job); break;
      case 'briefing': { if (!ai) throw new Error('No AI provider configured'); stats = await generateBriefing(db, ai, job.country ? 'country' : 'global', job.country, job.requested_by); break; }
      default: throw new Error(`unknown job type ${job.type}`);
    }
    await finish(db, job, stats ?? {});
    return { ok: true, stats };
  } catch (e) {
    const msg = (e as Error).message;
    if ((e as any).postponed) {
      // A budget limit: the job waits (an hour, or until tomorrow for a daily limit) without using up an attempt.
      if ((e as any).name === 'BudgetExceeded') {
        await db.query(`UPDATE intel_jobs SET status = 'queued', attempts = greatest(attempts - 1, 0), locked_until = NULL,
          run_after = CASE WHEN $2 THEN date_trunc('day', now()) + interval '1 day' ELSE now() + interval '1 hour' END, error = $3 WHERE id = $1 AND status = 'running'`, [job.id, /today|calls/.test(msg), msg.slice(0, 500)]);
        await log(db, job.id, 'warn', `${msg}; postponed`);
      }
      return { ok: true, stats: { postponed: true } };
    }
    await fail(db, job, msg);
    if (job.document_id && job.type === 'process_document') await db.query(`UPDATE intel_documents SET state = CASE WHEN state = 'processing' THEN 'retrieved' ELSE state END, error = $2 WHERE id = $1`, [job.document_id, msg.slice(0, 500)]);
    return { ok: false, error: msg };
  }
}

/** Work the queue for up to `minutes` (or `maxJobs`). Returns counts per type. */
export async function runQueue(db: Db, ai: Ai | null, fetcher: Fetcher = fetch, opts: { minutes?: number; maxJobs?: number; types?: JobType[] } = {}) {
  const until = Date.now() + (opts.minutes ?? 4) * 60_000;
  const done: Record<string, number> = {}, failed: Record<string, number> = {};
  let n = 0;
  while (Date.now() < until && n < (opts.maxJobs ?? 500)) {
    const job = await claim(db, opts.types);
    if (!job) break;
    n++;
    const r = await runOne(db, ai, job, fetcher);
    (r.ok ? done : failed)[job.type] = ((r.ok ? done : failed)[job.type] ?? 0) + 1;
  }
  return { jobs: n, done, failed };
}

/** Weekly: re-read the official page of every published record; a change becomes a new document version → reprocessing. */
async function recheck(db: Db, job: Job) {
  const recs = (await db.query<{ id: string; official_url: string; country: string | null }>(`SELECT id, official_url, country FROM intel_records WHERE state = 'published' AND official_url IS NOT NULL AND deleted_at IS NULL
    ${job.record_id ? 'AND id = $1' : ''} ORDER BY last_verified_at NULLS FIRST LIMIT 300`, job.record_id ? [job.record_id] : [])).rows;
  let queued = 0;
  for (const r of recs) {
    const c = canonical(r.official_url);
    if (!c) continue;
    const doc = (await db.query<{ id: string }>(`INSERT INTO intel_documents (url, canonical_url, discovered_via, state, country, grade, record_id) VALUES ($1,$2,'record','discovered',$3,'A',$4)
      ON CONFLICT (canonical_url) DO UPDATE SET record_id = coalesce(intel_documents.record_id, EXCLUDED.record_id) RETURNING id`, [r.official_url, c, r.country, r.id])).rows[0]!;
    // State "discovered" makes processing fetch the page again; an unchanged text (same hash) stops there, a changed one is versioned.
    await db.query(`UPDATE intel_documents SET state = 'discovered' WHERE id = $1 AND state NOT IN ('processing')`, [doc.id]);
    if (await enqueue(db, { type: 'process_document', document_id: doc.id, priority: 6, requested_by: 'recheck' })) queued++;
  }
  await log(db, job.id, 'info', `${recs.length} official pages queued for re-reading (${queued} new jobs)`);
  return { records: recs.length, queued };
}

/** The scheduler tick: due sources, newsroom bridge, and (daily) coverage snapshot. */
export async function scheduleTick(db: Db) {
  await syncHubSources(db);   // idempotent; admin-edited sources are left alone
  // Per-country press and debate searches: refreshed once a day.
  const today = new Date().toISOString().slice(0, 10);
  const last = (await db.query<{ value: any }>(`SELECT value FROM settings WHERE key = 'intel.search_synced'`)).rows[0]?.value;
  if (last !== today) {
    await syncSearchSources(db);
    await db.query(`INSERT INTO settings (key, value, updated_by) VALUES ('intel.search_synced', $1::jsonb, 'scheduler') ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`, [JSON.stringify(today)]);
  }
  const crawls = await scheduleDue(db);
  await enqueue(db, { type: 'discover', priority: 7 });
  return { crawlsQueued: crawls };
}
