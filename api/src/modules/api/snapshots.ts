// M8.5 (parts without public wording) — versioned, reproducible dataset snapshots (docs/API.md §6; migration 171).
//
// A snapshot is the MANIFEST of one public dataset at one moment: the identifier of every published record and the time of
// its latest public change, the record counts the dataset metadata shows (GET /v1/datasets), the date of the data, the
// licence id and the version of the data dictionary. The manifest is canonical JSON (fixed key order, records sorted by
// identifier with a byte-wise comparison, so both database engines give the same bytes); it is stored exactly as hashed,
// and `checksum` is the SHA-256 of those bytes. Anyone can fetch it and recompute the checksum.
//
// The Bias Registry is aggregate only: its manifest has counts (under the Registry's public threshold) and `records: null`.
// The published records are selected with the intelligence layer's adapters (modules/intelligence/datasets.ts), i.e. the
// same public rule each dataset's own public route uses; Governance Implementation reads its public view.
//
// Versions are the UTC day ("2026-11-23"), with ".2", ".3" … for a second snapshot the same day. Taking a snapshot when
// nothing changed since the latest returns the latest (no new version). Snapshots are never changed or deleted (171).
import crypto from 'node:crypto';
import type { Db } from '../../db.js';
import { ADAPTERS } from '../intelligence/datasets.js';
import { liveFacts, type CountOptions, type DatasetRow } from '../publishing/datasets.js';
import { SCAFFOLD_DATASETS } from '../targets/registry.js';

/** Databases built in development whose dated snapshots start with their first record, before they are listed publicly
 *  (Monday prompt of 7 Dec 2026, Phase 2: "record versions and dated snapshots from the first record"). A snapshot is
 *  internal until the database is listed (GET /v1/datasets/:id/snapshots answers only for listed datasets). */
export const SNAPSHOT_BEFORE_LISTING: string[] = ['where-to-turn', 'commitments-tracker', 'public-procurement'];

export class SnapshotError extends Error { constructor(public code: string, public status: 400 | 404 = 400) { super(code); } }

const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
const byteOrder = (a: string, b: string) => (Buffer.compare(Buffer.from(a), Buffer.from(b)));

async function publishedRecords(db: Pick<Db, 'query'>, dataset: string): Promise<[string, string | null][] | null> {
  if (dataset === 'bias-registry') return null;
  let rows: { id: string; updated: unknown }[];
  if (dataset === 'governance-implementation') {
    rows = (await db.query<any>(`SELECT o.id::text AS id, o.confirmed_at AS updated FROM gov_public_observations o`)).rows;
  } else {
    const a = ADAPTERS.find((x) => x.id === dataset);
    if (!a && SCAFFOLD_DATASETS.includes(dataset)) {
      // a scaffold database not yet in the intelligence layer (e.g. unlisted until its go-live threshold): the same public rule
      rows = (await db.query<any>(`SELECT r.id AS id, greatest(r.published_at, coalesce(r.public_updated_at, r.published_at)) AS updated FROM obs_records r WHERE r.dataset = $1 AND r.state = 'published'`, [dataset])).rows;
      return rows.map((r): [string, string | null] => [String(r.id), iso(r.updated)]).sort((x, y) => byteOrder(x[0], y[0]));
    }
    if (!a) return null;
    rows = (await db.query<any>(`SELECT ${a.idExpr} AS id, ${a.updatedExpr} AS updated FROM ${a.from} WHERE ${a.where}`)).rows;
  }
  return rows.map((r): [string, string | null] => [String(r.id), iso(r.updated)]).sort((x, y) => byteOrder(x[0], y[0]));
}

export interface SnapshotRow { dataset: string; version: string; created_at: string; data_as_of: string | null; row_counts: Record<string, number | null>;
  checksum: string; files: { name: string; bytes: number; sha256: string; format: string }[]; dictionary_version: string | null; created_by: string }

const shape = (r: any): SnapshotRow => ({ dataset: r.dataset, version: r.version, created_at: iso(r.created_at)!, data_as_of: r.data_as_of ?? null, row_counts: r.row_counts ?? {},
  checksum: r.checksum, files: r.files ?? [], dictionary_version: r.dictionary_version ?? null, created_by: r.created_by });

/** The datasets that may have snapshots: listed publicly (ds_datasets.public) and not planned. */
export async function snapshotDataset(db: Pick<Db, 'query'>, id: string): Promise<DatasetRow | null> {
  return (await db.query<DatasetRow>(`SELECT * FROM ds_datasets WHERE id = $1 AND (public OR (id = ANY($2::text[]) AND status = 'in_development')) AND status <> 'planned' AND kind <> 'publication'`, [id, SNAPSHOT_BEFORE_LISTING])).rows[0] ?? null;
}

export async function listSnapshots(db: Pick<Db, 'query'>, dataset?: string): Promise<SnapshotRow[]> {
  const rows = (await db.query<any>(`SELECT dataset, version, created_at, data_as_of, row_counts, checksum, files, dictionary_version, created_by FROM ds_snapshots
    ${dataset ? 'WHERE dataset = $1' : ''} ORDER BY created_at DESC, version DESC LIMIT 500`, dataset ? [dataset] : [])).rows;
  return rows.map(shape);
}

export async function snapshotManifest(db: Pick<Db, 'query'>, dataset: string, version: string): Promise<{ manifest: string; checksum: string } | null> {
  const r = (await db.query<{ manifest: string | null; checksum: string }>(`SELECT manifest, checksum FROM ds_snapshots WHERE dataset = $1 AND version = $2`, [dataset, version])).rows[0];
  return r?.manifest ? { manifest: r.manifest, checksum: r.checksum } : null;
}

const sha256 = (s: string) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');

/** Takes a snapshot of one public dataset (or returns the latest when nothing changed). `by` is the person or job. */
export async function takeSnapshot(db: Db, datasetId: string, o: { by: string; dictionaryVersion: string | null; counts: CountOptions; now?: Date }): Promise<{ snapshot: SnapshotRow; created: boolean }> {
  const ds = await snapshotDataset(db, datasetId);
  if (!ds) throw new SnapshotError('not_found', 404);
  const facts = await liveFacts(db, ds, o.counts);
  const records = await publishedRecords(db, ds.id);
  const content = { counts: facts.counts ?? {}, data_as_of: facts.data_as_of, dictionary_version: o.dictionaryVersion, licence: ds.licence ?? null, record_unit: ds.record_unit, records };
  return db.transaction(async (tx) => {
    await tx.query('SELECT pg_advisory_xact_lock(774202, hashtext($1))', [ds.id]);
    const latest = (await tx.query<any>(`SELECT * FROM ds_snapshots WHERE dataset = $1 ORDER BY created_at DESC, version DESC LIMIT 1`, [ds.id])).rows[0];
    if (latest?.manifest) {
      try {
        const m = JSON.parse(latest.manifest);
        const same = JSON.stringify({ counts: m.counts, data_as_of: m.data_as_of, dictionary_version: m.dictionary_version, licence: m.licence, record_unit: m.record_unit, records: m.records }) === JSON.stringify(content);
        if (same) return { snapshot: shape(latest), created: false };
      } catch { /* an unreadable manifest: take a new snapshot */ }
    }
    const now = o.now ?? new Date();
    const day = now.toISOString().slice(0, 10);
    const taken = (await tx.query<{ version: string }>(`SELECT version FROM ds_snapshots WHERE dataset = $1 AND (version = $2 OR version LIKE $2 || '.%')`, [ds.id, day])).rows.length;
    const version = taken ? `${day}.${taken + 1}` : day;
    // Canonical: this exact key order, records sorted byte-wise by identifier.
    const manifest = JSON.stringify({ dataset: ds.id, name: ds.name, version, created_at: now.toISOString(), ...content });
    const checksum = `sha256:${sha256(manifest)}`;
    const files = [{ name: 'manifest.json', bytes: Buffer.byteLength(manifest, 'utf8'), sha256: sha256(manifest), format: 'json' }];
    const rowCounts = { ...(facts.counts ?? {}), ...(records ? { manifest_records: records.length } : {}) };
    const r = (await tx.query<any>(`INSERT INTO ds_snapshots (dataset, version, created_at, files, row_counts, checksum, created_by, manifest, data_as_of, dictionary_version)
      VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6, $7, $8, $9, $10) RETURNING *`,
    [ds.id, version, now.toISOString(), JSON.stringify(files), JSON.stringify(rowCounts), checksum, o.by, manifest, facts.data_as_of, o.dictionaryVersion])).rows[0];
    return { snapshot: shape(r), created: true };
  });
}
