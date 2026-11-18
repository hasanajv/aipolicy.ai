// M1.8 — documents, passages and claims: the sync from intel_evidence, intel_source_checks, im_sources and the Register's
// provenance; verification facts copied as they are (a bulk publication is not a review, an empty quote stays empty, the
// deterministic value check is not a quotation check); quotations located in the stored text; supersede on change, keep
// on disappearance; reconciliation; idempotence; the existing tables are left unchanged; admin read endpoints and roles.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import { syncEvidence } from '../src/modules/evidence/sync.js';
import { syncRegistry } from '../src/modules/sources/sync.js';
import { CHECK_OUTCOME, GRADE_TIER, locateQuote, normaliseForQuote } from '../src/modules/evidence/vocab.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
const TEXT = 'Preamble.\nThe Authority shall   publish a register of\nalgorithmic systems used by public bodies. Further text follows here.';
const SHA = crypto.createHash('sha256').update('sample body').digest('hex');

async function seed(ctx: Ctx) {
  // The storage folder of this test process (helpers.ts), which the admin's passage view reads too.
  const root = process.env.HUB_STORAGE_DIR ?? fs.mkdtempSync(path.join(os.tmpdir(), 'aip-evidence-'));
  fs.mkdirSync(path.join(root, 'evidence'), { recursive: true });
  fs.writeFileSync(path.join(root, 'evidence', `${SHA}.txt`), TEXT);
  const db = ctx.db;
  const rec = (await db.query<{ id: string }>(`INSERT INTO intel_records (kind, subtype, country, title, state, verification, verified_by) VALUES ('legal','law','NL','Sample Register Act','published','human','Snapshot 2026-11 publication') RETURNING id::text AS id`)).rows[0]!.id;
  const prop = (await db.query<{ id: string }>(`INSERT INTO intel_proposals (target_type, action, fields) VALUES ('record','create','{}'::jsonb) RETURNING id::text AS id`)).rows[0]!.id;
  // Two snapshot evidence rows (no quote; bulk publication marked human_verified) and one entered by a person with a quote.
  await db.query(`INSERT INTO intel_evidence (record_id, proposal_id, field, url, source_title, publisher, grade, human_verified, verified_by) VALUES
    ($1,$2,'record','https://gov.example.org/act#section-2','Sample Register Act','Sample ministry','A',true,'Snapshot 2026-11 publication'),
    ($1,$2,'record','https://news.example.org/story/','Sample story','Sample newspaper',NULL,true,'Snapshot 2026-11 publication')`, [rec, prop]);
  await db.query(`INSERT INTO intel_evidence (record_id, field, quote, url, grade, human_verified, verified_by) VALUES ($1,'status','   ','https://gov.example.org/act',  'A', false, NULL)`, [rec]);
  const run = (await db.query<{ id: string }>(`INSERT INTO intel_verification_runs (requested_by, label, kind) VALUES ('test','Sample run','manual') RETURNING id::text AS id`)).rows[0]!.id;
  await db.query(`INSERT INTO intel_source_checks (run_id, url, final_url, source_role, source_tier, proposal_id, record_id, method, checked_at, http_status, access, content_retrieved, mime, bytes, sha256, evidence_path, text_chars, claims, outcome, process, ai_model) VALUES
    ($1,'https://gov.example.org/act','https://gov.example.org/act','official',1,$2,$3,'http','2026-11-17T10:00:00Z',200,'ok',true,'text/html',1234,$4,$5,$6,$7::jsonb,'supports','verify-engine 1.1','sample-model-1'),
    ($1,'https://blocked.example.org/page','https://blocked.example.org/page','secondary',3,$2,$3,'http','2026-11-17T10:01:00Z',NULL,'blocked_robots',false,NULL,NULL,NULL,NULL,NULL,'[]'::jsonb,'access_blocked','verify-engine 1.0',NULL)`,
    [run, prop, rec, SHA, `evidence/${SHA}.txt`, TEXT.length, JSON.stringify([
      { field: 'title', quote: 'The Authority shall publish a register of algorithmic systems', claimed: 'Sample Register Act', verdict: 'supported', text_match: true, found: null },
      { field: 'status', quote: null, claimed: 'In force', verdict: 'not_stated', text_match: null, found: null },
      { field: 'adopted_on', quote: 'not in the text at all', claimed: '2026-01', verdict: 'contradicted', text_match: false, found: '2025-12' },
      { field: 'issuing_body', quote: null, claimed: 'Sample ministry', verdict: 'not_stated', discarded: 'the quote is not in the retrieved text', text_match: null, found: null },
    ])]);
  // Incident Map: a case published by the preview import with two sources, one with a quotation; a case in review.
  await db.query(`INSERT INTO im_cases (id, key, title, country, state, published_by) VALUES ('IM-1','k1','Sample case','NL','published','import (preview)'), ('IM-2','k2','Sample case two','DE','in_review',NULL)`);
  await db.query(`INSERT INTO im_sources (case_id, position, url, title, type, retrieved_at, supports, quote, http_status) VALUES
    ('IM-1',1,'https://court.example.org/ruling','Sample ruling','court_ruling','2026-11-17T21:00:00Z','The ruling and the order.','The court ordered an impact assessment.',200),
    ('IM-1',2,'https://news.example.org/story','Sample story','press','2026-11-17T21:00:00Z','Reported amounts.',NULL,200),
    ('IM-2',1,'https://dpa.example.org/decision','Sample decision','regulator_decision',NULL,'Decision.',NULL,NULL)`);
  // Register: two entries from one dataset file, one in a PDF compendium with a page.
  await db.query(`INSERT INTO algo_snapshots (id, kind, data_as_of) VALUES ('s1','baseline', now())`);
  await db.query(`INSERT INTO algo_sources (id, name, owner, kind, url, data_url, licence, sha256, ingested, refresh_mode) VALUES
    ('nl-reg','Sample register','Sample government','official_register','https://register.example.org','https://register.example.org/export.csv','CC0','abc123',true,'automatic'),
    ('au-comp','Sample compendium','Sample ombudsman','oversight_compendium','https://ombudsman.example.org',NULL,NULL,NULL,true,'manual')`);
  const sys = (id: string, src: string, url: string, pa: string | null, pab: string, tech: string | null, techb: string) =>
    db.query(`INSERT INTO algo_systems (id, kind, source_id, source_record_id, entry_url, retrieved_at, source_updated, jurisdiction, level, public_body, name_original, language, policy_area, policy_area_basis, technology, technology_basis, function_basis, automation_basis, first_seen, last_seen)
      VALUES ($1,'system',$2,$1,$3,'2026-11-17T19:00:00Z','2026-05-14','NL','national','Sample body','Sample system ' || $1,'nl',$4,$5,$6,$7,'not_coded','not_coded','s1','s1')`, [id, src, url, pa ?? 'not_coded', pab, tech ?? 'not_stated', techb]);
  await sys('AR-1', 'nl-reg', 'https://register.example.org/export.csv#record=AR-1', 'health', 'source_field', 'machine_learning', 'rule');
  await sys('AR-2', 'nl-reg', 'https://register.example.org/export.csv#record=AR-2', null, 'not_coded', 'rules_based', 'rule');
  await sys('AR-3', 'au-comp', 'https://ombudsman.example.org/compendium.pdf#page=29', 'welfare', 'rule', null, 'not_coded');
  await syncRegistry(db);
  return { root, rec, run };
}

const legacyHash = async (ctx: Ctx) => {
  const parts: string[] = [];
  for (const t of ['intel_evidence', 'intel_source_checks', 'im_sources', 'im_cases', 'algo_systems', 'algo_sources', 'intel_records']) {
    parts.push(JSON.stringify((await ctx.db.query(`SELECT * FROM ${t} ORDER BY 1`)).rows));
  }
  return crypto.createHash('sha256').update(parts.join('|')).digest('hex');
};

describe('evidence: documents, passages and claims', () => {
  it('copies the existing evidence with its verification facts as recorded, and changes nothing in the existing tables', async () => {
    const ctx = await setup();
    const { root, rec } = await seed(ctx);
    const before = await legacyHash(ctx);
    const r = await syncEvidence(ctx.db, 'test', { storageRoot: root });
    expect(r.reconciliation.filter((x) => !x.ok)).toEqual([]);
    expect(await legacyHash(ctx)).toBe(before);
    expect(r.stats.claims_created).toEqual({ intel_evidence: 3, im_sources: 3, 'intel_source_checks:record': 2, 'intel_source_checks:field': 4, 'algo_systems:record': 3, 'algo_systems:coded': 4 });

    // Law & Standards evidence: the snapshot's "human_verified" is a bulk publication, not a review; no quote, nothing checked.
    const ev = (await ctx.db.query<any>(`SELECT * FROM ev_claims WHERE origin_table = 'intel_evidence' ORDER BY origin_id::int`)).rows;
    expect(ev[0]).toMatchObject({ subject_type: 'intel_records', subject_id: rec, method: 'imported_snapshot', human_review: 'bulk_published_no_individual_review', quote: null, quote_found: null,
      claim_support: 'not_assessed', source_authority: 'tier1_official_primary', source_accessibility: null, retrieval: null });
    expect(ev[0].native).toMatchObject({ human_verified: true, verified_by: 'Snapshot 2026-11 publication', grade: 'A' });
    expect(ev[1].source_authority).toBeNull();                 // no grade recorded: not assessed, not guessed
    expect(ev[2]).toMatchObject({ quote: null, human_review: 'not_reviewed' });   // a blank quote stays empty
    // The cited URL with a #fragment and the same URL without one are one document; a trailing slash does not matter.
    const docs = (await ctx.db.query<any>(`SELECT url_key, collection_method, retrieval_state FROM doc_documents ORDER BY url_key`)).rows;
    expect(docs.filter((d) => d.url_key.startsWith('https://gov.example.org'))).toEqual([{ url_key: 'https://gov.example.org/act', collection_method: 'verification_check', retrieval_state: 'retrieved' }]);
    expect(docs.filter((d) => d.url_key.startsWith('https://news.example.org'))).toHaveLength(1);
    expect(ev[0].document_id).toBe(ev[2].document_id);

    // Verification engine: one claim per check and per checked field; AI-assisted verdicts are marked as such.
    const checks = (await ctx.db.query<any>(`SELECT origin_part, field, method, claim_support, claim_support_method, quote, quote_found, quote_found_basis, value_in_text, source_accessibility, source_authority, retrieval, human_review, passage_id
      FROM ev_claims WHERE origin_table = 'intel_source_checks' ORDER BY origin_id::int, origin_part`)).rows;
    const byPart = Object.fromEntries(checks.slice(0, 5).map((c) => [c.origin_part, c]));
    expect(byPart.outcome).toMatchObject({ field: 'record', method: 'ai', claim_support: 'supported', claim_support_method: 'ai_assisted', source_accessibility: 'retrieved', source_authority: 'tier1_official_primary', retrieval: 'retrieved_and_read', human_review: 'not_reviewed' });
    // text_match is the engine's deterministic check of the claimed value, not of the quotation: it goes to value_in_text.
    // The quotation itself is checked here against the stored text (program) because the row records no quotation check.
    expect(byPart['1']).toMatchObject({ field: 'title', claim_support: 'supported', value_in_text: true, quote_found: true, quote_found_basis: 'program:evidence_text (case and whitespace normalised)' });
    expect(byPart['1'].passage_id).not.toBeNull();
    expect(byPart['2']).toMatchObject({ field: 'status', claim_support: 'not_stated', quote: null, quote_found: null, value_in_text: null });
    expect(byPart['3']).toMatchObject({ claim_support: 'contradicted', value_in_text: false, quote_found: false });
    expect(byPart['4']).toMatchObject({ quote: null, quote_found: null, passage_id: null });   // a discarded quote is not kept as a quotation
    const blocked = checks.find((c) => c.source_accessibility === 'blocked');
    expect(blocked).toMatchObject({ method: 'keyword_rule', claim_support: 'not_assessed', retrieval: 'not_retrieved', source_authority: 'tier3_reputable_secondary' });
    // The passage is located in the stored text (whitespace differs in the source text).
    const p = (await ctx.db.query<any>(`SELECT char_start, char_end, located_by, text FROM doc_passages WHERE origin_table = 'intel_source_checks' AND origin_part = '1'`)).rows[0];
    expect(p.located_by).toBe('program:whitespace');
    expect(TEXT.slice(p.char_start, p.char_end).replace(/\s+/g, ' ')).toBe('The Authority shall publish a register of algorithmic systems');
    const v = (await ctx.db.query<any>(`SELECT checksum_sha256, text_path, http_status, retrieved_by FROM doc_versions WHERE origin_table = 'intel_source_checks' AND http_status = 200`)).rows[0];
    expect(v).toEqual({ checksum_sha256: SHA, text_path: `evidence/${SHA}.txt`, http_status: 200, retrieved_by: 'verify-engine 1.1 with sample-model-1 (http)' });

    // Incident Map sources: the platform's own link check has not run (not attempted); the import is not an individual review.
    const im = (await ctx.db.query<any>(`SELECT subject_id, quote, passage_id, source_accessibility, retrieval, human_review, claim_text FROM ev_claims WHERE origin_table = 'im_sources' ORDER BY origin_id::int`)).rows;
    expect(im[0]).toMatchObject({ subject_id: 'IM-1', quote: 'The court ordered an impact assessment.', source_accessibility: 'not_attempted', retrieval: 'retrieved_not_assessed', human_review: 'bulk_published_no_individual_review', claim_text: 'The ruling and the order.' });
    expect(im[0].passage_id).not.toBeNull();
    expect(im[2]).toMatchObject({ subject_id: 'IM-2', human_review: 'not_reviewed', retrieval: 'not_retrieved' });

    // Register: the dataset file is one document (licence and registry source carried); the entry location is kept; page from #page=.
    const reg = (await ctx.db.query<any>(`SELECT d.url_key, d.licence, d.source_id, d.collection_method FROM doc_documents d WHERE d.url_key LIKE 'https://register.example.org%'`)).rows;
    expect(reg).toEqual([{ url_key: 'https://register.example.org/export.csv', licence: 'CC0', source_id: 'nl-reg', collection_method: 'register_dataset' }]);
    const ar = (await ctx.db.query<any>(`SELECT subject_id, field, method, classification_confidence, location, page, human_review FROM ev_claims WHERE origin_table = 'algo_systems' ORDER BY subject_id, field`)).rows;
    expect(ar).toEqual([
      { subject_id: 'AR-1', field: 'policy_area', method: 'source_field', classification_confidence: 'stated_by_source', location: 'record=AR-1', page: null, human_review: 'not_reviewed' },
      { subject_id: 'AR-1', field: 'record', method: 'source_field', classification_confidence: 'stated_by_source', location: 'record=AR-1', page: null, human_review: 'not_reviewed' },
      { subject_id: 'AR-1', field: 'technology', method: 'keyword_rule', classification_confidence: 'keyword_rule', location: 'record=AR-1', page: null, human_review: 'not_reviewed' },
      { subject_id: 'AR-2', field: 'record', method: 'source_field', classification_confidence: 'stated_by_source', location: 'record=AR-2', page: null, human_review: 'not_reviewed' },
      { subject_id: 'AR-2', field: 'technology', method: 'keyword_rule', classification_confidence: 'keyword_rule', location: 'record=AR-2', page: null, human_review: 'not_reviewed' },
      { subject_id: 'AR-3', field: 'policy_area', method: 'keyword_rule', classification_confidence: 'keyword_rule', location: 'page=29', page: null, human_review: 'not_reviewed' },
      { subject_id: 'AR-3', field: 'record', method: 'source_field', classification_confidence: 'stated_by_source', location: 'page=29', page: 29, human_review: 'not_reviewed' },
    ]);
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n, max(checksum_sha256) AS sha FROM doc_versions WHERE origin_table = 'algo_systems' AND origin_id LIKE 'nl-reg|%'`)).rows[0]).toEqual({ n: 1, sha: 'abc123' });
    // Nothing anywhere claims more than the rows record.
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM ev_claims WHERE human_review = 'individually_reviewed'`)).rows[0]).toEqual({ n: 0 });
  });

  it('is idempotent, supersedes a claim whose source row changed, and keeps a claim whose source row disappeared', async () => {
    const ctx = await setup();
    const { root } = await seed(ctx);
    await syncEvidence(ctx.db, 'test', { storageRoot: root });
    const again = await syncEvidence(ctx.db, 'test', { storageRoot: root });
    expect(again.stats).toEqual({ documents_created: 0, versions_created: 0, passages_created: 0, passages_located: 0,
      claims_created: { intel_evidence: 0, im_sources: 0, 'intel_source_checks:record': 0, 'intel_source_checks:field': 0, 'algo_systems:record': 0, 'algo_systems:coded': 0 },
      claims_superseded: 0, claims_missing: 0, claims_back: 0, quote_checks_computed: 0 });
    await ctx.db.query(`UPDATE im_sources SET supports = 'The ruling, the order and the costs.' WHERE case_id = 'IM-1' AND position = 1`);
    await ctx.db.query(`DELETE FROM im_sources WHERE case_id = 'IM-1' AND position = 2`);
    const third = await syncEvidence(ctx.db, 'test', { storageRoot: root });
    expect(third.stats).toMatchObject({ claims_superseded: 1, claims_missing: 1, claims_created: expect.objectContaining({ im_sources: 1 }) });
    expect(third.reconciliation.every((x) => x.ok)).toBe(true);
    const rows = (await ctx.db.query<any>(`SELECT claim_text, superseded_at IS NOT NULL AS old, superseded_by IS NOT NULL AS linked, legacy_missing_at IS NOT NULL AS missing FROM ev_claims WHERE origin_table = 'im_sources' ORDER BY claim_text`)).rows;
    expect(rows).toEqual([
      { claim_text: 'Decision.', old: false, linked: false, missing: false },
      { claim_text: 'Reported amounts.', old: false, linked: false, missing: true },
      { claim_text: 'The ruling and the order.', old: true, linked: true, missing: false },
      { claim_text: 'The ruling, the order and the costs.', old: false, linked: false, missing: false },
    ]);
  });

  it('serves the admin read views to evidence staff only', async () => {
    const ctx = await setup();
    const { root } = await seed(ctx);
    await syncEvidence(ctx.db, 'test', { storageRoot: root });
    const editor = await staffCaller(ctx, 'editor');
    const sum = await (await editor('GET', '/evidence')).json() as any;
    expect(sum).toMatchObject({ claims: 19, passages: 3 });   // the court quotation, the check's title quotation and its unfound quotation
    const docs = await (await editor('GET', '/evidence/documents?q=gov.example')).json() as any;
    expect(docs.total).toBe(1);
    const doc = await (await editor('GET', `/evidence/documents/${docs.items[0].id}`)).json() as any;
    expect(doc.versions).toHaveLength(1);
    expect(doc.claims.length).toBeGreaterThanOrEqual(6);
    const pid = doc.passages[0].id;
    const ctxText = await (await editor('GET', `/evidence/passages/${pid}`)).json() as any;
    expect(ctxText.before).toContain('Preamble.');
    const claims = await (await editor('GET', '/evidence/claims?subject_type=im_cases&subject_id=IM-1')).json() as any;
    expect(claims.total).toBe(2);
    expect((await (await staffCaller(ctx, 'advisor'))('GET', '/evidence/claims')).status).toBe(403);
  });
});

describe('evidence: mapping rules', () => {
  it('maps the existing labels by fixed tables and finds quotations', () => {
    expect(GRADE_TIER).toEqual({ A: 'tier1_official_primary', B: 'tier2_igo', C: 'tier3_reputable_secondary', D: 'tier3_reputable_secondary', E: 'tier4_other' });
    expect(CHECK_OUTCOME.access_blocked).toBe('not_assessed');
    expect(CHECK_OUTCOME.does_not_support).toBe('not_stated');
    expect(locateQuote('a  b\nc', 'a b c')).toEqual({ start: 0, end: 6, how: 'program:whitespace' });
    expect(locateQuote('xyz', 'abc')).toBeNull();
    expect(normaliseForQuote('“Quoted” — text')).toBe('"quoted" - text');
  });
});
