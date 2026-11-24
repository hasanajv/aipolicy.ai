// Writes the sitemap index from the BUILT HTML (docs/SEO-ARCHITECTURE.md §2.5, WP-1). Replaces @astrojs/sitemap and its
// regex exclusion list: a page is listed only if it
//   * has no robots noindex,
//   * states a canonical equal to its own address (https://aipolicy.ai + its path),
//   * is not closed by robots.txt,
// so a noindex or private page can never reach a sitemap. Run after `astro build` (and drop-app-pages.mjs).
//
//   node scripts/seo-sitemaps.mjs [distDir]
//
// Output: /sitemap-index.xml → /sitemaps/<group>.xml (split into <group>-1.xml, <group>-2.xml … above CHUNK URLs) and
// /sitemaps/fingerprints.json (one fingerprint of each listed page's visible text, used for lastmod by the next build).
//
// lastmod, most specific first: <meta name="aip:lastmod"> (written from data), the page's JSON-LD dateModified /
// datePublished (news articles), else the time of the build in which the page's text last changed. For that, the
// previous deploy's fingerprints are read from SEO_PREVIOUS_FINGERPRINTS (a URL or a file), by default the live site's
// on a Netlify production build. If they cannot be read, pages without a stated date get no lastmod (never a guessed one);
// if the live site has none yet (first deploy, 404), the build time is used.
import fs from 'node:fs';
import path from 'node:path';
import { SITE, GROUPS, distOf, groupOfPath, jsonLdDate, readPages, robotsBlocked, robotsRules, xmlEscape } from './seo-lib.mjs';

export const CHUNK = 10000;
const dist = distOf(process.argv[2]);
if (!fs.existsSync(dist)) { console.error(`${dist} not found — run astro build first`); process.exit(1); }
const now = new Date().toISOString();

async function previousFingerprints() {
  const src = process.env.SEO_PREVIOUS_FINGERPRINTS ?? (process.env.CONTEXT === 'production' ? `${SITE}/sitemaps/fingerprints.json` : '');
  if (!src) return { state: 'none', pages: {} };
  try {
    if (!/^https?:/.test(src)) return { state: 'read', pages: JSON.parse(fs.readFileSync(src, 'utf8')).pages ?? {} };
    const r = await fetch(src, { signal: AbortSignal.timeout(15000) });
    if (r.status === 404) return { state: 'first', pages: {} };
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return { state: 'read', pages: (await r.json()).pages ?? {} };
  } catch (e) { console.warn(`! previous fingerprints not read (${e.message}): pages without a stated date get no lastmod`); return { state: 'none', pages: {} }; }
}

const robotsFile = path.join(dist, 'robots.txt');
const rules = fs.existsSync(robotsFile) ? robotsRules(fs.readFileSync(robotsFile, 'utf8')) : [];
const pages = readPages(dist);
const prev = await previousFingerprints();
const listed = [], skipped = { noindex: 0, canonical: 0, robots: 0 };
const fingerprints = {};
for (const p of pages) {
  if (!p.path.endsWith('/')) continue;                       // 404.html and other flat files are not addresses
  const url = SITE + p.path;
  if (p.noindex) { skipped.noindex++; continue; }
  if (p.canonical !== url) { skipped.canonical++; continue; }
  if (robotsBlocked(rules, p.path)) { skipped.robots++; continue; }
  const group = GROUPS.includes(p.group) ? p.group : groupOfPath(p.path);
  let lastmod = p.lastmod && !Number.isNaN(Date.parse(p.lastmod)) ? new Date(p.lastmod).toISOString() : jsonLdDate(p);
  const before = prev.pages[p.path];
  if (!lastmod) {
    if (before && before.f === p.fingerprint) lastmod = before.m ?? null;   // unchanged since the last deploy
    else if (prev.state !== 'none') lastmod = now;                           // new or changed in this build
  }
  fingerprints[p.path] = lastmod ? { f: p.fingerprint, m: lastmod } : { f: p.fingerprint };
  listed.push({ url, group, lastmod });
}

const day = (iso) => iso.slice(0, 10);
const urlset = (items) => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${items.map((u) =>
  `<url><loc>${xmlEscape(u.url)}</loc>${u.lastmod ? `<lastmod>${day(u.lastmod)}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>\n`;

const outDir = path.join(dist, 'sitemaps');
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
for (const old of fs.readdirSync(dist)) if (/^sitemap-\d+\.xml$/.test(old)) fs.rmSync(path.join(dist, old));   // @astrojs/sitemap leftovers
const files = [];
for (const g of GROUPS) {
  const items = listed.filter((u) => u.group === g).sort((a, b) => a.url.localeCompare(b.url));
  if (!items.length) continue;
  const chunks = Math.ceil(items.length / CHUNK);
  for (let i = 0; i < chunks; i++) {
    const part = items.slice(i * CHUNK, (i + 1) * CHUNK);
    const name = chunks === 1 ? `${g}.xml` : `${g}-${i + 1}.xml`;
    fs.writeFileSync(path.join(outDir, name), urlset(part));
    const dates = part.map((u) => u.lastmod).filter(Boolean).sort();
    files.push({ loc: `${SITE}/sitemaps/${name}`, lastmod: dates.at(-1) ?? null, n: part.length });
  }
}
fs.writeFileSync(path.join(dist, 'sitemap-index.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${files.map((f) =>
  `<sitemap><loc>${xmlEscape(f.loc)}</loc>${f.lastmod ? `<lastmod>${day(f.lastmod)}</lastmod>` : ''}</sitemap>`).join('\n')}\n</sitemapindex>\n`);
fs.writeFileSync(path.join(outDir, 'fingerprints.json'), JSON.stringify({ generated: now, pages: fingerprints }));
const withDate = listed.filter((u) => u.lastmod).length;
console.log(`✓ sitemap index: ${listed.length} URLs in ${files.length} file(s) (${files.map((f) => `${f.loc.split('/').pop()} ${f.n}`).join(', ')}); ` +
  `left out: ${skipped.noindex} noindex, ${skipped.canonical} canonical elsewhere, ${skipped.robots} closed by robots.txt; lastmod on ${withDate}`);
