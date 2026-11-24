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
const distArg = args.find((a, i) => !a.startsWith('--') && !(jsonAt >= 0 && i === jsonAt + 1));
const dist = distOf(distArg);
if (!fs.existsSync(dist)) { console.error(`${dist} not found — run the build first`); process.exit(1); }
export const MIN_RECORD_WORDS = 120;

const known = JSON.parse(fs.readFileSync(new URL('./seo-known-issues.json', import.meta.url), 'utf8')).items ?? [];
const knownKey = (rule, subject) => `${rule}|${subject}`;
const knownSet = new Map(known.map((k) => [knownKey(k.rule, k.subject), k]));
const seenKnown = new Set();
const errors = [], warnings = [];
/** One finding. `subject` identifies it for the known-items list (a page path, or the duplicated text). */
const report = (rule, subject, detail) => {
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
const redirects = readRedirects(path.join(dist, '_redirects'));
const tomlFile = path.resolve(siteDir, '../netlify.toml');   // Netlify's base is site/; the file is at the repository root
const tomlSources = fs.existsSync(tomlFile) ? [...fs.readFileSync(tomlFile, 'utf8').matchAll(/^\s*from\s*=\s*"([^"]+)"/gm)].map((m) => m[1]).filter((f) => f.startsWith('/')) : [];
const norm = (p) => (p.endsWith('/') || /\.[a-z0-9]+$/i.test(p) || p.endsWith('*') ? p : `${p}/`);
const redirectMatch = (p) => [...redirects.filter((r) => !r.query.length).map((r) => r.from), ...tomlSources].some((from) => {
  if (from.endsWith('/*')) return p.startsWith(from.slice(0, -1)) || p === from.slice(0, -2) || p === from.slice(0, -1);
  return norm(from) === norm(p);
});
for (const r of redirects) {
  if (!r.to || !r.to.startsWith('/')) continue;
  const target = r.to.replace(/:splat.*$/, '').split('?')[0];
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
for (const [title, ps] of dupes('title')) report('title-duplicate', title, ps.join(', '));
for (const [d, ps] of dupes('description')) report('description-duplicate', d, ps.join(', '));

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
if (!fs.existsSync(indexFile)) report('sitemap-index', '/sitemap-index.xml', 'missing (run seo-sitemaps.mjs)');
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
for (const p of unlisted) warn('sitemap-unlisted', p.path, 'indexable but in no sitemap');
if (!/^\s*sitemap:\s*https:\/\/aipolicy\.ai\/sitemap-index\.xml\s*$/im.test(robotsText)) report('robots-sitemap', '/robots.txt', 'does not name https://aipolicy.ai/sitemap-index.xml');
for (const p of indexable) if (robotsBlocked(rules, p.path)) warn('robots-blocks-indexable', p.path, 'indexable page closed by robots.txt (its noindex cannot be read either)');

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
