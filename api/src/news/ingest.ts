// Collector for AI Policy News and the Intelligence Hub. Reads every switched-on source in the register:
//   rss               an RSS/Atom feed (if `discover` is set and no feed is known yet, it is found on the newsroom page)
//   page              a news listing page, read for headline links when a site has no feed
//   gdelt             a worldwide press search (also the per-country policy discovery searches)
//   federal_register  US Federal Register search
// Items are kept only when they are about AI, tagged by jurisdiction and topic, and stored as headline + link +
// date + short excerpt. Article text is fetched later, only for items that become story candidates (pipeline.ts).
// Politeness: robots.txt, conditional requests, one request per host at a time, timeouts and size caps (web.ts).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { XMLParser } from 'fast-xml-parser';
import type { Db } from '../db.js';
import { classify, isAiRelated } from './classify.js';
import { politeGet, robotsAllowed, findFeeds, parseListing } from './web.js';
import { countrySearchSources } from './sources.js';

export interface SourceConfig {
  id: string; name: string; homepage: string; feed?: string; newsroom?: string; discover?: boolean;
  kind?: 'rss' | 'page' | 'gdelt' | 'federal_register'; query?: string; toNewsroom?: boolean; jurisdiction?: string | null;
  aiOnly?: boolean; active?: boolean; category?: string; region?: string; country?: string | null; tier?: number; purpose?: 'news' | 'policy' | 'both'; language?: string;
}
export interface FeedItem { title: string; url: string; summary: string; published: Date }
export type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

const TRACKING = /^(utm_|fbclid$|gclid$|mc_cid$|mc_eid$|ref$)/i;

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@', textNodeName: '#text', trimValues: true, processEntities: true, htmlEntities: true });

const text = (v: unknown): string => {
  if (v == null) return '';
  if (typeof v === 'string' || typeof v === 'number') return String(v);
  if (Array.isArray(v)) return text(v[0]);
  if (typeof v === 'object') return text((v as Record<string, unknown>)['#text'] ?? (v as Record<string, unknown>)['@href'] ?? '');
  return '';
};
export const stripHtml = (s: string) => s.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
const excerpt = (s: string, n = 280) => (s.length <= n ? s : s.slice(0, s.lastIndexOf(' ', n - 1) > 200 ? s.lastIndexOf(' ', n - 1) : n - 1) + '…');

export function canonicalUrl(raw: string, base: string): string | null {
  try {
    const u = new URL(raw.trim(), base);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    u.hash = '';
    for (const k of [...u.searchParams.keys()]) if (TRACKING.test(k)) u.searchParams.delete(k);
    return u.toString();
  } catch { return null; }
}
export const itemId = (url: string) => crypto.createHash('sha256').update(url).digest('hex').slice(0, 32);

/** Parse RSS 2.0, RSS 1.0 (RDF) or Atom into a flat list. */
export function parseFeed(xml: string, base: string): FeedItem[] {
  const doc = parser.parse(xml) as Record<string, any>;
  const arr = (v: unknown) => (v == null ? [] : Array.isArray(v) ? v : [v]);
  let raw: any[] = [];
  if (doc.rss?.channel) raw = arr(doc.rss.channel.item);
  else if (doc['rdf:RDF']) raw = arr(doc['rdf:RDF'].item);
  else if (doc.feed) raw = arr(doc.feed.entry);
  const out: FeedItem[] = [];
  for (const it of raw) {
    const links = arr(it.link);
    const atomLink = links.find((l: any) => typeof l === 'object' && (!l['@rel'] || l['@rel'] === 'alternate'));
    const href = atomLink ? text(atomLink['@href']) : text(links[0]) || text(it.guid);
    const url = canonicalUrl(href, base);
    const title = stripHtml(text(it.title));
    const dateRaw = text(it.pubDate ?? it.published ?? it.updated ?? it['dc:date']);
    const published = dateRaw ? new Date(dateRaw) : null;
    if (!url || !title || !published || Number.isNaN(published.getTime())) continue;
    const summary = excerpt(stripHtml(text(it.description ?? it.summary ?? it.content ?? it['content:encoded'])));
    out.push({ title: title.slice(0, 400), url, summary, published });
  }
  return out;
}

// Seeds sources from news-sources.json. A source edited in the admin panel is left alone.
export async function syncSources(db: Db, sources: SourceConfig[]) {
  for (const s of sources) {
    const kind = s.kind ?? 'rss';
    const ready = kind === 'rss' ? !!(s.feed || s.discover) : kind === 'page' ? !!(s.newsroom || s.homepage) : !!s.query;
    await db.query(
      `INSERT INTO news_sources (id, name, homepage, kind, feed_url, query, to_newsroom, jurisdiction, ai_only, active, category, region, country, tier, purpose, discover, newsroom_url, language)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
       ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, homepage = EXCLUDED.homepage, query = EXCLUDED.query, to_newsroom = EXCLUDED.to_newsroom,
         jurisdiction = EXCLUDED.jurisdiction, ai_only = EXCLUDED.ai_only, active = EXCLUDED.active, category = EXCLUDED.category, region = EXCLUDED.region,
         country = EXCLUDED.country, tier = EXCLUDED.tier, purpose = EXCLUDED.purpose, discover = EXCLUDED.discover, newsroom_url = EXCLUDED.newsroom_url, language = EXCLUDED.language,
         -- a discovered feed or a switch to page reading is kept; a feed written in the file wins
         kind = CASE WHEN EXCLUDED.feed_url IS NOT NULL OR news_sources.feed_found_at IS NULL AND news_sources.kind <> 'page' THEN EXCLUDED.kind ELSE news_sources.kind END,
         feed_url = COALESCE(EXCLUDED.feed_url, news_sources.feed_url)
       WHERE NOT news_sources.managed_in_admin`,
      [s.id, s.name, s.homepage, kind, kind === 'rss' ? s.feed || null : null, kind === 'gdelt' || kind === 'federal_register' ? s.query || null : null,
        kind === 'gdelt' ? false : s.toNewsroom ?? true, s.jurisdiction ?? s.country ?? null, !!s.aiOnly, !!s.active && ready, s.category ?? null, s.region ?? null,
        s.country ?? null, s.tier ?? 2, s.purpose ?? 'news', !!s.discover, s.newsroom ?? null, s.language ?? 'en']);
  }
}

export interface SourceRow { id: string; kind?: string; feed_url: string | null; query?: string | null; jurisdiction: string | null; ai_only: boolean; etag: string | null; last_modified: string | null;
  homepage?: string; newsroom_url?: string | null; discover?: boolean; purpose?: string }

/** Builds the request for one source. RSS uses conditional requests; the search APIs take the source's query. */
export function requestFor(src: SourceRow): string | null {
  const kind = src.kind ?? 'rss';
  if (kind === 'gdelt' && src.query) {
    // GDELT DOC 2.0: worldwide online news in 65+ languages, open and keyless. Last 3 days, newest first.
    return `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(src.query)}&mode=ArtList&format=json&maxrecords=75&sort=DateDesc&timespan=3d`;
  }
  if (kind === 'federal_register' && src.query) {
    // US Federal Register: official rules, proposed rules, notices and presidential documents.
    const f = ['title', 'html_url', 'publication_date', 'abstract', 'type', 'agencies'].map((x) => `fields[]=${x}`).join('&');
    return `https://www.federalregister.gov/api/v1/documents.json?conditions[term]=${encodeURIComponent(src.query)}&order=newest&per_page=50&${f}`;
  }
  if (kind === 'page') return src.newsroom_url || src.homepage || null;
  return kind === 'rss' ? src.feed_url : null;
}

/** First run of a `discover` source: find its feed on the newsroom page, or fall back to reading that page. */
async function discover(db: Db, src: SourceRow, fetcher: Fetcher): Promise<SourceRow> {
  const page = src.newsroom_url || src.homepage;
  if (!page || !(await robotsAllowed(page, fetcher))) return src;
  try {
    const { res, body } = await politeGet(page, fetcher, 'text/html,application/xhtml+xml');
    if (!res.ok) return src;
    const feeds = findFeeds(body, page);
    if (feeds.length) {
      await db.query(`UPDATE news_sources SET feed_url = $2, kind = 'rss', feed_found_at = now() WHERE id = $1`, [src.id, feeds[0]]);
      return { ...src, kind: 'rss', feed_url: feeds[0]! };
    }
    await db.query(`UPDATE news_sources SET kind = 'page' WHERE id = $1`, [src.id]);
    return { ...src, kind: 'page' };
  } catch { return src; }
}

const GDELT_LANG: Record<string, string> = { English: 'en', German: 'de', French: 'fr', Spanish: 'es', Italian: 'it', Portuguese: 'pt', Dutch: 'nl', Chinese: 'zh', Japanese: 'ja', Korean: 'ko', Arabic: 'ar', Russian: 'ru', Ukrainian: 'uk', Turkish: 'tr', Albanian: 'sq', Polish: 'pl', Swedish: 'sv', Greek: 'el', Hindi: 'hi', Indonesian: 'id', Vietnamese: 'vi', Romanian: 'ro', Czech: 'cs', Hungarian: 'hu', Hebrew: 'he', Persian: 'fa', Serbian: 'sr', Croatian: 'hr', Bulgarian: 'bg', Danish: 'da', Finnish: 'fi', Norwegian: 'no' };
const gdeltLanguage = (summary: string) => { const l = summary.split(' · ')[2]; return l ? GDELT_LANG[l] ?? null : null; };

/** Turns a search-API response into the same flat item list RSS produces. */
export function parseApi(kind: string, body: string): FeedItem[] {
  const json = JSON.parse(body) as any;
  if (kind === 'gdelt') {
    return (json.articles ?? []).map((a: any) => {
      const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(String(a.seendate ?? ''));
      return { title: stripHtml(String(a.title ?? '')), url: String(a.url ?? ''), summary: [a.domain, a.sourcecountry, a.language].filter(Boolean).join(' · '),
        published: m ? new Date(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!, +m[6]!)) : new Date(NaN) };
    }).filter((i: FeedItem) => i.title && i.url && !Number.isNaN(i.published.getTime()));
  }
  if (kind === 'federal_register') {
    return (json.results ?? []).map((r: any) => ({
      title: stripHtml(String(r.title ?? '')), url: String(r.html_url ?? ''),
      summary: excerpt(stripHtml([r.type, (r.agencies ?? []).map((x: any) => x.name).filter(Boolean).join(', '), r.abstract].filter(Boolean).join(' — '))),
      published: new Date(String(r.publication_date ?? '') + 'T12:00:00Z'),
    })).filter((i: FeedItem) => i.title && i.url && !Number.isNaN(i.published.getTime()));
  }
  return [];
}

export async function ingestSource(db: Db, srcIn: SourceRow, fetcher: Fetcher = fetch) {
  const src = (srcIn.kind ?? 'rss') === 'rss' && !srcIn.feed_url && srcIn.discover ? await discover(db, srcIn, fetcher) : srcIn;
  const kind = src.kind ?? 'rss';
  const url = requestFor(src);
  const status = async (s: string, err: string | null, etag?: string | null, lm?: string | null) => db.query(
    `UPDATE news_sources SET last_fetched_at = now(), last_status = $2, last_error = $3, etag = COALESCE($4, etag), last_modified = COALESCE($5, last_modified) WHERE id = $1`,
    [src.id, s, err, etag ?? null, lm ?? null]);
  if (!url) { await status('error', src.discover ? 'No feed found yet and no page to read' : 'No feed address or search terms'); return { added: 0 }; }
  if ((kind === 'rss' || kind === 'page') && !(await robotsAllowed(url, fetcher))) { await status('robots', 'robots.txt does not allow this address'); return { added: 0 }; }
  const headers: Record<string, string> = {};
  if (kind === 'rss' && src.etag) headers['If-None-Match'] = src.etag;
  if (kind === 'rss' && src.last_modified) headers['If-Modified-Since'] = src.last_modified;
  const accept = kind === 'rss' ? 'application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.8' : kind === 'page' ? 'text/html,application/xhtml+xml' : 'application/json';
  try {
    const { res, body, tooLarge } = await politeGet(url, fetcher, accept, headers);
    if (res.status === 304) { await status('not_modified', null); return { added: 0 }; }
    if (!res.ok) { await status('http_' + res.status, null); return { added: 0 }; }
    if (tooLarge) { await status('too_large', null); return { added: 0 }; }
    const now = new Date();
    const items = kind === 'rss' ? parseFeed(body, url) : kind === 'page'
      ? parseListing(body, url).map((l) => ({ title: l.title, url: l.url, summary: '', published: now }))
      : parseApi(kind, body);
    let added = 0;
    const horizon = Date.now() - 1000 * 60 * 60 * 24 * 365; // ignore items older than a year
    for (const it of items) {
      if (it.published.getTime() < horizon || it.published.getTime() > Date.now() + 86_400_000) continue;
      if (!src.ai_only && !isAiRelated(it.title + ' ' + it.summary)) continue;
      const clean = canonicalUrl(it.url, url);
      if (!clean) continue;
      const { jurisdictions, topics } = classify(it.title + ' ' + it.summary, src.jurisdiction);
      // A newsroom press search attributes each article to its real publisher (a register entry per domain).
      const owner = kind === 'gdelt' && src.purpose === 'news' ? await (await import('./jobs.js')).domainSource(db, clean) : src.id;
      const lang = kind === 'gdelt' ? gdeltLanguage(it.summary) : null;
      const r = await db.query(
        `INSERT INTO news_items (id, source_id, title, url, summary, published_at, jurisdictions, topics, language, dated)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (id) DO NOTHING RETURNING id`,
        [itemId(clean), owner, it.title.slice(0, 500), clean, kind === 'gdelt' && src.purpose === 'news' ? null : it.summary || null, it.published.toISOString(), jurisdictions, topics, lang, kind !== 'page']);
      added += r.rows.length;
    }
    await status('ok', null, res.headers.get('etag'), res.headers.get('last-modified'));
    return { added };
  } catch (e) {
    await status('error', (e as Error).name + ': ' + (e as Error).message.slice(0, 200));
    return { added: 0 };
  }
}

/** Read a source once without storing anything (the admin's "test source"): status, method and what it would collect. */
export async function previewSource(src: SourceRow, fetcher: Fetcher = fetch) {
  const kind = src.kind ?? 'rss';
  let page: string | null = null, feed = src.feed_url, method = kind;
  if (kind === 'rss' && !feed && src.discover) {
    page = src.newsroom_url || src.homepage || null;
    if (page && (await robotsAllowed(page, fetcher))) {
      const { res, body } = await politeGet(page, fetcher, 'text/html,application/xhtml+xml');
      if (res.ok) { const f = findFeeds(body, page); if (f[0]) feed = f[0]; else method = 'page'; }
    }
  }
  const url = method === 'page' ? page ?? src.newsroom_url ?? src.homepage ?? null : requestFor({ ...src, kind: method, feed_url: feed });
  if (!url) return { status: 'error', error: 'No feed address or search terms', method, feed, items: [] as FeedItem[] };
  if ((method === 'rss' || method === 'page') && !(await robotsAllowed(url, fetcher))) return { status: 'robots', error: 'robots.txt does not allow this address', method, feed, items: [] };
  const accept = method === 'rss' ? 'application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.8' : method === 'page' ? 'text/html,application/xhtml+xml' : 'application/json';
  try {
    const { res, body, tooLarge } = await politeGet(url, fetcher, accept);
    if (!res.ok) return { status: `http_${res.status}`, error: null, method, feed, items: [] };
    if (tooLarge) return { status: 'too_large', error: null, method, feed, items: [] };
    const now = new Date();
    const items = method === 'rss' ? parseFeed(body, url) : method === 'page' ? parseListing(body, url).map((l) => ({ title: l.title, url: l.url, summary: '', published: now })) : parseApi(method, body);
    const relevant = items.filter((it) => src.ai_only || isAiRelated(it.title + ' ' + it.summary));
    return { status: 'ok', error: null, method, feed, total: items.length, items: relevant };
  } catch (e) { return { status: 'error', error: (e as Error).message.slice(0, 200), method, feed, items: [] }; }
}

/** opts.countrySearches adds the 196 per-country discovery searches (the daily policy job); off for the half-hourly news run. */
export async function runIngest(db: Db, sources: SourceConfig[], fetcher: Fetcher = fetch, opts: { purposes?: string[]; countrySearches?: boolean } = {}) {
  await syncSources(db, sources);
  if (opts.countrySearches) await syncSources(db, countrySearchSources());
  const { rows } = await db.query<SourceRow>(
    `SELECT id, kind, feed_url, query, jurisdiction, ai_only, etag, last_modified, homepage, newsroom_url, discover FROM news_sources
     WHERE active AND (purpose = ANY($1)) AND ($2 OR id NOT LIKE 'policy-search-%') AND ((kind = 'rss' AND (feed_url IS NOT NULL OR discover)) OR kind = 'page' OR (kind IN ('gdelt','federal_register') AND query IS NOT NULL))
     ORDER BY tier, id`, [opts.purposes ?? ['news', 'policy', 'both'], !!opts.countrySearches]);
  const result: Record<string, number> = {};
  for (const src of rows) result[src.id] = (await ingestSource(db, src, fetcher)).added;
  // Keep 18 months of headlines.
  await db.query(`DELETE FROM news_items WHERE published_at < now() - interval '18 months'`);
  return result;
}

export function loadSources(file = new URL('../../news-sources.json', import.meta.url)): SourceConfig[] {
  return (JSON.parse(fs.readFileSync(file, 'utf8')) as { sources: SourceConfig[] }).sources;
}

// CLI: npm run news:ingest
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { loadConfig } = await import('../config.js');
  const { openDb } = await import('../open-db.js');
  const db = await openDb(loadConfig().databaseUrl);
  console.log(await runIngest(db, loadSources()));
  await db.close();
}
