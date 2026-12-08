import fs from 'node:fs';
import { openDb } from './src/open-db.js';
import './src/modules/datasets/index.js';
import { ACCOUNTABILITY } from './src/modules/datasets/accountability/definition.js';
import { loadRecord } from './src/modules/observatory/store.js';
const S = '/tmp/claude-0/-home-user-aipolicy-ai/f7e7793b-d6d6-5cd2-b4c4-a4a8f9e3c5f6/scratchpad/b1remedy';
const lines = fs.readFileSync('data/research-2026-12/remedy/backfill-r1-remedy.jsonl', 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const db = await openDb(`pglite://${S}/db`);
const ids = [...new Set(lines.map((l: any) => l.record_id))];
const out: any = {};
for (const id of ids) {
  const r: any = await loadRecord(db, ACCOUNTABILITY, id as string);
  if (!r) { out[id as string] = null; continue; }
  const keep: any = { state: r.state, title: r.title, events: r.events, sources: r.sources.map((s: any) => [s.url, s.licence_open, s.role, s.source_type]) };
  for (const f of ACCOUNTABILITY.fields) keep[f.name] = r[f.name];
  out[id as string] = keep;
}
fs.writeFileSync(`${S}/records-before.json`, JSON.stringify(out, null, 1));
const prov = await db.query(`SELECT count(*) FROM rec_field_provenance`).catch((e) => String(e));
console.log(ids.length, Object.values(out).filter((x) => !x).length, JSON.stringify((prov as any).rows ?? prov));
await db.close();
