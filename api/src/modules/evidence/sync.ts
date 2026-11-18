// The sync step of documents, passages and claims (M1.8): fills doc_documents, doc_versions, doc_passages and ev_claims
// from the existing evidence tables, which stay authoritative (and keep feeding the public API):
//
//   intel_evidence       Law & Standards evidence rows            → claims (one per row)
//   intel_source_checks  verification engine checks             → document versions; claims (one per check + one per
//                                                                   checked field); passages (quotations)
//   im_sources           Incident Map case sources               → document versions; claims (one per source); passages
//   algo_systems         Register entries (entry_url, retrieved_at, source_updated, *_basis)
//                                                                → documents (the dataset file or page, without #fragment),
//                                                                  versions; claims (one per entry + one per coded field)
//   intel_documents (+ versions)  crawler documents              → documents, versions
//
// Idempotent: a second run creates nothing. A changed source row supersedes its claim (the old claim is kept, with
// superseded_by); a source row that disappeared leaves its claim in place with legacy_missing_at. Every value of a
// verification dimension is copied from what the source row records by a fixed rule (vocab.ts); nothing is upgraded.
// Reconciliation counts per origin and per subject; a mismatch throws and rolls the run back.
//
// Reads the legacy tables in SQL only (scripts/check-boundaries.mjs R4).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../../db.js';
import { BULK_ACTOR_SQL, CHECK_ACCESS, CHECK_OUTCOME, CLAIM_VERDICT, GRADE_TIER, REGISTER_BASIS, REGISTER_CODED_FIELDS, TIER, caseSql, locateQuote, normaliseForQuote } from './vocab.js';

/** The storage root of retrieved texts (the same folder the verification engine writes: HUB_STORAGE_DIR, else api/storage). */
export const evidenceRoot = () => path.resolve(process.env.HUB_STORAGE_DIR || fileURLToPath(new URL('../../../storage', import.meta.url)));
const SAFE_PATH = /^evidence\/[0-9a-f]{64}(-[0-9a-f]{8})?\.txt$/;
export function readStoredText(rel: string | null | undefined, root = evidenceRoot()): string | null {
  if (!rel || !SAFE_PATH.test(rel)) return null;
  try { return fs.readFileSync(path.join(root, rel), 'utf8'); } catch { return null; }
}

export interface EvidenceSyncStats {
  documents_created: number; versions_created: number; passages_created: number; passages_located: number;
  claims_created: Record<string, number>; claims_superseded: number; claims_missing: number; claims_back: number; quote_checks_computed: number;
}
export interface EvidenceReconciliation { check: string; expected: number; actual: number; ok: boolean }
export interface EvidenceSyncResult { stats: EvidenceSyncStats; reconciliation: EvidenceReconciliation[]; totals: Record<string, unknown> }
export class EvidenceReconciliationError extends Error {
  constructor(public readonly reconciliation: EvidenceReconciliation[]) { super(`evidence reconciliation failed: ${reconciliation.filter((r) => !r.ok).map((r) => r.check).join(', ')}`); }
}

const K = (u: string) => `aip_url_key(${u})`;

// ------------------------------------------------------------------ claim sources (one SELECT per origin, ev_claims columns)
// Columns: subject_type, subject_id, field, claim_text, value, url, quote, page, section, location, method, method_note, source_accessibility,
// source_authority, retrieval, claim_support, claim_support_method, quote_found, quote_found_basis, classification_confidence, human_review,
// verification_basis, native, recorded_at, origin_id, origin_part, origin_hash, doc_key, version_origin_table, version_origin_id, passage_origin_id, passage_origin_part

const checkMethod = (c: string) => `CASE WHEN ${c}.ai_model IS NOT NULL THEN 'ai' WHEN ${c}.process ILIKE 'verification lead%' THEN 'human' ELSE 'keyword_rule' END`;
const checkSupportMethod = (c: string) => `CASE WHEN ${c}.ai_model IS NOT NULL THEN 'ai_assisted' WHEN ${c}.process ILIKE 'verification lead%' THEN 'human' ELSE 'program' END`;
const checkSubject = (c: string) => `CASE WHEN ${c}.record_id IS NOT NULL THEN 'intel_records' WHEN ${c}.institution_id IS NOT NULL THEN 'intel_institutions' ELSE 'intel_proposals' END`;
const checkSubjectId = (c: string) => `coalesce(${c}.record_id::text, ${c}.institution_id::text, ${c}.proposal_id::text)`;
const checkAccess = (c: string) => `CASE WHEN ${c}.http_status IN (404, 410) THEN 'broken' WHEN ${c}.http_status IN (401, 403) AND ${c}.access <> 'ok' THEN 'blocked' ELSE ${caseSql(`${c}.access`, CHECK_ACCESS)} END`;
const checkRetrieval = (c: string) => `CASE WHEN ${c}.content_retrieved AND coalesce(${c}.text_chars, 0) > 0 THEN 'retrieved_and_read' WHEN ${c}.content_retrieved THEN 'retrieved_not_readable' ELSE 'not_retrieved' END`;
const checkReview = (c: string) => `CASE WHEN ${c}.process ILIKE 'verification lead%' THEN 'individually_reviewed' ELSE 'not_reviewed' END`;
const checkNote = (c: string) => `${c}.process || coalesce(' with ' || ${c}.ai_model, '')`;
const checkBasis = `jsonb_build_object('source_accessibility','intel_source_checks.access/http_status','source_authority','intel_source_checks.source_tier','retrieval','intel_source_checks.content_retrieved/text_chars',
  'human_review','intel_source_checks.process (a person only for the manual verification lead)')`;

const ORIGINS: Record<string, { select: string; parts?: string }> = {
  intel_evidence: { select: `SELECT
      CASE WHEN e.record_id IS NOT NULL THEN 'intel_records' WHEN e.institution_id IS NOT NULL THEN 'intel_institutions' ELSE 'intel_proposals' END AS subject_type,
      coalesce(e.record_id::text, e.institution_id::text, e.proposal_id::text) AS subject_id, e.field, e.claim AS claim_text, NULL::jsonb AS value, e.url,
      nullif(btrim(e.quote), '') AS quote, e.page, e.section, NULL::text AS location,
      CASE WHEN ${BULK_ACTOR_SQL('e.verified_by')} THEN 'imported_snapshot' WHEN d.ai_model IS NOT NULL THEN 'ai' ELSE 'imported_snapshot' END AS method,
      CASE WHEN ${BULK_ACTOR_SQL('e.verified_by')} THEN e.verified_by WHEN d.ai_model IS NOT NULL THEN 'extracted from a crawled document with ' || d.ai_model ELSE 'producing method not recorded on the row' END AS method_note,
      NULL::text AS source_accessibility, ${caseSql('e.grade', GRADE_TIER)} AS source_authority, NULL::text AS retrieval,
      'not_assessed' AS claim_support, NULL::text AS claim_support_method, e.quote_found, CASE WHEN e.quote_found IS NOT NULL THEN 'intel_evidence.quote_found' END AS quote_found_basis, NULL::boolean AS value_in_text,
      NULL::text AS classification_confidence,
      CASE WHEN NOT e.human_verified THEN 'not_reviewed' WHEN e.verified_by IS NULL OR ${BULK_ACTOR_SQL('e.verified_by')} THEN 'bulk_published_no_individual_review' ELSE 'individually_reviewed' END AS human_review,
      jsonb_build_object('source_authority','intel_evidence.grade (A→1, B→2, C/D→3, E→4)','claim_support','no assessment recorded on the row',
        'human_review','intel_evidence.human_verified + verified_by (a snapshot publication is not an individual review)') AS verification_basis,
      jsonb_build_object('grade', e.grade, 'human_verified', e.human_verified, 'verified_by', e.verified_by, 'quote_found', e.quote_found, 'retrieved_at', e.retrieved_at,
        'doc_hash', e.doc_hash, 'proposal_id', e.proposal_id, 'published_on', e.published_on, 'source_title', e.source_title, 'publisher', e.publisher) AS native,
      e.created_at AS recorded_at, e.id::text AS origin_id, '' AS origin_part,
      md5(jsonb_build_array(e.record_id, e.institution_id, e.proposal_id, e.field, e.claim, e.quote, e.url, e.grade, e.page, e.section, e.quote_found, e.human_verified, e.verified_by)::text) AS origin_hash,
      ${K('e.url')} AS doc_key, NULL::text AS version_origin_table, NULL::text AS version_origin_id, e.id::text AS passage_origin_id, '' AS passage_origin_part
    FROM intel_evidence e LEFT JOIN intel_documents d ON d.id = e.document_id` },

  im_sources: { select: `SELECT 'im_cases' AS subject_type, s.case_id AS subject_id, 'record' AS field, s.supports AS claim_text, NULL::jsonb AS value, s.url,
      nullif(btrim(s.quote), '') AS quote, NULL::int AS page, NULL::text AS section, NULL::text AS location,
      'imported_snapshot' AS method, 'Incident Map research snapshot' || coalesce(' ' || c.import_snapshot, '') AS method_note,
      CASE WHEN s.last_checked IS NULL THEN 'not_attempted' WHEN s.ok THEN 'retrieved' WHEN s.http_status IN (404, 410) THEN 'broken' WHEN s.http_status IN (401, 403, 429) THEN 'blocked' ELSE 'error' END AS source_accessibility,
      NULL::text AS source_authority,
      CASE WHEN s.retrieved_at IS NOT NULL THEN 'retrieved_not_assessed' ELSE 'not_retrieved' END AS retrieval,
      'not_assessed' AS claim_support, NULL::text AS claim_support_method, NULL::boolean AS quote_found, NULL::text AS quote_found_basis, NULL::boolean AS value_in_text, NULL::text AS classification_confidence,
      CASE WHEN c.published_by IS NULL OR c.state <> 'published' THEN 'not_reviewed' WHEN ${BULK_ACTOR_SQL('c.published_by')} THEN 'bulk_published_no_individual_review' ELSE 'individually_reviewed' END AS human_review,
      jsonb_build_object('source_accessibility','im_sources.last_checked/ok (the platform''s own link check; not yet run = not attempted)',
        'retrieval','im_sources.retrieved_at and http_status as recorded by the snapshot builder', 'claim_support','no assessment recorded on the row',
        'human_review','im_cases.published_by (an import is not an individual review)') AS verification_basis,
      jsonb_build_object('type', s.type, 'http_status', s.http_status, 'retrieved_at', s.retrieved_at, 'ok', s.ok, 'last_checked', s.last_checked, 'check_note', s.check_note,
        'case_state', c.state, 'published_by', c.published_by, 'date', s.date, 'title', s.title, 'publisher', s.publisher) AS native,
      s.retrieved_at AS recorded_at, s.id::text AS origin_id, '' AS origin_part,
      md5(jsonb_build_array(s.case_id, s.url, s.title, s.publisher, s.type, s.date, s.supports, s.quote, s.http_status, s.ok, s.last_checked, c.state, c.published_by)::text) AS origin_hash,
      ${K('s.url')} AS doc_key, 'im_sources' AS version_origin_table, s.id::text AS version_origin_id, s.id::text AS passage_origin_id, '' AS passage_origin_part
    FROM im_sources s JOIN im_cases c ON c.id = s.case_id` },

  'intel_source_checks:record': { select: `SELECT ${checkSubject('k')} AS subject_type, ${checkSubjectId('k')} AS subject_id, 'record' AS field, k.outcome_reason AS claim_text,
      jsonb_build_object('outcome', k.outcome, 'source_role', k.source_role) AS value, k.url, NULL::text AS quote, NULL::int AS page, NULL::text AS section, NULL::text AS location,
      ${checkMethod('k')} AS method, ${checkNote('k')} AS method_note, ${checkAccess('k')} AS source_accessibility, ${caseSql('k.source_tier::text', TIER)} AS source_authority, ${checkRetrieval('k')} AS retrieval,
      ${caseSql('k.outcome', CHECK_OUTCOME)} AS claim_support, ${checkSupportMethod('k')} AS claim_support_method, NULL::boolean AS quote_found, NULL::text AS quote_found_basis, NULL::boolean AS value_in_text,
      NULL::text AS classification_confidence, ${checkReview('k')} AS human_review,
      ${checkBasis} || jsonb_build_object('claim_support','intel_source_checks.outcome') AS verification_basis,
      jsonb_build_object('outcome', k.outcome, 'access', k.access, 'http_status', k.http_status, 'source_tier', k.source_tier, 'source_role', k.source_role, 'method', k.method, 'process', k.process, 'ai_model', k.ai_model, 'run_id', k.run_id, 'proposal_id', k.proposal_id) AS native,
      k.checked_at AS recorded_at, k.id::text AS origin_id, 'outcome' AS origin_part,
      md5(jsonb_build_array(k.url, k.outcome, k.outcome_reason, k.access, k.http_status, k.source_tier, k.record_id, k.institution_id, k.proposal_id, k.process, k.ai_model)::text) AS origin_hash,
      ${K('k.url')} AS doc_key, 'intel_source_checks' AS version_origin_table, k.id::text AS version_origin_id, NULL::text AS passage_origin_id, NULL::text AS passage_origin_part
    FROM intel_source_checks k` },

  'intel_source_checks:field': { select: `SELECT ${checkSubject('k')} AS subject_type, ${checkSubjectId('k')} AS subject_id, coalesce(x.c->>'field', 'unknown') AS field, x.c->>'claimed' AS claim_text,
      CASE WHEN x.c ? 'found' AND jsonb_typeof(x.c->'found') <> 'null' THEN x.c->'found' END AS value, k.url,
      CASE WHEN x.c ? 'discarded' THEN NULL ELSE nullif(btrim(x.c->>'quote'), '') END AS quote, NULL::int AS page, NULL::text AS section, NULL::text AS location,
      ${checkMethod('k')} AS method, ${checkNote('k')} AS method_note, ${checkAccess('k')} AS source_accessibility, ${caseSql('k.source_tier::text', TIER)} AS source_authority, ${checkRetrieval('k')} AS retrieval,
      ${caseSql(`x.c->>'verdict'`, CLAIM_VERDICT, `'not_assessed'`)} AS claim_support, ${checkSupportMethod('k')} AS claim_support_method,
      NULL::boolean AS quote_found, NULL::text AS quote_found_basis,
      CASE WHEN jsonb_typeof(x.c->'text_match') = 'boolean' THEN (x.c->>'text_match')::boolean END AS value_in_text,
      NULL::text AS classification_confidence, ${checkReview('k')} AS human_review,
      ${checkBasis} || jsonb_build_object('claim_support','intel_source_checks.claims[].verdict','value_in_text','intel_source_checks.claims[].text_match (deterministic: the claimed title/date identified in the text)') AS verification_basis,
      x.c || jsonb_build_object('check_outcome', k.outcome) AS native,
      k.checked_at AS recorded_at, k.id::text AS origin_id, x.n::text AS origin_part,
      md5(jsonb_build_array(x.c, k.url, k.record_id, k.institution_id, k.proposal_id, k.access, k.source_tier, k.process, k.ai_model)::text) AS origin_hash,
      ${K('k.url')} AS doc_key, 'intel_source_checks' AS version_origin_table, k.id::text AS version_origin_id, k.id::text AS passage_origin_id, x.n::text AS passage_origin_part
    FROM intel_source_checks k CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(k.claims) = 'array' THEN k.claims ELSE '[]'::jsonb END) WITH ORDINALITY AS x(c, n)` },

  'algo_systems:record': { select: `SELECT 'algo_systems' AS subject_type, a.id AS subject_id, 'record' AS field,
      'Entry ' || coalesce(a.source_record_id, a.id) || ' of ' || coalesce(s.name, a.source_id) AS claim_text, jsonb_build_object('source_id', a.source_id, 'source_record_id', a.source_record_id) AS value,
      a.entry_url AS url, NULL::text AS quote, CASE WHEN a.entry_url ~ '#page=[0-9]{1,6}$' THEN substring(a.entry_url from '#page=([0-9]{1,6})$')::int END AS page, NULL::text AS section,
      nullif(substring(a.entry_url from '#(.*)$'), '') AS location,
      'source_field' AS method, 'Register snapshot of ' || a.source_id AS method_note,
      'retrieved' AS source_accessibility, ${caseSql('r.authority_tier::text', TIER)} AS source_authority, 'retrieved_and_read' AS retrieval,
      'not_assessed' AS claim_support, NULL::text AS claim_support_method, NULL::boolean AS quote_found, NULL::text AS quote_found_basis, NULL::boolean AS value_in_text, 'stated_by_source' AS classification_confidence,
      'not_reviewed' AS human_review,
      jsonb_build_object('source_accessibility','algo_systems.retrieved_at: the source dataset was retrieved and this entry read from it','retrieval','the same',
        'source_authority','src_sources.authority_tier of the Register source','classification_confidence','the entry is the source''s own record','human_review','Register entries are not reviewed one by one') AS verification_basis,
      jsonb_build_object('kind', a.kind, 'retrieved_at', a.retrieved_at, 'source_updated', a.source_updated, 'register.kind', s.kind, 'status', a.status, 'hidden', a.hidden_at IS NOT NULL, 'withdrawn', a.withdrawn_at IS NOT NULL) AS native,
      a.created_at AS recorded_at, a.id AS origin_id, 'record' AS origin_part,
      md5(jsonb_build_array(a.source_id, a.source_record_id, a.entry_url, a.retrieved_at, a.source_updated, r.authority_tier)::text) AS origin_hash,
      ${K('a.entry_url')} AS doc_key, 'algo_systems' AS version_origin_table, a.source_id || '|' || ${K('a.entry_url')} || '|' || coalesce(a.retrieved_at::text, '') || '|' || coalesce(a.source_updated, '') AS version_origin_id,
      NULL::text AS passage_origin_id, NULL::text AS passage_origin_part
    FROM algo_systems a LEFT JOIN algo_sources s ON s.id = a.source_id LEFT JOIN src_sources r ON r.id = s.registry_id WHERE a.entry_url IS NOT NULL` },

  'algo_systems:coded': { select: `SELECT 'algo_systems' AS subject_type, a.id AS subject_id, f.field, f.field || ': ' || f.value AS claim_text, to_jsonb(f.value) AS value,
      a.entry_url AS url, NULL::text AS quote, NULL::int AS page, NULL::text AS section, nullif(substring(a.entry_url from '#(.*)$'), '') AS location,
      ${caseSql('f.basis', Object.fromEntries(Object.entries(REGISTER_BASIS).map(([k, v]) => [k, v.method])))} AS method, 'algo_systems.' || f.field || '_basis = ' || f.basis AS method_note,
      'retrieved' AS source_accessibility, ${caseSql('r.authority_tier::text', TIER)} AS source_authority, 'retrieved_and_read' AS retrieval,
      'not_assessed' AS claim_support, NULL::text AS claim_support_method, NULL::boolean AS quote_found, NULL::text AS quote_found_basis, NULL::boolean AS value_in_text,
      ${caseSql('f.basis', Object.fromEntries(Object.entries(REGISTER_BASIS).map(([k, v]) => [k, v.confidence])))} AS classification_confidence, 'not_reviewed' AS human_review,
      jsonb_build_object('classification_confidence','algo_systems.' || f.field || '_basis','source_authority','src_sources.authority_tier of the Register source') AS verification_basis,
      jsonb_build_object('basis', f.basis) AS native,
      a.created_at AS recorded_at, a.id AS origin_id, f.field AS origin_part, md5(jsonb_build_array(f.value, f.basis, a.entry_url, r.authority_tier)::text) AS origin_hash,
      ${K('a.entry_url')} AS doc_key, 'algo_systems' AS version_origin_table, a.source_id || '|' || ${K('a.entry_url')} || '|' || coalesce(a.retrieved_at::text, '') || '|' || coalesce(a.source_updated, '') AS version_origin_id,
      NULL::text AS passage_origin_id, NULL::text AS passage_origin_part
    FROM algo_systems a LEFT JOIN algo_sources s ON s.id = a.source_id LEFT JOIN src_sources r ON r.id = s.registry_id
    CROSS JOIN LATERAL (VALUES ${REGISTER_CODED_FIELDS.map(([f, b]) => `('${f}', a.${f}, a.${b})`).join(', ')}) AS f(field, value, basis)
    WHERE a.entry_url IS NOT NULL AND f.value IS NOT NULL AND f.basis IN (${Object.keys(REGISTER_BASIS).map((b) => `'${b}'`).join(',')})` },
};
const originTable = (o: string) => o.split(':')[0]!;
const originFilter = (o: string) => (o === 'intel_source_checks:record' ? `origin_part = 'outcome'` : o === 'intel_source_checks:field' ? `origin_part <> 'outcome'`
  : o === 'algo_systems:record' ? `origin_part = 'record'` : o === 'algo_systems:coded' ? `origin_part <> 'record'` : 'true');

const CLAIM_COLS = ['subject_type', 'subject_id', 'field', 'claim_text', 'value', 'url', 'quote', 'page', 'section', 'location', 'method', 'method_note', 'source_accessibility', 'source_authority',
  'retrieval', 'claim_support', 'claim_support_method', 'quote_found', 'quote_found_basis', 'value_in_text', 'classification_confidence', 'human_review', 'verification_basis', 'native', 'recorded_at',
  'origin_part', 'origin_hash'];

export async function syncEvidence(outer: Db, actor = 'evidence-sync', o: { storageRoot?: string } = {}): Promise<EvidenceSyncResult> {
  const root = o.storageRoot ?? evidenceRoot();
  return outer.transaction(async (db) => {
    const stats: EvidenceSyncStats = { documents_created: 0, versions_created: 0, passages_created: 0, passages_located: 0, claims_created: {}, claims_superseded: 0, claims_missing: 0, claims_back: 0, quote_checks_computed: 0 };
    const n = async (sql: string, p: unknown[] = []) => (await db.query(sql, p)).rows.length;
    const one = async (sql: string, p: unknown[] = []) => Number((await db.query<{ n: number }>(sql, p)).rows[0]!.n);

    // ---------------------------------------------------------------- 1. documents (first origin wins; later origins fill empty fields)
    const docSources = [
      `SELECT coalesce(d.canonical_url, d.url) AS url, d.title, NULL::text AS publisher, d.language, NULL::text AS licence, ns.registry_id AS source_id, 'crawler' AS collection_method,
         jsonb_build_object('intel_documents', d.id) AS legacy, d.first_seen_at AS seen FROM intel_documents d LEFT JOIN news_sources ns ON ns.id = d.source_id`,
      `SELECT a.entry_url AS url, s.name AS title, s.owner AS publisher, NULL::text AS language, s.licence, s.registry_id AS source_id, 'register_dataset' AS collection_method, '{}'::jsonb AS legacy,
         a.retrieved_at AS seen FROM algo_systems a LEFT JOIN algo_sources s ON s.id = a.source_id WHERE a.entry_url IS NOT NULL`,
      `SELECT url, page_title AS title, NULL::text AS publisher, language, NULL::text AS licence, NULL::text AS source_id, 'verification_check' AS collection_method, '{}'::jsonb AS legacy, checked_at AS seen FROM intel_source_checks`,
      `SELECT url, source_title AS title, publisher, NULL::text AS language, NULL::text AS licence, NULL::text AS source_id, 'snapshot_citation' AS collection_method, '{}'::jsonb AS legacy, created_at AS seen FROM intel_evidence`,
      `SELECT url, title, publisher, language, NULL::text AS licence, NULL::text AS source_id, 'snapshot_citation' AS collection_method, '{}'::jsonb AS legacy, retrieved_at AS seen FROM im_sources`,
    ];
    for (const s of docSources) {
      stats.documents_created += await n(`INSERT INTO doc_documents (url, url_key, title, publisher, language, licence, source_id, collection_method, legacy, first_seen_at, synced_at)
        SELECT DISTINCT ON (k) split_part(btrim(url), '#', 1), k, title, publisher, language, licence, source_id, collection_method, legacy, seen, now()
        FROM (SELECT x.*, ${K('x.url')} AS k FROM (${s}) x WHERE x.url IS NOT NULL AND btrim(x.url) <> '') y WHERE k IS NOT NULL ORDER BY k, seen NULLS LAST
        ON CONFLICT (url_key) DO NOTHING RETURNING id`);
      await db.query(`UPDATE doc_documents d SET title = coalesce(d.title, y.title), publisher = coalesce(d.publisher, y.publisher), language = coalesce(d.language, y.language),
          licence = coalesce(d.licence, y.licence), source_id = coalesce(d.source_id, y.source_id), updated_at = now()
        FROM (SELECT DISTINCT ON (k) * FROM (SELECT x.*, ${K('x.url')} AS k FROM (${s}) x WHERE x.url IS NOT NULL) z WHERE k IS NOT NULL ORDER BY k, seen NULLS LAST) y
        WHERE d.url_key = y.k AND ((d.title IS NULL AND y.title IS NOT NULL) OR (d.publisher IS NULL AND y.publisher IS NOT NULL) OR (d.language IS NULL AND y.language IS NOT NULL)
          OR (d.licence IS NULL AND y.licence IS NOT NULL) OR (d.source_id IS NULL AND y.source_id IS NOT NULL))`);
    }

    // ---------------------------------------------------------------- 2. versions (observations; never changed once recorded)
    const ins = (sql: string) => n(`INSERT INTO doc_versions (document_id, retrieved_at, retrieved_by, http_status, access, content_retrieved, final_url, http_headers, mime, bytes, checksum_sha256,
        storage_path, text_path, text_chars, extraction_method, language, page_title, source_updated, origin_table, origin_id) ${sql} ON CONFLICT (origin_table, origin_id) DO NOTHING RETURNING id`);
    stats.versions_created += await ins(`SELECT d.id, k.checked_at, ${checkNote('k')} || coalesce(' (' || k.method || ')', ''), k.http_status, k.access, k.content_retrieved, k.final_url, jsonb_strip_nulls(jsonb_build_object('content_type', k.mime)), k.mime, k.bytes, k.sha256,
        NULL, k.evidence_path, k.text_chars, CASE WHEN k.evidence_path IS NOT NULL THEN 'verify-engine text extraction' END, k.language, k.page_title, NULL, 'intel_source_checks', k.id::text
      FROM intel_source_checks k JOIN doc_documents d ON d.url_key = ${K('k.url')}`);
    stats.versions_created += await ins(`SELECT d.id, s.retrieved_at, 'Incident Map research snapshot (as recorded)', s.http_status, NULL, NULL, NULL, '{}'::jsonb, NULL, NULL, NULL, NULL, NULL, NULL, NULL, s.language, s.title, NULL,
        'im_sources', s.id::text FROM im_sources s JOIN doc_documents d ON d.url_key = ${K('s.url')} WHERE s.retrieved_at IS NOT NULL OR s.http_status IS NOT NULL`);
    stats.versions_created += await ins(`SELECT DISTINCT ON (vk) d.id, a.retrieved_at, 'Register snapshot (' || a.source_id || ')', NULL, NULL, true, NULL, '{}'::jsonb, NULL, NULL,
        CASE WHEN ${K('s.data_url')} = d.url_key THEN s.sha256 END, NULL, NULL, NULL, 'register_adapter', NULL, NULL, a.source_updated, 'algo_systems', vk
      FROM (SELECT a.*, a.source_id || '|' || ${K('a.entry_url')} || '|' || coalesce(a.retrieved_at::text, '') || '|' || coalesce(a.source_updated, '') AS vk FROM algo_systems a WHERE a.entry_url IS NOT NULL) a
      JOIN doc_documents d ON d.url_key = ${K('a.entry_url')} LEFT JOIN algo_sources s ON s.id = a.source_id ORDER BY vk`);
    stats.versions_created += await ins(`SELECT d.id, x.fetched_at, 'crawler', x.http_status, NULL, x.text IS NOT NULL, x.canonical_url, jsonb_strip_nulls(jsonb_build_object('etag', x.etag, 'last_modified', x.last_modified, 'content_type', x.mime)),
        x.mime, x.bytes, x.content_hash, NULL, NULL, length(x.text), NULL, x.language, x.title, NULL, 'intel_documents', x.id::text
      FROM intel_documents x JOIN doc_documents d ON d.url_key = ${K('coalesce(x.canonical_url, x.url)')}`);
    stats.versions_created += await ins(`SELECT d.id, v.fetched_at, 'crawler (earlier version)', NULL, NULL, v.text IS NOT NULL, NULL, '{}'::jsonb, NULL, NULL, v.content_hash, NULL, NULL, length(v.text), NULL, NULL, NULL, NULL,
        'intel_document_versions', v.id::text FROM intel_document_versions v JOIN intel_documents x ON x.id = v.document_id JOIN doc_documents d ON d.url_key = ${K('coalesce(x.canonical_url, x.url)')}`);
    await db.query(`UPDATE doc_documents d SET retrieval_state = x.st, updated_at = now() FROM (
        SELECT d2.id, CASE WHEN bool_or(v.content_retrieved IS TRUE OR (v.content_retrieved IS NULL AND v.http_status BETWEEN 200 AND 399)) THEN 'retrieved'
          WHEN count(v.id) > 0 THEN 'retrieval_failed' ELSE 'cited_not_retrieved' END AS st
        FROM doc_documents d2 LEFT JOIN doc_versions v ON v.document_id = d2.id GROUP BY d2.id) x WHERE x.id = d.id AND d.retrieval_state <> x.st`);

    // ---------------------------------------------------------------- 3. passages (quotations), then their place in the stored text
    const insP = (sql: string) => n(`INSERT INTO doc_passages (document_id, version_id, page, section, text, language, origin_table, origin_id, origin_part) ${sql} ON CONFLICT (origin_table, origin_id, origin_part) DO NOTHING RETURNING id`);
    stats.passages_created += await insP(`SELECT d.id, NULL::bigint, e.page, e.section, btrim(e.quote), NULL, 'intel_evidence', e.id::text, '' FROM intel_evidence e JOIN doc_documents d ON d.url_key = ${K('e.url')} WHERE nullif(btrim(e.quote), '') IS NOT NULL`);
    stats.passages_created += await insP(`SELECT d.id, v.id, NULL, NULL, btrim(s.quote), s.language, 'im_sources', s.id::text, '' FROM im_sources s JOIN doc_documents d ON d.url_key = ${K('s.url')}
      LEFT JOIN doc_versions v ON v.origin_table = 'im_sources' AND v.origin_id = s.id::text WHERE nullif(btrim(s.quote), '') IS NOT NULL`);
    stats.passages_created += await insP(`SELECT d.id, v.id, NULL, NULL, btrim(x.c->>'quote'), k.language, 'intel_source_checks', k.id::text, x.n::text
      FROM intel_source_checks k CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(k.claims) = 'array' THEN k.claims ELSE '[]'::jsonb END) WITH ORDINALITY AS x(c, n)
      JOIN doc_documents d ON d.url_key = ${K('k.url')} LEFT JOIN doc_versions v ON v.origin_table = 'intel_source_checks' AND v.origin_id = k.id::text
      WHERE NOT x.c ? 'discarded' AND nullif(btrim(x.c->>'quote'), '') IS NOT NULL`);
    const texts = new Map<string, string | null>();
    const textOf = (p: string | null) => { if (!p) return null; if (!texts.has(p)) texts.set(p, readStoredText(p, root)); return texts.get(p)!; };
    for (const p of (await db.query<any>(`SELECT p.id, p.text, v.text_path FROM doc_passages p LEFT JOIN doc_versions v ON v.id = p.version_id WHERE p.located_by IS NULL`)).rows) {
      const t = textOf(p.text_path);
      const at = t ? locateQuote(t, p.text) : null;
      await db.query(`UPDATE doc_passages SET char_start = $2, char_end = $3, located_by = $4 WHERE id = $1`, [p.id, at?.start ?? null, at?.end ?? null, at ? at.how : t ? 'not_found_in_text' : 'no_text']);
      if (at) stats.passages_located++;
    }

    await db.exec(`ANALYZE doc_documents; ANALYZE doc_versions; ANALYZE doc_passages; ANALYZE ev_claims`);
    // ---------------------------------------------------------------- 4. claims per origin (supersede on change, keep on disappearance)
    for (const [origin, def] of Object.entries(ORIGINS)) {
      const t = originTable(origin), f = originFilter(origin);
      await db.exec(`DROP TABLE IF EXISTS ev_sync_src`);
      await db.query(`CREATE TEMP TABLE ev_sync_src AS ${def.select}`);
      await db.exec(`CREATE INDEX ev_sync_src_idx ON ev_sync_src (origin_id, origin_part); ANALYZE ev_sync_src`);
      stats.claims_superseded += await n(`UPDATE ev_claims c SET superseded_at = now() FROM ev_sync_src s
        WHERE c.origin_table = '${t}' AND c.origin_id = s.origin_id AND c.origin_part = s.origin_part AND c.superseded_at IS NULL AND c.origin_hash <> s.origin_hash RETURNING c.id`);
      stats.claims_missing += await n(`UPDATE ev_claims c SET legacy_missing_at = now() WHERE c.origin_table = '${t}' AND ${f} AND c.superseded_at IS NULL AND c.legacy_missing_at IS NULL
        AND NOT EXISTS (SELECT 1 FROM ev_sync_src s WHERE s.origin_id = c.origin_id AND s.origin_part = c.origin_part) RETURNING c.id`);
      stats.claims_back += await n(`UPDATE ev_claims c SET legacy_missing_at = NULL FROM ev_sync_src s WHERE c.origin_table = '${t}' AND c.origin_id = s.origin_id AND c.origin_part = s.origin_part
        AND c.superseded_at IS NULL AND c.legacy_missing_at IS NOT NULL RETURNING c.id`);
      const created = await n(`INSERT INTO ev_claims (${CLAIM_COLS.join(', ')}, document_id, version_id, passage_id, origin_table, origin_id, created_by)
        SELECT ${CLAIM_COLS.map((c) => `s.${c}`).join(', ')}, d.id, v.id, p.id, '${t}', s.origin_id, $1
        FROM ev_sync_src s LEFT JOIN doc_documents d ON d.url_key = s.doc_key
        LEFT JOIN doc_versions v ON v.origin_table = s.version_origin_table AND v.origin_id = s.version_origin_id
        LEFT JOIN doc_passages p ON p.origin_table = '${t}' AND p.origin_id = s.passage_origin_id AND p.origin_part = s.passage_origin_part
        WHERE NOT EXISTS (SELECT 1 FROM ev_claims c WHERE c.origin_table = '${t}' AND c.origin_id = s.origin_id AND c.origin_part = s.origin_part AND c.superseded_at IS NULL) RETURNING id`, [actor]);
      stats.claims_created[origin] = created;
      await db.query(`UPDATE ev_claims o SET superseded_by = c.id FROM ev_claims c WHERE o.origin_table = '${t}' AND o.superseded_at IS NOT NULL AND o.superseded_by IS NULL
        AND c.origin_table = o.origin_table AND c.origin_id = o.origin_id AND c.origin_part = o.origin_part AND c.superseded_at IS NULL`);
      await db.exec(`DROP TABLE IF EXISTS ev_sync_src`);
    }
    // Claims whose passage or version appeared after the claim was written.
    await db.query(`UPDATE ev_claims c SET passage_id = p.id FROM doc_passages p WHERE c.passage_id IS NULL AND c.quote IS NOT NULL AND c.superseded_at IS NULL
      AND p.origin_table = c.origin_table AND p.origin_id = c.origin_id AND p.origin_part = CASE WHEN c.origin_table = 'intel_source_checks' THEN c.origin_part ELSE '' END`);

    // ---------------------------------------------------------------- 5. the quotation check where the row has none and the retrieved text is stored
    for (const c of (await db.query<any>(`SELECT c.id, c.quote, v.text_path FROM ev_claims c JOIN doc_versions v ON v.id = c.version_id
        WHERE c.quote IS NOT NULL AND c.quote_found IS NULL AND c.superseded_at IS NULL AND v.text_path IS NOT NULL`)).rows) {
      const t = textOf(c.text_path);
      if (!t) continue;
      const found = normaliseForQuote(t).includes(normaliseForQuote(c.quote));
      await db.query(`UPDATE ev_claims SET quote_found = $2, quote_found_basis = 'program:evidence_text (case and whitespace normalised)' WHERE id = $1`, [c.id, found]);
      stats.quote_checks_computed++;
    }

    // ---------------------------------------------------------------- 6. reconciliation
    const rec: EvidenceReconciliation[] = [];
    const push = (check: string, expected: number, actual: number) => rec.push({ check, expected, actual, ok: expected === actual });
    const cur = (t: string, f = 'true') => one(`SELECT count(*)::int AS n FROM ev_claims WHERE origin_table = '${t}' AND ${f} AND superseded_at IS NULL AND legacy_missing_at IS NULL`);
    push('intel_evidence rows = claims', await one(`SELECT count(*)::int AS n FROM intel_evidence`), await cur('intel_evidence'));
    push('intel_evidence: subjects whose claim count differs', 0, await one(`SELECT count(*)::int AS n FROM (SELECT coalesce(record_id::text, institution_id::text, proposal_id::text) AS s, count(*) AS n FROM intel_evidence GROUP BY 1) l
      FULL JOIN (SELECT subject_id AS s, count(*) AS n FROM ev_claims WHERE origin_table = 'intel_evidence' AND superseded_at IS NULL AND legacy_missing_at IS NULL GROUP BY 1) c USING (s) WHERE l.n IS DISTINCT FROM c.n`));
    push('im_sources rows = claims', await one(`SELECT count(*)::int AS n FROM im_sources s JOIN im_cases c ON c.id = s.case_id`), await cur('im_sources'));
    push('im_cases: cases whose source count differs from their claim count', 0, await one(`SELECT count(*)::int AS n FROM (SELECT case_id AS s, count(*) AS n FROM im_sources GROUP BY 1) l
      FULL JOIN (SELECT subject_id AS s, count(*) AS n FROM ev_claims WHERE origin_table = 'im_sources' AND superseded_at IS NULL AND legacy_missing_at IS NULL GROUP BY 1) c USING (s) WHERE l.n IS DISTINCT FROM c.n`));
    push('intel_source_checks rows = check claims', await one(`SELECT count(*)::int AS n FROM intel_source_checks`), await cur('intel_source_checks', `origin_part = 'outcome'`));
    push('intel_source_checks checked fields = field claims', await one(`SELECT coalesce(sum(CASE WHEN jsonb_typeof(claims) = 'array' THEN jsonb_array_length(claims) ELSE 0 END), 0)::int AS n FROM intel_source_checks`),
      await cur('intel_source_checks', `origin_part <> 'outcome'`));
    push('algo_systems entries with a URL = entry claims', await one(`SELECT count(*)::int AS n FROM algo_systems WHERE entry_url IS NOT NULL`), await cur('algo_systems', `origin_part = 'record'`));
    push('algo_systems coded fields = classification claims', await one(`SELECT count(*)::int AS n FROM algo_systems a CROSS JOIN LATERAL (VALUES ${REGISTER_CODED_FIELDS.map(([f, b]) => `(a.${f}, a.${b})`).join(', ')}) AS f(value, basis)
      WHERE a.entry_url IS NOT NULL AND f.value IS NOT NULL AND f.basis IN (${Object.keys(REGISTER_BASIS).map((b) => `'${b}'`).join(',')})`), await cur('algo_systems', `origin_part <> 'record'`));
    push('cited URLs without a document', 0, await one(`SELECT count(*)::int AS n FROM ev_claims WHERE superseded_at IS NULL AND aip_url_key(url) IS NOT NULL AND document_id IS NULL`));
    push('quotations = passages', await one(`SELECT ((SELECT count(*) FROM intel_evidence e WHERE nullif(btrim(e.quote), '') IS NOT NULL AND aip_url_key(e.url) IS NOT NULL)
        + (SELECT count(*) FROM im_sources WHERE nullif(btrim(quote), '') IS NOT NULL)
        + (SELECT count(*) FROM intel_source_checks k CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(k.claims) = 'array' THEN k.claims ELSE '[]'::jsonb END) x(c)
           WHERE NOT x.c ? 'discarded' AND nullif(btrim(x.c->>'quote'), '') IS NOT NULL))::int AS n`),
      await one(`SELECT count(*)::int AS n FROM doc_passages p WHERE (p.origin_table = 'intel_evidence' AND p.origin_id IN (SELECT id::text FROM intel_evidence))
        OR (p.origin_table = 'im_sources' AND p.origin_id IN (SELECT id::text FROM im_sources)) OR (p.origin_table = 'intel_source_checks' AND p.origin_id IN (SELECT id::text FROM intel_source_checks))`));
    push('no claim says "found" without a quotation', 0, await one(`SELECT count(*)::int AS n FROM ev_claims WHERE quote_found IS TRUE AND quote IS NULL`));
    push('no bulk publication shown as an individual review', 0, await one(`SELECT count(*)::int AS n FROM ev_claims WHERE human_review = 'individually_reviewed' AND superseded_at IS NULL
      AND (${BULK_ACTOR_SQL(`coalesce(native->>'verified_by', '')`)} OR ${BULK_ACTOR_SQL(`coalesce(native->>'published_by', '')`)})`));
    if (rec.some((r) => !r.ok)) throw new EvidenceReconciliationError(rec);

    const group = async (sql: string) => Object.fromEntries((await db.query<any>(sql)).rows.map((r) => [r.k ?? 'null', r.n]));
    const totals = {
      documents: await one(`SELECT count(*)::int AS n FROM doc_documents`),
      documents_by_collection: await group(`SELECT collection_method AS k, count(*)::int AS n FROM doc_documents GROUP BY 1 ORDER BY 1`),
      documents_by_retrieval: await group(`SELECT retrieval_state AS k, count(*)::int AS n FROM doc_documents GROUP BY 1 ORDER BY 1`),
      versions: await one(`SELECT count(*)::int AS n FROM doc_versions`),
      passages: await one(`SELECT count(*)::int AS n FROM doc_passages`),
      passages_located: await group(`SELECT located_by AS k, count(*)::int AS n FROM doc_passages GROUP BY 1 ORDER BY 1`),
      claims: await one(`SELECT count(*)::int AS n FROM ev_claims WHERE superseded_at IS NULL`),
      claims_by_origin: await group(`SELECT origin_table AS k, count(*)::int AS n FROM ev_claims WHERE superseded_at IS NULL GROUP BY 1 ORDER BY 1`),
      claims_by_method: await group(`SELECT method AS k, count(*)::int AS n FROM ev_claims WHERE superseded_at IS NULL GROUP BY 1 ORDER BY 1`),
      claims_by_support: await group(`SELECT claim_support AS k, count(*)::int AS n FROM ev_claims WHERE superseded_at IS NULL GROUP BY 1 ORDER BY 1`),
      claims_by_human_review: await group(`SELECT human_review AS k, count(*)::int AS n FROM ev_claims WHERE superseded_at IS NULL GROUP BY 1 ORDER BY 1`),
      claims_with_quote: await one(`SELECT count(*)::int AS n FROM ev_claims WHERE superseded_at IS NULL AND quote IS NOT NULL`),
      quote_found: await group(`SELECT coalesce(quote_found::text, 'not checked') AS k, count(*)::int AS n FROM ev_claims WHERE superseded_at IS NULL AND quote IS NOT NULL GROUP BY 1 ORDER BY 1`),
    };
    return { stats, reconciliation: rec, totals };
  });
}
