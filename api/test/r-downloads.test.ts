// "Download for R" (owner, 24 Nov 2026, finishing package item 4): for every public dataset a ZIP with the data as CSV,
// a base-R load.R with column types, factor and variable labels from the data dictionary, codebook.csv, README.txt and
// SHA256SUMS.txt — behind the reader-account gate, recorded in reader_downloads with format "r" (migration 215).
//
// R is not installed on the test machines: test/r-check.ts checks every generated script for R's lexical rules, a
// parse of the statement subset the generator writes, and its meaning against the CSV it reads (column classes =
// header, every value among the factor levels, dates only on dates, base-R functions only). When `Rscript` is on the
// PATH, the last test also runs the script in R.
import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setup, staffCaller, ticketFor, validReport, codeReports } from './helpers.js';
import { checkLoadR, parse, parseCsv, tokens } from './r-check.js';
import { DOWNLOADS } from '../src/account/downloads.js';
import { unzipStore } from '../src/core/zip.js';
import { rStr, sha256Hex } from '../src/core/stat-files.js';
import { columnSpec, rPackage, rPackageFiles, type RPackageInput } from '../src/modules/publishing/r-package.js';
import { csvOf, respondentsFile, rSyntax } from '../src/experiments/research-export.js';
import type { Design } from '../src/experiments/design.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
const dec = new TextDecoder();
const R_PATHS = Object.entries(DOWNLOADS).filter(([, s]) => s.format === 'r').map(([p]) => p).sort();
const filesOf = (zip: Uint8Array) => {
  const m = unzipStore(zip);
  const folder = [...m.keys()][0]!.split('/')[0]!;
  return { folder, files: Object.fromEntries([...m].map(([k, v]) => [k.slice(folder.length + 1), dec.decode(v)])) as Record<string, string> };
};
/** A downloaded package: unzipped, its checksums verified, its load.R checked against its CSV files. */
async function open(res: Response) {
  expect(res.status).toBe(200);
  expect(res.headers.get('content-type')).toBe('application/zip');
  const { folder, files } = filesOf(new Uint8Array(await res.arrayBuffer()));
  expect(res.headers.get('content-disposition')).toBe(`attachment; filename="${folder}.zip"`);
  const names = Object.keys(files);
  expect(names[0]).toBe('README.txt');
  expect(names.slice(-3)).toEqual(['codebook.csv', 'load.R', 'SHA256SUMS.txt']);
  for (const line of files['SHA256SUMS.txt']!.trim().split('\n')) {
    const [sum, name] = line.split('  ');
    expect(await sha256Hex(files[name!]!), name).toBe(sum);
  }
  expect(files['SHA256SUMS.txt']!.trim().split('\n').map((l) => l.split('  ')[1])).toEqual(names.slice(0, -1));
  const csv = Object.fromEntries(names.filter((n) => n.endsWith('.csv') && n !== 'codebook.csv').map((n) => [n, files[n]!]));
  for (const t of Object.values(csv)) expect(t.charCodeAt(0)).not.toBe(0xfeff);   // no byte-order mark: R reads the header cleanly
  const report = checkLoadR(files['load.R']!, csv);
  expect(/[^\x09\x0a\x20-\x7e]/.test(files['load.R']!), 'load.R is ASCII only').toBe(false);
  return { folder, files, report, csv };
}

const INPUT = (over: Partial<RPackageInput> = {}): RPackageInput => ({
  dataset: 'example', name: 'Example dataset — “quoted” ünïcode', version: '2026-11', dataAsOf: '2026-11-20T00:00:00.000Z', generatedAt: new Date('2026-11-24T10:00:00Z'),
  tables: [{ file: 'records.csv', title: 'Records', rows: [
    ['EX-1', 'Decision or judgment', 'fine', 3, '1.5', true, '2026-05-04', '2026-11-20T10:00:00.000Z', 'Line one\nline "two", with comma', '=HYPERLINK("x")', ['a', 'b'], 'Zürich – café 😀', 'CC BY 4.0'],
    ['EX-2', 'Investigation', 'warning', null, '', false, null, null, null, '-5 is text here', [], '', null],
    ['EX-3', 'Investigation', 'other-not-in-vocab', 7, '2e3', null, '2026-01-31', '2026-01-31T00:00:00Z', '', '@mention', null, null, 'licence not stated'],
  ], fields: [
    { name: 'id', label: 'Identifier', type: 'string' },
    { name: 'procedural_status', label: 'Procedural status', type: 'string', values: [{ code: 'final_decision', label: 'Decision or judgment' }, { code: 'investigation', label: 'Investigation' }, { code: 'complaint', label: 'Complaint' }] },
    { name: 'sanction_type', label: 'Sanction', type: 'string', values: [{ code: 'fine', label: 'Fine' }, { code: 'warning', label: 'Warning' }] },
    { name: 'sources_count', label: 'Number of sources', type: 'integer' },
    { name: 'amount', label: 'Amount', type: 'number' },
    { name: 'binding', label: 'Binding', type: 'boolean' },
    { name: 'decided_on', label: 'Decided on', type: 'string', format: 'date' },
    { name: 'retrieved_at', label: 'Retrieved', type: 'string', format: 'date-time' },
    { name: 'summary', label: 'Summary with "quotes" and a back\\slash', type: 'string', description: 'What happened.' },
    { name: 'note', label: 'Note', type: 'string' },
    { name: 'tags', label: 'Tags', type: 'string', format: 'list', values: [{ code: 'a', label: 'A' }] },
    { name: 'place', label: 'Place', type: 'string' },
    { name: 'source_licence', label: 'Licence of the source content', type: 'string' },
  ] }],
  filters: { country: 'FR', procedural_status: 'final_decision' },
  licence: { id: 'CC-BY-4.0', name: 'Creative Commons Attribution 4.0 International', url: 'https://creativecommons.org/licenses/by/4.0/', scope: 'aipolicy\'s own work.' },
  citation: { text: 'aipolicy (2026). Example dataset, version 2026-11.', version: '2026-11', data_as_of: '2026-11-20', accessed: '2026-11-24' },
  sourceLicence: ['See the column source_licence of every row.'], notes: ['Only published records.'], methodologyUrl: 'https://aipolicy.ai/example/methodology/', ...over,
});

describe('the R package generator (pure)', () => {
  it('types each column only as far as every value allows', () => {
    const f = (o: object) => ({ name: 'x', label: 'X', ...o });
    expect(columnSpec(f({ type: 'integer' }), [1, '2', null]).type).toBe('integer');
    expect(columnSpec(f({ type: 'integer' }), [1.5]).type).toBe('numeric');
    expect(columnSpec(f({ type: 'number' }), [1, 'about 3']).type).toBe('string');       // never a silent NA
    expect(columnSpec(f({ type: 'boolean' }), [true, 'false', null]).type).toBe('logical');
    expect(columnSpec(f({ type: 'string', format: 'date' }), ['2026-01-02', null]).type).toBe('date');
    expect(columnSpec(f({ type: 'string', format: 'date' }), ['2026-01']).type).toBe('string');   // a partial date stays text
    expect(columnSpec(f({ type: 'string', format: 'partial-date' }), ['2026-01-02']).type).toBe('string');
    expect(columnSpec(f({ type: 'string', format: 'date-time' }), ['2026-01-02T03:04:05.000Z']).type).toBe('datetime');
    const vals = [{ code: 'a', label: 'Alpha' }, { code: 'b', label: 'Beta' }];
    expect(columnSpec(f({ values: vals }), ['a', 'b', null])).toMatchObject({ complete: true, values: [{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Beta' }] });
    expect(columnSpec(f({ values: vals }), ['Beta'])).toMatchObject({ complete: true, values: [{ value: 'Alpha' }, { value: 'Beta' }] });
    expect(columnSpec(f({ values: vals }), ['a', 'zzz'])).toMatchObject({ complete: false });   // an unknown value: labels attribute, not a factor
    expect(columnSpec(f({ values: vals, format: 'list' }), ['a; b'])).toMatchObject({ complete: false });
    expect(rStr('é “x” \\ "q"\n\u0000😀', true)).toBe('"\\u00e9 \\u201cx\\u201d \\\\ \\"q\\"\\n \\U0001f600"');
    expect(tokens(rStr('é “x” \\ "q"\n😀', true))[0]).toMatchObject({ t: 'str', v: 'é “x” \\ "q"\n😀' });
  });

  it('writes data, a labelled base-R script, the codebook, the README and checksums; the script passes the R check', async () => {
    const files = await rPackageFiles(INPUT());
    expect(files.map((f) => f.name)).toEqual(['README.txt', 'records.csv', 'codebook.csv', 'load.R', 'SHA256SUMS.txt']);
    const F = Object.fromEntries(files.map((f) => [f.name, f.text]));
    const report = checkLoadR(F['load.R']!, { 'records.csv': F['records.csv']! })['records.csv']!;
    expect(report.classes).toEqual({ id: 'character', procedural_status: 'character', sanction_type: 'character', sources_count: 'integer', amount: 'numeric', binding: 'logical',
      decided_on: 'character', retrieved_at: 'character', summary: 'character', note: 'character', tags: 'character', place: 'character', source_licence: 'character' });
    expect(report.factors).toEqual({ procedural_status: ['Decision or judgment', 'Investigation', 'Complaint'] });   // labels in the data: a factor of the labels
    expect(report.dates).toEqual(['decided_on']);
    expect(report.datetimes).toEqual(['retrieved_at']);
    expect(report.labels.summary).toBe('Summary with "quotes" and a back\\slash');
    expect(F['load.R']).toContain('attr(d[["sanction_type"]], "labels") <- c("Fine" = "fine", "Warning" = "warning")');   // an unknown code occurs: no factor
    const rows = parseCsv(F['records.csv']!);
    expect(rows[0]).toEqual(['id', 'procedural_status', 'sanction_type', 'sources_count', 'amount', 'binding', 'decided_on', 'retrieved_at', 'summary', 'note', 'tags', 'place', 'source_licence']);
    expect(rows[1]).toEqual(['EX-1', 'Decision or judgment', 'fine', '3', '1.5', 'TRUE', '2026-05-04', '2026-11-20T10:00:00.000Z', 'Line one\nline "two", with comma', `'=HYPERLINK("x")`, 'a; b', 'Zürich – café 😀', 'CC BY 4.0']);
    expect(rows[2]!.slice(3, 7)).toEqual(['', '', 'FALSE', '']);
    expect(rows[3]![4]).toBe('2000');
    const readme = F['README.txt']!;
    for (const s of ['Version:       2026-11', 'Data as of:    2026-11-20', 'Generated:     2026-11-24 10:00 UTC', 'Filters:       country=FR; procedural_status=final_decision',
      'records.csv       Records (3 rows, 13 variables)', "aipolicy's own work in this dataset: Creative Commons Attribution 4.0 International (https://creativecommons.org/licenses/by/4.0/). aipolicy's own work.",
      'See the column source_licence of every row.', 'aipolicy (2026). Example dataset, version 2026-11.', 'source("load.R")', 'Only published records.']) expect(readme).toContain(s);
    const cb = parseCsv(F['codebook.csv']!);
    expect(cb[0]).toEqual(['file', 'variable', 'dictionary_name', 'label', 'r_type', 'factor', 'description', 'value', 'value_label', 'value_definition']);
    expect(cb.filter((r) => r[1] === 'procedural_status').map((r) => r[8])).toEqual(['Decision or judgment', 'Investigation', 'Complaint']);
    expect(cb.find((r) => r[1] === 'summary')!.slice(4, 7)).toEqual(['character', '', 'What happened.']);
    expect(cb.find((r) => r[1] === 'decided_on')![4]).toBe('Date');
    const { zip, folder, filename } = await rPackage(INPUT());
    expect(folder).toBe('aipolicy-example-r-2026-11-24');
    expect(filename).toBe('aipolicy-example-r-2026-11-24.zip');
    expect([...unzipStore(zip).keys()]).toEqual(files.map((f) => `${folder}/${f.name}`));
    expect(dec.decode(unzipStore(zip).get(`${folder}/load.R`)!)).toBe(F['load.R']);
    // Deterministic: the same input gives the same bytes.
    expect(Buffer.from((await rPackage(INPUT())).zip).equals(Buffer.from(zip))).toBe(true);
    // No licence recorded (the Bias Registry): said so, not invented.
    expect((await rPackageFiles(INPUT({ licence: null })))[0]!.text).toContain('No licence is recorded for this dataset.');
    // An empty table still loads (the header only).
    const empty = await rPackageFiles(INPUT({ tables: [{ ...INPUT().tables[0]!, rows: [] }] }));
    checkLoadR(empty.find((f) => f.name === 'load.R')!.text, { 'records.csv': empty.find((f) => f.name === 'records.csv')!.text });
  });

  it('the R check refuses what R would refuse or misread', () => {
    const ok = 'aipolicy <- list()\nd <- read.csv("a.csv", stringsAsFactors = FALSE, na.strings = "", fileEncoding = "UTF-8", check.names = FALSE,\n  colClasses = c("x" = "character"))\nattr(d[["x"]], "label") <- "X"\naipolicy[["a"]] <- d\nrm(d)\n';
    expect(() => checkLoadR(ok, { 'a.csv': 'x\r\nq\r\n' })).not.toThrow();
    expect(() => parse('f(1, 2')).toThrow();                                     // unbalanced
    expect(() => tokens('"\\q"')).toThrow(/escape/);                             // an escape R does not accept
    expect(() => tokens('"a\u0001"')).toThrow(/control/);
    expect(() => parse('x <- c(1 2)')).toThrow();                                // missing comma
    expect(() => checkLoadR(ok.replace('"x" = "character"', '"y" = "character"'), { 'a.csv': 'x\r\nq\r\n' })).toThrow(/header/);
    expect(() => checkLoadR(ok.replace('"x" = "character"', '"x" = "numeric"'), { 'a.csv': 'x\r\nq\r\n' })).toThrow(/numeric/);
    expect(() => checkLoadR(ok.replace('attr(d[["x"]], "label") <- "X"', 'd[["x"]] <- factor(d[["x"]], levels = c("p"), labels = c("P"))\nattr(d[["x"]], "label") <- "X"'), { 'a.csv': 'x\r\nq\r\n' })).toThrow(/NA/);
    expect(() => checkLoadR(ok.replace('attr(d[["x"]], "label") <- "X"\n', ''), { 'a.csv': 'x\r\nq\r\n' })).toThrow(/variable label/);
    expect(() => checkLoadR(ok.replace('rm(d)', 'library(haven)'), { 'a.csv': 'x\r\nq\r\n' })).toThrow(/base-R/);
  });

  it('the Research Lab load.R (now from the shared writer) still passes the same check', () => {
    const design = { format: 'mixed', settings: {}, conditions: [{ id: 'a', name: 'Version A', intro: 'A.' }], questions: [
      { id: 'appeal', type: 'single', prompt: 'Would you appeal "at once"?', options: [{ code: 'yes', label: 'Yes' }, { code: 'no', label: "No, I'd wait" }] },
      { id: 'fair', type: 'scale', prompt: 'How fair?', scale: { min: 1, max: 7, minLabel: 'Very unfair', maxLabel: 'Very fair' } }] } as unknown as Design;
    const rows = [1, 2, 3].map((i) => ({ condition: 'a', answers: { appeal: i % 2 ? 'yes' : 'no', fair: i }, meta: { channel: 'web', durationBucketSec: 300 }, quality: [], source: null, code: `R-${i}`, pilot: false, protocol_version: 1, language: 'en', submitted_on: '2026-11-20' }));
    const f = respondentsFile(design, rows);
    const meta = { title: 'T', slug: 't', protocolVersion: 1, fingerprint: null, generatedAt: '2026-11-24 10:00', pilot: false, freeText: false };
    const r = checkLoadR(rSyntax([f], meta), { 'respondents.csv': csvOf(f) })['respondents.csv']!;
    expect(r.factors.appeal).toEqual(['Yes', "No, I'd wait"]);
  });
});

async function reader(ctx: Ctx) {
  return { authorization: `Bearer ${await ctx.readerSession()}` };
}

describe('Download for R on every public dataset', () => {
  it('has an R package for every dataset, each free with a reader account, recorded as format "r" for a signed-in reader', async () => {
    // At least these (observatory datasets added on the scaffold since bring their own, derived from OBSERVATORY_DEFS).
    expect(R_PATHS).toEqual(expect.arrayContaining(['/v1/accountability/export.r.zip', '/v1/ai-models/export.r.zip', '/v1/algorithms/export.r.zip', '/v1/enforcement/export.r.zip', '/v1/evaluations/export.r.zip',
      '/v1/governance-implementation/codebook.r.zip', '/v1/governance-implementation/observations.r.zip', '/v1/impact-assessments/export.r.zip', '/v1/incidents/export.r.zip',
      '/v1/intel/export.r.zip', '/v1/registry/aggregates.r.zip', '/v1/research-publications/export.r.zip', '/v1/standards-implementation/export.r.zip']));   // + the observatories' record datasets (aipolicy 2.0)
    // CSV, JSON and Excel exist for every dataset too.
    const formats: Record<string, Set<string>> = {};
    for (const s of Object.values(DOWNLOADS)) {
      const fs_ = typeof s.format === 'function' ? ['csv', 'xlsx'] : [s.format];
      for (const f of fs_) (formats[s.database] ??= new Set()).add(f);
    }
    for (const [db, f] of Object.entries(formats)) expect([...f].sort(), db).toEqual(['csv', 'json', 'r', 'xlsx']);
    expect(Object.keys(formats)).toEqual(expect.arrayContaining(['accountability', 'ai-models', 'algorithms', 'bias-registry', 'enforcement', 'evaluations', 'governance-implementation', 'impact-assessments', 'incidents', 'intel', 'research-publications', 'standards-implementation']));

    const ctx = await setup();
    for (const p of R_PATHS) {
      const anon = await ctx.callAnon('GET', p);
      expect(anon.status, p).toBe(401);   // free with a reader account (owner decision 4 of 8 Dec 2026)
      expect(await anon.text(), p).toContain('sign_in_required');
    }
    const auth = await reader(ctx);
    const seen: string[] = [];
    for (const p of R_PATHS) {
      const res = await ctx.callAnon('GET', p, undefined, auth);
      if (p === '/v1/registry/aggregates.r.zip') {   // below the publication threshold: nothing to download
        expect(res.status).toBe(404);
        expect(await res.json()).toEqual({ error: 'not_published', threshold: ctx.cfg.registryPublicMin });
        continue;
      }
      expect(res.headers.get('cache-control'), p).toBe('private, no-store');
      const { files } = await open(res);
      expect(files['README.txt'], p).toContain('Download for R');
      seen.push(p);
    }
    const rows = (await ctx.db.query<{ database: string; format: string }>(`SELECT database, format FROM reader_downloads ORDER BY id`)).rows;
    expect(rows).toHaveLength(seen.length);
    expect(rows.every((r) => r.format === 'r')).toBe(true);
    expect(rows.map((r) => r.database).sort()).toEqual(seen.map((p) => DOWNLOADS[p]!.database).sort());
    // A ticket opens exactly this R file, as for every other download.
    const byTicket = await ctx.callAnon('GET', await ticketFor(ctx, '/v1/enforcement/export.r.zip?country=FR'));
    expect(byTicket.status).toBe(200);
    expect((await ctx.db.query<any>(`SELECT filters FROM reader_downloads ORDER BY id DESC LIMIT 1`)).rows[0].filters).toEqual({ country: 'FR' });
    // A refused filter is refused for R as for CSV (and is not a download).
    expect((await ctx.callAnon('GET', '/v1/enforcement/export.r.zip?procedural_status=nonsense', undefined, auth)).status).toBe(400);
    expect((await ctx.callAnon('GET', '/v1/incidents/export.r.zip?sort=bogus', undefined, auth)).status).toBe(400);
  }, 180_000);

  it('migration 215: the format and database lists keep every value and gain "r" and "bias-registry"', async () => {
    const ctx = await setup();
    await ctx.readerSession();
    const id = (await ctx.db.query<{ user_id: string }>(`SELECT user_id FROM reader_sessions LIMIT 1`)).rows[0]!.user_id;
    const ins = (database: string, format: string) => ctx.db.query(`INSERT INTO reader_downloads (user_id, database, format) VALUES ($1, $2, $3)`, [id, database, format]);
    for (const f of ['csv', 'json', 'xlsx', 'r']) await ins('intel', f);
    for (const d of ['algorithms', 'incidents', 'enforcement', 'impact-assessments', 'evaluations', 'standards-implementation', 'accountability', 'governance-implementation', 'bias-registry']) await ins(d, 'r');
    await expect(ins('intel', 'sav')).rejects.toThrow();
    await expect(ins('nonsense', 'csv')).rejects.toThrow();
  });

  it('an observatory record reaches R with factor labels, licence columns and the same rows as the CSV', async () => {
    const ctx = await setup();
    const analyst = await staffCaller(ctx, 'analyst');
    const fields = { title: 'Sample authority — Sample company (automated credit scoring)', country: 'FR', action_type: 'regulatory', procedural_status: 'final_decision', finding: 'violation',
      summary: 'The sample authority decided that the sample company used an automated credit scoring system without the safeguards the law requires, and ordered it to change the process within three months.',
      authority_name: 'Sample authority', respondent_name: 'Sample company', alleged_violation: 'Automated decisions without human review (sample).', decided_on: '2026-05-04', opened_on: '2025-02',
      status_as_of: '2026-06-01', outcome: 'Order to comply and a fine (sample).', sanction_type: 'fine', sanction_amount: 250000, sanction_currency: 'EUR', appeal_status: 'none_known', final_status: 'final',
      official_decision_url: 'https://authority.example/decisions/1' };
    const created = await analyst('POST', '/observatories/enforcement/records', { fields, sources: [{ url: 'https://authority.example/decisions/1', title: 'Decision 1 (sample)', publisher: 'Sample authority', source_type: 'official_decision', role: 'official_decision', quote: 'The company shall …' }] });
    const { id } = await created.json() as any;
    expect((await analyst('POST', `/observatories/enforcement/records/${id}/submit`, {})).status).toBe(200);
    expect((await analyst('POST', `/observatories/enforcement/records/${id}/publish`, { acknowledge: true })).status).toBe(200);
    const { files, report } = await open(await ctx.call('GET', '/v1/enforcement/export.r.zip?country=FR'));
    const r = report['records.csv']!;
    const data = parseCsv(files['records.csv']!);
    expect(data).toHaveLength(2);
    const row = Object.fromEntries(data[0]!.map((h, i) => [h, data[1]![i]]));
    expect(row).toMatchObject({ id, country: 'FR', procedural_status: 'Decision or judgment', licence: 'CC BY 4.0', sanction_amount: '250000' });
    expect(r.classes.sanction_amount).toBe('numeric');
    expect(r.classes.sources_count).toBe('integer');
    expect(r.factors.procedural_status).toContain('Decision or judgment');
    expect(r.labels.procedural_status).toBeTruthy();
    expect(r.columns).toContain('source_licence');
    // Exactly the columns and rows of the CSV download (which carries labels as its header).
    const csv = parseCsv((await (await ctx.call('GET', '/v1/enforcement/export.csv?country=FR')).text()).replace(/^\ufeff/, ''));
    expect(csv[1]).toEqual(data[1]);
    expect(r.columns.map((c) => r.labels[c])).toEqual(csv[0]);
    expect(files['README.txt']).toContain('Filters:       country=FR');
    expect(files['README.txt']).toContain('source_licence');
    expect(files['README.txt']).toMatch(/How to cite\n {2}AIPolicy \(\d{4}\)\. AI Enforcement & Litigation Tracker/);
    // A filter that matches nothing: the header only, still loadable.
    const none = await open(await ctx.call('GET', '/v1/enforcement/export.r.zip?country=DE'));
    expect(parseCsv(none.files['records.csv']!)).toHaveLength(1);
    expect((await ctx.db.query(`SELECT 1 FROM reader_downloads WHERE database = 'enforcement' AND format = 'r'`)).rows).toHaveLength(2);
  });

  it('Governance Implementation: the codebook and the observations, each its own package', async () => {
    const ctx = await setup();
    const cb = await open(await ctx.call('GET', '/v1/governance-implementation/codebook.r.zip'));
    expect(cb.folder).toMatch(/^aipolicy-governance-implementation-codebook-r-/);
    expect(Object.keys(cb.csv)).toEqual(['indicators.csv']);
    expect(parseCsv(cb.files['indicators.csv']!)[0]).toContain('operational_definition');
    expect(cb.files['README.txt']).toContain('not a ranking');
    const ob = await open(await ctx.call('GET', '/v1/governance-implementation/observations.r.zip'));
    expect(Object.keys(ob.csv)).toEqual(['observations.csv']);
    expect(ob.report['observations.csv']!.columns).toContain('value_status');
    expect(ob.files['README.txt']).toContain('source_licence');
  });

  it('Law & Standards: records and institutions with the public workbook\'s columns; institutions also as JSON', async () => {
    const ctx = await setup();
    const { files, report } = await open(await ctx.call('GET', '/v1/intel/export.r.zip'));
    expect(Object.keys(report)).toEqual(['records.csv', 'institutions.csv']);
    const dict = await (await ctx.call('GET', '/v1/intel/dictionary.json')).json() as any;
    for (const [t, file] of [['records', 'records.csv'], ['institutions', 'institutions.csv']] as const) {
      // The package's columns are the dictionary's, in its order, less those no published row has (the completeness
      // rule: with nothing published the dictionary keeps the structure, the download only the identity columns).
      const fields = dict.tables.find((x: any) => x.name === t).fields.filter((f: any) => report[file]!.columns.includes(f.name));
      expect(report[file]!.columns).toEqual(fields.map((f: any) => f.name));
      expect(report[file]!.columns).toEqual(expect.arrayContaining(['id', 'country_code']));
      expect(report[file]!.columns.map((c) => report[file]!.labels[c])).toEqual(fields.map((f: any) => f.label));
      expect(dict.tables.find((x: any) => x.name === t).downloads).toContain('/v1/intel/export.r.zip');
    }
    expect(dict.tables.find((x: any) => x.name === 'institutions').downloads).toContain('/v1/intel/institutions/export.json');
    expect(dict.tables.find((x: any) => x.name === 'records').downloads).not.toContain('/v1/intel/institutions/export.json');
    expect(files['README.txt']).toContain('Policy and Regulatory Records');
    const j = await ctx.call('GET', '/v1/intel/institutions/export.json?country=DE');
    expect(j.status).toBe(200);
    expect(await j.json()).toMatchObject({ dataset: 'law-and-standards', table: 'institutions', filters: { country: 'DE' }, total: 0, institutions: [] });
    expect((await ctx.callAnon('GET', '/v1/intel/institutions/export.json')).status).toBe(401);   // free with a reader account (owner decision 4 of 8 Dec 2026)
  });

  it('Bias Registry: only the published aggregate tables, only above the threshold, in all four formats', async () => {
    const ctx = await setup({ REGISTRY_PUBLIC_MIN: '1', REGISTRY_CELL_MIN: '1' });
    for (const f of ['csv', 'json', 'xlsx', 'r.zip']) expect((await ctx.call('GET', `/v1/registry/aggregates.${f}`)).status, f).toBe(404);
    expect((await ctx.call('POST', '/v2/reports', validReport())).status).toBeLessThan(300);
    await ctx.db.query(`UPDATE reports SET consent_publish = true`);
    for (const f of ['csv', 'json']) expect((await ctx.call('GET', `/v1/registry/aggregates.${f}`)).status, `${f} before a reviewer coded the report`).toBe(404);
    await codeReports(ctx.db);   // only reports a reviewer has coded are counted (migration 371)
    const stats = await (await ctx.call('GET', '/v1/registry/stats')).json() as any;
    expect(stats.live).toBe(true);
    const j = await (await ctx.call('GET', '/v1/registry/aggregates.json')).json() as any;
    expect(j).toMatchObject({ dataset: 'bias-registry', aggregate_only: true, total: 1 });
    expect(j.tables.map((t: any) => t.name)).toEqual(['counts', 'monthly', 'rights']);
    const csv = parseCsv((await (await ctx.call('GET', '/v1/registry/aggregates.csv?table=counts')).text()).replace(/^\ufeff/, ''));
    expect(csv[0]).toEqual(['breakdown', 'code', 'label', 'reports']);
    expect(csv.slice(1).filter((r) => r[3] !== '').length).toBeGreaterThan(0);
    expect((await ctx.call('GET', '/v1/registry/aggregates.csv?table=reports')).status).toBe(400);
    expect((await ctx.call('GET', '/v1/registry/aggregates.xlsx')).status).toBe(200);
    const pkg = await open(await ctx.call('GET', '/v1/registry/aggregates.r.zip'));
    expect(Object.keys(pkg.csv)).toEqual(['counts.csv', 'monthly.csv', 'rights.csv']);
    expect(pkg.report['counts.csv']!.factors.breakdown).toBeTruthy();
    expect(pkg.report['counts.csv']!.classes.reports).toBe('integer');
    const all = JSON.stringify(pkg.files);
    for (const secret of ['Example Employer GmbH', 'CV screener', 'I applied for 40 roles']) expect(all).not.toContain(secret);   // never a report's text
    expect(all).toContain('Creative Commons Attribution 4.0 International');   // README: the published aggregates' licence (migration 230)
    expect(j.licence).toMatchObject({ id: 'CC-BY-4.0' });
    expect((await (await ctx.call('GET', '/v1/registry/dictionary.json')).json() as any).tables.map((t: any) => t.name)).toEqual(['counts', 'monthly', 'rights']);
    expect((await ctx.db.query<any>(`SELECT format FROM reader_downloads WHERE database = 'bias-registry' ORDER BY id`)).rows.map((r: any) => r.format)).toEqual(['json', 'csv', 'xlsx', 'r']);
  });

  it('runs load.R in R when Rscript is installed (skipped otherwise; the check above stands in)', async () => {
    let rscript = '';
    try { rscript = execFileSync('sh', ['-c', 'command -v Rscript'], { encoding: 'utf8' }).trim(); } catch { /* not installed */ }
    if (!rscript) return;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aip-r-'));
    for (const f of await rPackageFiles(INPUT())) fs.writeFileSync(path.join(dir, f.name), f.text);
    const out = execFileSync(rscript, ['-e', 'source("load.R"); x <- aipolicy$records; stopifnot(nrow(x) == 3, is.factor(x$procedural_status), is.integer(x$sources_count), inherits(x$decided_on, "Date"), is.logical(x$binding)); cat(attr(x$summary, "label"))'], { cwd: dir, encoding: 'utf8' });
    expect(out).toContain('Summary with');
  });
});
