// After `PUBLIC_APP=1 astro build --outDir app-dist`: the icons, the web app manifest, the service worker (/sw.js, from
// scripts/app-sw.js) and /app-version.json of the installable web app. Optional argument: the build folder (default
// app-dist), e.g. `node scripts/app-postbuild.mjs /tmp/app-check`.
import { on } from './features-lib.mjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import appContent from '../src/content/app.json' with { type: 'json' };
import { Resvg } from '@resvg/resvg-js';
import satori from 'satori';

const out = path.resolve(new URL('..', import.meta.url).pathname, process.argv[2] || 'app-dist');

// The intro film: the app home plays it (components/home/HeroFilm.astro), so the app build keeps exactly the film
// files its pages refer to and drops the rest (e.g. the download-only cuts), keeping the build small without
// breaking a link. A file is kept when any built .html or .js file names it as /video/<file>.
{
  const videoDir = path.join(out, 'video');
  if (fs.existsSync(videoDir)) {
    const used = new Set();
    const scan = (dir) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) { if (p !== videoDir) scan(p); continue; }
        if (!/\.(html|js|mjs)$/.test(e.name)) continue;
        for (const m of fs.readFileSync(p, 'utf8').matchAll(/\/video\/([A-Za-z0-9._-]+)/g)) used.add(m[1]);
      }
    };
    scan(out);
    for (const f of fs.readdirSync(videoDir)) if (!used.has(f)) fs.rmSync(path.join(videoDir, f), { force: true });
    if (!fs.readdirSync(videoDir).length) fs.rmSync(videoDir, { recursive: true, force: true });
  }
}

// Icons: the favicon mark (Sora "a" + red diamond) on ink, drawn with satori so the letter is real Sora.
// pad > 0 shrinks the mark into the maskable safe zone.
const sora800 = fs.readFileSync(new URL('../node_modules/@fontsource/sora/files/sora-latin-800-normal.woff', import.meta.url));
const markSvg = await (async () => {
  const h = (type, style, ...children) => ({ type, props: { style: { display: 'flex', ...style }, children } });
  return satori(h('div', { width: 64, height: 64, background: '#161A22', position: 'relative', fontFamily: 'Sora' },
    h('div', { position: 'absolute', left: 0, width: 64, top: 9, justifyContent: 'center', fontSize: 30, fontWeight: 800, color: '#F6F3EC', letterSpacing: -1 }, 'a'),
    h('div', { position: 'absolute', left: 38, top: 16, width: 7, height: 7, background: '#B23B2E', transform: 'rotate(45deg)' })),
    { width: 64, height: 64, fonts: [{ name: 'Sora', data: sora800, weight: 800 }] });
})();
const icon = (size, pad) => {
  const inner = markSvg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
  const doc = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64"><rect width="64" height="64" fill="#161A22"/><g transform="translate(${64 * pad} ${64 * pad}) scale(${1 - pad * 2})">${inner}</g></svg>`;
  return new Resvg(doc, { fitTo: { mode: 'width', value: size } }).render().asPng();
};
fs.mkdirSync(path.join(out, 'icons'), { recursive: true });
fs.writeFileSync(path.join(out, 'icons/icon-192.png'), icon(192, 0));
fs.writeFileSync(path.join(out, 'icons/icon-512.png'), icon(512, 0));
fs.writeFileSync(path.join(out, 'icons/maskable-512.png'), icon(512, 0.2));
fs.writeFileSync(path.join(out, 'icons/icon-1024.png'), icon(1024, 0));

fs.writeFileSync(path.join(out, 'manifest.webmanifest'), JSON.stringify({
  name: 'aipolicy', short_name: 'aipolicy', id: '/', start_url: '/', scope: '/', display: 'standalone',
  background_color: '#F6F3EC', theme_color: '#F6F3EC', lang: 'en',
  // UX review (2 Dec 2026): the earlier line spoke of "a global incident registry", which is not open (CLAUDE.md rule 1);
  // it is now the home page's own description (pages/index.astro). DRAFT, docs/WORDING-PACK-LAUNCH.md.
  description: 'aipolicy is a global platform for AI governance, alignment and research, with open, sourced databases on AI law, AI incidents and public-sector AI, updated monthly.',
  icons: [
    { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
  // Everything visible is Live (owner, 1 Dec 2026): the Report AI Bias shortcut only while the Bias Registry intake operates.
  // App redesign (2 Dec 2026): the long-press shortcuts follow the app's tabs (content/app.json, the owner's order), plus
  // Ask aipolicy and Report AI bias while they operate.
  shortcuts: [
    ...(on('ask') ? [{ name: 'Ask aipolicy', url: '/ask/' }] : []),
    ...(on('biasReporting') ? [{ name: 'Report AI bias', url: '/report-bias/' }] : []),
    ...appContent.tabs.filter((t) => !t.center).map((t) => ({ name: t.label, url: t.href })),
  ].slice(0, 4),
}, null, 2));

// The service worker. Its version is the app version (content/app.json `version`) plus a fingerprint of the build, so
// every new build is a new worker: installed apps fetch it in the background and offer the update.
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const fp = crypto.createHash('sha256');
for (const f of walk(out).filter((f) => !/(^|\/)(sw\.js|app-version\.json)$/.test(f)).sort()) {
  const rel = path.relative(out, f);
  fp.update(rel);
  if (/\.(html|js|css|webmanifest)$/.test(f)) fp.update(fs.readFileSync(f));
}
const build = fp.digest('hex').slice(0, 12);
const version = String(appContent.version || '0.0.0');
const swVersion = `${version}+${build}`;
// Precache: the offline screen and everything it loads, the manifest and the icons.
const offlineHtml = fs.readFileSync(path.join(out, 'app/offline/index.html'), 'utf8');
const assets = [...offlineHtml.matchAll(/(?:href|src)="(\/_astro\/[^"]+)"/g)].map((m) => m[1]);
const precache = [...new Set(['/app/offline/', '/manifest.webmanifest', '/favicon.svg', '/icons/icon-192.png', ...assets])];
const sw = fs.readFileSync(new URL('./app-sw.js', import.meta.url), 'utf8')
  .replace("'__APP_SW_VERSION__'", JSON.stringify(swVersion)).replace('__APP_PRECACHE__', JSON.stringify(precache));
fs.writeFileSync(path.join(out, 'sw.js'), sw);
fs.writeFileSync(path.join(out, 'app-version.json'), JSON.stringify({ version, build, service_worker: swVersion, built_at: new Date().toISOString(), changelog: 'https://aipolicy.ai/changelog/' }, null, 2));

console.log(`✓ app: icons, manifest, service worker ${swVersion} and app-version.json written`);
