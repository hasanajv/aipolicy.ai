// RSS 2.0 / RSS 1.0 (RDF) / Atom parsing and the URL helpers of feed items, shared by the newsroom, the Incident Map
// intake and the generic RSS connector (moved here from news/ingest.ts in M4.3 without changes; ingest re-exports it).
import crypto from 'node:crypto';
import { XMLParser } from 'fast-xml-parser';

export interface FeedItem { title: string; url: string; summary: string; published: Date }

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
export const excerpt = (s: string, n = 280) => (s.length <= n ? s : s.slice(0, s.lastIndexOf(' ', n - 1) > 200 ? s.lastIndexOf(' ', n - 1) : n - 1) + '…');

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

