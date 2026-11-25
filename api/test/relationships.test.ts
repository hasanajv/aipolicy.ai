// M5.1 — one typed relationship layer across every dataset (migration 175; docs/INTELLIGENCE.md §9) and M2.8 — canonical
// Register system records (migration 176; docs/DEDUPLICATION.md §8).
//
// The unified view brings in every existing link table without losing a row or a value; the database refuses a decision
// without a person and keeps the decisions append-only; the proposal rules (no AI) propose with evidence, run twice
// without change and mark a proposal gone when its source no longer states it; the review list shows both records side
// by side with their evidence, limited to the person's areas; decisions are carried out on the origin's own table (trail
// and version of an observatory record), need a reason, and appear in the public related records only once confirmed;
// batches only for low-risk rule-based proposals, capped by the configuration centre, all or nothing; links decided in
// their own screen are listed, not decided here. Canonical systems form from confirmed SAME_SYSTEM links only, keep a
// stable id through growth, merges and splits, never edit an entry, and are admin-only.
import { describe, it, expect } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import { runRelationshipRules } from '../src/modules/relationships/rules.js';
import { groupsOf, runCanonicalSync } from '../src/modules/relationships/canonical.js';
import { runRelationshipsJob } from '../src/jobs/relationships.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
const j = async (r: Response) => ({ status: r.status, body: await r.json() as any });

async function seed(ctx: Ctx) {
  const db = ctx.db;
  // Law & Standards: two published records and an institution that issued one of them.
  const [law, law2] = (await db.query<{ id: string }>(`INSERT INTO intel_records (kind, subtype, country, title, state, published_at, adopted_on) VALUES
    ('legal','law','NL','Sample act (NL)','published', now(), '2024-01-01'), ('legal','law','NL','Sample amending act (NL)','published', now(), '2025-01-01') RETURNING id::text AS id`)).rows.map((r) => r.id);
  const inst = (await db.query<{ id: string }>(`INSERT INTO intel_institutions (country, name, type, state) VALUES ('NL','Sample Authority','ai_regulator','published') RETURNING id::text AS id`)).rows[0]!.id;
  await db.query(`INSERT INTO intel_record_institutions (record_id, institution_id, role) VALUES ($1,$2,'issuer')`, [law, inst]);
  await db.query(`INSERT INTO intel_relationships (from_id, to_id, type, state, created_by) VALUES ($1,$2,'amends','awaiting_verification','pipeline')`, [law2, law]);
  // Incident Map: one published case.
  await db.query(`INSERT INTO im_cases (id, key, title, country, state) VALUES ('IM-AAAAAA','k1','Sample published case (NL)','NL','in_review')`);
  await db.query(`UPDATE im_cases SET state = 'published', published_at = now(), first_published_at = now(), published_by = 'Test' WHERE id = 'IM-AAAAAA'`);
  // Register: four entries in two sources.
  await db.query(`INSERT INTO algo_snapshots (id, kind, data_as_of) VALUES ('s1','baseline', now())`);
  await db.query(`INSERT INTO algo_sources (id, name, kind, url, ingested, refresh_mode) VALUES ('nl-a','Sample register A','official_register','https://a.example.org',true,'automatic'), ('nl-b','Sample register B','official_register','https://b.example.org',true,'automatic')`);
  for (const [id, src, name] of [['AR-1', 'nl-a', 'Parking permit check'], ['AR-2', 'nl-b', 'Parking Permit Check'], ['AR-3', 'nl-a', 'Parking permits (old entry)'], ['AR-4', 'nl-b', 'Library chatbot']] as const)
    await db.query(`INSERT INTO algo_systems (id, kind, source_id, source_record_id, entry_url, retrieved_at, jurisdiction, level, public_body, developer, name_original, first_seen, last_seen)
      VALUES ($1,'system',$2,$1,$3, now(),'NL','local','Gemeente Voorbeeld','Sample Vendor BV',$4,'s1','s1')`, [id, src, `https://${src}.example.org/e#record=${id}`, name]);
  // Entities named by the Register entries (M1.7 mentions).
  await db.query(`INSERT INTO ent_entities (id, type, name, country, status, origin, created_by) VALUES ('E-AUTH-000000000A','AUTH','Gemeente Voorbeeld','NL','candidate','algo_systems','test'),
    ('E-ORG-000000000B','ORG','Sample Vendor BV',NULL,'candidate','algo_systems','test')`);
  for (const id of ['AR-1', 'AR-2']) {
    await db.query(`INSERT INTO ent_mentions (entity_id, subject_type, subject_id, field, raw_value, name, role, match, confidence) VALUES ('E-AUTH-000000000A','algo_systems',$1,'public_body','Gemeente Voorbeeld','Gemeente Voorbeeld','public_body','same_name','medium')`, [id]);
    await db.query(`INSERT INTO ent_mentions (entity_id, subject_type, subject_id, field, raw_value, name, role, match, confidence) VALUES ('E-ORG-000000000B','algo_systems',$1,'developer','Sample Vendor BV','Sample Vendor BV','developer','same_name','medium')`, [id]);
  }
  // Observatories: a published enforcement record and an evaluation candidate; a research output.
  const admin = (await db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ('seed@staff.test','Seed Person','admin','x',false) RETURNING id`)).rows[0]!.id;
  await db.query(`INSERT INTO obs_records (id, dataset, record_type, key, title, country, year, state, origin, created_by, created_by_kind, approved_by_staff, published_by_staff, approved_at, published_at, first_published_at)
    VALUES ('EN-0000000A','enforcement','enf_actions','EN-0000000A','Sample enforcement action','NL',2025,'published','manual','Test','person',$1,$1,now(),now(),now())`, [admin]);
  await db.query(`INSERT INTO enf_actions (id) VALUES ('EN-0000000A')`);
  const doc = (await db.query<{ id: string }>(`INSERT INTO doc_documents (url, url_key, title, collection_method) VALUES ('https://dpa.example.org/decision-1', aip_url_key('https://dpa.example.org/decision-1'), 'Decision 1', 'manual') RETURNING id::text AS id`)).rows[0]!.id;
  await db.query(`INSERT INTO obs_sources (record_id, position, url, document_id, quote, supports, added_by) VALUES ('EN-0000000A',0,'https://dpa.example.org/decision-1',$1,'The authority fined the municipality.','The decision',' Test')`, [doc]);
  await db.query(`INSERT INTO im_sources (case_id, position, url, title, quote) VALUES ('IM-AAAAAA',0,'https://dpa.example.org/decision-1','Decision 1','A fine for the parking scanner.')`);
  await db.query(`INSERT INTO obs_links (record_id, target_type, target_id, relation, basis, document_id, state, created_by) VALUES
    ('EN-0000000A','im_cases','IM-AAAAAA','RELATES_TO','shared_source_document',$1,'proposed','rule'),
    ('EN-0000000A','algo_systems','AR-1','RELATES_TO','seed_origin',NULL,'proposed','rule'),
    ('EN-0000000A','intel_records',$2,'APPLIES','person',NULL,'proposed','Test analyst')`, [doc, law]);
  return { law, law2, inst, doc };
}

describe('typed relationship layer (M5.1)', () => {
  it('the unified view brings in every existing link table without losing a row or a value; decisions need a person and are append-only', async () => {
    const ctx = await setup();
    const { law, inst } = await seed(ctx);
    const db = ctx.db;
    await db.query(`INSERT INTO dd_links (subject_type, left_id, right_id, relation, note, created_by) VALUES ('im_cases','IM-AAAAAA','IM-ZZZZZZ','related','Same story','Test analyst')`);
    const rows = (await db.query<any>(`SELECT * FROM rel_all ORDER BY key`)).rows;
    const by = (o: string) => rows.filter((r) => r.origin === o);
    for (const [origin, table] of [['obs_links', 'obs_links'], ['dd_links', 'dd_links'], ['intel_relationships', 'intel_relationships'], ['intel_record_institutions', 'intel_record_institutions'], ['research_output_links', 'research_output_links']] as const)
      expect(by(origin).length, origin).toBe((await db.query<any>(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n);
    // native values kept, mapped to the vocabulary
    expect(by('obs_links').map((r) => [r.native_relation, r.relation, r.basis, r.basis_detail, r.risk, r.status]).sort()).toEqual([
      ['APPLIES', 'APPLIES', 'person', 'person', 'standard', 'proposed'], ['RELATES_TO', 'RELATES_TO', 'rule', 'seed_origin', 'low', 'proposed'], ['RELATES_TO', 'RELATES_TO', 'rule', 'shared_source_document', 'standard', 'proposed']]);
    expect(by('dd_links')[0]).toMatchObject({ relation: 'RELATES_TO', native_relation: 'related', status: 'confirmed', decided_by: 'Test analyst', decidable_here: false, directed: false });
    // a pipeline relationship is never upgraded; an institution of a record no person reviewed stays proposed
    expect(by('intel_relationships')[0]).toMatchObject({ relation: 'AMENDS', native_relation: 'amends', status: 'proposed', basis: 'rule', decidable_here: false });
    expect(by('intel_record_institutions')[0]).toMatchObject({ relation: 'ISSUED', from_type: 'intel_institutions', from_id: inst, to_type: 'intel_records', to_id: law, status: 'proposed' });
    // every relation is in the vocabulary, and the brief's thirteen types are there
    const types = (await db.query<any>(`SELECT code, in_brief FROM rel_types`)).rows;
    expect(types.filter((t) => t.in_brief).map((t) => t.code).sort()).toEqual(['ADDRESSED_BY', 'APPLIES_IN', 'APPLIES_TO', 'ASSOCIATED_WITH', 'AWARDED', 'HAS_ASSESSMENT', 'HAS_EVALUATION', 'INVESTIGATES', 'PROVIDES', 'PUBLISHED', 'REGULATES', 'RELATES_TO', 'USES']);
    expect(rows.every((r) => types.some((t) => t.code === r.relation))).toBe(true);
    // the database refuses a decided relationship without a person, and a change to the decisions record
    await expect(db.query(`INSERT INTO rel_relationships (relation, from_type, from_id, to_type, to_id, basis, rule, risk, status, proposed_by, decided_by, decided_at, decision_reason)
      VALUES ('USES','ent_entities','E-AUTH-000000000A','algo_systems','AR-4','rule','x','low','confirmed','rule: x','rule', now(), 'auto')`)).rejects.toThrow(/rel_decided_by_a_person/);
    const sid = (await db.query<any>(`SELECT id FROM staff_users LIMIT 1`)).rows[0].id;
    await db.query(`INSERT INTO rel_decisions (rel_key, origin, decision, reason, decided_by, decided_by_staff) VALUES ('rel:0','rel_relationships','rejected','test','Seed Person',$1)`, [sid]);
    await expect(db.query(`UPDATE rel_decisions SET reason = 'changed'`)).rejects.toThrow(/append-only/);
    await expect(db.query(`DELETE FROM rel_decisions`)).rejects.toThrow(/append-only/);
  });

  it('rules propose with evidence (no AI), a second run changes nothing, a proposal whose source changed is marked gone, a decision is never touched', async () => {
    const ctx = await setup();
    await seed(ctx);
    const db = ctx.db;
    await db.query(`INSERT INTO ev_claims (subject_type, subject_id, field, claim_text, url, method, origin_table, origin_id, origin_part, origin_hash, created_by) VALUES
      ('algo_systems','AR-1','record','Entry of the register','https://nl-a.example.org/e#record=AR-1','imported_snapshot','algo_systems','AR-1','record','h1','test')`).catch(() => undefined);
    const r1 = await runRelationshipRules(db);
    expect(r1).toEqual({ register_public_body: { stated: 2, created: 2, gone: 0, back: 0 }, register_developer: { stated: 2, created: 2, gone: 0, back: 0 } });
    const rels = (await db.query<any>(`SELECT r.*, (SELECT count(*)::int FROM rel_evidence e WHERE e.relationship_id = r.id) AS ev FROM rel_relationships r ORDER BY relation, to_id`)).rows;
    expect(rels.map((r) => [r.relation, r.from_id, r.to_id, r.basis, r.rule, r.risk, r.status, r.ev])).toEqual([
      ['PROVIDES', 'E-ORG-000000000B', 'AR-1', 'rule', 'register_developer', 'low', 'proposed', 1], ['PROVIDES', 'E-ORG-000000000B', 'AR-2', 'rule', 'register_developer', 'low', 'proposed', 1],
      ['USES', 'E-AUTH-000000000A', 'AR-1', 'rule', 'register_public_body', 'low', 'proposed', 1], ['USES', 'E-AUTH-000000000A', 'AR-2', 'rule', 'register_public_body', 'low', 'proposed', 1]]);
    const ev = (await db.query<any>(`SELECT e.* FROM rel_evidence e JOIN rel_relationships r ON r.id = e.relationship_id WHERE r.relation = 'USES' AND r.to_id = 'AR-2'`)).rows[0];
    expect(ev).toMatchObject({ url: 'https://nl-b.example.org/e#record=AR-2', quotation: 'Gemeente Voorbeeld', location: 'register field public_body' });
    expect(await runRelationshipRules(db)).toEqual({ register_public_body: { stated: 2, created: 0, gone: 0, back: 0 }, register_developer: { stated: 2, created: 0, gone: 0, back: 0 } });
    // a person rejects one; then both mentions of AR-2 disappear: the open proposal is gone, the decided one untouched
    const admin = await staffCaller(ctx, 'admin');
    const usesAr2 = rels.find((r) => r.relation === 'USES' && r.to_id === 'AR-2').id;
    expect((await admin('POST', `/relationships/rel:${usesAr2}/decide`, { decision: 'reject', reason: 'Not the body that runs it' })).status).toBe(200);
    await db.query(`UPDATE ent_mentions SET gone_at = now() WHERE subject_id = 'AR-2'`);
    expect(await runRelationshipRules(db)).toEqual({ register_public_body: { stated: 1, created: 0, gone: 0, back: 0 }, register_developer: { stated: 1, created: 0, gone: 1, back: 0 } });
    expect((await db.query<any>(`SELECT relation, status, gone_at IS NOT NULL AS gone FROM rel_relationships WHERE to_id = 'AR-2' ORDER BY relation`)).rows).toEqual([
      { relation: 'PROVIDES', status: 'proposed', gone: true }, { relation: 'USES', status: 'rejected', gone: false }]);
    await db.query(`UPDATE ent_mentions SET gone_at = NULL WHERE subject_id = 'AR-2'`);
    expect((await runRelationshipRules(db)).register_developer).toEqual({ stated: 2, created: 0, gone: 0, back: 1 });
  });

  it('review list: both records and their evidence side by side, the person’s areas only; decisions on the origin’s table with a reason; public only once confirmed', async () => {
    const ctx = await setup();
    const { law, doc } = await seed(ctx);
    const admin = await staffCaller(ctx, 'admin'), analyst = await staffCaller(ctx, 'analyst'), editor = await staffCaller(ctx, 'editor'), advisor = await staffCaller(ctx, 'advisor');
    expect((await advisor('GET', '/relationships')).status).toBe(403);
    const list = await j(await admin('GET', '/relationships'));
    expect(list.status).toBe(200);
    expect(list.body.items.map((i: any) => i.origin).sort()).toEqual(['intel_record_institutions', 'intel_relationships', 'obs_links', 'obs_links', 'obs_links']);
    const caseLink = list.body.items.find((i: any) => i.to_type === 'im_cases');
    expect(caseLink).toMatchObject({ from: { title: 'Sample enforcement action', dataset: 'enforcement', public: true }, to: { title: 'Sample published case (NL)', dataset: 'incident-map' }, batchable: false });
    // an analyst has no Law & Standards / Register area; an editor has no Incident Map area: each sees only what is theirs
    const aKeys = (await j(await analyst('GET', '/relationships'))).body.items.map((i: any) => i.to_type);
    expect(aKeys).toEqual(['im_cases']);
    const eTypes = (await j(await editor('GET', '/relationships'))).body.items.map((i: any) => i.to_type).sort();
    expect(eTypes).not.toContain('im_cases');
    expect((await editor('GET', `/relationships/${encodeURIComponent(caseLink.key)}`)).status).toBe(404);
    // side by side: the shared document, each record's source quoting it
    const d = await j(await admin('GET', `/relationships/${encodeURIComponent(caseLink.key)}`));
    expect(d.body.evidence).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: 'shared_document', document_id: doc, url: 'https://dpa.example.org/decision-1' }),
      expect.objectContaining({ kind: 'source', side: 'from', quotation: 'The authority fined the municipality.' }),
      expect.objectContaining({ kind: 'source', side: 'to', quotation: 'A fine for the parking scanner.' })]));
    // not public while proposed
    expect((await j(await ctx.callAnon('GET', '/v1/intelligence/related/im_cases/IM-AAAAAA'))).body.links).toEqual([]);
    // a decision needs a reason; the analyst confirms on the observatory's own table, with trail and version
    expect((await analyst('POST', `/relationships/${encodeURIComponent(caseLink.key)}/decide`, { decision: 'confirm' })).status).toBe(400);
    const ok = await j(await analyst('POST', `/relationships/${encodeURIComponent(caseLink.key)}/decide`, { decision: 'confirm', reason: 'The decision names the case' }));
    expect(ok).toMatchObject({ status: 200, body: { from: 'proposed', to: 'confirmed' } });
    const link = (await ctx.db.query<any>(`SELECT state, confirmed_by FROM obs_links WHERE id = $1`, [Number(caseLink.origin_id)])).rows[0];
    expect(link).toEqual({ state: 'confirmed', confirmed_by: 'Test analyst' });
    expect((await ctx.db.query<any>(`SELECT action FROM obs_history WHERE record_id = 'EN-0000000A' AND action = 'link_confirmed'`)).rows.length).toBe(1);
    expect((await ctx.db.query<any>(`SELECT reason FROM rec_versions WHERE subject_id = 'EN-0000000A' AND reason = 'link confirmed'`)).rows.length).toBe(1);
    const after = await j(await admin('GET', `/relationships/${encodeURIComponent(caseLink.key)}`));
    expect(after.body.relationship).toMatchObject({ status: 'confirmed', decided_by: 'Test analyst', decision_reason: 'The decision names the case' });
    expect(after.body.decisions[0]).toMatchObject({ decision: 'confirmed', decided_by: 'Test analyst' });
    expect((await ctx.db.query<any>(`SELECT action FROM admin_audit WHERE action = 'decided a relationship: confirmed'`)).rows.length).toBe(1);
    // now public on both sides (the intelligence module reads the unified layer)
    expect((await j(await ctx.callAnon('GET', '/v1/intelligence/related/im_cases/IM-AAAAAA'))).body.links.map((l: any) => [l.direction, l.record.id])).toEqual([['incoming', 'EN-0000000A']]);
    // reject needs a reason too; a decided one cannot be decided again; reopen puts it back
    expect((await analyst('POST', `/relationships/${encodeURIComponent(caseLink.key)}/decide`, { decision: 'reject', reason: 'x' })).status).toBe(409);
    expect((await analyst('POST', `/relationships/${encodeURIComponent(caseLink.key)}/decide`, { decision: 'reopen', reason: 'Checking again' })).status).toBe(200);
    expect((await j(await ctx.callAnon('GET', '/v1/intelligence/related/im_cases/IM-AAAAAA'))).body.links).toEqual([]);
    // links decided in their own screen are listed, not decided here
    const lawRel = list.body.items.find((i: any) => i.origin === 'intel_relationships');
    expect(lawRel.decided_in).toMatch(/Law & Standards/);
    expect((await admin('POST', `/relationships/${encodeURIComponent(lawRel.key)}/decide`, { decision: 'confirm', reason: 'ok' })).status).toBe(409);
    // a person proposes a relationship: evidence is required; it waits for a confirmation like any other
    expect((await admin('POST', '/relationships', { relation: 'REGULATES', from_type: 'intel_records', from_id: law, to_type: 'algo_systems', to_id: 'AR-1', evidence: [] })).status).toBe(400);
    const p = await j(await admin('POST', '/relationships', { relation: 'APPLIES_TO', from_type: 'intel_records', from_id: law, to_type: 'algo_systems', to_id: 'AR-4',
      evidence: [{ what: 'The register entry cites the act as its legal basis', url: 'https://nl-b.example.org/e#record=AR-4', quotation: 'Legal basis: Sample act' }] }));
    expect(p.status).toBe(201);
    expect((await j(await admin('GET', `/relationships/${p.body.key}`))).body).toMatchObject({ relationship: { status: 'proposed', basis: 'person' }, evidence: expect.arrayContaining([expect.objectContaining({ kind: 'evidence', quotation: 'Legal basis: Sample act' })]) });
    expect((await admin('POST', '/relationships', { relation: 'APPLIES_TO', from_type: 'intel_records', from_id: law, to_type: 'algo_systems', to_id: 'AR-404', evidence: [{ what: 'x', url: 'https://x.example.org' }] })).status).toBe(400);
  });

  it('batches: low-risk rule-based proposals only, at most the configured limit, all or nothing', async () => {
    const ctx = await setup();
    await seed(ctx);
    await runRelationshipRules(ctx.db);
    const admin = await staffCaller(ctx, 'admin');
    await ctx.db.query(`INSERT INTO cfg_values (key, value, updated_by) VALUES ('publication.batch_max_low_risk', '2'::jsonb, 'test') ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`);
    const low = (await j(await admin('GET', '/relationships?risk=low&basis=rule'))).body.items;
    expect(low.length).toBe(5);   // four register proposals + the seed-origin observatory link
    expect(low.every((i: any) => i.batchable)).toBe(true);
    const limit = (await j(await admin('GET', '/relationships/summary'))).body.batch_limit;
    const over = await j(await admin('POST', '/relationships/batch', { keys: low.slice(0, limit + 1).map((i: any) => i.key), decision: 'confirm', reason: 'Register field' }));
    expect(over).toMatchObject({ status: 400, body: { error: 'batch_too_large', limit } });
    // a standard-risk proposal in the batch → nothing decided
    const all = (await j(await admin('GET', '/relationships'))).body.items;
    const std = all.find((i: any) => i.risk === 'standard' && i.decidable_here);
    const mixed = await j(await admin('POST', '/relationships/batch', { keys: [low[0].key, std.key], decision: 'confirm', reason: 'Register field' }));
    expect(mixed).toMatchObject({ status: 400, body: { error: 'batch_refused', refused: [{ key: std.key }] } });
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM rel_decisions`)).rows[0].n).toBe(0);
    const okKeys = low.filter((i: any) => i.origin === 'rel_relationships').slice(0, 2).map((i: any) => i.key);
    const ok = await j(await admin('POST', '/relationships/batch', { keys: okKeys, decision: 'confirm', reason: 'The official register states it' }));
    expect(ok).toMatchObject({ status: 200, body: { decided: 2 } });
    const dec = (await ctx.db.query<any>(`SELECT DISTINCT batch_id, decided_by FROM rel_decisions`)).rows;
    expect(dec.length).toBe(1);
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM rel_relationships WHERE status = 'confirmed' AND decided_by_staff IS NOT NULL AND decision_reason = 'The official register states it'`)).rows[0].n).toBe(2);
  });
});

describe('canonical Register systems (M2.8)', () => {
  it('groups (pure): connected sets of two or more, sorted', () => {
    expect(groupsOf([{ a: 'B', b: 'A' }, { a: 'C', b: 'B' }, { a: 'X', b: 'Y' }])).toEqual([['A', 'B', 'C'], ['X', 'Y']]);
    expect(groupsOf([])).toEqual([]);
  });

  it('formed from confirmed links only; stable id through growth, merge and split; entries never edited; admin only', async () => {
    const ctx = await setup();
    await seed(ctx);
    const db = ctx.db;
    const admin = await staffCaller(ctx, 'admin'), editor = await staffCaller(ctx, 'editor'), analyst = await staffCaller(ctx, 'analyst');
    const entries = async () => (await db.query<any>(`SELECT md5(string_agg(row_to_json(a)::text, '|' ORDER BY id)) AS h FROM algo_systems a`)).rows[0].h;
    const before = await entries();
    // an open duplicate pair forms nothing
    await db.query(`INSERT INTO dd_candidates (dataset, subject_type, left_id, right_id, score, band, reasons, rules_version) VALUES ('algorithm-register','algo_systems','AR-1','AR-2',0.9,'high','[]',1)`);
    expect((await runCanonicalSync(db, 'test')).active).toBe(0);
    // a person decides "same system" in duplicate review → one system with both entries, in the same unit
    const pair = (await db.query<any>(`SELECT id FROM dd_candidates`)).rows[0].id;
    const dec = await j(await admin('POST', `/duplicates/rec-${pair}/decide`, { decision: 'same', keep: 'AR-1', reason: 'The same system in two registers', confirm: true }));
    expect(dec.status).toBe(200);
    const sys = dec.body.canonical_system as string;
    expect(sys).toMatch(/^SYS-[0-9A-F]{10}$/);
    const members = async (id: string) => (await db.query<any>(`SELECT entry_id FROM algo_canonical_members WHERE system_id = $1 ORDER BY 1`, [id])).rows.map((r) => r.entry_id);
    expect(await members(sys)).toEqual(['AR-1', 'AR-2']);
    // the same in the unified layer: confirmed, from duplicate review
    expect((await db.query<any>(`SELECT relation, status, origin FROM rel_all WHERE relation = 'SAME_SYSTEM'`)).rows).toEqual([{ relation: 'SAME_SYSTEM', status: 'confirmed', origin: 'dd_links' }]);
    // a second system AR-3/AR-4 from a person-proposed, person-confirmed SAME_SYSTEM relationship
    const p = await j(await admin('POST', '/relationships', { relation: 'SAME_SYSTEM', from_type: 'algo_systems', from_id: 'AR-4', to_type: 'algo_systems', to_id: 'AR-3',
      evidence: [{ what: 'Both entries give the same contract number', url: 'https://nl-a.example.org/e#record=AR-3' }] }));
    expect((await db.query<any>(`SELECT from_id, to_id, directed FROM rel_relationships WHERE id = $1`, [Number(p.body.key.slice(4))])).rows[0]).toEqual({ from_id: 'AR-3', to_id: 'AR-4', directed: false });
    expect((await runCanonicalSync(db, 'test')).active).toBe(1);   // proposed: nothing yet
    expect((await admin('POST', `/relationships/${p.body.key}/decide`, { decision: 'confirm', reason: 'Same contract number' })).status).toBe(200);
    const sys2 = (await db.query<any>(`SELECT system_id FROM algo_canonical_members WHERE entry_id = 'AR-3'`)).rows[0].system_id;
    expect(sys2).not.toBe(sys);
    // joining the two groups → the older system keeps its id, the other is merged and resolves to it
    const p2 = await j(await admin('POST', '/relationships', { relation: 'SAME_SYSTEM', from_type: 'algo_systems', from_id: 'AR-2', to_type: 'algo_systems', to_id: 'AR-3', evidence: [{ what: 'Same contract', url: 'https://nl-b.example.org/e#record=AR-2' }] }));
    await admin('POST', `/relationships/${p2.body.key}/decide`, { decision: 'confirm', reason: 'Same contract number' });
    expect(await members(sys)).toEqual(['AR-1', 'AR-2', 'AR-3', 'AR-4']);
    const moved = await j(await admin('GET', `/register-systems/${sys2}`));
    expect(moved.body).toMatchObject({ moved_to: sys });
    // a split (reopened link) → the system keeps the part with its anchor entry; the other part forms a system again
    await admin('POST', `/relationships/${p2.body.key}/decide`, { decision: 'reopen', reason: 'Checking the contract' });
    expect(await members(sys)).toEqual(['AR-1', 'AR-2']);
    const sys3 = (await db.query<any>(`SELECT system_id FROM algo_canonical_members WHERE entry_id = 'AR-3'`)).rows[0].system_id;
    expect(sys3).not.toBe(sys);
    // idempotent
    const again = await runCanonicalSync(db, 'test');
    expect(again).toMatchObject({ formed: 0, merged: 0, dissolved: 0, entries_added: 0, entries_removed: 0, active: 2 });
    // entries exactly as published
    expect(await entries()).toBe(before);
    // admin read: entries verbatim, links with who/why, history; the hub area only; no public endpoint
    const one = await j(await editor('GET', `/register-systems/${sys}`));
    expect(one.status).toBe(200);
    expect(one.body.entries.map((e: any) => [e.id, e.name_original, e.source_id])).toEqual([['AR-1', 'Parking permit check', 'nl-a'], ['AR-2', 'Parking Permit Check', 'nl-b']]);
    expect(one.body.links[0]).toMatchObject({ origin: 'dd_links', decided_by: 'Test admin', decision_reason: 'The same system in two registers' });
    expect(one.body.history.map((h: any) => h.event)).toEqual(expect.arrayContaining(['formed', 'entry_added', 'absorbed', 'entry_removed']));
    expect((await j(await editor('GET', '/register-systems'))).body.counts).toEqual(expect.arrayContaining([{ status: 'active', n: 2 }, { status: 'merged', n: 1 }]));
    expect((await analyst('GET', '/register-systems')).status).toBe(403);
    expect((await editor('POST', '/register-systems/sync', {})).status).toBe(403);
    expect((await ctx.callAnon('GET', `/v1/algorithm-register/systems/${sys}`)).status).toBe(404);
    await expect(db.query(`DELETE FROM algo_canonical_history`)).rejects.toThrow(/append-only/);
  });

  it('the daily job runs the rules and the systems together', async () => {
    const ctx = await setup();
    await seed(ctx);
    const r = await runRelationshipsJob(ctx.db, 'test');
    expect(r.rules.register_public_body!.created).toBe(2);
    expect(r.systems.active).toBe(0);
  });
});
