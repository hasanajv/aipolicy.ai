// Open-ended study languages: any ISO 639-1 language, right-to-left included; the runner's interface strings for
// languages without built-in ones are an interface translation in the database; a language is offered only when the
// study texts and the required interface strings are complete; answers and exports are identical in every language.
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { setup as baseSetup, labGatesOff } from './helpers.js';
// These tests launch studies for other reasons; the ethics gate (on since migration 115, the owner signs) is tested in
// lab-gates.test.ts, so here the gates are as M7.1 left them.
const setup: typeof baseSetup = async (...a) => { const ctx = await baseSetup(...a); await labGatesOff(ctx.db); return ctx; };
import { hashSecret } from '../src/crypto.js';
import { RUNNER_INTERFACE } from '../src/experiments/runner-interface.js';
import { ISO_639_1, isIsoLanguage, textDirection } from '../src/experiments/languages.js';
import { LANGS, RUNNER_LANGS, isLang, languageStatus } from '../src/experiments/i18n.js';
import { STUDY as M2 } from '../src/experiments/studies/module-2-conjoint.js';
import { STUDY as M3 } from '../src/experiments/studies/module-3-inbox.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
const W = { 'x-admin-request': '1' };
async function person(ctx: Ctx, email: string, role = 'analyst') {
  await ctx.db.query('INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,$3,$4,false)', [email, email.split('@')[0], role, await hashSecret('correct horse battery')]);
  const res = await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...W }, body: JSON.stringify({ email, password: 'correct horse battery' }) });
  const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0]!;
  return (method: string, p: string, body?: unknown) => ctx.app.request('/admin/api' + p, { method, headers: { 'content-type': 'application/json', cookie, ...W }, body: body === undefined ? undefined : JSON.stringify(body) });
}
const j = async (r: Response | Promise<Response>) => (await r).json() as Promise<any>;
const SITE = path.resolve(import.meta.dirname, '../../site/src/content');
const DESIGN = {
  conditions: [{ id: 'a', name: 'Version A', intro: 'A short scenario.' }],
  questions: [
    { id: 'fair', type: 'scale', prompt: 'How fair was this decision?', scale: { min: 1, max: 7, minLabel: 'Very unfair', maxLabel: 'Very fair' } },
    { id: 'appeal', type: 'single', prompt: 'Would you appeal?', options: [{ code: 'yes', label: 'Yes' }, { code: 'no', label: 'No' }] },
    { id: 'why', type: 'multi', prompt: 'Why?', required: false, options: [{ code: 'opaque', label: 'No explanation' }, { code: 'bias', label: 'Possible bias' }] },
  ],
};

describe('languages (static data)', () => {
  it('the API copy of the runner interface strings matches the site files', () => {
    const flat = (o: any, p = ''): [string, string][] => Object.entries(o).flatMap(([k, v]): [string, string][] => (k.startsWith('_') ? [] : v && typeof v === 'object' && !Array.isArray(v) ? flat(v, `${p}${k}.`) : typeof v === 'string' ? [[`${p}${k}`, v]] : []));
    const en = Object.fromEntries(flat(JSON.parse(fs.readFileSync(path.join(SITE, 'experiment-runner.json'), 'utf8'))));
    const i18n = JSON.parse(fs.readFileSync(path.join(SITE, 'experiment-runner-i18n.json'), 'utf8'));
    expect(RUNNER_INTERFACE.en).toEqual(en);   // out of date → npm run lab:sync-interface
    expect(RUNNER_INTERFACE.builtIn).toEqual(['en', ...Object.keys(i18n).filter((k) => !k.startsWith('_'))]);
    expect(RUNNER_INTERFACE.required.length).toBeGreaterThan(50);
  });
  it('validates ISO 639-1 codes, keeps the six built-in names, and knows the right-to-left languages', () => {
    expect(Object.keys(ISO_639_1).length).toBeGreaterThanOrEqual(180);
    expect(Object.keys(ISO_639_1).every((k) => /^[a-z]{2}$/.test(k))).toBe(true);
    for (const [k, v] of Object.entries(RUNNER_LANGS)) expect(LANGS[k]).toBe(v);
    expect([isLang('ar'), isLang('es'), isLang('xx'), isLang('EN'), isIsoLanguage('constructor')]).toEqual([true, true, false, false, false]);
    expect(['ar', 'he', 'fa', 'ur', 'de'].map(textDirection)).toEqual(['rtl', 'rtl', 'rtl', 'rtl', 'ltr']);
  });
  it('the prepared studies keep exactly their languages, all built in', () => {
    for (const s of [M2, M3] as any[]) {
      const st = languageStatus(s);
      expect(st.map((l) => l.code)).toEqual(['en', ...Object.keys(s.translations)]);
      expect(st.every((l) => l.interface.builtIn)).toBe(true);
    }
  });
});

describe('a study in a newly added language (Arabic, right to left)', () => {
  it('is offered only when its texts and interface strings are complete; answers and exports keep the same codes', async () => {
    const ctx = await setup();
    const a = await person(ctx, 'ana@x.org'), b = await person(ctx, 'ben@x.org');
    const { id } = await j(a('POST', '/experiments', { title: 'Fairness of automated decisions' }));
    expect((await a('PUT', `/experiments/${id}`, { design: DESIGN, summary: 'A short survey.', question: 'Q?', hypotheses: 'H1.', analysis_plan: 'Plan.', consent_text: 'Anonymous.', thanks_text: 'Thank you.' })).status).toBe(200);

    expect((await a('POST', `/experiments/${id}/languages`, { code: 'xx' })).status).toBe(400);
    expect((await a('POST', `/experiments/${id}/languages`, { code: 'en' })).status).toBe(400);   // the source language
    const added = await j(a('POST', `/experiments/${id}/languages`, { code: 'ar' }));
    expect(added.languages.find((l: any) => l.code === 'ar')).toMatchObject({ name: 'العربية', dir: 'rtl', offer: false, offered: false, interface: { builtIn: false, complete: false } });
    expect((await a('POST', `/experiments/${id}/languages`, { code: 'ar' })).status).toBe(409);

    // Study texts, by hand (nothing is translated automatically).
    const tr = await j(a('GET', `/experiments/${id}/translations/ar`));
    expect((await a('PUT', `/experiments/${id}/translations/ar`, { texts: Object.fromEntries(tr.items.map((i: any) => [i.key, `ع ${i.source}`])) })).status).toBe(200);
    await a('POST', `/experiments/${id}/languages/ar`, { offer: true });
    let st = (await j(a('GET', `/experiments/${id}`))).languages.find((l: any) => l.code === 'ar');
    expect(st).toMatchObject({ complete: true, offer: true, offered: false });                 // the interface strings are still missing
    expect(st.missingInterface.length).toBe(RUNNER_INTERFACE.required.length);
    expect((await j(a('GET', `/experiments/${id}/checks`))).items.find((i: any) => i.id === 'lang:ar').text).toMatch(/interface strings are not complete/);

    // Interface translation: the built-in six cannot be edited here; unknown keys are refused; review needs completeness.
    expect((await a('PUT', '/experiments/interface/de', { texts: { next: 'Weiter' } })).status).toBe(409);
    expect((await a('PUT', '/experiments/interface/ar', { texts: { notAKey: 'x' } })).status).toBe(400);
    expect((await a('PUT', '/experiments/interface/ar', { texts: { next: 'التالي' } })).status).toBe(200);
    expect((await a('POST', '/experiments/interface/ar/review', { reviewed: true })).status).toBe(409);
    const items = (await j(a('GET', '/experiments/interface/ar'))).items as { key: string; english: string; required: boolean }[];
    expect(items.filter((i) => i.required).length).toBe(RUNNER_INTERFACE.required.length);
    const saved = await j(a('PUT', '/experiments/interface/ar', { texts: Object.fromEntries(items.filter((i) => i.required).map((i) => [i.key, `ع ${i.english}`])) }));
    expect(saved.state).toMatchObject({ missing: [], reviewed: false, dir: 'rtl' });
    expect((await j(b('POST', '/experiments/interface/ar/review', { reviewed: true }))).state).toMatchObject({ reviewed: true, reviewed_by: 'ben' });
    st = (await j(a('GET', `/experiments/${id}`))).languages.find((l: any) => l.code === 'ar');
    expect(st).toMatchObject({ offered: true, interface: { complete: true, reviewed: true } });
    // An edit after the review withdraws it.
    expect((await j(a('PUT', '/experiments/interface/ar', { texts: { next: 'التالي ←' } }))).state.reviewed).toBe(false);

    expect((await a('POST', `/experiments/${id}/submit`)).status).toBe(200);
    expect((await b('POST', `/experiments/${id}/approve`)).status).toBe(200);
    expect((await a('POST', `/experiments/${id}/launch`, { mode: 'full' })).status).toBe(200);
    const slug = (await j(a('GET', `/experiments/${id}`))).slug;
    expect((await j(ctx.call('GET', '/v1/experiments'))).items[0].languages).toEqual(['en', 'ar']);

    const s1 = await j(ctx.call('POST', `/v1/experiments/${slug}/start`, {}));
    expect(s1.languages).toEqual([{ code: 'en', name: 'English', dir: 'ltr' }, { code: 'ar', name: 'العربية', dir: 'rtl' }]);
    expect(s1.ui.ar.next).toBe('التالي ←');
    expect(s1.ui.ar.formats.survey).toBe(`ع ${RUNNER_INTERFACE.en['formats.survey']}`);
    expect(s1.ui.en).toBeUndefined();                                                          // built-in languages come from the site
    expect(s1.i18n.ar.questions.find((q: any) => q.id === 'appeal').options.map((o: any) => [o.code, o.label])).toEqual([['yes', 'ع Yes'], ['no', 'ع No']]);
    const s2 = await j(ctx.call('POST', `/v1/experiments/${slug}/start`, {}));
    const answers = { fair: 5, appeal: 'no', why: ['bias'] };
    expect((await ctx.call('POST', `/v1/experiments/${slug}/responses`, { token: s1.token, answers, meta: { durationSec: 300, language: 'ar' } })).status).toBe(201);
    expect((await ctx.call('POST', `/v1/experiments/${slug}/responses`, { token: s2.token, answers, meta: { durationSec: 300, language: 'en' } })).status).toBe(201);

    // The export: identical codes in both languages; only the language column differs.
    const csv = (await (await a('GET', `/experiments/${id}/responses.csv`)).text()).trim().split('\r\n');
    const head = csv[0]!.split(','), rows = csv.slice(1).map((l) => l.split(','));
    const langCol = head.indexOf('language'), drop = new Set(['respondent', 'language', 'code'].map((k) => head.indexOf(k)).filter((i) => i >= 0));
    expect(rows.map((r) => r[langCol]).sort()).toEqual(['ar', 'en']);
    const strip = (r: string[]) => r.filter((_, i) => !drop.has(i) && !/^R-/.test(r[i]!));
    expect(strip(rows[0]!)).toEqual(strip(rows[1]!));
    for (const k of ['fair', 'appeal', 'why__bias']) expect(rows.map((r) => r[head.indexOf(k)])).toEqual(rows.map(() => ({ fair: '5', appeal: 'no', why__bias: '1' } as Record<string, string>)[k]));
    const res = await j(a('GET', `/experiments/${id}/results`));
    expect(res.languagesUsed).toEqual([{ code: 'ar', name: 'العربية' }, { code: 'en', name: 'English' }]);
    const code = (await (await a('GET', `/experiments/${id}/codebook.csv`)).text());
    expect(code).toMatch(/language,.*ar,العربية/);
  });
});
