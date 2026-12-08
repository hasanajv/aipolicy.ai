// Read-only query helper: opens the preview DB through the project's lock (waits while held).
import { openDb } from '../src/open-db.js';
const DIR = '/tmp/claude-0/-home-user-aipolicy-ai/f7e7793b-d6d6-5cd2-b4c4-a4a8f9e3c5f6/scratchpad/phase1-pg-after';
const sql = process.argv[2];
let db;
for (let i = 0; i < 200; i++) {
  try { db = await openDb('pglite://' + DIR); break; } catch (e: any) { if (e.code !== 'pglite_locked') throw e; await new Promise((r) => setTimeout(r, 15000)); }
}
if (!db) throw new Error('lock never free');
try { const r = await db.query(sql); console.log(JSON.stringify(r.rows, null, 1)); } finally { await db.close(); }
