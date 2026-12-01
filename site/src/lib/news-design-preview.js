// DESIGN PREVIEW of AI Policy News (owner, 1 Dec 2026: "produce 5–6 news just for the sake of design; when the AI API
// is activated I will generate 5 a day"). Off unless the site is built with PUBLIC_NEWS_DESIGN_PREVIEW=1 — preview and
// artifact builds only, NEVER production (scripts/check-public-build.mjs fails a build that carries a sample without
// --design-preview). Then the news pages are built with the six sample articles of content/news-design-preview.json:
// real stories, written from the publishers' own pages for layout, each under the banner "Design preview — sample
// article written from the source for layout; …" and noindex. Nothing here touches a database or the API.
// Real articles win: a page uses the samples only where the API (when one is reachable at build) has no article, so
// the samples disappear by themselves once AI-written articles are published.
// Server side only (read with fs at build time, the pattern of news-digest-preview.js): with the flag off nothing is
// read, and the fixture is never part of a script bundle.
import fs from 'node:fs';
import U from '../content/news/ui.json';
import { buildFetch, designPreview } from './news.js';

export { designPreview };

let cache;
function fixture() {
  if (!designPreview) return null;
  if (cache) return cache;
  const file = process.env.NEWS_DESIGN_PREVIEW_FILE || new URL('../content/news-design-preview.json', import.meta.url);
  // A bundled build has no src/ beside it: fall back to the project folder the build runs in.
  const path = typeof file === 'string' || fs.existsSync(file) ? file : `${process.cwd()}/src/content/news-design-preview.json`;
  const d = JSON.parse(fs.readFileSync(path, 'utf8'));
  if (d.mode !== 'design_preview') throw new Error('The news design-preview file is not a design-preview fixture.');
  for (const a of d.articles) if (!/^sample-[a-z0-9-]+$/.test(a.slug)) throw new Error(`Design-preview sample "${a.slug}": the slug must start with "sample-".`);
  return (cache = d);
}

const catOf = (slug) => { const c = U.categories.find((x) => x.slug === slug); return c ? { slug: c.slug, name: c.name } : null; };
const readMin = (a) => Math.max(1, Math.round(a.words / 220));
const sample = (d) => ({ designPreview: true, banner: d.banner, bannerShort: d.bannerShort, byline: d.byline });
const byTime = (x, y) => (y.publishedAt ?? '').localeCompare(x.publishedAt ?? '');

function card(d, a) {
  const p = a.body[0] ?? '';
  return {
    id: a.slug, slug: a.slug, path: `/news/${a.slug}/`, headline: a.headline, subtitle: a.subtitle, category: catOf(a.category), tags: [],
    countries: a.countries, regions: a.regions, publishedAt: a.publishedAt, updatedAt: null, breaking: false,
    source: a.sources[0]?.publisher ?? null, sourcesCount: a.sources.length, readingMinutes: readMin(a), image: null,
    excerpt: p.length <= 320 ? p : `${p.slice(0, p.slice(0, 320).lastIndexOf(' ')).replace(/[\s,;:–-]+$/, '')}…`, ...sample(d),
  };
}
function article(d, a) {
  const all = [...d.articles].sort(byTime), i = all.indexOf(a);
  const link = (x) => (x ? { slug: x.slug, headline: x.headline, path: `/news/${x.slug}/` } : null);
  return {
    ...card(d, a), body: a.body, words: a.words, tags: [], corrections: [], eventDate: null,
    countries: a.countries.map((code) => ({ code, name: null })), regions: a.regions.map((slug) => ({ slug, name: U.regions[slug] ?? slug })),
    sources: a.sources.map(({ read, ...s }) => ({ ...s, titleEn: null, cited: true })),
    disclosure: null, related: d.articles.filter((x) => x !== a && (x.category === a.category || x.regions.some((r) => a.regions.includes(r)))).slice(0, 3).map((x) => card(d, x)),
    relatedIntelligence: { countries: [], records: [], developments: [] },   // none: the samples are not linked to Hub records
    prev: link(all[i + 1]), next: link(all[i - 1]),
  };
}
function briefing(d) {
  const b = d.briefing;
  return { day: b.day, headline: b.headline, intro: b.intro, ...sample(d), banner: d.bannerList,
    items: b.items.map((i) => { const a = d.articles.find((x) => x.rank === i.rank); return a ? { text: i.text, slug: a.slug, path: `/news/${a.slug}/`, headline: a.headline, category: a.category } : null; }).filter(Boolean) };
}

/** The sample answer to a public news API path (the shapes of api/src/routes/news.ts), or undefined when the path is not one of them. */
function sampleAnswer(d, path) {
  const [p, q = ''] = path.split('?'), params = new URLSearchParams(q);
  const ranked = [...d.articles].sort((x, y) => x.rank - y.rank), cards = ranked.map((a) => card(d, a));
  const mark = { ...sample(d), banner: d.bannerList };
  if (p === '/v1/news/front') {
    const sections = {};
    for (const c of U.categories) { const l = cards.filter((x) => x.category?.slug === c.slug); if (l.length) sections[c.slug] = l; }
    return { lead: cards[0], top: cards.slice(1, 6), latest: [...cards].sort(byTime), breaking: [], sections, categories: U.categories,
      regions: Object.entries(U.regions).map(([slug, name]) => ({ slug, name, count: cards.filter((x) => x.regions.includes(slug)).length })),
      briefing: briefing(d), mostRead: null, generatedAt: d.generatedAt, ...mark };
  }
  if (p === '/v1/news/all') return { items: ranked.map((a) => article(d, a)), ...mark };
  if (p === '/v1/news/briefing') return briefing(d);
  if (p === '/v1/news/briefings') return { items: [{ day: d.briefing.day, headline: d.briefing.headline }], ...mark };
  if (p === '/v1/news' || p === '/v1/news/') {
    const cat = params.get('category'), region = params.get('region');
    const items = cards.filter((x) => (!cat || x.category?.slug === cat) && (!region || x.regions.includes(region))).sort(byTime);
    return { items, next: null, total: items.length, pages: 1, ...mark };
  }
  return undefined;
}
const hasArticles = (path, r) => {
  if (!r) return false;
  const p = path.split('?')[0];
  if (p === '/v1/news/front') return !!r.lead;
  if (p === '/v1/news/briefing') return !!r.headline && !r.none;
  return Array.isArray(r.items) && r.items.length > 0;
};

/** buildFetch for the news pages: the API's answer when it has articles; otherwise, in a design-preview build only, the samples. */
export async function newsFetch(path) {
  const real = await buildFetch(path);
  const d = fixture();
  if (!d || hasArticles(path, real)) return real;
  const s = sampleAnswer(d, path);
  return s === undefined ? real : s;
}
/** The banner of a list page built from samples (null otherwise). */
export const sampleBanner = (data) => (data?.designPreview ? data.banner : null);
