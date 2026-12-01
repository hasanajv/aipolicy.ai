// The pre-publication accuracy recheck of 1 Dec 2026 (api/data/releases/2026-12-01/accuracy-recheck/): the data step that
// applies its corrections reproducibly, and the code fixes it found (code-fixes.md §1, §3, §4, §9).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import type { Db } from '../src/db.js';
import '../src/modules/datasets/index.js';
import { applyRelease, type Manifest } from '../src/jobs/data-release.js';
import { precisionOf } from '../src/jobs/accuracy-corrections.js';
import { observatory } from '../src/modules/observatory/registry.js';
import { createRecord, loadRecord, publishByOwnerDecision } from '../src/modules/observatory/store.js';
import { templateSummary } from '../src/modules/observatory/template-summary.js';
import { commonRecord } from '../src/modules/knowledge/records.js';
import { politeClient, LINK_CHECK_HEADERS } from '../src/incidents/monthly.js';

const API = path.resolve(__dirname, '..');
const ENF = observatory('enforcement')!;
const BASIS = 'pre-publication accuracy recheck, 1 Dec 2026, source quoted';
const NEWS = 'https://dpa.example.org/news/fine', DECISION = 'https://dpa.example.org/decisions/2024-17.pdf';

async function published(db: Db, key: string, o: { name?: string } = {}) {
  const r = await createRecord(db, ENF, { key, fields: { title: `Sample fine by the Sample DPA (${key})`, country: 'NL', authority_name: 'Sample DPA', respondent_name: 'Sample company', action_type: 'regulatory',
    procedural_status: 'final_decision', finding: 'violation', alleged_violation: 'Automated decisions without human review (sample).', decided_on: '2026-05-04', status_as_of: '2026-06-01', outcome: 'Order to comply (sample).',
    appeal_status: 'none_known', final_status: 'final', official_decision_url: NEWS, ...(o.name ? { ai_system_name: o.name } : {}),
    summary: 'A sample decision of the sample authority on automated credit scoring, recorded for this test of the accuracy recheck step.' },
  sources: [{ url: NEWS, title: 'News item (sample)', source_type: 'official_decision', role: 'establishes_status', supports: 'The fine and its amount', ok: true }] }, { name: 'first editor', kind: 'system' });
  await publishByOwnerDecision(db, ENF, r.id, { approver: 'Owner decision of 24 Nov 2026', publisher: 'Initial collections 2026-11-24 publication', reference: 'Owner decision (test)', note: 'test', checkedOn: '2026-11-24' });
  // the state the recheck found: a published record without its decision date
  await db.query(`UPDATE enf_actions SET decided_on = NULL WHERE id = $1`, [r.id]);
  await db.query(`UPDATE obs_records SET date_key = NULL WHERE id = $1`, [r.id]);
  return r.id;
}
const stepOf = (file: string, extra: Record<string, unknown> = {}) => ({ id: 'accuracy-corrections', kind: 'accuracy-corrections', file, by: 'accuracy-recheck-test', basis: BASIS, ...extra });
const run = (db: Db, step: any) => applyRelease(db, { release: '2026-12-01', manifest_version: 1, steps: [step] } as Manifest, { live: false, confirmApprovals: false, log: () => {} });
const fileOf = (corrections: unknown[]) => { const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'aipolicy-test-recheck-')), 'corrections.json'); fs.writeFileSync(f, JSON.stringify({ corrections })); return f; };

describe('data release step accuracy-corrections', () => {
  it('the manifest of 1 Dec 2026 names the recheck, applies every high row and holds 12 medium rows with a reason', () => {
    const m = JSON.parse(fs.readFileSync(path.join(API, 'data/releases/2026-12-01.json'), 'utf8')) as Manifest;
    const ids = m.steps.map((s) => s.id);
    expect(ids.indexOf('accuracy-corrections')).toBeGreaterThan(0);
    expect(ids.indexOf('accuracy-corrections')).toBeLessThan(ids.indexOf('checks'));
    const s = m.steps.find((x) => x.id === 'accuracy-corrections')!;
    expect(s.basis).toBe(BASIS);
    const rows = JSON.parse(fs.readFileSync(path.join(API, 'data', s.file), 'utf8')).corrections as any[];
    const held = new Set((s.hold as any[]).map((h) => `${h.record_id}|${h.field}`));
    expect(rows.length).toBe(82);
    expect(rows.filter((c) => c.confidence === 'high' && held.has(`${c.record_id}|${c.field}`))).toEqual([]);
    expect(rows.filter((c) => held.has(`${c.record_id}|${c.field}`)).length).toBe(12);
    expect((s.hold as any[]).every((h) => h.reason.length > 40)).toBe(true);
    // partial dates stay partial
    for (const c of rows.filter((x) => x.date_precision)) expect(precisionOf(c.new)).toBe(c.date_precision);
  });

  it('applies a correction to a published record as a versioned change with the basis shown; a replay changes nothing', async () => {
    const { db } = await setup();
    const a = await published(db, 'test:a'), b = await published(db, 'test:b'), c = await published(db, 'test:c'), d = await published(db, 'test:d');
    await db.query(`UPDATE enf_actions SET decided_on = '2020-01-01' WHERE id = $1`, [d]);   // changed since the check read it
    await db.query(`UPDATE obs_records SET date_key = '2020-01-01' WHERE id = $1`, [d]);
    const file = fileOf([
      { record_id: a, dataset: 'enforcement', field: 'decided_on', old: null, new: '2024-02-23', quote: 'Date 23 February 2024 Type News', source_url: NEWS, date_basis: 'official_announcement', date_precision: 'day', confidence: 'medium' },
      { record_id: b, dataset: 'enforcement', field: 'decided_on', old: null, new: '2018', quote: 'Date of issue: xx 2018', source_url: DECISION, date_basis: 'stated_in_document', date_precision: 'year', confidence: 'high' },
      { record_id: c, dataset: 'enforcement', field: 'decided_on', old: null, new: '2016-03-28', quote: 'Filed 03/28/16', source_url: NEWS, date_basis: 'stated_in_document', date_precision: 'day', confidence: 'medium' },
      { record_id: d, dataset: 'enforcement', field: 'decided_on', old: null, new: '2021-05-05', quote: 'x', source_url: NEWS, date_basis: 'stated_in_document', date_precision: 'day', confidence: 'high' },
    ]);
    const step = stepOf(file, { hold: [{ record_id: c, field: 'decided_on', reason: 'A person confirms which of two orders the record means.' }], new_sources: { [DECISION]: { source_type: 'official_decision', title: 'Decision (sample)' } } });
    const versions = async (id: string) => (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM rec_versions WHERE subject_type = 'enf_actions' AND subject_id = $1`, [id])).rows[0]!.n;
    const v0 = await versions(a);
    const r1 = (await run(db, step)).steps[0]!;
    expect(r1.status).toBe('done');
    expect(r1.result).toMatchObject({ rows: 4, applied: 2, held: 1, conflicts: 1, refused: 0, already_applied: 0, applied_by_confidence: { high: 1, medium: 1 } });

    // a: the date, the main date, the basis in the source's public "supports" text, the source's words as its quotation
    const ra = (await loadRecord(db, ENF, a))!;
    expect(ra).toMatchObject({ decided_on: '2024-02-23', date_key: '2024-02-23', state: 'published' });
    expect(ra.sources[0]).toMatchObject({ url: NEWS, quote: 'Date 23 February 2024 Type News' });
    expect(ra.sources[0]!.supports).toBe('The fine and its amount. Date basis: Decided 2024-02-23, taken from this announcement by the authority or a party, not from the decision or filing itself.');
    // who first added the source stays (no provenance lost by rewriting the list)
    expect((await db.query<{ added_by: string }>(`SELECT added_by FROM obs_sources WHERE record_id = $1`, [a])).rows[0]!.added_by).toBe('first editor');
    // the trail: history, a new version, and a public change-log line, each naming the recheck
    expect(await versions(a)).toBeGreaterThan(v0);
    const h = (await db.query<any>(`SELECT actor, actor_kind, action, note FROM obs_history WHERE record_id = $1 AND action = 'corrected_by_check'`, [a])).rows;
    expect(h[0]).toMatchObject({ actor: 'accuracy-recheck-test', actor_kind: 'system' });
    expect(h[0].note).toContain('Pre-publication accuracy recheck, 1 Dec 2026, source quoted');
    const ch = (await db.query<any>(`SELECT change, note, created_by FROM obs_changes WHERE record_id = $1`, [a])).rows;
    expect(ch.some((x: any) => x.change === 'updated' && /accuracy recheck, 1 Dec 2026/.test(x.note) && /Decided: empty → 2024-02-23/.test(x.note))).toBe(true);

    // b: a year stays a year; the source the check read is ADDED (the existing one is kept)
    const rb = (await loadRecord(db, ENF, b))!;
    expect(rb).toMatchObject({ decided_on: '2018', date_key: '2018' });
    expect(rb.sources.map((s) => s.url)).toEqual([NEWS, DECISION]);
    expect(rb.sources[1]!.supports).toContain('Year only: the source gives no month or day.');

    // c: held for a person; d: changed since the check, left alone
    expect((await loadRecord(db, ENF, c))!.decided_on ?? null).toBeNull();
    expect((await loadRecord(db, ENF, d))!.decided_on).toBe('2020-01-01');
    const details = (r1.result as any).details as any[];
    expect(details.find((x) => x.record_id === c)).toMatchObject({ outcome: 'held', reason: 'A person confirms which of two orders the record means.' });
    expect(details.find((x) => x.record_id === d)!.outcome).toBe('conflict');

    // replay: nothing changes, no new version, no new change-log line
    const v1 = await versions(a), n1 = ch.length;
    const r2 = (await run(db, step)).steps[0]!;
    expect(r2.result).toMatchObject({ applied: 0, already_applied: 2, held: 1, conflicts: 1, records_changed: 0 });
    expect(await versions(a)).toBe(v1);
    expect((await db.query(`SELECT 1 FROM obs_changes WHERE record_id = $1`, [a])).rows.length).toBe(n1);
    // the step is written to the activity log
    expect((await db.query(`SELECT 1 FROM admin_audit WHERE action LIKE 'Data release 2026-12-01: step accuracy-corrections%'`)).rows.length).toBe(2);
  });

  it('refuses a step without a named basis, and a date padded beyond the precision the check states', async () => {
    const { db } = await setup();
    const a = await published(db, 'test:p');
    const file = fileOf([{ record_id: a, dataset: 'enforcement', field: 'decided_on', old: null, new: '2018-01-01', source_url: NEWS, date_basis: 'stated_in_document', date_precision: 'year', confidence: 'high' }]);
    expect((await run(db, { ...stepOf(file), basis: '' })).steps[0]!.status).toBe('failed');
    const r = (await run(db, stepOf(file))).steps[0]!;
    expect(r.result).toMatchObject({ applied: 0, refused: 1 });
    expect((await loadRecord(db, ENF, a))!.decided_on ?? null).toBeNull();
  });

  // Persona usability review 2 (1 Dec 2026), D3 and D4: the same route, a second file and step.
  it('the manifest applies the persona-review corrections after the recheck and before the checks; both rows name a quoted source', () => {
    const m = JSON.parse(fs.readFileSync(path.join(API, 'data/releases/2026-12-01.json'), 'utf8')) as Manifest;
    const ids = m.steps.map((s) => s.id);
    expect(ids.indexOf('persona-review-corrections')).toBe(ids.indexOf('accuracy-corrections') + 1);
    expect(ids.indexOf('persona-review-corrections')).toBeLessThan(ids.indexOf('checks'));
    const s = m.steps.find((x) => x.id === 'persona-review-corrections')!;
    expect(s.kind).toBe('accuracy-corrections');
    const rows = JSON.parse(fs.readFileSync(path.join(API, 'data', s.file), 'utf8')).corrections as any[];
    expect(rows.map((c) => [c.record_id, c.field, c.old, c.new === 'EU' ? 'EU' : typeof c.new])).toEqual([['EN-ECC1A6EF', 'appeal_note', null, 'string'], ['EN-E602BCA1', 'country', 'IE', 'EU']]);
    for (const c of rows) { expect(c.confidence).toBe('high'); expect(c.quote.length).toBeGreaterThan(40); expect(c.source_url).toMatch(/^https:\/\/(www\.garanteprivacy\.it|ec\.europa\.eu)\//); }
    expect(rows.some((c) => c.field === 'procedural_status')).toBe(false);   // D3: the status keeps its value; it gets its source
  });

  it('writes the notice a source carries into that source (quotation and "supports"), and moves a record to the jurisdiction of its authority', async () => {
    const { db } = await setup();
    const a = await published(db, 'test:s'), b = await published(db, 'test:t');
    await db.query(`UPDATE enf_actions SET decided_on = '2026-05-04' WHERE id = ANY($1)`, [[a, b]]);
    const NOTICE = 'The decision was removed from the website following judgment n. 1/2026, which upheld the opposition';
    const file = fileOf([
      { record_id: a, dataset: 'enforcement', field: 'appeal_note', old: null, new: 'Opposition upheld by the court, judgment n. 1/2026', quote: NOTICE, source_url: NEWS, confidence: 'high', source_supports: 'The procedural status: a notice on this page states the judgment.' },
      { record_id: b, dataset: 'enforcement', field: 'country', old: 'NL', new: 'EU', quote: 'The Commission has opened proceedings.', source_url: NEWS, confidence: 'high', source_supports: 'Jurisdiction: the authority is the Commission.' },
    ]);
    const r1 = (await run(db, stepOf(file, { id: 'persona-review-corrections' }))).steps[0]!;
    expect(r1.result).toMatchObject({ applied: 2, refused: 0, conflicts: 0, records_changed: 2 });
    const ra = (await loadRecord(db, ENF, a))!;
    expect(ra.state).toBe('published');
    expect(ra.sources.map((s) => s.url)).toEqual([NEWS]);   // no source removed or replaced
    expect(ra.sources[0]!.quote).toBe(NOTICE);
    expect(ra.sources[0]!.supports).toBe('The fine and its amount. The procedural status: a notice on this page states the judgment.');
    const rb = (await loadRecord(db, ENF, b))!;
    expect(rb.country).toBe('EU');
    expect(rb.sources[0]!.supports).toContain('Jurisdiction: the authority is the Commission.');
    expect((await db.query(`SELECT 1 FROM obs_changes WHERE record_id = $1 AND change = 'updated'`, [b])).rows.length).toBeGreaterThan(0);
    const r2 = (await run(db, stepOf(file, { id: 'persona-review-corrections' }))).steps[0]!;
    expect(r2.result).toMatchObject({ applied: 0, already_applied: 2, records_changed: 0 });
  });
});

describe('template summary: a name with its own quotation marks (EN-147DFD07)', () => {
  it('keeps inner marks single instead of doubling them', async () => {
    const { db } = await setup();
    const id = await published(db, 'test:q', { name: '"Party affinity" (Parteiaffinität) scores' });
    const s = templateSummary(ENF, (await loadRecord(db, ENF, id))!)!;
    expect(s).toContain('about “‘Party affinity’ (Parteiaffinität) scores”');
    expect(s).not.toMatch(/“"|"”/);
    const plain = await published(db, 'test:q2', { name: 'Horizon' });
    expect(templateSummary(ENF, (await loadRecord(db, ENF, plain))!)).toContain('about “Horizon”');
  });
});

describe('Law & Standards "Data as of" is the date of the data, not of the request', () => {
  it('/v1/intel/stats and /dashboard serve data_as_of = the latest change to a published record', async () => {
    const ctx = await setup();
    const get = async (p: string) => (await (await ctx.call('GET', p)).json()) as any;
    expect((await get('/v1/intel/stats')).data_as_of ?? null).toBeNull();   // no data: no date (never today's)
    await ctx.db.query(`INSERT INTO intel_records (kind, subtype, country, title, status, state, published_at, updated_at) VALUES
      ('legal','law','NL','Sample Act','in_force','published',now(),'2026-11-25T18:48:48Z'), ('legal','law','NL','Older Act','in_force','published',now(),'2026-10-01T00:00:00Z'),
      ('legal','law','NL','Unpublished Act','in_force','awaiting_verification',NULL,'2026-11-30T00:00:00Z')`);
    await ctx.db.query(`UPDATE intel_records SET updated_at = CASE title WHEN 'Sample Act' THEN '2026-11-25T18:48:48Z'::timestamptz WHEN 'Older Act' THEN '2026-10-01T00:00:00Z'::timestamptz ELSE '2026-11-30T00:00:00Z'::timestamptz END`);
    const s = await get('/v1/intel/stats');
    expect(new Date(s.data_as_of).toISOString()).toBe('2026-11-25T18:48:48.000Z');
    expect(s.data_as_of).not.toBe(s.generated_at);
    expect(Date.now() - new Date(s.generated_at).getTime()).toBeLessThan(60_000);
    expect(new Date((await get('/v1/intel/dashboard')).data_as_of).toISOString()).toBe('2026-11-25T18:48:48.000Z');
  });
});

describe('Knowledge Engine record layer (migration 366)', () => {
  it('Law & Standards: the verification run date is the last-checked date; an official evidence address fills an empty source address, a secondary one never does', async () => {
    const { db } = await setup();
    const rec = async (title: string, o: Record<string, unknown> = {}) => {
      const v = { kind: 'legal', subtype: 'law', country: 'NL', title, status: 'in_force', state: 'published', ...o }; const k = Object.keys(v);
      return (await db.query<{ id: string }>(`INSERT INTO intel_records (${k.join(',')}) VALUES (${k.map((_, i) => `$${i + 1}`).join(',')}) RETURNING id::text AS id`, Object.values(v))).rows[0]!.id;
    };
    const verified = await rec('Verified Act', { official_url: 'https://gazette.example.org/act', verification_outcome: 'verified_primary', verification_at: '2026-11-20T00:00:00Z', last_verified_at: '2026-11-21T00:00:00Z' });
    const secondary = await rec('Secondary Act', { verification_outcome: 'secondary_only', verification_at: '2026-11-22T00:00:00Z' });
    const official = await rec('Act with official evidence', { verification_outcome: 'unable_to_verify', verification_at: '2026-11-23T00:00:00Z' });
    const ungraded = await rec('Act with ungraded evidence');
    await db.query(`INSERT INTO intel_evidence (record_id, field, url, grade) VALUES ($1::uuid,'record','https://lawfirm.example.org/note','E'), ($2::uuid,'record','https://blog.example.org/x','D'),
      ($2::uuid,'record','https://gazette.example.org/official-text','A'), ($3::uuid,'record','https://somewhere.example.org/y',NULL)`, [secondary, official, ungraded]);
    const row = async (id: string) => (await db.query<any>(`SELECT source_url, source_type, last_verified_at, last_verified_basis FROM ke_records WHERE record_key = $1`, [`intel_records:${id}`])).rows[0];
    expect(await row(verified)).toMatchObject({ source_url: 'https://gazette.example.org/act', last_verified_basis: 'verified' });
    expect(new Date((await row(verified)).last_verified_at).toISOString()).toBe('2026-11-21T00:00:00.000Z');
    const s = await row(secondary);
    expect(s).toMatchObject({ source_url: null, last_verified_basis: 'verification_run' });   // secondary evidence is never shown as the source address
    expect(new Date(s.last_verified_at).toISOString()).toBe('2026-11-22T00:00:00.000Z');
    expect(await row(official)).toMatchObject({ source_url: 'https://gazette.example.org/official-text', source_type: 'evidence grade A', last_verified_basis: 'verification_run' });
    expect(await row(ungraded)).toMatchObject({ source_url: null, last_verified_at: null, last_verified_basis: null });
    // the stored fields keep their meaning: nothing was copied into official_url
    expect((await db.query<any>(`SELECT official_url FROM intel_records WHERE id = $1::uuid`, [official])).rows[0].official_url).toBeNull();
    // the public record says "Last checked" beside a secondary outcome, never "verified"
    const pub = await commonRecord(db, 'law-and-standards', secondary, { publicOnly: false });
    expect(pub!.verification).toMatchObject({ last_verified_basis: 'verification_run', last_verified_label: 'Last checked' });
  });

  it('Incident Map: without a link check or a review the date is the sources\' retrieval date, labelled "Sources last read"', async () => {
    const { db } = await setup();
    await db.query(`INSERT INTO im_cases (id, key, title, summary, country, state) VALUES ('IM-AAAAA1','k1','Sample case one (sample)','Sample.','GB','published'), ('IM-AAAAA2','k2','Sample case two (sample)','Sample.','GB','published'),
      ('IM-AAAAA3','k3','Sample case three (sample)','Sample.','GB','published')`);
    await db.query(`INSERT INTO im_sources (case_id, position, url, retrieved_at) VALUES ('IM-AAAAA1', 0, 'https://a.example.org/1', '2026-11-17T10:00:00Z'), ('IM-AAAAA1', 1, 'https://a.example.org/2', '2026-11-26T09:00:00Z'),
      ('IM-AAAAA2', 0, 'https://a.example.org/3', '2026-11-17T10:00:00Z'), ('IM-AAAAA3', 0, 'https://a.example.org/4', NULL)`);
    await db.query(`UPDATE im_cases SET last_checked_at = '2026-11-28T00:00:00Z' WHERE id = 'IM-AAAAA2'`);
    const row = async (id: string) => (await db.query<any>(`SELECT last_verified_at, last_verified_basis FROM ke_records WHERE record_key = $1`, [`im_cases:${id}`])).rows[0];
    const one = await row('IM-AAAAA1');
    expect(one.last_verified_basis).toBe('sources_last_read');
    expect(new Date(one.last_verified_at).toISOString()).toBe('2026-11-26T09:00:00.000Z');
    const two = await row('IM-AAAAA2');
    expect(two.last_verified_basis).toBe('link_check_or_review');
    expect(new Date(two.last_verified_at).toISOString()).toBe('2026-11-28T00:00:00.000Z');
    expect(await row('IM-AAAAA3')).toMatchObject({ last_verified_at: null, last_verified_basis: null });
    const pub = await commonRecord(db, 'incident-map', 'IM-AAAAA1', { publicOnly: false });
    expect(pub!.verification.last_verified_label).toBe('Sources last read');
    expect(pub!.verification.last_verified_label).not.toMatch(/verif/i);
  });
});

describe('link check: Accept headers and HTTP 202', () => {
  it('sends browser Accept headers with every request (the Publications Office refuses a request without them)', async () => {
    const seen: { url: string; method: string; accept: string | null; lang: string | null }[] = [];
    const reader = politeClient({ gapMs: 0, fetcher: async (u: string, init: RequestInit) => {
      const h = new Headers(init.headers as any);
      if (/robots\.txt$/.test(u)) return new Response('', { status: 404 });
      seen.push({ url: u, method: init.method ?? 'GET', accept: h.get('accept'), lang: h.get('accept-language') });
      // the Publications Office: 400 without an Accept header that names a document type
      return /text\/html/.test(h.get('accept') ?? '') ? new Response('', { status: 200 }) : new Response('', { status: 400 });
    } });
    const r = await reader.check('https://publications.europa.eu/resource/celex/32016R0679');
    expect(r).toMatchObject({ ok: true, status: 200 });
    expect(seen.length).toBeGreaterThan(0);
    for (const s of seen) { expect(s.accept).toBe(LINK_CHECK_HEADERS.Accept); expect(s.lang).toBe(LINK_CHECK_HEADERS['Accept-Language']); }
    expect(LINK_CHECK_HEADERS.Accept).toMatch(/text\/html/);
    expect(LINK_CHECK_HEADERS.Accept).toMatch(/application\/xhtml\+xml/);
  });
  it('HTTP 202 (a script challenge, as eur-lex answers a program) is "cannot be judged", not "opens"', async () => {
    const reader = politeClient({ gapMs: 0, fetcher: async (u: string) => (/robots\.txt$/.test(u) ? new Response('', { status: 404 }) : new Response('', { status: 202 })) });
    const r = await reader.check('https://eur-lex.europa.eu/eli/reg/2016/679/oj');
    expect(r.ok).toBeNull();
    expect(r.status).toBe(202);
    expect(r.note).toMatch(/check by hand/);
  });
});

describe('the site prints the data date and the truthful label', () => {
  const site = (p: string) => fs.readFileSync(path.join(API, '../site/src', p), 'utf8');
  it('the Law & Standards dashboard prints data_as_of under "Data as of" and in the citation, never the request time', () => {
    const src = site('components/hub/HubDashboard.jsx');
    expect(src).toContain('fill(D.asOf, { date: day(d.data_as_of) })');
    expect(src).toContain('citationParts(d?.data_as_of, day)');
    expect(src).not.toMatch(/D\.asOf[^\n]*generated_at/);
    expect(src).not.toMatch(/D\.citation[^\n]*generated_at/);
  });
  it('the record page labels a retrieval date "Sources last read", exactly', () => {
    const texts = JSON.parse(site('content/record-sheet.json'));
    expect(texts.sheet.sourcesLastRead).toBe('Sources last read');
    expect(site('components/ds/record/RecordSheet.jsx')).toMatch(/last_verified_basis === 'sources_last_read' \? S\.sheet\.sourcesLastRead/);
    expect(site('components/ds/record/model.js')).toMatch(/last_verified_basis === 'sources_last_read' \? C\.sourcesRead/);
  });
});
