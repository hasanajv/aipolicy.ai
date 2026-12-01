// The owner's REVIEW PREVIEW of the observatories (docs/OBSERVATORIES.md §10): a JSON file with the collected CANDIDATES of
// the trackers, in the shapes of the public API, so the owner can judge the format of the observatory pages before
// approving anything. The public API never serves candidates; this file is read only by a site build made with
// PUBLIC_OBS_REVIEW_PREVIEW=1 (never set for production), which labels every page "Review preview — collected, not yet
// reviewed or published". Only real collected items: nothing is invented.
//
//   npm run observatories:preview-export -- --out <file.json>      (an engineer's tool; never scheduled)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import { scrubContactDeep } from '../core/contact-scrub.js';
import { INTEL_OBSERVATORIES } from '../modules/observatories/definitions.js';
import { product } from '../modules/observatories/trackers/registry.js';
import { feed, headlines, indicators, trackerLinkSummary, trackerProfiles, trackerRows } from '../modules/observatories/trackers/query.js';
import { dsRow, indexItem, liveCounts, overview } from '../modules/observatories/trackers/overview.js';
import { observatoryMethod, observatoryRelated } from '../modules/observatories/trackers/method.js';

/** Every tracker item of the preview (all pages), with the same shapes as the public API. */
/** `only`: the observatories to export (all six by default); the others keep their in-build states in the snapshot. */
export async function buildPreview(db: Db, opts: { only?: string[] } = {}) {
  const index = [];
  const observatories: Record<string, unknown> = {};
  for (const o of INTEL_OBSERVATORIES) {
    const ds = await dsRow(db, o);
    if (!ds || ds.status !== 'in_development') continue;
    if (opts.only?.length && !opts.only.includes(o.slug)) continue;
    const l = await liveCounts(db, o, 'preview');
    index.push(indexItem(o, ds, l));
    const p = product(o.slug)!;
    const trackers: Record<string, unknown> = {};
    for (const t of p.trackers) {
      if (t.view === 'profiles') {
        const first = await trackerProfiles(db, t, { pageSize: '100' }, 'preview');
        const profiles = [...first.profiles];
        for (let page = 2; profiles.length < first.total && page <= 10; page++) profiles.push(...(await trackerProfiles(db, t, { pageSize: '100', page: String(page) }, 'preview')).profiles);
        trackers[t.key] = { ...first, profiles, page: 1, pageSize: profiles.length };
        continue;
      }
      if (t.view === 'link') { trackers[t.key] = await trackerLinkSummary(db, t, {}, 'preview'); continue; }   // counts only: the items are a database's
      const first = await trackerRows(db, t, { pageSize: '100' }, 'preview');
      const items = [...first.items];
      for (let page = 2; items.length < first.total && page <= 20; page++) items.push(...(await trackerRows(db, t, { pageSize: '100', page: String(page) }, 'preview')).items);
      trackers[t.key] = { ...first, items, page: 1, pageSize: items.length };
    }
    const f = await feed(db, o.slug, {}, 'preview');
    const feedByMonth: Record<string, unknown> = {};
    for (const m of f.months) feedByMonth[m.month] = await feed(db, o.slug, { month: m.month }, 'preview');
    observatories[o.slug] = { overview: await overview(db, o, ds, l), feed: f, feedByMonth, trackers, indicators: await indicators(db, o.slug, 'preview'), summary: await headlines(db, o.slug, 'preview'),
      method: await observatoryMethod(db, o, ds), related: await observatoryRelated(db, o.slug) };
  }
  return { mode: 'review_preview', generated_at: new Date().toISOString(), label: 'Review preview — collected, not yet reviewed or published', index: { items: index }, observatories };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { loadConfig } = await import('../config.js');
  const { openDb } = await import('../open-db.js');
  await import('../modules/datasets/index.js');   // the scaffold definitions (codebooks)
  const args = process.argv.slice(2);
  const out = args[args.indexOf('--out') + 1];
  if (!args.includes('--out') || !out) { console.error('Usage: npm run observatories:preview-export -- --out <file.json>'); process.exit(2); }
  const db = await openDb(loadConfig().databaseUrl);
  const only = args.includes('--only') ? String(args[args.indexOf('--only') + 1] ?? '').split(',').filter(Boolean) : undefined;
  const data = scrubContactDeep(await buildPreview(db, { only }));   // no e-mail address or telephone number in a published preview
  fs.writeFileSync(out, JSON.stringify(data));
  console.log(`Wrote ${out} (${(fs.statSync(out).size / 1024).toFixed(0)} KB): ${Object.keys(data.observatories).length} observatories, review preview (candidates; never for production).`);
  await db.close?.();
}
