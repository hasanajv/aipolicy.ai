import fs from 'node:fs';
import { openDb } from '../src/open-db.js';
const db = await openDb(process.env.DATABASE_URL!);
const r = await db.query<any>(`SELECT o.id, o.title, o.summary, o.country, o.jurisdiction, o.state, o.date_key, o.origin, o.editor_notes, o.dataset, o.created_at, m.*,
  (SELECT json_agg(to_jsonb(s)) FROM obs_sources s WHERE s.record_id = o.id) AS sources
  FROM acc_mechanisms m JOIN obs_records o ON o.id = m.id ORDER BY o.created_at DESC`);
fs.writeFileSync(process.argv[2], JSON.stringify(r.rows, null, 1));
const st: Record<string, number> = {}; for (const x of r.rows) st[x.state] = (st[x.state] || 0) + 1; console.log(r.rows.length, st);
await db.close?.();
