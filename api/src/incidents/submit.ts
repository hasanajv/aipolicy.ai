// Manual-source submission for the Incident Map (M2.3; admin only — there is no public "suggest a case" form).
//
// A member of staff pastes a public address or uploads a document. It is stored through the document store
// (modules/documents/store.ts) and becomes a CANDIDATE of the intake (im_candidates, origin 'manual') with the stored
// document attached, checked for duplicates (dedup.ts) and listed in the review queue (rev_tasks, incident_candidate).
// It is never a case and never published: promoting a candidate starts a case in the state "candidate", as before.
//
//   address   read once through the shared client (robots.txt, SSRF rules with DNS pinning, size limit). A copy of the
//             page is kept only when the submitter confirms that the site's terms permit it (keep_copy), otherwise
//             metadata and checksum only (the document store's licence rule: nothing is known about the site's terms).
//   upload    the file itself is kept (a person gave it to us for review): stored content-addressed, marked
//             "restricted" (not a public source copy), the reason recorded on the version. Its address is
//             upload:sha256:<checksum>; a case started from it gets no source until an editor adds a public one.
import type { Db } from '../db.js';
import type { Fetcher } from '../core/http.js';
import { createHttpClient, publicHttpUrl } from '../core/http.js';
import { canonicalUrl } from '../core/feed.js';
import { storeDocument, sha256, type Retrieval } from '../modules/documents/store.js';
import { incidentSettings } from './store.js';
import { keywordMatcher } from './monthly.js';
import { findDuplicates, type DupMatch } from './dedup.js';

export const UPLOAD_MAX = 10 * 1024 * 1024;
export const UPLOAD_TYPES: Record<string, string> = { 'application/pdf': 'pdf', 'text/html': 'html', 'text/plain': 'txt', 'application/xhtml+xml': 'html',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx', 'application/msword': 'doc', 'application/vnd.oasis.opendocument.text': 'odt',
  'message/rfc822': 'eml', 'image/png': 'png', 'image/jpeg': 'jpg' };

export class SubmitError extends Error {
  constructor(public readonly code: 'invalid' | 'duplicate' | 'retrieval_failed', message: string, public readonly status: 400 | 409 | 502, public readonly extra: Record<string, unknown> = {}) { super(message); }
}

export interface SubmitInput {
  actor: string; title?: string | null; publisher?: string | null; note?: string | null; published?: string | null;
  url?: string | null; keepCopy?: boolean;
  file?: { data: Uint8Array; mime: string; name?: string | null } | null;
  fetcher?: Fetcher; root?: string; now?: Date;
}

export async function submitCandidate(db: Db, i: SubmitInput) {
  const now = i.now ?? new Date();
  let url: string, retrieval: Retrieval, policy: { policy: 'raw_stored' | 'metadata_only'; basis: string } | undefined, storageClass: 'public_source' | 'restricted' = 'public_source';
  if (i.file) {
    if (!i.file.data.length) throw new SubmitError('invalid', 'The file is empty.', 400);
    if (i.file.data.length > UPLOAD_MAX) throw new SubmitError('invalid', 'The file is larger than 10 MB.', 400);
    const body = Buffer.from(i.file.data);
    url = `upload:sha256:${sha256(body)}`;
    retrieval = { status: 200, finalUrl: url, headers: new Headers({ 'content-type': i.file.mime }), contentType: i.file.mime, mime: i.file.mime, body, etag: null, lastModified: null, retrievedAt: now };
    policy = { policy: 'raw_stored', basis: `uploaded by ${i.actor} for editorial review (manual submission; internal)` };
    storageClass = 'restricted';
  } else {
    const clean = i.url ? canonicalUrl(i.url, i.url) : null;
    if (!clean || !publicHttpUrl(clean)) throw new SubmitError('invalid', 'A public http(s) address is needed (not localhost or an internal address).', 400);
    url = clean;
    // Duplicates by address first: nothing is fetched for an address the Incident Map already has.
    const pre = await findDuplicates(db, { url });
    if (pre.exact) throw new SubmitError('duplicate', pre.exact.detail, 409, { match: pre.exact });
    const http = createHttpClient({ purpose: 'collector', fetcher: i.fetcher });
    try {
      const r = await http.request(url, { accept: 'text/html,application/xhtml+xml,application/pdf,text/plain;q=0.9,*/*;q=0.5', timeoutMs: 45_000 });
      if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status} from ${new URL(url).host}`), { status: r.status });
      retrieval = r;
    } catch (e) { throw new SubmitError('retrieval_failed', (e as Error).message.slice(0, 300), 502, { http_status: (e as { status?: number }).status ?? null }); }
    if (i.keepCopy) policy = { policy: 'raw_stored', basis: `manual submission: ${i.actor} confirmed that the site's terms permit keeping a copy` };
  }
  const stored = await storeDocument(db, { url, retrieval, connector: 'manual', retrievedBy: `manual submission (${i.actor})`, source: null, title: i.title ?? null, root: i.root,
    policy, storageClass, collectionMethod: 'manual' });
  const text = stored.extraction?.text?.slice(0, 20_000) ?? '';
  const title = (i.title?.trim() || stored.extraction?.title?.trim() || (i.file?.name ?? url)).slice(0, 400);
  const settings = await incidentSettings(db);
  const dup = await findDuplicates(db, { url: i.file ? null : url, documentId: stored.documentId, title, text, date: i.published ? new Date(i.published) : now }, { windowDays: settings.duplicateWindowDays });
  if (dup.exact) throw new SubmitError('duplicate', dup.exact.detail, 409, { match: dup.exact, document_id: stored.documentId });
  const kws = keywordMatcher(settings.keywords)(`${title} ${text}`);
  const published = i.published && /^\d{4}-\d{2}-\d{2}$/.test(i.published) ? i.published : null;
  const row = (await db.query<{ id: number }>(`INSERT INTO im_candidates (url, title, summary, publisher, matched_keywords, published_at, fetched_at, origin, document_id, possible_duplicates, submitted_by, note)
      VALUES ($1,$2,$3,$4,$5::text[],$6,$7,'manual',$8::uuid,$9::jsonb,$10,$11) ON CONFLICT (url) DO NOTHING RETURNING id::int AS id`,
    [url, title, text ? text.replace(/\s+/g, ' ').trim().slice(0, 1500) : null, i.publisher?.trim() || null, kws, published, now.toISOString(), stored.documentId, JSON.stringify(dup.possible),
      i.actor, i.note?.trim().slice(0, 2000) || null])).rows[0];
  if (!row) throw new SubmitError('duplicate', 'already a candidate', 409);
  return { id: row.id, url, title, document_id: stored.documentId, storage: stored.policy, storage_basis: stored.basis, language: stored.language, matched_keywords: kws, possible_duplicates: dup.possible as DupMatch[] };
}
