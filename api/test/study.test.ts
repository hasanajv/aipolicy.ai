// The Module 2 conjoint study (api/data/studies/module-2-conjoint.json): the file itself, importing it, its
// randomisation, logic, refusals, exports, AMCE estimation, the plan/upcoming announcement and the launch checklist.
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { setup as baseSetup, labGatesOff } from './helpers.js';
// These tests launch studies for other reasons; the ethics gate (on since migration 115, the owner signs) is tested in
// lab-gates.test.ts, so here the gates are as M7.1 left them.
const setup: typeof baseSetup = async (...a) => { const ctx = await baseSetup(...a); await labGatesOff(ctx.db); return ctx; };
import { hashSecret } from '../src/crypto.js';
import { designSchema, generate, attributeOrder, checkAnswers, present, type Design, type Question } from '../src/experiments/design.js';
import { studyFileSchema, importStudy } from '../src/experiments/study-file.js';
import { STUDY } from '../src/experiments/studies/module-2-conjoint.js';
import { TEMPLATES } from '../src/experiments/templates.js';
import { amce, analyse, type ChoiceObs } from '../src/experiments/stats.js';
import { funnelScreens } from '../src/experiments/funnel.js';
import { RUNNER_LANGS, UNREVIEWED, languageStatus, localise, textItems } from '../src/experiments/i18n.js';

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

  it('--update-draft replaces a draft with no responses, and refuses everything else', async () => {
    const ctx = await setup();
    const first = await importStudy(ctx.db, FILE, { by: 'Owner' });
    const row = async () => (await ctx.db.query<any>('SELECT status, title, translations FROM experiments WHERE id = $1', [first.id])).rows[0];
    // An outdated draft (as on the preview database: no translations yet).
    await ctx.db.query(`UPDATE experiments SET title = 'Outdated draft', translations = '{}'::jsonb WHERE id = $1`, [first.id]);
    const up = await importStudy(ctx.db, FILE, { by: 'Owner', updateDraft: true });
    expect(up).toMatchObject({ status: 'updated', id: first.id });
    expect((await row()).title).toBe(json.title);
    expect(Object.keys((await row()).translations).sort()).toEqual(Object.keys(json.translations ?? {}).sort());
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM experiment_events WHERE experiment_id = $1 AND note LIKE 'Draft replaced%'`, [first.id])).rows[0].n).toBe(1);
    // Not a draft any more: refused, unchanged.
    await ctx.db.query(`UPDATE experiments SET status = 'review', title = 'In review' WHERE id = $1`, [first.id]);
    expect(await importStudy(ctx.db, FILE, { by: 'Owner', updateDraft: true })).toMatchObject({ status: 'refused', studyStatus: 'review' });
    expect((await row()).title).toBe('In review');
    // A draft with a response (pilot answers kept from an earlier run): refused, unchanged.
    await ctx.db.query(`UPDATE experiments SET status = 'draft' WHERE id = $1`, [first.id]);
    await ctx.db.query(`INSERT INTO experiment_responses (experiment_id, condition, answers, meta, quality, source, code, pilot, protocol_version, language) VALUES ($1, 'x', '{}'::jsonb, '{}'::jsonb, '{}', 'direct', 'R-TEST', true, 1, 'en')`, [first.id]);
    expect(await importStudy(ctx.db, FILE, { by: 'Owner', updateDraft: true })).toMatchObject({ status: 'refused', responses: 1 });
    expect((await row()).title).toBe('In review');
    // Without the option nothing is ever replaced.
    expect((await importStudy(ctx.db, FILE, { by: 'Owner' })).status).toBe('exists');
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
    expect(up[0]).toEqual({ slug: json.slug, title: json.title, summary: json.summary, minutes: 8, duration_text: '8 to 10 minutes', eligibility: json.eligibility, jurisdictions: ['CH', 'AT', 'SE', 'EE'], format: 'mixed', closes_on: '2027-03-31', opens_on: '2027-01-25',
      target_at_least: true, languages: ['en', 'de', 'fr', 'it', 'sv', 'et'] });
    for (const t of Object.values(json.translations) as any[]) expect(JSON.stringify(await pub())).not.toContain(t.texts['q.a_follow.prompt']);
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

describe('Module 2: one questionnaire in six languages', () => {
  const langs = ['de', 'fr', 'it', 'sv', 'et'] as const;
  const items = textItems(json);

  it('has a complete translation for every text in German, French, Italian, Swedish and Estonian, marked as unreviewed machine translation', () => {
    expect(Object.keys(json.translations).sort()).toEqual([...langs].sort());
    const status = languageStatus(json);
    expect(status.map((l) => l.code)).toEqual(['en', ...langs]);
    for (const l of status) expect(l, l.code).toMatchObject({ complete: true, missing: [], total: items.length, offered: true });
    for (const lang of langs) {
      const t = json.translations[lang];
      expect(t.review).toBe(UNREVIEWED);
      expect(Object.keys(t.texts).sort()).toEqual(items.map((i) => i.key).sort());            // every ID, and nothing else
      for (const i of items) {
        const text: string = t.texts[i.key];
        expect(text.trim().length, `${lang} ${i.key}`).toBeGreaterThan(0);
        expect(text.split('\n').length, `${lang} ${i.key}: same paragraphs`).toBe(i.source.split('\n').length);
        if (i.key.includes('.prompt') && i.source.trim().endsWith('?')) expect(text.trim().endsWith('?'), `${lang} ${i.key}: still a question`).toBe(true);
        expect((text.match(/\d+/g) ?? []).join(','), `${lang} ${i.key}: same numbers`).toBe((i.source.match(/\d+/g) ?? []).join(','));
      }
      // Same structure in every language: the localised design has the same ids, option codes and scale points.
      const d = designSchema.parse(localise(json, lang).design);
      expect(d.questions.map((q) => [q.id, q.type, q.options?.map((o) => o.code), q.statements?.map((o) => o.code), q.scale && [q.scale.min, q.scale.max], q.attributes?.map((a) => [a.code, a.levels.map((x) => x.code)]), q.showIf]))
        .toEqual(design.questions.map((q) => [q.id, q.type, q.options?.map((o) => o.code), q.statements?.map((o) => o.code), q.scale && [q.scale.min, q.scale.max], q.attributes?.map((a) => [a.code, a.levels.map((x) => x.code)]), q.showIf]));
      // The scenario question must still split into "case" and "question" (the case card), and the named person stays as written.
      expect(/^([\s\S]*[.!])\s+([^.!?]+\?)\s*$/.test(t.texts['q.a_follow.prompt']), `${lang}: case card`).toBe(true);
      expect(t.texts.consent_text).toContain('Prof. Dr. Anita Manatschal'); expect(t.texts.thanks_text).toContain('Prof. Dr. Anita Manatschal');
      expect(t.texts.consent_text).toContain({ de: '„Ich stimme zu“', fr: '«\u00a0J’accepte\u00a0»', it: '«Accetto»', sv: '”Jag samtycker”', et: '„Nõustun“' }[lang]);                 // the quotation marks of each language
    }
  });

  it('leaves no English behind in the translations (heuristic; the exceptions are listed)', () => {
    // Identical to the English source only where the word is the same in that language, a number, or a proper name.
    const SAME: Record<string, string[]> = {
      de: ['q.choice.profile.a', 'q.choice.profile.b', 'q.choice.attr.transparency'].filter((k) => k !== 'q.choice.attr.transparency'),
      fr: ['section.Questions A', 'section.Questions B', 'section.Questions C', 'section.Questions D'],
      it: ['q.country.opt.at', 'q.country.opt.ee', 'q.duties.opt.no'],
      sv: [],
      et: ['q.country.opt.at'],
    };
    const NAMES = ['Swiss Forum for Migration and Population Studies', 'University of Neuchâtel', 'Prof. Dr. Anita Manatschal', 'cream-skimming', 'Cream-Skimming', 'GDPR', 'Data-Governance', 'Score', 'Tool', 'IT', 'NGO', 'Non-Profit', 'Non profit'];
    const english = /\b(the|and|you|your|with|that|this|which|are|of|for|will|not|have|from)\b/i;
    for (const lang of langs) {
      const t = json.translations[lang].texts as Record<string, string>;
      const same = items.filter((i) => t[i.key] === i.source && !/^[\d–+\s]+$/.test(i.source)).map((i) => i.key);
      expect(same.sort(), `${lang}: texts identical to English`).toEqual(SAME[lang]!.slice().sort());
      for (const i of items) {
        let text = t[i.key]!; for (const n of NAMES) text = text.split(n).join('');
        expect(english.test(text), `${lang} ${i.key}: looks English → ${text.match(english)?.[0]}`).toBe(false);
      }
    }
  });

  it('offers the chooser only for complete, switched-on languages; stores and exports the language; answers are identical in every language', async () => {
    const P = await prepared(); await P.tick();
    const owner = await person(P.ctx, 'owner@x.org', 'admin');
    await P.a('POST', `/experiments/${P.id}/launch`, { mode: 'full' });
    const first = await P.start();
    expect(first.s.language).toBe('en');
    expect(first.s.languages).toEqual(Object.entries(RUNNER_LANGS).map(([code, name]) => ({ code, name, dir: 'ltr' })));   // the six built-in languages; `dir` since the open-ended languages
    expect(Object.keys(first.s.i18n)).toEqual(['de', 'fr', 'it', 'sv', 'et']);
    const ids = (qs: any[]) => qs.map((q) => [q.id, q.type, q.options?.map((o: any) => o.code), q.statements?.map((o: any) => o.code), q.tasks?.length]);
    for (const l of langs) {
      const tr = first.s.i18n[l];
      expect(ids(tr.questions)).toEqual(ids(first.s.questions));                                   // one set of item IDs
      expect(tr.consent).toBe(json.translations[l].texts.consent_text);
      expect(tr.consentChoice.agreeLabel).toBe(json.translations[l].texts['consent.agreeLabel']);
      const cq = tr.questions.find((q: any) => q.id === 'choice'), en = first.s.questions.find((q: any) => q.id === 'choice');
      expect(cq.profileLabels.a).toBe(json.translations[l].texts['q.choice.profile.a']);
      // The same tools, feature by feature, in the same order: every level shown in German is the translation of the level shown in English.
      const back = new Map<string, string>(); for (const a of choiceQ.attributes!) for (const lv of a.levels) back.set(json.translations[l].texts[`q.choice.attr.${a.code}.${lv.code}`], lv.label);
      expect(cq.tasks.map((t: any) => [t.a.map((x: any) => back.get(x.level)), t.b.map((x: any) => back.get(x.level))])).toEqual(en.tasks.map((t: any) => [t.a.map((x: any) => x.level), t.b.map((x: any) => x.level)]));
    }
    // Answer in German and in Estonian: the stored answers are codes, identical to what English would store.
    const expectStored = (seed: string) => (checkAnswers(design, 'a', answers(), seed) as any).answers;
    for (const [i, l] of ['de', 'et', undefined].entries()) {
      const r = i === 0 ? first : await P.start();
      expect((await P.submit(r.h, r.s.token, answers(), { durationSec: 520, ...(l ? { language: l } : {}) })).status).toBe(201);
      const row = (await P.ctx.pg.query<any>('SELECT answers, language FROM experiment_responses ORDER BY id DESC LIMIT 1')).rows[0];
      expect(row.language).toBe(l ?? 'en');
      expect(row.answers).toEqual(expectStored(r.s.token.split('.')[3]));
      expect(JSON.stringify(row.answers)).not.toMatch(/Tool|Werkzeug|tööriist/);
    }
    // Switch Swedish off, and make Italian incomplete: neither is offered any more, and neither can be recorded.
    expect((await owner('POST', `/experiments/${P.id}/languages/sv`, { offer: false })).status).toBe(200);
    expect((await owner('PUT', `/experiments/${P.id}/translations/it`, { texts: { 'q.age.prompt': '' } })).status).toBe(200);
    const e = await j(owner('GET', `/experiments/${P.id}`));
    expect(e.languages.find((l: any) => l.code === 'it')).toMatchObject({ complete: false, offered: false, missing: ['q.age.prompt'] });
    expect(e.languages.find((l: any) => l.code === 'sv')).toMatchObject({ complete: true, offer: false, offered: false });
    const later = await P.start();
    expect(later.s.languages.map((l: any) => l.code)).toEqual(['en', 'de', 'fr', 'et']);
    expect((await j(P.ctx.call('GET', '/v1/experiments'))).items[0].languages).toEqual(['en', 'de', 'fr', 'et']);
    expect((await P.submit(later.h, later.s.token, answers(), { durationSec: 520, language: 'sv' })).status).toBe(201);
    expect((await P.ctx.pg.query<any>('SELECT language FROM experiment_responses ORDER BY id DESC LIMIT 1')).rows[0].language).toBe('en');
    // Review mark, recorded with the name; progress and results by language; exports carry the language.
    expect((await owner('POST', `/experiments/${P.id}/languages/it`, { reviewed: true })).status).toBe(409);       // incomplete
    expect((await owner('POST', `/experiments/${P.id}/languages/de`, { reviewed: true })).status).toBe(200);
    const checks = await j(owner('GET', `/experiments/${P.id}/checks`));
    expect(checks.items.find((i: any) => i.id === 'lang:de')).toMatchObject({ level: 'ok' });
    expect(checks.items.find((i: any) => i.id === 'lang:fr')).toMatchObject({ level: 'warn' });                    // offered, not reviewed: a warning, not a block
    expect(checks.items.find((i: any) => i.id === 'lang:it').text).toMatch(/NOT offered/);
    const f = await j(owner('GET', `/experiments/${P.id}/fieldwork`));
    expect(Object.fromEntries(f.byLanguage.map((l: any) => [l.code, l.n]))).toMatchObject({ en: 2, de: 1, et: 1, fr: 0 });
    expect((await j(owner('GET', `/experiments/${P.id}/results?lang=de`))).total).toBe(1);
    expect((await j(owner('GET', `/experiments/${P.id}/results`))).languagesUsed.map((l: any) => l.code)).toEqual(['de', 'en', 'et']);
    const col = (text: string, name: string) => { const [h, ...r] = text.trim().split('\r\n'); const k = h!.split(',').indexOf(name); return r.map((l) => l.split(',')[k]); };
    expect(col(await (await owner('GET', `/experiments/${P.id}/responses.csv`)).text(), 'language').sort()).toEqual(['de', 'en', 'en', 'et']);
    expect(new Set(col(await (await owner('GET', `/experiments/${P.id}/tasks.csv`)).text(), 'language'))).toEqual(new Set(['de', 'en', 'et']));
    const book = await (await owner('GET', `/experiments/${P.id}/codebook.csv`)).text();
    expect(book).toContain('language,,Language the respondent answered in'); expect(book).toContain(',de,Deutsch'); expect(book).not.toContain(',sv,Svenska');
    expect((await owner('GET', `/experiments/${P.id}/responses.xlsx`)).status).toBe(200);
    expect((await j(owner('GET', `/experiments/${P.id}`))).events.filter((x: any) => x.action === 'language').map((x: any) => x.note)).toContain('Deutsch: marked as reviewed by owner');
  });

  it('flags the translations of an item when its source text changes, and clears the flag when the translation is saved', async () => {
    const ctx = await setup();
    const owner = await person(ctx, 'owner@x.org', 'admin');
    const { id } = await importStudy(ctx.db, FILE, { by: 'owner' });
    const d2 = JSON.parse(JSON.stringify(json.design));
    d2.questions.find((q: any) => q.id === 'd_harm').options[3].label = 'Not sure';
    const r = await j(owner('PUT', `/experiments/${id}`, { design: d2, summary: 'A new description.' }));
    expect(r.translationsToCheck.sort()).toEqual(['q.d_harm.opt.unsure', 'summary']);
    let e = await j(owner('GET', `/experiments/${id}`));
    for (const l of e.languages.filter((x: any) => !x.source)) { expect(l).toMatchObject({ complete: true, offered: true }); expect(l.stale.sort()).toEqual(['q.d_harm.opt.unsure', 'summary']); }
    const ed = await j(owner('GET', `/experiments/${id}/translations/de`));
    expect(ed.items.find((i: any) => i.key === 'q.d_harm.opt.unsure')).toMatchObject({ source: 'Not sure', text: 'Unsicher', stale: true, group: 'q.d_harm' });
    expect(ed.items.find((i: any) => i.key === 'title').stale).toBe(false);
    expect((await owner('PUT', `/experiments/${id}/translations/de`, { texts: { 'q.d_harm.opt.unsure': 'Nicht sicher', 'no.such.key': 'x' } })).status).toBe(400);
    expect((await owner('PUT', `/experiments/${id}/translations/de`, { texts: { 'q.d_harm.opt.unsure': 'Nicht sicher' } })).status).toBe(200);
    e = await j(owner('GET', `/experiments/${id}`));
    expect(e.languages.find((x: any) => x.code === 'de').stale).toEqual(['summary']);
    expect(e.languages.find((x: any) => x.code === 'fr').stale).toHaveLength(2);
    expect((await owner('GET', `/experiments/${id}/translations/en`)).status).toBe(404);                               // the source language is edited as the study itself
    // A new question has no translation yet: every translated language becomes incomplete and is no longer offered.
    d2.questions.push({ id: 'extra', type: 'single', prompt: 'One more?', help: '', required: false, randomize: false, conditions: [], options: [{ code: 'y', label: 'Yes' }, { code: 'n', label: 'No' }] });
    await owner('PUT', `/experiments/${id}`, { design: d2 });
    e = await j(owner('GET', `/experiments/${id}`));
    expect(e.languages.filter((x: any) => x.offered).map((x: any) => x.code)).toEqual(['en']);
    expect(e.languages.find((x: any) => x.code === 'et').missing).toEqual(['q.extra.prompt', 'q.extra.opt.y', 'q.extra.opt.n']);
  });
});

describe('Module 2: target of at least 1,500, and an admin’s full freedom', () => {
  it('does not close by itself at the target; other studies still do', async () => {
    expect(json.target_n).toBe(1500); expect(json.design.settings.autoClose).toBe(false);
    const P = await prepared(); await P.tick();
    const owner = await person(P.ctx, 'owner@x.org', 'admin');
    await P.ctx.db.query('UPDATE experiments SET target_n = 2 WHERE id = $1', [P.id]);
    await P.ctx.db.query(`UPDATE experiments SET prereg_hash = NULL WHERE id = $1`, [P.id]);     // the target is part of the fingerprint; this test changes it behind the panel's back
    await P.ctx.db.query(`UPDATE experiments SET status = 'live', phase = 'full' WHERE id = $1`, [P.id]);
    for (let i = 0; i < 3; i++) { const r = await P.start(); expect((await P.submit(r.h, r.s.token, answers())).status).toBe(201); }
    let e = await j(owner('GET', `/experiments/${P.id}`));
    expect(e).toMatchObject({ status: 'live', atLeast: true });                                    // 3 of "at least 2": still open
    expect(await j(owner('GET', `/experiments/${P.id}/fieldwork`))).toMatchObject({ completed: 3, target: 2, atLeast: true });
    // Switch "close automatically when the target is reached" on: the next answer closes it.
    const d2 = JSON.parse(JSON.stringify(e.design)); delete d2.settings.autoClose;
    expect((await owner('PUT', `/experiments/${P.id}`, { design: d2 })).status).toBe(200);
    const r = await P.start(); expect((await P.submit(r.h, r.s.token, answers())).status).toBe(201);
    e = await j(owner('GET', `/experiments/${P.id}`));
    expect(e).toMatchObject({ status: 'closed', atLeast: false });
    // Admin only: reopen (it comes back paused), resume.
    expect((await P.a('POST', `/experiments/${P.id}/reopen`)).status).toBe(403);
    expect((await owner('POST', `/experiments/${P.id}/reopen`)).status).toBe(200);
    expect((await j(owner('GET', `/experiments/${P.id}`))).status).toBe('paused');
  });

  it('lets an admin edit an approved and a published study with a normal save — recorded as amendments, versions kept on the answers', async () => {
    const P = await prepared();
    const owner = await person(P.ctx, 'owner@x.org', 'admin');
    const before = await j(owner('GET', `/experiments/${P.id}`));
    expect(before).toMatchObject({ status: 'approved', protocol_version: 1 });
    // An analyst is still refused; an admin simply saves.
    expect((await P.a('PUT', `/experiments/${P.id}`, { summary: 'Analyst edit' })).status).toBe(409);
    let r = await j(owner('PUT', `/experiments/${P.id}`, { summary: 'Edited after approval.', target_n: 1600, hypotheses: 'H1 (revised).' }));
    expect(r).toMatchObject({ ok: true, amended: true, version: 2, measuredChange: false });
    expect(r.changed.sort()).toEqual(['hypotheses', 'summary', 'target_n']);
    let e = await j(owner('GET', `/experiments/${P.id}`));
    expect(e).toMatchObject({ status: 'approved', summary: 'Edited after approval.', target_n: 1600, protocol_version: 2, fingerprintOk: true });
    expect(e.prereg_hash).not.toBe(before.prereg_hash);
    expect(e.amendments).toHaveLength(1); expect(e.amendments[0]).toMatchObject({ version: 2, amended_by: 'owner' });
    const note = e.events.find((x: any) => x.action === 'amend').note as string;
    expect(note).toContain('target_n: “1500” → “1600”'); expect(note).toContain(`summary: “${json.summary.slice(0, 40)}`); expect(note).toContain('→ “Edited after approval.”');
    expect(note).toContain(`Fingerprint ${before.prereg_hash.slice(0, 16)}… → ${e.prereg_hash.slice(0, 16)}…`);
    const kept = (await P.ctx.pg.query<any>('SELECT previous FROM experiment_amendments WHERE experiment_id = $1', [P.id])).rows[0].previous;
    expect(kept).toMatchObject({ summary: json.summary, target_n: 1500, prereg_hash: before.prereg_hash });            // the earlier wording and fingerprint are kept
    expect((await owner('PUT', `/experiments/${P.id}`, { summary: 'Edited after approval.' })).status).toBe(200);     // nothing changed: no new version
    expect((await j(owner('GET', `/experiments/${P.id}`))).protocol_version).toBe(2);

    // Publish with the checklist unticked: refused without "anyway", allowed with it (admin only), and recorded.
    const no = await owner('POST', `/experiments/${P.id}/launch`, { mode: 'full' });
    expect(no.status).toBe(409); expect(await no.json()).toMatchObject({ error: 'checklist_open', canOverride: true });
    const analyst = await P.a('POST', `/experiments/${P.id}/launch`, { mode: 'full', anyway: true });
    expect(analyst.status).toBe(409); expect(await analyst.json()).toMatchObject({ canOverride: false });
    expect((await owner('POST', `/experiments/${P.id}/launch`, { mode: 'full', anyway: true })).status).toBe(200);
    e = await j(owner('GET', `/experiments/${P.id}`));
    expect(e).toMatchObject({ status: 'live', phase: 'full' });
    expect(e.events.some((x: any) => x.action === 'note' && /5 unconfirmed checklist items/.test(x.note))).toBe(true);
    expect(e.publicUrl).toBe(`https://aipolicy.ai/experiments/?s=${P.slug}`);
    expect((await j(P.ctx.call('GET', '/v1/experiments'))).items.map((x: any) => x.slug)).toEqual([P.slug]);

    // An answer under version 2; then the admin rewords a question and an option of the published study.
    const one = await P.start(); expect((await P.submit(one.h, one.s.token, answers())).status).toBe(201);
    const d2 = JSON.parse(JSON.stringify(e.design));
    d2.questions.find((q: any) => q.id === 'd_harm').options[3].label = 'Not sure';
    d2.questions.find((q: any) => q.id === 'age').prompt = 'Your age';
    r = await j(owner('PUT', `/experiments/${P.id}`, { design: d2, consent_text: `${e.consent_text}\nContact: study team.` }));
    expect(r).toMatchObject({ amended: true, version: 3, measuredChange: true });                                      // "this changes what respondents see"
    const two = await P.start();
    expect(two.s.questions.find((q: any) => q.id === 'age').prompt).toBe('Your age');
    expect((await P.submit(two.h, two.s.token, answers())).status).toBe(201);
    expect((await P.ctx.pg.query<any>('SELECT protocol_version FROM experiment_responses ORDER BY id')).rows.map((x: any) => x.protocol_version)).toEqual([2, 3]);
    e = await j(owner('GET', `/experiments/${P.id}`));
    expect(e.amendments.map((a: any) => a.version)).toEqual([2, 3]);
    const n3 = e.events.find((x: any) => x.action === 'amend').note as string;
    expect(n3).toContain('q.age.prompt: “Age” → “Your age”'); expect(n3).toContain('q.d_harm.opt.unsure: “Unsure” → “Not sure”');
    expect(e.languages.find((l: any) => l.code === 'de').stale.sort()).toEqual(['consent_text', 'q.age.prompt', 'q.d_harm.opt.unsure', 'summary']);
    expect((await j(owner('GET', `/experiments/${P.id}/results?version=2`))).total).toBe(1);
    expect((await j(P.ctx.call('GET', `/v1/experiments/${P.slug}/protocol`))).amendments.map((a: any) => a.version)).toEqual([2, 3]);
    // A question that has answers cannot change its type (old answers would become unreadable); it can be removed.
    const d3 = JSON.parse(JSON.stringify(d2)); d3.questions.find((q: any) => q.id === 'd_comfort').type = 'slider';
    expect((await owner('PUT', `/experiments/${P.id}`, { design: d3 })).status).toBe(409);
    const d4 = JSON.parse(JSON.stringify(d2)); d4.questions = d4.questions.filter((q: any) => q.id !== 'd_comfort');
    expect((await owner('PUT', `/experiments/${P.id}`, { design: d4 })).status).toBe(200);
    expect((await j(owner('GET', `/experiments/${P.id}/results`))).total).toBe(2);
    // Plan, translations and the paused / closed states stay editable for the admin.
    await owner('POST', `/experiments/${P.id}/close`);
    expect((await owner('PUT', `/experiments/${P.id}/plan`, { eligibility: 'Edited after closing.' })).status).toBe(200);
    expect((await owner('PUT', `/experiments/${P.id}`, { thanks_text: 'Edited after closing.' })).status).toBe(200);
    expect((await owner('PUT', `/experiments/${P.id}/translations/de`, { texts: { title: 'Neuer Titel' } })).status).toBe(200);
    expect((await P.a('PUT', `/experiments/${P.id}/plan`, { eligibility: 'Analyst' })).status).toBe(409);
  });

  it('lets an admin approve their own study (recommended otherwise), while an analyst still cannot', async () => {
    const ctx = await setup();
    const owner = await person(ctx, 'owner@x.org', 'admin'), ana = await person(ctx, 'ana@x.org');
    const mk = async (who: typeof owner, slug: string) => { const { id } = await importStudy(ctx.db, { ...json, slug }, { by: 'x' }); await who('PUT', `/experiments/${id}`, { hypotheses: 'H.' }); expect((await who('POST', `/experiments/${id}/submit`)).status).toBe(200); return id; };
    const a = await mk(ana, 'study-a');
    expect((await ana('POST', `/experiments/${a}/approve`)).status).toBe(403);
    const o = await mk(owner, 'study-o');
    expect((await owner('PUT', `/experiments/${o}`, { summary: 'Edited while in review.' })).status).toBe(200);        // no lock in review either
    expect((await owner('POST', `/experiments/${o}/approve`)).status).toBe(200);
    const e = await j(owner('GET', `/experiments/${o}`));
    expect(e).toMatchObject({ status: 'approved', approved_by: 'owner', submitted_by: 'owner', protocol_version: 1, fingerprintOk: true });
    expect(e.events.some((x: any) => x.action === 'note' && /Recommended: have a second person review/.test(x.note))).toBe(true);
    const checks = await j(owner('GET', `/experiments/${o}/checks`));
    expect(checks).toMatchObject({ advisory: true, readyToLaunch: true, blocking: 0, ownerOpen: 5 });
    expect(checks.items.find((i: any) => i.id === 'four_eyes').level).toBe('warn');
    expect(checks.items.find((i: any) => i.id === 'owner:language').text).toBe('Each language offered to respondents has been reviewed by a native-speaking researcher, or I accept fielding it unreviewed.');
  });
});
