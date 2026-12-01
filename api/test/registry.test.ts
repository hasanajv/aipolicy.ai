import { describe, it, expect } from 'vitest';
import { setup, codeReports } from './helpers.js';
import { hashSecret } from '../src/crypto.js';
import { triage, mayContainIdentifiers, normaliseOrg } from '../src/registry/triage.js';
import { v2 } from './report-form.test.js';
import { computePulse } from '../src/registry/pulse.js';
import { runJob } from '../src/worker.js';

const W = { 'x-admin-request': '1' };

async function signedIn(ctx: Awaited<ReturnType<typeof setup>>, role = 'analyst') {
  await ctx.db.query(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ('a@x.org','Ana',$1,$2,false)`, [role, await hashSecret('correct horse battery')]);
  const req = (method: string, path: string, body?: unknown, cookie = '') => ctx.app.request(path, {
    method, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...W }, body: body === undefined ? undefined : JSON.stringify(body) });
  const res = await req('POST', '/admin/api/auth/login', { email: 'a@x.org', password: 'correct horse battery' });
  const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0]!;
  return (method: string, path: string, body?: unknown) => req(method, '/admin/api' + path, body, cookie);
}

describe('triage', () => {
  it('scores serious, ongoing, evidenced harm above a minor one and explains why', () => {
    const minor = triage({ severity: '1', evidence: ['none_yet'] });
    const serious = triage({ severity: '5', harm_types: ['health_safety', 'legal'], ongoing: 'yes', evidence: ['decision_document'], ai_involvement: 'told', comparator: 'yes' }, { wantHelp: true });
    expect(minor).toEqual({ priority: 0, flags: [] });
    expect(serious.priority).toBe(10);
    expect(serious.flags).toEqual(expect.arrayContaining(['safety', 'legal', 'ongoing', 'evidence', 'ai_disclosed', 'comparator', 'wants_help']));
  });
  it('spots identifiers in free text and normalises organisation names', () => {
    expect(mayContainIdentifiers('write to me at jo@example.org')).toBe(true);
    expect(mayContainIdentifiers('call +41 79 123 45 67')).toBe(true);
    expect(mayContainIdentifiers('my IBAN CH93 0076 2011 6238 5295 7')).toBe(true);
    expect(mayContainIdentifiers('I was rejected in 2024 after 3 attempts')).toBe(false);
    expect(normaliseOrg('Example Bank AG')).toBe(normaliseOrg('example-bank'));
  });
});

describe('Registry backend', () => {
  it('stores priority, flags and an organisation key; groups reports about the same organisation', async () => {
    const ctx = await setup({ TRUST_PROXY: '1' });
    let n = 0;
    const send = (o: Record<string, unknown>) => ctx.call('POST', '/v2/reports', v2(o), { 'x-forwarded-for': `10.1.0.${++n}` });
    expect((await send({ answers: { ...v2().answers, severity: '5', harm_types: ['health_safety'], ongoing: 'yes' }, text: { story: 'The triage chatbot sent me home. Call me on +41 79 123 45 67 about it.', org: 'Example Bank AG' } })).status).toBe(201);
    expect((await send({ text: { story: 'Same bank, same automatic rejection of my loan application last month.', org: 'example bank' } })).status).toBe(201);
    const rows = (await ctx.pg.query<any>('SELECT ref, priority, flags, org_key FROM reports ORDER BY priority DESC')).rows;
    expect(rows[0].priority).toBeGreaterThan(rows[1].priority);
    expect(rows[0].flags).toEqual(expect.arrayContaining(['safety', 'ongoing', 'identifiers_in_text']));
    expect(rows[0].org_key).toBe(rows[1].org_key);
    expect(rows[0].org_key).not.toContain('example');

    const admin = await signedIn(ctx);
    const list = await (await admin('GET', '/reports?view=high')).json() as any;
    expect(list.items.map((i: any) => i.ref)).toEqual([rows[0].ref]);
    const views = await (await admin('GET', '/reports/views')).json() as any;
    expect(views).toEqual(expect.objectContaining({ open: 2, triage: 2, high: 1, unassigned: 2 }));
    const full = await (await admin('GET', `/reports/${list.items[0].id}`)).json() as any;
    expect(full.related.sameOrganisation.map((r: any) => r.ref)).toEqual([rows[1].ref]);
    expect(full.sections[0].title).toBe('What happened');
    expect(full.sections.flatMap((s: any) => s.items).find((i: any) => i.id === 'bias_basis').answer).toEqual(['Age', 'Disability']);
    expect(full.text.story).toContain('triage chatbot');
  });

  it('records analyst coding and duplicates, with history', async () => {
    const ctx = await setup({ TRUST_PROXY: '1' });
    await ctx.call('POST', '/v2/reports', v2(), { 'x-forwarded-for': '10.2.0.1' });
    await ctx.call('POST', '/v2/reports', v2(), { 'x-forwarded-for': '10.2.0.2' });
    const admin = await signedIn(ctx);
    const items = (await (await admin('GET', '/reports?view=all&sort=oldest')).json() as any).items;
    const [first, second] = items;
    expect((await admin('PUT', `/reports/${first.id}/coding`, { verification: 'corroborated', aiRole: 'confirmed', frameworks: ['eu_ai_act', 'gdpr_art22'], tags: ['Credit scoring'], summary: 'Loan refused within seconds; lender confirmed automated scoring.' })).status).toBe(200);
    expect((await admin('PUT', `/reports/${first.id}/coding`, { verification: 'certain', aiRole: 'confirmed', frameworks: [], tags: [], summary: '' })).status).toBe(400);
    const coded = await (await admin('GET', `/reports/${first.id}`)).json() as any;
    expect(coded.coding).toEqual(expect.objectContaining({ verification: 'corroborated', aiRole: 'confirmed', tags: ['credit scoring'], summary: expect.stringContaining('automated scoring') }));
    const summary = (await ctx.pg.query<any>('SELECT summary_enc FROM report_coding')).rows[0].summary_enc;
    expect(Buffer.from(summary).toString('latin1')).not.toContain('automated scoring');   // encrypted at rest

    expect((await admin('POST', `/reports/${second.id}/duplicate`, { of: second.ref })).status).toBe(404);     // not itself
    expect((await admin('POST', `/reports/${second.id}/duplicate`, { of: first.ref })).status).toBe(200);
    const dup = await (await admin('GET', `/reports/${second.id}`)).json() as any;
    expect(dup.status).toBe('merged');
    expect(dup.coding.duplicateOf).toBe(first.ref);
    expect(dup.events.at(-1).rationale).toBe(`duplicate of ${first.ref}`);
    expect((await admin('POST', `/reports/${second.id}/duplicate`, { of: 'AIP-NOPE' })).status).toBe(404);
  });

  it('publishes nothing below the threshold, then only consented totals with small groups hidden', async () => {
    const ctx = await setup({ TRUST_PROXY: '1', REGISTRY_PUBLIC_MIN: '12', REGISTRY_CELL_MIN: '5' });
    let n = 0;
    const send = (o: Record<string, unknown> = {}) => ctx.call('POST', '/v2/reports', v2(o), { 'x-forwarded-for': `10.3.${Math.floor(n / 200)}.${++n % 200}` });
    for (let i = 0; i < 11; i++) await send();
    expect(await (await ctx.app.request('/v1/registry/stats')).json()).toEqual(expect.objectContaining({ live: false, threshold: 12 }));
    expect(JSON.stringify(await (await ctx.app.request('/v1/registry/stats')).json())).not.toContain('total');
    await send({ answers: { ...v2().answers, sector: 'health', country: 'KE' } });                                     // a group of one
    await send({ consents: { research: true, publish: false, share: false, quote: false } });                         // no consent to publish
    // received but not yet coded by a reviewer: nothing is counted (owner decision of 1 Dec 2026; migration 371)
    expect(await (await ctx.app.request('/v1/registry/stats')).json()).toEqual(expect.objectContaining({ live: false, threshold: 12 }));
    await codeReports(ctx.db);
    const s = await (await ctx.app.request('/v1/registry/stats')).json() as any;
    expect(s.live).toBe(true);
    expect(s.total).toBe(12);
    const sector = Object.fromEntries(s.breakdowns.sector.map((c: any) => [c.code, c.n]));
    expect(sector.credit).toBe(11);
    expect(sector.health).toBeNull();                                         // fewer than 5: hidden
    expect(s.regions.find((r: any) => r.label === 'Africa').n).toBeNull();
    const body = JSON.stringify(s);
    for (const secret of ['Example Bank', 'rejected within seconds', 'AIP-', 'ref']) expect(body).not.toContain(secret);

    const admin = await signedIn(ctx);
    const preview = await (await admin('GET', '/reports/public-preview')).json() as any;
    expect(preview).toEqual(expect.objectContaining({ total: 12, reportsTotal: 13, reportsConsented: 12 }));
  });

  it('keeps the queue and case file away from roles without Registry access', async () => {
    const ctx = await setup();
    const advisor = await signedIn(ctx, 'advisor');
    for (const p of ['/reports', '/reports/views', '/reports/stats', '/reports/public-preview', '/inbox']) expect((await advisor('GET', p)).status).toBe(403);
  });
});

describe('Registry pulse', () => {
  it('stays empty below the threshold, then publishes only figures backed by enough people', async () => {
    const ctx = await setup({ TRUST_PROXY: '1', REGISTRY_PUBLIC_MIN: '12', REGISTRY_CELL_MIN: '5' });
    let n = 0;
    const send = (o: Record<string, unknown> = {}) => ctx.call('POST', '/v2/reports', v2(o), { 'x-forwarded-for': `10.4.${Math.floor(n / 200)}.${++n % 200}` });
    for (let i = 0; i < 6; i++) await send({ answers: { ...v2().answers, disclosure: 'no', explanation: 'none', ongoing: 'yes' } });
    expect((await computePulse(ctx.db, ctx.cfg)).live).toBe(false);
    for (let i = 0; i < 6; i++) await send({ answers: { ...v2().answers, sector: i < 5 ? 'housing' : 'health', disclosure: 'before', explanation: 'none' } });

    expect((await computePulse(ctx.db, ctx.cfg)).live).toBe(false);   // twelve received, none coded by a reviewer yet
    await codeReports(ctx.db);
    const deps = { db: ctx.db, cfg: ctx.cfg, ai: null, mail: async () => {} };
    expect((await runJob(deps as never, 'pulse'))?.ok).toBe(true);
    const p = await (await ctx.app.request('/v1/registry/pulse')).json() as any;
    expect(p.live).toBe(true);
    expect(p.total).toBe(12);
    expect(p.topSectors).toEqual([{ label: 'Credit & lending', pct: 50 }, { label: 'Housing / rental / tenant screening', pct: 42 }]);   // health (1) hidden
    expect(p.topGround).toEqual({ label: 'Age', pct: 100 });
    const facts = Object.fromEntries(p.facts.map((f: any) => [f.id, f.pct]));
    expect(facts.not_told).toBe(50);
    expect(facts.no_reasons).toBe(100);
    expect(facts.ongoing).toBe(100);
    expect(facts.no_route).toBeUndefined();                 // nobody answered it
    expect(p.newInPeriod).toBe(12);
    expect(p.rising).toBeNull();                            // no previous fortnight to compare with
    expect(JSON.stringify(p)).not.toMatch(/Example Bank|AIP-|rejected within seconds/);
  });

  it('lets Registry staff preview and update it; others cannot', async () => {
    const ctx = await setup();
    const analyst = await signedIn(ctx);
    const view = await (await analyst('GET', '/reports/pulse')).json() as any;
    expect(view.published).toBeNull();
    expect(view.preview.live).toBe(true);                   // the preview ignores the threshold
    expect((await analyst('POST', '/reports/pulse')).status).toBe(200);
    expect(await (await ctx.app.request('/v1/registry/pulse')).json()).toEqual({ live: false });   // still below the public threshold
    const ctx2 = await setup();
    const advisor = await signedIn(ctx2, 'advisor');
    expect((await advisor('POST', '/reports/pulse')).status).toBe(403);
  });
});
