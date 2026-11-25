// AI Incident Map: snapshot build and import, the publication rule, the public API, the admin API and the monthly check.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { describe, it, expect } from 'vitest';
import { setup, ticketFor } from './helpers.js';
import { hashSecret } from '../src/crypto.js';
import { validateCase, publicId } from '../src/incidents/validate.js';
import { buildSnapshot } from '../src/incidents/build-snapshot.js';
import { importSnapshot, PREVIEW_PUBLISHER } from '../src/incidents/import.js';
import { LEGAL_STATUSES, STATUS_GROUPS, statusGroupOf, FEED_SEEDS } from '../src/incidents/constants.js';
import { publishCase, moveCase, checklist, loadCase } from '../src/incidents/store.js';
import { runMonthly, keywordMatcher, incidentsDue, incidentsJob, queueRun, INCIDENTS_JOB } from '../src/incidents/monthly.js';
import { INCIDENT_ADMIN_ROUTES } from '../src/admin/incidents.js';
import { MONTHLY_DEFAULTS } from '../src/intel/monthly.js';
import { JOBS, runJob } from '../src/worker.js';
import { unzipStore } from '../src/core/zip.js';
import { checkLoadR, parseCsv as parseRCsv } from './r-check.js';

const W = { 'x-admin-request': '1' };
type Ctx = Awaited<ReturnType<typeof setup>>;
const src = (n: number, over: Record<string, unknown> = {}) => ({ url: `https://court.example/doc-${n}`, title: `Document ${n}`, publisher: 'Example Court', type: 'court_ruling', date: '2021-03-01', language: 'en',
  retrieved_at: '2026-11-17T10:00:00Z', http_status: 200, supports: 'Establishes the ruling.', ...over });
const kase = (key: string, over: Record<string, unknown> = {}) => ({
  key, title: `Case ${key}`, case_name: null, summary: 'A public body used an automated system to select people for checks. A court found that the selection was unlawful and ordered the body to stop using it in that form.',
  what_the_system_did: 'It scored claimants for risk and selected files for manual checks.', country: 'NL', other_countries: [], place: null, lat: null, lon: null, date_start: '2014', date_key: '2021-03-01',
  sector: 'social_benefits', system_name: 'RiskScore', system_type: 'risk_scoring_or_fraud_detection', ai_involved: 'rule_based_automation', deployer: 'Example Benefits Office', deployer_type: 'public_body', developer: null,
  harm_types: ['discrimination'], affected_groups: ['benefit claimants'], protected_grounds: ['nationality_or_migration_status'], people_affected: 'about 26,000 families', legal_status: 'final_court_ruling',
  status_as_of: '2021-03-01', outcome: 'System stopped.', sanction_amount: null, sanction_currency: null, subject_position: null, evidence_grade: 'A',
  timeline: [{ date: '2014', event: 'The system is introduced.', source: 0 }, { date: '2021-03-01', event: 'The court rules.', source: 0 }], sources: [src(1), src(2, { type: 'press', publisher: 'Example Daily' })],
  related: [{ kind: 'law', note: 'General Data Protection Regulation, Article 22', url: 'https://eur-lex.example/gdpr' }], collector_confidence: 'high', review_note: null, ...over });

const CASES = [
  kase('nl-established-a'),
  kase('us-pending-b', { country: 'US', place: 'Detroit, Michigan', lat: 42.33, lon: -83.05, sector: 'policing_and_security', system_type: 'facial_or_biometric_recognition', ai_involved: 'ai_or_machine_learning', deployer: 'Example Police Department',
    deployer_type: 'police_or_justice', harm_types: ['wrongful_arrest_or_detention', 'discrimination'], protected_grounds: ['race_or_ethnicity'], legal_status: 'pending_litigation', status_as_of: '2024-02-10', date_key: '2024-02-10', date_start: '2023-01',
    subject_position: 'The department denies the allegations, according to its court filing.', collector_confidence: 'medium', review_note: 'Check the date of the filing.', evidence_grade: 'A', title: 'A man in Detroit alleges a wrongful arrest after a face match',
    sources: [src(3), src(4)], timeline: [{ date: '2024-02-10', event: 'The complaint is filed.', source: 0 }] }),
  kase('gb-reported-c', { country: 'GB', sector: 'education', system_type: 'education_assessment_or_proctoring', legal_status: 'reported_only', evidence_grade: 'C', collector_confidence: 'medium', date_key: '2020-08', status_as_of: '2020-08',
    subject_position: 'No public statement found in the sources consulted', sources: [src(5, { type: 'press' }), src(6, { type: 'press' })], sanction_amount: null, deployer: 'Example Exams Board' }),
  kase('fr-regulator-d', { country: 'FR', sector: 'consumer_and_platforms', legal_status: 'regulator_decision', collector_confidence: 'high', date_key: '2022-10-20', status_as_of: '2022-10-20', sanction_amount: 20000000, sanction_currency: 'EUR',
    deployer: '=Example Biometrics Inc', deployer_type: 'company', harm_types: ['privacy_or_data_protection_violation'], protected_grounds: ['none_stated'], sources: [src(7, { type: 'regulator_decision' })] }),
  kase('au-settled-e', { country: 'AU', legal_status: 'settlement_no_admission', subject_position: null, collector_confidence: 'medium', date_key: '2020-11', status_as_of: '2020-11', sources: [src(8)] }),   // no subject position: checklist open
];
function research(cases: unknown[] = CASES, extraLines: string[] = []) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'im-research-'));
  fs.writeFileSync(path.join(root, 'SPEC.md'), '# spec');
  fs.mkdirSync(path.join(root, 'europe'));
  fs.writeFileSync(path.join(root, 'europe', 'cases.jsonl'), [...cases.map((c) => JSON.stringify(c)), ...extraLines].join('\n') + '\n');
  return root;
}
function snapshot(cases: unknown[] = CASES, extraLines: string[] = []) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'im-snap-'));
  return buildSnapshot(research(cases, extraLines), '2026-11', out);
}
async function staff(ctx: Ctx, role: string) {
  const email = `${role}@x.org`;
  await ctx.db.query(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,$3,$4,false) ON CONFLICT DO NOTHING`, [email, `The ${role}`, role, await hashSecret('correct horse battery')]);
  const res = await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...W }, body: JSON.stringify({ email, password: 'correct horse battery' }) });
  const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0]!;
  return (method: string, p: string, body?: unknown) => ctx.app.request('/admin/api/incidents' + p, { method, headers: { 'content-type': 'application/json', cookie, ...W }, body: body === undefined ? undefined : JSON.stringify(body) });
}
const get = async (ctx: Ctx, p: string) => { const r = await ctx.call('GET', '/v1/incidents' + p); return { status: r.status, body: r.status === 200 && (r.headers.get('content-type') ?? '').includes('json') ? await r.json() as any : null, res: r }; };
const ID = (key: string) => publicId(key);
const stateOf = async (ctx: Ctx, key: string) => (await ctx.db.query<any>(`SELECT state FROM im_cases WHERE key = $1`, [key])).rows[0]?.state;

describe('incident map: validation and snapshot', () => {
  it('validates a row against the specification and never guesses', () => {
    expect(validateCase(kase('ok-one')).case?.id).toBe(publicId('ok-one'));
    expect(validateCase('x').errors).toEqual(['not a JSON object']);
    const bad = validateCase(kase('Bad Key', { country: 'Netherlands', sector: 'welfare', sources: [{ url: 'ftp://x' }], date_key: 'March 2021', harm_types: ['sadness'] }));
    expect(bad.case).toBeNull();
    expect(bad.errors.join(' | ')).toMatch(/key .* is not a slug/);
    expect(bad.errors.join(' | ')).toMatch(/country/);
    expect(bad.errors.join(' | ')).toMatch(/sector: unknown value/);
    expect(bad.errors.join(' | ')).toMatch(/date_key/);
    expect(bad.errors.join(' | ')).toMatch(/harm_types: at least one/);
    expect(bad.errors.join(' | ')).toMatch(/sources: at least one/);
    const w = validateCase(kase('warn-one', { lat: 52.1, lon: null, legal_status: 'pending_litigation', subject_position: '', title: 'x'.repeat(95), protected_grounds: ['age', 'height'] }));
    expect(w.case).not.toBeNull();
    expect(w.case!.lat).toBeNull();   // an incomplete coordinate is not stored: the case is counted on its country
    expect(w.case!.protected_grounds).toEqual(['age']);
    expect(w.warnings.join(' | ')).toMatch(/subject_position is empty/);
    expect(w.warnings.join(' | ')).toMatch(/title has 95 characters/);
    // a timeline entry keeps pointing at its source when a source without an address is dropped
    const t = validateCase(kase('tl-case', { sources: [{ title: 'no url' }, src(1)], timeline: [{ date: '2020', event: 'x', source: 1 }, { date: 'soon', event: 'y', source: 7 }] })).case!;
    expect(t.sources).toHaveLength(1);
    expect(t.timeline).toEqual([{ date: '2020', event: 'x', source: 0 }, { date: null, event: 'y', source: null }]);
  });

  it('builds a snapshot: invalid rows are skipped and reported, one case per key, checksums in the manifest', () => {
    const s = snapshot([...CASES, kase('nl-established-a', { title: 'Later line wins' }), { key: 'broken', title: 'No fields' }], ['{"key": "half-written', '']);
    expect(s.manifest.counts.cases).toBe(5);
    expect(s.manifest.counts.skipped_invalid).toBe(2);
    expect(s.manifest.counts.duplicates_by_key).toBe(1);
    expect(s.rows.find((r) => r.key === 'nl-established-a')!.title).toBe('Later line wins');
    expect(s.manifest.counts.by_status_group).toEqual({ not_upheld: 0, established: 2, alleged_or_pending: 2, reported: 1 });
    expect(s.manifest.counts.would_publish_with_publish_established).toBe(2);
    expect(s.manifest.collectors_without_file).toEqual(['north_america', 'rest_of_world', 'core_and_genai']);
    const report = JSON.parse(fs.readFileSync(path.join(s.out, 'validation-report.json'), 'utf8'));
    expect(report.skipped.map((x: any) => x.errors[0])).toEqual(expect.arrayContaining([expect.stringMatching(/bad JSON/), expect.stringMatching(/is missing/)]));
    for (const f of ['cases.json.gz', 'validation-report.json', 'demo-cases.json']) expect(s.manifest.files[f]!.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(new Set(s.rows.map((r) => r.id)).size).toBe(5);
    expect(s.rows.every((r) => /^IM-[0-9A-F]{6}$/.test(r.id))).toBe(true);
  });

  it('maps every legal status to exactly one status group', () => {
    for (const code of Object.keys(LEGAL_STATUSES)) expect(STATUS_GROUPS.filter((g) => g.statuses.includes(code)), code).toHaveLength(1);
    expect(statusGroupOf('acknowledged_by_operator')).toBe('established');
    expect(statusGroupOf('settlement_no_admission')).toBe('alleged_or_pending');
    expect(statusGroupOf('study_or_audit_finding')).toBe('reported');
    expect(LEGAL_STATUSES.settlement_no_admission!.definition).toMatch(/A settlement is not a finding of wrongdoing/);
  });
});

describe('incident map: import and the publication rule', () => {
  it('imports everything in review by default: nothing is public without a person', async () => {
    const ctx = await setup();
    const s = snapshot();
    const r = await importSnapshot(ctx.db, { dir: s.out });
    expect(r).toMatchObject({ added: 5, added_in_review: 5, added_published: 0, by_state: { in_review: 5 } });
    expect((await get(ctx, '/dashboard')).body.totals.cases).toBe(0);
    expect((await get(ctx, '/cases')).body.total).toBe(0);
    expect((await get(ctx, '/dashboard')).body.data_as_of).toBeNull();
    expect((await get(ctx, '/dataset')).status).toBe(404);
    // a country centroid is never stored as a point
    const pts = (await ctx.db.query<any>(`SELECT key, lat, lon FROM im_cases WHERE lat IS NOT NULL`)).rows;
    expect(pts.map((p) => p.key)).toEqual(['us-pending-b']);
    // running it again changes nothing
    const again = await importSnapshot(ctx.db, { dir: s.out });
    expect(again).toMatchObject({ added: 0, updated: 0, unchanged: 5, by_state: { in_review: 5 } });
  });

  it('--publish-established publishes only grade A, high confidence, established cases, as "import (preview)"', async () => {
    const ctx = await setup();
    const r = await importSnapshot(ctx.db, { dir: snapshot().out, publishEstablished: true });
    expect(r).toMatchObject({ added_published: 2, added_in_review: 3 });
    const pub = (await ctx.db.query<any>(`SELECT key, published_by FROM im_cases WHERE state = 'published' ORDER BY key`)).rows;
    expect(pub).toEqual([{ key: 'fr-regulator-d', published_by: PREVIEW_PUBLISHER }, { key: 'nl-established-a', published_by: PREVIEW_PUBLISHER }]);
    expect((await get(ctx, '/cases')).body.total).toBe(2);
    // What the import published is the baseline, not news: left out of the list of changes unless asked for.
    const news = (await get(ctx, '/changes')).body;
    expect(news).toMatchObject({ total: 0, items: [], months: [], baseline: { cases: 2, included: false } });
    const all = (await get(ctx, '/changes?baseline=include')).body;
    expect(all.items.map((i: any) => [i.change, i.baseline])).toEqual([['added', true], ['added', true]]);
    expect(all.months[0]).toMatchObject({ added: 2 });
  });

  it('--publish-preview publishes every case that passes the blocking checklist points, whatever its group', async () => {
    const ctx = await setup();
    const s = snapshot();
    await importSnapshot(ctx.db, { dir: s.out });                       // first as on the live server
    expect((await get(ctx, '/cases')).body.total).toBe(0);
    const boss = await staff(ctx, 'admin');
    expect((await boss('POST', `/cases/${ID('gb-reported-c')}/reject`, { reason: 'Not in scope after review.' })).status).toBe(200);   // a person decided
    const r = await importSnapshot(ctx.db, { dir: s.out, publish: 'preview' });
    // au-settled-e has no subject position (blocking); gb-reported-c was rejected by a person and is never moved
    expect(r.published_existing).toBe(3);
    expect((await ctx.db.query<any>(`SELECT key FROM im_cases WHERE state = 'published' ORDER BY key`)).rows.map((x) => x.key)).toEqual(['fr-regulator-d', 'nl-established-a', 'us-pending-b']);
    expect(await stateOf(ctx, 'gb-reported-c')).toBe('rejected');
    expect(await stateOf(ctx, 'au-settled-e')).toBe('in_review');
    // a later snapshot with coordinates updates a case the import itself published (preview only)
    const s2 = snapshot(CASES.map((c) => (c.key === 'nl-established-a' ? { ...c, place: 'The Hague', lat: 52.08, lon: 4.31 } : c)));
    await importSnapshot(ctx.db, { dir: s2.out, publish: 'preview' });
    expect((await get(ctx, '/map')).body.points.map((p: any) => p.id).sort()).toEqual([ID('nl-established-a'), ID('us-pending-b')].sort());
  });

  it('a re-import updates cases in review, keeps fields an editor changed, and never changes an editorial state', async () => {
    const ctx = await setup();
    const s = snapshot();
    await importSnapshot(ctx.db, { dir: s.out });
    const boss = await staff(ctx, 'admin');
    const a = ID('nl-established-a'), b = ID('us-pending-b'), d = ID('fr-regulator-d');
    expect((await boss('PUT', `/cases/${a}`, { fields: { title: 'Edited by a person', lat: 52.37, lon: 4.9, place: 'Amsterdam' } })).status).toBe(200);
    expect((await boss('POST', `/cases/${b}/reject`, { reason: 'Duplicate of another case.' })).status).toBe(200);
    expect((await boss('POST', `/cases/${d}/publish`, {})).status).toBe(200);
    const next = CASES.map((c) => ({ ...c, title: `${c.title} (v2)`, outcome: 'New outcome text.', place: 'Utrecht', lat: 52.09, lon: 5.12, sources: [...(c.sources as any[]), src(99)] }));
    const r = await importSnapshot(ctx.db, { dir: snapshot([...next, kase('de-new-f', { country: 'DE' })]).out });
    expect(r).toMatchObject({ added: 1, added_in_review: 1, updated: 4, published_differs: 1, kept_editor_fields: 1 });
    const row = async (id: string) => (await ctx.db.query<any>(`SELECT title, outcome, place, lat, state, import_pending FROM im_cases WHERE id = $1`, [id])).rows[0];
    expect(await row(a)).toMatchObject({ title: 'Edited by a person', outcome: 'New outcome text.', place: 'Amsterdam', lat: 52.37, state: 'in_review' });   // the editor's fields stay; the others follow the snapshot
    expect(await row(b)).toMatchObject({ title: `${CASES[1]!.title} (v2)`, state: 'rejected', lat: 52.09 });   // updated, still rejected
    // a published case is never changed by an import: the difference waits for a person
    const pub = await row(d);
    expect(pub).toMatchObject({ title: 'Case fr-regulator-d', outcome: 'System stopped.', state: 'published' });
    expect(pub.import_pending.fields.map((f: any) => f.field)).toEqual(expect.arrayContaining(['title', 'outcome', 'sources']));
    expect((await get(ctx, `/cases/${d}`)).body.title).toBe('Case fr-regulator-d');
    expect((await get(ctx, `/cases/${d}`)).body.sources).toHaveLength(1);
    // …and a person applies it
    expect((await boss('POST', `/cases/${d}/import-pending`, { action: 'apply' })).status).toBe(200);
    expect((await get(ctx, `/cases/${d}`)).body).toMatchObject({ title: 'Case fr-regulator-d (v2)', outcome: 'New outcome text.' });
    expect((await get(ctx, `/cases/${d}`)).body.sources).toHaveLength(2);
    expect((await get(ctx, `/cases/${d}`)).body.history.map((h: any) => h.change)).toEqual(['updated', 'added']);
    expect(await stateOf(ctx, 'de-new-f')).toBe('in_review');
  });
});

describe('incident map: public API', () => {
  async function ready() {
    const ctx = await setup();
    // These tests read every public field of a three-case fixture: the completeness rule's threshold is switched off (0)
    // here (fields no published case has are still left out); the rule itself is tested in test/sparse-fields.test.ts.
    await ctx.db.query(`INSERT INTO cfg_values (key, value, updated_by) VALUES ('publication.sparse_field_threshold_percent', '0'::jsonb, 'test')`);
    await importSnapshot(ctx.db, { dir: snapshot().out });
    for (const key of ['nl-established-a', 'us-pending-b', 'fr-regulator-d']) await publishCase(ctx.db, ID(key), { by: 'Tester', anyway: true, canOverride: true });
    return ctx;
  }

  it('a case that is not published is invisible in every endpoint', async () => {
    const ctx = await ready();
    // gb-reported-c stays in review; au-settled-e is published and then unpublished
    const hidden = [ID('gb-reported-c'), ID('au-settled-e')];
    await publishCase(ctx.db, hidden[1]!, { by: 'Tester', anyway: true, canOverride: true });
    await ctx.db.query(`INSERT INTO im_corrections (case_id, note, created_by) VALUES ($1, 'A correction on a case that is withdrawn afterwards.', 'Tester')`, [hidden[1]]);
    expect((await get(ctx, `/cases/${hidden[1]}`)).status).toBe(200);
    await moveCase(ctx.db, hidden[1]!, 'unpublished', { by: 'Tester', reason: 'Complaint under review.' });
    expect((await ctx.db.query<any>(`SELECT state FROM im_cases WHERE id = ANY($1::text[]) ORDER BY state`, [hidden])).rows.map((r) => r.state)).toEqual(['in_review', 'unpublished']);
    const words = ['Example Exams Board', 'gb-reported-c', 'au-settled-e', 'Case gb-reported-c', 'Case au-settled-e', ...hidden];
    const absent = (text: string, where: string) => { for (const w of words) expect(text.includes(w), `${w} in ${where}`).toBe(false); };

    for (const id of hidden) {
      expect((await get(ctx, `/cases/${id}`)).status, id).toBe(404);
      expect((await get(ctx, `/cases/${id.toLowerCase()}`)).status).toBe(404);
    }
    const list = (await get(ctx, '/cases?pageSize=100')).body;
    expect(list.total).toBe(3);
    absent(JSON.stringify(list), 'list');
    expect(list.facets.country.map((f: any) => f.code).sort()).toEqual(['FR', 'NL', 'US']);
    expect(list.facets.status.map((f: any) => f.code)).not.toContain('reported_only');
    for (const q of ['q=Exams', 'q=Example+Exams+Board', `q=${hidden[0]}`, 'q=settled', 'country=GB', 'country=AU', 'status=reported_only', 'status=settlement_no_admission', 'status_group=reported', 'grade=C', 'sector=education']) {
      const r = (await get(ctx, `/cases?${q}`)).body;
      expect(r.total, q).toBe(0);
      expect(r.items, q).toEqual([]);
    }
    const dash = (await get(ctx, '/dashboard')).body;
    expect(dash.totals).toMatchObject({ cases: 3, countries: 3, established: 2, alleged_or_pending: 1, reported: 0 });
    expect(dash.by_country.map((c: any) => c.code).sort()).toEqual(['FR', 'NL', 'US']);
    expect(dash.by_status.map((s: any) => s.code)).not.toContain('reported_only');
    expect(dash.by_year.reduce((n: number, y: any) => n + y.n, 0)).toBe(3);
    absent(JSON.stringify(dash), 'dashboard');
    const map = (await get(ctx, '/map')).body;
    expect(map.countries.map((c: any) => c.code).sort()).toEqual(['FR', 'NL', 'US']);
    absent(JSON.stringify(map), 'map');
    for (const p of ['/timeline', '/timeline?events=all', '/timeline?from=2020&to=2020']) absent(JSON.stringify((await get(ctx, p)).body), p);
    expect((await get(ctx, '/timeline')).body.items).toHaveLength(3);
    const changes = (await get(ctx, '/changes')).body;
    expect(changes.total).toBe(3);
    expect(changes.items.map((i: any) => i.change)).toEqual(['added', 'added', 'added']);   // neither the publication nor the withdrawal of the unpublished case is listed
    expect(changes.months[0]).toMatchObject({ added: 3, withdrawn: 0 });
    absent(JSON.stringify(changes), 'changes');
    const csv = await (await ctx.call('GET', '/v1/incidents/export.csv')).text();
    expect(csv.trim().split('\r\n')).toHaveLength(4);
    absent(csv, 'csv');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await (await ctx.call('GET', '/v1/incidents/dataset')).arrayBuffer());
    expect(wb.getWorksheet('Cases')!.rowCount).toBe(4);
    let cells = '';
    wb.eachSheet((ws) => ws.eachRow((row) => { cells += ' ' + (row.values as unknown[]).join(' '); }));
    absent(cells, 'dataset');
    // the monthly archive of the published dataset does not contain it either
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'im-store-'));
    await runMonthly(ctx.db, { storageDir: dir, fetcher: async () => new Response('', { status: 404 }), gapMs: 0 }, { steps: ['snapshot'] });
    const jsonFile = (await ctx.db.query<any>(`SELECT storage_path FROM im_files WHERE kind = 'json'`)).rows[0].storage_path;
    absent(fs.readFileSync(path.join(dir, jsonFile), 'utf8'), 'archive json');
  });

  it('never returns internal fields', async () => {
    const ctx = await ready();
    await ctx.db.query(`UPDATE im_cases SET editor_notes = 'INTERNAL-EDITOR-NOTE', state_reason = 'INTERNAL-REASON'`);
    const b = ID('us-pending-b');
    const bodies = [await (await ctx.call('GET', `/v1/incidents/cases/${b}`)).text(), await (await ctx.call('GET', '/v1/incidents/cases')).text(), await (await ctx.call('GET', '/v1/incidents/export.csv')).text(),
      await (await ctx.call('GET', '/v1/incidents/dashboard')).text(), await (await ctx.call('GET', '/v1/incidents/changes')).text()];
    for (const t of bodies) for (const w of ['collector_confidence', 'review_note', 'Check the date of the filing', 'INTERNAL-EDITOR-NOTE', 'INTERNAL-REASON', 'editor_notes', 'edited_by', 'published_by', 'Tester', 'us-pending-b'])
      expect(t.includes(w), w).toBe(false);
  });

  it('meta, dashboard, map and timeline follow the contract', async () => {
    const ctx = await ready();
    const meta = (await get(ctx, '/meta')).body;
    for (const e of ['sector', 'system_type', 'harm_types', 'protected_grounds', 'legal_status', 'evidence_grade', 'deployer_type', 'ai_involved']) expect(meta.enums[e][0]).toMatchObject({ code: expect.any(String), label: expect.any(String) });
    expect(meta.enums.legal_status.every((s: any) => s.definition.length > 20)).toBe(true);
    expect(meta.status_groups.map((g: any) => [g.code, g.statuses.length])).toEqual([['established', 4], ['alleged_or_pending', 5], ['reported', 2], ['not_upheld', 2]]);
    expect(meta.schedule).toMatchObject({ day: 1, hour_utc: 0 });
    expect(meta.next_update).toMatch(/^\d{4}-\d{2}-01T00:00/);
    const d = (await get(ctx, '/dashboard')).body;
    expect(d.data_as_of).toMatch(/^20/);
    expect(d.totals).toMatchObject({ cases: 3, countries: 3, established: 2, alleged_or_pending: 1, reported: 0, not_upheld: 0, with_official_source: 3 });
    expect(d.by_year).toEqual([{ year: 2021, n: 1, established: 1, alleged_or_pending: 0, reported: 0, not_upheld: 0 }, { year: 2022, n: 1, established: 1, alleged_or_pending: 0, reported: 0, not_upheld: 0 }, { year: 2024, n: 1, established: 0, alleged_or_pending: 1, reported: 0, not_upheld: 0 }]);
    expect(d.by_harm.find((h: any) => h.code === 'discrimination')).toMatchObject({ label: 'Discrimination', n: 2 });
    expect(d.by_grounds.map((g: any) => g.code).sort()).toEqual(['nationality_or_migration_status', 'none_stated', 'race_or_ethnicity']);
    expect(d.by_deployer_type.map((x: any) => x.code).sort()).toEqual(['company', 'police_or_justice', 'public_body']);
    expect(d.sanctions).toMatchObject({ cases_with_amount: 1, largest: [{ id: ID('fr-regulator-d'), amount: 20000000, currency: 'EUR' }] });
    expect(d.latest).toHaveLength(3);
    expect(d.latest[0]).toMatchObject({ id: expect.stringMatching(/^IM-/), labels: { legal_status: expect.any(String) }, protected_grounds: expect.any(Array), deployer_type: expect.any(String) });
    const map = (await get(ctx, '/map')).body;
    expect(map.countries.find((c: any) => c.code === 'NL')).toMatchObject({ name: 'Netherlands', n: 1, established: 1 });
    expect(map.points).toEqual([expect.objectContaining({ id: ID('us-pending-b'), lat: 42.33, lon: -83.05, country: 'US', place: 'Detroit, Michigan', year: 2024, status_group: 'alleged_or_pending', sector: 'policing_and_security' })]);
    const tl = (await get(ctx, '/timeline')).body.items;
    expect(tl.map((i: any) => i.date)).toEqual(['2021-03-01', '2022-10-20', '2024-02-10']);
    expect(tl[0]).toMatchObject({ id: ID('nl-established-a'), year: 2021, country: 'NL', sector: 'social_benefits', status_group: 'established', event: 'The court rules.' });
    expect((await get(ctx, '/timeline?from=2022&to=2022')).body.items.map((i: any) => i.id)).toEqual([ID('fr-regulator-d')]);
    expect((await get(ctx, '/timeline?events=all&to=2015')).body.items.map((i: any) => i.event)).toEqual(['The system is introduced.', 'The system is introduced.']);
    expect((await get(ctx, '/timeline?from=March')).status).toBe(400);
  });

  it('cases: filters, search, sorting, paging, facets; one case in full', async () => {
    const ctx = await ready();
    const ids = async (q: string) => (await get(ctx, `/cases?${q}`)).body.items.map((i: any) => i.id);
    const a = ID('nl-established-a'), b = ID('us-pending-b'), d = ID('fr-regulator-d');
    expect(await ids('')).toEqual([b, d, a]);                       // newest key date first
    expect(await ids('sort=date&dir=asc')).toEqual([a, d, b]);
    expect(await ids('country=nl,fr&sort=country')).toEqual([d, a]);
    expect(await ids('status_group=established&sort=title')).toEqual([d, a]);
    expect(await ids('status=pending_litigation')).toEqual([b]);
    expect(await ids('harm=wrongful_arrest_or_detention,privacy_or_data_protection_violation&sort=title&dir=desc')).toEqual([d, b]);
    expect(await ids('grounds=race_or_ethnicity')).toEqual([b]);
    expect(await ids('ai=ai_or_machine_learning')).toEqual([b]);
    expect(await ids('deployer_type=company')).toEqual([d]);
    expect(await ids('year_from=2022&year_to=2023')).toEqual([d]);
    expect(await ids('q=detroit')).toEqual([b]);
    expect(await ids(`q=${a.toLowerCase()}`)).toEqual([a]);
    expect(await ids('pageSize=1&page=2')).toEqual([d]);
    for (const q of ['status=guilty', 'country=Netherlands', 'grade=D', 'sort=fame', 'harm=x', 'year_from=20']) expect((await get(ctx, `/cases?${q}`)).status, q).toBe(400);
    const list = (await get(ctx, '/cases?country=US')).body;
    expect(list).toMatchObject({ total: 1, page: 1, pageSize: 25, pages: 1 });
    expect(list.facets.country).toHaveLength(3);                    // a facet is counted without its own filter
    expect(list.facets.status_group).toEqual([{ code: 'alleged_or_pending', label: 'Alleged or pending', n: 1 }]);
    expect(list.items[0]).toMatchObject({ id: b, country: 'US', country_name: 'United States', place: 'Detroit, Michigan', date_start: '2023-01', date_key: '2024-02-10', sector: 'policing_and_security',
      system_type: 'facial_or_biometric_recognition', deployer: 'Example Police Department', harm_types: ['wrongful_arrest_or_detention', 'discrimination'], legal_status: 'pending_litigation', status_group: 'alleged_or_pending',
      evidence_grade: 'A', people_affected: 'about 26,000 families', protected_grounds: ['race_or_ethnicity'], deployer_type: 'police_or_justice', labels: { legal_status: 'Pending litigation', harm_types: ['Wrongful arrest or detention', 'Discrimination'] } });
    const one = (await get(ctx, `/cases/${b}`)).body;
    expect(one).toMatchObject({ id: b, title: 'A man in Detroit alleges a wrongful arrest after a face match', status_group: 'alleged_or_pending', subject_position: 'The department denies the allegations, according to its court filing.',
      subject_position_required: true, status_source_url: 'https://court.example/doc-3', lat: 42.33, corrections: [], right_of_reply: { contact: 'info@aipolicy.ai' } });
    expect(one.definitions.legal_status).toMatch(/allegations that have not been proven/);
    expect(one.sources[0]).toMatchObject({ index: 0, url: 'https://court.example/doc-3', type: 'court_ruling', type_label: 'Court ruling', publisher: 'Example Court', establishes_status: true, link_ok: null });
    expect(one.timeline).toEqual([{ date: '2024-02-10', event: 'The complaint is filed.', source: 0, source_url: 'https://court.example/doc-3' }]);
    expect(one.related[0]).toMatchObject({ kind: 'law', kind_label: 'Law' });
    expect(one.history).toEqual([expect.objectContaining({ change: 'added' })]);
    expect(one.published_at).toMatch(/^20/);
    expect((await get(ctx, '/cases/IM-ZZZZZZ')).status).toBe(404);
    expect((await get(ctx, '/cases/1')).status).toBe(404);
  });

  it('methodology, CSV with the formula guard, and the Excel workbook', async () => {
    const ctx = await ready();
    const m = (await get(ctx, '/methodology')).body;
    expect(m.what_it_is).toMatch(/a Swiss-based research project/);
    expect(JSON.stringify(m)).not.toMatch(/institute/i);
    expect(m.inclusion.rules.length).toBeGreaterThan(2);
    expect(m.evidence_grades.items.map((g: any) => g.code)).toEqual(['A', 'B', 'C']);
    expect(m.legal_statuses.groups[1].statuses.find((s: any) => s.code === 'settlement_no_admission').definition).toMatch(/not a finding of wrongdoing/);
    expect(m.right_of_reply.text).toMatch(/request a correction or to add its position/);
    expect(m.update.uses_ai).toBe(false);
    // Licence (migration 065) and the recommended citation, in /methodology and /meta
    expect(m.licence).toEqual({ id: 'CC-BY-4.0', name: 'Creative Commons Attribution 4.0 International', url: 'https://creativecommons.org/licenses/by/4.0/',
      scope: 'aipolicy\'s own work in this database (summaries, classifications, structure and codebook) is available under CC BY 4.0 — reuse with credit to aipolicy. Texts and data from other sources keep their own terms; see Sources.' });
    const day = m.data_as_of.slice(0, 10), today = new Date().toISOString().slice(0, 10);
    expect(m.citation).toEqual({ text: `aipolicy (${day.slice(0, 4)}). AI Incident Map, data as of ${day}. A Swiss-based research project. https://aipolicy.ai/registry/incident-map/ (accessed ${today}).`,
      version: null, data_as_of: m.data_as_of, accessed: today });
    const meta = (await get(ctx, '/meta')).body;
    expect(meta.licence).toEqual(m.licence);
    expect(meta.citation.text).toBe(m.citation.text);
    const res = await ctx.call('GET', '/v1/incidents/export.csv?status_group=established');
    expect(res.headers.get('link')).toBe('<https://creativecommons.org/licenses/by/4.0/>; rel="license"');   // the licence travels as a header
    expect(res.headers.get('content-type')).toMatch(/text\/csv/);
    expect(res.headers.get('x-total-count')).toBe('2');
    const bytes = new Uint8Array(await res.clone().arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);      // UTF-8 with a byte-order mark, so Excel reads the accents
    const csv = await res.text();
    expect(csv).toContain(`'=Example Biometrics Inc`);                // a cell that starts with = cannot be read as a formula
    // the body starts with the header row: no comment line ("Formal case name" only while a published case has one: the completeness rule)
    expect(csv.split('\r\n')[0]).toMatch(/^﻿?Case ID,Title,(Formal case name,)?Country code,Country/);
    expect(csv).toContain('Regulator decision');
    const wbRes = await ctx.call('GET', '/v1/incidents/dataset');
    expect(wbRes.headers.get('content-disposition')).toMatch(/aipolicy-ai-incident-map-\d{4}-\d{2}-\d{2}\.xlsx/);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await wbRes.arrayBuffer());
    expect(wb.worksheets.map((w) => w.name)).toEqual(['Read me', 'Cases', 'Sources', 'Timeline', 'Codebook']);
    expect(wbRes.headers.get('link')).toBe('<https://creativecommons.org/licenses/by/4.0/>; rel="license"');
    const readme = wb.getWorksheet('Read me')!.getColumn(1).values.map(String);
    expect(readme).toContain('Licence');
    expect(readme).toContain(`${m.licence.scope} Creative Commons Attribution 4.0 International (CC-BY-4.0): https://creativecommons.org/licenses/by/4.0/`);
    expect(readme).toContain('How to cite');
    expect(readme).toContain(m.citation.text);
    expect(wb.getWorksheet('Sources')!.rowCount).toBe(1 + 2 + 2 + 1);   // one row per source
    expect(wb.getWorksheet('Timeline')!.rowCount).toBe(1 + 2 + 1 + 2);
    const cases = wb.getWorksheet('Cases')!;   // the deployer's column, found by its header (columns follow the completeness rule)
    const deployers = cases.getColumn((cases.getRow(1).values as any[]).indexOf('Organisation that used the system')).values.map(String);
    expect(deployers).toContain(`'=Example Biometrics Inc`);
    // Both files need a reader account: nothing without one, the same file with a download ticket.
    for (const p of ['/v1/incidents/export.csv', '/v1/incidents/dataset']) {
      const anon = await ctx.callAnon('GET', p);
      expect(anon.status).toBe(401);
      expect(await anon.json()).toEqual({ error: 'sign_in_required' });
      const byTicket = await ctx.callAnon('GET', await ticketFor(ctx, p));
      expect(byTicket.status).toBe(200);
      expect(byTicket.headers.get('cache-control')).toBe('private, no-store');
      expect(byTicket.headers.get('link')).toContain('rel="license"');
    }
    expect((await ctx.db.query<any>(`SELECT format, count(*)::int AS n FROM reader_downloads WHERE database = 'incidents' GROUP BY 1 ORDER BY 1`)).rows).toEqual([{ format: 'csv', n: 2 }, { format: 'xlsx', n: 2 }]);
    // JSON and R (owner, 24 Nov 2026): the published cases of the CSV, typed and labelled from the dictionary.
    const json = await (await ctx.call('GET', '/v1/incidents/export.json')).json() as any;
    expect(json.cases.length).toBe(json.total);
    expect(json.cases.every((x: any) => /^IM-/.test(x.id))).toBe(true);
    const zip = unzipStore(new Uint8Array(await (await ctx.call('GET', '/v1/incidents/export.r.zip')).arrayBuffer()));
    const rf = Object.fromEntries([...zip].map(([k, v]) => [k.split('/').slice(1).join('/'), new TextDecoder().decode(v)]));
    const rep = checkLoadR(rf['load.R']!, { 'cases.csv': rf['cases.csv']! })['cases.csv']!;
    expect(parseRCsv(rf['cases.csv']!).length - 1).toBe(json.total);
    expect(rep.factors.legal_status).toBeTruthy();                   // codes in the data, labels in R
    expect(rep.factors.evidence_grade).toBeTruthy();
    expect(rep.classes.sources_count).toBe('integer');
    expect(rf['cases.csv']).toContain(`'=Example Biometrics Inc`);   // the same formula guard as the CSV
    expect((await ctx.db.query<any>(`SELECT format, count(*)::int AS n FROM reader_downloads WHERE database = 'incidents' AND format IN ('json','r') GROUP BY 1 ORDER BY 1`)).rows).toEqual([{ format: 'json', n: 1 }, { format: 'r', n: 1 }]);
    expect((await ctx.callAnon('GET', '/v1/incidents/cases')).status).toBe(200);   // reading stays public
  });
});

describe('incident map: admin', () => {
  async function ready() {
    const ctx = await setup();
    await importSnapshot(ctx.db, { dir: snapshot().out });
    return ctx;
  }

  it('every admin route answers 401 signed out, and 403 outside the Bias Registry roles', async () => {
    const ctx = await ready();
    expect(INCIDENT_ADMIN_ROUTES.length).toBeGreaterThan(25);
    for (const [m, p] of INCIDENT_ADMIN_ROUTES) {
      const r = await ctx.app.request('/admin/api/incidents' + p, { method: m, headers: { 'content-type': 'application/json', ...W }, body: m === 'GET' || m === 'DELETE' ? undefined : '{}' });
      expect(r.status, `${m} ${p}`).toBe(401);
    }
    expect((await ctx.app.request('/admin/api/automation/databases', { headers: W })).status).toBe(401);
    expect((await ctx.app.request(`/admin/api/incidents/cases/${ID('nl-established-a')}/publish`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status).not.toBe(200);   // no CSRF header
    const editor = await staff(ctx, 'editor');   // the Hub's role: not the Bias Registry
    for (const [m, p] of INCIDENT_ADMIN_ROUTES) expect((await editor(m, p, m === 'GET' || m === 'DELETE' ? undefined : {})).status, `${m} ${p}`).toBe(403);
    expect(await stateOf(ctx, 'nl-established-a')).toBe('in_review');
  });

  it('publishes through the checklist: warnings stop an analyst, an admin may publish anyway, and it is logged', async () => {
    const ctx = await ready();
    const analyst = await staff(ctx, 'analyst'), boss = await staff(ctx, 'admin');
    const a = ID('nl-established-a'), e = ID('au-settled-e');
    const ov = await (await analyst('GET', '')).json() as any;
    expect(ov.counts.by_state.find((s: any) => s.code === 'in_review').n).toBe(5);
    expect(ov.counts.by_status_group.map((g: any) => g.n)).toEqual([2, 2, 1, 0]);
    expect(ov.can).toMatchObject({ publish: true, publish_anyway: false });
    const one = await (await analyst('GET', `/cases/${e}`)).json() as any;
    expect(one.checklist.find((x: any) => x.id === 'subject_position')).toMatchObject({ ok: false });
    expect(one.checklist.filter((x: any) => !x.ok)).toHaveLength(1);
    expect(one.collector_confidence).toBe('medium');   // internal fields are in the admin view
    // an analyst publishes a clean case (as with Bias Reports)…
    expect(await (await analyst('POST', `/cases/${a}/publish`, {})).json()).toMatchObject({ state: 'published', open: [] });
    // …but cannot publish over an open checklist
    const stop = await analyst('POST', `/cases/${e}/publish`, { anyway: true });
    expect(stop.status).toBe(409);
    expect(await stop.json()).toMatchObject({ error: 'checklist_open', canOverride: false, open: [expect.stringMatching(/position is missing/)] });
    expect((await boss('POST', `/cases/${e}/publish`, {})).status).toBe(409);
    expect(await (await boss('POST', `/cases/${e}/publish`, { anyway: true })).json()).toMatchObject({ state: 'published', open: [expect.stringMatching(/position is missing/)] });
    const hist = (await (await boss('GET', `/cases/${e}`)).json() as any).history;
    expect(hist[0]).toMatchObject({ actor: 'The admin', action: 'published_anyway', note: expect.stringMatching(/open checklist items/) });
    expect((await ctx.db.query<any>(`SELECT action FROM admin_audit WHERE target = $1`, [e])).rows[0].action).toMatch(/although its checklist had open items/);
    expect((await ctx.db.query<any>(`SELECT published_by FROM im_cases WHERE id = $1`, [a])).rows[0].published_by).toBe('The analyst');
    // unpublish needs a reason, removes the case from the public API, and is recorded
    expect((await analyst('POST', `/cases/${a}/unpublish`, {})).status).toBe(400);
    expect((await analyst('POST', `/cases/${a}/unpublish`, { reason: 'The organisation disputes the date; checking.' })).status).toBe(200);
    expect((await get(ctx, `/cases/${a}`)).status).toBe(404);
    expect((await analyst('POST', `/cases/${a}/reject`, { reason: 'x'.repeat(10) })).status).toBe(200);
    expect((await analyst('POST', `/cases/${a}/reopen`, {})).status).toBe(200);
    expect(await (await analyst('POST', `/cases/${a}/publish`, {})).json()).toMatchObject({ state: 'published' });
    expect((await get(ctx, `/cases/${a}`)).body.history.map((h: any) => h.change)).toEqual(['added', 'withdrawn', 'added']);
    // delete: admin only, and never a case that was public
    expect((await analyst('DELETE', `/cases/${ID('gb-reported-c')}`)).status).toBe(403);
    expect((await boss('DELETE', `/cases/${a}`)).status).toBe(409);
    expect((await boss('DELETE', `/cases/${ID('gb-reported-c')}`)).status).toBe(200);
  });

  it('edits any field, sources and timeline; records who changed what; lists public changes of published cases only', async () => {
    const ctx = await ready();
    const boss = await staff(ctx, 'admin');
    const a = ID('nl-established-a'), b = ID('us-pending-b');
    // editing a case in review is not a public change
    expect(await (await boss('PUT', `/cases/${b}`, { fields: { summary: 'A new summary written by the editor about the complaint, with enough words to pass the length check of the list.', harm_types: ['wrongful_arrest_or_detention'],
      editor_notes: 'Called the court registry.', review_note: null } })).json()).toMatchObject({ changed: expect.arrayContaining(['summary', 'harm_types', 'editor_notes', 'review_note']) });
    expect((await ctx.db.query(`SELECT 1 FROM im_changes WHERE case_id = $1`, [b])).rows).toHaveLength(0);
    expect((await boss('PUT', `/cases/${b}`, { fields: { sector: 'welfare' } })).status).toBe(400);
    expect((await boss('PUT', `/cases/${b}`, { fields: { legal_status: 'final_court_ruling' } })).status).toBe(400);   // has its own action
    expect((await boss('PUT', `/cases/${b}`, { sources: [{ url: 'javascript:alert(1)' }] })).status).toBe(400);
    await boss('POST', `/cases/${a}/publish`, {});
    const srcs = [{ url: 'https://court.example/doc-2', title: 'Now first', publisher: 'Example Daily', type: 'press' }, { url: 'https://court.example/doc-1', title: 'Document 1', type: 'court_ruling' }, { url: 'https://new.example/x', title: 'Added' }];
    expect((await boss('PUT', `/cases/${a}`, { fields: { outcome: 'System stopped; law changed.', editor_notes: 'internal only' }, sources: srcs, timeline: [{ date: '2021-03-01', event: 'The court rules.', source: 1 }] })).status).toBe(200);
    const pub = (await get(ctx, `/cases/${a}`)).body;
    expect(pub.outcome).toBe('System stopped; law changed.');
    expect(pub.sources.map((s: any) => s.url)).toEqual(srcs.map((s) => s.url));
    expect(pub.timeline).toEqual([{ date: '2021-03-01', event: 'The court rules.', source: 1, source_url: 'https://court.example/doc-1' }]);
    expect(pub.history[0]).toMatchObject({ change: 'updated', note: 'Updated: outcome, sources, timeline.' });   // the internal note is not named
    expect(pub.establishes_status).toBeUndefined();
    const adm = await (await boss('GET', `/cases/${a}`)).json() as any;
    expect(adm.edited_fields.sort()).toEqual(['editor_notes', 'outcome', 'sources', 'timeline']);
    expect(adm.history[0]).toMatchObject({ actor: 'The admin', action: 'edited' });
    expect(adm.history[0].fields.find((f: any) => f.field === 'outcome')).toMatchObject({ from: 'System stopped.', to: 'System stopped; law changed.', label: 'Outcome' });
    // an edit of internal notes only is not a public change
    await boss('PUT', `/cases/${a}`, { fields: { editor_notes: 'again' } });
    expect((await get(ctx, `/cases/${a}`)).body.history).toHaveLength(2);
    // preview as public works for a case that is not public, and shows no internal field
    const preview = await boss('GET', `/cases/${b}/preview`);
    expect(preview.status).toBe(200);
    const text = await preview.text();
    expect(text).toContain('A new summary written by the editor');
    expect(text).not.toMatch(/editor_notes|Called the court registry|collector_confidence/);
    expect((await get(ctx, `/cases/${b}`)).status).toBe(404);
  });

  it('legal status change asks for its source and is public; corrections are public notes', async () => {
    const ctx = await ready();
    const boss = await staff(ctx, 'admin');
    const b = ID('us-pending-b');
    await boss('POST', `/cases/${b}/publish`, { anyway: true });
    expect((await boss('POST', `/cases/${b}/status`, { legal_status: 'settlement_no_admission', status_as_of: '2026-10-01' })).status).toBe(400);   // no source
    expect((await boss('POST', `/cases/${b}/status`, { legal_status: 'settlement_no_admission', status_as_of: '2026-10-01', source_url: 'not a url' })).status).toBe(400);
    await ctx.db.query(`UPDATE im_cases SET status_review_due = true WHERE id = $1`, [b]);
    expect((await boss('POST', `/cases/${b}/status`, { legal_status: 'settlement_no_admission', status_as_of: '2026-10-01', source_url: 'https://court.example/settlement-order', source_title: 'Order approving the settlement',
      source_type: 'court_ruling', note: 'The city did not admit liability.' })).status).toBe(200);
    const pub = (await get(ctx, `/cases/${b}`)).body;
    expect(pub).toMatchObject({ legal_status: 'settlement_no_admission', status_group: 'alleged_or_pending', status_as_of: '2026-10-01', status_source_url: 'https://court.example/settlement-order' });
    expect(pub.sources.at(-1)).toMatchObject({ url: 'https://court.example/settlement-order', establishes_status: true });
    expect(pub.history[0]).toMatchObject({ change: 'status_changed', note: 'Legal status changed from "Pending litigation" to "Settled without admission" (as of 2026-10-01). The city did not admit liability.' });
    expect((await ctx.db.query<any>(`SELECT status_review_due FROM im_cases WHERE id = $1`, [b])).rows[0].status_review_due).toBe(false);
    expect((await boss('POST', `/cases/${b}/corrections`, { note: 'short' })).status).toBe(400);
    expect((await boss('POST', `/cases/${b}/corrections`, { note: 'An earlier version gave the wrong month for the arrest. It was January 2023.', date: '2026-11-17' })).status).toBe(201);
    expect((await get(ctx, `/cases/${b}`)).body.corrections).toEqual([{ date: '2026-11-17', note: 'An earlier version gave the wrong month for the arrest. It was January 2023.' }]);
    expect((await get(ctx, '/changes')).body.items.map((i: any) => i.change)).toEqual(['corrected', 'status_changed', 'added']);
    expect((await get(ctx, '/changes?type=corrected')).body.total).toBe(1);
    await boss('POST', `/cases/${b}/notes`, { text: 'Spoke to the clerk.' });
    expect(JSON.stringify((await get(ctx, `/cases/${b}`)).body)).not.toContain('Spoke to the clerk');
  });

  it('review queue filters, bulk publish with a dry run that lists what becomes public, and a new case from scratch', async () => {
    const ctx = await ready();
    const analyst = await staff(ctx, 'analyst');
    const list = await (await analyst('GET', '/cases?state=in_review&status_group=alleged_or_pending')).json() as any;
    expect(list.total).toBe(2);
    expect(list.items[0]).toMatchObject({ state: 'in_review', sources: expect.any(Number), labels: { legal_status: expect.any(String) } });
    expect((await (await analyst('GET', '/cases?country=fr&grade=A')).json() as any).items.map((i: any) => i.key)).toEqual(['fr-regulator-d']);
    expect((await (await analyst('GET', '/cases?q=exams')).json() as any).total).toBe(1);
    const ids = ['nl-established-a', 'fr-regulator-d', 'au-settled-e'].map(ID);
    const dry = await (await analyst('POST', '/cases/bulk', { ids, action: 'publish', dry: true })).json() as any;
    expect(dry).toMatchObject({ dry: true, done: 2, skipped: 1, can_override: false });
    expect(dry.results.map((r: any) => [r.title, r.ok])).toEqual([['Case nl-established-a', true], ['Case fr-regulator-d', true], ['Case au-settled-e', false]]);
    expect((await get(ctx, '/cases')).body.total).toBe(0);            // a dry run publishes nothing
    const done = await (await analyst('POST', '/cases/bulk', { ids, action: 'publish' })).json() as any;
    expect(done).toMatchObject({ dry: false, done: 2, skipped: 1 });
    expect((await get(ctx, '/cases')).body.total).toBe(2);
    expect(await stateOf(ctx, 'au-settled-e')).toBe('in_review');
    // new case from scratch: a candidate, far from publishable
    const made = await analyst('POST', '/cases', { title: 'Automated grading of an entrance exam', country: 'ch' });
    expect(made.status).toBe(201);
    const { id } = await made.json() as any;
    expect(id).toMatch(/^IM-[0-9A-F]{6}$/);
    const fresh = await (await analyst('GET', `/cases/${id}`)).json() as any;
    expect(fresh).toMatchObject({ state: 'candidate', key: 'ch-automated-grading-of-an-entrance-exam', created_by: 'The analyst' });
    expect(fresh.checklist.filter((x: any) => !x.ok).map((x: any) => x.id)).toEqual(expect.arrayContaining(['required', 'source', 'status_source', 'summary']));
    expect((await analyst('POST', `/cases/${id}/publish`, {})).status).toBe(409);
    expect((await get(ctx, `/cases/${id}`)).status).toBe(404);
  });

  it('candidates inbox, feeds and settings', async () => {
    const ctx = await ready();
    const boss = await staff(ctx, 'admin');
    const feeds = await (await boss('GET', '/feeds')).json() as any;
    expect(feeds.feeds).toHaveLength(FEED_SEEDS.length);
    expect(feeds.feeds.find((f: any) => f.id === 'us-ftc-press')).toMatchObject({ enabled: false, disabled_reason: expect.stringMatching(/404/) });
    expect(feeds.settings.keywords).toEqual(expect.arrayContaining(['algorithm', 'facial recognition', 'profiling', 'algoritme']));
    expect((await boss('POST', '/feeds', { name: 'Example regulator news', url: 'https://regulator.example/rss', kind: 'rss', country: 'de' })).status).toBe(201);
    expect((await boss('POST', '/feeds', { name: 'Example regulator news', url: 'https://regulator.example/rss', kind: 'rss' })).status).toBe(409);
    expect((await boss('PUT', '/feeds/de-example-regulator-news', { enabled: false })).status).toBe(200);
    expect((await boss('DELETE', '/feeds/us-ftc-press')).status).toBe(200);
    expect((await (await boss('GET', '/feeds')).json() as any).feeds.map((f: any) => f.id)).not.toContain('us-ftc-press');   // a removed seed does not come back
    expect((await boss('PUT', '/settings', { keywords: ['algorithm', 'robot judge'], statusReviewMonths: 9 })).status).toBe(200);
    expect((await (await boss('GET', '/feeds')).json() as any).settings).toMatchObject({ keywords: ['algorithm', 'robot judge'], statusReviewMonths: 9 });
    await ctx.db.query(`INSERT INTO im_candidates (url, title, publisher, feed_id, matched_keywords, published_at) VALUES ('https://regulator.example/news/1', 'Regulator fines a company over an algorithm', 'Example regulator', 'nl-ap', '{algorithm}', '2026-11-10'),
      ('https://regulator.example/news/2', 'Annual report on profiling', 'Example regulator', 'nl-ap', '{profiling}', '2026-11-11')`);
    const inbox = await (await boss('GET', '/candidates')).json() as any;
    expect(inbox).toMatchObject({ total: 2, counts: { new: 2 } });
    expect(inbox.items[1]).toMatchObject({ title: 'Regulator fines a company over an algorithm', matched_keywords: ['algorithm'], feed_name: expect.any(String) });
    expect((await boss('POST', '/candidates/decide', { ids: [inbox.items[0].id], action: 'dismiss' })).status).toBe(200);
    const started = await boss('POST', '/cases', { title: 'Regulator fines a company over an algorithm', country: 'NL', candidate_id: inbox.items[1].id });
    expect(started.status).toBe(201);
    const made = await (await boss('GET', `/cases/${(await started.json() as any).id}`)).json() as any;
    expect(made).toMatchObject({ state: 'candidate', status_source_url: 'https://regulator.example/news/1' });
    expect(made.sources).toEqual([expect.objectContaining({ url: 'https://regulator.example/news/1', publisher: 'Example regulator', date: '2026-11-10' })]);   // prefilled from the candidate
    expect((await boss('POST', '/cases', { title: 'Again', country: 'NL', candidate_id: inbox.items[1].id })).status).toBe(409);
    expect((await (await boss('GET', '/candidates?state=promoted')).json() as any).items[0].promoted_case_id).toBe(made.id);
    expect((await (await boss('GET', '')).json() as any).attention.candidates).toBe(0);
  });
});

describe('incident map: monthly check', () => {
  const rss = (items: { title: string; link: string; date?: string; desc?: string }[]) => `<?xml version="1.0"?><rss version="2.0"><channel><title>t</title>${items.map((i) =>
    `<item><title>${i.title}</title><link>${i.link}</link><pubDate>${i.date ?? 'Mon, 09 Nov 2026 10:00:00 GMT'}</pubDate><description>${i.desc ?? ''}</description></item>`).join('')}</channel></rss>`;
  const NOW = new Date('2026-11-17T12:00:00Z');
  function fetcher(calls: string[] = []) {
    return async (url: string, init: RequestInit) => {
      calls.push(`${init.method ?? 'GET'} ${url}`);
      const u = new URL(url);
      if (u.pathname === '/robots.txt') return u.host === 'blocked.example' ? new Response('User-agent: *\nDisallow: /', { status: 200 }) : new Response('', { status: 404 });
      if (url === 'https://feed.example/rss') return new Response(rss([
        { title: 'Authority fines company for facial recognition in shops', link: 'https://feed.example/n/1?utm_source=rss' },
        { title: 'New office hours', link: 'https://feed.example/n/2' },
        { title: 'Decision on automated decision-making in benefits', link: 'https://court.example/doc-1' },          // already a source of a case
        { title: 'Guidance on algorithms', link: 'https://feed.example/n/old', date: 'Mon, 05 Jan 2026 10:00:00 GMT' },   // older than the intake window
        { title: 'Uitspraak over algoritmes bij de gemeente', link: 'https://feed.example/n/3' },
        { title: 'Company said it is fair', link: 'https://feed.example/n/4', desc: 'The supervisor looked at AI used in hiring.' }]), { status: 200 });
      if (url === 'https://page.example/news') return new Response('<html><body><a href="/news/profiling-fine">Regulator issues a fine for unlawful profiling of customers</a><a href="/about">About</a><a href="https://other.example/x">An external page about artificial intelligence and more</a></body></html>', { status: 200 });
      if (url === 'https://down.example/rss') return new Response('nope', { status: 503 });
      if (u.host === 'court.example') {
        if (u.pathname === '/doc-1') return new Response('', { status: 404 });
        if (u.pathname === '/doc-2') return init.method === 'HEAD' ? new Response('', { status: 405 }) : new Response('ok', { status: 200 });
        if (u.pathname === '/doc-7') return new Response('', { status: 403 });
        return new Response('ok', { status: 200 });
      }
      return new Response('', { status: 404 });
    };
  }
  async function ready() {
    const ctx = await setup();
    await importSnapshot(ctx.db, { dir: snapshot().out });
    await ctx.db.query(`UPDATE im_feeds SET enabled = false`);
    await ctx.db.query(`INSERT INTO im_feeds (id, name, publisher, url, kind, position) VALUES ('t-rss', 'Test feed', 'Test authority', 'https://feed.example/rss', 'rss', 1), ('t-html', 'Test page', 'Test regulator', 'https://page.example/news', 'html', 2),
      ('t-down', 'Down feed', 'Down', 'https://down.example/rss', 'rss', 3)`);
    for (const key of ['nl-established-a', 'fr-regulator-d', 'us-pending-b']) await publishCase(ctx.db, ID(key), { by: 'Tester', anyway: true, canOverride: true });
    return ctx;
  }

  it('matches keywords on whole words, in several languages', () => {
    const m = keywordMatcher(['algorithm', 'AI', 'facial recognition', 'profiling', 'algoritme', 'KI']);
    expect(m('New algorithms for benefits')).toEqual(['algorithm']);
    expect(m('He said the plan was fair')).toEqual([]);              // "AI" does not fire inside words
    expect(m('Fine for AI screening and facial   recognition')).toEqual(['AI', 'facial recognition']);
    expect(m('Regels voor algoritmes')).toEqual(['algoritme']);
    expect(m('Kinder und Familie')).toEqual([]);
    expect(m('Einsatz von KI in der Verwaltung')).toEqual(['KI']);
  });

  it('takes candidates in, checks links, flags old statuses, stores a snapshot, and publishes nothing', async () => {
    const ctx = await ready();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'im-store-'));
    const calls: string[] = [];
    const before = (await ctx.db.query<any>(`SELECT id, state, title, summary FROM im_cases ORDER BY id`)).rows;
    const dry = await runMonthly(ctx.db, { fetcher: fetcher(), now: () => NOW, storageDir: dir, gapMs: 0 }, { dryRun: true });
    expect(dry.totals).toMatchObject({ candidates_new: 4, links_broken: 1, files: 0 });
    expect((await ctx.db.query(`SELECT 1 FROM im_candidates`)).rows).toHaveLength(0);          // a dry run writes nothing
    expect((await ctx.db.query(`SELECT 1 FROM im_sources WHERE last_checked IS NOT NULL`)).rows).toHaveLength(0);

    const r = await runMonthly(ctx.db, { fetcher: fetcher(calls), now: () => NOW, storageDir: dir, gapMs: 0 }, { by: 'test' });
    expect(r.status).toBe('partial');                               // one feed is down: recorded, the run goes on
    expect(r.feeds.map((f) => [f.feed_id, f.status, f.items, f.matched, f.new_candidates])).toEqual([['t-rss', 'ok', 6, 4, 3], ['t-html', 'ok', 1, 1, 1], ['t-down', 'failed', 0, 0, 0]]);
    expect(r.feeds[0]!.already_known).toBe(1);                      // already a source of an existing case
    const cands = (await ctx.db.query<any>(`SELECT url, title, publisher, feed_id, matched_keywords, state FROM im_candidates ORDER BY id`)).rows;
    expect(cands.map((c) => c.url)).toEqual(['https://feed.example/n/1', 'https://feed.example/n/3', 'https://feed.example/n/4', 'https://page.example/news/profiling-fine']);
    expect(cands[0]).toMatchObject({ publisher: 'Test authority', feed_id: 't-rss', matched_keywords: ['facial recognition'], state: 'new' });
    expect(cands[2].matched_keywords).toEqual(['AI']);
    expect((await ctx.db.query<any>(`SELECT last_status, last_error FROM im_feeds WHERE id = 't-down'`)).rows[0]).toEqual({ last_status: 'failed', last_error: 'HTTP 503' });
    // link health: only sources of PUBLISHED cases are opened
    expect(r.totals).toMatchObject({ links_checked: 5, links_ok: 3, links_broken: 1, links_unknown: 1, cases_dead_primary_source: 1 });
    expect(calls.some((c) => c.includes('/doc-5') || c.includes('/doc-8'))).toBe(false);
    expect(calls).toContain('HEAD https://court.example/doc-2');
    expect(calls).toContain('GET https://court.example/doc-2');      // HEAD refused: tried again with GET
    const health = Object.fromEntries((await ctx.db.query<any>(`SELECT url, ok, http_status, check_note FROM im_sources WHERE last_checked IS NOT NULL`)).rows.map((s) => [s.url.split('/').pop(), s]));
    expect(health['doc-1']).toMatchObject({ ok: false, http_status: 404 });
    expect(health['doc-2']).toMatchObject({ ok: true, http_status: 200 });
    expect(health['doc-7']).toMatchObject({ ok: null, http_status: 403, check_note: expect.stringMatching(/refuses automatic readers/) });   // blocked is not "dead"
    expect((await ctx.db.query<any>(`SELECT key FROM im_cases WHERE dead_primary_source`)).rows.map((x) => x.key)).toEqual(['nl-established-a']);
    // status review: us-pending-b (2024-02) and au-settled-e (2020-11) are alleged or pending and older than six months
    expect(r.totals.status_review_due).toBe(2);
    expect((await ctx.db.query<any>(`SELECT key FROM im_cases WHERE status_review_due ORDER BY key`)).rows.map((x) => x.key)).toEqual(['au-settled-e', 'us-pending-b']);
    // snapshot files and the run log
    const files = (await ctx.db.query<any>(`SELECT kind, storage_path, cases FROM im_files ORDER BY kind`)).rows;
    expect(files.map((f) => f.kind)).toEqual(['json', 'run_log', 'workbook']);
    expect(files[0]).toMatchObject({ cases: 3, storage_path: 'incident-map/2026-11/aipolicy-ai-incident-map-2026-11-17.json' });
    for (const f of files) expect(fs.existsSync(path.join(dir, f.storage_path))).toBe(true);
    expect(r.totals.ai).toMatch(/not used/);
    // it never publishes, edits or unpublishes
    expect((await ctx.db.query<any>(`SELECT id, state, title, summary FROM im_cases ORDER BY id`)).rows).toEqual(before);
    expect((await get(ctx, '/cases')).body.total).toBe(3);
    expect((await ctx.db.query(`SELECT 1 FROM im_changes WHERE change <> 'added'`)).rows).toHaveLength(0);
    // the public case shows the link result; the admin overview shows what needs attention
    expect((await get(ctx, `/cases/${ID('nl-established-a')}`)).body.sources[0]).toMatchObject({ link_ok: false, last_checked: NOW.toISOString() });
    const boss = await staff(ctx, 'admin');
    expect((await (await boss('GET', '')).json() as any).attention).toMatchObject({ status_review_due: 2, broken_links: 1, dead_primary_source: 1, candidates: 4 });
    expect((await (await boss('GET', '/cases?attention=1')).json() as any).total).toBe(3);   // two status reviews and one dead first source
    expect((await (await boss('GET', `/cases/${ID('nl-established-a')}`)).json() as any).checklist.find((x: any) => x.id === 'dead_source')).toMatchObject({ ok: false });
    // a second run adds no candidate twice
    const again = await runMonthly(ctx.db, { fetcher: fetcher(), now: () => NOW, storageDir: dir, gapMs: 0 }, { steps: ['intake'] });
    expect(again.totals.candidates_new).toBe(0);
  });

  it('honours robots.txt for the link check', async () => {
    const ctx = await ready();
    await ctx.db.query(`UPDATE im_sources SET url = 'https://blocked.example/doc' WHERE url = 'https://court.example/doc-7'`);
    const calls: string[] = [];
    await runMonthly(ctx.db, { fetcher: fetcher(calls), now: () => NOW, gapMs: 0 }, { steps: ['links'], dryRun: false });
    expect(calls).not.toContain('HEAD https://blocked.example/doc');
    expect((await ctx.db.query<any>(`SELECT ok, check_note FROM im_sources WHERE url = 'https://blocked.example/doc'`)).rows[0]).toMatchObject({ ok: null, check_note: expect.stringMatching(/robots\.txt/) });
  });

  it('is due on the Hub\'s monthly day and hour; the admin queues a run and the worker carries it out', async () => {
    const s = { ...MONTHLY_DEFAULTS };
    expect(incidentsDue(new Date('2026-12-01T00:00:30Z'), s)).toBe('2026-12');
    expect(incidentsDue(new Date('2026-12-03T23:00:00Z'), s)).toBe('2026-12');
    expect(incidentsDue(new Date('2026-12-04T00:00:01Z'), s)).toBeNull();
    expect(incidentsDue(new Date('2026-12-01T00:00:30Z'), { ...s, enabled: false })).toBeNull();
    expect(incidentsDue(new Date('2026-12-15T05:00:00Z'), { ...s, day: 15, hour: 5 })).toBe('2026-12');
    const ctx = await ready();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'im-store-'));
    const deps = { fetcher: fetcher(), storageDir: dir, gapMs: 0 };
    expect(await incidentsJob(ctx.db, { ...deps, now: () => new Date('2026-11-20T10:00:00Z') })).toEqual({ queued: null, ran: null });   // not the day, nothing waiting
    const first = await incidentsJob(ctx.db, { ...deps, now: () => new Date('2026-12-01T00:01:00Z') });
    expect(first.queued).toBe(1);
    expect(first.ran).toMatchObject({ id: 1, trigger: 'scheduled', status: 'partial', candidates_new: 4 });
    expect((await incidentsJob(ctx.db, { ...deps, now: () => new Date('2026-12-01T00:02:00Z') })).queued).toBeNull();   // once a month
    const boss = await staff(ctx, 'analyst');
    const q = await boss('POST', '/run', {});
    expect(q.status).toBe(201);
    expect((await boss('POST', '/run', {})).status).toBe(200);        // already waiting: not queued twice
    expect((await (await boss('GET', '')).json() as any).current).toMatchObject({ status: 'queued', trigger: 'manual', requested_by: 'The analyst' });
    const second = await incidentsJob(ctx.db, { ...deps, now: () => new Date('2026-12-10T00:00:00Z') });
    expect(second.ran).toMatchObject({ trigger: 'manual', status: 'partial' });
    const ov = await (await boss('GET', '')).json() as any;
    expect(ov.current).toBeNull();
    expect(ov.last_run).toMatchObject({ trigger: 'manual', stats: { feeds: 3, feeds_failed: 1 } });
    expect(ov.schedule.next_scheduled).toMatch(/-01T00:00:00/);
    expect((await (await boss('GET', `/runs/${ov.last_run.id}`)).json() as any).feeds).toHaveLength(3);
  });

  it('runs as its own worker job: a failure is recorded and touches no other job', async () => {
    const ctx = await ready();
    expect(JOBS[INCIDENTS_JOB]).toBeDefined();
    expect(JOBS[INCIDENTS_JOB]!.schedule).toMatch(/no AI; never publishes/);
    const d = { db: ctx.db, cfg: ctx.cfg, ai: null, mail: async () => {} };
    // 1. the whole job throws (its tables are gone): recorded as a failed run of this job only
    await ctx.db.exec(`ALTER TABLE im_runs RENAME TO im_runs_broken`);
    const failed = await runJob(d, INCIDENTS_JOB);
    expect(failed).toMatchObject({ ok: false });
    expect((await runJob(d, 'retention'))!.ok).toBe(true);
    expect((await runJob(d, 'register-monthly'))!.ok).toBe(true);
    expect((await runJob(d, 'hub-monthly'))!.ok).toBe(true);
    const runs = (await ctx.db.query<any>(`SELECT job, ok FROM job_runs ORDER BY id`)).rows;
    expect(runs).toEqual([{ job: INCIDENTS_JOB, ok: false }, { job: 'retention', ok: true }, { job: 'register-monthly', ok: true }, { job: 'hub-monthly', ok: true }]);
    await ctx.db.exec(`ALTER TABLE im_runs_broken RENAME TO im_runs`);
    // 2. its lock is its own: held by another worker, the other monthly jobs still run
    await ctx.db.query(`INSERT INTO job_locks (job, locked_until) VALUES ($1, now() + interval '5 minutes')`, [INCIDENTS_JOB]);
    expect(await runJob(d, INCIDENTS_JOB)).toBeNull();
    expect((await runJob(d, 'register-monthly'))!.ok).toBe(true);
    await ctx.db.query(`DELETE FROM job_locks`);
    // 3. a run in which every step fails is a failed RUN, not a crashed job
    await queueRun(ctx.db, { by: 'test', trigger: 'manual' });
    const boom = await runJob({ ...d, fetcher: async () => { throw new Error('network down'); } }, INCIDENTS_JOB);
    expect(boom!.ok).toBe(true);
    expect((await ctx.db.query<any>(`SELECT status FROM im_runs ORDER BY id DESC LIMIT 1`)).rows[0].status).toMatch(/partial|failed/);
    expect((await get(ctx, '/cases')).body.total).toBe(3);
  });

  it('the pre-publication checklist reads the case as stored', async () => {
    const ctx = await ready();
    const c = await loadCase(ctx.db, ID('gb-reported-c'));
    expect(checklist(c).filter((x) => !x.ok)).toEqual([]);
    expect(checklist({ ...c, summary: 'Too short.', status_source_url: null, sources: [] }).filter((x) => !x.ok).map((x) => x.id)).toEqual(['source', 'status_source', 'summary']);
    // grade C with another status than "reported only" is listed as a warning and blocks nothing (owner's decision of 18 November 2026)
    expect(checklist({ ...c, legal_status: 'regulator_decision' }).filter((x) => !x.ok)).toEqual([]);
    expect(checklist({ ...c, legal_status: 'regulator_decision' }).find((x) => x.id === 'grade')).toMatchObject({ ok: true, warn: true });
  });
});

describe('incident map: the hold list', () => {
  it('a held case is never published by an import flag, shows its reason to the editors, and needs an admin to publish', async () => {
    const root = research([...CASES.map((c, i) => (i === 0 ? { ...c, helper_field: 'x', sources: (c.sources as any[]).map((s) => ({ ...s, raw_extract: 'RAW-EXTRACT-TEXT' })) } : c))]);
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'im-snap-'));
    const first = buildSnapshot(root, '2026-11', base);
    const out = first.out;
    expect(JSON.stringify(first.rows)).not.toMatch(/raw_extract|RAW-EXTRACT-TEXT|helper_field/);   // helper fields of the collectors are not copied
    const ctx = await setup();
    await importSnapshot(ctx.db, { dir: out, publish: 'preview' });
    expect(await stateOf(ctx, 'fr-regulator-d')).toBe('published');
    // the hold list arrives afterwards
    fs.mkdirSync(path.join(root, 'build'));
    fs.writeFileSync(path.join(root, 'build', 'hold.json'), JSON.stringify([{ key: 'fr-regulator-d', reason: 'The organisation prevailed on appeal; decide whether the case belongs.' }, { key: 'us-pending-b', reason: 'Involves a minor.' }, { key: 'no-such-key', reason: 'x' }, { reason: 'no key' }]));
    const s = buildSnapshot(root, '2026-11', base);
    expect(s.manifest.counts.held_for_editorial_decision).toBe(2);
    expect(s.holdProblems).toHaveLength(2);
    expect(JSON.parse(fs.readFileSync(path.join(out, 'hold.json'), 'utf8')).map((h: any) => h.key)).toEqual(['fr-regulator-d', 'us-pending-b']);
    const r = await importSnapshot(ctx.db, { dir: out, publish: 'preview' });
    expect(r).toMatchObject({ held: 2, withdrawn_held: 2 });
    expect(await stateOf(ctx, 'fr-regulator-d')).toBe('in_review');   // the import's own publication is taken back
    expect(await stateOf(ctx, 'us-pending-b')).toBe('in_review');
    expect(await stateOf(ctx, 'nl-established-a')).toBe('published');
    expect((await get(ctx, `/cases/${ID('fr-regulator-d')}`)).status).toBe(404);
    expect(JSON.stringify((await get(ctx, '/changes')).body)).not.toContain(ID('fr-regulator-d'));
    // a fresh database: held cases never get published by either flag
    const fresh = await setup();
    expect(await importSnapshot(fresh.db, { dir: out, publishEstablished: true })).toMatchObject({ added_published: 1, held: 2 });
    expect(await stateOf(fresh, 'fr-regulator-d')).toBe('in_review');
    // editors see the reason; an analyst cannot publish over it, an admin can (logged), or clears the hold
    const analyst = await staff(ctx, 'analyst'), boss = await staff(ctx, 'admin');
    const d = ID('fr-regulator-d');
    expect((await (await analyst('GET', '/cases?held=1')).json() as any).items.map((i: any) => [i.key, i.hold_reason]).sort()).toEqual([['fr-regulator-d', 'The organisation prevailed on appeal; decide whether the case belongs.'], ['us-pending-b', 'Involves a minor.']]);
    expect((await (await analyst('GET', `/cases/${d}`)).json() as any).checklist.find((x: any) => x.id === 'hold').text).toBe('Held for editorial decision: The organisation prevailed on appeal; decide whether the case belongs.');
    expect((await analyst('POST', `/cases/${d}/publish`, { anyway: true })).status).toBe(409);
    expect((await boss('PUT', `/cases/${d}`, { fields: { hold_reason: null } })).status).toBe(200);
    expect((await analyst('POST', `/cases/${d}/publish`, {})).status).toBe(200);
    expect(JSON.stringify((await get(ctx, `/cases/${d}`)).body)).not.toMatch(/hold_reason|prevailed on appeal/);
    // the hold an editor cleared does not come back with the next import, and the case a person published stays published
    const again = await importSnapshot(ctx.db, { dir: out, publish: 'preview' });
    expect(again.withdrawn_held).toBe(0);
    expect(await stateOf(ctx, 'fr-regulator-d')).toBe('published');
    expect((await ctx.db.query<any>(`SELECT hold_reason FROM im_cases WHERE key = 'fr-regulator-d'`)).rows[0].hold_reason).toBeNull();
  });
});
