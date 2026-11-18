// M4.8 (change detection everywhere) and M2.7 (Law & Standards change monitoring). Local fixtures only: fake fetchers
// for the watched official pages and listings, rows written as the evidence sync and the Hub crawler write them. Proves:
// a changed document → diff → affected records → field-level suggestions with old/new passages → review tasks and
// proposals, never an edit; a record version only when a person applies the change; a 404 is a "source unavailable"
// task and never a status change; legal-change rules per language (no AI); listings; the legal timeline; roles.
import { describe, it, expect } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import type { Db } from '../src/db.js';
import { paragraphsOf, fingerprintsOf, diffParagraphs, datesIn, valueInText, instrumentNumbers, packFp, unpackFp } from '../src/modules/changes/text.js';
import { matchLegalEvents, mentionsAi } from '../src/modules/changes/rules.js';
import { scanChanges, routeChanges, recordUnavailable, decideSuggestion, priorityOf, subjectInfo } from '../src/modules/changes/detect.js';
import { runLawMonitor, runChangeDetection } from '../src/jobs/change-detect.js';
import { processListedItems, syncWatches, legalTimeline } from '../src/intel/change-monitor.js';
import { applyProposal } from '../src/intel/records.js';
import { recordVersion } from '../src/modules/publishing/versions.js';
import { syncReview } from '../src/modules/review/sync.js';
import { submitDocument } from '../src/modules/connectors/registry.js';

type Routes = Record<string, () => Response | Promise<Response>>;
function web(routes: Routes) {
  const calls: string[] = [];
  const fetcher = async (url: string) => {
    calls.push(url);
    const r = routes[url] ?? (url.endsWith('/robots.txt') ? () => new Response('User-agent: *\nAllow: /') : () => new Response('not here', { status: 404 }));
    return r();
  };
  return { fetcher, calls };
}
const html = (...paras: string[]) => () => new Response(`<html lang="en"><body><main>${paras.map((p) => `<p>${p}</p>`).join('')}</main></body></html>`, { headers: { 'content-type': 'text/html; charset=utf-8' } });
async function addSource(db: Db, s: Record<string, unknown> & { id: string }) {
  const v: Record<string, unknown> = { name: `Source ${s.id}`, category: 'government', authority_tier: 1, authority_basis: 'manual', origin: 'registry', added_by: 'test', collection: 'automatic', access: 'public',
    enabled: true, datasets: ['law-and-standards'], connector: 'html_page', ...s };
  const keys = Object.keys(v);
  await db.query(`INSERT INTO src_sources (${keys.join(', ')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(', ')})`, keys.map((k) => v[k]));
}
async function addRecord(db: Db, r: Record<string, unknown>) {
  const v = { kind: 'legal', subtype: 'regulation', status: 'in_force', state: 'published', country: 'GB', verified_by: 'test', ...r };
  const keys = Object.keys(v);
  const id = (await db.query<{ id: string }>(`INSERT INTO intel_records (${keys.join(', ')}, published_at) VALUES (${keys.map((_, i) => `$${i + 1}`).join(', ')}, now()) RETURNING id::text AS id`, keys.map((k) => (v as any)[k]))).rows[0]!.id;
  await recordVersion(db, 'intel_records', id, { by: 'test', origin: 'test' });
  return id;
}
let claimNo = 0;
async function addClaim(db: Db, c: { subject_type: string; subject_id: string; field: string; document_id: string; quote?: string | null; claim_text?: string | null; value_in_text?: boolean | null }) {
  await db.query(`INSERT INTO ev_claims (subject_type, subject_id, field, claim_text, document_id, quote, quote_found, value_in_text, method, origin_table, origin_id, origin_hash, created_by)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'human','test',$9,'h','test')`, [c.subject_type, c.subject_id, c.field, c.claim_text ?? null, c.document_id, c.quote ?? null, c.quote ? true : null, c.value_in_text ?? null, `c${++claimNo}`]);
}
const docOf = async (db: Db, url: string) => (await db.query<{ id: string }>(`SELECT id::text AS id FROM doc_documents WHERE url_key = aip_url_key($1)`, [url])).rows[0]!.id;
const rows = async (db: Db, sql: string, p: unknown[] = []) => (await db.query<any>(sql, p)).rows;

const ACT = 'https://law.example/act';
const P1 = 'Article 1. This Regulation lays down harmonised rules on artificial intelligence systems placed on the market.';
const P2 = 'Adopted by the Parliament on 13 June 2024 after the second reading of the proposal.';
const P3 = 'Article 99. This Regulation shall enter into force on 1 August 2025 in all Member States.';
const P3b = 'Article 99. This Regulation shall enter into force on 1 September 2026 in all Member States.';
const P2b = 'Adopted by the Parliament after the second reading of the proposal, with the agreed changes.';
const P4 = 'Article 100. This Regulation is amended by Regulation 2026/55 of the Parliament.';

describe('change detection: pure functions', () => {
  it('paragraph fingerprints and a compact diff', () => {
    const a = paragraphsOf(`${P1}\n${P2}\n\n${P3}`), b = paragraphsOf(`${P1}\n${P2b}\n${P3b}\n${P4}`);
    const fa = fingerprintsOf(a), fb = fingerprintsOf(b);
    expect(fa).toHaveLength(3);
    expect(unpackFp(packFp(fa))).toEqual(fa);
    const d = diffParagraphs(fa, fb, { oldParas: a, newParas: b, keepText: true });
    expect(d.stats).toEqual({ old_paragraphs: 3, new_paragraphs: 4, unchanged: 1, removed: 2, added: 3 });
    expect(d.hunks).toHaveLength(1);
    expect(d.hunks[0]).toMatchObject({ a: 1, b: 1, del: 2, add: 3 });
    expect(d.hunks[0]!.add_text).toContain(P4);
    expect(diffParagraphs(fa, fb).hunks[0]!.add_text).toBeUndefined();   // no excerpts unless a copy may be kept
  });
  it('dates in several languages, at the precision written; claimed values; instrument numbers', () => {
    expect(datesIn('enters into force on 1 August 2025').map((d) => d.value)).toEqual(['2025-08-01']);
    expect(datesIn('entre en vigueur le 1er janvier 2027').map((d) => d.value)).toEqual(['2027-01-01']);
    expect(datesIn('tritt am 1. März 2026 in Kraft').map((d) => d.value)).toEqual(['2026-03-01']);
    expect(datesIn('entrará en vigor el 2 de agosto de 2026').map((d) => d.value)).toEqual(['2026-08-02']);
    expect(datesIn('published 2024-07-12 and on 12.07.2024; from June 2026').map((d) => d.value)).toEqual(['2024-07-12', '2024-07-12', '2026-06']);
    expect(valueInText(P3, '2025-08')).toBe(true);
    expect(valueInText(P3, '2025-09-01')).toBe(false);
    expect(valueInText(P1, 'harmonised rules on artificial intelligence (original title: x)')).toBe(true);
    expect(instrumentNumbers('Regulation (EU) 2024/1689 and Decree No. 12-2023')).toEqual(expect.arrayContaining(['2024/1689', '12-2023']));
  });
  it('legal-change rules per language, without AI', () => {
    const ev = (t: string, language?: string) => matchLegalEvents(t, { language }).map((m) => `${m.rule}${m.date ? `@${m.date}` : ''}`);
    expect(ev(P4, 'en')).toEqual(['amendment:en']);
    expect(ev('Le décret n° 2019-123 est abrogé à compter du 1er janvier 2027.', 'fr')).toEqual(['repeal:fr@2027-01-01']);
    expect(ev('Dieses Gesetz tritt am 1. März 2026 in Kraft.', 'de')).toEqual(['entry_into_force:de@2026-03-01']);
    expect(ev('This Regulation shall enter into force on the day following its publication.', 'en')).toEqual([]);   // no date: nothing new
    expect(ev('Consulta pública sobre el anteproyecto de ley de inteligencia artificial.', 'es')).toEqual(['draft:es', 'consultation:es']);
    expect(ev('The Office has been abolished and replaced by the new Authority.', 'en')).toEqual(['institutional_change:en']);
    expect(mentionsAi("Consultation sur l'intelligence artificielle")).toBe(true);
    expect(mentionsAi('Consultation on fishing quotas')).toBe(false);
  });
  it('priority by dataset and field importance', () => {
    const law = subjectInfo('intel_records')!, reg = subjectInfo('algo_systems')!;
    expect(priorityOf(law, 'in_force_on', 'value_changed')).toBe(2);
    expect(priorityOf(law, 'summary', 'quote_missing')).toBe(5);
    expect(priorityOf(reg, 'policy_area', 'quote_missing')).toBe(7);
    expect(priorityOf(law, 'source', 'source_unavailable')).toBe(3);
    expect(subjectInfo('im_cases')!.dataset).toBe('incident-map');
    expect(subjectInfo('enf_actions')!.dataset).toBe('enforcement');
  });
});

describe('change detection: a changed official page (M4.8 + M2.7)', () => {
  it('diff → affected claims → suggestions → proposals; the record is not edited until a person approves', async () => {
    const ctx = await setup();
    const { db } = ctx;
    await addSource(db, { id: 'gb-law', website: 'https://law.example', licence: 'CC BY 4.0' });
    const rec = await addRecord(db, { title: 'Sample AI Regulation', official_url: ACT, in_force_on: '2025-08-01', adopted_on: '2024-06-13' });
    let page = html(P1, P2, P3);
    const { fetcher } = web({ [ACT]: () => page() });
    const m1 = await runLawMonitor(db, { fetcher, gapMs: 0, listings: false });
    expect(m1.watches).toMatchObject({ added: 1, active: 1 });
    expect(m1.checked).toMatchObject({ checked: 1, first_version: 1 });
    const doc = await docOf(db, ACT);
    await addClaim(db, { subject_type: 'intel_records', subject_id: rec, field: 'in_force_on', document_id: doc, quote: 'This Regulation shall enter into force on 1 August 2025', claim_text: '2025-08-01' });
    await addClaim(db, { subject_type: 'intel_records', subject_id: rec, field: 'adopted_on', document_id: doc, claim_text: '2024-06-13', value_in_text: true });
    await addClaim(db, { subject_type: 'intel_records', subject_id: rec, field: 'title', document_id: doc, quote: 'harmonised rules on artificial intelligence systems' });
    const before = await rows(db, `SELECT * FROM intel_records WHERE id = $1`, [rec]);
    // A week later the page has changed.
    page = html(P1, P2b, P3b, P4);
    await db.query(`UPDATE chg_watches SET next_check_at = now() - interval '1 minute'`);
    const m2 = await runLawMonitor(db, { fetcher, gapMs: 0, listings: false });
    expect(m2.checked).toMatchObject({ checked: 1, changed: 1 });

    const [ch] = await rows(db, `SELECT * FROM chg_changes WHERE kind = 'content_changed'`);
    expect(ch).toMatchObject({ text_basis: 'stored_text', excerpts_kept: true, affected: 1, material: true, state: 'routed' });
    expect(ch.stats).toMatchObject({ old_paragraphs: 3, new_paragraphs: 4, unchanged: 1 });
    expect(JSON.stringify(ch.diff)).toContain('Article 100');
    const sug = Object.fromEntries((await rows(db, `SELECT * FROM chg_suggestions ORDER BY id`)).map((s) => [`${s.kind}:${s.field}${s.rule.startsWith('amendment') ? ':amendment' : ''}`, s]));
    expect(Object.keys(sug).sort()).toEqual(['legal_event:in_force_on', 'legal_event:status:amendment', 'value_changed:in_force_on', 'value_missing:adopted_on']);
    expect(sug['value_changed:in_force_on']).toMatchObject({ suggested_value: '2026-09-01', current_value: '2025-08-01', state: 'proposed', priority: 2, importance: 'high' });
    expect(sug['value_changed:in_force_on'].old_passage).toBe(P3);
    expect(sug['value_changed:in_force_on'].new_passage).toBe(P3b);
    expect(sug['value_missing:adopted_on']).toMatchObject({ state: 'open', old_passage: P2, new_passage: P2b, suggested_value: null });
    // The title quotation is still there: no suggestion for it.
    expect(Object.keys(sug).some((k) => k.endsWith(':title'))).toBe(false);

    // Proposals in the existing flow: one per distinct field change (two suggestions share the date proposal).
    const props = await rows(db, `SELECT * FROM intel_proposals ORDER BY created_at, id`);
    expect(props.map((p) => p.fields).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))).toEqual([{ in_force_on: '2026-09-01' }, { status: 'amended' }]);
    const dateProp = props.find((p) => p.fields.in_force_on)!;
    expect(dateProp).toMatchObject({ target_type: 'record', action: 'update', target_id: rec, status: 'pending', impact: 'high', previous: { in_force_on: '2025-08-01' } });
    expect(dateProp.review_reasons).toEqual(expect.arrayContaining(['Change to legal dates or bindingness']));
    expect(dateProp.evidence[0]).toMatchObject({ url: ACT, field: 'in_force_on', quote: P3b });
    expect(dateProp.extras.change_detection).toMatchObject({ old_passage: P3, new_passage: P3b, document_url: ACT });
    expect(props.find((p) => p.fields.status)!.review_reasons).toEqual(expect.arrayContaining(['Change of status', 'Rule amendment:en: Amendment']));
    // Nothing was edited: the record and its versions are as they were.
    expect(await rows(db, `SELECT * FROM intel_records WHERE id = $1`, [rec])).toEqual(before);
    expect((await rows(db, `SELECT count(*)::int AS n FROM rec_versions WHERE subject_id = $1`, [rec]))[0].n).toBe(1);

    // Review: two proposals in Verify, and the open suggestion as a "source changed" task (hub area).
    const r = await syncReview(db, 'test');
    expect(r.reconciliation.filter((x) => !x.ok)).toEqual([]);
    expect(r.stats.hub_proposal!.open).toBe(2);
    const [task] = await rows(db, `SELECT * FROM rev_tasks WHERE queue = 'source_change'`);
    expect(task).toMatchObject({ kind: 'source_change', dataset: 'law-and-standards', area: 'hub', subject_id: rec, title: 'Sample AI Regulation', link: `#/changes/${ch.id}`, risk: 'high' });
    expect(task.reasons).toEqual(['Value no longer stated: adopted_on']);

    // A person approves the date in Verify: the record changes there, versioned; the suggestions follow.
    await applyProposal(db, dateProp.id, { actor: 'Sample Editor' });
    await routeChanges(db);
    expect((await rows(db, `SELECT in_force_on FROM intel_records WHERE id = $1`, [rec]))[0].in_force_on).toBe('2026-09-01');
    const applied = await rows(db, `SELECT state, applied_version, decided_by FROM chg_suggestions WHERE proposal_id = $1`, [dateProp.id]);
    expect(applied).toHaveLength(2);
    const v = (await rows(db, `SELECT max(version)::int AS v FROM rec_versions WHERE subject_id = $1`, [rec]))[0].v;
    expect(v).toBeGreaterThan(1);
    expect(applied.every((s) => s.state === 'applied' && s.applied_version === v && s.decided_by === 'Sample Editor')).toBe(true);

    // The same retrieval again changes nothing; the scan does not report it a second time.
    await db.query(`UPDATE chg_watches SET next_check_at = now() - interval '1 minute'`);
    expect((await runLawMonitor(db, { fetcher, gapMs: 0, listings: false })).checked).toMatchObject({ unchanged: 1 });
    await scanChanges(db, { backfill: true });
    expect((await rows(db, `SELECT count(*)::int AS n FROM chg_changes`))[0].n).toBe(1);

    // Legal timeline (admin, Hub area): dates, versions, detected proposals, legal events, the source change.
    const tl = await legalTimeline(db, 'intel_records', rec);
    expect(new Set(tl!.entries.map((e) => e.kind))).toEqual(new Set(['legal_date', 'version', 'proposal_detected', 'decision', 'legal_event', 'source_change']));
    const editor = await staffCaller(ctx, 'editor');
    const res = await editor('GET', `/intel/timeline/intel_records/${rec}`);
    expect(res.status).toBe(200);
    expect(((await res.json()) as any).entries.some((e: any) => e.kind === 'legal_event' && /amendment:en/.test(e.title))).toBe(true);
    // Public "Changes over time" (owner decision 18 Nov 2026, night, item 8): published and applied only — the approved
    // date change with its source; never the pending status proposal, the open suggestion, the detected events or names.
    const pub = await ctx.callAnon('GET', `/v1/intel/records/${rec}/timeline`);
    expect(pub.status).toBe(200);
    const items = ((await pub.json()) as any).items;
    expect(items.map((e: any) => e.kind)).toEqual(['change', 'first_published']);
    expect(items[0]).toMatchObject({ approved: true, detected: true, fields: [{ field: 'in_force_on', from: '2025-08-01', to: '2026-09-01' }], sources: [{ url: ACT }] });
    const text = JSON.stringify(items);
    expect(text).not.toMatch(/amended|Sample Editor|adopted_on|source_change|legal_event|pending|verified_by/);
    expect((await ctx.callAnon('GET', `/v1/intel/records/00000000-0000-4000-8000-000000000000/timeline`)).status).toBe(404);
    await db.query(`UPDATE intel_records SET state = 'awaiting_verification' WHERE id = $1`, [rec]);
    expect((await ctx.callAnon('GET', `/v1/intel/records/${rec}/timeline`)).status).toBe(404);   // unpublished: nothing at all
    await db.query(`UPDATE intel_records SET state = 'published' WHERE id = $1`, [rec]);
    // Change pages: editors see the Law & Standards suggestions; analysts see the change but not those suggestions.
    expect(((await (await editor('GET', `/changes/${ch.id}`)).json()) as any).suggestions.length).toBe(4);
    const analyst = await staffCaller(ctx, 'analyst');
    const a = (await (await analyst('GET', `/changes/${ch.id}`)).json()) as any;
    expect([a.suggestions.length, a.hidden_suggestions]).toEqual([0, 4]);
    expect((await analyst('GET', `/intel/timeline/intel_records/${rec}`)).status).toBe(403);
    expect((await editor('POST', '/changes/run', {})).status).toBe(403);
    expect((await (await staffCaller(ctx, 'admin'))('POST', '/changes/run', {})).status).toBe(200);
  });

  it('metadata only (licence unknown): no copy, fingerprints kept, the claims still checked against the text in memory', async () => {
    const { db } = await setup();
    const url = 'https://unknown.example/guidance';
    const rec = await addRecord(db, { kind: 'policy', subtype: 'guideline', status: 'adopted', title: 'Sample guidance', official_url: url });
    let page = html(P1, P3);
    const { fetcher } = web({ [url]: () => page() });
    await runLawMonitor(db, { fetcher, gapMs: 0, listings: false });
    const doc = await docOf(db, url);
    await addClaim(db, { subject_type: 'intel_records', subject_id: rec, field: 'summary', document_id: doc, quote: 'harmonised rules on artificial intelligence systems' });
    const [v1] = await rows(db, `SELECT storage_policy, text_path, paragraph_fp, paragraphs FROM doc_versions WHERE document_id = $1`, [doc]);
    expect(v1).toMatchObject({ storage_policy: 'metadata_only', text_path: null, paragraphs: 2 });
    expect(v1.paragraph_fp).toMatch(/^[0-9a-f]{24}$/);
    page = html('Article 1. This guidance has been withdrawn and replaced.', P3);
    await db.query(`UPDATE chg_watches SET next_check_at = now() - interval '1 minute'`);
    await runLawMonitor(db, { fetcher, gapMs: 0, listings: false });
    const [ch] = await rows(db, `SELECT * FROM chg_changes`);
    expect(ch).toMatchObject({ text_basis: 'fingerprints', excerpts_kept: false });
    expect(ch.diff[0]).toEqual({ a: 0, b: 0, del: 1, add: 1 });
    const [s] = await rows(db, `SELECT * FROM chg_suggestions WHERE kind = 'quote_missing'`);
    expect(s).toMatchObject({ field: 'summary', state: 'open', importance: 'low' });
  });
});

describe('a missing page is not proof that a record is invalid', () => {
  it('404 → "source unavailable" task, no status change; closed when the source answers again', async () => {
    const ctx = await setup();
    const { db } = ctx;
    const url = 'https://court.example/decision/1';
    await db.query(`INSERT INTO im_cases (id, key, title, country, state) VALUES ('IM-AAAAAA','k1','Sample case','NL','published')`);
    const { fetcher } = web({ [url]: html(P1, P2) });
    await submitDocument(db, { url, actor: 'test', fetcher });
    const doc = await docOf(db, url);
    await addClaim(db, { subject_type: 'im_cases', subject_id: 'IM-AAAAAA', field: 'record', document_id: doc, quote: 'harmonised rules' });
    expect((await scanChanges(db)).baseline).toBe(true);
    // The link check (or a verification check) records a 404 retrieval of the source.
    await db.query(`INSERT INTO doc_versions (document_id, retrieved_at, retrieved_by, http_status, access, origin_table, origin_id) VALUES ($1, now(), 'link check', 404, 'not_found', 'test', 'v404')`, [doc]);
    const s1 = await scanChanges(db);
    expect(s1).toMatchObject({ unavailable: 1, content_changes: 0 });
    expect(await recordUnavailable(db, { documentId: doc, status: 410, detectedBy: 'test' })).toBeNull();   // one per outage
    const [sug] = await rows(db, `SELECT * FROM chg_suggestions`);
    expect(sug).toMatchObject({ kind: 'source_unavailable', dataset: 'incident-map', field: 'source', state: 'open' });
    expect(sug.rule).toMatch(/not proof/);
    await syncReview(db, 'test');
    const [task] = await rows(db, `SELECT * FROM rev_tasks WHERE queue = 'source_change'`);
    expect(task).toMatchObject({ kind: 'source_unavailable', dataset: 'incident-map', area: 'reports', subject_id: 'IM-AAAAAA', link: '#/incident-map/case/IM-AAAAAA'.replace(/.*/, task.link) });
    expect((await rows(db, `SELECT state FROM im_cases WHERE id = 'IM-AAAAAA'`))[0].state).toBe('published');

    // People decide: dismiss needs a note; "applied" needs a record version made in the case editor; roles.
    await expect(decideSuggestion(db, sug.id, { decision: 'dismissed', actor: 'x' })).rejects.toMatchObject({ code: 'note_required' });
    const analyst = await staffCaller(ctx, 'analyst');
    expect((await analyst('POST', `/changes/suggestions/${sug.id}/decide`, { decision: 'applied' })).status).toBe(400);
    expect((await (await staffCaller(ctx, 'editor'))('POST', `/changes/suggestions/${sug.id}/decide`, { decision: 'dismissed', note: 'x' })).status).toBe(404);   // not their dataset

    // The source answers again: the outage is closed and the task resolves.
    await db.query(`INSERT INTO doc_versions (document_id, retrieved_at, retrieved_by, http_status, checksum_sha256, origin_table, origin_id) VALUES ($1, now() + interval '1 second', 'link check', 200, 'abc', 'test', 'v200')`, [doc]);
    expect(await scanChanges(db)).toMatchObject({ available_again: 1 });
    expect((await rows(db, `SELECT state FROM chg_suggestions WHERE id = $1`, [sug.id]))[0].state).toBe('superseded');
    await syncReview(db, 'test');
    expect((await rows(db, `SELECT state FROM rev_tasks WHERE queue = 'source_change'`))[0].state).toBe('resolved');
  });

  it('a watched official page that answers 404 → unavailable task; a failed request is not judged', async () => {
    const { db } = await setup();
    const rec = await addRecord(db, { title: 'Sample act', official_url: 'https://gone.example/act' });
    await addRecord(db, { title: 'Other act', official_url: 'https://down.example/act' });
    const { fetcher } = web({ 'https://gone.example/act': () => new Response('gone', { status: 410 }), 'https://down.example/act': () => { throw Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' }); } });
    const r = await runLawMonitor(db, { fetcher, gapMs: 0, listings: false });
    expect(r.checked).toMatchObject({ checked: 2, unavailable: 1, not_judged: 1 });
    const sug = await rows(db, `SELECT subject_id, kind FROM chg_suggestions`);
    expect(sug).toEqual([{ subject_id: rec, kind: 'source_unavailable' }]);
    expect((await rows(db, `SELECT status, state FROM intel_records WHERE id = $1`, [rec]))[0]).toEqual({ status: 'in_force', state: 'published' });
    expect((await rows(db, `SELECT count(*)::int AS n FROM intel_proposals`))[0].n).toBe(0);
    expect((await rows(db, `SELECT last_outcome FROM chg_watches ORDER BY url`)).map((x) => x.last_outcome)).toEqual([expect.stringMatching(/^not_judged/), 'unavailable']);
  });
});

describe('Law & Standards change monitoring (M2.7)', () => {
  it('institutional change on an institution\'s website → an update proposal; approving updates the institution, versioned', async () => {
    const ctx = await setup(); const { db } = ctx;
    const inst = (await db.query<{ id: string }>(`INSERT INTO intel_institutions (country, name, type, website, state, published_at) VALUES ('GB','Sample AI Office','national_ai_office','https://office.example','published', now()) RETURNING id::text AS id`)).rows[0]!.id;
    await recordVersion(db, 'intel_institutions', inst, { by: 'test', origin: 'test' });
    let page = html('The Sample AI Office supervises artificial intelligence in the public sector and publishes guidance.', 'Contact us at the address below for any request.');
    const { fetcher } = web({ 'https://office.example/': () => page() });
    await runLawMonitor(db, { fetcher, gapMs: 0, listings: false });
    page = html('The Sample AI Office supervises artificial intelligence in the public sector and publishes guidance.', 'The Office has been abolished and its tasks were transferred to the new Authority.');
    await db.query(`UPDATE chg_watches SET next_check_at = now() - interval '1 minute'`);
    await runLawMonitor(db, { fetcher, gapMs: 0, listings: false });
    const [p] = await rows(db, `SELECT * FROM intel_proposals`);
    expect(p).toMatchObject({ target_type: 'institution', action: 'update', target_id: inst, fields: { status: 'abolished' }, previous: { status: 'active' } });
    expect((await rows(db, `SELECT status FROM intel_institutions WHERE id = $1`, [inst]))[0].status).toBe('active');
    await applyProposal(db, p.id, { actor: 'Sample Editor' });
    expect((await rows(db, `SELECT status, name FROM intel_institutions WHERE id = $1`, [inst]))[0]).toEqual({ status: 'abolished', name: 'Sample AI Office' });
    expect((await rows(db, `SELECT count(*)::int AS n FROM intel_institutions`))[0].n).toBe(1);   // updated, not created
    expect((await rows(db, `SELECT changes FROM rec_versions WHERE subject_id = $1 ORDER BY version DESC LIMIT 1`, [inst]))[0].changes.status).toEqual({ from: 'active', to: 'abolished' });
    // Public "Changes over time" of the institution: the approved status change with its source.
    const tl = ((await (await ctx.callAnon('GET', `/v1/intel/institutions/${inst}/timeline`)).json()) as any).items;
    expect(tl[0]).toMatchObject({ kind: 'change', approved: true, detected: true, fields: [{ field: 'status', from: 'active', to: 'abolished' }], sources: [{ url: 'https://office.example' }] });
    expect(tl.at(-1).kind).toBe('first_published');
    expect(JSON.stringify(tl)).not.toMatch(/Sample Editor/);
  });

  it('listed items of official legislative sources: matched by number → amendment proposal; an unmatched AI consultation → create proposal', async () => {
    const { db } = await setup();
    const rec = await addRecord(db, { country: 'EU', title: 'Regulation (EU) 2024/1689 laying down harmonised rules on artificial intelligence' });
    const r = await processListedItems(db, { sourceId: null, items: [
      { url: 'https://oj.example/2026-77', title: 'Commission Regulation (EU) 2026/77 amending Regulation (EU) 2024/1689 as regards the annexes' },
      { url: 'https://gouv.example/c1', title: "Consultation publique sur les lignes directrices relatives à l'intelligence artificielle" },
      { url: 'https://gouv.example/c2', title: 'Consultation publique sur les quotas de pêche' },
    ] });
    expect(r).toMatchObject({ items: 3, matched: 1, events: 1, new_instruments: 1, proposals: 1 });
    const [ev] = await rows(db, `SELECT * FROM chg_legal_events WHERE subject_id = $1`, [rec]);
    expect(ev).toMatchObject({ event_type: 'amendment', origin: 'listed_item', match_basis: 'instrument number 2024/1689', rule: 'amendment:en' });
    await routeChanges(db);
    const props = await rows(db, `SELECT action, target_id, fields, review_reasons, confidence FROM intel_proposals ORDER BY action`);
    expect(props[0]).toMatchObject({ action: 'create', target_id: null, confidence: 'low', fields: { kind: 'consultation', subtype: 'public_consultation', status: 'open', official_url: 'https://gouv.example/c1' } });
    expect(props[0].review_reasons).toEqual(expect.arrayContaining(['New legal instrument']));
    expect(props[1]).toMatchObject({ action: 'update', target_id: rec, fields: { status: 'amended' } });
    // The same items again create nothing new.
    expect(await processListedItems(db, { sourceId: null, items: [{ url: 'https://oj.example/2026-77', title: 'Commission Regulation (EU) 2026/77 amending Regulation (EU) 2024/1689 as regards the annexes' }] })).toMatchObject({ events: 0 });
  });

  it('the Hub crawler\'s versions of a watched page (hub-recheck, AI off) → change → repeal proposal', async () => {
    const { db } = await setup();
    const url = 'https://gouv.example/decret-2019-123';
    const rec = await addRecord(db, { country: 'FR', title: 'Décret relatif aux systèmes algorithmiques', official_url: url, original_language: 'fr' });
    await syncWatches(db);
    expect((await runChangeDetection(db)).scan.baseline).toBe(true);
    const oldText = 'Article 1. Le présent décret encadre les systèmes algorithmiques des administrations.\nArticle 2. Les administrations publient la liste de leurs algorithmes.';
    const newText = `${oldText}\nArticle 3. Le décret n° 2019-123 est abrogé à compter du 1er janvier 2027.`;
    const x = (await db.query<{ id: string }>(`INSERT INTO intel_documents (url, canonical_url, text, content_hash, language, state, record_id) VALUES ($1,$1,$2,'h2','fr','retrieved',$3) RETURNING id::text AS id`, [url, newText, rec])).rows[0]!.id;
    await db.query(`INSERT INTO intel_document_versions (document_id, content_hash, text) VALUES ($1,'h1',$2)`, [x, oldText]);
    const r = await runChangeDetection(db);
    expect(r.scan).toMatchObject({ crawler_versions_scanned: 1, content_changes: 1, legal_events: 1 });
    expect(r.routed.proposed).toBe(1);
    const [p] = await rows(db, `SELECT fields, review_reasons, extras FROM intel_proposals`);
    expect(p.fields).toEqual({ status: 'repealed' });
    expect(p.extras.change_detection.new_passage).toMatch(/abrogé/);
    expect((await rows(db, `SELECT status FROM intel_records WHERE id = $1`, [rec]))[0].status).toBe('in_force');
  });
});
