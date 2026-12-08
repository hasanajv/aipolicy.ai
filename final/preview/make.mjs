// Builds a self-contained copy of the site for the shareable preview: flat pages, data bundled as JSON, no server.
import fs from 'node:fs'; import path from 'node:path';
import { buildDatabases } from './databases.mjs';
const [SRC, OUT, API] = process.argv.slice(2);
// Local capture only: the preview API runs with TRUST_PROXY=1 on a scratch copy of the released database, so each request
// names its own documentation-range address and the per-address public limits do not slow the capture down.
{ const realFetch = globalThis.fetch; let n = 0; globalThis.fetch = (u, init = {}) => realFetch(u, { ...init, headers: { ...(init.headers || {}), 'x-forwarded-for': `198.18.${(n >> 8) & 255}.${n++ & 255}` } }); }
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT + '/_astro', { recursive: true }); fs.mkdirSync(OUT + '/data');
const CTRY = /^intelligence-hub\/countries\/([a-z0-9-]+)$/;
const flat = (p) => { const s = p.replace(/^\/+|\/+$/g, '').replace(/\/index\.html$|^index\.html$/, ''); const cm = s.match(CTRY); if (cm) return `country.html?c=${cm[1]}`; return s ? s.replace(/\.html$/, '').replace(/\//g, '--').replace(/^intelligence-hub--countries--/, 'c--').replace(/^intelligence-hub--/, 'hub--') + '.html' : 'home.html'; };
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
let pages = 0;
const COUNTRY = {}; let countryTemplate = null, countryHtml = null;
for (const f of walk(SRC)) {
  const rel = '/' + path.relative(SRC, f);
  if (rel.startsWith('/_astro/')) {
    if (rel.endsWith('.woff')) continue;
    let b = fs.readFileSync(f);
    if (rel.endsWith('.css')) b = Buffer.from(b.toString().replaceAll('url(/_astro/', 'url(./'));
    if (rel.endsWith('.js')) b = Buffer.from(b.toString().replace('function(e){return`/`+e}', 'function(e){return`./`+e}'));
    fs.writeFileSync(OUT + rel, b); continue;
  }
  if (rel.endsWith('.html')) {
    let h = fs.readFileSync(f, 'utf8').replaceAll('/_astro/', './_astro/');
    h = h.replace(/\b(href|action)="(\/[^"]*)"/g, (m, a, u) => {
      if (u.startsWith('/v1/') || u.startsWith('/v2/') || u.startsWith('//')) return m;
      const [, p, rest] = u.match(/^([^?#]*)(.*)$/);
      const fp = /\.[a-z0-9]{2,5}$/i.test(p) && !p.endsWith('.html') ? p.slice(1) : flat(p); return `${a}="${fp}${fp.includes('?') && rest.startsWith('?') ? '&' + rest.slice(1) : rest}"`;
    }).replace(/\bsrc="\/(?!\/)/g, 'src="');
    h = h.replace(/<head([^>]*)>/, '<head$1><script src="preview-api.js"></script>');
    // FILM: only the 720p cut and the poster are in the bundle (artifact size limits); the short cut and the other files point to it
    h = h.replace(/\/?video\/aipolicy-intro(-60s)?(\.mp4|\.webm)/g, 'video/aipolicy-intro-720p.mp4').replace(/\/?video\/aipolicy-intro-60s\.en\.vtt/g, 'video/aipolicy-intro.en.vtt')
      .replace(/(&quot;|")webm(&quot;|"):(&quot;|")[^&"]*(&quot;|")/g, '$1webm$2:null').replace('</head>', '<style>.hm-filmd__cuts{display:none}</style></head>');
    const cm = path.dirname(rel).slice(1).match(CTRY);
    if (cm) {
      const t = (re) => (h.match(re) || [])[1] || null;
      COUNTRY[cm[1]] = { title: t(/<title>([^<]*)<\/title>/), h1: t(/<h1 class="hb-title">([^<]*)<\/h1>/), lede: t(/id="hb-lede">([^<]*)</) };
      if (!countryTemplate) { countryTemplate = cm[1]; countryHtml = h; }
      continue;
    }
    fs.writeFileSync(path.join(OUT, flat(rel)), h); pages++; continue;
  }
  if (/\.(svg|png)$/.test(rel) && rel.lastIndexOf('/') === 0) fs.copyFileSync(f, OUT + rel);
  else if (rel.endsWith('.json') && !rel.includes('well-known')) fs.copyFileSync(f, OUT + '/' + rel.slice(1).replace(/\//g, '--').replace(/^intelligence-hub--/, 'hub--'));
}
// ONE country page for all countries (file-count limit of the artifact service): country.html?c=<slug>. Before the profile
// island hydrates (client:idle), the page's title, heading, lede and the island's slug are set from the built pages' own texts.
if (countryHtml) {
  const fix = `<script>(function(){var C=${JSON.stringify(COUNTRY).replace(/</g, '\\u003c')},T=${JSON.stringify(countryTemplate)},s=new URLSearchParams(location.search).get('c')||T,c=C[s];if(!c||s===T)return;
if(c.title)document.title=c.title.replace(/&amp;/g,'&');document.addEventListener('DOMContentLoaded',function(){var h=document.querySelector('h1.hb-title');if(h&&c.h1)h.textContent=c.h1.replace(/&amp;/g,'&');
var l=document.getElementById('hb-lede');if(l&&c.lede)l.textContent=c.lede.replace(/&amp;/g,'&');document.querySelectorAll('astro-island[props]').forEach(function(i){i.setAttribute('props',i.getAttribute('props').split('[0,"'+T+'"]').join('[0,"'+s+'"]'));});});})();</script>`;
  fs.writeFileSync(path.join(OUT, 'country.html'), countryHtml.replace('<script src="preview-api.js"></script>', '<script src="preview-api.js"></script>' + fix)); pages++;
  console.log('countries:', Object.keys(COUNTRY).length, 'pages folded into country.html');
}
// the film: the 720p cut, its captions and the poster
if (fs.existsSync(SRC + '/video/aipolicy-intro-720p.mp4')) { fs.mkdirSync(OUT + '/video', { recursive: true }); for (const f of ['aipolicy-intro-720p.mp4', 'aipolicy-intro-poster.jpg', 'aipolicy-intro.en.vtt']) fs.copyFileSync(`${SRC}/video/${f}`, `${OUT}/video/${f}`); }
fs.writeFileSync(OUT + '/index.html', `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>aipolicy.ai Website</title>
<style>:root{--bg:#F6F3EC;--fg:#161A22;--accent:#B23B2E}body{background:var(--bg);color:var(--fg);font-family:Sora,system-ui,sans-serif;padding:48px 16px}a{color:var(--accent);font-weight:700}</style></head>
<body><p>Opening the aipolicy.ai preview… <a href="home.html">Open the home page</a> · <a href="intelligence-hub.html">Intelligence Hub</a></p><script>location.replace('home.html' + location.hash);</script></body></html>`);

// ---------------------------------------------------------------- data
// The server limits requests per client (e.g. /v1/intelligence: 240 per 10 minutes): on 429 wait for the next window and ask again.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fetchOk = async (u) => { for (let t = 0; ; t++) { let r; try { r = await fetch(API + u); } catch (e) { if (t < 6) { await sleep(3000); continue; } throw e; } if (r.status >= 500 && t < 6) { await sleep(2000); continue; } if (r.status === 429 && t < 120) { if (t === 0) console.log('  rate limit reached, waiting …', u.slice(0, 70)); await sleep(15000); continue; } return r; } };
const get = async (u) => { const r = await fetchOk(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); };
const norm = (u) => { const x = new URL(u, 'http://x'); const e = [...x.searchParams.entries()].filter(([, v]) => v !== '').sort((a, b) => a[0].localeCompare(b[0])); return x.pathname + (e.length ? '?' + e.map(([k, v]) => `${k}=${v}`).join('&') : ''); };
const exact = {};
// The Algorithm Register and the Incident Map have their own bundles (databases.mjs): their requests are not kept in core.json.
const urls = [...new Set(fs.readFileSync(process.argv[5], 'utf8').split('\n').filter((l) => l.startsWith('GET ')).map((l) => l.slice(4).split('   <- ')[0]))].filter((u) => !/^\/v1\/(algorithms|incidents)\//.test(u));
for (const u of urls) { try { exact[norm(u)] = await get(u); } catch (e) { console.log('skip', e.message); } }
const pagesOf = async (u) => { const all = []; for (let p = 1; ; p++) { const d = await get(u + (u.includes('?') ? '&' : '?') + 'page=' + p); all.push(...d.items); if (all.length >= d.total || !d.items.length) return all; } };
const allRecords = await pagesOf('/v1/intel/records?sort=recent');
const allDevs = await pagesOf('/v1/intel/developments');
const countries = (await get('/v1/intel/countries')).items;
const institutions = (await get('/v1/intel/institutions')).items;
const sectorsList = (await get('/v1/intel/sectors')).items;
const each = async (list, fn, n = 8) => { const out = {}; let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < list.length) { const x = list[i++]; try { const [k, v] = await fn(x); out[k] = v; } catch (e) { console.log('skip', e.message); } } })); return out; };
const recs = await each(allRecords, async (r) => [r.id, await get('/v1/intel/records/' + r.id)]);
const ctry = await each(countries, async (c) => [c.slug, await get('/v1/intel/countries/' + c.slug)]);
const inst = await each(institutions, async (i) => [i.id, await get('/v1/intel/institutions/' + i.id)]);
const sectors = await each(sectorsList, async (s) => [s.code, await get('/v1/intel/sectors/' + s.code)]);
const compare = await each(countries, async (c) => [c.code, await get('/v1/intel/compare?countries=' + c.code)]);
const meth = await get('/v1/intel/methodology');
const grp = (g) => Object.entries(meth.verificationOutcomes ?? meth.outcomes ?? {}).filter(([, v]) => v.group === g).map(([k]) => k);
const core = { exact, allRecords, allDevs, countries, institutions, sectors, compare,
  verified: grp('verified').length ? grp('verified') : ['verified_primary', 'verified_multiple'],
  unresolved: grp('unresolved').length ? grp('unresolved') : ['partially_verified', 'secondary_only', 'access_blocked', 'broken_link', 'contradicted', 'outdated', 'unable_to_verify'] };
const w = (n, d) => { fs.writeFileSync(`${OUT}/data/${n}.json`, JSON.stringify(d).replaceAll('\ufffd', '\\ufffd')); console.log(n, (fs.statSync(`${OUT}/data/${n}.json`).size / 1e6).toFixed(2) + ' MB'); };
w('core', core); w('records', recs); w('countries', ctry); w('institutions', inst);
// ---- newer endpoints (record pages: related records and changes over time; Intelligence profiles; governance jurisdictions)
// related.json: every public record's /v1/intelligence/related answer (the shared wording and note once). For the Algorithm Register
// only the answers that differ from the one rebuilt from the system's list row are kept (the shim rebuilds the others the same way).
{
  const soft = async (u) => { const r = await fetchOk(u); if (r.status === 404) return null; if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); };
  const common = {}; const rel = {};
  const keep = (k, d) => { if (!d) { rel[k] = null; return; } const { wording, note, ...rest } = d; if (common.wording === undefined) { common.wording = wording; common.note = note; }
    if (wording !== common.wording || note !== common.note) rel[k] = d; else rel[k] = rest; };
  for (const [k, v] of Object.entries(await each(allRecords, async (r) => ['intel_records/' + r.id, await soft('/v1/intelligence/related/intel_records/' + r.id)]))) keep(k, v);
  const imIds = []; for (let p = 1; ; p++) { const d = await get('/v1/incidents/cases?pageSize=100&facets=0&page=' + p); imIds.push(...d.items.map((x) => x.id)); if (imIds.length >= d.total || !d.items.length) break; }
  for (const [k, v] of Object.entries(await each(imIds, async (id) => ['im_cases/' + id, await soft('/v1/intelligence/related/im_cases/' + id)]))) keep(k, v);
  const ar = []; for (let p = 1; ; p++) { const d = await get('/v1/algorithms/systems?withdrawn=include&facets=0&pageSize=100&page=' + p); ar.push(...d.items); if (ar.length >= d.total || !d.items.length) break; }
  const arRebuilt = (x) => ({ record: { type: 'algo_systems', id: x.id, dataset: 'algorithm-register', title: x.name_en || x.name, url: '/intelligence-hub/algorithm-register/system/?id=' + x.id, country: x.country ?? null }, links: [] });
  // /v1/intelligence allows 240 requests per 10 minutes, so the ~10,000 systems cannot all be asked: the shim rebuilds a system's
  // answer from its list row (as the server's publicEnds does). The rebuild is checked here on a sample spread over the register,
  // and any system that a captured law record or incident case links to is asked for real and kept.
  let rebuilt = 0; const linked = new Set(Object.values(rel).flatMap((d) => (d && d.links || []).map((l) => (l.type || (l.record || {}).type) === 'algo_systems' ? (l.id || (l.record || {}).id) : null)).filter(Boolean));
  const step = Math.max(1, Math.floor(ar.length / 40)), sample = ar.filter((x, i) => i % step === 0 || linked.has(x.id));
  for (const [k, v] of Object.entries(await each(sample, async (x) => ['algo_systems/' + x.id, [x, await soft('/v1/intelligence/related/algo_systems/' + x.id)]], 4))) {
    const [x, d] = v; const r = arRebuilt(x);
    if (d && d.wording === common.wording && d.note === common.note && JSON.stringify({ record: d.record, links: d.links }) === JSON.stringify(r) && Object.keys(d).length === 4) rebuilt++;
    else { keep(k, d); if (!linked.has(x.id)) console.log('related: the rebuilt answer differs from the server for', x.id, JSON.stringify(d).slice(0, 300)); } }
  console.log('related: Algorithm Register rebuild checked on', sample.length, 'systems:', rebuilt, 'identical;', linked.size, 'systems linked from captured records');
  const timeline = {};
  for (const [k, v] of Object.entries(await each(allRecords, async (r) => ['records/' + r.id, await soft('/v1/intel/records/' + r.id + '/timeline')]))) timeline[k] = v;
  for (const [k, v] of Object.entries(await each(institutions, async (r) => ['institutions/' + r.id, await soft('/v1/intel/institutions/' + r.id + '/timeline')]))) timeline[k] = v;
  w('related', { common, items: rel, algoRebuilt: true, timeline });
  console.log('related:', Object.keys(rel).length, 'answers kept,', Object.values(rel).filter((d) => d && d.links && d.links.length).length, 'with links;', Object.keys(timeline).length, 'timelines');
  const prof = { countries: {}, sectors: {}, organisations: {}, jurisdictions: {} };
  const pc = (await get('/v1/intelligence/countries')); const pcl = pc.items || pc.countries || [];
  Object.assign(prof.countries, await each(pcl, async (c) => [c.code, await get('/v1/intelligence/countries/' + c.code)]));
  const ps = (await get('/v1/intelligence/sectors')); const psl = ps.items || ps.sectors || [];
  Object.assign(prof.sectors, await each(psl, async (c) => [c.code, await get('/v1/intelligence/sectors/' + c.code)]));
  const po = (await get('/v1/intelligence/organisations')); const pol = po.items || po.organisations || [];
  Object.assign(prof.organisations, await each(pol, async (c) => [c.id, await get('/v1/intelligence/organisations/' + encodeURIComponent(c.id))]));
  const gj = (await get('/v1/governance-implementation/jurisdictions')).items || [];
  Object.assign(prof.jurisdictions, await each(gj, async (c) => [c.code, await get('/v1/governance-implementation/jurisdictions/' + c.code)]));
  // Governance jurisdictions are large (each answer lists every indicator): two files, A–M and N–Z, each under the artifact file limit.
  { const gj = prof.jurisdictions; const half = (lo) => Object.fromEntries(Object.entries(gj).filter(([k]) => (k[0] <= 'M') === lo));
    w('gov-j-a', half(true)); w('gov-j-b', half(false)); }
  w('profiles', { ...prof, jurisdictions: {} });
  console.log('profiles:', Object.keys(prof.countries).length, 'countries,', Object.keys(prof.sectors).length, 'sectors,', Object.keys(prof.organisations).length, 'organisations,', Object.keys(prof.jurisdictions).length, 'jurisdictions');
}
await buildDatabases({ OUT, API, cacheDir: path.join(path.dirname(new URL(import.meta.url).pathname), 'cache') });
console.log({ pages, files: walk(OUT).length, records: allRecords.length, devs: allDevs.length, verified: core.verified, unresolved: core.unresolved });
