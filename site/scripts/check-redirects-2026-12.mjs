// Checks the forwards of the Phase 1 regrouping (7 Dec 2026) in a build: docs/REDIRECTS-2026-12.md (the list) against
// src/content/redirects-2026-12.json (the same list, used by the build), then for every old address: the new address is a
// page of the build, the old address has a forward page that leads to it (refresh + data-forward-to), and in the website
// build dist/_redirects holds the 301. Fails on any internal link in the build to an old address.
//
//   node scripts/check-redirects-2026-12.mjs [distDir] [--app]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const app = args.includes('--app');
const dist = path.resolve(site, args.find((a) => !a.startsWith('--')) ?? (app ? 'app-dist' : 'dist'));
const md = fs.readFileSync(path.resolve(site, '../docs/REDIRECTS-2026-12.md'), 'utf8');
const rows = [...md.matchAll(/^\| (\/[^ |]*) \| (\/[^ |]*) \|/gm)].map((m) => ({ from: m[1], to: m[2] }));
const json = JSON.parse(fs.readFileSync(path.join(site, 'src/content/redirects-2026-12.json'), 'utf8')).forwards;
const errors = [];
const page = (p) => { const f = path.join(dist, p.split(/[?#]/)[0], 'index.html'); return fs.existsSync(f) ? f : null; };

if (!fs.existsSync(dist)) { console.error(`${dist} not found — build first`); process.exit(1); }
const key = (r) => `${r.from} ${r.to}`;
const a = new Set(rows.map(key)), b = new Set(json.map(key));
for (const k of a) if (!b.has(k)) errors.push(`in docs/REDIRECTS-2026-12.md but not in redirects-2026-12.json: ${k}`);
for (const k of b) if (!a.has(k)) errors.push(`in redirects-2026-12.json but not in docs/REDIRECTS-2026-12.md: ${k}`);

const redirects = app ? '' : (fs.existsSync(path.join(dist, '_redirects')) ? fs.readFileSync(path.join(dist, '_redirects'), 'utf8') : '');
for (const r of rows) {
  if (!page(r.to)) { errors.push(`${r.from}: the new address ${r.to} is not a page of this build`); continue; }
  const f = page(r.from);
  if (!f) errors.push(`${r.from}: no forward page at the old address`);
  else {
    const html = fs.readFileSync(f, 'utf8');
    if (!html.includes(`data-forward-to="${r.to}"`) || !new RegExp(`http-equiv="refresh" content="0; url=${r.to.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`).test(html)) errors.push(`${r.from}: the forward page does not lead to ${r.to}`);
    if (!/name="robots" content="[^"]*noindex/.test(html)) errors.push(`${r.from}: the forward page is not noindex`);
  }
  if (!app && !new RegExp(`^${r.from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} ${r.to.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} 301!?$`, 'm').test(redirects)) errors.push(`${r.from}: no 301 to ${r.to} in _redirects`);
}

// No page of the build links to an old address (links must go to the new one); forward pages themselves are skipped.
const olds = new Set(rows.map((r) => r.from));
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.html') ? [path.join(d, e.name)] : []));
let links = 0;
for (const f of walk(dist)) {
  const html = fs.readFileSync(f, 'utf8');
  if (html.includes('data-forward-to=')) continue;
  for (const m of html.matchAll(/href="([^"]+)"/g)) {
    const p = m[1].split(/[?#]/)[0];
    if (olds.has(p)) { links++; if (links <= 20) errors.push(`internal link to old address ${p} in ${path.relative(dist, f)}`); }
  }
}
if (links > 20) errors.push(`… ${links - 20} more internal links to old addresses`);

if (errors.length) { console.error(`✗ Redirect check (Phase 1, ${rows.length} forwards, ${app ? 'app' : 'website'}):\n  ${errors.join('\n  ')}`); process.exit(1); }
console.log(`✓ Redirect check (Phase 1): ${rows.length} old addresses forward to their new pages (${app ? 'app build' : 'website build, with _redirects'}); no internal link to an old address.`);
