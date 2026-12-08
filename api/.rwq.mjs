import { PGlite } from '@electric-sql/pglite';
const db = new PGlite(process.argv[2]);
try { const r = await db.query(process.argv[3]); for (const row of r.rows) console.log(JSON.stringify(row)); } catch (e) { console.log('ERR', e.message); }
await db.close(); process.exit(0);
