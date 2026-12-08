import { openDb } from './src/open-db.js';
const db = await openDb(process.env.DATABASE_URL!);
for (const q of process.argv.slice(2)) { const r = await db.query(q); console.log(JSON.stringify(r.rows)); }
await db.close();
