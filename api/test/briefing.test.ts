import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { hashSecret, hmac } from '../src/crypto.js';
import { fakeAi } from '../src/ai/llm.js';
import { unsubscribeToken } from '../src/routes/subscriptions.js';
import { lastWeek } from '../src/briefing/briefing.js';

const W = { 'x-admin-request': '1' };
type Ctx = Awaited<ReturnType<typeof setup>>;

async function login(ctx: Ctx, email: string, role: string) {
  await ctx.db.query(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,$3,$4,false)`, [email, role + ' person', role, await hashSecret('correct horse battery')]);
  const res = await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...W }, body: JSON.stringify({ email, password: 'correct horse battery' }) });
  const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0]!;
  return (method: string, path: string, body?: unknown) => ctx.app.request('/admin/api' + path, { method, headers: { 'content-type': 'application/json', cookie, ...W }, body: body === undefined ? undefined : JSON.stringify(body) });
}

async function subscriber(ctx: Ctx, email: string, status: 'pending' | 'confirmed') {
  const h = hmac(ctx.cfg.hashSecret, `email|${email}`);
  const unsub = hmac(ctx.cfg.hashSecret, `token|${unsubscribeToken(ctx.cfg.hashSecret, email)}`);
  await ctx.db.query(`INSERT INTO subscriptions (email, email_hash, status, unsub_token_hash) VALUES ($1,$2,$3,$4)`, [email, h, status, unsub]);
}

const week = lastWeek();
const mid = new Date(week.start + 'T12:00:00Z'); mid.setUTCDate(mid.getUTCDate() + 2);

// The fake model cites the one story (N1) correctly, invents a citation (N9) and a number (73) in a second paragraph.
const ai = fakeAi((_task, input) => ({
  title: 'First AI Act fine; Example Corp to appeal',
  summary: [{ text: 'The European Commission fined Example Corp €35 million over a hiring algorithm.', cites: [input.N[0].id] }],
  sections: [{ heading: 'Enforcement', intro: null, paragraphs: [
    { text: 'The fine is the first reported under the AI Act in our sources.', cites: ['N1'] },
    { text: 'Regulators in 73 countries are watching.', cites: ['N9'] },
  ] }],
  watch: [],
}));

describe('weekly briefing', () => {
  it('drafts from published material, flags what it cannot support, and sends only after an admin approves', async () => {
    const sent: any[] = [];
    const ctx = await setup({ PUBLIC_API_URL: 'https://api.aipolicy.ai' }, { ai, mail: async (m) => { sent.push(m); } });
    await ctx.db.query(`INSERT INTO news_stories (status, headline, dek, why_it_matters, kind, jurisdictions, significance, published_at)
      VALUES ('published','Commission fines Example Corp €35 million under the AI Act','The European Commission fined Example Corp over a hiring algorithm.','First fine.','enforcement','{EU}',4,$1),
             ('proposed','Unreviewed story must not appear','x','x','enforcement','{EU}',5,$1)`, [mid.toISOString()]);
    await subscriber(ctx, 'a@example.org', 'confirmed');
    await subscriber(ctx, 'b@example.org', 'confirmed');
    await subscriber(ctx, 'pending@example.org', 'pending');

    const ed = await login(ctx, 'ed@x.org', 'editor');
    const admin = await login(ctx, 'boss@x.org', 'admin');

    const g = await ed('POST', '/briefings/generate', {});
    expect(g.status).toBe(201);
    const { id, grounding } = await g.json() as { id: string; grounding: { ok: boolean; issues: string[] } };
    expect(grounding.ok).toBe(false);
    expect(grounding.issues.join(' ')).toMatch(/not in the data pack: N9/);
    expect(grounding.issues.join(' ')).toMatch(/Numbers not in the data pack: 73/);

    const detail = await (await ed('GET', `/briefings/${id}`)).json() as any;
    expect(detail.data_pack.N).toHaveLength(1);                       // only the published story
    expect(detail.preview).toContain('Commission fines Example Corp');

    // An editor cannot approve or send; nothing can be sent before approval.
    expect((await ed('POST', `/briefings/${id}/approve`)).status).toBe(403);
    expect((await admin('POST', `/briefings/${id}/send?wait=1`)).status).toBe(409);
    expect(sent).toHaveLength(0);

    // The editor fixes the draft; grounding is re-checked.
    const fixed = { ...detail.content, sections: [{ heading: 'Enforcement', intro: null, paragraphs: [detail.content.sections[0].paragraphs[0]] }] };
    const put = await (await ed('PUT', `/briefings/${id}`, { content: fixed })).json() as any;
    expect(put.grounding.ok).toBe(true);

    expect((await admin('POST', `/briefings/${id}/approve`)).status).toBe(200);
    expect((await ed('PUT', `/briefings/${id}`, { content: fixed })).status).toBe(409);   // locked once approved

    expect((await admin('POST', `/briefings/${id}/send?wait=1`)).status).toBe(202);
    expect(sent.map((m) => m.to).sort()).toEqual(['a@example.org', 'b@example.org']);
    expect(sent[0].headers['List-Unsubscribe']).toMatch(/^<https:\/\/api\.aipolicy\.ai\/v1\/subscriptions\/unsubscribe\?token=/);
    expect(sent[0].html).toContain('/newsletter/unsubscribe/?token=');
    const after = await (await admin('GET', `/briefings/${id}`)).json() as any;
    expect(after).toEqual(expect.objectContaining({ status: 'sent', recipients: 2, failures: 0 }));

    // One-click unsubscribe from the header works.
    const link = sent.find((m) => m.to === 'a@example.org').headers['List-Unsubscribe'].slice(1, -1).replace('https://api.aipolicy.ai', '');
    expect((await ctx.app.request(link, { method: 'POST' })).status).toBe(200);
    expect((await ctx.db.query(`SELECT 1 FROM subscriptions WHERE email = 'a@example.org'`)).rows).toHaveLength(0);
  });

  it('resumes after a failed delivery without sending twice', async () => {
    let fail = true;
    const sent: string[] = [];
    const ctx = await setup({}, { ai, mail: async (m) => { if (m.to === 'b@example.org' && fail) throw new Error('smtp down'); sent.push(m.to); } });
    await ctx.db.query(`INSERT INTO news_stories (status, headline, dek, kind, published_at) VALUES ('published','Story','Dek','enforcement',$1)`, [mid.toISOString()]);
    await subscriber(ctx, 'a@example.org', 'confirmed');
    await subscriber(ctx, 'b@example.org', 'confirmed');
    const admin = await login(ctx, 'boss@x.org', 'admin');
    const { id } = await (await admin('POST', '/briefings/generate', {})).json() as { id: string };
    await admin('POST', `/briefings/${id}/approve`);
    await admin('POST', `/briefings/${id}/send?wait=1`);
    expect(await (await admin('GET', `/briefings/${id}`)).json()).toEqual(expect.objectContaining({ status: 'sending', recipients: 1, failures: 1 }));
    fail = false;
    await admin('POST', `/briefings/${id}/send?wait=1`);
    expect(sent).toEqual(['a@example.org', 'b@example.org']);
    expect(await (await admin('GET', `/briefings/${id}`)).json()).toEqual(expect.objectContaining({ status: 'sent', recipients: 2, failures: 0 }));
  });
});
