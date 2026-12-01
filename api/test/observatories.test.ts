// aipolicy 2.0, Phase 3, WP3.1 + WP3.2 — the six intelligence observatories and their two record types
// (docs/OBSERVATORIES.md; migrations 290–293). No network (fake fetchers, invented sample data marked "sample"), no AI.
import { describe, expect, it } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import type { Db } from '../src/db.js';
import { AI_MODELS } from '../src/modules/datasets/ai-models/index.js';
import { RESEARCH_PUBLICATIONS, collectPublications, fromOpenAlex, fromArxivFeed, abstractFromIndex, linkPublicationSources } from '../src/modules/datasets/research-publications/index.js';
import { createRecord, publishRecord, submitRecord, type Actor } from '../src/modules/observatory/store.js';
import { INTEL_OBSERVATORIES } from '../src/modules/observatories/definitions.js';
import { drawSql } from '../src/modules/observatories/draws.js';
import { classifyText, TOPIC_INDEX, RISK_CATEGORIES } from '../src/modules/observatories/taxonomy.js';
import { syncGraph } from '../src/modules/knowledge/graph.js';
import { knowledgeVocabularies } from '../src/jobs/knowledge-sync.js';
import { scheduleObservatoryCollection } from '../src/jobs/observatories-collect.js';
import { CODE_SOURCES } from '../src/modules/sources/code-sources.js';
import { GATED_DATASETS } from '../src/modules/publishing/monthly-gate.js';

process.env.CRAWL_HOST_GAP_MS = '0';
const SYSTEM: Actor = { name: 'test collector', kind: 'system' };
async function person(db: Db): Promise<Actor> {
  const id = (await db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,'Test person','analyst','x',false) RETURNING id`,
    [`p-${Math.random().toString(16).slice(2)}@staff.test`])).rows[0]!.id;
  return { name: 'Test person', kind: 'person', staffId: id };
}
const KEYS = ['frontier-ai', 'ai-safety', 'ai-risk', 'ai-geopolitics', 'ai-socioeconomic', 'ai-research'];

// An OpenAlex answer in the API's shape, invented for the test (sample works, example identifiers).
const work = (n: number, o: { licence?: string | null; title?: string; abstract?: string; ror?: string | null } = {}) => ({
  id: `https://openalex.org/W90000000${n}`, doi: `https://doi.org/10.5555/sample.${n}`, title: o.title ?? `Sample study ${n} of AI alignment and reward hacking (sample)`, publication_date: '2026-11-20', publication_year: 2026, type: 'article',
  ids: { openalex: `https://openalex.org/W90000000${n}` }, language: 'en',
  primary_location: { license: o.licence === undefined ? 'cc-by' : o.licence, landing_page_url: `https://journal.example/sample-${n}`, source: { display_name: 'Sample Journal of AI', type: 'journal' } },
  authorships: [{ author: { display_name: 'Sample Author A' }, institutions: [{ display_name: 'Sample University', ror: o.ror === undefined ? 'https://ror.org/0sample01' : o.ror, country_code: 'CH' }] }, { author: { display_name: 'Sample Author B' }, institutions: [] }],
  abstract_inverted_index: abstractIndex(o.abstract ?? 'We study alignment of language models (sample abstract).'),
  primary_topic: { display_name: 'Sample topic', subfield: { display_name: 'Artificial Intelligence' } }, open_access: { is_oa: true },
});
function abstractIndex(text: string) { const idx: Record<string, number[]> = {}; text.split(' ').forEach((w, i) => { (idx[w] ??= []).push(i); }); return idx; }

async function registerResearchSources(db: Db) {
  for (const id of ['int-openalex-api', 'int-arxiv-rss']) {
    const s = CODE_SOURCES.find((x) => x.id === id)!;
    await db.query(`INSERT INTO src_sources (id, name, country, category, official, authority_tier, authority_basis, origin, added_by, connector, connector_config, collection, access, enabled, datasets, api_url, feed_url, licence)
      VALUES ($1,$2,'INT','research',false,4,'code','code','test',$3,$4::jsonb,$5,$6,$7,$8,$9,$10,$11)`,
      [s.id, s.name, s.connector, JSON.stringify(s.config ?? {}), s.collection, s.access, s.enabled, s.datasets, s.api_url ?? null, s.feed_url ?? null, s.licence ?? null]);
  }
  return linkPublicationSources(db);
}

describe('migrations 290–293: two record types, six observatories, the renamed databases', () => {
  it('registers the datasets unlisted, the observatories as their own kind, the summaries as monthly AI tasks switched off', async () => {
    const { db } = await setup();
    const ds = (await db.query<any>(`SELECT id, kind, status, public FROM ds_datasets WHERE id IN ('ai-models','research-publications') OR kind = 'intelligence_observatory' ORDER BY position`)).rows;
    expect(ds.map((d) => [d.id, d.kind, d.status, d.public])).toEqual([
      ['ai-models', 'observatory', 'in_development', false], ['research-publications', 'observatory', 'in_development', false],
      ...INTEL_OBSERVATORIES.map((o) => [o.id, 'intelligence_observatory', 'in_development', false])]);
    const tasks = (await db.query<any>(`SELECT task, enabled, mode, ledger FROM ai_tasks WHERE task LIKE 'observatories.%' ORDER BY task`)).rows;
    expect(tasks).toHaveLength(6);
    for (const t of tasks) expect(t).toMatchObject({ enabled: false, mode: 'B', ledger: 'operational' });
    for (const o of INTEL_OBSERVATORIES) expect(tasks.map((t) => t.task)).toContain(o.aiTask);
    expect((await db.query<any>(`SELECT id, name FROM ds_datasets WHERE id IN ('evaluations','accountability','governance-implementation') ORDER BY id`)).rows).toEqual([
      { id: 'accountability', name: 'AI Accountability & Remedy Database' }, { id: 'evaluations', name: 'AI System Evaluation & Audit Database' }, { id: 'governance-implementation', name: 'AI Governance Implementation Database' }]);
    expect((await db.query(`SELECT 1 FROM ds_datasets WHERE kind <> 'intelligence_observatory' AND (name || coalesce(citation, '')) ILIKE '%Observatory%'`)).rows).toHaveLength(0);
    expect(GATED_DATASETS).toEqual(expect.arrayContaining(['ai-models', 'research-publications']));
  });

  it('the database keeps the rules: stated only with a source, never a ranking, a publication identified, a risk decision by a person', async () => {
    const { db } = await setup();
    const m = await createRecord(db, AI_MODELS, { key: 'test:model', fields: { title: 'Sample Model 1 (Sample Developer)', model_name: 'Sample Model 1', developer_name: 'Sample Developer' } }, SYSTEM);
    await expect(db.query(`UPDATE aim_models SET benchmark_results = ARRAY['Sample bench — 5-shot — 80%'] WHERE id = $1`, [m.id])).rejects.toThrow(/aim_stated_with_source/);
    await expect(db.query(`UPDATE aim_models SET risks_stated = ARRAY['cyber_risk'], risks_source_url = 'https://dev.example/card' WHERE id = $1`, [m.id])).rejects.toThrow(/aim_stated_with_source/);   // the source's words too
    await expect(db.query(`UPDATE aim_models SET risks_stated = ARRAY['made_up'] WHERE id = $1`, [m.id])).rejects.toThrow(/aim_risks_known/);
    await expect(db.query(`UPDATE obs_records SET title = 'The best model of the year (sample)' WHERE id = $1`, [m.id])).rejects.toThrow(/aim_never_ranks/);
    await expect(createRecord(db, RESEARCH_PUBLICATIONS, { key: 'test:unidentified', fields: { title: 'A publication without any identifier (sample)', authors: ['A'] } }, SYSTEM)).rejects.toThrow(/rp_identified/);
    await expect(db.query(`INSERT INTO obsv_risk_decisions (record_key, evidence, reason, decided_by) VALUES ('im_cases:IM-1','documented_event','a reason long enough','a script')`)).rejects.toThrow();
  });
});

describe('the taxonomy (written keyword rules, no AI)', () => {
  it('has one code per topic across the six observatories and classifies by whole words', () => {
    for (const o of INTEL_OBSERVATORIES) for (const d of o.draws) expect(d.rule.length).toBeGreaterThan(10);
    expect(RISK_CATEGORIES).toHaveLength(9);
    expect(classifyText('Reward hacking and RLHF in large language models').map((x) => x.code)).toEqual(expect.arrayContaining(['alignment', 'frontier_models']));
    expect(classifyText('A study of malignant tumours').map((x) => x.code)).not.toContain('alignment');   // "alignment" only as a whole word
    expect(classifyText('AI misalignment', ['ai-risk']).map((x) => x.code)).toEqual([]);
    expect(TOPIC_INDEX.get('emerging_topics')!.keywords).toEqual([]);   // only a person assigns it
  });
});

describe('collection (monthly cycle only): OpenAlex and arXiv listings into candidates', () => {
  it('parses the published metadata exactly, keeps the abstract only under an open licence, admits by rules, creates candidates once', async () => {
    expect(abstractFromIndex({ b: [1], a: [0], c: [2] })).toBe('a b c');
    expect(fromOpenAlex(work(1, { licence: 'cc-by-nc' }), 'q')!.abstract).toBeNull();   // not an open reuse licence: no abstract
    expect(fromOpenAlex(work(2), 'q')).toMatchObject({ doi: '10.5555/sample.2', openalex_id: 'W900000002', authors: ['Sample Author A', 'Sample Author B'], publication_type: 'journal_article', abstract_licence: expect.stringMatching(/^cc-by/) });
    const { db } = await setup();
    await registerResearchSources(db);
    const body = JSON.stringify({ results: [work(1), work(2, { licence: null }), work(3, { title: 'Gravitational action on causal diamonds (sample)', abstract: 'Physics only (sample).' })] });
    const fetcher = async (url: string) => (url.endsWith('/robots.txt') ? new Response('User-agent: *\nAllow: /') : url.startsWith('https://api.openalex.org/works') ? new Response(body, { headers: { 'content-type': 'application/json' } }) : new Response('no', { status: 404 }));
    const r1 = await collectPublications(db, 'int-openalex-api', { fetcher: fetcher as any });
    expect(r1).toMatchObject({ ok: true, created: 2, skipped_no_topic: 1 });   // the same three works for every query; the physics one has no topic
    const rows = (await db.query<any>(`SELECT o.state, o.created_by_kind, p.doi, p.topics, p.topics_basis, p.abstract IS NOT NULL AS abs, p.institution_entity_ids FROM obs_records o JOIN rp_publications p ON p.id = o.id ORDER BY p.doi`)).rows;
    expect(rows.map((r) => [r.state, r.created_by_kind, r.doi, r.topics_basis, r.abs])).toEqual([['candidate', 'system', '10.5555/sample.1', 'keyword_rule', true], ['candidate', 'system', '10.5555/sample.2', 'keyword_rule', false]]);
    expect(rows[0].topics).toContain('alignment');
    const ent = (await db.query<any>(`SELECT e.type, e.status, i.value FROM ent_entities e JOIN ent_identifiers i ON i.entity_id = e.id AND i.scheme = 'ror'`)).rows;
    expect(ent).toEqual([{ type: 'RINST', status: 'candidate', value: '0sample01' }]);   // by its identifier only, once
    expect(await collectPublications(db, 'int-openalex-api', { fetcher: fetcher as any })).toMatchObject({ created: 0, existing: 2 });
    // arXiv listing: replacements skipped; admitted only by the AI-policy relevance rule v2 (an AI term and a policy term)
    const feed = `<?xml version='1.0'?><rss xmlns:arxiv="http://arxiv.org/schemas/atom" xmlns:dc="http://purl.org/dc/elements/1.1/" version="2.0"><channel>
      <item><title>Mechanistic interpretability of reward models in large language models (sample)</title><link>https://arxiv.org/abs/2611.00001</link><description>arXiv:2611.00001v1 Announce Type: new
Abstract: We study mechanistic interpretability (sample).</description><category>cs.AI</category><pubDate>Mon, 30 Nov 2026 00:00:00 -0500</pubDate><arxiv:announce_type>new</arxiv:announce_type><dc:creator>Sample One, Sample Two</dc:creator></item>
      <item><title>A faster sorting network (sample)</title><link>https://arxiv.org/abs/2611.00002</link><description>Abstract: Sorting (sample).</description><arxiv:announce_type>new</arxiv:announce_type><dc:creator>Sample Three</dc:creator></item>
      <item><title>Old paper, new version (sample)</title><link>https://arxiv.org/abs/2601.00003</link><description>Abstract: AI alignment (sample).</description><arxiv:announce_type>replace</arxiv:announce_type><dc:creator>Sample Four</dc:creator></item>
    </channel></rss>`;
    expect(fromArxivFeed(feed, 'cs.AI').map((f) => f.arxiv_id)).toEqual(['2611.00001', '2611.00002']);
    const rss = async (url: string) => (url.endsWith('/robots.txt') ? new Response('no', { status: 404 }) : url.startsWith('https://rss.arxiv.org/rss/') ? new Response(feed, { headers: { 'content-type': 'application/rss+xml' } }) : new Response('no', { status: 404 }));
    const r2 = await collectPublications(db, 'int-arxiv-rss', { fetcher: rss as any });
    expect(r2).toMatchObject({ ok: true, created: 1, skipped_no_topic: 1 });
    expect((await db.query<any>(`SELECT arxiv_id, authors, publication_type, abstract_licence FROM rp_publications WHERE arxiv_id IS NOT NULL`)).rows).toEqual([
      { arxiv_id: '2611.00001', authors: ['Sample One', 'Sample Two'], publication_type: 'preprint', abstract_licence: 'CC0-1.0 (arXiv descriptive metadata)' }]);
    // the monthly cycle queues one job per collected source; nothing runs on a timer
    const q = await scheduleObservatoryCollection(db, { runId: 7 });
    expect(q.research_publications.sort()).toEqual(['int-arxiv-rss', 'int-openalex-api']);
    expect(q.queued).toBe(2);
    expect((await db.query<any>(`SELECT idempotency_key FROM intel_jobs WHERE type = 'research_publications_collect_source' ORDER BY 1`)).rows.map((r) => r.idempotency_key))
      .toEqual(['research-publications-collect:int-arxiv-rss:run-7', 'research-publications-collect:int-openalex-api:run-7']);
  });

  it('registers only free sources; paid ones are listed as not collected and refused by the guard', () => {
    const mine = CODE_SOURCES.filter((s) => s.ref === 'modules/observatories/sources.ts' || ['int-openalex-api', 'int-arxiv-api'].includes(s.id));
    expect(mine.length).toBeGreaterThan(15);
    for (const s of mine.filter((x) => x.collection === 'automatic')) expect(['public', 'free_registration']).toContain(s.access);
    expect(mine.filter((s) => s.access === 'not_collected_paid').every((s) => s.collection === 'none' && !s.enabled)).toBe(true);
    expect(CODE_SOURCES.find((s) => s.id === 'int-arxiv-api')!.access).toBe('not_collected_robots');   // robots.txt disallows the API (30 Nov 2026)
  });
});

describe('the observatories: views over published records only', () => {
  it('public API: six observatories as products; tracker items published only; a person publishes; never database records', async () => {
    const ctx = await setup();
    const { db } = ctx;
    const list = (await (await ctx.call('GET', '/v1/observatories')).json()) as any;
    expect(list.items.map((x: any) => x.id)).toEqual(KEYS);
    for (const x of list.items) expect(x).toMatchObject({ published_items: expect.any(Number), wording: 'draft', stage: expect.stringMatching(/^(active|in_build)$/) });
    expect(list.items.find((x: any) => x.id === 'ai-research').trackers.map((t: any) => t.key)).toEqual(['papers', 'conferences']);   // papers: a linked view of the Research Publications database (1 Dec 2026)
    expect((await ctx.call('GET', '/v1/observatories/nope')).status).toBe(404);
    // the database draws are gone from the public API
    expect((await ctx.call('GET', '/v1/observatories/ai-research/records')).status).toBe(404);
    expect((await ctx.call('GET', '/v1/observatories/ai-research/outputs/bibliography')).status).toBe(404);
    // a candidate publication is never in a tracker
    await registerResearchSources(db);
    const body = JSON.stringify({ results: [work(1)] });
    const fetcher = async (url: string) => (url.endsWith('/robots.txt') ? new Response('User-agent: *\nAllow: /') : new Response(body, { headers: { 'content-type': 'application/json' } }));
    await collectPublications(db, 'int-openalex-api', { fetcher: fetcher as any });
    const id = (await db.query<{ id: string }>(`SELECT id FROM rp_publications`)).rows[0]!.id;
    const papers = async (q = '') => ((await (await ctx.call('GET', `/v1/observatories/ai-research/trackers/papers${q}`)).json()) as any);
    expect((await papers()).total).toBe(0);
    await expect(publishRecord(db, RESEARCH_PUBLICATIONS, id, SYSTEM)).rejects.toMatchObject({ code: 'person_required' });
    const p = await person(db);
    await submitRecord(db, RESEARCH_PUBLICATIONS, id, p);
    await publishRecord(db, RESEARCH_PUBLICATIONS, id, p, { acknowledge: true });
    // published by a person: on the observatory page (the record type is never listed as a database)
    const pub = await papers();
    expect(pub.total).toBe(1);
    // the observatory counts, the database lists (owner decision of 1 Dec 2026): no paper list here
    expect(pub).toMatchObject({ view: 'link', database: { dataset: 'research-publications', href: '/research-publications/' } });
    expect(pub.items).toBeUndefined();
    expect((await ctx.call('GET', '/v1/observatories/ai-research/trackers/papers/data')).status).toBe(404);
    // the linking contract: the database answers the observatory's filters (topics, institution, from, to; type on the page)
    const rec = (await db.query<{ topics: string[]; published_on: string }>(`SELECT topics, published_on FROM rp_publications WHERE id = $1`, [id])).rows[0]!;
    const rp = async (q: string) => ((await (await ctx.call('GET', `/v1/research-publications/records?${q}`)).json()) as any).total;
    const month = rec.published_on.slice(0, 7);
    expect(await rp(`from=${month}&to=${month}`)).toBe(rec.published_on.length >= 7 ? 1 : 0);
    expect(await rp('from=2999-01')).toBe(0);
    expect(await rp('topics=no_such_topic')).toBe(0);
    if (rec.topics.length) expect(await rp(`topics=no_such_topic,${rec.topics[0]}`)).toBe(1);   // any of the list
    expect(await rp('institution=Nobody%20University')).toBe(0);
    expect(await rp('publication_type=journal_article&open_access=' + 'yes'.replace('yes', ''))).toBe(1);
    for (const bad of ['from=2026-13', 'to=26-01', 'topics=Bad-Topic!']) expect((await ctx.call('GET', `/v1/research-publications/records?${bad}`)).status, bad).toBe(400);
    // open data of a table tracker: CSV header first; licence and method in the Link header, the JSON and the data package
    const csvRes = await ctx.call('GET', '/v1/observatories/frontier-ai/trackers/disclosures/data?format=csv');
    expect(csvRes.status).toBe(200);
    expect((await csvRes.text()).split('\r\n')[0]).toMatch(/^id,title,/);
    expect(csvRes.headers.get('link')).toMatch(/<\/v1\/observatories\/frontier-ai\/method>; rel="describedby"/);
    const pkg = (await (await ctx.call('GET', '/v1/observatories/frontier-ai/trackers/disclosures/data?format=datapackage')).json()) as any;
    expect(pkg).toMatchObject({ profile: 'tabular-data-package', resources: [{ format: 'csv', dialect: { header: true } }] });
    expect(((await (await ctx.call('GET', '/v1/observatories/frontier-ai/trackers/disclosures/data')).json()) as any)).toMatchObject({ method: '/v1/observatories/frontier-ai/method', datapackage: expect.stringContaining('format=datapackage') });
    expect((await ctx.call('GET', '/v1/observatories/frontier-ai/trackers/disclosures/data?format=xml')).status).toBe(400);
    expect((await papers('?type=journal_article')).total).toBe(1);
    expect((await ctx.call('GET', '/v1/observatories/ai-research/trackers/papers?type=nonsense')).status).toBe(400);
    expect((await ctx.call('GET', '/v1/observatories/ai-research/trackers/papers?unknown=1')).status).toBe(400);
    const one = (await (await ctx.call('GET', '/v1/observatories/ai-research')).json()) as any;
    expect(one).toMatchObject({ id: 'ai-research', stage: 'active', published_items: 1, wording: 'draft', briefing: { status: 'not_generated', task_enabled: false } });
    expect(one.draws).toBeUndefined();
    expect((await (await ctx.call('GET', '/v1/observatories/ai-safety/briefing')).json() as any)).toMatchObject({ status: 'not_generated', ai: 'off', text: null });
    for (const k of KEYS) for (const path of ['', '/feed', '/indicators', '/method', '/related', '/briefing'])
      expect((await ctx.call('GET', `/v1/observatories/${k}${path}`)).status, `${k}${path}`).toBe(200);
    const rel = (await (await ctx.call('GET', '/v1/observatories/ai-risk/related')).json()) as any;
    for (const x of rel.items) { expect(Object.keys(x).sort()).toEqual(['dataset', 'href', 'label', 'published_records']); }
  }, 180_000);

  it('every public record of an observatory is a public record of the Knowledge Engine (counts reconcile)', async () => {
    const { db } = await setup();
    for (const o of INTEL_OBSERVATORIES) {
      const bad = (await db.query(`SELECT d.record_key FROM (${drawSql(o.slug)}) d WHERE d.is_public AND d.dataset <> 'news'
        AND NOT EXISTS (SELECT 1 FROM ke_public_records p WHERE p.record_key = d.record_key)`)).rows;
      expect(bad, o.slug).toEqual([]);
    }
  });

  it('AI Risk Intelligence: the kind of evidence by written rule, a person decides, never AI', async () => {
    const ctx = await setup();
    const { db } = ctx;
    const r = await createRecord(db, RESEARCH_PUBLICATIONS, { key: 'test:risk', fields: { title: 'Deepfakes and elections (sample)', authors: ['A'], publication_type: 'preprint', published_on: '2026-11-01', arxiv_id: '2611.00009',
      topics: ['misinformation_manipulation'], topics_basis: 'person' }, sources: [{ url: 'https://arxiv.org/abs/2611.00009', source_type: 'repository_record', role: 'establishes_status' }] }, SYSTEM);
    const key = `obs_records:${r.id}`;
    const editor = await staffCaller(ctx, 'editor'), analyst = await staffCaller(ctx, 'analyst'), advisor = await staffCaller(ctx, 'advisor');
    expect((await advisor('GET', '/intel-observatories')).status).toBe(403);
    const recs = (await (await editor('GET', '/intel-observatories/ai-risk/records?evidence=not_classified')).json()) as any;
    expect(recs.items.find((x: any) => x.key === key)).toMatchObject({ risk_evidence: null, risk_evidence_label: 'Not classified', is_public: false });
    expect((await editor('POST', '/intel-observatories/ai-risk/risk', { record_key: key, evidence: 'speculative_scenario', reason: 'short' })).status).toBe(400);
    const ok = await editor('POST', '/intel-observatories/ai-risk/risk', { record_key: key, evidence: 'speculative_scenario', categories: ['misinformation_manipulation'], reason: 'The paper describes a possible future scenario (sample).' });
    expect(ok.status).toBe(200);
    expect((await editor('POST', '/intel-observatories/ai-risk/risk', { record_key: 'im_cases:NOPE', evidence: 'documented_event', reason: 'A reason long enough (sample).' })).status).toBe(400);
    const after = (await (await analyst('GET', '/intel-observatories/ai-risk/records')).json()) as any;
    expect(after.items.find((x: any) => x.key === key)).toMatchObject({ risk_evidence: 'speculative_scenario', risk_evidence_basis: expect.stringMatching(/^person: /) });
    // the rule for the Incident Map: a documented event
    const im = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM (${drawSql('ai-risk', 'incidents')}) d WHERE d.risk_evidence <> 'documented_event'`)).rows[0]!.n;
    expect(im).toBe(0);
    expect((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ai_runs`).catch(() => ({ rows: [{ n: 0 }] }))).rows[0]!.n).toBe(0);   // no AI call
  });

  it('admin workspaces: each observatory has the database workspace; approvals point to the record\'s own database', async () => {
    const ctx = await setup();
    const editor = await staffCaller(ctx, 'editor');
    for (const o of INTEL_OBSERVATORIES) {
      const s = (await (await editor('GET', `/workspaces/${o.id}/summary`)).json()) as any;
      expect(s.dataset.id, o.id).toBe(o.id);
      expect(s.counts).toMatchObject({ held: 0 });
      expect((await editor('GET', `/workspaces/${o.id}/texts`)).status).toBe(200);
      expect(((await (await editor('GET', `/workspaces/${o.id}/downloads`)).json()) as any).exports[0].href).toBe(`/v1/observatories/${o.slug}/feed`);
    }
    await createRecord(ctx.db, AI_MODELS, { key: 'test:m', fields: { title: 'Sample Model 2 (Sample Developer)', model_name: 'Sample Model 2', developer_name: 'Sample Developer' } }, SYSTEM);
    const ap = (await (await editor('GET', '/workspaces/frontier-ai-observatory/approvals')).json()) as any;
    expect(ap.items).toEqual([expect.objectContaining({ kind: 'review', dataset: 'ai-models', tracker: 'models', link: expect.stringMatching(/^#\/observatory\/ai-models\/record\/MD-/) })]);
    // decided here, through the record type's own path: an item of another observatory's trackers is refused
    const d = (await (await editor('POST', '/workspaces/ai-research-observatory/approvals/decide', { decision: 'reject', reason: 'not this observatory (sample)', items: [{ kind: 'review', id: ap.items[0].id, dataset: 'ai-models' }] })).json()) as any;
    expect(d.refused).toHaveLength(1);
    expect((await editor('POST', '/workspaces/frontier-ai-observatory/approvals/decide', { decision: 'reject', items: [{ kind: 'review', id: ap.items[0].id, dataset: 'ai-models' }] })).status).toBe(400);   // a reason is required
    const r = (await (await editor('POST', '/workspaces/frontier-ai-observatory/approvals/decide', { decision: 'reject', reason: 'not a model release (sample)', items: [{ kind: 'review', id: ap.items[0].id, dataset: 'ai-models' }] })).json()) as any;
    expect(r.rejected).toEqual([ap.items[0].id]);
    expect((await ctx.db.query<any>(`SELECT state, state_reason FROM obs_records WHERE id = $1`, [ap.items[0].id])).rows[0]).toMatchObject({ state: 'rejected', state_reason: 'not a model release (sample)' });
    expect(((await (await editor('GET', '/datasets')).json()) as any).observatories).toHaveLength(6);
  });

  it('knowledge graph: developer, affiliation and stated risk edges by fixed rules', async () => {
    const { db } = await setup();
    const dev = 'E-CO-0000000AAA';
    await db.query(`INSERT INTO ent_entities (id, type, name, status, confidence, origin, created_by) VALUES ($1,'CO','Sample Developer','candidate','medium','test','test')`, [dev]);
    const m = await createRecord(db, AI_MODELS, { key: 'test:g', fields: { title: 'Sample Model 3 (Sample Developer)', model_name: 'Sample Model 3', developer_name: 'Sample Developer', developer_entity_id: dev,
      risks_stated: ['cyber_risk'], risks_text: 'The model card says it may assist cyberattacks (sample).', risks_source_url: 'https://dev.example/card' } }, SYSTEM);
    await syncGraph(db, { by: 'test', vocabularies: knowledgeVocabularies() });
    const edges = (await db.query<any>(`SELECT relation, rule FROM ke_edges WHERE subject_type = 'obs_records' AND subject_id = $1 AND gone_at IS NULL ORDER BY relation`, [m.id])).rows;
    expect(edges.map((e) => e.relation)).toEqual(expect.arrayContaining(['DEVELOPED_BY', 'RISK_STATED']));
    expect((await db.query<any>(`SELECT category FROM ke_nodes WHERE node_key = $1`, [`obs_records:${m.id}`])).rows[0].category).toBe('ai_models');
  });
});
