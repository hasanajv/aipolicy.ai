import { describe, it, expect } from 'vitest';
import { setup, validReport } from './helpers.js';
import { parseClaimCode } from '../src/crypto.js';

describe('reports', () => {
  it('accepts an anonymous report and returns a reference ID once', async () => {
    const { call } = await setup();
    const res = await call('POST', '/v2/reports', validReport());
    expect(res.status).toBe(201);
    const { referenceId, status } = await res.json() as { referenceId: string; status: string };
    expect(status).toBe('received');
    expect(referenceId).toMatch(/^AIP-[0-9A-Z]{6}(-[0-9A-Z]{4}){5}$/);
    expect(parseClaimCode(referenceId.toLowerCase().replace(/-/g, ' '))).not.toBeNull();
  });

  it('never stores the claim secret or the narrative in plaintext', async () => {
    const { call, pg } = await setup();
    const { referenceId } = await (await call('POST', '/v2/reports', validReport())).json() as { referenceId: string };
    const dump = JSON.stringify((await pg.query('SELECT * FROM reports')).rows, (_k, v) =>
      v instanceof Uint8Array ? Buffer.from(v).toString('latin1') : v);
    expect(dump).not.toContain('rejected within minutes');
    expect(dump).not.toContain('Example Employer');
    expect(dump).not.toContain(parseClaimCode(referenceId)!.secret);
    expect(dump).toContain('$argon2id$');
  });

  it('rejects malformed reports and unknown fields', async () => {
    const { call } = await setup();
    const v = validReport();
    expect((await call('POST', '/v2/reports', { ...v, answers: { ...v.answers, severity: '9' } })).status).toBe(400);
    expect((await call('POST', '/v2/reports', validReport({ story: '' }))).status).toBe(400);
    expect((await call('POST', '/v2/reports', { ...v, answers: { ...v.answers, bias_basis: [] } })).status).toBe(400);
    expect((await call('POST', '/v2/reports', { ...v, ip: '1.2.3.4' })).status).toBe(400);
  });

  it('lets the code holder read status, write messages and delete — and nobody else', async () => {
    const { call, db } = await setup();
    const { referenceId } = await (await call('POST', '/v2/reports', validReport())).json() as { referenceId: string };

    const wrong = referenceId.slice(0, -1) + (referenceId.endsWith('A') ? 'B' : 'A');
    expect((await call('POST', '/v1/reports/lookup', { claimCode: wrong })).status).toBe(404);
    expect((await call('POST', '/v1/reports/lookup', { claimCode: 'AIP-NOPE00-AAAA-AAAA-AAAA-AAAA-AAAA' })).status).toBe(404);

    expect((await call('POST', '/v1/reports/messages', { claimCode: referenceId, body: 'I have the rejection letter.' })).status).toBe(201);
    const look = await (await call('POST', '/v1/reports/lookup', { claimCode: referenceId })).json() as { status: string; messages: { from: string; body: string }[] };
    expect(look.status).toBe('received');
    expect(look.messages).toEqual([expect.objectContaining({ from: 'you', body: 'I have the rejection letter.' })]);

    expect((await call('DELETE', '/v1/reports', { claimCode: wrong })).status).toBe(404);
    expect((await call('DELETE', '/v1/reports', { claimCode: referenceId })).status).toBe(204);
    expect((await db.query('SELECT count(*)::int AS n FROM reports')).rows[0]).toEqual({ n: 0 });
    expect((await db.query('SELECT count(*)::int AS n FROM report_messages')).rows[0]).toEqual({ n: 0 });
    expect((await call('POST', '/v1/reports/lookup', { claimCode: referenceId })).status).toBe(404);
  });

  it('rejects a replayed idempotency key', async () => {
    const { call } = await setup();
    const h = { 'idempotency-key': 'abc-123' };
    expect((await call('POST', '/v2/reports', validReport(), h)).status).toBe(201);
    expect((await call('POST', '/v2/reports', validReport(), h)).status).toBe(409);
  });

  it('rate-limits submissions per client without storing the client address', async () => {
    const { call, pg } = await setup();
    const codes = [];
    for (let i = 0; i < 6; i++) codes.push((await call('POST', '/v2/reports', validReport())).status);
    expect(codes).toEqual([201, 201, 201, 201, 201, 429]);
    const keys = JSON.stringify((await pg.query('SELECT * FROM rate_limits')).rows);
    expect(keys).not.toContain('unknown');
  });
});

describe('newsletter', () => {
  it('uses double opt-in and gives the same answer for every address', async () => {
    const { call, sent, db } = await setup();
    const a = await call('POST', '/v1/subscriptions', { email: 'Reader@Example.org', source: 'footer:/about/' });
    expect(a.status).toBe(202);
    expect(sent).toHaveLength(1);
    const token = sent[0]!.text.match(/token=([\w-]+)/)![1]!;
    expect((await db.query(`SELECT status FROM subscriptions`)).rows[0]).toEqual({ status: 'pending' });

    expect((await call('POST', '/v1/subscriptions/confirm', { token })).status).toBe(200);
    expect((await db.query(`SELECT status FROM subscriptions`)).rows[0]).toEqual({ status: 'confirmed' });

    // Already confirmed: same response, no new mail.
    const b = await call('POST', '/v1/subscriptions', { email: 'reader@example.org' });
    expect(b.status).toBe(202);
    expect(await b.json()).toEqual(await (await call('POST', '/v1/subscriptions', { email: 'new@example.org' })).json());
    expect(sent).toHaveLength(2);
  });

  it('unsubscribes in one click and suppresses re-subscription mail', async () => {
    const { call, db, cfg, sent } = await setup();
    await call('POST', '/v1/subscriptions', { email: 'x@example.org' });
    const { unsubscribeToken } = await import('../src/routes/subscriptions.js');
    const unsub = unsubscribeToken(cfg.hashSecret, 'X@example.org');
    expect((await call('POST', `/v1/subscriptions/unsubscribe?token=${unsub}`)).status).toBe(200);
    expect((await db.query('SELECT count(*)::int AS n FROM subscriptions')).rows[0]).toEqual({ n: 0 });
    await call('POST', '/v1/subscriptions', { email: 'x@example.org' });
    expect(sent).toHaveLength(1); // suppressed: no second mail
  });

  it('rejects invalid addresses', async () => {
    const { call } = await setup();
    expect((await call('POST', '/v1/subscriptions', { email: 'not-an-email' })).status).toBe(400);
  });
});

describe('contact', () => {
  it('stores the enquiry and notifies the inbox with reply-to set', async () => {
    const { call, sent, db } = await setup();
    const res = await call('POST', '/v1/contact', { name: 'Ana', email: 'ana@bank.example', organisation: 'Bank', interest: 'Bias audit (Advisory)', message: 'Scoping call?' });
    expect(res.status).toBe(201);
    expect((await db.query('SELECT count(*)::int AS n FROM contact_enquiries')).rows[0]).toEqual({ n: 1 });
    expect(sent[0]).toMatchObject({ to: 'info@aipolicy.ai', headers: { 'Reply-To': 'ana@bank.example' } });
  });

  it('still keeps the enquiry when mail delivery fails', async () => {
    const { db } = await setup();
    const { createApp } = await import('../src/app.js');
    const { loadConfig } = await import('../src/config.js');
    const crypto = await import('node:crypto');
    const cfg = loadConfig({ NODE_ENV: 'test', DATABASE_URL: 'x', HASH_SECRET: crypto.randomBytes(32).toString('base64'), REPORT_ENCRYPTION_KEYS: `1:${crypto.randomBytes(32).toString('base64')}` });
    const app = createApp({ cfg, db, mail: async () => { throw new Error('smtp down'); }, captcha: async () => true });
    const res = await app.request('/v1/contact', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'B', email: 'b@example.org' }) });
    expect(res.status).toBe(201);
    expect((await db.query('SELECT count(*)::int AS n FROM contact_enquiries')).rows[0]).toEqual({ n: 1 });
  });
});

describe('platform', () => {
  it('only allows CORS from the site origin', async () => {
    const { app } = await setup();
    const ok = await app.request('/v1/health', { headers: { origin: 'https://aipolicy.ai' } });
    expect(ok.headers.get('access-control-allow-origin')).toBe('https://aipolicy.ai');
    const bad = await app.request('/v1/health', { headers: { origin: 'https://evil.example' } });
    expect(bad.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('refuses oversized bodies', async () => {
    const { call } = await setup();
    const res = await call('POST', '/v2/reports', validReport({ story: 'x'.repeat(70_000) }));
    expect(res.status).toBe(413);
  });

  it('fails closed when the captcha check fails', async () => {
    const { db, cfg } = await setup();
    const { createApp } = await import('../src/app.js');
    const app = createApp({ cfg, db, mail: async () => {}, captcha: async () => false });
    const res = await app.request('/v2/reports', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(validReport()) });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'captcha_failed' });
  });
});

describe('retention', () => {
  it('redacts expired reports but keeps the coded fields', async () => {
    const { call, db } = await setup();
    await call('POST', '/v2/reports', validReport());
    await db.query(`UPDATE reports SET expires_on = current_date - 1`);
    const { runRetention } = await import('../src/jobs/retention.js');
    const out = await runRetention(db);
    expect(out.reportsRedacted).toBe(1);
    const row = (await db.query<Record<string, unknown>>('SELECT sector, severity, story_enc, org_enc, redacted_at FROM reports')).rows[0]!;
    expect(row.sector).toBe('Hiring & HR / Recruitment');
    expect(row.severity).toBe(4);
    expect(row.story_enc).toBeNull();
    expect(row.org_enc).toBeNull();
    expect(row.redacted_at).not.toBeNull();
  });
});
