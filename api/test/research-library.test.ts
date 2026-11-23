// The public Research library: /v1/research/outputs, /outputs/:slug, /meta, and the admin publish flow.
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { hashSecret } from '../src/crypto.js';

const W = { 'x-admin-request': '1' };

async function staff(ctx: any, role: string) {
  const email = `${role}@x.org`;
  await ctx.db.query(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,$3,$4,false)`, [email, role === 'admin' ? 'Ada Admin' : role === 'researcher' ? 'Rae Researcher' : 'Eddie Editor', role, await hashSecret('correct horse battery')]);
  const res = await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...W }, body: JSON.stringify({ email, password: 'correct horse battery' }) });
  const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0]!;
  return (method: string, path: string, body?: unknown) => ctx.app.request('/admin/api' + path, { method, headers: { 'content-type': 'application/json', cookie, ...W }, body: body === undefined ? undefined : JSON.stringify(body) });
}

/** Six outputs: three on the website, and one each that must never be: internal, confidential, public but still a draft. */
async function seed(ctx: any) {
  const one = async (sql: string, p: unknown[] = []) => (await ctx.db.query(sql, p)).rows[0].id as string;
  const rec = await one(`INSERT INTO intel_records (kind, subtype, country, title, status, summary, state) VALUES ('legal','law','DE','Algorithmic Transparency Act','adopted','A law.','published') RETURNING id`);
  const hidden = await one(`INSERT INTO intel_records (kind, subtype, country, title, status, summary, state) VALUES ('legal','law','DE','Unverified Draft Ordinance','proposed','Waiting.','awaiting_verification') RETURNING id`);
  const ins = (o: Record<string, unknown>) => {
    const row: Record<string, unknown> = { kind: 'working_paper', peer_review: 'working_paper', status: 'published', classification: 'public', created_by: 'Lea', classified_by: 'Secret Classifier', reviewed_by: 'Secret Reviewer', ...o };
    const k = Object.keys(row);
    return ctx.db.query(`INSERT INTO research_outputs (${k.join(', ')}) VALUES (${k.map((_, i) => `$${i + 1}`).join(', ')})`, k.map((x) => row[x]));
  };
  await ins({ title: 'Hiring audits in practice', slug: 'hiring-audits-in-practice', published_at: '2026-05-02T10:00:00Z', published_on: '2026-05-01', authors: 'A. Author; B. Writer', institution: 'Example University',
    publisher: 'Example Working Paper Series', doi: '10.1234/example.1', url: 'https://example.org/paper', abstract: 'We study audits of hiring systems.', summary: 'A short AI-drafted summary.', ai_summary: true, reviewed_at: '2026-05-02T10:00:00Z',
    key_findings: 'Finding one.\nFinding two.', topic: 'Employment', topics: ['audits', 'employment'], countries: ['DE', 'FR'], related_record_ids: [rec, hidden], updated_note: 'Corrected a date on 3 May 2026.' });
  await ins({ title: 'Open dataset of incident reports', slug: 'open-dataset', published_at: '2025-11-20T10:00:00Z', published_on: '2025-11-20', kind: 'dataset', peer_review: 'not_applicable', status: 'completed', institution: 'Example Institute', topics: ['incidents'] });
  await ins({ title: 'Audit methods compared', slug: 'audit-methods-compared', published_at: '2026-02-10T10:00:00Z', published_on: '2026-02-10', kind: 'publication', peer_review: 'peer_reviewed', topics: ['audits'], countries: ['DE'] });
  await ins({ title: 'Internal memo on audits', slug: 'internal-memo', published_at: '2026-06-01T10:00:00Z', classification: 'internal', topics: ['audits'], summary: 'Internal only.' });
  await ins({ title: 'Confidential partner study', slug: 'confidential-study', published_at: '2026-06-01T10:00:00Z', classification: 'confidential', topics: ['audits'] });
  await ins({ title: 'Public but unfinished draft', slug: 'unfinished-draft', published_at: '2026-06-01T10:00:00Z', status: 'in_progress', topics: ['audits'] });
  await ins({ title: 'Public and finished, not put on the website', topics: ['audits'] });
  return { rec, hidden };
}

describe('Research library: public API', () => {
  it('lists only published, public outputs, newest first, without internal fields', async () => {
    const ctx = await setup();
    await seed(ctx);
    const res = await ctx.call('GET', '/v1/research/outputs');
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toContain('public');
    const body = await res.json() as any;
    expect(body.total).toBe(3);
    expect(body.items.map((i: any) => i.slug)).toEqual(['hiring-audits-in-practice', 'audit-methods-compared', 'open-dataset']);
    const raw = JSON.stringify(body);
    for (const s of ['Internal memo', 'Confidential', 'unfinished', 'not put on the website', 'Secret', 'classif', 'created_by', 'reviewed_by', 'Lea']) expect(raw).not.toContain(s);
    const first = body.items[0];
    expect(first).toMatchObject({ path: '/research/output/?slug=hiring-audits-in-practice', kind: 'working_paper', peerReview: 'working_paper', authors: 'A. Author; B. Writer', publisher: 'Example Working Paper Series', doi: '10.1234/example.1',
      publishedOn: '2026-05-01', year: 2026, topics: ['audits', 'employment'], excerpt: 'We study audits of hiring systems.', excerptIsAiSummary: false });
    expect(first.countries).toEqual([{ code: 'DE', name: 'Germany' }, { code: 'FR', name: 'France' }]);
    // Empty fields stay empty: nothing is invented.
    expect(body.items[2]).toMatchObject({ authors: null, doi: null, publisher: null, url: null, excerpt: null });
  });

  it('never serves a non-public row by slug', async () => {
    const ctx = await setup();
    await seed(ctx);
    for (const slug of ['internal-memo', 'confidential-study', 'unfinished-draft', 'no-such-thing', 'Bad Slug!']) expect((await ctx.call('GET', `/v1/research/outputs/${encodeURIComponent(slug)}`)).status).toBe(404);
  });

  it('filters by q, kind, topic, country, year and institution, and paginates', async () => {
    const ctx = await setup();
    await seed(ctx);
    const slugs = async (qs: string) => ((await (await ctx.call('GET', `/v1/research/outputs?${qs}`)).json()) as any).items.map((i: any) => i.slug);
    expect(await slugs('q=hiring')).toEqual(['hiring-audits-in-practice']);
    expect(await slugs('q=audits')).toEqual(['hiring-audits-in-practice', 'audit-methods-compared']);
    expect(await slugs('q=memo')).toEqual([]);
    expect(await slugs('kind=dataset')).toEqual(['open-dataset']);
    expect(await slugs('topic=audits')).toEqual(['hiring-audits-in-practice', 'audit-methods-compared']);
    expect(await slugs('topic=Employment')).toEqual(['hiring-audits-in-practice']);
    expect(await slugs('country=FR')).toEqual(['hiring-audits-in-practice']);
    expect(await slugs('year=2025')).toEqual(['open-dataset']);
    expect(await slugs('institution=example%20university')).toEqual(['hiring-audits-in-practice']);
    expect(await slugs('topic=audits&country=DE&year=2026&kind=publication')).toEqual(['audit-methods-compared']);
    const page2 = await (await ctx.call('GET', '/v1/research/outputs?limit=2&page=2')).json() as any;
    expect(page2).toMatchObject({ total: 3, page: 2, pageSize: 2 });
    expect(page2.items.map((i: any) => i.slug)).toEqual(['open-dataset']);
    expect((await ctx.call('GET', '/v1/research/outputs?country=germany')).status).toBe(400);
  });

  it('returns the detail with related research and only the published Hub records', async () => {
    const ctx = await setup();
    const { rec } = await seed(ctx);
    const res = await ctx.call('GET', '/v1/research/outputs/hiring-audits-in-practice');
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.output).toMatchObject({ title: 'Hiring audits in practice', abstract: 'We study audits of hiring systems.', summary: 'A short AI-drafted summary.', summaryIsAiAssisted: true, summaryReviewedAt: '2026-05-02T10:00:00.000Z',
      keyFindings: 'Finding one.\nFinding two.', correctionNote: 'Corrected a date on 3 May 2026.', doi: '10.1234/example.1', url: 'https://example.org/paper', peerReview: 'working_paper' });
    expect(body.relatedResearch.map((r: any) => r.slug)).toEqual(['audit-methods-compared']);   // shares "audits"; the internal, confidential and draft rows share it too
    expect(body.relatedRecords).toEqual([{ id: rec, kind: 'legal', title: 'Algorithmic Transparency Act', country: 'DE', countryName: 'Germany', path: `/intelligence-hub/record/?id=${rec}`, institution: null }]);
    const raw = JSON.stringify(body);
    for (const s of ['Secret', 'Unverified Draft', 'Internal memo', 'Confidential', 'classif', 'reviewed_by', 'related_record_ids']) expect(raw).not.toContain(s);
    // A summary that was not AI-drafted is not labelled as one.
    await ctx.db.query(`UPDATE research_outputs SET ai_summary = false WHERE slug = 'hiring-audits-in-practice'`);
    expect(((await (await ctx.call('GET', '/v1/research/outputs/hiring-audits-in-practice')).json()) as any).output).toMatchObject({ summaryIsAiAssisted: false, summaryReviewedAt: null });
  });

  it('reports the available kinds, topics, years and countries with counts', async () => {
    const ctx = await setup();
    await seed(ctx);
    const m = await (await ctx.call('GET', '/v1/research/meta')).json() as any;
    expect(m.total).toBe(3);
    expect(m.kinds).toEqual([{ kind: 'dataset', count: 1 }, { kind: 'publication', count: 1 }, { kind: 'working_paper', count: 1 }]);
    expect(m.topics).toEqual([{ topic: 'audits', count: 2 }, { topic: 'employment', count: 1 }, { topic: 'incidents', count: 1 }]);
    expect(m.years).toEqual([{ year: 2026, count: 2 }, { year: 2025, count: 1 }]);
    expect(m.countries).toEqual([{ code: 'DE', name: 'Germany', count: 2 }, { code: 'FR', name: 'France', count: 1 }]);
    expect(m.institutions).toEqual([{ institution: 'Example Institute', count: 1 }, { institution: 'Example University', count: 1 }]);
  });

  it('answers an empty library honestly and keeps the codebook working', async () => {
    const ctx = await setup();
    expect(await (await ctx.call('GET', '/v1/research/outputs')).json()).toEqual({ total: 0, page: 1, pageSize: 20, items: [] });
    expect(await (await ctx.call('GET', '/v1/research/meta')).json()).toEqual({ total: 0, kinds: [], topics: [], years: [], countries: [], institutions: [] });
    expect((await ctx.call('GET', '/v1/research/codebook')).status).toBe(200);
    expect((await ctx.call('GET', '/v1/research/export.csv')).status).toBe(404);
  });
});

describe('Research library: admin publish flow', () => {
  it('lets a researcher fill the fields but only an admin publish; publishing sets the slug and published_at', async () => {
    const ctx = await setup();
    const { rec } = await seed(ctx);
    // M7.3 (23 Nov 2026): research outputs moved from the Weekly area to Research. Editors no longer manage them; the old
    // Weekly address is gone. The researcher below takes the place the editor had.
    const eddie = await staff(ctx, 'editor'), editor = await staff(ctx, 'researcher'), admin = await staff(ctx, 'admin');
    expect((await eddie('GET', '/research-outputs')).status).toBe(403);
    expect((await eddie('POST', '/research-outputs', { kind: 'report', title: 'Not allowed here' })).status).toBe(403);
    expect((await admin('GET', '/newsletter/research-outputs')).status).toBe(404);
    const created = await editor('POST', '/research-outputs', { kind: 'report', title: 'Fairness in Lending: a First Look!', status: 'published', peer_review: 'not_peer_reviewed', abstract: 'An abstract.', doi: '10.5555/abc.42',
      publisher: 'Example Press', countries: ['DE'], topics: ['Lending', 'credit'], related_record_ids: [rec], ai_summary: true, summary: 'Drafted summary.', updated_note: null });
    expect(created.status).toBe(201);
    const { id } = await created.json() as any;
    expect((await editor('PUT', `/research-outputs/${id}`, { doi: 'not-a-doi' })).status).toBe(400);
    expect((await editor('PUT', `/research-outputs/${id}`, { related_record_ids: ['00000000-0000-4000-8000-000000000000'] })).status).toBe(400);
    expect((await editor('PUT', `/research-outputs/${id}`, { updated_note: 'Corrected a figure.', countries: ['DE', 'AT'] })).status).toBe(200);

    // Not signed in, and not an admin.
    expect((await ctx.app.request(`/admin/api/research-outputs/${id}/publish`, { method: 'POST', headers: { 'content-type': 'application/json', ...W } })).status).toBe(401);
    expect((await editor('POST', `/research-outputs/${id}/publish`)).status).toBe(403);
    expect((await editor('POST', `/research-outputs/${id}/unpublish`)).status).toBe(403);
    // Still Internal: even an admin cannot publish it.
    const refused = await admin('POST', `/research-outputs/${id}/publish`);
    expect(refused.status).toBe(409);
    expect((await refused.json() as any).error).toBe('not_public');
    expect((await editor('PUT', `/research-outputs/${id}`, { classification: 'public' })).status).toBe(403);
    expect((await admin('PUT', `/research-outputs/${id}`, { classification: 'public', status: 'in_progress' })).status).toBe(200);
    expect((await (await admin('POST', `/research-outputs/${id}/publish`)).json() as any).error).toBe('not_ready');
    await admin('PUT', `/research-outputs/${id}`, { status: 'published', summary: 'Write to jane.doe@example.org for the data.' });
    expect((await (await admin('POST', `/research-outputs/${id}/publish`)).json() as any).error).toBe('scan');
    await admin('PUT', `/research-outputs/${id}`, { summary: 'Drafted summary.' });
    expect((await ctx.call('GET', '/v1/research/outputs?topic=lending')).status).toBe(200);
    expect(((await (await ctx.call('GET', '/v1/research/outputs?topic=lending')).json()) as any).total).toBe(0);

    const ok = await admin('POST', `/research-outputs/${id}/publish`);
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ slug: 'fairness-in-lending-a-first-look', path: '/research/output/?slug=fairness-in-lending-a-first-look' });
    const row = (await ctx.db.query<any>(`SELECT slug, published_at, reviewed_by, reviewed_at, topics, countries FROM research_outputs WHERE id = $1`, [id])).rows[0];
    expect(row).toMatchObject({ slug: 'fairness-in-lending-a-first-look', reviewed_by: 'Ada Admin', topics: ['lending', 'credit'], countries: ['DE', 'AT'] });
    expect(row.published_at).toBeTruthy();
    const pub = await (await ctx.call('GET', '/v1/research/outputs/fairness-in-lending-a-first-look')).json() as any;
    expect(pub.output).toMatchObject({ doi: '10.5555/abc.42', publisher: 'Example Press', summaryIsAiAssisted: true, correctionNote: 'Corrected a figure.' });
    expect(pub.relatedRecords.map((r: any) => r.id)).toEqual([rec]);
    expect(JSON.stringify(pub)).not.toContain('Ada Admin');
    const listed = ((await (await admin('GET', '/research-outputs')).json()) as any).items.find((i: any) => i.id === id);
    expect(listed).toMatchObject({ live: true, slug: 'fairness-in-lending-a-first-look' });

    // A second output with the same title gets its own slug.
    const twin = await (await admin('POST', '/research-outputs', { kind: 'report', title: 'Fairness in lending: a first look', status: 'completed', classification: 'public' })).json() as any;
    expect((await (await admin('POST', `/research-outputs/${twin.id}/publish`)).json() as any).slug).toBe('fairness-in-lending-a-first-look-2');

    // Reclassifying hides it at once; unpublishing keeps the slug for a later return.
    await admin('PUT', `/research-outputs/${id}`, { classification: 'internal' });
    expect((await ctx.call('GET', '/v1/research/outputs/fairness-in-lending-a-first-look')).status).toBe(404);
    await admin('PUT', `/research-outputs/${id}`, { classification: 'public' });
    expect((await ctx.call('GET', '/v1/research/outputs/fairness-in-lending-a-first-look')).status).toBe(200);
    expect((await admin('POST', `/research-outputs/${id}/unpublish`)).status).toBe(200);
    expect((await ctx.call('GET', '/v1/research/outputs/fairness-in-lending-a-first-look')).status).toBe(404);
    expect((await ctx.db.query<any>(`SELECT slug, published_at FROM research_outputs WHERE id = $1`, [id])).rows[0]).toEqual({ slug: 'fairness-in-lending-a-first-look', published_at: null });

    const actions = (await ctx.db.query<{ action: string }>(`SELECT action FROM admin_audit ORDER BY id`)).rows.map((r) => r.action);
    for (const a of ['added a research output', 'edited a research output', 'published a research output to the library', 'removed a research output from the library']) expect(actions).toContain(a);
  });
});
