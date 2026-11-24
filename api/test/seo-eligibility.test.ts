// SEO programme WP-2 (docs/SEO-ARCHITECTURE.md §2.2, §2.4): indexing eligibility per dataset, the SEO feed for the
// website build, the Law & Standards public key (migration 240), the rebuild throttle (D3) and IndexNow (D6).
// Runs on both engines (PGlite and `npm run test:pg`).
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { buildManifest, MIN, type EligibilityContext, type SeoManifest } from '../src/modules/seo/eligibility.js';
import { seoContext } from '../src/seo-context.js';
import { REQUIRED_FIELDS, positionRequired, SECTORS, SYSTEM_TYPES, AI_INVOLVED, HARM_TYPES, statusGroupOf } from '../src/incidents/constants.js';
import { maybeRebuildSite, requestSiteRebuild } from '../src/modules/publishing/rebuild.js';
import { notifyIndexNow, sitemapDiff } from '../src/modules/seo/indexnow.js';
import type { Db } from '../src/db.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
const ctxOf = (holds: EligibilityContext['lawAuditHolds'] = []): EligibilityContext => ({ incidentRequired: REQUIRED_FIELDS, positionRequired: (g) => positionRequired(g), lawAuditHolds: holds });
const LONG = (n: number, word = 'documented') => Array.from({ length: Math.ceil(n / (word.length + 1)) + 1 }, () => word).join(' ').slice(0, n);
const ids = (m: SeoManifest, ds: string, which: 'eligible' | 'noindex') => m.datasets[ds]![which].map((i) => i.id).sort();
const reasonsOf = (m: SeoManifest, ds: string, id: string) => m.datasets[ds]!.noindex.find((i) => i.id === id)?.reasons ?? null;
const listed = (m: SeoManifest, ds: string, id: string) => [...m.datasets[ds]!.eligible, ...m.datasets[ds]!.noindex].some((i) => i.id === id);

async function incident(db: Db, id: string, o: Record<string, unknown> = {}) {
  const legal = (o.legal_status as string) ?? 'final_court_ruling';
  const c: Record<string, unknown> = {
    id, key: `seo-${id}`, title: `Sample case ${id}`, summary: LONG(200), what_the_system_did: LONG(150), country: 'NL', date_start: '2020-01-01', date_key: '2020-01-01', year: 2020,
    sector: Object.keys(SECTORS)[0], system_type: Object.keys(SYSTEM_TYPES)[0], ai_involved: Object.keys(AI_INVOLVED)[0], deployer: 'Sample public body', deployer_type: 'public_body',
    legal_status: legal, status_as_of: '2024-01-01', evidence_grade: 'A', harm_types: [Object.keys(HARM_TYPES)[0]],
    state: 'published', published_at: new Date('2026-01-02T00:00:00Z'), first_published_at: new Date('2026-01-02T00:00:00Z'), ...o,
  };
  const sources = c._sources ?? 1; delete c._sources;
  const k = Object.keys(c);
  await db.query(`INSERT INTO im_cases (${k.join(', ')}) VALUES (${k.map((_, i) => `$${i + 1}`).join(', ')})`, k.map((x) => c[x]));
  for (let i = 0; i < (sources as number); i++) await db.query(`INSERT INTO im_sources (case_id, position, url) VALUES ($1, $2, $3)`, [id, i, `https://example.org/${id.toLowerCase()}/${i}`]);
}
async function law(db: Db, title: string, o: Record<string, unknown> = {}) {
  const r: Record<string, unknown> = { kind: 'legal', subtype: 'law', country: 'FR', title, status: 'in_force', summary: LONG(160), official_url: 'https://example.org/law', state: 'published',
    verification_outcome: 'verified_primary', published_at: new Date('2026-02-01T00:00:00Z'), ...o };
  const k = Object.keys(r);
  return (await db.query<{ id: string; public_key: string | null }>(`INSERT INTO intel_records (${k.join(', ')}) VALUES (${k.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING id::text AS id, public_key`, k.map((x) => r[x]))).rows[0]!;
}
async function enforcement(db: Db, id: string, o: { state?: string; filled?: boolean; summary?: string } = {}) {
  const staff = (await db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,'Seed Editor','editor','x',false) RETURNING id`, [`seo-${id.toLowerCase()}@staff.test`])).rows[0]!.id;
  await db.query(`INSERT INTO obs_records (id, dataset, record_type, key, title, summary, country, date_key, year, state, origin, created_by, created_by_kind, approved_by_staff, published_by_staff, approved_at, published_at, first_published_at)
    VALUES ($1,'enforcement','enf_actions',$2,$3,$4,'IE','2025-03-01',2025,$5,'manual','test','person', $6, $6, now(), now(), now())`, [id, `manual:${id}`, `Sample enforcement action ${id}`, o.summary ?? LONG(160), o.state ?? 'published', staff]);
  if (o.filled === false) await db.query(`INSERT INTO enf_actions (id) VALUES ($1)`, [id]);
  else await db.query(`INSERT INTO enf_actions (id, action_type, procedural_status, finding, authority_name, respondent_name, ai_system_name, alleged_violation, outcome, remedy, appeal_note, case_reference, respondent_position)
    VALUES ($1,'regulatory','investigation','none','Sample authority','Sample respondent','Sample system','Sample violation','Sample outcome','Sample remedy','Sample note','REF-1','Sample position')`, [id]);
  await db.query(`INSERT INTO obs_sources (record_id, position, url, added_by) VALUES ($1, 0, 'https://example.org/decision', 'test')`, [id]);
}

describe('SEO eligibility: Incident Map', () => {
  it('eligible, thin, no source, no position, held, duplicate, merged and unpublished cases', async () => {
    const { db } = await setup();
    await incident(db, 'IM-E00001');
    await incident(db, 'IM-E00002', { summary: 'Short.', what_the_system_did: 'Short too.' });            // thin
    await incident(db, 'IM-E00003', { _sources: 0 });                                                 // no source address
    await incident(db, 'IM-E00004', { legal_status: 'pending_court_case', subject_position: null });  // pending, no position
    await incident(db, 'IM-E00005', { hold_reason: 'Appeal outcome not retrievable' });               // held
    await incident(db, 'IM-E00006', { title: 'Sample case IM-E00001', first_published_at: new Date('2026-03-01T00:00:00Z') });  // duplicate of 00001
    await incident(db, 'IM-E00007', { state: 'unpublished' });                                        // unpublished
    await incident(db, 'IM-E00008', { state: 'unpublished', merged_into: 'IM-E00001' });                   // merged
    const m = await buildManifest(db, ctxOf());
    expect(ids(m, 'incident-map', 'eligible')).toEqual(['IM-E00001']);
    expect(reasonsOf(m, 'incident-map', 'IM-E00002')).toEqual(['short_text']);
    expect(reasonsOf(m, 'incident-map', 'IM-E00003')).toEqual(['no_source_url']);
    if (positionRequired(statusGroupOf('pending_court_case'))) expect(reasonsOf(m, 'incident-map', 'IM-E00004')).toContain('no_subject_position');
    expect(reasonsOf(m, 'incident-map', 'IM-E00005')).toEqual(['held']);
    expect(reasonsOf(m, 'incident-map', 'IM-E00006')).toEqual(['possible_duplicate_of:IM-E00001']);
    expect(listed(m, 'incident-map', 'IM-E00007')).toBe(false);
    expect(listed(m, 'incident-map', 'IM-E00008')).toBe(false);
    expect(m.datasets['incident-map']!.merged).toEqual([{ from_id: 'IM-E00008', from_key: 'im-e00008', to_id: 'IM-E00001', to_key: 'im-e00001' }]);
    expect(m.datasets['incident-map']!.eligible[0]).toMatchObject({ key: 'im-e00001', lastmod: '2026-01-02T00:00:00.000Z' });
    expect(MIN.incidentText).toBe(300);
  });
  it('the route context is the Incident Map\'s own rules', () => {
    const c = seoContext();
    expect(c.incidentRequired).toBe(REQUIRED_FIELDS);
    for (const g of ['established', 'not_upheld', 'pending', null]) expect(c.positionRequired(g)).toBe(positionRequired(g));
    expect(Array.isArray(c.lawAuditHolds)).toBe(true);
  });
});

describe('SEO eligibility: Law & Standards and its public key', () => {
  it('verified records are eligible; unverified, short, held by the audit, duplicate, merged and unpublished are not', async () => {
    const { db } = await setup();
    const a = await law(db, 'Sample Act on Algorithms');
    const b = await law(db, 'Sample Decree on Data', { verification_outcome: 'partially_verified' });
    const c = await law(db, 'Sample Order', { summary: 'Too short.' });
    const d = await law(db, 'Sample Act on Algorithms', { published_at: new Date('2026-03-01T00:00:00Z') });   // duplicate of a
    const e = await law(db, 'Sample Draft', { state: 'awaiting_verification' });
    const f = await law(db, 'Sample Held Law');
    const g = await law(db, 'Sample Merged Law', { state: 'archived', merged_into: a.id, published_at: null });
    const h = await law(db, 'Sample Deleted Law', { deleted_at: new Date() });
    const m = await buildManifest(db, ctxOf([{ country: 'FR', title: 'Sample Held Law', target_type: 'record' }]));
    expect(ids(m, 'law-and-standards', 'eligible')).toEqual([a.id]);
    expect(reasonsOf(m, 'law-and-standards', b.id)).toEqual(['not_verified']);
    expect(reasonsOf(m, 'law-and-standards', c.id)).toEqual(['short_summary']);
    expect(reasonsOf(m, 'law-and-standards', d.id)).toEqual([`possible_duplicate_of:${a.id}`]);
    for (const x of [e, f, g, h]) expect(listed(m, 'law-and-standards', x.id)).toBe(false);
    const key = m.datasets['law-and-standards']!.eligible[0]!.key;
    expect(key).toBe('sample-act-on-algorithms-fr');
    expect(m.datasets['law-and-standards']!.merged).toEqual([{ from_id: g.id, from_key: g.id, to_id: a.id, to_key: key }]);
  });

  it('a key is given at first publication, unique, never taken away, and a hand change leaves one redirect hop', async () => {
    const { db } = await setup();
    const a = await law(db, 'Loi sur l’IA — Été', { country: 'FR' });
    expect(a.public_key).toBe('loi-sur-l-ia-ete-fr');
    const b = await law(db, 'Loi sur l’IA — Été', { country: 'FR' });
    expect(b.public_key).toBe('loi-sur-l-ia-ete-fr-2');
    const draft = await law(db, 'Sample Draft Bill', { state: 'awaiting_verification' });
    expect(draft.public_key).toBeNull();
    await db.query(`UPDATE intel_records SET state = 'published' WHERE id = $1`, [draft.id]);
    const key = async (id: string) => (await db.query<{ k: string }>(`SELECT public_key AS k FROM intel_records WHERE id = $1`, [id])).rows[0]!.k;
    expect(await key(draft.id)).toBe('sample-draft-bill-fr');
    await db.query(`UPDATE intel_records SET public_key = NULL WHERE id = $1`, [a.id]);
    expect(await key(a.id)).toBe('loi-sur-l-ia-ete-fr');
    await db.query(`UPDATE intel_records SET public_key = 'loi-ia-fr' WHERE id = $1`, [a.id]);
    await db.query(`UPDATE intel_records SET public_key = 'loi-ia-france' WHERE id = $1`, [a.id]);
    const r = (await db.query<any>(`SELECT from_key, to_key FROM seo_redirects WHERE dataset = 'law-and-standards' ORDER BY from_key`)).rows;
    expect(r).toEqual([{ from_key: 'loi-ia-fr', to_key: 'loi-ia-france' }, { from_key: 'loi-sur-l-ia-ete-fr', to_key: 'loi-ia-france' }]);
    await expect(db.query(`UPDATE intel_records SET public_key = 'loi-ia-fr' WHERE id = $1`, [b.id])).rejects.toThrow(/never reused/);
    await expect(db.query(`UPDATE intel_records SET public_key = 'Not A Key!' WHERE id = $1`, [b.id])).rejects.toThrow(/lower-case words/);
    const m = await buildManifest(db, ctxOf());
    expect(m.redirects).toEqual([{ dataset: 'law-and-standards', from_key: 'loi-ia-fr', to_key: 'loi-ia-france' }, { dataset: 'law-and-standards', from_key: 'loi-sur-l-ia-ete-fr', to_key: 'loi-ia-france' }]);
  });
});

describe('SEO eligibility: observatories, countries, Bias Registry', () => {
  it('observatory records need a summary, a source and half of their public fields; unpublished records are absent', async () => {
    const { db } = await setup();
    await enforcement(db, 'EN-0000000A');
    await enforcement(db, 'EN-0000000B', { filled: false });
    await enforcement(db, 'EN-0000000C', { summary: 'Short.' });
    await enforcement(db, 'EN-0000000D', { state: 'candidate' });
    const m = await buildManifest(db, ctxOf());
    expect(ids(m, 'enforcement', 'eligible')).toEqual(['EN-0000000A']);
    expect(reasonsOf(m, 'enforcement', 'EN-0000000B')).toEqual(['mostly_empty_fields']);
    expect(reasonsOf(m, 'enforcement', 'EN-0000000C')).toEqual(['short_summary']);
    expect(listed(m, 'enforcement', 'EN-0000000D')).toBe(false);
    expect(m.datasets.enforcement!.path_template).toBe('/enforcement/record/{key}/');
    // A dataset taken back to 'planned' has no pages at all.
    await db.query(`UPDATE ds_datasets SET status = 'planned', public = false WHERE id = 'enforcement'`);
    expect(ids(await buildManifest(db, ctxOf()), 'enforcement', 'eligible')).toEqual([]);
  });

  it('a country page is eligible with one eligible law or three eligible items, noindex otherwise', async () => {
    const { db } = await setup();
    await law(db, 'Sample French Act');
    await law(db, 'Sample German Act', { country: 'DE', verification_outcome: 'not_verified' });
    for (const id of ['IM-C00001', 'IM-C00002', 'IM-C00003']) await incident(db, id, { country: 'IT', title: `Italian case ${id}` });
    const m = await buildManifest(db, ctxOf());
    const slug = async (code: string) => (await db.query<{ slug: string }>(`SELECT slug FROM countries WHERE code = $1`, [code])).rows[0]!.slug;
    const el = m.datasets.countries!.eligible;
    expect(el.map((i) => i.id).sort()).toEqual(['FR', 'IT']);
    expect(el.find((i) => i.id === 'FR')!.key).toBe(await slug('FR'));
    expect(reasonsOf(m, 'countries', 'DE')).toEqual(['few_records']);
    expect(m.datasets.countries!.noindex.length + el.length).toBe(Number((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM countries WHERE slug IS NOT NULL`)).rows[0]!.n));
  });

  it('sector pages exist only while the public sees sectors (completeness rule): the manifest follows the public route', async () => {
    const ctx = await setup();
    const sector = (await ctx.db.query<{ code: string }>(`SELECT code FROM intel_sectors ORDER BY sort LIMIT 1`)).rows[0]!.code;
    for (const t of ['Sample Act A', 'Sample Act B', 'Sample Act C']) await law(ctx.db, t, { sectors: [sector] });
    let m = await buildManifest(ctx.db, seoContext());
    expect(ids(m, 'hub-sectors', 'eligible')).toEqual([sector]);
    expect((await ctx.call('GET', `/v1/intel/sectors/${sector}`)).status).toBe(200);
    // Five more records without sectors: 3 of 8 (37.5 %) is under the 50 % threshold, so the field is hidden publicly.
    for (const t of ['Sample Act D', 'Sample Act E', 'Sample Act F', 'Sample Act G', 'Sample Act H']) await law(ctx.db, t);
    m = await buildManifest(ctx.db, seoContext());
    expect(m.datasets['hub-sectors']).toMatchObject({ eligible: [], noindex: [] });
    expect((await ctx.call('GET', `/v1/intel/sectors/${sector}`)).status).toBe(404);
    // Without the context's visibility check (older callers) sectors are judged by their record count only.
    expect(ids(await buildManifest(ctx.db, ctxOf()), 'hub-sectors', 'eligible')).toEqual([sector]);
  });

  it('Bias Registry reports are never listed, and their records feed does not exist', async () => {
    const ctx = await setup();
    const m = await (await ctx.call('GET', '/v1/seo/manifest')).json() as SeoManifest;
    expect(m.datasets['bias-registry']).toMatchObject({ eligible: [], noindex: [], path_template: null });
    expect((await ctx.call('GET', '/v1/seo/records/bias-registry')).status).toBe(404);
    expect((await ctx.call('GET', '/v1/seo/records/register-systems')).status).toBe(404);
    expect(JSON.stringify(m)).not.toMatch(/registry_reports|testimony/);
  });
});

describe('SEO feed: never more than the public API shows', () => {
  it('a record payload is exactly the public detail answer; unpublished records and bad parameters are refused', async () => {
    const ctx = await setup();
    await incident(ctx.db, 'IM-A00001');
    await incident(ctx.db, 'IM-A00002', { summary: 'Short.', what_the_system_did: 'Short.' });
    await incident(ctx.db, 'IM-A00003', { state: 'in_review' });
    const a = await law(ctx.db, 'Sample Public Act');
    const feed = await (await ctx.call('GET', '/v1/seo/records/incident-map')).json() as any;
    expect(feed.items.map((i: any) => [i.id, i.decision])).toEqual([['IM-A00001', 'eligible'], ['IM-A00002', 'noindex']]);
    for (const it of feed.items) expect(it.record).toEqual(await (await ctx.call('GET', `/v1/incidents/cases/${it.id}`)).json());
    const lawFeed = await (await ctx.call('GET', '/v1/seo/records/law-and-standards?decision=eligible')).json() as any;
    expect(lawFeed.items[0].record).toEqual(await (await ctx.call('GET', `/v1/intel/records/${a.id}`)).json());
    expect(lawFeed.items[0].record).not.toHaveProperty('created_by');
    expect(JSON.stringify(feed)).not.toContain('IM-A00003');
    expect((await ctx.call('GET', '/v1/seo/records/incident-map?decision=all')).status).toBe(400);
    expect((await ctx.call('GET', '/v1/seo/records/incident-map?page=x')).status).toBe(400);
    expect((await ctx.call('GET', '/v1/seo/records/no-such-dataset')).status).toBe(404);
    const paged = await (await ctx.call('GET', '/v1/seo/records/incident-map?pageSize=1&page=2')).json() as any;
    expect(paged).toMatchObject({ total: 2, pages: 2, page: 2 });
    expect(paged.items.map((i: any) => i.id)).toEqual(['IM-A00002']);
  });

  it('news and research follow the public routes\' own publication rules', async () => {
    const ctx = await setup();
    await ctx.db.query(`INSERT INTO news_stories (status, slug, headline, body, category, published_at) VALUES ('published','sample-a','Sample A','Body.','policy', now()),
      ('published', NULL, 'No slug', 'Body.', 'policy', now()), ('awaiting_verification','sample-c','Sample C','Body.','policy', NULL)`);
    await ctx.db.query(`INSERT INTO research_outputs (kind, title, summary, classification, status, created_by, slug, published_at) VALUES
      ('publication','Sample paper','${LONG(200)}','public','published','test','sample-paper', now()), ('publication','Short paper','Short.','public','published','test','short-paper', now()),
      ('publication','Internal paper','${LONG(200)}','internal','published','test','internal-paper', now())`);
    const m = await buildManifest(ctx.db, ctxOf());
    const all = await (await ctx.call('GET', '/v1/news/all')).json() as any;
    expect(ids(m, 'news', 'eligible')).toEqual(all.items.map((a: any) => a.slug).sort());
    expect(ids(m, 'news', 'eligible')).toEqual(['sample-a']);
    const lib = await (await ctx.call('GET', '/v1/research/outputs?limit=50')).json() as any;
    expect([...ids(m, 'research', 'eligible'), ...ids(m, 'research', 'noindex')].sort()).toEqual(lib.items.map((o: any) => o.slug).sort());
    expect(ids(m, 'research', 'eligible')).toEqual(['sample-paper']);
    expect(reasonsOf(m, 'research', 'short-paper')).toEqual(['short_abstract']);
    expect(m.news.sections.find((s) => s.code === 'policy')).toMatchObject({ articles: 1, indexable: false });
  });

  it('the manifest hash changes only when the published set changes', async () => {
    const { db } = await setup();
    const h1 = (await buildManifest(db, ctxOf())).hash;
    expect((await buildManifest(db, ctxOf())).hash).toBe(h1);
    await incident(db, 'IM-B00001', { state: 'in_review' });
    expect((await buildManifest(db, ctxOf())).hash).toBe(h1);
    await db.query(`UPDATE im_cases SET state = 'published' WHERE id = 'IM-B00001'`);
    expect((await buildManifest(db, ctxOf())).hash).not.toBe(h1);
  });
});

describe('Website rebuild after publication (D3) and IndexNow (D6)', () => {
  it('calls the hook at most every 6 hours and only when the manifest changed', async () => {
    const { db } = await setup();
    const calls: string[] = [];
    const fetcher = async (url: string) => { calls.push(url); return { ok: true, status: 200 }; };
    let hash = 'h1';
    const run = (at: string) => maybeRebuildSite(db, { hook: 'https://api.netlify.example/build_hooks/x', hash: async () => hash, now: new Date(at), fetcher });
    expect((await maybeRebuildSite(db, { hook: null, hash: async () => hash })).action).toBe('disabled');
    await requestSiteRebuild(db, 'news publication');
    expect(await run('2026-11-24T00:00:00Z')).toMatchObject({ action: 'requested', reason: 'news publication' });
    hash = 'h2';
    expect(await run('2026-11-24T05:59:00Z')).toMatchObject({ action: 'throttled', next_possible_at: '2026-11-24T06:00:00.000Z' });
    expect(await run('2026-11-24T06:00:00Z')).toMatchObject({ action: 'requested' });
    expect(await run('2026-11-24T12:30:00Z')).toMatchObject({ action: 'unchanged' });
    expect(calls).toHaveLength(2);
    hash = 'h3';
    const failing = await maybeRebuildSite(db, { hook: 'https://x.example/', hash: async () => hash, now: new Date('2026-11-24T13:00:00Z'), fetcher: async () => ({ ok: false, status: 500 }) });
    expect(failing).toMatchObject({ action: 'failed', status: 500 });
    expect(await run('2026-11-24T13:15:00Z')).toMatchObject({ action: 'requested' });   // a failed call is not counted as a rebuild
  });

  it('announces only added, changed and removed addresses of the live sitemaps, after checking the key file', async () => {
    const { db } = await setup();
    const KEY = '0123456789abcdef0123456789abcdef';
    let pages: Record<string, string | null> = { 'https://aipolicy.ai/': '2026-11-01', 'https://aipolicy.ai/about/': '2026-11-01', 'https://aipolicy.ai/old/': null };
    const sent: any[] = [];
    let keyFile = KEY;
    const fetcher = async (url: string, init?: RequestInit) => {
      const body = (t: string, status = 200) => ({ ok: status < 300, status, text: async () => t });
      if (url === 'https://aipolicy.ai/sitemap-index.xml') return body('<?xml version="1.0"?><sitemapindex><sitemap><loc>https://aipolicy.ai/sitemaps/pages.xml</loc></sitemap><sitemap><loc>https://elsewhere.example/x.xml</loc></sitemap></sitemapindex>');
      if (url === 'https://aipolicy.ai/sitemaps/pages.xml') return body(`<urlset>${Object.entries(pages).map(([u, d]) => `<url><loc>${u}</loc>${d ? `<lastmod>${d}</lastmod>` : ''}</url>`).join('')}</urlset>`);
      if (url === `https://aipolicy.ai/${KEY}.txt`) return body(keyFile);
      if (url === 'https://api.indexnow.org/indexnow') { sent.push(JSON.parse(String(init!.body))); return body('', 202); }
      return body('', 404);
    };
    expect((await notifyIndexNow(db, { key: null, fetcher })).action).toBe('disabled');
    expect(await notifyIndexNow(db, { key: KEY, fetcher })).toMatchObject({ action: 'baseline', urls: 3 });
    expect(await notifyIndexNow(db, { key: KEY, fetcher })).toMatchObject({ action: 'unchanged' });
    pages = { 'https://aipolicy.ai/': '2026-11-01', 'https://aipolicy.ai/about/': '2026-11-24', 'https://aipolicy.ai/new/': null };
    keyFile = 'other';
    expect(await notifyIndexNow(db, { key: KEY, fetcher })).toMatchObject({ action: 'failed', error: 'key_file' });
    expect(sent).toHaveLength(0);
    keyFile = KEY;
    expect(await notifyIndexNow(db, { key: KEY, fetcher })).toMatchObject({ action: 'sent', added: 1, changed: 1, removed: 1, sent: 3 });
    expect(sent).toEqual([{ host: 'aipolicy.ai', key: KEY, keyLocation: `https://aipolicy.ai/${KEY}.txt`, urlList: ['https://aipolicy.ai/new/', 'https://aipolicy.ai/about/', 'https://aipolicy.ai/old/'] }]);
    expect(await notifyIndexNow(db, { key: KEY, fetcher })).toMatchObject({ action: 'unchanged' });
    expect(sitemapDiff({ a: '1' }, { a: null })).toEqual({ added: [], changed: [], removed: [] });
  });
});
