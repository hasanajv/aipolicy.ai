// Copies the survey codebook from the site (single source of truth) into the API.
// Run after editing site/src/content/survey/report-instrument.json: npm run sync-instrument
import fs from 'node:fs';
const src = new URL('../../site/src/content/survey/report-instrument.json', import.meta.url);
const dst = new URL('../instrument/report-instrument.json', import.meta.url);
fs.copyFileSync(src, dst);
console.log('✓ instrument synced');
