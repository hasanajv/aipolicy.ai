// Fails the build if anything from ../internal (or that looks like it) reaches dist/.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(here, '..', process.argv[2] || 'dist');
const internalDir = path.resolve(here, '../../internal');

const banned = ['internal/', 'Backend Readiness Spec', 'Strategic Assessment', '.dc.html'];
if (fs.existsSync(internalDir)) {
  for (const f of fs.readdirSync(internalDir)) banned.push(f.replace(/\.dc\.html$|\.md$/, ''));
}

const problems = [];
const walk = (dir) => {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) { walk(p); continue; }
    const rel = path.relative(dist, p);
    if (/internal/i.test(rel)) problems.push(`file path: ${rel}`);
    if (/\.(html|js|css|json|txt|xml|md)$/.test(name)) {
      const text = fs.readFileSync(p, 'utf8');
      for (const b of banned) if (text.includes(b)) problems.push(`${rel} contains "${b}"`);
    }
  }
};
if (!fs.existsSync(dist)) { console.error('dist/ not found — run astro build first'); process.exit(1); }
walk(dist);
if (problems.length) {
  console.error('✗ internal/ material found in build output:\n  ' + problems.join('\n  '));
  process.exit(1);
}
console.log('✓ No internal/ material in dist/');
