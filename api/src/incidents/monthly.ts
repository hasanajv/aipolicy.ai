// The monthly check of the AI Incident Map. No AI, no paid service: it reads public pages and writes work for people.
//
//   npm run incidents:monthly [-- --dry-run] [--only intake,links,status,snapshot]
//
// The publication rule holds here too: this run NEVER publishes, edits or unpublishes a case. It only
//   (a) intake        reads the official feeds and pages of im_feeds and keeps items that match the keyword rules as
//                     CANDIDATES for a person (de-duplicated by address, and against the sources of existing cases);
//   (b) link health   opens every source address of the PUBLISHED cases again (politely: robots.txt, a pause per host)
//                     and records whether it still opens; a case whose first source is dead is flagged. For cases in
//                     review it opens only the addresses nobody has seen open yet (a case made by hand, a replaced
//                     source), so that such a case can pass the checklist; "Check links now" does the same on demand;
//   (c) status flags  flags alleged or pending cases whose legal status is older than N months ("status review due");
//   (d) snapshot      stores the published dataset (Excel and JSON) and the run log under HUB_STORAGE_DIR/incident-map/.
// One failing feed or link never fails the run. The worker runs it on the Hub's monthly schedule (settings
// "intel.monthly"; worker.ts job "incidents-monthly", its own lock); the admin panel can queue a run.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import type { Ai } from '../ai/llm.js';
import type { Fetcher } from '../news/ingest.js';
import { parseFeed, canonicalUrl, stripHtml } from '../news/ingest.js';
import { publicHttpUrl, createHttpClient, userAgentFor, HttpError, type HttpResult } from '../core/http.js';
import { links as pageLinks } from '../intel/fetch.js';
import { storageRoot } from '../intel/archive.js';
import { readAiControl } from '../ai/control.js';
import { monthlySettings, periodOf, openTrigger, type MonthlySettings } from '../intel/monthly.js';
import { withJobLock } from '../job-lock.js';
import { NetworkTracker, networkFailure, networkNote, type NetworkKind } from '../net-health.js';
import { PUBLISHED, incidentSettings, ensureFeeds, addHistory, iso } from './store.js';
import { buildWorkbook, exportRows, workbookName } from './workbook.js';
import { runOwnJobs } from '../modules/jobs/registry.js';
import { jobLog } from '../modules/jobs/queue.js';
import { refreshReviewSchedule } from './review.js';
import { INCIDENT_FEED, INCIDENT_FEED_TYPE, INCIDENT_LINKS, INCIDENT_LINKS_TYPE, runKeyOf, type IncidentJobDeps } from './monthly-jobs.js';
import { log, redact } from '../core/log.js';

export const INCIDENTS_JOB = 'incidents-monthly';
/** Length of the job lock in minutes. A run that takes longer keeps it alive (job-lock.ts heartbeat). */
export const INCIDENTS_LOCK_MINUTES = 90;
export const INCIDENTS_UA = userAgentFor('incidents');
/** Feed items older than this are not taken as candidates (some feeds carry their whole history). */
export const INTAKE_DAYS = 120;

export interface IncidentDeps { fetcher?: Fetcher; now?: () => Date; storageDir?: string; gapMs?: number; ai?: Ai | null; aiStartPaused?: boolean }
export type Step = 'intake' | 'links' | 'status' | 'snapshot';
export const STEPS: Step[] = ['intake', 'links', 'status', 'snapshot'];
export interface FeedResult { feed_id: string; name: string; status: 'ok' | 'failed'; error?: string; items: number; matched: number; new_candidates: number; already_known: number }
export interface RunResult {
  run_id: number | null; dry_run: boolean; status: 'completed' | 'partial' | 'failed'; started_at: string; finished_at: string;
  totals: { feeds: number; feeds_ok: number; feeds_failed: number; items_read: number; items_matched: number; candidates_new: number; candidates_waiting: number; links_checked: number; links_ok: number; links_broken: number; links_unknown: number;
    cases_dead_primary_source: number; status_review_due: number; published_cases: number; files: number; ai: string; review_overdue?: number };
  feeds: FeedResult[]; candidates: { title: string; url: string; publisher: string | null; matched_keywords: string[] }[]; broken: { case_id: string; url: string; note: string; primary: boolean }[];
  log: { at: string; level: 'info' | 'warn' | 'error'; message: string }[];
  /** Set when the run stopped because it could not reach a large share of the hosts (net-health.ts): "network: …". */
  network_error?: string | null;
}
const nowOf = (d: IncidentDeps) => (d.now ?? (() => new Date()))();

/** What the link check sends with every request: the Accept headers of a browser. Some official servers negotiate the
 *  document by them and refuse a request without them (the EU Publications Office answers HTTP 400 for
 *  publications.europa.eu/resource/celex/… without an Accept header: accuracy recheck of 1 Dec 2026, code-fixes §9), so a
 *  check without them would mark good official sources as dead. */
export const LINK_CHECK_HEADERS: Record<string, string> = { Accept: 'text/html,application/xhtml+xml,application/pdf;q=0.9,*/*;q=0.8', 'Accept-Language': 'en;q=0.9,*;q=0.5' };

// ---------------------------------------------------------------- polite reading
/** One reader per run: robots.txt per origin (agent "aipolicy-research", else "*"), a pause between requests to the same
 *  host. Since M4.3 a thin wrapper over the shared client (core/http.ts: SSRF guard with DNS pinning, robots.txt with
 *  401/403 = nothing may be read, per-host gaps and concurrency, streamed size limits). */
export function politeClient(o: { fetcher?: Fetcher; gapMs?: number } = {}) {
  const gap = o.gapMs ?? Number(process.env.INCIDENTS_HOST_GAP_MS ?? 1500);
  // Which hosts this run reached and which it could not reach at all (DNS, connection, time-out): the circuit breaker.
  const network = new NetworkTracker();
  const client = createHttpClient({ purpose: 'incidents', userAgent: INCIDENTS_UA, fetcher: o.fetcher, gapMs: gap, network, robotsOnRedirect: false });
  const fetchTracked = (url: string, init: RequestInit) => client.raw(url, init);
  const allowed = async (u: URL) => (await client.robots(u.toString())).allowed;
  return {
    network,
    /** GET a page or feed as text. Throws with a plain reason. */
    async text(url: string, accept = '*/*', maxBytes = 6 * 1024 * 1024): Promise<{ body: string; contentType: string }> {
      const r = await this.get(url, accept, maxBytes);
      return { body: r.body.toString('utf8'), contentType: r.contentType ?? '' };
    },
    /** The same GET with the full result (HTTP metadata, for the document store). Throws with a plain reason. */
    async get(url: string, accept = '*/*', maxBytes = 6 * 1024 * 1024): Promise<HttpResult> {
      try {
        const r = await client.request(url, { accept, maxBytes, timeoutMs: 45_000 });
        if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status}`), { status: r.status });
        return r;
      } catch (e) {
        if (!(e instanceof HttpError)) throw e;
        if (e.kind === 'refused' && !e.cause) throw new Error('not a public http(s) address');
        if (e.kind === 'robots') throw new Error(`robots.txt of ${new URL(url).host} does not allow this address`);
        // Read as a stream and stopped at the limit: a body without a Content-Length is never held in memory whole.
        if (e.kind === 'too_large') throw new Error(`larger than ${Math.round(maxBytes / 1024 / 1024)} MB`);
        throw e.cause ?? e;
      }
    },
    /**
     * Does this address still open? HEAD first, GET when the server does not answer HEAD properly.
     * ok = true (2xx/3xx; not 202, which is a waiting page for programs and cannot be judged), false (a 4xx such as 404 or 410), or null when it cannot be judged from here: 401/403/429
     * (the site refuses automated readers), robots.txt does not allow the check, a server error (5xx), and every
     * network-level failure (the name could not be looked up, the connection failed, no answer in time; `network` says
     * which). Server errors and network failures are tried a second time first: a site that is down for an hour, or a
     * name server that does not answer, is not a dead link (QA F2).
     * `quick` (the "Check links now" button): one attempt, shorter time limits.
     */
    async check(url: string, o: { quick?: boolean } = {}): Promise<{ ok: boolean | null; status: number | null; note: string | null; network?: NetworkKind }> {
      const u = publicHttpUrl(url);
      if (!u) return { ok: null, status: null, note: 'not a public http(s) address' };
      try { if (!(await allowed(u))) return { ok: null, status: null, note: 'robots.txt does not allow an automatic check' }; }
      catch { return { ok: null, status: null, note: 'robots.txt could not be read' }; }
      type Verdict = { ok: boolean | null; status: number | null; note: string | null; again?: boolean; network?: NetworkKind };
      const judge = (status: number): Verdict => (status === 202 ? { ok: null, status, note: 'HTTP 202: the site answers a program with a waiting page (a script challenge), not the document; check by hand' }
        : status >= 200 && status < 400 ? { ok: true, status, note: null }
        : [401, 403, 429].includes(status) ? { ok: null, status, note: `HTTP ${status}: the site refuses automatic readers; check by hand` }
        : status >= 500 ? { ok: null, status, note: `HTTP ${status}: the server answered with an error; check by hand`, again: true }
        : { ok: false, status, note: `HTTP ${status}` });
      const once = async (): Promise<Verdict> => {
        try {
          let res = await fetchTracked(u.toString(), { method: 'HEAD', headers: LINK_CHECK_HEADERS, signal: AbortSignal.timeout(o.quick ? 8_000 : 25_000) });
          if (res.status >= 400) {   // many servers answer HEAD with 403, 404 or 405 although the page is there
            res = await fetchTracked(u.toString(), { method: 'GET', headers: { ...LINK_CHECK_HEADERS, Range: 'bytes=0-2047' }, signal: AbortSignal.timeout(o.quick ? 10_000 : 30_000) });
            try { await res.body?.cancel(); } catch { /* nothing to release */ }
          }
          return judge(res.status);
        } catch (e) {
          const m = (e as Error).message ?? '';
          if (/^refused: not a public/.test(m)) return { ok: null, status: null, note: 'not a public http(s) address' };
          // A failed lookup (even ENOTFOUND), a failed connection or a time-out: the network of this machine, not the link.
          const kind = networkFailure(e) ?? (/aborted/i.test(m) ? 'timeout' : null);
          if (kind) return { ok: null, status: null, note: networkNote(kind), again: true, network: kind };
          return { ok: null, status: null, note: `could not be opened: ${m.slice(0, 120)}` };
        }
      };
      let v = await once();
      if (v.again && !o.quick) v = await once();
      return { ok: v.ok, status: v.status, note: v.note, ...(v.network ? { network: v.network } : {}) };
    },
  };
}

// ---------------------------------------------------------------- keyword rules
/**
 * One pattern per keyword. Matching is on whole words; a keyword of six letters or more also matches longer forms
 * ("algorithm" finds "algorithms", "biometri" finds "biometrisk"). Short keywords written in capitals (AI, KI) are
 * matched as written, so they do not fire on ordinary words.
 */
export function keywordMatcher(keywords: string[]) {
  const rules = keywords.map((k) => k.trim()).filter(Boolean).map((k) => {
    const esc = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '[\\s\\u00a0-]+');
    const acronym = k.length <= 3 && k === k.toUpperCase();
    return { keyword: k, re: new RegExp(`(?<![\\p{L}\\p{N}])${esc}${k.length >= 6 ? '[\\p{L}]*' : ''}(?![\\p{L}\\p{N}])`, acronym ? 'u' : 'iu') };
  });
  return (text: string): string[] => { const hit: string[] = []; for (const r of rules) if (r.re.test(text) && !hit.includes(r.keyword)) hit.push(r.keyword); return hit; };
}

// ---------------------------------------------------------------- (a) intake
interface Item { title: string; url: string; summary: string; published: Date | null }
export function itemsOf(kind: string, body: string, base: string): Item[] {
  if (kind === 'html') {
    const host = new URL(base).host.replace(/^www\./, '');
    return pageLinks(body, base).filter((l) => l.text.length >= 25 && new URL(l.url).host.replace(/^www\./, '') === host).slice(0, 300).map((l) => ({ title: stripHtml(l.text).slice(0, 400), url: l.url, summary: '', published: null }));
  }
  const parsed = parseFeed(body.replace(/^﻿/, ''), base).map((i) => ({ title: i.title, url: i.url, summary: i.summary ?? '', published: i.published }));
  if (parsed.length) return parsed;
  // Some feeds put HTML inside <title> without escaping it (the EEOC's does): read the items as text instead.
  const tag = (block: string, name: string) => stripHtml((new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`, 'i').exec(block)?.[1] ?? '').replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, '')).trim();
  const out: Item[] = [];
  for (const m of body.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
    const title = tag(m[1]!, 'title'), url = canonicalUrl(tag(m[1]!, 'link'), base), d = new Date(tag(m[1]!, 'pubDate') || tag(m[1]!, 'dc:date'));
    if (title && url) out.push({ title: title.slice(0, 400), url, summary: tag(m[1]!, 'description').slice(0, 1500), published: Number.isNaN(d.getTime()) ? null : d });
  }
  return out;
}

async function intake(db: Db, client: ReturnType<typeof politeClient>, deps: IncidentDeps, o: { dryRun: boolean; runId: number | null }, note: (l: 'info' | 'warn' | 'error', m: string) => void) {
  const settings = await incidentSettings(db);
  const match = keywordMatcher(settings.keywords);
  const feeds = (await db.query<any>(`SELECT * FROM im_feeds WHERE enabled ORDER BY position, id`)).rows;
  const now = nowOf(deps);
  const cutoff = now.getTime() - INTAKE_DAYS * 864e5;
  const results: FeedResult[] = [], fresh: RunResult['candidates'] = [];
  const seenThisRun = new Set<string>();
  for (const f of feeds) {
    const r: FeedResult = { feed_id: f.id, name: f.name, status: 'ok', items: 0, matched: 0, new_candidates: 0, already_known: 0 };
    try {
      const { body } = await client.text(f.url, f.kind === 'html' ? 'text/html,*/*;q=0.5' : 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*;q=0.5');
      const items = itemsOf(f.kind, body, f.url);
      if (!items.length) throw new Error(f.kind === 'html' ? 'the page has no links that look like news items' : 'the address did not return a feed with dated items');
      r.items = items.length;
      for (const it of items) {
        if (it.published && it.published.getTime() < cutoff) continue;
        const kws = match(`${it.title} ${it.summary}`);
        if (!kws.length) continue;
        r.matched++;
        const url = canonicalUrl(it.url, f.url) ?? it.url;
        const known = seenThisRun.has(url) || (await db.query(`SELECT 1 FROM im_candidates WHERE url = $1 UNION ALL SELECT 1 FROM im_sources WHERE url = $1 LIMIT 1`, [url])).rows.length > 0;
        if (known) { r.already_known++; continue; }
        seenThisRun.add(url);
        r.new_candidates++;
        fresh.push({ title: it.title, url, publisher: f.publisher ?? f.name, matched_keywords: kws });
        if (!o.dryRun) await db.query(`INSERT INTO im_candidates (url, title, summary, publisher, feed_id, matched_keywords, published_at, fetched_at, run_id) VALUES ($1,$2,$3,$4,$5,$6::text[],$7,$8,$9) ON CONFLICT (url) DO NOTHING`,
          [url, it.title, it.summary?.slice(0, 1500) || null, f.publisher ?? f.name, f.id, kws, it.published ? it.published.toISOString() : null, now.toISOString(), o.runId]);
      }
      note('info', `feed ${f.id}: ${r.items} items read, ${r.matched} match the keywords, ${r.new_candidates} new candidates`);
    } catch (e) {
      r.status = 'failed'; r.error = (e as Error).message.slice(0, 300);
      note('error', `feed ${f.id}: ${r.error}`);
    }
    if (!o.dryRun) await db.query(`UPDATE im_feeds SET last_fetched_at = $2, last_status = $3, last_error = $4, last_items = $5, last_matches = $6 WHERE id = $1`, [f.id, now.toISOString(), r.status, r.error ?? null, r.items, r.matched]);
    results.push(r);
  }
  return { results, fresh };
}

/**
 * The intake on the shared queue (M4.6): one job per enabled feed (monthly-jobs.ts INCIDENT_FEED), worked by this run;
 * the feeds' results are read back in the feeds' order. Each job's network observations join the run's circuit breaker.
 */
async function intakeQueued(db: Db, client: ReturnType<typeof politeClient>, deps: IncidentDeps, o: { runKey: string; runId: number | null; period: string }, note: (l: 'info' | 'warn' | 'error', m: string) => void) {
  const feeds = (await db.query<any>(`SELECT * FROM im_feeds WHERE enabled ORDER BY position, id`)).rows;
  const items: { id: number; feed: any }[] = [];
  for (const [position, f] of feeds.entries()) {
    const id = (await db.query<{ id: number }>(`INSERT INTO im_run_items (run_key, run_id, period, kind, item, position) VALUES ($1,$2,$3,'feed',$4,$5)
      ON CONFLICT (run_key, kind, item) DO UPDATE SET position = EXCLUDED.position RETURNING id::int AS id`, [o.runKey, o.runId, o.period, f.id, position])).rows[0]!.id;
    const job = await INCIDENT_FEED.enqueue(db, { item_id: id, run_key: o.runKey }, { idempotencyKey: `incident-feed:${o.period}:${f.id}:${o.runKey}`, sourceRegistryId: f.registry_id ?? null, requestedBy: 'incident map monthly check' });
    if (job.id) await db.query(`UPDATE im_run_items SET job_id = coalesce(job_id, $2) WHERE id = $1`, [id, job.id]);
    items.push({ id, feed: f });
  }
  await runOwnJobs(db, deps satisfies IncidentJobDeps, [INCIDENT_FEED_TYPE], { run_key: o.runKey });
  const results: FeedResult[] = [], fresh: RunResult['candidates'] = [];
  for (const { id, feed } of items) {
    const it = (await db.query<any>(`SELECT status, result, network, error FROM im_run_items WHERE id = $1`, [id])).rows[0];
    client.network.absorb(it.network);
    const r: FeedResult = it.result?.feed ?? { feed_id: feed.id, name: feed.name, status: 'failed', error: it.error ?? 'the feed was not read (its job is still waiting)', items: 0, matched: 0, new_candidates: 0, already_known: 0 };
    results.push(r);
    fresh.push(...(it.result?.candidates ?? []));
    if (r.status === 'ok') note('info', `feed ${r.feed_id}: ${r.items} items read, ${r.matched} match the keywords, ${r.new_candidates} new candidates`);
    else note('error', `feed ${r.feed_id}: ${r.error}`);
  }
  return { results, fresh };
}

// ---------------------------------------------------------------- (b) link health
/**
 * Which sources the monthly check opens: every source of a PUBLISHED case, and, for cases that are not public yet
 * (candidate, in review), the sources nobody has ever seen open (no status from the collector, never checked). Without
 * the second part a case made by hand, or one whose sources an editor replaced, could never pass "a source that opens".
 */
const LINK_SCOPE = `(${PUBLISHED} OR (c.state IN ('candidate','in_review') AND s.last_checked IS NULL AND s.http_status IS NULL))`;
const writeCheck = (db: Db, sourceId: number, at: Date, res: { ok: boolean | null; status: number | null; note: string | null }) =>
  db.query(`UPDATE im_sources SET last_checked = $2, http_status = coalesce($3, http_status), ok = $4, check_note = $5 WHERE id = $1`, [sourceId, at.toISOString(), res.status, res.ok, res.note]);
const DEAD_FIRST = `coalesce((SELECT s.ok = false FROM im_sources s WHERE s.case_id = c.id ORDER BY s.position LIMIT 1), false)`;

async function linkHealth(db: Db, client: ReturnType<typeof politeClient>, deps: IncidentDeps, o: { dryRun: boolean; queue?: { runKey: string; runId: number | null; period: string } }, note: (l: 'info' | 'warn' | 'error', m: string) => void) {
  const rows = (await db.query<any>(`SELECT s.id::int AS id, s.case_id, s.position, s.url, s.ok, c.state FROM im_sources s JOIN im_cases c ON c.id = s.case_id WHERE ${LINK_SCOPE} ORDER BY s.url, s.case_id`)).rows;
  const byUrl = new Map<string, any[]>();
  for (const r of rows) byUrl.set(r.url, [...(byUrl.get(r.url) ?? []), r]);
  // Interleave hosts, so the pause per host does not add up address after address.
  const urls = [...byUrl.keys()].sort((a, b) => crypto.createHash('md5').update(a).digest('hex').localeCompare(crypto.createHash('md5').update(b).digest('hex')));
  let ok = 0, broken = 0, unknown = 0, unreachable = 0;
  const brokenList: RunResult['broken'] = [];
  // First every address is opened; only then is anything written. A run that could not reach a large share of the
  // hosts is a network outage (DNS down, no route): it writes nothing at all and keeps the previous statuses (QA F2).
  const results: { url: string; res: Awaited<ReturnType<typeof client.check>> }[] = [];
  const verdicts = o.queue ? await linksQueued(db, client, deps, urls, o.queue) : null;
  for (const url of urls) {
    const res = verdicts ? verdicts.get(url) ?? { ok: null, status: null, note: 'not checked in this run (its job did not finish)' } : await client.check(url);
    results.push({ url, res });
    if (res.ok === true) ok++; else if (res.ok === false) broken++; else unknown++;
    if (res.network) unreachable++;
  }
  if (client.network.tripped()) {
    const message = client.network.message();
    note('error', `links: ${message}`);
    return { checked: urls.length, ok, broken, unknown, dead: 0, brokenList: [], networkError: message };
  }
  for (const { url, res } of results) {
    for (const s of byUrl.get(url)!) {
      if (res.ok === false) brokenList.push({ case_id: s.case_id, url, note: res.note ?? 'does not open', primary: s.position === 0 });
      // A host this machine could not reach says nothing about the link: its previous status stays as it was.
      if (!o.dryRun && !res.network) await writeCheck(db, s.id, nowOf(deps), res);
    }
    if (res.ok === false) note('warn', `link: ${url} → ${res.note}`);
  }
  if (unreachable) note('warn', `links: ${unreachable} addresses could not be reached at the network level (DNS, connection or time-out); their previous status is kept`);
  let dead = brokenList.filter((b) => b.primary).length;
  if (!o.dryRun) {
    const before = new Set((await db.query<{ id: string }>(`SELECT id FROM im_cases WHERE dead_primary_source`)).rows.map((r) => r.id));
    const after = (await db.query<{ id: string }>(`UPDATE im_cases c SET dead_primary_source = ${DEAD_FIRST} WHERE c.state IN ('published','candidate','in_review') OR c.dead_primary_source
      RETURNING c.id, c.dead_primary_source`)).rows as any[];
    for (const c of after) if (c.dead_primary_source && !before.has(c.id)) await addHistory(db, c.id, 'monthly check', 'flag', [], 'The first source of this case no longer opens. Replace the link or put a working source first.');
    dead = after.filter((c) => c.dead_primary_source).length;
  }
  const notPublic = new Set(rows.filter((r) => r.state !== 'published').map((r) => r.url)).size;
  note('info', `links: ${urls.length} addresses checked (published cases${notPublic ? `, and ${notPublic} never-checked addresses of cases in review` : ''}); ${ok} open, ${broken} do not open, ${unknown} could not be judged`);
  return { checked: urls.length, ok, broken, unknown, dead, brokenList, networkError: null as string | null };
}

/**
 * The link check on the shared queue (M4.6): one job per host (monthly-jobs.ts INCIDENT_LINKS), worked by this run.
 * The jobs only open the addresses; the verdicts come back here, so the run still writes nothing before it has seen
 * every host (and nothing at all when the network circuit breaker trips).
 */
async function linksQueued(db: Db, client: ReturnType<typeof politeClient>, deps: IncidentDeps, urls: string[], o: { runKey: string; runId: number | null; period: string }) {
  const byHost = new Map<string, string[]>();
  for (const u of urls) { let h = ''; try { h = new URL(u).host.toLowerCase(); } catch { /* checked as "not a public address" */ } byHost.set(h, [...(byHost.get(h) ?? []), u]); }
  const items: number[] = [];
  for (const [position, [host, list]] of [...byHost.entries()].entries()) {
    const id = (await db.query<{ id: number }>(`INSERT INTO im_run_items (run_key, run_id, period, kind, item, position, input) VALUES ($1,$2,$3,'links',$4,$5,$6::jsonb)
      ON CONFLICT (run_key, kind, item) DO UPDATE SET position = EXCLUDED.position RETURNING id::int AS id`, [o.runKey, o.runId, o.period, host || '(no host)', position, JSON.stringify({ urls: list })])).rows[0]!.id;
    const job = await INCIDENT_LINKS.enqueue(db, { item_id: id, run_key: o.runKey }, { idempotencyKey: `incident-links:${o.period}:${host || '-'}:${o.runKey}`, concurrencyKey: host ? `host:${host}` : null, requestedBy: 'incident map monthly check' });
    if (job.id) await db.query(`UPDATE im_run_items SET job_id = coalesce(job_id, $2) WHERE id = $1`, [id, job.id]);
    items.push(id);
  }
  await runOwnJobs(db, deps satisfies IncidentJobDeps, [INCIDENT_LINKS_TYPE], { run_key: o.runKey });
  const verdicts = new Map<string, Awaited<ReturnType<typeof client.check>>>();
  for (const id of items) {
    const it = (await db.query<any>(`SELECT result, network FROM im_run_items WHERE id = $1`, [id])).rows[0];
    client.network.absorb(it.network);
    for (const [u, v] of Object.entries(it.result ?? {})) verdicts.set(u, v as Awaited<ReturnType<typeof client.check>>);
  }
  return verdicts;
}

/**
 * "Check links now" on one case (admin panel): opens every source of the case once, politely and with the same
 * safety rules as the monthly check (public addresses only, robots.txt, one attempt each, a time budget), and records
 * the result. It changes nothing else about the case. Sources not reached within the budget stay as they were.
 */
export async function checkCaseLinks(db: Db, caseId: string, deps: IncidentDeps & { budgetMs?: number } = {}, by = 'link check') {
  const sources = (await db.query<any>(`SELECT id::int AS id, position, url FROM im_sources WHERE case_id = $1 ORDER BY position, id`, [caseId])).rows;
  const client = politeClient({ fetcher: deps.fetcher, gapMs: deps.gapMs });
  const deadline = Date.now() + (deps.budgetMs ?? 45_000);
  const results: { url: string; ok: boolean | null; status: number | null; note: string | null; checked: boolean }[] = [];
  for (const s of sources) {
    if (Date.now() > deadline) { results.push({ url: s.url, ok: null, status: null, note: 'not reached in the time available; press the button again', checked: false }); continue; }
    const res = await client.check(s.url, { quick: true });
    if (!res.network) await writeCheck(db, s.id, nowOf(deps), res);   // a host not reached at all keeps its previous status
    results.push({ url: s.url, ...res, checked: true });
  }
  await db.query(`UPDATE im_cases c SET dead_primary_source = ${DEAD_FIRST} WHERE c.id = $1`, [caseId]);
  await refreshReviewSchedule(db, { caseId, history: false });   // its "last checked" date (M2.1)
  const n = (v: boolean | null) => results.filter((r) => r.checked && r.ok === v).length;
  await addHistory(db, caseId, by, 'link_check', [], `Links checked by hand: ${n(true)} open, ${n(false)} do not open, ${n(null)} could not be judged${results.some((r) => !r.checked) ? `, ${results.filter((r) => !r.checked).length} not reached` : ''}.`);
  return { checked: results.filter((r) => r.checked).length, ok: n(true), broken: n(false), unknown: n(null), results };
}

// ---------------------------------------------------------------- (c) status review flags
/** Alleged or pending cases whose status_as_of is older than N months are due for a new look. Flags are internal. */
export async function flagStatusReviews(db: Db, now: Date, months: number, dryRun = false): Promise<number> {
  const cutoff = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - months, now.getUTCDate())).toISOString().slice(0, 10);
  // status_as_of is ISO text of varying precision; a bare year or month counts from its first day.
  const due = `c.status_group = 'alleged_or_pending' AND c.state IN ('published','in_review','candidate') AND c.status_as_of IS NOT NULL AND rpad(c.status_as_of, 10, '-01') < $1`;
  if (dryRun) return (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM im_cases c WHERE ${due}`, [cutoff])).rows[0]!.n;
  await db.query(`UPDATE im_cases c SET status_review_due = false WHERE c.status_review_due AND NOT (${due})`, [cutoff]);
  const fresh = (await db.query<{ id: string }>(`UPDATE im_cases c SET status_review_due = true WHERE NOT c.status_review_due AND ${due} RETURNING c.id`, [cutoff])).rows;
  for (const c of fresh) await addHistory(db, c.id, 'monthly check', 'flag', [], `Status review due: the legal status is older than ${months} months. Check whether the matter has moved (appeal decided, case closed).`);
  return (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM im_cases WHERE status_review_due`)).rows[0]!.n;
}

// ---------------------------------------------------------------- (d) snapshot of the published dataset
export async function storeIncidentFile(db: Db, f: { period: string; filename: string; data: Buffer; kind: 'workbook' | 'json' | 'run_log'; runId?: number | null; cases?: number | null }, root = storageRoot()) {
  const safe = (s: string) => s.replace(/[^A-Za-z0-9._-]+/g, '_').slice(0, 160);
  const rel = path.posix.join('incident-map', safe(f.period), safe(f.filename));
  const abs = path.resolve(root, rel);
  if (!abs.startsWith(path.resolve(root) + path.sep)) throw new Error('invalid storage path');
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(`${abs}.tmp`, f.data);
  fs.renameSync(`${abs}.tmp`, abs);
  const sha = crypto.createHash('sha256').update(f.data).digest('hex');
  return (await db.query<any>(`INSERT INTO im_files (run_id, period, kind, filename, storage_path, bytes, sha256, cases) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
    ON CONFLICT (storage_path) DO UPDATE SET run_id = EXCLUDED.run_id, kind = EXCLUDED.kind, filename = EXCLUDED.filename, bytes = EXCLUDED.bytes, sha256 = EXCLUDED.sha256, cases = EXCLUDED.cases, created_at = now()
    RETURNING id::int AS id, storage_path, bytes::int AS bytes, sha256`, [f.runId ?? null, f.period, f.kind, safe(f.filename), rel, f.data.length, sha, f.cases ?? null])).rows[0];
}
/** The published cases as one JSON document (public fields only), for the archive. */
export async function publishedJson(db: Db, now: Date) {
  const cases = await exportRows(db);
  const sources = (await db.query<any>(`SELECT s.case_id, s.position, s.url, s.title, s.publisher, s.type, s.date, s.language, s.supports, s.quote FROM im_sources s JOIN im_cases c ON c.id = s.case_id WHERE ${PUBLISHED} ORDER BY s.case_id, s.position`)).rows;
  const timeline = (await db.query<any>(`SELECT t.case_id, t.position, t.date, t.event, t.source_index FROM im_timeline t JOIN im_cases c ON c.id = t.case_id WHERE ${PUBLISHED} ORDER BY t.case_id, t.position`)).rows;
  return { exported_at: now.toISOString(), cases: cases.map((c) => ({ ...c, sources: sources.filter((s) => s.case_id === c.id).map(({ case_id: _c, ...s }) => s), timeline: timeline.filter((t) => t.case_id === c.id).map(({ case_id: _c, ...t }) => t) })) };
}

// ---------------------------------------------------------------- AI hook (not built; nothing is called)
/**
 * >>> AI HOOK — deliberately empty. <<<
 * If AI drafting is ever added (for example a first-draft summary of a candidate for the reviewer), it belongs here,
 * and only through the shared client (`deps.ai`, created by createAi in ai/llm.ts), whose gate() applies the owner's
 * master switch and daily ceiling (ai/control.ts). Never call a provider directly. Today this function calls nothing:
 * it only reports whether AI is paused, so the run log says why no AI step ran.
 */
export async function aiHook(db: Db, deps: IncidentDeps): Promise<string> {
  const control = await readAiControl(db, deps.aiStartPaused ?? true).catch(() => ({ paused: true }));
  return control.paused ? 'not used (AI is paused in the master control; this run needs none)' : 'not used (no AI step is built for the Incident Map)';
}

// ---------------------------------------------------------------- the run
export async function runMonthly(db: Db, deps: IncidentDeps = {}, o: { dryRun?: boolean; by?: string; runId?: number | null; steps?: Step[] } = {}): Promise<RunResult> {
  const started = nowOf(deps), dryRun = !!o.dryRun, steps = o.steps?.length ? o.steps : STEPS;
  const log: RunResult['log'] = [];
  const note = (level: 'info' | 'warn' | 'error', message: string) => { log.push({ at: new Date().toISOString(), level, message: message.slice(0, 600) }); };
  await ensureFeeds(db);
  const settings = await incidentSettings(db);
  const client = politeClient({ fetcher: deps.fetcher, gapMs: deps.gapMs });
  const t: RunResult['totals'] = { feeds: 0, feeds_ok: 0, feeds_failed: 0, items_read: 0, items_matched: 0, candidates_new: 0, candidates_waiting: 0, links_checked: 0, links_ok: 0, links_broken: 0, links_unknown: 0,
    cases_dead_primary_source: 0, status_review_due: 0, published_cases: 0, files: 0, ai: '' };
  let feeds: FeedResult[] = [], candidates: RunResult['candidates'] = [], broken: RunResult['broken'] = [];
  let failedSteps = 0, networkError: string | null = null;
  const step = async (name: Step, fn: () => Promise<void>) => {
    if (!steps.includes(name)) return;
    // After a network outage was detected nothing else is written: no flags, no history notes, no snapshot (QA F2).
    if (networkError) { note('warn', `${name}: not run, because the run could not reach the network`); return; }
    try { await fn(); } catch (e) { failedSteps++; note('error', `${name}: ${(e as Error).message}`); }
  };
  // Since M4.6 the reading is done by queue jobs of this run (monthly-jobs.ts); a dry run writes nothing and reads in place.
  const queue = dryRun ? null : { runKey: await runKeyOf(db, o.runId), runId: o.runId ?? null, period: periodOf(started) };
  await step('intake', async () => {
    const r = queue ? await intakeQueued(db, client, deps, queue, note) : await intake(db, client, deps, { dryRun, runId: o.runId ?? null }, note);
    feeds = r.results; candidates = r.fresh;
    t.feeds = feeds.length; t.feeds_ok = feeds.filter((f) => f.status === 'ok').length; t.feeds_failed = t.feeds - t.feeds_ok;
    t.items_read = feeds.reduce((n, f) => n + f.items, 0); t.items_matched = feeds.reduce((n, f) => n + f.matched, 0); t.candidates_new = candidates.length;
  });
  await step('links', async () => {
    const r = await linkHealth(db, client, deps, { dryRun, queue: queue ?? undefined }, note);
    t.links_checked = r.checked; t.links_ok = r.ok; t.links_broken = r.broken; t.links_unknown = r.unknown; t.cases_dead_primary_source = r.dead; broken = r.brokenList;
    if (r.networkError) networkError = r.networkError;
  });
  await step('status', async () => {
    t.status_review_due = await flagStatusReviews(db, started, settings.statusReviewMonths, dryRun);
    note('info', `status: ${t.status_review_due} alleged or pending cases have a legal status older than ${settings.statusReviewMonths} months`);
    // M2.1: the periodic review dates of every case (and the last link check), and the published cases now overdue.
    if (!dryRun) {
      const rv = await refreshReviewSchedule(db, { now: started });
      t.review_overdue = rv.overdue;
      note('info', `review: ${rv.overdue} published cases are past their next review date${rv.newly_overdue ? ` (${rv.newly_overdue} new)` : ''}`);
    }
  });
  t.ai = await aiHook(db, deps);
  t.published_cases = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM im_cases c WHERE ${PUBLISHED}`)).rows[0]!.n;
  t.candidates_waiting = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM im_candidates WHERE state = 'new'`)).rows[0]!.n;
  const period = periodOf(started);
  if (!dryRun && !networkError) await step('snapshot', async () => {
    const wb = await buildWorkbook(db, started);
    await storeIncidentFile(db, { period, filename: workbookName(started), data: wb.data, kind: 'workbook', runId: o.runId, cases: wb.cases }, deps.storageDir);
    const json = await publishedJson(db, started);
    await storeIncidentFile(db, { period, filename: `aipolicy-ai-incident-map-${started.toISOString().slice(0, 10)}.json`, data: Buffer.from(JSON.stringify(json, null, 1)), kind: 'json', runId: o.runId, cases: json.cases.length }, deps.storageDir);
    t.files = 2;
    note('info', `snapshot: ${wb.cases} published cases stored as Excel and JSON under incident-map/${period}/`);
  });
  const status: RunResult['status'] = networkError ? 'failed' : failedSteps >= steps.length || (steps.includes('intake') && t.feeds > 0 && t.feeds_ok === 0 && steps.length === 1) ? 'failed' : failedSteps || t.feeds_failed ? 'partial' : 'completed';
  const result: RunResult = { run_id: o.runId ?? null, dry_run: dryRun, status, started_at: started.toISOString(), finished_at: new Date().toISOString(), totals: t, feeds, candidates: candidates.slice(0, 200), broken, log, network_error: networkError };
  if (!dryRun) {
    try { await storeIncidentFile(db, { period, filename: `run-log-${started.toISOString().slice(0, 10)}${o.runId ? `-run-${o.runId}` : ''}.json`, data: Buffer.from(JSON.stringify(result, null, 1)), kind: 'run_log', runId: o.runId }, deps.storageDir); t.files++; }
    catch (e) { note('error', `run log: ${(e as Error).message}`); }
  }
  return result;
}

// ---------------------------------------------------------------- runs (queue) and the worker job
export interface RunRow { id: number; period: string; trigger: string; status: string; requested_by: string; requested_at: string; started_at: string | null; finished_at: string | null; stats: any; feeds: any[]; log: any[]; error: string | null }
export const RUN_COLS = `id::int AS id, period, trigger, status, requested_by, requested_at, started_at, finished_at, stats, feeds, log, error`;
export const shapeRun = (r: RunRow, full = false) => ({ id: r.id, period: r.period, trigger: r.trigger, status: r.status, requested_by: r.requested_by, requested_at: iso(r.requested_at), started_at: iso(r.started_at),
  finished_at: iso(r.finished_at), stats: r.stats ?? {}, error: r.error, feeds: r.feeds ?? [], log: (r.log ?? []).slice(full ? -300 : -40) });

/**
 * Queue a run for the worker. If one is already waiting or running, that one is returned and nothing is added: the
 * database itself allows one open run only (im_runs_open_idx, migration 037), so two people pressing "Run now" at the
 * same moment get the same run. A scheduled run that finds another run open is queued at a later tick of its window.
 */
export async function queueRun(db: Db, o: { by: string; trigger: 'scheduled' | 'manual' | 'command_line'; now?: Date; period?: string }): Promise<{ run: RunRow; created: boolean }> {
  const openRun = async () => (await db.query<RunRow>(`SELECT ${RUN_COLS} FROM im_runs WHERE status IN ('queued','running') ORDER BY id LIMIT 1`)).rows[0];
  const period = o.period ?? periodOf(o.now ?? new Date());
  for (let attempt = 0; attempt < 3; attempt++) {
    const open = await openRun();
    if (open && o.trigger !== 'scheduled') return { run: open, created: false };
    const scheduled = o.trigger === 'scheduled' ? (await db.query<RunRow>(`SELECT ${RUN_COLS} FROM im_runs WHERE period = $1 AND trigger = 'scheduled'`, [period])).rows[0] : undefined;
    if (scheduled) return { run: scheduled, created: false };
    if (open) return { run: open, created: false };
    const r = (await db.query<RunRow>(`INSERT INTO im_runs (period, trigger, requested_by) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING ${RUN_COLS}`, [period, o.trigger, o.by])).rows[0];
    if (r) return { run: r, created: true };
    // Someone else queued a run between our look and our insert: look again (theirs is open now).
  }
  const run = await openRun() ?? (await db.query<RunRow>(`SELECT ${RUN_COLS} FROM im_runs ORDER BY id DESC LIMIT 1`)).rows[0]!;
  return { run, created: false };
}
export async function executeNextRun(db: Db, deps: IncidentDeps = {}, o: { steps?: Step[]; onResult?: (r: RunResult) => void } = {}): Promise<RunRow | null> {
  const run = (await db.query<RunRow>(`UPDATE im_runs SET status = 'running', started_at = now(), stats = jsonb_set(stats, '{attempts}', to_jsonb(coalesce((stats->>'attempts')::int, 0) + 1))
    WHERE id = (SELECT id FROM im_runs WHERE status = 'queued' ORDER BY id LIMIT 1) RETURNING ${RUN_COLS}`)).rows[0];
  if (!run) return null;
  try {
    const r = await runMonthly(db, deps, { by: run.requested_by, runId: run.id, steps: o.steps });
    await db.query(`UPDATE im_runs SET status = $2, finished_at = now(), stats = stats || $3::jsonb, feeds = $4::jsonb, log = $5::jsonb, error = $6 WHERE id = $1`,
      [run.id, r.status, JSON.stringify(r.totals), JSON.stringify(r.feeds), JSON.stringify(r.log.slice(-300)), r.network_error ?? null]);
    o.onResult?.(r);
  } catch (e) {
    await db.query(`UPDATE im_runs SET status = 'failed', finished_at = now(), error = $2 WHERE id = $1`, [run.id, (e as Error).message.slice(0, 500)]);
  }
  return (await db.query<RunRow>(`SELECT ${RUN_COLS} FROM im_runs WHERE id = $1`, [run.id])).rows[0]!;
}
/**
 * Is the monthly check due at `now`? The Hub's own trigger moment and catch-up window (settings "intel.monthly").
 * Returns the period of the trigger (its month), so a window that crosses a month end still belongs to one run.
 */
export function incidentsDue(now: Date, s: MonthlySettings): string | null {
  const t = openTrigger(now, s);
  return t ? periodOf(t) : null;
}
const dayOf = (d: Date) => d.toISOString().slice(0, 10);
/**
 * A feed or link job retried from the dead letter (automation centre) after its run has finished has no run to report
 * to: a new check is queued instead (like "Run now"), and the retried job is closed with a note.
 */
export async function adoptRetried(db: Db): Promise<number | null> {
  const jobs = (await db.query<{ id: number }>(`SELECT j.id::int AS id FROM intel_jobs j JOIN im_run_items i ON i.id = (j.payload->>'item_id')::bigint LEFT JOIN im_runs r ON r.id = i.run_id
    WHERE j.type = ANY($1::text[]) AND j.status = 'queued' AND (r.id IS NULL OR r.status NOT IN ('queued','running'))`, [[INCIDENT_FEED_TYPE, INCIDENT_LINKS_TYPE]])).rows;
  if (!jobs.length) return null;
  const q = await queueRun(db, { by: 'dead-letter retry (automation centre)', trigger: 'manual' });
  await db.query(`UPDATE intel_jobs SET status = 'cancelled', finished_at = now(), locked_until = NULL, claim_token = NULL WHERE id = ANY($1::bigint[]) AND status = 'queued'`, [jobs.map((j) => j.id)]);
  for (const j of jobs) await jobLog(db, j.id, 'info', `Retried after its run had finished: carried out by check run ${q.run.id}`);
  return q.run.id;
}
/** The worker job (every minute, under its own lock): queue this month's check once, then carry out whatever is waiting. */
export async function incidentsJob(db: Db, deps: IncidentDeps = {}, o: { force?: boolean; /** false: queue no scheduled check (collectors only through the monthly update); requested checks are still carried out */ schedule?: boolean } = {}) {
  const now = nowOf(deps);
  // A run left "running" by a worker that stopped. Only a run that started longer ago than the job lock lasts is taken
  // up again (three times at most): a younger one may still be worked on by whoever held the lock before us.
  await db.query(`UPDATE im_runs SET status = CASE WHEN coalesce((stats->>'attempts')::int, 0) >= 3 THEN 'failed' ELSE 'queued' END,
    finished_at = CASE WHEN coalesce((stats->>'attempts')::int, 0) >= 3 THEN now() ELSE finished_at END,
    error = CASE WHEN coalesce((stats->>'attempts')::int, 0) >= 3 THEN 'interrupted three times' ELSE error END
    WHERE status = 'running' AND (started_at IS NULL OR started_at < now() - make_interval(mins => $1))`, [INCIDENTS_LOCK_MINUTES]);
  await adoptRetried(db);
  // M2.1: keep every case's next review date and "overdue" flag current (only changed rows are written).
  await refreshReviewSchedule(db, { now }).catch((e) => log('error', 'incident review schedule not refreshed', { component: 'incidents-monthly', error: (e as Error).name, detail: redact((e as Error).message, 200) }));
  let queued: number | null = null, retried: number | null = null;
  const period = o.force ? periodOf(now) : o.schedule === false ? null : incidentsDue(now, await monthlySettings(db));
  if (period) {
    const q = await queueRun(db, o.force ? { by: 'manual (command line)', trigger: 'command_line', now } : { by: 'scheduler', trigger: 'scheduled', now, period });
    if (q.created) queued = q.run.id;
    // The scheduled run of this period FAILED: try it again once a day while the catch-up window is open.
    else if (!o.force && q.run.trigger === 'scheduled' && q.run.period === period && q.run.status === 'failed'
      && String(q.run.stats?.retry_day ?? (q.run.finished_at ? dayOf(new Date(q.run.finished_at)) : '')) < dayOf(now)) {
      const again = (await db.query<{ id: number }>(`UPDATE im_runs SET status = 'queued', error = NULL, finished_at = NULL, stats = jsonb_build_object('retry_day', $2::text, 'retries', coalesce((stats->>'retries')::int, 0) + 1)
        WHERE id = $1 AND status = 'failed' AND NOT EXISTS (SELECT 1 FROM im_runs WHERE status IN ('queued','running')) RETURNING id::int AS id`, [q.run.id, dayOf(now)])).rows[0];
      if (again) retried = again.id;
    }
  }
  const run = await executeNextRun(db, deps);
  return { queued, ...(retried ? { retried } : {}), ran: run ? { id: run.id, trigger: run.trigger, status: run.status, ...(run.stats ?? {}) } : null };
}

// ---------------------------------------------------------------- command line
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const i = args.indexOf('--only');
  const steps = i >= 0 && args[i + 1] ? (args[i + 1]!.split(',').map((s) => s.trim()).filter((s) => (STEPS as string[]).includes(s)) as Step[]) : undefined;
  const { loadConfig } = await import('../config.js');
  const { openDb } = await import('../open-db.js');
  const { migrate } = await import('../migrate.js');
  const cfg = loadConfig();
  const db = await openDb(cfg.databaseUrl);
  await migrate(db);
  try {
    // A dry run writes nothing and needs no lock. A real run goes through the SAME lock and queue as the worker job, so
    // it can never work at the same time as the scheduled run, and it is recorded as one run (im_runs).
    const got: { r: RunResult | null } = { r: null };
    if (dryRun) got.r = await runMonthly(db, { aiStartPaused: !!cfg.ai.startPaused }, { dryRun, by: 'npm run incidents:monthly', steps });
    else {
      const held = await withJobLock(db, INCIDENTS_JOB, INCIDENTS_LOCK_MINUTES, async () => {
        const q = await queueRun(db, { by: 'npm run incidents:monthly', trigger: 'command_line' });
        if (!q.created) console.log(`  A run was already waiting (run ${q.run.id}, asked for by ${q.run.requested_by}): carrying that one out.`);
        await executeNextRun(db, { aiStartPaused: !!cfg.ai.startPaused }, { steps, onResult: (x) => { got.r = x; } });
      }, { heartbeat: true });
      if (held.busy) throw new Error('The monthly check is running already (the worker holds its lock). Nothing was started; try again when it has finished.');
    }
    const r = got.r;
    if (!r) throw new Error('The run did not finish: see the run in the admin panel (Bias Reports → Incident Map).');
    const t = r.totals;
    console.log(`AI Incident Map monthly check${dryRun ? ' (dry run: nothing was written)' : ''}: ${r.status}`);
    if (r.network_error) console.log(`  Stopped: ${r.network_error}.`);
    console.log(`  Intake: ${t.feeds_ok} of ${t.feeds} feeds read, ${t.items_read} items, ${t.items_matched} match the keywords, ${t.candidates_new} new candidates${dryRun ? ' would be added' : ''} (${t.candidates_waiting} waiting for a person).`);
    for (const f of r.feeds) console.log(f.status === 'ok' ? `    ${f.feed_id}: ${f.items} items, ${f.matched} matched, ${f.new_candidates} new` : `    ${f.feed_id}: FAILED: ${f.error}`);
    console.log(`  Links: ${t.links_checked} source addresses checked (published cases, and never-checked addresses of cases in review); ${t.links_ok} open, ${t.links_broken} do not open, ${t.links_unknown} could not be judged; ${t.cases_dead_primary_source} cases with a dead first source.`);
    console.log(`  Status: ${t.status_review_due} alleged or pending cases are due for a status review.`);
    console.log(`  Snapshot: ${dryRun ? 'not written (dry run)' : `${t.published_cases} published cases, ${t.files} files stored`}. AI: ${t.ai}.`);
    if (args.includes('--list')) for (const c of r.candidates) console.log(`    + [${c.matched_keywords.join(', ')}] ${c.title.slice(0, 110)}  ${c.url}`);
  } catch (e) { console.error((e as Error).message); process.exitCode = 1; }
  await db.close();
}
