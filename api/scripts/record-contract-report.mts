// npm run contract:report [-- --out <file>]
// Writes the record-contract status (warn mode) of the database in DATABASE_URL — or, without it, of a fresh in-memory
// database migrated from zero — to docs/architecture/RECORD-CONTRACT-STATUS.md.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../src/open-db.js';
import { migrate } from '../src/migrate.js';
import { recordContract, contractMarkdown } from '../src/modules/quality/record-contract.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const i = process.argv.indexOf('--out');
const out = i > 0 ? process.argv[i + 1]! : path.resolve(here, '../../docs/architecture/RECORD-CONTRACT-STATUS.md');
const url = process.env.DATABASE_URL || 'pglite://memory';
const db = await openDb(url);
try {
  await migrate(db);
  const label = url.startsWith('pglite://memory') ? 'a fresh database migrated from zero (schema only)' : process.env.CONTRACT_DB_LABEL ?? 'the configured database';
  fs.writeFileSync(out, contractMarkdown(await recordContract(db), { engine: url.startsWith('pglite') ? 'PGlite' : 'PostgreSQL', database: label, at: new Date().toISOString().slice(0, 10) }) + '\n');
  console.log(`contract:report: written ${out}`);
} finally { await db.close(); }
