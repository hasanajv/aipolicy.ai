// After make.mjs: drop the non-Latin font subsets (cyrillic, greek, vietnamese) and their @font-face rules — the site's
// text is English; the Latin and Latin-extended subsets stay — to keep the bundle inside the artifact file-count limit.
import fs from 'node:fs';
const OUT = process.argv[2];
const A = `${OUT}/_astro`;
const drop = /-(cyrillic|cyrillic-ext|greek|greek-ext|vietnamese)-\d{3}-(normal|italic)\.[^.]+\.woff2?$/;
let n = 0;
for (const f of fs.readdirSync(A)) if (drop.test(f)) { fs.rmSync(`${A}/${f}`); n++; }
for (const f of fs.readdirSync(A).filter((x) => x.endsWith('.css'))) {
  const css = fs.readFileSync(`${A}/${f}`, 'utf8');
  const out = css.replace(/@font-face\{[^}]*\}/g, (r) => (/-(cyrillic|cyrillic-ext|greek|greek-ext|vietnamese)-\d{3}-/.test(r) ? '' : r));
  if (out !== css) fs.writeFileSync(`${A}/${f}`, out);
}
console.log(`fonts: ${n} non-Latin subset files dropped`);
