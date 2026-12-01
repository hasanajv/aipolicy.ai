// Duties on the state (S3), package P9: the public API (404 while switched off; published rows only; no approver names;
// CSV safety; iCal validity) and the admin routes (the queue lanes, the diff, the switch). Design §3.7–3.8.
import { describe, it, expect } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import { codedLaw, person, q } from './state-duties-fixture.js';
import { STATE_DUTIES_ROUTES } from '../src/routes/state-duties.js';
import { decideDuties } from '../src/modules/datasets/state-duties/store.js';
import { decideDelivery } from '../src/modules/datasets/state-duties/delivery.js';

const get = async (ctx: any, p: string) => { const r = await ctx.app.request(`/v1/state-duties${p}`); return { status: r.status, type: r.headers.get('content-type') ?? '', text: await r.text() }; };

describe('S3 public API (P9)', () => {
  it('answers 404 on every route while switched off', async () => {
    const ctx = await setup();
    const f = await codedLaw(ctx);
    const who = await person(ctx);
    await decideDuties(ctx.db, [f.id(1)], 'approve', who);
    for (const p of STATE_DUTIES_ROUTES) {
      const r = await get(ctx, p.replace(':id', p.startsWith('/laws') ? f.law : f.id(1)));
      expect(r.status, p).toBe(404);
      expect(JSON.parse(r.text), p).toEqual({ error: 'not_published' });
    }
  });

  it('serves published rows only, with codes, dates and the sources\' words, never a name; CSV and iCal are safe', async () => {
    const ctx = await setup();
    const f = await codedLaw(ctx);
    const who = await person(ctx, 'Ada Reviewer-Person');
    // duty 3 stays a candidate; the record for Germany stays a candidate
    await decideDuties(ctx.db, [f.id(1), f.id(2)], 'approve', who);
    await decideDelivery(ctx.db, [f.delivery['T-1']!, f.delivery['T-3']!, f.delivery['T-4']!], 'approve', who);
    await q(ctx, `UPDATE sd_settings SET public_api = true`);
    // a quotation that a spreadsheet would read as a formula
    await q(ctx, `UPDATE sd_duties SET note = '=HYPERLINK("http://x")' WHERE id = $1`, [f.id(1)]);

    const meta = JSON.parse((await get(ctx, '/meta')).text);
    expect(meta).toMatchObject({ wording: 'draft', duties: 2, units: 4, codebook_version: 1 });
    expect(meta.laws.map((l: any) => l.id)).toEqual([f.law]);
    expect(meta.units_by_status).toMatchObject({ done: 1, no_official_notice_found: 1, not_assessed: 2 });
    expect(meta.limits).toHaveLength(10);
    const law = JSON.parse((await get(ctx, `/laws/${f.law}`)).text);
    expect(law.duties.map((d: any) => d.id)).toEqual([f.id(1), f.id(2)]);
    expect(law.duties[1].units.find((u: any) => u.unit_code === 'FR')).toMatchObject({ status: 'no_official_notice_found', deadline_passed: true, places_searched: [expect.objectContaining({ result: 'nothing_found' })] });
    expect((await get(ctx, `/duties/${f.id(3)}`)).status).toBe(404);   // a candidate duty does not exist publicly
    expect((await get(ctx, '/laws/no-such-law')).status).toBe(404);
    const hist = JSON.parse((await get(ctx, `/duties/${f.id(2)}/history`)).text);
    expect(hist.versions).toEqual([expect.objectContaining({ version_no: 1, change_kind: 'first_coding', approval_basis: 'person_review' })]);
    expect(hist.delivery.map((d: any) => d.unit_code).sort()).toEqual(['FR', 'IT']);
    const dl = JSON.parse((await get(ctx, '/deadlines')).text);
    expect(dl.kind_label).toBe('Duty on the government');
    expect(dl.rows.map((r: any) => [r.unit_code, r.status])).toEqual([['FR', 'no_official_notice_found'], ['DE', 'not_assessed'], ['IT', 'not_assessed'], ['self', 'done']]);
    expect(JSON.parse((await get(ctx, '/deadlines?status=done')).text).rows).toHaveLength(1);
    expect(JSON.parse((await get(ctx, '/deadlines?from=2026-01&to=2026-12')).text).rows.map((r: any) => r.duty_id)).toEqual([f.id(1)]);
    expect((await get(ctx, '/deadlines?status=missed')).status).toBe(400);
    expect((await get(ctx, '/deadlines?from=last-year')).status).toBe(400);
    // nothing internal, no names, anywhere public
    for (const p of ['/meta', `/laws/${f.law}`, `/duties/${f.id(2)}`, `/duties/${f.id(2)}/history`, '/deadlines', '/duties.csv', '/delivery.csv', '/delivery-history.csv', '/searches.csv', '/deadlines.ics']) {
      const r = await get(ctx, p);
      expect(r.status, p).toBe(200);
      expect(r.text, p).not.toMatch(/Ada Reviewer-Person|review_note|approved_by|staff/);
      expect(r.text, p).not.toContain(f.id(3));
    }
    // CSV: the notice on line 1, formula-safe, byte order mark for spreadsheets
    for (const name of ['duties', 'delivery', 'delivery-history', 'searches']) {
      const r = await get(ctx, `/${name}.csv`);
      expect(r.type).toMatch(/text\/csv/);
      const lines = r.text.replace(/^﻿/, '').split('\r\n');
      expect(lines[0], name).toMatch(/^"Information, not legal advice/);
      expect(lines[1], name).toMatch(/^"(duty_id|law)"/);
    }
    expect((await get(ctx, '/duties.csv')).text).toContain(`"'=HYPERLINK(""http://x"")"`);
    expect((await get(ctx, '/delivery.csv')).text.split('\r\n').length).toBe(2 + 4 + 1);   // notice, header, one row per unit, final newline
    // iCal: one all-day event per day-precision due date, CRLF lines of at most 75 octets, labelled as a duty on the government
    const ics = (await get(ctx, '/deadlines.ics'));
    expect(ics.type).toMatch(/text\/calendar/);
    expect(ics.text.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.text.trimEnd().endsWith('END:VCALENDAR')).toBe(true);
    expect(ics.text.match(/BEGIN:VEVENT/g)).toHaveLength(4);
    expect(ics.text).toContain('DTSTART;VALUE=DATE:20250802');
    expect(ics.text).toContain('CATEGORIES:Duty on the government');
    expect(ics.text.split('\r\n').every((l: string) => Buffer.byteLength(l) <= 75)).toBe(true);
    expect(new Set(ics.text.match(/^UID:.*$/gm)).size).toBe(4);
  });
});

describe('S3 admin (P9)', () => {
  it('lists the laws and the queue, shows a diff, and only a Super Administrator switches the public API', async () => {
    const ctx = await setup();
    const f = await codedLaw(ctx);
    const admin = await staffCaller(ctx, 'admin'), owner = await staffCaller(ctx, 'super_admin'), advisor = await staffCaller(ctx, 'advisor');
    expect((await advisor('GET', '/state-duties')).status).toBe(403);
    const ov = await (await admin('GET', '/state-duties')).json();
    expect(ov).toMatchObject({ public_api: false, can: { switch: false, import: true } });
    expect((ov.laws as any[]).find((l: any) => l.law_id === f.law)).toMatchObject({ duties: 3, published: 0 });
    const law = await (await admin('GET', `/state-duties/laws/${f.law}`)).json();
    expect(law.duties).toHaveLength(3);
    expect(law.duties[0]).toMatchObject({ state: 'candidate' });
    // approve through the admin (a person), then switch on as the owner
    expect((await admin('PUT', '/state-duties/public-api', { on: true })).status).toBe(403);
    expect((await owner('PUT', '/state-duties/public-api', { on: true })).status).toBe(409);   // nothing published yet
    const d = await (await admin('POST', '/state-duties/duties/decide', { ids: [f.id(1), f.id(2), f.id(3)], decision: 'approve' })).json();
    expect(d.done).toHaveLength(3);
    const x = await (await admin('POST', '/state-duties/delivery/decide', { ids: Object.values(f.delivery), decision: 'approve' })).json();
    expect(x.done).toHaveLength(5);
    expect((await owner('PUT', '/state-duties/public-api', { on: true })).status).toBe(200);
    expect((await q(ctx, `SELECT public_api FROM sd_settings`)).rows[0].public_api).toBe(true);
    // a person sets a new status with an official source: a candidate version, shown in the diff
    const put = await admin('PUT', `/state-duties/delivery/${f.delivery['T-3']}`, { status: 'done_after_deadline', delivered_on: '2026-11-03', delivered_on_basis: 'stated_in_document', as_of: '2026-12-02',
      evidence: { evidence_url: 'https://gazette.example.fr/decret', evidence_kind: 'official_gazette', evidence_quote: 'Décret n° 2026-1 désignant l\'autorité.', evidence_language: 'fr', evidence_translation: 'Decree No 2026-1 designating the authority.', evidence_retrieved_at: '2026-12-02T10:00:00Z' } });
    expect(put.status).toBe(200);
    const diff = await (await admin('GET', `/state-duties/delivery/${f.delivery['T-3']}/diff`)).json();
    expect(diff.changed).toEqual(expect.arrayContaining(['status', 'delivered_on', 'evidence_url', 'evidence_quote']));
    expect(diff.places_then).toHaveLength(1);
    const queue = await (await admin('GET', '/state-duties/delivery/queue')).json();
    expect(queue.changes).toEqual([expect.objectContaining({ new_status: 'done_after_deadline', unit_code: 'FR' })]);
    expect(queue).toMatchObject({ leads: [], renewals: [], blocked: [] });
    // search places: add one, retire one with a reason (never deleted)
    expect((await admin('POST', '/state-duties/search-places', { id: 'P-TEST-NEW', jurisdiction: 'France', unit_code: 'FR', body: 'Ministère', name: 'News', url: 'https://ministere.example.fr/news', kind: 'government_site', required: false })).status).toBe(201);
    expect((await admin('PUT', '/state-duties/search-places/P-TEST-NEW', { active: false })).status).toBe(400);
    expect((await admin('PUT', '/state-duties/search-places/P-TEST-NEW', { active: false, reason: 'Duplicate of the gazette search.' })).status).toBe(200);
    expect((await q(ctx, `SELECT active FROM sd_search_places WHERE id = 'P-TEST-NEW'`)).rows[0].active).toBe(false);
    const places = await (await admin('GET', '/state-duties/search-places')).json();
    expect(places.places.find((p: any) => p.id === f.places.fr).last_search).toMatchObject({ result: 'nothing_found' });
  });
});
