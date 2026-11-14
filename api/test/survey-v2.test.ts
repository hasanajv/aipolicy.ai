import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { instrument } from '../src/instrument.js';
import { columns } from '../src/routes/research.js';

const TOKEN = 'x'.repeat(40);
export const v2 = (over: Record<string, unknown> = {}) => ({
  instrument: instrument.instrument, instrumentVersion: instrument.version,
  answers: { sector: 'credit', decision_outcome: 'denied', country: 'AT', ai_involvement: 'told', bias_basis: ['age', 'disability'], severity: '4', age: '45_54', gender: 'female', harm_types: ['financial'] },
  text: { story: 'I applied for a loan online and was rejected within seconds, twice.', org: 'Example Bank AG' },
  consents: { research: true, publish: true, share: true, quote: false, contact: false },
  anonymous: true, wantHelp: false,
  meta: { channel: 'web', durationBucketSec: 210, revisits: 1 },
  ...over,
});

describe('survey v2 instrument', () => {
  it('API copy of the codebook matches the site copy exactly', () => {
    const site = new URL('../../site/src/content/survey/report-instrument.v2.json', import.meta.url);
    if (!fs.existsSync(site)) return; // API deployed without the site checkout
    expect(fs.readFileSync(new URL('../instrument/report-instrument.v2.json', import.meta.url), 'utf8')).toBe(fs.readFileSync(site, 'utf8'));
  });
  it('export column names are unique', () => {
    const cols = columns();
    expect(new Set(cols).size).toBe(cols.length);
  });
  it('every option code is unique within its question', () => {
    for (const it of instrument.items) if (it.options) expect(new Set(it.options.map((o) => o.code)).size).toBe(it.options.length);
  });
});

describe('POST /v2/reports', () => {
  it('stores codes, encrypts free text and contact, and keeps legacy columns', async () => {
    const { call, pg } = await setup();
    const res = await call('POST', '/v2/reports', v2({ anonymous: false, contactEmail: 'Person@Example.org', consents: { research: true, publish: false, share: false, quote: false, contact: true } }));
    expect(res.status).toBe(201);
    const row = (await pg.query<Record<string, unknown>>('SELECT * FROM reports')).rows[0]!;
    expect(row.answers).toMatchObject({ sector: 'credit', bias_basis: ['age', 'disability'] });
    expect(row.sector).toBe('Credit & lending');
    expect(row.bias_basis).toEqual(['Age', 'Disability']);
    expect(row.instrument_version).toBe(instrument.version);
    expect(row.consent_text_hash).toMatch(/^[0-9a-f]{16}$/);
    const dump = JSON.stringify(row, (_k, v) => (v instanceof Uint8Array ? Buffer.from(v).toString('latin1') : v));
    expect(dump).not.toContain('person@example.org');
    expect(dump).not.toContain('rejected within seconds');
    expect(dump).not.toContain('Example Bank');
  });

  it('rejects unknown codes, labels instead of codes, and broken logic', async () => {
    const { call } = await setup();
    const bad = async (o: Record<string, unknown>) => (await call('POST', '/v2/reports', v2(o))).status;
    const ans = v2().answers;
    expect(await bad({ answers: { ...ans, sector: 'Credit & lending' } })).toBe(400);
    expect(await bad({ answers: { ...ans, bias_basis: [] } })).toBe(400);
    expect(await bad({ answers: { ...ans, bias_basis: ['age', 'dk'] } })).toBe(400); // exclusive option
    expect(await bad({ answers: { ...ans, severity: '7' } })).toBe(400);
    expect(await bad({ text: { story: 'too short' } })).toBe(400);
    expect(await bad({ consents: { research: false, publish: false, share: true, quote: false, contact: false } })).toBe(400); // share needs research
    expect(await bad({ consents: { research: true, publish: false, share: false, quote: false, contact: true } })).toBe(400); // contact needs email
    expect(await bad({ contactEmail: 'a@b.org' })).toBe(400); // email without a reason to contact
    expect(await bad({ answers: { ...ans, age: 'u18' }, consents: { research: true, publish: false, share: false, quote: true, contact: false } })).toBe(400);
    expect(await bad({ instrumentVersion: '0.9' })).toBe(400);
    expect(await bad({ ip: '1.2.3.4' })).toBe(400);
    expect(await bad({ meta: { channel: 'web', presentationOrder: { bias_basis: ['age'] } } })).toBe(400);
  });

  it('works with lookup and self-service deletion via the v1 endpoints', async () => {
    const { call } = await setup();
    const { referenceId } = await (await call('POST', '/v2/reports', v2())).json() as { referenceId: string };
    expect((await call('POST', '/v1/reports/lookup', { claimCode: referenceId })).status).toBe(200);
    expect((await call('DELETE', '/v1/reports', { claimCode: referenceId })).status).toBe(204);
  });
});

describe('research export', () => {
  it('is disabled without a token and with a wrong token', async () => {
    const { app } = await setup();
    expect((await app.request('/v1/research/export.csv?purpose=x')).status).toBe(404);
    const { app: app2 } = await setup({ RESEARCH_EXPORT_TOKEN: TOKEN });
    expect((await app2.request('/v1/research/export.csv?purpose=x', { headers: { authorization: 'Bearer nope' } })).status).toBe(404);
  });

  it('exports coded, de-identified rows with k-anonymity and consent scoping', async () => {
    const { call: rawCall, app, pg } = await setup({ RESEARCH_EXPORT_TOKEN: TOKEN, TRUST_PROXY: '1' });
    let n = 0; // distinct client per submission so the 5-per-hour rate limit doesn't interfere
    const call = (m: string, p: string, b: unknown) => rawCall(m, p, b, { 'x-forwarded-for': `10.0.0.${++n}` });
    for (let i = 0; i < 6; i++) expect((await call('POST', '/v2/reports', v2({ text: { story: `Report number ${i} about a rejected loan application.` } }))).status).toBe(201);
    await call('POST', '/v2/reports', v2({ answers: { ...v2().answers, country: 'CH', age: '65_plus', gender: 'male' }, consents: { research: true, publish: false, share: false, quote: false, contact: false } }));
    await call('POST', '/v2/reports', v2({ consents: { research: false, publish: false, share: false, quote: false, contact: false } }));
    const get = (q: string) => app.request(`/v1/research/export.csv?${q}`, { headers: { authorization: `Bearer ${TOKEN}` } });
    expect((await get('scope=internal')).status).toBe(400); // purpose is mandatory

    const internal = await (await get('scope=internal&purpose=test')).text();
    const lines = internal.trim().split('\r\n');
    const head = lines[0]!.split(',');
    expect(lines.length - 1).toBe(7); // non-consenting report excluded
    for (const forbidden of ['ref', 'story', 'org', 'contact', 'claim_hash', 'submitted_on']) expect(head).not.toContain(forbidden);
    expect(internal).not.toContain('Example Bank');
    expect(internal).not.toContain('loan application');
    expect(head).toContain('bias_basis__age');
    expect(head).toContain('sector_annex_iii');
    const rows = lines.slice(1).map((l) => Object.fromEntries(l.split(',').map((v, i) => [head[i], v])));
    const lone = rows.find((r) => r.country_region === 'Europe (non-EU)' || r.country === 'region:Europe (non-EU)' || r.k_generalised !== '0');
    expect(lone?.country).not.toBe('CH'); // a unique country × age × gender cell is generalised
    expect(rows.filter((r) => r.country === 'AT')).toHaveLength(6);

    const external = await (await get('scope=external&purpose=test')).text();
    expect(external.trim().split('\r\n').length - 1).toBe(6); // only consent_share
    expect((await pg.query('SELECT count(*)::int AS n FROM research_exports')).rows[0]).toEqual({ n: 2 });
  });

  it('serves a public codebook without draft UI strings', async () => {
    const { app } = await setup();
    const cb = await (await app.request('/v1/research/codebook')).json() as Record<string, unknown>;
    expect(cb.items).toBeDefined();
    expect(cb.ui).toBeUndefined();
    expect(Array.isArray(cb.exportColumns)).toBe(true);
  });
});
