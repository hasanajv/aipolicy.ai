// Integrated search (/v1/search): grouped results over published public content only, validation, suggestions.
import { describe, it, expect, beforeAll } from 'vitest';
import { setup } from './helpers.js';
import { snippet } from '../src/routes/search.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
let ctx: Ctx;
const get = async (path: string) => { const r = await ctx.call('GET', path); return { status: r.status, headers: r.headers, data: await r.json().catch(() => null) as any }; };
const group = (data: any, type: string) => data.groups.find((g: any) => g.type === type);
const titles = (data: any) => data.groups.flatMap((g: any) => g.items.map((i: any) => i.title));
const ids: Record<string, string> = {};

beforeAll(async () => {
  ctx = await setup();
  const db = ctx.db;
  const one = async (sql: string, params: unknown[] = []) => (await db.query<{ id: string }>(sql, params)).rows[0]!.id;
  await db.query(`UPDATE countries SET slug = 'germany' WHERE code = 'DE'`);
  await db.query(`UPDATE countries SET slug = 'european-union' WHERE code = 'EU'`);

  ids.inst = await one(`INSERT INTO intel_institutions (country, name, type, mandate, state) VALUES ('DE','Federal Network Agency','regulator','Market surveillance authority for transparency duties under the AI Act.','published') RETURNING id`);
  await db.query(`INSERT INTO intel_institutions (country, name, type, mandate, state) VALUES ('DE','Unverified Transparency Office','regulator','Not checked yet.','awaiting_verification')`);

  ids.rec = await one(`INSERT INTO intel_records (kind, subtype, country, title, status, summary, adopted_on, state) VALUES ('legal','law','DE','Algorithmic Transparency Act','adopted',$1,'2026-03-03','published') RETURNING id`,
    ['The Act requires public bodies to publish a register of automated decision systems. '.repeat(6)]);
  await db.query(`INSERT INTO intel_records (kind, subtype, country, title, status, summary, state) VALUES ('legal','law','DE','Draft Transparency Ordinance','proposed','Waiting for an editor.','awaiting_verification')`);
  await db.query(`INSERT INTO intel_records (kind, subtype, country, title, status, summary, state, deleted_at) VALUES ('legal','law','DE','Deleted Transparency Decree','adopted','Removed.','published', now())`);
  await db.query(`INSERT INTO intel_records (kind, subtype, country, title, status, summary, state, merged_into) VALUES ('legal','law','DE','Merged Transparency Statute','adopted','Duplicate.','published', $1)`, [ids.rec]);

  await db.query(`INSERT INTO news_stories (status, slug, headline, dek, body, jurisdictions, published_at) VALUES
    ('published','transparency-rules-agreed','Lawmakers agree transparency rules','Public bodies will list their systems.','The committee voted on Tuesday.','{EU}', now() - interval '1 day'),
    ('awaiting_verification','transparency-leak','Unpublished transparency scoop','Still in review.','Not public.','{EU}', null),
    ('archived','transparency-rejected','Rejected transparency story','No.','No.','{EU}', null)`);

  const edition = async (status: string, number: number | null, headline: string) => {
    const id = await one(`INSERT INTO newsletter_editions (number, status, period_start, period_end, approved_version, distributed_at, created_by) VALUES ($1,$2,'2026-11-02','2026-11-08',1,$3,'x') RETURNING id`, [number, status, status === 'distributed' ? new Date('2026-11-09T08:00:00Z') : null]);
    await db.query(`INSERT INTO newsletter_versions (edition_id, version, content, content_hash, source) VALUES ($1,1,$2,'h','editor')`, [id, JSON.stringify({ headline, intro: 'A week of transparency debates.', sections: [{ id: 'policy', items: [{ text: 'Registers of automated systems.' }] }] })]);
    return id;
  };
  ids.edition = await edition('distributed', 7, 'Transparency moves up the agenda');
  await edition('approved', null, 'Approved but unsent transparency edition');
  await edition('draft', null, 'Draft transparency edition');

  await db.query(`INSERT INTO research_outputs (kind, title, summary, url, published_on, classification, status, created_by) VALUES
    ('dataset','Open dataset on transparency registers','A public dataset.','https://example.org/data','2026-10-01','public','published','x'),
    ('report','Completed transparency review','A finished public review.',null,'2026-09-01','public','completed','x'),
    ('working_paper','Internal transparency draft','Draft findings.',null,'2026-10-01','internal','published','x'),
    ('report','Confidential transparency audit','For the client only.',null,'2026-10-01','confidential','published','x'),
    ('report','Partner transparency briefing','Shared with a partner.',null,'2026-10-01','public_with_approval','completed','x'),
    ('report','Planned transparency study','Not started.',null,null,'public','planned','x'),
    ('publication','Transparency study with a contact','Write to jane.doe@example.org for data.',null,'2026-10-01','public','published','x')`);
  // The research library shows an output only after an admin has published it there (slug + published_at).
  await db.query(`UPDATE research_outputs SET slug = 'open-dataset-on-transparency-registers', published_at = now() WHERE title LIKE 'Open dataset%'`);
  await db.query(`UPDATE research_outputs SET slug = 'completed-transparency-review', published_at = now() WHERE title LIKE 'Completed%'`);
  await db.query(`UPDATE research_outputs SET slug = 'transparency-study-with-a-contact', published_at = now() WHERE title LIKE 'Transparency study with%'`);

  // QA F4/F16: the AI Incident Map and the Algorithm Register, with rows that must never be found.
  await db.query(`INSERT INTO im_cases (id, key, title, summary, country, deployer, state, legal_status, date_key) VALUES
    ('IM-UB0001', 'uber-a', 'Uber drivers dismissed by an algorithm', 'Drivers were removed from the platform by automated decisions.', 'NL', 'Uber B.V.', 'published', 'final_court_ruling', '2021-03-11'),
    ('IM-UB0002', 'uber-b', 'Facial recognition in São Paulo metro', 'A court stopped the use of facial recognition.', 'BR', 'ViaQuatro', 'published', 'final_court_ruling', '2023-05-01'),
    ('IM-UB0003', 'uber-c', 'Uber case still in review', 'Not public.', 'GB', 'Uber London', 'in_review', 'pending_litigation', '2024-01-01')`);
  await db.query(`INSERT INTO algo_snapshots (id, kind, data_as_of) VALUES ('2026-11', 'baseline', now())`);
  await db.query(`INSERT INTO algo_sources (id, name) VALUES ('test-src', 'Test register')`);
  const sys = (id: string, name: string, body: string, extra = '') => db.query(`INSERT INTO algo_systems (id, kind, source_id, source_record_id, entry_url, retrieved_at, jurisdiction, level, public_body, name_original, first_seen, last_seen${extra ? ', ' + extra.split('=')[0] : ''})
    VALUES ($1, 'official_register', 'test-src', $1, 'https://example.org/' || $1, now(), 'CL', 'national', $3, $2, '2026-11', '2026-11'${extra ? ', now()' : ''})`, [id, name, body]);
  await sys('AR-0001', 'Sistema de Atención Ciudadana', 'Servicio Gubernamental de Datos');
  await sys('AR-0002', 'Chatbot Québec Uber-Vérification', 'Municipalité de Québec');
  await sys('AR-0003', 'Uber hidden entry', 'Ministry', 'hidden_at=');
  await sys('AR-0004', 'Uber withdrawn entry', 'Ministry', 'withdrawn_at=');
  await db.query(`INSERT INTO intel_institutions (country, name, type, mandate, state) VALUES ('CL','Consejo Gubernamental de Transformación','regulator','A council.','published')`);
});

describe('integrated search', () => {
  it('returns grouped results across every published type', async () => {
    const r = await get('/v1/search?q=transparency');
    expect(r.status).toBe(200);
    expect(r.headers.get('cache-control')).toBe('public, max-age=60');
    expect(r.data.q).toBe('transparency');
    expect(r.data.groups.map((g: any) => g.type)).toEqual(['record', 'institution', 'country', 'news', 'newsletter', 'research', 'incident', 'algorithm']);
    expect(r.data.counts).toEqual({ record: 1, institution: 1, country: 0, news: 1, newsletter: 1, research: 2, incident: 0, algorithm: 0 });
    expect(r.data.total).toBe(6);

    const rec = group(r.data, 'record').items[0];
    expect(rec).toMatchObject({ type: 'record', id: ids.rec, title: 'Algorithmic Transparency Act', url_path: `/intelligence-hub/record/?id=${ids.rec}`, country: 'DE', country_name: 'Germany', date: '2026-03-03', source_kind: 'original_record' });
    expect(rec.snippet.length).toBeLessThanOrEqual(220);
    expect(rec.snippet.endsWith('…')).toBe(true);
    expect(group(r.data, 'institution').items[0]).toMatchObject({ id: ids.inst, title: 'Federal Network Agency', url_path: `/intelligence-hub/institution/?id=${ids.inst}`, source_kind: 'original_record' });
    expect(group(r.data, 'news').items[0]).toMatchObject({ title: 'Lawmakers agree transparency rules', url_path: '/news/transparency-rules-agreed/', slug: 'transparency-rules-agreed', country: 'EU', source_kind: 'ai_assisted_article' });
    expect(group(r.data, 'newsletter').items[0]).toMatchObject({ id: ids.edition, title: 'Transparency moves up the agenda', url_path: '/newsletter/edition/?n=7', date: '2026-11-09', source_kind: 'newsletter' });
    expect(group(r.data, 'research').items.map((i: any) => i.title).sort()).toEqual(['Completed transparency review', 'Open dataset on transparency registers']);
    expect(group(r.data, 'research').items.find((i: any) => i.title.startsWith('Open'))).toMatchObject({ url_path: '/research/output/?slug=open-dataset-on-transparency-registers', external_url: 'https://example.org/data', date: '2026-10-01', source_kind: 'research' });
  });

  it('never returns unpublished, deleted, merged, unsent, internal or confidential rows', async () => {
    const r = await get('/v1/search?q=transparency&limit=20');
    const all = titles(r.data).join(' | ');
    for (const hidden of ['Draft', 'Deleted', 'Merged', 'Unverified', 'Unpublished', 'Rejected', 'Approved but unsent', 'Internal', 'Confidential', 'Partner', 'Planned', 'with a contact']) expect(all).not.toContain(hidden);
    for (const q of ['confidential', 'internal', 'scoop', 'unsent', 'ordinance', 'unverified']) expect((await get(`/v1/search?q=${q}`)).data.total).toBe(0);
  });

  it('finds countries by name or code, matches word beginnings and short names', async () => {
    const de = await get('/v1/search?q=germany');
    expect(group(de.data, 'country').items[0]).toMatchObject({ id: 'DE', title: 'Germany', url_path: '/intelligence-hub/countries/germany/', source_kind: 'original_record' });
    expect(group((await get('/v1/search?q=de')).data, 'country').items.map((i: any) => i.id)).toContain('DE');
    expect(group((await get('/v1/search?q=algorith%20transp')).data, 'record').count).toBe(1);
    expect(group((await get('/v1/search?q=Network%20Agen')).data, 'institution').count).toBe(1);
    expect((await get(`/v1/search?q=${encodeURIComponent("100%_'; DROP")}`)).status).toBe(200);
    expect((await get('/v1/search?q=%26%26%20!!')).data.total).toBe(0);
  });

  it('filters by type and country, and keeps the counts of the other types', async () => {
    const news = await get('/v1/search?q=transparency&type=news');
    expect(news.data.groups.map((g: any) => g.type)).toEqual(['news']);
    expect(news.data.counts.record).toBe(1);
    const de = await get('/v1/search?q=transparency&country=de');
    expect(de.data.counts).toEqual({ record: 1, institution: 1, country: 0, news: 0, newsletter: 0, research: 0, incident: 0, algorithm: 0 });
    expect((await get('/v1/search?q=transparency&country=EU')).data.counts).toMatchObject({ record: 0, news: 1 });
    expect(group((await get('/v1/search?q=transparency&limit=1')).data, 'research').items).toHaveLength(1);
  });

  it('validates its inputs', async () => {
    for (const bad of ['', '?q=a', `?q=${'x'.repeat(121)}`, '?q=law&type=reports', '?q=law&limit=21', '?q=law&limit=0', '?q=law&country=Germany'])
      expect((await get(`/v1/search${bad}`)).status, bad).toBe(400);
    expect((await get('/v1/search/suggest?q=a')).status).toBe(400);
  });

  it('suggests titles of countries, institutions and published records', async () => {
    const r = await get('/v1/search/suggest?q=ger');
    expect(r.status).toBe(200);
    expect(r.headers.get('cache-control')).toBe('public, max-age=300');
    expect(r.data.items[0]).toEqual({ type: 'country', title: 'Germany', url_path: '/intelligence-hub/countries/germany/' });
    const t = (await get('/v1/search/suggest?q=transparency')).data.items;
    expect(t.map((i: any) => i.title)).toEqual(['Algorithmic Transparency Act']);
    expect((await get('/v1/search/suggest?q=network')).data.items[0]).toMatchObject({ type: 'institution', title: 'Federal Network Agency' });
    expect(t.length).toBeLessThanOrEqual(8);
  });

  it('QA F4/F16: finds published Incident Map cases and visible register entries, by words and word beginnings only', async () => {
    const r = await get('/v1/search?q=Uber');
    expect(r.status).toBe(200);
    expect(group(r.data, 'incident').items.map((i: any) => i.id)).toEqual(['IM-UB0001']);              // not the case in review
    expect(group(r.data, 'incident').items[0]).toMatchObject({ url_path: '/registry/incident-map/case/?id=IM-UB0001', country: 'NL', status_group: 'established', source_kind: 'incident_case' });
    expect(group(r.data, 'incident').items[0].tag).toBeTruthy();
    expect(group(r.data, 'algorithm').items.map((i: any) => i.id)).toEqual(['AR-0002']);                // not hidden, not withdrawn, not "Gubernamental"
    expect(group(r.data, 'algorithm').items[0]).toMatchObject({ url_path: '/intelligence-hub/algorithm-register/system/?id=AR-0002', public_body: 'Municipalité de Québec', source_kind: 'register_entry' });
    // "Uber" is inside "Gubernamental": no institution, no register entry by that body
    expect(group(r.data, 'institution').count).toBe(0);
    expect(titles(r.data).join(' | ')).not.toMatch(/Gubernamental|Atención/);
    // accent-insensitive, word beginnings
    expect(group((await get('/v1/search?q=sao%20paulo')).data, 'incident').items.map((i: any) => i.id)).toEqual(['IM-UB0002']);
    expect(group((await get('/v1/search?q=quebec')).data, 'algorithm').items.map((i: any) => i.id)).toEqual(['AR-0002']);
    expect(group((await get('/v1/search?q=gubern')).data, 'institution').count).toBe(1);               // a word beginning still matches
    expect(group((await get('/v1/search?q=Gubernamental')).data, 'algorithm').items.map((i: any) => i.id)).toEqual(['AR-0001']);
    // type and country filters apply to the new groups as well
    expect(group((await get('/v1/search?q=uber&type=incident&country=GB')).data, 'incident').count).toBe(0);
    expect((await get('/v1/search?q=uber&type=algorithm')).data.groups.map((g: any) => g.type)).toEqual(['algorithm']);
    expect((await get('/v1/search/suggest?q=uber')).data.items.map((i: any) => i.title)).not.toContain('Consejo Gubernamental de Transformación');
  });

  it('is rate limited', async () => {
    const limited = await setup();
    let last = 200;
    for (let i = 0; i < 122; i++) last = (await limited.call('GET', '/v1/search?q=law')).status;
    expect(last).toBe(429);
  });

  it('cuts snippets at a word boundary', () => {
    expect(snippet('Short text.')).toBe('Short text.');
    const s = snippet('word '.repeat(100));
    expect(s.length).toBeLessThanOrEqual(220);
    expect(s).toMatch(/word…$/);
    expect(snippet('**Bold**\n\n# Heading')).toBe('Bold Heading');
  });
});
