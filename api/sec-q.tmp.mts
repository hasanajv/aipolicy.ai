import { PGlite } from '@electric-sql/pglite';
import { writeFileSync } from 'node:fs';
const db = await PGlite.create(process.argv[2]);
const r = await db.query(process.argv[3]);
writeFileSync(process.argv[4] ?? '/dev/stdout', JSON.stringify(r.rows, null, 0) + '\n');
await db.close();
