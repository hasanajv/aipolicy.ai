// Algorithm Register: removes the name of a private individual from the public fields of a register entry (standing owner
// rule: private individuals are never named; coordinator request of 8 Dec 2026 for AR-21C8BF4F55, whose imported official
// description names a private claimant). Same approach as scripts/private-names-apply-2026-12-08.mts:
//
//   npx tsx scripts/ar-private-name-2026-12-08.mts --db <DATABASE_URL> --plan <local plan.json> [--dry] [--report <file.json>]
//
// The plan is a LOCAL file, never committed (it holds the names): { records: { <AR id>: { fields: [...], names: [...] } } }.
// Per record, in one transaction: the name is replaced by "[name]" in each listed public field; the original text of each
// field goes into the internal note (internal_note, never public); a new record version (publishing/versions.ts
// recordVersion) with the reason "private individual's name removed, owner rule" (the earlier version keeps the original
// text); an activity-log line (admin_audit). content_hash (the hash of the SOURCE row) is left as it is, so a register
// refresh overwrites the field only when the source entry itself changes. Afterwards the search index is brought in step.
// Idempotent: a field that no longer carries the name is skipped. The report masks the names.
import fs from 'node:fs';
import type { Db } from '../src/db.js';
import { openDb } from '../src/open-db.js';
import { audit } from '../src/admin/auth.js';
import { recordVersion } from '../src/modules/publishing/versions.js';

export const ACTOR = 'system: private-names correction 2026-12-08 (owner rule: private individuals are never named)';
const STAFF = { id: null as unknown as string, name: ACTOR };
const REASON = "private individual's name removed, owner rule";
const FIELDS = new Set(['description_original', 'description_en', 'name_original', 'name_en', 'notes']);
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const nameRe = (n: string) => new RegExp(`(?<![\\p{L}])${esc(n)}(?![\\p{L}])`, 'gu');
const mask = (s: string, names: string[]) => names.reduce((o, n) => o.replace(nameRe(n), '[name]'), s);

export async function applyArNames(db: Db, plan: { records: Record<string, { fields: string[]; names: string[] }> }, dry = false) {
  const out: { id: string; field: string; done: boolean; note: string }[] = [];
  for (const [id, p] of Object.entries(plan.records)) {
    const cols = (await db.query<{ column_name: string }>(`SELECT column_name FROM information_schema.columns WHERE table_name = 'algo_systems'`)).rows.map((r) => r.column_name);
    for (const f of p.fields) if (!FIELDS.has(f) || !cols.includes(f)) throw new Error(`${id}: ${f} is not a public text field of algo_systems`);
    const cur = (await db.query<any>(`SELECT * FROM algo_systems WHERE id = $1`, [id])).rows[0];
    if (!cur) throw new Error(`${id}: not found`);
    const sets: Record<string, string> = {}, originals: string[] = [];
    for (const f of p.fields) {
      const v = String(cur[f] ?? '');
      const next = mask(v, p.names);
      if (next === v) { out.push({ id, field: f, done: false, note: 'no name left in the field' }); continue; }
      sets[f] = next; originals.push(`${f} (original text, before the name was removed on 2026-12-08): ${v}`);
      out.push({ id, field: f, done: !dry, note: `masked: ${mask(v, p.names).slice(0, 200)}` });
    }
    if (dry || !Object.keys(sets).length) continue;
    await db.transaction(async (tx) => {
      const keys = Object.keys(sets);
      const internal = `Internal (never public): ${REASON}. ${originals.join(' | ')}`;
      await tx.query(`UPDATE algo_systems SET ${keys.map((k, i) => `"${k}" = $${i + 2}`).join(', ')}, internal_note = concat_ws(E'\\n\\n', internal_note, $${keys.length + 2}::text), updated_at = now() WHERE id = $1`,
        [id, ...keys.map((k) => sets[k]), internal]);
      await recordVersion(tx, 'algo_systems', id, { by: ACTOR, reason: `${REASON} (fields: ${keys.join(', ')}; the earlier version keeps the original text; coordinator request of 8 Dec 2026)`, origin: 'private_names' });
      await audit({ db: tx }, STAFF, 'private_names.removed', id, { fields: keys, reason: REASON });
    });
  }
  return out;
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop()!)) {
  const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
  const url = arg('--db') ?? process.env.DATABASE_URL;
  if (!url || !arg('--plan')) { console.error('Give --db and --plan.'); process.exit(2); }
  const plan = JSON.parse(fs.readFileSync(arg('--plan')!, 'utf8'));
  const dry = process.argv.includes('--dry');
  const db = await openDb(url);
  try {
    const res = await applyArNames(db, plan, dry);
    let search: unknown = null;
    if (!dry) { try { const { runSearchSync } = await import('../src/jobs/search-sync.js'); await runSearchSync(db, 'ar-private-name'); search = { ok: true }; } catch (e) { search = { error: (e as Error).message.slice(0, 300) }; } }
    const report = { date: '2026-12-08', dry, actor: ACTOR, reason: REASON, results: res, search };
    console.log(JSON.stringify(report, null, 1));
    if (arg('--report')) fs.writeFileSync(arg('--report')!, JSON.stringify(report, null, 1) + '\n');
  } finally { await db.close?.(); }
}
