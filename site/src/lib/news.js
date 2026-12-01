// AIPolicy News on the site and in the app: API calls, links, images, dates, country names and on-device bookmarks.
// Everything here reads the public API (api/src/routes/news.ts), which serves only published articles.
import { on } from './features.js';
import { API_BASE, apiEnabled } from './api.js';
import { isApp } from './app-mode.js';
import U from '../content/news/ui.json';

export { apiEnabled };

/** Build-time API address: NEWS_BUILD_API (e.g. http://localhost:8787), else SEO_BUILD_API (the same API; lib/seo/build-data.js), or an absolute PUBLIC_API_BASE. */
function buildApi() {
  const env = typeof process !== 'undefined' ? process.env : {};
  const raw = env.NEWS_BUILD_API || env.SEO_BUILD_API || (import.meta.env.PUBLIC_API_BASE && import.meta.env.PUBLIC_API_BASE !== 'same-origin' ? import.meta.env.PUBLIC_API_BASE : '');
  return raw ? raw.replace(/\/$/, '') : '';
}
/** Fetch JSON at build time; null when the API is not reachable (the page then fills itself in the browser). */
// Everything visible is Live (owner, 1 Dec 2026): AIPolicy News articles and the Daily Briefing are written with AI and
// are not shown until AI-written content operates (content/features.json aiWriting). Until then every request for
// articles answers as if none were published, so each page falls back to its own no-article state (the daily top
// stories, chosen by rules without AI, on /news/). The digest (/v1/news/digest, /digests) is not affected.
// Design preview (lib/news-design-preview.js; PUBLIC_NEWS_DESIGN_PREVIEW=1, preview builds only, never production):
// the article pages and their navigation are built so the layout can be seen with the labelled sample articles.
export const designPreview = import.meta.env.PUBLIC_NEWS_DESIGN_PREVIEW === '1';
export const articlesShown = on('aiWriting') || designPreview;
/** True when a live answer has no article: a design-preview page then keeps its labelled samples (real articles replace them). */
export const noArticles = (d) => !d || d.none === true || ('lead' in d ? !d.lead : Array.isArray(d.items) ? !d.items.length : !d.headline);
const ARTICLE_PATH = /^\/v1\/news(\/?$|\?|\/(front|all|meta|briefing|briefings|article\/|[0-9a-f-]{36}$))/;
const NO_ARTICLES = (path) => {
  const p = path.split('?')[0];
  if (p === '/v1/news/front') return { lead: null, top: [], latest: [], breaking: [], sections: {}, regions: [], briefing: null, mostRead: null, generatedAt: new Date().toISOString() };
  if (p === '/v1/news/meta') return { categories: [], tags: [], regions: [], countries: [] };
  if (p.startsWith('/v1/news/briefing') || p.startsWith('/v1/news/article/') || /[0-9a-f-]{36}$/.test(p)) return null;
  return { items: [], next: null, total: 0 };
};
const hiddenArticles = (path) => !articlesShown && ARTICLE_PATH.test(path);

export async function buildFetch(path) {
  if (hiddenArticles(path)) return NO_ARTICLES(path);
  // The app never takes a news snapshot: its pages load news live, and a snapshot would change the app version
  // (and make every phone download an update) each time the website is rebuilt after news is published.
  if (isApp) return null;
  const base = buildApi();
  if (!base) return null;
  try {
    const r = await fetch(`${base}${path}`, { signal: AbortSignal.timeout(20000) });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

/** Browser fetch. Resolves to { ok, status, data }; never throws. */
export async function getJson(path) {
  if (hiddenArticles(path)) { const data = NO_ARTICLES(path); return data ? { ok: true, status: 200, data } : { ok: false, status: 404, data: null }; }
  if (!apiEnabled) return { ok: false, status: 0, data: null };
  try {
    const r = await fetch(`${API_BASE}${path}`, { credentials: 'omit', referrerPolicy: 'no-referrer' });
    let data = null; try { data = await r.json(); } catch {}
    return { ok: r.ok, status: r.status, data };
  } catch { return { ok: false, status: 0, data: null }; }
}

/** Where an article lives. In the app, articles open through the live article page (always current, works with saved copies offline). */
export const articleHref = (slug) => (isApp ? `/news/article/?slug=${encodeURIComponent(slug)}` : `/news/${slug}/`);
export const sectionHref = (slug) => `/news/section/${slug}/`;
export const regionHref = (slug) => `/news/region/${slug}/`;
export const categoryName = (slug, fallback) => fallback || U.categories.find((c) => c.slug === slug)?.name || slug;

// ------------------------------------------------------------------ images
const FORMATS = [['avif', 'image/avif'], ['webp', 'image/webp']];
/** <picture> sources for an approved image: AVIF, WebP and a JPEG fallback in every stored width. */
export function pictureSources(img, sizes) {
  const base = `${API_BASE}${img.src}`;
  const widths = (img.widths?.length ? img.widths : [960]).slice().sort((a, b) => a - b);
  const set = (fmt) => widths.map((w) => `${base}/${w}.${fmt} ${w}w`).join(', ');
  return {
    sources: FORMATS.map(([fmt, type]) => ({ type, srcset: set(fmt), sizes })),
    src: `${base}/${widths[Math.min(1, widths.length - 1)]}.jpeg`, srcset: set('jpeg'), sizes,
    largest: `${base}/${widths[widths.length - 1]}.jpeg`,
  };
}

// ------------------------------------------------------------------ dates and places
const fmtDay = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const fmtTime = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
export const longDate = (iso) => (iso ? fmtDay.format(new Date(iso)) : '');
export const dateTime = (iso) => (iso ? `${fmtDay.format(new Date(iso))}, ${fmtTime.format(new Date(iso))} UTC` : '');
/** "3 hours ago" for today's articles, the date otherwise. */
export function when(iso, now = Date.now()) {
  if (!iso) return '';
  const m = Math.round((now - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'Just now';
  if (m < 60) return `${m} min ago`;
  if (m < 24 * 60) { const h = Math.round(m / 60); return `${h} hour${h === 1 ? '' : 's'} ago`; }
  return fmtDay.format(new Date(iso));
}
let regionNames;
try { regionNames = new Intl.DisplayNames(['en'], { type: 'region' }); } catch { regionNames = null; }
export function countryName(code) {
  if (!code) return '';
  if (code === 'EU') return U.europeanUnion;
  if (code === 'INT') return U.international;
  try { return regionNames?.of(code === 'UK' ? 'GB' : code) ?? code; } catch { return code; }
}
export const placeLine = (codes = []) => codes.slice(0, 3).map(countryName).join(' · ');

// ------------------------------------------------------------------ bookmarks (this device only)
const KEY = 'aipolicy_news_saved';
export function savedList() {
  try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
export const isSaved = (slug) => savedList().some((x) => x.slug === slug);
/** Saves a card, and the full article when given, so it can be read again without a connection. */
export function toggleSaved(card, full) {
  const list = savedList();
  const i = list.findIndex((x) => x.slug === card.slug);
  if (i >= 0) list.splice(i, 1);
  else list.unshift({ slug: card.slug, headline: card.headline, subtitle: card.subtitle ?? null, category: card.category ?? null, publishedAt: card.publishedAt ?? null, savedAt: new Date().toISOString(), article: full ?? null });
  try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, 200))); } catch {}
  try { window.dispatchEvent(new CustomEvent('aipolicy-saved')); } catch {}
  return i < 0;
}
export const savedArticle = (slug) => savedList().find((x) => x.slug === slug)?.article ?? null;

/** Web Share where available, otherwise copy the link. Resolves to 'shared' | 'copied' | 'failed'. */
export async function share(title, url) {
  try { if (navigator.share) { await navigator.share({ title, url }); return 'shared'; } } catch (e) { if (e?.name === 'AbortError') return 'failed'; }
  try { await navigator.clipboard.writeText(url); return 'copied'; } catch { return 'failed'; }
}
