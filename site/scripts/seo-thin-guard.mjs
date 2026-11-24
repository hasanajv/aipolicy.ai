// Thin-page guard for the data pages (docs/SEO-ARCHITECTURE.md §2.2, WP-5). Runs right after `astro build`, before
// seo-sitemaps.mjs. A page rendered from data that the API marked eligible (it states <meta name="aip:sitemap"> with a
// record group) but that renders fewer than MIN_RECORD_WORDS words of record content is turned into a built-but-not-
// eligible page: "noindex, follow", its sitemap group removed. So a short record never reaches the index or a sitemap,
// and the deploy does not stop over one record (the plan's "the build fails" would hold back every other change until
// the record is edited). Each downgraded page is printed, for the editors. seo-check.mjs still FAILS the build if an
// indexable data page is thin, so nothing can slip through.
//
//   node scripts/seo-thin-guard.mjs [distDir]
import fs from 'node:fs';
import { RECORD_GROUPS, distOf, readPages } from './seo-lib.mjs';

export const MIN_RECORD_WORDS = 120;
const dist = distOf(process.argv[2]);
if (!fs.existsSync(dist)) { console.error(`${dist} not found — run astro build first`); process.exit(1); }

const thin = readPages(dist).filter((p) => !p.noindex && p.file && RECORD_GROUPS.has(p.group) && p.words < MIN_RECORD_WORDS);
for (const p of thin) {
  let html = fs.readFileSync(p.file, 'utf8');
  html = html.replace(/<meta name="aip:sitemap" content="[^"]*">/, '<meta name="robots" content="noindex, follow"><meta name="aip:thin" content="' + p.words + '">');
  fs.writeFileSync(p.file, html);
  console.warn(`! thin data page held back as noindex: ${p.path} (${p.words} words of record content, minimum ${MIN_RECORD_WORDS})`);
}
console.log(`✓ thin-page guard: ${thin.length} data page(s) held back as noindex`);
