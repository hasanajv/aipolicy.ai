// Duties on the state (S3), package P9: the correction route for governments (design §3.6). An organisation's response
// about a delivery record is stored as a request (subject sd_delivery, kind organisation_response) and listed for a
// reviewer; it never changes a status by itself.
import { describe, it, expect } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import { codedLaw, publishAll, q } from './state-duties-fixture.js';

describe('S3 government responses (P9)', () => {
  it('an organisation response alone never changes a status; it is a lead in the admin', async () => {
    const ctx = await setup();
    const f = await codedLaw(ctx);
    const post = (body: Record<string, unknown>) => ctx.app.request('/v1/corrections/requests', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.9' }, body: JSON.stringify(body) });
    const answer = { kind: 'organisation_response', dataset: 'state-duties', record_id: f.delivery['T-3'], organisation: 'Ministère de l\'économie', message: 'The authority was designated by decree in November 2026; see the official journal.',
      source_url: 'https://gazette.example.fr/decret', consent_publish: true };
    // switched off: the dataset takes no requests (nothing is revealed)
    expect((await post(answer)).status).toBe(404);
    await publishAll(ctx, f);
    const meta = await (await ctx.app.request('/v1/corrections/meta')).json();
    expect(meta.datasets).toContain('state-duties');
    const r = await post(answer);
    expect(r.status).toBe(201);
    const ref = (await r.json()).reference;
    expect((await q(ctx, `SELECT kind, subject_type, subject_id, status FROM corr_requests WHERE id = $1`, [ref])).rows[0]).toEqual({ kind: 'organisation_response', subject_type: 'sd_delivery', subject_id: f.delivery['T-3'], status: 'received' });
    // a duty can be the subject too
    expect((await post({ ...answer, record_id: f.id(2) })).status).toBe(201);
    // the status, the record and its versions are untouched
    expect((await q(ctx, `SELECT status, version, as_of::text AS as_of FROM sd_delivery WHERE id = $1`, [f.delivery['T-3']])).rows[0]).toEqual({ status: 'no_official_notice_found', version: 1, as_of: '2026-12-01' });
    expect((await q(ctx, `SELECT count(*)::int AS n FROM sd_delivery_versions WHERE delivery_id = $1`, [f.delivery['T-3']])).rows[0].n).toBe(1);
    // the reviewer sees it as a lead, beside the record's current status
    const admin = await staffCaller(ctx, 'admin');
    const list = await (await admin('GET', '/state-duties/responses')).json();
    expect(list.responses.find((x: any) => x.id === ref)).toMatchObject({ subject_type: 'sd_delivery', current_status: 'no_official_notice_found', status: 'received' });
    expect(list.rule).toMatch(/lead/);
  });
});
