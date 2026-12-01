// AI Policy News on the shared persistent job queue (intel_jobs): every stage is a job an admin can see, pause,
// cancel and retry. Jobs are idempotent: a crawl adds only items it has not seen (keyed by canonical URL), a cycle only
// moves stories forward, a write job checks the story's status before calling the AI.
//
//   news_crawl     one source (feed, listing page, search API)                        scheduled per source frequency
//   news_cycle     normalise → cluster → duplicates → pre-score (no AI)               after crawls, at most every 20 min
//                  (assess → select only when a person starts it; the daily AI work is window.ts, Mode A)
//   news_write     generate, check and route one selected story                       queued by the cycle or an editor
//   news_research  look for more coverage of one story (press search), then reassess   on an editor's request
//   news_discover  suggest new sources: domains that keep reporting selected stories   daily
import type { Db } from '../db.js';
import type { Ai } from '../ai/llm.js';
import type { Job } from '../intel/queue.js';
import { enqueue, log } from '../intel/queue.js';
import { ingestSource, type Fetcher, type SourceRow } from './ingest.js';
import { newsSettings, BudgetExceeded } from './config.js';
import { normaliseItems, clusterItems, markRepeats, preScoreStories, storyItems, dateUndated } from './stages.js';
import { assessStories, selectStories } from './assess.js';
import { writeStory } from './write.js';
import { politeGet } from './web.js';
import { parseApi, canonicalUrl, itemId } from './ingest.js';
import { domainOf } from '../intel/fetch.js';
import { refreshDatasetUpdates } from './dataset-updates.js';
import { windowSelection, DAILY_MAX } from './window.js';

export const NEWS_JOBS = ['news_crawl', 'news_cycle', 'news_write', 'news_research', 'news_discover'] as const;
const SRC_COLS = `id, kind, feed_url, query, jurisdiction, ai_only, etag, last_modified, homepage, newsroom_url, discover, purpose`;
export const NEWS_SOURCE_WHERE = `purpose IN ('news','both') AND id NOT LIKE 'policy-search-%' AND id NOT LIKE 'web-%' AND id NOT IN ('aipolicy-intelligence-hub','aipolicy-datasets') AND deleted_at IS NULL`;

export async function newsCrawl(db: Db, job: Job, fetcher: Fetcher) {
  const src = (await db.query<SourceRow & { name: string }>(`SELECT ${SRC_COLS}, name FROM news_sources WHERE id = $1`, [job.source_id])).rows[0];
  if (!src) throw new Error('source not found');
  const before = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM news_items WHERE source_id = $1`, [src.id])).rows[0]!.n;
  const r = await ingestSource(db, src, fetcher);
  const after = await db.query<any>(`SELECT last_status, last_error FROM news_sources WHERE id = $1`, [src.id]);
  const st = after.rows[0];
  const ok = ['ok', 'not_modified'].includes(st?.last_status);
  await db.query(`UPDATE news_sources SET news_crawls = news_crawls + 1, news_failures = news_failures + $2::int, last_success_at = CASE WHEN $3 THEN now() ELSE last_success_at END,
      last_item_at = greatest(last_item_at, (SELECT max(published_at) FROM news_items WHERE source_id = $1)) WHERE id = $1`, [src.id, ok ? 0 : 1, ok]);
  const items = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM news_items WHERE source_id = $1`, [src.id])).rows[0]!.n;
  await log(db, job.id, ok ? 'info' : 'warn', `${src.name}: ${st?.last_status}${st?.last_error ? ` (${st.last_error})` : ''}; ${r.added} new item${r.added === 1 ? '' : 's'}`);
  if (!ok) throw new Error(st?.last_error || st?.last_status || 'failed');
  return { added: r.added, total: items, before };
}

export async function newsCycle(db: Db, ai0: Ai | null, job: Job, fetcher: Fetcher = fetch) {
  const s = await newsSettings(db);
  const out: Record<string, unknown> = {};
  // Mode A (aipolicy 2.0 WP4.3, window.ts): the frequent cycle started by the scheduler makes NO AI call — no headline
  // embeddings, no assessment, no selection, no writing. All of that happens once a day in the daily window
  // (runDailyNewsWindow). A cycle a person starts by hand ("Run a cycle now" in the control centre) is a manual action
  // and may assess and select as before; it is charged to the same daily-news share and never selects more than five a day.
  const manual = !!job.requested_by && job.requested_by !== 'scheduler';
  const ai = manual ? ai0 : null;
  if (!manual) out.mode = 'A: no AI outside the daily window';
  // Stories chosen for writing whose job vanished (a research job held the slot, or the write job failed for good) are
  // queued again; the writer's own attempt limit hands them to an editor after too many tries.
  const stranded = (await db.query<{ id: string }>(`SELECT s.id FROM news_stories s WHERE s.status IN ('selected','awaiting_generation') AND s.updated_at < now() - interval '1 hour'
    AND NOT EXISTS (SELECT 1 FROM intel_jobs j WHERE j.story_id = s.id AND j.status IN ('queued','running')) LIMIT 20`)).rows;
  let requeued = 0;
  // After three failed write jobs a story goes to an editor instead of being retried every hour.
  await db.query(`UPDATE news_stories s SET status = 'awaiting_verification', review_reasons = array_append(review_reasons, 'write_failed'), updated_at = now()
    WHERE s.id = ANY($1::uuid[]) AND (SELECT count(*) FROM intel_jobs j WHERE j.story_id = s.id AND j.type = 'news_write' AND j.status = 'failed') >= 3`, [stranded.map((r) => r.id)]);
  if (manual) for (const { id } of stranded) if ((await db.query(`SELECT 1 FROM news_stories WHERE id = $1 AND status IN ('selected','awaiting_generation')`, [id])).rows.length && await enqueue(db, { type: 'news_write' as any, story_id: id, priority: 3, requested_by: 'editorial engine' } as any)) requeued++;
  if (requeued) out.requeued = requeued;
  out.dates = await dateUndated(db, fetcher);
  out.normalise = await normaliseItems(db, s.thresholds.maxAgeHours, ai);
  out.hub = await hubCandidates(db);
  out.datasets = await refreshDatasetUpdates(db);   // M7.6: newly published records offered to the editors (never drafted or published here)
  out.cluster = await clusterItems(db);
  out.duplicates = await markRepeats(db);
  out.prescore = await preScoreStories(db, s.thresholds.preScore);
  if (!ai) { if (manual) await log(db, job.id, 'warn', 'No AI provider configured: stories wait after the pre-score'); return { ...out, assessed: 0 }; }
  try {
    out.assess = await assessStories(db, ai, s);
  } catch (e) {
    if (e instanceof BudgetExceeded) { await log(db, job.id, 'warn', e.message); out.budget = e.reason; }
    else throw e;
  }
  const sel = await selectStories(db, windowSelection(s, DAILY_MAX));
  out.select = sel;
  for (const id of sel.selected) {
    if (await enqueue(db, { type: 'news_write' as any, story_id: id, priority: 3, requested_by: 'editorial engine' } as any))
      await db.query(`UPDATE news_stories SET status = 'awaiting_generation' WHERE id = $1 AND status = 'selected'`, [id]);
  }
  await log(db, job.id, 'info', `Cycle: ${JSON.stringify(out)}`.slice(0, 1900));
  return out;
}

export async function newsWrite(db: Db, ai: Ai | null, job: Job & { story_id?: string | null }, fetcher: Fetcher) {
  if (!ai) throw new Error('No AI provider configured');
  const st = (await db.query<{ status: string }>('SELECT status FROM news_stories WHERE id = $1', [job.story_id])).rows[0];
  if (!st) throw new Error('story not found');
  if (!['selected', 'awaiting_generation', 'generated', 'awaiting_verification'].includes(st.status)) return { skipped: `story is ${st.status}` };
  const r = await writeStory(db, ai, job.story_id!, fetcher, { by: job.requested_by === 'editorial engine' ? undefined : job.requested_by });
  await log(db, job.id, 'info', `Article: ${JSON.stringify(r)}`.slice(0, 1900));
  return r;
}

/** Bring the Intelligence Hub's verified, significant developments in as candidates. Not every database update is
 *  news: only developments of the highest significance (3 of 3) with an official source, once each. */
export async function hubCandidates(db: Db) {
  await db.query(`INSERT INTO news_sources (id, name, homepage, kind, category, tier, purpose, active, language, grade, editorial_relevance)
    VALUES ('aipolicy-intelligence-hub', 'aipolicy Intelligence Hub', 'https://aipolicy.ai/intelligence-hub/', 'page', 'hub', 1, 'news', false, 'en', 'A', 5) ON CONFLICT (id) DO NOTHING`);
  const devs = (await db.query<any>(`SELECT d.id, d.headline, d.summary, d.source_url, d.published_at, d.country FROM intel_public_developments d
    WHERE d.state = 'published' AND d.significance >= 3 AND d.source_url IS NOT NULL AND d.published_at > now() - interval '3 days'
      AND NOT EXISTS (SELECT 1 FROM news_stories s WHERE s.hub_development_id = d.id) LIMIT 20`).catch(() => ({ rows: [] }))).rows;
  let n = 0;
  for (const d of devs) {
    const url = canonicalUrl(d.source_url, d.source_url);
    if (!url) continue;
    const sid = (await db.query<{ id: string }>(`INSERT INTO news_stories (status, hub_development_id, jurisdictions) VALUES ('discovered', $1, $2) RETURNING id`, [d.id, d.country ? [d.country] : []])).rows[0]!.id;
    await db.query(`INSERT INTO news_items (id, source_id, title, url, summary, published_at, story_id, normalised_at, language) VALUES ($1,'aipolicy-intelligence-hub',$2,$3,$4,$5,$6,now(),'en')
      ON CONFLICT (id) DO UPDATE SET story_id = coalesce(news_items.story_id, EXCLUDED.story_id)`, [itemId(url), d.headline, url, d.summary, d.published_at, sid]);
    n++;
  }
  return n;
}

/** Look for more coverage of a story worldwide (GDELT, last 7 days) and attach what reports the same event. */
export async function newsResearch(db: Db, job: Job & { story_id?: string | null }, fetcher: Fetcher) {
  const s = (await db.query<any>('SELECT id, headline, assessment FROM news_stories WHERE id = $1', [job.story_id])).rows[0];
  if (!s) throw new Error('story not found');
  const items = await storyItems(db, s.id);
  const head = s.assessment?.headline_en ?? s.headline ?? items[0]?.title ?? '';
  const words = head.replace(/[^\p{L}\p{N} ]+/gu, ' ').split(/\s+/).filter((w: string) => w.length > 3).slice(0, 6);
  if (words.length < 2) return { added: 0 };
  const q = words.map((w: string) => (/\s/.test(w) ? `"${w}"` : w)).join(' ');
  const url = `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(q)}&mode=ArtList&format=json&maxrecords=50&sort=HybridRel&timespan=7d`;
  const { res, body } = await politeGet(url, fetcher, 'application/json');
  if (!res.ok) throw new Error(`press search HTTP ${res.status}`);
  let added = 0;
  for (const it of parseApi('gdelt', body)) {
    const clean = canonicalUrl(it.url, it.url);
    if (!clean) continue;
    const sourceId = await domainSource(db, clean);
    const r = await db.query(`INSERT INTO news_items (id, source_id, title, url, summary, published_at) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO NOTHING RETURNING id`,
      [itemId(clean), sourceId, it.title.slice(0, 500), clean, it.summary || null, it.published.toISOString()]);
    added += r.rows.length;
  }
  await db.query(`UPDATE news_stories SET assessed_items = 0, updated_at = now() WHERE id = $1`, [s.id]);   // reassess at the next cycle
  await log(db, job.id, 'info', `Research for "${head.slice(0, 100)}": ${added} new items from the press search`);
  return { added };
}

/** Items found by a press search are attributed to their real publisher: a register entry per domain, off by default
 *  (not crawled itself), which the admin can review and switch on. */
export async function domainSource(db: Db, url: string) {
  const host = domainOf(url);
  const id = `web-${host.replace(/[^a-z0-9.-]/g, '')}`.slice(0, 80);
  await db.query(`INSERT INTO news_sources (id, name, homepage, kind, category, tier, purpose, active, added_by, grade, editorial_relevance)
    VALUES ($1, $2, $3, 'rss', 'media', 3, 'news', false, 'discovery:press-search', 'E', 3) ON CONFLICT (id) DO NOTHING`, [id, host, `https://${host}/`]);
  return id;
}

/** Daily: domains that reported three or more assessed stories in 30 days, with no register entry switched on,
 *  become source suggestions on the Sources page. */
export async function newsDiscover(db: Db, job: Job) {
  const rows = (await db.query<any>(`SELECT x.id, x.name, count(DISTINCT i.story_id)::int AS stories, max(s.editorial_score) AS best
    FROM news_items i JOIN news_sources x ON x.id = i.source_id JOIN news_stories s ON s.id = i.story_id
    WHERE x.id LIKE 'web-%' AND NOT x.active AND s.assessed_at IS NOT NULL AND i.fetched_at > now() - interval '30 days'
    GROUP BY x.id, x.name HAVING count(DISTINCT i.story_id) >= 3 ORDER BY 3 DESC LIMIT 50`)).rows;
  for (const r of rows) await db.query(`UPDATE news_sources SET notes = $2 WHERE id = $1`, [r.id, `Suggested: reported ${r.stories} assessed stories in 30 days (best score ${Math.round(r.best ?? 0)})`]);
  await log(db, job.id, 'info', `${rows.length} domains suggested as sources`);
  return { suggested: rows.length };
}

/** Queue the crawls that are due (each source at its own frequency) and a cycle when the last one is old enough. */
export async function scheduleNews(db: Db, opts: { all?: boolean; country?: string; sourceIds?: string[]; by?: string } = {}) {
  const s = await newsSettings(db);
  const where = opts.sourceIds?.length ? `id = ANY($1::text[])` : opts.country ? `(country = $1 OR jurisdiction = $1) AND active AND ${NEWS_SOURCE_WHERE}`
    : `active AND ${NEWS_SOURCE_WHERE} AND ($1::text IS NULL OR true) ${opts.all ? '' : `AND (last_fetched_at IS NULL OR last_fetched_at < now() - make_interval(mins => news_every_minutes))`}`;
  const due = (await db.query<{ id: string; tier: number }>(`SELECT id, tier FROM news_sources WHERE ${where} ORDER BY tier, last_fetched_at NULLS FIRST LIMIT 400`,
    [opts.sourceIds?.length ? opts.sourceIds : opts.country ?? null])).rows;
  let crawls = 0;
  for (const d of due) if (await enqueue(db, { type: 'news_crawl' as any, source_id: d.id, priority: 4 + Math.min(3, d.tier), requested_by: opts.by ?? 'scheduler' })) crawls++;
  const last = (await db.query<{ at: string | null }>(`SELECT max(created_at) AS at FROM intel_jobs WHERE type = 'news_cycle'`)).rows[0]?.at;
  const cycle = !s.crawler.paused && (!last || Date.now() - new Date(last).getTime() > 20 * 60_000 || !!opts.by)
    ? await enqueue(db, { type: 'news_cycle' as any, priority: 9, requested_by: opts.by ?? 'scheduler', run_after: new Date(Date.now() + (crawls ? 3 * 60_000 : 0)) }) : null;
  return { crawls, cycle: !!cycle };
}
