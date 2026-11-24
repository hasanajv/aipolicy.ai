// Publishes the initial collections of the observatories after the independent source check of 24 November 2026, by
// the owner's decision (docs/architecture/DECISIONS.md, "Publish the initial collections after checking";
// reports/PUBLICATION-2026-11-24.md). Reproducible and idempotent: run it again and nothing changes.
//
//   npx tsx scripts/publish-initial-collections-2026-11-24.mts [--db <DATABASE_URL>] [--verdicts <folder>] [--no-migrate]
//
// --db        the database (default: DATABASE_URL, e.g. pglite:///path/to/folder or postgres://…)
// --verdicts  the folder with the seven verdict files (default: data/snapshot-2026-11/verification/observatories-2026-11-24,
//             copies of reports/verification-2026-11-24-candidates/verdicts-*.json)
// Migrations are applied first (257: the 'owner_decision' approval basis and the holds), then the review list, the search
// index and the dataset snapshots are brought in step so the held records appear in Review and the public views follow. Prints the published and held counts per dataset as
// GET /v1/datasets reports them.
import { openDb } from '../src/open-db.js';
import { migrate } from '../src/migrate.js';
import { publishInitialCollections, VERDICTS_DIR } from '../src/jobs/initial-collections-2026-11.js';
import { syncReview } from '../src/modules/review/sync.js';
import { datasetRoutes } from '../src/routes/datasets.js';
import { syncSearch } from '../src/modules/search/sync.js';
import { snapshotAll } from '../src/jobs/dataset-snapshots.js';

const arg = (name: string) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : undefined; };
const url = arg('--db') ?? process.env.DATABASE_URL;
if (!url) { console.error('Give the database with --db or DATABASE_URL.'); process.exit(2); }
const db = await openDb(url);
try {
  if (!process.argv.includes('--no-migrate')) { const applied = await migrate(db); if (applied.length) console.log(`Migrations applied: ${applied.join(', ')}`); }
  const out = await publishInitialCollections(db, { dir: arg('--verdicts') ?? VERDICTS_DIR, log: console.log });
  for (const o of out.observatories) for (const b of o.blocked) console.log(`  refused by the checklist · ${o.dataset} · ${b.id} · ${b.open.join(' | ')}`);
  for (const b of out.governance.observations.blocked) console.log(`  not confirmed · governance observation ${b.id} · ${b.error}`);
  await syncReview(db, 'publish-initial-collections-2026-11-24');
  // The public views follow at once: the search index and a versioned snapshot of each dataset whose published records changed.
  const cfg = { registryPublicMin: Number(process.env.REGISTRY_PUBLIC_MIN ?? 50), registryCellMin: Number(process.env.REGISTRY_CELL_MIN ?? 10) };
  await syncSearch(db, 'publish-initial-collections-2026-11-24');
  await snapshotAll(db, cfg, [], 'publish-initial-collections-2026-11-24');
  const held = (await db.query<{ dataset: string; n: number }>(`SELECT dataset, count(*)::int AS n FROM pub_holds WHERE state = 'held' GROUP BY 1 ORDER BY 1`)).rows;
  console.log('\nPublished per dataset (GET /v1/datasets) · held for a re-check (Review list):');
  // The public API's own route (GET /v1/datasets), with the configuration's default thresholds.
  const list = await (await datasetRoutes({ db, cfg } as never).request('/')).json() as { items: Record<string, unknown>[] };
  for (const d of list.items) console.log(`  ${String(d.id).padEnd(26)} ${JSON.stringify(d.records ?? d.counts ?? d.statistics ?? null)} · held ${held.find((h) => h.dataset === d.id)?.n ?? 0}`);
} finally { await db.close(); }
