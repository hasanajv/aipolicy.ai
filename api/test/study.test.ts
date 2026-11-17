// The Module 2 conjoint study (api/data/studies/module-2-conjoint.json): the file itself, importing it, its
// randomisation, logic, refusals, exports, AMCE estimation, the plan/upcoming announcement and the launch checklist.
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { hashSecret } from '../src/crypto.js';
import { designSchema, generate, attributeOrder, checkAnswers, present, type Design, type Question } from '../src/experiments/design.js';
import { studyFileSchema, importStudy } from '../src/experiments/study-file.js';
import { STUDY } from '../src/experiments/studies/module-2-conjoint.js';
import { TEMPLATES } from '../src/experiments/templates.js';
import { amce, analyse, type ChoiceObs } from '../src/experiments/stats.js';
import { funnelScreens } from '../src/experiments/funnel.js';

const FILE = path.resolve(import.meta.dirname, '../data/studies/module-2-conjoint.json');
const SOURCE = fs.readFileSync(path.resolve(import.meta.dirname, '../data/studies/module-2-conjoint.source.txt'), 'utf8');
const json = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const design = designSchema.parse(json.design) as Design;
const choiceQ = design.questions.find((q) => q.id === 'choice') as Question;

type Ctx = Awaited<ReturnType<typeof setup>>;
const W = { 'x-admin-request': '1' };
async function person(ctx: Ctx, email: string, role = 'analyst') {
  await ctx.db.query('INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,$3,$4,false)', [email, email.split('@')[0], role, await hashSecret('correct horse battery')]);
  const res = await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...W }, body: JSON.stringify({ email, password: 'correct horse battery' }) });
  const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0]!;
  return (method: string, path: string, body?: unknown) => ctx.app.request('/admin/api' + path, { method, headers: { 'content-type': 'application/json', cookie, ...W }, body: body === undefined ? undefined : JSON.stringify(body) });
}
const j = async (r: Response | Promise<Response>) => (await r).json() as Promise<any>;

/** The imported study, with the pre-registration completed, approved by a second person and the owner's checklist ticked. */
async function prepared(env: Record<string, string> = {}) {
  const ctx = await setup({ TRUST_PROXY: '1', ...env });
  const a = await person(ctx, 'ana@x.org'), b = await person(ctx, 'ben@x.org');
  const imp = await importStudy(ctx.db, FILE, { by: 'ana' });
  const id = imp.id, slug = imp.slug;
  expect((await a('PUT', `/experiments/${id}`, { hypotheses: 'Test hypothesis: tools with mandatory human review are chosen more often.' })).status).toBe(200);
  expect((await a('POST', `/experiments/${id}/submit`)).status).toBe(200);
  expect((await b('POST', `/experiments/${id}/approve`)).status).toBe(200);
  const tick = async () => { for (const it of json.launch_checklist) expect((await a('POST', `/experiments/${id}/checklist`, { id: it.id, done: true })).status).toBe(200); };
  let n = 0;
  const client = () => ({ 'x-forwarded-for': `10.9.${Math.floor(n / 250)}.${(n++ % 250) + 1}` });
  const start = async (src?: string) => { const h = client(); const res = await ctx.call('POST', `/v1/experiments/${slug}/start`, src ? { source: src } : {}, h); return { h, res, s: res.status === 200 ? await res.clone().json() as any : null }; };
  const submit = (h: Record<string, string>, token: string, answers: unknown, meta: Record<string, unknown> = { durationSec: 520 }) => ctx.call('POST', `/v1/experiments/${slug}/responses`, { token, answers, meta }, h);
  return { ctx, a, b, id, slug, start, submit, tick };
}
/** A complete, valid answer set. `pick` chooses A or B for each task from what is shown. */
const answers = (over: Record<string, unknown> = {}, pick: (i: number) => 'a' | 'b' = (i) => (i % 2 ? 'a' : 'b')) => ({
  age: '30_39', gender: 'female', country: 'ch', sector: 'public', duties: 'yes', experience: 'y6_10', choice: [0, 1, 2, 3, 4, 5].map(pick), choice__ms: [4100, 3900, 5200, 2800, 3100, 2500],
  a_follow: 'balance', a_account: 'shared', a_blackbox: 4, b_weight: { language: 2, contribution: 4, residency: 3, integration: 1 }, b_scarcity: 'rarely', c_coping: ['rules', 'signoff'], c_shadow: 3, d_comfort: 5, d_harm: 'unsure', ...over });

describe('Module 2 study file', () => {
  it('is valid in the Lab’s design model and matches the bundled template', () => {
    const parsed = studyFileSchema.safeParse(json);
    expect(parsed.success ? [] : parsed.error.issues).toEqual([]);
    expect(STUDY).toEqual(json);                                   // src/experiments/studies/*.ts is generated from the JSON
    const t = TEMPLATES.find((x) => x.key === 'module-2-conjoint')!;
    expect(t.fields.design).toEqual(json.design);
    expect(json.slug).toBe('ai-tools-welfare-offices');
    expect(json.duration_text).toBe('8 to 10 minutes');
    expect(json.hypotheses).toBe('');                              // not in the source document: the project team writes them
  });

  it('reproduces the source document word for word and keeps its structure', () => {
    const inDoc = (s: string) => expect(SOURCE.includes(s), `not in the document: ${s}`).toBe(true);
    for (const para of String(json.consent_text).split('\n').filter(Boolean)) inDoc(para);
    for (const para of String(json.thanks_text).split('\n').filter(Boolean)) inDoc(para);
    inDoc(`[  ] ${design.settings.consent!.agreeLabel}`); inDoc(`[  ] ${design.settings.consent!.declineLabel}`);
    inDoc(json.scientific_title);
    for (const q of design.questions) {
      inDoc(q.prompt); if (q.help) inDoc(q.help);
      for (const o of [...(q.options ?? []), ...(q.statements ?? [])]) inDoc(o.label);
      for (const at of q.attributes ?? []) { inDoc(at.label); for (const l of at.levels) inDoc(l.label); }
      if (q.scale) { inDoc(`${q.scale.min} (${q.scale.minLabel})`.replace('1 (No importance)', '1 = No importance')); inDoc(q.type === 'matrix' ? `${q.scale.max} = ${q.scale.maxLabel}` : `${q.scale.max} (${q.scale.maxLabel})`); }
    }
    const ids = design.questions.map((q) => q.id);
    expect(ids).toEqual(['age', 'gender', 'country', 'sector', 'duties', 'experience', 'scenario', 'choice', 'a_follow', 'a_account', 'a_blackbox', 'b_weight', 'b_scarcity', 'c_coping', 'c_shadow', 'd_comfort', 'd_harm']);
    const n = (id: string) => design.questions.find((q) => q.id === id)!;
    expect(ids.slice(0, 6).map((i) => n(i).options!.length)).toEqual([5, 4, 5, 4, 3, 4]);                // six screening questions
    expect(n('duties').showIf).toEqual({ question: 'sector', codes: ['public', 'semi_public'] });
    expect(choiceQ.attributes!.map((a) => a.levels.length)).toEqual([2, 2, 2, 2, 2]);                     // 5 attributes × 2 levels
    expect(choiceQ.tasks).toBe(6);
    expect(choiceQ.profileLabels).toEqual({ a: 'Tool A', b: 'Tool B' });
    expect(['a_blackbox', 'c_shadow', 'd_comfort'].map((i) => [n(i).scale!.min, n(i).scale!.max])).toEqual([[1, 7], [1, 7], [1, 7]]);
    expect([n('b_weight').scale!.min, n('b_weight').scale!.max, n('b_weight').statements!.length]).toEqual([1, 5, 4]);
    expect(n('c_coping').type).toBe('multi');
    expect(n('b_scarcity').options!.at(-1)!.label).toBe('Prefer not to answer');
    // Presentation never uses a look that changes a scale: no faces or stars anywhere, and nothing is shuffled.
    expect(design.questions.some((q) => q.style || q.randomize)).toBe(false);
    // No screen-out: every sector continues to the choice tasks.
    expect(design.questions.filter((q) => q.showIf).map((q) => q.id)).toEqual(['duties']);
    expect(funnelScreens(design).filter((s) => s.screen.startsWith('choice#'))).toHaveLength(6);
  });

  it('imports as a draft, is idempotent and never launches or overwrites', async () => {
    const ctx = await setup();
    const first = await importStudy(ctx.db, FILE, { by: 'Owner' });
    expect(first.status).toBe('created');
    const row = async () => (await ctx.db.query<any>('SELECT status, phase, protocol_version, launched_at, title, prereg_hash, launch_checklist FROM experiments WHERE slug = $1', [json.slug])).rows[0];
    expect(await row()).toMatchObject({ status: 'draft', phase: null, protocol_version: 1, launched_at: null, prereg_hash: null });
    expect((await row()).launch_checklist.every((i: any) => i.done === false)).toBe(true);
    await ctx.db.query(`UPDATE experiments SET title = 'Edited by the owner' WHERE slug = $1`, [json.slug]);
    const second = await importStudy(ctx.db, FILE, { by: 'Owner' });
    expect(second).toMatchObject({ status: 'exists', studyStatus: 'draft', title: 'Edited by the owner' });
    expect((await ctx.db.query<any>('SELECT count(*)::int AS n FROM experiments')).rows[0].n).toBe(1);
    expect((await row()).title).toBe('Edited by the owner');
    await expect(importStudy(ctx.db, { ...json, design: { ...json.design, questions: [{ id: 'x', type: 'single', prompt: 'No options' }] } }, { by: 'Owner' })).rejects.toThrow(/not valid/);
    // Nothing public: not listed, cannot be started, no protocol page.
    const pub = await j(ctx.call('GET', '/v1/experiments'));
    expect(pub).toMatchObject({ items: [], upcoming: [], paused: [] });
    expect((await ctx.call('POST', `/v1/experiments/${json.slug}/start`, {})).status).toBe(404);
    expect((await ctx.call('GET', `/v1/experiments/${json.slug}/protocol`)).status).toBe(404);
  });

  it('can also be created from the admin’s templates', async () => {
    const ctx = await setup();
    const a = await person(ctx, 'ana@x.org');
    const { id } = await j(a('POST', '/experiments', { title: 'AI tools in welfare offices', template: 'module-2-conjoint' }));
    const e = await j(a('GET', `/experiments/${id}`));
    expect(e).toMatchObject({ status: 'draft', scientific_title: json.scientific_title, eligibility: json.eligibility, duration_text: '8 to 10 minutes', missing: ['Hypotheses'] });
    expect(e.launch_checklist).toHaveLength(json.launch_checklist.length);
    expect(e.design.questions).toHaveLength(17);
  });
});

describe('Module 2 conjoint: randomisation', () => {
  it('draws every level about half the time, independently, and never shows two identical tools', () => {
    const N = 3000, count: Record<string, number> = {}, joint: Record<string, number> = {};
    let profiles = 0;
    for (let i = 0; i < N; i++) {
      const tasks = generate(choiceQ, `seed-${i}`) as { a: Record<string, string>; b: Record<string, string> }[];
      expect(tasks).toHaveLength(6);
      for (const t of tasks) {
        expect(JSON.stringify(t.a)).not.toBe(JSON.stringify(t.b));        // the engine's documented rule: an identical pair is redrawn
        for (const p of [t.a, t.b]) { profiles++; for (const [k, v] of Object.entries(p)) count[`${k}=${v}`] = (count[`${k}=${v}`] ?? 0) + 1; joint[`${p.transparency}|${p.review}`] = (joint[`${p.transparency}|${p.review}`] ?? 0) + 1; }
      }
    }
    expect(profiles).toBe(N * 12);
    for (const at of choiceQ.attributes!) for (const l of at.levels) expect(count[`${at.code}=${l.code}`]! / profiles).toBeGreaterThan(0.485), expect(count[`${at.code}=${l.code}`]! / profiles).toBeLessThan(0.515);
    for (const v of Object.values(joint)) expect(v / profiles).toBeGreaterThan(0.235), expect(v / profiles).toBeLessThan(0.265);   // two attributes: each combination ≈ 25%
  });

  it('draws the attribute order once per respondent, keeps it in all six tasks and records it', () => {
    const first: Record<string, number> = {}, orders = new Set<string>();
    for (let i = 0; i < 2000; i++) {
      const seed = `resp-${i}`, order = attributeOrder(choiceQ, seed);
      expect(order.slice().sort()).toEqual(['accuracy', 'efficiency', 'fairness', 'review', 'transparency']);
      expect(attributeOrder(choiceQ, seed)).toEqual(order);              // reproducible from the seed
      first[order[0]!] = (first[order[0]!] ?? 0) + 1; orders.add(order.join());
      if (i < 200) {
        const shown = present(choiceQ, seed, (x) => x) as any;
        const labels = order.map((c) => choiceQ.attributes!.find((a) => a.code === c)!.label);
        for (const t of shown.tasks) { expect(t.a.map((x: any) => x.attribute)).toEqual(labels); expect(t.b.map((x: any) => x.attribute)).toEqual(labels); }
        const checked = checkAnswers(design, 'a', answers(), seed) as any;
        expect(checked.ok).toBe(true);
        for (const t of checked.answers.choice) expect(t.order).toEqual(order);
        // What is stored is exactly what was drawn for that seed.
        expect(checked.answers.choice.map((t: any) => ({ a: t.a, b: t.b }))).toEqual(generate(choiceQ, seed));
      }
    }
    expect(orders.size).toBeGreaterThan(100);                              // of 120 possible orders
    for (const c of Object.values(first)) expect(c / 2000).toBeGreaterThan(0.16), expect(c / 2000).toBeLessThan(0.24);   // each attribute first ≈ 20%
  });

  it('stores both tools, the choice and the time for every task; flags the same side six times', () => {
    const ok = checkAnswers(design, 'a', answers(), 's1') as any;
    expect(ok.flags).toEqual([]);
    expect(ok.answers.choice).toHaveLength(6);
    expect(Object.keys(ok.answers.choice[0]).sort()).toEqual(['a', 'b', 'choice', 'ms', 'order']);
    expect(Object.keys(ok.answers.choice[0].a).sort()).toEqual(['accuracy', 'efficiency', 'fairness', 'review', 'transparency']);
    expect(ok.answers.choice[2]).toMatchObject({ choice: 'b', ms: 5200 });
    expect((checkAnswers(design, 'a', answers({}, () => 'a'), 's1') as any).flags.sort()).toEqual(['same_choice', 'straightline']);
    expect((checkAnswers(design, 'a', answers({ b_weight: { language: 3, contribution: 3, residency: 3, integration: 3 } }), 's1') as any).flags).toEqual(['straightline']);
    expect(checkAnswers(design, 'a', answers({ choice: ['a', 'b', 'a', 'b', 'a'] }), 's1')).toMatchObject({ ok: false });       // forced choice: all six
    expect(checkAnswers(design, 'a', answers({ choice: ['a', 'b', 'a', 'b', 'a', 'neither'] }), 's1')).toMatchObject({ ok: false });
  });
});

describe('Module 2: questions and logic', () => {
  it('shows question 5 only to the public and semi-public sector', () => {
    const run = (over: Record<string, unknown>) => checkAnswers(design, 'a', answers(over), 's') as any;
    expect(run({ sector: 'public', duties: undefined })).toMatchObject({ ok: false, error: 'required:duties' });
    expect(run({ sector: 'semi_public', duties: 'partly' }).answers.duties).toBe('partly');
    for (const sector of ['nonprofit', 'private']) {
      const r = run({ sector, duties: undefined });
      expect(r.ok).toBe(true);                                          // nobody is screened out
      expect('duties' in r.answers).toBe(false);
      expect('duties' in run({ sector, duties: 'yes' }).answers).toBe(false);   // an answer to a hidden question is not stored
      expect(r.answers.choice).toHaveLength(6);
    }
  });

  it('keeps the scales and options exactly: 1–7, 1–5 grid, select-all, prefer not to answer', () => {
    const bad = (over: Record<string, unknown>) => expect((checkAnswers(design, 'a', answers(over), 's') as any).ok).toBe(false);
    for (const id of ['a_blackbox', 'c_shadow', 'd_comfort']) { bad({ [id]: 0 }); bad({ [id]: 8 }); bad({ [id]: 3.5 }); bad({ [id]: undefined }); }
    bad({ b_weight: { language: 6, contribution: 4, residency: 3, integration: 1 } });
    bad({ b_weight: { language: 2, contribution: 4, residency: 3 } });                 // all four rows are needed
    bad({ c_coping: ['rules', 'other'] });
    const all = checkAnswers(design, 'a', answers({ c_coping: ['rules', 'cream', 'less_time', 'signoff'], b_scarcity: 'pnta', gender: 'pnts', d_harm: 'multiple' }), 's') as any;
    expect(all.ok).toBe(true);
    expect(all.answers.c_coping).toHaveLength(4);
    expect((checkAnswers(design, 'a', answers({ c_coping: [] }), 's') as any).ok).toBe(true);   // "select all that apply": none is possible
    bad({ age: '17' }); bad({ country: 'de' });
  });
});

describe('Module 2: from draft to fieldwork', () => {
  it('never returns the questions of a study that is not open, and announces it as upcoming only when ticked', async () => {
    const P = await prepared();
    const pub = async () => j(P.ctx.call('GET', '/v1/experiments'));
    expect(await pub()).toMatchObject({ items: [], upcoming: [] });                   // approved, not announced
    expect((await P.a('PUT', `/experiments/${P.id}/plan`, { planned_soft_on: '2027-01-11', planned_full_on: '2027-01-25', planned_close_on: '2027-03-31' })).status).toBe(200);
    expect((await pub()).upcoming).toEqual([]);                                       // dates alone are not public
    expect((await P.a('PUT', `/experiments/${P.id}/plan`, { planned_full_on: '2027-01-01' })).status).toBe(400);   // must stay in order
    expect((await P.a('PUT', `/experiments/${P.id}/plan`, { announce_upcoming: true })).status).toBe(200);
    const up = (await pub()).upcoming;
    expect(up).toHaveLength(1);
    expect(up[0]).toEqual({ slug: json.slug, title: json.title, summary: json.summary, minutes: 8, duration_text: '8 to 10 minutes', eligibility: json.eligibility, jurisdictions: ['CH', 'AT', 'SE', 'EE'], format: 'mixed', closes_on: '2027-03-31', opens_on: '2027-01-25' });
    const text = JSON.stringify(await pub());
    for (const q of design.questions) expect(text.includes(q.prompt)).toBe(false);
    expect(text).not.toContain('Tool A'); expect(text).not.toContain('planned_soft');
    const res = await P.ctx.call('POST', `/v1/experiments/${json.slug}/start`, {});
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'not_open_yet', title: json.title, opens_on: '2027-01-25' });
    expect((await P.ctx.call('GET', `/v1/experiments/${json.slug}/protocol`)).status).toBe(404);
    expect((await P.ctx.call('GET', `/v1/experiments/${json.slug}/results`)).status).toBe(404);
    expect((await P.ctx.call('POST', `/v1/experiments/${json.slug}/responses`, { token: 'x', answers: {} })).status).toBe(410);
    expect((await P.a('PUT', `/experiments/${P.id}/plan`, { announce_upcoming: false })).status).toBe(200);
    expect((await pub()).upcoming).toEqual([]);
    const e = await j(P.a('GET', `/experiments/${P.id}`));
    expect(e).toMatchObject({ planned_soft_on: '2027-01-11', planned_full_on: '2027-01-25', planned_close_on: '2027-03-31', announce_upcoming: false, status: 'approved' });
    expect(e.events.filter((x: any) => x.action === 'plan').length).toBe(3);
  });

  it('cannot be launched until the owner has confirmed every checklist item; planned dates launch nothing', async () => {
    const P = await prepared();
    await P.a('PUT', `/experiments/${P.id}/plan`, { planned_soft_on: '2020-01-01', planned_full_on: '2020-01-02' });   // dates in the past
    expect((await j(P.a('GET', `/experiments/${P.id}`))).status).toBe('approved');                                     // still not launched
    const checks = await j(P.a('GET', `/experiments/${P.id}/checks`));
    expect(checks).toMatchObject({ readyToLaunch: false, ownerOpen: 5 });
    expect(checks.items.find((i: any) => i.id === 'approval').level).toBe('ok');
    expect(checks.items.find((i: any) => i.id === 'owner:data_protection').text).toMatch(/University of Neuchâtel/);
    for (const mode of ['soft', 'full']) {
      const r = await P.a('POST', `/experiments/${P.id}/launch`, { mode });
      expect(r.status).toBe(409); expect((await r.json() as any).error).toBe('checklist_open');
    }
    await P.tick();
    expect(await j(P.a('GET', `/experiments/${P.id}/checks`))).toMatchObject({ readyToLaunch: true, ownerOpen: 0 });
    expect((await P.a('POST', `/experiments/${P.id}/launch`, { mode: 'soft' })).status).toBe(200);
    const e = await j(P.a('GET', `/experiments/${P.id}`));
    expect(e).toMatchObject({ status: 'live', phase: 'soft' });
    expect(e.launch_checklist[0]).toMatchObject({ done: true, by: 'ana' });
  });

  it('refusing consent stores nothing but a count; the token cannot be used afterwards', async () => {
    const P = await prepared(); await P.tick();
    await P.a('POST', `/experiments/${P.id}/launch`, { mode: 'full' });
    const { h, s } = await P.start('partner');
    expect(s.consentChoice).toMatchObject({ agreeLabel: 'I agree to participate (Proceed to Survey)', declineLabel: 'I do not agree (Exit Survey)' });
    expect(s.consent).toBe(json.consent_text); expect(s.thanks).toBe(json.thanks_text);
    expect(s.questions.find((q: any) => q.id === 'choice').label).toBeUndefined();   // internal item names are never sent to respondents
    expect(JSON.stringify(s)).not.toContain('Deservingness');
    expect((await P.ctx.call('POST', `/v1/experiments/${P.slug}/decline`, { token: s.token }, h)).status).toBe(200);
    expect((await P.ctx.call('POST', `/v1/experiments/${P.slug}/decline`, { token: s.token }, h)).status).toBe(200);   // twice: counted once
    expect((await P.ctx.db.query<any>('SELECT count(*)::int AS n FROM experiment_responses')).rows[0].n).toBe(0);
    expect((await P.ctx.db.query<any>('SELECT sum(n)::int AS started, sum(declined)::int AS declined FROM experiment_starts')).rows[0]).toEqual({ started: 1, declined: 1 });
    expect((await P.submit(h, s.token, answers())).status).toBe(409);                 // a refused token cannot submit
    expect((await P.ctx.db.query<any>('SELECT count(*)::int AS n FROM experiment_responses')).rows[0].n).toBe(0);
    const f = await j(P.a('GET', `/experiments/${P.id}/fieldwork`));
    expect(f).toMatchObject({ started: 1, completed: 0, declined: 1 });
  });

  it('soft launch → pilot answers → full launch → pause/resume; progress, breakdowns, flags and exports add up', async () => {
    const P = await prepared(); await P.tick();
    await P.a('PUT', `/experiments/${P.id}/plan`, { announce_upcoming: true, planned_full_on: '2027-02-01' });
    expect((await P.a('POST', `/experiments/${P.id}/launch`, { mode: 'soft' })).status).toBe(200);
    let pub = await j(P.ctx.call('GET', '/v1/experiments'));
    expect(pub.items).toEqual([]); expect(pub.upcoming).toHaveLength(1);              // a pilot stays link-only, still "upcoming"
    const pilot = await P.start();
    expect(pilot.s.questions.map((q: any) => q.id)).toHaveLength(17);
    expect((await P.submit(pilot.h, pilot.s.token, answers())).status).toBe(201);
    expect((await P.b('POST', `/experiments/${P.id}/go-full`, { pilot: 'keep' })).status).toBe(200);
    pub = await j(P.ctx.call('GET', '/v1/experiments'));
    expect(pub.upcoming).toEqual([]);
    expect(pub.items[0]).toMatchObject({ slug: P.slug, title: json.title, eligibility: json.eligibility, duration_text: '8 to 10 minutes', responses: 0 });

    const sectors = ['public', 'semi_public', 'nonprofit', 'private'], countries = ['ch', 'at', 'se', 'ee'];
    for (let i = 0; i < 4; i++) {
      const { h, s } = await P.start(i ? 'research' : 'newsletter');
      for (const screen of ['agreed', 'age', 'choice#1', 'choice#6', 'd_harm']) await P.ctx.call('POST', `/v1/experiments/${P.slug}/progress`, { token: s.token, screen }, h);
      await P.ctx.call('POST', `/v1/experiments/${P.slug}/progress`, { token: s.token, screen: 'age' }, h);              // again: not counted twice
      await P.ctx.call('POST', `/v1/experiments/${P.slug}/progress`, { token: s.token, screen: 'nonsense' }, h);         // not a screen of this study
      const over = { sector: sectors[i], country: countries[i], ...(i >= 2 ? { duties: undefined } : {}) };
      const res = await P.submit(h, s.token, i === 3 ? answers(over, () => 'b') : answers(over), { durationSec: i === 2 ? 60 : 540 });
      expect(res.status).toBe(201);
      expect((await res.json() as any).others).toBeNull();                              // "how others answered" is off for this study
    }
    const abandoned = await P.start('research');
    await P.ctx.call('POST', `/v1/experiments/${P.slug}/progress`, { token: abandoned.s.token, screen: 'agreed' }, abandoned.h);

    const f = await j(P.a('GET', `/experiments/${P.id}/fieldwork`));
    expect(f).toMatchObject({ completed: 4, pilot: 1, started: 6, declined: 0, scope: 'main', planned: { full: '2027-02-01' } });
    expect(f.quality).toMatchObject({ flagged: 2, speeder: 1, same_choice: 1, straightline: 1 });
    expect(f.breakdowns.find((b: any) => b.id === 'country').options.map((o: any) => o.n)).toEqual([1, 1, 1, 1, 0]);
    expect(f.breakdowns.find((b: any) => b.id === 'sector').options.map((o: any) => o.n)).toEqual([1, 1, 1, 1]);
    const reached = Object.fromEntries(f.funnel.map((x: any) => [x.screen, x.reached]));
    expect(reached).toMatchObject({ consent: 5, agreed: 5, age: 4, 'choice#1': 4, 'choice#6': 4, d_harm: 4, completed: 4 });
    expect(f.funnel.find((x: any) => x.screen === 'duties').conditional).toBe(true);
    expect(f.duration).toMatchObject({ n: 4, fromSec: 300, toSec: 600 });

    // Paused: listed as paused, nobody can start or submit; resumed: open again.
    const open = await P.start();
    expect((await P.a('POST', `/experiments/${P.id}/pause`)).status).toBe(200);
    pub = await j(P.ctx.call('GET', '/v1/experiments'));
    expect(pub.items).toEqual([]); expect(pub.paused.map((x: any) => x.slug)).toEqual([P.slug]);
    const blocked = await P.start();
    expect(blocked.res.status).toBe(409); expect(await blocked.res.json()).toMatchObject({ error: 'paused' });
    const late = await P.submit(open.h, open.s.token, answers());
    expect(late.status).toBe(410); expect(await late.json()).toEqual({ error: 'paused' });
    expect((await P.a('POST', `/experiments/${P.id}/launch`)).status).toBe(200);
    expect((await P.submit(open.h, open.s.token, answers())).status).toBe(201);        // the same person can finish after the pause

    // Exports: respondent-level CSV, task-level CSV (12 rows per respondent), codebook.
    const csv = (await (await P.a('GET', `/experiments/${P.id}/responses.csv`)).text()).trim().split('\r\n');
    expect(csv).toHaveLength(1 + 6);
    const head = csv[0]!.split(',');
    for (const c of ['respondent', 'pilot', 'protocol_version', 'flag_same_choice', 'age', 'country', 'sector', 'duties', 'a_follow', 'a_blackbox', 'b_weight__language', 'b_weight__integration', 'c_coping__rules', 'c_coping__signoff', 'd_harm']) expect(head).toContain(c);
    expect(csv.slice(1).filter((l) => l.split(',')[head.indexOf('pilot')] === '1')).toHaveLength(1);
    const tasks = (await (await P.a('GET', `/experiments/${P.id}/tasks.csv`)).text()).trim().split('\r\n');
    const th = tasks[0]!.split(','), rows = tasks.slice(1).map((l) => l.split(','));
    expect(rows).toHaveLength(6 * 12);                                                 // 6 respondents × 6 tasks × 2 tools
    const per: Record<string, string[][]> = {};
    for (const r of rows) (per[r[th.indexOf('respondent')]!] ??= []).push(r);
    for (const rs of Object.values(per)) {
      expect(rs).toHaveLength(12);
      expect(rs.filter((r) => r[th.indexOf('chosen')] === '1')).toHaveLength(6);       // exactly one tool chosen per task
      expect(new Set(rs.map((r) => r[th.indexOf('attribute_order')])).size).toBe(1);   // the same order in all six tasks
      expect(rs.every((r) => /^\d+$/.test(r[th.indexOf('task_ms')]!))).toBe(true);
      for (const a of ['transparency', 'review', 'efficiency', 'fairness', 'accuracy']) { expect(rs.every((r) => r[th.indexOf(a)] !== '')).toBe(true); expect(rs.every((r) => /^[1-5]$/.test(r[th.indexOf(`${a}__position`)]!))).toBe(true); }
    }
    const book = await (await P.a('GET', `/experiments/${P.id}/codebook.csv`)).text();
    expect(book).toContain('Mandatory human review required for all administrative cases.');
    expect(book).toContain('B1 Deservingness Criteria Ranking');
    expect(book).toContain('1 = Strongly Disagree … 7 = Strongly Agree');
    const xl = await P.a('GET', `/experiments/${P.id}/responses.xlsx`);
    expect(xl.status).toBe(200); expect((await xl.arrayBuffer()).byteLength).toBeGreaterThan(5000);

    // Results: main data only by default; effects need the minimum number of respondents.
    const r = await j(P.a('GET', `/experiments/${P.id}/results`));
    expect(r.total).toBe(5);
    const cq = r.questions.find((x: any) => x.id === 'choice').perVersion[0];
    expect(cq).toMatchObject({ answered: 5, choices: 30, amce: null, amceMin: 10 });
    expect(r.questions.find((x: any) => x.id === 'b_weight').perVersion[0].statements).toHaveLength(4);
    expect(r.questions.find((x: any) => x.id === 'a_blackbox').perVersion[0].histogram).toMatchObject({ 4: 5 });
  });
});

describe('AMCE estimation', () => {
  // Deterministic generator so the test does not flicker.
  const rnd = (() => { let h = 20261117; return () => { h |= 0; h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
  const attrs = choiceQ.attributes!;
  const util = (p: Record<string, string>) => (p.review === 'mandatory' ? 1.2 : 0) + (p.fairness === 'safeguards' ? 0.6 : 0) + (p.efficiency === 'faster' ? -0.3 : 0);   // transparency and accuracy: no effect
  const simulate = (n: number) => {
    const rows = [];
    for (let i = 0; i < n; i++) {
      const tasks = generate(choiceQ, `sim-${i}`) as { a: Record<string, string>; b: Record<string, string> }[];
      rows.push({ condition: 'a', answers: { choice: tasks.map((t) => ({ ...t, choice: rnd() < 1 / (1 + Math.exp(-(util(t.a) - util(t.b)))) ? 'a' : 'b' })) } });
    }
    return rows;
  };

  it('recovers a known effect from simulated choices, with intervals that cover zero where there is none', () => {
    const rows = simulate(1500);
    const obs: ChoiceObs[] = rows.flatMap((r, g) => r.answers.choice.flatMap((t) => [{ respondent: g, chosen: t.choice === 'a', profile: t.a }, { respondent: g, chosen: t.choice === 'b', profile: t.b }]));
    // The truth, worked out from the choice model over every possible pair of different profiles.
    const all: Record<string, string>[] = [];
    for (let m = 0; m < 32; m++) all.push(Object.fromEntries(attrs.map((a, k) => [a.code, a.levels[(m >> k) & 1]!.code])));
    const truth = (code: string, level: string, base: string) => {
      const pr = (lv: string) => { let s = 0, c = 0; for (const p of all) if (p[code] === lv) for (const o of all) if (JSON.stringify(o) !== JSON.stringify(p)) { s += 1 / (1 + Math.exp(-(util(p) - util(o)))); c++; } return s / c; };
      return (pr(level) - pr(base)) * 100;
    };
    const est = amce(attrs, obs)!;
    expect(est).toMatchObject({ respondents: 1500, profiles: 18000 });
    for (const a of est.attributes) {
      const l = a.levels[0]!, t = truth(a.code, l.code, a.baseline.code);
      expect(Math.abs(l.amce - t), `${a.code}: estimate ${l.amce}, truth ${t.toFixed(1)}`).toBeLessThan(2.5);
      expect(l.lo).toBeLessThan(l.amce); expect(l.hi).toBeGreaterThan(l.amce);
      expect(l.se).toBeGreaterThan(0.3); expect(l.se).toBeLessThan(1.5);
    }
    const by = Object.fromEntries(est.attributes.map((a) => [a.code, a.levels[0]!]));
    expect(by.review!.amce).toBeGreaterThan(20); expect(by.review!.p).toBeLessThan(0.001);
    expect(by.fairness!.amce).toBeGreaterThan(8); expect(by.efficiency!.amce).toBeLessThan(-3);
    for (const none of ['transparency', 'accuracy']) { expect(by[none]!.lo).toBeLessThan(0); expect(by[none]!.hi).toBeGreaterThan(0); }
    expect(est.attributes.map((a) => a.baseline.code)).toEqual(['score_only', 'optional', 'standard', 'none', 'acc85']);   // Level 1 of the document is the baseline
  });

  it('is part of the results from the minimum number of respondents on, with marginal means alongside', () => {
    const rows = simulate(60);
    const q = (min: number) => (analyse(design, rows.slice(0, 30), { amceMin: min }).questions.find((x: any) => x.id === 'choice') as any).perVersion[0];
    expect(q(40).amce).toBeNull();
    const shown = q(10);
    expect(shown.amce.respondents).toBe(30);
    expect(shown.amce.attributes).toHaveLength(5);
    const mm = shown.attributes.find((a: any) => a.code === 'review').levels;
    expect(mm.map((l: any) => l.shown).reduce((x: number, y: number) => x + y, 0)).toBe(30 * 12);
    expect(mm[1].pct).toBeGreaterThan(mm[0].pct);
    // With two levels the AMCE equals the difference of the marginal means up to the other attributes' small imbalance.
    expect(Math.abs(shown.amce.attributes.find((a: any) => a.code === 'review').levels[0].amce - (mm[1].pct - mm[0].pct))).toBeLessThan(4);
    expect(amce(attrs, [])).toBeNull();
  });
});
