// M1.14 — the shared validation library and the data quality report: required fields, partial dates, ISO country and
// jurisdiction codes, vocabularies, web addresses (http(s) only, no user name or password; the fetching rule refuses
// private hosts), publication readiness; the dataset validators that now use it behave exactly as before (their own
// suites are unchanged; the equivalences are checked here too); the report finds missing fields, invalid values,
// records without sources, outdated and never-checked records and missing licences; the admin page per dataset and its
// roles; nothing in the datasets changes.
import { describe, it, expect } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import { cleanText, partialDate, precisionOf, isCalendarDate, isFutureDate, isIsoCountry, isJurisdiction, inVocab, httpUrl, urlProblem, missingFields, isFalsy, checkRecord,
  completeness, publicationReadiness, DATE_SHAPE, ISO_PARTIAL_DATE } from '../src/modules/quality/validate.js';
import { httpUrl as coreHttpUrl } from '../src/core/url.js';
import { httpUrl as incidentUrl, ISO_DATE, validateCase } from '../src/incidents/validate.js';
import { validateEntry } from '../src/algorithms/merge.js';
import { runQualityReport } from '../src/jobs/quality-report.js';
import { OBSERVATORY_DEFS } from '../src/modules/datasets/index.js';

describe('shared validation library', () => {
  it('checks dates at the precision the source gives them', () => {
    expect(['2024', '2024-05', '2024-05-31'].map(partialDate)).toEqual(['2024', '2024-05', '2024-05-31']);
    expect(partialDate('2024-05-31T10:00:00Z')).toBe('2024-05-31');
    expect([partialDate('2024-13'), partialDate('24-05'), partialDate('May 2024'), partialDate(null), partialDate('  ')]).toEqual([null, null, null, null, null]);
    expect(['2024', '2024-05', '2024-05-31', 'x'].map(precisionOf)).toEqual(['year', 'month', 'day', null]);
    expect([isCalendarDate('2023-02-29'), isCalendarDate('2024-02-29'), isCalendarDate('2024-04-31'), isCalendarDate('2024')]).toEqual([false, true, false, true]);
    expect([isFutureDate('2027', '2026-11-18'), isFutureDate('2026', '2026-11-18'), isFutureDate('2026-12', '2026-11-18'), isFutureDate('2026-11-18', '2026-11-18')]).toEqual([true, false, true, false]);
    expect(DATE_SHAPE.test('2024-13-40')).toBe(true);    // the shape rule the Law & Standards import uses: digits only
    expect(ISO_PARTIAL_DATE.test('2024-13')).toBe(false);
  });

  it('checks country and jurisdiction codes and vocabularies', () => {
    // XK (Kosovo) is in the ISO table the API ships (and used by the datasets); XX is not.
    expect([isIsoCountry('NL'), isIsoCountry('XK'), isIsoCountry('XX'), isIsoCountry('nl'), isIsoCountry('EU')]).toEqual([true, true, false, false, false]);
    expect([isJurisdiction('EU'), isJurisdiction('INT'), isJurisdiction('US-CA'), isJurisdiction('US-CA', { subnational: true }), isJurisdiction('ZZ-1', { subnational: true })]).toEqual([true, true, false, true, false]);
    expect([inVocab('a', ['a']), inVocab('a', new Set(['b'])), inVocab('k', { k: 1 }), inVocab('toString', {}), inVocab(1, ['1'])]).toEqual([true, false, true, false, false]);
  });

  it('accepts only http(s) addresses without credentials; the fetching rule also refuses private hosts', () => {
    expect(httpUrl(' https://example.org/a ')).toBe('https://example.org/a');
    expect([httpUrl('ftp://example.org'), httpUrl('https://user:pw@example.org/'), httpUrl('javascript:alert(1)'), httpUrl(''), httpUrl(5)]).toEqual([null, null, null, null, null]);
    expect(httpUrl('http://localhost/x')).toBe('http://localhost/x');
    expect(httpUrl('http://localhost/x', { publicHostsOnly: true })).toBeNull();
    expect(httpUrl('https://10.0.0.1/', { publicHostsOnly: true })).toBeNull();
    expect([urlProblem('https://u:p@x.org'), urlProblem('mailto:a@b.org'), urlProblem('nope'), urlProblem('https://x.org')]).toEqual(['credentials', 'scheme', 'not_a_url', null]);
    // The same as the two rules it replaces, for a set of tricky inputs.
    for (const v of ['https://a.org', 'http://user@a.org', 'https://a.org:pw@b.org', 'HTTPS://A.ORG/X', ' http://127.0.0.1/ ', 'http://x.local/', 'data:text/plain,x', 'https://' + 'a'.repeat(2100) + '.org']) {
      expect(httpUrl(v, { publicHostsOnly: true })).toBe(coreHttpUrl(v));
      expect(incidentUrl(v)).toBe(httpUrl(v));
    }
    expect(ISO_DATE).toBe(ISO_PARTIAL_DATE);
  });

  it('keeps the Incident Map and Register validators behaving as before', () => {
    // Incident Map: text cleaning and dates exactly as the specification rule.
    expect(cleanText(' a\u0001b ')).toBe('a b');
    expect(cleanText(12)).toBe('12');
    const ok = validateCase({ key: 'nl-sample', title: 'T', summary: 'S', what_the_system_did: 'W', country: 'nl', date_start: '2020-01-05T10:00:00Z', date_key: '2021', status_as_of: '2025-06',
      sector: 'social_benefits', system_type: 'risk_scoring_or_fraud_detection', ai_involved: 'ai_or_machine_learning', deployer: 'D', deployer_type: 'public_body', legal_status: 'final_court_ruling', evidence_grade: 'A',
      harm_types: ['discrimination'], sources: [{ url: 'https://u:p@court.example.org/r' }, { url: 'https://court.example.org/r' }] });
    expect(ok.errors).toEqual([]);
    expect(ok.case).toMatchObject({ country: 'NL', date_start: '2020-01-05', date_key: '2021', status_as_of: '2025-06' });
    expect(ok.case!.sources.map((s) => s.url)).toEqual(['https://court.example.org/r']);
    expect(ok.warnings).toContain('sources[0]: no http(s) address, dropped');
    const bad = validateCase({ key: 'nl-bad', title: 'T', summary: 'S', what_the_system_did: 'W', country: 'NL', date_start: '2020-13', date_key: '2021', status_as_of: '2025', sector: 'x' });
    expect(bad.errors).toContain('date_start: "2020-13" is not a date (YYYY, YYYY-MM or YYYY-MM-DD)');
    // Register: a falsy required field is missing (a space is a value, as before); an unknown code becomes not_stated.
    const problems: any[] = [];
    expect(validateEntry({ source_id: 's', entry_url: 'u', retrieved_at: 't', jurisdiction: 'NL', public_body: '', name_original: 'n' }, problems)).toBeNull();
    expect(problems[0].problem).toBe('missing public_body');
    const e = validateEntry({ source_id: 's', entry_url: 'u', retrieved_at: 't', jurisdiction: 'NL', public_body: ' ', name_original: 'n', level: 'cosmic', status: 'cosmic' }, problems);
    // level has no not_stated value: the invalid code is reported and kept, as before; status becomes not_stated.
    expect(e).toMatchObject({ level: 'cosmic', status: 'not_stated', public_body: ' ' });
    expect(missingFields({ a: ' ', b: '' }, ['a', 'b'], isFalsy)).toEqual(['b']);
    expect(missingFields({ a: ' ', b: [] }, ['a', 'b'])).toEqual(['a', 'b']);
  });

  it('checks a record against field rules and judges publication readiness', () => {
    const spec = { title: { required: true }, country: { required: true, kind: 'country' as const }, date: { kind: 'date' as const }, url: { kind: 'url' as const }, kind: { vocab: ['a', 'b'] }, tags: { kind: 'list' as const, vocab: ['x'] } };
    const issues = checkRecord({ title: '', country: 'XX', date: '2024-02-30', url: 'https://u:p@x.org', kind: 'c', tags: ['x', 'y'] }, spec);
    expect(issues.map((i) => [i.check, i.field])).toEqual([['missing_required', 'title'], ['invalid_country', 'country'], ['invalid_date', 'date'], ['invalid_url', 'url'], ['unknown_value', 'kind'], ['unknown_value', 'tags']]);
    expect(completeness({ title: 't', country: 'NL' }, spec)).toEqual({ value: 'missing_optional', required: [], optional: ['date', 'url', 'kind', 'tags'] });
    expect(publicationReadiness([], { sources: 0 }).ready).toBe(false);
    expect(publicationReadiness([], { sources: 1, licenceRequired: true, licence: null })).toMatchObject({ ready: true, warnings: [{ check: 'no_licence' }] });
    expect(publicationReadiness(issues, { sources: 1 }).blocking).toHaveLength(6);
  });
});

describe('data quality report', () => {
  it('finds missing fields, invalid values, records without sources, outdated records and missing licences; changes nothing', async () => {
    const ctx = await setup();
    const db = ctx.db;
    await db.query(`INSERT INTO intel_records (kind, subtype, country, title, status, summary, state, verification_at) VALUES
      ('legal','law','NL','Complete act','in_force','A summary.','published', now() - interval '2 days'),
      ('legal','law','NL','Old check','in_force','A summary.','published', now() - interval '400 days'),
      ('legal','law','NL','No status',NULL,'A summary.','published', NULL),
      ('legal','law','NL','Archived, ignored',NULL,NULL,'archived', NULL)`);
    await db.query(`INSERT INTO intel_evidence (record_id, field, url) SELECT id, 'record', 'https://gov.example.org/a' FROM intel_records WHERE title = 'Complete act'`);
    await db.query(`INSERT INTO im_cases (id, key, title, summary, what_the_system_did, country, date_start, date_key, status_as_of, sector, system_type, ai_involved, deployer, deployer_type, legal_status, evidence_grade, harm_types, state, status_review_due)
      VALUES ('IM-AAAAAA','k1','Case','s','w','NL','2020','2021','2025-06-01','not-a-sector','risk_scoring_or_fraud_detection','ai_or_machine_learning','Body','public_body','final_court_ruling','A','{discrimination}','published', true),
             ('IM-BBBBBB','k2','In review','','w','NL','2020-13','2021','2025','social_benefits','risk_scoring_or_fraud_detection','ai_or_machine_learning','Body','public_body','final_court_ruling','A','{}','in_review', false)`);
    await db.query(`INSERT INTO im_sources (case_id, position, url, supports) VALUES ('IM-AAAAAA',1,'https://court.example.org/r','x')`);
    await db.query(`INSERT INTO algo_snapshots (id, kind, data_as_of) VALUES ('s1','baseline', now())`);
    await db.query(`INSERT INTO algo_sources (id, name, owner, kind, url, ingested, refresh_mode) VALUES ('nl-reg','Sample register','Sample government','official_register','https://register.example.org',true,'automatic')`);
    await db.query(`INSERT INTO algo_systems (id, kind, source_id, source_record_id, entry_url, retrieved_at, jurisdiction, level, public_body, name_original, first_seen, last_seen)
      VALUES ('AR-0000000001','system','nl-reg','1','https://register.example.org/e#record=1', now() - interval '100 days','XX','national','Body','System','s1','s1')`);
    const before = JSON.stringify((await db.query(`SELECT * FROM intel_records ORDER BY id`)).rows) + JSON.stringify((await db.query(`SELECT * FROM im_cases ORDER BY id`)).rows);
    const r = await runQualityReport(db, 'test');
    expect(JSON.stringify((await db.query(`SELECT * FROM intel_records ORDER BY id`)).rows) + JSON.stringify((await db.query(`SELECT * FROM im_cases ORDER BY id`)).rows)).toBe(before);
    const s = r.stats;
    expect(s.intel_records).toMatchObject({ records: 3, missing_required_by_field: { status: 1 }, outdated: 1, never_checked: 1, without_sources: 2 });
    expect(s.im_cases).toMatchObject({ records: 2, outdated: 1, not_published: 1, ready_for_publication: 0, invalid_by_field: { sector: 1, date_start: 1 }, missing_required_by_field: { summary: 1, harm_types: 1 } });
    expect(s.algo_systems).toMatchObject({ records: 1, outdated: 1, invalid_by_field: { jurisdiction: 1 } });
    // Migration 065 records CC BY 4.0 for all three databases; the Register source without a licence is still flagged.
    expect(s.licences).toEqual({ datasets_without_licence: [], register_sources_without_licence: 1 });
    const issues = (await db.query<any>(`SELECT subject_type, subject_id, check_id, field, severity FROM qa_issues ORDER BY subject_type, subject_id, check_id, field`)).rows;
    expect(issues.filter((i) => i.subject_type === 'im_cases' && i.subject_id === 'IM-BBBBBB').map((i) => [i.check_id, i.field, i.severity])).toEqual([
      ['invalid_date', 'date_start', 'error'], ['missing_required', 'harm_types', 'error'], ['missing_required', 'summary', 'error'], ['no_source', null, 'warning']]);
    // A second run replaces the list.
    const r2 = await runQualityReport(db, 'test');
    expect(Number((await db.query<any>(`SELECT count(DISTINCT run_id)::int AS n FROM qa_issues`)).rows[0].n)).toBe(1);
    expect(r2.stats.issues_listed).toBe(r.stats.issues_listed);

    // Admin page: per dataset, limited to the datasets of the person's areas; advisors have no access.
    const analyst = await staffCaller(ctx, 'analyst'), editor = await staffCaller(ctx, 'editor'), advisor = await staffCaller(ctx, 'advisor');
    const a = await (await analyst('GET', '/datasets/quality')).json() as any;
    // The scaffold datasets come from the Target Registry (modules/targets/registry.ts → OBSERVATORY_DEFS), in its order:
    // the list is derived, so a newly registered dataset does not break this test (1 Dec 2026: 17 definitions).
    const obs = OBSERVATORY_DEFS.filter((d) => d.area === 'observatories').map((d) => d.recordType);
    expect(obs.length).toBeGreaterThanOrEqual(7);
    expect(new Set(obs).size).toBe(obs.length);
    expect(a.datasets.map((d: any) => d.subject_type)).toEqual(['im_cases', ...obs]);
    const e = await (await editor('GET', '/datasets/quality')).json() as any;
    expect(e.datasets.map((d: any) => d.subject_type)).toEqual(['intel_records', 'intel_institutions', 'algo_systems', ...obs]);
    const ai = await (await analyst('GET', '/datasets/quality/issues')).json() as any;
    expect(new Set(ai.items.map((i: any) => i.dataset))).toEqual(new Set(['incident-map']));
    expect((await editor('GET', '/datasets/quality/issues?check=invalid_country')).status).toBe(200);
    expect((await advisor('GET', '/datasets/quality')).status).toBe(403);
    expect((await editor('POST', '/datasets/quality/run')).status).toBe(200);
  });
});
