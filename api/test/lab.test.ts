import { describe, it, expect } from 'vitest';
import { armOfToken } from '../src/experiments/token.js';
import { setup as baseSetup, labGatesOff } from './helpers.js';
// These tests launch studies for other reasons; the ethics gate (on since migration 115, the owner signs) is tested in
// lab-gates.test.ts, so here the gates are as M7.1 left them.
const setup: typeof baseSetup = async (...a) => { const ctx = await baseSetup(...a); await labGatesOff(ctx.db); return ctx; };
import { hashSecret } from '../src/crypto.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
const W = { 'x-admin-request': '1' };

async function person(ctx: Ctx, email: string, role = 'analyst') {
  await ctx.db.query('INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,$3,$4,false)', [email, email.split('@')[0], role, await hashSecret('correct horse battery')]);
  const res = await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...W }, body: JSON.stringify({ email, password: 'correct horse battery' }) });
  const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0]!;
  return (method: string, path: string, body?: unknown) => ctx.app.request('/admin/api' + path, {
    method, headers: { 'content-type': 'application/json', cookie, ...W }, body: body === undefined ? undefined : JSON.stringify(body) });
}

/** Two analysts, a study created from a template, approved by the second and launched. */
async function launched(templateKey: string, env: Record<string, string> = {}, edit: Record<string, unknown> = {}) {
  const ctx = await setup({ TRUST_PROXY: '1', ...env });
  const a = await person(ctx, 'ana@x.org'), b = await person(ctx, 'ben@x.org');
  const { id } = await (await a('POST', '/experiments', { title: `Study ${templateKey}`, template: templateKey })).json() as { id: string };
  if (Object.keys(edit).length) expect((await a('PUT', `/experiments/${id}`, edit)).status).toBe(200);
  expect((await a('POST', `/experiments/${id}/submit`)).status).toBe(200);
  expect((await b('POST', `/experiments/${id}/approve`)).status).toBe(200);
  expect((await a('POST', `/experiments/${id}/launch`)).status).toBe(200);
  const slug = ((await (await ctx.call('GET', '/v1/experiments')).json()) as any).items[0].slug as string;
  let n = 0;
  const client = () => ({ 'x-forwarded-for': `10.7.${Math.floor(n / 250)}.${(n++ % 250) + 1}` });
  const start = async (src?: string) => { const h = client(); return { h, s: await (await ctx.call('POST', `/v1/experiments/${slug}/start`, src ? { source: src } : {}, h)).json() as any }; };
  const submit = (h: Record<string, string>, token: string, answers: unknown, meta: Record<string, unknown> = { durationSec: 200 }) => ctx.call('POST', `/v1/experiments/${slug}/responses`, { token, answers, meta }, h);
  return { ctx, a, b, id, slug, start, submit };
}

describe('Experiments Lab', () => {
  it('lists the templates and creates complete drafts from them', async () => {
    const ctx = await setup();
    const a = await person(ctx, 'ana@x.org');
    const t = await (await a('GET', '/experiments/templates')).json() as any;
    expect(t.items.map((x: any) => x.format)).toEqual(['cards', 'conjoint', 'experiment', 'poll', 'survey', 'mixed', 'mixed', 'mixed']);
    const { id } = await (await a('POST', '/experiments', { title: 'Cards', template: 'fair-or-not' })).json() as any;
    const e = await (await a('GET', `/experiments/${id}`)).json() as any;
    expect(e.missing).toEqual([]);
    expect(e.design.format).toBe('cards');
    expect((await a('POST', '/experiments', { title: 'Nope', template: 'nope' })).status).toBe(400);
  });

  it('runs the card game: server-drawn deck, answers stored with what was shown, rates by attribute level', async () => {
    const L = await launched('fair-or-not');
    const { h, s } = await L.start('newsletter');
    expect(s.format).toBe('cards');
    const deck = s.questions.find((q: any) => q.id === 'deck');
    expect(deck.tasks).toHaveLength(12);
    expect(deck.tasks[0][0]).toEqual({ attribute: 'Decision', level: expect.any(String) });
    expect(s.questions.map((q: any) => q.id).slice(-4)).toEqual(['p_age', 'p_gender', 'p_region', 'p_education']);
    expect((await L.submit(h, s.token, { deck: Array(11).fill('fair') })).status).toBe(400);            // deck has 12 cards
    const answers = deck.tasks.map((_: unknown, i: number) => (i % 2 ? 'fair' : 'unfair'));
    expect((await L.submit(h, s.token, { deck: answers, p_age: '25_34' })).status).toBe(201);
    const row = (await L.ctx.pg.query<any>('SELECT answers, source, code, quality FROM experiment_responses')).rows[0];
    expect(row.answers.deck).toHaveLength(12);
    expect(Object.keys(row.answers.deck[0].levels).sort()).toEqual(['appeal', 'area', 'reasons', 'who']);
    expect(row.source).toBe('newsletter');
    expect(row.code).toMatch(/^R-[0-9A-Z]{6}$/);
    const r = await (await L.a('GET', `/experiments/${L.id}/results`)).json() as any;
    const q = r.questions.find((x: any) => x.id === 'deck');
    expect(q.perVersion[0].cards).toBe(12);
    expect(q.perVersion[0].attributes.map((x: any) => x.code)).toEqual(['area', 'who', 'reasons', 'appeal']);
    expect(q.perVersion[0].overall.find((o: any) => o.code === 'unfair').pct).toBe(50);
  });

  it('runs the choice game and reports marginal means', async () => {
    const L = await launched('who-should-ai-approve');
    for (let i = 0; i < 6; i++) {
      const { h, s } = await L.start();
      const tasks = s.questions.find((q: any) => q.id === 'choice').tasks;
      expect(tasks).toHaveLength(8);
      expect(tasks[0].a.map((x: any) => x.attribute)).toEqual(['Age', 'Lives in', 'Work', 'Income', 'Missed payments']);
      // Always choose the profile with no missed payments (B when both or neither have none).
      const pick = tasks.map((t: any) => (t.a[4].level === 'None' ? 'a' : 'b'));
      expect((await L.submit(h, s.token, { choice: pick, comfort: 3 })).status).toBe(201);
    }
    const r = await (await L.a('GET', `/experiments/${L.id}/results`)).json() as any;
    const hist = r.questions.find((x: any) => x.id === 'choice').perVersion[0].attributes.find((x: any) => x.code === 'history');
    const none = hist.levels.find((l: any) => l.code === 'none'), one = hist.levels.find((l: any) => l.code === 'one');
    expect(none.pct).toBeGreaterThan(one.pct);
    expect(none.lo).toBeLessThan(none.pct);
  });

  it('A/B experiment: show-if logic, attention check and speeders flagged, Welch test, clean filter, respondents and fieldwork', async () => {
    const L = await launched('human-in-the-loop');
    const sent: string[] = [];
    for (let i = 0; i < 8; i++) {
      const { h, s } = await L.start(i < 4 ? 'app' : undefined);
      const arm = armOfToken(L.ctx.cfg.hashSecret, s.token, ['ai', 'human'])!;
      sent.push(arm);
      const ai = arm === 'ai';
      const answers: Record<string, unknown> = { fair: ai ? 2 + (i % 3) : 5 + (i % 3), trust: ai ? 30 : 70, check: i === 0 ? 'never' : 'often', appeal: i % 3 ? 'no' : 'yes', why: 'Sample reason' };
      expect((await L.submit(h, s.token, answers, { durationSec: i === 1 ? 5 : 200 })).status).toBe(201);
    }
    const rows = (await L.ctx.pg.query<any>(`SELECT answers, quality FROM experiment_responses ORDER BY id`)).rows;
    expect(rows[0].quality).toContain('failed_check');
    expect(rows[1].quality).toContain('speeder');
    expect(rows.filter((r: any) => r.answers.appeal === 'no').every((r: any) => r.answers.why === undefined)).toBe(true);   // hidden by show-if: dropped
    expect(rows.filter((r: any) => r.answers.appeal === 'yes').every((r: any) => r.answers.why === 'Sample reason')).toBe(true);

    const r = await (await L.a('GET', `/experiments/${L.id}/results`)).json() as any;
    const fair = r.questions.find((q: any) => q.id === 'fair');
    expect(fair.test.p).toBeLessThan(0.05);
    expect(fair.testName).toMatch(/Welch/);
    const clean = await (await L.a('GET', `/experiments/${L.id}/results?clean=1`)).json() as any;
    expect(clean.total).toBe(6);
    expect(clean.excluded).toBe(2);

    const fw = await (await L.a('GET', `/experiments/${L.id}/fieldwork`)).json() as any;
    expect(fw).toEqual(expect.objectContaining({ started: 8, completed: 8, quality: expect.objectContaining({ flagged: 2, speeder: 1, failed_check: 1 }) }));
    expect(fw.sources.find((x: any) => x.source === 'app')).toEqual({ source: 'app', started: 4, completed: 4 });
    const list = await (await L.a('GET', `/experiments/${L.id}/respondents?flag=any`)).json() as any;
    expect(list.total).toBe(2);
    const one = await (await L.a('GET', `/experiments/${L.id}/respondents/${list.items[0].code}`)).json() as any;
    expect(one.answers.find((x: any) => x.id === 'fair').answer).toMatch(/^\d$/);
    const xl = await L.a('GET', `/experiments/${L.id}/responses.xlsx`);
    expect(xl.status).toBe(200);
    const csv = await (await L.a('GET', `/experiments/${L.id}/responses.csv`)).text();
    expect(csv.split('\r\n')[0]).toContain('flag_speeder');
  });

  it('closes itself at the target and respects version quotas', async () => {
    const L = await launched('human-in-the-loop', {}, { target_n: 10 });
    const fill = async () => { const { h, s } = await L.start(); return L.submit(h, s.token, { fair: 4, trust: 50, check: 'often', appeal: 'no' }); };
    for (let i = 0; i < 10; i++) expect((await fill()).status).toBe(201);
    const e = await (await L.a('GET', `/experiments/${L.id}`)).json() as any;
    expect(e.status).toBe('closed');
    expect(e.events[0]).toEqual(expect.objectContaining({ actor: 'system', action: 'close' }));

    const Q = await launched('quick-poll', {}, { design: { format: 'poll', settings: { profile: false, showResults: true, quotaPerVersion: 10 }, conditions: [{ id: 'a', name: 'All', intro: '' }],
      questions: [{ id: 'vote', type: 'single', prompt: 'Yes or no?', required: true, options: [{ code: 'yes', label: 'Yes' }, { code: 'no', label: 'No' }] }] } });
    for (let i = 0; i < 10; i++) { const { h, s } = await Q.start(); expect((await Q.submit(h, s.token, { vote: 'yes' })).status).toBe(201); }
    const full = await Q.ctx.call('POST', `/v1/experiments/${Q.slug}/start`, {}, { 'x-forwarded-for': '10.9.9.9' });
    expect(full.status).toBe(410);
  });

  it('shows how others answered once enough have taken part', async () => {
    const L = await launched('quick-poll');
    let last: any;
    for (let i = 0; i < 20; i++) { const { h, s } = await L.start(); last = await (await L.submit(h, s.token, { vote: i < 15 ? 'no' : 'yes' })).json(); if (i === 18) expect(last.others).toEqual([]); }
    expect(last.others[0]).toEqual(expect.objectContaining({ id: 'vote', n: 20 }));
    expect(last.others[0].options.find((o: any) => o.code === 'no').pct).toBe(75);
  });

  it('private preview links: try any draft, nothing stored, revocable', async () => {
    const ctx = await setup();
    const a = await person(ctx, 'ana@x.org');
    const { id } = await (await a('POST', '/experiments', { title: 'Draft', template: 'human-in-the-loop' })).json() as any;
    const kit = await (await a('POST', `/experiments/${id}/share/preview`)).json() as any;
    const key = new URL(kit.previewUrl).searchParams.get('k')!;
    expect(kit.links.map((l: any) => l.source)).toContain('newsletter');
    const s = await (await ctx.call('POST', `/v1/experiments/preview/${key}/start?version=human`, {})).json() as any;
    expect(s.preview).toBe(true);
    expect(s.intro).toMatch(/reviewed/);
    const r = await (await ctx.call('POST', `/v1/experiments/preview/${key}/responses`, { token: s.token, answers: { fair: 4, trust: 10, check: 'never', appeal: 'no' }, meta: { durationSec: 3 } })).json() as any;
    expect(r.flags).toEqual(expect.arrayContaining(['failed_check', 'speeder']));
    expect((await ctx.pg.query('SELECT count(*)::int AS n FROM experiment_responses')).rows[0]).toEqual({ n: 0 });
    await a('DELETE', `/experiments/${id}/share/preview`);
    expect((await ctx.call('POST', `/v1/experiments/preview/${key}/start`, {})).status).toBe(404);
  });

  it('publishes the pre-registration while live and results only after closing, with small groups hidden', async () => {
    const L = await launched('quick-poll', { REGISTRY_CELL_MIN: '3' });
    const p = await (await L.ctx.call('GET', `/v1/experiments/${L.slug}/protocol`)).json() as any;
    expect(p.fingerprint).toMatch(/^[0-9a-f]{64}$/);
    expect(p.hypotheses).toBeTruthy();
    for (let i = 0; i < 5; i++) { const { h, s } = await L.start(); await L.submit(h, s.token, { vote: i < 4 ? 'no' : 'yes' }); }
    expect((await L.a('POST', `/experiments/${L.id}/publish-results`, { summary: 'Most respondents said no. Self-selected sample.' })).status).toBe(409);   // still live
    await L.a('POST', `/experiments/${L.id}/close`);
    expect((await L.a('POST', `/experiments/${L.id}/publish-results`, { summary: 'Too short' })).status).toBe(400);
    expect((await L.a('POST', `/experiments/${L.id}/publish-results`, { summary: 'Most respondents said no. Self-selected sample.' })).status).toBe(200);
    const res = await (await L.ctx.call('GET', `/v1/experiments/${L.slug}/results`)).json() as any;
    expect(res.total).toBe(5);
    expect(res.questions[0].perVersion[0].options.find((o: any) => o.code === 'no').pct).toBe(80);
    const list = await (await L.ctx.call('GET', '/v1/experiments')).json() as any;
    expect(list.results.map((x: any) => x.slug)).toEqual([L.slug]);
    await L.a('POST', `/experiments/${L.id}/unpublish-results`);
    expect((await L.ctx.call('GET', `/v1/experiments/${L.slug}/results`)).status).toBe(404);
  });

  it('QA F10: results cannot be published with no respondents outside the pilot', async () => {
    const L = await launched('quick-poll', { REGISTRY_CELL_MIN: '3' });
    await L.a('POST', `/experiments/${L.id}/close`);
    const r = await L.a('POST', `/experiments/${L.id}/publish-results`, { summary: 'Most respondents said no. Self-selected sample.' });
    expect(r.status).toBe(409);
    expect((await r.json() as any).error).toBe('no_respondents');
    expect((await L.ctx.call('GET', `/v1/experiments/${L.slug}/results`)).status).toBe(404);
  });

  it('rejects unsafe designs', async () => {
    const ctx = await setup();
    const a = await person(ctx, 'ana@x.org');
    const { id } = await (await a('POST', '/experiments', { title: 'Bad' })).json() as any;
    const put = (questions: unknown[]) => a('PUT', `/experiments/${id}`, { design: { format: 'survey', settings: { profile: false, showResults: true }, conditions: [{ id: 'a', name: 'A', intro: '' }], questions } });
    expect((await put([{ id: 'p_age', type: 'text', prompt: 'x' }])).status).toBe(400);                                          // reserved id
    expect((await put([{ id: 'q', type: 'text', prompt: 'x', showIf: { question: 'later', codes: ['a'] } }, { id: 'later', type: 'single', prompt: 'y', options: [{ code: 'a', label: 'A' }, { code: 'b', label: 'B' }] }])).status).toBe(400);
    expect((await put([{ id: 'c', type: 'conjoint', prompt: 'x', tasks: 3, attributes: [{ code: 'one', label: 'One', levels: [{ code: 'a', label: 'A' }, { code: 'b', label: 'B' }] }] }])).status).toBe(400);   // needs two attributes
    expect((await put([{ id: 'm', type: 'matrix', prompt: 'x', scale: { min: 1, max: 5 }, statements: [{ code: 's', label: 'S' }] }])).status).toBe(400);
  });
  it('mixed study: chat story, face scale, points budget, best–worst, piles and timed cards in one survey', async () => {
    const L = await launched('what-matters');
    const { h, s } = await L.start();
    const by = Object.fromEntries(s.questions.map((q: any) => [q.id, q]));
    expect(by.chat.messages).toHaveLength(4);
    expect(by.feel.style).toBe('faces');
    expect(by.budget.total).toBe(100);
    expect(by.bw.sets).toHaveLength(5);
    expect(by.bw.sets[0]).toHaveLength(4);
    expect(by.piles.buckets.map((b: any) => b.code)).toEqual(['ok', 'depends', 'not_ok']);
    expect(by.snap.timed).toBe(true);
    const good = {
      feel: 2, budget: { review: 40, reasons: 30, appeal: 20, tested: 10, told: 0 },
      bw: by.bw.sets.map((set: any[]) => ({ best: set[0].code, worst: set[1].code })),
      piles: Object.fromEntries(by.piles.options.map((o: any) => [o.code, o.code === 'shopping' || o.code === 'travel' ? 'ok' : o.code === 'policing' ? 'not_ok' : 'depends'])),
      snap: by.snap.tasks.map((_: unknown, i: number) => (i % 2 ? 'fair' : 'unfair')), snap__ms: by.snap.tasks.map((_: unknown, i: number) => 600 + i * 100),
    };
    expect((await L.submit(h, s.token, { ...good, budget: { review: 50, reasons: 30 } })).status).toBe(400);                         // must add up to 100
    expect((await L.submit(h, s.token, { ...good, bw: good.bw.map((x: any) => ({ best: x.best, worst: x.best })) })).status).toBe(400);   // most ≠ least
    expect((await L.submit(h, s.token, { ...good, piles: { ...good.piles, shopping: 'maybe' } })).status).toBe(400);                  // unknown pile
    expect((await L.submit(h, s.token, { ...good, chat: 'x' })).status).toBe(400);                                                     // a story has no answer
    expect((await L.submit(h, s.token, good)).status).toBe(201);
    const row = (await L.ctx.pg.query<any>('SELECT answers FROM experiment_responses')).rows[0].answers;
    expect(row.snap[2]).toEqual(expect.objectContaining({ answer: 'unfair', ms: 800 }));
    expect(row.bw[0].set).toHaveLength(4);
    const r = await (await L.a('GET', `/experiments/${L.id}/results`)).json() as any;
    const q = (id: string) => r.questions.find((x: any) => x.id === id);
    expect(q('budget').perVersion[0].options[0]).toEqual(expect.objectContaining({ code: 'review', mean: 40 }));
    const items = q('bw').perVersion[0].items;
    expect(items.reduce((a: number, x: any) => a + x.best, 0)).toBe(5);
    expect(items.reduce((a: number, x: any) => a + x.shown, 0)).toBe(20);
    expect(items.every((x: any) => x.score === null || (x.score >= -100 && x.score <= 100))).toBe(true);
    expect(q('piles').perVersion[0].items.find((x: any) => x.code === 'shopping').piles.map((p: any) => p.pct)).toEqual([100, 0, 0]);
    expect(q('piles').perVersion[0].items.find((x: any) => x.code === 'policing').piles.map((p: any) => p.pct)).toEqual([0, 0, 100]);
    expect(q('snap').perVersion[0].overall.find((o: any) => o.code === 'unfair').medianMs).toBe(900);
    expect(r.questions.find((x: any) => x.id === 'chat')).toBeUndefined();
    expect((await L.a('GET', `/experiments/${L.id}/responses.xlsx`)).status).toBe(200);
    expect((await (await L.a('GET', `/experiments/${L.id}/responses.csv`)).text()).split('\r\n')[0]).toContain('budget__review');
  });
  it('soft launch → amendment → full launch with e-mail, pop-up and news announcements', async () => {
    const ctx = await setup({ TRUST_PROXY: '1', REGISTRY_CELL_MIN: '1' });
    const a = await person(ctx, 'ana@x.org'), b = await person(ctx, 'ben@x.org');
    for (const [i, st] of [['1', 'confirmed'], ['2', 'confirmed'], ['3', 'pending']]) await ctx.db.query(`INSERT INTO subscriptions (email, email_hash, status, unsub_token_hash) VALUES ($1,$2,$3,$4)`, [`s${i}@x.org`, `h${i}`, st, `u${i}`]);
    const { id } = await (await a('POST', '/experiments', { title: 'Pilot study', template: 'quick-poll' })).json() as any;
    await a('POST', `/experiments/${id}/submit`); await b('POST', `/experiments/${id}/approve`);
    expect((await a('POST', `/experiments/${id}/launch`, { mode: 'soft' })).status).toBe(200);
    expect(((await (await ctx.call('GET', '/v1/experiments')).json()) as any).items).toHaveLength(0);       // a pilot is not listed
    const slug = 'pilot-study';
    let n = 0; const h = () => ({ 'x-forwarded-for': `10.8.0.${++n}` });
    const vote = async (v: string) => { const hh = h(); const st = await (await ctx.call('POST', `/v1/experiments/${slug}/start`, {}, hh)).json() as any; return ctx.call('POST', `/v1/experiments/${slug}/responses`, { token: st.token, answers: { vote: v } }, hh); };
    expect((await vote('no')).status).toBe(201);
    expect((await ctx.pg.query<any>('SELECT pilot, protocol_version FROM experiment_responses')).rows[0]).toEqual({ pilot: true, protocol_version: 1 });

    // Amend during the pilot: question ids must stay; the reason is public.
    const e = await (await a('GET', `/experiments/${id}`)).json() as any;
    const d2 = JSON.parse(JSON.stringify(e.design)); d2.questions[0].prompt = 'Should AI be allowed to screen job applications before any person sees them?';
    expect((await a('POST', `/experiments/${id}/amend`, { reason: 'short', changes: { design: d2 } })).status).toBe(400);
    const bad = JSON.parse(JSON.stringify(e.design)); bad.questions[0].id = 'renamed';
    expect((await a('POST', `/experiments/${id}/amend`, { reason: 'Renaming a question during fieldwork', changes: { design: bad } })).status).toBe(409);
    const am = await (await a('POST', `/experiments/${id}/amend`, { reason: 'Clearer wording after pilot feedback', changes: { design: d2 } })).json() as any;
    expect(am).toEqual({ ok: true, version: 2, changed: ['design'] });
    expect(((await (await a('GET', `/experiments/${id}`)).json()) as any).fingerprintOk).toBe(true);

    // Full launch by the person who amended: refused (four-eyes). Then by the other analyst, with all channels.
    expect((await a('POST', `/experiments/${id}/go-full`, { announce: { email: true, banner: true, news: true } })).status).toBe(403);
    expect((await b('POST', `/experiments/${id}/go-full`, { announce: { email: true, banner: true, news: true }, pilot: 'keep' })).status).toBe(200);
    expect(((await (await ctx.call('GET', '/v1/experiments')).json()) as any).items.map((x: any) => x.slug)).toEqual([slug]);
    const ann = await (await ctx.call('GET', '/v1/experiments/announcements')).json() as any;
    expect(ann.items[0]).toEqual(expect.objectContaining({ slug, banner: true, news: true }));
    const proto = await (await ctx.call('GET', `/v1/experiments/${slug}/protocol`)).json() as any;
    expect(proto.amendments).toEqual([expect.objectContaining({ version: 2, reason: 'Clearer wording after pilot feedback', changed: ['design'] })]);

    // Invitations: one per confirmed subscriber who wants them, never twice.
    await ctx.db.query(`UPDATE subscriptions SET study_invites = false WHERE email = 's2@x.org'`);
    const { runJob } = await import('../src/worker.js');
    const deps = { db: ctx.db, cfg: ctx.cfg, ai: null, mail: async (m: any) => { ctx.sent.push(m); } };
    await runJob(deps as never, 'invite'); await runJob(deps as never, 'invite');
    const invites = ctx.sent.filter((m: any) => m.subject?.startsWith('Take part'));
    expect(invites.map((m: any) => m.to)).toEqual(['s1@x.org']);
    expect(invites[0]!.text).toContain(`/experiments/?s=${slug}&src=email`);
    expect(invites[0]!.text).toContain('scope=studies');
    expect(((await (await a('GET', `/experiments/${id}`)).json()) as any).invitation).toEqual(expect.objectContaining({ status: 'sent', recipients: 1 }));

    // After the full launch, answers count as real data and carry protocol version 2; results leave the pilot out.
    expect((await vote('yes')).status).toBe(201);
    expect((await vote('yes')).status).toBe(201);
    const r = await (await a('GET', `/experiments/${id}/results`)).json() as any;
    expect(r.total).toBe(2);
    expect(r.pilot).toEqual({ included: false, count: 1 });
    expect(r.findings[0].text).toMatch(/most common answer: “Yes” \(100%\)/);
    expect((await (await a('GET', `/experiments/${id}/results?pilot=1`)).json() as any).total).toBe(3);
    const draft = await (await a('POST', `/experiments/${id}/draft-summary`)).json() as any;
    expect(draft.source).toBe('rules');
    expect(draft.summary).toMatch(/Respondents chose to take part/);

    // Opting out of study invitations keeps the newsletter subscription.
    const { unsubscribeToken } = await import('../src/routes/subscriptions.js');
    const { hmac } = await import('../src/crypto.js');
    const tok = unsubscribeToken(ctx.cfg.hashSecret, 's1@x.org');
    await ctx.db.query(`UPDATE subscriptions SET unsub_token_hash = $1 WHERE email = 's1@x.org'`, [hmac(ctx.cfg.hashSecret, `token|${tok}`)]);
    expect((await ctx.call('POST', '/v1/subscriptions/study-invites', { token: tok })).status).toBe(200);
    expect((await ctx.pg.query<any>(`SELECT status, study_invites FROM subscriptions WHERE email = 's1@x.org'`)).rows[0]).toEqual({ status: 'confirmed', study_invites: false });
  });
});
