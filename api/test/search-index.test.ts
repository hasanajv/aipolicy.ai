// M2.12 — one search index (search_documents) over every public dataset: only published, non-hidden, non-withdrawn
// public records (negative tests per dataset and per internal field), maintained by row triggers and by the
// "search-sync" job (entity aliases, drift) with reconciliation; ranking exact > whole word > prefix (> near spelling,
// only when nothing matches); word beginnings only; aliases find the record; facets and filters by dataset and country.
import { describe, it, expect, beforeAll } from 'vitest';
import { setup, validReport } from './helpers.js';
import { syncSearch } from '../src/modules/search/sync.js';
import { extensions } from '../src/core/extensions.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
let ctx: Ctx;
const get = async (path: string) => { const r = await ctx.call('GET', path); return { status: r.status, data: await r.json().catch(() => null) as any }; };
const group = (d: any, t: string) => d.groups.find((g: any) => g.type === t);
const all = (d: any) => d.groups.flatMap((g: any) => g.items.map((i: any) => `${i.type}:${i.title}`)).join(' | ');
const ids: Record<string, string> = {};
const one = async (sql: string, p: unknown[] = []) => (await ctx.db.query<{ id: string }>(sql, p)).rows[0]!.id;

beforeAll(async () => {
  ctx = await setup();
  const db = ctx.db;
  await db.query(`UPDATE countries SET slug = 'germany' WHERE code = 'DE'`);
  ids.act = await one(`INSERT INTO intel_records (kind, subtype, country, title, original_title, status, summary, state) VALUES ('legal','law','DE','Data Act','Datengesetz','in_force','Rules on data access.','published') RETURNING id::text AS id`);
  ids.actstrat = await one(`INSERT INTO intel_records (kind, subtype, country, title, status, summary, state) VALUES ('policy','action_plan','FR','Data Action Plan','adopted','A plan on data.','published') RETURNING id::text AS id`);
  ids.transp = await one(`INSERT INTO intel_records (kind, subtype, country, title, status, summary, state) VALUES ('legal','law','NL','Algorithmic Transparency Act','adopted','Facts about registers.','published') RETURNING id::text AS id`);
  // Rows that must never be found, each carrying a unique word (in a public field of an unpublished row, or in an internal field).
  await db.query(`INSERT INTO intel_records (kind, subtype, country, title, status, state) VALUES ('legal','law','DE','Zorblaxdraft ordinance','drafted','awaiting_verification')`);
  await db.query(`INSERT INTO intel_institutions (country, name, type, mandate, powers_note, state) VALUES ('DE','Federal Data Office','regulator','Supervises data access.','Internal: quuxpowernote','published')`);
  await db.query(`UPDATE countries SET research_note = 'researchnotewordzz' WHERE code = 'DE'`);
  await db.query(`INSERT INTO news_stories (status, slug, headline, dek, body, jurisdictions, published_at, research_note) VALUES
    ('published','data-act-applies','The Data Act applies','Rules now apply.','Body text.','{DE}', now(), 'newsresearchnotezz'),
    ('awaiting_verification','unpub-flimflam','Flimflamheadline draft','x','x','{DE}', NULL, NULL)`);
  const ed = await one(`INSERT INTO newsletter_editions (number, status, period_start, period_end, approved_version, distributed_at, created_by, editorial_note) VALUES (3,'distributed','2026-11-02','2026-11-08',1, now(),'x','editorialnotezz') RETURNING id::text AS id`);
  await db.query(`INSERT INTO newsletter_versions (edition_id, version, content, content_hash, source) VALUES ($1,1,$2,'h','editor')`, [ed, JSON.stringify({ headline: 'Data week', intro: 'The Data Act.', sections: [{ items: [{ text: 'Nested weeklyitemword.' }] }] })]);
  await db.query(`INSERT INTO research_outputs (kind, title, summary, classification, status, created_by, slug, published_at, countries) VALUES
    ('report','Data access review','A public review.','public','published','x','data-access-review', now(), '{DE}'),
    ('report','Secretresearchword report','Internal.','internal','published','x','secret-r', now(), '{DE}')`);
  await db.query(`INSERT INTO im_cases (id, key, title, summary, country, other_countries, deployer, state, legal_status, date_key, editor_notes, review_note) VALUES
    ('IM-S0001','s1','Welfare data algorithm case','Benefits were stopped.','DE','{AT}','Bundesagentur','published','final_court_ruling','2024-01-01','editornotewordzz','reviewnotewordzz'),
    ('IM-S0002','s2','Gloobcase in review','x','DE','{}','x','in_review','pending_litigation','2024-01-01',NULL,NULL),
    ('IM-S0003','s3','Heldcasewordzz','x','DE','{}','x','in_review','pending_litigation','2024-01-01',NULL,NULL)`);
  await db.query(`UPDATE im_cases SET hold_reason = 'holdreasonwordzz' WHERE id = 'IM-S0003'`);
  await db.query(`INSERT INTO algo_snapshots (id, kind, data_as_of) VALUES ('2026-11', 'baseline', now())`);
  await db.query(`INSERT INTO algo_sources (id, name) VALUES ('s-src', 'Sample register')`);
  const sys = (id: string, name: string, body: string) => db.query(`INSERT INTO algo_systems (id, kind, source_id, source_record_id, entry_url, retrieved_at, jurisdiction, level, public_body, name_original, first_seen, last_seen, internal_note, notes)
    VALUES ($1,'official_register','s-src',$1,'https://example.org/' || $1, now(),'US','national',$3,$2,'2026-11','2026-11','internalnotewordzz','x')`, [id, name, body]);
  await sys('AR-S001', 'Voter roll matching', 'State Board of Elections');
  await sys('AR-S002', 'Hiddensystemword', 'Some agency');
  await sys('AR-S003', 'Withdrawnsystemword', 'Some agency');
  await db.query(`UPDATE algo_systems SET hidden_at = now(), hidden_reason = 'hiddenreasonwordzz' WHERE id = 'AR-S002'`);
  await db.query(`UPDATE algo_systems SET withdrawn_at = now() WHERE id = 'AR-S003'`);
  // A Bias Registry report whose free text carries a unique word: never searchable.
  await ctx.call('POST', '/v2/reports', validReport({ story: 'Registrystorywordzz happened to me, twice in a row.', org: 'Registryorgwordzz GmbH' }));
  // Entities (M1.7): the law's own entity with an abbreviation, a translation of Germany, the Register body's abbreviation.
  await db.query(`INSERT INTO ent_entities (id, type, name, origin, created_by, dataset_ref, notes) VALUES ('E-LAW-T1','LAW','Data Act','intel_records','t','legal:' || $1, 'entitynotewordzz'),
    ('E-CTRY-DE','CTRY','Germany','countries','t',NULL,NULL), ('E-AUTH-SBE','AUTH','State Board of Elections','algo_systems','t',NULL,NULL)`, [ids.act]);
  await db.query(`INSERT INTO ent_aliases (entity_id, alias, kind, source, created_by) VALUES ('E-LAW-T1','Data Act','name','t','t'), ('E-LAW-T1','DA-2026','abbreviation','t','t'),
    ('E-CTRY-DE','Germany','name','t','t'), ('E-CTRY-DE','Deutschland','translation','t','t'), ('E-AUTH-SBE','State Board of Elections','name','t','t'), ('E-AUTH-SBE','SBE','abbreviation','t','t')`);
  await db.query(`INSERT INTO ent_identifiers (scheme, value, entity_id, source, created_by) VALUES ('aipolicy:country','DE','E-CTRY-DE','t','t')`);
  await db.query(`INSERT INTO ent_mentions (entity_id, subject_type, subject_id, field, raw_value, name, role, match, confidence) VALUES ('E-AUTH-SBE','algo_systems','AR-S001','public_body','State Board of Elections','State Board of Elections','public_body','same_name','medium')`);
});

describe('search index: what is in it', () => {
  it('holds only public rows of every dataset, all marked published', async () => {
    const rows = (await ctx.db.query<any>(`SELECT doc_type, count(*)::int AS n FROM search_documents WHERE doc_type <> 'country' GROUP BY 1 ORDER BY 1`)).rows;
    expect(rows).toEqual([{ doc_type: 'algorithm', n: 1 }, { doc_type: 'incident', n: 1 }, { doc_type: 'institution', n: 1 }, { doc_type: 'news', n: 1 }, { doc_type: 'newsletter', n: 1 }, { doc_type: 'record', n: 3 }, { doc_type: 'research', n: 1 }]);
    expect((await ctx.db.query(`SELECT 1 FROM search_documents WHERE pub_state <> 'published'`)).rows).toHaveLength(0);
    await expect(ctx.db.query(`UPDATE search_documents SET pub_state = 'draft' WHERE doc_type = 'news'`)).rejects.toThrow();
  });

  it('never finds Registry reports, internal notes, unpublished or held cases, hidden or withdrawn entries, unpublished records', async () => {
    for (const w of ['Registrystorywordzz', 'Registryorgwordzz', 'editornotewordzz', 'reviewnotewordzz', 'holdreasonwordzz', 'Heldcasewordzz', 'Gloobcase', 'internalnotewordzz', 'hiddenreasonwordzz',
      'Hiddensystemword', 'Withdrawnsystemword', 'Zorblaxdraft', 'quuxpowernote', 'researchnotewordzz', 'newsresearchnotezz', 'Flimflamheadline', 'editorialnotezz', 'Secretresearchword', 'entitynotewordzz']) {
      const r = await get(`/v1/search?q=${w}`);
      expect(r.data.total, w).toBe(0);
      expect((await ctx.db.query(`SELECT 1 FROM search_documents WHERE aip_fold(concat_ws(' ', title, body, summary, array_to_string(aliases, ' '), array_to_string(related, ' '), attrs::text)) LIKE '%' || lower($1) || '%'`, [w])).rows, w).toHaveLength(0);
    }
  });

  it('follows publication, unpublication, hiding and edits through the triggers', async () => {
    expect(group((await get('/v1/search?q=gloobcase')).data, 'incident').count).toBe(0);
    await ctx.db.query(`UPDATE im_cases SET state = 'published' WHERE id = 'IM-S0002'`);
    expect(group((await get('/v1/search?q=gloobcase')).data, 'incident').count).toBe(1);
    await ctx.db.query(`UPDATE im_cases SET state = 'unpublished' WHERE id = 'IM-S0002'`);
    expect(group((await get('/v1/search?q=gloobcase')).data, 'incident').count).toBe(0);
    await ctx.db.query(`UPDATE algo_systems SET hidden_at = NULL WHERE id = 'AR-S002'`);
    expect(group((await get('/v1/search?q=hiddensystemword')).data, 'algorithm').count).toBe(1);
    await ctx.db.query(`UPDATE algo_systems SET hidden_at = now() WHERE id = 'AR-S002'`);
    expect((await get('/v1/search?q=hiddensystemword')).data.total).toBe(0);
    await ctx.db.query(`UPDATE intel_records SET deleted_at = now() WHERE id = $1`, [ids.actstrat]);
    expect(group((await get('/v1/search?q=action%20plan')).data, 'record').count).toBe(0);
    await ctx.db.query(`UPDATE intel_records SET deleted_at = NULL WHERE id = $1`, [ids.actstrat]);
    expect(group((await get('/v1/search?q=action%20plan')).data, 'record').count).toBe(1);
    expect(group((await get('/v1/search?q=weeklyitemword')).data, 'newsletter').count).toBe(1);   // nested text of the approved version
  });
});

describe('search index: matching and ranking', () => {
  it('ranks an exact name first, then word beginnings; never matches inside a word', async () => {
    const r = (await get('/v1/search?q=data%20act')).data;
    expect(group(r, 'record').items.map((i: any) => [i.title, i.match])).toEqual([['Data Act', 'exact'], ['Data Action Plan', 'prefix']]);
    expect(group((await get('/v1/search?q=act')).data, 'record').items.map((i: any) => i.title)).not.toContain('Facts about registers');
    expect(all((await get('/v1/search?q=acts')).data)).not.toMatch(/Facts/);
    expect(group((await get('/v1/search?q=datengesetz')).data, 'record').items[0]).toMatchObject({ id: ids.act, match: 'exact' });   // original-language title
  });

  it('finds a record by its entity alias once search-sync has run; reconciles; a second run changes nothing', async () => {
    expect(group((await get('/v1/search?q=DA-2026')).data, 'record').count).toBe(0);   // aliases arrive with the job
    const r = await syncSearch(ctx.db, 'test');
    expect(r.reconciliation.every((x) => x.ok)).toBe(true);
    expect(r.stats.updated).toBeGreaterThanOrEqual(3);   // the record, Germany, the register entry
    expect(group((await get('/v1/search?q=DA-2026')).data, 'record').items[0]).toMatchObject({ id: ids.act, match: 'exact' });
    expect(group((await get('/v1/search?q=deutschland')).data, 'country').items[0]).toMatchObject({ id: 'DE', match: 'exact' });
    expect(group((await get('/v1/search?q=SBE')).data, 'algorithm').items.map((i: any) => i.id)).toEqual(['AR-S001']);
    const again = await syncSearch(ctx.db, 'test');
    expect(again.stats).toMatchObject({ inserted: 0, updated: 0, deleted: 0 });
    // drift (a row lost, a row that should not be there) is repaired and reported
    await ctx.db.query(`DELETE FROM search_documents WHERE doc_type = 'news'`);
    await ctx.db.query(`INSERT INTO search_documents (doc_type, doc_id, dataset, title, url_path, name_tsv, tsv, content_hash) VALUES ('incident','IM-GHOST','incident-map','Ghost','/x', ''::tsvector, ''::tsvector, 'x')`);
    expect((await syncSearch(ctx.db, 'test')).stats).toMatchObject({ inserted: 1, deleted: 1 });
  });

  it('matches near spellings of names only when nothing else matches', async () => {
    if (!(await extensions(ctx.db)).pg_trgm) return;
    const r = (await get('/v1/search?q=Algoritmic%20Transparancy')).data;
    expect(r.fuzzy).toBe(true);
    expect(group(r, 'record').items[0]).toMatchObject({ id: ids.transp, match: 'fuzzy' });
    expect((await get('/v1/search?q=transparency')).data.fuzzy).toBe(false);
    expect((await get('/v1/search?q=internationalisationzz')).data.total).toBe(0);
  });
});

describe('search index: facets and filters', () => {
  it('filters by dataset and by country (incl. other countries of a case), and returns facets', async () => {
    const r = (await get('/v1/search?q=data')).data;
    expect(r.facets.dataset.find((x: any) => x.id === 'law-and-standards').count).toBe(r.counts.record + r.counts.institution);
    expect(r.facets.country.find((x: any) => x.code === 'DE')).toMatchObject({ name: 'Germany' });
    const ds = (await get('/v1/search?q=data&dataset=incident-map')).data;
    expect(ds.groups.map((g: any) => g.type)).toEqual(['incident']);
    expect(ds.counts.record).toBe(r.counts.record);   // counts of the other types stay complete
    expect(group((await get('/v1/search?q=welfare&country=AT')).data, 'incident').count).toBe(1);
    expect(group((await get('/v1/search?q=data%20access&country=DE')).data, 'research').count).toBe(1);
    expect((await get('/v1/search?q=data&dataset=reports')).status).toBe(400);
  });
});
