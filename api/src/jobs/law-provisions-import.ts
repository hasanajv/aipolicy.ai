// npm run provisions:import — loads the coded release of the AI Law Provision Matrix (api/data/law-provisions/) as
// CANDIDATES (docs/LAW-PROVISION-MATRIX.md §5). Nothing becomes public: a person approves each cell in the admin.
// Idempotent: laws and cells that exist are left as they are.
import fs from 'node:fs';
import { loadConfig } from '../config.js';
import { openDb } from '../open-db.js';
import { migrate } from '../migrate.js';
import { importRelease, type Release } from '../modules/datasets/law-provisions/store.js';

const db = await openDb(loadConfig().databaseUrl);
try {
  await migrate(db);
  const rel = JSON.parse(fs.readFileSync(new URL('../../data/law-provisions/release-1.json', import.meta.url), 'utf8')) as Release;
  console.log(JSON.stringify(await importRelease(db, rel), null, 1));
} finally { await db.close(); }
