// "Ask aipolicy" research assistant (in build; docs/RESEARCH-ASSISTANT.md). The rules under test: the guided mode maps a
// question by transparent keyword rules (no AI) and returns PUBLISHED data only (a case in review, a candidate, a hidden
// entry, an unlisted database never appear); counts and comparisons, never a ranking or a score; records with citations,
// source links and licences; related records from confirmed links only; exports and saved sessions for signed-in readers
// only, each reader their own; usage counted without any question text; the page switch; and the AI answering mode, which
// runs only through the AI gate as task ask_aipolicy — refused while AI is paused and while the task is off (its default).
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import { describe, expect, it } from 'vitest';
import { setup, staffCaller, reader as newReader } from './helpers.js';
import { createApp } from '../src/app.js';
import { createAi, ensureAiPrices } from '../src/ai/llm.js';
import { writeAiControl, readAiControl, clearAiControlCache } from '../src/ai/control.js';
import { readAiTasks, taskFor, writeAiTask, clearAiTaskCache } from '../src/ai/tasks.js';
import { syncSearch } from '../src/modules/search/sync.js';
import { unzipStore } from '../src/core/zip.js';
import { TOPIC_RULES, SECTOR_RULES } from '../src/modules/research-assistant/index.js';
import { SECTORS } from '../src/modules/intelligence/sectors.js';
import type { AiConfig } from '../src/config.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
const CONTENT = JSON.parse(fs.readFileSync(new URL('../../site/src/content/research-assistant.json', import.meta.url), 'utf8'));
const SECRET_WORDS = ['Unpublishedcase', 'Hiddenentry', 'Candidaterecord', 'Draftlaw'];

async function seed(ctx: Ctx) {
  const db = ctx.db;
  const staff = (await db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,'Test analyst','analyst','x',false) RETURNING id`,
    [`a-${crypto.randomBytes(4).toString('hex')}@staff.test`])).rows[0]!.id;
  await db.query(`INSERT INTO im_cases (id, key, title, country, state, year, sector, summary) VALUES
    ('IM-AAAAAA','k1','Welfare benefits algorithm discrimination case','NL','in_review',2023,'social_benefits','A sample published case about a welfare risk model.'),
    ('IM-BBBBBB','k2','Unpublishedcase welfare benefits algorithm','NL','in_review',2024,'social_benefits','Not published.'),
    ('IM-CCCCCC','k3','Hospital triage discrimination case','DE','in_review',2021,'health','A sample published health case.')`);
  await db.query(`UPDATE im_cases SET state = 'published', published_at = now(), first_published_at = now(), published_by = 'Test' WHERE id IN ('IM-AAAAAA','IM-CCCCCC')`);
  await db.query(`INSERT INTO im_sources (case_id, position, url, title, publisher) VALUES ('IM-AAAAAA', 1, 'https://court.example.org/ruling', 'Ruling', 'Sample court')`);
  const law = (await db.query<{ id: string }>(`INSERT INTO intel_records (kind, subtype, country, title, state, published_at, adopted_on, sectors, official_url) VALUES
    ('legal','law','NL','Sample welfare algorithms law','published', now(), '2024-05-02', '{social_protection}', 'https://law.example.org/act') RETURNING id::text AS id`)).rows[0]!.id;
  await db.query(`INSERT INTO intel_records (kind, subtype, country, title, state) VALUES ('legal','law','NL','Draftlaw welfare benefits algorithms','awaiting_verification')`);
  await db.query(`INSERT INTO algo_snapshots (id, kind, data_as_of) VALUES ('s1','baseline', now())`);
  await db.query(`INSERT INTO algo_sources (id, name, kind, url, ingested, refresh_mode, licence) VALUES ('nl-reg','Sample register','official_register','https://register.example.org',true,'automatic','CC0-1.0')`);
  for (const [id, title, hidden] of [['AR-1', 'Benefits fraud risk algorithm', false], ['AR-3', 'Hiddenentry benefits algorithm', true]] as const)
    await db.query(`INSERT INTO algo_systems (id, kind, source_id, source_record_id, entry_url, retrieved_at, jurisdiction, level, public_body, name_original, first_seen, last_seen, policy_area, policy_area_basis, start_year, hidden_at)
      VALUES ($1,'system','nl-reg',$1,$2, now(),'NL','national','Sample Benefits Agency',$3,'s1','s1','social_benefits','source_field',2020,$4)`, [id, `https://register.example.org/e#${id}`, title, hidden ? new Date() : null]);
  for (const [id, title, state] of [['EN-0000000A', 'Fine for welfare algorithm', 'published'], ['EN-0000000B', 'Candidaterecord welfare algorithm', 'candidate']] as const)
    await db.query(`INSERT INTO obs_records (id, dataset, record_type, key, title, country, year, state, origin, created_by, created_by_kind, approved_by_staff, published_by_staff, approved_at, published_at, first_published_at)
      VALUES ($1,'enforcement','enf_actions',$1,$2,'NL',2025,$3,'manual','Test','person',$4,$4,$5,$5,$5)`, [id, title, state, state === 'published' ? staff : null, state === 'published' ? new Date() : null]);
  await db.query(`INSERT INTO enf_actions (id) VALUES ('EN-0000000A'), ('EN-0000000B')`);
  await db.query(`INSERT INTO obs_links (record_id, target_type, target_id, relation, basis, state, created_by, confirmed_by) VALUES
    ('EN-0000000A','im_cases','IM-AAAAAA','RELATES_TO','shared_source_document','proposed','rule',NULL),
    ('EN-0000000A','intel_records',$1,'APPLIES','person','confirmed','Test analyst','Test analyst')`, [law]);
  await syncSearch(db);
  return { law };
}

function keys(v: unknown, out: string[] = []): string[] {
  if (Array.isArray(v)) for (const x of v) keys(x, out);
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { out.push(k); keys(x, out); }
  return out;
}
const RANKING_KEY = /rank|score|index|weight|rating|percentile|^top|composite|^order_by|sort_by/i;
const noRanking = (v: unknown, where: string) => { for (const k of keys(v).filter((x) => !x.startsWith('not_'))) expect(k, `${where}: ${k}`).not.toMatch(RANKING_KEY); };
const noSecret = (v: unknown) => { const t = JSON.stringify(v); for (const w of SECRET_WORDS) expect(t).not.toContain(w); };

const ALL_RECORD_DATASETS = ['incident-map', 'law-and-standards', 'algorithm-register', 'enforcement', 'procurement'];
const post = async (ctx: Ctx, path: string, body: unknown, headers: Record<string, string> = {}) => ctx.callAnon('POST', `/v1/research-assistant${path}`, body, headers);

async function reader(ctx: Ctx, email: string) {
  const before = ctx.sent.length;
  await ctx.callAnon('POST', '/v1/account/login', { email });
  const token = /token=([A-Za-z0-9_-]+)/.exec(ctx.sent[before]!.text)![1]!;
  return (await (await ctx.callAnon('POST', '/v1/account/session', { token })).json() as { token: string }).token;
}

describe('Ask aipolicy: guided research (no AI)', () => {
  it('meta: in build, not part of a subscription, AI mode not available, every listed database with what it can and cannot answer', async () => {
    const ctx = await setup();
    await seed(ctx);
    const m = await (await ctx.callAnon('GET', '/v1/research-assistant/meta')).json() as any;
    expect(m).toMatchObject({ in_build: true, visible: true, subscription: false, ai_mode: { available: false } });
    expect(m.rules.themes.length).toBe(TOPIC_RULES.length);
    const listed = (await (await ctx.callAnon('GET', '/v1/datasets')).json() as any).items.map((d: any) => d.id);
    expect(m.datasets.map((d: any) => d.id).sort()).toEqual([...listed].sort());
    const byId = (id: string) => m.datasets.find((d: any) => d.id === id);
    expect(byId('bias-registry')).toMatchObject({ can: { list_records: false }, limits: ['aggregate_only'], missing_data: null });
    expect(byId('enforcement')).toMatchObject({ can: { list_records: true, sector: false }, missing_data: { published: 1 } });
    expect(byId('enforcement').limits).toContain('no_sector_field');
    expect(byId('incident-map').missing_data).toMatchObject({ published: 2, without_jurisdiction: 0, without_year: 0 });
    expect(byId('procurement')).toBeUndefined();   // removed from the public platform (migration 256): not a listed database
    expect(byId('incident-map').dictionary_url).toBe('/v1/incidents/dictionary.json');
    expect(m.notes.absence).toMatch(/Absence of records is not absence of activity/);
    noRanking(m, 'meta');
    // every rule points to a sector that exists; the page words every theme and every limit; "in build", never a subscription
    for (const r of TOPIC_RULES) expect(CONTENT.step2.themes[r.id], r.id).toEqual(expect.any(String));
    for (const l of ['aggregate_only', 'not_record_based', 'no_sector_field', 'no_code_for_sector', 'no_records_published', 'no_match']) expect(CONTENT.limits[l], l).toEqual(expect.any(String));
    // Launch wording pass (1 Dec 2026, docs/WORDING-PACK-LAUNCH.md): the page is shown only while Ask operates, so it
    // carries no status badge and no "in build"; the guided page is free; the chat is for paying subscribers only
    // (never "not part of any subscription").
    expect(CONTENT.badge).toBe('');
    expect(JSON.stringify(CONTENT)).not.toMatch(/\bin build\b/i);
    expect(CONTENT.notice).toMatch(/^This guided research page is free to use\./);
    expect(CONTENT.notice).toMatch(/one free question with a free account; after that, it is for paying subscribers/);   // owner, 2 Dec 2026
    expect(CONTENT.notice).not.toMatch(/not part of any subscription/i);
    expect(JSON.stringify(CONTENT)).not.toMatch(/countries tracked|peer-reviewed|ranking of|best|worst|score/i);
    for (const r of SECTOR_RULES) expect(SECTORS.some((s) => s.code === r.sector), r.sector).toBe(true);
  });

  it('plan: transparent keyword rules map the text to databases, sectors, jurisdictions, years, fields and words; plainly says when nothing matched', async () => {
    const ctx = await setup();
    await seed(ctx);
    const r = await post(ctx, '/plan', { text: 'Discrimination by welfare benefit algorithms in the Netherlands since 2020, and court rulings on facial recognition' });
    expect(r.status).toBe(200);
    const p = await r.json() as any;
    expect(p.in_build).toBe(true);
    expect(p.matched.themes.map((t: any) => t.theme)).toEqual(expect.arrayContaining(['incidents', 'public_sector_systems', 'enforcement']));
    expect(p.matched.themes.find((t: any) => t.theme === 'incidents').term).toBe('discrimination');
    expect(p.matched.sectors).toEqual([{ sector: 'welfare', label: 'Welfare and social protection', term: 'welfare' }]);
    expect(p.matched.jurisdictions).toEqual([{ code: 'NL', name: 'Netherlands', term: 'the netherlands' }]);
    expect(p.matched.years).toEqual({ from: 2020, to: null });
    expect(p.matched.words).toEqual(['facial', 'recognition']);
    expect(p.query).toMatchObject({ jurisdictions: ['NL'], sectors: ['welfare'], from: 2020, to: null, words: ['facial', 'recognition'] });
    expect(p.query.datasets).toEqual(expect.arrayContaining(['incident-map', 'algorithm-register', 'enforcement']));
    expect(p.datasets.find((d: any) => d.dataset === 'incident-map')).toMatchObject({ reason: 'rule' });
    expect(p.matched_nothing).toBe(false);
    // dictionary fields whose label or values contain a word
    expect(p.matched.fields.some((f: any) => f.dataset === 'incident-map')).toBe(true);
    // chosen databases come first; nothing matched is said plainly
    const n = await (await post(ctx, '/plan', { text: 'qwxz plorf', choices: { datasets: ['enforcement'] } })).json() as any;
    expect(n.matched_nothing).toBe(true);
    expect(n.datasets).toEqual([{ dataset: 'enforcement', reason: 'chosen', themes: [] }]);
    expect((await post(ctx, '/plan', { text: '' })).status).toBe(400);
    expect((await post(ctx, '/plan', { text: 'x', choices: { datasets: ['DROP TABLE'] } })).status).toBe(400);
  });

  it('results: published data only; counts and comparisons, never a ranking or a score; citations, sources, licences; confirmed links only', async () => {
    const ctx = await setup();
    const { law } = await seed(ctx);
    const r = await post(ctx, '/results', { query: { datasets: ALL_RECORD_DATASETS, jurisdictions: ['NL', 'DE'], sectors: ['welfare'] } });
    expect(r.status).toBe(200);
    const d = await r.json() as any;
    noSecret(d);
    noRanking(d, 'results');
    const b = (id: string) => d.datasets.find((x: any) => x.dataset === id);
    expect(b('incident-map')).toMatchObject({ applicable: true, published: 1, records: [{ id: 'IM-AAAAAA', country: 'NL', year: 2023 }] });
    expect(b('incident-map').by_jurisdiction).toEqual([{ code: 'DE', name: 'Germany', published: 0, published_any: 1 }, { code: 'NL', name: 'Netherlands', published: 1, published_any: 1 }]);   // by name, with zeros (and what exists without the other filters: Phase 5 fix 4)
    expect(b('incident-map').by_year).toEqual([{ year: 2023, published: 1 }]);
    const rec = b('incident-map').records[0];
    expect(rec.url).toBe('https://aipolicy.ai/registry/incident-map/case/?id=IM-AAAAAA');
    expect(rec.sources).toEqual([{ url: 'https://court.example.org/ruling', title: 'Ruling', publisher: 'Sample court' }]);
    expect(rec.citation).toContain('IM-AAAAAA');
    expect(rec.related).toEqual([]);   // the only link to this case is proposed by a rule: never shown
    expect(b('algorithm-register')).toMatchObject({ published: 1, records: [{ id: 'AR-1', source_licence: 'CC0-1.0' }] });   // the hidden entry never
    expect(b('law-and-standards')).toMatchObject({ published: 1, records: [{ id: law, sources: [{ url: 'https://law.example.org/act' }] }] });
    // Enforcement records no sector: said, not guessed; its count without the sector filter is given
    expect(b('enforcement')).toMatchObject({ applicable: false, published: null, published_without_sector_filter: 1, records: [] });
    expect(b('enforcement').limits).toContain('no_sector_field');
    expect(b('procurement')).toBeUndefined();   // asked for, but removed (migration 256): left out, like any unlisted database
    expect(b('incident-map').fields.length).toBeGreaterThan(0);
    expect(d.notes.absence).toMatch(/not absence of activity/);
    // without a sector: the published enforcement record, with its confirmed link to the law (the proposed one is absent)
    const e = await (await post(ctx, '/results', { query: { datasets: ['enforcement'] } })).json() as any;
    expect(e.datasets[0].records.map((x: any) => x.id)).toEqual(['EN-0000000A']);
    expect(e.datasets[0].records[0].related).toEqual([expect.objectContaining({ dataset: 'law-and-standards', id: law, relation_label: 'Applies' })]);
    // words are looked for in the published records; the count without them is given
    const w = await (await post(ctx, '/results', { query: { datasets: ['incident-map'], words: ['hospital'] } })).json() as any;
    expect(w.datasets[0]).toMatchObject({ published: 1, published_without_words: 2, records: [{ id: 'IM-CCCCCC' }] });
    const s = await (await post(ctx, '/results', { query: { datasets: ['incident-map'], words: ['unpublishedcase'] } })).json() as any;
    expect(s.datasets[0].published).toBe(0);
    // records are listed by title, never by any measure
    const all = await (await post(ctx, '/results', { query: { datasets: ['incident-map'] } })).json() as any;
    expect(all.datasets[0].records.map((x: any) => x.title)).toEqual(['Hospital triage discrimination case', 'Welfare benefits algorithm discrimination case']);
    // an unlisted database takes no part and is named
    await ctx.db.query(`UPDATE ds_datasets SET status = 'planned', public = false WHERE id = 'enforcement'`);
    const u = await (await post(ctx, '/results', { query: { datasets: ['enforcement', 'incident-map'] } })).json() as any;
    expect(u.datasets.map((x: any) => x.dataset)).toEqual(['incident-map']);
    expect(u.not_available).toEqual(['enforcement']);
    expect((await post(ctx, '/results', { query: { datasets: [] } })).status).toBe(400);
  });

  it('export and saved sessions: signed-in readers only, each their own; usage is counted without any question text', async () => {
    const ctx = await setup();
    await seed(ctx);
    const query = { datasets: ['incident-map', 'algorithm-register'], jurisdictions: ['NL'] };
    expect((await post(ctx, '/export?format=csv', { query })).status).toBe(401);
    const t1 = await reader(ctx, 'r1@example.org'), t2 = await reader(ctx, 'r2@example.org');
    const auth = (t: string) => ({ authorization: `Bearer ${t}` });
    const csv = await post(ctx, '/export?format=csv', { query }, auth(t1));
    expect(csv.status).toBe(200);
    const text = await csv.text();
    expect(text.split('\r\n')[0]).toContain('dataset,dataset_name,id,title');
    expect(text).toContain('IM-AAAAAA');
    expect(text).toContain('AR-1');
    for (const w of SECRET_WORDS) expect(text).not.toContain(w);
    const xl = await post(ctx, '/export?format=xlsx', { query }, auth(t1));
    expect(xl.headers.get('content-type')).toMatch(/spreadsheetml/);
    const zip = unzipStore(new Uint8Array(await (await post(ctx, '/export?format=r', { query }, auth(t1))).arrayBuffer()));
    expect([...zip.keys()].sort()).toEqual(['aipolicy-research/README.txt', 'aipolicy-research/load.R', 'aipolicy-research/research_records.csv']);
    expect(new TextDecoder().decode(zip.get('aipolicy-research/load.R'))).toContain('attr(d[["citation"]], "label")');
    const js = await (await post(ctx, '/export?format=json', { query }, auth(t1))).json() as any;
    expect(js.datasets.map((d: any) => d.dataset)).toEqual(['algorithm-register', 'incident-map']);   // Phase 1: in the order of the grouping
    expect((await post(ctx, '/export?format=pdf', { query }, auth(t1))).status).toBe(400);

    // sessions
    expect((await post(ctx, '/sessions', { title: 'x' })).status).toBe(401);
    const saved = await post(ctx, '/sessions', { title: 'Welfare algorithms NL', statement: 'Welfare benefit algorithms in the Netherlands', choices: { query } }, auth(t1));
    expect(saved.status).toBe(201);
    const s = await saved.json() as any;
    expect((await (await ctx.callAnon('GET', '/v1/research-assistant/sessions', undefined, auth(t1))).json() as any).items.map((x: any) => x.id)).toEqual([s.id]);
    expect((await (await ctx.callAnon('GET', '/v1/research-assistant/sessions', undefined, auth(t2))).json() as any).items).toEqual([]);
    expect((await ctx.callAnon('GET', `/v1/research-assistant/sessions/${s.id}`, undefined, auth(t2))).status).toBe(404);
    expect((await ctx.callAnon('DELETE', `/v1/research-assistant/sessions/${s.id}`, undefined, auth(t2))).status).toBe(404);
    expect((await (await ctx.callAnon('GET', `/v1/research-assistant/sessions/${s.id}`, undefined, auth(t1))).json() as any).statement).toBe('Welfare benefit algorithms in the Netherlands');

    // usage: counts only — the plan's text is stored nowhere except in the saved session
    await post(ctx, '/plan', { text: 'Zyxwvutsrq welfare algorithms' });
    const cols = (await ctx.db.query<any>(`SELECT column_name FROM information_schema.columns WHERE table_name = 'ra_usage_daily' ORDER BY ordinal_position`)).rows.map((r) => r.column_name);
    expect(cols).toEqual(['day', 'event', 'dataset', 'n']);
    const dump = JSON.stringify((await ctx.db.query(`SELECT * FROM ra_usage_daily`)).rows) + JSON.stringify((await ctx.db.query(`SELECT * FROM settings`)).rows) + JSON.stringify((await ctx.db.query(`SELECT * FROM admin_audit`).catch(() => ({ rows: [] }))).rows);
    expect(dump).not.toMatch(/Zyxwvutsrq|Welfare benefit algorithms in the Netherlands/);
    const adm = await staffCaller(ctx, 'admin');
    const ov = await (await adm('GET', '/automation/research-assistant')).json() as any;
    expect(ov.usage.totals).toEqual(expect.arrayContaining([{ event: 'plan', n: 1 }, { event: 'export_csv', n: 1 }, { event: 'session_saved', n: 1 }]));
    expect(ov.usage.saved_sessions).toBe(1);
    expect(JSON.stringify(ov)).not.toMatch(/Zyxwvutsrq|Welfare algorithms NL|Netherlands/);
    // the reader deletes it; deleting the account deletes every session
    expect((await ctx.callAnon('DELETE', `/v1/research-assistant/sessions/${s.id}`, undefined, auth(t1))).status).toBe(200);
    await post(ctx, '/sessions', { title: 'Second' }, auth(t2));
    await ctx.callAnon('DELETE', '/v1/account/me', undefined, auth(t2));
    expect(Number((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM ra_sessions`)).rows[0].n)).toBe(0);
  });

  it('admin: the page switch (administrators only, logged) hides the public API, except a reader\'s own sessions', async () => {
    const ctx = await setup();
    await seed(ctx);
    const editor = await staffCaller(ctx, 'editor');
    expect((await editor('GET', '/automation/research-assistant')).status).toBe(403);
    const adm = await staffCaller(ctx, 'admin');
    expect((await adm('POST', '/automation/research-assistant/page', { visible: false })).status).toBe(400);   // a reason is required
    expect((await adm('POST', '/automation/research-assistant/page', { visible: false, reason: 'Test: hide' })).status).toBe(200);
    expect(await (await ctx.callAnon('GET', '/v1/research-assistant/meta')).json()).toMatchObject({ in_build: true, visible: false });
    expect((await post(ctx, '/plan', { text: 'welfare' })).status).toBe(404);
    expect((await post(ctx, '/results', { query: { datasets: ['incident-map'] } })).status).toBe(404);
    const t = await reader(ctx, 'r3@example.org');
    expect((await ctx.callAnon('GET', '/v1/research-assistant/sessions', undefined, { authorization: `Bearer ${t}` })).status).toBe(200);
    const log = (await ctx.db.query<any>(`SELECT action FROM admin_audit ORDER BY id DESC LIMIT 1`)).rows[0];
    expect(log.action).toBe('hid the research assistant page');
    await adm('POST', '/automation/research-assistant/page', { visible: true, reason: 'Test: show' });
    expect((await post(ctx, '/plan', { text: 'welfare' })).status).toBe(200);
  });
});

// ------------------------------------------------------------------ AI answering mode (built, off)
function provider(answer: unknown) {
  const bodies: any[] = [];
  const server = http.createServer((req, res) => {
    let raw = ''; req.on('data', (c) => (raw += c)); req.on('end', () => {
      bodies.push(raw ? JSON.parse(raw) : {});
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ id: 'resp_1', object: 'response', model: 'gpt-6-luna', status: 'completed',
        output: [{ type: 'message', id: 'm1', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: JSON.stringify(answer), annotations: [] }] }],
        usage: { input_tokens: 1000, output_tokens: 200, total_tokens: 1200 } }));
    });
  });
  return new Promise<{ base: string; bodies: any[]; close: () => void }>((resolve) => server.listen(0, () =>
    resolve({ base: `http://127.0.0.1:${(server.address() as { port: number }).port}`, bodies, close: () => server.close() })));
}
const aiCfg = (base: string): AiConfig => ({ enabled: true, startPaused: true, order: ['openai'], openai: { apiKey: 'test', model: 'gpt-6-luna', baseUrl: `${base}/oa` }, anthropic: { model: 'claude-opus-5-5' } });

describe('Ask aipolicy: AI answering mode (built, off)', () => {
  it('the task ask_aipolicy is seeded switched off with no budget of its own; the master control is unchanged and paused', async () => {
    const { db } = await setup();
    clearAiTaskCache(); clearAiControlCache();
    const t = taskFor(await readAiTasks(db, true), 'ask_aipolicy');
    expect(t).toMatchObject({ task: 'ask_aipolicy', enabled: false, openai_model: null, max_output_tokens: null, daily_usd: null, monthly_usd: null, max_calls_per_day: null });
    expect(await readAiControl(db, true, true)).toEqual({ paused: true, dailyUsd: 1.5, monthlyUsd: 40, askPerDay: null });
  });

  it('cannot run while AI is paused, nor while the task is off; when both allow it, it answers from published records only and every statement cites one', async () => {
    const ctx = await setup();
    await seed(ctx);
    await ensureAiPrices(ctx.db);
    const p = await provider({ insufficient: false, limits: ['Only two published records match.'],
      statements: [{ kind: 'finding', text: 'The case concerns a welfare risk model.', cites: ['S1'] }, { kind: 'interpretation', text: 'Uncited claim.', cites: [] }, { kind: 'fact', text: 'Invented source.', cites: ['S99'] }] });
    try {
      clearAiTaskCache(); clearAiControlCache();
      const ai = createAi(aiCfg(p.base), ctx.db);
      const app = createApp({ cfg: ctx.cfg, db: ctx.db, mail: async () => {}, captcha: async () => true, ai });
      // The Ask aipolicy chat is for paying subscribers only (owner, 30 Nov 2026): signed out → 401, not entitled → 403.
      const q = JSON.stringify({ question: 'Welfare benefits algorithm discrimination?' });
      expect((await app.request('/v1/research-assistant/answer', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://aipolicy.ai' }, body: q })).status).toBe(401);
      const free = await newReader(ctx, undefined, false);
      const r0 = await app.request('/v1/research-assistant/answer', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://aipolicy.ai', ...free.auth }, body: q });
      // Owner, 2 Dec 2026: a free account has ONE free question; while AI is paused it is refused honestly and not used up.
      expect([r0.status, await r0.json()]).toEqual([503, { error: 'answers_not_started', ai_state: 'paused', free_question: 'available' }]);
      const sub = await newReader(ctx);
      const ask = () => app.request('/v1/research-assistant/answer', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://aipolicy.ai', ...sub.auth }, body: q });
      const meta = async () => (await (await app.request('/v1/research-assistant/meta')).json() as any).ai_mode;
      // 1. AI paused (the default): no AI; the evidence-only answer (Phase 5), the provider is never called, the guided mode still works
      expect(await meta()).toEqual({ available: false, state: 'paused' });
      const r1 = await ask();
      expect(r1.status).toBe(200);
      expect(await r1.json()).toMatchObject({ mode: 'evidence_only', ai_state: 'paused', statements: [] });
      expect(p.bodies.length).toBe(0);
      expect((await app.request('/v1/research-assistant/plan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: 'welfare' }) })).status).toBe(200);
      // 2. AI switched on in this throw-away database, task still off (its default): refused
      await writeAiControl(ctx.db, { paused: false, dailyUsd: null, monthlyUsd: null }, 'Test Admin');
      clearAiControlCache();
      expect(await meta()).toEqual({ available: false, state: 'task_off' });
      expect(await (await ask()).json()).toMatchObject({ mode: 'evidence_only', ai_state: 'task_off' });
      expect(p.bodies.length).toBe(0);
      // 3. task switched on: one call through the gate, as task ask_aipolicy, with published records only
      await writeAiTask(ctx.db, 'ask_aipolicy', { enabled: true }, 'test: switch on in a throw-away database', 'Test Admin');
      expect(await meta()).toEqual({ available: true, state: 'available' });
      const r3 = await ask();
      expect(r3.status).toBe(200);
      const a = await r3.json() as any;
      expect(p.bodies.length).toBe(1);
      const sent = JSON.stringify(p.bodies[0]);
      for (const w of SECRET_WORDS) expect(sent).not.toContain(w);
      expect(a.statements).toEqual([{ kind: 'finding', text: 'The case concerns a welfare risk model.', cites: ['S1'] }]);   // uncited and invented citations removed
      expect(a.checks.dropped).toBe(2);
      expect(a.sources).toHaveLength(1);
      expect(a.sources[0].url).toMatch(/^https:\/\/aipolicy\.ai\//);
      expect((await ctx.db.query<any>(`SELECT task, ledger, account_id::text AS account FROM ai_runs ORDER BY id DESC LIMIT 1`)).rows[0]).toEqual({ task: 'ask_aipolicy', ledger: 'ask', account: sub.id });
      // 4. paused again: refused at once
      await writeAiControl(ctx.db, { paused: true, dailyUsd: null, monthlyUsd: null }, 'Test Admin');
      clearAiControlCache();
      expect(await (await ask()).json()).toMatchObject({ mode: 'evidence_only', ai_state: 'paused' });
      expect(p.bodies.length).toBe(1);
    } finally { p.close(); clearAiControlCache(); clearAiTaskCache(); }
  });
});
