// Research → Drafts (owner, 25 Nov 2026: "the Research in the admin panel should give me the option to produce or upload
// a paper or report draft"; admin/research-drafts.ts, migration 261; docs/ADMIN-CONTROL-CENTRE.md §12). Both engines.
// Create, save versions (with the conflict check), restore, preview as the library shows it (Specimen labels), upload
// with type, size and active-content checks, private downloads, and publication through the library's own path after
// the owner's explicit approval — never labelled peer-reviewed without its reference.
import crypto from 'node:crypto';
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { hmac } from '../src/crypto.js';
import { checkFile, sectionsOf } from '../src/admin/research-drafts.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
async function person(ctx: Ctx, role: string, name = `Test ${role}`) {
  const id = (await ctx.db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password, totp_enabled) VALUES ($1,$2,$3,'x',false,true) RETURNING id`,
    [`${role}-${crypto.randomBytes(4).toString('hex')}@staff.test`, name, role])).rows[0]!.id;
  const token = crypto.randomBytes(24).toString('base64url');
  await ctx.db.query(`INSERT INTO staff_sessions (token_hash, user_id, stage, expires_at) VALUES ($1,$2,'full', now() + interval '1 hour')`, [hmac(ctx.cfg.hashSecret, `staff-session|${token}`), id]);
  const headers = { 'x-admin-request': '1', cookie: `aip_admin=${token}` };
  const call = async (method: string, path: string, body?: unknown) => {
    const r = await ctx.app.request('/admin/api' + path, { method, headers: { ...headers, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.status, body: await r.json().catch(() => null) as any };
  };
  const upload = async (path: string, type: string, data: Uint8Array) => {
    const r = await ctx.app.request('/admin/api' + path, { method: 'POST', headers: { ...headers, 'content-type': type }, body: data as BodyInit });
    return { status: r.status, body: await r.json().catch(() => null) as any };
  };
  const raw = (path: string) => ctx.app.request('/admin/api' + path, { headers });
  return { id, name, call, upload, raw };
}
const PDF = 'application/pdf';
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const bytes = (s: string) => new Uint8Array(Buffer.from(s, 'latin1'));
const pdf = (extra = '') => bytes(`%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj ${extra}\n%%EOF\n`);
const docx = (extra = '') => bytes(`PK\x03\x04....[Content_Types].xml....word/document.xml....${extra}`);
const DRAFT = { kind: 'report', title: 'Sample report on public-sector AI registers (test)', authors: 'Test Author', abstract: 'A sample abstract for a test report about public-sector AI registers, long enough for the library.',
  body: 'Introduction text.\n\n## Method\nWe read the registers.\n\n## Findings\n- one\n- two' };

describe('research drafts', () => {
  it('sections and file checks', () => {
    expect(sectionsOf(DRAFT.body).map((s) => [s.n, s.heading])).toEqual([[0, null], [1, 'Method'], [2, 'Findings']]);
    expect(checkFile(PDF, pdf())).toEqual({ ok: true });
    expect(checkFile(PDF, bytes('\x89PNG....'))).toMatchObject({ ok: false, error: 'type_mismatch' });
    expect(checkFile(PDF, pdf('/OpenAction << /S /JavaScript /JS (app.alert(1)) >>'))).toMatchObject({ ok: false, error: 'active_content' });
    expect(checkFile(PDF, pdf('/Launch'))).toMatchObject({ ok: false, error: 'active_content' });
    expect(checkFile(DOCX, docx())).toEqual({ ok: true });
    expect(checkFile(DOCX, docx('word/vbaProject.bin'))).toMatchObject({ ok: false, error: 'active_content' });
    expect(checkFile(DOCX, pdf())).toMatchObject({ ok: false, error: 'type_mismatch' });
  });

  it('create, save versions, restore and preview; who may read and write', async () => {
    const ctx = await setup();
    const researcher = await person(ctx, 'researcher', 'Test Researcher'), analyst = await person(ctx, 'analyst'), advisor = await person(ctx, 'advisor'), editor = await person(ctx, 'editor'), reviewer = await person(ctx, 'reviewer');
    expect((await advisor.call('GET', '/research-outputs/drafts')).status).toBe(403);   // the firewall: never unpublished research
    expect((await editor.call('GET', '/research-outputs/drafts')).status).toBe(403);
    expect((await reviewer.call('POST', '/research-outputs/drafts', DRAFT)).status).toBe(403);
    expect((await researcher.call('POST', '/research-outputs/drafts', { ...DRAFT, kind: 'novel' })).status).toBe(400);
    expect((await researcher.call('POST', '/research-outputs/drafts', { ...DRAFT, peer_review: 'peer_reviewed' })).body.error).toBe('peer_review_reference_required');
    const c = await researcher.call('POST', '/research-outputs/drafts', { ...DRAFT, specimen: true });
    expect(c.status).toBe(201);
    const id = c.body.id;
    const list = await analyst.call('GET', '/research-outputs/drafts');
    expect(list.body.items).toHaveLength(1);
    expect(list.body.items[0]).toMatchObject({ title: DRAFT.title, version: 1, status: 'draft', kind_label: 'Report', specimen: true });
    expect(list.body.items[0].body).toBeUndefined();
    expect(list.body.can_publish).toBe(false);
    // save a version; a stale save is refused
    expect((await analyst.call('PUT', `/research-outputs/drafts/${id}`, { base_version: 1, body: `${DRAFT.body}\n\n## Limits\nSample only.`, note: 'added limits' })).body).toEqual({ ok: true, version: 2 });
    expect((await researcher.call('PUT', `/research-outputs/drafts/${id}`, { base_version: 1, title: 'Stale edit (test)' })).status).toBe(409);
    const one = (await researcher.call('GET', `/research-outputs/drafts/${id}`)).body;
    expect(one.draft.version).toBe(2);
    expect(one.versions.map((v: any) => [v.version, v.note, v.saved_by])).toEqual([[2, 'added limits', 'Test analyst'], [1, 'Created', 'Test Researcher']]);
    expect(one.checks.find((x: any) => /Specimen/.test(x.text)).ok).toBe(false);
    // the preview: the website's labels; "Specimen — section N" on every section heading of a specimen draft
    const pv = (await researcher.call('GET', `/research-outputs/drafts/${id}/preview`)).body;
    expect(pv.preview).toMatchObject({ kind: 'report', kind_label: 'Report', peer_review_label: 'Not peer-reviewed', specimen: true });
    expect(pv.preview.sections.map((s: any) => s.label)).toEqual([null, 'Specimen — section 1', 'Specimen — section 2', 'Specimen — section 3']);
    expect((await researcher.call('GET', `/research-outputs/drafts/${id}/preview?version=1`)).body.preview.sections).toHaveLength(3);
    // restore version 1 as version 3
    expect((await researcher.call('POST', `/research-outputs/drafts/${id}/versions/1/restore`)).body).toEqual({ ok: true, version: 3 });
    expect((await researcher.call('GET', `/research-outputs/drafts/${id}/versions/3`)).body.snapshot.body).toBe(DRAFT.body);
    // nothing is public
    const lib = await ctx.app.request('/v1/research/outputs');
    expect(((await lib.json()) as any).items ?? []).toHaveLength(0);
    expect((await ctx.db.query(`SELECT 1 FROM admin_audit WHERE action IN ('created a research draft','saved a research draft','restored an earlier version of a research draft')`)).rows).toHaveLength(3);
  });

  it('upload: PDF and DOCX only, checked from the bytes, at most 10 MB, private downloads, removal kept on record', async () => {
    const ctx = await setup();
    const r = await person(ctx, 'researcher');
    const id = (await r.call('POST', '/research-outputs/drafts', DRAFT)).body.id;
    const up = await r.upload(`/research-outputs/drafts/${id}/files?name=${encodeURIComponent('My draft <v1>.pdf')}`, PDF, pdf());
    expect(up.status).toBe(201);
    expect(up.body).toMatchObject({ filename: 'My draft _v1_.pdf', role: 'manuscript' });
    expect((await r.upload(`/research-outputs/drafts/${id}/files?name=notes.docx&role=attachment`, DOCX, docx())).status).toBe(201);
    expect((await r.upload(`/research-outputs/drafts/${id}/files?name=x.html`, 'text/html', bytes('<script>alert(1)</script>'))).status).toBe(415);
    expect((await r.upload(`/research-outputs/drafts/${id}/files?name=x.pdf`, PDF, bytes('<html>not a pdf</html>'))).body.error).toBe('type_mismatch');
    expect((await r.upload(`/research-outputs/drafts/${id}/files?name=x.pdf`, PDF, pdf('/JavaScript'))).body.error).toBe('active_content');
    expect((await r.upload(`/research-outputs/drafts/${id}/files?name=m.docx`, DOCX, docx('vbaProject.bin'))).body.error).toBe('active_content');
    const big = new Uint8Array(10 * 1024 * 1024 + 10); big.set(pdf());
    expect((await r.upload(`/research-outputs/drafts/${id}/files?name=big.pdf`, PDF, big)).status).toBe(413);
    const d = await r.raw(`/research-outputs/drafts/${id}/files/${up.body.id}`);
    expect(d.status).toBe(200);
    expect(d.headers.get('content-disposition')).toMatch(/^attachment; filename="My draft _v1_.pdf"$/);
    expect(d.headers.get('x-content-type-options')).toBe('nosniff');
    expect(d.headers.get('content-security-policy')).toMatch(/sandbox/);
    expect(Buffer.from(await d.arrayBuffer()).toString('latin1')).toMatch(/^%PDF-1\.4/);
    expect((await ctx.app.request(`/admin/api/research-outputs/drafts/${id}/files/${up.body.id}`)).status).toBe(401);   // never public
    expect((await r.call('DELETE', `/research-outputs/drafts/${id}/files/${up.body.id}`)).status).toBe(200);
    expect((await r.raw(`/research-outputs/drafts/${id}/files/${up.body.id}`)).status).toBe(404);
    const files = (await r.call('GET', `/research-outputs/drafts/${id}`)).body.files;
    expect(files.map((f: any) => [f.filename, !!f.removed_at])).toEqual([['notes.docx', false], ['My draft _v1_.pdf', true]]);
  });

  it('publication: only the owner, of the exact version read, with every check met, through the library\'s own path', async () => {
    const ctx = await setup();
    const owner = await person(ctx, 'super_admin', 'Test Owner'), admin = await person(ctx, 'admin'), researcher = await person(ctx, 'researcher');
    const id = (await researcher.call('POST', '/research-outputs/drafts', { ...DRAFT, specimen: true })).body.id;
    expect((await researcher.call('POST', `/research-outputs/drafts/${id}/publish`, { version: 1, confirm: true })).status).toBe(403);
    expect((await admin.call('POST', `/research-outputs/drafts/${id}/publish`, { version: 1, confirm: true })).body.error).toBe('owner_only');
    expect((await owner.call('POST', `/research-outputs/drafts/${id}/publish`, { version: 1 })).status).toBe(400);   // no explicit confirmation
    const sp = await owner.call('POST', `/research-outputs/drafts/${id}/publish`, { version: 1, confirm: true });
    expect(sp.body.error).toBe('checks_open');   // a specimen is never published
    expect((await researcher.call('PUT', `/research-outputs/drafts/${id}`, { base_version: 1, specimen: false })).status).toBe(200);
    expect((await owner.call('POST', `/research-outputs/drafts/${id}/publish`, { version: 1, confirm: true })).body.error).toBe('version_conflict');
    // peer-reviewed needs its reference and the owner's confirmation
    expect((await researcher.call('PUT', `/research-outputs/drafts/${id}`, { base_version: 2, peer_review: 'peer_reviewed' })).body.error).toBe('peer_review_reference_required');
    expect((await researcher.call('PUT', `/research-outputs/drafts/${id}`, { base_version: 2, peer_review: 'peer_reviewed', doi: '10.1234/test.5678', publisher: 'Sample Journal (test)' })).status).toBe(200);
    expect((await owner.call('POST', `/research-outputs/drafts/${id}/publish`, { version: 3, confirm: true })).body.error).toBe('peer_review_unconfirmed');
    const ok = await owner.call('POST', `/research-outputs/drafts/${id}/publish`, { version: 3, confirm: true, peer_review_confirmed: true, note: 'read version 3' });
    expect(ok.status).toBe(200);
    expect(ok.body.slug).toBe('sample-report-on-public-sector-ai-registers-test');
    const out = (await ctx.db.query<any>(`SELECT * FROM research_outputs WHERE id = $1`, [ok.body.output_id])).rows[0];
    expect(out).toMatchObject({ kind: 'report', classification: 'public', status: 'published', peer_review: 'peer_reviewed', reviewed_by: 'Test Owner', ai_summary: false, abstract: DRAFT.abstract });
    const d = (await owner.call('GET', `/research-outputs/drafts/${id}`)).body.draft;
    expect(d).toMatchObject({ status: 'published', approved_by: 'Test Owner', approved_version: 3, approval_note: 'read version 3', output_id: ok.body.output_id });
    const lib = (await (await ctx.app.request('/v1/research/outputs')).json()) as any;
    expect(lib.items.map((x: any) => x.slug)).toEqual([ok.body.slug]);
    expect(JSON.stringify(lib)).not.toMatch(/We read the registers/);   // the body stays in the admin
    // withdraw: off the library, the draft kept; publishing again updates the same entry
    expect((await owner.call('POST', `/research-outputs/drafts/${id}/withdraw`, {})).body.error).toBe('reason_required');
    expect((await owner.call('POST', `/research-outputs/drafts/${id}/withdraw`, { reason: 'Test withdrawal.' })).status).toBe(200);
    expect(((await (await ctx.app.request('/v1/research/outputs')).json()) as any).items).toHaveLength(0);
    const again = await owner.call('POST', `/research-outputs/drafts/${id}/publish`, { version: 3, confirm: true, peer_review_confirmed: true });
    expect(again.body).toMatchObject({ output_id: ok.body.output_id, slug: ok.body.slug });
    expect((await ctx.db.query(`SELECT count(*)::int AS n FROM research_outputs`)).rows[0]).toEqual({ n: 1 });
    expect((await ctx.db.query(`SELECT 1 FROM admin_audit WHERE action = 'approved a research draft for the Research library'`)).rows).toHaveLength(2);
  });
});
