// Build-time data for the static record and country pages (docs/SEO-ARCHITECTURE.md §2.4, WP-5).
//
// The website never decides by itself what may be indexed: it reads the API's decision (GET /v1/seo/manifest,
// api/src/modules/seo/eligibility.ts) and the records' public payloads (GET /v1/seo/records/:dataset), which are the
// answers of the public detail endpoints themselves. So a static page can never show more than the live API: hidden
// sparse fields (api/src/modules/publishing/field-visibility.ts) are already left out of every payload, and a record
// that answers anything but 200 gets no page.
//
// Every fetch is made once per build (module-level promises; Astro renders all pages in one process).
//   * The app build (PUBLIC_APP=1) takes no snapshot: its pages stay the live query templates (an app version must not
//     change on every website rebuild).
//   * Without an API address (a local build), nothing is fetched: no static record pages are built and every country
//     profile is noindex (an unknown profile may be empty; it is never indexed on a guess).
//   * On a Netlify production build (CONTEXT=production) an unreadable manifest FAILS the build, so the last good deploy
//     stays live instead of a site whose record pages and sitemaps have silently disappeared.
import { isApp } from '../app-mode.js';

const env = typeof process !== 'undefined' ? process.env : {};
/** Build-time API address: SEO_BUILD_API, NEWS_BUILD_API (same API) or an absolute PUBLIC_API_BASE. */
function buildApi() {
  const pub = import.meta.env.PUBLIC_API_BASE;
  const raw = env.SEO_BUILD_API || env.NEWS_BUILD_API || (pub && pub !== 'same-origin' ? pub : '');
  return raw ? raw.replace(/\/$/, '') : '';
}
const production = () => env.CONTEXT === 'production' && !isApp;
const PAGE_SIZE = 50;
const cache = new Map();

async function getJson(path, { required = false } = {}) {
  const base = buildApi();
  if (isApp || !base) {
    if (required && production()) throw new Error(`SEO build data: no API address for ${path} on a production build (set PUBLIC_API_BASE)`);
    return null;
  }
  try {
    const r = await fetch(`${base}${path}`, { signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } catch (e) {
    if (required && production()) throw new Error(`SEO build data: ${path} could not be read (${e.message}); the production build stops so the last good deploy stays live`);
    console.warn(`! SEO build data: ${path} not read (${e.message})`);
    return null;
  }
}
const once = (key, fn) => { if (!cache.has(key)) cache.set(key, fn()); return cache.get(key); };

/** GET /v1/seo/manifest, or null (app build, no API). Fails a production build when unreadable. */
export const seoManifest = () => once('manifest', () => getJson('/v1/seo/manifest', { required: true }));

/** Any public GET at build time (e.g. /v1/datasets, /v1/intel/meta), cached; null when not readable. */
export const buildJson = (path) => once(`get:${path}`, () => getJson(path));

/**
 * Every built item of a dataset: { id, key, decision: 'eligible'|'noindex', lastmod, record } — only items whose public
 * detail endpoint answered 200 (a record that stopped being public between the manifest and the feed gets no page).
 */
export const seoRecords = (dataset) => once(`records:${dataset}`, async () => {
  const m = await seoManifest();
  const d = m?.datasets?.[dataset];
  if (!d || !d.path_template || (!d.eligible.length && !d.noindex.length)) return [];
  const out = [];
  for (let page = 1, pages = 1; page <= pages; page++) {
    const r = await getJson(`/v1/seo/records/${encodeURIComponent(dataset)}?page=${page}&pageSize=${PAGE_SIZE}`, { required: true });
    if (!r) break;
    pages = r.pages ?? 1;
    for (const it of r.items ?? []) if (it.status === 200 && it.record && /^[a-z0-9][a-z0-9._-]{0,160}$/.test(String(it.key))) out.push(it);
  }
  return out;
});

/** The decision for one item: 'eligible', 'noindex' or null (not in the manifest: no static page). */
export async function decisionOf(dataset, id) {
  const d = (await seoManifest())?.datasets?.[dataset];
  if (!d) return null;
  if (d.eligible.some((x) => x.id === id)) return 'eligible';
  if (d.noindex.some((x) => x.id === id)) return 'noindex';
  return null;
}

/** The static path of every built item of a dataset, by id: Map(id → '/…/<key>/'). Used for internal links (WP-6). */
export const staticPaths = (dataset) => once(`paths:${dataset}`, async () => {
  const d = (await seoManifest())?.datasets?.[dataset];
  const items = await seoRecords(dataset);
  return new Map(d?.path_template ? items.map((it) => [String(it.id), d.path_template.replace('{key}', encodeURIComponent(it.key))]) : []);
});

/** The item of a dataset with this key, or null. */
export async function itemByKey(dataset, key) {
  return (await seoRecords(dataset)).find((it) => it.key === key) ?? null;
}

/** robots value of a built page: eligible → indexable; anything else → "noindex, follow" (users can open it, links are followed). */
export const robotsFor = (decision) => (decision === 'eligible' ? null : 'noindex, follow');
