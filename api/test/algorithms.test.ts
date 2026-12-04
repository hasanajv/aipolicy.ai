// Global Algorithm Register: snapshot build and import, stable ids, the public API (/v1/algorithms), the monthly
// refresh (new / changed / withdrawn, failed sources), the worker job and the admin endpoints.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, beforeAll } from 'vitest';
import ExcelJS from 'exceljs';
import { setup, ticketFor } from './helpers.js';
import { hashSecret } from '../src/crypto.js';
import { buildSnapshot } from '../src/algorithms/build-snapshot.js';
import { importSnapshot, readSnapshot, coverageResult } from '../src/algorithms/import.js';
import { stableId, norm, scrubContact, guardFormula, validateEntry, possibleDuplicates } from '../src/algorithms/merge.js';
import { runRefresh, registerJob as registerJobRaw, registerDue, queueRefresh, diffSource, REGISTER_JOB } from '../src/algorithms/refresh.js';
import { ran } from './helpers.js';
/** registerJob as these tests use it: the register is always imported first, so the job is never skipped. */
const registerJob = async (...a: Parameters<typeof registerJobRaw>) => ran(await registerJobRaw(...a));
import { ADAPTERS, automaticSourceIds } from '../src/algorithms/adapters/index.js';
import type { Adapter } from '../src/algorithms/adapters/types.js';
import { parseCsv, csvRecords, pyList, normDate, cleanContactNA, cleanContactEU, stripHtml, codeDerivedNA, newRow } from '../src/algorithms/adapters/common.js';
import { mapCots, mapIndividual } from '../src/algorithms/adapters/us-federal.js';
import * as derive from '../src/algorithms/derive.js';
import { MONTHLY_DEFAULTS } from '../src/intel/monthly.js';
import { applyCodingProposals, CODING_PROPOSALS_FILE } from '../src/algorithms/coding.js';
import { JOBS, runJob } from '../src/worker.js';
import { unzipStore } from '../src/core/zip.js';
import { WITHHELD_RULE } from '../src/algorithms/constants.js';
import { hasEmail } from '../src/core/contact-scrub.js';
import { checkLoadR } from './r-check.js';

process.env.HUB_STORAGE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'algo-register-test-'));
const W = { 'x-admin-request': '1' };

// ---------------------------------------------------------------- a small research folder
const row = (o: Record<string, unknown>) => ({
  source_id: 'xx-register', source_record_id: 'r1', entry_url: 'https://register.example/r1', retrieved_at: '2026-11-17T10:00:00Z', source_updated: '2026-10-01', jurisdiction: 'NL', level: 'local',
  subnational_unit: 'Utrecht', public_body: 'Gemeente Utrecht', public_body_type: 'municipality', name_original: 'Parkeercontrole', name_en: null, language: 'nl', description_original: 'Scanauto controleert kentekens.',
  src_category: 'Verkeer', src_status: 'In gebruik', status: 'in_use', start_date: '2021-03', end_date: null, developer: 'Leverancier BV', developer_type: 'external', src_risk_label: 'Impactvolle algoritmes',
  impact_assessment: 'yes', impact_assessment_detail: 'DPIA', personal_data: 'yes', human_oversight_original: 'Een medewerker beoordeelt elke foto.', legal_basis_original: 'Parkeerverordening', contact_original: 'info@utrecht.example',
  policy_area: 'transport_and_mobility', policy_area_basis: 'source_field', function: 'image_or_video_analysis', function_basis: 'rule', technology: 'computer_vision', technology_basis: 'rule',
  automation_level: 'human_decides_with_support', automation_basis: 'rule', notes: null, ...o });
const source = (id: string, o: Record<string, unknown> = {}) => ({ id, name: `Register ${id}`, owner: 'Owner', jurisdiction: 'NL', level: 'national', url: 'https://register.example/', data_url: 'https://register.example/data.json',
  format: 'json', licence: 'CC0', mandate: null, first_published: '2023', update_frequency_stated: null, entries_in_source: 3, entries_ingested: 3, ingested: true, not_ingested_reason: null, retrieved_at: '2026-11-17T10:00:00Z',
  sha256: 'ab', machine_readable: true, automation_feasibility: 'high', fields_available: ['name_original'], notes: null, field_coverage: { rows: 3 }, ...o });

const R3 = { source_record_id: 'r3', name_original: 'Uitkeringscontrole', jurisdiction: 'NL', level: 'national', subnational_unit: null, public_body: 'UWV', policy_area: 'social_benefits',
  function: 'risk_scoring_or_fraud_detection', status: 'pilot', start_date: '2019' };

function research(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'algo-research-'));
  const put = (c: string, file: string, data: unknown) => { fs.mkdirSync(path.join(root, c), { recursive: true }); fs.writeFileSync(path.join(root, c, file), typeof data === 'string' ? data : JSON.stringify(data)); };
  fs.writeFileSync(path.join(root, 'SPEC.md'), '# spec');
  put('europe', 'sources.json', [source('xx-register'), source('eu-jrc-pstw', { jurisdiction: 'EU' }), source('xx-not-taken', { ingested: false, entries_ingested: 0, not_ingested_reason: 'licence unclear' })]);
  put('europe', 'entries.jsonl', [
    row({}),
    row({ source_record_id: 'r2', name_original: '=HYPERLINK("http://evil.example","x")', public_body: 'Gemeente Utrecht', contact_original: 'jan.jansen@utrecht.example of info@utrecht.example', status: 'bogus', start_date: null }),
    row(R3),
    row({ source_record_id: 'r3', name_original: 'Uitkeringscontrole (copy)' }),               // repeated inside the source: dropped
    row({ source_record_id: 'r4', name_original: null }),                                        // required field missing: dropped
    row({ source_id: 'eu-jrc-pstw', source_record_id: 'PSTW-1', public_body: 'Gemeente  UTRECHT', name_original: 'Parkeercontrole', language: 'en', level: 'local' }),   // same system, other source
    row({ source_id: 'eu-jrc-pstw', source_record_id: 'PSTW-2', jurisdiction: 'FR', public_body: 'Ville de Paris', name_original: 'Chatbot', language: 'fr', function: 'chatbot_or_virtual_assistant', technology: 'generative_ai', status: 'in_use' }),
  ].map((r) => JSON.stringify(r)).join('\n'));
  put('europe', 'coverage.json', [{ country: 'Netherlands', iso2: 'NL', status: 'official_register_ingested', register_name: 'Register', url: 'https://register.example/', level: 'national', entries: 3, notes: 'n' },
    { country: 'Belgium', iso2: 'BE', status: 'none_found', register_name: null, url: null, level: 'national', entries: null, notes: 'n' }]);
  put('europe', 'failed.json', [{ url: 'https://gone.example/', status: '404', reason: 'HTTP 404' }]);
  put('north_america', 'sources.json', [source('us-list', { jurisdiction: 'US' })]);
  put('north_america', 'entries.jsonl', JSON.stringify(row({ source_id: 'us-list', source_record_id: 'a|b', jurisdiction: 'US', level: 'national', subnational_unit: null, public_body: 'Department of Examples', name_original: 'Benefit triage',
    language: 'en', policy_area: 'social_benefits', function: 'prioritisation_or_triage', technology: 'machine_learning', personal_data: 'not_stated', impact_assessment: 'not_stated' })));
  put('north_america', 'coverage.json', [{ unit: 'Utah', country: 'US', level: 'regional', status: 'none_found', register_name: null, url: null, legal_mandate: null, entries: null, notes: 'shallow check' }]);
  // The second collector's copy of a source the first already owns is not used.
  put('rest_of_world', 'sources.json', [source('eu-jrc-pstw', { name: 'second copy' })]);
  put('rest_of_world', 'entries.jsonl', JSON.stringify(row({ source_id: 'eu-jrc-pstw', source_record_id: 'PSTW-999', name_original: 'From the second copy' })));
  put('rest_of_world', 'landscape.json', [{ name: 'Algoritmeregister', owner: 'BZK', country: 'NL', level: 'national', url: 'https://register.example/', year_started: '2022', legal_or_policy_mandate: null,
    mandatory_or_voluntary: 'voluntary', approx_entries: 1600, machine_readable: true, licence: 'CC0', status: 'active', evidence_url: 'https://register.example/', notes: 'n' }]);
  return root;
}
const out = () => fs.mkdtempSync(path.join(os.tmpdir(), 'algo-snapshot-'));
async function ready() {
  const ctx = await setup();
  // These tests read every public field of a small fixture: the completeness rule's threshold is switched off (0) here
  // (fields no published record has are still left out); the rule itself is tested in test/sparse-fields.test.ts.
  await ctx.db.query(`INSERT INTO cfg_values (key, value, updated_by) VALUES ('publication.sparse_field_threshold_percent', '0'::jsonb, 'test')`);
  const built = buildSnapshot(research(), '2026-11', out());
  const imported = await importSnapshot(ctx.db, { dir: built.out });
  const get = async (p: string) => { const res = await ctx.call('GET', `/v1/algorithms${p}`); return { status: res.status, body: res.headers.get('content-type')?.includes('json') ? await res.json() as any : await res.text(), res }; };
  return { ...ctx, built, imported, get };
}
const ID = { r1: stableId('xx-register', 'r1'), r2: stableId('xx-register', 'r2'), r3: stableId('xx-register', 'r3'), p1: stableId('eu-jrc-pstw', 'PSTW-1'), p2: stableId('eu-jrc-pstw', 'PSTW-2'), us: stableId('us-list', 'a|b') };
/** An adapter that returns fixed rows for one source (or throws). */
const fake = (sourceId: string, rows: () => Record<string, unknown>[]): Adapter => ({ name: `fake ${sourceId}`, sources: [sourceId],
  run: async () => ({ rows: { [sourceId]: rows() }, raw: [{ name: 'data.json', url: 'https://register.example/data.json', data: Buffer.from('{}') }], entriesInSource: { [sourceId]: rows().length } }) });
const strip = ({ source_id: _s, ...r }: Record<string, unknown>) => r;

describe('algorithm register: merge rules and snapshot', () => {
  it('builds a snapshot with the workbook merge rules', () => {
    const { manifest, rows, out: dir } = buildSnapshot(research(), '2026-11', out());
    expect(manifest.counts).toMatchObject({ rows_read: 9, rows: 6, sources: 4, sources_ingested: 3, countries: 3, dropped_missing_required: 1, dropped_duplicate_within_source: 1,
      skipped_second_copy_of_source: { 'eu-jrc-pstw': 1 }, possible_duplicates: 1, coverage: 3, landscape: 1, failed: 1 });
    expect(manifest.counts.by_kind).toEqual({ official_register: 4, research_compilation: 2 });
    expect(rows.map((r) => r.workbook_id)).toEqual(['AR-000001', 'AR-000002', 'AR-000003', 'AR-000004', 'AR-000005', 'AR-000006']);
    expect(rows.every((r) => /^AR-[0-9A-F]{10}$/.test(r.id))).toBe(true);
    const r2 = rows.find((r) => r.source_record_id === 'r2')!;
    expect(r2.status).toBe('not_stated');                                                   // invalid enum value
    expect(r2.contact_original).toBe('[contact removed] of [contact removed]');   // every e-mail address removed at import (lead decision of 1 Dec 2026)
    // The compilation row points at the official entry, not the other way round.
    expect(rows.find((r) => r.id === ID.p1)!.possible_duplicate_of).toBe(ID.r1);
    expect(rows.find((r) => r.id === ID.r1)!.possible_duplicate_of ?? null).toBeNull();
    const again = readSnapshot(dir);
    expect(again.rows).toHaveLength(6);
    fs.appendFileSync(path.join(dir, 'sources.json'), ' ');
    expect(() => readSnapshot(dir)).toThrow(/checksum/);
  });

  it('gives ids that depend on the source and its record id only, not on row order', () => {
    expect(stableId('nl-algoritmeregister', '12345')).toBe(stableId('nl-algoritmeregister', '12345'));
    expect(stableId('nl-algoritmeregister', '12345')).not.toBe(stableId('uk-atrs', '12345'));
    expect(stableId('a', 'bc')).not.toBe(stableId('ab', 'c'));
    const root = research();
    const first = buildSnapshot(root, '2026-11', out()).rows;
    // The same research folder with the collector's rows in reverse order and one more row in front.
    const file = path.join(root, 'europe', 'entries.jsonl');
    const lines = fs.readFileSync(file, 'utf8').split('\n').reverse();
    fs.writeFileSync(file, [JSON.stringify(row({ source_record_id: 'r0', name_original: 'Aanvulling', public_body: 'Aa en Hunze' })), ...lines].join('\n'));
    const second = buildSnapshot(root, '2026-12', out()).rows;
    const key = (r: any) => `${r.source_id}|${r.source_record_id}`;
    const ids = new Map(first.map((r) => [key(r), r.id]));
    // r3 is repeated in the source; whichever copy is kept, the id is the same.
    for (const r of second.filter((r) => ids.has(key(r)))) expect(r.id).toBe(ids.get(key(r)));
    expect(second.find((r) => r.source_record_id === 'r1')!.workbook_id).not.toBe(first.find((r) => r.source_record_id === 'r1')!.workbook_id);   // the sequential id moved, the public id did not
  });

  it('normalises, scrubs and guards', () => {
    expect(norm('  Gemeente  ÚTRECHT—Zuid ')).toBe('gemeente utrecht zuid');
    expect(scrubContact('anna.de.vries@x.nl, privacy.team@x.nl, algoritmes@x.nl')).toBe('[personal address removed], privacy.team@x.nl, algoritmes@x.nl');
    expect(guardFormula('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(guardFormula('@cmd')).toBe("'@cmd");
    expect(guardFormula('-12.5')).toBe('-12.5');
    expect(guardFormula('+31 20 123')).toBe("'+31 20 123");
    expect(validateEntry({ source_id: 's' })).toBeNull();
    expect(coverageResult('official_register_ingested')).toBe('ingested');
    expect(coverageResult('report_only')).toBe('found_not_ingested');
    expect(coverageResult('not_searched_individually')).toBe('not_checked');
    const d = possibleDuplicates([{ id: 'a', kind: 'research_compilation', source_id: 's1', jurisdiction: 'NL', public_body: 'B', name_original: 'N' }, { id: 'b', kind: 'official_register', source_id: 's2', jurisdiction: 'NL', public_body: 'b', name_original: 'n' },
      { id: 'c', kind: 'official_register', source_id: 's2', jurisdiction: 'BE', public_body: 'b', name_original: 'n' }]);
    expect([...d]).toEqual([['a', 'b']]);
  });

  it('ships a repository snapshot whose files match its manifest', () => {
    const snap = readSnapshot(path.resolve('data/algorithm-register/snapshot-2026-11'));
    expect(snap.manifest.counts).toMatchObject({ rows: 9821, sources: 77, sources_ingested: 36, countries: 48 });
    expect(new Set(snap.rows.map((r) => r.id)).size).toBe(9821);
    for (const r of snap.rows.slice(0, 500)) expect(r.id).toBe(stableId(r.source_id, r.source_record_id));
    // Every source marked automatic exists in the snapshot as an ingested source.
    const ingested = new Set(snap.sources.filter((s) => s.ingested).map((s) => s.id));
    for (const id of automaticSourceIds()) expect(ingested.has(id), id).toBe(true);
  });
});

describe('algorithm register: import', () => {
  it('imports once; a second import adds nothing; the baseline writes no changes', async () => {
    const ctx = await ready();
    expect(ctx.imported).toMatchObject({ snapshot: '2026-11', first_import: true, inserted: 6, already_there: 0, systems_in_register: 6, sources: 4, coverage: 3, landscape: 1 });
    const before = (await ctx.db.query<any>(`SELECT id, content_hash, first_seen, last_seen, possible_duplicate_of, workbook_id FROM algo_systems ORDER BY id`)).rows;
    const again = await importSnapshot(ctx.db, { dir: ctx.built.out });
    expect(again).toMatchObject({ first_import: false, inserted: 0, already_there: 6, systems_in_register: 6 });
    expect((await ctx.db.query<any>(`SELECT id, content_hash, first_seen, last_seen, possible_duplicate_of, workbook_id FROM algo_systems ORDER BY id`)).rows).toEqual(before);
    const n = async (t: string) => (await ctx.db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${t}`)).rows[0]!.n;
    expect(await n('algo_changes')).toBe(0);
    expect(await n('algo_snapshots')).toBe(1);
    expect(await n('algo_sources')).toBe(4);
    expect(await n('algo_coverage')).toBe(3);
    expect(await n('algo_landscape')).toBe(1);
    const snap = (await ctx.db.query<any>(`SELECT kind, failed FROM algo_snapshots`)).rows[0];
    expect(snap.kind).toBe('baseline');
    expect(snap.failed).toHaveLength(1);
    const src = (await ctx.db.query<any>(`SELECT id, refresh_mode, last_refresh_status, kind FROM algo_sources ORDER BY id`)).rows;
    expect(src).toEqual([{ id: 'eu-jrc-pstw', refresh_mode: 'automatic', last_refresh_status: 'baseline', kind: 'research_compilation' }, { id: 'us-list', refresh_mode: 'manual', last_refresh_status: 'baseline', kind: 'official_register' },
      { id: 'xx-not-taken', refresh_mode: 'none', last_refresh_status: null, kind: 'official_register' }, { id: 'xx-register', refresh_mode: 'manual', last_refresh_status: 'baseline', kind: 'official_register' }]);
  });

  it('keeps what a refresh changed when the baseline is imported again, unless forced', async () => {
    const ctx = await ready();
    await ctx.db.query(`UPDATE algo_systems SET status = 'decommissioned' WHERE id = $1`, [ID.r1]);
    await importSnapshot(ctx.db, { dir: ctx.built.out });
    expect((await ctx.db.query<any>(`SELECT status FROM algo_systems WHERE id = $1`, [ID.r1])).rows[0].status).toBe('decommissioned');
    await importSnapshot(ctx.db, { dir: ctx.built.out, force: true });
    expect((await ctx.db.query<any>(`SELECT status FROM algo_systems WHERE id = $1`, [ID.r1])).rows[0].status).toBe('in_use');
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM algo_changes`)).rows[0].n).toBe(0);
  });
});

describe('algorithm register: public API', () => {
  let ctx: Awaited<ReturnType<typeof ready>>;
  beforeAll(async () => { ctx = await ready(); });

  it('meta: snapshot, schedule, kinds and labelled enums', async () => {
    const { status, body, res } = await ctx.get('/meta');
    expect(status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('public, max-age=300');
    expect(body.snapshot).toBe('2026-11');
    expect(body.data_as_of).toBe('2026-11-17T10:00:00.000Z');
    expect(body.schedule).toEqual({ day: 1, hour_utc: 0, enabled: true });
    expect(new Date(body.next_update).getUTCDate()).toBe(1);
    expect(body.kinds.map((k: any) => k.code)).toEqual(['official_register', 'research_compilation', 'commercial_ai_category', 'oversight_compendium', 'academic_repository', 'non_official_open_database', 'official_survey']);
    expect(body.kinds.every((k: any) => k.label && k.definition)).toBe(true);
    for (const e of ['status', 'level', 'policy_area', 'technology', 'kind']) expect(body.enums[e].length, e).toBeGreaterThan(3);
    // Function and role in decisions: every code of the fixture is a withheld keyword-rule code, so no published entry has
    // one and the completeness rule leaves both fields out (test/sparse-fields.test.ts).
    for (const e of ['function', 'automation_level']) expect(body.enums[e], e).toBeUndefined();
    expect(body.enums.status.find((s: any) => s.code === 'decommissioned').label).toBe('Ended');
  });

  it('dashboard: totals, breakdowns, transparency; restricted by kind', async () => {
    const { body } = await ctx.get('/dashboard');
    expect(body.totals).toMatchObject({ systems: 6, official_entries: 4, countries: 3, sources: 3, public_bodies: 4, sources_listed: 4, withdrawn: 0, possible_duplicates: 1 });
    expect(body.by_kind).toEqual([{ code: 'official_register', label: 'Official register entry', n: 4 }, { code: 'research_compilation', label: 'Research compilation', n: 2 }]);
    expect(body.by_country[0]).toEqual({ code: 'NL', name: 'Netherlands', n: 4, official: 3 });
    expect(body.by_policy_area.find((p: any) => p.code === 'transport_and_mobility')).toEqual({ code: 'transport_and_mobility', label: 'Transport and mobility', n: 4, from_source: 4, by_rule: 0, by_person: 0 });
    // every function and role of the fixture is a keyword-rule code: withheld, counted apart (owner, 24 Nov 2026)
    expect(body.by_function).toBeUndefined();   // no published entry has a public function (all withheld): the field is hidden
    expect(body.by_role).toBeUndefined();       // role in decisions likewise
    expect(body.by_technology.find((p: any) => p.code === 'computer_vision')).toMatchObject({ by_rule: 4 });   // technology is unchanged
    expect(body.by_year).toEqual([{ year: 2019, n: 1 }, { year: 2021, n: 4 }]);
    expect(body.undated).toBe(1);
    expect(body.transparency.personal_data_stated).toEqual({ n: 5, pct: 83.3 });
    expect(body.transparency.legal_basis_text.n).toBe(6);
    expect(body.top_sources[0]).toMatchObject({ id: 'xx-register', n: 3, kind: 'official_register' });
    expect(body.top_bodies[0]).toMatchObject({ country: 'NL', n: 3 });       // "Gemeente Utrecht" and "Gemeente  UTRECHT" are one body
    expect(body.latest_changes).toEqual([]);
    const official = (await ctx.get('/dashboard?kind=official_register')).body;
    expect(official.totals).toMatchObject({ systems: 4, official_entries: 4, countries: 2 });
    expect((await ctx.get('/dashboard?kind=nonsense')).status).toBe(400);
    const map = (await ctx.get('/map')).body;
    expect(map.items).toEqual([{ code: 'NL', name: 'Netherlands', n: 4, official: 3 }, { code: 'FR', name: 'France', n: 1, official: 0 }, { code: 'US', name: 'United States', n: 1, official: 1 }]);
  });

  it('systems: filters, search, sorting, paging and facets', async () => {
    const all = (await ctx.get('/systems')).body;
    expect(all).toMatchObject({ total: 6, page: 1, pageSize: 25, pages: 1 });
    // Function and role in decisions are hidden (no published entry has a public value: all withheld keyword-rule codes).
    // Every field of a list item, less those the completeness rule hides for this fixture (as /v1/datasets/…/fields says).
    const hidden = new Set(((await (await ctx.call('GET', '/v1/datasets/algorithm-register/fields')).json()) as any).tables[0].fields.filter((f: any) => !f.shown).map((f: any) => f.name));
    expect(hidden.has('function') && hidden.has('automation_level')).toBe(true);
    const alias: Record<string, string> = { role: 'automation_level', role_basis: 'automation_level', function_basis: 'function', country: 'jurisdiction', country_name: 'jurisdiction', name: 'name_original' };
    expect(Object.keys(all.items[0]).sort()).toEqual(['country', 'country_name', 'function', 'id', 'kind', 'labels', 'language', 'level', 'name', 'name_en', 'policy_area', 'public_body', 'role', 'source_id', 'source_name',
      'start_date', 'status', 'subnational_unit', 'technology', 'withdrawn_at', 'policy_area_basis', 'function_basis', 'role_basis'].filter((k) => !hidden.has(alias[k] ?? k)).sort());
    expect(all.items.every((i: any) => !('function' in i) && !('function_basis' in i) && !('role' in i) && !('role_basis' in i) && !('function' in i.labels))).toBe(true);
    expect(all.facets.function).toBeUndefined();   // a hidden field has no facet
    expect(all.facets.country).toEqual([{ code: 'NL', n: 4, label: 'Netherlands' }, { code: 'FR', n: 1, label: 'France' }, { code: 'US', n: 1, label: 'United States' }]);
    expect(all.facets.kind.map((f: any) => [f.code, f.n])).toEqual([['official_register', 4], ['research_compilation', 2]]);
    expect(all.facets.source.find((f: any) => f.code === 'xx-register').label).toBe('Register xx-register');

    const nl = (await ctx.get('/systems?country=nl&kind=official_register')).body;
    expect(nl.total).toBe(3);
    expect(nl.facets.country.find((f: any) => f.code === 'US').n).toBe(1);        // a facet is counted without its own filter
    expect(nl.facets.kind.find((f: any) => f.code === 'research_compilation').n).toBe(1);
    expect((await ctx.get('/systems?status=pilot,planned')).body.items.map((i: any) => i.id)).toEqual([ID.r3]);
    expect((await ctx.get('/systems?policy_area=social_benefits&level=national')).body.total).toBe(2);
    expect((await ctx.get('/systems?technology=generative_ai')).body.items[0]).toMatchObject({ id: ID.p2, country: 'FR', country_name: 'France', labels: { technology: 'Generative AI' } });
    // a withheld keyword-rule code is not filtered on: here no entry has a public function or role, so both fields are
    // hidden by the completeness rule and their filters are ignored (they would otherwise reveal the hidden values)
    expect((await ctx.get('/systems?function=chatbot_or_virtual_assistant')).body.total).toBe(6);
    expect((await ctx.get('/systems?role=human_decides_with_support')).body.total).toBe(6);
    expect((await ctx.get('/systems?source=us-list')).body.items[0].id).toBe(ID.us);
    expect((await ctx.get(`/systems?body=${encodeURIComponent('gemeente utrecht')}`)).body.total).toBe(2);
    expect((await ctx.get('/systems?personal_data=not_stated')).body.total).toBe(1);
    expect((await ctx.get('/systems?impact_assessment=yes')).body.total).toBe(5);
    expect((await ctx.get('/systems?year_from=2020')).body.total).toBe(4);
    expect((await ctx.get('/systems?year_from=2019&year_to=2019')).body.items[0].id).toBe(ID.r3);
    expect((await ctx.get('/systems?language=fr')).body.total).toBe(1);

    expect((await ctx.get('/systems?q=parkeer')).body.items.map((i: any) => i.id).sort()).toEqual([ID.r1, ID.p1].sort());   // word prefix
    expect((await ctx.get('/systems?q=kentekens')).body.total).toBeGreaterThan(0);                                          // description
    expect((await ctx.get(`/systems?q=${ID.us.toLowerCase()}`)).body.items[0].id).toBe(ID.us);                              // an id
    expect((await ctx.get(`/systems?q=${encodeURIComponent("'; DROP TABLE algo_systems; --")}`)).status).toBe(200);
    expect((await ctx.get('/systems?q=100%25')).body.total).toBe(0);

    const byName = (await ctx.get('/systems?sort=name&dir=desc&pageSize=2')).body;
    expect(byName).toMatchObject({ total: 6, pageSize: 2, pages: 3, sort: 'name', dir: 'desc' });
    expect(byName.items[0].name).toBe('Uitkeringscontrole');
    const page3 = (await ctx.get('/systems?sort=name&dir=desc&pageSize=2&page=3&facets=0')).body;
    expect(page3.items).toHaveLength(2);
    expect(page3.facets).toEqual({});
    expect((await ctx.get('/systems?pageSize=5000')).body.pageSize).toBe(100);
    const beyond = (await ctx.get('/systems?page=99&pageSize=4')).body;                          // a page beyond the last one: the last page, never an impossible range
    expect(beyond).toMatchObject({ total: 6, page: 2, pages: 2 });
    expect(beyond.items).toHaveLength(2);
    for (const bad of ['sort=id%3BDROP', 'dir=up', 'country=Netherlands', 'status=In%20use', 'year_from=20x1', 'page=-1', 'source=a%27b', 'withdrawn=maybe']) {
      const r = await ctx.get(`/systems?${bad}`);
      expect(r.status, bad).toBe(400);
      expect(r.body.error).toBe('invalid');
    }
    expect((await ctx.db.query(`SELECT count(*)::int AS n FROM algo_systems`)).rows[0]).toEqual({ n: 6 });
  });

  it('the default sort is `official`; names sort without leading punctuation; an unknown enum value is 400 for every enum filter', async () => {
    const own = await ready();   // its own database: names are changed below
    const ids = async (p: string) => (await own.get(`/systems?facets=0&${p}`)).body.items.map((i: any) => i.id);
    // official register entries first (Netherlands before United States by NAME), then the other kinds in the order of /meta kinds, each by country name and system name
    const def = (await own.get('/systems')).body;
    expect(def).toMatchObject({ sort: 'official', dir: 'asc' });
    expect(def.items.map((i: any) => i.id)).toEqual([ID.r2, ID.r1, ID.r3, ID.us, ID.p2, ID.p1]);
    expect(def.items.map((i: any) => i.kind)).toEqual(['official_register', 'official_register', 'official_register', 'official_register', 'research_compilation', 'research_compilation']);
    expect(await ids('sort=official')).toEqual([ID.r2, ID.r1, ID.r3, ID.us, ID.p2, ID.p1]);
    expect((await ids('sort=official&dir=desc')).slice(0, 2)).toEqual([ID.p2, ID.p1]);
    expect((await own.get('/meta')).body.sorts).toEqual(expect.arrayContaining(['relevance', 'official', 'name', 'country']));
    expect((await own.get('/systems?q=parkeer')).body.sort).toBe('relevance');                     // with a search the default stays relevance
    expect((await own.get('/systems?sort=country')).body.sort).toBe('country');
    // names that start with a quote, a bracket or a dash are filed under their first letter; capitals and accents do not matter
    const rename = (id: string, name: string) => own.db.query(`UPDATE algo_systems SET name_original = $2 WHERE id = $1`, [id, name]);
    await rename(ID.r1, '"Zorro" camera'); await rename(ID.r3, '(alpha) scan'); await rename(ID.p2, '– Élan'); await rename(ID.us, '„benefit“ triage');
    expect(await ids('sort=name')).toEqual([ID.r3, ID.us, ID.p2, ID.r2, ID.p1, ID.r1]);       // alpha, benefit, elan, =HYPERLINK, Parkeercontrole, Zorro
    expect(await ids('sort=name&dir=desc')).toEqual([ID.r1, ID.p1, ID.r2, ID.p2, ID.us, ID.r3]);
    expect(await ids('')).toEqual([ID.r3, ID.r2, ID.r1, ID.us, ID.p2, ID.p1]);                   // the default order uses the same name key inside a country
    await own.db.query(`UPDATE algo_systems SET public_body = $2 WHERE id = $1`, [ID.r3, '"Agentschap" voor uitkeringen']);
    expect((await ids('sort=public_body'))[0]).toBe(ID.r3);
    expect((await ids('sort=public_body&dir=desc')).at(-1)).toBe(ID.r3);
    // an unknown enum value is an error for every enum filter, also inside a list and for the CSV; it never looks like "no results"
    for (const bad of ['status=nope', 'kind=nope', 'level=nope', 'policy_area=nope', 'function=nope', 'technology=nope', 'role=nope', 'personal_data=maybe', 'impact_assessment=maybe', 'status=in_use,nope', 'kind=official_register,constructor']) {
      const r = await own.get(`/systems?${bad}`);
      expect(r.status, bad).toBe(400);
      expect(r.body, bad).toEqual({ error: 'invalid', field: bad.split('=')[0] });
      expect((await own.get(`/export.csv?${bad}`)).status, bad).toBe(400);
    }
    expect((await own.get('/systems?status=in_use,pilot&kind=official_register&role=human_decides_with_support&personal_data=yes')).status).toBe(200);
    expect((await own.get('/systems?status=')).body.total).toBe(6);                                // an empty value is no filter
  });

  it('one system: every field, labels, source, possible duplicates', async () => {
    const { status, body } = await ctx.get(`/systems/${ID.p1.toLowerCase()}`);
    expect(status).toBe(200);
    expect(body).toMatchObject({ id: ID.p1, kind: 'research_compilation', kind_label: 'Research compilation', country: 'NL', jurisdiction: 'NL', name: 'Parkeercontrole', name_original: 'Parkeercontrole', source_record_id: 'PSTW-1',
      entry_url: 'https://register.example/r1', retrieved_at: '2026-11-17T10:00:00.000Z', legal_basis_original: 'Parkeerverordening', policy_area_basis: 'source_field', first_seen: '2026-11', last_seen: '2026-11', withdrawn_at: null, history: [] });
    expect(body.labels).toMatchObject({ status: 'In use', policy_area: 'Transport and mobility', policy_area_basis: "Mapped from the source's own category" });
    expect(body).toMatchObject({ technology: 'computer_vision', technology_basis: 'rule' });
    // Role in decisions and function: hidden by the completeness rule (no published entry has a public value).
    for (const k of ['role', 'automation_level', 'automation_basis', 'function', 'function_basis']) { expect(k in body, k).toBe(false); expect(k in body.labels, k).toBe(false); }
    expect(body.source).toMatchObject({ id: 'eu-jrc-pstw', name: 'Register eu-jrc-pstw', licence: 'CC0', refresh_mode: 'automatic', last_refresh_status: 'baseline' });
    expect(body.possible_duplicates).toEqual([expect.objectContaining({ id: ID.r1, source_id: 'xx-register', kind: 'official_register' })]);
    expect((await ctx.get(`/systems/${ID.r1}`)).body.possible_duplicates.map((d: any) => d.id)).toEqual([ID.p1]);
    expect((await ctx.get('/systems/AR-0000000000')).status).toBe(404);
    expect((await ctx.get('/systems/not-an-id')).status).toBe(404);
  });

  it('countries, sources, landscape, coverage, changes, methodology', async () => {
    const countries = (await ctx.get('/countries')).body;
    expect(countries[0]).toEqual({ code: 'NL', name: 'Netherlands', n: 4, official: 3, national: 1, regional: 0, local: 3, other: 0, bodies: 2, sources: 2 });
    const nl = (await ctx.get('/countries/nl')).body;
    expect(nl).toMatchObject({ code: 'NL', name: 'Netherlands', totals: { systems: 4, official_entries: 3, public_bodies: 2, sources: 2 } });
    expect(nl.coverage).toEqual([expect.objectContaining({ iso2: 'NL', result: 'ingested', status: 'official_register_ingested' })]);
    expect(nl.landscape).toHaveLength(1);
    expect(nl.sources.map((s: any) => s.id).sort()).toEqual(['eu-jrc-pstw', 'xx-not-taken', 'xx-register']);
    expect(nl.top_bodies[0]).toMatchObject({ n: 3 });
    expect((await ctx.get('/countries/BE')).body.totals.systems).toBe(0);      // no system, but a coverage row
    expect((await ctx.get('/countries/ZZ')).status).toBe(404);

    const sources = (await ctx.get('/sources')).body;
    expect(sources.totals).toEqual({ listed: 4, ingested: 3, not_ingested: 1, automatic: 1, manual: 2 });
    const notTaken = sources.items.find((s: any) => s.id === 'xx-not-taken');
    expect(notTaken).toMatchObject({ ingested: false, entries: 0, not_ingested_reason: 'licence unclear', refresh_mode: 'none', last_refreshed: null, last_refresh_status: null });
    // Final audit, 26 Nov 2026: a source that is only listed has no "kind of record" (the stored default is "official register", which nobody decided)
    expect(notTaken).toMatchObject({ kind: null, kind_label: null });
    expect((await ctx.db.query<any>(`SELECT kind FROM algo_sources WHERE id = 'xx-not-taken'`)).rows[0].kind).toBe('official_register');
    expect(sources.items.find((s: any) => s.id === 'eu-jrc-pstw')).toMatchObject({ kind: 'research_compilation', kind_label: 'Research compilation' });
    expect(sources.items.find((s: any) => s.id === 'xx-register')).toMatchObject({ entries: 3, kind: 'official_register', refresh_mode: 'manual', last_refreshed: '2026-11-17T10:00:00.000Z', last_refresh_status: 'baseline', automation_feasibility: 'high' });
    const one = (await ctx.get('/sources/xx-register')).body;
    expect(one.completeness.find((f: any) => f.field === 'start_date')).toMatchObject({ n: 2, pct: 66.7 });
    // Accuracy audit, 26 Nov 2026 (migration 267): a source-list entry marked "not listed" (unconfirmed, or a duplicate)
    // is in no public list, page or count; clearing the mark brings it back.
    await ctx.db.query(`UPDATE algo_sources SET not_listed_reason = 'existence not confirmed' WHERE id = 'xx-not-taken'`);
    const listed = (await ctx.get('/sources')).body;
    expect(listed.totals).toEqual({ listed: 3, ingested: 3, not_ingested: 0, automatic: 1, manual: 2 });
    expect(listed.items.map((s: any) => s.id)).not.toContain('xx-not-taken');
    expect((await ctx.get('/sources/xx-not-taken')).status).toBe(404);
    expect((await ctx.get('/dashboard')).body.totals.sources_listed).toBe(3);
    const ds = (await (await ctx.call('GET', '/v1/datasets')).json() as any).items.find((d: any) => d.id === 'algorithm-register');
    expect(JSON.stringify(ds)).toContain('"sources_listed":3');
    await ctx.db.query(`UPDATE algo_sources SET not_listed_reason = NULL WHERE id = 'xx-not-taken'`);
    expect((await ctx.get('/sources')).body.totals.listed).toBe(4);
    expect(one.countries).toEqual([{ code: 'NL', name: 'Netherlands', n: 3 }]);
    expect(one.extra).toEqual({ field_coverage: { rows: 3 } });
    expect((await ctx.get('/sources/nope')).status).toBe(404);

    expect((await ctx.get('/landscape')).body).toMatchObject({ total: 1, items: [{ name: 'Algoritmeregister', machine_readable: true, approx_entries: 1600 }] });
    const cov = (await ctx.get('/coverage')).body;
    expect(cov).toMatchObject({ total: 3, by_result: { ingested: 1, none_found: 2 } });
    expect(cov.items.find((r: any) => r.unit === 'Utah')).toMatchObject({ iso2: 'US', country: 'United States', result: 'none_found' });

    const changes = (await ctx.get('/changes')).body;
    expect(changes).toMatchObject({ total: 0, items: [], snapshots: [{ id: '2026-11', kind: 'baseline', baseline: true, new: 0, changed: 0, withdrawn: 0 }] });
    expect((await ctx.get('/changes?type=deleted')).status).toBe(400);

    const m = (await ctx.get('/methodology')).body;
    expect(m.caveat).toBe('The register shows what public bodies declare, not everything they use.');
    expect(m.codebook.length).toBeGreaterThan(15);
    expect(m.kinds).toHaveLength(7);
    expect(m.derived_rules.map((r: any) => r.field)).toContain('technology');
    expect(m.update).toMatchObject({ uses_ai: false, sources: { listed: 4, ingested: 3, automatic: 1, manual: 2 } });
    // Licence (migration 065): our own work CC BY 4.0, entries keep each register's licence; the citation names the snapshot.
    expect(m.licence).toMatchObject({ id: 'CC-BY-4.0', url: 'https://creativecommons.org/licenses/by/4.0/',
      scope: 'aipolicy\'s own work in this database (summaries, classifications, structure and codebook) is available under CC BY 4.0 — reuse with credit to aipolicy. Entries copied from official registers keep each register\'s licence, listed under Sources.' });
    const day = m.data_as_of.slice(0, 10);
    expect(m.citation.text).toBe(`aipolicy (${day.slice(0, 4)}). Global Algorithm Register, version 2026-11, data as of ${day}. A Swiss-based research project. https://aipolicy.ai/intelligence-hub/algorithm-register/ (accessed ${new Date().toISOString().slice(0, 10)}).`);
    expect(m.citation.version).toBe('2026-11');
    expect((await ctx.get('/meta')).body.licence).toEqual(m.licence);
    expect(JSON.stringify(m)).not.toMatch(/institute/i);
  });

  it('exports: CSV with the formula guard and the same filters; the Excel workbook', async () => {
    // Both files are open without an account (owner, 1 Dec 2026); a signed-in reader's ticket still works.
    for (const p of ['/v1/algorithms/export.csv?country=NL', '/v1/algorithms/dataset']) {
      const anon = await ctx.callAnon('GET', p);
      expect(anon.status).toBe(200);
      expect((await ctx.callAnon('GET', await ticketFor(ctx, p))).status).toBe(200);
    }
    expect((await ctx.callAnon('GET', '/v1/algorithms/systems')).status).toBe(200);   // reading stays public
    const csv = await ctx.get('/export.csv?country=NL');
    expect(csv.status).toBe(200);
    expect(csv.res.headers.get('content-type')).toContain('text/csv');
    expect(csv.res.headers.get('content-disposition')).toContain('aipolicy-global-algorithm-register-2026-11.csv');
    expect(csv.res.headers.get('x-total-count')).toBe('4');
    expect(csv.res.headers.get('link')).toBe('<https://creativecommons.org/licenses/by/4.0/>; rel="license"');
    const text = csv.body as string;
    const lines = parseCsv(text.replace(/^﻿/, ''));
    expect(lines).toHaveLength(5);
    expect(lines[0]!.slice(0, 4)).toEqual(['Register ID', 'Kind of record', 'Country code', 'Country']);
    const name = lines[0]!.indexOf('System name (as published)');
    const evil = lines.find((l) => l[name]!.includes('HYPERLINK'))!;
    expect(evil[name]).toBe(`'=HYPERLINK("http://evil.example","x")`);      // can no longer be read as a formula
    expect(text).not.toMatch(/(^|,|\n)=HYPERLINK/);
    expect((await ctx.get('/export.csv?kind=research_compilation')).res.headers.get('x-total-count')).toBe('2');
    expect((await ctx.get('/export.csv?sort=bogus')).status).toBe(400);
    // JSON and R (owner, 24 Nov 2026): the same entries and cells as the CSV, the same filters; keyword-rule codes withheld.
    const json = await (await ctx.call('GET', '/v1/algorithms/export.json?country=NL')).json() as any;
    expect(json).toMatchObject({ dataset: 'algorithm-register', snapshot: '2026-11', total: 4 });
    expect(json.source_licences.length).toBeGreaterThan(0);
    expect(json.systems.map((x: any) => x.id).sort()).toEqual(lines.slice(1).map((l) => l[0]).sort());
    const zip = unzipStore(new Uint8Array(await (await ctx.call('GET', '/v1/algorithms/export.r.zip?country=NL')).arrayBuffer()));
    const rf = Object.fromEntries([...zip].map(([k, v]) => [k.split('/').slice(1).join('/'), new TextDecoder().decode(v)]));
    const rcsv = parseCsv(rf['systems.csv']!);
    expect(rcsv.slice(1)).toEqual(lines.slice(1));                                     // the same cells, formula guard included
    checkLoadR(rf['load.R']!, { 'systems.csv': rf['systems.csv']! });
    expect(rf['README.txt']).toContain('Filters:       country=NL');
    expect(rf['README.txt']).toContain(WITHHELD_RULE);
    expect(rf['README.txt']).toMatch(/The licences of the registers in this file:\n {4}\S/);
    for (const r of json.systems) if (r.policy_area_basis === 'not_checked') expect(r.policy_area).toBeNull();

    const res = await ctx.call('GET', '/v1/algorithms/dataset');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('spreadsheetml');
    expect(res.headers.get('content-disposition')).toContain('aipolicy-global-algorithm-register-2026-11.xlsx');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(await res.arrayBuffer()) as any);
    expect(wb.worksheets.map((w) => w.name)).toEqual(['Read me', 'Register', 'By country', 'By source', 'Sources', 'World landscape', 'Coverage', 'Codebook']);
    expect(res.headers.get('link')).toBe('<https://creativecommons.org/licenses/by/4.0/>; rel="license"');
    const readme: string[][] = [];
    wb.getWorksheet('Read me')!.eachRow((r) => readme.push([String(r.getCell(1).value ?? ''), String(r.getCell(2).value ?? '')]));
    expect(readme.find(([k]) => k === 'Licence')?.[1]).toMatch(/^aipolicy's own work in this database .* CC BY 4\.0 .*listed under Sources\. Creative Commons Attribution 4\.0 International \(CC-BY-4\.0\): https:\/\/creativecommons\.org\/licenses\/by\/4\.0\/$/);
    // a stored file is downloaded later: the day of access is left to the reader
    expect(readme.find(([k]) => k === 'How to cite')?.[1]).toMatch(/^aipolicy \(\d{4}\)\. Global Algorithm Register, version 2026-11, data as of \d{4}-\d{2}-\d{2}\. A Swiss-based research project\. https:\/\/aipolicy\.ai\/intelligence-hub\/algorithm-register\/ \(accessed \[date of access\]\)\.$/);
    const reg = wb.getWorksheet('Register')!;
    expect(reg.rowCount).toBe(7);
    const col = (reg.getRow(1).values as string[]).indexOf('System name (as published)');
    const names: string[] = [];
    reg.eachRow((r, i) => { if (i > 1) names.push(String(r.getCell(col).value)); });
    expect(names).toContain(`'=HYPERLINK("http://evil.example","x")`);
    reg.eachRow((r) => r.eachCell((c) => expect(c.formula).toBeUndefined()));
    expect(JSON.stringify(wb.getWorksheet('Read me')!.getSheetValues())).toContain('a Swiss-based research project');
    // The stored file is reused, not rebuilt, on the next download.
    const files = (await ctx.db.query<any>(`SELECT storage_path, kind, snapshot FROM algo_files`)).rows;
    // Kept in a folder named after the set of hidden columns (the completeness rule), so a change of that set writes it again.
    expect(files).toEqual([{ storage_path: expect.stringMatching(/^algorithm-register\/2026-11\/cols-[0-9a-f]{12}\/aipolicy-global-algorithm-register-2026-11\.xlsx$/), kind: 'workbook', snapshot: '2026-11' }]);
    expect((await ctx.call('GET', '/v1/algorithms/dataset')).status).toBe(200);
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM algo_files`)).rows[0].n).toBe(1);
  });

  it('answers 404 for the downloads and empty lists before anything is imported', async () => {
    const empty = await setup();
    expect((await empty.call('GET', '/v1/algorithms/dataset')).status).toBe(404);
    const d = await (await empty.call('GET', '/v1/algorithms/dashboard')).json() as any;
    expect(d).toMatchObject({ snapshot: null, data_as_of: null, totals: { systems: 0 } });
    expect((await (await empty.call('GET', '/v1/algorithms/systems')).json() as any).total).toBe(0);
  });
});

describe('algorithm register: monthly refresh', () => {
  const now = () => new Date('2026-12-01T00:05:00Z');
  const base = () => [strip(row({})), strip(row({ source_record_id: 'r2', name_original: 'Tweede', status: 'in_use' })), strip(row(R3))];

  it('records new, changed and withdrawn systems, and never deletes', async () => {
    const ctx = await ready();
    const next = [
      { ...base()[0]!, status: 'decommissioned', src_status: 'Buiten gebruik', end_date: '2026-10' },         // changed
      // r2 is no longer in the source                                                                         // withdrawn
      { ...base()[2]!, retrieved_at: '2026-12-01T00:05:00Z' },                                                // unchanged (only the retrieval time moved)
      strip(row({ source_record_id: 'r9', name_original: 'Nieuw systeem', public_body: 'Gemeente Zwolle', subnational_unit: 'Zwolle' })),                                                                         // new
    ];
    const adapters = { x: fake('xx-register', () => next) };
    const dry = await runRefresh(ctx.db, { adapters, now }, { dryRun: true });
    expect(dry).toMatchObject({ dry_run: true, snapshot: null, status: 'completed', totals: { new: 1, changed: 1, withdrawn: 1 } });
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM algo_changes`)).rows[0].n).toBe(0);
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM algo_snapshots`)).rows[0].n).toBe(1);        // a dry run writes nothing

    const r = await runRefresh(ctx.db, { adapters, now }, { by: 'test' });
    expect(r).toMatchObject({ snapshot: '2026-12', status: 'completed', totals: { sources: 1, ok: 1, failed: 0, rows: 3, new: 1, changed: 1, withdrawn: 1, carried_forward: 2 } });
    expect(r.sources[0]).toMatchObject({ source_id: 'xx-register', rows: 3, in_register: 3, unchanged: 1, changed_fields: { status: 1, src_status: 1, end_date: 1 } });

    const sys = new Map((await ctx.db.query<any>(`SELECT id, status, end_date, first_seen, last_seen, withdrawn_at, retrieved_at, name_original FROM algo_systems WHERE source_id = 'xx-register'`)).rows.map((x) => [x.id, x]));
    expect(sys.size).toBe(4);                                                              // the withdrawn row is still there
    expect(sys.get(ID.r1)).toMatchObject({ status: 'decommissioned', end_date: '2026-10', first_seen: '2026-11', last_seen: '2026-12', withdrawn_at: null });
    expect(sys.get(ID.r2)).toMatchObject({ first_seen: '2026-11', last_seen: '2026-11' });
    expect(new Date(sys.get(ID.r2).withdrawn_at).toISOString()).toBe('2026-12-01T00:05:00.000Z');
    expect(sys.get(ID.r3)).toMatchObject({ last_seen: '2026-12', withdrawn_at: null });
    expect(new Date(sys.get(ID.r3).retrieved_at).toISOString()).toBe('2026-12-01T00:05:00.000Z');
    expect(sys.get(stableId('xx-register', 'r9'))).toMatchObject({ first_seen: '2026-12', last_seen: '2026-12', name_original: 'Nieuw systeem' });

    const changes = (await ctx.get('/changes')).body;
    expect(changes.snapshots.map((s: any) => [s.id, s.kind, s.new, s.changed, s.withdrawn])).toEqual([['2026-12', 'refresh', 1, 1, 1], ['2026-11', 'baseline', 0, 0, 0]]);
    expect(changes.total).toBe(3);
    const changed = changes.items.find((i: any) => i.change === 'changed');
    expect(changed).toMatchObject({ id: ID.r1, name: 'Parkeercontrole', public_body: 'Gemeente Utrecht', country: 'NL', snapshot: '2026-12' });
    expect(changed.fields).toEqual(expect.arrayContaining([{ field: 'status', label: 'Status', from: 'in_use', to: 'decommissioned' }, { field: 'end_date', label: 'Ended', from: null, to: '2026-10' }]));
    expect(changes.items.find((i: any) => i.change === 'withdrawn')).toMatchObject({ id: ID.r2, fields: [{ field: 'withdrawn_at', from: null, to: '2026-12-01' }] });
    expect((await ctx.get('/changes?type=new')).body.items.map((i: any) => i.name)).toEqual(['Nieuw systeem']);
    expect((await ctx.get('/changes?snapshot=2026-11')).body.total).toBe(0);
    expect((await ctx.get('/changes?country=US')).body.total).toBe(0);

    // The public picture: the withdrawn system leaves the totals and the lists, but can still be opened.
    expect((await ctx.get('/dashboard')).body.totals).toMatchObject({ systems: 6, withdrawn: 1 });
    expect((await ctx.get('/dashboard')).body.latest_changes).toHaveLength(3);
    expect((await ctx.get('/systems?source=xx-register')).body.total).toBe(3);
    expect((await ctx.get('/systems?source=xx-register&withdrawn=include')).body.total).toBe(4);
    expect((await ctx.get('/systems?withdrawn=only')).body.items.map((i: any) => i.id)).toEqual([ID.r2]);
    const gone = (await ctx.get(`/systems/${ID.r2}`)).body;
    expect(gone.withdrawn_at).toBe('2026-12-01T00:05:00.000Z');
    expect(gone.history).toEqual([expect.objectContaining({ snapshot: '2026-12', change: 'withdrawn' })]);
    expect((await ctx.get(`/systems/${ID.r1}`)).body.history[0].fields.map((f: any) => f.field).sort()).toEqual(['end_date', 'src_status', 'status']);
    expect((await ctx.get('/meta')).body).toMatchObject({ snapshot: '2026-12', data_as_of: '2026-12-01T00:05:00.000Z' });

    // Sources: refreshed, or carried forward with the old retrieval date.
    const src = new Map<string, any>((await ctx.get('/sources')).body.items.map((s: any) => [s.id, s]));
    expect(src.get('xx-register')).toMatchObject({ last_refresh_status: 'ok', last_refreshed: '2026-12-01T00:05:00.000Z', last_refresh_snapshot: '2026-12', entries: 3, withdrawn: 1 });
    expect(src.get('us-list')).toMatchObject({ last_refresh_status: 'carried_forward', last_refreshed: '2026-11-17T10:00:00.000Z', last_refresh_snapshot: '2026-12' });
    expect(src.get('xx-not-taken')).toMatchObject({ last_refresh_status: null });

    // Archive: the raw file, the Excel export and the run log, all under the storage root.
    const files = (await ctx.db.query<any>(`SELECT kind, storage_path FROM algo_files WHERE snapshot = '2026-12' ORDER BY kind`)).rows;
    expect(files.map((f) => f.kind)).toEqual(['raw', 'run_log', 'workbook']);
    for (const f of files) { expect(f.storage_path.startsWith('algorithm-register/2026-12/')).toBe(true); expect(fs.existsSync(path.join(process.env.HUB_STORAGE_DIR!, f.storage_path))).toBe(true); }

    // The entry comes back: the withdrawal is cleared and recorded as a change. A second run in the month gets its own snapshot id.
    const back = await runRefresh(ctx.db, { adapters: { x: fake('xx-register', () => [...next, base()[1]!]) }, now }, { by: 'test' });
    expect(back).toMatchObject({ snapshot: '2026-12-r2', totals: { new: 0, changed: 1, withdrawn: 0, restored: 1 } });
    expect((await ctx.db.query<any>(`SELECT withdrawn_at FROM algo_systems WHERE id = $1`, [ID.r2])).rows[0].withdrawn_at).toBeNull();
    expect((await ctx.get(`/systems/${ID.r2}`)).body.history.map((h: any) => [h.snapshot, h.change])).toEqual([['2026-12-r2', 'changed'], ['2026-12', 'withdrawn']]);
    // Nothing changed since: a third run records no change at all.
    const quiet = await runRefresh(ctx.db, { adapters: { x: fake('xx-register', () => [...next, base()[1]!]) }, now }, { by: 'test' });
    expect(quiet).toMatchObject({ snapshot: '2026-12-r3', totals: { new: 0, changed: 0, withdrawn: 0 } });
    expect((await ctx.get('/changes?snapshot=2026-12-r3')).body.total).toBe(0);
  });

  it('keeps last month\'s rows when a source fails or returns far too little', async () => {
    const ctx = await ready();
    const before = (await ctx.db.query<any>(`SELECT id, content_hash, last_seen, withdrawn_at, retrieved_at FROM algo_systems ORDER BY id`)).rows;
    const broken: Adapter = { name: 'broken', sources: ['xx-register'], run: async () => { throw new Error('HTTP 503 from register.example/data.json'); } };
    const shrunk = fake('eu-jrc-pstw', () => []);
    const r = await runRefresh(ctx.db, { adapters: { broken, shrunk }, now }, { by: 'test' });
    // No source could be refreshed: no snapshot is recorded, so the public "data as of" does not move (audit M3).
    expect(r).toMatchObject({ status: 'failed', snapshot: null, totals: { ok: 0, failed: 2, new: 0, changed: 0, withdrawn: 0 } });
    expect((await ctx.db.query<any>(`SELECT id FROM algo_snapshots`)).rows.map((x) => x.id)).toEqual(['2026-11']);
    expect(r.sources.find((s) => s.source_id === 'xx-register')).toMatchObject({ status: 'failed', error: 'HTTP 503 from register.example/data.json' });
    expect(r.sources.find((s) => s.source_id === 'eu-jrc-pstw')!.error).toMatch(/returned 0 rows where the register holds 2/);
    expect((await ctx.db.query<any>(`SELECT id, content_hash, last_seen, withdrawn_at, retrieved_at FROM algo_systems ORDER BY id`)).rows).toEqual(before);
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM algo_changes`)).rows[0].n).toBe(0);
    const src = new Map<string, any>((await ctx.get('/sources')).body.items.map((s: any) => [s.id, s]));
    expect(src.get('xx-register')).toMatchObject({ last_refresh_status: 'failed', last_refresh_error: 'HTTP 503 from register.example/data.json', last_refreshed: '2026-11-17T10:00:00.000Z', entries: 3 });
    expect(src.get('us-list')).toMatchObject({ last_refresh_status: 'baseline' });   // nothing was recorded for the sources the failed run did not touch

    // One source failing does not stop the others: partial.
    const fine = fake('eu-jrc-pstw', () => [strip(row({ source_id: 'eu-jrc-pstw', source_record_id: 'PSTW-1', public_body: 'Gemeente  UTRECHT', language: 'en', level: 'local' })),
      strip(row({ source_record_id: 'PSTW-2', jurisdiction: 'FR', public_body: 'Ville de Paris', name_original: 'Chatbot municipal', language: 'fr', function: 'chatbot_or_virtual_assistant', technology: 'generative_ai' }))]);
    const partial = await runRefresh(ctx.db, { adapters: { broken, fine }, now }, { by: 'test' });
    expect(partial).toMatchObject({ status: 'partial', totals: { ok: 1, failed: 1, changed: 1 } });
    expect((await ctx.get(`/systems/${ID.p2}`)).body.name).toBe('Chatbot municipal');
    // Half the rows gone at once is treated as a broken download, not as withdrawals.
    const half = await runRefresh(ctx.db, { adapters: { x: fake('xx-register', () => [base()[0]!]) }, now }, { by: 'test' });
    expect(half.sources[0]).toMatchObject({ status: 'failed' });
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM algo_systems WHERE withdrawn_at IS NOT NULL`)).rows[0].n).toBe(0);
    await expect(runRefresh(ctx.db, { adapters: { fine }, now }, { sources: ['us-list'] })).rejects.toThrow(/no automatic download/);
    await expect(runRefresh((await setup()).db, { adapters: { fine }, now })).rejects.toThrow(/not been imported/);
  });

  it('diffs by stable id, ignores the retrieval time and keeps fields an adapter did not read', () => {
    const existing = [{ ...row({}), id: ID.r1, withdrawn_at: null }];
    const same = diffSource('xx-register', [strip(row({ retrieved_at: '2027-01-01T00:00:00Z' }))], existing);
    expect(same).toMatchObject({ rows: 1, inserts: [], updates: [], touched: [ID.r1], withdrawn: [], changes: [] });
    const kept = diffSource('xx-register', [{ ...strip(row({})), source_updated: undefined }], existing);
    expect(kept.changes).toEqual([]);
    const cleared = diffSource('xx-register', [{ ...strip(row({})), source_updated: null }], existing);
    expect(cleared.changes[0]!.fields).toEqual([{ field: 'source_updated', from: '2026-10-01', to: null }]);
    const scrubbed = diffSource('xx-register', [strip(row({ contact_original: 'piet.pietersen@utrecht.example' }))], existing);
    expect(scrubbed.changes).toEqual([]);   // both addresses are shown as "[contact removed]": the scrub is not a change of the entry
  });
});

describe('algorithm register: worker job and schedule', () => {
  it('is due on the Hub\'s monthly day and hour, with the same catch-up window', () => {
    const s = { ...MONTHLY_DEFAULTS };
    expect(registerDue(new Date('2026-11-30T23:59:00Z'), s)).toBeNull();
    expect(registerDue(new Date('2026-12-01T00:00:00Z'), s)).toBe('2026-12');
    expect(registerDue(new Date('2026-12-03T23:59:00Z'), s)).toBe('2026-12');
    expect(registerDue(new Date('2026-12-04T00:00:00Z'), s)).toBeNull();
    expect(registerDue(new Date('2026-12-01T00:00:00Z'), { ...s, enabled: false })).toBeNull();
    expect(registerDue(new Date('2026-12-05T05:59:00Z'), { ...s, day: 5, hour: 6 })).toBeNull();
    expect(registerDue(new Date('2026-12-05T06:00:00Z'), { ...s, day: 5, hour: 6 })).toBe('2026-12');
    expect(JOBS[REGISTER_JOB]).toBeTruthy();
    expect(JOBS['hub-monthly']).toBeTruthy();
    expect(JOBS[REGISTER_JOB]!.due(new Date('2026-12-01T00:01:00Z'), new Date('2026-12-01T00:00:00Z'))).toBe(true);
  });

  it('queues one scheduled run a month and carries it out; outside the window it only works the queue', async () => {
    const ctx = await ready();
    const adapters = { x: fake('xx-register', () => [strip(row({})), strip(row({ source_record_id: 'r2', name_original: 'Tweede' })), strip(row(R3))]) };
    const at = (iso: string) => ({ adapters, now: () => new Date(iso) });
    expect(await registerJob(ctx.db, at('2026-11-20T12:00:00Z'))).toEqual({ queued: null, ran: null });            // not the day, nothing waiting
    const first = await registerJob(ctx.db, at('2026-12-01T00:00:30Z'));
    expect(first.queued).toBeTruthy();
    expect(first.ran).toMatchObject({ trigger: 'scheduled', status: 'completed', snapshot: '2026-12' });
    expect(await registerJob(ctx.db, at('2026-12-01T00:01:30Z'))).toEqual({ queued: null, ran: null });            // once per month
    expect(await registerJob(ctx.db, at('2026-12-02T09:00:00Z'))).toEqual({ queued: null, ran: null });
    const runs = (await ctx.db.query<any>(`SELECT period, trigger, status, snapshot, requested_by FROM algo_runs`)).rows;
    expect(runs).toEqual([{ period: '2026-12', trigger: 'scheduled', status: 'completed', snapshot: '2026-12', requested_by: 'scheduler' }]);
    // The schedule is the Hub's setting: move it and the register follows.
    await ctx.db.query(`INSERT INTO settings (key, value) VALUES ('intel.monthly', '{"day": 15, "hour": 6}'::jsonb)`);
    expect((await registerJob(ctx.db, at('2027-01-01T00:00:30Z'))).queued).toBeNull();
    expect((await registerJob(ctx.db, at('2027-01-15T06:00:30Z'))).ran).toMatchObject({ trigger: 'scheduled', snapshot: '2027-01' });
    await ctx.db.query(`UPDATE settings SET value = '{"enabled": false}'::jsonb WHERE key = 'intel.monthly'`);
    expect((await registerJob(ctx.db, at('2027-02-01T00:00:30Z'))).queued).toBeNull();
    // A run asked for by hand is carried out whatever the day, and only once.
    const q = await queueRefresh(ctx.db, { by: 'Valon Hasanaj', trigger: 'manual' });
    expect(q.created).toBe(true);
    expect((await queueRefresh(ctx.db, { by: 'Valon Hasanaj', trigger: 'manual' })).run.id).toBe(q.run.id);
    expect((await registerJob(ctx.db, at('2027-02-10T10:00:00Z'))).ran).toMatchObject({ id: q.run.id, trigger: 'manual', status: 'completed', snapshot: '2027-02' });
    // An interrupted run is taken up again, once it is older than the job lock (a younger one may still be worked on).
    await ctx.db.query(`UPDATE algo_runs SET status = 'running', started_at = now() - interval '5 minutes' WHERE id = $1`, [q.run.id]);
    expect(await registerJob(ctx.db, at('2027-02-10T10:04:00Z'))).toEqual({ queued: null, ran: null });
    await ctx.db.query(`UPDATE algo_runs SET started_at = now() - interval '91 minutes' WHERE id = $1`, [q.run.id]);
    expect((await registerJob(ctx.db, at('2027-02-10T10:05:00Z'))).ran).toMatchObject({ id: q.run.id, status: 'completed', attempts: 2 });
  });

  it('runs as its own worker job: its failure is recorded and does not touch the Hub\'s run', async () => {
    const ctx = await ready();
    const d = { db: ctx.db, cfg: ctx.cfg, ai: null, mail: async () => {}, now: () => new Date('2026-12-01T00:00:30Z'), fetcher: (async () => new Response('gone', { status: 503 })) as any };
    // Every real source fails here (503): the job still finishes, the failures are on the run.
    await ctx.db.query(`UPDATE algo_sources SET refresh_mode = 'automatic' WHERE id = 'eu-jrc-pstw'`);
    const reg = await runJob(d, REGISTER_JOB);
    expect(reg!.ok).toBe(true);
    const run = (await ctx.db.query<any>(`SELECT status, sources, snapshot FROM algo_runs`)).rows[0];
    expect(run.status).toBe('failed');
    expect(run.sources).toEqual([expect.objectContaining({ source_id: 'eu-jrc-pstw', status: 'failed', error: expect.stringMatching(/503/) })]);
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM algo_systems WHERE withdrawn_at IS NULL`)).rows[0].n).toBe(6);
    // The Hub's monthly job runs under its own lock and record, in either order.
    const hub = await runJob(d, 'hub-monthly');
    expect(hub!.ok).toBe(true);
    const jobs = (await ctx.db.query<any>(`SELECT job, ok FROM job_runs ORDER BY id`)).rows;
    expect(jobs).toEqual([{ job: REGISTER_JOB, ok: true }, { job: 'hub-monthly', ok: true }]);
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM intel_verification_runs WHERE kind = 'monthly'`)).rows[0].n).toBe(1);
    // A register that was never imported is simply skipped.
    const empty = await setup();
    expect((await runJob({ ...d, db: empty.db, cfg: empty.cfg }, REGISTER_JOB))!.stats).toEqual({ skipped: 'the register has not been imported' });
  });
});

describe('algorithm register: admin', () => {
  async function staff(ctx: Awaited<ReturnType<typeof setup>>, role: string) {
    const email = `${role}@x.org`;
    await ctx.db.query(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,$3,$4,false)`, [email, `The ${role}`, role, await hashSecret('correct horse battery')]);
    const res = await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...W }, body: JSON.stringify({ email, password: 'correct horse battery' }) });
    const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0]!;
    return (method: string, p: string, body?: unknown) => ctx.app.request('/admin/api/intel/register' + p, { method, headers: { 'content-type': 'application/json', cookie, ...W }, body: body === undefined ? undefined : JSON.stringify(body) });
  }

  it('needs a signed-in member of staff with the Hub area', async () => {
    const ctx = await ready();
    for (const [m, p] of [['GET', ''], ['GET', '/runs/1'], ['POST', '/refresh']] as const) {
      expect((await ctx.app.request('/admin/api/intel/register' + p, { method: m, headers: { 'content-type': 'application/json', ...W }, body: m === 'POST' ? '{}' : undefined })).status, `${m} ${p}`).toBe(401);
    }
    expect((await ctx.app.request('/admin/api/intel/register/refresh', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status).not.toBe(201);   // no CSRF header
    const analyst = await staff(ctx, 'analyst');
    expect((await analyst('GET', '')).status).toBe(403);
    expect((await analyst('POST', '/refresh', {})).status).toBe(403);
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM algo_runs`)).rows[0].n).toBe(0);
  });

  it('shows the status and queues a refresh for the worker', async () => {
    const ctx = await ready();
    const editor = await staff(ctx, 'editor');
    const s = await (await editor('GET', '')).json() as any;
    expect(s).toMatchObject({ imported: true, snapshot: { id: '2026-11', kind: 'baseline' }, counts: { systems: 6, withdrawn: 0, countries: 3, official_entries: 4, sources: 3, automatic_sources: 1, automatic_rows: 2, manual_sources: 2, manual_rows: 4 },
      schedule: { enabled: true, day: 1, hour_utc: 0 }, current: null, last_run: null, runs: [] });
    expect(s.sources.map((x: any) => [x.id, x.mode, x.rows, x.status])).toEqual([['eu-jrc-pstw', 'automatic', 2, 'baseline'], ['xx-register', 'manual', 3, 'baseline'], ['us-list', 'manual', 1, 'baseline']]);

    expect((await editor('POST', '/refresh', { sources: ['us-list'] })).status).toBe(400);          // a manual source has no download
    expect((await editor('POST', '/refresh', { anything: 1 })).status).toBe(400);
    const q = await editor('POST', '/refresh', {});
    expect(q.status).toBe(201);
    const run = (await q.json() as any).run;
    expect(run).toMatchObject({ status: 'queued', trigger: 'manual', requested_by: 'The editor', snapshot: null });
    // Nothing ran in the web request.
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM algo_snapshots`)).rows[0].n).toBe(1);
    expect((await editor('POST', '/refresh', {})).status).toBe(200);                                 // already waiting: not queued twice
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM algo_runs`)).rows[0].n).toBe(1);
    expect((await ctx.db.query<any>(`SELECT action, target FROM admin_audit WHERE action LIKE '%Algorithm Register%'`)).rows).toEqual([{ action: 'queued a refresh of the Global Algorithm Register', target: String(run.id) }]);
    expect((await (await editor('GET', '')).json() as any).current).toMatchObject({ id: run.id, status: 'queued' });

    // The worker takes it.
    const adapters = { p: fake('eu-jrc-pstw', () => [strip(row({ source_record_id: 'PSTW-1', public_body: 'Gemeente  UTRECHT', language: 'en', level: 'local', status: 'pilot' })),
      strip(row({ source_record_id: 'PSTW-2', jurisdiction: 'FR', public_body: 'Ville de Paris', name_original: 'Chatbot', language: 'fr', function: 'chatbot_or_virtual_assistant', technology: 'generative_ai' }))]) };
    await registerJob(ctx.db, { adapters, now: () => new Date('2026-11-20T12:00:00Z') });
    const after = await (await editor('GET', '')).json() as any;
    expect(after.current).toBeNull();
    expect(after.snapshot.id).toBe('2026-11-r2');
    expect(after.last_run).toMatchObject({ id: run.id, status: 'completed', snapshot: '2026-11-r2', stats: { changed: 1, new: 0, withdrawn: 0 } });
    expect(after.last_run.sources).toEqual([expect.objectContaining({ source_id: 'eu-jrc-pstw', status: 'ok', rows: 2, changed: 1 })]);
    expect(after.last_run.log.length).toBeGreaterThan(0);
    expect(after.sources.find((x: any) => x.id === 'eu-jrc-pstw')).toMatchObject({ status: 'ok', snapshot: '2026-11-r2' });
    expect((await (await editor('GET', `/runs/${run.id}`)).json() as any).status).toBe('completed');
    expect((await editor('GET', '/runs/999')).status).toBe(404);
    const blank = await setup();
    expect((await (await staff(blank, 'admin'))('POST', '/refresh', {})).status).toBe(409);          // nothing imported yet
  });
});

describe('algorithm register: derived codes and adapter helpers', () => {
  it('ports the keyword rules of the research module', () => {
    expect(derive.policyArea('Controle van bijstandsuitkeringen', ['Sociale zekerheid'])[1]).toMatch(/source_field|rule/);
    expect(derive.policyArea('', null)).toEqual(['not_coded', 'not_coded']);
    expect(derive.functionOf('A chatbot that answers questions from citizens')).toEqual(['chatbot_or_virtual_assistant', 'rule']);
    expect(derive.technology('Uses a large language model to draft letters')).toEqual(['generative_ai', 'rule']);
    expect(derive.technology('Het algoritme is niet zelflerend en werkt met beslisregels')[0]).toBe('rule_based');
    expect(derive.technology(null)).toEqual(['not_stated', 'not_coded']);
    // "llama" is a Spanish verb form; the model family is still recognised.
    expect(derive.technology('El sistema llama al ciudadano; el llamado se registra', 'es')).toEqual(['not_stated', 'not_coded']);
    expect(derive.technology('El sistema usa LLaMA 2 para resumir', 'es')[0]).toBe('generative_ai');
    expect(derive.technology('The assistant is built on llama models', 'en')[0]).toBe('generative_ai');
    expect(derive.automationLevel('The decision is fully automated.')).toEqual(['fully_automated_decision', 'rule']);
    expect(derive.automationLevel('The decision is not fully automated; a caseworker reviews it.')[0]).toBe('human_decides_with_support');
    expect(derive.automationLevel('')).toEqual(['not_stated', 'not_coded']);
    expect(derive.status('In gebruik')).toBe('in_use');
    expect(derive.status('something else')).toBe('not_stated');
    expect(derive.statusFromText('Proyecto en etapa de producción desde 2021')).toBe('in_use');
    expect(derive.developerType('Developed in-house')).toBe('in_house');
    expect(derive.developerType('Acme Ltd', true)).toBe('external');
  });

  it('North America: a fully automated decision is accepted only from an explicit source field', () => {
    const e = codeDerivedNA(newRow(), 'The robot avoids obstacles without human intervention and the process is fully automated.');
    expect([e.automation_level, e.automation_basis]).toEqual(['not_stated', 'not_coded']);
    expect(codeDerivedNA(newRow(), 'x', { srcCategory: 'Law Enforcement', policyMap: { 'law enforcement': 'policing_and_security' } }).policy_area_basis).toBe('source_field');
    expect(codeDerivedNA(newRow(), 'x', { tech: 'computer_vision' })).toMatchObject({ technology: 'computer_vision', technology_basis: 'source_field' });
  });

  it('parses CSV, Python lists, dates, contacts and HTML as the collectors do', () => {
    expect(parseCsv('a,b\r\n"x, ""y""","line\r\nbreak"\r\n,\n')).toEqual([['a', 'b'], ['x, "y"', 'line\nbreak'], ['', '']]);
    expect(parseCsv('a\r\n"line\r\nbreak"\r\n', ',', false)).toEqual([['a'], ['line\r\nbreak']]);
    expect(csvRecords('id,name\n1,One\n2')).toEqual([{ id: '1', name: 'One' }, { id: '2' }]);
    expect(pyList("['a', \"b's\", 'c\\'d']")).toEqual(['a', "b's", "c'd"]);
    expect(pyList('not a list')).toBeNull();
    expect(normDate('3/7/2024')).toBe('2024-03-07');
    expect(normDate('Jan-24')).toBe('2024-01');
    expect(normDate('2023-05-01T00:00:00')).toBe('2023-05-01');
    expect(normDate('sometime in 2022')).toBe('sometime in 2022');
    expect(normDate('n/a')).toBeNull();
    expect(cleanContactNA('Jane Doe, jane.doe@agency.gov; ai@agency.gov; https://agency.gov/ai.')).toBe('ai@agency.gov; https://agency.gov/ai');
    expect(cleanContactEU('Mail j.jansen@gemeente.nl of algoritmes@gemeente.nl')).toBe('Mail [personal e-mail removed] of algoritmes@gemeente.nl');
    expect(stripHtml('<p>Een &amp; twee</p><ul><li>punt&nbsp;1</li></ul><script>x()</script>')).toBe('Een & twee\n- punt 1');
    expect(stripHtml('  ')).toBeNull();
  });

  it('maps the US federal inventory files to rows with the collector\'s record ids', () => {
    const cots = mapCots([{ Agency: 'Department of Examples', 'AI Use Case': ' Meeting transcription ', 'Agency Use (Y/N)?': 'Y', 'Name of Commercial Product or Service Used': 'Product X', 'Estimated # of Licenses/Users': '120' },
      { Agency: 'Department of Examples', 'AI Use Case': 'Code generation', 'Agency Use (Y/N)?': 'N', 'Name of Commercial Product or Service Used': '', 'Estimated # of Licenses/Users': '' }], '2026-12-01T00:00:00Z');
    expect(cots).toHaveLength(1);
    expect(cots[0]).toMatchObject({ source_id: 'us-federal-ai-inventory-2025-cots', name_original: 'Meeting transcription', status: 'in_use', developer: 'Product X', developer_type: 'external', public_body_type: 'ministry_or_department' });
    expect(cots[0]!.source_record_id).toMatch(/^Department of Examples\|h[0-9a-f]{12}$/);
    const rec = { agency: 'DOE', agency_name: 'Department of Examples', agency_bureau: 'Office of Tests', id: 'DOE-1', use_case_name: 'Benefit triage', problem_solved: 'Sorts claims.', benefits: '', system_outputs: 'A ranking.', data_description: '',
      development_stage: 'Deployed', topic_area: 'Benefits Processing', classification: 'Classical ML', contracting_usage: 'In-house Development', vendor_name: '', hi_assessment_completed: 'No', pia_url: '', has_pii: 'Yes',
      is_high_impact: 'High-impact', operational_date: '1/15/2024', contact_email: 'jane.doe@doe.gov, ai@doe.gov', hi_public_consultation: "['Public comment', 'User testing']", is_withheld: 'No' };
    const ind = mapIndividual([rec, { ...rec }, { ...rec, use_case_name: 'Second use of the id' }], '2026-12-01T00:00:00Z');
    expect(ind.droppedExact).toBe(1);
    expect(ind.rows.map((r) => r.source_record_id)).toEqual(['DOE:DOE-1', expect.stringMatching(/^DOE:DOE-1#h[0-9a-f]{12}$/)]);
    expect(ind.rows[0]).toMatchObject({ public_body: 'Department of Examples — Office of Tests', status: 'in_use', start_date: '2024-01-15', developer: 'in-house', developer_type: 'in_house', impact_assessment: 'no', personal_data: 'yes',
      policy_area: 'social_benefits', policy_area_basis: 'source_field', technology: 'machine_learning', technology_basis: 'source_field', contact_original: 'ai@doe.gov', src_risk_label: 'High-impact' });
    expect(ind.rows[0]!.source_updated).toBeUndefined();                           // not in the file: the register's value is kept
    expect(ind.rows[0]!.impact_assessment_detail).toContain('Consultation / feedback from end users and the public: Public comment; User testing');
    expect(Object.keys(ADAPTERS).length).toBeGreaterThanOrEqual(6);
  });
});

describe('algorithm register: administration of entries (hide, notes, sources, run changes)', () => {
  async function staffOf(ctx: Awaited<ReturnType<typeof setup>>, role: string, base = '/admin/api/intel/register') {
    const email = `${role}@y.org`;
    await ctx.db.query(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,$3,$4,false) ON CONFLICT DO NOTHING`, [email, `The ${role}`, role, await hashSecret('correct horse battery')]);
    const res = await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...W }, body: JSON.stringify({ email, password: 'correct horse battery' }) });
    const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0]!;
    return (method: string, p: string, body?: unknown) => ctx.app.request(base + p, { method, headers: { 'content-type': 'application/json', cookie, ...W }, body: body === undefined ? undefined : JSON.stringify(body) });
  }

  it('a hidden entry leaves every public endpoint and export, survives a refresh, and comes back when unhidden', async () => {
    const ctx = await ready();
    const editor = await staffOf(ctx, 'editor');
    for (const [m, p] of [['GET', '/systems'], ['GET', `/systems/${ID.r1}`], ['POST', `/systems/${ID.r1}/hide`], ['POST', `/systems/${ID.r1}/unhide`], ['PUT', `/systems/${ID.r1}/note`], ['PUT', '/sources/xx-register'], ['GET', '/runs/1/changes']] as const)
      expect((await ctx.app.request('/admin/api/intel/register' + p, { method: m, headers: { 'content-type': 'application/json', ...W }, body: m === 'GET' ? undefined : '{}' })).status, `${m} ${p}`).toBe(401);
    const before = (await ctx.get('/dashboard')).body.totals.systems;
    expect((await ctx.get(`/systems/${ID.p1}`)).body.possible_duplicates.map((d: any) => d.id)).toContain(ID.r1);
    await ctx.call('GET', '/v1/algorithms/dataset');                                        // the stored Excel file exists before the entry is hidden
    expect((await editor('POST', `/systems/${ID.r1}/hide`, {})).status).toBe(400);          // a reason is required
    expect((await editor('POST', `/systems/${ID.r1}/hide`, { reason: 'Complaint by the public body; checking the entry.' })).status).toBe(200);
    expect((await editor('POST', `/systems/${ID.r1}/hide`, { reason: 'Again, the same entry.' })).status).toBe(409);

    const gone = async () => {
      expect((await ctx.get(`/systems/${ID.r1}`)).status).toBe(404);
      expect((await ctx.get('/dashboard')).body.totals.systems).toBe(before - 1);
      for (const q of ['', '?withdrawn=include', '?withdrawn=only', '?q=Parkeercontrole', `?q=${ID.r1}`, '?source=xx-register&pageSize=100'])
        expect((await ctx.get(`/systems${q}`)).body.items.map((i: any) => i.id), q).not.toContain(ID.r1);
      expect((await ctx.get(`/systems/${ID.p1}`)).body.possible_duplicates.map((d: any) => d.id)).not.toContain(ID.r1);
      expect((await ctx.get('/sources/xx-register')).body.entries).toBe(2);
      expect((await ctx.get('/countries/NL')).body.totals.systems).toBe((await ctx.get('/systems?country=NL')).body.total);
      expect(JSON.stringify((await ctx.get('/changes')).body)).not.toContain(ID.r1);
      expect(await (await ctx.call('GET', '/v1/algorithms/export.csv')).text()).not.toContain(ID.r1);
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(await (await ctx.call('GET', '/v1/algorithms/dataset')).arrayBuffer());
      let cells = '';
      wb.eachSheet((ws) => ws.eachRow((row) => { cells += ' ' + (row.values as unknown[]).join(' '); }));
      expect(cells).not.toContain(ID.r1);
    };
    await gone();
    // a monthly refresh that changes the hidden entry does not bring it back, and its change is not listed publicly
    const all = (await ctx.db.query<any>(`SELECT * FROM algo_systems WHERE source_id = 'xx-register'`)).rows;
    const rows = all.map(({ id: _i, source_id: _s, ...r }) => ({ ...r, status: r.id === ID.r1 ? r.status : r.status, description_original: `${r.description_original ?? ''} (updated)` }));
    const r = await runRefresh(ctx.db, { adapters: { x: fake('xx-register', () => rows as any) }, now: () => new Date('2026-12-01T00:05:00Z') }, { by: 'test' });
    expect(r.totals.changed).toBe(3);
    expect((await ctx.db.query<any>(`SELECT hidden_by, hidden_reason FROM algo_systems WHERE id = $1`, [ID.r1])).rows[0]).toEqual({ hidden_by: 'The editor', hidden_reason: 'Complaint by the public body; checking the entry.' });
    await gone();
    expect((await ctx.get('/changes')).body.total).toBe(2);
    // the admin sees it, with its trail; the run's changes include it, marked
    const list = await (await editor('GET', '/systems?hidden=1')).json() as any;
    expect(list).toMatchObject({ total: 1, hidden: 1, items: [{ id: ID.r1, hidden: true, hidden_by: 'The editor' }] });
    expect((await (await editor('GET', '/systems?q=parkeer')).json() as any).total).toBeGreaterThanOrEqual(2);
    expect((await editor('PUT', `/systems/${ID.r1}/note`, { note: 'Body wrote on 17 November; waiting for their documents.' })).status).toBe(200);
    const one = await (await editor('GET', `/systems/${ID.r1}`)).json() as any;
    expect(one).toMatchObject({ hidden: true, internal_note: 'Body wrote on 17 November; waiting for their documents.' });
    expect(one.log.map((l: any) => l.action)).toEqual(['note', 'hidden']);
    const runId = (await ctx.db.query<any>(`INSERT INTO algo_runs (period, trigger, status, snapshot, requested_by) VALUES ('2026-12', 'manual', 'completed', $1, 'test') RETURNING id::int AS id`, [r.snapshot])).rows[0].id;
    const ch = await (await editor('GET', `/runs/${runId}/changes`)).json() as any;
    expect(ch).toMatchObject({ total: 3, counts: { changed: 3 } });
    expect(ch.items.find((i: any) => i.id === ID.r1)).toMatchObject({ hidden: true, change: 'changed' });
    expect((await ctx.get(`/systems/${ID.r2}`)).body.internal_note).toBeUndefined();        // internal notes never leave
    expect(JSON.stringify((await ctx.get(`/systems/${ID.r2}`)).body)).not.toMatch(/hidden_reason|internal_note/);
    // unhide: public again, logged
    expect((await editor('POST', `/systems/${ID.r1}/unhide`, { reason: 'Checked: the entry is correct.' })).status).toBe(200);
    expect((await ctx.get(`/systems/${ID.r1}`)).status).toBe(200);
    expect((await ctx.get('/dashboard')).body.totals.systems).toBe(before);
    expect((await ctx.db.query<any>(`SELECT action FROM admin_audit WHERE target = $1 ORDER BY id`, [ID.r1])).rows.map((x) => x.action)).toEqual([
      'hid an entry of the Global Algorithm Register from the public site', 'changed the internal note of an entry of the Global Algorithm Register', 'made a hidden entry of the Global Algorithm Register public again']);
  });

  it('a source whose automatic refresh is switched off is carried forward', async () => {
    const ctx = await ready();
    const editor = await staffOf(ctx, 'editor');
    await ctx.db.query(`UPDATE algo_sources SET refresh_mode = 'automatic' WHERE id = 'xx-register'`);
    expect((await editor('PUT', '/sources/xx-register', { refresh_enabled: false })).status).toBe(200);
    expect((await editor('PUT', '/sources/us-list', { refresh_enabled: false })).status).toBe(404);   // no automatic download to switch
    expect((await (await editor('GET', '')).json() as any).sources.find((s: any) => s.id === 'xx-register').refresh_enabled).toBe(false);
    let called = 0;
    const r = await runRefresh(ctx.db, { adapters: { x: fake('xx-register', () => { called++; return []; }) }, now: () => new Date('2026-12-01T00:05:00Z') }, { by: 'test' });
    expect(called).toBe(0);
    expect(r.totals.sources).toBe(0);
    expect(r.log.map((l) => l.message).join(' ')).toMatch(/switched off in the admin panel.*xx-register/);
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM algo_systems WHERE source_id = 'xx-register' AND withdrawn_at IS NULL`)).rows[0].n).toBe(3);
    // Nothing was refreshed, so the run records no snapshot; the source simply stays as it was.
    expect(r.snapshot).toBeNull();
    expect((await ctx.db.query<any>(`SELECT last_refresh_status FROM algo_sources WHERE id = 'xx-register'`)).rows[0].last_refresh_status).toBe('baseline');
  });

  it('Databases — updates: the three databases side by side, one schedule, run now is queued', async () => {
    const ctx = await ready();
    const boss = await staffOf(ctx, 'admin', '/admin/api/automation');
    const editor = await staffOf(ctx, 'editor', '/admin/api/automation');
    expect((await editor('GET', '/databases')).status).toBe(403);                           // Settings are for admins
    const d = await (await boss('GET', '/databases')).json() as any;
    expect(d.databases.map((x: any) => [x.key, x.mode, x.arm])).toEqual([['hub', 'candidates', 'Intelligence Hub'], ['register', 'automatic', 'Intelligence Hub'], ['incidents', 'candidates', 'Bias Registry']]);
    expect(d.schedule).toMatchObject({ enabled: true, day: 1, hour_utc: 0 });
    expect(d.databases[1]).toMatchObject({ data_as_of: expect.stringMatching(/^20/), last_run: null, next_scheduled: d.schedule.next_scheduled, figures: [{ label: 'systems', n: 6 }, { label: 'hidden by an admin', n: 0 }] });
    const put = await (await boss('PUT', '/databases/schedule', { day: 5, hour: 3 })).json() as any;
    expect(put.schedule).toMatchObject({ day: 5, hour_utc: 3 });
    expect(put.databases.every((x: any) => /-05T03:00:00/.test(x.next_scheduled))).toBe(true);
    expect((await ctx.call('GET', '/v1/incidents/meta').then((r) => r.json()) as any).schedule).toMatchObject({ day: 5, hour_utc: 3 });
    for (const key of ['incidents', 'register', 'hub']) {
      const r = await boss('POST', `/databases/${key}/run`, {});
      expect(r.status, key).toBe(201);
      expect((await r.json() as any).databases.find((x: any) => x.key === key).running, key).toBe(true);
    }
    expect((await boss('POST', '/databases/incidents/run', {})).status).toBe(200);          // already waiting
    expect((await boss('POST', '/databases/nothing/run', {})).status).toBe(404);
    expect((await ctx.db.query<any>(`SELECT status, trigger FROM im_runs`)).rows).toEqual([{ status: 'queued', trigger: 'manual' }]);   // queued, not run in the request
    expect((await ctx.db.query<any>(`SELECT status FROM algo_runs`)).rows).toEqual([{ status: 'queued' }]);
  });
});

// Owner, 24 Nov 2026: "Hide until a person checks" (migration 205, src/algorithms/public-coding.ts).
describe('algorithm register: keyword-rule codes are public only once a person checks them', () => {
  async function staffOf(ctx: Awaited<ReturnType<typeof setup>>, role: string, base = '/admin/api/intel/register-coding') {
    const email = `${role}@z.org`;
    await ctx.db.query(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,$3,$4,false) ON CONFLICT DO NOTHING`, [email, `The ${role}`, role, await hashSecret('correct horse battery')]);
    const res = await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...W }, body: JSON.stringify({ email, password: 'correct horse battery' }) });
    const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0]!;
    return (method: string, p: string, body?: unknown) => ctx.app.request(base + p, { method, headers: { 'content-type': 'application/json', cookie, ...W }, body: body === undefined ? undefined : JSON.stringify(body) });
  }
  const NOT_SHOWN = 'Keyword rule, not yet checked by a person: not shown';

  it('withheld everywhere public; the admin keeps the stored code and lists it for review; a confirmation makes it public', async () => {
    const ctx = await ready();
    const editor = await staffOf(ctx, 'editor');
    // public: null with basis not_checked, in the list, the system, the CSV and the workbook; the admin sees the stored code
    // No published entry has a public function yet: the completeness rule leaves the field out until one has.
    expect((await ctx.get(`/systems/${ID.r3}`)).body).toMatchObject({ policy_area: 'social_benefits', policy_area_basis: 'source_field' });
    expect('function' in (await ctx.get(`/systems/${ID.r3}`)).body).toBe(false);
    const csvOf = async () => parseCsv((await (await ctx.call('GET', '/v1/algorithms/export.csv?country=NL')).text()).replace(/^﻿/, ''));
    const head = (await csvOf())[0]!;
    const col = (f: string, rows: string[][]) => rows.find((l) => l[0] === ID.r3)![rows[0]!.indexOf(f)];   // the header of that CSV (its columns follow the completeness rule)
    // Hidden by the completeness rule while no published entry has a public function: not a column of the CSV.
    expect(head).not.toContain('What it does (derived)');
    expect(head).not.toContain('Function: basis');

    expect((await ctx.db.query<any>(`SELECT function, function_basis FROM algo_systems WHERE id = $1`, [ID.r3])).rows[0]).toEqual({ function: 'risk_scoring_or_fraud_detection', function_basis: 'rule' });
    await ctx.call('GET', '/v1/algorithms/dataset');                     // the stored workbook, before the confirmation

    const review = await (await editor('GET', '/review?field=function')).json() as any;
    expect(review).toMatchObject({ field: 'function', total: 6, to_check: { policy_area: 0, function: 6, automation_level: 6 } });
    expect(review.items.find((i: any) => i.id === ID.r3)).toMatchObject({ code: 'risk_scoring_or_fraud_detection', basis: 'rule', public: true, stale_confirmation: null });
    expect(review.codes.function.map((c: any) => c.code).at(-1)).toBe('not_coded');   // "the register states none" is offered last
    expect((await (await editor('GET', '/review?field=function&q=uitkering')).json() as any).total).toBe(1);

    // a person confirms (or corrects) the code: it is public, counted and filterable; it leaves the review list
    expect((await editor('POST', `/${ID.r3}/confirm`, { field: 'function', code: 'eligibility_or_entitlement_decision', note: 'The source describes a check of benefit entitlement.' })).status).toBe(200);
    expect((await ctx.get(`/systems/${ID.r3}`)).body).toMatchObject({ function: 'eligibility_or_entitlement_decision', function_basis: 'human_confirmed', labels: { function_basis: 'Confirmed by a person' } });
    expect((await ctx.get('/systems?function=eligibility_or_entitlement_decision')).body.items.map((i: any) => i.id)).toEqual([ID.r3]);
    expect((await ctx.get('/dashboard')).body.by_function).toEqual(expect.arrayContaining([
      { code: 'eligibility_or_entitlement_decision', label: 'Eligibility or entitlement decision', n: 1, from_source: 0, by_rule: 0, by_person: 1 }, expect.objectContaining({ code: null, n: 5, withheld: true })]));
    expect(col('What it does (derived)', await csvOf())).toBe('eligibility_or_entitlement_decision');
    expect((await (await editor('GET', '/review?field=function')).json() as any).total).toBe(5);
    // the stored workbook is written again after a confirmation
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await (await ctx.call('GET', '/v1/algorithms/dataset')).arrayBuffer());
    const reg = wb.getWorksheet('Register')!;
    const hdr = reg.getRow(1).values as string[];
    let fn: unknown = null;
    reg.eachRow((r, i) => { if (i > 1 && r.getCell(hdr.indexOf('Register ID')).value === ID.r3) fn = r.getCell(hdr.indexOf('What it does (derived)')).value; });
    expect(fn).toBe('eligibility_or_entitlement_decision');
    let cells = '';
    reg.eachRow((row) => { cells += ' ' + (row.values as unknown[]).join(' '); });
    expect(cells).not.toContain('image_or_video_analysis');           // a withheld keyword-rule code is not in the download
    // the provenance on the system page reads the public value
    expect((await ctx.get(`/systems/${ID.r1}`)).body.coding_provenance).toEqual(expect.arrayContaining([{ field: 'function', code: null, basis: 'not_checked' }, { field: 'technology', code: 'computer_vision', basis: 'rule' }]));

    // re-deriving the codes (content_hash changes, the source text does not) keeps the confirmation; a changed source text makes it stale
    await ctx.db.query(`UPDATE algo_systems SET content_hash = 'rederived', function = 'other' WHERE id = $1`, [ID.r3]);
    expect((await ctx.get(`/systems/${ID.r3}`)).body.function_basis).toBe('human_confirmed');
    await ctx.db.query(`UPDATE algo_systems SET description_original = 'Nieuwe omschrijving' WHERE id = $1`, [ID.r3]);
    // withheld again: no published entry has a public function, so the completeness rule leaves the field out
    expect('function' in (await ctx.get(`/systems/${ID.r3}`)).body).toBe(false);
    expect((await (await editor('GET', '/review?field=function')).json() as any).items.find((i: any) => i.id === ID.r3).stale_confirmation).toMatchObject({ code: 'eligibility_or_entitlement_decision', by: 'The editor' });
  });

  it('the public coding view (migration 309) gives exactly the values of its migration-205 definition', async () => {
    const ctx = await ready();
    // The definition of migration 205, verbatim: the reference the narrower view of migration 309 must equal.
    const V205 = `SELECT s.id AS system_id,
      CASE WHEN cp.id IS NOT NULL THEN cp.code WHEN s.policy_area_basis IN ('source_field','extracted','not_coded') THEN s.policy_area END AS policy_area,
      CASE WHEN cp.id IS NOT NULL THEN 'human_confirmed' WHEN s.policy_area_basis IN ('source_field','extracted','not_coded') THEN s.policy_area_basis ELSE 'not_checked' END AS policy_area_basis,
      CASE WHEN cf.id IS NOT NULL THEN cf.code WHEN s.function_basis IN ('source_field','extracted','not_coded') THEN s.function END AS function,
      CASE WHEN cf.id IS NOT NULL THEN 'human_confirmed' WHEN s.function_basis IN ('source_field','extracted','not_coded') THEN s.function_basis ELSE 'not_checked' END AS function_basis,
      CASE WHEN ca.id IS NOT NULL THEN ca.code WHEN s.automation_basis IN ('source_field','extracted','not_coded') THEN s.automation_level END AS automation_level,
      CASE WHEN ca.id IS NOT NULL THEN 'human_confirmed' WHEN s.automation_basis IN ('source_field','extracted','not_coded') THEN s.automation_basis ELSE 'not_checked' END AS automation_basis
    FROM algo_systems s
    LEFT JOIN algo_coding_confirmations cp ON cp.system_id = s.id AND cp.field = 'policy_area' AND cp.superseded_at IS NULL AND (cp.content_hash = s.content_hash OR cp.source_hash = algo_source_hash(s))
    LEFT JOIN algo_coding_confirmations cf ON cf.system_id = s.id AND cf.field = 'function' AND cf.superseded_at IS NULL AND (cf.content_hash = s.content_hash OR cf.source_hash = algo_source_hash(s))
    LEFT JOIN algo_coding_confirmations ca ON ca.system_id = s.id AND ca.field = 'automation_level' AND ca.superseded_at IS NULL AND (ca.content_hash = s.content_hash OR ca.source_hash = algo_source_hash(s))`;
    const add = (id: string, field: string, code: string, content: string, source: string | null, superseded = false) => ctx.db.query(`INSERT INTO algo_coding_confirmations (system_id, field, code, note, content_hash, source_hash, confirmed_by, superseded_at)
      SELECT s.id, $2, $3, 'checked by a person', CASE $4 WHEN 'same' THEN s.content_hash ELSE $4 END, CASE $5 WHEN 'same' THEN algo_source_hash(s) ELSE $5 END, 'Test', CASE WHEN $6 THEN now() END FROM algo_systems s WHERE s.id = $1`,
      [id, field, code, content, source, superseded]);
    await add(ID.r1, 'policy_area', 'health', 'same', null);                                 // applies: same content
    await add(ID.r1, 'function', 'chatbot_or_virtual_assistant', 'old', 'old');              // stale: neither hash matches
    await add(ID.r3, 'automation_level', 'not_stated', 'old', 'same');                        // applies: same source text
    await add(ID.r3, 'function', 'eligibility_or_entitlement_decision', 'same', null, true);  // superseded: ignored
    await add(ID.p1, 'policy_area', 'education', 'old', null);                               // stale, no source hash
    await add(ID.p2, 'function', 'chatbot_or_virtual_assistant', 'same', 'old');             // applies: same content
    const diff = (await ctx.db.query(`(SELECT * FROM algo_public_coding EXCEPT ALL (${V205})) UNION ALL ((${V205}) EXCEPT ALL SELECT * FROM algo_public_coding)`)).rows;
    expect(diff).toEqual([]);
    const n = async (sql: string) => (await ctx.db.query<{ n: number }>(sql)).rows[0]!.n;
    expect(await n(`SELECT count(*)::int AS n FROM algo_public_coding`)).toBe(await n(`SELECT count(*)::int AS n FROM algo_systems`));   // one row per entry
    const confirmed = (await ctx.db.query<{ system_id: string }>(`SELECT system_id FROM algo_public_coding WHERE 'human_confirmed' IN (policy_area_basis, function_basis, automation_basis) ORDER BY 1`)).rows.map((r) => r.system_id);
    expect(confirmed).toEqual([ID.r1, ID.r3, ID.p2].sort());
  });

  it('a recorded change of a withheld field is not public; the audit corrections are proposals: never public, never a confirmation by a person, until staff confirm them', async () => {
    const ctx = await ready();
    const all = (await ctx.db.query<any>(`SELECT * FROM algo_systems WHERE source_id = 'xx-register'`)).rows;
    const rows = all.map(({ id, source_id: _s, ...r }) => ({ ...r, function: id === ID.r1 ? 'other' : r.function, status: id === ID.r3 ? 'in_use' : r.status }));
    const r = await runRefresh(ctx.db, { adapters: { x: fake('xx-register', () => rows as any) }, now: () => new Date('2026-12-01T00:05:00Z') }, { by: 'test' });
    expect(r.totals.changed).toBe(2);
    const changes = (await ctx.get('/changes')).body;
    expect(changes.items.map((i: any) => i.id)).toEqual([ID.r3]);         // r1 changed only in a keyword-rule code
    expect(changes.snapshots[0]).toMatchObject({ changed: 1 });
    expect((await ctx.get(`/systems/${ID.r1}`)).body.history).toEqual([]);
    expect(JSON.stringify(changes)).not.toMatch(/"field":"function"/);

    const NOTE = 'Proposed by the 24 Nov 2026 source audit — confirm or correct';
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'algo-prop-')), 'c.json');
    fs.writeFileSync(file, JSON.stringify({ proposed_by: 'source audit (test, automated)', note: NOTE, items: [
      { id: ID.r1, field: 'automation_level', code: 'fully_automated_decision', evidence: 'Register: "the source says so"' },
      { id: ID.r3, field: 'function', code: 'other', evidence: 'the source says so' },
      { id: 'AR-FFFFFFFFFF', field: 'function', code: 'other', evidence: 'no such entry' }] }));
    const editor = await staffOf(ctx, 'editor');
    expect((await editor('POST', `/${ID.r3}/confirm`, { field: 'function', code: 'eligibility_or_entitlement_decision', note: 'A person decided first.' })).status).toBe(200);
    const before = (await ctx.get(`/systems/${ID.r1}`)).body;
    expect(await applyCodingProposals(ctx.db, file)).toEqual({ proposed: 1, already: 0, kept_person: 1, missing: ['AR-FFFFFFFFFF'] });
    expect(await applyCodingProposals(ctx.db, file)).toEqual({ proposed: 0, already: 1, kept_person: 1, missing: ['AR-FFFFFFFFFF'] });
    // nothing is confirmed and nothing public changes: no row in a person's confirmations, no "Confirmed by a person"
    expect((await ctx.db.query(`SELECT 1 FROM algo_coding_confirmations WHERE system_id = $1`, [ID.r1])).rows).toEqual([]);
    const after = (await ctx.get(`/systems/${ID.r1}`)).body;
    expect([after.role, after.automation_basis]).toEqual([before.role, before.automation_basis]);
    expect(after.automation_basis).not.toBe('human_confirmed');
    expect((await ctx.get(`/systems/${ID.r3}`)).body.function).toBe('eligibility_or_entitlement_decision');   // the person's decision stands
    // the admin's list: the proposal first, with its value, the register's quotation and the note
    const list = await (await editor('GET', '/review?field=automation_level')).json() as any;
    expect(list.proposed).toMatchObject({ automation_level: 1, function: 0 });
    expect(list.items[0]).toMatchObject({ id: ID.r1, proposal: { code: 'fully_automated_decision', quotation: 'Register: "the source says so"', note: NOTE, proposed_by: 'source audit (test, automated)', source_text_changed: false } });
    expect(list.items.slice(1).every((i: any) => i.proposal === null)).toBe(true);
    // a revised file replaces the open proposal (never a person's decision)
    fs.writeFileSync(file, JSON.stringify({ proposed_by: 'source audit (test, automated)', note: NOTE, items: [
      { id: ID.r1, field: 'automation_level', code: 'not_stated', evidence: 'the register calls it not applicable' },
      { id: ID.r3, field: 'function', code: 'other', evidence: 'x' }] }));
    expect(await applyCodingProposals(ctx.db, file)).toEqual({ proposed: 1, already: 0, kept_person: 1, missing: [] });
    expect((await ctx.db.query<any>(`SELECT code, closed_reason FROM algo_coding_proposals WHERE system_id = $1 ORDER BY id`, [ID.r1])).rows).toEqual([
      { code: 'fully_automated_decision', closed_reason: 'replaced' }, { code: 'not_stated', closed_reason: null }]);
    // a staff member confirms it: the normal confirmation, in their name, closes the proposal
    const c = await (await editor('POST', `/${ID.r1}/confirm`, { field: 'automation_level', code: 'not_stated', note: 'Checked the register: not applicable.' })).json() as any;
    expect(c.proposal).toEqual({ code: 'not_stated', outcome: 'confirmed' });
    expect((await ctx.get(`/systems/${ID.r1}`)).body).toMatchObject({ role: 'not_stated', automation_basis: 'human_confirmed' });
    expect((await ctx.db.query<any>(`SELECT confirmed_by FROM algo_coding_confirmations WHERE system_id = $1`, [ID.r1])).rows).toEqual([{ confirmed_by: 'The editor' }]);
    expect((await ctx.db.query<any>(`SELECT closed_reason, confirmation_id IS NOT NULL AS linked FROM algo_coding_proposals WHERE system_id = $1 AND closed_reason <> 'replaced'`, [ID.r1])).rows).toEqual([{ closed_reason: 'confirmed', linked: true }]);
    expect(await applyCodingProposals(ctx.db, file)).toEqual({ proposed: 0, already: 0, kept_person: 2, missing: [] });
    expect(((await (await editor('GET', '/review?field=automation_level')).json()) as any).items.some((i: any) => i.proposal)).toBe(false);
    // migration 208: a confirmation written earlier by the audit becomes an open proposal and leaves the confirmations
    const old = 'source audit and independent re-check 2026-11-24 (research-integrity engineers)';
    const h = (await ctx.db.query<any>(`SELECT content_hash, algo_source_hash(algo_systems) AS sh FROM algo_systems WHERE id = $1`, [ID.r2])).rows[0];
    await ctx.db.query(`INSERT INTO algo_coding_confirmations (system_id, field, code, note, content_hash, source_hash, confirmed_by) VALUES ($1, 'policy_area', 'defence', 'Source audit 2026-11-24, re-checked: Register: "quoted"', $2, $3, $4)`, [ID.r2, h.content_hash, h.sh, old]);
    expect((await ctx.get(`/systems/${ID.r2}`)).body.policy_area_basis).toBe('human_confirmed');
    await ctx.db.exec(fs.readFileSync(new URL('../migrations/208_register_coding_proposals.sql', import.meta.url), 'utf8'));
    expect((await ctx.db.query(`SELECT 1 FROM algo_coding_confirmations WHERE confirmed_by = $1`, [old])).rows).toEqual([]);
    expect((await ctx.db.query<any>(`SELECT code, evidence, note, closed_at FROM algo_coding_proposals WHERE system_id = $1`, [ID.r2])).rows).toEqual([{ code: 'defence', evidence: 'Register: "quoted"', note: NOTE, closed_at: null }]);
    expect((await ctx.get(`/systems/${ID.r2}`)).body.policy_area_basis).not.toBe('human_confirmed');
    // the repository's file holds the 21 corrections of the source audit of 24 Nov 2026
    const repo = JSON.parse(fs.readFileSync(CODING_PROPOSALS_FILE, 'utf8'));
    expect(repo.items).toHaveLength(21);
    expect(repo).not.toHaveProperty('confirmed_by');                     // automated reviews: proposals, never a person's confirmation
    expect(repo.note).toBe(NOTE);
    expect(repo.proposed_by).toMatch(/automated/);
    expect(repo.items.filter((i: any) => i.field === 'automation_level')).toHaveLength(15);
    // independent re-check of 24 Nov 2026: only what the register states; "not applicable" is not_stated, never "fully automated"
    const code = (id: string) => repo.items.find((i: any) => i.id === id).code;
    for (const id of ['AR-6D553B854A', 'AR-7510A935B6', 'AR-2C9E6BB246', 'AR-1467C11644', 'AR-569F3124E9']) expect(code(id), id).toBe('not_stated');
    expect([code('AR-D1FBB08C5D'), code('AR-0FA3A7C5D3')]).toEqual(['human_decides_with_support', 'defence']);
    expect(NOT_SHOWN).toBe((await ctx.get('/meta')).body.enums.basis.find((b: any) => b.code === 'not_checked').label);
  });

  it('role in decisions: negations are read within the clause (source audit of 24 Nov 2026)', () => {
    const lvl = (t: string) => derive.automationLevel(t)[0];
    expect(lvl('De chatbot en onderliggend taalmodel nemen geen zelfstandige besluiten en zijn ook geen onderdeel van een automatisch besluitvormingsproces zonder tussenkomst van een mens.')).toBe('human_decides_with_support');
    expect(lvl('The assistant makes no independent decisions.')).toBe('human_decides_with_support');
    expect(lvl('No procede. El sistema no necesita supervisión. Tiene plena autonomía.')).toBe('fully_automated_decision');
    expect(lvl('The system operates with full autonomy.')).toBe('fully_automated_decision');
    expect(lvl('The system does not have full autonomy; staff review every case.')).toBe('human_decides_with_support');
    expect(lvl('Er is geen sprake van menselijke tussenkomst.')).toBe('fully_automated_decision');
    expect(lvl('Automated translation engine with no manual review unless human correction is added on the site.')).toBe('fully_automated_decision');
    expect(lvl('Er worden geen selectie beslissingen gemaakt zonder tussenkomst van een medewerker van het Rijk. Er is dus zeker sprake van human in the loop')).toBe('human_decides_with_support');
    expect(lvl('De berekeningen worden zonder menselijke tussenkomst gemaakt. De resultaten geven richting, maar zijn niet besluitvormend.')).toBe('no_decision_about_individuals');
    expect(lvl('No personal data is used. The process is fully automated.')).toBe('fully_automated_decision');   // a negation in another sentence does not count
    expect(lvl('It is not a chatbot, but it is fully automated.')).toBe('fully_automated_decision');
    expect(lvl('The decision is not fully automated; a caseworker reviews it.')).toBe('human_decides_with_support');
    expect(derive.status('En desuso')).toBe('decommissioned');
    expect(derive.status('En validación')).toBe('pilot');
  });
});

describe('algorithm register: no e-mail address in the Excel and R downloads (binary files skip the /v1 text scrub)', () => {
  it('a source licence that quotes an address is scrubbed in the workbook and the R package; web addresses stay whole', async () => {
    const ctx = await ready();
    // as the Estonian register's footer does ("© 2024 Kratid | andmed@justdigi.ee")
    await ctx.db.query(`UPDATE algo_sources SET licence = 'No licence stated (footer "© 2024 X | data.office@register.example")' WHERE id IN ('xx-register', 'eu-jrc-pstw')`);
    const zip = unzipStore(new Uint8Array(await (await ctx.callAnon('GET', '/v1/algorithms/export.r.zip')).arrayBuffer()));
    const rtext = [...zip.values()].map((v) => new TextDecoder().decode(v)).join('\n');
    expect(rtext).toContain('No licence stated');
    expect(hasEmail(rtext)).toEqual([]);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(await (await ctx.callAnon('GET', '/v1/algorithms/dataset')).arrayBuffer()) as any);
    const all: string[] = [];
    for (const ws of wb.worksheets) ws.eachRow((r) => r.eachCell((c) => { all.push(String(c.value ?? '')); }));
    const text = all.join('\n');
    expect(text).toContain('No licence stated');
    expect(hasEmail(text)).toEqual([]);
    expect(all.some((v) => /^https?:\/\/\S+$/.test(v))).toBe(true);   // URL cells are not rewritten
  });
});
