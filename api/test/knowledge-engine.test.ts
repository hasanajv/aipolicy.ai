// aipolicy 2.0 Phase 2 — the Knowledge Engine (WP2.1 common record layer, WP2.2 knowledge graph, WP2.4 provenance and
// cross-database duplicates; docs/KNOWLEDGE-ENGINE.md; migrations 286–289).
//
// The common record view has exactly the public records of every database and never a Bias Registry row; the evidence
// class rule gives the same answer in SQL and TypeScript for every combination and never calls AI output "verified";
// the graph's stated edges carry provenance, are deterministic and idempotent, follow publication (an unpublished or
// hidden record and what only it names disappear), never show a proposal, and show a relationship once a person
// confirmed it; duplicates across databases are proposed with reasons, never between a record and the record it was
// compiled from, decided only by a person with a reason, mirrored in the review list, and never merged.
import { describe, it, expect } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import { evidenceClassOf, EVIDENCE_CLASSES } from '../src/modules/knowledge/records.js';
import { syncGraph, graphHash } from '../src/modules/knowledge/graph.js';
import { runCrossDuplicates } from '../src/modules/dedup/cross.js';
import { knowledgeVocabularies, runKnowledgeSync } from '../src/jobs/knowledge-sync.js';
import { syncReview } from '../src/modules/review/sync.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
const j = async (r: Response) => ({ status: r.status, body: await r.json() as any });
const URL1 = 'https://dpa.example.org/decision-1';

async function seed(ctx: Ctx) {
  const db = ctx.db;
  // Country entities and their identifiers (the entity sync makes them from the countries table).
  for (const [id, code, name] of [['E-CTRY-00000000A1', 'NL', 'Netherlands'], ['E-CTRY-00000000A2', 'DE', 'Germany']] as const) {
    await db.query(`INSERT INTO ent_entities (id, type, name, country, status, confidence, origin, created_by) VALUES ($1,'CTRY',$2,$3,'active','high','countries','test')`, [id, name, code]);
    await db.query(`INSERT INTO ent_identifiers (scheme, value, entity_id, source, created_by) VALUES ('aipolicy:country',$1,$2,'countries.code','test')`, [code, id]);
  }
  const admin = (await db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ('seed-ke@staff.test','Seed Person','admin','x',false) RETURNING id`)).rows[0]!.id;
  // Law & Standards: a published record with its responsible institution; a record awaiting verification.
  const inst = (await db.query<{ id: string }>(`INSERT INTO intel_institutions (country, name, type, state, supervisory_powers) VALUES ('NL','Sample Data Authority','other','published','yes') RETURNING id::text AS id`)).rows[0]!.id;
  const law = (await db.query<{ id: string }>(`INSERT INTO intel_records (kind, subtype, country, title, state, published_at, adopted_on, official_url, evidence_grade, institution_id, verification_outcome)
    VALUES ('legal','law','NL','Sample algorithm act (NL)','published', now(), '2024-01-01','https://wetten.example.org/act-1','A',$1,'verified_primary') RETURNING id::text AS id`, [inst])).rows[0]!.id;
  const draft = (await db.query<{ id: string }>(`INSERT INTO intel_records (kind, subtype, country, title, state, evidence_grade) VALUES ('legal','bill','DE','Sample bill (DE)','awaiting_verification','E') RETURNING id::text AS id`)).rows[0]!.id;
  // Incident Map: a published case (coded harm: discrimination) and one in review.
  await db.query(`INSERT INTO im_cases (id, key, title, country, state, harm_types, evidence_grade) VALUES ('IM-AAAAAA','k1','Parking scanner fined (NL)','NL','in_review', ARRAY['discrimination'], 'A'),
    ('IM-BBBBBB','k2','Unpublished case (DE)','DE','in_review', ARRAY['psychological_harm'], 'B')`);
  await db.query(`UPDATE im_cases SET state = 'published', published_at = now(), first_published_at = now(), published_by = 'Test' WHERE id = 'IM-AAAAAA'`);
  await db.query(`INSERT INTO im_sources (case_id, position, url, title, type, quote) VALUES ('IM-AAAAAA',0,$1,'Decision 1','regulator_decision','A fine for the parking scanner.')`, [URL1]);
  // Register: AR-1 listed (technology stated by the register), AR-2 hidden, AR-3 listed with a keyword-rule technology.
  await db.query(`INSERT INTO algo_snapshots (id, kind, data_as_of) VALUES ('s1','baseline', now())`);
  await db.query(`INSERT INTO algo_sources (id, name, kind, url, ingested, refresh_mode) VALUES ('nl-a','Sample register A','official_register','https://a.example.org',true,'automatic')`);
  for (const [id, name, tech, basis] of [['AR-1', 'Parking scanner', 'machine_learning', 'source_field'], ['AR-2', 'Hidden entry', 'machine_learning', 'source_field'], ['AR-3', 'Library chatbot', 'generative_ai', 'rule']] as const)
    await db.query(`INSERT INTO algo_systems (id, kind, source_id, source_record_id, entry_url, retrieved_at, jurisdiction, level, public_body, developer, name_original, first_seen, last_seen, technology, technology_basis)
      VALUES ($1,'system','nl-a',$1,$2, now(),'NL','local','Gemeente Voorbeeld','Sample Vendor BV',$3,'s1','s1',$4,$5)`, [id, `https://a.example.org/e#record=${id}`, name, tech, basis]);
  await db.query(`UPDATE algo_systems SET hidden_at = now(), hidden_by = 'Test', hidden_reason = 'test' WHERE id = 'AR-2'`);
  await db.query(`INSERT INTO ent_entities (id, type, name, country, status, origin, created_by) VALUES ('E-AUTH-000000000A','AUTH','Gemeente Voorbeeld','NL','candidate','algo_systems','test'),
    ('E-ORG-000000000B','ORG','Hidden Vendor BV',NULL,'candidate','algo_systems','test')`);
  await db.query(`INSERT INTO ent_mentions (entity_id, subject_type, subject_id, field, raw_value, name, role, match, confidence) VALUES
    ('E-AUTH-000000000A','algo_systems','AR-1','public_body','Gemeente Voorbeeld','Gemeente Voorbeeld','public_body','same_name','medium'),
    ('E-ORG-000000000B','algo_systems','AR-2','developer','Hidden Vendor BV','Hidden Vendor BV','developer','created','low'),
    (NULL,'algo_systems','AR-3','developer','Vendor A; Vendor B','Vendor A','developer','ambiguous','low')`);
  // Observatories: an enforcement record about the same decision as the case (not compiled from it), and one compiled from it.
  for (const [id, origin, ref] of [['EN-0000000A', 'manual', null], ['EN-0000000B', 'seed:incident-map', 'IM-AAAAAA']] as const) {
    await db.query(`INSERT INTO obs_records (id, dataset, record_type, key, title, country, year, date_key, state, origin, origin_ref, created_by, created_by_kind, approved_by_staff, published_by_staff, approved_at, published_at, first_published_at)
      VALUES ($1,'enforcement','enf_actions',$1,'Parking scanner fined (NL)','NL',2025,'2025-03-01','published',$2,$3,'Test','person',$4,$4,now(),now(),now())`, [id, origin, ref, admin]);
    await db.query(`INSERT INTO enf_actions (id) VALUES ($1)`, [id]);
    await db.query(`INSERT INTO obs_sources (record_id, position, url, quote, supports, source_type, role, added_by) VALUES ($1,0,$2,'The authority fined the municipality.','The decision','official_decision','establishes_status','Test')`, [id, URL1]);
  }
  // A proposed observatory link (never in the graph until a person confirms it).
  await db.query(`INSERT INTO obs_links (record_id, target_type, target_id, relation, basis, state, created_by) VALUES ('EN-0000000A','intel_records',$1,'APPLIES','person','proposed','Test analyst')`, [law]);
  return { law, draft, inst, admin };
}

const AUTH = [null, 'tier1_official_primary', 'tier2_igo', 'tier3_reputable_secondary', 'tier4_other', 'not_recorded'];
const REVIEW = [null, 'individually_reviewed', 'bulk_published_no_individual_review', 'not_reviewed', 'rejected'];
const SUPPORT = [null, 'supported', 'partly_supported', 'not_stated', 'contradicted', 'not_assessed'];
const CLASSIF = [null, 'ai_suggested', 'human_confirmed', 'stated_by_source', 'keyword_rule'];

describe('Knowledge Engine: common record layer (WP2.1)', () => {
  it('the evidence class rule gives the same answer in SQL and TypeScript for every combination; AI output is never "verified"', async () => {
    const ctx = await setup();
    const combos: any[] = [];
    for (const a of AUTH) for (const r of REVIEW) for (const s of SUPPORT) for (const c of CLASSIF) for (const research of [false, true]) for (const submission of [false, true])
      combos.push({ a, r, s, c, research, submission });
    const sql = (await ctx.db.query<{ k: string | null }>(`SELECT aip_ke_evidence_class(x.a, x.r, x.s, x.c, x.research, x.submission) AS k
      FROM jsonb_array_elements($1::jsonb) WITH ORDINALITY AS e(v, n)
      CROSS JOIN LATERAL jsonb_to_record(e.v) AS x(a text, r text, s text, c text, research boolean, submission boolean) ORDER BY e.n`, [JSON.stringify(combos)])).rows.map((x) => x.k);
    const ts = combos.map((x) => evidenceClassOf({ source_authority: x.a, human_review: x.r, claim_support: x.s, classification_confidence: x.c, research_source: x.research, submission: x.submission }));
    expect(sql).toEqual(ts);
    expect(combos.length).toBe(6 * 5 * 6 * 5 * 2 * 2);
    // every class is reachable; an AI-suggested classification without a supporting source check is never verified
    for (const k of EVIDENCE_CLASSES) expect(ts).toContain(k);
    combos.forEach((x, i) => { if (x.c === 'ai_suggested' && x.r !== 'individually_reviewed') expect(ts[i]).not.toBe('verified'); });
    expect((await ctx.db.query<any>(`SELECT code FROM ke_evidence_classes ORDER BY position`)).rows.map((r) => r.code)).toEqual([...EVIDENCE_CLASSES]);
  });

  it('the view has exactly the public records of every database (the counts of /v1/datasets), never a Bias Registry row; the record meta API answers published records only', async () => {
    const ctx = await setup();
    const { law, draft } = await seed(ctx);
    const db = ctx.db;
    const pub = Object.fromEntries((await db.query<any>(`SELECT dataset, count(*)::int AS n FROM ke_records WHERE is_public GROUP BY 1`)).rows.map((r) => [r.dataset, r.n]));
    const listed = Object.fromEntries((await db.query<any>(`SELECT dataset, count(*)::int AS n FROM ke_public_records GROUP BY 1`)).rows.map((r) => [r.dataset, r.n]));
    expect(pub).toEqual(listed);
    const ds = (await j(await ctx.callAnon('GET', '/v1/datasets'))).body.items as any[];
    const rec = (id: string) => ds.find((d) => d.id === id)?.records;
    expect(pub['incident-map']).toBe(rec('incident-map').cases);
    expect(pub['law-and-standards']).toBe(rec('law-and-standards').records + rec('law-and-standards').institutions);
    expect(pub['algorithm-register']).toBe(rec('algorithm-register').systems);
    expect(pub['enforcement']).toBe(rec('enforcement').records);
    expect((await db.query<any>(`SELECT count(*)::int AS n FROM ke_records WHERE dataset = 'bias-registry'`)).rows[0].n).toBe(0);
    for (const v of ['ke_records', 'ke_public_records', 'ke_nodes']) {
      const def = (await db.query<{ d: string }>(`SELECT pg_get_viewdef($1::regclass) AS d`, [v])).rows[0]!.d;
      expect(def, v).not.toMatch(/\breports\b|report_coding/);
    }
    // published: the common shape with its evidence class and basis; unpublished: 404; the Bias Registry: 404
    const r = await j(await ctx.callAnon('GET', `/v1/records/law-and-standards/${law}/meta`));
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ wording: 'draft', record: { title: 'Sample algorithm act (NL)', country: 'NL', responsible_institution: 'Sample Data Authority', source: { url: 'https://wetten.example.org/act-1', authority: 'tier1_official_primary' },
      evidence_class: 'official_unverified', publication: { public: true } }, graph: `/v1/graph/records/intel_records/${law}` });
    expect(r.body.record.evidence_basis).toMatch(/official source/);
    expect(r.body.history).toMatchObject({ kept_in: 'rec_versions' });
    expect((await ctx.callAnon('GET', `/v1/records/law-and-standards/${draft}/meta`)).status).toBe(404);
    expect((await ctx.callAnon('GET', `/v1/records/bias-registry/x/meta`)).status).toBe(404);
    expect((await j(await ctx.callAnon('GET', '/v1/records/IM-BBBBBB/meta'))).status).toBe(404);
    expect((await ctx.callAnon('GET', `/v1/records/incident-map/IM-BBBBBB/meta`)).status).toBe(404);
    const m = await j(await ctx.callAnon('GET', '/v1/records/meta'));
    expect(m.body.datasets['incident-map']).toMatchObject({ public: 1, by_class: { official_unverified: 1 } });
    expect(Object.keys(m.body.datasets)).not.toContain('bias-registry');
  });
});

describe('Knowledge Engine: knowledge graph (WP2.2)', () => {
  it('stated edges carry provenance, are idempotent and deterministic, and come and go with what the records say', async () => {
    const ctx = await setup();
    const { law, inst } = await seed(ctx);
    const db = ctx.db;
    const r1 = await syncGraph(db, { by: 'test', vocabularies: knowledgeVocabularies() });
    expect(r1.vocabularies.created).toBeGreaterThan(10);   // harm types and technologies with each codebook's labels
    const edges = (await db.query<any>(`SELECT rule, relation, from_type || ':' || from_id AS f, to_type || ':' || to_id AS t, subject_type || ':' || subject_id AS s, field, raw_value, match, source_url FROM ke_edges WHERE gone_at IS NULL ORDER BY 1, 2, 3, 4`)).rows;
    const has = (rule: string, relation: string, f: string, t: string) => edges.some((e) => e.rule === rule && e.relation === relation && e.f === f && e.t === t);
    expect(has('record_country', 'APPLIES_IN', `intel_records:${law}`, 'ent_entities:E-CTRY-00000000A1')).toBe(true);
    expect(has('record_country', 'APPLIES_IN', 'algo_systems:AR-1', 'ent_entities:E-CTRY-00000000A1')).toBe(true);
    expect(has('mention', 'USES', 'ent_entities:E-AUTH-000000000A', 'algo_systems:AR-1')).toBe(true);
    expect(has('responsible_institution', 'RESPONSIBLE_FOR', `intel_institutions:${inst}`, `intel_records:${law}`)).toBe(true);
    expect(has('origin_ref', 'DERIVED_FROM', 'obs_records:EN-0000000B', 'im_cases:IM-AAAAAA')).toBe(true);
    const risk = (await db.query<any>(`SELECT id, name FROM ent_entities WHERE dataset_ref = 'vocab:im_cases.harm_types:discrimination'`)).rows[0];
    expect(risk).toMatchObject({ name: 'Discrimination' });
    expect(has('harm_type', 'DOCUMENTS_HARM', 'im_cases:IM-AAAAAA', `ent_entities:${risk.id}`)).toBe(true);
    // the register's own technology is used; a keyword-rule code is not; an ambiguous name is never linked
    expect(edges.filter((e) => e.rule === 'technology').map((e) => e.f)).toEqual(['algo_systems:AR-1', 'algo_systems:AR-2']);
    expect(edges.some((e) => e.s === 'algo_systems:AR-3' && e.rule === 'mention')).toBe(false);
    // provenance on every edge
    for (const e of edges) { expect(e.field).toBeTruthy(); expect(e.match).toBeTruthy(); expect(e.s).toMatch(/:/); }
    expect(edges.find((e) => e.rule === 'mention' && e.f === 'ent_entities:E-AUTH-000000000A')).toMatchObject({ field: 'algo_systems.public_body', raw_value: 'Gemeente Voorbeeld', match: 'same_name', source_url: 'https://a.example.org/e#record=AR-1' });
    // a second run changes nothing; the content hash is stable
    const h1 = await graphHash(db);
    const r2 = await syncGraph(db, { by: 'test', vocabularies: knowledgeVocabularies() });
    expect(r2.vocabularies).toEqual({ created: 0, renamed: 0 });
    expect(Object.values(r2.rules).every((x) => x.created === 0 && x.gone === 0 && x.back === 0)).toBe(true);
    expect(await graphHash(db)).toBe(h1);
    // a mention that disappears is gone (kept), and comes back
    await db.query(`UPDATE ent_mentions SET gone_at = now() WHERE subject_id = 'AR-1'`);
    expect((await syncGraph(db, { by: 'test' })).rules.mention).toMatchObject({ gone: 1 });
    expect((await db.query<any>(`SELECT count(*)::int AS n FROM ke_edges WHERE rule = 'mention' AND subject_id = 'AR-1' AND gone_at IS NOT NULL`)).rows[0].n).toBe(1);
    await db.query(`UPDATE ent_mentions SET gone_at = NULL WHERE subject_id = 'AR-1'`);
    expect((await syncGraph(db, { by: 'test' })).rules.mention).toMatchObject({ back: 1, created: 0 });
    expect(await graphHash(db)).toBe(h1);
    // the runs are recorded
    expect((await db.query<any>(`SELECT count(*)::int AS n FROM ke_runs WHERE kind = 'graph' AND finished_at IS NOT NULL AND error IS NULL`)).rows[0].n).toBe(4);
  });

  it('the public graph shows public nodes and edges only, with provenance; never a proposal; a confirmed relationship appears; categories by rule', async () => {
    const ctx = await setup();
    const { law, draft, admin } = await seed(ctx);
    const db = ctx.db;
    await syncGraph(db, { by: 'test', vocabularies: knowledgeVocabularies() });
    const anon = async (p: string) => j(await ctx.callAnon('GET', p));
    // a country: its public records only (the hidden entry and the unpublished bill are not there)
    const nl = await anon('/v1/graph/entities/E-CTRY-00000000A1?pageSize=500');
    expect(nl.status).toBe(200);
    const keys = nl.body.edges.map((e: any) => e.other.key);
    expect(keys).toEqual(expect.arrayContaining([`intel_records:${law}`, 'algo_systems:AR-1', 'algo_systems:AR-3', 'im_cases:IM-AAAAAA', 'obs_records:EN-0000000A']));
    expect(keys).not.toContain('algo_systems:AR-2');
    for (const e of nl.body.edges) { expect(e.provenance.length).toBeGreaterThan(0); expect(e.provenance[0]).toMatchObject({ basis: 'stated', rule: 'record_country' }); }
    const de = await anon('/v1/graph/entities/E-CTRY-00000000A2');
    expect(de.status).toBe(200);   // a country is a node even without public records
    expect(de.body.edges.map((e: any) => e.other.key)).not.toContain(`intel_records:${draft}`);
    // an entity named only by a hidden entry is not public; one named by a listed entry is
    expect((await anon('/v1/graph/entities/E-ORG-000000000B')).status).toBe(404);
    const auth = await anon('/v1/graph/entities/E-AUTH-000000000A');
    expect(auth.body.edges).toEqual([expect.objectContaining({ relation: 'USES', direction: 'outgoing', other: expect.objectContaining({ key: 'algo_systems:AR-1', category: 'ai_systems' }),
      provenance: [expect.objectContaining({ basis: 'stated', rule: 'mention', field: 'algo_systems.public_body', value: 'Gemeente Voorbeeld', stated_by: 'algo_systems:AR-1' })] })]);
    // unpublished and hidden records are not nodes
    expect((await anon(`/v1/graph/records/intel_records/${draft}`)).status).toBe(404);
    expect((await anon('/v1/graph/records/algo_systems/AR-2')).status).toBe(404);
    expect((await anon('/v1/graph/records/reports/1')).status).toBe(404);
    // the enforcement record: its proposed link to the law is not there; once a person confirms it, it is (basis confirmed)
    const en = await anon('/v1/graph/records/obs_records/EN-0000000A');
    expect(en.body.edges.map((e: any) => e.relation)).not.toContain('APPLIES');
    const link = (await db.query<any>(`SELECT id FROM obs_links WHERE record_id = 'EN-0000000A'`)).rows[0].id;
    const analyst = await staffCaller(ctx, 'admin');
    expect((await analyst('POST', `/relationships/${encodeURIComponent(`obs:${link}`)}/decide`, { decision: 'confirm', reason: 'The decision applies the act' })).status).toBe(200);
    const en2 = await anon('/v1/graph/records/obs_records/EN-0000000A');
    expect(en2.body.edges.find((e: any) => e.relation === 'APPLIES')).toMatchObject({ direction: 'outgoing', other: { key: `intel_records:${law}`, category: 'legislation' },
      provenance: [expect.objectContaining({ basis: 'confirmed', origin: 'obs_links' })] });
    // the derived enforcement record shows where it was compiled from
    expect((await anon('/v1/graph/records/obs_records/EN-0000000B')).body.edges.find((e: any) => e.relation === 'DERIVED_FROM')).toMatchObject({ other: { key: 'im_cases:IM-AAAAAA', category: 'incidents' } });
    // unpublishing the case takes it and its edges out at once (no sync needed)
    await db.query(`UPDATE im_cases SET state = 'unpublished' WHERE id = 'IM-AAAAAA'`);
    expect((await anon('/v1/graph/records/im_cases/IM-AAAAAA')).status).toBe(404);
    expect((await anon('/v1/graph/entities/E-CTRY-00000000A1?pageSize=500')).body.edges.map((e: any) => e.other.key)).not.toContain('im_cases:IM-AAAAAA');
    // meta: counts of public nodes and edges per category and relation; never a score
    const meta = await anon('/v1/graph/meta');
    expect(meta.status).toBe(200);
    expect(meta.body.categories.map((c: any) => c.code)).toEqual(expect.arrayContaining(['countries', 'governments', 'regulators', 'international_organisations', 'companies', 'ai_models',
      'research_institutions', 'researchers', 'publications', 'legislation', 'standards', 'incidents', 'enforcement_decisions', 'ai_systems', 'risks', 'policies', 'technologies']));
    expect(meta.body.categories.filter((c: any) => c.in_pillar3).length).toBe(17);
    expect(meta.body.categories.find((c: any) => c.code === 'regulators').public_nodes).toBe(1);   // the institution with supervisory powers
    expect(JSON.stringify(meta.body)).not.toMatch(/"(score|rank|ranking|weight)"/);
    const list = await anon('/v1/graph/entities?category=countries');
    expect(list.body.items.map((i: any) => i.title)).toEqual(['Germany', 'Netherlands']);
    void admin;
  });

  it('the new entity types are accepted, the old values still are, an unknown type is refused', async () => {
    const ctx = await setup();
    for (const t of ['GOV', 'REG', 'IO', 'RINST', 'PERS', 'RISK', 'POL', 'TECH', 'AUTH', 'MOD'])
      await ctx.db.query(`INSERT INTO ent_entities (id, type, name, origin, created_by) VALUES ($1,$2,'x','admin','test')`, [`E-${t}-0000000001`, t]);
    await expect(ctx.db.query(`INSERT INTO ent_entities (id, type, name, origin, created_by) VALUES ('E-XX-0000000001','XX','x','admin','test')`)).rejects.toThrow(/ent_entities_type_fk|foreign key/);
    const brief = (await ctx.db.query<any>(`SELECT count(*)::int AS n FROM rel_types WHERE in_brief`)).rows[0].n;
    expect(brief).toBe(13);
  });
});

describe('Knowledge Engine: duplicates across databases (WP2.4)', () => {
  it('proposes pairs across databases with reasons, never a record and its origin; a person decides with a reason; nothing is merged; mirrored in the review list', async () => {
    const ctx = await setup();
    const { admin } = await seed(ctx);
    const db = ctx.db;
    const r1 = await runCrossDuplicates(db, { by: 'test' });
    const pairs = (await db.query<any>(`SELECT * FROM ke_cross_candidates ORDER BY id`)).rows;
    // the case and the enforcement record about the same decision: proposed; the record compiled from the case: not
    expect(pairs.map((p) => [`${p.left_type}:${p.left_id}`, `${p.right_type}:${p.right_id}`, p.state])).toEqual([['im_cases:IM-AAAAAA', 'obs_records:EN-0000000A', 'open']]);
    expect(r1.derived_skipped).toBe(1);
    expect(pairs[0].reasons.map((x: any) => x.code)).toEqual(expect.arrayContaining(['same_url', 'same_title']));
    expect(pairs[0].reasons.map((x: any) => x.code)).not.toContain('different_kind');
    // idempotent
    const r2 = await runCrossDuplicates(db, { by: 'test' });
    expect([r2.created, r2.superseded, r2.open]).toEqual([0, 0, 1]);
    // the database refuses a decision without a person
    await expect(db.query(`UPDATE ke_cross_candidates SET state = 'same' WHERE id = $1`, [pairs[0].id])).rejects.toThrow(/ke_cross_decided_by_a_person/);
    // review list mirror
    await syncReview(db);
    const task = (await db.query<any>(`SELECT * FROM rev_tasks WHERE queue = 'cross_duplicate'`)).rows[0];
    expect(task).toMatchObject({ kind: 'duplicate', area: 'sources', state: 'open', link: `#/knowledge-engine/cross/${pairs[0].id}` });
    expect(task.title).toContain('Parking scanner fined (NL)');
    // admin: who may see and decide
    const adm = await staffCaller(ctx, 'admin'), advisor = await staffCaller(ctx, 'advisor'), editor = await staffCaller(ctx, 'editor');
    expect((await advisor('GET', '/knowledge/summary')).status).toBe(403);
    expect((await editor('POST', `/knowledge/cross-duplicates/${pairs[0].id}/decide`, { decision: 'same', reason: 'x' })).status).toBeGreaterThanOrEqual(403);
    expect((await editor('POST', '/knowledge/run')).status).toBe(403);
    expect((await adm('POST', `/knowledge/cross-duplicates/${pairs[0].id}/decide`, { decision: 'same' })).status).toBe(400);
    const cmp = await j(await adm('GET', `/knowledge/cross-duplicates/${pairs[0].id}`));
    expect(cmp.body).toMatchObject({ left: { dataset: 'incident-map', title: 'Parking scanner fined (NL)' }, right: { dataset: 'enforcement' } });
    const d = await j(await adm('POST', `/knowledge/cross-duplicates/${pairs[0].id}/decide`, { decision: 'same', reason: 'The same decision of the authority' }));
    expect(d.status).toBe(200);
    expect(d.body.relationship).toMatch(/^rel:\d+$/);
    const rel = (await db.query<any>(`SELECT * FROM rel_all WHERE key = $1`, [d.body.relationship])).rows[0];
    expect(rel).toMatchObject({ relation: 'SAME_SUBJECT', status: 'confirmed', from_id: 'IM-AAAAAA', to_id: 'EN-0000000A' });
    expect((await db.query<any>(`SELECT count(*)::int AS n FROM dd_decisions WHERE subject_type = 'ke_cross'`)).rows[0].n).toBe(1);
    // nothing merged: both records unchanged and public
    expect((await db.query<any>(`SELECT state, merged_into FROM im_cases WHERE id = 'IM-AAAAAA'`)).rows[0]).toEqual({ state: 'published', merged_into: null });
    expect((await db.query<any>(`SELECT state FROM obs_records WHERE id = 'EN-0000000A'`)).rows[0].state).toBe('published');
    // decided once; the decision stays at the next run; the review task is resolved; the graph shows the confirmed identity
    expect((await adm('POST', `/knowledge/cross-duplicates/${pairs[0].id}/decide`, { decision: 'different', reason: 'again' })).status).toBe(409);
    await runCrossDuplicates(db, { by: 'test' });
    expect((await db.query<any>(`SELECT state FROM ke_cross_candidates WHERE id = $1`, [pairs[0].id])).rows[0].state).toBe('same');
    await syncReview(db);
    expect((await db.query<any>(`SELECT state FROM rev_tasks WHERE queue = 'cross_duplicate'`)).rows[0].state).toBe('resolved');
    await syncGraph(db, { by: 'test' });
    const g = await j(await ctx.callAnon('GET', '/v1/graph/records/im_cases/IM-AAAAAA'));
    expect(g.body.edges.find((e: any) => e.relation === 'SAME_SUBJECT')).toMatchObject({ other: { key: 'obs_records:EN-0000000A' }, provenance: [expect.objectContaining({ basis: 'confirmed', origin: 'rel_relationships' })] });
    // the admin summary reads it all live
    const s = await j(await adm('GET', '/knowledge/summary'));
    expect(s.status).toBe(200);
    expect(s.body.cross_duplicates).toEqual([{ state: 'same', band: pairs[0].band, n: 1 }]);
    expect(s.body.records['incident-map']).toMatchObject({ total: 2, public: 1 });
    expect(s.body.graph.public.edges.length).toBeGreaterThan(0);
    void admin;
  });

  it('the sync runs end to end from the admin page (administrators only) and records its runs', async () => {
    const ctx = await setup();
    await seed(ctx);
    const adm = await staffCaller(ctx, 'admin');
    const r = await j(await adm('POST', '/knowledge/run'));
    expect(r.status).toBe(200);
    expect(r.body.graph.edges_current).toBeGreaterThan(5);
    expect(r.body.duplicates.open).toBe(1);
    const again = await runKnowledgeSync(ctx.db, 'test');
    expect(again.duplicates!.created).toBe(0);
    expect((await ctx.db.query<any>(`SELECT kind, count(*)::int AS n FROM ke_runs GROUP BY 1 ORDER BY 1`)).rows).toEqual([{ kind: 'cross_duplicates', n: 2 }, { kind: 'graph', n: 2 }]);
  });
});
