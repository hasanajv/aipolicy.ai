// Generates a 1200×630 social-sharing image per page into dist/og/<slug>.png, from each built page's <title>.
// Runs after `astro build` (see package.json). Pages marked noindex keep the default /og-image.png.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const font = (pkg, file) => fs.readFileSync(path.join(root, 'node_modules/@fontsource', pkg, 'files', file));
const fonts = [
  { name: 'Sora', data: font('sora', 'sora-latin-400-normal.woff'), weight: 400 },
  { name: 'Sora', data: font('sora', 'sora-latin-800-normal.woff'), weight: 800 },
  { name: 'Grotesk', data: font('space-grotesk', 'space-grotesk-latin-700-normal.woff'), weight: 700 },
];

const h = (type, style, ...children) => ({ type, props: { style: { display: 'flex', ...style }, children: children.flat() } });

// A title that starts with the brand ("aipolicy News", owner 1 Dec 2026) shows "ai" in the brand red, as on the page.
const brandTitle = (title) => (/^aipolicy\s/.test(title)
  ? [h('span', { color: '#B23B2E' }, 'ai'), h('span', {}, title.slice(2))]
  : title);

const card = (title) =>
  h('div', { width: 1200, height: 630, boxSizing: 'border-box', background: '#F6F3EC', borderLeft: '14px solid #B23B2E', flexDirection: 'column', padding: '60px 76px 56px 62px', fontFamily: 'Sora' },
    h('div', { alignItems: 'baseline', fontFamily: 'Grotesk', fontWeight: 700, fontSize: 44, letterSpacing: -1, color: '#161A22' },
      h('span', { color: '#B23B2E' }, 'ai'), h('span', {}, 'policy')),
    h('div', { flexGrow: 1, alignItems: 'center' },
      h('div', { fontSize: title.length > 48 ? 58 : 68, fontWeight: 800, color: '#161A22', lineHeight: 1.08, letterSpacing: -1.6, maxWidth: 1000 }, brandTitle(title))),
    h('div', { justifyContent: 'space-between', borderTop: '2px solid #DCD6C8', paddingTop: 24, fontSize: 24, color: '#4A4F5C' },
      h('span', {}, 'aipolicy.ai'),
      h('span', {}, 'Bern, Switzerland')));

const pages = [];
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).forEach((e) => {
  const p = path.join(dir, e.name);
  if (e.isDirectory()) return walk(p);
  if (e.name !== 'index.html') return;
  const html = fs.readFileSync(p, 'utf8');
  if (/<meta name="robots" content="noindex/.test(html)) return;   // also "noindex, follow" (built records that are not eligible)
  const raw = (html.match(/<title>([^<]*)<\/title>/) || [])[1];
  if (!raw) return;
  const title = raw.replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+—\s+aipolicy.*$/, '').trim();
  const rel = path.relative(dist, path.dirname(p)).split(path.sep).filter(Boolean).join('-');
  pages.push({ slug: rel || 'home', title });
});
walk(dist);

fs.mkdirSync(path.join(dist, 'og'), { recursive: true });
// Rendering keeps native memory that is not given back (satori/resvg): with about 2,600 pages one process grew past the
// build machine's memory limit (8 Dec 2026). The pages are therefore rendered in batches, each in its own child process.
const BATCH = 300;
const arg = process.argv.find((a) => a.startsWith('--batch='));
if (arg) {
  const [from, to] = arg.slice(8).split(':').map(Number);
  for (const { slug, title } of pages.slice(from, to)) {
    const svg = await satori(card(title), { width: 1200, height: 630, fonts });
    const png = new Resvg(svg, { fitTo: { mode: 'width', value: 1200 } }).render().asPng();
    fs.writeFileSync(path.join(dist, 'og', `${slug}.png`), png);
  }
} else {
  const { execFileSync } = await import('node:child_process');
  for (let i = 0; i < pages.length; i += BATCH) execFileSync(process.execPath, [fileURLToPath(import.meta.url), `--batch=${i}:${i + BATCH}`], { stdio: 'inherit' });
  console.log(`✓ ${pages.length} sharing images written to dist/og/`);
}
