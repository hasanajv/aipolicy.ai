// Builds a self-contained copy of the site for the shareable preview: flat pages, data bundled as JSON, no server.
import fs from 'node:fs'; import path from 'node:path';
import { buildDatabases } from './databases.mjs';
const [SRC, OUT, API] = process.argv.slice(2);
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT + '/_astro', { recursive: true }); fs.mkdirSync(OUT + '/data');
const CTRY = /^intelligence-hub\/countries\/([a-z0-9-]+)$/;
const flat = (p) => { const s = p.replace(/^\/+|\/+$/g, '').replace(/\/index\.html$|^index\.html$/, ''); const cm = s.match(CTRY); if (cm) return `country.html?c=${cm[1]}`; return s ? s.replace(/\.html$/, '').replace(/\//g, '--').replace(/^intelligence-hub--countries--/, 'c--').replace(/^intelligence-hub--/, 'hub--') + '.html' : 'home.html'; };
// A built data file (CSV, JSON) under a folder → one flat file name, as the shim maps a fetch of it (Track A, 8 Dec 2026: compare-proposals.csv).
const flatFile = (p) => p.replace(/^\/+/, '').replace(/\//g, '--').replace(/^intelligence-hub--/, 'hub--');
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
      const fp = /\.(csv|json)$/i.test(p) ? flatFile(p) : /\.[a-z0-9]{2,5}$/i.test(p) && !p.endsWith('.html') ? p.slice(1) : flat(p); return `${a}="${fp}${fp.includes('?') && rest.startsWith('?') ? '&' + rest.slice(1) : rest}"`;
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
  else if ((rel.endsWith('.json') || rel.endsWith('.csv')) && !rel.includes('well-known')) fs.copyFileSync(f, OUT + '/' + flatFile(rel));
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

console.log({ pages, mode: 'pages only: data/ is copied from the website bundle' });
