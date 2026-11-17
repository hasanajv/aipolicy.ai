// Reading and writing register rows. One place for the column list, so the import and the monthly refresh write
// exactly the same shape.
import type { Db } from '../db.js';
import { SPEC_FIELDS, DIFF_FIELDS } from './constants.js';
import { norm, yearOf, contentHash, type RegisterRow } from './merge.js';

const OURS = ['id', 'workbook_id', 'kind', 'possible_duplicate_of', 'start_year', 'body_norm', 'content_hash', 'first_seen', 'last_seen'] as const;
const COLS = [...OURS, ...SPEC_FIELDS];
const TYPE = (c: string) => (c === 'start_year' ? 'integer' : c === 'retrieved_at' ? 'timestamptz' : 'text');
const RECORDSET = COLS.map((c) => `"${c}" ${TYPE(c)}`).join(', ');
const LIST = COLS.map((c) => `"${c}"`).join(', ');

export const hashOf = (r: object) => contentHash(r as Record<string, unknown>, DIFF_FIELDS);
const shape = (r: RegisterRow, snapshot: string) => ({ ...r, workbook_id: r.workbook_id ?? null, possible_duplicate_of: r.possible_duplicate_of ?? null,
  start_year: yearOf(r.start_date), body_norm: norm(r.public_body), content_hash: hashOf(r), first_seen: snapshot, last_seen: snapshot });

/** Insert rows that are not in the register yet. Existing rows are left exactly as they are. Returns the ids inserted. */
export async function insertSystems(db: Db, rows: RegisterRow[], snapshot: string): Promise<string[]> {
  const out: string[] = [];
  for (let i = 0; i < rows.length; i += 400) {
    const batch = rows.slice(i, i + 400).map((r) => shape(r, snapshot));
    const res = await db.query<{ id: string }>(`INSERT INTO algo_systems (${LIST}) SELECT ${LIST} FROM jsonb_to_recordset($1::jsonb) AS x(${RECORDSET})
      ON CONFLICT DO NOTHING RETURNING id`, [JSON.stringify(batch)]);
    out.push(...res.rows.map((r) => r.id));
  }
  return out;
}

/** Overwrite the source fields of existing rows (import --force, and changed rows in a refresh). Tracking columns are kept. */
export async function updateSystems(db: Db, rows: RegisterRow[], lastSeen: string): Promise<void> {
  const set = [...SPEC_FIELDS, 'kind', 'start_year', 'body_norm', 'content_hash'].map((c) => `"${c}" = x."${c}"`).join(', ');
  for (let i = 0; i < rows.length; i += 400) {
    const batch = rows.slice(i, i + 400).map((r) => shape(r, lastSeen));
    await db.query(`UPDATE algo_systems s SET ${set}, last_seen = x.last_seen, updated_at = now()
      FROM jsonb_to_recordset($1::jsonb) AS x(${RECORDSET}) WHERE s.id = x.id`, [JSON.stringify(batch)]);
  }
}

export interface Snapshot { id: string; kind: 'baseline' | 'refresh'; data_as_of: string; built_at: string | null; imported_at: string; manifest: any; stats: any }
/** The snapshot the public API describes: the latest one. */
export async function currentSnapshot(db: Db): Promise<Snapshot | null> {
  return (await db.query<Snapshot>(`SELECT id, kind, data_as_of, built_at, imported_at, manifest, stats FROM algo_snapshots ORDER BY imported_at DESC, id DESC LIMIT 1`)).rows[0] ?? null;
}

/** Recompute the "possibly the same system" flag over the whole register (cheap: one pass in register order). */
export async function refreshDuplicateFlags(db: Db): Promise<number> {
  const { possibleDuplicates, registerOrder } = await import('./merge.js');
  const rows = (await db.query<any>(`SELECT id, kind, source_id, source_record_id, jurisdiction, public_body, name_original, possible_duplicate_of FROM algo_systems`)).rows;
  const flags = possibleDuplicates(registerOrder(rows));
  let changed = 0;
  for (const r of rows) {
    const next = flags.get(r.id) ?? null;
    if ((r.possible_duplicate_of ?? null) === next) continue;
    await db.query(`UPDATE algo_systems SET possible_duplicate_of = $2 WHERE id = $1`, [r.id, next]);
    changed++;
  }
  return changed;
}
