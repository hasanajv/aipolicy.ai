// Fails the build if anything from ../internal (or that looks like it) reaches dist/.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(here, '..', process.argv[2] || 'dist');
const internalDir = path.resolve(here, '../../internal');

// Real leak markers only: the internal documents' own names and the folder path. Ordinary words ("internal market",
// "README") appear in news articles and must not stop a deploy.
const banned = ['../internal/', 'Backend Readiness Spec', 'Strategic Assessment', '.dc.html'];
if (fs.existsSync(internalDir)) {
  for (const f of fs.readdirSync(internalDir)) if (f.endsWith('.dc.html')) banned.push(f.replace(/\.dc\.html$/, ''));
}

const problems = [];
const walk = (dir) => {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) { walk(p); continue; }
    const rel = path.relative(dist, p);
    if (rel.split(path.sep).includes('internal') || name.endsWith('.dc.html')) problems.push(`file path: ${rel}`);
    if (/\.(html|js|css|json|txt|xml|md)$/.test(name)) {
      const text = fs.readFileSync(p, 'utf8');
      for (const b of banned) if (text.includes(b)) problems.push(`${rel} contains "${b}"`);
    }
  }
};
if (!fs.existsSync(dist)) { console.error(`${path.basename(dist)}/ not found — run astro build first`); process.exit(1); }
walk(dist);
if (problems.length) {
  console.error('✗ internal/ material found in build output:\n  ' + problems.join('\n  '));
  process.exit(1);
}
console.log(`✓ No internal/ material in ${path.basename(dist)}/`);
