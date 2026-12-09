// Owner decision 15 of 8 Dec 2026 (docs/prompts/OWNER-DECISIONS-2026-12-08.md): sections and part pages still below the
// publication bar of decision 14 after the deep research are removed permanently. Their published records that fit no
// other database stay in the internal database, unpublished with the reason "section removed (owner decision 15)".
// Nothing is deleted; record ids never change.
//
//   DATABASE_URL=pglite://<preview folder> npx tsx scripts/section-removal-2026-12-08.mts [--dry]
//
// Measured table: api/data/research-2026-12/adjudication/section-bar-final.txt (scripts/section-bar.mts).
// Removed here (records):
//   - Public AI Procurement Database (hidden; 977 published notices from 5 source domains, bar: 10): no other database
//     holds contract notices, so they are unpublished with the reason.
//   - Law & Standards parts "Bills step by step" (11) and "Compare proposals" (8), and the AI Policy Pipeline part
//     "Where the debates stand" (6): the p10 step pages, key texts, comparison rows and debates are unpublished with the
//     reason. The bills themselves stay AI Law & Standards records.
// Removed pages without records (0 published): Implementation tracker, Register changes, Chips and export controls.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../src/open-db.js';
import { audit } from '../src/admin/auth.js';
import '../src/modules/datasets/index.js';
import { observatory } from '../src/modules/observatory/registry.js';
import { unpublishByDecision } from '../src/modules/observatory/store.js';
import crypto from 'node:crypto';
import type { Db } from '../src/db.js';

// The unpublish step of the former debates module (src/modules/debates/index.ts setState, removed 9 Dec 2026 with the
// rest of that removed section's code): the next version of the item, unpublished with the reason, plus a history entry.
const canon = (v: unknown): unknown => Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, canon((v as any)[k])])) : v;
async function setState(db: Db, key: string, to: 'unpublished', o: { by: string; reason: string }) {
  const prev = (await db.query<any>(`SELECT item_key, kind, version, human_review, check_status, gate, data FROM p10_items WHERE item_key = $1 AND is_current`, [key])).rows[0];
  if (!prev) return null;
  await db.transaction(async (tx) => {
    await tx.query(`UPDATE p10_items SET is_current = false WHERE item_key = $1 AND version = $2`, [key, prev.version]);
    await tx.query(`INSERT INTO p10_items (item_key, kind, version, is_current, state, held_reason, unpublished_reason, human_review, check_status, gate, data, data_hash, source_file, change_note, created_by)
      VALUES ($1,$2,$3,true,$4,NULL,$5,$6,$7,$8,$9::jsonb,$10,NULL,$5,$11)`,
      [key, prev.kind, prev.version + 1, to, o.reason, prev.human_review, prev.check_status, prev.gate, JSON.stringify(prev.data), crypto.createHash('sha256').update(JSON.stringify(canon(prev.data))).digest('hex'), o.by]);
  });
  await db.query(`INSERT INTO p10_history (item_key, kind, change, note, recorded_by) VALUES ($1,$2,$3,$4,$5)`, [key, prev.kind, to, o.reason, o.by]);
  return true;
}

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REASON = 'section removed (owner decision 15)';
const REFERENCE = 'owner decision 15 of 8 Dec 2026; bar of decision 14 measured in api/data/research-2026-12/adjudication/section-bar-final.txt';
const BY = 'Section removal 2026-12-08 (owner decision 15; system step, not a person\'s review)';
const STAFF = { id: null as unknown as string, name: BY };
const dry = process.argv.includes('--dry');

const url = process.env.DATABASE_URL;
if (!url || url === 'pglite://memory') { console.error('set DATABASE_URL'); process.exit(2); }
const db = await openDb(url);
const report: Record<string, unknown> = { date: '2026-12-08', dry, reason: REASON, reference: REFERENCE };
try {
  const proc = observatory('public-procurement')!;
  const ids = (await db.query<{ id: string }>(`SELECT id FROM obs_records WHERE dataset = 'public-procurement' AND state = 'published' ORDER BY id`)).rows.map((r) => r.id);
  let done = 0;
  if (!dry) for (const id of ids) { const r = await unpublishByDecision(db, proc, id, { by: BY, reason: REASON, reference: REFERENCE }); if (!r.unchanged) done++; }
  if (!dry && done) await audit({ db }, STAFF, `unpublished the published notices of the Public AI Procurement Database (section removed, owner decision 15; kept, not deleted)`, 'public-procurement', { count: done, reason: REASON });
  report.public_procurement = { published_before: ids.length, unpublished: dry ? 0 : done };

  const items = (await db.query<{ item_key: string; kind: string }>(`SELECT item_key, kind FROM p10_items WHERE is_current AND state = 'published' AND kind IN ('bill','key_text','compare_row','debate') ORDER BY kind, item_key`)).rows;
  const byKind: Record<string, number> = {};
  for (const it of items) {
    if (!dry) await setState(db, it.item_key, 'unpublished', { by: BY, reason: REASON });
    byKind[it.kind] = (byKind[it.kind] ?? 0) + 1;
  }
  if (!dry && items.length) await audit({ db }, STAFF, `unpublished the bill step pages, key texts, compare rows and debates (parts removed, owner decision 15; kept, not deleted)`, 'p10', { byKind, reason: REASON });
  report.p10 = { unpublished: dry ? 0 : items.length, by_kind: byKind, keys: items.map((i) => i.item_key) };
} finally { await db.close(); }
const out = path.resolve(HERE, '..', 'data/research-2026-12/adjudication', dry ? 'section-removal-dry-run.json' : 'section-removal-applied.json');
fs.writeFileSync(out, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2).slice(0, 1500));
