// Removes the pages of every feature that is off (content/features.json; owner decision 1 Dec 2026, "Everything
// visible is Live") from a finished build: `node scripts/drop-hidden-pages.mjs [distDir]` (default dist).
// Their old addresses forward to the feature's fallback (scripts/seo-redirects.mjs). The admin panel is not touched.
import fs from 'node:fs';
import path from 'node:path';
import { hiddenRoutes } from './features-lib.mjs';

const dist = path.resolve(new URL('..', import.meta.url).pathname, process.argv[2] || 'dist');
if (!fs.existsSync(dist)) { console.error(`${dist} not found — run astro build first`); process.exit(1); }
let n = 0;
for (const h of hiddenRoutes()) {
  const dir = path.join(dist, h.route);
  if (h.prefix) { if (fs.existsSync(dir)) { fs.rmSync(dir, { recursive: true, force: true }); n++; } continue; }
  const index = path.join(dir, 'index.html');
  if (!fs.existsSync(index)) continue;
  fs.rmSync(index);
  n++;
  // Remove the folder when nothing else of the build lives in it (a hidden page may hold pages that stay, e.g. /registry/incident-map/).
  try { if (!fs.readdirSync(dir).length) fs.rmdirSync(dir); } catch {}
}
console.log(`✓ ${n} page(s) of features that are switched off removed from ${path.basename(dist)}/`);
