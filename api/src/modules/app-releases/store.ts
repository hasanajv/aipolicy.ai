// The downloadable aipolicy app: its versions (owner, 25 Nov 2026; migration 266). One version is CURRENT at a time;
// the website's /get-app/ page reads it through GET /v1/app/latest and downloads it through GET /v1/app/download.
//
// A file is stored privately in the database (like research draft uploads) or given as an outside https address. Its
// type is read from its first bytes, never from its name or the browser's word; nothing uploaded is ever opened, unpacked
// or run on the server. Downloads are counted per version (a number only: no address, account or device is stored).
import crypto from 'node:crypto';
import type { Db } from '../../db.js';

/** The package formats an app version may be uploaded as, recognised from the file's first (or last) bytes. */
export const APP_FILE_KINDS: Record<string, { mime: string; ext: string; label: string }> = {
  zip: { mime: 'application/zip', ext: 'zip', label: 'ZIP archive' },
  exe: { mime: 'application/vnd.microsoft.portable-executable', ext: 'exe', label: 'Windows installer (.exe)' },
  msi: { mime: 'application/x-msi', ext: 'msi', label: 'Windows installer (.msi)' },
  dmg: { mime: 'application/x-apple-diskimage', ext: 'dmg', label: 'macOS disk image (.dmg)' },
  elf: { mime: 'application/octet-stream', ext: 'AppImage', label: 'Linux AppImage' },
  gzip: { mime: 'application/gzip', ext: 'tar.gz', label: 'Compressed archive (.tar.gz)' },
};

/** The kind of an uploaded app file, from its bytes (null: not an accepted package format). */
export function sniffAppFile(b: Uint8Array): keyof typeof APP_FILE_KINDS | null {
  const at = (i: number, ...x: number[]) => x.every((v, k) => b[i + k] === v);
  if (b.length < 8) return null;
  if (at(0, 0x50, 0x4b, 0x03, 0x04)) return 'zip';
  if (at(0, 0x4d, 0x5a)) return 'exe';
  if (at(0, 0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1)) return 'msi';
  if (at(0, 0x7f, 0x45, 0x4c, 0x46)) return 'elf';
  if (at(0, 0x1f, 0x8b)) return 'gzip';
  // A .dmg ends with its 512-byte "koly" trailer.
  if (b.length >= 512 && at(b.length - 512, 0x6b, 0x6f, 0x6c, 0x79)) return 'dmg';
  return null;
}

export const RELEASE_COLS = `id::int AS id, version, notes, platform, status, filename, mime, bytes::bigint AS bytes, sha256, file_url, downloads, created_by, created_at, published_by, published_at, retired_by, retired_at, (data IS NOT NULL) AS stored`;
const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());
export const releaseOut = (r: any) => (r ? { ...r, bytes: r.bytes == null ? null : Number(r.bytes), created_at: iso(r.created_at), published_at: iso(r.published_at), retired_at: iso(r.retired_at) } : null);

export async function listReleases(db: Db) {
  return (await db.query<any>(`SELECT ${RELEASE_COLS} FROM app_releases ORDER BY created_at DESC, id DESC`)).rows.map(releaseOut);
}
export async function getRelease(db: Db, id: number) { return releaseOut((await db.query<any>(`SELECT ${RELEASE_COLS} FROM app_releases WHERE id = $1`, [id])).rows[0]); }
export async function currentRelease(db: Db) { return releaseOut((await db.query<any>(`SELECT ${RELEASE_COLS} FROM app_releases WHERE status = 'current' LIMIT 1`)).rows[0]); }

export class ReleaseError extends Error { constructor(public code: string, public status: 400 | 404 | 409 | 413 | 415, message: string) { super(message); } }

export async function storeFile(db: Db, id: number, data: Uint8Array, name: string | null, by: string) {
  const r = await getRelease(db, id);
  if (!r) throw new ReleaseError('not_found', 404, 'No such version.');
  if (r.status !== 'draft') throw new ReleaseError('wrong_state', 409, 'The file of a published version cannot be replaced: upload a new version.');
  if (!data.length) throw new ReleaseError('empty', 400, 'The file is empty.');
  const kind = sniffAppFile(data);
  if (!kind) throw new ReleaseError('unsupported_type', 415, 'Upload the app as a ZIP, Windows installer (.exe, .msi), macOS disk image (.dmg), Linux AppImage or .tar.gz file.');
  const k = APP_FILE_KINDS[kind]!;
  const base = (name ?? '').normalize('NFKC').replace(/[^\p{L}\p{N} ._()-]+/gu, '_').trim().replace(/\.(zip|exe|msi|dmg|appimage|tar\.gz|gz)$/i, '').slice(0, 100) || `aipolicy-app-${r.version}`;
  const sha = crypto.createHash('sha256').update(data).digest('hex');
  await db.query(`UPDATE app_releases SET data = $2, filename = $3, mime = $4, bytes = $5, sha256 = $6, file_url = NULL WHERE id = $1`, [id, data, `${base}.${k.ext}`, k.mime, data.length, sha]);
  return { kind, label: k.label, ...(await getRelease(db, id))!, uploaded_by: by };
}

/** Make a version current: the previous current one is retired, in one transaction. */
export async function makeCurrent(outer: Db, id: number, by: string) {
  return outer.transaction(async (db) => {
    const r = (await db.query<any>(`SELECT status, data IS NOT NULL AS stored, file_url FROM app_releases WHERE id = $1 FOR UPDATE`, [id])).rows[0];
    if (!r) throw new ReleaseError('not_found', 404, 'No such version.');
    if (r.status === 'current') throw new ReleaseError('wrong_state', 409, 'This version is already the current one.');
    if (!r.stored && !r.file_url) throw new ReleaseError('no_file', 409, 'Upload the file (or give its address) first.');
    await db.query(`UPDATE app_releases SET status = 'retired', retired_by = $1, retired_at = now() WHERE status = 'current'`, [by]);
    await db.query(`UPDATE app_releases SET status = 'current', published_by = $2, published_at = now(), retired_by = NULL, retired_at = NULL WHERE id = $1`, [id, by]);
    return true;
  });
}
export async function retire(db: Db, id: number, by: string) {
  const u = await db.query(`UPDATE app_releases SET status = 'retired', retired_by = $2, retired_at = now() WHERE id = $1 AND status <> 'retired' RETURNING id`, [id, by]);
  if (!u.rows.length) throw new ReleaseError('wrong_state', 409, 'This version is already retired.');
}
/** The current version's file for a public download; counts the download. */
export async function downloadCurrent(db: Db) {
  const r = (await db.query<any>(`UPDATE app_releases SET downloads = downloads + 1 WHERE status = 'current' RETURNING id, version, filename, mime, data, file_url, sha256`)).rows[0];
  return r ?? null;
}
