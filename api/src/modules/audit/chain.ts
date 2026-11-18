// M1.13 — the tamper-evident activity log: verification and off-database anchoring.
//
// The chain itself is written by the database (migration 045: a BEFORE INSERT trigger on admin_audit computes seq,
// prev_hash and entry_hash; UPDATE, DELETE and TRUNCATE are refused). This module only reads:
//
//   verifyChain(db)        recomputes every entry_hash in seq order with the same SQL functions and reports the FIRST
//                          broken link (an altered entry, a broken link, a gap, an entry outside the chain, a head that
//                          does not match the last entry, an anchor that no longer matches);
//   anchorChain(db, root)  verifies, then writes the latest seq, hash and count to the archive storage
//                          (<root>/audit-anchors/<date>.json and one line in anchors.jsonl). The worker job
//                          "audit-anchor" runs it daily. Anchors are what make a rewrite by someone with database
//                          superuser rights detectable: copies kept off the server keep hashes the database cannot change.
//
// Shared evidence-core module (scripts/check-boundaries.mjs R4): no imports from datasets, routes or admin.
import fs from 'node:fs';
import path from 'node:path';
import type { Db } from '../../db.js';

export const GENESIS = '0'.repeat(64);
const BATCH = 2000;

export type BreakReason = 'entry_altered' | 'link_broken' | 'gap' | 'unchained' | 'head_mismatch' | 'anchor_mismatch';
export interface ChainBreak { seq: number | null; id: number | null; reason: BreakReason; detail: string }
export interface ChainReport {
  ok: boolean;
  count: number;              // entries checked (rows in admin_audit)
  head: { seq: number; hash: string } | null;
  lastHash: string | null;    // entry_hash of the last entry
  firstBreak: ChainBreak | null;
  anchorsChecked: number;
  checkedAt: string;
}
export interface Anchor { at: string; seq: number; hash: string; count: number; verified: boolean }

const REASON_TEXT: Record<BreakReason, string> = {
  entry_altered: 'the entry no longer matches its hash (its content was changed)',
  link_broken: 'the entry does not point to the hash of the entry before it',
  gap: 'entries are missing from the sequence',
  unchained: 'entries exist outside the chain (written while the chain trigger was switched off)',
  head_mismatch: 'the stored head of the chain does not match the last entry (entries at the end were removed or added)',
  anchor_mismatch: 'an anchored hash no longer matches the entry it was taken from (the chain was rewritten)',
};
export const reasonText = (r: BreakReason) => REASON_TEXT[r];

/** Recomputes the whole chain. `anchors`: earlier anchors to compare with (read from the archive storage). */
export async function verifyChain(db: Db, o: { anchors?: Anchor[] } = {}): Promise<ChainReport> {
  const checkedAt = new Date().toISOString();
  const head = (await db.query<{ seq: string; hash: string }>('SELECT seq::text, hash FROM audit_chain_head WHERE id = 1')).rows[0];
  let firstBreak: ChainBreak | null = null;
  const brk = (b: ChainBreak) => { firstBreak ??= b; };

  let lastSeq = 0, lastHash = GENESIS, count = 0;
  for (;;) {
    const { rows } = await db.query<{ id: string; seq: string; prev_hash: string | null; entry_hash: string | null; computed: string | null }>(
      `SELECT id::text, seq::text, prev_hash, entry_hash,
              aip_audit_hash(coalesce(prev_hash, ''), aip_audit_canonical(seq, actor_id, actor_name, action, target, detail, at)) AS computed
         FROM admin_audit WHERE admin_audit.seq > $1 ORDER BY admin_audit.seq LIMIT ${BATCH}`, [lastSeq]);
    for (const r of rows) {
      const seq = Number(r.seq), id = Number(r.id);
      count++;
      if (!firstBreak) {
        if (seq !== lastSeq + 1) brk({ seq, id, reason: 'gap', detail: `expected entry ${lastSeq + 1}, found ${seq}` });
        else if (r.prev_hash !== lastHash) brk({ seq, id, reason: 'link_broken', detail: `entry ${seq}` });
        else if (r.computed !== r.entry_hash) brk({ seq, id, reason: 'entry_altered', detail: `entry ${seq}` });
      }
      lastSeq = seq;
      lastHash = r.entry_hash ?? '';
    }
    if (rows.length < BATCH) break;
  }
  const unchained = (await db.query<{ n: number; id: string | null }>('SELECT count(*)::int AS n, min(id)::text AS id FROM admin_audit WHERE seq IS NULL')).rows[0]!;
  if (unchained.n > 0) { count += unchained.n; brk({ seq: null, id: Number(unchained.id), reason: 'unchained', detail: `${unchained.n} entr${unchained.n === 1 ? 'y' : 'ies'}` }); }
  if (!head) brk({ seq: null, id: null, reason: 'head_mismatch', detail: 'the head row is missing' });
  else if (Number(head.seq) !== lastSeq || head.hash !== lastHash) brk({ seq: lastSeq || null, id: null, reason: 'head_mismatch', detail: `head says entry ${head.seq}, the last entry is ${lastSeq}` });

  const anchors = o.anchors ?? [];
  if (anchors.length) {
    const want = anchors.filter((a) => a.seq > 0);
    const found = new Map((await db.query<{ seq: string; entry_hash: string }>('SELECT seq::text, entry_hash FROM admin_audit WHERE seq = ANY($1::bigint[])', [want.map((a) => String(a.seq))])).rows.map((r) => [Number(r.seq), r.entry_hash]));
    for (const a of want.sort((x, y) => x.seq - y.seq)) {
      if (found.get(a.seq) !== a.hash) { brk({ seq: a.seq, id: null, reason: 'anchor_mismatch', detail: `anchor of ${a.at.slice(0, 10)} (entry ${a.seq})` }); break; }
    }
  }
  return { ok: !firstBreak, count, head: head ? { seq: Number(head.seq), hash: head.hash } : null, lastHash: lastSeq ? lastHash : null, firstBreak, anchorsChecked: anchors.length, checkedAt };
}

const anchorDir = (root: string) => path.join(root, 'audit-anchors');

/** Every anchor written so far (oldest first). A damaged line is skipped, not fatal. */
export function readAnchors(root: string): Anchor[] {
  const file = path.join(anchorDir(root), 'anchors.jsonl');
  if (!fs.existsSync(file)) return [];
  const out: Anchor[] = [];
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try { const a = JSON.parse(line) as Anchor; if (Number.isInteger(a.seq) && typeof a.hash === 'string') out.push(a); } catch { /* skip */ }
  }
  return out;
}

/** Verifies the chain against the database and all earlier anchors, then writes a new anchor. */
export async function anchorChain(db: Db, root: string, now = new Date()): Promise<{ report: ChainReport; anchor: Anchor; file: string }> {
  const report = await verifyChain(db, { anchors: readAnchors(root) });
  const anchor: Anchor = { at: now.toISOString(), seq: report.head?.seq ?? 0, hash: report.head?.hash ?? GENESIS, count: report.count, verified: report.ok };
  const dir = anchorDir(root);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${anchor.at.slice(0, 10)}.json`);
  fs.writeFileSync(file, JSON.stringify({ ...anchor, firstBreak: report.firstBreak, note: 'Latest hash of the aipolicy activity log (admin_audit). Keep a copy off the server.' }, null, 1) + '\n');
  fs.appendFileSync(path.join(dir, 'anchors.jsonl'), JSON.stringify(anchor) + '\n');
  return { report, anchor, file: path.relative(root, file) };
}

/** The last stored verification result (settings 'audit.chain.verification'), for the Activity page. */
export async function saveVerification(db: Db, report: ChainReport, by: string) {
  await db.query(`INSERT INTO settings (key, value, updated_by, updated_at) VALUES ('audit.chain.verification', $1::jsonb, $2, now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`, [JSON.stringify(report), by]);
}
export async function lastVerification(db: Db): Promise<(ChainReport & { by: string | null }) | null> {
  const r = (await db.query<{ value: ChainReport; updated_by: string | null }>(`SELECT value, updated_by FROM settings WHERE key = 'audit.chain.verification'`)).rows[0];
  return r ? { ...r.value, by: r.updated_by } : null;
}
