// Raw document storage, versions and change detection (M4.4; migration 057).
//
//   storage    raw bytes content-addressed under HUB_STORAGE_DIR/raw/<first two hex>/<sha256> — the same bytes are stored
//              once, whatever document or source they came from (doc_raw_files) — and the extracted text under
//              text/<sha256>.txt. Written to a temporary name and renamed, so a file is never half there.
//   licence    a copy is kept only when the source's registry entry permits it (storagePolicy): an open licence in
//              `licence`, terms that allow it in `terms_note`, or a person's explicit `raw_storage = 'permitted'`.
//              Unknown → metadata and checksum only (URL, time, HTTP metadata, checksum, size, type, language, rows read).
//   versions   doc_documents ↔ doc_versions (migration 047): a new version only when the checksum changes; an unchanged
//              body (or a 304 answer to a conditional request) only moves last_retrieved_at.
//   retention  no time limit (DECISIONS.md, 18 Nov 2026, item 4): nothing here deletes a stored file.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Db } from '../../db.js';
import { storageRoot } from '../../core/storage.js';
import { httpMetadata } from '../../core/http.js';
import { extractDocument, type ExtractedDocument, type TabularOptions } from './extract.js';
import { detectLanguage } from './language.js';
import { onNewVersion } from '../changes/detect.js';
import { log, redact } from '../../core/log.js';
const hostOf = (u: string) => { try { return new URL(u).hostname; } catch { return undefined; } };

export const sha256 = (b: Buffer | string) => crypto.createHash('sha256').update(b).digest('hex');

// ------------------------------------------------------------------ the licence rule
export interface StorageSource { id?: string | null; licence?: string | null; terms_note?: string | null; raw_storage?: string | null }
export type StoragePolicy = 'raw_stored' | 'metadata_only';
const OPEN_LICENCE = /\b(cc[- ]?by(?:[- ](?:sa|nd|nc))*|cc[- ]?0|cc[- ]zero|creative commons|public domain|open government licen[cs]e|ogl(?:-[a-z]{2})?|odbl|odc[- ]by|pddl|licence ouverte|open licen[cs]e|etalab|dl-de|datenlizenz|iodl|nlod|us government work|17 u\.?s\.?c\.? ?§? ?105)\b/i;
const TERMS_FORBID = /(no (copies|copying|storage|reproduction|redistribution)|may not be (stored|copied|reproduced|redistributed)|not (permitted|allowed) to (store|copy|reproduce|redistribute)|all rights reserved|storage (is )?not permitted)/i;
const TERMS_PERMIT = /((storage|copies|copying|reuse|re-use|reproduction) (is |are )?(permitted|allowed)|free(ly)? (to )?re-?use|re-?use (is )?free|open data|public domain)/i;

/** Whether a copy of a source's documents may be kept, and why. Unknown licence and terms → metadata and checksum only. */
export function storagePolicy(src: StorageSource | null | undefined): { policy: StoragePolicy; basis: string } {
  if (!src) return { policy: 'metadata_only', basis: 'no registered source: licence unknown' };
  if (src.raw_storage === 'metadata_only') return { policy: 'metadata_only', basis: 'raw_storage: metadata_only (set in the source registry)' };
  if (src.raw_storage === 'permitted') return { policy: 'raw_stored', basis: 'raw_storage: permitted (terms recorded in the source registry)' };
  if (src.terms_note && TERMS_FORBID.test(src.terms_note)) return { policy: 'metadata_only', basis: 'terms_note: copies not permitted' };
  if (src.licence && TERMS_FORBID.test(src.licence)) return { policy: 'metadata_only', basis: `licence: ${src.licence.slice(0, 80)}` };
  const open = src.licence ? OPEN_LICENCE.exec(src.licence) : null;
  if (open) return { policy: 'raw_stored', basis: `licence: ${src.licence!.slice(0, 80)}` };
  if (src.terms_note && TERMS_PERMIT.test(src.terms_note)) return { policy: 'raw_stored', basis: 'terms_note: reuse permitted' };
  return { policy: 'metadata_only', basis: src.licence || src.terms_note ? 'licence or terms do not state that copies may be kept' : 'licence and terms unknown' };
}

// ------------------------------------------------------------------ files
const writeOnce = (file: string, data: Buffer | string) => {
  if (fs.existsSync(file)) return false;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmp, data);
  try { fs.renameSync(tmp, file); } catch (e) { fs.rmSync(tmp, { force: true }); if (!fs.existsSync(file)) throw e; }
  return true;
};
export const rawPath = (hash: string) => path.posix.join('raw', hash.slice(0, 2), hash);
export const textPath = (hash: string) => path.posix.join('text', `${hash}.txt`);
/** Stores bytes under raw/ by their sha256 (once). */
export function storeRaw(body: Buffer, root = storageRoot()): { sha256: string; path: string; created: boolean } {
  const hash = sha256(body);
  const rel = rawPath(hash);
  return { sha256: hash, path: rel, created: writeOnce(path.join(root, rel), body) };
}
/** Reads a stored raw file back and checks it against its name. Null when missing or changed. */
export function readRaw(hash: string, root = storageRoot()): Buffer | null {
  if (!/^[0-9a-f]{64}$/.test(hash)) return null;
  try { const b = fs.readFileSync(path.join(root, rawPath(hash))); return sha256(b) === hash ? b : null; } catch { return null; }
}

// ------------------------------------------------------------------ documents and versions
export interface Retrieval {
  status: number; finalUrl: string; headers: Headers; contentType: string | null; mime: string; body: Buffer;
  etag: string | null; lastModified: string | null; retrievedAt: Date; notModified?: boolean;
}
export interface StoreInput {
  url: string; retrieval: Retrieval; connector: string; retrievedBy: string;
  source?: (StorageSource & { id: string; name?: string | null; institution?: string | null }) | null;
  attemptId?: number | null; title?: string | null; tabular?: TabularOptions; root?: string;
  /** A person's decision for this one document instead of the source's licence rule (M2.3: a document uploaded by a
   *  member of staff, or a submitted address whose terms the submitter confirmed), with the reason kept on the version. */
  policy?: { policy: StoragePolicy; basis: string };
  /** New documents only: 'restricted' for material a person uploaded (not a public source copy). */
  storageClass?: 'public_source' | 'restricted';
  collectionMethod?: 'connector' | 'manual';
}
export interface StoreResult {
  documentId: string; versionId: number | null; versionNo: number | null; created: boolean; changed: boolean; notModified: boolean;
  sha256: string | null; policy: StoragePolicy; basis: string; language: string | null; extraction: ExtractedDocument | null;
}

/**
 * Records one retrieval of a document. A new version (and, where permitted, a stored copy) only when the content changed.
 * The extraction is returned so a connector can read the rows of a dataset without parsing it twice.
 */
export async function storeDocument(db: Db, i: StoreInput): Promise<StoreResult> {
  const r = i.retrieval;
  const { policy, basis } = i.policy ?? storagePolicy(i.source);
  const root = i.root ?? storageRoot();
  const doc = (await db.query<{ id: string; current_checksum: string | null; content_versions: number; inserted: boolean }>(
    `INSERT INTO doc_documents (url, url_key, title, publisher, licence, source_id, collection_method, retrieval_state, first_seen_at, storage_class)
     VALUES (split_part(btrim($1), '#', 1), aip_url_key($1), $2, $3, $4, $5, $7, 'retrieved', $6, $8)
     ON CONFLICT (url_key) DO UPDATE SET source_id = coalesce(doc_documents.source_id, EXCLUDED.source_id), licence = coalesce(doc_documents.licence, EXCLUDED.licence)
     RETURNING id::text, current_checksum, content_versions, (xmax = 0) AS inserted`,
    [i.url, i.title ?? null, i.source?.institution ?? i.source?.name ?? null, i.source?.licence ?? null, i.source?.id ?? null, r.retrievedAt.toISOString(), i.collectionMethod ?? 'connector', i.storageClass ?? 'public_source'])).rows[0]!;
  const base = { documentId: doc.id, created: !!doc.inserted, policy, basis };
  const touch = () => db.query(`UPDATE doc_documents SET last_retrieved_at = $2, updated_at = now() WHERE id = $1`, [doc.id, r.retrievedAt.toISOString()]);
  if (r.notModified || r.status === 304) {
    await touch();
    return { ...base, versionId: null, versionNo: null, changed: false, notModified: true, sha256: doc.current_checksum, language: null, extraction: null };
  }
  const hash = sha256(r.body);
  if (doc.current_checksum === hash) {   // unchanged: nothing to extract or store again
    await touch();
    await db.query(`UPDATE doc_raw_files SET last_seen_at = now() WHERE sha256 = $1`, [hash]);
    return { ...base, versionId: null, versionNo: doc.content_versions, changed: false, notModified: false, sha256: hash, language: null, extraction: null };
  }
  const extraction = await extractDocument(r.body, r.mime, r.finalUrl || i.url, { ...i.tabular, contentType: r.contentType, contentLanguage: r.headers.get('content-language') });
  const lang = detectLanguage(extraction.text, extraction.declaredLanguage);
  let storagePath: string | null = null, textRel: string | null = null;
  if (policy === 'raw_stored') {
    const raw = storeRaw(r.body, root);
    storagePath = raw.path;
    await db.query(`INSERT INTO doc_raw_files (sha256, storage_path, bytes, mime) VALUES ($1,$2,$3,$4) ON CONFLICT (sha256) DO UPDATE SET last_seen_at = now()`, [hash, raw.path, r.body.length, r.mime || null]);
    if (extraction.text.trim()) { textRel = textPath(hash); writeOnce(path.join(root, textRel), extraction.text); }
  }
  let previousChecksum: string | null = null;
  const result: StoreResult = await db.transaction(async (tx) => {
    // The document row is locked so two collectors storing the same address at once cannot take the same version number.
    const cur = (await tx.query<{ current_checksum: string | null; content_versions: number }>(`SELECT current_checksum, content_versions FROM doc_documents WHERE id = $1 FOR UPDATE`, [doc.id])).rows[0]!;
    previousChecksum = cur.current_checksum;
    if (cur.current_checksum === hash) return { ...base, versionId: null, versionNo: cur.content_versions, changed: false, notModified: false, sha256: hash, language: lang.language, extraction };
    const versionNo = cur.content_versions + 1;
    const v = (await tx.query<{ id: number }>(`INSERT INTO doc_versions (document_id, retrieved_at, retrieved_by, http_status, access, content_retrieved, final_url, http_headers, mime, bytes, checksum_sha256,
        storage_path, text_path, text_chars, extraction_method, language, page_title, origin_table, origin_id, version_no, request_url, storage_policy, storage_basis, etag, last_modified,
        extraction_status, language_method, language_confidence, rows_extracted, connector, attempt_id)
      VALUES ($1,$2,$3,$4,'ok',true,$5,$6::jsonb,$7,$8,$9,$10,$11,$12,$13,$14,$15,'connector',$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28)
      ON CONFLICT (origin_table, origin_id) DO NOTHING RETURNING id::int AS id`,
      [doc.id, r.retrievedAt.toISOString(), i.retrievedBy, r.status, r.finalUrl || i.url, JSON.stringify(httpMetadata({ ...r, url: i.url })), r.mime || null, r.body.length, hash,
        storagePath, textRel, extraction.text.length || null, extraction.method, lang.language, extraction.title, `${doc.id}:${hash}`, versionNo, i.url, policy, basis,
        r.etag, r.lastModified, policy === 'raw_stored' ? extraction.status : `${extraction.status} (text not stored)`, lang.method, lang.confidence, extraction.rows?.length ?? null, i.connector, i.attemptId ?? null])).rows[0];
    if (!v) {   // this exact content was a version of this document before (it changed back): recorded again as current
      const old = (await tx.query<{ id: number; version_no: number | null }>(`SELECT id::int AS id, version_no FROM doc_versions WHERE origin_table = 'connector' AND origin_id = $1`, [`${doc.id}:${hash}`])).rows[0]!;
      await tx.query(`UPDATE doc_documents SET current_checksum = $2, last_retrieved_at = $3, last_changed_at = $3, updated_at = now() WHERE id = $1`, [doc.id, hash, r.retrievedAt.toISOString()]);
      return { ...base, versionId: old.id, versionNo: old.version_no, changed: true, notModified: false, sha256: hash, language: lang.language, extraction };
    }
    await tx.query(`UPDATE doc_documents SET current_checksum = $2, last_retrieved_at = $3, last_changed_at = $3, content_versions = $4, retrieval_state = 'retrieved',
        language = coalesce($5, language), title = coalesce(title, $6), updated_at = now() WHERE id = $1`, [doc.id, hash, r.retrievedAt.toISOString(), versionNo, lang.language, extraction.title]);
    return { ...base, versionId: v.id, versionNo, changed: true, notModified: false, sha256: hash, language: lang.language, extraction };
  });
  // Change detection (M4.8): a new content version is compared with the previous one while its text is in memory (also
  // when the licence allows metadata only: the diff then uses the paragraph fingerprints every version keeps). A failure
  // here never fails the retrieval; the nightly change scan looks again where a text is stored.
  if (result.changed && result.versionId) {
    try {
      await onNewVersion(db, { documentId: doc.id, versionId: result.versionId, checksum: hash, previousChecksum, text: extraction.text, policy, detectedBy: `storeDocument (${i.retrievedBy})`, language: lang.language, root });
    } catch (e) { log('warn', 'change detection failed for a new document version', { component: 'change-detection', host: hostOf(i.url), error: (e as Error).name, detail: redact((e as Error).message, 200) }); }
  }
  return result;
}

/** The conditional-request headers of a document's latest connector version, offered only when a copy of that version
 *  is stored (so a 304 answer can be read from the copy). Empty otherwise: the document is downloaded again. */
export async function conditionalFor(db: Db, url: string, root = storageRoot()): Promise<{ etag: string | null; lastModified: string | null; sha256: string | null }> {
  const r = (await db.query<{ etag: string | null; last_modified: string | null; sha: string }>(`SELECT v.etag, v.last_modified, f.sha256 AS sha FROM doc_documents d
      JOIN doc_versions v ON v.document_id = d.id AND v.origin_table = 'connector' AND v.checksum_sha256 = d.current_checksum
      JOIN doc_raw_files f ON f.sha256 = d.current_checksum
    WHERE d.url_key = aip_url_key($1) ORDER BY v.version_no DESC NULLS LAST LIMIT 1`, [url])).rows[0];
  if (!r || (!r.etag && !r.last_modified) || !readRaw(r.sha, root)) return { etag: null, lastModified: null, sha256: null };
  return { etag: r.etag, lastModified: r.last_modified, sha256: r.sha };
}

// ------------------------------------------------------------------ storage report (admin)
/** Sizes under the storage root, by sub-directory (walk capped; `complete` false when the cap was reached). */
export function diskUsage(root: string, cap = 200_000) {
  const out: { dir: string; files: number; bytes: number; complete: boolean }[] = [];
  let entries: fs.Dirent[] = [];
  try { entries = fs.readdirSync(root, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    let files = 0, bytes = 0, complete = true;
    const stack = [path.join(root, e.name)];
    while (stack.length) {
      const d = stack.pop()!;
      let list: fs.Dirent[] = [];
      try { list = fs.readdirSync(d, { withFileTypes: true }); } catch { continue; }
      for (const x of list) {
        const p = path.join(d, x.name);
        if (x.isDirectory()) stack.push(p);
        else if (x.isFile()) { files++; try { bytes += fs.statSync(p).size; } catch { /* gone */ } }
        if (files >= cap) { complete = false; break; }
      }
      if (!complete) break;
    }
    out.push({ dir: e.name, files, bytes, complete });
  }
  return out.sort((a, b) => b.bytes - a.bytes);
}

export async function storageReport(db: Db, root = storageRoot()) {
  const one = async (sql: string) => (await db.query<any>(sql)).rows[0];
  const rows = async (sql: string) => (await db.query<any>(sql)).rows;
  return {
    root_configured: !!process.env.HUB_STORAGE_DIR,
    retention: 'No time limit (owner decision, 18 November 2026): stored source documents are never deleted automatically.',
    raw: await one(`SELECT count(*)::int AS files, coalesce(sum(bytes), 0)::bigint::text AS bytes, min(first_stored_at) AS first, max(last_seen_at) AS last FROM doc_raw_files`),
    raw_by_type: await rows(`SELECT coalesce(mime, 'unknown') AS k, count(*)::int AS n, coalesce(sum(bytes), 0)::bigint::text AS bytes FROM doc_raw_files GROUP BY 1 ORDER BY sum(bytes) DESC NULLS LAST LIMIT 20`),
    versions: await one(`SELECT count(*) FILTER (WHERE storage_policy = 'raw_stored')::int AS raw_stored, count(*) FILTER (WHERE storage_policy = 'metadata_only')::int AS metadata_only,
      count(*) FILTER (WHERE origin_table = 'connector')::int AS connector, count(*)::int AS all_versions, count(*) FILTER (WHERE text_path LIKE 'text/%')::int AS texts FROM doc_versions`),
    by_source: await rows(`SELECT d.source_id AS k, s.name, count(DISTINCT d.id)::int AS documents, count(v.id)::int AS versions,
        coalesce(sum(f.bytes), 0)::bigint::text AS bytes, count(v.id) FILTER (WHERE v.storage_policy = 'metadata_only')::int AS metadata_only
      FROM doc_documents d JOIN doc_versions v ON v.document_id = d.id AND v.origin_table = 'connector' LEFT JOIN src_sources s ON s.id = d.source_id
      LEFT JOIN doc_raw_files f ON f.sha256 = v.checksum_sha256 AND v.storage_policy = 'raw_stored'
      GROUP BY 1, 2 ORDER BY sum(f.bytes) DESC NULLS LAST, 3 DESC LIMIT 50`),
    by_language: await rows(`SELECT coalesce(language, 'not detected') AS k, count(*)::int AS n FROM doc_versions WHERE origin_table = 'connector' GROUP BY 1 ORDER BY 2 DESC LIMIT 30`),
    disk: diskUsage(root),
  };
}
