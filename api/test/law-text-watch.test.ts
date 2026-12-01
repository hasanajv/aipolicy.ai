// Changes over time (S2), package P2: the monthly text watch and the re-code queue (docs/architecture/
// DESIGN-OVER-TIME-AND-STATE-DUTIES.md §2.6). Both engines. No AI; no real network (a fake fetcher).
//   * each signal kind opens (or keeps) ONE task per law; a signal is written once per law, kind and run;
//   * a page whose words equal the saved text gives no signal; a changed page gives one, and the same changed page is not
//     signalled again once a person dismissed it ("no text change", reason required);
//   * scheduled_change on 2027-01-01 with a fixed clock; amendment_check_due; document_changed from change detection;
//   * "new text version" registers the text and leaves the task waiting for coding.
import crypto from 'node:crypto';
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { CURRENT_CODEBOOK } from '../src/modules/datasets/law-provisions/codebook.js';
import { importRelease, type Release } from '../src/modules/datasets/law-provisions/store.js';
import { addTextFile } from '../src/modules/datasets/law-provisions/text-versions.js';
import { decideTask, listSignals, openTask, normaliseText } from '../src/modules/datasets/law-provisions/signals.js';
import { runTextQueue, runTextWatch } from '../src/jobs/provision-matrix-text-watch.js';
import type { Fetcher } from '../src/core/http.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
const q = (ctx: Ctx, sql: string, p: unknown[] = []) => ctx.db.query<any>(sql, p);
const hex = () => crypto.randomBytes(4).toString('hex');
const TEXT = 'Article 1\nThis Act applies to providers.\n';

async function law(ctx: Ctx, o: { next_change_on?: string; amendment?: 'complete' | 'not_completed' } = {}) {
  const key = `test-act-${hex()}`, url = `https://law.example.org/${key}`;
  const rec = (await q(ctx, `INSERT INTO intel_records (kind, subtype, country, title, status, binding, state, published_at, official_url) VALUES ('legal','law','NL',$1,'in_force',true,'published', now(), $2) RETURNING id`, [`Act ${key}`, url])).rows[0].id;
  const rel: Release = { release: 'test', codebook_version: CURRENT_CODEBOOK.version, coded_on: '2026-11-01', coder: 'Test coder',
    laws: [{ law: { key, record_id: rec, short: 'Test Act', jurisdiction: 'Testland', text_version: 'As enacted', language: 'en', source_url: url }, cells: [] }] };
  await importRelease(ctx.db, rel);
  const tv = `${key}@as-enacted`;
  await q(ctx, `INSERT INTO lpm_text_versions (id, law_id, seq, stage, text_form, standing, language, source_url, retrieved_at, is_current, next_change_on, next_change_on_basis, next_change_note, amendment_check_on, amendment_check_on_basis, amendment_check_result)
    VALUES ($1,$2,10,'adopted','official_journal','law','en',$3,'2026-11-01',true,$4,$5,$6,'2026-11-20','person_entered',$7)`,
    [tv, key, url, o.next_change_on ?? null, o.next_change_on ? 'stated_in_document' : null, o.next_change_on ? 'An amending act applies from this day.' : null, o.amendment ?? 'complete']);
  await addTextFile(ctx.db, tv, { file_name: `${key}.txt`, contents: TEXT, storage: 'evidence', retrieved_at: '2026-11-01T00:00:00Z' }, { kind: 'person', name: 'Test', staffId: 'x' });
  return { key, tv, url };
}
async function person(ctx: Ctx) {
  const id = (await q(ctx, `INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,'Test Reviewer','super_admin','x',false) RETURNING id`, [`r-${hex()}@staff.test`])).rows[0].id as string;
  return { kind: 'person' as const, name: 'Test Reviewer', staffId: id };
}
async function run(ctx: Ctx) {
  return (await q(ctx, `INSERT INTO mu_runs (status, requested_by, requested_at, started_at, finished_at, ai_paused) VALUES ('completed','Test', now(), now(), now(), true) RETURNING id::int AS id`)).rows[0].id as number;
}
/** A fake web: robots.txt is absent; each law's address answers with `pages[url]` (an HTML page) or 404. */
const web = (pages: Record<string, string>): Fetcher => async (url) => {
  if (url.endsWith('/robots.txt')) return new Response('', { status: 404 });
  const body = pages[url.split('#')[0]!];
  return body == null ? new Response('gone', { status: 404 }) : new Response(body, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
};
const kinds = async (ctx: Ctx, law: string) => (await q(ctx, `SELECT kind FROM lpm_text_signals WHERE law_id = $1 ORDER BY id`, [law])).rows.map((r: any) => r.kind);

describe('S2 text watch and re-code queue (package P2)', () => {
  it('normalises a page to its words, so that the saved text and the same words in HTML match', () => {
    expect(normaliseText(Buffer.from('<html><head><style>p{}</style></head><body><p>Article 1</p>\n<p>This Act&nbsp;applies to providers.</p></body></html>'), 'text/html'))
      .toBe(normaliseText(Buffer.from(TEXT), 'text/plain'));
  });

  it('a changed page is a signal once; a person dismisses it with a reason; the same page is not signalled again', async () => {
    const ctx = await setup();
    const a = await law(ctx);
    const who = await person(ctx);
    const now = new Date('2026-12-01T10:00:00Z');
    // same words: nothing
    let r1 = await run(ctx);
    const w1 = await runTextWatch({ db: ctx.db, runId: r1, fetcher: web({ [a.url]: `<p>Article 1</p><p>This Act applies to providers.</p>` }), now });
    expect(w1.counts).toMatchObject({ signals: 0, file_hash_changed: 0, unreachable: 0 });
    expect(await kinds(ctx, a.key)).toEqual([]);
    // the change detection now watches the address under the law's record
    expect((await q(ctx, `SELECT role, subject_type FROM chg_watches WHERE url = $1`, [a.url])).rows).toEqual([{ role: 'official_url', subject_type: 'intel_records' }]);
    // the page changed: one signal, and one task in the queue step
    r1 = await run(ctx);
    const changed = web({ [a.url]: `<p>Article 1</p><p>This Act applies to providers and deployers.</p>` });
    expect((await runTextWatch({ db: ctx.db, runId: r1, fetcher: changed, now })).counts!.file_hash_changed).toBe(1);
    expect((await runTextWatch({ db: ctx.db, runId: r1, fetcher: changed, now })).counts!.signals).toBe(0);   // once per law, kind and run
    expect((await runTextQueue({ db: ctx.db, runId: r1, now })).counts).toMatchObject({ laws_with_signals: 1, tasks_opened: 1 });
    const { tasks } = await listSignals(ctx.db, { lawId: a.key, open: true });
    expect(tasks).toHaveLength(1);
    // "layout only": a reason is required
    await expect(decideTask(ctx.db, tasks[0]!.id, { decision: 'no_text_change', reason: '' }, who)).rejects.toThrow(/why the text did not change/);
    expect(await decideTask(ctx.db, tasks[0]!.id, { decision: 'no_text_change', reason: 'Only the page layout changed; the words are the same.' }, who)).toMatchObject({ status: 'no_text_change', decided_by_name: 'Test Reviewer' });
    // next month the same page: no new signal
    expect((await runTextWatch({ db: ctx.db, runId: await run(ctx), fetcher: changed, now })).counts!.file_hash_changed).toBe(0);
    // an address that does not answer is counted, not signalled
    expect((await runTextWatch({ db: ctx.db, runId: await run(ctx), fetcher: web({}), now })).counts).toMatchObject({ unreachable: 1, file_hash_changed: 0 });
  });

  it('scheduled_change on 2027-01-01 with a fixed clock; amendment_check_due; document_changed; one open task per law; a new text waits for coding', async () => {
    const ctx = await setup();
    const a = await law(ctx, { next_change_on: '2027-01-01' });
    const b = await law(ctx, { amendment: 'not_completed' });
    const who = await person(ctx);
    const same = web({ [a.url]: TEXT, [b.url]: TEXT });
    // 1 December 2026: the enacted change is not due yet
    await runTextWatch({ db: ctx.db, runId: await run(ctx), fetcher: same, now: new Date('2026-12-01T00:00:00Z') });
    expect(await kinds(ctx, a.key)).toEqual([]);
    expect(await kinds(ctx, b.key)).toEqual(['amendment_check_due']);
    // 2 January 2027: due (and A's last amendment check is now older than a month)
    const r = await run(ctx);
    await runTextWatch({ db: ctx.db, runId: r, fetcher: same, now: new Date('2027-01-02T00:00:00Z') });
    expect(await kinds(ctx, a.key)).toEqual(['scheduled_change', 'amendment_check_due']);
    // change detection saw the document at A's address change
    const doc = (await q(ctx, `INSERT INTO doc_documents (url, url_key, title, language, collection_method, retrieval_state) VALUES ($1, aip_url_key($1), 'Act', 'en', 'crawler', 'retrieved') RETURNING id`, [a.url])).rows[0].id;
    await q(ctx, `INSERT INTO chg_changes (document_id, kind, change_key, detected_by, text_basis, detected_at) VALUES ($1, 'content_changed', $2, 'law-monitor', 'stored_text', '2027-01-02T01:00:00Z')`, [doc, `k-${hex()}`]);
    const qd = await runTextQueue({ db: ctx.db, runId: r, now: new Date('2027-01-02T02:00:00Z') });
    expect(qd.counts).toMatchObject({ document_changed: 1, laws_with_signals: 2, tasks_opened: 2 });
    expect((await runTextQueue({ db: ctx.db, runId: r, now: new Date('2027-01-02T02:00:00Z') })).counts).toMatchObject({ document_changed: 0, tasks_opened: 0 });
    // every signal of a law is attached to its ONE open task; a person's own note keeps the task
    const t = await openTask(ctx.db, a.key, 'The Official Journal published a corrigendum.', who);
    expect((await q(ctx, `SELECT count(DISTINCT task_id)::int AS tasks, count(*)::int AS n FROM lpm_text_signals WHERE law_id = $1`, [a.key])).rows[0]).toEqual({ tasks: 1, n: 4 });
    // a new text version: registered, the task waits for coding
    const d = await decideTask(ctx.db, t.id, { decision: 'new_text_version', reason: 'The amending act applies.', text: { law_id: a.key, slug: '2027-01-01-amended', stage: 'amended', text_form: 'official_consolidation',
      amending_act: 'Amending Act 2026', language: 'en', source_url: `${a.url}/2027`, retrieved_at: '2027-01-02T00:00:00Z' } }, who);
    expect(d).toMatchObject({ status: 'awaiting_coding', to_text_version_id: `${a.key}@2027-01-01-amended` });
    expect((await q(ctx, `SELECT state, is_current FROM lpm_text_versions WHERE id = $1`, [d.to_text_version_id])).rows[0]).toEqual({ state: 'planned', is_current: false });
  });
});
