// Dataset connectors of Research Publications (M4.3 interface; docs/OBSERVATORIES.md §6). They read a registered source
// through the shared HTTP client (robots.txt, SSRF rules, size limit, the source's rate limit) and return every item with
// its bibliographic metadata AS PUBLISHED in `fields`. They write nothing; collect.ts turns items into candidates.
//
//   openalex-works   int-openalex-api: the written queries of sources.ts, works published since `from` (default: 31 days
//                    before today), sorted by publication date (newest first), at most `max_requests` requests a run.
//   arxiv-listing    int-arxiv-rss: the listing feed of each configured category (the day's announcements); replacements
//                    of earlier versions are skipped; an item listed in two categories is returned once.
import { XMLParser } from 'fast-xml-parser';
import { registerConnector } from '../../connectors/registry.js';
import type { CollectedItem, Connector, ConnectorContext, ConnectorSource, FetchedDocument } from '../../connectors/types.js';
import { OPENALEX_QUERIES } from './sources.js';

export interface PublicationFields {
  title: string; authors: string[]; affiliations: { name: string; ror: string | null; country: string | null }[]; venue: string | null; publication_type: string;
  published_on: string | null; doi: string | null; arxiv_id: string | null; openalex_id: string | null; landing_url: string | null;
  abstract: string | null; abstract_licence: string | null; abstract_source_url: string | null; source_categories: string[]; open_access: 'yes' | 'no' | 'not_stated';
  language: string | null; licence: string | null; query: string; source: 'openalex' | 'arxiv';
}

const OPEN_ABSTRACT = new Set(['cc-by', 'cc-by-sa', 'cc0', 'public-domain']);
const clean = (s: unknown) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim() : '');
export const normDoi = (d: unknown): string | null => {
  const m = /10\.\d{4,9}\/\S+/i.exec(clean(d));
  return m ? m[0].replace(/[.,;]+$/, '') : null;
};
export const normArxiv = (v: unknown): string | null => {
  const s = clean(v);
  const m = /(?:arxiv\.org\/(?:abs|pdf)\/|arxiv[.:]|^)(\d{4}\.\d{4,5}(?:v\d+)?)/i.exec(s);
  return m ? m[1]! : null;
};

/** OpenAlex abstract_inverted_index → the abstract as published (word order restored; nothing changed). */
export function abstractFromIndex(idx: Record<string, number[]> | null | undefined): string | null {
  if (!idx || typeof idx !== 'object') return null;
  const words: string[] = [];
  for (const [w, pos] of Object.entries(idx)) for (const p of pos ?? []) if (Number.isInteger(p) && p >= 0 && p < 20000) words[p] = w;
  const out = words.filter((w) => w != null).join(' ').trim();
  return out || null;
}

const OA_TYPE: Record<string, string> = { article: 'journal_article', preprint: 'preprint', 'book-chapter': 'book_chapter', book: 'book_chapter', report: 'report', review: 'journal_article' };

/** One OpenAlex work → the fields kept (as published). The abstract only where the work's own licence allows reuse. */
export function fromOpenAlex(w: any, query: string): PublicationFields | null {
  const title = clean(w?.title ?? w?.display_name);
  if (!title) return null;
  const loc = w.primary_location ?? {};
  const best = w.best_oa_location ?? {};
  const licence = clean(loc.license ?? best.license) || null;
  const doi = normDoi(w.doi ?? w.ids?.doi);
  const arxiv = normArxiv(w.ids?.arxiv ?? '') ?? (doi && /^10\.48550\/arxiv\./i.test(doi) ? normArxiv(doi.replace(/^10\.48550\/arxiv\./i, '')) : null);
  const venueName = clean(loc.source?.display_name) || null;
  const isConf = loc.source?.type === 'conference';
  const type = isConf ? 'conference_paper' : OA_TYPE[w.type] ?? (venueName && /arxiv|ssrn|biorxiv|medrxiv|research square|preprint/i.test(venueName) ? 'preprint' : 'other');
  const affs: { name: string; ror: string | null; country: string | null }[] = [];
  const seen = new Set<string>();
  for (const a of w.authorships ?? []) for (const i of a.institutions ?? []) {
    const name = clean(i.display_name);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    affs.push({ name, ror: /^https:\/\/ror\.org\/[0-9a-z]{9}$/.test(i.ror ?? '') ? i.ror : null, country: /^[A-Z]{2}$/.test(i.country_code ?? '') ? i.country_code : null });
  }
  const abs = licence && OPEN_ABSTRACT.has(licence.toLowerCase()) ? abstractFromIndex(w.abstract_inverted_index) : null;
  const oaId = /W\d{4,12}$/.exec(clean(w.id))?.[0] ?? null;
  return {
    title: title.slice(0, 600), authors: (w.authorships ?? []).map((a: any) => clean(a.author?.display_name)).filter(Boolean).slice(0, 200), affiliations: affs.slice(0, 60),
    venue: venueName?.slice(0, 400) ?? null, publication_type: type, published_on: /^\d{4}(-\d{2}(-\d{2})?)?$/.test(clean(w.publication_date)) ? clean(w.publication_date) : (w.publication_year ? String(w.publication_year) : null),
    doi, arxiv_id: arxiv, openalex_id: oaId, landing_url: clean(loc.landing_page_url) || (doi ? `https://doi.org/${doi}` : null),
    abstract: abs, abstract_licence: abs ? `${licence} (the work's licence, as OpenAlex states it)` : null, abstract_source_url: abs ? (oaId ? `https://openalex.org/${oaId}` : null) : null,
    source_categories: [w.primary_topic?.display_name, w.primary_topic?.subfield?.display_name].map(clean).filter(Boolean),
    open_access: w.open_access?.is_oa === true ? 'yes' : w.open_access?.is_oa === false ? 'no' : 'not_stated', language: clean(w.language) || null, licence, query, source: 'openalex',
  };
}

const xml = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@', textNodeName: '#text', trimValues: true, processEntities: true, htmlEntities: true });
const txt = (v: unknown): string => (v == null ? '' : typeof v === 'string' || typeof v === 'number' ? String(v) : Array.isArray(v) ? txt(v[0]) : typeof v === 'object' ? txt((v as any)['#text']) : '');
const arr = <T>(v: T | T[] | undefined): T[] => (v == null ? [] : Array.isArray(v) ? v : [v]);

/** The items of one arXiv listing feed → the fields kept (as published; metadata CC0). Replacements are skipped. */
export function fromArxivFeed(body: string, category: string): PublicationFields[] {
  const doc = xml.parse(body);
  const out: PublicationFields[] = [];
  for (const it of arr<any>(doc?.rss?.channel?.item)) {
    const announce = clean(txt(it['arxiv:announce_type']));
    if (announce.startsWith('replace')) continue;
    const link = clean(txt(it.link));
    const id = normArxiv(link);
    const title = clean(txt(it.title));
    if (!id || !title) continue;
    const desc = clean(txt(it.description));
    const abs = /Abstract:\s*([\s\S]+)$/.exec(desc)?.[1]?.trim() ?? null;
    const authors = clean(txt(it['dc:creator'])).split(/,\s*(?:and\s+)?|\s+and\s+/).map(clean).filter(Boolean).slice(0, 200);
    const pub = new Date(clean(txt(it.pubDate)));
    out.push({
      title: title.slice(0, 600), authors, affiliations: [], venue: 'arXiv', publication_type: 'preprint',
      published_on: Number.isNaN(pub.getTime()) ? null : pub.toISOString().slice(0, 10), doi: null, arxiv_id: id.replace(/v\d+$/, ''), openalex_id: null, landing_url: `https://arxiv.org/abs/${id.replace(/v\d+$/, '')}`,
      abstract: abs, abstract_licence: abs ? 'CC0-1.0 (arXiv descriptive metadata)' : null, abstract_source_url: abs ? `https://arxiv.org/abs/${id.replace(/v\d+$/, '')}` : null,
      source_categories: [...new Set(arr<any>(it.category).map((c) => clean(txt(c))).filter(Boolean))], open_access: 'yes', language: 'en',
      licence: clean(txt(it['dc:rights'])) || null, query: `arXiv ${category} listing`, source: 'arxiv',
    });
  }
  return out;
}

const item = (f: PublicationFields): CollectedItem => ({ url: f.landing_url, title: f.title, published: f.published_on, summary: f.abstract?.slice(0, 1500) ?? null,
  key: f.arxiv_id ? `arxiv:${f.arxiv_id}` : f.doi ? `doi:${f.doi.toLowerCase()}` : f.openalex_id ? `openalex:${f.openalex_id}` : null, fields: f as unknown as Record<string, unknown> });

async function get(ctx: ConnectorContext, url: string, accept: string): Promise<{ body: string; doc: FetchedDocument }> {
  const res = await ctx.http.request(url, { accept });
  if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status} from ${url}`), { status: res.status, errorClass: res.status >= 500 || res.status === 429 ? 'http_5xx' : 'http_4xx' });
  return { body: res.body.toString('utf8'), doc: { url, retrieval: res, role: 'response' } as FetchedDocument };
}

export const openAlexConnector: Connector = {
  id: 'openalex-works', label: 'OpenAlex works (written topic queries)', family: 'api', methods: ['api_json'], rowGuard: false,
  appliesTo: (s: ConnectorSource) => s.id === 'int-openalex-api',
  async collect(src, ctx) {
    const cfg = src.connector_config ?? {};
    const base = (src.api_url ?? 'https://api.openalex.org/works').replace(/\?.*$/, '');
    const perPage = Math.min(Math.max(Number(cfg.per_page) || 25, 1), 50);
    const maxRequests = Math.min(Math.max(Number(cfg.max_requests) || 12, 1), 40);
    const from = typeof cfg.from === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(cfg.from) ? cfg.from : new Date(ctx.now.getTime() - 31 * 864e5).toISOString().slice(0, 10);
    const items: CollectedItem[] = [], documents: FetchedDocument[] = [], notes: string[] = [];
    const seen = new Set<string>();
    let requests = 0;
    for (const q of OPENALEX_QUERIES) {
      if (requests >= maxRequests) { notes.push(`request cap ${maxRequests} reached: later queries not run`); break; }
      const u = new URL(base);
      u.searchParams.set('filter', `title_and_abstract.search:${q.search},from_publication_date:${from},to_publication_date:${ctx.now.toISOString().slice(0, 10)}`);
      u.searchParams.set('sort', 'publication_date:desc');
      u.searchParams.set('per-page', String(perPage));
      // A 429 ("too many requests") is answered by waiting (Retry-After, at most 30 s) and asking once more; if it is still
      // refused, the queries already answered are kept and the rest wait for the next cycle (improvement, 1 Dec 2026: the
      // first collection lost every query to one 429).
      let got: { body: string; doc: FetchedDocument } | null = null;
      for (let attempt = 0; attempt < 2 && !got; attempt++) {
        try { got = await get(ctx, u.toString(), 'application/json'); }
        catch (e) {
          if ((e as { status?: number }).status !== 429) throw e;
          requests++;
          if (attempt === 0) { const wait = Math.min(Math.max(Number(cfg.retry_after_ms ?? 5000), 0), 30_000); await new Promise((r) => setTimeout(r, wait)); continue; }
          if (!items.length) throw e;
          notes.push(`${q.id}: refused with HTTP 429 twice; ${items.length} works of the earlier queries kept, the remaining queries wait for the next cycle`);
        }
      }
      if (!got) break;
      const { body, doc } = got;
      requests++;
      documents.push(doc);
      let n = 0;
      for (const w of (JSON.parse(body)?.results ?? []) as any[]) {
        const f = fromOpenAlex(w, q.id);
        if (!f) continue;
        const it = item(f);
        if (it.key && seen.has(it.key)) continue;
        if (it.key) seen.add(it.key);
        items.push(it); n++;
      }
      notes.push(`${q.id}: ${n} works since ${from}`);
    }
    return { items, documents, notes };
  },
};

export const arxivListingConnector: Connector = {
  id: 'arxiv-listing', label: 'arXiv listing feeds (new submissions)', family: 'feed', methods: ['rss'], rowGuard: false,
  appliesTo: (s: ConnectorSource) => s.id === 'int-arxiv-rss',
  async collect(src, ctx) {
    const cats: string[] = Array.isArray(src.connector_config?.categories) ? src.connector_config.categories.filter((c: unknown) => typeof c === 'string' && /^[a-z-]+(\.[A-Za-z-]+)?$/.test(c)) : ['cs.AI'];
    const max = Math.min(Number(src.connector_config?.max_items) || 400, 2000);
    const items: CollectedItem[] = [], documents: FetchedDocument[] = [], notes: string[] = [];
    const seen = new Set<string>();
    for (const c of cats) {
      const { body, doc } = await get(ctx, `https://rss.arxiv.org/rss/${c}`, 'application/rss+xml, application/xml;q=0.9, */*;q=0.5');
      documents.push(doc);
      const list = fromArxivFeed(body, c);
      let n = 0;
      for (const f of list) { const it = item(f); if (it.key && seen.has(it.key)) continue; if (it.key) seen.add(it.key); if (items.length < max) { items.push(it); n++; } }
      notes.push(`${c}: ${list.length} listed, ${n} new to this run`);
    }
    return { items, documents, notes };
  },
};

registerConnector(openAlexConnector);
registerConnector(arxivListingConnector);
