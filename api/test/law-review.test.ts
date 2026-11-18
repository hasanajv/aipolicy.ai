// M2.6 — the Law & Standards primary-source review by editors: worklist order and progress, the side-by-side screen
// (claims, stored official text), per-claim decisions, exact quotations from the stored text (server-checked), field
// corrections through the existing proposal flow (never a silent overwrite), the legal-status review note, the
// checklist, "mark reviewed" (record version, M1.9 dimension, the public label switches for that record only, the
// editor's name never public), reopen (administrators), roles, activity log, and the review-task mirror.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, beforeAll } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import { syncEvidence } from '../src/modules/evidence/sync.js';
import { syncVerification } from '../src/modules/evidence/verification.js';
import { syncReview } from '../src/modules/review/sync.js';
import { suggestBriefStatus } from '../src/intel/review.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
const TEXT = 'Official Gazette.\nAct No. 12 on Algorithmic Accountability.\nArticle 1. This Act enters into force on 1 March 2026.\nArticle 2. Public bodies shall publish a register of automated systems.';
const SHA = crypto.createHash('sha256').update('law-review sample body').digest('hex');
const SNAP = 'Snapshot 2026-11 publication';
let ctx: Ctx;
let editor: Awaited<ReturnType<typeof staffCaller>>, admin: Awaited<ReturnType<typeof staffCaller>>;
const ids: Record<string, string> = {};
const json = async (r: Response | Promise<Response>) => { const x = await r; return { status: x.status, data: await x.json().catch(() => null) as any }; };

beforeAll(async () => {
  ctx = await setup();
  const db = ctx.db;
  const root = process.env.HUB_STORAGE_DIR!;
  fs.mkdirSync(path.join(root, 'evidence'), { recursive: true });
  fs.writeFileSync(path.join(root, 'evidence', `${SHA}.txt`), TEXT);
  const rec = async (title: string, kind: string, subtype: string, status: string | null, extra: Record<string, unknown> = {}, verifiedBy: string | null = SNAP) => (await db.query<{ id: string }>(
    `INSERT INTO intel_records (kind, subtype, country, title, status, binding, in_force_on, summary, state, verification, verified_by, analysis_origin, published_at) VALUES ($1,$2,'NL',$3,$4,$5,$6,'Sample summary.','published','human',$7,'ai', now()) RETURNING id::text AS id`,
    [kind, subtype, title, status, extra.binding ?? true, extra.in_force_on ?? null, verifiedBy])).rows[0]!.id;
  ids.adopted = await rec('Act on Algorithmic Accountability', 'legal', 'law', 'adopted', { in_force_on: '2026-03-01' });
  ids.inforce = await rec('Data Act in force', 'legal', 'law', 'in_force');
  ids.draft = await rec('Draft AI bill', 'legal', 'bill', 'drafted');
  ids.strategy = await rec('National AI strategy', 'policy', 'national_ai_strategy', 'adopted', { binding: false });
  ids.editorial = await rec('Record entered by an editor', 'legal', 'law', 'in_force', {}, 'Some editor');
  const run = (await db.query<{ id: string }>(`INSERT INTO intel_verification_runs (requested_by, label, kind) VALUES ('test','Sample run','manual') RETURNING id::text AS id`)).rows[0]!.id;
  await db.query(`INSERT INTO intel_source_checks (run_id, url, final_url, source_role, source_tier, record_id, method, checked_at, http_status, access, content_retrieved, mime, bytes, sha256, evidence_path, text_chars, claims, outcome, process)
    VALUES ($1,'https://gazette.example.org/act-12','https://gazette.example.org/act-12','official',1,$2,'http','2026-11-17T10:00:00Z',200,'ok',true,'text/html',999,$3,$4,$5,$6::jsonb,'partly_supports','verify-engine 1.1')`,
    [run, ids.adopted, SHA, `evidence/${SHA}.txt`, TEXT.length, JSON.stringify([
      { field: 'title', quote: 'Act No. 12 on Algorithmic Accountability', claimed: 'Act on Algorithmic Accountability', verdict: 'supported', text_match: true },
      { field: 'status', quote: null, claimed: 'Adopted', verdict: 'not_stated', text_match: null },
    ])]);
  await db.query(`UPDATE intel_records SET verification_outcome = 'partially_verified', verification_at = '2026-11-17T10:00:00Z' WHERE id = $1`, [ids.adopted]);
  await syncEvidence(db, 'test', { storageRoot: root });
  await syncVerification(db, 'test');
  editor = await staffCaller(ctx, 'editor', 'Valon Hasanaj');
  admin = await staffCaller(ctx, 'admin', 'Test administrator');
});

describe('law review: worklist and screen', () => {
  it('lists the bulk-published records in the brief\'s order with progress, and is closed to other roles', async () => {
    const r = await json(editor('GET', '/intel/law-review'));
    expect(r.status).toBe(200);
    expect(r.data.items.map((i: any) => i.title)).toEqual(['Data Act in force', 'Act on Algorithmic Accountability', 'Draft AI bill', 'National AI strategy']);
    expect(r.data.items.map((i: any) => i.priority_group)).toEqual([1, 2, 3, 4]);
    expect(r.data.progress).toMatchObject({ total: 4, reviewed: 0, not_started: 4 });
    expect(r.data.items.find((i: any) => i.id === ids.editorial)).toBeUndefined();   // not bulk-published: no review
    for (const role of ['analyst', 'advisor'] as const) expect((await (await staffCaller(ctx, role))('GET', '/intel/law-review')).status).toBe(403);
    expect((await ctx.app.request('/admin/api/intel/law-review')).status).toBe(401);
  });

  it('shows fields, claims and the stored official text side by side; the status mapping is flagged as ambiguous', async () => {
    const d = (await json(editor('GET', `/intel/law-review/${ids.adopted}`))).data;
    expect(d.record).toMatchObject({ title: 'Act on Algorithmic Accountability', status: 'adopted' });
    expect(d.review).toMatchObject({ state: 'not_started', priority_group: 2, bulk_published_by: SNAP });
    expect(d.claims.map((c: any) => c.field).sort()).toEqual(['record', 'status', 'title']);
    expect(d.documents).toHaveLength(1);
    expect(d.documents[0]).toMatchObject({ has_text: true, url: 'https://gazette.example.org/act-12' });
    expect(d.status_mapping).toMatchObject({ native: 'adopted', suggested: 'in_force', ambiguous: true });
    const t = (await json(editor('GET', `/intel/law-review/${ids.adopted}/text/${d.documents[0].version_id}`))).data;
    expect(t.text).toBe(TEXT);
    expect(t.passages.length).toBe(1);   // the engine's quotation, located in the text
    // a retrieval the record does not rest on is refused (no arbitrary stored file can be read)
    expect((await editor('GET', `/intel/law-review/${ids.inforce}/text/${d.documents[0].version_id}`)).status).toBe(404);
    expect((await editor('GET', `/intel/law-review/${ids.editorial}`)).status).toBe(404);
  });
});

describe('law review: actions', () => {
  let versionId = 0, quoteId = 0, proposalId = '';
  it('adds an exact quotation selected in the stored text (server-checked) as evidence', async () => {
    const d = (await json(editor('GET', `/intel/law-review/${ids.adopted}`))).data;
    versionId = d.documents[0].version_id;
    const quote = 'This Act enters into force on 1 March 2026.';
    const at = TEXT.indexOf(quote);
    const bad = await json(editor('POST', `/intel/law-review/${ids.adopted}/quotes`, { version_id: versionId, char_start: at, char_end: at + quote.length, text: 'This Act enters into force on 1 April 2026.', field: 'in_force_on' }));
    expect(bad.status).toBe(400);
    expect(bad.data.error).toBe('selection_mismatch');
    const ok = await json(editor('POST', `/intel/law-review/${ids.adopted}/quotes`, { version_id: versionId, char_start: at, char_end: at + quote.length, text: quote, field: 'in_force_on', section: 'Article 1' }));
    expect(ok.status).toBe(200);
    quoteId = ok.data.id;
    const ev = (await ctx.db.query<any>(`SELECT * FROM intel_evidence WHERE id = $1`, [ok.data.evidence_id])).rows[0];
    expect(ev).toMatchObject({ quote, field: 'in_force_on', quote_found: true, human_verified: true, grade: 'A', section: 'Article 1', url: 'https://gazette.example.org/act-12' });
    // the review started with the first action
    expect((await ctx.db.query<any>(`SELECT state, started_by FROM law_reviews WHERE record_id = $1`, [ids.adopted])).rows[0]).toEqual({ state: 'in_progress', started_by: 'Valon Hasanaj' });
  });

  it('records a decision per claim, with history; "not supported" needs a note', async () => {
    const d = (await json(editor('GET', `/intel/law-review/${ids.adopted}`))).data;
    const title = d.claims.find((c: any) => c.field === 'title'), status = d.claims.find((c: any) => c.field === 'status');
    const key = (c: any) => ({ origin_table: c.origin_table, origin_id: c.origin_id, origin_part: c.origin_part });
    expect((await editor('POST', `/intel/law-review/${ids.adopted}/claims`, { ...key(status), decision: 'not_supported' })).status).toBe(400);
    expect((await editor('POST', `/intel/law-review/${ids.adopted}/claims`, { ...key(title), decision: 'partly_supported', note: 'Number missing in the title' })).status).toBe(200);
    expect((await editor('POST', `/intel/law-review/${ids.adopted}/claims`, { ...key(title), decision: 'supported', quote_id: null })).status).toBe(200);
    expect((await editor('POST', `/intel/law-review/${ids.adopted}/claims`, { ...key(status), decision: 'not_supported', note: 'The Act is in force since 1 March 2026', quote_id: quoteId })).status).toBe(200);
    const again = (await json(editor('GET', `/intel/law-review/${ids.adopted}`))).data;
    expect(again.claims.find((c: any) => c.field === 'title').decision).toMatchObject({ decision: 'supported', by: 'Valon Hasanaj' });
    expect(again.decisions.filter((x: any) => x.field === 'title').map((x: any) => x.superseded)).toEqual([false, true]);
    expect((await editor('POST', `/intel/law-review/${ids.adopted}/claims`, { origin_table: 'intel_source_checks', origin_id: '999999', decision: 'supported' })).status).toBe(404);
  });

  it('proposes a correction through the proposal flow, never changing the record directly', async () => {
    const r = await json(editor('POST', `/intel/law-review/${ids.adopted}/corrections`, { field: 'status', value: 'in_force', reason: 'Article 1: in force since 1 March 2026', quote_id: quoteId }));
    expect(r.status).toBe(200);
    proposalId = r.data.proposal_id;
    expect((await ctx.db.query<any>(`SELECT status FROM intel_records WHERE id = $1`, [ids.adopted])).rows[0].status).toBe('adopted');
    const p = (await ctx.db.query<any>(`SELECT * FROM intel_proposals WHERE id = $1`, [proposalId])).rows[0];
    expect(p).toMatchObject({ action: 'update', target_id: ids.adopted, status: 'pending', impact: 'high', fields: { status: 'in_force' }, previous: { status: 'adopted' } });
    expect(p.review_reasons).toContain('Change of status');
    expect(p.evidence[0]).toMatchObject({ quote: 'This Act enters into force on 1 March 2026.', quote_found: true });
    expect((await editor('POST', `/intel/law-review/${ids.adopted}/corrections`, { field: 'status', value: 'flying', reason: 'Not a status' })).status).toBe(400);
    expect((await json(editor('POST', `/intel/law-review/${ids.adopted}/corrections`, { field: 'title', value: 'Act on Algorithmic Accountability', reason: 'Same value' }))).data.error).toBe('unchanged');
    await syncReview(ctx.db, 'test');
    const tasks = (await ctx.db.query<any>(`SELECT queue, count(*)::int AS n FROM rev_tasks WHERE state <> 'resolved' AND queue IN ('law_review','hub_proposal') GROUP BY 1 ORDER BY 1`)).rows;
    expect(tasks).toEqual([{ queue: 'hub_proposal', n: 1 }, { queue: 'law_review', n: 4 }]);
  });

  it('refuses "mark reviewed" while the checklist, the status note or a pending proposal is open', async () => {
    const r = await json(editor('POST', `/intel/law-review/${ids.adopted}/reviewed`, {}));
    expect(r.status).toBe(409);
    expect(r.data.blockers.join(' | ')).toMatch(/Checklist steps not answered.*\| 1 proposal\(s\).*\| The legal status is ambiguous/);
  });

  it('an approved correction does not make the record "reviewed by an editor"', async () => {
    expect((await editor('POST', `/intel/proposals/${proposalId}/approve`, { note: 'Confirmed in the gazette' })).status).toBe(200);
    const rec = (await ctx.db.query<any>(`SELECT status, verified_by FROM intel_records WHERE id = $1`, [ids.adopted])).rows[0];
    expect(rec).toEqual({ status: 'in_force', verified_by: 'Valon Hasanaj' });
    const pub = (await json(ctx.call('GET', `/v1/intel/records/${ids.adopted}`))).data;
    expect(pub.record.published_from_snapshot).toBe(true);
    expect(pub.record.editor_reviewed_on).toBeNull();
    await syncVerification(ctx.db, 'test');
    expect((await ctx.db.query<any>(`SELECT value FROM ev_verification WHERE current AND subject_id = $1 AND dimension = 'human_review'`, [ids.adopted])).rows[0].value).toBe('bulk_published_no_individual_review');
  });

  it('marks the record reviewed: version, dimension, public label for this record only, name never public', async () => {
    expect((await editor('POST', `/intel/law-review/${ids.adopted}/status-note`, { brief_status: 'in_force', note: 'In force since 1 March 2026 (Article 1).' })).status).toBe(200);
    expect((await editor('POST', `/intel/law-review/${ids.adopted}/checklist`, { step: 'nonsense', value: 'done' })).status).toBe(400);
    for (const step of ['official_source', 'retrieved', 'metadata', 'provisions', 'quotations', 'currency', 'status'])
      expect((await editor('POST', `/intel/law-review/${ids.adopted}/checklist`, { step, value: step === 'provisions' ? 'not_applicable' : 'done' })).status).toBe(200);
    const before = Number((await ctx.db.query<any>(`SELECT version FROM intel_records WHERE id = $1`, [ids.adopted])).rows[0].version);
    const r = await json(editor('POST', `/intel/law-review/${ids.adopted}/reviewed`, { note: 'Checked against the gazette.' }));
    expect(r.status).toBe(200);
    expect(r.data.version).toBe(before + 1);
    const lr = (await ctx.db.query<any>(`SELECT state, reviewed_by, reviewed_version FROM law_reviews WHERE record_id = $1`, [ids.adopted])).rows[0];
    expect(lr).toEqual({ state: 'reviewed', reviewed_by: 'Valon Hasanaj', reviewed_version: before + 1 });
    const v = (await ctx.db.query<any>(`SELECT reason, actor, changes FROM intel_record_versions WHERE record_id = $1 ORDER BY version DESC LIMIT 1`, [ids.adopted])).rows[0];
    expect(v.reason).toBe('Reviewed by an editor against the primary source');
    expect(JSON.stringify(v.changes)).not.toContain('Valon');
    expect((await ctx.db.query<any>(`SELECT changed_by FROM rec_versions WHERE subject_type = 'intel_records' AND subject_id = $1 ORDER BY version DESC LIMIT 1`, [ids.adopted])).rows[0].changed_by).toBe('Valon Hasanaj');
    // M1.9 dimension, at once and after the nightly derivation
    const dim = async () => (await ctx.db.query<any>(`SELECT value, detail, basis FROM ev_verification WHERE current AND subject_id = $1 AND dimension = 'human_review'`, [ids.adopted])).rows[0];
    expect((await dim()).value).toBe('individually_reviewed');
    const sv = await syncVerification(ctx.db, 'test');
    expect(sv.reconciliation.every((x) => x.ok)).toBe(true);
    const d = await dim();
    expect(d.value).toBe('individually_reviewed');
    expect(d.detail.reviewed_on).toBe(new Date().toISOString().slice(0, 10));
    expect(d.basis).not.toContain('Valon');
    // public page: editor wording for this record (published_from_snapshot false, verification human), the date, no name
    const pub = await json(ctx.call('GET', `/v1/intel/records/${ids.adopted}`));
    expect(pub.data.record).toMatchObject({ published_from_snapshot: false, verification: 'human', editor_reviewed_on: new Date().toISOString().slice(0, 10) });
    expect(JSON.stringify(pub.data)).not.toContain('Valon');
    expect((await json(ctx.call('GET', `/v1/intel/records/${ids.inforce}`))).data.record.published_from_snapshot).toBe(true);
    // progress, closed review, activity log, review tasks
    expect((await json(editor('GET', '/intel/law-review/progress'))).data).toMatchObject({ total: 4, reviewed: 1 });
    expect((await editor('POST', `/intel/law-review/${ids.adopted}/claims`, { origin_table: 'x', origin_id: 'y', decision: 'supported' })).status).toBe(409);
    expect((await editor('POST', `/intel/law-review/${ids.adopted}/reviewed`, {})).status).toBe(409);
    const log = (await ctx.db.query<any>(`SELECT action FROM admin_audit WHERE target = $1 ORDER BY id`, [ids.adopted])).rows.map((x) => x.action);
    expect(log).toContain('law review: marked a record reviewed by an editor');
    expect(log).toContain('law review: added an exact quotation from the stored official text');
    await syncReview(ctx.db, 'test');
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM rev_tasks WHERE queue = 'law_review' AND state <> 'resolved'`)).rows[0].n).toBe(3);
  });

  it('reopen is for administrators and puts the bulk-publication wording back', async () => {
    expect((await editor('POST', `/intel/law-review/${ids.adopted}/reopen`, { reason: 'Second look needed' })).status).toBe(403);
    expect((await admin('POST', `/intel/law-review/${ids.adopted}/reopen`, { reason: 'Second look needed' })).status).toBe(200);
    expect((await json(ctx.call('GET', `/v1/intel/records/${ids.adopted}`))).data.record.published_from_snapshot).toBe(true);
    expect((await ctx.db.query<any>(`SELECT verified_by FROM intel_records WHERE id = $1`, [ids.adopted])).rows[0].verified_by).toBe(SNAP);
    expect((await ctx.db.query<any>(`SELECT value FROM ev_verification WHERE current AND subject_id = $1 AND dimension = 'human_review'`, [ids.adopted])).rows[0].value).toBe('bulk_published_no_individual_review');
    expect((await syncVerification(ctx.db, 'test')).reconciliation.every((x) => x.ok)).toBe(true);
  });

  it('withdraws a quotation (and its evidence row)', async () => {
    const q = (await ctx.db.query<any>(`SELECT evidence_id FROM law_review_quotes WHERE id = $1`, [quoteId])).rows[0];
    expect((await editor('POST', `/intel/law-review/${ids.adopted}/quotes/${quoteId}/withdraw`, {})).status).toBe(200);
    expect((await ctx.db.query(`SELECT 1 FROM intel_evidence WHERE id = $1`, [q.evidence_id])).rows).toHaveLength(0);
    expect((await ctx.db.query<any>(`SELECT withdrawn_by FROM law_review_quotes WHERE id = $1`, [quoteId])).rows[0].withdrawn_by).toBe('Valon Hasanaj');
  });
});

describe('law review: legal-status mapping (review note suggestion)', () => {
  it('maps every native status, flagging the ambiguous ones', () => {
    const m = (r: any) => suggestBriefStatus({ kind: 'legal', subtype: 'law', binding: true, ...r });
    expect(m({ status: 'in_force' })).toMatchObject({ suggested: 'in_force', ambiguous: false });
    expect(m({ status: 'in_force', binding: false })).toMatchObject({ suggested: 'guidance', ambiguous: true });
    expect(m({ status: 'adopted', in_force_on: '2099-01-01' })).toMatchObject({ suggested: 'adopted_not_in_force', ambiguous: false });
    expect(m({ status: 'adopted', in_force_on: '2020-01-01' })).toMatchObject({ suggested: 'in_force', ambiguous: true });
    expect(m({ status: 'published' })).toMatchObject({ suggested: 'adopted_not_in_force', ambiguous: true });
    for (const s of ['announced', 'under_consultation', 'drafted', 'introduced', 'under_review']) expect(m({ status: s })).toMatchObject({ suggested: 'draft_proposal', ambiguous: false });
    for (const s of ['repealed', 'superseded', 'withdrawn']) expect(m({ status: s })).toMatchObject({ suggested: s, ambiguous: false });
    expect(m({ status: null })).toMatchObject({ suggested: null, ambiguous: true });
    expect(m({ status: 'in_force', subtype: 'standard' }).suggested).toBe('standard');
    expect(m({ status: 'in_force', subtype: 'guidance' }).suggested).toBe('guidance');
    expect(suggestBriefStatus({ kind: 'policy', status: 'adopted' })).toMatchObject({ suggested: 'strategy_policy', ambiguous: false });
    expect(suggestBriefStatus({ kind: 'policy', status: 'expired' })).toMatchObject({ suggested: 'expired', ambiguous: false });
    expect(suggestBriefStatus({ kind: 'policy', status: 'in_preparation' }).ambiguous).toBe(true);
    expect(suggestBriefStatus({ kind: 'agreement', status: 'adopted', binding: false }).ambiguous).toBe(true);
    expect(suggestBriefStatus({ kind: 'agreement', status: 'in_force', binding: true })).toMatchObject({ suggested: 'in_force', ambiguous: false });
    expect(suggestBriefStatus({ kind: 'court', status: 'final' })).toMatchObject({ suggested: null, ambiguous: false });
  });

  it('orders the worklist by the brief\'s groups (SQL rule)', async () => {
    const g = async (kind: string, subtype: string, status: string | null, binding: boolean | null) => Number((await ctx.db.query<any>(`SELECT aip_law_review_group($1,$2,$3,$4) AS g`, [kind, subtype, status, binding])).rows[0].g);
    expect(await g('legal', 'law', 'in_force', true)).toBe(1);
    expect(await g('agreement', 'treaty', 'in_force', null)).toBe(1);
    expect(await g('legal', 'guidance', 'in_force', true)).toBe(5);
    expect(await g('legal', 'law', 'in_force', false)).toBe(5);
    expect(await g('legal', 'law', 'adopted', true)).toBe(2);
    expect(await g('legal', 'bill', 'introduced', true)).toBe(3);
    expect(await g('policy', 'national_ai_strategy', 'adopted', false)).toBe(4);
    expect(await g('legal', 'law', 'repealed', true)).toBe(5);
    expect(await g('legal', 'law', null, true)).toBe(5);
  });
});
