// M2.8 — canonical Register system records (migration 176; docs/DEDUPLICATION.md §8).
//
// A canonical system = a connected group of Algorithm Register entries joined by CONFIRMED SAME_SYSTEM relationships
// (rel_all: duplicate-review "same system" decisions in dd_links, and confirmed SAME_SYSTEM rows of rel_relationships).
// Only a person's decision forms or changes a group; an open pair or a proposal never does.
//
// The entries are only READ: nothing here writes algo_systems. Each source entry stays exactly as its register publishes it.
//
// Stable ids: 'SYS-' + 10 hex of sha256 of the first member (smallest entry id) at formation, never changed or reused.
// Two systems that come to share entries → the older keeps its id, the other is 'merged' into it (its id resolves).
// A group that splits → the system keeps the part with its anchor entry (else the part holding most of its entries);
// the rest forms new systems. A system left with no group is 'dissolved' (kept). Every change: algo_canonical_history.
//
// Admin only (a public page needs approved wording: migration-plan M2.8 [COPY]).
import { createHash } from 'node:crypto';
import type { Db } from '../../db.js';

const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : v == null ? null : String(v));
const derive = (entry: string) => `SYS-${createHash('sha256').update(`algo-canonical|${entry}`).digest('hex').slice(0, 10).toUpperCase()}`;
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Confirmed SAME_SYSTEM links between Register entries, from the unified layer. */
async function confirmedLinks(db: Db) {
  return (await db.query<{ a: string; b: string }>(`SELECT from_id AS a, to_id AS b FROM rel_all
      WHERE relation = 'SAME_SYSTEM' AND status = 'confirmed' AND from_type = 'algo_systems' AND to_type = 'algo_systems'`)).rows;
}

/** Connected groups (two or more entries), each sorted, the list sorted by first entry. Pure. */
export function groupsOf(links: { a: string; b: string }[]): string[][] {
  const parent = new Map<string, string>();
  const find = (x: string): string => { let r = x; while (parent.get(r) !== r) r = parent.get(r)!; let y = x; while (parent.get(y) !== r) { const n = parent.get(y)!; parent.set(y, r); y = n; } return r; };
  for (const { a, b } of links) {
    if (!parent.has(a)) parent.set(a, a);
    if (!parent.has(b)) parent.set(b, b);
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent.set(cmp(ra, rb) < 0 ? rb : ra, cmp(ra, rb) < 0 ? ra : rb);
  }
  const groups = new Map<string, string[]>();
  for (const x of parent.keys()) { const r = find(x); (groups.get(r) ?? groups.set(r, []).get(r)!).push(x); }
  return [...groups.values()].filter((g) => g.length > 1).map((g) => g.sort(cmp)).sort((x, y) => cmp(x[0]!, y[0]!));
}

/**
 * Bring the canonical systems in step with the confirmed links. Runs in the caller's transaction (no transaction of its
 * own), so a decision and its effect on the systems are one unit. Idempotent: a second run changes nothing.
 */
export async function syncCanonicalSystems(db: Db, by: string) {
  const groups = groupsOf(await confirmedLinks(db));
  const systems = (await db.query<{ id: string; anchor_entry: string; status: string; created_at: unknown }>(`SELECT id, anchor_entry, status, created_at FROM algo_canonical_systems ORDER BY created_at, id`)).rows;
  const byId = new Map(systems.map((s) => [s.id, s]));
  const members = (await db.query<{ entry_id: string; system_id: string }>(`SELECT entry_id, system_id FROM algo_canonical_members`)).rows;
  const current = new Map(members.map((m) => [m.entry_id, m.system_id]));
  const groupOf = new Map<string, number>();
  groups.forEach((g, i) => g.forEach((e) => groupOf.set(e, i)));
  const stats = { groups: groups.length, formed: 0, revived: 0, merged: 0, dissolved: 0, entries_added: 0, entries_removed: 0 };
  const hist = (system: string, event: string, entry: string | null = null, other: string | null = null, detail: Record<string, unknown> = {}) =>
    db.query(`INSERT INTO algo_canonical_history (system_id, event, entry_id, other_id, detail, by) VALUES ($1,$2,$3,$4,$5::jsonb,$6)`, [system, event, entry, other, JSON.stringify(detail), by]);

  // Which group each active system owns.
  const owners = new Map<number, string[]>();
  for (const s of systems.filter((x) => x.status === 'active')) {
    let g = groupOf.get(s.anchor_entry);
    if (g === undefined) {
      const tally = new Map<number, number>();
      for (const m of members) if (m.system_id === s.id && groupOf.has(m.entry_id)) tally.set(groupOf.get(m.entry_id)!, (tally.get(groupOf.get(m.entry_id)!) ?? 0) + 1);
      g = [...tally.entries()].sort((a, b) => b[1] - a[1] || cmp(groups[a[0]]![0]!, groups[b[0]]![0]!))[0]?.[0];
    }
    if (g !== undefined) (owners.get(g) ?? owners.set(g, []).get(g)!).push(s.id);
  }

  const desired = new Map<string, string>();   // entry → system
  const keep = new Set<string>();
  for (const [i, g] of groups.entries()) {
    const own = owners.get(i) ?? [];
    let id: string;
    if (!own.length) {
      id = derive(g[0]!);
      for (let n = 2; byId.has(id) && byId.get(id)!.status !== 'dissolved'; n++) id = `${derive(g[0]!)}-${n}`;
      if (byId.has(id)) {
        await db.query(`UPDATE algo_canonical_systems SET status = 'active', updated_at = now() WHERE id = $1`, [id]);
        await hist(id, 'revived', null, null, { entries: g }); stats.revived++;
      } else {
        await db.query(`INSERT INTO algo_canonical_systems (id, anchor_entry) VALUES ($1,$2)`, [id, g[0]]);
        byId.set(id, { id, anchor_entry: g[0]!, status: 'active', created_at: new Date() });
        await hist(id, 'formed', null, null, { entries: g }); stats.formed++;
      }
    } else {
      id = own[0]!;   // systems are read oldest first
      for (const other of own.slice(1)) {
        await db.query(`UPDATE algo_canonical_systems SET status = 'merged', merged_into = $2, updated_at = now() WHERE id = $1`, [other, id]);
        await db.query(`UPDATE algo_canonical_systems SET merged_into = $2, updated_at = now() WHERE merged_into = $1`, [other, id]);
        await hist(other, 'merged_into', null, id); await hist(id, 'absorbed', null, other); stats.merged++;
        byId.get(other)!.status = 'merged';
      }
    }
    keep.add(id);
    for (const e of g) desired.set(e, id);
  }

  for (const [entry, sys] of current) {
    const want = desired.get(entry);
    if (want === sys) continue;
    if (!want) { await db.query(`DELETE FROM algo_canonical_members WHERE entry_id = $1`, [entry]); await hist(sys, 'entry_removed', entry); stats.entries_removed++; }
    else { await db.query(`UPDATE algo_canonical_members SET system_id = $2, added_at = now() WHERE entry_id = $1`, [entry, want]); await hist(sys, 'entry_removed', entry, want); await hist(want, 'entry_added', entry, sys); stats.entries_added++; stats.entries_removed++; }
  }
  for (const [entry, sys] of desired) {
    if (current.has(entry)) continue;
    await db.query(`INSERT INTO algo_canonical_members (entry_id, system_id) VALUES ($1,$2)`, [entry, sys]);
    await hist(sys, 'entry_added', entry); stats.entries_added++;
  }
  for (const s of byId.values()) if (s.status === 'active' && !keep.has(s.id)) {
    await db.query(`UPDATE algo_canonical_systems SET status = 'dissolved', updated_at = now() WHERE id = $1`, [s.id]);
    await hist(s.id, 'dissolved'); stats.dissolved++;
  }
  const active = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM algo_canonical_systems WHERE status = 'active'`)).rows[0]!.n;
  return { ...stats, active };
}

export const runCanonicalSync = (outer: Db, by: string) => outer.transaction((tx) => syncCanonicalSystems(tx, by));

// ------------------------------------------------------------------ reading (admin)

/** The source fields of an entry, exactly as stored from its register (never edited here). */
const ENTRY_COLS = `a.id, a.source_id, a.source_record_id, a.entry_url, a.retrieved_at, a.jurisdiction, a.level, a.subnational_unit, a.public_body, a.name_original, a.name_en, a.language,
  a.description_original, a.src_status, a.status, a.start_date, a.developer, a.developer_type, a.hidden_at, a.withdrawn_at, a.content_hash`;

export async function listCanonicalSystems(db: Db, q: { status?: string; q?: string; page?: string }) {
  const status = ['active', 'merged', 'dissolved', 'all'].includes(q.status ?? '') ? q.status! : 'active';
  const params: unknown[] = [];
  const where: string[] = [];
  if (status !== 'all') { params.push(status); where.push(`s.status = $${params.length}`); }
  if (q.q?.trim()) { params.push(`%${q.q.trim().toLowerCase()}%`); where.push(`(lower(s.id) LIKE $${params.length} OR EXISTS (SELECT 1 FROM algo_canonical_members m JOIN algo_systems a ON a.id = m.entry_id WHERE m.system_id = s.id AND (lower(coalesce(a.name_en, a.name_original)) LIKE $${params.length} OR lower(a.id) LIKE $${params.length})))`); }
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const page = Math.max(1, Number(q.page) || 1), pageSize = 50;
  const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM algo_canonical_systems s ${w}`, params)).rows[0]!.n;
  const items = (await db.query<any>(`SELECT s.id, s.status, s.merged_into, s.anchor_entry, s.created_at, s.updated_at,
      (SELECT count(*)::int FROM algo_canonical_members m WHERE m.system_id = s.id) AS entries,
      (SELECT coalesce(array_agg(DISTINCT a.source_id ORDER BY a.source_id), '{}') FROM algo_canonical_members m JOIN algo_systems a ON a.id = m.entry_id WHERE m.system_id = s.id) AS sources,
      (SELECT coalesce(array_agg(DISTINCT a.jurisdiction ORDER BY a.jurisdiction), '{}') FROM algo_canonical_members m JOIN algo_systems a ON a.id = m.entry_id WHERE m.system_id = s.id) AS jurisdictions,
      (SELECT coalesce(a.name_en, a.name_original) FROM algo_systems a WHERE a.id = s.anchor_entry) AS anchor_name
    FROM algo_canonical_systems s ${w} ORDER BY s.created_at DESC, s.id LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`, params)).rows
    .map((r) => ({ ...r, created_at: iso(r.created_at), updated_at: iso(r.updated_at) }));
  const counts = (await db.query<any>(`SELECT status, count(*)::int AS n FROM algo_canonical_systems GROUP BY 1 ORDER BY 1`)).rows;
  return { items, total, page, pageSize, status, counts };
}

/** One system: its entries verbatim, the confirmed links that join them (who, when, reason), its history. A merged id → moved_to. */
export async function canonicalSystem(db: Db, id: string) {
  if (!/^SYS-[0-9A-F]{10}(-[0-9]+)?$/.test(id)) return null;
  const s = (await db.query<any>(`SELECT * FROM algo_canonical_systems WHERE id = $1`, [id])).rows[0];
  if (!s) return null;
  if (s.status === 'merged') return { moved_to: s.merged_into as string, system: { id: s.id, status: s.status } };
  const entries = (await db.query<any>(`SELECT ${ENTRY_COLS}, m.added_at FROM algo_canonical_members m JOIN algo_systems a ON a.id = m.entry_id WHERE m.system_id = $1 ORDER BY a.id`, [id])).rows
    .map((r) => ({ ...r, retrieved_at: iso(r.retrieved_at), hidden_at: iso(r.hidden_at), withdrawn_at: iso(r.withdrawn_at), added_at: iso(r.added_at) }));
  const ids = entries.map((e) => e.id);
  const links = ids.length ? (await db.query<any>(`SELECT key, origin, from_id, to_id, basis_detail, decided_by, decided_at, decision_reason FROM rel_all
      WHERE relation = 'SAME_SYSTEM' AND status = 'confirmed' AND from_type = 'algo_systems' AND from_id = ANY($1::text[]) ORDER BY from_id, to_id`, [ids])).rows.map((r) => ({ ...r, decided_at: iso(r.decided_at) })) : [];
  const history = (await db.query<any>(`SELECT event, entry_id, other_id, detail, by, at FROM algo_canonical_history WHERE system_id = $1 ORDER BY id`, [id])).rows.map((r) => ({ ...r, at: iso(r.at) }));
  return { system: { id: s.id, status: s.status, anchor_entry: s.anchor_entry, created_at: iso(s.created_at), updated_at: iso(s.updated_at) }, entries, links, history,
    note: 'Each entry is shown exactly as its official register publishes it; the platform never edits or hides an entry to form a system.' };
}

/** The system an entry belongs to (admin Register screens). */
export async function systemOfEntry(db: Db, entryId: string) {
  return (await db.query<{ system_id: string }>(`SELECT m.system_id FROM algo_canonical_members m JOIN algo_canonical_systems s ON s.id = m.system_id AND s.status = 'active' WHERE m.entry_id = $1`, [entryId])).rows[0]?.system_id ?? null;
}
