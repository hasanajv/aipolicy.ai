// Research-data tooling (docs/DATA-SCIENCE-REVIEW.md): missing-value codes, jurisdiction crosswalk and resolver,
// research-file lint, release package. Pure functions: no database.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  buildRelease, crosswalkRows, csvCell, iso3Of, lintBatch, lintLine, missingCodeOf, MISSING_CODES, readMissing,
  resolveJurisdiction, toCsv,
} from '../src/modules/research-data/index.js';
import { COUNTRIES } from '../src/countries.js';

const API = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('missing-value codes', () => {
  it('reads the spellings of the research files into codes and never reads a stated "none" as missing', () => {
    expect(missingCodeOf('not stated')).toBe('not_stated');
    expect(missingCodeOf('None stated')).toBe('not_stated');
    expect(missingCodeOf('not stated on this page')).toBe('not_stated');
    expect(missingCodeOf('No public statement found in the sources consulted.')).toBe('not_found');
    expect(missingCodeOf('not checked in this batch (a name match …)')).toBe('not_checked');
    expect(missingCodeOf('not applicable')).toBe('not_applicable');
    expect(missingCodeOf(null)).toBe('not_recorded');
    expect(missingCodeOf('none')).toBeNull();
    expect(missingCodeOf('0')).toBeNull();
    expect(missingCodeOf('USD 650 million')).toBeNull();
  });
  it('flags spellings the importer does not empty', () => {
    expect(readMissing('not stated')).toEqual({ code: 'not_stated', clearedByImporter: true, nonStandard: false });
    expect(readMissing('none stated')).toMatchObject({ clearedByImporter: false, nonStandard: true });
  });
  it('codes are unique and the published JSON copy matches the module', () => {
    expect(new Set(MISSING_CODES.map((c) => c.code)).size).toBe(MISSING_CODES.length);
    const doc = JSON.parse(fs.readFileSync(path.join(API, '../docs/research-data/missing-codes.json'), 'utf8'));
    expect(doc.codes).toEqual(MISSING_CODES);
  });
});

describe('jurisdiction crosswalk', () => {
  const rows = crosswalkRows();
  it('covers every jurisdiction in scope with an ISO alpha-3 and numeric code (EU and INT have none)', () => {
    expect(rows.map((r) => r.code)).toEqual(COUNTRIES.map((c) => c.code));
    for (const r of rows.filter((x) => x.kind === 'country')) { expect(r.iso3, r.code).toMatch(/^[A-Z]{3}$/); expect(r.iso_numeric, r.code).toMatch(/^\d{3}$/); }
    expect(new Set(rows.map((r) => r.iso3).filter(Boolean)).size).toBe(rows.filter((r) => r.iso3).length);
    expect(rows.filter((r) => r.eu_member)).toHaveLength(27);
    expect(iso3Of('DE')).toBe('DEU'); expect(iso3Of('EU')).toBeNull(); expect(iso3Of('XX')).toBeNull();
  });
  it('the committed CSV is current (regenerate with scripts/research-data-crosswalk.mts)', () => {
    const csv = fs.readFileSync(path.join(API, '../docs/research-data/jurisdictions.csv'), 'utf8');
    const cols = ['code', 'iso3', 'iso_numeric', 'name', 'kind', 'un_m49_region', 'un_m49_subregion', 'eu_member'] as const;
    expect(csv).toBe(toCsv([...cols], rows.map((r) => cols.map((c) => r[c]))));
  });
  it('reads free-text jurisdictions into a level and an ISO 3166-2 code, and leaves unknown text unresolved', () => {
    expect(resolveJurisdiction('US', 'California (state)')).toEqual({ country: 'US', subdivision: 'US-CA', level: 'subnational', unresolved: false });
    expect(resolveJurisdiction('US', 'Oregon (state court)').subdivision).toBe('US-OR');
    expect(resolveJurisdiction('US', 'New York (New York City only)')).toMatchObject({ subdivision: 'US-NY', level: 'local' });
    expect(resolveJurisdiction('US', 'United States (federal; U.S. District Court)')).toMatchObject({ subdivision: null, level: 'national' });
    expect(resolveJurisdiction('CH', 'Switzerland (federal)').level).toBe('national');
    expect(resolveJurisdiction('EU', 'European Union').level).toBe('supranational');
    expect(resolveJurisdiction('DE', 'Bayern').subdivision).toBe('DE-BY');
    expect(resolveJurisdiction('US', 'US-TX').subdivision).toBe('US-TX');
    expect(resolveJurisdiction('US', 'Gotham')).toMatchObject({ subdivision: null, unresolved: true });
    expect(resolveJurisdiction('GB', null).level).toBe('national');
  });
});

describe('research-file lint (collection rules C1–C8)', () => {
  const good = {
    id: 'enf-2026-12-b1-001', country: 'US', subdivision: 'US-CA', main_date: '2026-11-23', decided_on: 'not stated',
    missing: { decided_on: 'not_stated' }, opened_on_basis: 'stated in the complaint (23 November 2026)',
    quotes: { opened_on: 'November 23, 2026' },
    sources: [{ url: 'https://oag.example/release', retrieved: '2026-12-07', quote: 'filed today', language: 'en', archive_url: 'https://web.archive.org/web/20261207000000/https://oag.example/release' }],
    check: { status: 'passed' },
  };
  it('a line that follows every rule has no warning or error', () => {
    expect(lintLine(good, 1, new Set()).filter((i) => i.severity !== 'info')).toEqual([]);
  });
  it('finds a missing id, a country name, a note inside a date, a non-standard missing value and a source without archive', () => {
    const bad = { country: 'United Kingdom', ends_on: '2027-01-08 (end of feedback period)', due_date: 'none stated', sources: [{ url: 'https://x.example/a', quote: 'q' }] };
    const rules = lintLine(bad, 1, new Set()).filter((i) => i.severity !== 'info').map((i) => i.rule);
    expect(rules).toEqual(expect.arrayContaining(['C1_id', 'C2_country', 'C3_date', 'C4_missing', 'C5_source', 'C6_archive']));
  });
  it('quotations and basis notes are never read as values', () => {
    const x = { ...good, quotes: { decided_on: 'August 27, 2026' }, decided_on_basis: 'none stated' };
    expect(lintLine(x, 1, new Set()).filter((i) => i.severity !== 'info')).toEqual([]);
  });
  it('a repeated id is an error; the batch summary is its coverage manifest', () => {
    const { issues, summary } = lintBatch('p3-x/batch-1.jsonl', [good, good, { ...good, id: 'enf-2026-12-b1-002', country: 'IT', main_date: '2025-02' }]);
    expect(issues.filter((i) => i.rule === 'C1_id' && i.severity === 'error')).toHaveLength(1);
    expect(summary).toMatchObject({ lines: 3, withId: 3, countries: ['IT', 'US'], dateRange: ['2025-02', '2026-11-23'], sources: 3, sourcesArchived: 3, sourcesRetrieved: 3 });
  });
  it('suggests an ISO 3166-2 code for a free-text sub-national jurisdiction', () => {
    const issues = lintLine({ ...good, subdivision: undefined, jurisdiction: 'California (state court)' }, 1, new Set());
    expect(issues.find((i) => i.rule === 'C2_subdivision')?.detail).toContain('US-CA');
  });
});

describe('release package', () => {
  const records = [
    { id: 'EN-2', title: 'B, with comma', country: 'IT', date: '2025-02', year: 2025, sanction_amount: 158000, labels: { action_type: 'Regulatory' }, definitions: { action_type: 'long text' },
      other_countries: [], tags: ['a', 'b'], sources: [{ url: 'https://s.example/2', quote: 'say "hi"', nested: [{ x: 1 }] }] },
    { id: 'EN-1', title: 'A', country: 'US', date: '2021-02-26', year: 2021, sanction_amount: null, labels: { action_type: 'Court' },
      other_countries: [{ code: 'GB', name: 'United Kingdom' }], tags: [], sources: [] },
    { id: 'EN-3', title: 'C', country: 'US', date: null, year: null, tags: ['c'], sources: [] },
  ];
  const { files, manifest } = buildRelease({ dataset: 'enforcement', name: 'Test tracker', version: '2026.12', dataAsOf: '2026-12-01', records, generatedAt: '2026-12-08T00:00:00.000Z', pageUrl: 'https://example.org/enforcement/' });
  const file = (n: string) => files.find((f) => f.name === n)!.content;

  it('writes tidy tables sorted by id, with derived ISO alpha-3 and date precision, and no repeated definitions', () => {
    const lines = file('records.csv').split('\r\n');
    expect(lines[0]).toBe('id,title,country,date,date_precision,year,sanction_amount,labels.action_type,tags,country_iso3');
    expect(lines[1]).toBe('EN-1,A,US,2021-02-26,day,2021,,Court,,USA');
    expect(lines[2]).toBe('EN-2,"B, with comma",IT,2025-02,month,2025,158000,Regulatory,a; b,ITA');
    expect(file('lists.csv')).toBe('record_id,field,position,value\r\nEN-2,tags,1,a\r\nEN-2,tags,2,b\r\nEN-3,tags,1,c\r\n');
    expect(file('other_countries.csv')).toBe('record_id,position,code,name\r\nEN-1,1,GB,United Kingdom\r\n');
    expect(file('sources.csv')).toBe('record_id,position,url,quote,nested\r\nEN-2,1,https://s.example/2,"say ""hi""","[{""x"":1}]"\r\n');
    expect(file('country_year.csv')).toBe('dataset,country,country_iso3,year,records\r\nenforcement,IT,ITA,2025,1\r\nenforcement,US,USA,2021,1\r\nenforcement,US,USA,,1\r\n');
  });
  it('describes itself: datapackage types and keys, manifest checksums, citation files', () => {
    const dp = JSON.parse(file('datapackage.json'));
    const rec = dp.resources.find((r: any) => r.name === 'records');
    expect(rec.schema.primaryKey).toEqual(['id']);
    expect(rec.schema.fields.find((f: any) => f.name === 'sanction_amount').type).toBe('integer');
    expect(rec.schema.fields.find((f: any) => f.name === 'date').description).toMatch(/precision/);
    expect(dp.resources.find((r: any) => r.name === 'sources').schema.foreignKeys[0].reference).toEqual({ resource: 'records', fields: ['id'] });
    for (const f of manifest.files) expect(f.sha256).toBe(crypto.createHash('sha256').update(file(f.name)).digest('hex'));
    expect(manifest).toMatchObject({ records: 3, version: '2026.12', licence: 'CC-BY-4.0' });
    expect(file('CITATION.cff')).toContain('license: CC-BY-4.0');
    expect(file('CITATION.cff')).not.toMatch(/^doi:/m);
    expect(file('README.md')).toMatch(/^<!-- DRAFT wording/);
  });
  it('is deterministic and refuses duplicate ids', () => {
    const again = buildRelease({ dataset: 'enforcement', name: 'Test tracker', version: '2026.12', dataAsOf: '2026-12-01', records: [...records].reverse(), generatedAt: '2026-12-08T00:00:00.000Z', pageUrl: 'https://example.org/enforcement/' });
    expect(again.manifest).toEqual(manifest);
    expect(() => buildRelease({ dataset: 'x', name: 'x', version: '1', dataAsOf: '2026-01-01', records: [records[0]!, records[0]!] })).toThrow(/duplicate/);
  });
  it('csv cells quote what needs quoting and keep values exactly', () => {
    expect(csvCell(' lead')).toBe('" lead"');
    expect(csvCell('=SUM(A1)')).toBe('=SUM(A1)');
    expect(csvCell(false)).toBe('false');
    expect(csvCell(undefined)).toBe('');
  });
});
