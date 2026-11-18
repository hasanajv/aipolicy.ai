// Copies the respondent runner's English interface strings from the site (the single source of truth) into the API, so
// the admin can offer them for translation into languages that have no built-in interface file (Research Lab, M7.1+).
// `required`: the keys every built-in translation covers (what a respondent sees inside a study); the other keys fall
// back to English. Run after editing site/src/content/experiment-runner.json or experiment-runner-i18n.json:
//   npm run lab:sync-interface        (a test fails while the copy is out of date)
import fs from 'node:fs';
const read = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url), 'utf8'));
const flat = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (k.startsWith('_') ? [] : v && typeof v === 'object' && !Array.isArray(v) ? flat(v, `${p}${k}.`) : typeof v === 'string' ? [[`${p}${k}`, v]] : []));
const en = Object.fromEntries(flat(read('../../site/src/content/experiment-runner.json')));
const i18n = read('../../site/src/content/experiment-runner-i18n.json');
const built = Object.keys(i18n).filter((k) => !k.startsWith('_'));
const sets = built.map((l) => new Set(flat(i18n[l]).map(([k]) => k)));
const required = Object.keys(en).filter((k) => sets.every((s) => s.has(k)));
const out = { builtIn: ['en', ...built], required, en };
fs.writeFileSync(new URL('../src/experiments/runner-interface.ts', import.meta.url), `// GENERATED from site/src/content/experiment-runner*.json by scripts/sync-runner-interface.mjs — run \`npm run lab:sync-interface\`.
// Kept as a module so the admin demo can bundle it. test/lab-languages.test.ts checks it matches the site files.
export const RUNNER_INTERFACE: { builtIn: string[]; required: string[]; en: Record<string, string> } = ${JSON.stringify(out, null, 2)};
`);
console.log(`✓ runner interface synced: ${Object.keys(en).length} strings, ${required.length} required, built-in ${out.builtIn.join(', ')}`);
