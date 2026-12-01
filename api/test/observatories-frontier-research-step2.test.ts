// Frontier AI & Models and AI Research Intelligence, step 2 (1 Dec 2026; docs/OBSERVATORIES.md §31; migration 335): the
// written inclusion rules (title cleanup, significant release, AI-policy relevance v2), the verified backfill (quotes
// checked word for word, nothing invented), the Model Disclosure tracker on the model records, key questions, upkeep.
// No network: a fake fetcher serves pages built from the backfill's own words. No AI.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { setup } from './helpers.js';
import { createHttpClient, type Fetcher } from '../src/core/http.js';
import { AI_MODELS, modelCandidatesFromItems } from '../src/modules/datasets/ai-models/index.js';
import { cleanTitle } from '../src/modules/observatory/listing-title.js';
import { DEVELOPER_ORGS, significantRepository, releaseKey } from '../src/modules/datasets/ai-models/sources.js';
import { readmeText } from '../src/modules/observatories/source-text.js';
import { BACKFILL_MODELS, BACKFILL_DISCLOSURES } from '../src/modules/datasets/ai-models/backfill-data.js';
import { BACKFILL_COMPUTE } from '../src/modules/datasets/observatory-developments/compute-backfill-data.js';
import { policyRelevant } from '../src/modules/datasets/research-publications/relevance.js';
import { runBackfill } from '../src/jobs/observatories-backfill.js';
import { createRecord } from '../src/modules/observatory/store.js';
import { OBSERVATORY_PRODUCTS } from '../src/modules/observatories/trackers/registry.js';
import { chartData, headlines, trackerRows, trackerOpenData, openDataCsv, openDataPackage, publicTracker, trackerLinkSummary } from '../src/modules/observatories/trackers/query.js';
import { RESEARCH_PUBLICATIONS_DB } from '../src/modules/observatories/trackers/registry.js';

process.env.CRAWL_HOST_GAP_MS = '0';
const MINE = ['frontier-ai', 'ai-research'] as const;

describe('definitions: maintainable, no repetition', () => {
  it('every tracker of the two observatories states its inclusion and how it stays current; questions name existing outputs; no chart twice', () => {
    for (const k of MINE) {
      const p = OBSERVATORY_PRODUCTS[k];
      for (const t of p.trackers) {
        expect(t.upkeep, `${k}/${t.key} upkeep`).toBeTruthy();
        expect(t.upkeep!.sources.length, `${k}/${t.key}`).toBeGreaterThan(0);
        expect(t.upkeep!.load.minutes).toBeGreaterThan(0);
        expect(t.upkeep!.onBreak.length).toBeGreaterThan(20);
        if (t.view !== 'profiles') expect(t.inclusion?.length, `${k}/${t.key} inclusion`).toBeGreaterThan(0);
      }
      expect(p.questions!.length).toBeGreaterThanOrEqual(3);
      expect(p.questions!.length).toBeLessThanOrEqual(5);
      const used = [p.leadChart, ...p.questions!.flatMap((q) => q.charts)];
      expect(new Set(used).size, `${k}: a chart answers one question only, and the lead chart none`).toBe(used.length);
      for (const q of p.questions!) {
        for (const c of q.charts) expect(p.charts.map((x) => x.id), `${k}/${q.id}`).toContain(c);
        for (const h of q.headlines ?? []) expect(p.headlines.map((x) => x.id), `${k}/${q.id}`).toContain(h);
        expect(q.method).toMatch(/^DRAFT — /);
      }
      // a figure that answers a question is not repeated as a tile
      const qh = new Set(p.questions!.flatMap((q) => q.headlines ?? []));
      for (const h of p.headlines.filter((x) => qh.has(x.id))) expect(h.tile, `${k}/${h.id}`).toBe(false);
    }
  });
});

describe('written inclusion rules', () => {
  it('title cleanup: page clutter removed, the fetched words kept as the source quote', async () => {
    expect(cleanTitle('Read post : Introducing Grok 4.7')).toBe('Introducing Grok 4.7');
    expect(cleanTitle('Introducing GPT-6 Sol and Luna | OpenAI')).toBe('Introducing GPT-6 Sol and Luna');
    expect(cleanTitle('Claude 3.7 Sonnet and Claude Code \\ Anthropic')).toBe('Claude 3.7 Sonnet and Claude Code');
    expect(cleanTitle('"Introducing Mistral Medium 3"')).toBe('Introducing Mistral Medium 3');
    expect(cleanTitle('Read-only: what we learned')).toBe('Read-only: what we learned');
    const { db } = await setup();
    const stats: any = { source_id: 'xai', ok: true, error: null, error_class: null, items: 2, matched: 0, created: 0, existing: 0, documents: 0, notes: [] };
    const now = new Date();
    await modelCandidatesFromItems(db, 'xai', [
      { url: 'https://news.example.org/grok-sample', title: 'Read post : Introducing Grok 99 (sample)', published: now.toISOString(), key: 'a', fields: {} },
      { url: 'https://news.example.org/vault', title: 'Introducing Confidential Computing on the Model Vault (sample)', published: now.toISOString(), key: 'b', fields: {} },
    ] as any, stats, { developer: 'xAI', name: 'xAI news', country: 'US' }, now);
    expect(stats.created).toBe(1);   // "Model Vault" names no model family: not a release
    const src = (await db.query<any>(`SELECT x.title, x.quote FROM obs_sources x JOIN obs_records o ON o.id = x.record_id WHERE o.dataset = 'ai-models'`)).rows[0];
    expect(src).toEqual({ title: 'Introducing Grok 99 (sample)', quote: 'Read post : Introducing Grok 99 (sample)' });
    const note = (await db.query<any>(`SELECT review_note FROM obs_records WHERE dataset = 'ai-models'`)).rows[0]?.review_note ?? '';
    expect(String(note)).toMatch(/Disclosure \(Model Disclosure tracker\)/);
  }, 120_000);

  it('significant release: model families of the official organisation; variants, drafts and embeddings are not releases; one candidate per release', () => {
    const org = (o: string) => DEVELOPER_ORGS.find((x) => x.org === o)!;
    expect(significantRepository(org('Qwen'), 'Qwen/Qwen3.8-27B')).toBe(true);
    expect(significantRepository(org('nvidia'), 'nvidia/Qwen3.5-0.8B-Qwen3.8-27B-Draft')).toBe(false);
    expect(significantRepository(org('microsoft'), 'microsoft/CogACT2-RoboTwin-Clean')).toBe(false);
    expect(significantRepository(org('mistralai'), 'mistralai/Mistral-Multimodal-Embed-1B')).toBe(false);
    expect(significantRepository(org('ibm-granite'), 'ibm-granite/granite-docling-v2-2b')).toBe(false);
    expect(significantRepository(org('zai-org'), 'zai-org/GLM-5.3')).toBe(true);
    expect(releaseKey('Qwen/Qwen3.5-397B-A17B')).toBe(releaseKey('Qwen/Qwen3.5-27B'));
  });

  it('AI-policy relevance v2: names AI and is about policy; technical words alone do not qualify', () => {
    expect(policyRelevant({ title: 'Accountability and Governance in an AI Public Policy (sample)', abstract: null, language: 'en' }).keep).toBe(true);
    expect(policyRelevant({ title: 'Foundation Model Challenge for Ultrasound Biometry (sample)', abstract: 'We present a model with low risk of bias.', language: 'en' }).keep).toBe(false);
    expect(policyRelevant({ title: 'Automated detection of parasitic eggs (sample)', abstract: 'Deep learning for cattle.', language: 'en' }).keep).toBe(false);
    expect(policyRelevant({ title: 'LLM agents at work (sample)', abstract: 'We study effects on employment and the labour market and propose governance measures.', language: 'en' }).keep).toBe(true);
    expect(policyRelevant({ title: 'Regulação da IA (amostra)', abstract: null, language: 'pt' }).keep).toBe(false);
  });
});

describe('verified backfill (official sources only, nothing from memory)', () => {
  it('the data: official addresses, words and dates of the 24 months (models) and 12 months (compute), no duplicate release', () => {
    const OFFICIAL = /^https:\/\/(www\.anthropic\.com|openai\.com|blog\.google|x\.ai|ai\.meta\.com|microsoft\.ai|mistral\.ai|api-docs\.deepseek\.com|qwenlm\.github\.io|cohere\.com|www\.aboutamazon\.com|www\.ai21\.com|www\.aleph-alpha\.com|huggingface\.co)\//;
    expect(BACKFILL_MODELS.length).toBeGreaterThanOrEqual(140);
    const seen = new Set<string>();
    for (const m of BACKFILL_MODELS) {
      expect(m.url, m.model).toMatch(OFFICIAL);
      expect(m.quote.length, m.model).toBeGreaterThanOrEqual(20);
      expect(m.date >= '2024-12-01' && m.date <= '2026-11-30', `${m.model} ${m.date}`).toBe(true);
      const k = `${m.developer}|${m.model.toLowerCase()}`;
      expect(seen.has(k), k).toBe(false);
      seen.add(k);
      if (m.kind === 'repository') expect(m.repo && m.url.endsWith(m.repo)).toBeTruthy();
      if (m.dateBasis === 'repository_created') expect(m.kind, `${m.model}: only a repository date can be a fallback`).toBe('repository');
      expect(m.dateText.length, m.model).toBeGreaterThan(5);
    }
    for (const d of BACKFILL_DISCLOSURES) expect(BACKFILL_MODELS.some((m) => m.model === d.model), d.model).toBe(true);
    for (const c of BACKFILL_COMPUTE) expect(c.date >= '2025-12-01' && c.date <= '2026-11-30', c.url).toBe(true);
    // the date rule: the developer's announcement; the repository's creation date only as a fallback (3 of the releases)
    expect(BACKFILL_MODELS.filter((m) => m.dateBasis === 'repository_created').length).toBeLessThanOrEqual(5);
  });

  it('creates candidates only for entries whose words and date are found again; the disclosure facts attach to the model record', async () => {
    const ctx = await setup();
    const { db } = ctx;
    const missing = BACKFILL_MODELS.find((m) => m.kind === 'page')!.url;   // this page "changed": its words are gone
    const pages = new Map<string, string>();
    const add = (url: string, text: string) => pages.set(url, `${pages.get(url) ?? '<html><body>'} <p>${text.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</p>`);
    for (const m of BACKFILL_MODELS) {
      const readme = `https://huggingface.co/${m.repo}/raw/main/README.md`;
      if (m.kind === 'repository') { add(readme, m.quote); pages.set(`https://huggingface.co/api/models/${m.repo}`, JSON.stringify({ createdAt: `${m.date}T00:00:00.000Z` })); }
      else if (m.url !== missing) add(m.url, `${m.quote} ${m.weightsQuote ?? ''} ${m.licenceQuote ?? ''}`);
      if (m.url === missing) continue;
      // a GitHub repository page refuses the client (as it did the verifier): the date is read from its raw README
      const gh = m.dateSource && /^https:\/\/github\.com\/([^/]+\/[^/]+)$/.exec(m.dateSource);
      if (m.dateBasis === 'announcement') add(gh ? `https://raw.githubusercontent.com/${gh[1]}/HEAD/README.md` : m.dateSource ?? (m.kind === 'repository' ? readme : m.url), m.dateText);
      for (const x of m.extra ?? []) add(x.url, x.quote);
    }
    for (const d of BACKFILL_DISCLOSURES) for (const v of [d.compute, d.evals, d.external, d.framework, d.legal]) if (v) add(v.url, v.quote);
    for (const c of BACKFILL_COMPUTE) { add(c.url, c.quote); add(c.url, c.dateText); }
    const fetcher: Fetcher = async (url) => {
      const u = String(url);
      if (u.endsWith('/robots.txt')) return new Response('', { status: 404 });
      const b = pages.get(u);
      return b == null ? new Response('not found', { status: 404 }) : new Response(b, { status: 200, headers: { 'content-type': u.includes('/api/models/') ? 'application/json' : u.endsWith('.md') ? 'text/plain' : 'text/html' } });
    };
    const out = await runBackfill(db, { http: createHttpClient({ purpose: 'collector', fetcher, gapMs: 0 }) });
    expect(out.verify.models.failed.map((f) => f.url)).toEqual(BACKFILL_MODELS.filter((m) => m.url === missing).map((m) => m.url));
    const nMissing = BACKFILL_MODELS.filter((m) => m.url === missing).length;
    expect(out.models.created).toBe(BACKFILL_MODELS.length - nMissing);
    expect(out.compute.created).toBe(BACKFILL_COMPUTE.length);
    expect(out.errors).toEqual([]);
    const states = (await db.query<{ state: string; n: number }>(`SELECT state, count(*)::int AS n FROM obs_records WHERE dataset IN ('ai-models','observatory-developments') GROUP BY 1`)).rows;
    expect(states).toEqual([{ state: 'candidate', n: BACKFILL_MODELS.length - nMissing + BACKFILL_COMPUTE.length }]);
    // the Model Disclosure tracker reads the same model records (preview: candidates)
    const fr = OBSERVATORY_PRODUCTS['frontier-ai'];
    const disc = await trackerRows(db, fr.trackers.find((t) => t.key === 'disclosures')!, { pageSize: '100' }, 'preview');
    expect(disc.total).toBe(BACKFILL_DISCLOSURES.length);
    const kolibri = disc.items.find((x: any) => x.values.model === 'Kolibri 1')!;
    expect(kolibri.values).toMatchObject({ compute: 'stated', compute_text: 'FLOPS: 6.4e23', evals: 'not_found', checked: '2026-12-01' });
    expect(disc.items.find((x: any) => x.values.model === 'Mistral Large 4')!.values).toMatchObject({ compute: 'partial' });   // hardware only
    expect(disc.items.find((x: any) => x.values.model === 'Mistral Large 4')!.values.disclosed).not.toContain('training_compute');
    const matrix: any = await chartData(db, 'frontier-ai', fr.charts.find((c) => c.id === 'disclosure_matrix')!, 'preview');
    expect(matrix.rows.length).toBeGreaterThan(5);
    expect(matrix.cells.find((c: any) => c.row === 'Aleph Alpha' && c.column === 'training_compute')).toMatchObject({ n: 1 });
    // licences quoted from the page; the verifier's open questions left to a person (never decided by the backfill)
    const field = async (model: string, col: string) => (await db.query<any>(`SELECT t.${col} AS v FROM aim_models t JOIN obs_records o ON o.id = t.id WHERE t.model_name = $1 AND o.state = 'candidate'`, [model])).rows[0]?.v;
    if (BACKFILL_MODELS.find((m) => m.model === 'Jamba2')!.url !== missing) expect(await field('Jamba2', 'licence_stated')).toBe('Apache 2.0 — “We are proud to release both under the Apache 2.0 License”');
    expect(BACKFILL_MODELS.filter((m) => m.needsPerson).map((m) => m.model).sort()).toEqual(['ERNIE 5.5 Flash Preview', 'Falcon-H1R', 'GLM-4.5', 'Granite 3.2']);
    expect(await field('GLM-4.5', 'needs_person')).toMatch(/^Fable re-check .*2025-07-28/);
    expect(await field('Command A+', 'needs_person')).toMatch(/Which model card\?/);
    // open data (owner decision of 1 Dec 2026): every row with the licence and the method, CSV safe for spreadsheets
    const od = await trackerOpenData(db, fr.trackers.find((t) => t.key === 'disclosures')!, 'preview');
    expect(od.items.length).toBe(BACKFILL_DISCLOSURES.length);
    const csv = openDataCsv(od).split('\r\n');
    expect(csv[0]!.split(',').slice(0, 2)).toEqual(['id', 'title']);   // the header first: machine-readable
    expect(new Set(csv[0]!.split(',')).size, 'every column name once').toBe(csv[0]!.split(',').length);
    expect(csv.length).toBe(BACKFILL_DISCLOSURES.length + 2);   // header, rows, final line break
    const pkg = openDataPackage(od, { slug: 'frontier-ai', csvPath: '/x.csv', methodPath: '/v1/observatories/frontier-ai/method', licence: { id: 'CC-BY-4.0', name: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' }, citation: null });
    expect(pkg.resources[0]!.schema.fields.map((f) => f.name)).toEqual(csv[0]!.split(','));
    expect(pkg.licenses[0]).toMatchObject({ name: 'CC-BY-4.0', path: 'https://creativecommons.org/licenses/by/4.0/' });
    expect(openDataCsv({ ...od, items: [{ ...od.items[0], title: '=HYPERLINK("x")' }] }).split('\r\n')[1]).toContain(`"'=HYPERLINK(""x"")"`);
    // the same release is completed, never duplicated, when the backfill runs again
    const again = await runBackfill(db, { http: createHttpClient({ purpose: 'collector', fetcher, gapMs: 0 }) });
    expect(again.models.created).toBe(0);
    // key-question figures are served with the headlines, marked as not repeated in the tiles
    const hs: any = await headlines(db, 'frontier-ai', 'preview');
    expect(hs.headlines.find((h: any) => h.id === 'open_recent')).toMatchObject({ kind: 'share', tile: false });
  }, 600_000);

  it('databases vs observatories (1 Dec 2026): the research observatory never lists papers; its counts link to the database', async () => {
    const r = OBSERVATORY_PRODUCTS['ai-research'];
    const papers = r.trackers.find((t) => t.key === 'papers')!;
    expect(papers.view).toBe('link');
    expect(publicTracker(papers)).toMatchObject({ database: RESEARCH_PUBLICATIONS_DB, open_data: null });
    expect(r.trackers.some((t) => t.key === 'institutions')).toBe(false);
    for (const c of r.charts.filter((x) => x.tracker === 'papers')) expect(c.link?.href, c.id).toBe(RESEARCH_PUBLICATIONS_DB.href);
    for (const t of OBSERVATORY_PRODUCTS['frontier-ai'].trackers.filter((x) => x.view === 'table'))
      expect(publicTracker(t).open_data, t.key).toMatchObject({ formats: ['json', 'csv', 'datapackage'], path: `/v1/observatories/frontier-ai/trackers/${t.key}/data` });
    const { db } = await setup();
    const sum = await trackerLinkSummary(db, papers, {}, 'preview');
    expect(sum).toMatchObject({ view: 'link', total: 0, database: RESEARCH_PUBLICATIONS_DB });
    expect((sum as any).items).toBeUndefined();
  }, 120_000);

  it('migration 338: site search knows every observatory record type; a hit opens a page that exists', async () => {
    const { db } = await setup();
    const types = ['ai-models', 'research-publications', 'safety-commitments', 'safety-frameworks', 'strategic-measures', 'ai-risk-register', 'ai-security-incidents',
      'ai-risk-assessments', 'socioeconomic-evidence', 'socioeconomic-indicators', 'public-opinion-ai', 'observatory-developments'];
    const reg = (await db.query<{ doc_type: string; arm: string }>(`SELECT doc_type, arm FROM search_sources WHERE doc_type = ANY($1::text[])`, [types])).rows;
    expect(reg.map((r) => r.doc_type).sort()).toEqual([...types].sort());
    expect(new Set(reg.map((r) => r.arm))).toEqual(new Set(['observatories']));
    const ui = JSON.parse(readFileSync(new URL('../../site/src/content/search/ui.json', import.meta.url), 'utf8'));
    for (const t of types) expect(ui.types[t]?.one, t).toBeTruthy();
    // the address of a hit: Research Publications opens its database; another observatory record its observatory's trackers
    const def = (await db.query<{ v: string }>(`SELECT pg_get_viewdef('obs_search_source'::regclass) AS v`)).rows[0]!.v;
    expect(def).toContain('/research-publications/?q=');
    expect(def).toContain('#trackers');
  }, 120_000);

  it('migration 335: a disclosure fact needs its source', async () => {
    const { db } = await setup();
    const today = new Date().toISOString().slice(0, 10);
    await expect(createRecord(db, AI_MODELS, { key: 'test:d1', fields: { title: 'Sample Model D (Sample Developer)', model_name: 'Sample Model D', developer_name: 'Sample Developer', announced_on: today,
      status_as_of: today, compute_stated: '1e24 FLOP (sample)' } }, { name: 'test', kind: 'system' })).rejects.toThrow(/aim_disclosure_with_source|check constraint/);
    expect(readmeText('---\nlicense: mit\n---\n# Title\n**Kolibri** is [a model](https://x.example).')).toBe('Title Kolibri is a model.');
  }, 120_000);
});
