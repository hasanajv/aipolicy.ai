// Generic connectors (M4.3): sources collected by configuration, without new code. Each reads `src_sources.connector`
// (the method) and `src_sources.connector_config` (JSON). Settings every generic connector understands:
//
//   url           the address to read (default: feed_url, api_url, data_url or website, by method)
//   mapping       field mapping for rows/items: { "url": "link", "title": ["name", "title"], "published": "date",
//                 "key": "id", "<any field>": "path.in.row" } — a value is a dot path or a list of paths (first
//                 non-empty wins). Without a mapping the usual names (url/link/href, title/name, date/published) are used
//                 and the row itself is kept as `fields`.
//   rowsPath      JSON/XML: dot path to the array of rows (default: the feed's items, else the first array of objects)
//   sheet         XLSX: sheet name or 1-based number (default 1)     delimiter   CSV (default: sniffed)   headerRow (0-based)
//   params        API: query parameters added to the address         pagination  API: { "param": "page", "start": 1, "max_pages": 5 }
//   queries       search_api: the search terms; `url` contains {query}
//   link_pattern  listings: a regular expression a link must match   any_host    listings: follow links to other hosts
//   fetch_items   listings and feeds: also retrieve each listed page/PDF as a document (pdf_index: default true)
//   max_items     at most this many items (default 200; fetched items: 20)
// Methods: rss (RSS/Atom), api_json / api_xml (API), csv / xlsx / json / xml (structured dataset files), html_page,
// html_listing, sitemap (HTML), pdf, pdf_index (PDF documents), search_api (public search endpoint), manual.
// A source that needs a key (auth_secret_name) is refused until secrets can be configured in the admin (M6.7).
import { z } from 'zod';
import { parseFeed } from '../../core/feed.js';
import { links, isBoilerplate, isPdf, parseSitemap, pageTitle } from '../../core/html.js';
import type { HttpResult } from '../../core/http.js';
import { atPath, extractDocument, structuredRows, type TabularOptions } from '../documents/extract.js';
import { readRaw } from '../documents/store.js';
import type { CollectedItem, CollectionOutput, Connector, ConnectorContext, ConnectorSource, FetchedDocument } from './types.js';

export class ConnectorConfigError extends Error { readonly errorClass = 'validation' as const; constructor(m: string) { super(m); this.name = 'ConnectorConfigError'; } }

const pathSpec = z.union([z.string().max(200), z.array(z.string().max(200)).max(10)]);
export const GENERIC_CONFIG = z.object({
  url: z.string().url().max(2000).optional(),
  mapping: z.record(z.string().max(60), pathSpec).optional(),
  rowsPath: z.string().max(200).optional(), sheet: z.union([z.string().max(100), z.number().int().min(1).max(500)]).optional(),
  delimiter: z.string().min(1).max(1).optional(), headerRow: z.number().int().min(0).max(100).optional(),
  params: z.record(z.string().max(60), z.union([z.string().max(500), z.number()])).optional(),
  pagination: z.object({ param: z.string().max(60), start: z.number().int().min(0).default(1), step: z.number().int().min(1).default(1), max_pages: z.number().int().min(1).max(100).default(5) }).optional(),
  queries: z.array(z.string().min(1).max(300)).max(50).optional(), query: z.string().max(300).optional(),
  link_pattern: z.string().max(200).optional(), any_host: z.boolean().optional(), min_text: z.number().int().min(0).max(200).optional(),
  fetch_items: z.boolean().optional(), max_items: z.number().int().min(1).max(5000).optional(),
}).passthrough();
type Cfg = z.infer<typeof GENERIC_CONFIG>;

const ACCEPT = {
  feed: 'application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.8, */*;q=0.5',
  json: 'application/json, */*;q=0.5', xml: 'application/xml, text/xml, */*;q=0.5', html: 'text/html,application/xhtml+xml,*/*;q=0.5',
  csv: 'text/csv, text/plain;q=0.9, */*;q=0.5', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, */*;q=0.5', pdf: 'application/pdf, */*;q=0.5',
};
const tabularOf = (c: Cfg): TabularOptions => ({ sheet: c.sheet, rowsPath: c.rowsPath, delimiter: c.delimiter, headerRow: c.headerRow });
const asText = (v: unknown): string | null => {
  if (v == null) return null;
  if (typeof v === 'string') return v.trim() || null;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (typeof v === 'object') { const o = v as Record<string, unknown>; return asText(o['#text'] ?? o['@href'] ?? o.href ?? o.value ?? null); }
  return null;
};
const pick = (row: Record<string, unknown>, spec: string | string[] | undefined) => {
  for (const p of spec == null ? [] : Array.isArray(spec) ? spec : [spec]) { const v = atPath(row, p); if (v != null && v !== '') return v; }
  return null;
};
const DEFAULTS: Record<string, string[]> = { url: ['url', 'link', 'href', 'uri', 'link.@href', 'html_url', 'web_url'], title: ['title', 'name', 'label', 'heading'],
  published: ['published', 'date', 'pubDate', 'updated', 'issued', 'publication_date', 'dc:date'], summary: ['summary', 'description', 'abstract'], key: ['id', 'identifier', 'guid', 'key'] };
const absolute = (v: string | null, base: string) => { if (!v) return null; try { const u = new URL(v, base); return /^https?:$/.test(u.protocol) ? u.toString() : null; } catch { return null; } };
const isoDate = (v: string | null) => { if (!v) return null; const m = /^(\d{4})(-\d{2})?(-\d{2})?$/.exec(v.trim()); if (m) return v.trim(); const d = new Date(v); return Number.isNaN(d.getTime()) ? v.slice(0, 40) : d.toISOString(); };

/** A row as an item, by the configured field mapping (or the usual names). */
export function mapRow(row: Record<string, unknown>, mapping: Cfg['mapping'], base: string): CollectedItem {
  const get = (k: string) => asText(pick(row, mapping?.[k] ?? DEFAULTS[k]));
  const fields: Record<string, unknown> = {};
  if (mapping) { for (const [k, spec] of Object.entries(mapping)) if (!(k in DEFAULTS)) fields[k] = pick(row, spec); }
  else Object.assign(fields, Object.fromEntries(Object.entries(row).slice(0, 60)));
  return { url: absolute(get('url'), base), title: get('title')?.slice(0, 500) ?? null, published: isoDate(get('published')), summary: get('summary')?.slice(0, 1500) ?? null, key: get('key'), fields };
}

/** One GET through the shared client; conditional when a copy of the last version is stored (a 304 reads that copy). */
async function retrieve(ctx: ConnectorContext, url: string, accept: string, role: FetchedDocument['role'], tabular?: TabularOptions): Promise<{ doc: FetchedDocument; body: Buffer; res: HttpResult }> {
  const cond = await ctx.conditional(url);
  const res = await ctx.http.request(url, { accept, etag: cond.etag, lastModified: cond.lastModified });
  if (!res.ok && res.status !== 304) throw Object.assign(new Error(`HTTP ${res.status} from ${url}`), { status: res.status, errorClass: res.status >= 500 ? 'http_5xx' : 'http_4xx' });
  let body = res.body;
  if (res.status === 304) body = (cond.sha256 && readRaw(cond.sha256)) || Buffer.alloc(0);
  return { doc: { url, role, tabular, retrieval: { ...res, notModified: res.status === 304 } }, body, res };
}

const urlOf = (src: ConnectorSource, c: Cfg, order: (keyof ConnectorSource)[]) => {
  const u = c.url ?? order.map((k) => src[k] as string | null).find(Boolean) ?? null;
  if (!u) throw new ConnectorConfigError(`no address to read: set connector_config.url or the source's ${order.join(' / ')}`);
  return u;
};
const cap = (c: Cfg, fetching = false) => c.max_items ?? (fetching ? 20 : 200);

/** Also retrieve listed items as documents (fetch_items). A failing item is a note, never a failed collection. */
async function fetchItems(ctx: ConnectorContext, items: CollectedItem[], c: Cfg, accept: string, out: CollectionOutput, fallback = false) {
  if (!(c.fetch_items ?? fallback)) return;
  for (const it of items.filter((x) => x.url).slice(0, cap(c, true))) {
    try { out.documents.push((await retrieve(ctx, it.url!, accept, 'item')).doc); }
    catch (e) { out.notes.push(`item ${it.url}: ${(e as Error).message.slice(0, 200)}`); }
  }
}

const parsed = (src: ConnectorSource): Cfg => {
  const r = GENERIC_CONFIG.safeParse(src.connector_config ?? {});
  if (!r.success) throw new ConnectorConfigError(`connector_config: ${r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
  if (src.auth_secret_name) throw new ConnectorConfigError(`this source needs a key (${src.auth_secret_name}); keys cannot be configured yet (configuration centre, M6.7)`);
  return r.data;
};

// ------------------------------------------------------------------ the connectors
export const rssConnector: Connector = {
  id: 'generic-rss', label: 'RSS or Atom feed', family: 'feed', methods: ['rss'], configSchema: GENERIC_CONFIG, rowGuard: false,
  async collect(src, ctx) {
    const c = parsed(src), url = urlOf(src, c, ['feed_url']);
    const { doc, body } = await retrieve(ctx, url, ACCEPT.feed, 'feed');
    const out: CollectionOutput = { items: [], documents: [doc], notes: [] };
    const text = body.toString('utf8').replace(/^﻿/, '');
    if (!text) { out.notes.push('not modified since the last collection'); return out; }
    let items: CollectedItem[] = c.mapping ? [] : parseFeed(text, url).map((i) => ({ url: i.url, title: i.title, published: i.published.toISOString(), summary: i.summary || null, key: null, fields: {} }));
    if (!items.length) items = (structuredRows('xml', text, tabularOf(c)).rows ?? []).map((r) => mapRow(r, c.mapping, url));
    out.items = items.slice(0, cap(c));
    await fetchItems(ctx, out.items, c, ACCEPT.html, out);
    return out;
  },
};

export const apiConnector: Connector = {
  id: 'generic-api', label: 'JSON or XML API', family: 'api', methods: ['api_json', 'api_xml'], configSchema: GENERIC_CONFIG,
  async collect(src, ctx) {
    const c = parsed(src), base = urlOf(src, c, ['api_url', 'data_url']);
    const kind = src.connector === 'api_xml' ? 'xml' : 'json';
    const out: CollectionOutput = { items: [], documents: [], notes: [] };
    const pages = c.pagination ? c.pagination.max_pages : 1;
    for (let i = 0; i < pages; i++) {
      const u = new URL(base);
      for (const [k, v] of Object.entries(c.params ?? {})) u.searchParams.set(k, String(v));
      if (c.pagination) u.searchParams.set(c.pagination.param, String(c.pagination.start + i * c.pagination.step));
      const { doc, body } = await retrieve(ctx, u.toString(), ACCEPT[kind], 'response', tabularOf(c));
      out.documents.push(doc);
      if (!body.length) { out.notes.push(`${u}: not modified`); break; }
      const rows = structuredRows(kind, body.toString('utf8'), tabularOf(c)).rows ?? [];
      out.items.push(...rows.map((r) => mapRow(r, c.mapping, base)));
      if (!rows.length || out.items.length >= cap(c)) break;
    }
    out.items = out.items.slice(0, cap(c));
    out.rows_total = out.items.length;
    return out;
  },
};

export const datasetConnector: Connector = {
  id: 'generic-dataset', label: 'Structured dataset file (CSV, Excel, JSON, XML)', family: 'dataset', methods: ['csv', 'xlsx', 'json', 'xml'], configSchema: GENERIC_CONFIG,
  async collect(src, ctx) {
    const c = parsed(src), url = urlOf(src, c, ['data_url', 'api_url']);
    const accept = ACCEPT[src.connector as 'csv' | 'xlsx' | 'json' | 'xml'] ?? '*/*';
    const { doc, body, res } = await retrieve(ctx, url, accept, 'dataset', tabularOf(c));
    const out: CollectionOutput = { items: [], documents: [doc], notes: [] };
    if (!body.length) { out.notes.push('not modified since the last collection'); return out; }
    // The method decides how the file is read when the server's type is vague (application/octet-stream).
    const mime = { csv: 'text/csv', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', json: 'application/json', xml: 'application/xml' }[src.connector] ?? res.mime;
    const x = await extractDocument(body, mime, url, { ...tabularOf(c), contentType: res.contentType });
    if (x.status === 'failed') throw Object.assign(new Error(`could not read the file: ${x.error}`), { errorClass: 'parse' });
    const rows = x.rows ?? [];
    out.rows_total = rows.length;
    out.items = rows.slice(0, c.max_items ?? rows.length).map((r) => mapRow(r, c.mapping, url));
    return out;
  },
};

export const htmlPageConnector: Connector = {
  id: 'generic-html-page', label: 'Web page', family: 'html', methods: ['html_page'], configSchema: GENERIC_CONFIG, rowGuard: false,
  async collect(src, ctx) {
    const c = parsed(src), url = urlOf(src, c, ['website']);
    const { doc, body } = await retrieve(ctx, url, ACCEPT.html, 'page');
    return { items: [{ url, title: body.length ? pageTitle(body.toString('utf8')) || null : null, published: null }], documents: [doc], notes: body.length ? [] : ['not modified since the last collection'] };
  },
};

function listingLinks(html: string, base: string, c: Cfg, keep: (u: string) => boolean): CollectedItem[] {
  const host = new URL(base).hostname.replace(/^www\./, '');
  const re = c.link_pattern ? new RegExp(c.link_pattern, 'i') : null;
  return links(html, base).filter((l) => (c.any_host || new URL(l.url).hostname.replace(/^www\./, '') === host) && !isBoilerplate(l.url) && (!re || re.test(l.url)) && keep(l.url)
    && (l.text.length >= (c.min_text ?? 0)))
    .slice(0, cap(c)).map((l) => ({ url: l.url, title: l.text || null, published: null }));
}

export const htmlListingConnector: Connector = {
  id: 'generic-html-listing', label: 'Web page listing (links)', family: 'html', methods: ['html_listing'], configSchema: GENERIC_CONFIG, rowGuard: false,
  async collect(src, ctx) {
    const c = parsed(src), url = urlOf(src, c, ['website', 'feed_url']);
    const { doc, body } = await retrieve(ctx, url, ACCEPT.html, 'listing');
    const out: CollectionOutput = { items: [], documents: [doc], notes: [] };
    if (!body.length) { out.notes.push('not modified since the last collection'); return out; }
    out.items = listingLinks(body.toString('utf8'), url, { min_text: 25, ...c }, () => true);
    await fetchItems(ctx, out.items, c, ACCEPT.html, out);
    return out;
  },
};

export const pdfConnector: Connector = {
  id: 'generic-pdf', label: 'PDF document', family: 'pdf', methods: ['pdf'], configSchema: GENERIC_CONFIG, rowGuard: false,
  async collect(src, ctx) {
    const c = parsed(src), url = urlOf(src, c, ['data_url', 'website']);
    const { doc, body, res } = await retrieve(ctx, url, ACCEPT.pdf, 'page');
    if (body.length && !isPdf(res.mime, url, body)) throw Object.assign(new Error(`not a PDF (${res.mime || 'no type'})`), { errorClass: 'parse' });
    return { items: [{ url, title: null, published: null }], documents: [doc], notes: body.length ? [] : ['not modified since the last collection'] };
  },
};

export const pdfIndexConnector: Connector = {
  id: 'generic-pdf-index', label: 'Index of PDF documents', family: 'pdf', methods: ['pdf_index'], configSchema: GENERIC_CONFIG, rowGuard: false,
  async collect(src, ctx) {
    const c = parsed(src), url = urlOf(src, c, ['website', 'data_url']);
    const { doc, body } = await retrieve(ctx, url, ACCEPT.html, 'listing');
    const out: CollectionOutput = { items: [], documents: [doc], notes: [] };
    if (!body.length) { out.notes.push('not modified since the last collection'); return out; }
    out.items = listingLinks(body.toString('utf8'), url, c, (u) => isPdf('', u) || !!c.link_pattern);
    await fetchItems(ctx, out.items, c, ACCEPT.pdf, out, true);
    return out;
  },
};

export const sitemapConnector: Connector = {
  id: 'generic-sitemap', label: 'Sitemap', family: 'html', methods: ['sitemap'], configSchema: GENERIC_CONFIG, rowGuard: false,
  async collect(src, ctx) {
    const c = parsed(src);
    const site = src.website ?? src.feed_url;
    const url = c.url ?? (site ? (await ctx.http.robots(site)).sitemaps[0] ?? new URL('/sitemap.xml', site).toString() : null);
    if (!url) throw new ConnectorConfigError('no address to read: set connector_config.url or the source\'s website');
    const { doc, body } = await retrieve(ctx, url, ACCEPT.xml, 'listing');
    const out: CollectionOutput = { items: [], documents: [doc], notes: [] };
    const re = c.link_pattern ? new RegExp(c.link_pattern, 'i') : null;
    out.items = parseSitemap(body.toString('utf8')).filter((e) => !e.index && (!re || re.test(e.url))).slice(0, cap(c)).map((e) => ({ url: e.url, title: null, published: e.lastmod }));
    await fetchItems(ctx, out.items, c, ACCEPT.html, out);
    return out;
  },
};

export const searchConnector: Connector = {
  id: 'generic-search', label: 'Public search endpoint', family: 'search', methods: ['search_api'], configSchema: GENERIC_CONFIG, rowGuard: false,
  async collect(src, ctx) {
    const c = parsed(src);
    const template = c.url ?? src.api_url;
    if (!template || !template.includes('{query}')) throw new ConnectorConfigError('search_api needs connector_config.url with {query} in it');
    const queries = c.queries ?? (c.query ? [c.query] : []);
    if (!queries.length) throw new ConnectorConfigError('search_api needs connector_config.queries');
    const out: CollectionOutput = { items: [], documents: [], notes: [] };
    const kind = /xml|rss|atom/i.test(String(c.format ?? '')) ? 'xml' : 'json';
    for (const q of queries) {
      const u = template.replace('{query}', encodeURIComponent(q));
      const { doc, body } = await retrieve(ctx, u, ACCEPT[kind], 'response', tabularOf(c));
      out.documents.push(doc);
      if (!body.length) continue;
      const rows = structuredRows(kind, body.toString('utf8'), tabularOf(c)).rows ?? [];
      out.items.push(...rows.map((r) => ({ ...mapRow(r, c.mapping, u), fields: { ...mapRow(r, c.mapping, u).fields, query: q } })));
    }
    out.items = out.items.slice(0, cap(c));
    return out;
  },
};

/** Manual submission: nothing is collected automatically; documents are added by a person (submitDocument in run.ts). */
export const manualConnector: Connector = {
  id: 'manual', label: 'Manual submission', family: 'manual', methods: ['manual'], rowGuard: false,
  async collect() { throw new ConnectorConfigError('this source is collected by hand (manual submission); nothing is fetched automatically'); },
};

export const GENERIC_CONNECTORS: Connector[] = [rssConnector, apiConnector, datasetConnector, htmlPageConnector, htmlListingConnector, pdfConnector, pdfIndexConnector, sitemapConnector, searchConnector, manualConnector];
