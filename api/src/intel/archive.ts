// The Data & Verification Archive: files kept in application storage, each with a row in intel_archives.
//
//   storage root   env HUB_STORAGE_DIR (default api/storage/, git-ignored; a named volume in the deployment)
//   layout         archive/<period>/internal/…   files for staff only (pending proposals, reviewer notes, run log)
//                  archive/<period>/public/…     published records only: the only files the public API may serve
//                  archive/original/…            the research snapshot the database started from (registered once)
//
// A file is only ever read back through resolveStored(), which refuses any path that leaves the storage root.
// Nothing here deletes or restores database content: restoring an earlier database version is done from database
// backups (docs/HUB-MONTHLY.md); a single record is restored from its version history.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';

export type ArchiveKind = 'workbook' | 'csv' | 'verification_report' | 'monthly_report' | 'source_check_report' | 'run_log' | 'protocol' | 'codebook' | 'original_dataset';
export interface ArchiveRow {
  id: string; run_id: string | null; period: string | null; kind: ArchiveKind; title: string; filename: string; storage_path: string; bytes: number; sha256: string;
  dataset_version: string | null; records: number | null; coverage: Record<string, unknown>; internal: boolean; created_by: string; created_at: string;
}

const DEFAULT_ROOT = fileURLToPath(new URL('../../storage', import.meta.url));
export const ORIGINAL_DIR = fileURLToPath(new URL('../../data/snapshot-2026-11/original', import.meta.url));
export const ORIGINAL_VERSION = '2026-11 v1.0.0';

/** The storage root (created on first use, with a .gitignore so nothing in it is ever committed). */
export function storageRoot(env: NodeJS.ProcessEnv = process.env): string {
  const root = path.resolve(env.HUB_STORAGE_DIR || DEFAULT_ROOT);
  fs.mkdirSync(root, { recursive: true });
  const ignore = path.join(root, '.gitignore');
  if (!fs.existsSync(ignore)) { try { fs.writeFileSync(ignore, '*\n!.gitignore\n'); } catch { /* read-only mount: nothing to protect */ } }
  return root;
}

/**
 * The absolute path of a stored file, or null when the relative path would leave the storage root (.., absolute
 * paths, NUL bytes, a symbolic link pointing outside) or is not a regular file.
 */
export function resolveStored(rel: string, root = storageRoot()): string | null {
  if (typeof rel !== 'string' || !rel || rel.includes('\0') || path.isAbsolute(rel) || rel.split(/[\\/]+/).includes('..')) return null;
  const base = fs.realpathSync(root);
  const abs = path.resolve(base, rel);
  if (!abs.startsWith(base + path.sep)) return null;
  let real: string;
  try { real = fs.realpathSync(abs); } catch { return null; }
  if (!real.startsWith(base + path.sep)) return null;
  return fs.statSync(real).isFile() ? real : null;
}

export const sha256File = (file: string) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const safeName = (s: string) => s.replace(/[^A-Za-z0-9._ -]+/g, '_').slice(0, 160);

export interface StoreInput {
  relDir: string; filename: string; data: Buffer | string; kind: ArchiveKind; title: string; internal: boolean; by: string;
  runId?: string | null; period?: string | null; datasetVersion?: string | null; records?: number | null; coverage?: Record<string, unknown>;
}

/**
 * Write a file under the storage root and record it. Writing the same path again replaces the file and updates its
 * row (same id), so regenerating a month's files never leaves two rows for one file.
 */
export async function storeFile(db: Db, f: StoreInput, root = storageRoot()): Promise<ArchiveRow> {
  const rel = path.posix.join(...f.relDir.split(/[\\/]+/).filter(Boolean).map(safeName), safeName(f.filename));
  if (rel.split('/').includes('..')) throw new Error('invalid storage path');
  const abs = path.resolve(root, rel);
  if (!abs.startsWith(path.resolve(root) + path.sep)) throw new Error('invalid storage path');
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  const data = typeof f.data === 'string' ? Buffer.from(f.data, 'utf8') : f.data;
  // Write next to the target and rename, so a reader never sees half a file.
  fs.writeFileSync(`${abs}.tmp`, data);
  fs.renameSync(`${abs}.tmp`, abs);
  const sha = crypto.createHash('sha256').update(data).digest('hex');
  const vals = [f.runId ?? null, f.period ?? null, f.kind, f.title, safeName(f.filename), rel, data.length, sha, f.datasetVersion ?? null, f.records ?? null, JSON.stringify(f.coverage ?? {}), f.internal, f.by];
  const existing = (await db.query<{ id: string }>(`SELECT id FROM intel_archives WHERE storage_path = $1 ORDER BY created_at LIMIT 1`, [rel])).rows[0];
  const { rows } = existing
    ? await db.query<ArchiveRow>(`UPDATE intel_archives SET run_id = $2, period = $3, kind = $4, title = $5, filename = $6, storage_path = $7, bytes = $8, sha256 = $9, dataset_version = $10, records = $11,
        coverage = $12::jsonb, internal = $13, created_by = $14, created_at = now() WHERE id = $1 RETURNING *`, [existing.id, ...vals])
    : await db.query<ArchiveRow>(`INSERT INTO intel_archives (run_id, period, kind, title, filename, storage_path, bytes, sha256, dataset_version, records, coverage, internal, created_by)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12,$13) RETURNING *`, vals);
  return rows[0]!;
}

const ORIGINALS: { file: string; kind: ArchiveKind; title: string }[] = [
  { file: 'Global AI Policy Country Database 2026-11 v1.0.0.xlsx', kind: 'original_dataset', title: 'Global AI Policy Country Database, research snapshot 2026-11 (v1.0.0, as delivered; not verified against primary texts)' },
  { file: 'SPEC.md', kind: 'protocol', title: 'Coding specification of the 2026-11 research snapshot (protocol)' },
  { file: 'codebook.json', kind: 'codebook', title: 'Codebook of the 2026-11 research snapshot (variables, definitions, coding rules)' },
];

/**
 * Register the original artefacts once: copied into the storage root (archive/original/) so they are served and backed
 * up like every other file. Idempotent: a file already registered with the same content is left alone.
 */
export async function registerOriginals(db: Db, by = 'system', dir = ORIGINAL_DIR, root = storageRoot()) {
  const out = { registered: 0, unchanged: 0, missing: [] as string[] };
  for (const o of ORIGINALS) {
    const src = path.join(dir, o.file);
    if (!fs.existsSync(src)) { out.missing.push(o.file); continue; }
    const data = fs.readFileSync(src);
    const sha = crypto.createHash('sha256').update(data).digest('hex');
    const rel = `archive/original/${safeName(o.file)}`;
    const have = (await db.query<{ sha256: string }>(`SELECT sha256 FROM intel_archives WHERE storage_path = $1`, [rel])).rows[0];
    if (have?.sha256 === sha && resolveStored(rel, root)) { out.unchanged++; continue; }
    await storeFile(db, { relDir: 'archive/original', filename: o.file, data, kind: o.kind, title: o.title, internal: true, by, period: '2026-11', datasetVersion: ORIGINAL_VERSION }, root);
    out.registered++;
  }
  if (out.missing.length) console.warn(`[hub archive] original artefacts not found in ${dir}: ${out.missing.join(', ')} (not registered)`);
  return out;
}

export const MIME: Record<string, string> = {
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', '.csv': 'text/csv; charset=utf-8', '.md': 'text/markdown; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
};

/** A streaming download of one archived file, or null when the file is missing or its path is not inside the storage root. */
export function fileResponse(row: Pick<ArchiveRow, 'storage_path' | 'filename' | 'sha256'>, root = storageRoot()): Response | null {
  const abs = resolveStored(row.storage_path, root);
  if (!abs) return null;
  const stat = fs.statSync(abs);
  const stream = fs.createReadStream(abs);
  const body = new ReadableStream<Uint8Array>({
    start(ctrl) {
      stream.on('data', (chunk) => ctrl.enqueue(new Uint8Array(chunk as Buffer)));
      stream.on('end', () => ctrl.close());
      stream.on('error', (e) => ctrl.error(e));
    },
    cancel() { stream.destroy(); },
  });
  const ascii = row.filename.replace(/[^\x20-\x7e]+/g, '_').replace(/["\\]/g, '_');
  return new Response(body, { status: 200, headers: {
    'Content-Type': MIME[path.extname(abs).toLowerCase()] ?? 'application/octet-stream', 'Content-Length': String(stat.size),
    'Content-Disposition': `attachment; filename="${ascii}"`, 'X-Content-Type-Options': 'nosniff', 'X-Checksum-Sha256': row.sha256,
  } });
}

/** Does the file on disk still match its row? (used by the archive page and the tests) */
export function verifyStored(row: Pick<ArchiveRow, 'storage_path' | 'sha256' | 'bytes'>, root = storageRoot()): 'ok' | 'missing' | 'changed' {
  const abs = resolveStored(row.storage_path, root);
  if (!abs) return 'missing';
  return fs.statSync(abs).size === row.bytes && sha256File(abs) === row.sha256 ? 'ok' : 'changed';
}
