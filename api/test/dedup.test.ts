// M4.9 — one deduplication engine for all datasets (docs/DEDUPLICATION.md): deterministic normalisation (13 languages'
// function words, legal forms, Greek/Cyrillic transliteration, addresses, identifiers), blocking and explained scores;
// pairs stored with score, band, reasons and state; a second run changes nothing; decisions by a person (same with
// field-by-field choice and a redirect, publication states respected, versions written; different remembered; related
// linked; the Register's source-level entries kept); canonical entities through the same flow; the review queue; the
// coverage "unresolved duplicates"; the daily job on the shared queue; roles.
import { describe, it, expect } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import { acronymOf, dateDistanceDays, foldText, identifiersInUrl, nameKey, titleKey, trigramSim, urlKey } from '../src/modules/dedup/normalise.js';
import { generatePairs, runDedup, scorePair } from '../src/modules/dedup/engine.js';
import { syncReview } from '../src/modules/review/sync.js';
import { computeCoverage } from '../src/modules/coverage/compute.js';
import { scheduleDedup } from '../src/jobs/dedup.js';
import { runRegisteredQueue } from '../src/modules/jobs/registry.js';
import type { DedupRecord } from '../src/modules/dedup/sources.js';

type Ctx = Awaited<ReturnType<typeof setup>>;

const rec = (o: Partial<DedupRecord> & { id: string; title: string }): DedupRecord => ({ dataset: 'x', subject_type: 'intel_records', kind: null, jurisdiction: 'FR', titles: [], date: null,
  identifiers: [], urls: [], entities: [], org: null, source: null, flagged_with: null, pub_state: 'published', ...o });

describe('normalisation (pure, no AI)', () => {
  it('folds accents, special letters and scripts; drops function words of many languages and legal forms', () => {
    expect(foldText('Straße — Øresund, Łódź')).toBe('strasse oresund lodz');
    expect(foldText('Министерство цифрового развития')).toBe('ministerstvo tsifrovogo razvitiya');
    expect(foldText('Υπουργείο')).toBe('ypourgeio');
    expect(titleKey("Loi relative à l'intelligence artificielle")).toBe(titleKey("Loi sur l'intelligence artificielle"));
    expect(titleKey('Gesetz über die künstliche Intelligenz')).toBe('gesetz kunstliche intelligenz');
    expect(nameKey('ACME Technologies GmbH')).toBe(nameKey('Acme Technologies AG'));
    expect(nameKey('Acme S.p.A.')).toBe(nameKey('ACME'));
    expect(nameKey('Ministry of Justice')).toBe(nameKey('Justice, Ministry of'));
    expect(acronymOf('State Board of Elections')).toBe('sbe');
    expect(urlKey('https://www.Example.org/a/?utm_source=x&b=1#top')).toBe('example.org/a?b=1');
    expect(urlKey('https://register.example.org/e#record=7')).toBe('register.example.org/e#record=7');
    expect(identifiersInUrl('https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32024R1689')).toEqual([{ scheme: 'celex', value: '32024R1689' }]);
    expect(trigramSim('facial recognition', 'facial recognition')).toBe(1);
    expect(trigramSim('facial recognition', 'tax fraud')).toBeLessThan(0.1);
    expect(dateDistanceDays('2024-01-01', '2024-01-20')).toBe(19);
    expect(dateDistanceDays('2024', null)).toBeNull();
  });

  it('scores with explained reasons; conflicting identifiers and different kinds count against a pair', () => {
    const a = rec({ id: 'a', title: 'Act on Artificial Intelligence', identifiers: [{ scheme: 'gazette', value: '2024123' }], date: '2024-03-01' });
    const same = scorePair({ ...a, tkeys: [titleKey(a.title)], okey: null } as any, { ...rec({ id: 'b', title: 'Act on artificial intelligence', identifiers: [{ scheme: 'gazette', value: '2024123' }], date: '2024-03-05' }), tkeys: [titleKey('Act on artificial intelligence')], okey: null } as any);
    expect(same.score).toBe(1);
    expect(same.reasons.map((r) => r.code)).toEqual(expect.arrayContaining(['same_identifier', 'same_title', 'same_jurisdiction', 'close_dates']));
    expect(same.reasons.every((r) => typeof r.label === 'string' && typeof r.weight === 'number')).toBe(true);
    const { pairs } = generatePairs([a, rec({ id: 'b', title: 'Act on Artificial Intelligence', identifiers: [{ scheme: 'gazette', value: '2025999' }], date: '2024-03-01' }),
      rec({ id: 'c', title: 'Act on Artificial Intelligence', kind: 'policy', date: '2024-03-01' }), rec({ id: 'd', title: 'Act on Artificial Intelligence', kind: 'legal', jurisdiction: 'DE' })]);
    // a–b: same title but different gazette numbers (−0.4); c: another kind; d: another country → nothing proposed
    expect(pairs.find((p) => p.left === 'a' && p.right === 'b')).toBeUndefined();
    expect(pairs.find((p) => p.right === 'd')).toBeUndefined();
  });
});

async function seed(ctx: Ctx) {
  const db = ctx.db;
  const law = async (title: string, o: { state?: string; gazette?: string | null; kind?: string; date?: string } = {}) => (await db.query<{ id: string }>(`INSERT INTO intel_records (kind, subtype, country, title, state, published_at, gazette_ref, adopted_on, status, summary)
    VALUES ($1,'law','FR',$2,$3, CASE WHEN $3 = 'published' THEN now() END, $4, $5, 'adopted', $6) RETURNING id::text AS id`, [o.kind ?? 'legal', title, o.state ?? 'published', o.gazette ?? null, o.date ?? '2024-06-12', `Summary of ${title}`])).rows[0]!.id;
  const l1 = await law("Loi relative à l'intelligence artificielle", { gazette: 'JORF 2024-123' });
  const l2 = await law("Loi sur l'intelligence artificielle", { gazette: 'JORF 2024 123', state: 'awaiting_verification' });
  const l3 = await law("Stratégie nationale pour l'intelligence artificielle", { kind: 'policy', date: '2018-03-29' });
  // Incident Map: two published cases about one incident (same source document, same deployer), one unrelated case.
  for (const [id, title, deployer, date] of [['IM-AAAA01', 'City council uses facial recognition at the central station', 'Sample City Council', '2024-05-02'],
    ['IM-AAAA02', 'Facial recognition at central station by city council', 'Sample City Council', '2024-05-10'], ['IM-AAAA03', 'Welfare fraud algorithm flags single parents', 'Sample Agency', '2021-01-01']]) {
    await db.query(`INSERT INTO im_cases (id, key, title, country, deployer, date_key, state, summary) VALUES ($1,$1,$2,'NL',$3,$4,'in_review','Sample summary')`, [id, title, deployer, date]);
    await db.query(`UPDATE im_cases SET state = 'published', published_at = now(), published_by = 'Test' WHERE id = $1`, [id]);
  }
  await db.query(`INSERT INTO im_sources (case_id, position, url, title) VALUES ('IM-AAAA01',0,'https://news.example.org/station?utm_source=feed','Report'), ('IM-AAAA02',0,'https://www.news.example.org/station/','Report'),
    ('IM-AAAA02',1,'https://council.example.org/minutes','Minutes'), ('IM-AAAA03',0,'https://other.example.org/x','Other')`);
  // Register: one system in two sources (the Register's own rule flagged it), plus an unrelated entry.
  await db.query(`INSERT INTO algo_snapshots (id, kind, data_as_of) VALUES ('s1','baseline', now())`);
  await db.query(`INSERT INTO algo_sources (id, name, kind, url, ingested, refresh_mode) VALUES ('nl-a','Sample register A','official_register','https://a.example.org',true,'automatic'), ('nl-b','Sample register B','secondary','https://b.example.org',true,'automatic')`);
  for (const [id, src, name, dup] of [['AR-1', 'nl-a', 'Parking permit check', null], ['AR-2', 'nl-b', 'Parking Permit Check', 'AR-1'], ['AR-3', 'nl-a', 'Library chatbot', null]] as const) {
    await db.query(`INSERT INTO algo_systems (id, kind, source_id, source_record_id, entry_url, retrieved_at, jurisdiction, level, public_body, name_original, first_seen, last_seen, possible_duplicate_of)
      VALUES ($1,'system',$2,$1,$3, now(),'NL','local','Gemeente Voorbeeld',$4,'s1','s1',$5)`, [id, src, `https://${src}.example.org/e#record=${id}`, name, dup]);
  }
  // Enforcement observatory: two candidates read from the same decision.
  for (const id of ['EN-00000001', 'EN-00000002']) {
    await db.query(`INSERT INTO obs_records (id, dataset, record_type, key, title, country, date_key, state, origin, created_by, created_by_kind) VALUES ($1,'enforcement','enf_actions',$1,'Data protection authority fines a sample retailer for facial recognition','IE','2025-02-03','candidate','manual','Test','person')`, [id]);
    await db.query(`INSERT INTO obs_sources (record_id, position, url, added_by) VALUES ($1, 0, 'https://dpa.example.ie/decision-12', 'Test')`, [id]);
  }
  // Canonical entities: a company under two legal forms; an authority and its abbreviation.
  const ent = async (id: string, type: string, name: string, country: string | null) => {
    await db.query(`INSERT INTO ent_entities (id, type, name, country, status, origin, created_by) VALUES ($1,$2,$3,$4,'candidate','admin','test')`, [id, type, name, country]);
    await db.query(`INSERT INTO ent_aliases (entity_id, alias, kind, source, created_by) VALUES ($1,$2,'name','test','test')`, [id, name]);
  };
  await ent('E-CO-0000000001', 'CO', 'Samplecorp Technologies GmbH', null);
  await ent('E-CO-0000000002', 'CO', 'SAMPLECORP TECHNOLOGIES AG', null);
  await ent('E-AUTH-000000001', 'AUTH', 'State Board of Elections', 'US');
  await ent('E-AUTH-000000002', 'AUTH', 'SBE', 'US');
  return { l1, l2, l3 };
}
const pairOf = async (ctx: Ctx, type: string, a: string, b: string) => (await ctx.db.query<any>(`SELECT * FROM dd_candidates WHERE subject_type = $1 AND left_id = $2 AND right_id = $3`, [type, a < b ? a : b, a < b ? b : a])).rows[0];
const entPair = async (ctx: Ctx, a: string, b: string) => (await ctx.db.query<any>(`SELECT * FROM ent_match_candidates WHERE left_id = $1 AND right_id = $2`, [a < b ? a : b, a < b ? b : a])).rows[0];

describe('the engine on every dataset', () => {
  it('proposes explained pairs in each dataset and among entities; a second run changes nothing; nothing is merged', async () => {
    const ctx = await setup();
    const { l1, l2, l3 } = await seed(ctx);
    const before = JSON.stringify((await ctx.db.query(`SELECT id, state, title FROM im_cases ORDER BY id`)).rows) + JSON.stringify((await ctx.db.query(`SELECT id, state, merged_into FROM intel_records ORDER BY id`)).rows);
    const r = await runDedup(ctx.db, { by: 'test' });
    expect(r.datasets.map((d) => d.dataset)).toEqual(['law-and-standards', 'incident-map', 'algorithm-register', 'enforcement', 'entities']);
    const law = await pairOf(ctx, 'intel_records', l1, l2);
    expect(law).toMatchObject({ dataset: 'law-and-standards', state: 'open', band: 'high' });
    expect(law.reasons.map((x: any) => x.code)).toEqual(expect.arrayContaining(['same_identifier', 'same_title', 'same_jurisdiction', 'close_dates']));
    expect(await pairOf(ctx, 'intel_records', l1, l3)).toBeUndefined();
    const inc = await pairOf(ctx, 'im_cases', 'IM-AAAA01', 'IM-AAAA02');
    expect(inc.state).toBe('open');
    expect(inc.reasons.map((x: any) => x.code)).toEqual(expect.arrayContaining(['same_url', 'same_org_name', 'close_dates']));
    expect(await pairOf(ctx, 'im_cases', 'IM-AAAA01', 'IM-AAAA03')).toBeUndefined();
    const reg = await pairOf(ctx, 'algo_systems', 'AR-1', 'AR-2');
    expect(reg.reasons.map((x: any) => x.code)).toEqual(expect.arrayContaining(['same_title', 'different_sources', 'register_rule']));
    expect((await pairOf(ctx, 'obs_records', 'EN-00000001', 'EN-00000002')).dataset).toBe('enforcement');
    expect((await entPair(ctx, 'E-CO-0000000001', 'E-CO-0000000002')).reasons.map((x: any) => x.code)).toContain('same_name_key');
    expect((await entPair(ctx, 'E-AUTH-000000001', 'E-AUTH-000000002')).reasons.map((x: any) => x.code)).toContain('acronym');
    // Nothing in a dataset changed.
    expect(JSON.stringify((await ctx.db.query(`SELECT id, state, title FROM im_cases ORDER BY id`)).rows) + JSON.stringify((await ctx.db.query(`SELECT id, state, merged_into FROM intel_records ORDER BY id`)).rows)).toBe(before);
    const r2 = await runDedup(ctx.db, { by: 'test' });
    expect(r2.datasets.reduce((s, d) => s + d.created + d.superseded, 0)).toBe(0);
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM dd_runs WHERE finished_at IS NOT NULL AND error IS NULL`)).rows[0].n).toBe(2);

    // The unified review queue: one task per pair, with the dataset's own admin area.
    await syncReview(ctx.db, 'test');
    const tasks = (await ctx.db.query<any>(`SELECT dataset, area, kind, link FROM rev_tasks WHERE queue = 'record_duplicate' AND state <> 'resolved' ORDER BY dataset`)).rows;
    expect(tasks.map((t) => [t.dataset, t.area])).toEqual([['algorithm-register', 'hub'], ['enforcement', 'observatories'], ['incident-map', 'incidents'], ['law-and-standards', 'hub']]);
    expect(tasks.every((t) => t.kind === 'duplicate' && /^#\/duplicates\/rec-\d+$/.test(t.link))).toBe(true);

    // Coverage: records in an open pair are "unresolved duplicates" of their dataset and jurisdiction.
    await computeCoverage(ctx.db, 'test');
    const cell = async (j: string, d: string) => (await ctx.db.query<any>(`SELECT unresolved_duplicates FROM cov_cells WHERE jurisdiction = $1 AND dataset = $2`, [j, d])).rows[0].unresolved_duplicates;
    expect(await cell('FR', 'law-and-standards')).toBe(2);
    expect(await cell('NL', 'incident-map')).toBe(2);
    expect(await cell('NL', 'algorithm-register')).toBe(2);
    expect(await cell('IE', 'enforcement')).toBe(2);
    expect(await cell('DE', 'law-and-standards')).toBe(0);
  });
});

describe('decisions (a person, never silent)', () => {
  it('same: field-by-field choice, redirect, versions, publication rule; different remembered; related linked; Register entries kept; entities merged', async () => {
    const ctx = await setup();
    const { l1, l2 } = await seed(ctx);
    await runDedup(ctx.db, { by: 'test' });
    const admin = await staffCaller(ctx, 'admin');
    const key = async (type: string, a: string, b: string) => `rec-${(await pairOf(ctx, type, a, b)).id}`;

    // The list and the side-by-side comparison
    const list = await (await admin('GET', '/duplicates')).json() as any;
    expect(list.items.length).toBeGreaterThanOrEqual(6);
    expect(list.datasets).toEqual(expect.arrayContaining(['entities', 'incident-map', 'law-and-standards', 'algorithm-register', 'enforcement']));
    const lawKey = await key('intel_records', l1, l2);
    const cmp = await (await admin('GET', `/duplicates/${lawKey}`)).json() as any;
    expect(cmp.subject.mode).toBe('merge');
    expect(cmp.fields.find((f: any) => f.name === 'title')).toMatchObject({ mergeable: true, same: false });
    expect(cmp.fields.find((f: any) => f.name === 'state')).toMatchObject({ mergeable: false });

    // Publication rule: the published record cannot be merged into the one awaiting verification.
    const keepL2 = await admin('POST', `/duplicates/${lawKey}/decide`, { decision: 'same', keep: l2, reason: 'Same law, two entries', confirm: true });
    expect(keepL2.status).toBe(409);
    expect((await keepL2.json() as any).error).toBe('publication_mismatch');
    expect((await admin('POST', `/duplicates/${lawKey}/decide`, { decision: 'same', keep: l1, reason: 'Same law' })).status).toBe(400);   // no confirmation
    // Keep the published one, take the other's title.
    const leftIsL1 = cmp.pair.left_id === l1;
    const r = await admin('POST', `/duplicates/${lawKey}/decide`, { decision: 'same', keep: l1, fields: { title: leftIsL1 ? 'right' : 'left' }, reason: 'Same law, two entries', confirm: true });
    expect(r.status).toBe(200);
    expect((await r.json() as any).fields_taken).toEqual(['title']);
    const rows = Object.fromEntries((await ctx.db.query<any>(`SELECT id::text AS id, title, state, merged_into::text AS m FROM intel_records WHERE id::text = ANY($1)`, [[l1, l2]])).rows.map((x) => [x.id, x]));
    expect(rows[l1]).toMatchObject({ title: "Loi sur l'intelligence artificielle", state: 'published', m: null });
    expect(rows[l2]).toMatchObject({ state: 'archived', m: l1 });
    expect((await ctx.db.query(`SELECT 1 FROM dd_redirects WHERE subject_type = 'intel_records' AND from_id = $1 AND to_id = $2`, [l2, l1])).rows.length).toBe(1);
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM rec_versions WHERE subject_type = 'intel_records' AND subject_id = $1 AND pub_state = 'archived'`, [l2])).rows[0].n).toBeGreaterThan(0);
    expect((await ctx.db.query<any>(`SELECT changes FROM rec_versions WHERE subject_type = 'intel_records' AND subject_id = $1 ORDER BY version DESC LIMIT 1`, [l1])).rows[0]).toBeTruthy();
    expect((await ctx.db.query<any>(`SELECT decision, kept_id, merged_id, actor FROM dd_decisions WHERE subject_type = 'intel_records'`)).rows[0]).toMatchObject({ decision: 'same', kept_id: l1, merged_id: l2, actor: 'Test admin' });
    expect((await ctx.db.query(`SELECT 1 FROM admin_audit WHERE action = 'merged two duplicate records'`)).rows.length).toBe(1);
    expect((await ctx.call('GET', `/v1/intel/records/${l2}`)).status).toBe(301);
    expect((await admin('POST', `/duplicates/${lawKey}/decide`, { decision: 'reopen', reason: 'try again' })).status).toBe(409);

    // Incident Map: both published; the kept case gains the other's source, the other is withdrawn and redirects.
    const incKey = await key('im_cases', 'IM-AAAA01', 'IM-AAAA02');
    const ri = await admin('POST', `/duplicates/${incKey}/decide`, { decision: 'same', keep: 'IM-AAAA01', reason: 'One incident reported twice', confirm: true });
    expect(ri.status).toBe(200);
    expect((await ri.json() as any).applied).toMatchObject({ sources_added: 1, losing_case: ['unpublished', 'rejected'] });
    expect((await ctx.db.query<any>(`SELECT state, merged_into FROM im_cases WHERE id = 'IM-AAAA02'`)).rows[0]).toEqual({ state: 'rejected', merged_into: 'IM-AAAA01' });
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM im_sources WHERE case_id = 'IM-AAAA01'`)).rows[0].n).toBe(2);
    expect((await ctx.db.query(`SELECT 1 FROM im_changes WHERE case_id = 'IM-AAAA01' AND change = 'updated'`)).rows.length).toBe(1);
    expect((await ctx.db.query(`SELECT 1 FROM im_changes WHERE case_id = 'IM-AAAA02' AND change = 'withdrawn'`)).rows.length).toBe(1);
    const moved = await ctx.call('GET', '/v1/incidents/cases/IM-AAAA02');
    expect(moved.status).toBe(301);
    expect(await moved.json()).toEqual({ merged_into: 'IM-AAAA01' });

    // Register: both source-level entries stay as published; the pair is recorded as one system.
    const regKey = await key('algo_systems', 'AR-1', 'AR-2');
    expect((await admin('GET', `/duplicates/${regKey}`).then((x) => x.json()) as any).subject.mode).toBe('link_only');
    expect((await admin('POST', `/duplicates/${regKey}/decide`, { decision: 'same', keep: 'AR-1', reason: 'The same system in two registers', confirm: true })).status).toBe(200);
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM algo_systems WHERE hidden_at IS NULL AND withdrawn_at IS NULL`)).rows[0].n).toBe(3);
    expect((await ctx.db.query<any>(`SELECT relation FROM dd_links WHERE subject_type = 'algo_systems'`)).rows).toEqual([{ relation: 'same_system' }]);

    // Observatory pair: different — remembered, never proposed again.
    const obsKey = await key('obs_records', 'EN-00000001', 'EN-00000002');
    expect((await admin('POST', `/duplicates/${obsKey}/decide`, { decision: 'different', reason: 'Two decisions on the same day' })).status).toBe(200);
    // Entities: the company — related; the authority and its abbreviation — the same entity (reversible merge of M1.7).
    const co = await entPair(ctx, 'E-CO-0000000001', 'E-CO-0000000002');
    expect((await admin('POST', `/duplicates/ent-${co.id}/decide`, { decision: 'related', reason: 'Parent and subsidiary' })).status).toBe(200);
    expect((await ctx.db.query(`SELECT 1 FROM dd_links WHERE subject_type = 'ent_entities' AND relation = 'related'`)).rows.length).toBe(1);
    const sbe = await entPair(ctx, 'E-AUTH-000000001', 'E-AUTH-000000002');
    const rs = await admin('POST', `/duplicates/ent-${sbe.id}/decide`, { decision: 'same', keep: 'E-AUTH-000000001', reason: 'Abbreviation of the same board', confirm: true });
    expect(rs.status).toBe(200);
    expect((await ctx.db.query<any>(`SELECT status, merged_into FROM ent_entities WHERE id = 'E-AUTH-000000002'`)).rows[0]).toEqual({ status: 'merged', merged_into: 'E-AUTH-000000001' });

    // The next run keeps every decision; nothing is proposed again.
    const again = await runDedup(ctx.db, { by: 'test' });
    expect(again.datasets.find((d) => d.dataset === 'enforcement')!.decided_kept).toBe(1);
    expect((await pairOf(ctx, 'obs_records', 'EN-00000001', 'EN-00000002')).state).toBe('different');
    expect((await entPair(ctx, 'E-CO-0000000001', 'E-CO-0000000002')).state).toBe('related');
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM dd_candidates WHERE state IN ('open','deferred')`)).rows[0].n).toBe(0);
    // Coverage: nothing unresolved any more (the Register's own flag counts as resolved once a person decided the pair).
    await computeCoverage(ctx.db, 'test');
    expect((await ctx.db.query<any>(`SELECT coalesce(sum(unresolved_duplicates), 0)::int AS n FROM cov_cells`)).rows[0].n).toBe(0);
  });

  it('roles: pairs only of the person\'s datasets; deciding needs that dataset\'s edit right; advisors have no access', async () => {
    const ctx = await setup();
    const { l1, l2 } = await seed(ctx);
    await runDedup(ctx.db, { by: 'test' });
    const lawKey = `rec-${(await pairOf(ctx, 'intel_records', l1, l2)).id}`;
    const incKey = `rec-${(await pairOf(ctx, 'im_cases', 'IM-AAAA01', 'IM-AAAA02')).id}`;
    const analyst = await staffCaller(ctx, 'analyst'), editor = await staffCaller(ctx, 'editor'), advisor = await staffCaller(ctx, 'advisor');
    const ds = async (f: typeof analyst) => ((await (await f('GET', '/duplicates')).json()) as any).datasets;
    expect(await ds(analyst)).not.toContain('law-and-standards');
    expect(await ds(analyst)).toContain('incident-map');
    expect(await ds(editor)).toContain('law-and-standards');
    expect(await ds(editor)).not.toContain('incident-map');
    expect((await analyst('GET', `/duplicates/${lawKey}`)).status).toBe(404);
    expect((await editor('POST', `/duplicates/${incKey}/decide`, { decision: 'different', reason: 'not mine' })).status).toBe(404);
    expect((await advisor('GET', '/duplicates')).status).toBe(403);
    expect((await analyst('POST', '/duplicates/run', {})).status).toBe(403);
  });

  it('the daily run is one job a day on the shared queue', async () => {
    const ctx = await setup();
    await seed(ctx);
    expect((await scheduleDedup(ctx.db)).queued).toBe(true);
    expect((await scheduleDedup(ctx.db)).queued).toBe(false);
    await runRegisteredQueue(ctx.db, {}, { minutes: 1, types: ['dedup_run'] });
    expect((await ctx.db.query<any>(`SELECT status FROM intel_jobs WHERE type = 'dedup_run'`)).rows[0].status).toBe('succeeded');
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM dd_candidates`)).rows[0].n).toBeGreaterThanOrEqual(4);
  });
});
