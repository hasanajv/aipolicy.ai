// The owner's REVIEW PREVIEW of the daily top AI stories (docs/NEWS-DIGEST.md; the observatories' pattern,
// docs/OBSERVATORIES.md §10): the latest day's digest with its items still WAITING for approval, in the public shape, so
// the owner can see the format before anything is approved. The public API never serves an unapproved day; this file is
// read only by a site build made with PUBLIC_NEWS_DIGEST_REVIEW_PREVIEW=1 (never set for production), which labels the
// digest "Review preview — selected by the rules, not yet approved or published". Only real collected items.
//
//   npm run news:digest-preview-export -- --out <file.json> [--day YYYY-MM-DD]      (an engineer's tool; never scheduled)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { previewDigest } from '../news/digest.js';
import { scrubContactDeep } from '../core/contact-scrub.js';

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { loadConfig } = await import('../config.js');
  const { openDb } = await import('../open-db.js');
  const args = process.argv.slice(2);
  const out = args[args.indexOf('--out') + 1];
  if (!args.includes('--out') || !out) { console.error('Usage: npm run news:digest-preview-export -- --out <file.json> [--day YYYY-MM-DD]'); process.exit(2); }
  const day = args.includes('--day') ? args[args.indexOf('--day') + 1] : null;
  const db = await openDb(loadConfig().databaseUrl);
  const d = scrubContactDeep(await previewDigest(db, day));   // no e-mail address or telephone number in a published preview
  if (!d) { console.error('No digest has been built yet.'); process.exit(1); }
  fs.writeFileSync(out, JSON.stringify({ ...d, generated_at: new Date().toISOString(), label: 'Review preview — selected by the rules, not yet approved or published' }));
  console.log(`Wrote ${out}: ${d.items.length} stories of ${d.day} (review preview; never for production).`);
  await db.close?.();
}
