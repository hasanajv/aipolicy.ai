// M2.9: compare a switched-off Register adapter (adapters/pending.ts) with what the register holds, LIVE, before it is
// switched on. `npm run register:compare-adapter -- <key> [--examples]` (keys: frOdap, frLaRochelleVille, …, clGoblab).
// A dry run: it downloads through the shared client (robots.txt, politeness, SSRF guard) and compares with the stored
// rows by the refresh's own pure diff (diffSource). NOTHING is written to the database. Run on the real server (the
// build sandbox cannot resolve public names); switch the adapter on (move it into ADAPTERS) only when the differences are
// understood: new / withdrawn entries and changed fields reflect the source's own updates since 17 Nov 2026.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import { PENDING_ADAPTERS } from './adapters/pending.js';
import { createContext } from './http.js';
import { diffSource } from './refresh.js';

export async function compareAdapter(db: Db, key: string, o: { ctx?: ReturnType<typeof createContext> } = {}) {
  const adapter = PENDING_ADAPTERS[key];
  if (!adapter) throw new Error(`unknown adapter "${key}" (known: ${Object.keys(PENDING_ADAPTERS).join(', ')})`);
  const logs: string[] = [];
  const ctx = o.ctx ?? createContext({ log: (m) => logs.push(m) });
  const out = await adapter.run(ctx);
  const sources = [];
  for (const sid of adapter.sources) {
    const existing = (await db.query<any>(`SELECT * FROM algo_systems WHERE source_id = $1`, [sid])).rows;
    const d = diffSource(sid, out.rows[sid] ?? [], existing, { rekeys: adapter.rekeys });
    const changed = d.changes.filter((c) => c.change === 'changed');
    const fields: Record<string, number> = {};
    for (const c of changed) for (const f of c.fields) fields[f.field] = (fields[f.field] ?? 0) + 1;
    sources.push({ source_id: sid, rows: d.rows, in_register: existing.filter((r) => !r.withdrawn_at).length, new: d.inserts.length, changed: changed.length, withdrawn: d.withdrawn.length,
      unchanged: d.rows - d.inserts.length - changed.length, problems: d.problems.length, changed_fields: fields, examples: d.changes.slice(0, 8),
      equal_to_register: !d.inserts.length && !changed.length && !d.withdrawn.length });
  }
  return { adapter: key, name: adapter.name, written: false, sources, notes: out.notes ?? [], entries_in_source: out.entriesInSource ?? {}, logs };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const key = process.argv[2];
  const { loadConfig } = await import('../config.js');
  const { openDb } = await import('../open-db.js');
  const db = await openDb(loadConfig().databaseUrl);
  try {
    if (!key) throw new Error(`usage: npm run register:compare-adapter -- <key> [--examples]; keys: ${Object.keys(PENDING_ADAPTERS).join(', ')}`);
    const r = await compareAdapter(db, key);
    console.log(`${r.name} (${r.adapter}): dry run, nothing written`);
    for (const s of r.sources) {
      console.log(`  ${s.source_id}: ${s.rows} rows from the source, ${s.in_register} in the register; ${s.unchanged} unchanged, ${s.new} new, ${s.changed} changed, ${s.withdrawn} would be withdrawn${s.equal_to_register ? ' — EQUAL to the register' : ''}`);
      if (Object.keys(s.changed_fields).length) console.log(`    fields that differ: ${Object.entries(s.changed_fields).map(([f, n]) => `${f} ${n}`).join(', ')}`);
      if (process.argv.includes('--examples')) for (const x of s.examples) console.log(`    ${x.change} ${x.system_id} ${x.name?.slice(0, 60) ?? ''}${x.fields.map((f) => `\n       ${f.field}: ${JSON.stringify(f.from)?.slice(0, 140)} -> ${JSON.stringify(f.to)?.slice(0, 140)}`).join('')}`);
    }
    for (const n of r.notes) console.log(`  note: ${n}`);
  } catch (e) { console.error((e as Error).message); process.exitCode = 1; }
  await db.close();
}
