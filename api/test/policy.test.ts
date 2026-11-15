import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { hashSecret } from '../src/crypto.js';
import { fakeAi } from '../src/ai/llm.js';
import { runIngest, type SourceConfig } from '../src/news/ingest.js';
import { runPolicyPipeline, reverifyInstruments, verifyProposal } from '../src/policy/pipeline.js';

const W = { 'x-admin-request': '1' };
const now = new Date().toUTCString();
const OFFICIAL_TEXT = 'The Ministry published the Draft Artificial Intelligence Regulations, 2026 for public consultation on 3 November 2026. Comments are invited until 15 December 2026. The regulations would require providers of high-risk AI systems to register with the Office of the Data Protection Commissioner.';
const PRESS_TEXT = 'Lawmakers in Nairobi are discussing a separate bill on AI in elections, local media reported, citing a committee member. The Elections (Technology) Bill was tabled in parliament.';
let page = OFFICIAL_TEXT;
const SOURCES: SourceConfig[] = [
  { id: 'ke-reg', name: 'Kenya — Ministry of ICT', homepage: 'https://ict.example', feed: 'https://ict.example/rss', country: 'KE', jurisdiction: 'KE', category: 'government', tier: 1, purpose: 'both', aiOnly: true, active: true },
  { id: 'ke-press', name: 'Example Daily', homepage: 'https://daily.example', feed: 'https://daily.example/rss', country: 'KE', jurisdiction: 'KE', category: 'media', tier: 2, purpose: 'news', aiOnly: true, active: true },
];
const rss = (t: string, u: string) => `<rss><channel><item><title>${t}</title><link>${u}</link><pubDate>${now}</pubDate><description>AI regulation.</description></item></channel></rss>`;
const fetcher = async (url: string) => {
  if (url.endsWith('/robots.txt')) return new Response('User-agent: *\nAllow: /');
  if (url === 'https://ict.example/rss') return new Response(rss('Ministry publishes draft AI regulations for consultation', 'https://ict.example/news/draft-ai-regulations'));
  if (url === 'https://daily.example/rss') return new Response(rss('Lawmakers discuss AI elections bill', 'https://daily.example/a/elections-bill'));
  if (url === 'https://ict.example/news/draft-ai-regulations') return new Response(`<p>${page}</p>`);
  if (url === 'https://daily.example/a/elections-bill') return new Response(`<p>${PRESS_TEXT}</p>`);
  return new Response('', { status: 404 });
};

let mode: 'new' | 'update' = 'new';
let knownId = '';
const ai = fakeAi((_task, input) => {
  const off = input.documents.findIndex((d: { official: boolean }) => d.official);
  const press = input.documents.findIndex((d: { official: boolean }) => !d.official);
  if (mode === 'update') return { proposals: [{ action: 'update', instrument_id: knownId, change_note: 'Consultation period extended to 31 January 2027.',
    fields: { title: null, original_title: null, doc_type: null, stage: null, binding: null, topics: null, authority: null, introduced_on: null, adopted_on: null, effective_on: null, next_milestone: 'End of consultation', next_milestone_on: '2027-01-31', summary: null },
    evidence: [{ field: 'next_milestone_on', quote: 'Comments are invited until 31 January 2027', source: 0 }, { field: 'next_milestone', quote: 'Comments are invited until 31 January 2027', source: 0 }], needs_official_source: false, confidence: 'high' }] };
  return { proposals: [
    { action: 'new', instrument_id: null, change_note: null,
      fields: { title: 'Draft Artificial Intelligence Regulations, 2026', original_title: null, doc_type: 'Draft legislation', stage: 'Proposed', binding: true, topics: ['risk_management'], authority: 'Ministry of ICT',
        introduced_on: '2026-11-03', adopted_on: '2026-12-01', effective_on: null, next_milestone: 'End of consultation', next_milestone_on: '2026-12-15',
        summary: 'Draft regulations would require providers of high-risk AI systems to register with the Office of the Data Protection Commissioner. They are open for comment until 15 December 2026.' },
      evidence: [
        { field: 'title', quote: 'published the Draft Artificial Intelligence Regulations, 2026', source: off },
        { field: 'doc_type', quote: 'published the Draft Artificial Intelligence Regulations, 2026', source: off },
        { field: 'stage', quote: 'for public consultation on 3 November 2026', source: off },
        { field: 'introduced_on', quote: 'for public consultation on 3 November 2026', source: off },
        { field: 'adopted_on', quote: 'the regulations were adopted on 1 December 2026', source: off },          // invented
        { field: 'next_milestone_on', quote: 'Comments are invited until 15 December 2026', source: off },
        { field: 'next_milestone', quote: 'Comments are invited until 15 December 2026', source: off },
        { field: 'summary', quote: 'require providers of high-risk AI systems to register with the Office of the Data Protection Commissioner', source: off },
        { field: 'binding', quote: 'The regulations would require providers', source: off },
        { field: 'topics', quote: 'providers of high-risk AI systems', source: off },
        { field: 'authority', quote: 'The Ministry published the Draft', source: off },
      ], needs_official_source: false, confidence: 'high' },
    { action: 'new', instrument_id: null, change_note: null,
      fields: { title: 'Elections (Technology) Bill', original_title: null, doc_type: 'Bill', stage: 'Proposed', binding: null, topics: ['elections'], authority: null, introduced_on: null, adopted_on: null, effective_on: null, next_milestone: null, next_milestone_on: null, summary: null },
      evidence: [{ field: 'title', quote: 'The Elections (Technology) Bill was tabled in parliament', source: press }, { field: 'doc_type', quote: 'The Elections (Technology) Bill was tabled', source: press },
        { field: 'stage', quote: 'Bill was tabled in parliament', source: press }, { field: 'topics', quote: 'a separate bill on AI in elections', source: press }],
      needs_official_source: false, confidence: 'low' },
  ] };
});

async function reviewer(ctx: Awaited<ReturnType<typeof setup>>) {
  await ctx.db.query(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ('ed@x.org','Edith','editor',$1,false)`, [await hashSecret('correct horse battery')]);
  const res = await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...W }, body: JSON.stringify({ email: 'ed@x.org', password: 'correct horse battery' }) });
  const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0]!;
  return (method: string, path: string, body?: unknown) => ctx.app.request('/admin/api' + path, { method, headers: { 'content-type': 'application/json', cookie, ...W }, body: body === undefined ? undefined : JSON.stringify(body) });
}

describe('country policy database', () => {
  it('seeds every UN member state and checks quotes and dates field by field', async () => {
    const { db } = await setup();
    expect((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM countries WHERE kind = 'country'`)).rows[0]!.n).toBe(196);
    const v = verifyProposal({ action: 'new', instrument_id: null, change_note: null, needs_official_source: false, confidence: 'high',
      fields: { title: 'X Act', original_title: null, doc_type: 'Regulation', stage: 'In force', binding: null, topics: null, authority: null, introduced_on: null, adopted_on: null, effective_on: '2025-08-02', next_milestone: null, next_milestone_on: null, summary: null },
      evidence: [{ field: 'title', quote: 'The X Act applies to all providers', source: 0 }, { field: 'effective_on', quote: 'The X Act applies to all providers from August', source: 0 }, { field: 'stage', quote: 'entered into force last year', source: 0 }] },
      [{ index: 0, id: 'a', url: 'u', publisher: 'p', official: true, text: 'The X Act applies to all providers from August. It entered into force last year.' }]);
    expect(Object.keys(v.fields).sort()).toEqual(['stage', 'title']);              // the date's quote does not state 2025
    expect(v.issues.join(' ')).toMatch(/effective_on.*does not state the year/);
    expect(Object.keys(v.fields)).not.toContain('doc_type');                        // no evidence at all
  });

  it('proposes from official and press sources, needs an official source to approve, and publishes per country', async () => {
    const ctx = await setup({}, { newsFetcher: fetcher as never, ai });
    await runIngest(ctx.db, SOURCES, fetcher as never);
    const r = await runPolicyPipeline(ctx.db, ai, fetcher as never);
    expect(r).toEqual(expect.objectContaining({ countries: 1, proposals: 2 }));
    const ed = await reviewer(ctx);
    const list = await (await ed('GET', '/policy/proposals')).json() as { items: any[] };
    const official = list.items.find((p) => p.fields.title.startsWith('Draft'));
    const pressOnly = list.items.find((p) => p.fields.title.startsWith('Elections'));
    expect(official.needs_official_source).toBe(false);
    expect(official.fields).not.toHaveProperty('adopted_on');                         // the invented adoption date was removed
    expect(official.grounding.issues.join(' ')).toMatch(/adopted_on/);
    expect(pressOnly.needs_official_source).toBe(true);

    expect((await ed('POST', `/policy/proposals/${pressOnly.id}/approve`, {})).status).toBe(400);
    const ok = await (await ed('POST', `/policy/proposals/${official.id}/approve`, {})).json() as { documentId: string };
    knownId = ok.documentId;
    expect((await ed('POST', `/policy/proposals/${pressOnly.id}/approve`, { official_url: 'https://parliament.example/bills/elections-technology' })).status).toBe(200);

    const countries = await (await ctx.call('GET', '/v1/hub/countries')).json() as { items: any[] };
    expect(countries.items).toHaveLength(198);
    const ke = countries.items.find((c) => c.code === 'KE');
    expect(ke).toEqual(expect.objectContaining({ name: 'Kenya', region: 'Africa', instruments: 1, in_progress: 1 }));     // the press-only bill has no summary, so it is not published
    const detail = await (await ctx.call('GET', '/v1/hub/countries/KE')).json() as { instruments: any[] };
    expect(detail.instruments[0]).toEqual(expect.objectContaining({ title: 'Draft Artificial Intelligence Regulations, 2026', stage: 'Proposed', introduced_on: '2026-11-03', next_milestone_on: '2026-12-15', sourceUrl: 'https://ict.example/news/draft-ai-regulations' }));
    expect(detail.instruments[0].sources[0]).toEqual(expect.objectContaining({ official: true }));
    expect(detail.instruments[0].timeline.map((t: any) => t.action)).toEqual(['created']);

    // An update: the consultation is extended. Only the changed fields are proposed.
    mode = 'update'; page = OFFICIAL_TEXT.replace('15 December 2026', '31 January 2027');
    await ctx.db.query(`UPDATE news_items SET policy_checked_at = NULL`);
    await ctx.db.query(`DELETE FROM news_item_texts`);
    const r2 = await runPolicyPipeline(ctx.db, ai, fetcher as never, { countries: ['KE'] });
    expect(r2.proposals).toBe(1);
    const upd = ((await (await ed('GET', '/policy/proposals?country=KE')).json()) as { items: any[] }).items[0];
    expect(upd).toEqual(expect.objectContaining({ action: 'update', document_id: knownId, current_title: 'Draft Artificial Intelligence Regulations, 2026' }));
    await ed('POST', `/policy/proposals/${upd.id}/approve`, {});
    const after = await (await ctx.call('GET', '/v1/hub/countries/KE')).json() as { instruments: any[] };
    expect(after.instruments[0].next_milestone_on).toBe('2027-01-31');
  });

  it('re-checks official pages weekly and proposes an update when the text changes', async () => {
    mode = 'update'; page = OFFICIAL_TEXT;
    const ctx = await setup({}, { newsFetcher: fetcher as never, ai });
    const { rows } = await ctx.db.query<{ id: string }>(`INSERT INTO hub_documents (title, jurisdiction, country, doc_type, stage, doc_date, summary, source_url, published, created_by)
      VALUES ('Draft AI Regulations','KE','KE','Draft legislation','Proposed','2026-11','Summary.','https://ict.example/news/draft-ai-regulations',true,'t') RETURNING id`);
    knownId = rows[0]!.id;
    expect(await reverifyInstruments(ctx.db, ai, fetcher as never)).toEqual(expect.objectContaining({ checked: 1, unchanged: 1 }));
    await ctx.db.query(`UPDATE hub_documents SET last_verified_at = now() - interval '8 days'`);
    page = OFFICIAL_TEXT.replace('15 December 2026', '31 January 2027');
    expect(await reverifyInstruments(ctx.db, ai, fetcher as never)).toEqual(expect.objectContaining({ changed: 1 }));
    expect((await ctx.db.query<{ n: number }>(`SELECT count(*)::int AS n FROM policy_proposals WHERE action = 'update'`)).rows[0]!.n).toBe(1);
  });
});
