// After `PUBLIC_APP=1 astro build --outDir app-dist`: icons, web app manifest, and bundle.json (the app's version).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Resvg } from '@resvg/resvg-js';
import satori from 'satori';

const out = new URL('../app-dist/', import.meta.url).pathname;
const svg = fs.readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8');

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
  description: 'A Swiss-based research project on AI accountability — audits, research, intelligence and a global incident registry.',
  icons: [
    { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
  shortcuts: [{ name: 'Report AI Bias', url: '/report-bias/' }],
}, null, 2));

console.log('✓ app: icons and manifest written');

// bundle.json: which app build this is (a fingerprint of every file) and which native app shell it needs.
// The installed app compares it with https://aipolicy.ai/app-update/manifest.json to pick up website changes.
{
  const shell = JSON.parse(fs.readFileSync(new URL('../../app/capacitor.config.json', import.meta.url), 'utf8')).plugins?.CapacitorUpdater?.version ?? 'shell-1';
  const all = [];
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => { const p = path.join(d, e.name); e.isDirectory() ? walk(p) : all.push(p); });
  walk(out);
  const h = crypto.createHash('sha256');
  for (const f of all.filter((f) => !f.endsWith(`${path.sep}bundle.json`)).sort()) h.update(path.relative(out, f)).update('\0').update(fs.readFileSync(f)).update('\0');
  const bundle = { version: h.digest('hex').slice(0, 16), shell }; // same files, same version: nothing to download
  fs.writeFileSync(path.join(out, 'bundle.json'), JSON.stringify(bundle));
  console.log(`✓ app bundle ${bundle.version} (needs native ${shell})`);
}
