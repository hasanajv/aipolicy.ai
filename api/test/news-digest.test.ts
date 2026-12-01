// The daily "Top 5 in AI" digest without AI (src/news/digest.ts; docs/NEWS-DIGEST.md; migration 340).
// Sample stories are invented (nothing is crawled). AI is ON in these throw-away databases where it matters, with a
// call-counting fake AI, to show that the digest itself never calls it.
import { describe, it, expect, beforeEach } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import { fakeAi } from '../src/ai/llm.js';
import { writeAiControl, clearAiControlCache } from '../src/ai/control.js';
import { clearAiTaskCache } from '../src/ai/tasks.js';
import { clearBudgetCache } from '../src/ai/budget.js';
import { clearAiLimitsCache } from '../src/ai/limits.js';
import { selectDigest, scoreCandidate, feedDescription, mergeSameEvent, policyRelevant, sameEvent, buildDailyDigest, approveDigest, digestSettings, DIGEST_MAX, type Candidate, type CandItem } from '../src/news/digest.js';
import { runDailyNewsWindow } from '../src/news/window.js';
import { normaliseItems, clusterItems } from '../src/news/stages.js';
import type { Db } from '../src/db.js';

beforeEach(() => { clearAiControlCache(); clearAiTaskCache(); clearBudgetCache(); clearAiLimitsCache(); });

const NOW = Date.parse('2026-12-01T08:00:00Z');
const h = (hours: number) => new Date(NOW - hours * 3.6e6).toISOString();
const item = (o: Partial<CandItem> & { title: string }): CandItem => ({ url: `https://news.example/${encodeURIComponent(o.title)}`, summary: null, published_at: h(3), source_id: 'a', source: 'Paper A',
  tier: 2, category: 'media', language: 'en', ai_only: false, ...o });
const cand = (id: string, ...items: CandItem[]): Candidate => ({ id, items });
const none = { heads: [], urls: new Set<string>() };

describe('the selection rule (pure)', () => {
  it('takes at most five, ordered by points, then sources, then recency', () => {
    const TITLES = ['Parliament adopts artificial intelligence supervision statute', 'Regulator fines chatbot maker over children data', 'Court blocks police facial recognition rollout',
      'Ministry publishes generative AI procurement guidance', 'Senate approves algorithmic hiring audit bill', 'Treaty on military AI signed by forty states',
      'Standards body releases machine learning safety benchmark', 'Union wins deal limiting workplace AI monitoring'];
    const cands = TITLES.map((t, k) => cand(`s${k}`, item({ title: t, source_id: `p${k}`, source: `Paper ${k}`, url: `https://p${k}.example/1`, published_at: h(k + 1) }),
      ...(k < 2 ? [item({ title: `${t} (second report)`, source_id: `q${k}`, source: `Other ${k}`, tier: 1, url: `https://q${k}.example/1`, published_at: h(k + 1) })] : [])));
    const r = selectDigest(cands, none, { now: NOW });
    expect(r.picked).toHaveLength(DIGEST_MAX);
    expect(r.shortfall).toBeNull();
    // the two stories with a second, tier-1 source come first; then the newest
    expect(new Set(r.picked.slice(0, 2).map((p) => p.cand.id))).toEqual(new Set(['s0', 's1']));
    // equal points: the newer report first
    const tie = selectDigest([cand('older', item({ title: 'Regulator questions chatbot firm', published_at: h(14), url: 'https://a.example/1' })),
      cand('newer', item({ title: 'Senate hearing on AI copyright', published_at: h(13), source_id: 'b', url: 'https://b.example/1' }))], none, { now: NOW });
    expect(tie.picked[0]!.score).toBe(tie.picked[1]!.score);
    expect(tie.picked.map((p) => p.cand.id)).toEqual(['newer', 'older']);
    for (let k = 1; k < r.picked.length; k++) expect(r.picked[k - 1]!.score).toBeGreaterThanOrEqual(r.picked[k]!.score);
  });

  it('sets aside repeats of the last 60 days, same events, old, non-AI, routine and company-only stories, and says why', () => {
    const prior = { heads: [new Set(['regulator', 'fines', 'chatbot', 'maker', 'privacy'])], urls: new Set(['https://news.example/old-url']) };
    const cands = [
      cand('repeat1', item({ title: 'Regulator fines chatbot maker over privacy failings' })),
      cand('repeat2', item({ title: 'Something else entirely about artificial intelligence rules', url: 'https://news.example/old-url' })),
      cand('old', item({ title: 'Senate passes artificial intelligence oversight bill today', published_at: h(40) })),
      cand('notai', item({ title: 'Farmers protest new subsidy rules in the capital' })),
      cand('routine', item({ title: 'Agency Information Collection Activities; artificial intelligence survey', category: 'government', tier: 1 })),
      cand('company', item({ title: 'Acme launches new artificial intelligence model for law firms', category: 'company' })),
      cand('good1', item({ title: 'European Commission opens consultation on AI Act guidance for providers', source_id: 'x', source: 'X' })),
      cand('good2', item({ title: 'Commission opens AI Act guidance consultation for providers', source_id: 'y', source: 'Y', url: 'https://other.example/1' })),
    ];
    const r = selectDigest(cands, prior, { now: NOW });
    expect(r.picked.map((p) => p.cand.id)).toEqual(['good1']);
    expect(r.picked[0]!.independent).toBe(2);   // the same event from two sources is merged into one story
    expect(r.skipped).toMatchObject({ repeat: 2, too_old: 1, not_ai: 1, routine_notice: 1, no_independent_source: 1 });
    expect(r.shortfall).toMatch(/^1 of 5: /);
  });

  it('merges reports of the same event that the clustering kept apart', () => {
    const m = mergeSameEvent([cand('a', item({ title: 'Anthropic delays its next AI model as Amodei calls for laws', source_id: 'a' })),
      cand('b', item({ title: 'Anthropic delays AI model release to focus on safer technology', source_id: 'b' })),
      cand('c', item({ title: 'Ministry publishes national robotics strategy', source_id: 'c' }))]);
    expect(m.map((x) => x.items.length).sort()).toEqual([1, 2]);
  });

  it('top5-v2: AI-policy stories fill the five first; a general AI story only fills a slot that is left, marked as filler', () => {
    // Real headlines and feed descriptions from the crawl of 1 Dec 2026.
    const maths = cand('maths', item({ title: 'AI has helped crack the No. 1 problem in math. What now?', summary: 'At a conference in the UK’s Houses of Parliament last week, Timothy Gowers, a mathematician at the University of Cambridge who won the Fields Medal, said AI had helped.', source_id: 'm', url: 'https://m.example/1', tier: 1, published_at: h(2) }));
    expect(policyRelevant(maths)).toBe(false);   // one governance word in a description is not enough
    const POLICY = ['Anthropic delays its next AI model as Amodei calls for laws to slow the frontier', 'The ADM moment: Why privacy law, not AI law, will govern AI agents',
      'Google backtracks on controversial AI training policy', 'Senate committee approves chatbot safety bill', 'Regulator fines facial recognition firm', 'Court blocks algorithmic welfare checks'];
    const policy = POLICY.map((t, k) => cand(`p${k}`, item({ title: t, source_id: `s${k}`, url: `https://s${k}.example/1`, tier: 3, published_at: h(20) })));
    for (const p of policy) expect(policyRelevant(p)).toBe(true);
    // Five or more policy stories: the general one is not used, even with more points.
    const full = selectDigest([maths, ...policy], none, { now: NOW });
    expect(full.picked.map((p) => p.cand.id)).not.toContain('maths');
    expect(scoreCandidate(maths, NOW)).toMatchObject({ policy: false });
    expect((scoreCandidate(maths, NOW) as any).score).toBeGreaterThan(full.picked[4]!.score);
    expect(full.fillers).toBe(0);
    // Only three policy stories: they come first, then the general story as filler.
    const some = selectDigest([maths, ...policy.slice(0, 3)], none, { now: NOW });
    expect(new Set(some.picked.slice(0, 3).map((p) => p.cand.id))).toEqual(new Set(['p0', 'p1', 'p2']));
    expect(some.picked.slice(0, 3).every((p) => !p.filler)).toBe(true);
    expect(some.picked[3]!.cand.id).toBe('maths');
    expect(some.picked[3]).toMatchObject({ filler: true, policy: false });
    expect(some.shortfall).toMatch(/^4 of 5/);
  });

  it('a story below the pre-score only adds sources to a story that passed it; it is never picked alone', () => {
    const strong = cand('strong', item({ title: 'Anthropic delays its next AI model as Amodei calls for laws', source_id: 'a', url: 'https://a.example/1' }));
    const weak = { ...cand('weak', item({ title: 'Anthropic delays AI model release to focus on safer technology', source_id: 'b', url: 'https://b.example/1' })), weak: true };
    const lone = { ...cand('lone', item({ title: 'Parliament adopts artificial intelligence statute', source_id: 'c', url: 'https://c.example/1' })), weak: true };
    const r = selectDigest([strong, weak, lone], none, { now: NOW });
    expect(r.picked.map((p) => [p.cand.id, p.independent])).toEqual([['strong', 2]]);
    expect(r.skipped).toMatchObject({ below_prescore: 1 });
  });

  it('regression (crawl of 1 Dec 2026, real headlines): the reports of Anthropic’s encryption finding are one event, apart from its model delay and from Nvidia', () => {
    const at = (hours: number) => new Date(Date.parse('2026-12-01T08:00:00Z') - hours * 3.6e6).toISOString();
    const r = (id: string, source: string, title: string, summary: string | null, hoursAgo: number) => cand(id, item({ title, summary, source_id: id, source, url: `https://${id}.example/1`, published_at: at(hoursAgo) }));
    const groups = mergeSameEvent([
      r('rnz', 'RNZ', 'Anthropic’s AI finds theoretical ways to attack data-protecting encryption', null, 3),
      r('aje', 'Al Jazeera', 'Anthropic unveils method to theoretically break post-quantum encryption', 'AI company says its discovery poses no practical threat to the security of encrypted information.', 4),
      r('abc', 'ABC News (Australia) — Science', 'Anthropic says AI could crack encryption protecting the internet', null, 5),
      r('tc', 'TechCrunch — AI', 'Anthropic delays its next AI model as Amodei calls for laws to slow the frontier', 'Anthropic has delayed pretraining its next model six weeks, but critics say the company\'s lobbying and leaked draft bill tell a different story.', 16),
      r('nat', 'The National', 'Anthropic\'s Dario Amodei calls for AI guardrails and delays Claude update', null, 14),
      r('cx', 'Caixin Global', 'CX Daily: Huang Is Back at Nvidia, but China’s AI Chip Crunch Deepens', null, 6),
      r('tcn', 'TechCrunch — AI', 'Nvidia tightens chip controls with new hires and tracking requirements', null, 15),
    ]);
    const ids = groups.map((g) => g.items.map((i) => i.source_id).sort().join('+')).sort();
    expect(ids).toEqual(['abc+aje+rnz', 'cx', 'nat+tc', 'tcn']);
    // and the generic pages that the looser top5-v1 headline rule merged stay apart
    expect(sameEvent(r('a', 'A', 'Should AI really be a matter of national security?', null, 2), r('b', 'B', 'Sakana AI’s CEO says its homegrown models are about more than Japan’s national security', null, 3))).toBe(false);
  });

  it('a story below the minimum score is never used to fill a slot', () => {
    const r = selectDigest([cand('weak', item({ title: 'Startup raises money for AI chatbot', tier: 3 }))], none, { now: NOW + 30 * 3.6e6 });
    expect(r.picked).toHaveLength(0);
    expect(scoreCandidate(cand('weak', item({ title: 'Startup raises money for AI chatbot', tier: 3, published_at: h(30) })), NOW)).toEqual({ skip: 'below_minimum' });
  });

  it("shows only the publisher's own description, without feed boilerplate, and nothing when the feed gave none", () => {
    expect(feedDescription(null, 'x')).toBeNull();
    expect(feedDescription('This story originally appeared in The Algorithm, our weekly newsletter on AI. To get stories like this in your inbox first, sign up here. At a conference last week, mathematicians said AI helped.', 'AI and maths'))
      .toBe('At a conference last week, mathematicians said AI helped.');
    expect(feedDescription('Foreign minister says Canada&#039;s trade portal was suspended after a breach.', 't')).toBe('Foreign minister says Canada\'s trade portal was suspended after a breach.');
    expect(feedDescription('word '.repeat(200), 't')!.length).toBeLessThanOrEqual(321);
  });
});

// ---------------------------------------------------------------- database: build, approval gate, auto-publish, no AI
async function seed(db: Db) {
  await db.query(`INSERT INTO news_sources (id, name, homepage, kind, category, tier, purpose, active, language) VALUES
    ('gov','Sample Government','https://gov.example','rss','government',1,'news',true,'en'), ('wire','Sample Wire','https://wire.example','rss','media',2,'news',true,'en'),
    ('paper','Sample Paper','https://paper.example','rss','media',2,'news',true,'en') ON CONFLICT (id) DO NOTHING`);
  const stories = [
    'Freedonia parliament adopts artificial intelligence supervision statute', 'Sylvania regulator opens consultation on chatbot transparency duties',
    'Ruritania court rules facial recognition use by police unlawful', 'Grand Fenwick ministry publishes generative AI procurement guidance',
    'Osterlich senate approves algorithmic hiring audit bill', 'Latveria data authority fines machine learning start-up',
  ];
  let n = 0;
  for (const [k, title] of stories.entries()) for (const src of k < 2 ? ['gov', 'wire'] : ['paper']) {
    await db.query(`INSERT INTO news_items (id, source_id, title, url, summary, published_at, language) VALUES ($1,$2,$3,$4,$5, now() - interval '2 hours','en')`,
      [`dg${n++}`.padEnd(16, 'x'), src, title, `https://${src}.example/story-${k}`, `${title}. The authority said the measure applies after publication.`]);
  }
  await normaliseItems(db, 72, null);
  await clusterItems(db);
}

describe('the daily digest in the database', () => {
  it('is built once a day in the daily window with AI off — and with AI on, the digest still makes no AI call', async () => {
    const { db } = await setup();
    await seed(db);
    const off = await runDailyNewsWindow(db, null, { manual: true });
    expect(off.status).toBe('skipped');
    expect((off as any).run.detail.digest).toMatchObject({ status: 'built', items: 5 });
    const d = (await db.query<any>(`SELECT * FROM news_digests`)).rows;
    expect(d).toHaveLength(1);
    expect(d[0]).toMatchObject({ status: 'pending', candidates: 6 });
    const items = (await db.query<any>(`SELECT * FROM news_digest_items ORDER BY rank`)).rows;
    expect(items).toHaveLength(5);
    expect(items.every((i) => i.story_id && i.status === 'pending')).toBe(true);   // keeps the story: can become an article later
    expect(items[0].also).toHaveLength(1);                                         // two sources: "also reported by 1"

    // AI on, fake provider counting calls: building the digest calls nothing.
    const { db: db2 } = await setup();
    await writeAiControl(db2, { paused: false, dailyUsd: null, monthlyUsd: 40 }, 'Test Admin');
    await seed(db2);
    const calls: string[] = [];
    const ai = fakeAi((task) => { calls.push(task); throw new Error('no AI expected'); });
    const r = await buildDailyDigest(db2, { by: 'test' });
    expect(r.status).toBe('built');
    expect(calls).toEqual([]);
    expect((await buildDailyDigest(db2, { by: 'test' })).status).toBe('exists');   // once a day
    void ai;
  });

  it('nothing is public before approval; auto-publish is off by default and only a Super Administrator can switch it on', async () => {
    const ctx = await setup();
    const { db, call } = ctx;
    await seed(db);
    expect(await digestSettings(db)).toEqual({ autoPublish: false });
    await buildDailyDigest(db);
    const day = new Date().toISOString().slice(0, 10);
    expect(await (await call('GET', '/v1/news/digest')).json()).toMatchObject({ none: true, items: [] });
    expect((await (await call('GET', '/v1/news/digests')).json() as any).items).toEqual([]);

    const editor = await staffCaller(ctx, 'editor');
    const page = await (await editor('GET', '/news/daily-runs/digest')).json() as any;
    expect(page.settings.autoPublish).toBe(false);
    expect(page.canAutoPublish).toBe(false);
    expect(page.digest.items).toHaveLength(5);
    expect((await editor('PUT', '/news/daily-runs/digest/settings', { autoPublish: true })).status).toBe(403);
    expect((await (await staffCaller(ctx, 'admin'))('PUT', '/news/daily-runs/digest/settings', { autoPublish: true })).status).toBe(403);
    expect((await (await staffCaller(ctx, 'reviewer'))('POST', `/news/daily-runs/digest/${day}/approve`, {})).status).toBe(403);   // view only

    // A reject needs a reason.
    const [first, second] = page.digest.items;
    expect((await editor('POST', `/news/daily-runs/digest/${day}/approve`, { rejects: [{ id: second.id, reason: '' }] })).status).toBe(400);
    const ok = await (await editor('POST', `/news/daily-runs/digest/${day}/approve`, { rejects: [{ id: second.id, reason: 'Not about AI policy' }] })).json() as any;
    expect(ok).toMatchObject({ approved: 4, published: true });
    const pub = await (await call('GET', '/v1/news/digest')).json() as any;
    expect(pub.day).toBe(day);
    expect(pub.items).toHaveLength(4);
    expect(pub.items.some((i: any) => i.headline === second.headline)).toBe(false);
    expect(pub.items[0]).toMatchObject({ headline: first.headline, source: expect.any(String), url: expect.stringMatching(/^https:/) });
    expect(Object.keys(pub.items[0])).not.toContain('score');
    expect((await (await call('GET', '/v1/news/digests')).json() as any).items).toMatchObject([{ day, items: 4 }]);

    // Withdrawing an item after publication removes it from the public page.
    await editor('POST', `/news/daily-runs/digest/items/${first.id}/reject`, { reason: 'Source corrected the report' });
    expect((await (await call('GET', '/v1/news/digest')).json() as any).items).toHaveLength(3);

    const owner = await staffCaller(ctx, 'super_admin');
    expect((await (await owner('PUT', '/news/daily-runs/digest/settings', { autoPublish: true })).json() as any).settings.autoPublish).toBe(true);
  });

  it('with auto-publish switched on by the owner, the day is published without an editor', async () => {
    const { db, call } = await setup();
    await seed(db);
    await db.query(`UPDATE settings SET value = '{"autoPublish": true}'::jsonb WHERE key = 'news.digest'`);
    await buildDailyDigest(db);
    expect((await (await call('GET', '/v1/news/digest')).json() as any).items).toHaveLength(5);
    void approveDigest;
  });

  it('a story listed in an earlier digest is not listed again within 60 days', async () => {
    const { db } = await setup();
    await seed(db);
    await buildDailyDigest(db);
    // Move that digest to yesterday (as if it had been built then).
    await db.query(`INSERT INTO news_digests (day, status, rule_version) SELECT day - 1, status, rule_version FROM news_digests`);
    await db.query(`UPDATE news_digest_items SET day = day - 1`);
    await db.query(`DELETE FROM news_digests WHERE day = (SELECT max(day) FROM news_digests)`);
    const r = await buildDailyDigest(db);
    expect((r as any).picked).toBe(1);                       // six stories, five already listed yesterday
    expect((r as any).skipped.repeat).toBe(5);
  });
});
