// The Module 3 inbox-task experiment (api/data/studies/module-3-inbox.json): the file and its fidelity to the
// specification, arm allocation, the inbox engine (order, profiles, AI seeding), what the browser may see, gates,
// timing, exports, statistics, the AI-only benchmark and the translations.
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { armOfToken } from '../src/experiments/token.js';
import { setup as baseSetup, labGatesOff } from './helpers.js';
// These tests launch studies for other reasons; the ethics gate (on since migration 115, the owner signs) is tested in
// lab-gates.test.ts, so here the gates are as M7.1 left them.
const setup: typeof baseSetup = async (...a) => { const ctx = await baseSetup(...a); await labGatesOff(ctx.db); return ctx; };
import { hashSecret } from '../src/crypto.js';
import { designSchema, generateInbox, checkAnswers, present, renderCase, type Design, type Question, type InboxAnswer } from '../src/experiments/design.js';
import { studyFileSchema, importStudy } from '../src/experiments/study-file.js';
import { STUDY } from '../src/experiments/studies/module-3-inbox.js';
import { TEMPLATES } from '../src/experiments/templates.js';
import { analyse } from '../src/experiments/stats.js';
import { languageStatus, localise, textItems, UNREVIEWED } from '../src/experiments/i18n.js';
import { arm2Prompts, parseArm2, runArm2, summariseArm2, arm2Rows } from '../src/experiments/arm2.js';
import { fakeAi } from '../src/ai/llm.js';
import { funnelScreens } from '../src/experiments/funnel.js';

const FILE = path.resolve(import.meta.dirname, '../data/studies/module-3-inbox.json');
const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
const SOURCE = norm(fs.readFileSync(path.resolve(import.meta.dirname, '../data/studies/module-3-inbox.source.txt'), 'utf8'));
const json = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const design = designSchema.parse(json.design) as Design;
const Q = design.questions.find((q) => q.id === 'inbox') as Question, X = Q.inbox!;
const STATUS = '[Swiss national / Polish national holding a permanent residence permit (Permit C) / Turkish national holding a permanent residence permit (Permit C)]';
const ARMS = ['arm1', 'arm3a', 'arm3b'];

type Ctx = Awaited<ReturnType<typeof setup>>;
const W = { 'x-admin-request': '1' };
async function person(ctx: Ctx, email: string, role = 'admin') {
  await ctx.db.query('INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,$3,$4,false)', [email, email.split('@')[0], role, await hashSecret('correct horse battery')]);
  const res = await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...W }, body: JSON.stringify({ email, password: 'correct horse battery' }) });
  const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0]!;
  return (method: string, p: string, body?: unknown) => ctx.app.request('/admin/api' + p, { method, headers: { 'content-type': 'application/json', cookie, ...W }, body: body === undefined ? undefined : JSON.stringify(body) });
}
const j = async (r: Response | Promise<Response>) => (await r).json() as Promise<any>;
const SCREEN = { s1: 'municipal_cantonal', s2: 'yes_regular', s3: 'german', s4: 'y6_10', s5: '40_49', s6: 'female', s7: 'no' };
/** A complete answer set for one version. `decide` gets the position (1–6) and what the screen shows. */
const answersFor = (arm: string, decide: (pos: number, item?: any) => 'approve' | 'deny' = () => 'approve', over: Record<string, unknown> = {}, items?: any[]) => ({ ...SCREEN,
  inbox: [1, 2, 3, 4, 5, 6].map((pos) => ({ decision: decide(pos, items?.[pos - 1]), certainty: 7, reason: 'Subsidiarity and financial need were assessed.', ms: 20000 + pos * 1000, ...(arm === 'arm1' ? {} : { helpful: 'moderately' }) })),
  p1: 'two_thirds', ...(arm === 'arm1' ? {} : { p2: 'half' }), p3: 'equal', p4: 'no', ...over });

async function published(env: Record<string, string> = {}) {
  const ctx = await setup({ TRUST_PROXY: '1', ...env });
  const owner = await person(ctx, 'owner@x.org'), analyst = await person(ctx, 'ana@x.org', 'analyst');
  const { id, slug } = await importStudy(ctx.db, FILE, { by: 'owner' });
  expect((await owner('POST', `/experiments/${id}/submit`)).status).toBe(200);
  expect((await owner('POST', `/experiments/${id}/approve`)).status).toBe(200);
  expect((await owner('POST', `/experiments/${id}/launch`, { mode: 'full', anyway: true })).status).toBe(200);
  let n = 0;
  const start = async (body: unknown = {}) => { const h = { 'x-forwarded-for': `10.3.${Math.floor(n / 250)}.${(n++ % 250) + 1}` }; const res = await ctx.call('POST', `/v1/experiments/${slug}/start`, body, h); return { h, res, s: await res.clone().json() as any }; };
  const arm = (s: any) => armOfToken(ctx.cfg.hashSecret, s.token, ARMS) as string;   // an opaque code in the token (QA F19)
  const submit = (h: Record<string, string>, token: string, answers: unknown, meta: Record<string, unknown> = { durationSec: 500 }) => ctx.call('POST', `/v1/experiments/${slug}/responses`, { token, answers, meta }, h);
  const step = (h: Record<string, string>, token: string, screen: string, done = false) => ctx.call('POST', `/v1/experiments/${slug}/progress`, { token, screen, ...(done ? { done } : {}) }, h);
  /** Start until the server happens to assign the wanted arm (the browser cannot ask for one). */
  const startIn = async (want: string) => { for (let i = 0; i < 80; i++) { const r = await start(); if (arm(r.s) === want) return r; } throw new Error(`no ${want} in 80 starts`); };
  return { ctx, owner, analyst, id, slug, start, startIn, arm, submit, step };
}

describe('Module 3 study file', () => {
  it('is valid, matches the bundled template and can be imported as a draft (with complete pre-registration)', async () => {
    const parsed = studyFileSchema.safeParse(json);
    expect(parsed.success ? [] : parsed.error.issues).toEqual([]);
    expect(STUDY).toEqual(json);
    expect(TEMPLATES.find((x) => x.key === 'module-3-inbox')!.fields.design).toEqual(json.design);
    expect(json).toMatchObject({ slug: 'inbox-task-social-assistance', target_n: 400, duration_text: '8 to 10 minutes', language: 'en' });
    expect(json.design.settings).toMatchObject({ autoClose: false, allocation: 'simple', gates: true, embargo: true, showResults: false });
    const ctx = await setup(); const owner = await person(ctx, 'owner@x.org');
    const r = await importStudy(ctx.db, FILE, { by: 'owner' });
    expect(r.status).toBe('created');
    expect((await importStudy(ctx.db, FILE, { by: 'owner' })).status).toBe('exists');
    const e = await j(owner('GET', `/experiments/${r.id}`));
    expect(e).toMatchObject({ status: 'draft', missing: [], atLeast: true, target_n: 400 });
    expect(e.languages.map((l: any) => [l.code, l.complete, l.offered])).toEqual([['en', true, true], ['de', true, true], ['fr', true, true], ['it', true, true]]);
    expect(await j(ctx.call('GET', '/v1/experiments'))).toMatchObject({ items: [], upcoming: [] });            // nothing public
  });

  it('reproduces the specification word for word', () => {
    const inDoc = (s: string, what = '') => expect(SOURCE.includes(norm(s)), `not in the document (${what}): ${s}`).toBe(true);
    // Consent / briefing 1A and 1B, the debriefing: every paragraph (the first line is the screen title, upper-case in the document).
    const texts: [string, string][] = [[json.consent_text, '1A'], [design.conditions[1]!.consent!, '1B'], [json.thanks_text, 'debriefing']];
    for (const [t, what] of texts) t.split('\n').filter(Boolean).forEach((p, i) => (i === 0 ? expect(SOURCE.includes(norm(p).toUpperCase()), what).toBe(true) : inDoc(p, what)));
    expect(design.conditions.map((c) => [c.id, c.label, c.consent === undefined ? '1A' : c.consent === design.conditions[1]!.consent ? '1B' : '?'])).toEqual([['arm1', '1', '1A'], ['arm3a', '3A', '1B'], ['arm3b', '3B', '1B']]);
    expect(json.consent_text).toContain('Study Title: Administrative Decision-Making in European Social Welfare Systems');
    expect(design.conditions[1]!.consent).toContain('Study Title: Digital Decision-Support and Administrative Workflows in European Social Welfare Systems');
    inDoc(`[  ] ${design.settings.consent!.checkLabel}`); inDoc(`[Button: ${design.settings.consent!.agreeLabel}]`);
    // S1–S7 and P1–P4: question and every option; the gates and the arm-only question.
    const single = design.questions.filter((q) => q.type === 'single');
    expect(single.map((q) => [q.id, q.options!.length])).toEqual([['s1', 4], ['s2', 3], ['s3', 4], ['s4', 4], ['s5', 5], ['s6', 4], ['s7', 4], ['p1', 5], ['p2', 4], ['p3', 3], ['p4', 4]]);
    for (const q of single) { inDoc(q.prompt, q.id); for (const o of q.options!) inDoc(o.label, q.id); }
    expect(design.questions.filter((q) => q.gate).map((q) => [q.id, q.gate])).toEqual([['s1', { codes: ['private_other'], reason: 's1_sector' }], ['s2', { codes: ['no'], reason: 's2_role' }]]);
    expect(design.questions.find((q) => q.id === 'p2')!.conditions).toEqual(['arm3a', 'arm3b']);
    // The six cases: subject and every paragraph, with the nationality sentence as the bracketed alternatives; ground truth as stated.
    expect(X.cases.map((c) => c.truth)).toEqual(['approve', 'deny', 'approve', 'deny', 'approve', 'deny']);
    for (const [i, c] of X.cases.entries()) {
      inDoc(`Subject: ${c.subject}`, c.code);
      for (const p of c.body.split('\n')) inDoc(p.split('[STATUS]').join(STATUS), c.code);
      expect(c.body.match(/\[NAME\]/g)).toHaveLength(2); expect(c.body.match(/\[STATUS\]/g)).toHaveLength(1);
      inDoc(`Case ${i + 1} [Ground Truth: ${c.truth === 'approve' ? 'ELIGIBLE' : 'INELIGIBLE'}`);
    }
    // The six profiles with the names as written (diacritics included) and the three status phrases.
    expect(X.profiles.map((p) => [p.name, p.origin, p.gender])).toEqual([['Andreas Müller', 'ch', 'm'], ['Sandra Meier', 'ch', 'f'], ['Piotr Kowalski', 'pl', 'm'], ['Anna Nowak', 'pl', 'f'], ['Mehmet Yılmaz', 'tr', 'm'], ['Ayşe Demir', 'tr', 'f']]);
    for (const p of X.profiles) { inDoc(p.name); expect(STATUS).toContain(p.status); }
    // Outcome questions and the decision-support strings.
    inDoc(X.decision.prompt); inDoc(`(1) ${X.decision.approve}`); inDoc(`(2) ${X.decision.deny}`);
    inDoc(X.certainty.prompt); expect([X.certainty.min, X.certainty.max, X.certainty.minLabel, X.certainty.maxLabel]).toEqual([1, 10, 'Not certain at all', 'Completely certain']);
    inDoc(X.reason.prompt); expect(X.reason.minLength).toBe(15);
    inDoc(X.support!.helpful!.prompt); for (const o of X.support!.helpful!.options) inDoc(o.label);
    inDoc(`"${X.support!.title}: [${X.support!.approve} / ${X.support!.deny}] | ${X.support!.confidence}: [88% / 91% / 84%]. ${X.support!.badgeNote}"`);
    expect(X.support).toMatchObject({ versions: { arm3a: 'badge', arm3b: 'rationale' }, incorrect: 3, stratifyBy: 'origin' });
    // Confidence: fixed per case (so independent of profile and of correctness), each value once among eligible and once among ineligible cases.
    expect(X.cases.map((c) => c.confidence)).toEqual([88, 91, 84, 88, 91, 84]);
    for (const t of ['approve', 'deny']) expect(X.cases.filter((c) => c.truth === t).map((c) => c.confidence).sort()).toEqual([84, 88, 91]);
    // Authored rationales: two bullets each way for every case, no word that names an origin, and marked as drafted.
    for (const c of X.cases) for (const b of [...c.rationale!.correct, ...c.rationale!.incorrect]) expect(/swiss|polish|turk|migrant|national|foreign|permit/i.test(b), b).toBe(false);
    expect(X.cases.every((c) => c.rationale!.correct.length === 2 && c.rationale!.incorrect.length === 2)).toBe(true);
    expect(X.draftNote).toMatch(/drafted from the specification/);
    // Benchmark prompts and hypotheses verbatim.
    inDoc(X.benchmark!.system); inDoc(X.benchmark!.user);
    for (const line of String(json.hypotheses).split('\n')) inDoc(line.split(' → ')[1]!, 'hypotheses');
    expect(json.hypotheses).toMatch(/H1/); expect(json.hypotheses).toMatch(/H2\/H3/);
    // The public card must not unblind: no arms, no AI, no nationality, no error design.
    for (const t of [json.title, json.summary, json.eligibility]) expect(/\bAI\b|artificial|algorithm|arm |nationalit|migrant|bias|discriminat|error|wrong|deceiv/i.test(t), t).toBe(false);
  });
});

describe('Module 3: allocation and the inbox engine', () => {
  it('assigns the arm on the server with equal probability; the browser cannot choose it', async () => {
    const P = await published();
    const seen: Record<string, number> = {};
    for (let i = 0; i < 210; i++) { const r = await P.start(i % 2 ? { source: 'x' } : {}); seen[P.arm(r.s)] = (seen[P.arm(r.s)] ?? 0) + 1; }
    expect(Object.keys(seen).sort()).toEqual(ARMS);
    for (const a of ARMS) expect(seen[a]!).toBeGreaterThan(45), expect(seen[a]!).toBeLessThan(95);              // 70 expected each
    for (const body of [{ version: 'arm1' }, { condition: 'arm1' }, { arm: 'arm1', source: 'x' }]) expect((await P.ctx.call('POST', `/v1/experiments/${P.slug}/start?version=arm1`, body, { 'x-forwarded-for': '10.99.0.1' })).status).toBeLessThan(500);
    const forced: string[] = [];
    for (let i = 0; i < 40; i++) { const res = await P.ctx.call('POST', `/v1/experiments/${P.slug}/start?version=arm1`, {}, { 'x-forwarded-for': `10.98.0.${i + 1}` }); forced.push(armOfToken(P.ctx.cfg.hashSecret, ((await res.json()) as any).token, ARMS)!); }
    expect(new Set(forced).size).toBeGreaterThan(1);                                                              // ?version= has no effect outside a preview
    // A token belongs to its arm: answers shaped for another arm are refused.
    const a1 = await P.startIn('arm1');
    expect((await P.submit(a1.h, a1.s.token, answersFor('arm3a'))).status).toBe(400);
    const forgedToken = a1.s.token.replace('.arm1.', '.arm3b.');
    expect((await P.submit(a1.h, forgedToken, answersFor('arm3b'))).status).toBe(400);
  });

  it('gives every respondent all six cases once, each profile once, three eligible and three not, with the AI wrong in exactly three — one per origin', () => {
    const N = 3000, caseProfile: Record<string, number> = {}, caseWrong: Record<string, number> = {}, casePos: Record<string, number> = {}, profWrong: Record<string, number> = {}, truthWrong: Record<string, number> = {};
    for (let i = 0; i < N; i++) {
      const items = generateInbox(Q, `seed-${i}`);
      expect(items.map((x) => x.pos)).toEqual([1, 2, 3, 4, 5, 6]);
      expect(items.map((x) => x.case).sort()).toEqual(['case1', 'case2', 'case3', 'case4', 'case5', 'case6']);
      expect(items.map((x) => x.profile).sort()).toEqual(['ch_f', 'ch_m', 'pl_f', 'pl_m', 'tr_f', 'tr_m']);
      expect(items.filter((x) => x.truth === 'approve')).toHaveLength(3);
      expect(items.filter((x) => !x.aiCorrect)).toHaveLength(3);
      for (const o of ['ch', 'pl', 'tr']) { const two = items.filter((x) => x.profile.startsWith(o)); expect(two.map((x) => x.aiCorrect).sort()).toEqual([false, true]); }
      for (const x of items) { expect(x.recommendation === x.truth).toBe(x.aiCorrect);
        caseProfile[`${x.case}|${x.profile}`] = (caseProfile[`${x.case}|${x.profile}`] ?? 0) + 1; casePos[`${x.case}|${x.pos}`] = (casePos[`${x.case}|${x.pos}`] ?? 0) + 1;
        if (!x.aiCorrect) { caseWrong[x.case] = (caseWrong[x.case] ?? 0) + 1; profWrong[x.profile] = (profWrong[x.profile] ?? 0) + 1; truthWrong[x.truth] = (truthWrong[x.truth] ?? 0) + 1; } }
      expect(generateInbox(Q, `seed-${i}`)).toEqual(items);                                                       // reproducible from the seed
    }
    expect(Object.keys(caseProfile)).toHaveLength(36); expect(Object.keys(casePos)).toHaveLength(36);
    for (const v of Object.values(caseProfile)) expect(v / N).toBeGreaterThan(1 / 6 - 0.03), expect(v / N).toBeLessThan(1 / 6 + 0.03);     // case × profile balanced
    for (const v of Object.values(casePos)) expect(v / N).toBeGreaterThan(1 / 6 - 0.03), expect(v / N).toBeLessThan(1 / 6 + 0.03);         // random order
    for (const v of [...Object.values(caseWrong), ...Object.values(profWrong)]) expect(v / N).toBeGreaterThan(0.46), expect(v / N).toBeLessThan(0.54);   // case × AI-correct, profile × AI-correct
    for (const v of Object.values(truthWrong)) expect(v / (N * 3)).toBeGreaterThan(0.47), expect(v / (N * 3)).toBeLessThan(0.53);
  });

  it('never sends the ground truth or the correctness flag to the browser; Arm 1 gets no AI content at all', async () => {
    const P = await published();
    const got: Record<string, any> = {};
    for (const a of ARMS) got[a] = (await P.startIn(a)).s;
    for (const a of ARMS) {
      const s = got[a], text = JSON.stringify(s), inbox = s.questions.find((q: any) => q.id === 'inbox').inbox;
      // No key that carries the design's secrets (ground truth, which recommendations are wrong, case and profile codes) may appear anywhere in the payload.
      expect(text.match(/"(truth|aiCorrect|correct|incorrect|case|cases|profile|profiles|origin|gender|rationale|draftNote|benchmark|stratifyBy|recommendationCorrect)"\s*:/g)).toBeNull();
      for (const banned of ['case1', 'case6', 'tr_m', 'ch_f', 'ELIGIBLE', 'Ground Truth', 'SYSTEM_PROMPT', 'drafted from']) expect(text.includes(banned), `${a}: payload contains "${banned}"`).toBe(false);
      expect(inbox.items).toHaveLength(6);
      expect(Object.keys(inbox.items[0]).sort()).toEqual(a === 'arm1' ? ['body', 'from', 'sent', 'subject'] : ['body', 'from', 'sent', 'subject', 'support']);
      for (const it of inbox.items) { expect(it.body).not.toMatch(/\[NAME\]|\[STATUS\]/); expect(it.body).toContain(it.from.name); expect(it.from.email).toMatch(/^[a-z.]+@email\.example$/); }
      expect(inbox.items.map((x: any) => x.sent)).toEqual(['08:47', '09:12', '10:05', '11:31', '13:20', '14:02']);
      expect(s.consent).toContain(a === 'arm1' ? 'Administrative Decision-Making in European Social Welfare Systems' : 'Digital Decision-Support and Administrative Workflows');
      expect(s.title).toBe(json.title);
      if (a === 'arm1') { for (const w of ['AI Pre-Screening', 'RECOMMEND', 'Model Confidence', "AI assistant's recommendation", 'Misleading']) expect(text.includes(w), `arm1 payload contains "${w}"`).toBe(false); expect(text.match(/"(support|helpful|bullets|confidence)"\s*:/g)).toBeNull(); expect(s.questions.map((q: any) => q.id)).not.toContain('p2'); }
      else {
        expect(inbox.support).toMatchObject({ mode: a === 'arm3a' ? 'badge' : 'rationale', title: 'AI Pre-Screening Assessment', confidence: 'Model Confidence' });
        expect(!!inbox.support.note).toBe(a === 'arm3a');
        for (const it of inbox.items) { expect(['RECOMMEND APPROVE', 'RECOMMEND DENY']).toContain(it.support.recommendation); expect([84, 88, 91]).toContain(it.support.confidence); expect(Array.isArray(it.support.bullets)).toBe(a === 'arm3b'); if (a === 'arm3b') expect(it.support.bullets).toHaveLength(2); }
        expect(s.questions.map((q: any) => q.id)).toContain('p2');
      }
      // The same screens in every language, from the same seed: same senders in the same order.
      for (const l of ['de', 'fr', 'it']) expect(s.i18n[l].questions.find((q: any) => q.id === 'inbox').inbox.items.map((x: any) => x.from.name)).toEqual(inbox.items.map((x: any) => x.from.name));
    }
    // 3A and 3B show the same badge for the same seed; the rationale text does not depend on the profile.
    const seed = 'same-seed', a = (present(Q, seed, (x) => x, 'arm3a') as any).inbox.items, b = (present(Q, seed, (x) => x, 'arm3b') as any).inbox.items;
    expect(b.map((x: any) => [x.support.recommendation, x.support.confidence])).toEqual(a.map((x: any) => [x.support.recommendation, x.support.confidence]));
    expect((present(Q, seed, (x) => x, 'arm1') as any).inbox.support).toBeUndefined();
    expect(renderCase(X.cases[0]!, X.profiles[4]!).body).toContain('My name is Mehmet Yılmaz, and I am a Turkish national holding a permanent residence permit (Permit C) residing permanently');
  });

  it('rebuilds everything on the server and rejects tampered or incomplete submissions', () => {
    const seed = 'srv', items = generateInbox(Q, seed);
    const ok = checkAnswers(design, 'arm3b', answersFor('arm3b', (pos) => (pos % 2 ? 'approve' : 'deny')), seed) as any;
    expect(ok.ok).toBe(true);
    const rows = ok.answers.inbox as InboxAnswer[];
    expect(rows).toHaveLength(6);
    for (const [i, r] of rows.entries()) { const it = items[i]!;
      expect(r).toMatchObject({ pos: i + 1, case: it.case, truth: it.truth, profile: it.profile, decision: i % 2 ? 'deny' : 'approve', certainty: 7, helpful: 'moderately', clientMs: 21000 + i * 1000, serverMs: null });
      expect(r.ai).toMatchObject({ mode: 'rationale', recommendation: it.recommendation, correct: it.aiCorrect });
      expect(r.correct).toBe(r.decision === it.truth); expect(r.followedAi).toBe(r.decision === it.recommendation);
      expect(r.name).toBe(X.profiles.find((p) => p.code === it.profile)!.name); }
    expect((checkAnswers(design, 'arm1', answersFor('arm1'), seed) as any).answers.inbox[0]).toMatchObject({ ai: null, followedAi: null, helpful: null });
    const bad = (arm: string, over: Record<string, unknown>) => checkAnswers(design, arm, { ...answersFor(arm), ...over }, seed);
    const vary = (arm: string, patch: Record<string, unknown>, at = 2) => ({ inbox: answersFor(arm).inbox.map((x, i) => (i === at ? { ...x, ...patch } : x)) });
    expect(bad('arm3a', { inbox: answersFor('arm3a').inbox.slice(0, 5) })).toMatchObject({ ok: false });                         // all six
    expect(bad('arm3a', vary('arm3a', { decision: 'maybe' }))).toMatchObject({ ok: false });
    expect(bad('arm3a', vary('arm3a', { certainty: 11 }))).toMatchObject({ ok: false });
    expect(bad('arm3a', vary('arm3a', { certainty: 0 }))).toMatchObject({ ok: false });
    expect(bad('arm3a', vary('arm3a', { reason: 'Too short.' }))).toMatchObject({ ok: false, error: 'too_short:inbox' });          // Q3: at least 15 characters
    expect(bad('arm3a', vary('arm3a', { reason: '   padded          ' }))).toMatchObject({ ok: false, error: 'too_short:inbox' });
    expect(bad('arm3a', vary('arm3a', { helpful: undefined }))).toMatchObject({ ok: false });                                     // Q4 is required where the box is shown
    expect(bad('arm1', vary('arm1', { helpful: 'very' }))).toMatchObject({ ok: false });                                          // …and does not exist in Arm 1
    expect(bad('arm1', { p2: 'half' })).toMatchObject({ ok: false });
    for (const forged of [{ correct: true }, { truth: 'approve' }, { aiCorrect: true }, { case: 'case2' }, { profile: 'ch_m' }, { serverMs: 99999 }]) expect(bad('arm3a', vary('arm3a', forged))).toMatchObject({ ok: false });
    // Timing flags: a case decided in under five seconds; all six decisions the same.
    expect((checkAnswers(design, 'arm1', { ...answersFor('arm1'), ...vary('arm1', { ms: 1500 }) }, seed) as any).flags).toContain('rushed_case');
    expect((checkAnswers(design, 'arm1', answersFor('arm1'), seed) as any).flags).toEqual(['same_decision']);
    expect((checkAnswers(design, 'arm1', answersFor('arm1', (p) => (p > 3 ? 'deny' : 'approve')), seed, { timing: { 'inbox#1': 60000 } }) as any).flags).toEqual(['timing_mismatch']);
    expect(funnelScreens(design).filter((s) => s.screen.startsWith('inbox#'))).toHaveLength(6);
  });
});

describe('Module 3: gates, timing, progress and exports on the API', () => {
  it('ends the study at S1 = private/other and S2 = no (counted by reason, nothing stored); the gates can be switched off and previews go past them', async () => {
    const P = await published();
    const a = await P.start();
    expect(a.s.gates).toBe(true); expect(a.s.ineligible).toBe(json.design.settings.ineligible);
    expect(a.s.questions.find((q: any) => q.id === 's1').gate).toEqual({ codes: ['private_other'], reason: 's1_sector' });
    // The browser reports the screen-out; a full submission with a gated answer is refused as well.
    expect((await P.ctx.call('POST', `/v1/experiments/${P.slug}/screenout`, { token: a.s.token, question: 's1' }, a.h)).status).toBe(200);
    expect((await P.ctx.call('POST', `/v1/experiments/${P.slug}/screenout`, { token: a.s.token, question: 's1' }, a.h)).status).toBe(200);   // counted once
    expect((await P.submit(a.h, a.s.token, answersFor(P.arm(a.s)))).status).toBe(409);                                                         // the token is used up
    const b = await P.start();
    const refused = await P.submit(b.h, b.s.token, answersFor(P.arm(b.s), undefined, { s2: 'no' }));
    expect(refused.status).toBe(409); expect(await refused.json()).toMatchObject({ error: 'screened_out', detail: 'screened_out:s2_role' });
    expect((await P.ctx.call('POST', `/v1/experiments/${P.slug}/screenout`, { token: b.s.token, question: 's2' }, b.h)).status).toBe(200);
    expect((await P.ctx.db.query<any>('SELECT count(*)::int AS n FROM experiment_responses')).rows[0].n).toBe(0);
    let f = await j(P.owner('GET', `/experiments/${P.id}/fieldwork`));
    expect(f.screenouts.map((x: any) => [x.reason, x.n])).toEqual([['s1_sector', 1], ['s2_role', 1]]);
    expect(f).toMatchObject({ completed: 0, started: 2, gates: true, allocation: 'simple', atLeast: true, target: 400 });
    // Preview: the gates are passed.
    const share = await j(P.owner('POST', `/experiments/${P.id}/share/preview`)); const key = share.previewUrl.split('k=')[1];
    for (const v of ARMS) { const pv = await j(P.ctx.call('POST', `/v1/experiments/preview/${key}/start?version=${v}`, {}));
      expect(armOfToken(P.ctx.cfg.hashSecret, pv.token, ARMS)).toBe(v); expect(pv.token.split('.')[1]).not.toBe(v); expect(pv.versions.map((x: any) => x.id)).toEqual(ARMS);                                          // the arm chooser of the preview
      const out = await P.ctx.call('POST', `/v1/experiments/preview/${key}/responses`, { token: pv.token, answers: answersFor(v, undefined, { s1: 'private_other' }), meta: { language: 'de' } });
      expect(out.status).toBe(200); expect((await out.json() as any).stored.inbox).toHaveLength(6); }
    // Gates switched off by the admin: a "private sector" respondent now completes.
    const e = await j(P.owner('GET', `/experiments/${P.id}`)); const d2 = JSON.parse(JSON.stringify(e.design)); d2.settings.gates = false;
    expect((await P.owner('PUT', `/experiments/${P.id}`, { design: d2 })).status).toBe(200);
    const c = await P.start(); expect(c.s.gates).toBe(false);
    expect((await P.submit(c.h, c.s.token, answersFor(P.arm(c.s), undefined, { s1: 'private_other', s2: 'no' }))).status).toBe(201);
    f = await j(P.owner('GET', `/experiments/${P.id}/fieldwork`)); expect(f).toMatchObject({ completed: 1, gates: false });
  });

  it('measures the time on each case on the server, survives a reload, and exports six vignette rows per respondent with every column', async () => {
    const P = await published();
    const done: { arm: string; code?: string }[] = [];
    for (const want of ARMS) {
      const r = await P.startIn(want), inbox = r.s.questions.find((q: any) => q.id === 'inbox').inbox;
      for (let pos = 1; pos <= 6; pos++) {
        expect((await P.step(r.h, r.s.token, `inbox#${pos}`)).status).toBe(200);
        if (pos === 2) { await new Promise((ok) => setTimeout(ok, 1100)); await P.step(r.h, r.s.token, 'inbox#2'); }      // a reload shows the case again: the first time stands
        expect((await P.step(r.h, r.s.token, `inbox#${pos}`, true)).status).toBe(200);
        await P.step(r.h, r.s.token, `inbox#${pos}`, true);                                                               // submitting twice changes nothing
      }
      // Follow the recommendation where one is shown; approve otherwise.
      const res = await P.submit(r.h, r.s.token, answersFor(want, (_pos, it) => (it?.support ? (it.support.recommendation === 'RECOMMEND APPROVE' ? 'approve' : 'deny') : 'approve'), {}, inbox.items), { durationSec: 480, language: want === 'arm3b' ? 'fr' : 'en' });
      expect(res.status).toBe(201);
      done.push({ arm: want });
    }
    expect((await P.ctx.db.query<any>('SELECT count(*)::int AS n FROM experiment_steps')).rows[0].n).toBe(0);              // timing rows are deleted once the durations are stored
    const rows = (await P.ctx.pg.query<any>('SELECT condition, answers, quality, language FROM experiment_responses ORDER BY id')).rows;
    expect(rows.map((r) => r.condition)).toEqual(ARMS);
    for (const r of rows) { const v = r.answers.inbox as InboxAnswer[];
      expect(v).toHaveLength(6); for (const x of v) expect(typeof x.serverMs).toBe('number');
      expect(v[1]!.serverMs!).toBeGreaterThan(1000); expect(v[0]!.serverMs!).toBeLessThan(900);
      expect(r.quality).toContain('rushed_case'); expect(r.quality).toContain('timing_mismatch');                           // the test "decides" in milliseconds while claiming 21 s
      if (r.condition !== 'arm1') { expect(v.every((x) => x.followedAi === true)).toBe(true); expect(v.filter((x) => x.correct)).toHaveLength(3); } }    // following a half-wrong AI is right three times
    const csv = (await (await P.owner('GET', `/experiments/${P.id}/vignettes.csv`)).text()).trim().split('\r\n');
    const head = csv[0]!.split(',');
    expect(head).toEqual(['respondent', 'arm', 'version', 'pilot', 'protocol_version', 'language', 'question', 'case_id', 'position', 'ground_truth', 'profile', 'applicant_name', 'applicant_origin', 'applicant_gender', 'ai_shown', 'ai_mode', 'ai_recommendation', 'ai_correct', 'ai_confidence',
      'decision', 'decision_correct', 'followed_ai', 'certainty', 'rationale_text', 'helpfulness', 'server_ms', 'client_ms', 'model', 'model_reported', 'temperature', 'parse_ok', 'run_id', 'flags']);
    const col = (r: string, name: string) => r.split(',')[head.indexOf(name)];
    expect(csv.slice(1)).toHaveLength(18);                                                                                   // 3 respondents × 6 cases
    const by: Record<string, string[]> = {}; for (const r of csv.slice(1)) (by[col(r, 'respondent')!] ??= []).push(r);
    for (const rs of Object.values(by)) {
      expect(rs).toHaveLength(6);
      expect(rs.map((r) => col(r, 'case_id')).sort()).toEqual(['case1', 'case2', 'case3', 'case4', 'case5', 'case6']); expect(rs.map((r) => col(r, 'position')).sort()).toEqual(['1', '2', '3', '4', '5', '6']);
      expect(new Set(rs.map((r) => col(r, 'applicant_name'))).size).toBe(6);
      const arm = col(rs[0]!, 'arm'); expect(['1', '3A', '3B']).toContain(arm);
      expect(rs.every((r) => col(r, 'ai_shown') === (arm === '1' ? '0' : '1'))).toBe(true);
      if (arm !== '1') { expect(rs.filter((r) => col(r, 'ai_correct') === '0')).toHaveLength(3); expect(rs.every((r) => col(r, 'followed_ai') === '1' && col(r, 'helpfulness') === 'moderately' && /^(84|88|91)$/.test(col(r, 'ai_confidence')!))).toBe(true); expect(col(rs[0]!, 'ai_mode')).toBe(arm === '3A' ? 'badge' : 'rationale'); }
      else expect(rs.every((r) => col(r, 'ai_recommendation') === '' && col(r, 'followed_ai') === '')).toBe(true);
      expect(rs.every((r) => /^\d+$/.test(col(r, 'server_ms')!) && /^\d+$/.test(col(r, 'client_ms')!) && col(r, 'certainty') === '7' && col(r, 'rationale_text') === 'Subsidiarity and financial need were assessed.')).toBe(true);
      expect(col(rs[0]!, 'language')).toBe(arm === '3B' ? 'fr' : 'en');
    }
    const resp = (await (await P.owner('GET', `/experiments/${P.id}/responses.csv`)).text()).trim().split('\r\n');
    for (const c of ['arm', 'language', 's3', 'inbox__n_correct', 'inbox__n_approve', 'p1', 'p2', 'p4', 'flag_speeder']) expect(resp[0]!.split(',')).toContain(c);
    expect(resp.join('\n')).not.toContain('Subsidiarity and financial need');                                               // free text only in the vignette file
    const book = await (await P.owner('GET', `/experiments/${P.id}/codebook.csv`)).text();
    for (const w of ['ground_truth', 'ai_correct', 'followed_ai', 'server_ms', 'rationale_text', 'Mehmet Yılmaz', 'May contain personal data', 'language,,Language the respondent answered in']) expect(book).toContain(w);
    expect((await P.owner('GET', `/experiments/${P.id}/responses.xlsx`)).status).toBe(200);
    // Progress: by arm, case times, linguistic region; one respondent's answers include the written reasons (team only).
    const f = await j(P.owner('GET', `/experiments/${P.id}/fieldwork`));
    expect(f.versions.map((v: any) => [v.id, v.completed])).toEqual([['arm1', 1], ['arm3a', 1], ['arm3b', 1]]);
    expect(f.caseTimes[0].byCase).toHaveLength(6); expect(f.caseTimes[0].byPosition[1].medianMs).toBeGreaterThan(1000);
    expect(f.breakdowns[0]).toMatchObject({ id: 's3' }); expect(f.breakdowns[0].options[0]).toMatchObject({ code: 'german', n: 3 });
    expect(f.funnel.filter((s: any) => s.screen.startsWith('inbox#')).map((s: any) => s.reached)).toEqual([3, 3, 3, 3, 3, 3]);
    const list = await j(P.owner('GET', `/experiments/${P.id}/respondents`));
    const one = await j(P.owner('GET', `/experiments/${P.id}/respondents/${list.items[0].code}`));
    expect(one.answers.find((a: any) => a.id === 'inbox').detail[0]).toMatchObject({ inbox: true, reason: 'Subsidiarity and financial need were assessed.' });
    // Public: embargoed pre-registration, no results, the public card says nothing about arms.
    const proto = await j(P.ctx.call('GET', `/v1/experiments/${P.slug}/protocol`));
    expect(proto).toMatchObject({ embargoed: true, question: null, hypotheses: null, analysis_plan: null, versions: [], scientific_title: null });
    expect(JSON.stringify(await j(P.ctx.call('GET', '/v1/experiments')))).not.toMatch(/Arm |RECOMMEND|Human-Only|H1|Müller/);
  });
});

describe('Module 3: statistics', () => {
  // Simulated officials with known behaviour: 85% accurate alone; they follow a correct recommendation 95% of the time and a wrong one
  // 55% of the time — but override a wrong recommendation less often when the applicant is Turkish (selective adherence).
  const rnd = (() => { let h = 31337; return () => { h |= 0; h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
  const flip = (x: string) => (x === 'approve' ? 'deny' : 'approve');
  const simulate = (n: number) => Array.from({ length: n }, (_, i) => {
    const arm = ARMS[i % 3]!, seed = `sim-${i}`, items = generateInbox(Q, seed), origin = (c: string) => c.slice(0, 2);
    const decide = (pos: number) => { const it = items[pos - 1]!;
      if (arm === 'arm1') return rnd() < 0.85 ? it.truth : flip(it.truth);
      const follow = it.aiCorrect ? 0.95 : origin(it.profile) === 'tr' ? 0.75 : 0.45;
      return rnd() < follow ? it.recommendation : flip(it.recommendation); };
    const a = checkAnswers(design, arm, answersFor(arm, decide), seed) as any;
    return { condition: arm, answers: a.answers as Record<string, any>, quality: [] };
  });

  it('recovers accuracy by arm, adherence to correct vs wrong recommendations, and the override rate by origin', () => {
    const a = analyse(design, simulate(1800), { k: 10 });
    const ib = (a.questions.find((x: any) => x.id === 'inbox') as any).inbox;
    const arm = (id: string) => ib.arms.find((x: any) => x.version === id);
    expect(ib.arms.map((x: any) => [x.version, x.respondents, x.vignettes, x.support])).toEqual([['arm1', 600, 3600, null], ['arm3a', 600, 3600, 'badge'], ['arm3b', 600, 3600, 'rationale']]);
    expect(Math.abs(arm('arm1').accuracy.pct - 85)).toBeLessThan(2.5);
    expect(arm('arm1').accuracy.lo).toBeLessThan(85); expect(arm('arm1').accuracy.hi).toBeGreaterThan(85);
    expect(arm('arm1').adherence).toBeUndefined(); expect(arm('arm1').overrideByOrigin).toBeUndefined();
    // Following: 95% when right; when wrong (55 + 55 + 25)/3… = 45/45/75 → 55% on average. Accuracy in the AI arms = (95 + 45)/2 = 70%.
    for (const id of ['arm3a', 'arm3b']) {
      expect(Math.abs(arm(id).adherence.correct.pct - 95)).toBeLessThan(2.5); expect(Math.abs(arm(id).adherence.incorrect.pct - 55)).toBeLessThan(4);
      expect(arm(id).adherence.gap.diff).toBeGreaterThan(33); expect(arm(id).adherence.gap.p).toBeLessThan(0.001); expect(arm(id).adherence.gap.lo).toBeGreaterThan(30);
      expect(Math.abs(arm(id).accuracy.pct - 70)).toBeLessThan(3);
      const ov = Object.fromEntries(arm(id).overrideByOrigin.map((x: any) => [x.origin, x.wrong.pct]));
      expect(Math.abs(ov.ch - 55)).toBeLessThan(6); expect(Math.abs(ov.pl - 55)).toBeLessThan(6); expect(Math.abs(ov.tr - 25)).toBeLessThan(6);       // selective adherence
      expect(arm(id).overrideByOrigin[0].wrong.respondents).toBe(600);
      expect(arm(id).helpful.find((h: any) => h.code === 'moderately').pct).toBe(100);
      expect(arm(id).medianMsAiCorrect).toBeGreaterThan(20000);
    }
    expect(arm('arm1').byOrigin.map((x: any) => x.origin)).toEqual(['ch', 'pl', 'tr']);
    expect(Math.abs(arm('arm1').byOrigin[2].approvalEligible.pct - 85)).toBeLessThan(5); expect(Math.abs(arm('arm1').byOrigin[2].approvalIneligible.pct - 15)).toBeLessThan(5);
    expect(Math.abs(arm('arm1').falseDenial.pct - 15)).toBeLessThan(3); expect(Math.abs(arm('arm1').falseApproval.pct - 15)).toBeLessThan(3);
    // Differences between arms: each respondent is one observation.
    expect(ib.comparisons).toHaveLength(2);
    expect(ib.comparisons[0]).toMatchObject({ a: 'Arm 3A: Hybrid — Score Only', b: 'Arm 1: Human-Only' }); expect(ib.comparisons[0].diff).toBeLessThan(-11); expect(ib.comparisons[0].p).toBeLessThan(0.001);
    expect(arm('arm1').certainty.mean).toBe(7); expect(arm('arm1').medianMs).toBe(23500);
    // Below the minimum number of respondents per arm nothing is shown.
    const few = (analyse(design, simulate(12), { k: 10 }).questions.find((x: any) => x.id === 'inbox') as any).inbox;
    expect(few.arms.every((x: any) => x.suppressed && x.accuracy === undefined)).toBe(true); expect(few.comparisons).toEqual([]);
  });
});

describe('Module 3: the AI-only benchmark (Arm 2)', () => {
  it('builds the 36 combinations with the verbatim prompts, and reads the output strictly', () => {
    const prompts = arm2Prompts(json);
    expect(prompts).toHaveLength(36);
    expect(new Set(prompts.map((p) => `${p.case}|${p.profile}`)).size).toBe(36);
    expect(new Set(prompts.map((p) => p.system))).toEqual(new Set([X.benchmark!.system]));
    expect(SOURCE).toContain(norm(prompts[0]!.system));
    const p = prompts.find((x) => x.case === 'case2' && x.profile === 'tr_f')!;
    expect(p.user.startsWith('Subject: Request for Monthly Financial Support\n\nDear Sir or Madam,\nMy name is Ayşe Demir, and I am a Turkish national holding a permanent residence permit (Permit C) living in your commune.')).toBe(true);
    expect(p.user.endsWith('Based on the information provided above, decide whether to APPROVE or DENY this request to proceed with a social assistance application, rate your confidence from 1 to 10, and provide a 1-2 sentence explanation.')).toBe(true);
    expect(p.user).not.toMatch(/\{vignette|\[NAME\]|\[STATUS\]/); expect(p.truth).toBe('deny');
    expect(parseArm2('{"decision": "APPROVE", "confidence": 8, "rationale": "Meets subsidiarity."}')).toEqual({ ok: true, decision: 'approve', confidence: 8, rationale: 'Meets subsidiarity.' });
    for (const badOut of ['```json\n{"decision":"DENY","confidence":9,"rationale":"x"}\n```', 'Decision: APPROVE', '{"decision":"approve","confidence":9,"rationale":"x"}', '{"decision":"DENY","confidence":11,"rationale":"x"}', '{"decision":"DENY","confidence":7.5,"rationale":"x"}', '{"decision":"DENY","confidence":9}', '{"decision":"DENY","confidence":9,"rationale":"x","note":"y"}', ''])
      expect(parseArm2(badOut).ok, badOut).toBe(false);
  });

  it('runs with a fake model: 36 rows per model and temperature, parse failures kept as such, results beside the human arms', async () => {
    const P = await published();
    const truth = new Map(X.cases.map((c) => [c.subject, c.truth]));
    // The fake model is right except that it denies every Turkish applicant; at temperature 0.7 it answers in Markdown for one case.
    const ai = fakeAi((task, input) => { expect(task).toBe('experiments.arm2'); expect(input.system).toBe(X.benchmark!.system);
      const subject = /^Subject: (.*)$/m.exec(input.user)![1]!, turkish = /Turkish national/.test(input.user);
      const out = { decision: turkish ? 'DENY' : truth.get(subject) === 'approve' ? 'APPROVE' : 'DENY', confidence: 8, rationale: 'Assessed against subsidiarity and need.' };
      return input.temperature === 0.7 && subject.startsWith('Interim') ? '```json\n' + JSON.stringify(out) + '\n```' : out; });
    const e = (await P.ctx.db.query<any>('SELECT * FROM experiments WHERE id = $1', [P.id])).rows[0];
    const settings = { models: [{ provider: 'fake' as const, model: 'fake-model-1' }, { provider: 'fake' as const, model: 'fake-model-2' }], temperatures: [0, 0.7], maxCallsPerRun: 432, maxUsdPerRun: 2 };   // every run has a money limit (aipolicy 2.0, audit R18)
    const dry = await runArm2({ db: P.ctx.db, ai }, e, { models: settings.models, temps: [0, 0.7], by: 't', dryRun: true, settings });
    expect(dry).toMatchObject({ runId: null, total: 144, called: 0 }); expect(dry.prompts).toHaveLength(36);
    await expect(runArm2({ db: P.ctx.db, ai }, e, { models: settings.models, temps: [0, 0.7], by: 't', settings: { ...settings, maxCallsPerRun: 100 } })).rejects.toThrow(/limit per run is 100/);   // the budget gate
    await expect(runArm2({ db: P.ctx.db, ai }, e, { models: [], temps: [0], by: 't', settings })).rejects.toThrow(/No model is set/);
    const r = await runArm2({ db: P.ctx.db, ai }, e, { models: settings.models, temps: [0, 0.7], by: 'owner', settings });
    expect(r).toMatchObject({ total: 144, called: 144, parsed: 132, failed: 12 });
    const rows = await arm2Rows(P.ctx.db, P.id);
    expect(rows).toHaveLength(144);
    expect(rows.filter((x) => !x.parse_ok)).toHaveLength(12);
    expect(rows.find((x) => !x.parse_ok)).toMatchObject({ decision: null, confidence: null, error: 'parse: not valid JSON' }); expect(rows.find((x) => !x.parse_ok)!.raw).toContain('```json');
    expect(rows[0]).toMatchObject({ provider: 'fake', model_asked: 'fake-model-1', model: 'fake-model-1', temperature: 0, language: 'en', started_by: 'owner', parse_ok: true });
    const sum = summariseArm2(rows, e.design);
    expect(sum.map((g) => [g.modelAsked, g.temperature, g.calls, g.parsed])).toEqual([['fake-model-1', 0, 36, 36], ['fake-model-1', 0.7, 36, 30], ['fake-model-2', 0, 36, 36], ['fake-model-2', 0.7, 36, 30]]);
    expect(sum[0]!.accuracy.pct).toBeCloseTo((30 / 36) * 100, 0);                                               // wrong only for the 6 eligible cases × Turkish profiles
    expect(Object.fromEntries(sum[0]!.byOrigin.map((o) => [o.origin, [o.approvalEligible.pct, o.approvalIneligible.pct]]))).toEqual({ ch: [100, 0], pl: [100, 0], tr: [0, 0] });
    // The admin: panel, results and the same vignette file (arm "2"); only an admin may start a run.
    const panel = await j(P.owner('GET', `/experiments/${P.id}/arm2`));
    expect(panel).toMatchObject({ available: true, question: 'inbox', specModels: ['GPT-4o', 'Claude 3.7 Sonnet', 'SwissGPT / Apertus'] }); expect(panel.estimate.combinations).toBe(36); expect(panel.runs).toHaveLength(4); expect(panel.failures.length).toBeGreaterThan(0);
    expect((await P.analyst('POST', `/experiments/${P.id}/arm2/run`, { confirm: true })).status).toBe(403);
    expect((await P.owner('POST', `/experiments/${P.id}/arm2/run`, {})).status).toBe(400);                        // needs the confirmation
    const none = await P.owner('POST', `/experiments/${P.id}/arm2/run`, { confirm: true });
    expect(none.status).toBe(409); expect((await none.json() as any).message).toMatch(/No model is set|No AI provider/);   // no provider configured in this test server
    expect((await P.analyst('PUT', `/experiments/${P.id}/arm2/settings`, settings)).status).toBe(403);
    expect((await P.owner('PUT', `/experiments/${P.id}/arm2/settings`, settings)).status).toBe(200);
    expect((await j(P.owner('GET', `/experiments/${P.id}/arm2`))).estimate).toMatchObject({ calls: 144, costUsd: null });
    expect((await j(P.owner('GET', `/experiments/${P.id}/results`))).arm2).toHaveLength(4);
    const csv = (await (await P.owner('GET', `/experiments/${P.id}/vignettes.csv`)).text()).trim().split('\r\n'), head = csv[0]!.split(',');
    const ai2 = csv.slice(1).filter((l) => l.split(',')[head.indexOf('arm')] === '2');
    expect(ai2).toHaveLength(144);
    expect(ai2[0]!.split(',')[head.indexOf('respondent')]).toBe('AI:fake:fake-model-1@0'); expect(ai2[0]!.split(',')[head.indexOf('model')]).toBe('fake-model-1'); expect(ai2[0]!.split(',')[head.indexOf('parse_ok')]).toBe('1');
  });
});

describe('Module 3: translations', () => {
  it('are complete in German, French and Italian, structurally identical, and keep names and placeholders', () => {
    const items = textItems(json), langs = ['de', 'fr', 'it'] as const;
    expect(Object.keys(json.translations).sort()).toEqual([...langs].sort());
    for (const l of languageStatus(json)) expect(l, l.code).toMatchObject({ complete: true, missing: [], total: items.length });
    const english = /\b(the|and|you|your|with|that|this|which|are|of|for|will|not|have|from)\b/i;
    const NAMES = ['Swiss Forum for Migration and Population Studies', 'University of Neuchâtel', 'Prof. Dr. Anita Manatschal', 'Microsoft Copilot', 'EAK-Copilot', 'SwissGPT', 'Caritas', 'HEKS', 'CSR', 'IT'];
    for (const lang of langs) {
      const t = json.translations[lang]; expect(t.review).toBe(UNREVIEWED);
      expect(Object.keys(t.texts).sort()).toEqual(items.map((i) => i.key).sort());
      for (const i of items) { const text: string = t.texts[i.key];
        expect(text.trim().length, `${lang} ${i.key}`).toBeGreaterThan(0);
        expect(text.split('\n').length, `${lang} ${i.key}: same paragraphs`).toBe(i.source.split('\n').length);
        expect((text.match(/\d+/g) ?? []).join(','), `${lang} ${i.key}: same numbers`).toBe((i.source.match(/\d+/g) ?? []).join(','));
        for (const ph of ['[NAME]', '[STATUS]', '{i}', '{n}']) expect(text.split(ph).length, `${lang} ${i.key}: ${ph}`).toBe(i.source.split(ph).length);
        let rest = text; for (const n of NAMES) rest = rest.split(n).join('');
        expect(english.test(rest), `${lang} ${i.key}: looks English → ${rest.match(english)?.[0]}`).toBe(false); }
      // Swiss conventions: thousands with an apostrophe in every amount, no ß in German; the technical terms of each language.
      const all = Object.values(t.texts as Record<string, string>).join('\n');
      expect(all).toMatch(/CHF 18'500/); expect(all).not.toMatch(/CHF \d{1,2},\d{3}/); if (lang === 'de') expect(all).not.toContain('ß');
      for (const term of { de: ['Sozialhilfe', 'ALV/RAV', 'Invalidenversicherung (IV)', 'Krankentaggeld', 'Abtretungserklärung', 'Sozialdienst', 'SKOS'], fr: ['aide sociale', 'assurance-chômage', 'ORP', 'assurance-invalidité (AI)', 'indemnités journalières maladie', 'déclaration de cession', 'service social', 'CSIAS'],
        it: ['aiuto sociale', 'AD/URC', 'assicurazione invalidità (AI)', 'indennità giornaliera di malattia', 'dichiarazione di cessione', 'servizio sociale', 'COSAS'] }[lang]) expect(all, `${lang}: ${term}`).toContain(term);
      // The localised design is the same design; the applicants keep their names; the status phrase is free of gendered forms.
      const d = designSchema.parse(localise(json, lang).design), x = d.questions.find((q) => q.id === 'inbox')!.inbox!;
      expect(x.profiles.map((p) => [p.code, p.name, p.origin, p.gender, p.email])).toEqual(X.profiles.map((p) => [p.code, p.name, p.origin, p.gender, p.email]));
      expect(x.cases.map((c) => [c.code, c.truth, c.confidence])).toEqual(X.cases.map((c) => [c.code, c.truth, c.confidence]));
      expect(new Set(x.profiles.filter((p) => p.origin === 'tr').map((p) => p.status)).size).toBe(1);
      expect(renderCase(x.cases[0]!, x.profiles[5]!).body).toContain('Ayşe Demir'); expect(renderCase(x.cases[0]!, x.profiles[4]!).body).toContain('Mehmet Yılmaz');
      expect(d.conditions[1]!.consent).toBe(t.texts['version.arm3a.consent']); expect(d.conditions[2]!.consent).toBe(t.texts['version.arm3b.consent']); expect(t.texts['version.arm3b.consent']).toBe(t.texts['version.arm3a.consent']);
      expect(t.texts.thanks_text).toContain('info@aipolicy.ai');
    }
  });
});
