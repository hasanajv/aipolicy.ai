// M1.9 — record-level verification dimensions: the mapping of every native value (Law & Standards verification
// outcome, review provenance, Incident Map publication and status, Register provenance) onto the eight separate
// dimensions; bills never shown as supported; bulk publication never shown as a review; the derivation from the claims
// (M1.8); idempotence, supersede on change, rows dropped when a record is unpublished; reconciliation; the existing
// tables and labels unchanged; the admin panel and its roles; no public route exposes the dimensions.
import crypto from 'node:crypto';
import { setSetting } from '../src/modules/config/store.js';
import { describe, it, expect } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import { syncEvidence } from '../src/modules/evidence/sync.js';
import { syncRegistry } from '../src/modules/sources/sync.js';
import { syncVerification, deriveLaw, deriveIncident, deriveRegister, OUTCOME_SUPPORT, RECORD_DIMENSIONS, type DimValue } from '../src/modules/evidence/verification.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
const dim = (list: DimValue[], d: string) => list.find((x) => x.dimension === d)!.value;
const EMPTY = { n: 0, access: [], retrieval: [], tiers: [], support: [], types: [], evidence_tiers: [] };

describe('verification dimensions: the rules per native value', () => {
  it('maps every Law & Standards verification outcome without changing its meaning', () => {
    const base = { kind: 'legal', subtype: 'law', status: 'in_force', title: 'Sample Act', summary: 'A sample.', verification: 'human', verified_by: 'Snapshot 2026-11 publication', analysis_origin: 'ai', verification_at: '2026-11-17T10:00:00Z' };
    const expected: Record<string, { support: string; access?: string; current: string }> = {
      verified_primary: { support: 'supported', current: 'confirmed_current_at:2026-11-17' }, verified_multiple: { support: 'supported', current: 'confirmed_current_at:2026-11-17' },
      partially_verified: { support: 'partly_supported', current: 'not_confirmed' }, secondary_only: { support: 'supported', current: 'not_confirmed' },
      contradicted: { support: 'contradicted', current: 'not_confirmed' }, outdated: { support: 'partly_supported', current: 'possibly_outdated' },
      access_blocked: { support: 'not_assessed', access: 'blocked', current: 'not_confirmed' }, broken_link: { support: 'not_assessed', access: 'broken', current: 'not_confirmed' },
      unable_to_verify: { support: 'not_stated', current: 'not_confirmed' }, not_applicable: { support: 'not_assessed', current: 'not_confirmed' },
    };
    expect(Object.keys(OUTCOME_SUPPORT).sort()).toEqual(Object.keys(expected).sort());
    for (const [outcome, e] of Object.entries(expected)) {
      const d = deriveLaw({ ...base, verification_outcome: outcome });
      expect(d.map((x) => x.dimension).sort()).toEqual([...RECORD_DIMENSIONS].sort());   // eight separate dimensions, no score
      expect(dim(d, 'claim_support')).toBe(e.support);
      expect(dim(d, 'current_status')).toBe(e.current);
      if (e.access) expect(dim(d, 'source_accessibility')).toBe(e.access);
      // Snapshot-published: bulk, never an individual review; classification AI-assisted.
      expect(dim(d, 'human_review')).toBe('bulk_published_no_individual_review');
      expect(dim(d, 'classification_confidence')).toBe('ai_suggested');
    }
    const none = deriveLaw({ ...base, verification_outcome: null, verification_at: null });
    expect([dim(none, 'claim_support'), dim(none, 'current_status'), dim(none, 'source_accessibility'), dim(none, 'retrieval'), dim(none, 'source_authority')])
      .toEqual(['not_assessed', 'not_checked', 'not_attempted', 'not_retrieved', 'not_recorded']);
  });

  it('never shows a bill as more than partly supported, and separates the review provenance', () => {
    for (const o of ['verified_primary', 'verified_multiple', 'secondary_only']) {
      const d = deriveLaw({ kind: 'legal', subtype: 'bill', status: 'drafted', verification_outcome: o, verification_at: '2026-11-01' });
      expect(dim(d, 'claim_support')).toBe('partly_supported');
    }
    const review = (verification: string | null, verified_by: string | null) => dim(deriveLaw({ kind: 'legal', subtype: 'law', verification, verified_by, analysis_origin: 'ai' }), 'human_review');
    expect(review('human', 'Snapshot 2026-11 publication')).toBe('bulk_published_no_individual_review');
    expect(review('human', 'import (preview)')).toBe('bulk_published_no_individual_review');
    expect(review('human', 'A. Editor')).toBe('individually_reviewed');
    expect(review('automatic', 'automatic rule')).toBe('not_reviewed');
    expect(review(null, null)).toBe('not_reviewed');
    expect(dim(deriveLaw({ kind: 'legal', subtype: 'law', verification: 'human', verified_by: 'A. Editor', analysis_origin: 'ai' }), 'classification_confidence')).toBe('human_confirmed');
    // Authority: the retrieved checks decide; otherwise the evidence grade, said to be not retrieved.
    const a = deriveLaw({ kind: 'legal', subtype: 'law' }, { ...EMPTY, n: 2, access: ['retrieved', 'blocked'], retrieval: ['retrieved_and_read'], tiers: ['tier3_reputable_secondary', 'tier1_official_primary'], evidence_tiers: ['tier4_other'] });
    expect([dim(a, 'source_authority'), dim(a, 'source_accessibility'), dim(a, 'retrieval')]).toEqual(['tier1_official_primary', 'retrieved', 'retrieved_and_read']);
    const g = deriveLaw({ kind: 'legal', subtype: 'law' }, { ...EMPTY, evidence_tiers: ['tier2_igo'] });
    expect(dim(g, 'source_authority')).toBe('tier2_igo');
    expect(g.find((x) => x.dimension === 'source_authority')!.basis).toMatch(/not retrieved by the platform/);
    // Completeness: required fields listed.
    const c = deriveLaw({ kind: 'legal', subtype: 'law', title: 'x', status: null, summary: '' }).find((x) => x.dimension === 'completeness')!;
    expect(c.value).toBe('missing_required');
    expect(c.detail!.missing_required).toEqual(['status', 'summary']);
  });

  it('keeps the Incident Map procedural labels apart and maps publication and status', () => {
    const base = { title: 't', summary: 's', what_the_system_did: 'w', country: 'NL', date_start: '2020', date_key: '2021-03', status_as_of: '2025-06-01', sector: 'welfare', system_type: 'risk_scoring',
      ai_involved: 'confirmed', deployer: 'Sample body', deployer_type: 'public_body', legal_status: 'final_court_ruling', status_group: 'established', evidence_grade: 'A', harm_types: ['discrimination'] };
    const bulk = deriveIncident({ ...base, published_by: 'import (preview)' }, { ...EMPTY, n: 2, access: ['not_attempted'], retrieval: ['retrieved_not_assessed'], support: ['not_assessed'], types: ['press', 'court_ruling'] });
    expect(Object.fromEntries(bulk.map((x) => [x.dimension, x.value]))).toEqual({
      source_accessibility: 'not_attempted', source_authority: 'tier1_official_primary', retrieval: 'retrieved_not_assessed', claim_support: 'not_assessed', completeness: 'missing_optional',
      classification_confidence: 'not_recorded', human_review: 'bulk_published_no_individual_review', current_status: 'stated_as_of:2025-06-01',
    });
    // The evidence grade and legal status stay the case's own labels (native), never turned into a support value.
    expect(bulk.find((x) => x.dimension === 'claim_support')!.native).toEqual({ evidence_grade: 'A' });
    const person = deriveIncident({ ...base, published_by: 'A. Editor', status_review_due: true }, { ...EMPTY, types: ['operator_statement'] });
    expect([dim(person, 'human_review'), dim(person, 'classification_confidence'), dim(person, 'current_status'), dim(person, 'source_authority')])
      .toEqual(['individually_reviewed', 'human_confirmed', 'possibly_outdated', 'tier4_other']);
  });

  it('takes the Register classification confidence from the weakest coded field', () => {
    const r = (b: Record<string, string>) => dim(deriveRegister({ retrieved_at: '2026-11-17T19:00:00Z', policy_area_basis: 'not_coded', function_basis: 'not_coded', technology_basis: 'not_coded', automation_basis: 'not_coded', ...b }), 'classification_confidence');
    expect(r({})).toBe('not_coded');
    expect(r({ policy_area_basis: 'source_field' })).toBe('stated_by_source');
    expect(r({ policy_area_basis: 'source_field', technology_basis: 'rule' })).toBe('keyword_rule');
    expect(r({ automation_basis: 'human_confirmed' })).toBe('human_confirmed');
    const d = deriveRegister({ retrieved_at: '2026-11-17T19:00:00Z' });
    expect([dim(d, 'human_review'), dim(d, 'claim_support'), dim(d, 'current_status')]).toEqual(['not_reviewed', 'not_assessed', 'stated_as_of:2026-11-17']);
  });
});

async function seed(ctx: Ctx) {
  const db = ctx.db;
  const law = (await db.query<{ id: string }>(`INSERT INTO intel_records (kind, subtype, country, title, status, summary, state, verification, verified_by, analysis_origin, origin, verification_outcome, verification_at)
    VALUES ('legal','law','NL','Sample Register Act','in_force','A sample act.','published','human','Snapshot 2026-11 publication','ai','pipeline','verified_primary','2026-11-17T10:00:00Z') RETURNING id::text AS id`)).rows[0]!.id;
  const bill = (await db.query<{ id: string }>(`INSERT INTO intel_records (kind, subtype, country, title, status, summary, state, verification, verified_by, analysis_origin, origin, verification_outcome, verification_at)
    VALUES ('legal','bill','DE','Sample Bill','drafted','A sample bill.','published','human','Snapshot 2026-11 publication','ai','pipeline','secondary_only','2026-11-17T10:00:00Z') RETURNING id::text AS id`)).rows[0]!.id;
  const draft = (await db.query<{ id: string }>(`INSERT INTO intel_records (kind, subtype, country, title, state) VALUES ('legal','law','FR','Unpublished draft','awaiting_verification') RETURNING id::text AS id`)).rows[0]!.id;
  const inst = (await db.query<{ id: string }>(`INSERT INTO intel_institutions (country, name, type, state, verified_by, verification_outcome, verification_at) VALUES ('NL','Sample Authority','ai_regulator','published','Snapshot 2026-11 publication','unable_to_verify','2026-11-17') RETURNING id::text AS id`)).rows[0]!.id;
  const run = (await db.query<{ id: string }>(`INSERT INTO intel_verification_runs (requested_by, label, kind) VALUES ('test','Sample run','manual') RETURNING id::text AS id`)).rows[0]!.id;
  await db.query(`INSERT INTO intel_source_checks (run_id, url, source_role, source_tier, record_id, method, checked_at, http_status, access, content_retrieved, text_chars, claims, outcome, process)
    VALUES ($1,'https://gov.example.org/act','official',1,$2,'http','2026-11-17T10:00:00Z',200,'ok',true,500,'[]'::jsonb,'retrieved_not_assessed','verify-engine 1.1'),
           ($1,'https://blocked.example.org/x','secondary',3,$2,'http','2026-11-17T10:01:00Z',403,'blocked_access',false,NULL,'[]'::jsonb,'access_blocked','verify-engine 1.1')`, [run, law]);
  await db.query(`INSERT INTO intel_evidence (record_id, field, url, grade, human_verified, verified_by) VALUES ($1,'record','https://news.example.org/bill','C',true,'Snapshot 2026-11 publication')`, [bill]);
  await db.query(`INSERT INTO im_cases (id, key, title, summary, what_the_system_did, country, date_start, date_key, status_as_of, sector, system_type, ai_involved, deployer, deployer_type, legal_status, evidence_grade, harm_types, state, published_by)
    VALUES ('IM-AAAAAA','k1','Sample case','s','w','NL','2020','2021','2025-06-01','welfare','risk_scoring','confirmed','Sample body','public_body','final_court_ruling','A','{discrimination}','published','import (preview)'),
           ('IM-BBBBBB','k2','Case in review','s','w','DE','2020','2021','2025-06-01','welfare','risk_scoring','confirmed','Sample body','public_body','final_court_ruling','A','{discrimination}','in_review',NULL)`);
  await db.query(`INSERT INTO im_sources (case_id, position, url, type, retrieved_at, supports, http_status) VALUES ('IM-AAAAAA',1,'https://court.example.org/r','court_ruling','2026-11-17T21:00:00Z','Ruling.',200)`);
  await db.query(`INSERT INTO algo_snapshots (id, kind, data_as_of) VALUES ('s1','baseline', now())`);
  await db.query(`INSERT INTO algo_sources (id, name, owner, kind, url, data_url, licence, ingested, refresh_mode) VALUES ('nl-reg','Sample register','Sample government','official_register','https://register.example.org','https://register.example.org/export.csv','CC0',true,'automatic')`);
  await db.query(`INSERT INTO algo_systems (id, kind, source_id, source_record_id, entry_url, retrieved_at, jurisdiction, level, public_body, name_original, policy_area, policy_area_basis, technology, technology_basis, function_basis, automation_basis, first_seen, last_seen)
    VALUES ('AR-0000000001','system','nl-reg','1','https://register.example.org/export.csv#record=1','2026-11-17T19:00:00Z','NL','national','Sample body','Sample system','health','source_field','machine_learning','rule','not_coded','not_coded','s1','s1')`);
  await syncRegistry(db);
  await syncEvidence(db, 'test');
  return { law, bill, draft, inst };
}

const tableHash = async (ctx: Ctx) => {
  const parts: string[] = [];
  for (const t of ['intel_records', 'intel_institutions', 'im_cases', 'algo_systems', 'ev_claims']) parts.push(JSON.stringify((await ctx.db.query(`SELECT * FROM ${t} ORDER BY 1`)).rows));
  return crypto.createHash('sha256').update(parts.join('|')).digest('hex');
};

describe('verification dimensions: the derivation job', () => {
  it('derives eight separate dimensions for every published record, changes nothing else, and is idempotent', async () => {
    const ctx = await setup();
    const { law, bill, draft, inst } = await seed(ctx);
    const before = await tableHash(ctx);
    const r = await syncVerification(ctx.db, 'test');
    expect(r.reconciliation.filter((x) => !x.ok)).toEqual([]);
    expect(r.stats.records).toEqual({ intel_records: 2, intel_institutions: 1, im_cases: 1, algo_systems: 1 });
    expect(r.stats.rows_created).toBe(5 * 8);
    expect(await tableHash(ctx)).toBe(before);   // the datasets, their labels and the claims are untouched
    const of = async (t: string, id: string) => Object.fromEntries((await ctx.db.query<any>(`SELECT dimension, value FROM ev_verification WHERE current AND subject_type = $1 AND subject_id = $2`, [t, id])).rows.map((x) => [x.dimension, x.value]));
    expect(await of('intel_records', law)).toEqual({ source_accessibility: 'retrieved', source_authority: 'tier1_official_primary', retrieval: 'retrieved_and_read', claim_support: 'supported',
      completeness: 'missing_optional', classification_confidence: 'ai_suggested', human_review: 'bulk_published_no_individual_review', current_status: 'confirmed_current_at:2026-11-17' });
    expect(await of('intel_records', bill)).toMatchObject({ claim_support: 'partly_supported', source_authority: 'tier3_reputable_secondary', human_review: 'bulk_published_no_individual_review' });
    expect(await of('intel_records', draft)).toEqual({});   // not published: nothing derived
    expect(await of('intel_institutions', inst)).toMatchObject({ claim_support: 'not_stated', human_review: 'bulk_published_no_individual_review', current_status: 'not_confirmed' });
    expect(await of('im_cases', 'IM-AAAAAA')).toMatchObject({ source_accessibility: 'not_attempted', source_authority: 'tier1_official_primary', human_review: 'bulk_published_no_individual_review' });
    expect(await of('im_cases', 'IM-BBBBBB')).toEqual({});
    expect(await of('algo_systems', 'AR-0000000001')).toMatchObject({ classification_confidence: 'keyword_rule', source_authority: 'tier1_official_primary', current_status: 'stated_as_of:2026-11-17' });
    // The native label is kept verbatim with the value it gave.
    const n = (await ctx.db.query<any>(`SELECT native FROM ev_verification WHERE current AND subject_id = $1 AND dimension = 'claim_support'`, [law])).rows[0].native;
    expect(n).toMatchObject({ verification_outcome: 'verified_primary', subtype: 'law' });

    const again = await syncVerification(ctx.db, 'test');
    expect(again.stats).toMatchObject({ rows_created: 0, rows_superseded: 0, rows_unchanged: 40 });
  });

  it('supersedes a changed value (kept as history) and drops the rows of a record that is no longer published', async () => {
    const ctx = await setup();
    const { law } = await seed(ctx);
    await syncVerification(ctx.db, 'test');
    await ctx.db.query(`UPDATE intel_records SET verification_outcome = 'outdated' WHERE id = $1`, [law]);
    await ctx.db.query(`UPDATE im_cases SET state = 'unpublished' WHERE id = 'IM-AAAAAA'`);
    const r = await syncVerification(ctx.db, 'test');
    expect(r.reconciliation.filter((x) => !x.ok)).toEqual([]);
    // The law's claim support and current status changed, and so did the native label behind its accessibility.
    expect(r.stats.rows_created).toBe(3);
    expect(r.stats.rows_superseded).toBe(3 + 8);
    const hist = (await ctx.db.query<any>(`SELECT value, current FROM ev_verification WHERE subject_id = $1 AND dimension = 'current_status' ORDER BY id`, [law])).rows;
    expect(hist).toEqual([{ value: 'confirmed_current_at:2026-11-17', current: false }, { value: 'possibly_outdated', current: true }]);
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM ev_verification WHERE current AND subject_id = 'IM-AAAAAA'`)).rows[0].n).toBe(0);
  });

  it('shows the panel in the admin record views to the roles of the record, and no public route carries the dimensions', async () => {
    const ctx = await setup();
    const { law } = await seed(ctx);
    await syncVerification(ctx.db, 'test');
    const editor = await staffCaller(ctx, 'editor'), analyst = await staffCaller(ctx, 'analyst'), advisor = await staffCaller(ctx, 'advisor');
    const res = await editor('GET', `/intel/record-info/intel_records/${law}`);
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.verification.dimensions.map((d: any) => d.dimension)).toEqual([...RECORD_DIMENSIONS]);
    expect(body.verification.dimensions.find((d: any) => d.dimension === 'human_review')).toMatchObject({ value: 'bulk_published_no_individual_review', value_label: 'Bulk-published, not individually reviewed' });
    expect((await analyst('GET', `/intel/record-info/intel_records/${law}`)).status).toBe(403);
    expect((await advisor('GET', `/incidents/record-info/im_cases/IM-AAAAAA`)).status).toBe(403);
    expect((await analyst('GET', `/incidents/record-info/im_cases/IM-AAAAAA`)).status).toBe(200);
    expect((await editor('GET', `/intel/record-info/im_cases/IM-AAAAAA`)).status).toBe(404);   // a type outside the hub area is not served there
    // The public record: since the owner's approval of 24 Nov 2026 (A5.1, switch on by migration 200) the dimensions are
    // public as codes only — never the internal basis; with the switch off, none at all.
    const pub = await (await ctx.app.request(`/v1/intel/records/${law}`)).text();
    expect(pub).not.toMatch(/ev_verification|"basis"\s*:\s*\{/);
    expect(JSON.parse(pub).verification_dimensions.every((d: any) => Object.keys(d).sort().join() === 'dimension,value')).toBe(true);
    expect(JSON.parse(pub).record.published_from_snapshot).toBe(true);
    await setSetting(ctx.db, 'publication.public_verification_dimensions', false, { id: null, name: 'test' }, 'test');
    const off = await (await ctx.app.request(`/v1/intel/records/${law}`)).text();
    expect(off).not.toMatch(/source_accessibility|claim_support|bulk_published_no_individual_review|ev_verification/);
  });
});
