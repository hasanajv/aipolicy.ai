// aipolicy 2.0 WP2.3 — global search (docs/SEARCH.md §9): one registry of search sources (migration 281), every public
// type in one ranked list with filters (arm, database, country, region, type, date range, evidence class), facets with
// counts, pagination, highlighting and related records from the knowledge graph; graph entities as a source (282);
// incremental refresh on publish/unpublish through the registry and a full rebuild that changes nothing a second time;
// never an AI call; a new source registers itself with one line.
import { describe, it, expect, beforeAll } from 'vitest';
import { setup, validReport } from './helpers.js';
import type { Ai } from '../src/ai/llm.js';
import { syncSearch } from '../src/modules/search/sync.js';
import { syncGraph } from '../src/modules/knowledge/graph.js';
import { knowledgeVocabularies } from '../src/jobs/knowledge-sync.js';
import { highlightOf, markWords, passage, queryWords } from '../src/modules/search/highlight.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
let ctx: Ctx;
let aiCalls = 0;
const get = async (path: string) => { const r = await ctx.call('GET', path); return { status: r.status, data: await r.json().catch(() => null) as any }; };
const list = async (qs: string) => (await get(`/v1/search?layout=list&${qs}`)).data;
const keys = (d: any) => d.results.map((r: any) => `${r.type}:${r.id}`);
let law = '', inst = '', admin = '';

beforeAll(async () => {
  const counting: Ai = {
    status: () => ({ enabled: true, providers: [] }),
    json: async () => { aiCalls++; throw new Error('no AI in search'); },
    embed: async ({ texts }) => { aiCalls++; return { model: 'x', vectors: texts.map(() => [1, 0]) }; },
  };
  ctx = await setup({}, { ai: counting });
  const db = ctx.db;
  await db.query(`UPDATE countries SET slug = 'netherlands' WHERE code = 'NL'`);
  for (const [id, code, name] of [['E-CTRY-00000000A1', 'NL', 'Netherlands'], ['E-CTRY-00000000A2', 'DE', 'Germany']] as const) {
    await db.query(`INSERT INTO ent_entities (id, type, name, country, status, confidence, origin, created_by) VALUES ($1,'CTRY',$2,$3,'active','high','countries','test')`, [id, name, code]);
    await db.query(`INSERT INTO ent_identifiers (scheme, value, entity_id, source, created_by) VALUES ('aipolicy:country',$1,$2,'countries.code','test')`, [code, id]);
  }
  admin = (await db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ('gs@staff.test','Seed Person','admin','x',false) RETURNING id`)).rows[0]!.id;
  inst = (await db.query<{ id: string }>(`INSERT INTO intel_institutions (country, name, type, mandate, state, supervisory_powers) VALUES ('NL','Parking Data Authority','other','Supervises parking scanners.','published','yes') RETURNING id::text AS id`)).rows[0]!.id;
  law = (await db.query<{ id: string }>(`INSERT INTO intel_records (kind, subtype, country, title, summary, state, published_at, adopted_on, official_url, evidence_grade, institution_id, verification_outcome)
    VALUES ('legal','law','NL','Parking scanner act','Rules for <b>scanner</b> cars in Dutch cities.','published', now(), '2024-03-01','https://wetten.example.org/act-1','A',$1,'verified_primary') RETURNING id::text AS id`, [inst])).rows[0]!.id;
  await db.query(`INSERT INTO intel_records (kind, subtype, country, title, summary, state, adopted_on) VALUES ('legal','law','DE','Scanner ordinance draft','Not public.','awaiting_verification','2025-01-01')`);
  await db.query(`INSERT INTO im_cases (id, key, title, summary, country, state, harm_types, evidence_grade, date_key) VALUES ('IM-AAAAAA','k1','Parking scanner fined','A municipality was fined for its scanner cars.','NL','in_review', ARRAY['discrimination'], 'A', '2025-03')`);
  await db.query(`UPDATE im_cases SET state = 'published', published_at = now(), first_published_at = now(), published_by = 'Test' WHERE id = 'IM-AAAAAA'`);
  await db.query(`INSERT INTO im_sources (case_id, position, url, title, type, quote) VALUES ('IM-AAAAAA',0,'https://dpa.example.org/d1','Decision 1','regulator_decision','A fine.')`);
  await db.query(`INSERT INTO algo_snapshots (id, kind, data_as_of) VALUES ('s1','baseline', now())`);
  await db.query(`INSERT INTO algo_sources (id, name, kind, url, ingested, refresh_mode) VALUES ('nl-a','Sample register A','official_register','https://a.example.org',true,'automatic')`);
  await db.query(`INSERT INTO algo_systems (id, kind, source_id, source_record_id, entry_url, retrieved_at, jurisdiction, level, public_body, developer, name_original, description_original, first_seen, last_seen, technology, technology_basis)
      VALUES ('AR-1','system','nl-a','AR-1','https://a.example.org/e#AR-1', now(),'NL','local','Gemeente Voorbeeld','Sample Vendor BV','Parking scanner','Cars with cameras scan number plates.','s1','s1','machine_learning','source_field')`);
  await db.query(`INSERT INTO ent_entities (id, type, name, country, status, origin, created_by) VALUES ('E-AUTH-000000000A','AUTH','Gemeente Voorbeeld','NL','candidate','algo_systems','test')`);
  await db.query(`INSERT INTO ent_aliases (entity_id, alias, kind, source, created_by) VALUES ('E-AUTH-000000000A','Gemeente Voorbeeld','name','t','t'), ('E-AUTH-000000000A','Voorbeeldstad','translation','t','t')`);
  await db.query(`INSERT INTO ent_mentions (entity_id, subject_type, subject_id, field, raw_value, name, role, match, confidence) VALUES
    ('E-AUTH-000000000A','algo_systems','AR-1','public_body','Gemeente Voorbeeld','Gemeente Voorbeeld','public_body','same_name','medium')`);
  // A published enforcement record (database on the shared scaffold) compiled from the case.
  await db.query(`INSERT INTO obs_records (id, dataset, record_type, key, title, summary, country, year, date_key, state, origin, origin_ref, created_by, created_by_kind, approved_by_staff, published_by_staff, approved_at, published_at, first_published_at)
    VALUES ('EN-0000000A','enforcement','enf_actions','EN-0000000A','Parking scanner fine upheld','The authority fined the municipality.','NL',2025,'2025-06-01','published','seed:incident-map','IM-AAAAAA','Test','person',$1,$1,now(),now(),now())`, [admin]);
  await db.query(`INSERT INTO enf_actions (id) VALUES ('EN-0000000A')`);
  await db.query(`INSERT INTO obs_sources (record_id, position, url, quote, supports, source_type, role, added_by) VALUES ('EN-0000000A',0,'https://dpa.example.org/d1','The authority fined the municipality.','The decision','official_decision','establishes_status','Test')`);
  await db.query(`INSERT INTO news_stories (status, slug, headline, dek, body, jurisdictions, published_at) VALUES ('published','scanner-cars','Scanner cars under scrutiny','Cities review their parking scanners.','Body.','{NL}', '2026-02-01T10:00:00Z')`);
  // A Bias Registry report with the same words: never searchable.
  await ctx.call('POST', '/v2/reports', validReport({ story: 'A parking scanner registrywordqq flagged me twice.', org: 'Scanner Registryorg GmbH' }));
  await syncGraph(db, { by: 'test', vocabularies: knowledgeVocabularies() });
  await syncSearch(db);
});

describe('global search: sources and the registry', () => {
  it('lists the registered sources with their arm; the Bias Registry is never a source', async () => {
    const r = (await get('/v1/search/sources')).data;
    const types = r.sources.map((s: any) => s.type);
    expect(types).toEqual(expect.arrayContaining(['record', 'institution', 'country', 'news', 'newsletter', 'research', 'incident', 'algorithm', 'enforcement', 'impact-assessments',
      'evaluations', 'standards-implementation', 'accountability', 'governance-implementation', 'ai-models', 'research-publications', 'entity']));
    expect(r.sources.find((s: any) => s.type === 'news').arm).toBe('news-publications');
    expect(r.sources.find((s: any) => s.type === 'ai-models').arm).toBe('observatories');
    expect(r.sources.find((s: any) => s.type === 'entity').arm).toBeNull();
    expect(JSON.stringify(r)).not.toMatch(/bias|registry-report/i);
    expect(r.evidence_classes).toContain('not_classified');
    for (const w of ['registrywordqq', 'Registryorg']) expect((await list(`q=${w}`)).total, w).toBe(0);
  });

  it('a new source registers itself with one line, is indexed by its triggers and reconciled by the rebuild', async () => {
    const db = ctx.db;
    await db.exec(`CREATE TABLE gs_demo (id text PRIMARY KEY, name text NOT NULL, public boolean NOT NULL DEFAULT false);
      CREATE VIEW gs_demo_search_source AS SELECT 'demo-items'::text AS doc_type, id AS doc_id, 'demo'::text AS dataset, name AS title, NULL::text AS title_original, NULL::text AS title_en,
        '{}'::text[] AS aliases, '{}'::text[] AS related, '{}'::text[] AS ids, NULL::text AS body, NULL::text AS summary, NULL::text AS country, '{}'::text[] AS countries, NULL::text AS date,
        '/demo/' || id AS url_path, '{}'::jsonb AS attrs FROM gs_demo WHERE public;
      CREATE TRIGGER gs_demo_search AFTER INSERT OR UPDATE OR DELETE ON gs_demo FOR EACH ROW EXECUTE FUNCTION aip_search_trigger('demo-items', 'id');`);
    await db.query(`SELECT aip_search_register('demo-items', 'gs_demo_search_source', 'demo', 'analysis', NULL)`);
    await db.query(`INSERT INTO gs_demo (id, name, public) VALUES ('d1', 'Zebracrossing monitor', true), ('d2', 'Zebracrossing draft', false)`);
    expect(keys(await list('q=zebracrossing'))).toEqual(['demo-items:d1']);
    await db.query(`UPDATE gs_demo SET public = true WHERE id = 'd2'`);
    expect((await list('q=zebracrossing&arm=analysis')).total).toBe(2);
    await db.query(`UPDATE gs_demo SET public = false`);
    expect((await list('q=zebracrossing')).total).toBe(0);
    const s = await syncSearch(db);
    expect(s.reconciliation.every((x) => x.ok)).toBe(true);
    expect(s.stats.by_type['demo-items']).toBe(0);
    // Unregistering removes its documents.
    await db.query(`UPDATE gs_demo SET public = true WHERE id = 'd1'`);
    await db.query(`DELETE FROM search_sources WHERE doc_type = 'demo-items'`);
    await db.query(`SELECT aip_search_rebuild_union()`);
    expect((await db.query(`SELECT 1 FROM search_documents WHERE doc_type = 'demo-items'`)).rows).toHaveLength(0);
    await db.exec(`DROP TRIGGER gs_demo_search ON gs_demo; DROP VIEW gs_demo_search_source; DROP TABLE gs_demo`);
  });
});

describe('global search: one ranked list with filters, facets, pagination, highlighting', () => {
  it('finds every public type with arm, dataset, regions and evidence class; drafts never', async () => {
    const d = await list('q=scanner');
    expect(keys(d)).toEqual(expect.arrayContaining([`record:${law}`, 'incident:IM-AAAAAA', 'algorithm:AR-1', 'enforcement:EN-0000000A', `institution:${inst}`, expect.stringMatching(/^news:/)]));
    expect(JSON.stringify(d)).not.toContain('Scanner ordinance draft');
    const rec = d.results.find((r: any) => r.type === 'record');
    expect(rec).toMatchObject({ dataset: 'law-and-standards', arm: 'databases', regions: ['Europe'], evidence_class: 'official_unverified', record_key: `intel_records:${law}` });
    expect(d.results.find((r: any) => r.type === 'news')).toMatchObject({ arm: 'news-publications', evidence_class: null });
    expect(d.results.find((r: any) => r.type === 'enforcement')).toMatchObject({ arm: 'databases', source_kind: 'original_record', url_path: expect.stringContaining('EN-0000000A') });
    // Ranking: exact name before whole words before word beginnings; deterministic.
    const exact = await list('q=parking%20scanner');
    expect(exact.results[0]).toMatchObject({ type: 'algorithm', match: 'exact' });
    expect(keys(await list('q=parking%20scanner'))).toEqual(keys(exact));
  });

  it('filters by arm, database, type, country, region, evidence class and date range; facets count with the other filters', async () => {
    expect(keys(await list('q=scanner&arm=news-publications'))).toEqual([expect.stringMatching(/^news:/)]);
    expect(keys(await list('q=scanner&dataset=incident-map,enforcement')).sort()).toEqual(['enforcement:EN-0000000A', 'incident:IM-AAAAAA']);
    expect(keys(await list('q=scanner&types=algorithm'))).toEqual(['algorithm:AR-1']);
    expect((await list('q=scanner&country=DE')).total).toBe(0);
    expect((await list('q=scanner&region=Europe')).total).toBe((await list('q=scanner')).total);
    expect((await list('q=scanner&region=Africa')).total).toBe(0);
    expect(keys(await list('q=scanner&evidence_class=official_unverified')).every((k: string) => !k.startsWith('news:'))).toBe(true);
    // Date range: a case dated by month overlaps a range that starts inside that month.
    expect(keys(await list('q=scanner&from=2025-03-15&to=2025-12-31')).sort()).toEqual(['enforcement:EN-0000000A', 'incident:IM-AAAAAA']);
    expect(keys(await list('q=scanner&from=2026')).sort()).toEqual([expect.stringMatching(/^news:/)]);
    const f = await list('q=scanner&arm=news-publications');
    expect(f.facets.arm.find((x: any) => x.arm === 'databases').count).toBeGreaterThan(3);   // other arms still counted
    expect(f.facets.dataset).toEqual([{ id: 'news', count: 1 }]);
    expect(f.facets.region).toEqual([{ region: 'Europe', count: 1 }]);
    expect(f.facets.country).toEqual([{ code: 'NL', name: 'Netherlands', count: 1 }]);
    const all = await list('q=scanner');
    expect(all.facets.evidence_class.reduce((n: number, x: any) => n + x.count, 0)).toBeLessThan(all.total);   // news has no evidence class
    expect(all.facets.year.map((y: any) => y.year)).toEqual(expect.arrayContaining([2024, 2025, 2026]));
    for (const bad of ['q=scanner&arm=bias', 'q=scanner&dataset=bias-registry', 'q=scanner&types=reports', 'q=scanner&from=yesterday', 'q=scanner&page_size=51', 'q=scanner&country=Netherlands'])
      expect((await get(`/v1/search?layout=list&${bad}`)).status, bad).toBe(400);
  });

  it('paginates: pages do not overlap and together give every result once', async () => {
    const all = await list('q=scanner&page_size=50');
    const p1 = await list('q=scanner&page_size=2&page=1'), p2 = await list('q=scanner&page_size=2&page=2');
    expect(p1).toMatchObject({ total: all.total, page: 1, page_size: 2, pages: Math.ceil(all.total / 2) });
    expect([...keys(p1), ...keys(p2)]).toEqual(keys(all).slice(0, 4));
    const far = await list('q=scanner&page=99');
    expect(far).toMatchObject({ total: all.total, results: [] });
  });

  it('highlights matching words (HTML escaped, word beginnings only)', async () => {
    const rec = (await list('q=scanner')).results.find((r: any) => r.type === 'record');
    expect(rec.highlight.title).toBe('Parking <mark>scanner</mark> act');
    expect(rec.highlight.snippet).toBe('Rules for &lt;b <mark>scanner</mark>&lt;/b cars in Dutch cities.');   // markdown characters removed, as in the plain snippet
    expect(markWords('São Paulo Facts', queryWords('sao act'))).toBe('<mark>São</mark> Paulo Facts');
    expect(markWords('Straße', queryWords('strasse'))).toBe('<mark>Straße</mark>');
    const long = 'x '.repeat(300) + 'the scanner appears here ' + 'y '.repeat(300);
    const p = passage([null, long], queryWords('scanner'))!;
    expect(p.length).toBeLessThanOrEqual(222);
    expect(p).toMatch(/^….*scanner.*…$/);
    expect(highlightOf('A', ['nothing here'], 'fallback', queryWords('zz')).snippet).toBe('fallback');
  });
});

describe('global search: related records and graph entities', () => {
  it('each hit carries its public neighbours in the graph, with relation and address; never a proposal or a private record', async () => {
    const d = await list('q=parking%20scanner');
    const entry = d.results.find((r: any) => r.type === 'algorithm');
    expect(entry.related.graph).toBe('/v1/graph/records/algo_systems/AR-1');
    const rel = entry.related.items.map((i: any) => `${i.relation}:${i.type}:${i.id}`);
    expect(rel).toEqual(expect.arrayContaining(['USES:ent_entities:E-AUTH-000000000A', 'APPLIES_IN:ent_entities:E-CTRY-00000000A1']));
    // Countries come last and carry the country profile's address.
    const nl = entry.related.items.find((i: any) => i.id === 'E-CTRY-00000000A1');
    expect(nl).toMatchObject({ kind: 'entity', url_path: '/intelligence-hub/countries/netherlands/' });
    expect(entry.related.items[entry.related.items.length - 1].id).toBe('E-CTRY-00000000A1');
    const enf = d.results.find((r: any) => r.type === 'enforcement');
    expect(enf.related.items.find((i: any) => i.relation === 'DERIVED_FROM')).toMatchObject({ kind: 'record', type: 'im_cases', id: 'IM-AAAAAA', url_path: '/registry/incident-map/case/?id=IM-AAAAAA' });
    // Grouped layout: off unless asked.
    const g = (await get('/v1/search?q=parking%20scanner')).data;
    expect(g.groups.flatMap((x: any) => x.items).some((i: any) => 'related' in i)).toBe(false);
    const g1 = (await get('/v1/search?q=parking%20scanner&related=1')).data;
    expect(g1.groups.find((x: any) => x.type === 'algorithm').items[0].related.total).toBeGreaterThan(0);
  });

  it('public graph entities are a source (by name and other names); a merged or rejected entity leaves at once', async () => {
    const d = await list('q=voorbeeldstad&types=entity');
    expect(d.results).toHaveLength(1);
    expect(d.results[0]).toMatchObject({ type: 'entity', id: 'E-AUTH-000000000A', title: 'Gemeente Voorbeeld', source_kind: 'graph_entity', url_path: '/v1/graph/entities/E-AUTH-000000000A', arm: null });
    expect(d.results[0].related.items.map((i: any) => i.id)).toContain('AR-1');
    // Country entities are not duplicated (the country profiles are the country results).
    expect((await list('q=netherlands&types=entity')).total).toBe(0);
    await ctx.db.query(`UPDATE ent_entities SET status = 'rejected' WHERE id = 'E-AUTH-000000000A'`);
    expect((await list('q=voorbeeldstad&types=entity')).total).toBe(0);
    await ctx.db.query(`UPDATE ent_entities SET status = 'candidate' WHERE id = 'E-AUTH-000000000A'`);
    expect((await list('q=voorbeeldstad&types=entity')).total).toBe(1);
  });
});

describe('global search: refresh and cost', () => {
  it('publish and unpublish refresh the one document with its new columns; a full rebuild then changes nothing', async () => {
    await ctx.db.query(`UPDATE im_cases SET state = 'in_review' WHERE id = 'IM-AAAAAA'`);
    expect(keys(await list('q=scanner')).includes('incident:IM-AAAAAA')).toBe(false);
    await ctx.db.query(`UPDATE im_cases SET state = 'published' WHERE id = 'IM-AAAAAA'`);
    const c = (await list('q=scanner&types=incident')).results[0];
    expect(c).toMatchObject({ id: 'IM-AAAAAA', arm: 'databases', evidence_class: 'official_unverified', date: '2025-03' });
    await ctx.db.query(`UPDATE obs_records SET state = 'unpublished' WHERE id = 'EN-0000000A'`);
    expect((await list('q=scanner&types=enforcement')).total).toBe(0);
    await ctx.db.query(`UPDATE obs_records SET state = 'published' WHERE id = 'EN-0000000A'`);
    // A database not listed publicly is not searchable, whatever the state of its records.
    await ctx.db.query(`UPDATE ds_datasets SET public = false WHERE id = 'enforcement'`);
    await syncSearch(ctx.db);
    expect((await list('q=scanner&types=enforcement')).total).toBe(0);
    await ctx.db.query(`UPDATE ds_datasets SET public = true WHERE id = 'enforcement'`);
    const first = await syncSearch(ctx.db);
    expect(first.reconciliation.every((x) => x.ok)).toBe(true);
    expect(first.stats.by_type.enforcement).toBe(1);
    const second = await syncSearch(ctx.db);
    expect(second.stats).toMatchObject({ inserted: 0, updated: 0, deleted: 0 });
  });

  it('makes no AI call, in either layout, with or without related records', async () => {
    const before = aiCalls;
    await list('q=scanner');
    await get('/v1/search?q=scanner&related=1');
    await get('/v1/search/suggest?q=scan');
    await list('q=scannr');   // near spelling fallback
    expect(aiCalls).toBe(before);
    expect(aiCalls).toBe(0);
  });

  it('is documented in the OpenAPI description', async () => {
    const doc = (await get('/v1/openapi.json')).data;
    const params = doc.paths['/v1/search'].get.parameters.map((p: any) => p.name);
    expect(params).toEqual(expect.arrayContaining(['q', 'layout', 'arm', 'dataset', 'types', 'country', 'region', 'evidence_class', 'from', 'to', 'page', 'page_size', 'related', 'groups']));
    expect(doc.paths['/v1/search/sources']).toBeTruthy();
  });
});
