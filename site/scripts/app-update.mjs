// Publishes the app's live update with the website: zips app-dist/ into dist/app-update/<version>.zip and writes
// dist/app-update/manifest.json. Installed apps read the manifest, download the zip in the background and switch to it
// the next time they start (see the updater script in BaseLayout.astro). Run after `npm run build:app`.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const app = path.join(root, 'app-dist');
const outDir = path.join(root, 'dist', 'app-update');
const site = 'https://aipolicy.ai';

const bundle = JSON.parse(fs.readFileSync(path.join(app, 'bundle.json'), 'utf8'));
const files = {};
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
  const p = path.join(d, e.name);
  if (e.isDirectory()) return walk(p);
  files[path.relative(app, p).split(path.sep).join('/')] = [fs.readFileSync(p), { mtime: new Date('2026-01-01T00:00:00Z') }];
});
walk(app);
if (!files['index.html']) throw new Error('app-dist has no index.html: run npm run build:app first');
const zip = zipSync(files, { level: 9 });
const checksum = crypto.createHash('sha256').update(zip).digest('hex');

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, `${bundle.version}.zip`), zip);
const manifest = { version: bundle.version, shell: bundle.shell, url: `${site}/app-update/${bundle.version}.zip`, checksum, size: zip.length, builtAt: new Date().toISOString() };
fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`✓ app update ${bundle.version} published with the website (${(zip.length / 1048576).toFixed(1)} MB, native ${bundle.shell})`);
