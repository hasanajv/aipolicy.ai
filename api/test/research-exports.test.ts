// M7.2 research exports (CSV with R, Stata and SPSS syntax, codebook, replication package) and M7.3 research outputs in the
// Research area with links to Evaluation observatory records; plus the checked licences recorded in the source registry.
import { describe, it, expect } from 'vitest';
import { setup as baseSetup, labGatesOff, staffCaller } from './helpers.js';
import { unzipStore, zipStore, crc32 } from '../src/core/zip.js';
import { respondentsFile, choiceTasksFile, casesFile, rSyntax, stataSyntax, spssSyntax, codebookCsv, type RespRow } from '../src/experiments/research-export.js';
import { comparableUrl } from '../src/admin/research-outputs.js';
import { syncRegistry, applyCheckedLicences } from '../src/modules/sources/sync.js';
import { CHECKED_LICENCES, CHECKED_BASIS } from '../src/modules/sources/checked-licences.js';
import { CODE_SOURCES } from '../src/modules/sources/code-sources.js';
import { INSTITUTION_PAGES } from '../src/modules/datasets/accountability/sources.js';
import { isOpenReuseLicence } from '../src/modules/observatory/licence.js';
import type { Design } from '../src/experiments/design.js';

const setup: typeof baseSetup = async (...a) => { const ctx = await baseSetup(...a); await labGatesOff(ctx.db); return ctx; };
type Ctx = Awaited<ReturnType<typeof setup>>;
const dec = new TextDecoder();

const DESIGN = {
  format: 'mixed', settings: { profile: true },
  conditions: [{ id: 'a', name: 'Version A', intro: 'A.' }, { id: 'b', name: 'Version B', intro: 'B.' }],
  questions: [
    { id: 'fair', type: 'scale', prompt: 'How fair was this decision?', scale: { min: 1, max: 7, minLabel: 'Very unfair', maxLabel: 'Very fair' } },
    { id: 'appeal', type: 'single', prompt: 'Would you appeal "at once"?', options: [{ code: 'yes', label: 'Yes' }, { code: 'no', label: "No, I'd wait" }] },
    { id: 'why-this-long-question', type: 'multi', prompt: 'Why?', required: false, options: [{ code: 'opaque-explanation-x', label: 'No explanation' }, { code: 'bias', label: 'Possible $bias`' }] },
    { id: 'comment', type: 'longtext', prompt: 'Anything else?', required: false },
    { id: 'tool', type: 'conjoint', prompt: 'Which tool?', tasks: 2, attributes: [{ code: 'oversight', label: 'Human oversight', levels: [{ code: 'none', label: 'None' }, { code: 'review', label: 'Human review' }] },
      { code: 'cost', label: 'Cost', levels: [{ code: 'low', label: 'Low' }, { code: 'high', label: 'High' }] }] },
  ],
} as unknown as Design;
const answers = (i: number) => ({ fair: 1 + (i % 7), appeal: i % 2 ? 'yes' : 'no', 'why-this-long-question': i % 3 ? ['bias'] : [], comment: `I think so, call me at someone@example.org (${i})`,
  tool: [{ a: { oversight: 'none', cost: 'low' }, b: { oversight: 'review', cost: 'high' }, choice: 'b', ms: 900, order: ['cost', 'oversight'] }, { a: { oversight: 'review', cost: 'high' }, b: { oversight: 'none', cost: 'low' }, choice: 'a', ms: 700 }],
  p_age: '25_34', p_gender: 'female' });
const row = (i: number, o: Partial<RespRow> = {}): RespRow => ({ condition: i % 2 ? 'a' : 'b', answers: answers(i), meta: { channel: 'web', durationBucketSec: 300 }, quality: i === 3 ? ['speeder'] : [],
  source: 'newsletter', code: `R-${String(i).padStart(6, '0')}`, pilot: false, protocol_version: 1, language: 'en', submitted_on: '2026-11-20', ...o });

describe('research exports (pure generators)', () => {
  it('codes answers numerically with labels, keeps the variable names safe, leaves out pilot and free text by default', () => {
    const rows = [row(1), row(2), row(3), row(4, { pilot: true })];
    const f = respondentsFile(DESIGN, rows);
    expect(f.rows.length).toBe(3);                                                   // the pilot answer is left out
    expect(f.vars.map((v) => v.name)).not.toContain('comment');                      // free text left out
    expect(f.vars.every((v) => /^[A-Za-z][A-Za-z0-9_]{0,31}$/.test(v.name))).toBe(true);
    expect(new Set(f.vars.map((v) => v.name.toLowerCase())).size).toBe(f.vars.length);
    const appeal = f.vars.find((v) => v.original === 'appeal')!;
    expect(appeal.values).toEqual([{ value: 1, label: 'Yes', code: 'yes' }, { value: 2, label: "No, I'd wait", code: 'no' }]);
    const i = f.vars.indexOf(appeal);
    expect(f.rows.map((r) => r[i])).toEqual([1, 2, 1]);
    const long = f.vars.find((v) => v.original === 'why-this-long-question__opaque-explanation-x')!;
    expect(long.name.length).toBeLessThanOrEqual(32);
    expect(f.vars.find((v) => v.original === 'p_age')!.values!.find((x) => x.code === '25_34')!.value).toBe(2);
    expect(respondentsFile(DESIGN, rows, { pilot: true, freeText: true }).rows.length).toBe(4);
    expect(respondentsFile(DESIGN, rows, { freeText: true }).vars.some((v) => v.original === 'comment')).toBe(true);
    const tasks = choiceTasksFile(DESIGN, rows)!;
    expect(tasks.rows.length).toBe(3 * 2 * 2);
    expect(casesFile(DESIGN, rows)).toBeNull();
  });

  it('writes R, Stata and SPSS syntax with variable and value labels, escaped for each language', () => {
    const files = [respondentsFile(DESIGN, [row(1), row(2)]), choiceTasksFile(DESIGN, [row(1), row(2)])!];
    const meta = { title: 'T', slug: 't', protocolVersion: 2, fingerprint: 'ab'.repeat(32), generatedAt: '2026-11-23 18:00', pilot: false, freeText: false };
    const r = rSyntax(files, meta), st = stataSyntax(files, meta), sp = spssSyntax(files, meta);
    expect(r).toContain('read.csv("respondents.csv"');
    expect(r).toContain('d[["appeal"]] <- factor(d[["appeal"]], levels = c(1, 2), labels = c("Yes", "No, I\'d wait"))');
    expect(r).toContain('attr(d[["fair"]], "labels") <- c("Very unfair" = 1, "Very fair" = 7)');
    expect(r).toContain('attr(d[["appeal"]], "label") <- "Would you appeal \\"at once\\"?"');
    expect(r).toContain('Protocol version 2');
    expect(st).toContain('import delimited using "respondents.csv", varnames(1) case(preserve)');
    expect(st).toMatch(/label define L\d+ 1 `"Yes"' 2 `"No, I'd wait"', replace/);
    expect(st).toContain('\\$bias');                                                   // no macro expansion of $
    expect(st).not.toContain('bias`');
    expect(st).toContain('save "choice_tasks.dta", replace');
    expect(sp).toContain("GET DATA /TYPE=TXT /FILE='respondents.csv'");
    expect(sp).toContain("  /appeal 'Would you appeal \"at once\"?'");
    expect(sp).toContain("    2 'No, I''d wait'");
    expect(sp).toContain("SAVE OUTFILE='choice_tasks.sav'.");
    expect(sp).toMatch(/respondent A\d+/);
    const book = codebookCsv(files);
    expect(book.split('\r\n')[0]).toBe('file,variable,variable_in_other_exports,type,label,value,value_label,original_code,question,question_text');
    expect(book).toContain('respondents.csv,appeal,appeal,numeric,"Would you appeal ""at once""?",2,"No, I\'d wait",no,appeal,"Would you appeal ""at once""?"');
  });

  it('writes and reads a stored ZIP with UTF-8 names and correct checksums', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
    const z = zipStore([{ name: 'a/b.txt', data: 'hello' }, { name: 'a/ü.csv', data: 'x,y\r\n' }], new Date('2026-11-23T18:10:00Z'));
    const back = unzipStore(z);
    expect([...back.keys()]).toEqual(['a/b.txt', 'a/ü.csv']);
    expect(dec.decode(back.get('a/b.txt'))).toBe('hello');
    expect(() => zipStore([{ name: '../x', data: '' }])).toThrow(/unsafe/);
  });
});

async function study(ctx: Ctx) {
  const a = await staffCaller(ctx, 'admin', 'Ada Admin');
  const { id } = await (await a('POST', '/experiments', { title: 'Fairness of automated decisions' })).json() as any;
  expect((await a('PUT', `/experiments/${id}`, { design: DESIGN, summary: 'A short survey.', question: 'Q?', hypotheses: 'H1.', analysis_plan: 'Plan.', consent_text: 'Anonymous; data may be shared for research.', thanks_text: 'Thank you.' })).status).toBe(200);
  for (let i = 1; i <= 5; i++) {
    const r = row(i, { pilot: i === 5 });
    await ctx.db.query(`INSERT INTO experiment_responses (experiment_id, condition, answers, meta, quality, source, code, pilot, protocol_version, language, submitted_on) VALUES ($1,$2,$3::jsonb,$4::jsonb,$5,$6,$7,$8,$9,$10,$11::date)`,
      [id, r.condition, JSON.stringify(r.answers), JSON.stringify(r.meta), r.quality, r.source, r.code, r.pilot, r.protocol_version, r.language, r.submitted_on]);
  }
  return { a, id };
}

describe('research exports (admin API)', () => {
  it('are for administrators only, recorded in the activity log and the study history, and build a complete replication package', async () => {
    const ctx = await setup();
    const { a, id } = await study(ctx);
    const analyst = await staffCaller(ctx, 'analyst'), researcher = await staffCaller(ctx, 'researcher' as any);
    for (const who of [analyst, researcher]) {
      expect((await who('GET', `/experiments/${id}/research-export`)).status).toBe(403);
      expect((await who('GET', `/experiments/${id}/replication.zip`)).status).toBe(403);
      expect((await who('GET', `/experiments/${id}/research-export/load.R`)).status).toBe(403);
      expect((await who('GET', `/experiments/${id}/responses.csv`)).status).toBe(200);   // the existing exports are unchanged
    }
    const info = await (await a('GET', `/experiments/${id}/research-export`)).json() as any;
    expect(info.files).toEqual([{ file: 'respondents.csv', title: 'One row per respondent', rows: 4, variables: expect.any(Number) }, { file: 'choice_tasks.csv', title: expect.any(String), rows: 16, variables: expect.any(Number) }]);
    expect(info.pilot_rows).toBe(1);
    expect((await ctx.db.query(`SELECT 1 FROM admin_audit WHERE action LIKE 'downloaded a research export%'`)).rows.length).toBe(0);   // the overview logs nothing

    const res = await a('GET', `/experiments/${id}/replication.zip`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/zip');
    const files = unzipStore(new Uint8Array(await res.arrayBuffer()));
    const names = [...files.keys()];
    const folder = names[0]!.split('/')[0]!;
    expect(folder).toMatch(/^aipolicy-fairness-of-automated-decisions-replication-v1-\d{4}-\d{2}-\d{2}$/);
    expect(names.map((n) => n.slice(folder.length + 1))).toEqual(['README.txt', 'protocol.json', 'respondents.csv', 'choice_tasks.csv', 'codebook.csv', 'load.R', 'load.do', 'load.sps', 'SHA256SUMS.txt']);
    const text = (n: string) => dec.decode(files.get(`${folder}/${n}`));
    expect(text('respondents.csv').trim().split('\r\n').length).toBe(1 + 4);
    expect(text('respondents.csv')).not.toContain('example.org');                  // free text left out
    expect(text('README.txt')).toContain('Pilot (soft-launch) answers are left out');
    expect(text('README.txt')).toContain('left out, because it may contain personal data');
    expect(text('README.txt')).toContain('Protocol version 1');
    expect(text('README.txt')).not.toContain('Ada Admin');                        // no staff names
    const protocol = JSON.parse(text('protocol.json'));
    expect(protocol).toMatchObject({ slug: 'fairness-of-automated-decisions', protocol_version: 1, consent_text: 'Anonymous; data may be shared for research.', fingerprint: null });
    expect(protocol.current_fingerprint).toMatch(/^[0-9a-f]{64}$/);
    const sums = text('SHA256SUMS.txt').trim().split('\n');
    expect(sums.length).toBe(8);
    const crypto = await import('node:crypto');
    for (const l of sums) { const [h, n] = l.split('  '); expect(crypto.createHash('sha256').update(files.get(`${folder}/${n}`)!).digest('hex')).toBe(h); }

    const withAll = unzipStore(new Uint8Array(await (await a('GET', `/experiments/${id}/replication.zip?pilot=1&free_text=1`)).arrayBuffer()));
    const resp = dec.decode([...withAll.entries()].find(([n]) => n.endsWith('/respondents.csv'))![1]);
    expect(resp.trim().split('\r\n').length).toBe(1 + 5);
    expect(resp).toContain('someone@example.org');

    const one = await a('GET', `/experiments/${id}/research-export/load.do`);
    expect(one.status).toBe(200);
    expect(await one.text()).toContain('import delimited using "respondents.csv"');
    expect((await a('GET', `/experiments/${id}/research-export/cases.csv`)).status).toBe(404);   // no inbox task
    expect((await a('GET', `/experiments/${id}/research-export/secret.txt`)).status).toBe(404);

    const audit = (await ctx.db.query<any>(`SELECT action, detail FROM admin_audit WHERE action LIKE 'downloaded a research export%' ORDER BY id`)).rows;
    expect(audit.map((x) => x.action)).toEqual(['downloaded a research export (replication.zip)', 'downloaded a research export (replication.zip)', 'downloaded a research export (load.do)']);
    expect(audit[0].detail).toMatchObject({ file: 'replication.zip', rows: 4, pilot: false, free_text: false, protocol_version: 1, sha256: expect.stringMatching(/^[0-9a-f]{64}$/) });
    expect(audit[1].detail).toMatchObject({ rows: 5, pilot: true, free_text: true });
    expect((await ctx.db.query(`SELECT 1 FROM experiment_events WHERE experiment_id = $1 AND action = 'export'`, [id])).rows.length).toBe(3);
  });

  it('refuses a package without respondents', async () => {
    const ctx = await setup();
    const a = await staffCaller(ctx, 'admin');
    const { id } = await (await a('POST', '/experiments', { title: 'Empty study' })).json() as any;
    expect((await a('GET', `/experiments/${id}/replication.zip`)).status).toBe(409);
  });
});

async function evaluation(ctx: Ctx, id: string, url: string, state = 'candidate') {
  await ctx.db.query(`INSERT INTO obs_records (id, dataset, record_type, key, title, country, state, origin, created_by, created_by_kind) VALUES ($1,'evaluations','evo_evaluations',$2,$3,'GB',$4,'manual','Test','person')`,
    [id, `manual:${id}`, `Evaluation ${id}`, state]);
  await ctx.db.query(`INSERT INTO obs_sources (record_id, position, url, added_by) VALUES ($1, 0, $2, 'Test')`, [id, url]);
}

describe('research outputs in the Research area (M7.3)', () => {
  it('researchers and analysts manage them; editors no longer; links to Evaluation records are proposed, then confirmed by a person', async () => {
    const ctx = await setup();
    const researcher = await staffCaller(ctx, 'researcher' as any, 'Rae Researcher'), analyst = await staffCaller(ctx, 'analyst'), editor = await staffCaller(ctx, 'editor');
    expect((await editor('GET', '/research-outputs')).status).toBe(403);
    expect((await analyst('GET', '/research-outputs')).status).toBe(200);
    const created = await researcher('POST', '/research-outputs', { kind: 'report', title: 'Re-testing a published model evaluation', url: 'https://www.institute.example.org/report/', doi: '10.5555/eval.1' });
    expect(created.status).toBe(201);
    expect((await researcher('POST', '/research-outputs', { kind: 'report', title: 'Public at once', classification: 'public' })).status).toBe(403);
    const { id } = await created.json() as any;

    await evaluation(ctx, 'EV-00000001', 'https://institute.example.org/report');
    await evaluation(ctx, 'EV-00000002', 'https://doi.org/10.5555/EVAL.1');
    await evaluation(ctx, 'EV-00000003', 'https://elsewhere.example.org/x');
    await evaluation(ctx, 'EV-00000004', 'https://institute.example.org/report', 'rejected');
    await ctx.db.query(`INSERT INTO obs_records (id, dataset, record_type, key, title, state, origin, created_by, created_by_kind) VALUES ('EN-00000009','enforcement','enf_actions','manual:EN9','An enforcement action','candidate','manual','Test','person')`);

    expect(comparableUrl('https://WWW.Institute.example.org/report/#x')).toBe('institute.example.org/report');
    const sug = await (await researcher('POST', `/research-outputs/${id}/links/suggest`)).json() as any;
    expect(sug.proposed).toBe(2);
    expect((await (await researcher('POST', `/research-outputs/${id}/links/suggest`)).json() as any).proposed).toBe(0);   // idempotent
    expect((await researcher('POST', `/research-outputs/${id}/links`, { record_id: 'EN-00000009' })).status).toBe(400);  // not an evaluation
    expect((await researcher('POST', `/research-outputs/${id}/links`, { record_id: 'EV-00000001' })).status).toBe(409);  // already proposed
    expect((await analyst('POST', `/research-outputs/${id}/links`, { record_id: 'EV-00000003', relation: 'replicates', note: 'Same system, new test.' })).status).toBe(201);
    await expect(ctx.db.query(`INSERT INTO research_output_links (output_id, record_id, origin, proposed_by) VALUES ($1,'EN-00000009','person','x')`, [id])).rejects.toThrow(/Evaluation observatory/);

    let links = (await (await researcher('GET', `/research-outputs/${id}/links`)).json() as any).items;
    expect(links.map((l: any) => [l.record_id, l.state, l.origin])).toEqual(expect.arrayContaining([['EV-00000001', 'proposed', 'rule'], ['EV-00000002', 'proposed', 'rule'], ['EV-00000003', 'proposed', 'person']]));
    const byRec = (r: string) => links.find((l: any) => l.record_id === r);
    expect(byRec('EV-00000002').rule).toMatch(/same DOI/);
    expect((await researcher('POST', `/research-outputs/${id}/links/${byRec('EV-00000001').id}/confirm`, {})).status).toBe(200);
    expect((await researcher('POST', `/research-outputs/${id}/links/${byRec('EV-00000001').id}/confirm`, {})).status).toBe(409);
    expect((await analyst('POST', `/research-outputs/${id}/links/${byRec('EV-00000002').id}/reject`, {})).status).toBe(400);   // a reason is required
    expect((await analyst('POST', `/research-outputs/${id}/links/${byRec('EV-00000002').id}/reject`, { note: 'A different report with a similar DOI.' })).status).toBe(200);
    links = (await (await researcher('GET', `/research-outputs/${id}/links`)).json() as any).items;
    const now = Object.fromEntries(links.map((l: any) => [l.record_id, l]));
    expect(now['EV-00000001']).toMatchObject({ state: 'confirmed', decided_by: 'Rae Researcher' });
    expect(now['EV-00000002']).toMatchObject({ state: 'rejected', decision_note: 'A different report with a similar DOI.' });
    expect((await researcher('POST', `/research-outputs/${id}/links/${now['EV-00000002'].id}/reopen`)).status).toBe(200);
    const list = (await (await researcher('GET', '/research-outputs')).json() as any).items.find((x: any) => x.id === id);
    expect(list).toMatchObject({ links_confirmed: 1, links_proposed: 2 });
    const recs = (await (await researcher('GET', '/research-outputs/evaluation-records?q=GB')).json() as any).items.map((r: any) => r.id);
    expect(recs.sort()).toEqual(['EV-00000001', 'EV-00000002', 'EV-00000003']);        // rejected records are not offered, other observatories never
    const actions = (await ctx.db.query<{ action: string }>(`SELECT action FROM admin_audit ORDER BY id`)).rows.map((r) => r.action);
    for (const x of ['ran the link rule for a research output', 'proposed a link from a research output to an evaluation record', 'confirmed a link from a research output to an evaluation record', 'rejected a link from a research output to an evaluation record'])
      expect(actions).toContain(x);
    // Nothing public: the library API does not carry the links.
    expect(JSON.stringify(await (await ctx.call('GET', '/v1/research/outputs')).json())).not.toContain('EV-0000000');
  });
});

describe('licences checked by an engineer, recorded in the source registry', () => {
  it('matches what the accountability module recorded for the institution pages', () => {
    for (const c of CHECKED_LICENCES) {
      const page = INSTITUTION_PAGES.find((p) => p.sourceId === c.id)!;
      expect(page, c.id).toBeTruthy();
      expect(c.licence ?? 'not stated').toBe(page.licence);
    }
    // Code sources: a licence is recorded with a check date wherever its section states one.
    for (const id of ['nl-ap-complaints', 'gb-phso-complaints', 'nl-college-rechten-mens', 'sg-aiverify-foundation', 'int-etsi-sai', 'eu-oj-harmonised-standards-ai']) {
      const s = CODE_SOURCES.find((x) => x.id === id)!;
      expect(s.licence, id).toBeTruthy();
      expect(s.licence_checked_on, id).toMatch(/^2026-11-(18|23)$/);
    }
    // Sources nobody checked stay without a licence.
    for (const id of ['eu-ombudsman-complaints', 'int-coe-treaty-office', 'int-iso-catalogue', 'oecd-ai-policy-navigator']) expect(CODE_SOURCES.find((x) => x.id === id)!.licence ?? null, id).toBeNull();
  });

  it('the sync records them with the date, never over a person, and changes the quotation limit only where the licence is open', async () => {
    const ctx = await setup();
    await ctx.db.query(`INSERT INTO news_sources (id, name, homepage, kind, feed_url, category, tier) VALUES
      ('uk-ico','ICO news','https://ico.org.uk','rss','https://ico.org.uk/feed','regulator',1), ('fr-cnil','CNIL','https://www.cnil.fr','rss','https://www.cnil.fr/rss.xml','regulator',1),
      ('it-garante','Garante','https://www.garanteprivacy.it','rss','https://www.garanteprivacy.it/rss','regulator',1), ('de-bfdi','BfDI','https://www.bfdi.bund.de','rss','https://www.bfdi.bund.de/rss','regulator',1)`);
    const first = await syncRegistry(ctx.db);
    expect(first.licences_recorded).toBe(4);
    const get = async (id: string) => (await ctx.db.query<any>(`SELECT licence, licence_checked_on::text AS on, licence_basis FROM src_sources WHERE id = $1`, [id])).rows[0];
    expect(await get('uk-ico')).toEqual({ licence: 'OGL-UK-3.0', on: '2026-11-23', licence_basis: CHECKED_BASIS });
    expect(await get('it-garante')).toEqual({ licence: null, on: '2026-11-23', licence_basis: CHECKED_BASIS });
    expect(await get('gb-phso-complaints')).toEqual({ licence: 'all rights reserved', on: '2026-11-23', licence_basis: 'code: code-sources.ts' });
    expect(await get('uk-ico-audits')).toEqual({ licence: 'OGL-UK-3.0', on: '2026-11-18', licence_basis: 'code: code-sources.ts' });
    const hist = (await ctx.db.query<any>(`SELECT action, changes FROM src_changes WHERE source_id = 'uk-ico' AND action = 'licence_checked'`)).rows;
    expect(hist).toHaveLength(1);
    expect(hist[0].changes.licence).toEqual([null, 'OGL-UK-3.0']);
    expect([isOpenReuseLicence((await get('uk-ico')).licence), isOpenReuseLicence((await get('fr-cnil')).licence), isOpenReuseLicence((await get('eu-oj-harmonised-standards-ai')).licence)]).toEqual([true, false, true]);
    expect((await ctx.db.query<any>(`SELECT aip_open_reuse_licence(licence) AS o FROM src_sources WHERE id IN ('uk-ico','de-bfdi','nl-ap-complaints') ORDER BY id`)).rows.map((r) => r.o)).toEqual([false, false, true]);

    // Idempotent; a person's licence is never overwritten (neither for a newsroom row nor for a code source).
    const again = await syncRegistry(ctx.db);
    expect([again.licences_recorded, again.stats.updated]).toEqual([0, 0]);
    const admin = await staffCaller(ctx, 'admin');
    expect((await admin('PUT', '/sources/de-bfdi', { licence: 'checked again: © BfDI', reason: 'read the legal notice' })).status).toBe(200);
    expect((await admin('PUT', '/sources/gb-phso-complaints', { licence: 'all rights reserved (checked again)', reason: 'footer' })).status).toBe(200);
    expect(await applyCheckedLicences(ctx.db)).toBe(0);
    await syncRegistry(ctx.db);
    expect(await get('de-bfdi')).toMatchObject({ licence: 'checked again: © BfDI', licence_basis: 'person' });
    expect(await get('gb-phso-complaints')).toMatchObject({ licence: 'all rights reserved (checked again)', licence_basis: 'person' });
    const detail = await (await admin('GET', '/sources/uk-ico')).json() as any;
    expect(detail.source).toMatchObject({ licence: 'OGL-UK-3.0', licence_checked_on: '2026-11-23', licence_basis: CHECKED_BASIS });
  });
});
