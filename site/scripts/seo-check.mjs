// The SEO build gate (docs/SEO-ARCHITECTURE.md §2.2, §2.5, WP-1). Reads the BUILT site and fails the build (exit 1) on
// an SEO error. Run last in the website build, after seo-sitemaps.mjs, seo-redirects.mjs and og-images.mjs.
//
//   node scripts/seo-check.mjs [distDir] [--json report.json]
//
// Errors (on indexable pages: no robots noindex):
//   title-missing, title-duplicate, description-missing, description-duplicate, h1-count (exactly one H1),
//   canonical-missing, canonical-multiple, canonical-mismatch (must be https://aipolicy.ai + the page's own path),
//   thin-page (a page rendered from data, i.e. stating <meta name="aip:sitemap"> with one of the groups countries, laws, incidents, observatories, register, research — with fewer
//   than 120 words of record content), og-image-missing (a generated sharing card that is not in the build).
// Errors (on every page): image-alt-missing (an <img> without alt; alt="" is a decorative image and allowed),
//   jsonld-invalid (unparsable, or without @context/@type, or a required property of its type missing),
//   link-broken (an internal link to an address that is neither a page/file of the build nor a redirect),
//   link-to-redirect (an internal link to a redirect source: link the target instead).
// Errors (on the sitemaps and robots.txt): sitemap-noindex (a sitemap lists a noindex page), sitemap-missing (lists an
//   address with no page), sitemap-canonical (lists a page whose canonical is elsewhere), sitemap-robots (lists an address
//   robots.txt closes), sitemap-index (index entry without its file), robots-sitemap (robots.txt does not name the index),
//   redirect-chain, redirect-target-missing.
//
// WP-4..WP-8 rules (24 Nov 2026; docs/SEO-ARCHITECTURE.md Part 5):
//   meta-social (indexable pages): og:title, og:url = canonical, og:site_name, og:locale, twitter:card, twitter:title, and
//     og:description / twitter:description whenever there is a meta description; html lang="en".
//   robots-invalid: a robots value with an unknown token, or "nofollow" on a page of the site (built pages keep their
//     links followable); sitemap-group-noindex: a noindex page that still states a sitemap group; lastmod-invalid.
//   hreflang-invalid: an hreflang link to a page that is not in the build, or without x-default (none are written today:
//     every page is English only).
//   jsonld-link (every page): an aipolicy.ai address in JSON-LD (url, item, @id base, mainEntityOfPage) that is not a page
//     of the build; jsonld-page: WebPage.url / mainEntityOfPage / the breadcrumb's last item not the page's own address,
//     or a breadcrumb name the page does not show; jsonld-forbidden: wording or types the content rules forbid in
//     structured data ("peer-reviewed", "countries tracked", "registry is live"…, Person, Review, AggregateRating, sameAs);
//     jsonld-legislation: Legislation on a page whose record is not verified (the page's data-outcome);
//     jsonld-dataset: Dataset without its licence or creator, or on the Bias Registry.
//   bias-registry-record: a built page for an individual Bias Registry report (never allowed).
//   eligibility (with the API's SEO manifest: read like seo-redirects.mjs, or --manifest <file>): an eligible item whose
//     static page is missing, noindex or not in a sitemap; a noindex item that is indexable; a static record page that the
//     manifest does not list; without a manifest, an indexable country profile (it may be empty: WP-5 rule).
//   Warnings: img-size-missing (an <img> without width and height: layout shift risk).
//   --app: the app build (PUBLIC_APP=1): page and JSON-LD rules only (it has no sitemaps, robots.txt or redirects by design).
//
// Known items (scripts/seo-known-issues.json): existing duplicates and gaps whose fix is visible text, which waits for the
// owner's approval pack (D2, "Never change site copy without asking me first"). Exactly those items are reported as
// warnings; any other occurrence of the same rule is an error. A known item that no longer occurs is reported, so the
// list only shrinks.
import fs from 'node:fs';
import path from 'node:path';
import { SITE, RECORD_GROUPS, GROUPS, distOf, siteDir, readPages, readRedirects, resolveInBuild, robotsBlocked, robotsRules } from './seo-lib.mjs';

const args = process.argv.slice(2);
const jsonAt = args.indexOf('--json');
const jsonOut = jsonAt >= 0 ? args[jsonAt + 1] : null;
const manAt = args.indexOf('--manifest');
const manifestFile = manAt >= 0 ? args[manAt + 1] : null;
const appMode = args.includes('--app');
const distArg = args.find((a, i) => !a.startsWith('--') && !(jsonAt >= 0 && i === jsonAt + 1) && !(manAt >= 0 && i === manAt + 1));
const dist = distOf(distArg);
if (!fs.existsSync(dist)) { console.error(`${dist} not found — run the build first`); process.exit(1); }
export const MIN_RECORD_WORDS = 120;

const known = JSON.parse(fs.readFileSync(new URL('./seo-known-issues.json', import.meta.url), 'utf8')).items ?? [];
const knownKey = (rule, subject) => `${rule}|${subject}`;
const knownSet = new Map(known.map((k) => [knownKey(k.rule, k.subject), k]));
// Known patterns: a rule on a class of pages (e.g. every record page of a template whose description is in the approval
// pack). A finding is known when its page — or, for a duplicate, every page that shares the text — matches `path`.
const patterns = (JSON.parse(fs.readFileSync(new URL('./seo-known-issues.json', import.meta.url), 'utf8')).patterns ?? []).map((x) => ({ ...x, re: new RegExp(x.path) }));
const seenPattern = new Set();
const seenKnown = new Set();
const errors = [], warnings = [];
/** One finding. `subject` identifies it for the known-items list (a page path, or the duplicated text). */
const report = (rule, subject, detail, paths = null) => {
  const ps = paths ?? (subject.startsWith('/') ? [subject] : []);
  const pat = ps.length ? patterns.find((x) => x.rule === rule && ps.every((q) => x.re.test(q))) : null;
  if (pat) { seenPattern.add(pat); warnings.push({ rule, subject, detail, known: pat.reason }); return; }
  const k = knownSet.get(knownKey(rule, subject));
  if (k) { seenKnown.add(knownKey(rule, subject)); warnings.push({ rule, subject, detail, known: k.reason }); }
  else errors.push({ rule, subject, detail });
};
const warn = (rule, subject, detail) => warnings.push({ rule, subject, detail });

const pages = readPages(dist);
const byPath = new Map(pages.map((p) => [p.path, p]));
const addressable = pages.filter((p) => p.path.endsWith('/'));
const indexable = addressable.filter((p) => !p.noindex);
const robotsFile = path.join(dist, 'robots.txt');
const robotsText = fs.existsSync(robotsFile) ? fs.readFileSync(robotsFile, 'utf8') : '';
const rules = robotsRules(robotsText);

// ------------------------------------------------------------------ redirects (built _redirects + netlify.toml)
const redirects = appMode ? [] : readRedirects(path.join(dist, '_redirects'));
const tomlFile = path.resolve(siteDir, '../netlify.toml');   // Netlify's base is site/; the file is at the repository root
const tomlSources = fs.existsSync(tomlFile) ? [...fs.readFileSync(tomlFile, 'utf8').matchAll(/^\s*from\s*=\s*"([^"]+)"/gm)].map((m) => m[1]).filter((f) => f.startsWith('/')) : [];
const norm = (p) => (p.endsWith('/') || /\.[a-z0-9]+$/i.test(p) || p.endsWith('*') ? p : `${p}/`);
const redirectMatch = (p) => [...redirects.filter((r) => !r.query.length).map((r) => r.from), ...tomlSources].some((from) => {
  if (from.endsWith('/*')) return p.startsWith(from.slice(0, -1)) || p === from.slice(0, -2) || p === from.slice(0, -1);
  return norm(from) === norm(p);
});
for (const r of redirects) {
  if (!r.to || !r.to.startsWith('/')) continue;
  const target = r.to.replace(/:splat.*$/, '').split(/[?#]/)[0];
  if (r.to.includes(':splat')) { if (!resolveInBuild(dist, target)) report('redirect-target-missing', r.from, `${r.from} → ${r.to}`); continue; }
  if (!resolveInBuild(dist, target)) report('redirect-target-missing', r.from, `${r.from} → ${r.to}`);
  if (!r.to.includes('?') && redirects.some((x) => !x.query.length && norm(x.from) === norm(target))) report('redirect-chain', r.from, `${r.from} → ${r.to} is itself redirected`);
}

// ------------------------------------------------------------------ page checks
// og-images.mjs writes into site/dist only; a build into another folder has no cards to check.
const hasOg = fs.existsSync(path.join(dist, 'og'));
if (!hasOg) console.warn('! no og/ folder in this build: sharing cards not checked');
const dupes = (field) => {
  const m = new Map();
  for (const p of indexable) { const v = p[field]; if (!v) continue; if (!m.has(v)) m.set(v, []); m.get(v).push(p.path); }
  return [...m].filter(([, ps]) => ps.length > 1);
};
for (const p of indexable) {
  const url = SITE + p.path;
  if (!p.title) report('title-missing', p.path, 'no <title>');
  if (!p.description) report('description-missing', p.path, 'no meta description');
  if (p.h1 !== 1) report('h1-count', p.path, `${p.h1} H1 elements`);
  if (!p.canonicals.length) report('canonical-missing', p.path, 'no rel=canonical');
  else if (p.canonicals.length > 1) report('canonical-multiple', p.path, `${p.canonicals.length} canonicals`);
  else if (p.canonical !== url) report('canonical-mismatch', p.path, `canonical ${p.canonical}`);
  // The thin-page guard applies to pages rendered from data, which state their group (<meta name="aip:sitemap">, written
  // from the API's eligibility decision, WP-4/WP-5). Today's country pages are client-rendered shells (audit issue 3); they
  // become data pages in WP-5 and are then checked here.
  const group = GROUPS.includes(p.group) ? p.group : null;
  if (group && RECORD_GROUPS.has(group) && p.words < MIN_RECORD_WORDS) report('thin-page', p.path, `${p.words} words of record content (minimum ${MIN_RECORD_WORDS}, group ${group})`);
  if (hasOg && p.ogImage?.startsWith(`${SITE}/og/`) && !fs.existsSync(path.join(dist, p.ogImage.slice(SITE.length)))) report('og-image-missing', p.path, p.ogImage);
}
for (const [title, ps] of dupes('title')) report('title-duplicate', title, ps.join(', '), ps);
for (const [d, ps] of dupes('description')) report('description-duplicate', d, ps.join(', '), ps);

const REQUIRED = { NewsArticle: ['headline', 'datePublished'], Article: ['headline'], ScholarlyArticle: ['headline'], Organization: ['name', 'url'], WebSite: ['name', 'url'],
  BreadcrumbList: ['itemListElement'], Dataset: ['name', 'description'], WebPage: ['name'], CollectionPage: ['name'], Legislation: ['name'], Report: ['name'] };
const linkBroken = new Map();
for (const p of pages) {
  for (const img of p.images) if (img.alt == null) report('image-alt-missing', p.path, `<img src="${img.src}"> has no alt`);
  for (const raw of p.jsonld) {
    let data;
    try { data = JSON.parse(raw); } catch (e) { report('jsonld-invalid', p.path, `unparsable: ${e.message}`); continue; }
    for (const item of [data].flat()) {
      if (!item || typeof item !== 'object') { report('jsonld-invalid', p.path, 'not an object'); continue; }
      if (!item['@context']) report('jsonld-invalid', p.path, 'no @context');
      for (const node of item['@graph'] ?? [item]) {
        const types = [node['@type']].flat().filter(Boolean);
        if (!types.length) { report('jsonld-invalid', p.path, 'a node without @type'); continue; }
        for (const t of types) for (const req of REQUIRED[t] ?? []) if (node[req] == null || node[req] === '') report('jsonld-invalid', p.path, `${t} without ${req}`);
      }
    }
  }
  for (const href of p.links) {
    let u;
    try { u = new URL(href, SITE + p.path); } catch { continue; }
    if (u.origin !== SITE || !/^https?:$/.test(u.protocol) || href.startsWith('#')) continue;
    if (/^\/(v1|v2|admin)\//.test(u.pathname)) continue;   // API addresses (same-origin only in local previews)
    const target = u.pathname;
    if (redirectMatch(target)) { if (!byPath.has(target)) report('link-to-redirect', target, `linked from ${p.path}`); continue; }
    if (!resolveInBuild(dist, target)) { if (!linkBroken.has(target)) linkBroken.set(target, []); linkBroken.get(target).push(p.path); }
  }
}
for (const [target, from] of linkBroken) report('link-broken', target, `linked from ${from.slice(0, 5).join(', ')}${from.length > 5 ? ` and ${from.length - 5} more` : ''}`);

// ------------------------------------------------------------------ sitemaps and robots.txt
const indexFile = path.join(dist, 'sitemap-index.xml');
const listedUrls = [];
if (appMode) { /* the app has no sitemaps by design */ }
else if (!fs.existsSync(indexFile)) report('sitemap-index', '/sitemap-index.xml', 'missing (run seo-sitemaps.mjs)');
else {
  for (const m of fs.readFileSync(indexFile, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)) {
    const loc = m[1].replace(/&amp;/g, '&');
    const file = loc.startsWith(SITE) ? path.join(dist, loc.slice(SITE.length)) : null;
    if (!file || !fs.existsSync(file)) { report('sitemap-index', loc, 'listed in the index, file missing'); continue; }
    for (const u of fs.readFileSync(file, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)) listedUrls.push({ url: u[1].replace(/&amp;/g, '&'), in: loc });
  }
}
for (const { url, in: file } of listedUrls) {
  const p = url.startsWith(SITE) ? byPath.get(url.slice(SITE.length)) : null;
  if (!p) { report('sitemap-missing', url, `in ${file}`); continue; }
  if (p.noindex) report('sitemap-noindex', url, `in ${file}`);
  if (p.canonical !== url) report('sitemap-canonical', url, `canonical ${p.canonical}`);
  if (robotsBlocked(rules, p.path)) report('sitemap-robots', url, 'closed by robots.txt');
}
const listedSet = new Set(listedUrls.map((u) => u.url));
const unlisted = indexable.filter((p) => !listedSet.has(SITE + p.path) && p.canonical === SITE + p.path && !robotsBlocked(rules, p.path));
if (!appMode) {
  for (const p of unlisted) warn('sitemap-unlisted', p.path, 'indexable but in no sitemap');
  if (!/^\s*sitemap:\s*https:\/\/aipolicy\.ai\/sitemap-index\.xml\s*$/im.test(robotsText)) report('robots-sitemap', '/robots.txt', 'does not name https://aipolicy.ai/sitemap-index.xml');
  for (const p of indexable) if (robotsBlocked(rules, p.path)) warn('robots-blocks-indexable', p.path, 'indexable page closed by robots.txt (its noindex cannot be read either)');
}

// ------------------------------------------------------------------ WP-4..WP-8 rules
/** The addresses of the static record pages (WP-5). */
const STATIC_RECORD = /^\/(registry\/incident-map\/case|intelligence-hub\/record|intelligence-hub\/institution|intelligence-hub\/sector|intelligence-hub\/algorithm-register\/country|(enforcement|impact-assessments|evaluations|standards-implementation|accountability)\/record|governance-implementation\/(indicator|jurisdiction)|research\/output)\/[^/]+\/$/;
const ROBOTS_TOKENS = new Set(['index', 'noindex', 'follow', 'nofollow', 'none', 'noarchive', 'nosnippet', 'noimageindex', 'max-snippet:-1', 'max-image-preview:large', 'max-video-preview:-1']);
for (const p of addressable) {
  const tokens = p.robots ? p.robots.split(',').map((t) => t.trim()).filter(Boolean) : [];
  for (const t of tokens) if (!ROBOTS_TOKENS.has(t)) report('robots-invalid', p.path, `unknown robots token "${t}"`);
  if (tokens.includes('nofollow') || tokens.includes('none')) report('robots-invalid', p.path, 'nofollow on a page of the site: its links must stay followable');
  if (p.noindex && p.group) report('sitemap-group-noindex', p.path, `noindex page states sitemap group ${p.group}`);
  if (p.lastmod && Number.isNaN(Date.parse(p.lastmod))) report('lastmod-invalid', p.path, `aip:lastmod "${p.lastmod}"`);
  for (const h of p.hreflangs) {
    let u = null; try { u = new URL(h.href, SITE); } catch { /* reported below */ }
    if (!u || u.origin !== SITE || !resolveInBuild(dist, u.pathname)) report('hreflang-invalid', p.path, `hreflang ${h.lang} → ${h.href} is not a page of the build`);
  }
  if (p.hreflangs.length && !p.hreflangs.some((h) => h.lang === 'x-default')) report('hreflang-invalid', p.path, 'hreflang links without x-default');
  for (const img of p.images) if (!img.width || !img.height) warn('img-size-missing', p.path, `<img src="${img.src}"> without width/height`);
}
for (const p of indexable) {
  const m = p.meta, url = SITE + p.path;
  const missing = ['og:title', 'og:url', 'og:site_name', 'og:locale', 'twitter:card', 'twitter:title'].filter((k) => !m[k]);
  if (p.description) for (const k of ['og:description', 'twitter:description']) if (!m[k]) missing.push(k);
  if (missing.length) report('meta-social', p.path, `missing ${missing.join(', ')}`);
  if (m['og:url'] && m['og:url'] !== url) report('meta-social', p.path, `og:url ${m['og:url']} is not the page's address`);
  if (p.htmlLang !== 'en') report('meta-social', p.path, `html lang "${p.htmlLang}" (expected "en")`);
}
// Structured data: links into the build, the page's own address, visible breadcrumb names, forbidden claims.
const FORBIDDEN = [
  [/\bpeer[- ]reviewed\b/i, '"peer-reviewed" (only as intent: "built for peer review")'],
  [/\bcountries tracked\b/i, '"countries tracked" (scope: "jurisdictions in scope")'],
  [/\b(registry|bias registry) is (live|operating|open)\b/i, 'the Bias Registry is not live'],
  [/\badvisory board (is|has been) (seated|appointed)\b/i, 'the advisory board is not seated'],
  [/\bcertif(y|ies|ied) (developers|systems)\b/i, 'Advisory certifies no developer whose systems Research examines'],
];
const FORBIDDEN_TYPES = new Set(['Person', 'ProfilePage', 'Review', 'AggregateRating', 'Rating', 'ClaimReview', 'Event']);
const walkLd = (x, fn, key = null) => { if (Array.isArray(x)) { for (const y of x) walkLd(y, fn, key); return; } if (x && typeof x === 'object') { fn(x); for (const [k, v] of Object.entries(x)) walkLd(v, fn, k); } };
const pageFor = (u) => { try { const x = new URL(u); return x.origin === SITE ? x.pathname : null; } catch { return null; } };
const VERIFIED_OUTCOMES = ['verified_primary', 'verified_multiple'];
for (const p of pages) {
  const url = SITE + p.path;
  for (const raw of p.jsonld) {
    let data; try { data = JSON.parse(raw); } catch { continue; }
    const nodes = [data].flat().flatMap((x) => x?.['@graph'] ?? [x]);
    // The wording rules apply to what aipolicy says about itself: every node on a page that is not a record, and the
    // Organization, WebSite and Dataset nodes everywhere. A record's own sourced text (e.g. a case summary that cites
    // "a peer-reviewed study") is the record's content, shown on the page with its source.
    const ownVoice = STATIC_RECORD.test(p.path) || /^\/intelligence-hub\/countries\/[^/]+\/$/.test(p.path) || /^\/news\/[^/]+\/$/.test(p.path)
      ? nodes.filter((n) => [n?.['@type']].flat().some((t) => ['Organization', 'WebSite', 'Dataset'].includes(t))) : nodes;
    const text = JSON.stringify(ownVoice);
    for (const [re, why] of FORBIDDEN) if (re.test(text)) report('jsonld-forbidden', p.path, why);
    walkLd(nodes, (n) => {
      for (const t of [n['@type']].flat().filter(Boolean)) if (FORBIDDEN_TYPES.has(t)) report('jsonld-forbidden', p.path, `type ${t} (no people, reviews, ratings or events in structured data)`);
      if (n.sameAs) report('jsonld-forbidden', p.path, 'sameAs (no profiles are listed until the owner names real ones)');
      for (const k of ['url', 'item', 'mainEntityOfPage']) {
        const v = typeof n[k] === 'string' ? n[k] : null;
        const q = v && pageFor(v);
        if (q && !/^\/search\/$/.test(q) && !resolveInBuild(dist, q.split('#')[0])) report('jsonld-link', p.path, `${k} ${v} is not a page of the build`);
      }
      if (typeof n['@id'] === 'string') { const q = pageFor(n['@id'].split('#')[0]); if (q && !resolveInBuild(dist, q)) report('jsonld-link', p.path, `@id ${n['@id']} is not a page of the build`); }
    });
    for (const n of nodes) {
      const types = [n?.['@type']].flat();
      if ((types.includes('WebPage') || types.includes('CollectionPage')) && n.url && n.url !== url) report('jsonld-page', p.path, `WebPage url ${n.url}`);
      if (n?.mainEntityOfPage && typeof n.mainEntityOfPage === 'string' && n.mainEntityOfPage !== url) report('jsonld-page', p.path, `mainEntityOfPage ${n.mainEntityOfPage}`);
      if (types.includes('BreadcrumbList')) {
        const items = n.itemListElement ?? [];
        const last = items.at(-1);
        if (last?.item && last.item !== url) report('jsonld-page', p.path, `breadcrumb ends at ${last.item}, not at this page`);
        for (const it of items) if (it.name && !p.bodyText.includes(it.name.replace(/…$/, '')) && !(p.title ?? '').includes(it.name.replace(/…$/, ''))) report('jsonld-page', p.path, `breadcrumb name "${it.name}" is not shown on the page`);
      }
      if (types.includes('Legislation')) {
        const outcome = /<article\b[^>]*\bdata-outcome="([^"]*)"/.exec(p.html)?.[1];
        if (!VERIFIED_OUTCOMES.includes(outcome)) report('jsonld-legislation', p.path, `Legislation on a record whose verification is "${outcome ?? 'not shown'}"`);
      }
      if (types.includes('Dataset')) {
        if (!n.license) report('jsonld-dataset', p.path, 'Dataset without license');
        if (!n.creator) report('jsonld-dataset', p.path, 'Dataset without creator');
        if (/^\/registry\/$/.test(p.path)) report('jsonld-dataset', p.path, 'Dataset markup on the Bias Registry (it publishes no data)');
      }
    }
  }
  // The Bias Registry's reports are never pages (only its aggregate pages are).
  if (/^\/registry\/(report|reports|case|record|entry)\/[^/]+\//.test(p.path)) report('bias-registry-record', p.path, 'a page for an individual Bias Registry report');
}

// Eligibility (the API's decision, GET /v1/seo/manifest).
async function readManifest() {
  if (manifestFile) return JSON.parse(fs.readFileSync(path.resolve(manifestFile), 'utf8'));
  if (appMode) return null;
  const { loadEnv } = await import('vite');
  const env = loadEnv('production', siteDir, 'PUBLIC_');
  const base = process.env.SEO_BUILD_API ?? process.env.NEWS_BUILD_API ?? process.env.PUBLIC_API_BASE ?? env.PUBLIC_API_BASE;
  if (!base || base === 'same-origin') return null;
  try { const r = await fetch(`${base.replace(/\/$/, '')}/v1/seo/manifest`, { signal: AbortSignal.timeout(20000) }); return r.ok ? await r.json() : null; } catch { return null; }
}
const manifest = await readManifest();
if (manifest?.datasets) {
  const inManifest = new Set();
  for (const d of Object.values(manifest.datasets)) {
    if (!d.path_template) continue;
    const at = (key) => d.path_template.replace('{key}', encodeURIComponent(key));
    for (const it of d.eligible ?? []) {
      const q = at(it.key); inManifest.add(q);
      const pg = byPath.get(q);
      if (!pg) { if (d.dataset !== 'news') warn('eligible-not-built', q, `${d.dataset} ${it.id}: eligible, no static page in this build (its feed answer was not 200, or the route is not built yet)`); continue; }
      if (pg.noindex) { if (/aip:thin/.test(pg.html)) warn('eligible-held-thin', q, `${d.dataset} ${it.id}: held back by the thin-page guard`); else report('eligibility', q, `${d.dataset} ${it.id}: eligible but the page is noindex`); continue; }
      if (!appMode && !listedSet.has(SITE + q)) report('eligibility', q, `${d.dataset} ${it.id}: eligible but in no sitemap`);
    }
    for (const it of d.noindex ?? []) {
      const q = at(it.key); inManifest.add(q);
      const pg = byPath.get(q);
      if (pg && !pg.noindex) report('eligibility', q, `${d.dataset} ${it.id}: not eligible (${(it.reasons ?? []).join(', ')}) but the page is indexable`);
    }
  }
  for (const p of addressable) if (STATIC_RECORD.test(p.path) && !inManifest.has(p.path)) report('eligibility', p.path, 'a static record page the SEO manifest does not list');
} else {
  warn('eligibility-unchecked', '(manifest)', 'no SEO manifest readable: record eligibility not cross-checked');
  for (const p of indexable) if (/^\/intelligence-hub\/countries\/[^/]+\/$/.test(p.path)) report('eligibility', p.path, 'an indexable country profile in a build without the SEO manifest (it may be empty)');
  for (const p of addressable) if (STATIC_RECORD.test(p.path)) report('eligibility', p.path, 'a static record page in a build without the SEO manifest');
}

if (manifest) for (const x of patterns) if (!seenPattern.has(x)) warn('known-pattern-unused', `${x.rule}: ${x.path}`, 'no page matches it in this build (remove it once its approval-pack item is applied)');
for (const k of known) if (!seenKnown.has(knownKey(k.rule, k.subject))) warn('known-item-resolved', `${k.rule}: ${k.subject}`, 'no longer occurs: remove it from scripts/seo-known-issues.json');

// ------------------------------------------------------------------ report
const summary = { pages: pages.length, indexable: indexable.length, noindex: addressable.length - indexable.length, sitemap_urls: listedUrls.length, redirects: redirects.length, errors: errors.length, warnings: warnings.length };
if (jsonOut) fs.writeFileSync(path.resolve(jsonOut), JSON.stringify({ summary, errors, warnings }, null, 2));
const byRule = (list) => Object.entries(list.reduce((a, x) => ((a[x.rule] = (a[x.rule] ?? 0) + 1), a), {})).map(([r, n]) => `${r} ${n}`).join(', ');
for (const w of warnings) console.warn(`! ${w.rule}  ${w.subject.slice(0, 140)}${w.detail ? `  — ${w.detail.slice(0, 200)}` : ''}${w.known ? '  [known: approval pack]' : ''}`);
for (const e of errors) console.error(`✗ ${e.rule}  ${e.subject.slice(0, 140)}${e.detail ? `  — ${e.detail.slice(0, 200)}` : ''}`);
console.log(`${errors.length ? '✗' : '✓'} SEO check: ${summary.pages} pages (${summary.indexable} indexable, ${summary.noindex} noindex), ${summary.sitemap_urls} sitemap URLs, ${summary.redirects} redirects; ` +
  `${errors.length} error(s)${errors.length ? ` [${byRule(errors)}]` : ''}, ${warnings.length} warning(s)${warnings.length ? ` [${byRule(warnings)}]` : ''}`);
process.exit(errors.length ? 1 : 0);
