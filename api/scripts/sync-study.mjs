// Writes src/experiments/studies/<name>.ts from data/studies/<name>.json, so the admin's "New study" templates (and
// the admin demo, which runs in the browser) offer exactly the study in the data file. A test fails if they differ.
//   node scripts/sync-study.mjs [module-2-conjoint module-3-inbox]
import fs from 'node:fs';
import path from 'node:path';
const names = process.argv.length > 2 ? process.argv.slice(2) : ['module-2-conjoint', 'module-3-inbox'];
for (const name of names) {
const root = path.resolve(import.meta.dirname, '..');
const json = JSON.parse(fs.readFileSync(path.join(root, 'data/studies', `${name}.json`), 'utf8'));
const out = path.join(root, 'src/experiments/studies', `${name}.ts`);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, `// GENERATED from api/data/studies/${name}.json by scripts/sync-study.mjs — edit the JSON, then run \`npm run lab:sync-study\`.\n// Kept as a module (not read from disk) so the admin demo can bundle it. test/study.test.ts checks it matches the JSON.\nexport const STUDY = ${JSON.stringify(json, null, 2)};\n`);
console.log('wrote', path.relative(root, out));
}
