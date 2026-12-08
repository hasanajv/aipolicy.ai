// Writes dist/_redirects (Netlify) for the website build (docs/SEO-ARCHITECTURE.md §2.1, §2.4, WP-1). Every rule is a
// single 301 hop to a page that exists in this build; nothing links to a redirect source internally (seo-check.mjs
// fails on chains, on missing targets and on internal links to a redirect).
//
//   node scripts/seo-redirects.mjs [distDir]
//
// Rules, in this order:
//   1. Short addresses (owner decision D7, 24 Nov 2026), permanent: /ai-bias/, /ai-regulation/, /ai-incidents/ and
//      /countries/<x>/; and the addresses of removed pages (/procurement/*, /newsroom/, /intelligence-hub/sectors/);
//      /news-and-publications/ → /publications/ (five arms, 30 Nov 2026); /alignment/ → /about/#alignment (1 Dec 2026). /ai-governance/ is added only once that page exists AND is indexable (it is a DRAFT today).
//   2. The address of the sitemap that @astrojs/sitemap wrote (/sitemap-0.xml) → /sitemap-index.xml.
//   3. From the API's SEO manifest (GET /v1/seo/manifest, WP-2), when it can be read:
//        * a record merged into another (merged_into) → the record that survives;
//        * a Law & Standards public key changed by hand (seo_redirects) → the new key;
//        * for every record built as a static page (WP-5): its live query address (?id=) → the static page, one rule per
//          id (never a wildcard, so ids published after the build still reach the live template).
//      Rules are written only where the target page is in this build; otherwise the live template keeps answering.
// The *.netlify.app → aipolicy.ai rule and the /news-sitemap.xml proxy are in netlify.toml (they are not build output).
import fs from 'node:fs';
import path from 'node:path';
import { loadEnv } from 'vite';
import { distOf, siteDir, resolveInBuild, parsePage } from './seo-lib.mjs';
import { hiddenRoutes, on as featureOn } from './features-lib.mjs';

const dist = distOf(process.argv[2]);
if (!fs.existsSync(dist)) { console.error(`${dist} not found — run astro build first`); process.exit(1); }

/** D7 short addresses. `from` must have no page of its own; `to` must be an indexable page of this build. */
export const SHORT_ADDRESSES = [
  { from: '/ai-bias/', to: '/registry/' },   // skipped while the Bias Registry page is hidden (target not in the build); see below
  { from: '/ai-bias/', to: '/databases/', onlyWhenMissing: '/registry/' },
  { from: '/ai-regulation/', to: '/intelligence-hub/law-and-standards/' },
  { from: '/ai-incidents/', to: '/registry/incident-map/' },
  { from: '/ai-governance/', to: '/ai-governance/', onlyWhenIndexable: true },   // the DRAFT pillar itself: no rule until approved
  // The AI Procurement & Vendor Database was removed (owner, 24 Nov 2026; migration 256): its old addresses go to the Hub.
  { from: '/procurement/*', to: '/intelligence-hub/' },
  // Old addresses whose pages were removed (26 Nov 2026): the first newsroom address and the old Sectors tab of the Hub.
  // (/newsroom/story/?id=… keeps its own page: it asks the API for the article's new address, which a rule cannot do.)
  { from: '/newsroom/', to: '/news/' },
  { from: '/intelligence-hub/sectors/', to: '/intelligence-hub/profiles/sectors/' },
  // Five arms (owner decision of 30 Nov 2026; WP3.4): arm 5 "News & Publications" lives at /publications/; the long form
  // of its name forwards there. No existing page moves: records and pages keep their addresses.
  { from: '/news-and-publications/', to: '/publications/' },
  // Research & Analysis (owner decision of 1 Dec 2026): the Analysis arm is merged into /research/, and the Hub's
  // comparison page into the canonical "Compare jurisdictions" (its ?countries= selection is carried over below).
  { from: '/analysis/', to: '/research/' },
  { from: '/analysis/*', to: '/research/' },
  { from: '/intelligence-hub/compare/', to: '/research/compare/' },
  // The Alignment page is retired (owner request of 1 Dec 2026): About has one paragraph on alignment, at #alignment.
  { from: '/alignment/', to: '/about/#alignment' },
  // The regulation calendar is deleted (owner decision of 1 Dec 2026): its old address leads to the Hub's front page.
  { from: '/intelligence-hub/calendar/', to: '/intelligence-hub/' },
];
/** Rules that carry a query (Netlify matches the named parameter; written before the plain rule of the same address).
 *  `from` may be a page of the build: the rule applies only when the parameter is present (the page keeps its other use). */
export const QUERY_REDIRECTS = [
  { from: '/intelligence-hub/compare/', query: 'countries=:c', to: '/research/compare/?j=:c' },
  { from: '/intelligence-hub/profiles/compare/', query: 'j=:j', to: '/research/compare/?j=:j' },   // the sector mode (?s=) stays
  { from: '/research/', query: 'ask=:q', to: '/ask/?ask=:q' },                                       // the chat has its own page (1 Dec 2026)
];

const lines = ['# Written by scripts/seo-redirects.mjs at build time. Do not edit: change the script.'];
const skipped = [];
const indexable = (urlPath) => {
  const f = resolveInBuild(dist, urlPath.split('#')[0]);   // a target may name a section of its page (/about/#alignment)
  if (!f || !f.endsWith('.html')) return false;
  return !parsePage(fs.readFileSync(f, 'utf8'), urlPath).noindex;
};
const rule = (from, to, status = '301', query = '') => lines.push([from, query, to, status].filter(Boolean).join(' '));

lines.push('', '# Addresses with a query (Research & Analysis, 1 Dec 2026)');
for (const a of QUERY_REDIRECTS) {
  const target = a.to.split('?')[0];
  if (!indexable(target) && !resolveInBuild(dist, target)) { skipped.push(`${a.from}?${a.query}: target ${target} is not a page of this build`); continue; }
  rule(a.from, a.to, '301!', a.query);
}

// Pages of features that are switched off (content/features.json; owner decision 1 Dec 2026, "Everything visible is
// Live"): removed from the build by drop-hidden-pages.mjs; their addresses forward to the feature's fallback with a
// TEMPORARY redirect (302), so the address comes back by itself once the feature is switched on.
lines.push('', '# Features not yet operating (content/features.json): temporary redirects until switched on');
for (const h of hiddenRoutes()) {
  if (lines.some((l) => l.startsWith(`${h.prefix ? `${h.route}*` : h.route} `))) continue;   // two switches share the address (/pricing/: subscriptions, pricingPage)
  if (resolveInBuild(dist, h.route)) { skipped.push(`${h.route}: a page exists at that address (feature ${h.key})`); continue; }
  if (!resolveInBuild(dist, h.fallback)) { skipped.push(`${h.route}: fallback ${h.fallback} is not a page of this build`); continue; }
  rule(h.prefix ? `${h.route}*` : h.route, h.fallback, '302');
}

// Phase 9 B (Monday prompt, 7 Dec 2026): charts others can embed. Every /embed/<chart-id>/ address is the embed page the
// API renders (GET /v1/embeds/page/<chart-id>: chart, table and credit in plain HTML, no script, no cookie; the only
// response that allows framing by other sites). A 200 rewrite (proxy), so the address stays on aipolicy.ai. Only while
// the feature is on and the build knows the API's address.
{
  const env = loadEnv('production', siteDir, 'PUBLIC_');
  const base = process.env.PUBLIC_API_BASE ?? env.PUBLIC_API_BASE;
  if (featureOn('chartEmbeds') && base && /^https:\/\//.test(base)) {
    lines.push('', '# Charts others can embed (Phase 9 B): the API renders each embed page');
    rule('/embed/*', `${base.replace(/\/$/, '')}/v1/embeds/page/:splat`, '200!');
  }
}

// Phase 1 regrouping (owner, 7 Dec 2026; content/redirects-2026-12.json = docs/REDIRECTS-2026-12.md): every old index
// address of a database or observatory that moved. A forward page is built at each old address (pages/[...moved].astro,
// for hosts without _redirects), so the rule is forced (301!): the server answers with the 301, not with that page.
lines.push('', '# Phase 1 regrouping, 7 Dec 2026 (content/redirects-2026-12.json)');
const REGROUP = JSON.parse(fs.readFileSync(path.join(siteDir, 'src/content/redirects-2026-12.json'), 'utf8')).forwards;
for (const a of REGROUP) {
  if (!resolveInBuild(dist, a.to)) { skipped.push(`${a.from}: target ${a.to} is not a page of this build`); continue; }
  rule(a.from, a.to, '301!');
}

lines.push('', '# Short addresses (owner decision D7, 24 Nov 2026)');
for (const a of SHORT_ADDRESSES) {
  if (a.onlyWhenIndexable) continue;   // /ai-governance/ is the page's own address: nothing to redirect (listed for the record)
  if (a.onlyWhenMissing && resolveInBuild(dist, a.onlyWhenMissing)) continue;   // the alternative target while the first one is hidden
  if (lines.some((l) => l.startsWith(`${a.from} `))) continue;   // an earlier rule for this address applies
  if (resolveInBuild(dist, a.from)) { skipped.push(`${a.from}: a page exists at that address`); continue; }
  if (!indexable(a.to)) { skipped.push(`${a.from}: target ${a.to} is not an indexable page of this build`); continue; }
  rule(a.from, a.to);
}
if (fs.existsSync(path.join(dist, 'intelligence-hub/countries/index.html')) && !resolveInBuild(dist, '/countries/')) {
  rule('/countries', '/intelligence-hub/countries/');
  rule('/countries/*', '/intelligence-hub/countries/:splat');
} else skipped.push('/countries/*: the country pages are not in this build');

lines.push('', '# The former sitemap file (@astrojs/sitemap)');
if (!fs.existsSync(path.join(dist, 'sitemap-0.xml'))) rule('/sitemap-0.xml', '/sitemap-index.xml');

// ------------------------------------------------------------------ records, from the API's SEO manifest
async function manifest() {
  const env = loadEnv('production', siteDir, 'PUBLIC_');
  const base = process.env.PUBLIC_API_BASE ?? env.PUBLIC_API_BASE;
  if (process.env.PUBLIC_APP === '1' || !base || base === 'same-origin') return null;
  try {
    const r = await fetch(`${base.replace(/\/$/, '')}/v1/seo/manifest`, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } catch (e) { console.warn(`! SEO manifest not read (${e.message}): no record redirects in this build`); return null; }
}
const m = await manifest();
let recordRules = 0;
if (m?.datasets) {
  lines.push('', '# Records (GET /v1/seo/manifest)');
  const pathOf = (d, key) => (d.path_template && key ? d.path_template.replace('{key}', encodeURIComponent(key)) : null);
  const built = (p) => !!p && !!resolveInBuild(dist, p);
  for (const [name, d] of Object.entries(m.datasets)) {
    const q = d.query_template;   // { path, param }
    const keyOf = new Map([...(d.eligible ?? []), ...(d.noindex ?? [])].map((r) => [r.id, r.key ?? r.id]));
    // A merged record → the one that survives (its static page when built, else its live query address).
    for (const x of d.merged ?? []) {
      const target = pathOf(d, x.to_key) && built(pathOf(d, x.to_key)) ? pathOf(d, x.to_key) : q ? `${q.path}?${q.param}=${encodeURIComponent(x.to_id)}` : null;
      if (!target) continue;
      if (q) { rule(q.path, target, '301!', `${q.param}=${x.from_id}`); recordRules++; }
      const from = pathOf(d, x.from_key);
      if (from && !built(from) && built(pathOf(d, x.to_key))) { rule(from, target); recordRules++; }
    }
    // Every record built as a static page: its live query address → the page.
    if (q) for (const [id, key] of keyOf) {
      const p = pathOf(d, key);
      if (built(p)) { rule(q.path, p, '301!', `${q.param}=${id}`); recordRules++; }
    }
    void name;
  }
  for (const x of m.redirects ?? []) {
    const d = m.datasets[x.dataset];
    const from = d && pathOf(d, x.from_key), to = d && pathOf(d, x.to_key);
    if (from && to && built(to) && !built(from)) { rule(from, to); recordRules++; }
  }
}

fs.writeFileSync(path.join(dist, '_redirects'), lines.join('\n') + '\n');
console.log(`✓ _redirects written (${lines.filter((l) => l && !l.startsWith('#')).length} rules, ${recordRules} from the SEO manifest${m ? '' : ': not available'})`);
for (const s of skipped) console.warn(`! redirect not written — ${s}`);
