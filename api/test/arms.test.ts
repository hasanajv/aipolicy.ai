import { describe, it, expect } from 'vitest';
import ExcelJS from 'exceljs';
import { armOfToken } from '../src/experiments/token.js';
import { setup as baseSetup, labGatesOff } from './helpers.js';
// These tests launch studies for other reasons; the ethics gate (on since migration 115, the owner signs) is tested in
// lab-gates.test.ts, so here the gates are as M7.1 left them.
const setup: typeof baseSetup = async (...a) => { const ctx = await baseSetup(...a); await labGatesOff(ctx.db); return ctx; };
import { hashSecret } from '../src/crypto.js';
import { sameOrg, normaliseOrg } from '../src/admin/advisory.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
const W = { 'x-admin-request': '1' };

async function person(ctx: Ctx, email: string, role: 'admin' | 'analyst' | 'editor' | 'advisor') {
  await ctx.db.query('INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,$3,$4,false)', [email, email.split('@')[0], role, await hashSecret('correct horse battery')]);
  const res = await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...W }, body: JSON.stringify({ email, password: 'correct horse battery' }) });
  const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0]!;
  return (method: string, path: string, body?: unknown) => ctx.app.request('/admin/api' + path, {
    method, headers: { 'content-type': 'application/json', cookie, ...W }, body: body === undefined ? undefined : JSON.stringify(body) });
}
const pub = (ctx: Ctx, method: string, path: string, body?: unknown) => ctx.call(method, path, body);

const DESIGN = {
  conditions: [
    { id: 'human', name: 'A person decided', intro: 'A loan officer reviewed Sam’s application and declined it.' },
    { id: 'ai', name: 'An AI system decided', intro: 'An automated system reviewed Sam’s application and declined it.' },
  ],
  questions: [
    { id: 'fair', type: 'scale', prompt: 'How fair was this decision?', scale: { min: 1, max: 7, minLabel: 'Very unfair', maxLabel: 'Very fair' } },
    { id: 'appeal', type: 'single', prompt: 'Would you appeal?', options: [{ code: 'yes', label: 'Yes' }, { code: 'no', label: 'No' }] },
    { id: 'why', type: 'multi', prompt: 'Why?', required: false, options: [{ code: 'opaque', label: 'No explanation' }, { code: 'bias', label: 'Possible bias' }, { code: 'other', label: 'Other' }] },
    { id: 'aiq', type: 'text', prompt: 'What would make an AI decision acceptable?', required: false, conditions: ['ai'] },
  ],
};

describe('experiments', () => {
  it('runs the whole study lifecycle with pre-registration and a second approver', async () => {
    const ctx = await setup();
    const a = await person(ctx, 'ana@x.org', 'analyst');
    const b = await person(ctx, 'ben@x.org', 'analyst');
    const editor = await person(ctx, 'ed@x.org', 'editor');
    expect((await editor('GET', '/experiments')).status).toBe(403);

    const { id } = await (await a('POST', '/experiments', { title: 'Who decided? Fairness of human vs automated loan decisions' })).json() as { id: string };
    expect((await a('PUT', `/experiments/${id}`, { design: { conditions: [], questions: [] } })).status).toBe(400);
    expect((await a('PUT', `/experiments/${id}`, { design: DESIGN })).status).toBe(200);
    const inc = await (await a('POST', `/experiments/${id}/submit`)).json() as { error: string; missing: string[] };
    expect(inc.error).toBe('incomplete');
    expect(inc.missing).toContain('The research question');

    await a('PUT', `/experiments/${id}`, { summary: 'A 3-minute survey about automated decisions.', question: 'Do people judge identical decisions as less fair when an AI made them?',
      hypotheses: 'H1: fairness ratings are lower in the AI version.', analysis_plan: 'Two-sided Welch t-test on the 1–7 rating, alpha 0.05.', consent_text: 'Anonymous. You can stop at any time.', target_n: 400 });
    expect((await a('POST', `/experiments/${id}/submit`)).status).toBe(200);
    expect((await a('PUT', `/experiments/${id}`, { target_n: 10 })).status).toBe(409);       // locked while in review
    expect((await a('POST', `/experiments/${id}/approve`)).status).toBe(403);                // four-eyes rule
    expect((await b('POST', `/experiments/${id}/approve`)).status).toBe(200);
    const detail = await (await a('GET', `/experiments/${id}`)).json() as { prereg_hash: string; fingerprintOk: boolean; approved_by: string };
    expect(detail.prereg_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(detail).toEqual(expect.objectContaining({ fingerprintOk: true, approved_by: 'ben' }));

    expect((await pub(ctx, 'GET', '/v1/experiments')).status).toBe(200);
    expect(((await (await pub(ctx, 'GET', '/v1/experiments')).json()) as { items: unknown[] }).items).toHaveLength(0); // not live yet
    expect((await a('POST', `/experiments/${id}/launch`)).status).toBe(200);
    const list = await (await pub(ctx, 'GET', '/v1/experiments')).json() as { items: { slug: string }[] };
    const slug = list.items[0]!.slug;

    // First respondent.
    const s1 = await (await pub(ctx, 'POST', `/v1/experiments/${slug}/start`)).json() as { token: string; intro: string; questions: { id: string }[] };
    const v1 = armOfToken(ctx.cfg.hashSecret, s1.token, ['ai', 'human']);   // the token carries an opaque code (QA F19)
    expect(s1.token.split('.')[1]).not.toMatch(/^(ai|human)$/);
    expect(s1.questions.map((q) => q.id)).toEqual(v1 === 'ai' ? ['fair', 'appeal', 'why', 'aiq'] : ['fair', 'appeal', 'why']);
    expect((await pub(ctx, 'POST', `/v1/experiments/${slug}/responses`, { token: s1.token, answers: { fair: 9, appeal: 'yes' } })).status).toBe(400);
    expect((await pub(ctx, 'POST', `/v1/experiments/${slug}/responses`, { token: s1.token, answers: { appeal: 'yes' } })).status).toBe(400);
    // Choosing your own version by editing the token fails.
    const forged = s1.token.split('.'); forged[1] = v1 === 'ai' ? 'human' : 'ai';
    expect((await pub(ctx, 'POST', `/v1/experiments/${slug}/responses`, { token: forged.join('.'), answers: { fair: 3, appeal: 'yes' } })).status).toBe(400);
    // QA F19: the token names no version in plain text; an old-style token (plain id, correctly signed) still works.
    expect(s1.token).not.toMatch(/\.(ai|human)\./);
    const { hmac } = await import('../src/crypto.js');
    const p = s1.token.split('.'); p[1] = v1!; const legacy = p.slice(0, 5).join('.');
    const old = `${legacy}.${hmac(ctx.cfg.hashSecret, `experiment-token|${legacy}`)}`;
    const oldRes = await pub(ctx, 'POST', `/v1/experiments/${slug}/responses`, { token: old, answers: { fair: 9, appeal: 'yes' } });
    expect(((await oldRes.json()) as any).error).toBe('invalid_answers');   // the token is accepted and read as its version; only the answers (9 is out of range) are refused
    expect((await pub(ctx, 'POST', `/v1/experiments/${slug}/responses`, { token: s1.token, answers: { fair: 3, appeal: 'yes', why: ['opaque', 'bias'] }, meta: { channel: 'app', durationSec: 140 } })).status).toBe(201);
    expect((await pub(ctx, 'POST', `/v1/experiments/${slug}/responses`, { token: s1.token, answers: { fair: 3, appeal: 'yes' } })).status).toBe(409); // once only

    // Balanced assignment: the next respondent gets the other version.
    const s2 = await (await pub(ctx, 'POST', `/v1/experiments/${slug}/start`)).json() as { token: string };
    expect(armOfToken(ctx.cfg.hashSecret, s2.token, ['ai', 'human'])).not.toBe(v1);
    await pub(ctx, 'POST', `/v1/experiments/${slug}/responses`, { token: s2.token, answers: { fair: 6, appeal: 'no' } });

    const r = await (await a('GET', `/experiments/${id}/results`)).json() as { total: number; versions: { n: number }[]; questions: { id: string; perVersion: { mean?: number }[] }[] };
    expect(r.total).toBe(2);
    expect(r.versions.map((v) => v.n)).toEqual([1, 1]);
    expect(r.questions.find((q) => q.id === 'fair')!.perVersion.map((p) => p.mean).sort()).toEqual([3, 6]);
    const csv = await (await a('GET', `/experiments/${id}/responses.csv`)).text();
    expect(csv.split('\r\n')[0]).toContain('why__opaque');
    // Excel: answers as labels, a summary per version, the codebook and the history.
    const xr = await a('GET', `/experiments/${id}/responses.xlsx`);
    expect(xr.headers.get('content-type')).toContain('spreadsheetml');
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(Buffer.from(await xr.arrayBuffer()) as never);
    expect(wb.worksheets.map((w) => w.name)).toEqual(['About', 'Respondents', 'Summary', 'Codebook', 'Change log']);
    const resp = wb.getWorksheet('Respondents')!;
    expect(resp.rowCount).toBe(3);
    expect(JSON.stringify(resp.getSheetValues())).toMatch(/No explanation; Possible bias/);
    expect(wb.getWorksheet('Change log')!.rowCount).toBeGreaterThan(3);
    expect((await a('POST', `/experiments/${id}/close`)).status).toBe(200);
    expect((await pub(ctx, 'POST', `/v1/experiments/${slug}/start`)).status).toBe(404);
    const copy = await (await a('POST', `/experiments/${id}/duplicate`)).json() as { id: string };
    expect(((await (await a('GET', `/experiments/${copy.id}`)).json()) as { status: string }).status).toBe('draft');
  });
});

describe('advisory and the firewall', () => {
  it('matches organisation names regardless of legal form and accents', () => {
    expect(normaliseOrg('Exämple Insurer AG')).toBe('example insurer');
    expect(sameOrg('Example Insurer', 'EXAMPLE INSURER AG')).toBe(true);
    expect(sameOrg('Example Insurer Holding GmbH', 'Example Insurer')).toBe(true);
    expect(sameOrg('Acme', 'Acmeco Ltd')).toBe(false);
    expect(sameOrg('AB', 'AB Foods')).toBe(false);
  });

  it('holds engagements with organisations under investigation, without telling the advisor why', async () => {
    const ctx = await setup();
    const boss = await person(ctx, 'boss@x.org', 'admin');
    const an = await person(ctx, 'an@x.org', 'analyst');
    const adv = await person(ctx, 'adv@x.org', 'advisor');
    // Role separation.
    expect((await adv('GET', '/reports')).status).toBe(403);
    expect((await adv('GET', '/firewall')).status).toBe(403);
    expect((await adv('GET', '/experiments')).status).toBe(403);
    expect((await an('GET', '/engagements')).status).toBe(403);

    await an('POST', '/firewall', { organisation: 'Example Insurer AG', aliases: ['ExIns'], reason: 'registry_investigation', note: 'Pricing model reports' });
    const held = await (await adv('POST', '/engagements', { client_org: 'Example Insurer', service: 'Bias audit' })).json() as { id: string };
    const clean = await (await adv('POST', '/engagements', { client_org: 'Other Bank SA', service: 'Bias audit' })).json() as { id: string };

    const seen = await (await adv('GET', `/engagements/${held.id}`)).json() as Record<string, unknown>;
    expect(seen.independence).toBe('review');
    expect(seen).not.toHaveProperty('independence_note');
    expect(JSON.stringify(seen)).not.toContain('Registry investigation');
    expect(((await (await adv('GET', `/engagements/${clean.id}`)).json()) as { independence: string }).independence).toBe('clear');
    // Lifecycle (M7.4): the held engagement cannot get past the conflict check.
    expect((await adv('POST', `/engagements/${held.id}/stage`, { stage: 'screening' })).status).toBe(200);
    expect((await adv('POST', `/engagements/${held.id}/stage`, { stage: 'conflict_check', note: 'Deployer asking for a bias audit' })).status).toBe(200);
    expect((await adv('POST', `/engagements/${held.id}/stage`, { stage: 'scoping' })).status).toBe(409);
    const dash = await (await adv('GET', '/dashboard')).json() as { advisory: Record<string, number> };
    expect(dash.advisory).not.toHaveProperty('holds');

    const asBoss = await (await boss('GET', `/engagements/${held.id}`)).json() as { independence: string; independence_note: string };
    expect(asBoss.independence).toBe('held');
    expect(asBoss.independence_note).toContain('Example Insurer AG');
    expect((await adv('POST', `/engagements/${held.id}/independence`, { decision: 'clear', note: 'Different legal entity' })).status).toBe(403);
    expect((await boss('POST', `/engagements/${held.id}/independence`, { decision: 'decline', note: 'Open registry investigation' })).status).toBe(200);
    expect(((await (await adv('GET', `/engagements/${held.id}`)).json()) as { stage: string }).stage).toBe('declined');

    // No client veto: cannot start work until confirmed (the approval into ENGAGEMENT is refused without it).
    for (const [stage, note] of [['screening'], ['conflict_check', 'Deployer asking for a bias audit'], ['scoping'], ['proposal'], ['approval']]) {
      expect((await adv('POST', `/engagements/${clean.id}/stage`, { stage, ...(note ? { note } : {}) })).status).toBe(200);
    }
    expect((await boss('POST', `/engagements/${clean.id}/approval`, { decision: 'approve', reason: 'Scope and fee agreed' })).status).toBe(409);
    await adv('POST', `/engagements/${clean.id}/no-veto`, { confirmed: true });
    expect((await boss('POST', `/engagements/${clean.id}/approval`, { decision: 'approve', reason: 'Scope and fee agreed' })).status).toBe(200);
    expect((await adv('POST', `/engagements/${clean.id}/stage`, { stage: 'delivery', step: 'Data audit' })).status).toBe(200);

    // A new firewall entry puts an already running engagement on hold.
    const added = await (await an('POST', '/firewall', { organisation: 'Other Bank', reason: 'research_study' })).json() as { holds: number };
    expect(added.holds).toBe(1);
    expect(((await (await adv('GET', `/engagements/${clean.id}`)).json()) as { independence: string }).independence).toBe('review');
  });

  it('routes advisory enquiries to advisors and keeps them from analysts', async () => {
    const ctx = await setup();
    await pub(ctx, 'POST', '/v1/contact', { name: 'Client Person', email: 'c@example.org', interest: 'Bias audit (Advisory)', message: 'We need an audit of our model.' });
    await pub(ctx, 'POST', '/v1/contact', { name: 'Researcher', email: 'r@example.org', interest: 'Research collaboration', message: 'Can we work together?' });
    const adv = await person(ctx, 'adv@x.org', 'advisor');
    const an = await person(ctx, 'an@x.org', 'analyst');
    const forAdv = await (await adv('GET', '/enquiries')).json() as { items: { id: number; name: string }[] };
    const forAn = await (await an('GET', '/enquiries')).json() as { items: { id: number; name: string }[] };
    expect(forAdv.items.map((e) => e.name)).toEqual(['Client Person']);
    expect(forAn.items.map((e) => e.name)).toEqual(['Researcher']);
    expect((await an('POST', `/enquiries/${forAdv.items[0]!.id}`, { done: true })).status).toBe(404);
  });
});
