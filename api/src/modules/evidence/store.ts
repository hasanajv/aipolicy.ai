// Documents, passages and claims: reading for the admin (M1.8). No public API (Phase 5). Read-only here: the tables are
// written by the sync (sync.ts); the existing evidence tables remain the place where evidence is edited.
import type { Db } from '../../db.js';
import { readStoredText } from './sync.js';

const iso = (d: unknown) => (d instanceof Date ? d.toISOString() : d ?? null);
const PAGE = 50;

export async function evidenceSummary(db: Db) {
  const q = async (sql: string) => (await db.query<any>(sql)).rows;
  const [counts] = await q(`SELECT (SELECT count(*)::int FROM doc_documents) AS documents, (SELECT count(*)::int FROM doc_versions) AS versions, (SELECT count(*)::int FROM doc_passages) AS passages,
    (SELECT count(*)::int FROM ev_claims WHERE superseded_at IS NULL) AS claims, (SELECT count(*)::int FROM ev_claims WHERE superseded_at IS NOT NULL) AS superseded,
    (SELECT count(*)::int FROM ev_claims WHERE legacy_missing_at IS NOT NULL AND superseded_at IS NULL) AS source_row_missing,
    (SELECT count(*)::int FROM ev_claims WHERE superseded_at IS NULL AND quote IS NOT NULL) AS with_quote, (SELECT max(synced_at) FROM doc_documents) AS last_sync`);
  const by = (col: string, from = 'ev_claims WHERE superseded_at IS NULL') => q(`SELECT ${col} AS k, count(*)::int AS n FROM ${from} GROUP BY 1 ORDER BY 2 DESC`);
  return {
    ...counts, last_sync: iso(counts.last_sync),
    by_origin: await by('origin_table'), by_method: await by('method'), by_support: await by('claim_support'), by_human_review: await by('human_review'),
    by_accessibility: await by('source_accessibility'), quote_found: await by(`coalesce(quote_found::text, 'not checked')`, `ev_claims WHERE superseded_at IS NULL AND quote IS NOT NULL`),
    documents_by_collection: await by('collection_method', 'doc_documents'), documents_by_retrieval: await by('retrieval_state', 'doc_documents'),
    passages_located: await by('located_by', 'doc_passages'),
  };
}

export async function listDocuments(db: Db, q: { q?: string; collection?: string; state?: string; source?: string; page?: string }) {
  const where: string[] = [], params: unknown[] = [];
  const p = (v: unknown) => { params.push(v); return `$${params.length}`; };
  if (q.q?.trim()) { const t = p(`%${q.q.trim().toLowerCase()}%`); where.push(`(d.url_key LIKE ${t} OR lower(coalesce(d.title, '')) LIKE ${t} OR lower(coalesce(d.publisher, '')) LIKE ${t})`); }
  if (q.collection) where.push(`d.collection_method = ${p(q.collection)}`);
  if (q.state) where.push(`d.retrieval_state = ${p(q.state)}`);
  if (q.source) where.push(`d.source_id = ${p(q.source)}`);
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const page = Math.max(1, Number(q.page) || 1);
  const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM doc_documents d ${w}`, params)).rows[0]!.n;
  const items = (await db.query<any>(`SELECT d.id, d.url, d.title, d.publisher, d.language, d.licence, d.source_id, d.collection_method, d.retrieval_state, d.first_seen_at,
      (SELECT count(*)::int FROM doc_versions v WHERE v.document_id = d.id) AS versions, (SELECT max(v.retrieved_at) FROM doc_versions v WHERE v.document_id = d.id) AS last_retrieved_at,
      (SELECT count(*)::int FROM ev_claims c WHERE c.document_id = d.id AND c.superseded_at IS NULL) AS claims, (SELECT count(*)::int FROM doc_passages x WHERE x.document_id = d.id) AS passages
    FROM doc_documents d ${w} ORDER BY claims DESC, d.url_key LIMIT ${PAGE} OFFSET ${(page - 1) * PAGE}`, params)).rows;
  return { items: items.map((d) => ({ ...d, first_seen_at: iso(d.first_seen_at), last_retrieved_at: iso(d.last_retrieved_at) })), total, page, pageSize: PAGE };
}

export async function getDocument(db: Db, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const d = (await db.query<any>(`SELECT d.*, s.name AS source_name FROM doc_documents d LEFT JOIN src_sources s ON s.id = d.source_id WHERE d.id = $1`, [id])).rows[0];
  if (!d) return null;
  const versions = (await db.query<any>(`SELECT id::int AS id, retrieved_at, retrieved_by, http_status, access, content_retrieved, final_url, http_headers, mime, bytes, checksum_sha256, storage_path, text_path, text_chars,
      extraction_method, language, page_title, source_updated, origin_table, origin_id, version_no, storage_policy, storage_basis, extraction_status, language_method, language_confidence, rows_extracted, connector FROM doc_versions WHERE document_id = $1 ORDER BY retrieved_at DESC NULLS LAST, id DESC LIMIT 200`, [id])).rows;
  const passages = (await db.query<any>(`SELECT id::int AS id, version_id::int AS version_id, page, section, char_start, char_end, text, language, located_by, origin_table, origin_id, origin_part
    FROM doc_passages WHERE document_id = $1 ORDER BY id LIMIT 300`, [id])).rows;
  const claims = (await db.query<any>(`SELECT id::int AS id, subject_type, subject_id, field, claim_text, value, quote, page, section, location, method, method_note, source_accessibility, source_authority, retrieval,
      claim_support, claim_support_method, quote_found, quote_found_basis, value_in_text, classification_confidence, human_review, passage_id::int AS passage_id, origin_table, origin_id, origin_part, legacy_missing_at
    FROM ev_claims WHERE document_id = $1 AND superseded_at IS NULL ORDER BY subject_type, subject_id, field LIMIT 300`, [id])).rows;
  return { document: { ...d, first_seen_at: iso(d.first_seen_at), created_at: iso(d.created_at), updated_at: iso(d.updated_at), synced_at: iso(d.synced_at) },
    versions: versions.map((v) => ({ ...v, retrieved_at: iso(v.retrieved_at) })), passages, claims: claims.map((c) => ({ ...c, legacy_missing_at: iso(c.legacy_missing_at) })) };
}

/** The stored text of one version around a passage (internal; only texts the verification engine stored under evidence/). */
export async function passageContext(db: Db, passageId: number, chars = 400) {
  const p = (await db.query<any>(`SELECT p.text, p.char_start, p.char_end, v.text_path FROM doc_passages p LEFT JOIN doc_versions v ON v.id = p.version_id WHERE p.id = $1`, [passageId])).rows[0];
  if (!p) return null;
  const t = p.char_start != null ? readStoredText(p.text_path) : null;
  if (!t) return { text: p.text, before: null, after: null };
  return { text: t.slice(p.char_start, p.char_end), before: t.slice(Math.max(0, p.char_start - chars), p.char_start), after: t.slice(p.char_end, p.char_end + chars) };
}

export async function listClaims(db: Db, q: { subject_type?: string; subject_id?: string; method?: string; support?: string; review?: string; origin?: string; page?: string; history?: string }) {
  const where: string[] = [], params: unknown[] = [];
  const p = (v: unknown) => { params.push(v); return `$${params.length}`; };
  if (q.history !== '1') where.push('c.superseded_at IS NULL');
  if (q.subject_type) where.push(`c.subject_type = ${p(q.subject_type)}`);
  if (q.subject_id) where.push(`c.subject_id = ${p(q.subject_id)}`);
  if (q.method) where.push(`c.method = ${p(q.method)}`);
  if (q.support) where.push(`c.claim_support = ${p(q.support)}`);
  if (q.review) where.push(`c.human_review = ${p(q.review)}`);
  if (q.origin) where.push(`c.origin_table = ${p(q.origin)}`);
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const page = Math.max(1, Number(q.page) || 1);
  const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ev_claims c ${w}`, params)).rows[0]!.n;
  const items = (await db.query<any>(`SELECT c.id::int AS id, c.subject_type, c.subject_id, c.field, c.claim_text, c.value, c.url, c.quote, c.page, c.location, c.method, c.method_note, c.source_accessibility,
      c.source_authority, c.retrieval, c.claim_support, c.claim_support_method, c.quote_found, c.quote_found_basis, c.value_in_text, c.classification_confidence, c.human_review, c.verification_basis, c.native,
      c.document_id, c.passage_id::int AS passage_id, c.origin_table, c.origin_id, c.origin_part, c.superseded_at, c.superseded_by::int AS superseded_by, c.legacy_missing_at, c.recorded_at
    FROM ev_claims c ${w} ORDER BY c.subject_type, c.subject_id, c.field, c.id LIMIT ${PAGE} OFFSET ${(page - 1) * PAGE}`, params)).rows;
  return { items: items.map((c) => ({ ...c, superseded_at: iso(c.superseded_at), legacy_missing_at: iso(c.legacy_missing_at), recorded_at: iso(c.recorded_at) })), total, page, pageSize: PAGE };
}
