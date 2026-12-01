// aipolicy 2.0 Phase 4, WP4.3 — Mode A, the daily AI news window (src/news/window.ts; docs/NEWS-DAILY.md).
// No provider is contacted and no key is used: the window runs either with the fake AI (fakeAi) or through the REAL
// central gateway (createAi) talking to a local stand-in for the OpenAI HTTP API, so that the cost ledger's reservations
// are exercised. AI stays paused everywhere except inside these throw-away databases.
import { describe, it, expect, beforeEach } from 'vitest';
import http from 'node:http';
import { setup } from './helpers.js';
import { hashSecret } from '../src/crypto.js';
import { fakeAi, createAi, type Ai } from '../src/ai/llm.js';
import { writeAiControl, clearAiControlCache } from '../src/ai/control.js';
import { clearAiTaskCache } from '../src/ai/tasks.js';
import { writeAiLimits, clearAiLimitsCache } from '../src/ai/limits.js';
import { readBudget, writeBudget, clearBudgetCache } from '../src/ai/budget.js';
import { runDailyNewsWindow, setAsideRepeats, DAILY_MAX } from '../src/news/window.js';
import { setNewsSetting, DEFAULTS } from '../src/news/config.js';
import { newsCycle } from '../src/news/jobs.js';
import { makeDailyBriefing } from '../src/news/daily.js';
import type { AiConfig } from '../src/config.js';
import type { Db } from '../src/db.js';

beforeEach(() => { clearAiControlCache(); clearAiTaskCache(); clearBudgetCache(); clearAiLimitsCache(); });

// ---------------------------------------------------------------- sample newsroom (invented; nothing is crawled)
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
/** Answers the newsroom's three AI tasks like a careful model would: assessments, grounded drafts, an empty review. */
const handler = (task: string, input: any) => {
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
const fetcher = async (url: string) => {
  if (url.endsWith('/robots.txt')) return new Response('User-agent: *\nAllow: /');
  const t = TOPICS.find((_, i) => url.endsWith(`/story-${i}`) || url.includes(`/story-${i}-`));
  return new Response(`<html><body><p>${t ? summaryOf(t[0]) : 'Nothing here.'}</p></body></html>`);
};

async function seed(db: Db, topics = TOPICS, suffix = '') {
  await db.query(`INSERT INTO news_sources (id, name, homepage, kind, category, tier, purpose, active, language) VALUES ('gov','Sample Government','https://gov.example','rss','government',1,'news',true,'en') ON CONFLICT (id) DO NOTHING`);
  for (const [i, [title]] of topics.entries()) {
    const idx = TOPICS.findIndex(([h]) => h === title);
    await db.query(`INSERT INTO news_items (id, source_id, title, url, summary, published_at, language) VALUES ($1,'gov',$2,$3,$4, now() - interval '2 hours','en')`,
      [`item${suffix}${i}`.padEnd(16, 'x'), title, `https://gov.example/story-${idx}${suffix ? `-${suffix}` : ''}`, summaryOf(title)]);
  }
}
const aiOn = (db: Db) => writeAiControl(db, { paused: false, dailyUsd: null, monthlyUsd: 40 }, 'Test Admin');
const runs = async (db: Db) => (await db.query<any>(`SELECT * FROM news_daily_runs ORDER BY day`)).rows;
const newsCalls = async (db: Db) => (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ai_runs WHERE task LIKE 'news.%'`)).rows[0]!.n;
const counting = (calls: string[]): Ai => fakeAi((task, input) => { calls.push(task); return handler(task, input); });

// ---------------------------------------------------------------- a local stand-in for the OpenAI Responses API
function provider() {
  let calls = 0;
  const server = http.createServer((req, res) => {
    let raw = ''; req.on('data', (c) => (raw += c)); req.on('end', () => {
      calls++;
      const body = JSON.parse(raw);
      const task = String(body.text?.format?.name ?? '').replace(/_/g, '.');
      const out = handler(task, JSON.parse(body.input));
      res.setHeader('content-type', 'application/json');
      // Worst-case output: the full output allowance is billed (input below the gateway's own estimate), so the actual cost is close to the reservation.
      res.end(JSON.stringify({ id: 'r', object: 'response', model: body.model, status: 'completed',
        output: [{ type: 'message', id: 'm', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: JSON.stringify(out), annotations: [] }] }],
        usage: { input_tokens: 500, output_tokens: body.max_output_tokens ?? 4000, total_tokens: 500 + (body.max_output_tokens ?? 4000) } }));
    });
  });
  return new Promise<{ base: string; calls: () => number; close: () => void }>((resolve) => server.listen(0, () =>
    resolve({ base: `http://127.0.0.1:${(server.address() as { port: number }).port}`, calls: () => calls, close: () => { server.closeAllConnections?.(); server.close(); } })));
}
const cfg = (base: string): AiConfig => ({ enabled: true, startPaused: false, order: ['openai'], openai: { apiKey: 'test-not-a-key', model: 'test-model', baseUrl: `${base}/oa` }, anthropic: { model: 'claude-opus-5-5' } });
/** Test-only price: US$1 per million tokens (not a real price). The daily-news share is set to `shareUsd`. */
async function prepareGateway(db: Db, shareUsd: number) {
  await db.query(`INSERT INTO ai_models (model, provider, input_usd_per_mtok, output_usd_per_mtok, capabilities, available, status, price_confirmed) VALUES ('test-model','openai',1,1,'{text,json}',true,'active',true) ON CONFLICT (model) DO NOTHING`);
  await db.query(`UPDATE ai_tasks SET enabled = true, openai_model = NULL, model = NULL WHERE task IN ('news.assess','news.write','news.verify')`);
  await aiOn(db);
  const b = await readBudget(db, true);
  await writeBudget(db, { ...b, safetyMarginUsd: 0, shares: { ...b.shares, dailyNews: shareUsd } }, 'Test Admin');
  await writeAiLimits(db, { maxRetries: 0, maxConcurrent: 8 }, 'Test Admin');
  await setNewsSetting(db, 'models', { ...DEFAULTS.models, assess: 'test-model', write: 'test-model', verify: 'test-model' }, 'Test Admin');
  clearAiControlCache(); clearAiTaskCache(); clearBudgetCache(); clearAiLimitsCache();
}

describe('Mode A: the daily AI news window', () => {
  it('AI switched off: zero articles, the reason recorded, no AI call attempted', async () => {
    const { db } = await setup();
    await seed(db);
    const calls: string[] = [];
    const r = await runDailyNewsWindow(db, counting(calls), { fetcher, manual: true });   // master control: paused (default)
    expect(r.status).toBe('skipped');
    expect(calls).toEqual([]);
    const [row] = await runs(db);
    expect(row).toMatchObject({ status: 'skipped', produced: 0, shortfall: ['ai_off'] });
    expect(row.reason).toMatch(/AI switched off/);
    // No provider at all degrades the same way.
    const { db: db2 } = await setup();
    const r2 = await runDailyNewsWindow(db2, null, { manual: true });
    expect(r2.status).toBe('skipped');
    expect((await runs(db2))[0]).toMatchObject({ produced: 0, shortfall: ['ai_off'] });
    // The frequent cycle started by the scheduler never calls the AI (Mode A), even with AI on.
    await aiOn(db);
    await newsCycle(db, counting(calls), { id: 1, type: 'news_cycle', requested_by: 'scheduler' } as any, fetcher as any);
    expect(calls).toEqual([]);
    expect((await db.query<any>(`SELECT count(*)::int AS n FROM news_stories WHERE assessed_at IS NOT NULL`)).rows[0].n).toBe(0);
  });

  it('one window a day: waits for the configured time, runs once, a second call the same day does nothing', async () => {
    const { db } = await setup();
    await seed(db);
    await aiOn(db);
    await db.query(`UPDATE settings SET value = '{"hour": 6, "minute": 0, "maxArticles": 5}'::jsonb WHERE key = 'news.window'`);
    const calls: string[] = [];
    const ai = counting(calls);
    const today = new Date().toISOString().slice(0, 10);
    const early = await runDailyNewsWindow(db, ai, { fetcher, now: new Date(`${today}T05:59:00Z`) });
    expect(early.status).toBe('waiting');
    expect(await runs(db)).toEqual([]);
    const first = await runDailyNewsWindow(db, ai, { fetcher, now: new Date(`${today}T06:00:00Z`) });
    expect(first.status).toBe('completed');
    const n = calls.length;
    expect(n).toBeGreaterThan(0);
    const second = await runDailyNewsWindow(db, ai, { fetcher, now: new Date(`${today}T18:00:00Z`) });
    expect(second.status).toBe('already_ran');
    const manual = await runDailyNewsWindow(db, ai, { fetcher, manual: true, now: new Date(`${today}T19:00:00Z`) });
    expect(manual.status).toBe('already_ran');                       // also by hand: once a day
    expect(calls.length).toBe(n);                                    // no AI call after the window
    expect(await runs(db)).toHaveLength(1);
  });

  it('at most five a day, counting what was already selected today; drafts wait for an editor', async () => {
    const { db } = await setup();
    await seed(db);                                                  // seven strong candidates
    await aiOn(db);
    await setNewsSetting(db, 'edition', { target: 8, max: 12, breakingMax: 4 }, 'Test Admin');   // settings cannot lift the daily five
    const r: any = await runDailyNewsWindow(db, counting([]), { fetcher, manual: true });
    expect(r.status).toBe('completed');
    expect(r.run.produced).toBe(DAILY_MAX);
    expect(r.run.selected).toBe(DAILY_MAX);
    expect(r.run.shortfall).toEqual([]);
    expect(r.run.reason).toBeNull();
    const st = (await db.query<any>(`SELECT status, count(*)::int AS n FROM news_stories GROUP BY status ORDER BY status`)).rows;
    expect(st).toEqual([{ status: 'assessed', n: 2 }, { status: 'awaiting_verification', n: 5 }]);   // none approved or published by the window
    expect((await db.query<any>(`SELECT count(*)::int AS n FROM news_stories WHERE status IN ('approved','scheduled','published')`)).rows[0].n).toBe(0);

    // A second day where two articles were already chosen by an editor today: the window adds only three.
    const { db: db2 } = await setup();
    await seed(db2);
    await aiOn(db2);
    await db2.query(`INSERT INTO news_stories (status, headline, selected_at, published_at, category) VALUES ('published', 'Editor pick one about tariffs on steel imports', now(), now(), 'business'), ('published', 'Editor pick two about rainfall records in coastal towns', now(), now(), 'society')`);
    const r2: any = await runDailyNewsWindow(db2, counting([]), { fetcher, manual: true });
    expect(r2.run.selected).toBe(3);
    expect(r2.run.produced).toBe(3);
  });

  it('no duplicate story across days: repeats of published AND rejected stories are set aside before any AI call', async () => {
    const { db } = await setup();
    await seed(db, TOPICS.slice(0, 3));
    await aiOn(db);
    const yesterday = new Date(Date.now() - 864e5);
    const d1: any = await runDailyNewsWindow(db, counting([]), { fetcher, manual: true, now: yesterday });
    expect(d1.run.produced).toBe(3);
    const [pub, rej] = d1.run.stories as string[];
    // The editor published one and rejected another; all of it happened yesterday.
    await db.query(`UPDATE news_stories SET status = 'published', published_at = now() - interval '1 day', approved_by = 'Edith' WHERE id = $1`, [pub]);
    await db.query(`UPDATE news_stories SET status = 'rejected', reject_reason = 'not for us' WHERE id = $1`, [rej]);
    await db.query(`UPDATE news_stories SET selected_at = selected_at - interval '1 day', generated_at = generated_at - interval '1 day', first_seen_at = first_seen_at - interval '1 day'`);
    const pubHead = (await db.query<any>(`SELECT headline FROM news_stories WHERE id = $1`, [pub])).rows[0].headline as string;
    const rejHead = (await db.query<any>(`SELECT headline FROM news_stories WHERE id = $1`, [rej])).rows[0].headline as string;
    // Today: the same two events reported again (new addresses), plus two fresh stories.
    await seed(db, [TOPICS.find(([h]) => h === pubHead)!, TOPICS.find(([h]) => h === rejHead)!, TOPICS[3]!, TOPICS[4]!], 'b');
    const calls: string[] = [];
    const assessed: string[] = [];
    const ai = fakeAi((task, input) => { calls.push(task); if (task === 'news.assess') assessed.push(...input.candidates.map((c: any) => c.items[0].headline)); return handler(task, input); });
    const d2: any = await runDailyNewsWindow(db, ai, { fetcher, manual: true });
    expect(d2.status).toBe('completed');
    expect(assessed).not.toContain(pubHead);                         // never paid for
    expect(assessed).not.toContain(rejHead);
    // Each repeat is either joined to the earlier story by the clustering (same publisher, same fingerprint) or set aside
    // as a duplicate pointing at it — never a new candidate. The rejected story is not joined (clustering skips rejected
    // stories), so its repeat must be set aside by the cross-day check.
    for (const [i, earlier] of [[0, pub], [1, rej]] as const) {
      const s = (await db.query<any>(`SELECT s.id, s.status, s.duplicate_of FROM news_items i JOIN news_stories s ON s.id = i.story_id WHERE i.id = $1`, [`itemb${i}`.padEnd(16, 'x')])).rows[0];
      expect(s.id === earlier || (s.status === 'duplicate' && s.duplicate_of === earlier)).toBe(true);
    }
    expect((await db.query<any>(`SELECT duplicate_of FROM news_stories WHERE status = 'duplicate'`)).rows.map((r) => r.duplicate_of)).toContain(rej);
    const written = (await db.query<any>(`SELECT headline FROM news_stories WHERE id = ANY($1::uuid[])`, [d2.run.stories])).rows.map((r) => r.headline).sort();
    expect(written).toEqual([TOPICS[3]![0], TOPICS[4]![0]].sort());
    expect(d2.run.produced).toBe(2);
    expect(d2.run.duplicates).toBeGreaterThanOrEqual(1);
    expect(d2.run.shortfall).toEqual(expect.arrayContaining(['duplicates', 'not_enough_verified']));
    expect(d2.run.reason).toMatch(/^2 of 5: .*repeated stories/);
    expect(await setAsideRepeats(db)).toBe(0);                       // nothing left to set aside
  });

  it('budget exhaustion through the real gateway: fewer articles, never more than the daily-news share', async () => {
    const { db } = await setup();
    await seed(db);
    const SHARE = 0.03;                                              // test value: room for the assessment and about two articles
    await prepareGateway(db, SHARE);
    const p = await provider();
    try {
      const ai = createAi(cfg(p.base), db);
      const r: any = await runDailyNewsWindow(db, ai, { fetcher, manual: true });
      expect(r.status).toBe('completed');
      expect(r.run.produced).toBeGreaterThanOrEqual(1);
      expect(r.run.produced).toBeLessThan(DAILY_MAX);
      expect(r.run.shortfall).toContain('budget');
      expect(r.run.reason).toMatch(/budget ran short/);
      // The ledger: what was spent and reserved for daily news never exceeds the share; nothing is left reserved.
      const c = (await db.query<any>(`SELECT spent_usd::float AS spent, reserved_usd::float AS reserved, in_flight FROM ai_budget_counters WHERE ledger = 'operational' AND scope = 'share:dailyNews'`)).rows[0];
      expect(c.spent).toBeLessThanOrEqual(SHARE);
      expect(c.reserved).toBe(0);
      expect(c.in_flight).toBe(0);
      expect(r.run.cost_usd).toBeCloseTo(c.spent, 6);                // the run record shows the window's cost
      // Refused requests never reached the provider: every provider call is a recorded, settled ledger entry.
      expect(p.calls()).toBe(await newsCalls(db));
      expect((await db.query<any>(`SELECT count(*)::int AS n FROM ai_ledger_entries WHERE workflow = 'daily_news' AND state = 'settled'`)).rows[0].n).toBe(p.calls());
      // Stories chosen but not written went back to the pool: nothing is written later outside the window.
      expect((await db.query<any>(`SELECT count(*)::int AS n FROM news_stories WHERE status IN ('selected','awaiting_generation')`)).rows[0].n).toBe(0);
      expect((await db.query<any>(`SELECT count(*)::int AS n FROM intel_jobs WHERE type = 'news_write'`)).rows[0].n).toBe(0);
    } finally { p.close(); }
  });

  it('the Daily Briefing stays off; the admin page lists the runs and only administrators start or change the window', async () => {
    const ctx = await setup();
    const { db } = ctx;
    await aiOn(db);
    expect(await makeDailyBriefing(db, counting([]))).toMatchObject({ skipped: expect.stringMatching(/switched off/) });
    await runDailyNewsWindow(db, null, { manual: true });
    const login = async (role: string) => {
      await db.query(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,$3,$4,false)`, [`${role}@x.org`, role, role, await hashSecret('correct horse battery')]);
      const res = await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-request': '1' }, body: JSON.stringify({ email: `${role}@x.org`, password: 'correct horse battery' }) });
      const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0]!;
      return (method: string, path: string, body?: unknown) => ctx.app.request('/admin/api' + path, { method, headers: { 'content-type': 'application/json', cookie, 'x-admin-request': '1' }, body: body === undefined ? undefined : JSON.stringify(body) });
    };
    const editor = await login('editor');
    const page = await (await editor('GET', '/news/daily-runs')).json() as any;
    expect(page.briefing.enabled).toBe(false);
    expect(page.window).toMatchObject({ hour: 5, minute: 41, maxArticles: 5, label: '05:41 UTC' });
    expect(page.runs).toHaveLength(1);
    expect(page.runs[0]).toMatchObject({ produced: 0, shortfall: ['ai_off'], cost_usd: 0 });
    expect((await editor('POST', '/news/daily-runs/run')).status).toBe(403);
    expect((await editor('PUT', '/news/daily-runs/window', { hour: 7 })).status).toBe(403);
    const admin = await login('admin');
    expect((await admin('PUT', '/news/daily-runs/window', { maxArticles: 6 })).status).toBe(400);   // never above five
    expect((await (await admin('PUT', '/news/daily-runs/window', { hour: 7, minute: 13 })).json() as any).window.label).toBe('07:13 UTC');
    expect((await (await admin('POST', '/news/daily-runs/run')).json() as any).status).toBe('already_ran');
  });
});
