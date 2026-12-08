import { PGlite } from '@electric-sql/pglite';
import { pgliteExtensions } from '/home/user/aipolicy.ai/design_handoff_aipolicy_site/api/src/db-pglite.ts';
const db = new PGlite('/dev/shm/saf-res/pg', { extensions: await pgliteExtensions() });
const r = await db.query(process.argv[2]);
console.log(JSON.stringify(r.rows));
await db.close();
