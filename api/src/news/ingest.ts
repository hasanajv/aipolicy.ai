// AI Policy News — collector. Reads the RSS/Atom feeds in news-sources.json, keeps AI-related items,
// tags them by jurisdiction and topic, and stores headline + link + date + short excerpt.
// Run on a schedule (every 30–60 min): npm run news:ingest
//
// Politeness: conditional requests (ETag / Last-Modified), 15 s timeout, 5 MB cap, identifying
// User-Agent, one request per source per run. Full articles are never fetched or stored.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { XMLParser } from 'fast-xml-parser';
import type { Db } from '../db.js';
import { classify, isAiRelated } from './classify.js';

export interface SourceConfig { id: string; name: string; homepage: string; feed: string; jurisdiction?: string; aiOnly?: boolean; active?: boolean }
export interface FeedItem { title: string; url: string; summary: string; published: Date }
export type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

const UA = 'aipolicy-newsroom/1.0 (+https://aipolicy.ai/newsroom/)';
const MAX_BYTES = 5 * 1024 * 1024;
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

export async function syncSources(db: Db, sources: SourceConfig[]) {
  for (const s of sources) {
    await db.query(
      `INSERT INTO news_sources (id, name, homepage, feed_url, jurisdiction, ai_only, active) VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, homepage = EXCLUDED.homepage, feed_url = EXCLUDED.feed_url,
         jurisdiction = EXCLUDED.jurisdiction, ai_only = EXCLUDED.ai_only, active = EXCLUDED.active`,
      [s.id, s.name, s.homepage, s.feed || null, s.jurisdiction ?? null, !!s.aiOnly, !!s.active && !!s.feed]);
  }
}

export async function ingestSource(db: Db, src: { id: string; feed_url: string; jurisdiction: string | null; ai_only: boolean; etag: string | null; last_modified: string | null }, fetcher: Fetcher = fetch) {
  const headers: Record<string, string> = { 'User-Agent': UA, Accept: 'application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.8' };
  if (src.etag) headers['If-None-Match'] = src.etag;
  if (src.last_modified) headers['If-Modified-Since'] = src.last_modified;
  const status = async (s: string, err: string | null, etag?: string | null, lm?: string | null) => db.query(
    `UPDATE news_sources SET last_fetched_at = now(), last_status = $2, last_error = $3, etag = COALESCE($4, etag), last_modified = COALESCE($5, last_modified) WHERE id = $1`,
    [src.id, s, err, etag ?? null, lm ?? null]);
  try {
    const res = await fetcher(src.feed_url, { headers, redirect: 'follow', signal: AbortSignal.timeout(15_000) });
    if (res.status === 304) { await status('not_modified', null); return { added: 0 }; }
    if (!res.ok) { await status('http_' + res.status, null); return { added: 0 }; }
    const len = Number(res.headers.get('content-length') ?? 0);
    if (len > MAX_BYTES) { await status('too_large', null); return { added: 0 }; }
    const body = await res.text();
    if (body.length > MAX_BYTES) { await status('too_large', null); return { added: 0 }; }
    const items = parseFeed(body, src.feed_url);
    let added = 0;
    const horizon = Date.now() - 1000 * 60 * 60 * 24 * 365; // ignore items older than a year
    for (const it of items) {
      if (it.published.getTime() < horizon || it.published.getTime() > Date.now() + 86_400_000) continue;
      if (!src.ai_only && !isAiRelated(it.title + ' ' + it.summary)) continue;
      const { jurisdictions, topics } = classify(it.title + ' ' + it.summary, src.jurisdiction);
      const r = await db.query(
        `INSERT INTO news_items (id, source_id, title, url, summary, published_at, jurisdictions, topics)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (id) DO NOTHING RETURNING id`,
        [itemId(it.url), src.id, it.title, it.url, it.summary || null, it.published.toISOString(), jurisdictions, topics]);
      added += r.rows.length;
    }
    await status('ok', null, res.headers.get('etag'), res.headers.get('last-modified'));
    return { added };
  } catch (e) {
    await status('error', (e as Error).name + ': ' + (e as Error).message.slice(0, 200));
    return { added: 0 };
  }
}

export async function runIngest(db: Db, sources: SourceConfig[], fetcher: Fetcher = fetch) {
  await syncSources(db, sources);
  const { rows } = await db.query<{ id: string; feed_url: string; jurisdiction: string | null; ai_only: boolean; etag: string | null; last_modified: string | null }>(
    'SELECT id, feed_url, jurisdiction, ai_only, etag, last_modified FROM news_sources WHERE active AND feed_url IS NOT NULL');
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
  const { pgDb } = await import('../db.js');
  const db = pgDb(loadConfig().databaseUrl);
  console.log(await runIngest(db, loadSources()));
  await db.close();
}
