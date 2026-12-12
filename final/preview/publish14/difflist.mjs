// publish14/{website,app} vs the live bundles (both: publish13). Usage: node difflist.mjs website|app
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)); const K = process.argv[2];
const A = path.join(here, '../publish13', K), B = path.join(here, K);
const walk = (d, r = '') => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name), r + e.name + '/') : [r + e.name]);
const h = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const a = new Set(walk(A)), b = walk(B).sort();
const changed = [], added = [], removed = [...a].filter((f) => !fs.existsSync(path.join(B, f))).sort();
for (const f of b) { if (!a.has(f)) added.push(f); else if (h(path.join(A, f)) !== h(path.join(B, f))) changed.push(f); }
const size = (l) => l.reduce((n, f) => n + fs.statSync(path.join(B, f)).size, 0);
const up = [...changed, ...added];
fs.writeFileSync(path.join(here, `${K}-update-files.json`), JSON.stringify(Object.fromEntries(up.map((f) => [f, f])), null, 1) + '\n');
fs.writeFileSync(path.join(here, `${K}-update-nulls.json`), JSON.stringify(removed, null, 1) + '\n');
fs.writeFileSync(path.join(here, `${K}-lists.json`), JSON.stringify({ changed, added, removed, files: b.length, prevFiles: a.size, total: size(b), upload: size(up) }, null, 1));
console.log(K, { files: b.length, prevFiles: a.size, totalMB: (size(b) / 1e6).toFixed(1), changed: changed.length, added: added.length, removed: removed.length, uploadBytes: size(up), uploadFiles: up.length, entries: up.length + removed.length });
console.log(' changed:', changed.join(' ')); console.log(' added:', added.join(' ')); console.log(' removed:', removed.join(' '));
