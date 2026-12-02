// Changes over time (S2), packages P1 and P3: the store of text versions and the ledger of answers, and the public
// routes (docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md §2.1–2.8). Both engines.
//   * a text version is registered, its saved text is resolved by sha256, it becomes current only when the last answer
//     of its text change is approved; lpm_cells mirrors the ledger at every step (the mirror check is on);
//   * the importer marks carried_forward by program; the three kinds of change are kept apart (a correction keeps its
//     text; "What changed in the text" lists corrections apart, never as a change of the law);
//   * the AI-check account approves a first coding of a back-coded text once, never a text change (decision D1);
//   * a run-stamped version waits for the owner's approval of the run;
//   * the public routes: 404 until both switches are on; basis and date, never a name (D5); history.csv header and
//     formula safety; as_of on the matrix; the admin screens' routes.
import crypto from 'node:crypto';
import { describe, it, expect } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import { CURRENT_CODEBOOK } from '../src/modules/datasets/law-provisions/codebook.js';
import { decideCells, importRelease, updateCell, type Release } from '../src/modules/datasets/law-provisions/store.js';
import * as TV from '../src/modules/datasets/law-provisions/text-versions.js';
import * as VER from '../src/modules/datasets/law-provisions/versions.js';
import { importTextVersion, codingFromWaveFile } from '../src/jobs/law-text-version-import.js';
import { backfillTextVersions } from '../src/jobs/law-text-versions-backfill.js';
import { aiCheckAccount } from '../src/modules/verification/ai-check-account.js';
import { HISTORY_CSV_COLUMNS } from '../src/modules/datasets/law-provisions/versions.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
const q = (ctx: Ctx, sql: string, p: unknown[] = []) => ctx.db.query<any>(sql, p);
const hex = () => crypto.randomBytes(4).toString('hex');
const KEYS = CURRENT_CODEBOOK.provisions.map((p) => p.key);
const P = KEYS.find((k) => k === 'incident_reporting') ?? KEYS[5]!;
const QUOTE = 'Providers shall report any serious incident to the authority within fifteen days.';
const TEXT = `Article 1\nThis Act applies to providers of AI systems.\n\nArticle 5\n${QUOTE}\n\nArticle 6\nFinal provisions.\n`;

async function person(ctx: Ctx, name = 'Test Reviewer') {
  const id = (await q(ctx, `INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,'super_admin','x',false) RETURNING id`, [`r-${hex()}@staff.test`, name])).rows[0].id as string;
  return { kind: 'person' as const, name, staffId: id };
}
async function run(ctx: Ctx) {
  return (await q(ctx, `INSERT INTO mu_runs (status, requested_by, requested_at, started_at, finished_at, ai_paused) VALUES ('completed','Test', now(), now(), now(), true) RETURNING id::int AS id`)).rows[0].id as number;
}
/** A coded law (every answer "absent"), moved into the ledger by the data move, every answer published by a person. */
async function movedLaw(ctx: Ctx) {
  const key = `test-act-${hex()}`;
  const rec = (await q(ctx, `INSERT INTO intel_records (kind, subtype, country, title, status, binding, state, published_at, in_force_on, official_url)
    VALUES ('legal','law','NL',$1,'in_force',true,'published', now(), '2026-01-01', 'https://law.example.org/act') RETURNING id`, [`Test Act ${key}`])).rows[0].id as string;
  const rel: Release = { release: 'test', codebook_version: CURRENT_CODEBOOK.version, coded_on: '2026-11-01', coder: 'Test coder',
    laws: [{ law: { key, record_id: rec, short: 'Test Act', jurisdiction: 'Netherlands', text_version: 'As enacted', language: 'en', source_url: 'https://law.example.org/act' },
      cells: KEYS.map((k) => ({ provision: k, value: 'absent' as const, note: 'Not found in the text.' })) }] };
  await importRelease(ctx.db, rel);
  const seed = [
    { law: key, slug: '2024-proposal', stage: 'draft', text_form: 'bill_print', standing: 'draft_of_adopted_law', text_date: '2024-03-01', source_url: 'https://law.example.org/proposal' },
    { law: key, slug: '2026-as-enacted', current: true, stage: 'adopted', text_form: 'official_journal', text_date: '2026-01-01', effective_from: '2026-01-01', effective_from_basis: 'stated_in_document' },
  ];
  const r = await backfillTextVersions(ctx.db, { seed, by: 'test' }) as any;
  expect(r).toMatchObject({ check: 'ok', date_bases_defaulted: 2, ledger_mirror: true });
  const who = await person(ctx);
  const ids = (await q(ctx, `SELECT id::text AS id FROM lpm_cells WHERE law_id = $1`, [key])).rows.map((x: any) => x.id);
  expect(await decideCells(ctx.db, ids, 'approve', who)).toMatchObject({ done: KEYS.length });
  return { law: key, rec, who, cur: `${key}@2026-as-enacted`, prop: `${key}@2024-proposal` };
}
const unmirrored = async (ctx: Ctx) => (await q(ctx, `SELECT count(*)::int AS n FROM lpm_cells_unmirrored()`)).rows[0].n;
/** A newer text of the law with its saved text (evidence storage) and its 31 answers: one differs, the rest are the old answers. */
async function newerText(ctx: Ctx, s: { law: string; who: any }) {
  const t = await TV.registerTextVersion(ctx.db, { law_id: s.law, slug: '2027-amended', stage: 'amended', text_form: 'official_consolidation', amending_act: 'Amending Act 2026', language: 'en',
    source_url: 'https://law.example.org/act-2027', retrieved_at: '2026-12-01T00:00:00Z', text_date: '2026-12-01', text_style: 'eu' }, s.who);
  expect(t).toMatchObject({ seq: 30, state: 'planned', is_current: false });
  const f = await TV.addTextFile(ctx.db, t.id, { file_name: 'test-act-2027.txt', contents: TEXT, storage: 'evidence', retrieved_at: '2026-12-01T00:00:00Z' }, s.who);
  expect(f.sha256).toBe(crypto.createHash('sha256').update(TEXT).digest('hex'));
  expect((await TV.textFiles(ctx.db, t.id))[0]!.text).toBe(TEXT);
  const answers = KEYS.map((k) => (k === P ? { provision: k, value: 'present' as const, articles: 'Article 5', quote: QUOTE, note: 'A new duty.' } : { provision: k, value: 'absent' as const, note: 'Not found in the text.' }));
  const rep = await importTextVersion(ctx.db, { text_version_id: t.id, codebook_version: CURRENT_CODEBOOK.version, coded_on: '2026-12-01', coder: 'Test coder', change_kind: 'text_change', answers }, { kind: 'system', name: 'test import' });
  return { t, rep };
}

describe('S2 store: text versions and the ledger (package P1)', () => {
  it('a text change: carried forward by program, published one by one, the new text becomes current with its last answer', async () => {
    const ctx = await setup();
    const s = await movedLaw(ctx);
    expect(await unmirrored(ctx)).toBe(0);
    const { t, rep } = await newerText(ctx, s);
    expect(rep).toMatchObject({ candidates: KEYS.length, carried_forward: KEYS.length - 1, differs: 1, quote_problems: [], skipped_existing: 0 });
    // idempotent per content
    const again = await importTextVersion(ctx.db, { text_version_id: t.id, codebook_version: CURRENT_CODEBOOK.version, coded_on: '2026-12-01', coder: 'Test coder', change_kind: 'text_change',
      answers: [{ provision: P, value: 'present', articles: 'Article 5', quote: QUOTE, note: 'A new duty.' }] }, { kind: 'system', name: 'test import' });
    expect(again).toMatchObject({ candidates: 0, skipped_existing: 1 });
    // a quotation that is not in its cited article is refused
    const bad = await importTextVersion(ctx.db, { text_version_id: t.id, codebook_version: CURRENT_CODEBOOK.version, coded_on: '2026-12-01', coder: 'Test coder', change_kind: 'text_change',
      answers: [{ provision: P, value: 'present', articles: 'Article 1', quote: QUOTE, note: 'Wrong article.' }] }, { kind: 'system', name: 'test import' });
    expect(bad.candidates).toBe(0);
    expect(bad.quote_problems[0]!.problem).toMatch(/does not occur inside the cited part/);
    const cands = (await q(ctx, `SELECT id::text AS id, provision_key FROM lpm_cell_versions WHERE text_version_id = $1 AND state = 'candidate' ORDER BY id`, [t.id])).rows;
    const last = cands.find((c: any) => c.provision_key === P)!.id, rest = cands.filter((c: any) => c.id !== last).map((c: any) => c.id);
    // published, but the law keeps its old text while an answer of the new one waits
    expect((await VER.publishVersion(ctx.db, rest, s.who)).published).toHaveLength(KEYS.length - 1);
    expect((await q(ctx, `SELECT is_current FROM lpm_text_versions WHERE id = $1`, [t.id])).rows[0].is_current).toBe(false);
    expect(await unmirrored(ctx)).toBe(0);
    // the last one: the new text is current, the cells mirror it, the old answers are superseded
    expect((await VER.publishVersion(ctx.db, [last], s.who)).published).toEqual([last]);
    expect((await q(ctx, `SELECT id FROM lpm_text_versions WHERE law_id = $1 AND is_current`, [s.law])).rows[0].id).toBe(t.id);
    expect((await q(ctx, `SELECT c.value, c.text_version_id, v.change_kind FROM lpm_cells c JOIN lpm_cell_versions v ON v.id = c.current_version_id WHERE c.law_id = $1 AND c.provision_key = $2`, [s.law, P])).rows[0])
      .toEqual({ value: 'present', text_version_id: t.id, change_kind: 'text_change' });
    expect((await q(ctx, `SELECT count(*)::int AS n FROM lpm_cell_versions WHERE text_version_id = $1 AND superseded_at IS NOT NULL`, [s.cur])).rows[0].n).toBe(KEYS.length);
    expect(await unmirrored(ctx)).toBe(0);
    // the timeline of the answer: the old text, then the new
    expect((await VER.cellTimeline(ctx.db, s.law, P, { publishedOnly: true })).map((v) => [v.text_version_id, v.change_kind, v.value])).toEqual([[s.cur, 'first_coding', 'absent'], [t.id, 'text_change', 'present']]);
    // "What changed in the text": classes only, no direction
    const d = await VER.diffTextVersions(ctx.db, s.law, s.cur, t.id);
    expect(d.counts).toEqual({ answer_differs: 1, recorded_values_differ: 0, same_answer_other_words: 0, unchanged: KEYS.length - 1, not_comparable: 0 });
    expect(d.questions.find((x) => x.provision === P)).toMatchObject({ class: 'answer_differs', from: { value: 'absent' }, to: { value: 'present', articles: 'Article 5' } });
    expect(JSON.stringify(d)).not.toContain('Test Reviewer');
    // as published at the end of today: the new text's answers
    const today = new Date().toISOString().slice(0, 10);
    const now = await VER.asOf(ctx.db, today, 'answer_date', { laws: [s.law] });
    expect(now).toHaveLength(KEYS.length);
    expect(now.find((v) => v.provision_key === P)!.text_version_id).toBe(t.id);
    expect(await VER.asOf(ctx.db, '2020-01-01', 'answer_date', { laws: [s.law] })).toEqual([]);
    // the text in effect on a day (text-date axis): the adopted text from 2026-01-01
    expect((await VER.asOf(ctx.db, '2026-06-01', 'text_date', { laws: [s.law], provisions: [P] })).map((v) => v.text_version_id)).toEqual([s.cur]);
  });

  it('the three kinds of change are kept apart: a correction keeps its text, is logged, and is never "a change of the text"', async () => {
    const ctx = await setup();
    const s = await movedLaw(ctx);
    // a person's change of a published answer is a correction of the same text (store.updateCell → the ledger)
    const cell = (await q(ctx, `SELECT id::text AS id FROM lpm_cells WHERE law_id = $1 AND provision_key = $2`, [s.law, P])).rows[0].id;
    await updateCell(ctx.db, cell, { note: 'Looked for in Articles 1 to 40; not found.' }, s.who, 'The note did not say where we looked.');
    const v = (await q(ctx, `SELECT v.change_kind, v.text_version_id, v.change_reason, e.subject_id, e.summary, e.state FROM lpm_cells c JOIN lpm_cell_versions v ON v.id = c.current_version_id
      JOIN corr_entries e ON e.id = v.correction_entry_id WHERE c.id = $1`, [cell])).rows[0];
    expect(v).toEqual({ change_kind: 'correction', text_version_id: s.cur, change_reason: 'The note did not say where we looked.', subject_id: `${s.law}/${P}`, summary: 'The note did not say where we looked.', state: 'published' });
    // the database refuses a correction that moves to another text
    const { t } = await newerText(ctx, s);
    const prev = (await q(ctx, `SELECT current_version_id::text AS v FROM lpm_cells WHERE id = $1`, [cell])).rows[0].v;
    await expect(VER.proposeVersion(ctx.db, { law_id: s.law, provision_key: P, codebook_version: CURRENT_CODEBOOK.version, text_version_id: t.id, change_kind: 'correction', prev_version_id: prev,
      change_reason: 'Wrong kind.', value: 'absent', note: 'x', coded_on: '2026-12-01', coder: 'Test', source_url: 'https://law.example.org/act' }, s.who)).rejects.toThrow(/kind_fits/);
    // the text change, published: then the diff lists the correction apart, with its date beside the question
    const ids = (await q(ctx, `SELECT id::text AS id FROM lpm_cell_versions WHERE text_version_id = $1 AND state = 'candidate'`, [t.id])).rows.map((r: any) => r.id);
    await VER.publishVersion(ctx.db, ids, s.who);
    const d = await VER.diffTextVersions(ctx.db, s.law, s.cur, t.id);
    expect(d.corrections.map((c) => [c.change_kind, c.text_version.id])).toEqual([['correction', s.cur]]);
    expect(d.questions.every((x) => (VER.DIFF_CLASSES as readonly string[]).includes(x.class))).toBe(true);
    expect(d.questions.find((x) => x.provision === P)!.corrected_on).toBe(new Date().toISOString().slice(0, 10));
    // withdrawing the current answer unpublishes the cell
    const curV = (await q(ctx, `SELECT current_version_id::text AS v FROM lpm_cells WHERE id = $1`, [cell])).rows[0].v;
    await expect(VER.decideVersions(ctx.db, [curV], 'withdraw', s.who, '')).rejects.toThrow(/reason/);
    expect((await VER.decideVersions(ctx.db, [curV], 'withdraw', s.who, 'Published by mistake.')).done).toEqual([curV]);
    expect((await q(ctx, `SELECT state FROM lpm_cells WHERE id = $1`, [cell])).rows[0].state).toBe('unpublished');
  });

  it('decision D1: the AI-check account releases a back-coded text once, never a text change; a run item waits for the run', async () => {
    const ctx = await setup();
    const s = await movedLaw(ctx);
    const ai = await aiCheckAccount(ctx.db);
    const aiActor = { kind: 'ai_check' as const, name: ai.name, staffId: ai.id };
    // the earlier text (the proposal): coded, imported as first codings, released on the AI-checked basis
    const file = { text_version_id: s.prop, codebook_version: CURRENT_CODEBOOK.version, coded_on: '2026-12-01', coder: 'Test coder', law: { language: 'en', source_url: 'https://law.example.org/proposal' },
      cells: KEYS.map((k) => ({ provision: k, value: 'absent', note: 'Not found in the proposal.', status: 'final' })) };
    const coding = codingFromWaveFile(file);
    expect(coding.answers).toHaveLength(KEYS.length);
    const rep = await importTextVersion(ctx.db, coding, { kind: 'system', name: 'test' });
    expect(rep).toMatchObject({ candidates: KEYS.length, carried_forward: 0, differs: 0 });
    const ids = (await q(ctx, `SELECT id::text AS id FROM lpm_cell_versions WHERE text_version_id = $1 AND state = 'candidate'`, [s.prop])).rows.map((r: any) => r.id);
    expect((await q(ctx, `SELECT count(*)::int AS n FROM lpm_cell_versions WHERE text_version_id = $1 AND cell_id IS NOT NULL`, [s.prop])).rows[0].n).toBe(0);
    await expect(VER.publishVersion(ctx.db, ids, aiActor, { basis: 'first_release_ai_checked' })).rejects.toThrow(/naming the verdicts/);
    expect((await VER.publishVersion(ctx.db, ids, aiActor, { basis: 'first_release_ai_checked', approvalRef: 'test verdicts' })).published).toHaveLength(KEYS.length);
    await TV.closeFirstRelease(ctx.db, s.prop, 'test');
    await expect(q(ctx, `UPDATE lpm_text_versions SET first_release_open = true WHERE id = $1`, [s.prop])).rejects.toThrow(/first_release_closed/);
    // the earlier text never touches the cells (it is history), and the matrix still shows the current text
    expect(await unmirrored(ctx)).toBe(0);
    expect((await q(ctx, `SELECT count(*)::int AS n FROM lpm_cells WHERE law_id = $1 AND text_version_id = $2`, [s.law, s.cur])).rows[0].n).toBe(KEYS.length);
    // a text change is a person's: the AI-check account is refused by the database
    const { t } = await newerText(ctx, s);
    const one = (await q(ctx, `SELECT id::text AS id FROM lpm_cell_versions WHERE text_version_id = $1 AND state = 'candidate' LIMIT 1`, [t.id])).rows[0].id;
    await expect(VER.publishVersion(ctx.db, [one], aiActor, { basis: 'first_release_ai_checked', approvalRef: 'x' })).rejects.toThrow(/first_release_guard/);
    // a version a monthly run brought waits for the owner's approval of that run
    const r = await run(ctx);
    const v = await VER.proposeVersion(ctx.db, { law_id: s.law, provision_key: KEYS[0]!, codebook_version: CURRENT_CODEBOOK.version, text_version_id: s.cur, change_kind: 'correction',
      prev_version_id: (await q(ctx, `SELECT current_version_id::text AS v FROM lpm_cells WHERE law_id = $1 AND provision_key = $2`, [s.law, KEYS[0]])).rows[0].v,
      change_reason: 'A re-read in the monthly update.', value: 'absent', note: 'Not found after a full re-read.', coded_on: '2026-12-01', coder: 'Test', source_url: 'https://law.example.org/act', run_id: r }, s.who);
    expect((await VER.publishVersion(ctx.db, [v.id], s.who)).refused[0]!.reason).toMatch(new RegExp(`monthly update ${r}`));
  });
});

describe('S2 public routes and admin (packages P3, P4)', () => {
  it('404 until both switches are on; then text versions, the history strip, the changes and the exports, with basis and date only', async () => {
    const ctx = await setup();
    const s = await movedLaw(ctx);
    const cell = (await q(ctx, `SELECT id::text AS id FROM lpm_cells WHERE law_id = $1 AND provision_key = $2`, [s.law, KEYS[0]])).rows[0].id;
    await updateCell(ctx.db, cell, { note: '=HYPERLINK("https://evil.example") was not found.' }, s.who, 'The note was too short.');
    const { t } = await newerText(ctx, s);
    await VER.publishVersion(ctx.db, (await q(ctx, `SELECT id::text AS id FROM lpm_cell_versions WHERE text_version_id = $1 AND state = 'candidate'`, [t.id])).rows.map((r: any) => r.id), s.who);
    const get = (p: string) => ctx.app.request(`/v1/law-provisions${p}`);
    expect((await get(`/laws/${s.law}/text-versions`)).status).toBe(404);
    expect((await get(`/matrix?as_of=2026-12-01`)).status).toBe(404);
    expect(((await (await get('/matrix')).json()) as any).cells[s.law][P].history_count).toBeUndefined();
    await q(ctx, `UPDATE lpm_settings SET public_api_history = true`);

    const tv = await (await get(`/laws/${s.law}/text-versions`)).json() as any;
    expect(tv).toMatchObject({ wording: 'draft', note: 'aipolicy shows what each text says. It does not rate a change.' });
    expect(tv.text_versions.map((x: any) => [x.id, x.is_current])).toEqual([[s.cur, false], [t.id, true]]);   // the planned proposal (no answer) is not shown
    const h = await (await get(`/laws/${s.law}/provisions/${P}/history`)).json() as any;
    expect(h.versions.map((v: any) => [v.text_version.id, v.change_kind, v.value, v.approval_basis])).toEqual([[s.cur, 'first_coding', 'absent', 'person_review'], [t.id, 'text_change', 'present', 'person_review']]);
    const ch = await (await get(`/laws/${s.law}/changes`)).json() as any;
    expect(ch.comparison.counts.answer_differs).toBe(1);
    expect(ch.comparison.corrections.map((c: any) => c.change_kind)).toEqual(['correction']);
    expect(ch.comparison.questions.find((x: any) => x.provision === KEYS[0]).class).not.toBe('answer_differs');
    const since = await (await get(`/changes?since=2026-01-01`)).json() as any;
    expect(new Set(since.changes.map((c: any) => c.change_kind))).toEqual(new Set(['text_change', 'correction']));
    expect((await get(`/changes?since=yesterday`)).status).toBe(400);
    const m = await (await get('/matrix')).json() as any;
    expect(m.cells[s.law][P]).toMatchObject({ value: 'present', history_count: 2, last_change_kind: 'text_change', text_version: { id: t.id } });
    const asOf = await (await get(`/matrix?as_of=${new Date().toISOString().slice(0, 10)}`)).json() as any;
    expect(asOf).toMatchObject({ as_of_axis: 'answer_date' });
    expect(asOf.cells[s.law][P].value).toBe('present');
    expect((await get('/matrix?as_of=2026-13-40')).status).toBe(400);

    const csv = await (await get('/history.csv')).text();
    const lines = csv.replace(/^﻿/, '').split('\r\n');
    expect(lines[1]).toBe(HISTORY_CSV_COLUMNS.map((c) => `"${c}"`).join(','));
    expect(csv).toContain(`"'=HYPERLINK(""https://evil.example"") was not found."`);
    for (const body of [JSON.stringify(tv), JSON.stringify(h), JSON.stringify(ch), JSON.stringify(since), csv, await (await get('/history.json')).text()]) {
      expect(body).not.toContain('Test Reviewer');
      expect(body).not.toMatch(/approved_by|review_note/);
    }
    expect((await get('/text-versions.csv')).status).toBe(200);
    expect((await get('/law-links.csv')).status).toBe(200);
  });

  it('the admin screens: text watch, queue with its seeded sample, diff in place, decisions by a person; the switch is the Super Administrator\'s', async () => {
    const ctx = await setup();
    const s = await movedLaw(ctx);
    const { t } = await newerText(ctx, s);
    const admin = await staffCaller(ctx, 'admin', 'Test Admin'), sup = await staffCaller(ctx, 'super_admin');
    const sig = await admin('GET', '/law-provisions/versions/signals');
    expect(sig.status).toBe(200);
    expect(((await sig.json()) as any).public_history).toBe(false);   // the switch as it stands (default off)
    const queue = await (await admin('GET', '/law-provisions/versions/queue')).json() as any;
    const g = queue.groups.find((x: any) => x.text_version_id === t.id);
    expect(g.counts).toEqual({ differs: 1, carried_forward: KEYS.length - 1, correction: 0, back_coding: 0 });
    expect(g.sample).toHaveLength(5);
    expect((await (await admin('GET', '/law-provisions/versions/queue')).json() as any).groups.find((x: any) => x.text_version_id === t.id).sample).toEqual(g.sample);
    const diff = await (await admin('GET', `/law-provisions/versions/diff?law=${s.law}&to=${t.id}`)).json() as any;
    const row = diff.questions.find((x: any) => x.provision === P);
    expect(row).toMatchObject({ class: 'answer_differs', from: { value: 'absent' }, to: { value: 'present', state: 'candidate' } });
    expect(row.in_place).toMatchObject({ found: true });
    expect(row.in_place.spans[0].text).toContain(QUOTE);
    const ids = g.items.map((i: any) => i.id);
    expect((await admin('POST', '/law-provisions/versions/decide', { ids: [ids[0]], decision: 'reject' })).status).toBe(400);
    const ok = await (await admin('POST', '/law-provisions/versions/decide', { ids: ids.slice(1), decision: 'approve' })).json() as any;
    expect(ok.done).toHaveLength(ids.length - 1);
    expect((await admin('PUT', '/law-provisions/versions/public-api-history', { on: true })).status).toBe(403);
    // answers of a text that is not the current one are published now (the new text waits for its last answer): the switch may go on
    expect((await sup('PUT', '/law-provisions/versions/public-api-history', { on: true })).status).toBe(200);
    expect(((await (await admin('GET', '/law-provisions/versions/signals')).json()) as any).public_history).toBe(true);
    const tl = await (await admin('GET', `/law-provisions/versions/timeline?law=${s.law}&provision=${P}`)).json() as any;
    expect(tl.versions.length).toBeGreaterThanOrEqual(2);
  });
});
