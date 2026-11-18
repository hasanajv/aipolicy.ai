// The Incident Map monthly check's queue jobs (M4.6; migration 071). monthly.ts keeps the run envelope (im_runs, the
// worker job "incidents-monthly" with its lock and schedule), the four steps and every rule; this file is the work of
// ONE feed and of ONE host's links as jobs of the shared queue (modules/jobs):
//
//   incident_feed    one per enabled intake feed: reads the feed (shared client: robots.txt, SSRF rules, a pause per
//                    host), stores it through the document store (a copy only where the licence permits), keeps the
//                    items that match the keyword rules and are not duplicates (dedup.ts) as CANDIDATES — never a case,
//                    never published — and records the feed's health (im_feeds) and an attempt (src_attempts).
//   incident_links   one per host: opens the source addresses of that host (HEAD, then a short GET) and stages the
//                    verdicts. It writes nothing on the sources: the run writes them once every host has been tried,
//                    and not at all when the network circuit breaker trips (an outage is not a broken link). 5xx,
//                    401/403/429, robots.txt and network failures stay "could not be judged" (monthly.ts check()).
// Idempotency key per feed or host, period and run; a network failure or a server error is tried once more at once;
// anything else ends in the dead letter. The jobs are worked by their run (runBy 'owner').
import { z } from 'zod';
import type { Db } from '../db.js';
import type { Fetcher } from '../core/http.js';
import { canonicalUrl } from '../core/feed.js';
import { defineJob } from '../modules/jobs/registry.js';
import { PermanentJobError, classifyError, type ErrorClass } from '../modules/jobs/queue.js';
import { ensureLegacySource } from '../modules/sources/sync.js';
import { startAttempt, finishAttempt } from '../modules/sources/attempts.js';
import { loadSource } from '../modules/connectors/registry.js';
import { storeDocument } from '../modules/documents/store.js';
import { politeClient, itemsOf, keywordMatcher, INTAKE_DAYS, type FeedResult, type RunResult } from './monthly.js';
import { incidentSettings } from './store.js';
import { findDuplicates } from './dedup.js';

export const INCIDENT_FEED_TYPE = 'incident_feed';
export const INCIDENT_LINKS_TYPE = 'incident_links';
const TRANSIENT = new Set(['network', 'http_5xx']);

export interface IncidentJobDeps { fetcher?: Fetcher; now?: () => Date; gapMs?: number; storageDir?: string }
const payload = z.object({ item_id: z.number().int().positive(), run_key: z.string().min(3).max(120) });

export const INCIDENT_FEED = defineJob<typeof payload, IncidentJobDeps>({
  type: INCIDENT_FEED_TYPE, label: 'AI Incident Map: read one intake feed for the monthly check (candidates only; never publishes)',
  queue: 'incidents', dataset: 'incident-map', area: 'reports', class: 'A', runBy: 'owner', retryBackoffMinutes: 0,
  payload, leaseMinutes: 20, maxAttempts: 2, priority: 4,
  run: async (ctx, p) => {
    const { db } = ctx;
    const deps = ctx.deps ?? {};
    const item = (await db.query<any>(`SELECT id::int AS id, item, run_id, status FROM im_run_items WHERE id = $1 AND kind = 'feed'`, [p.item_id])).rows[0];
    if (!item) throw new PermanentJobError(`no staged feed ${p.item_id}`, 'bug');
    if (item.status === 'done') return { already: 'done' };
    const f = (await db.query<any>(`SELECT * FROM im_feeds WHERE id = $1`, [item.item])).rows[0];
    if (!f) throw new PermanentJobError(`the feed ${item.item} no longer exists`, 'validation');
    const now = (deps.now ?? (() => new Date()))();
    const settings = await incidentSettings(db);
    const match = keywordMatcher(settings.keywords);
    const cutoff = now.getTime() - INTAKE_DAYS * 864e5;
    const client = politeClient({ fetcher: deps.fetcher, gapMs: deps.gapMs });
    const reg = await ensureLegacySource(db, 'im_feeds', f.id).catch(() => null);
    const attempt = reg ? await startAttempt(db, { source_id: reg, job_id: ctx.job.id, url: f.url, actor: 'incident map monthly check' }) : null;
    const started = Date.now();
    const r: FeedResult = { feed_id: f.id, name: f.name, status: 'ok', items: 0, matched: 0, new_candidates: 0, already_known: 0 };
    const fresh: RunResult['candidates'] = [];
    let status: number | null = null, contentType: string | null = null, bytes = 0, docChanged = false, docNew = false, errorClass: ErrorClass | null = null;
    try {
      const res = await client.get(f.url, f.kind === 'html' ? 'text/html,*/*;q=0.5' : 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*;q=0.5');
      status = res.status; contentType = res.contentType; bytes = res.body.length;
      try {
        const src = reg ? await loadSource(db, reg) : null;
        const s = await storeDocument(db, { url: f.url, retrieval: res, connector: f.kind === 'html' ? 'html_listing' : 'rss', retrievedBy: 'incident map monthly check', source: src, attemptId: attempt, root: deps.storageDir });
        docChanged = s.changed; docNew = s.created;
      } catch (e) { await ctx.log('warn', `document store: ${(e as Error).message.slice(0, 200)}`); }
      const items = itemsOf(f.kind, res.body.toString('utf8'), f.url);
      if (!items.length) throw Object.assign(new Error(f.kind === 'html' ? 'the page has no links that look like news items' : 'the address did not return a feed with dated items'), { errorClass: 'parse' });
      r.items = items.length;
      const seen = new Set<string>();
      for (const it of items) {
        if (it.published && it.published.getTime() < cutoff) continue;
        const kws = match(`${it.title} ${it.summary}`);
        if (!kws.length) continue;
        r.matched++;
        const url = canonicalUrl(it.url, f.url) ?? it.url;
        if (seen.has(url)) { r.already_known++; continue; }
        const dup = await findDuplicates(db, { url, title: it.title, text: it.summary, date: it.published ?? now }, { windowDays: settings.duplicateWindowDays });
        if (dup.exact) { r.already_known++; continue; }
        seen.add(url);
        r.new_candidates++;
        fresh.push({ title: it.title, url, publisher: f.publisher ?? f.name, matched_keywords: kws });
        await db.query(`INSERT INTO im_candidates (url, title, summary, publisher, feed_id, matched_keywords, published_at, fetched_at, run_id, origin, possible_duplicates)
          VALUES ($1,$2,$3,$4,$5,$6::text[],$7,$8,$9,'feed',$10::jsonb) ON CONFLICT (url) DO NOTHING`,
          [url, it.title, it.summary?.slice(0, 1500) || null, f.publisher ?? f.name, f.id, kws, it.published ? it.published.toISOString() : null, now.toISOString(), item.run_id, JSON.stringify(dup.possible)]);
      }
    } catch (e) {
      r.status = 'failed'; r.error = (e as Error).message.slice(0, 300);
      errorClass = (e as { errorClass?: ErrorClass }).errorClass ?? classifyError(e);
      status ??= (e as { status?: number }).status ?? null;
    }
    await db.query(`UPDATE im_feeds SET last_fetched_at = $2, last_status = $3, last_error = $4, last_items = $5, last_matches = $6 WHERE id = $1`, [f.id, now.toISOString(), r.status, r.error ?? null, r.items, r.matched]);
    await db.query(`UPDATE im_run_items SET status = $2, result = $3::jsonb, network = $4::jsonb, error = $5, attempts = attempts + 1, job_id = $6, finished_at = now() WHERE id = $1`,
      [item.id, r.status === 'ok' ? 'done' : 'failed', JSON.stringify({ feed: r, candidates: fresh }), JSON.stringify(client.network.snapshot()), r.error ?? null, ctx.job.id]);
    if (attempt) await finishAttempt(db, attempt, { ok: r.status === 'ok', http_status: status, error_class: errorClass, message: r.status === 'ok' ? `${r.items} items, ${r.matched} match the keywords, ${r.new_candidates} new candidates` : r.error,
      content_type: contentType, bytes: bytes || null, ms: Date.now() - started, found: r.items, new_docs: docNew ? 1 : 0, changed: docChanged ? 1 : 0 });
    if (r.status === 'failed') {
      await ctx.log('warn', `feed ${f.id}: ${r.error}`);
      if (TRANSIENT.has(errorClass ?? '') && !client.network.tripped()) throw Object.assign(new Error(r.error!), { errorClass });
      throw new PermanentJobError(r.error!, errorClass ?? 'bug');
    }
    return { feed: f.id, items: r.items, matched: r.matched, new_candidates: r.new_candidates, already_known: r.already_known };
  },
});

export const INCIDENT_LINKS = defineJob<typeof payload, IncidentJobDeps>({
  type: INCIDENT_LINKS_TYPE, label: 'AI Incident Map: check the source links of one host for the monthly check (verdicts staged; the run writes them)',
  queue: 'incidents', dataset: 'incident-map', area: 'reports', class: 'A', runBy: 'owner', retryBackoffMinutes: 0,
  payload, leaseMinutes: 30, maxAttempts: 2, priority: 5,
  run: async (ctx, p) => {
    const { db } = ctx;
    const deps = ctx.deps ?? {};
    const item = (await db.query<any>(`SELECT id::int AS id, item, status, input FROM im_run_items WHERE id = $1 AND kind = 'links'`, [p.item_id])).rows[0];
    if (!item) throw new PermanentJobError(`no staged link batch ${p.item_id}`, 'bug');
    if (item.status === 'done') return { already: 'done' };
    const client = politeClient({ fetcher: deps.fetcher, gapMs: deps.gapMs });
    const out: Record<string, Awaited<ReturnType<typeof client.check>>> = {};
    for (const url of (item.input?.urls ?? []) as string[]) out[url] = await client.check(url);
    await db.query(`UPDATE im_run_items SET status = 'done', result = $2::jsonb, network = $3::jsonb, attempts = attempts + 1, job_id = $4, finished_at = now() WHERE id = $1`,
      [item.id, JSON.stringify(out), JSON.stringify(client.network.snapshot()), ctx.job.id]);
    const v = Object.values(out);
    return { host: item.item, checked: v.length, ok: v.filter((x) => x.ok === true).length, broken: v.filter((x) => x.ok === false).length, unknown: v.filter((x) => x.ok == null).length };
  },
});

/** The key of a run's jobs: its id and how often a failed scheduled run was tried again; outside a run, a key of its own. */
export async function runKeyOf(db: Db, runId: number | null | undefined): Promise<string> {
  if (!runId) return `adhoc-${crypto.randomUUID()}`;
  const r = (await db.query<{ retries: number }>(`SELECT coalesce((stats->>'retries')::int, 0) AS retries FROM im_runs WHERE id = $1`, [runId])).rows[0];
  return `run-${runId}.${r?.retries ?? 0}`;
}
