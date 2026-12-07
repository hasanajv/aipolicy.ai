// aipolicy 2.0 Phase 7 — the mandatory acceptance tests of the brief (Part XII A–G) that no earlier test file proves on
// its own. docs/ACCEPTANCE.md maps EVERY criterion to the test that proves it (here or in another file) or says why it
// cannot be proven in a test. Runs on PGlite (npm test) and PostgreSQL (npm run test:pg).
//
// AI: the fake AI (fakeAi) or the real central gateway (createAi) talking to a local stand-in for the OpenAI HTTP API
// (no provider is contacted, no key is used, test-only prices). AI is unpaused only inside these throw-away databases.
import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { setup, staffCaller, testEngine } from './helpers.js';
import { openPglite, wrapPglite } from '../src/db-pglite.js';
import { migrate } from '../src/migrate.js';
import { seedCountries } from '../src/countries.js';
import { seedIntel } from '../src/intel/taxonomy.js';
import { createAi, fakeAi, AiUnavailable, type Ai } from '../src/ai/llm.js';
import { writeAiControl, clearAiControlCache } from '../src/ai/control.js';
import { clearAiTaskCache, readAiTasks } from '../src/ai/tasks.js';
import { writeAiLimits, clearAiLimitsCache } from '../src/ai/limits.js';
import { readBudget, writeBudget, clearBudgetCache, operationalCap, OWNER_LIMITS } from '../src/ai/budget.js';
import { frequencyOf, manualTargets } from '../src/modules/automation/schedules.js';
import { DATABASE_IDS, OBSERVATORIES } from '../src/modules/automation/targets.js';
import { STAGES } from '../src/jobs/monthly-update-cycle.js';
import { RUN_DATASETS } from '../src/jobs/monthly-update.js';
import { runDailyNewsWindow, DAILY_MAX } from '../src/news/window.js';
import type { AiConfig } from '../src/config.js';
import type { Db } from '../src/db.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIGRATIONS = path.join(root, 'migrations');
/** The first migration of aipolicy 2.0 (274_ai_cost_ledgers.sql). Everything before it is the platform as it existed. */
const FIRST_2_0 = '274';

beforeEach(() => { clearAiControlCache(); clearAiTaskCache(); clearBudgetCache(); clearAiLimitsCache(); });

/** A stand-in for the OpenAI Responses API: counts requests and answers with `answer(task)` (default {"answer":"ok"}). */
function provider(answer: (task: string, input: any) => unknown = () => ({ answer: 'ok' })) {
  let calls = 0;
  const server = http.createServer((req, res) => {
    let raw = ''; req.on('data', (c) => (raw += c)); req.on('end', () => {
      calls++;
      const body = raw ? JSON.parse(raw) : {};
      const task = String(body.text?.format?.name ?? '').replace(/_/g, '.');
      let input: unknown = null; try { input = JSON.parse(body.input); } catch { /* plain text */ }
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ id: 'r', object: 'response', model: body.model, status: 'completed',
        output: [{ type: 'message', id: 'm', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: JSON.stringify(answer(task, input)), annotations: [] }] }],
        usage: { input_tokens: 10, output_tokens: 5, total_tokens: 15 } }));
    });
  });
  return new Promise<{ base: string; calls: () => number; close: () => void }>((resolve) => server.listen(0, () =>
    resolve({ base: `http://127.0.0.1:${(server.address() as { port: number }).port}`, calls: () => calls, close: () => { server.closeAllConnections?.(); server.close(); } })));
}
/** ONE provider configuration (one key, one account): every agent below goes through it. */
const aiCfg = (base: string): AiConfig => ({ enabled: true, startPaused: false, order: ['openai'], openai: { apiKey: 'test-not-a-key', model: 'test-model', baseUrl: `${base}/oa` }, anthropic: { model: 'claude-haiku-5-5' } });
const ask = (task: string) => ({ task, prompt: { name: 't', text: 'Answer.', version: 't' }, input: { q: 'x' }, schema: z.object({ answer: z.string() }), maxTokens: 100 });
/** Test-only prices (US$10 per million tokens; not real prices) and AI unpaused, inside this throw-away database only. */
async function aiOn(db: Db) {
  await db.query(`INSERT INTO ai_models (model, provider, input_usd_per_mtok, output_usd_per_mtok, capabilities, available, status, price_confirmed) VALUES ('test-model','openai',10,10,'{text,json}',true,'active',true) ON CONFLICT (model) DO NOTHING`);
  await writeAiControl(db, { paused: false, dailyUsd: null, monthlyUsd: 40 }, 'Test Admin');
  const b = await readBudget(db, true);
  await writeBudget(db, { ...b, safetyMarginUsd: 0 }, 'Test Admin');
  await writeAiLimits(db, { maxRetries: 0, maxConcurrent: 8 }, 'Test Admin');
  clearAiControlCache(); clearAiTaskCache(); clearBudgetCache(); clearAiLimitsCache();
}

// =====================================================================================================================
describe('XII.A existing platform', () => {
  // The public API paths of the platform as it stood before aipolicy 2.0 (frozen on 1 Dec 2026 from the OpenAPI
  // description, 2.0 additions left out). A path that disappears or stops answering fails here. GET without parameters.
  const PRE_2_0_PUBLIC = [
    '/v1/health', '/v1/datasets', '/v1/openapi.json', '/v1/sources', '/v1/search', '/v1/search/suggest', '/v1/coverage', '/v1/seo/manifest',
    '/v1/intelligence/meta', '/v1/intelligence/countries', '/v1/intelligence/trends',
    '/v1/incidents/meta', '/v1/incidents/cases', '/v1/incidents/map', '/v1/incidents/methodology', '/v1/incidents/changes',
    '/v1/intel/meta', '/v1/intel/records', '/v1/intel/institutions', '/v1/intel/countries', '/v1/intel/developments', '/v1/intel/search',
    '/v1/algorithms/meta', '/v1/algorithms/systems', '/v1/algorithms/countries', '/v1/algorithms/methodology',
    '/v1/enforcement/meta', '/v1/enforcement/records', '/v1/impact-assessments/meta', '/v1/impact-assessments/records',
    '/v1/evaluations/meta', '/v1/evaluations/records', '/v1/standards-implementation/meta', '/v1/standards-implementation/records',
    '/v1/accountability/meta', '/v1/accountability/records', '/v1/governance-implementation/meta', '/v1/governance-implementation/indicators',
    '/v1/registry/stats', '/v1/research/meta', '/v1/research/outputs', '/v1/news', '/v1/news/front', '/v1/news/meta', '/v1/news/feed.xml',
    '/v1/newsletter/editions', '/v1/corrections/meta', '/v1/corrections/recent',
  ];

  it('A1/A4: every database listed before 2.0 is still listed and answers; every pre-2.0 public path still answers (no 404, no 5xx)', async () => {
    const ctx = await setup();
    const listed = (await (await ctx.call('GET', '/v1/datasets')).json() as { items: { id: string }[] }).items.map((d) => d.id);
    // The ten databases public before 2.0 (datasets.test.ts PUBLIC) are all still listed, since Phase 1 (7 Dec 2026) in the
    // order of the 8 + 4 grouping (modules/datasets/grouping.ts).
    const BEFORE = ['incident-map', 'bias-registry', 'law-and-standards', 'algorithm-register', 'impact-assessments', 'evaluations', 'enforcement', 'accountability', 'governance-implementation', 'standards-implementation'];
    const GROUPED = ['law-and-standards', 'governance-implementation', 'standards-implementation', 'algorithm-register', 'impact-assessments', 'evaluations', 'incident-map', 'bias-registry', 'enforcement', 'accountability'];
    expect([...GROUPED].sort()).toEqual([...BEFORE].sort());
    expect(listed.filter((id) => BEFORE.includes(id))).toEqual(GROUPED);
    for (const id of BEFORE) {
      expect((await ctx.call('GET', `/v1/datasets/${id}`)).status, id).toBe(200);
      expect((await ctx.call('GET', `/v1/datasets/${id}/fields`)).status, `${id}/fields`).toBeLessThan(500);
    }
    const described = new Set(Object.keys((await (await ctx.call('GET', '/v1/openapi.json')).json() as { paths: Record<string, unknown> }).paths));
    const bad: string[] = [];
    for (const p of PRE_2_0_PUBLIC) {
      if (!described.has(p) && !['/v1/health'].includes(p)) { bad.push(`${p}: no longer described`); continue; }
      const r = await ctx.call('GET', p);
      if (r.status === 404 || r.status >= 500) bad.push(`${p} → ${r.status}`);
    }
    expect(bad).toEqual([]);
  }, 120_000);

  it('A2: the 2.0 migrations (274 on) remove no table and no row of the platform as it was (fixture records, accounts and sessions survive)', async () => {
    // A database built with the pre-2.0 migrations only, with records, a staff account, a reader account and a session;
    // then the 2.0 migrations run on it exactly as on the production database.
    const db = wrapPglite(await openPglite());
    try {
      const files = fs.readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort();
      await db.transaction(async (tx) => {
        await tx.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
        for (const f of files.filter((x) => x < FIRST_2_0)) {
          await tx.exec(fs.readFileSync(path.join(MIGRATIONS, f), 'utf8'));
          await tx.query('INSERT INTO schema_migrations (version) VALUES ($1)', [f]);
        }
        await seedCountries(tx); await seedIntel(tx);
      });
      // fixture: the kinds of rows the live database holds
      await db.query(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ('owner@staff.test','Owner','super_admin','x',false)`);
      const reader = (await db.query<{ id: string }>(`INSERT INTO reader_users (email_hash, email_enc) VALUES ('h-acceptance', '\\x00'::bytea) RETURNING id`)).rows[0]!.id;
      await db.query(`INSERT INTO reader_sessions (token_hash, user_id, expires_at) VALUES ('t-acceptance', $1, now() + interval '30 days')`, [reader]);
      for (const [i, ds] of ['enforcement', 'impact-assessments', 'evaluations', 'accountability', 'standards-implementation'].entries())
        await db.query(`INSERT INTO obs_records (id, dataset, record_type, key, title, state, origin, created_by, created_by_kind) VALUES ($1,$2,'record',$3,$4,'candidate','manual','test','person')`,
          [`AC-${crypto.randomBytes(4).toString('hex').toUpperCase()}`, ds, `manual:acceptance-${i}`, `Acceptance fixture ${i}`]);
      const countAll = async () => {
        const tables = (await db.query<{ t: string }>(`SELECT tablename AS t FROM pg_tables WHERE schemaname = 'public' ORDER BY 1`)).rows.map((r) => r.t);
        const out: Record<string, number> = {};
        for (const t of tables) out[t] = Number((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM "${t}"`)).rows[0]!.n);
        return out;
      };
      const before = await countAll();
      const applied = await migrate(db);
      expect(applied[0]!.startsWith(FIRST_2_0)).toBe(true);
      const after = await countAll();
      // Derived tables rebuilt from the records (the search index) may change size; nothing else may lose a row.
      const DERIVED = new Set(['search_documents']);
      const lost = Object.entries(before).filter(([t, n]) => !DERIVED.has(t) && (after[t] === undefined || after[t]! < n)).map(([t, n]) => `${t}: ${n} → ${after[t] ?? 'dropped'}`);
      expect(lost).toEqual([]);
      expect((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM obs_records WHERE title LIKE 'Acceptance fixture %'`)).rows[0]!.n).toBe(5);
      expect((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM reader_sessions s JOIN reader_users u ON u.id = s.user_id WHERE u.id = $1`, [reader])).rows[0]!.n).toBe(1);
    } finally { await db.close(); }
  }, 240_000);

  it('A2 (static): no 2.0 migration contains a destructive statement outside comments, except on the derived search index', () => {
    const offending: string[] = [];
    for (const f of fs.readdirSync(MIGRATIONS).filter((x) => x.endsWith('.sql') && x >= FIRST_2_0).sort()) {
      const sql = fs.readFileSync(path.join(MIGRATIONS, f), 'utf8').split('\n').map((l) => l.replace(/--.*$/, '')).join('\n');
      for (const m of sql.matchAll(/\b(DROP\s+TABLE(?:\s+IF\s+EXISTS)?\s+(\w+)|TRUNCATE\s+(?:TABLE\s+)?(\w+)|DELETE\s+FROM\s+(\w+)|DROP\s+COLUMN(?:\s+IF\s+EXISTS)?\s+(\w+))/gi)) {
        const table = (m[2] ?? m[3] ?? m[4] ?? m[5] ?? '').toLowerCase();
        if (['search_documents', 'search_new'].includes(table)) continue;   // the search index is rebuilt from the records
        offending.push(`${f}: ${m[0]}`);
      }
    }
    expect(offending).toEqual([]);
  });

  it('A3: an existing reader account still signs in and an existing staff account still reaches the admin after 2.0', async () => {
    const ctx = await setup();
    // the reader: the sign-in link flow (unchanged since 1.x) opens a session that the account pages accept
    const before = ctx.sent.length;
    expect((await ctx.callAnon('POST', '/v1/account/login', { email: 'existing-reader@example.org' })).status).toBeLessThan(300);
    const token = /token=([A-Za-z0-9_-]+)/.exec(ctx.sent[before]!.text)![1]!;
    const s = await ctx.callAnon('POST', '/v1/account/session', { token });
    expect(s.status).toBe(200);
    const session = (await s.json() as { token: string }).token;
    expect((await ctx.callAnon('GET', '/v1/account/me', undefined, { authorization: `Bearer ${session}` })).status).toBe(200);
    // the reader has no subscription: the free account works as before, and has no paid feature
    const me = await (await ctx.callAnon('GET', '/v1/commerce/me', undefined, { authorization: `Bearer ${session}` })).json() as any;
    expect(me.entitlements.filter((e: any) => e.key === 'ask_aipolicy')).toEqual([]);
    // every pre-2.0 staff role still reaches its own area
    for (const [role, p] of [['admin', '/dashboard'], ['editor', '/news/overview'], ['analyst', '/incidents/cases'], ['advisor', '/engagements'], ['reviewer', '/news/overview']] as const) {
      const r = await (await staffCaller(ctx, role))('GET', p);
      expect(r.status, `${role} ${p}`).toBe(200);
    }
  }, 60_000);

  it('A5: no duplicate database: unique names, page and API addresses; the 2.0 record datasets are new, not copies', async () => {
    const ctx = await setup();
    const all = (await ctx.db.query<any>(`SELECT id, name, kind, public, page_url, api_url FROM ds_datasets`)).rows;
    const rows = all;
    const dup = (k: string) => Object.entries(rows.reduce((m: Record<string, number>, r) => { const v = (r[k] ?? '').toString().trim().toLowerCase(); if (v) m[v] = (m[v] ?? 0) + 1; return m; }, {})).filter(([, n]) => n > 1).map(([v]) => v);
    expect(dup('name')).toEqual([]);
    // Page addresses: unique among the listed databases (the two unlisted observatory record datasets share the
    // observatories page on purpose: they are read only through the six observatories).
    expect(dup('page_url').filter((u) => all.filter((r) => r.public && (r.page_url ?? '').toLowerCase() === u).length > 1)).toEqual([]);
    // API addresses: unique, except that the tracker datasets of an Intelligence Observatory (migrations 311–319:
    // unlisted, read only through their observatory) carry the observatory's address. Such a shared address belongs to
    // exactly one observatory, and every other row under it is an unlisted tracker dataset; no listed database shares.
    for (const u of dup('api_url')) {
      const group = all.filter((r) => (r.api_url ?? '').toString().trim().toLowerCase() === u);
      expect(u, 'shared API address').toMatch(/^\/v1\/observatories\/[a-z-]+$/);
      expect(group.filter((r) => r.kind === 'intelligence_observatory'), `one observatory owns ${u}`).toHaveLength(1);
      expect(group.filter((r) => r.kind !== 'intelligence_observatory' && (r.kind !== 'observatory' || r.public)).map((r) => r.id), `only unlisted tracker datasets share ${u}`).toEqual([]);
    }
    // the 2.0 datasets (observatories and their two record types) are separate kinds, with their own ids
    for (const id of ['ai-models', 'research-publications']) expect(rows.filter((r) => r.id === id)).toHaveLength(1);
    // the monthly cycle and the schedules know each database once
    expect(new Set(DATABASE_IDS).size).toBe(DATABASE_IDS.length);
    expect(new Set(RUN_DATASETS).size).toBe(RUN_DATASETS.length);
    // one record table per record type: the Knowledge Engine's common layer counts each record once
    const ke = (await ctx.db.query<any>(`SELECT record_type, record_id, count(*)::int AS n FROM ke_records GROUP BY 1, 2 HAVING count(*) > 1`).catch(() => ({ rows: [] }))).rows;
    expect(ke).toEqual([]);
  });
});

// =====================================================================================================================
// XII.B — a small invented newsroom (nothing is crawled), as in news-daily.test.ts.
const TOPICS: [string, string, string][] = [
  ['Freedonia parliament adopts artificial intelligence supervision statute', 'policy', 'Freedonia Parliament'],
  ['Sylvania regulator opens consultation on chatbot transparency duties', 'policy', 'Sylvania Regulator'],
  ['Ruritania and Grand Fenwick sign safety testing partnership', 'politics', 'Ruritania Foreign Office'],
  ['University consortium finds hiring software disadvantages older applicants', 'research', 'Consortium of Universities'],
  ['Chipmaker Acmeworks unveils accelerator for public research clusters', 'technology', 'Acmeworks'],
  ['Labour unions demand worker consultation before workplace monitoring tools', 'society', 'Federation of Unions'],
  ['Standards body publishes evaluation guidance for frontier model developers', 'safety', 'Standards Institute'],
];
const summaryOf = (title: string) => `${title}. The responsible authority said the measure applies after formal publication and that further guidance will follow.`;
const BODY = (topic: string) => [
  `${topic}, according to an announcement published by the responsible authority. Officials said the measure applies after formal publication and that more guidance will follow in the coming months for organisations affected by it.`,
  'The announcement sets out obligations for organisations that build or deploy automated systems, and explains how the authority intends to supervise them. It also describes the documentation that providers are expected to keep, and the cooperation the authority expects from them during reviews. Smaller organisations are promised a simpler procedure, while larger providers must explain how they test their systems before release and how they correct problems once those systems are in use.',
  'Observers noted that the text leaves several practical questions open, including how existing systems will be treated and which bodies will handle complaints from members of the public. The authority did not give details on enforcement priorities or on the resources it will dedicate to supervision.',
  'For policymakers elsewhere, the step offers an early signal of how governments are turning general principles into concrete duties. Companies that sell such tools across borders will be watching how the rules are applied in practice, and whether neighbouring jurisdictions decide to follow with comparable measures of their own over time.',
];
const newsroom = (task: string, input: any) => {
  if (task === 'news.assess') return { assessments: input.candidates.map((c: any) => {
    const t = TOPICS.find(([h]) => c.items[0].headline.startsWith(h)) ?? TOPICS[0]!;
    return { id: c.id, is_news: true, not_news_reason: 'none', headline_en: c.items[0].headline, scores: { global: 9, policy: 9, technology: 8, society: 8, novelty: 9, credibility: 9, audience: 9 },
      confidence: 'high', confidence_reason: 'Official source', category: t[1], tags: [], countries: [], event_date: null, sensitivity: [], organisations: [t[2]], reason: 'Significant development.' };
  }) };
  if (task === 'news.write') {
    const h = input.assessment.headline as string;
    return { decision: 'write', hold_reason: null, headline: h, subtitle: 'The authority says further guidance will follow once the measure has been formally published.', paragraphs: BODY(h),
      category: input.assessment.category ?? 'policy', tags: [], countries: [], event_date: null,
      claims: [{ text: 'The measure applies after formal publication', type: 'official_statement', source: 0, quote: 'the measure applies after formal publication' }],
      attributions: [0], sources_disagree: null, related_records: [], image_alt: 'An office building' };
  }
  if (task === 'news.verify') return { unsupported: [] };
  throw new Error(`unexpected task ${task}`);
};
const newsFetcher = async (url: string) => {
  if (url.endsWith('/robots.txt')) return new Response('User-agent: *\nAllow: /');
  const t = TOPICS.find((_, i) => url.endsWith(`/story-${i}`) || url.includes(`/story-${i}-`));
  return new Response(`<html><body><p>${t ? summaryOf(t[0]) : 'Nothing here.'}</p></body></html>`);
};
async function seedNews(db: Db, topics = TOPICS, suffix = '') {
  await db.query(`INSERT INTO news_sources (id, name, homepage, kind, category, tier, purpose, active, language) VALUES ('gov','Sample Government','https://gov.example','rss','government',1,'news',true,'en') ON CONFLICT (id) DO NOTHING`);
  for (const [i, [title]] of topics.entries()) {
    const idx = TOPICS.findIndex(([h]) => h === title);
    await db.query(`INSERT INTO news_items (id, source_id, title, url, summary, published_at, language) VALUES ($1,'gov',$2,$3,$4, now() - interval '2 hours','en')`,
      [`acc${suffix}${i}`.padEnd(16, 'x'), title, `https://gov.example/story-${idx}${suffix ? `-${suffix}` : ''}`, summaryOf(title)]);
  }
}
const counting = (calls: string[]): Ai => fakeAi((task, input) => { calls.push(task); return newsroom(task, input); });

describe('XII.B daily news', () => {
  it('B3/B4: with fewer than five verified stories, fewer articles and the shortfall recorded; every article rests on its collected sources', async () => {
    const { db } = await setup();
    await seedNews(db, TOPICS.slice(0, 2));                          // two real candidates only
    await writeAiControl(db, { paused: false, dailyUsd: null, monthlyUsd: 40 }, 'Test Admin');
    const r: any = await runDailyNewsWindow(db, counting([]), { fetcher: newsFetcher, manual: true });
    expect(r.status).toBe('completed');
    expect(r.run.produced).toBe(2);                                  // never padded up to five
    expect(r.run.produced).toBeLessThan(DAILY_MAX);
    expect(r.run.shortfall).toContain('not_enough_verified');
    expect(r.run.reason).toMatch(/^2 of 5/);
    // Every written story: built from collected items of named sources, the attributions are those items' addresses.
    const stories = (await db.query<any>(`SELECT s.id, s.quality, array_agg(i.url ORDER BY i.url) AS urls FROM news_stories s JOIN news_items i ON i.story_id = s.id
      WHERE s.id = ANY($1::uuid[]) GROUP BY s.id, s.quality`, [r.run.stories])).rows;
    expect(stories).toHaveLength(2);
    for (const s of stories) {
      const att = (s.quality?.attributions ?? []) as string[];
      expect(att.length).toBeGreaterThan(0);
      for (const u of att) expect(s.urls).toContain(u);
    }
    // No story exists without a collected item behind it (nothing invented).
    expect((await db.query<any>(`SELECT count(*)::int AS n FROM news_stories s WHERE NOT EXISTS (SELECT 1 FROM news_items i WHERE i.story_id = s.id)`)).rows[0].n).toBe(0);
  });

  it('B1/B6: one window a day, a run record per day kept as history; drafts are never published by the window', async () => {
    const { db } = await setup();
    await seedNews(db, TOPICS.slice(0, 3));
    await writeAiControl(db, { paused: false, dailyUsd: null, monthlyUsd: 40 }, 'Test Admin');
    const yesterday = new Date(Date.now() - 864e5);
    const d1: any = await runDailyNewsWindow(db, counting([]), { fetcher: newsFetcher, manual: true, now: yesterday });
    expect(d1.status).toBe('completed');
    await seedNews(db, TOPICS.slice(3, 5), 'b');
    const d2: any = await runDailyNewsWindow(db, counting([]), { fetcher: newsFetcher, manual: true });
    expect(d2.status).toBe('completed');
    expect((await runDailyNewsWindow(db, counting([]), { fetcher: newsFetcher, manual: true })).status).toBe('already_ran');
    const runs = (await db.query<any>(`SELECT day, produced FROM news_daily_runs ORDER BY day`)).rows;
    expect(runs).toHaveLength(2);                                    // both days kept
    expect(runs.map((x) => x.produced)).toEqual([3, 2]);
    expect((await db.query<any>(`SELECT count(*)::int AS n FROM news_stories WHERE status IN ('approved','scheduled','published')`)).rows[0].n).toBe(0);
  });
});

// =====================================================================================================================
describe('XII.C monthly update', () => {
  it('C2: the one coordinated cycle covers all seven pillars', () => {
    const keys = STAGES.map((s) => s.key);
    // 1 Databases: every database's collector runs in the cycle's monthly update (stages 2–5)
    for (const id of ['law-and-standards', 'algorithm-register', 'incident-map', 'enforcement', 'impact-assessments', 'evaluations', 'standards-implementation', 'accountability', 'governance-implementation'])
      expect(RUN_DATASETS as readonly string[]).toContain(id);
    // 2 Observatories: their record datasets are collected in the same run
    for (const o of OBSERVATORIES) for (const d of o.datasets) expect(RUN_DATASETS as readonly string[]).toContain(d);
    // 3 Knowledge engine and search; 4 analysis; 6 publications (the Monthly draft); 7 the report and the cost shutdown
    expect(keys).toEqual(expect.arrayContaining(['collection', 'processing', 'verification', 'integration', 'knowledge-sync', 'search-sync', 'analysis', 'newsletter', 'report', 'shutdown']));
    // 5 Research: Ask aipolicy and the guided research read the published records, the Knowledge Engine and search that
    // these stages refresh; it has no store of its own to update (docs/ACCEPTANCE.md C2).
    expect(keys.indexOf('knowledge-sync')).toBeLessThan(keys.indexOf('search-sync'));
    expect(keys.indexOf('search-sync')).toBeLessThan(keys.indexOf('analysis'));
    expect(keys.indexOf('analysis')).toBeLessThan(keys.indexOf('newsletter'));
    expect(keys.at(-2)).toBe('shutdown');
  });

  it('C10/C11: between cycles, EVERY mode-B AI task is refused by the gateway before any provider call; only the daily news window (mode A) and requests a person starts remain', async () => {
    const ctx = await setup();
    await aiOn(ctx.db);
    // Make the cycle window the only barrier: every mode-B task switched on and routed to the one test model.
    await ctx.db.query(`UPDATE ai_tasks SET enabled = true, model = NULL, openai_model = NULL WHERE mode = 'B'`);
    clearAiTaskCache();
    const tasks = await readAiTasks(ctx.db, true);
    const modeB = tasks.filter((t) => t.mode === 'B').map((t) => t.task);
    expect(modeB.length).toBeGreaterThanOrEqual(7);
    // Mode A is the daily news only; mode C is Ask aipolicy (a paying reader's request, own ledger).
    expect(tasks.filter((t) => t.mode === 'A').every((t) => t.task.startsWith('news.'))).toBe(true);
    expect(tasks.filter((t) => t.mode === 'C').every((t) => t.ledger === 'ask' || ['intel.ask'].includes(t.task))).toBe(true);
    const p = await provider();
    try {
      const ai = createAi(aiCfg(p.base), ctx.db);
      for (const t of modeB) {
        const e = await ai.json(ask(t)).then(() => null, (x) => x);
        expect(e, t).toBeInstanceOf(AiUnavailable);
        expect(String(e?.message), t).toMatch(/runs only while a cycle has its AI window open/);
      }
      expect(p.calls()).toBe(0);
      expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM ai_ledger_entries WHERE state IN ('reserved','held')`)).rows[0].n).toBe(0);
    } finally { p.close(); }
  }, 120_000);
});

// =====================================================================================================================
describe('XII.E financial controls (owner amendment: US$40)', () => {
  it('E1: the operational cap is US$40 even if a stored value says more; the owner limits are 40 / 3 / 70', async () => {
    const ctx = await setup();
    expect(OWNER_LIMITS).toEqual({ operationalMonthlyUsd: 40, askPerUserUsd: 3, platformCeilingUsd: 70 });
    await ctx.db.query(`UPDATE settings SET value = value || '{"monthlyUsd": 50}'::jsonb WHERE key = 'ai.control'`);
    await ctx.db.query(`INSERT INTO settings (key, value, updated_by) VALUES ('ai.control', '{"paused": true, "dailyUsd": null, "monthlyUsd": 50}'::jsonb, 'test') ON CONFLICT (key) DO NOTHING`);
    clearAiControlCache();
    expect(await operationalCap(ctx.db)).toBe(40);
    // the admin API refuses 50 on both the master control and the budget
    const boss = await staffCaller(ctx, 'super_admin');
    expect((await boss('PUT', '/automation/ai-control', { paused: true, dailyUsd: null, monthlyUsd: 50 })).status).toBe(400);
    expect((await boss('PUT', '/cost-control/budget', { operationalMonthlyUsd: 50, reason: 'acceptance test' })).status).toBe(409);
    const v = await (await boss('GET', '/cost-control')).json() as any;
    expect(v.status.operational.capUsd).toBe(40);
    expect(v.platform.ceilingUsd).toBe(70);
    expect(v.platform.categories.map((c: any) => c.key)).toContain('claude_subscription');
  });
});

// =====================================================================================================================
describe('XII.F future scalability', () => {
  it('F1–F4: monthly by default; weekly, biweekly and manual can be set; a manual target leaves the cycle and is still run on request', async () => {
    const ctx = await setup();
    const admin = await staffCaller(ctx, 'admin'), boss = await staffCaller(ctx, 'super_admin');
    for (const id of DATABASE_IDS) expect((await frequencyOf(ctx.db, 'database', id)).frequency, id).toBe('monthly');
    // weekly and biweekly: increases, confirmed by the Super Administrator after the estimate
    for (const [id, f] of [['evaluations', 'weekly'], ['accountability', 'biweekly']] as const) {
      const p = await admin('POST', '/automation/schedules/changes', { targetType: 'database', targetId: id, frequency: f, reason: 'acceptance test' });
      expect(p.status).toBe(202);
      const ch = (await p.json() as any).change;
      expect(ch.estimate).toMatchObject({ currentFrequency: 'monthly', proposedFrequency: f, increase: true });
      expect((await boss('POST', `/automation/schedules/changes/${ch.id}/confirm`, { confirm: 'confirm cost increase' })).status).toBe(200);
      expect((await frequencyOf(ctx.db, 'database', id)).frequency).toBe(f);
    }
    // manual: a decrease, applied at once; the database leaves the cycle
    const m = await admin('POST', '/automation/schedules/changes', { targetType: 'database', targetId: 'enforcement', frequency: 'manual', reason: 'acceptance test' });
    expect(m.status).toBe(200);
    expect((await m.json() as any).change.status).toBe('applied');
    expect(await manualTargets(ctx.db, 'database')).toEqual(['enforcement']);
    // …and a person can still run it: an update for this database only
    const run = await admin('POST', '/monthly-update/start', { datasets: ['enforcement'], reason: 'acceptance test' });
    expect(run.status).toBeLessThan(300);
    // a manual cycle can be started at any time
    const cyc = await admin('POST', '/automation/cycle/start', { reason: 'acceptance test' });
    expect(cyc.status).toBeLessThan(300);
  }, 60_000);

  it('F7: a new agent is a registry row using the ONE gateway and provider account: no new key, attributed to its own agent', async () => {
    const ctx = await setup();
    await aiOn(ctx.db);
    await ctx.db.query(`INSERT INTO ai_tasks (task, area, label, automation_class, enabled, mode, ledger, workflow, agent, pillar, model)
      VALUES ('acceptance.new_agent', 'automation', 'Acceptance test agent', 'B', true, 'manual', 'operational', 'manual', 'acceptance_agent', '4', 'test-model')`);
    clearAiTaskCache();
    const p = await provider();
    try {
      const cfg = aiCfg(p.base);
      const keysBefore = JSON.stringify(cfg);
      const ai = createAi(cfg, ctx.db);
      const r = await ai.json(ask('acceptance.new_agent'));
      expect(r.data).toEqual({ answer: 'ok' });
      expect(JSON.stringify(cfg)).toBe(keysBefore);                  // the provider configuration is untouched
      expect(p.calls()).toBe(1);
      const e = (await ctx.db.query<any>(`SELECT agent, workflow, pillar, provider, model, state, ledger FROM ai_ledger_entries WHERE task = 'acceptance.new_agent'`)).rows;
      expect(e).toEqual([{ agent: 'acceptance_agent', workflow: 'manual', pillar: '4', provider: 'openai', model: 'test-model', state: 'settled', ledger: 'operational' }]);
      // and it appears in the cost view by agent
      const fin = await staffCaller(ctx, 'finance_admin');
      const v = await (await fin('GET', '/cost-control')).json() as any;
      expect(v.operational.byAgent.map((a: any) => a.key)).toContain('acceptance_agent');
    } finally { p.close(); }
  }, 60_000);
});

// =====================================================================================================================
describe('XII.G admin panel', () => {
  it('G1–G11: every monitoring and management item answers in the admin API for the roles that own it, and is refused to the others', async () => {
    const ctx = await setup();
    const roles = { super_admin: await staffCaller(ctx, 'super_admin'), admin: await staffCaller(ctx, 'admin'), finance_admin: await staffCaller(ctx, 'finance_admin'), editor: await staffCaller(ctx, 'editor'), reviewer: await staffCaller(ctx, 'reviewer') };
    type R = keyof typeof roles;
    const items: { item: string; path: string; allowed: R[]; refused: R[]; check?: (b: any) => void }[] = [
      { item: 'G1 daily news', path: '/news/daily-runs', allowed: ['super_admin', 'admin', 'editor'], refused: ['finance_admin'], check: (b) => expect(b).toHaveProperty('runs') },
      { item: 'G2 monthly update (cycle)', path: '/automation/cycle', allowed: ['super_admin', 'admin'], refused: ['editor', 'finance_admin'], check: (b) => expect(b).toHaveProperty('settings') },
      { item: 'G2 monthly update (runs)', path: '/monthly-update', allowed: ['super_admin', 'admin'], refused: ['editor', 'finance_admin'] },
      { item: 'G3 monthly newsletter', path: '/newsletter/editions', allowed: ['super_admin', 'admin', 'editor'], refused: ['finance_admin'] },
      { item: 'G4 agents', path: '/agents', allowed: ['super_admin', 'admin'], refused: ['editor', 'finance_admin'] },
      { item: 'G5 schedules', path: '/automation/schedules', allowed: ['super_admin', 'admin'], refused: ['editor', 'finance_admin'], check: (b) => expect(b).toHaveProperty('targets') },
      { item: 'G6 costs by user, agent, model, module', path: '/cost-control', allowed: ['super_admin', 'admin', 'finance_admin'], refused: ['editor', 'reviewer'],
        check: (b) => { for (const k of ['byAgent', 'byModel', 'byWorkflow', 'byPillar', 'byTask']) expect(b.operational).toHaveProperty(k); expect(b.ask).toHaveProperty('users'); } },
      { item: 'G7 subscription revenue', path: '/commerce/revenue', allowed: ['super_admin', 'finance_admin'], refused: ['admin', 'editor', 'reviewer'] },
      { item: 'G8 Research Assistant usage', path: '/cost-control/ask-usage', allowed: ['super_admin', 'finance_admin'], refused: ['editor', 'reviewer'] },
      { item: 'G9 failed tasks (jobs)', path: '/jobs/dead-letter', allowed: ['super_admin', 'admin'], refused: ['finance_admin'] },
      { item: 'G10 update approvals (each role sees its own queues)', path: '/update-approvals', allowed: ['super_admin', 'admin', 'editor'], refused: [] },
    ];
    const bad: string[] = [];
    for (const it of items) {
      for (const r of it.allowed) {
        const res = await roles[r]('GET', it.path);
        if (res.status !== 200) { bad.push(`${it.item}: ${r} → ${res.status}`); continue; }
        if (it.check) try { it.check(await res.json()); } catch (e) { bad.push(`${it.item}: ${(e as Error).message.slice(0, 120)}`); }
      }
      for (const r of it.refused) { const s = (await roles[r]('GET', it.path)).status; if (s !== 403) bad.push(`${it.item}: ${r} not refused (${s})`); }
    }
    expect(bad).toEqual([]);

    // G4: an agent is deactivated by an Administrator (activation needs AI on: agents-approvals.test.ts)
    expect((await roles.admin('PUT', '/agents/news.write', { enabled: false, reason: 'acceptance test' })).status).toBe(200);
    // G9: a failed AI request is reviewed in the Cost Control Centre
    const id = (await ctx.db.query<{ id: number }>(`INSERT INTO ai_ledger_entries (ledger, period, task, provider, model, state, reserved_usd, actual_usd, error)
      VALUES ('operational', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM'), 'news.write', 'openai', 'test-model', 'released', 0.01, 0, 'provider timeout') RETURNING id::int AS id`)).rows[0]!.id;
    const fv = await (await roles.finance_admin('GET', '/cost-control')).json() as any;
    expect(fv.failures.map((f: any) => f.id)).toContain(id);
    expect((await roles.finance_admin('POST', `/cost-control/failures/${id}/review`, { note: 'acceptance test' })).status).toBe(200);
    expect((await roles.editor('POST', `/cost-control/failures/${id}/review`, { note: 'acceptance test' })).status).toBe(403);
    // G11: a global financial control (all operational AI off) works for finance and is refused to an editor
    expect((await roles.editor('PUT', '/cost-control/controls', { operationalOff: true, reason: 'acceptance test' })).status).toBe(403);
    const off = await roles.finance_admin('PUT', '/cost-control/controls', { operationalOff: true, reason: 'acceptance test' });
    expect(off.status).toBe(200);
    expect((await readBudget(ctx.db, true)).controls.operationalOff).toBe(true);
  }, 120_000);
});

// The engine is recorded so that docs/ACCEPTANCE.md can say both engines were run.
it('runs on the configured engine', () => { expect(['pglite', 'postgres']).toContain(testEngine); });
