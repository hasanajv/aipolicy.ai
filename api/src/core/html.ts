// Text and link extraction from HTML, shared by every collector (moved here from news/web.ts and intel/fetch.ts in
// M4.3 without changes; those files re-export it). Pure functions, no network.

export const MAX_TEXT = 400_000;

export const decodeEntities = (s: string) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
/** Tags removed, entities decoded, white space collapsed. */
export const cleanText = (s: string) => decodeEntities(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

/** The article's own text: JSON-LD articleBody if present, else the page's paragraphs. Capped at 12,000 characters. */
export function articleText(html: string): string {
  for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const walk = (v: any): string | null => {
        if (!v || typeof v !== 'object') return null;
        if (typeof v.articleBody === 'string' && v.articleBody.length > 200) return v.articleBody;
        for (const x of Array.isArray(v) ? v : Object.values(v)) { const r = walk(x); if (r) return r; }
        return null;
      };
      const body = walk(JSON.parse(m[1]!));
      if (body) return cleanText(body).slice(0, 12_000);
    } catch { /* not JSON */ }
  }
  const main = html.replace(/<(script|style|noscript|svg|nav|footer|header|aside|form|figure)\b[\s\S]*?<\/\1>/gi, ' ');
  const paras = [...main.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map((m) => cleanText(m[1]!)).filter((p) => p.length > 40);
  return paras.join('\n\n').slice(0, 12_000);
}

/** Text of the page's <title>, for listing items without a better headline. */
export const pageTitle = (html: string) => cleanText(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? '');

/** Visible text of an official page: headings, paragraphs, list items and table cells, in order. */
export function pageText(html: string): string {
  const main = (/<main\b[\s\S]*?<\/main>/i.exec(html)?.[0] ?? /<article\b[\s\S]*?<\/article>/i.exec(html)?.[0] ?? html)
    .replace(/<(script|style|noscript|svg|nav|footer|header|form|template)\b[\s\S]*?<\/\1>/gi, ' ');
  const blocks = [...main.matchAll(/<(h[1-6]|p|li|td|th|dd|dt|blockquote|pre)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map((m) => cleanText(m[2]!)).filter((t) => t.length > 1);
  const text = blocks.join('\n');
  return (text.length > 200 ? text : articleText(html) || cleanText(main)).slice(0, MAX_TEXT);
}

// ------------------------------------------------------------------ URLs
const TRACKING = /^(utm_|fbclid|gclid|mc_|ref$|ref_|_hs|igshid|spm|cmpid)/i;
/** Canonical form for de-duplication: no fragment, no tracking parameters, no trailing slash, lower-case host, no www. */
export function canonical(raw: string, base?: string): string | null {
  try {
    const u = new URL(raw.trim(), base);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    u.hash = '';
    u.hostname = u.hostname.toLowerCase().replace(/^www\./, '');
    for (const k of [...u.searchParams.keys()]) if (TRACKING.test(k)) u.searchParams.delete(k);
    u.searchParams.sort();
    if (u.pathname.length > 1 && u.pathname.endsWith('/')) u.pathname = u.pathname.replace(/\/+$/, '');
    return u.toString().replace(/^http:\/\//, 'https://');
  } catch { return null; }
}
export const domainOf = (url: string) => { try { return new URL(url).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; } };

export function isPdf(mime: string, url: string, body?: Buffer) {
  return mime === 'application/pdf' || /\.pdf($|\?)/i.test(url) || (!!body && body.subarray(0, 5).toString() === '%PDF-');
}

const LANG_SEG = /^\/([a-z]{2,3}(?:[-_][a-z]{2})?)(\/|$)/i;
/** The same page in another language ("/en/x" ↔ "/de/x", or a <link rel="alternate" hreflang>): not a separate document. */
function languageAlternates(html: string, base: string): Set<string> {
  const out = new Set<string>();
  for (const m of html.matchAll(/<link\b[^>]*hreflang[^>]*>/gi)) { const h = /href\s*=\s*["']([^"']+)["']/i.exec(m[0])?.[1]; const c = h && canonical(decodeEntities(h), base); if (c) out.add(c); }
  return out;
}
export function sameDocumentOtherLanguage(url: string, base: string): boolean {
  try {
    const a = new URL(url), b = new URL(base);
    if (a.hostname.replace(/^www\./, '') !== b.hostname.replace(/^www\./, '')) return false;
    const la = LANG_SEG.exec(a.pathname), lb = LANG_SEG.exec(b.pathname);
    return !!la && !!lb && la[1]!.toLowerCase() !== lb[1]!.toLowerCase() && a.pathname.slice(la[0].length) === b.pathname.slice(lb[0].length);
  } catch { return false; }
}
const BOILERPLATE = /\/(tag|tags|category|author|authors|page|search|login|logout|register|subscribe|newsletter|about|about-us|contact|contacts|privacy|cookies?|legal-notice|imprint|accessibility|sitemap|help|faq|careers|jobs|rss|feed|share|print)(\/|$|\.)/i;
export const isBoilerplate = (url: string) => { try { const u = new URL(url); return BOILERPLATE.test(u.pathname) || /^(mailto|tel):/.test(url); } catch { return true; } };

export function links(html: string, base: string): { url: string; text: string }[] {
  const out: { url: string; text: string }[] = [], seen = new Set<string>();
  const alternates = languageAlternates(html, base);
  const self = canonical(base);
  if (self) seen.add(self);
  const body = html.replace(/<(script|style|noscript|svg)\b[\s\S]*?<\/\1>/gi, ' ');
  for (const m of body.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const href = /\bhref\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(m[1]!)?.slice(2).find((x) => x != null);
    if (!href || href.startsWith('#') || /^(mailto|tel|javascript|data):/i.test(href)) continue;
    const c = canonical(decodeEntities(href), base);
    if (!c || seen.has(c) || alternates.has(c) || sameDocumentOtherLanguage(c, base)) continue;
    seen.add(c);
    out.push({ url: c, text: cleanText(m[2]!).slice(0, 300) || cleanText(/\btitle\s*=\s*"([^"]*)"/i.exec(m[1]!)?.[1] ?? '') });
  }
  return out;
}

const metaContent = (html: string, re: RegExp) => html.match(re)?.[0].match(/content=["']([^"']+)["']/i)?.[1] ?? null;
/** The page's own publication date as YYYY-MM-DD (article metadata or a <time datetime>), or null. */
export function pageDateIso(html: string): string | null {
  const v = metaContent(html, /<meta[^>]+(?:property|name)=["'](?:article:published_time|dcterms\.date|DC\.date|dc\.date\.issued|citation_publication_date|date)["'][^>]*>/i)
    ?? /<time[^>]+datetime=["']([^"']+)["']/i.exec(html)?.[1] ?? null;
  const m = v && /(\d{4})-(\d{2})-(\d{2})/.exec(v);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}
/** The language the page declares on <html lang>, two or three letters, lower case. */
export const htmlLang = (html: string) => (/<html[^>]*\blang=["']?([a-z]{2,3})/i.exec(html)?.[1] ?? null)?.toLowerCase() ?? null;

/** Sitemap XML (urlset or sitemapindex) → URLs with last-modified dates. */
export function parseSitemap(xml: string): { url: string; lastmod: string | null; index: boolean }[] {
  const index = /<sitemapindex/i.test(xml);
  return [...xml.matchAll(/<(?:url|sitemap)>([\s\S]*?)<\/(?:url|sitemap)>/gi)].map((m) => ({
    url: decodeEntities(/<loc>\s*([\s\S]*?)\s*<\/loc>/i.exec(m[1]!)?.[1] ?? '').trim(),
    lastmod: /<lastmod>\s*([^<]+)<\/lastmod>/i.exec(m[1]!)?.[1]?.trim() ?? null, index,
  })).filter((x) => x.url);
}
