import { describe, it, expect } from 'vitest';
import ExcelJS from 'exceljs';
import { setup } from './helpers.js';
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
    const v1 = s1.token.split('.')[1];
    expect(s1.questions.map((q) => q.id)).toEqual(v1 === 'ai' ? ['fair', 'appeal', 'why', 'aiq'] : ['fair', 'appeal', 'why']);
    expect((await pub(ctx, 'POST', `/v1/experiments/${slug}/responses`, { token: s1.token, answers: { fair: 9, appeal: 'yes' } })).status).toBe(400);
    expect((await pub(ctx, 'POST', `/v1/experiments/${slug}/responses`, { token: s1.token, answers: { appeal: 'yes' } })).status).toBe(400);
    // Choosing your own version by editing the token fails.
    const forged = s1.token.split('.'); forged[1] = v1 === 'ai' ? 'human' : 'ai';
    expect((await pub(ctx, 'POST', `/v1/experiments/${slug}/responses`, { token: forged.join('.'), answers: { fair: 3, appeal: 'yes' } })).status).toBe(400);
    expect((await pub(ctx, 'POST', `/v1/experiments/${slug}/responses`, { token: s1.token, answers: { fair: 3, appeal: 'yes', why: ['opaque', 'bias'] }, meta: { channel: 'app', durationSec: 140 } })).status).toBe(201);
    expect((await pub(ctx, 'POST', `/v1/experiments/${slug}/responses`, { token: s1.token, answers: { fair: 3, appeal: 'yes' } })).status).toBe(409); // once only

    // Balanced assignment: the next respondent gets the other version.
    const s2 = await (await pub(ctx, 'POST', `/v1/experiments/${slug}/start`)).json() as { token: string };
    expect(s2.token.split('.')[1]).not.toBe(v1);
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
    expect(wb.worksheets.map((w) => w.name)).toEqual(['About', 'Responses', 'Summary', 'Codebook', 'Daily', 'Change log']);
    const resp = wb.getWorksheet('Responses')!;
    expect(resp.rowCount).toBe(3);
    expect(JSON.stringify(resp.getSheetValues())).toMatch(/No explanation; Possible bias/);
    expect(wb.getWorksheet('Change log')!.rowCount).toBeGreaterThan(3);
    expect((await a('POST', `/experiments/${id}/close`)).status).toBe(200);
    expect((await pub(ctx, 'POST', `/v1/experiments/${slug}/start`)).status).toBe(404);
    const copy = await (await a('POST', `/experiments/${id}/duplicate`)).json() as { id: string };
    expect(((await (await a('GET', `/experiments/${copy.id}`)).json()) as { status: string }).status).toBe('draft');
  });
});

describe('intelligence hub', () => {
  const gdelt = JSON.stringify({ articles: [{ url: 'https://press.example/ai-law?utm_source=x', title: 'Parliament passes AI law on automated hiring', seendate: new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z'), domain: 'press.example', sourcecountry: 'Germany', language: 'German' }] });
  const fr = JSON.stringify({ results: [{ title: 'Artificial Intelligence Risk Management in Federal Agencies', html_url: 'https://www.federalregister.gov/d/2026-0001', publication_date: new Date().toISOString().slice(0, 10), abstract: 'Guidance on AI risk.', type: 'Notice', agencies: [{ name: 'OMB' }] }] });

  it('crawls the world, queues items for review, and publishes Hub documents', async () => {
    const ctx = await setup({}, { newsFetcher: async (url: string) => new Response(url.includes('gdelt') ? gdelt : fr, { status: 200 }) });
    const ed = await person(ctx, 'ed@x.org', 'editor');
    const an = await person(ctx, 'an@x.org', 'analyst');
    expect((await an('GET', '/hub/found')).status).toBe(403);

    const crawl = await (await ed('POST', '/hub/crawl')).json() as { added: number };
    expect(crawl.added).toBe(2);
    const found = await (await ed('GET', '/hub/found')).json() as { items: { id: string; title: string; kind: string; url: string }[] };
    expect(found.items).toHaveLength(2);
    expect(found.items.find((i) => i.kind === 'gdelt')!.url).toBe('https://press.example/ai-law'); // tracking stripped
    // Nothing collected is public until an editor accepts a story on the News desk.
    expect(((await (await pub(ctx, 'GET', '/v1/news')).json()) as { items: unknown[] }).items).toHaveLength(0);

    const item = found.items.find((i) => i.kind === 'federal_register')!;
    const doc = { title: 'OMB guidance on AI risk management', jurisdiction: 'US', sector: 'Public sector', doc_type: 'Regulatory guidance', stage: 'Published', doc_date: '2026-11', summary: '', source_url: item.url, frameworks: ['NIST AI RMF'], tags: ['federal'] };
    const { id } = await (await ed('POST', '/hub/documents', { ...doc, fromItem: item.id })).json() as { id: string };
    expect(((await (await ed('GET', '/hub/found?review=added')).json()) as { items: unknown[] }).items).toHaveLength(1);
    expect((await ed('POST', `/hub/documents/${id}/publish`, { published: true })).status).toBe(400); // needs a summary first
    await ed('PUT', `/hub/documents/${id}`, { summary: 'US agencies must inventory and risk-assess AI uses.', stage: 'In force', note: 'Took effect' });
    expect((await ed('POST', `/hub/documents/${id}/publish`, { published: true })).status).toBe(200);
    const pubDocs = await (await pub(ctx, 'GET', '/v1/hub/documents?jurisdiction=US')).json() as { items: { stage: string }[]; total: number };
    expect(pubDocs.total).toBe(1);
    expect(pubDocs.items[0]!.stage).toBe('In force');
    const stats = await (await pub(ctx, 'GET', '/v1/hub/stats')).json() as { byStage: { k: string; n: number }[] };
    expect(stats.byStage).toEqual([{ k: 'In force', n: 1 }]);
    const ev = await (await ed('GET', `/hub/documents/${id}`)).json() as { events: { action: string }[] };
    expect(ev.events.map((e) => e.action)).toEqual(['published', 'stage', 'created']);
    expect((await ed('POST', `/hub/found/${found.items.find((i) => i.kind === 'gdelt')!.id}/dismiss`)).status).toBe(200);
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
    expect((await adv('POST', `/engagements/${held.id}/stage`, { stage: 'proposal' })).status).toBe(409);
    const dash = await (await adv('GET', '/dashboard')).json() as { advisory: Record<string, number> };
    expect(dash.advisory).not.toHaveProperty('holds');

    const asBoss = await (await boss('GET', `/engagements/${held.id}`)).json() as { independence: string; independence_note: string };
    expect(asBoss.independence).toBe('held');
    expect(asBoss.independence_note).toContain('Example Insurer AG');
    expect((await adv('POST', `/engagements/${held.id}/independence`, { decision: 'clear', note: 'Different legal entity' })).status).toBe(403);
    expect((await boss('POST', `/engagements/${held.id}/independence`, { decision: 'decline', note: 'Open registry investigation' })).status).toBe(200);
    expect(((await (await adv('GET', `/engagements/${held.id}`)).json()) as { stage: string }).stage).toBe('declined');

    // No client veto: cannot start work until confirmed.
    expect((await adv('POST', `/engagements/${clean.id}/stage`, { stage: 'active' })).status).toBe(409);
    await adv('POST', `/engagements/${clean.id}/no-veto`, { confirmed: true });
    expect((await adv('POST', `/engagements/${clean.id}/stage`, { stage: 'active', step: 'Data audit' })).status).toBe(200);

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
