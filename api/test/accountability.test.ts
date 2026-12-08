// M3.21–M3.24 AI Accountability & Remedy Observatory on the observatory scaffold.
// The rules under test: a mechanism in law is not evidence that it is available or effective in practice (legal basis and
// practical availability separate, each with its own source; the practical source is never the legal text); eligibility,
// time limits, costs, outcomes only as stated; evidence of use only with its source and period; never legal advice (our own
// words never address the reader or say what a person is entitled to or should do) — in code and in the database (migration
// 140). Nothing is public without a person; the pages are listed with approved wording (migration 141); downloads carry texts quoted
// from third-party pages only as short quotations. Candidates come from official institution
// pages, the Law & Standards Database and official legal texts by written rules (no AI). No network: the legal texts are
// trimmed real copies of the official texts (EU reuse, Decision 2011/833/EU) served by a fake fetcher.
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import type { Db } from '../src/db.js';
import {
  ACCOUNTABILITY, prepareAccountability, parseArticles, provisionText, kindsNamed, instrumentOfUrl, instrumentsNamed, bareName, namesIn, linkAccountabilitySources,
  INSTITUTION_PAGES, LEGAL_PROVISIONS, cellarUrl, proposeAllLinks, standingNote, EXPORT_QUOTE,
} from '../src/modules/datasets/accountability/index.js';
import { EVALUATIONS } from '../src/modules/datasets/evaluations/index.js';
import { ENFORCEMENT } from '../src/modules/datasets/enforcement/index.js';
import { createRecord, publishRecord, updateRecord, checklist, loadRecord, type Actor } from '../src/modules/observatory/store.js';
import type { FullRecord } from '../src/modules/observatory/types.js';
import { isOpenReuseLicence } from '../src/modules/observatory/licence.js';
import { syncRegistry } from '../src/modules/sources/sync.js';
import { syncReview } from '../src/modules/review/sync.js';
import { syncVersions } from '../src/modules/publishing/versions.js';
import { syncSearch } from '../src/modules/search/sync.js';
import { runQualityReport } from '../src/jobs/quality-report.js';

process.env.CRAWL_HOST_GAP_MS = '0';
const SYSTEM: Actor = { name: 'test collector', kind: 'system' };
const FIX = (f: string) => fs.readFileSync(new URL(`./fixtures/accountability/${f}`, import.meta.url), 'utf8');
const NOW = new Date('2026-11-23T12:00:00Z');
/** Data protection authorities registered from the newsroom and Incident Map sources of the preview database (not in an empty test database). */
const LEGACY = ['uk-ico', 'fr-cnil', 'it-garante', 'de-bfdi', 'ke-odpc', 'ca-opc', 'ie-dpc', 'edps',
  // linked for the remedy outcomes (Phase 3, 7 Dec 2026); defined outside code-sources, so not in the test registry
  'us-ftc-press', 'us-eeoc-newsroom', 'uk-ico-enforcement', 'im-se-imy',
  // linked by the Accountability & Remedy and Where to turn research of 8 Dec 2026 (round 2 and adjudication); registered in the preview database only
  'ca-qc-legisquebec', 'uy-impo-normativa', 'p2-wtt-www-edps-europa-eu-data-protection-our-role-supervisor-compl',
  'p2-wtt-www-edps-europa-eu-our-work-our-role-under-ai-act-complaints', 'nz-algorithm-charter-other-agencies'];

/** A registered source for a host, with its licence as the registry records it. */
async function registerSource(db: Db, id: string, website: string, licence: string | null) {
  await db.query(`INSERT INTO src_sources (id, name, website, category, authority_tier, authority_basis, origin, added_by, connector, licence) VALUES ($1, $1, $2, 'government', 1, 'manual', 'registry', 'test', 'html_page', $3)`, [id, website, licence]);
}
async function person(db: Db): Promise<Actor> {
  const id = (await db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,'Test person','analyst','x',false) RETURNING id`,
    [`p-${Math.random().toString(16).slice(2)}@staff.test`])).rows[0]!.id;
  return { name: 'Test person', kind: 'person', staffId: id };
}
const LAW = 'https://law.example.org/sample-act';
const PAGE = 'https://authority.example.org/complaints';
const REPORT = 'https://authority.example.org/annual-report-2025';
const CONTENT_NOT_STATED = Object.fromEntries(['eligibility', 'procedure', 'costs', 'human_review', 'appeal', 'languages', 'accessibility'].map((k) => [`${k}_status`, 'not_stated']));
const COMPLETE = {
  title: 'Sample authority — complaint route under the Sample Act (sample)', country: 'NL',
  summary: 'Section 12 of the Sample Act provides that a data subject may lodge a complaint with the sample authority. The authority’s own page describes the complaint form; its annual report counts the complaints received in 2025.',
  mechanism_type: 'administrative_complaint', type_basis: 'person', institution_status: 'named', institution_name: 'Sample authority', institution_kind: 'data_protection_authority', institution_source: PAGE,
  legal_basis_status: 'quoted', legal_basis_instrument: 'Sample Act', legal_basis_provision: 'Section 12', legal_basis_text: 'A data subject may lodge a complaint with the authority (sample).', legal_basis_source: LAW,
  formal_status: 'in_force', formal_status_source: LAW,
  practical_status: 'observed_in_use', practical_text: 'Complaints can be submitted with the online form (sample).', practical_source: PAGE, practical_checked_on: '2026-11-20', guidance_url: PAGE, guidance_language: 'nl',
  ...CONTENT_NOT_STATED,
  time_limits_status: 'stated', time_limits_text: 'The authority decides within 13 weeks (sample).', time_limits_source: PAGE,
  remedies_status: 'stated', remedies_text: 'The authority may order the controller to comply (sample).', remedies_source: LAW, remedy_types: ['order_to_comply'],
  use_status: 'stated', use_text: 'In 2025 the authority received 1,234 complaints (sample).', use_count: 1234, use_unit: 'complaints received', use_period_from: '2025-01-01', use_period_to: '2025-12-31', use_source: REPORT,
  status_as_of: '2026-11-20',
};
const SOURCES = [
  { url: LAW, title: 'Sample Act (sample)', publisher: 'Sample gazette', source_type: 'official_legal_text', role: 'establishes_status', ok: true },
  { url: PAGE, title: 'Complaints (sample)', publisher: 'Sample authority', source_type: 'institution_page', role: 'supporting', ok: true },
  { url: REPORT, title: 'Annual report 2025 (sample)', publisher: 'Sample authority', source_type: 'annual_report', role: 'supporting', ok: true },
];
const asFull = (o: Record<string, unknown>): FullRecord => ({ id: 'AM-00000000', dataset: 'accountability', record_type: 'acc_mechanisms', state: 'candidate', pub_state: 'draft', title: '', summary: '', sources: [], events: [], links: [], claims: [], ...o } as FullRecord);

function fetcherFor(log: string[] = []) {
  return (async (url: string) => {
    log.push(url);
    if (url.endsWith('/robots.txt')) return new Response('', { status: 404 });
    if (url === cellarUrl('32024R1689')) return new Response(FIX('cellar-32024R1689-trimmed.xhtml'), { headers: { 'content-type': 'application/xhtml+xml;charset=UTF-8' } });
    if (url === cellarUrl('32016R0679')) return new Response(FIX('cellar-32016R0679-trimmed.xhtml'), { headers: { 'content-type': 'application/xhtml+xml;charset=UTF-8' } });
    return new Response('no', { status: 404 });
  }) as any;
}

describe('the rules: law is not practice; only as stated; use with its period; never legal advice', () => {
  it('the database refuses practice without its own source, a legal basis without its source, inferred contents, use without a period, and advice', async () => {
    const { db } = await setup();
    const r = await createRecord(db, ACCOUNTABILITY, { key: 'test:rules', fields: { title: 'Sample authority — complaint route (sample)', country: 'NL' } }, SYSTEM);
    expect(r.id).toMatch(/^AM-[0-9A-F]{8}$/);
    expect(await loadRecord(db, ACCOUNTABILITY, r.id)).toMatchObject({ legal_basis_status: 'not_checked', practical_status: 'not_assessed', institution_status: 'not_stated', use_status: 'not_stated', sector_scope: 'not_stated' });
    const u = (sql: string) => db.query(`UPDATE acc_mechanisms SET ${sql} WHERE id = $1`, [r.id]);
    // the legal basis: quoted with instrument, provision, text and source; named with instrument and source
    await expect(u(`legal_basis_status = 'quoted', legal_basis_instrument = 'Sample Act', legal_basis_text = 'Text.', legal_basis_source = 'https://l.example/'`)).rejects.toThrow(/acc_legal_basis_has_its_source/);   // no provision
    await expect(u(`legal_basis_status = 'named', legal_basis_instrument = 'Sample Act'`)).rejects.toThrow(/acc_legal_basis_has_its_source/);
    await expect(u(`legal_basis_text = 'A quote without a status.'`)).rejects.toThrow(/acc_legal_basis_has_its_source/);
    await u(`legal_basis_status = 'quoted', legal_basis_instrument = 'Sample Act', legal_basis_provision = 's. 12', legal_basis_text = 'Text.', legal_basis_source = 'https://l.example/'`);
    // practice is separate from the law: its own source and date; never the legal text; "observed in use" needs evidence of use
    await expect(u(`practical_status = 'documented_procedure', guidance_url = 'https://p.example/'`)).rejects.toThrow(/acc_practice_separate_from_law/);
    await expect(u(`practical_status = 'documented_procedure', practical_source = 'https://l.example/', practical_checked_on = '2026-11-20', guidance_url = 'https://p.example/'`)).rejects.toThrow(/acc_practice_separate_from_law/);
    await expect(u(`practical_status = 'documented_procedure', practical_source = 'https://p.example/', practical_checked_on = '2026-11-20'`)).rejects.toThrow(/acc_guidance_with_address/);
    await expect(u(`practical_status = 'observed_in_use', practical_source = 'https://p.example/', practical_checked_on = '2026-11-20'`)).rejects.toThrow(/acc_practice_separate_from_law/);
    await expect(u(`practical_text = 'Works well.'`)).rejects.toThrow(/acc_practice_separate_from_law/);   // "not assessed" carries nothing
    await u(`practical_status = 'documented_procedure', practical_source = 'https://p.example/', practical_checked_on = '2026-11-20', guidance_url = 'https://p.example/'`);
    // contents only as stated; codes only for a stated item; formal status and sectors with their source
    await expect(u(`time_limits_status = 'stated', time_limits_text = 'Within one month.'`)).rejects.toThrow(/acc_stated_never_inferred/);
    await expect(u(`costs_text = 'Free of charge.'`)).rejects.toThrow(/acc_stated_never_inferred/);
    await expect(u(`remedy_types = '{order_to_comply}'`)).rejects.toThrow(/acc_codes_only_when_stated/);
    await expect(u(`language_codes = '{nl}', languages_status = 'not_stated'`)).rejects.toThrow(/acc_codes_only_when_stated/);
    await expect(u(`formal_status = 'in_force'`)).rejects.toThrow(/acc_formal_status_has_its_source/);
    await expect(u(`sector_scope = 'specific_sectors', sector_source = 'https://l.example/'`)).rejects.toThrow(/acc_sectors_as_stated/);
    await u(`time_limits_status = 'stated', time_limits_text = 'Within one month (sample).', time_limits_source = 'https://p.example/'`);
    // evidence of use: words, source and period; a number with what it counts
    await expect(u(`use_status = 'stated', use_text = '1,000 complaints', use_source = 'https://r.example/'`)).rejects.toThrow(/acc_use_with_source_and_period/);
    await expect(u(`use_count = 10`)).rejects.toThrow(/acc_use_with_source_and_period/);
    await expect(u(`use_status = 'stated', use_text = '1,000 complaints', use_source = 'https://r.example/', use_period_from = '2025', use_count = 1000`)).rejects.toThrow(/acc_use_with_source_and_period/);
    await u(`use_status = 'stated', use_text = '1,000 complaints', use_source = 'https://r.example/', use_period_from = '2025', use_count = 1000, use_unit = 'complaints received'`);
    await u(`practical_status = 'observed_in_use'`);
    // the institution only as a source names it
    await expect(u(`institution_status = 'named', institution_name = 'Sample authority'`)).rejects.toThrow(/acc_institution_has_its_source/);
    await expect(u(`institution_status = 'kind_only', institution_kind = 'not_named'`)).rejects.toThrow(/acc_institution_has_its_source/);
    // never legal advice; other observatories are not affected by the trigger
    const t = (sql: string) => db.query(`UPDATE obs_records SET ${sql} WHERE id = $1`, [r.id]);
    await expect(t(`summary = 'You can complain to the authority within one month.'`)).rejects.toThrow(/acc_never_advises/);
    await expect(t(`summary = 'A person should file a complaint first.'`)).rejects.toThrow(/acc_never_advises/);
    await expect(t(`title = 'Every resident is entitled to an explanation (sample)'`)).rejects.toThrow(/acc_never_advises/);
    await expect(t(`summary = 'The law guarantees a review.'`)).rejects.toThrow(/acc_never_advises/);
    await expect(t(`summary = 'We recommend the online form.'`)).rejects.toThrow(/acc_never_advises/);
    await t(`summary = 'Section 12 of the Sample Act provides that a data subject may lodge a complaint with the authority. The authority’s page describes an online form.'`);
    const e = await createRecord(db, EVALUATIONS, { key: 'test:ev', fields: { title: 'Sample audit you should read (sample)', country: 'GB' } }, SYSTEM);
    expect(e.id).toMatch(/^EV-/);
  });

  it('the checklist blocks advice, a claim about practice without its source, an unchecked legal basis and the law as evidence of practice; shows the standing note', async () => {
    const { db } = await setup();
    const p = await person(db);
    const r = await createRecord(db, ACCOUNTABILITY, { key: 'test:ck', fields: COMPLETE, sources: SOURCES }, SYSTEM);
    let items = checklist(ACCOUNTABILITY, (await loadRecord(db, ACCOUNTABILITY, r.id))!);
    for (const id of ['not_advice', 'law_not_practice', 'legal_basis_checked', 'legal_basis_source', 'practice_source', 'use_source', 'institution_source', 'formal_status_source', 'status_source', 'codes', 'content_time_limits', 'content_remedies'])
      expect(items.find((x) => x.id === id), id).toMatchObject({ ok: true });
    expect(items.find((x) => x.id === 'notes')!.text).toMatch(/A right in law is not evidence that it is available or effective in practice \(practical availability: use documented by a source\)\. This is not legal advice; for a specific situation, Sample authority is the place to ask/);
    await updateRecord(db, ACCOUNTABILITY, r.id, { fields: { use_source: 'https://elsewhere.example/r', type_basis: 'page_title' } }, p);
    items = checklist(ACCOUNTABILITY, (await loadRecord(db, ACCOUNTABILITY, r.id))!);
    expect(items.find((x) => x.id === 'use_source')).toMatchObject({ ok: false, blocking: true });
    expect(items.find((x) => x.id === 'type_rule')).toMatchObject({ ok: false, warn: true });
    // pure checks
    const advice = checklist(ACCOUNTABILITY, asFull({ title: 'X', summary: 'You may appeal within 30 days.' }));
    expect(advice.find((x) => x.id === 'not_advice')).toMatchObject({ ok: false, blocking: true });
    const effect = checklist(ACCOUNTABILITY, asFull({ title: 'X', summary: 'The complaint route is effective and accessible in practice.', practical_status: 'not_assessed' }));
    expect(effect.find((x) => x.id === 'law_not_practice')).toMatchObject({ ok: false, blocking: true });
    expect(checklist(ACCOUNTABILITY, asFull({ title: 'X', summary: 'Y', legal_basis_status: 'not_checked' })).find((x) => x.id === 'legal_basis_checked')).toMatchObject({ ok: false, blocking: true });
    const lawAsPractice = checklist(ACCOUNTABILITY, asFull({ title: 'X', summary: 'Y', practical_status: 'documented_procedure', practical_source: LAW, legal_basis_source: LAW, legal_basis_status: 'quoted', sources: [{ url: LAW }] }));
    expect(lawAsPractice.find((x) => x.id === 'practice_source')).toMatchObject({ ok: false, blocking: true });
    expect(checklist(ACCOUNTABILITY, asFull({ title: 'X', summary: 'Y', legal_basis_status: 'named' })).find((x) => x.id === 'legal_basis_named')).toMatchObject({ ok: false, warn: true });
    expect(standingNote({ practical_status: 'not_assessed' })).toMatch(/practical availability not assessed.*the official body concerned is the place to ask/);
    // a person's edit that breaks a rule is refused by the database and leaves no trace
    await expect(updateRecord(db, ACCOUNTABILITY, r.id, { fields: { summary: 'Your complaint will get an answer within 13 weeks.' } }, p)).rejects.toThrow(/acc_never_advises/);
    await expect(updateRecord(db, ACCOUNTABILITY, r.id, { fields: { practical_source: LAW } }, p)).rejects.toThrow(/acc_practice_separate_from_law/);
    expect((await loadRecord(db, ACCOUNTABILITY, r.id))!.practical_source).toBe(PAGE);
  });
});

describe('written rules (no AI): the official legal text, the Law & Standards summary, the link signals', () => {
  it('reads articles and paragraphs from the official text; finds only what the list names; reads kinds named in a summary', () => {
    const ai = parseArticles(FIX('cellar-32024R1689-trimmed.xhtml'));
    expect(ai.get(86)!.heading).toBe('Right to explanation of individual decision-making');
    expect(ai.get(86)!.paragraphs.get(1)).toMatch(/^1\. Any affected person subject to a decision which is taken by the deployer .* shall have the right to obtain from the deployer clear and meaningful explanations/);
    expect(provisionText(ai.get(26), { article: 26, paragraphs: [11] })).toMatchObject({ provision: 'Article 26(11)' });
    expect(provisionText(ai.get(85), { article: 85 })!.text).toMatch(/may submit complaints to the relevant market surveillance authority/);
    expect(provisionText(ai.get(86), { article: 86, paragraphs: [9] })).toBeNull();   // a paragraph that does not exist gives nothing
    expect(provisionText(undefined, { article: 99 })).toBeNull();
    const gd = parseArticles(FIX('cellar-32016R0679-trimmed.xhtml'));
    const a22 = provisionText(gd.get(22), { article: 22, paragraphs: [1, 3] })!;
    expect(a22.provision).toBe('Article 22(1) and (3)');
    expect(a22.text).toMatch(/right to obtain human intervention on the part of the controller, to express his or her point of view and to contest the decision/);
    expect(gd.get(77)!.heading).toBe('Right to lodge a complaint with a supervisory authority');
    expect(LEGAL_PROVISIONS.every((p) => (p.celex === '32024R1689' ? ai : gd).has(p.article))).toBe(true);
    expect(kindsNamed('Notice, explanation, human intervention, testing and recourse requirements.')).toEqual(['right_to_explanation', 'human_review', 'other']);
    expect(kindsNamed('Directs DOJ to form an AI Litigation Task Force to challenge state AI laws.')).toEqual([]);
    expect(kindsNamed('pre-use notice, opt-out and access rights')).toEqual(['opt_out', 'access_to_information']);
    expect(instrumentOfUrl('https://eur-lex.europa.eu/eli/reg/2016/679/oj')).toBe('2016/679');
    expect(instrumentOfUrl('https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32024R1689')).toBe('2024/1689');
    expect(instrumentsNamed('Regulation (EU) 2016/679 (General Data Protection Regulation)')).toEqual(['2016/679']);
    expect(bareName('Data Protection Commission (Ireland)')).toBe('data protection commission');
    expect(bareName("US District Court, N.D. Illinois (via govinfo.gov)")).toBe('us district court, n.d. illinois');
    expect(namesIn('Italy: Garante orders the app to stop', ['Garante'])).toBe(true);
    expect(namesIn('Garantee of service', ['Garante'])).toBe(false);
    expect(INSTITUTION_PAGES.every((p) => /^https:\/\//.test(p.url) && p.url.includes(p.host))).toBe(true);
  });

  it('seeds candidates with only what the sources state; nothing is inferred; idempotent; links proposed with two signals', async () => {
    const { db } = await setup();
    await syncRegistry(db);
    // a Law & Standards record whose summary names a human review, the GDPR record, an Enforcement record of the ICO, an Incident Map case
    const law = async (title: string, url: string, summary: string, country = 'EU', status = 'in_force') => (await db.query<{ id: string }>(`INSERT INTO intel_records (kind, subtype, country, title, official_url, summary, status, state, published_at)
      VALUES ('legal','law',$1,$2,$3,$4,$5,'published', now()) RETURNING id::text AS id`, [country, title, url, summary, status])).rows[0]!.id;
    const gdpr = await law('General Data Protection Regulation (Regulation (EU) 2016/679)', 'https://eur-lex.europa.eu/eli/reg/2016/679/oj', 'Rules on personal data.');
    const sample = await law('Sample Automated Decisions Act', LAW, 'Requires notices and a human review of adverse decisions.', 'US');
    await law('Sample Repealed Act', 'https://law.example.org/old', 'Gave a right to an explanation.', 'US', 'repealed');
    const enf = await createRecord(db, ENFORCEMENT, { key: 'test:enf', fields: { title: 'Sample reprimand by the ICO (sample)', country: 'GB', authority_name: 'Information Commissioner’s Office', respondent_name: 'Sample school' },
      sources: [{ url: 'https://ico.org.uk/action-weve-taken/enforcement/sample/', title: 'Reprimand (sample)', source_type: 'official_decision', role: 'official_decision' }] }, SYSTEM);
    const enfOther = await createRecord(db, ENFORCEMENT, { key: 'test:enf2', fields: { title: 'Sample decision (sample)', country: 'GB', authority_name: 'Information Commissioner’s Office', respondent_name: 'Sample company' },
      sources: [{ url: 'https://news.example.org/ico-decision', title: 'Press (sample)', source_type: 'press', role: 'supporting' }] }, SYSTEM);   // one signal only
    await db.query(`INSERT INTO im_cases (id, key, title, summary, country, state) VALUES ('IM-AAAAA1','k1','School reprimanded by the ICO for facial recognition (sample)','Sample.','GB','published'),
      ('IM-AAAAA2','k2','Sample case naming no authority','Sample.','GB','published')`);
    await db.query(`INSERT INTO im_sources (case_id, position, url) VALUES ('IM-AAAAA1', 0, 'https://ico.org.uk/about-the-ico/media-centre/news-and-blogs/sample/'), ('IM-AAAAA2', 0, 'https://ico.org.uk/sample-2/')`);
    const log: string[] = [];
    const r = await prepareAccountability(db, { fetcher: fetcherFor(log), now: NOW });
    expect(r.sources.missing).toEqual(LEGACY);
    expect(r.institution_pages).toMatchObject({ pages: INSTITUTION_PAGES.length, created: INSTITUTION_PAGES.length, not_assessed: 1, failed: [] });
    expect(r.law_and_standards).toMatchObject({ records: 1, created: 1, by_type: { human_review: 1 }, failed: [] });   // the repealed act is not read; the GDPR summary names nothing
    expect(r.legal_texts).toMatchObject({ acts: 2, read: 2, created: LEGAL_PROVISIONS.length, not_found: [], refused: [], failed: [] });
    expect(log.filter((u) => !u.endsWith('/robots.txt'))).toEqual([cellarUrl('32024R1689'), cellarUrl('32016R0679')]);   // one request per act
    const recs = (await db.query<any>(`SELECT o.id, o.title, o.summary, o.state, o.created_by_kind, o.origin, o.origin_ref, o.country, o.review_note, x.* FROM obs_records o JOIN acc_mechanisms x ON x.id = o.id ORDER BY o.origin, o.origin_ref`)).rows;
    expect(recs.every((x) => x.state === 'candidate' && x.created_by_kind === 'system' && !x.summary)).toBe(true);
    // nothing inferred: no content, no use, no eligibility, no time limits, no costs in any candidate
    expect(recs.every((x) => x.use_status === 'not_stated' && x.eligibility_status == null && x.time_limits_status == null && x.costs_status == null && x.remedies_status == null)).toBe(true);
    // institution pages: named institution with its page; documented procedure from the page, never a legal basis
    const ico = recs.find((x) => x.origin_ref === 'gb-ico-complaint');
    expect(ico).toMatchObject({ country: 'GB', institution_status: 'named', institution_name: 'Information Commissioner’s Office', institution_source: 'https://ico.org.uk/make-a-complaint/', mechanism_type: 'administrative_complaint',
      type_basis: 'page_title', practical_status: 'documented_procedure', practical_source: 'https://ico.org.uk/make-a-complaint/', legal_basis_status: 'not_checked', legal_basis_source: null });
    expect(ico.review_note).toMatch(/not evidence that the route works well/);
    expect(recs.find((x) => x.origin_ref === 'eu-ombudsman-complaint')).toMatchObject({ practical_status: 'not_assessed', practical_source: null });   // its text was not read
    // Law & Standards: legal basis named, never quoted; our summary only in the review note; practice not assessed
    const named = recs.find((x) => x.origin === 'seed:law-and-standards');
    expect(named).toMatchObject({ origin_ref: sample, mechanism_type: 'human_review', type_basis: 'keyword_rule', legal_basis_status: 'named', legal_basis_instrument: 'Sample Automated Decisions Act', legal_basis_source: LAW, legal_basis_text: null, practical_status: 'not_assessed' });
    expect(named.review_note).toMatch(/AI-assisted research, not the law/);
    // legal texts: quoted verbatim, institution only as the kind the text designates
    const a77 = recs.find((x) => x.origin_ref === '32016R0679:77');
    expect(a77).toMatchObject({ country: 'EU', mechanism_type: 'administrative_complaint', legal_basis_status: 'quoted', legal_basis_provision: 'Article 77(1)', legal_basis_source: cellarUrl('32016R0679'),
      institution_status: 'kind_only', institution_name: null, institution_kind: 'data_protection_authority', practical_status: 'not_assessed', formal_status: 'not_stated' });
    expect(a77.legal_basis_text).toMatch(/^1\. Without prejudice to any other administrative or judicial remedy, every data subject shall have the right to lodge a complaint with a supervisory authority/);
    expect(a77.title).toBe('Regulation (EU) 2016/679 (General Data Protection Regulation), Article 77(1) — Right to lodge a complaint with a supervisory authority');
    expect(recs.find((x) => x.origin_ref === '32024R1689:50')).toMatchObject({ institution_status: 'not_stated', institution_kind: 'not_named' });
    // links: proposed only, with two signals
    const links = (await db.query<any>(`SELECT l.record_id, l.target_type, l.target_id, l.relation, l.basis, l.state FROM obs_links l JOIN obs_records o ON o.id = l.record_id WHERE o.dataset = 'accountability'`)).rows;
    expect(links.every((l) => l.state === 'proposed')).toBe(true);
    expect(links.filter((l) => l.record_id === named.id).map((l) => [l.target_id, l.relation, l.basis])).toEqual([[sample, 'HAS_LEGAL_BASIS', 'seed_origin']]);
    expect(links.filter((l) => l.relation === 'HAS_LEGAL_BASIS' && l.target_id === gdpr)).toHaveLength(LEGAL_PROVISIONS.filter((p) => p.celex === '32016R0679').length);
    expect(links.filter((l) => l.record_id === ico.id).map((l) => [l.target_type, l.target_id]).sort()).toEqual([['im_cases', 'IM-AAAAA1'], ['obs_records', enf.id]]);   // not enfOther, not IM-AAAAA2
    expect(enfOther.id).not.toBe(enf.id);
    await expect(db.query(`UPDATE obs_links SET state = 'confirmed' WHERE record_id = $1`, [ico.id])).rejects.toThrow(/obs_links_confirmed_by_a_person/);
    // idempotent: no new candidate, no new request for an act already read, no new link
    const log2: string[] = [];
    const again = await prepareAccountability(db, { fetcher: fetcherFor(log2), now: NOW });
    expect(again.institution_pages).toMatchObject({ created: 0, existing: INSTITUTION_PAGES.length });
    expect(again.law_and_standards).toMatchObject({ created: 0, existing: 1 });
    expect(again.legal_texts).toMatchObject({ created: 0, read: 0, existing: LEGAL_PROVISIONS.length });
    expect(log2).toEqual([]);
    const l2 = await proposeAllLinks(db);
    expect(l2.laws.proposed + l2.enforcement.proposed + l2.incidents.proposed).toBe(0);
    const total = INSTITUTION_PAGES.length + 1 + LEGAL_PROVISIONS.length;
    expect((await syncReview(db)).stats.observatory_accountability).toMatchObject({ open: total });
    expect((await syncVersions(db)).reconciliation.every((x) => x.ok)).toBe(true);
    expect((await runQualityReport(db)).stats.acc_mechanisms.records).toBe(total);
    expect((await db.query(`SELECT 1 FROM search_documents WHERE doc_type = 'accountability'`)).rows.length).toBe(0);
    // a person confirms a link
    const p = await person(db);
    const rec = (await loadRecord(db, ACCOUNTABILITY, ico.id))!;
    await updateRecord(db, ACCOUNTABILITY, ico.id, { fields: {}, links: rec.links.map((l) => ({ ...l, state: 'confirmed' })) }, p);
    expect((await db.query<any>(`SELECT DISTINCT state, confirmed_by FROM obs_links WHERE record_id = $1`, [ico.id])).rows).toEqual([{ state: 'confirmed', confirmed_by: 'Test person' }]);
  });

  it('free public sources only: a legal text refused or a switched-off source creates nothing and is recorded', async () => {
    const { db } = await setup();
    await syncRegistry(db);
    const l = await linkAccountabilitySources(db);
    expect(l.missing).toEqual(LEGACY);
    const src = (await db.query<any>(`SELECT s.id, s.access, s.enabled, l.collect FROM obs_dataset_sources l JOIN src_sources s ON s.id = l.source_id WHERE l.dataset = 'accountability' ORDER BY s.id`)).rows;
    expect(src.filter((x) => x.collect).map((x) => x.id)).toEqual(['eu-publications-cellar-legal-texts']);
    expect(src.find((x) => x.id === 'int-commercial-legal-databases')).toMatchObject({ access: 'not_collected_paid', enabled: false, collect: false });
    expect(src.find((x) => x.id === 'int-coe-treaty-office')).toMatchObject({ access: 'not_collected_robots', enabled: false });
    const refused = (async (url: string) => (url.endsWith('/robots.txt') ? new Response('', { status: 404 }) : new Response('', { status: 202 }))) as any;
    const a = await prepareAccountability(db, { fetcher: refused, now: NOW });
    expect(a.legal_texts).toMatchObject({ read: 0, created: 0 });
    expect((a.legal_texts as any).refused).toHaveLength(2);
    expect((await db.query(`SELECT count(*)::int AS n FROM src_attempts WHERE source_id = 'eu-publications-cellar-legal-texts' AND ok = false`)).rows[0]).toEqual({ n: 2 });
    await db.query(`UPDATE src_sources SET enabled = false WHERE id = 'eu-publications-cellar-legal-texts'`);
    const b = await prepareAccountability(db, { fetcher: fetcherFor(), now: NOW });
    expect(b.legal_texts).toMatchObject({ skipped: expect.stringMatching(/switched off/) });
  });
});

describe('the publication rule and the public API (listed by migration 141)', () => {
  it('a system cannot publish; a person publishes from review; the public API states the rules; listed; exports behind the reader gate with two licences and short quotations; rollback', async () => {
    const ctx = await setup();
    // A long passage quoted from the institution's page (whose terms may be CC BY-ND or "all rights reserved") and a long provision of the law.
    const PAGE_TEXT = `The authority decides within 13 weeks (sample). ${'The page goes on to describe each step of the procedure in its own words (sample). '.repeat(8)}`.trim();
    const LAW_TEXT = `A data subject may lodge a complaint with the authority (sample). ${'The provision continues with its conditions (sample). '.repeat(8)}`.trim();
    // The page is openly licensed in the source registry (CC BY), so the long text may be entered (migration 142); the
    // exports still carry it only as a short quotation.
    await registerSource(ctx.db, 'test-authority', 'https://authority.example.org/', 'CC-BY-4.0');
    const r = await createRecord(ctx.db, ACCOUNTABILITY, { key: 'test:pub', fields: { ...COMPLETE, time_limits_text: PAGE_TEXT, legal_basis_text: LAW_TEXT }, sources: SOURCES }, SYSTEM);
    await expect(publishRecord(ctx.db, ACCOUNTABILITY, r.id, SYSTEM)).rejects.toMatchObject({ code: 'person_required' });
    await expect(ctx.db.query(`UPDATE obs_records SET state = 'published', published_at = now() WHERE id = $1`, [r.id])).rejects.toThrow(/obs_published_by_a_person/);
    const analyst = await staffCaller(ctx, 'analyst');
    const advisor = await staffCaller(ctx, 'advisor');
    expect((await advisor('GET', '/observatories/accountability/records')).status).toBe(403);
    expect((await ctx.call('GET', `/v1/accountability/records/${r.id}`)).status).toBe(404);
    const bad = await analyst('PUT', `/observatories/accountability/records/${r.id}`, { fields: { practical_source: LAW } });
    expect(bad.status).toBe(400);
    expect(((await bad.json()) as any).message).toMatch(/not evidence that it is available in practice/);
    const adv = await analyst('PUT', `/observatories/accountability/records/${r.id}`, { fields: { summary: 'You can complain within 13 weeks.' } });
    expect(adv.status).toBe(400);
    expect(((await adv.json()) as any).message).toMatch(/Never legal advice/);
    expect((await analyst('POST', '/observatories/accountability/prepare', {})).status).toBe(403);   // admins only
    expect((await analyst('POST', `/observatories/accountability/records/${r.id}/submit`, {})).status).toBe(200);
    expect((await analyst('POST', `/observatories/accountability/records/${r.id}/publish`, { acknowledge: true })).status).toBe(200);
    await ctx.db.query(`UPDATE obs_records SET date_key = '2026-11-20', year = 2026 WHERE id = $1`, [r.id]);   // as the 30 published mechanisms were stored
    const body = await (await ctx.call('GET', `/v1/accountability/records/${r.id}`)).json() as any;
    expect(body).toMatchObject({ id: r.id, institution_name: 'Sample authority', legal_basis_provision: 'Section 12', use_count: 1234, use_period_from: '2025-01-01',
      labels: { practical_status: 'Use documented by a source', legal_basis_status: 'Quoted from the official text', mechanism_type: 'Complaint to an authority' } });
    expect(body.definitions.practical_status).toMatch(/shows that the mechanism has been used/);
    expect(body.selection_basis).toBeUndefined();
    expect(body.review_note).toBeUndefined();
    const list = await (await ctx.call('GET', '/v1/accountability/records?practical_status=observed_in_use')).json() as any;
    expect(list.total).toBe(1);
    expect(list.facets.mechanism_type.find((x: any) => x.code === 'administrative_complaint').n).toBe(1);
    // Final audit, 26 Nov 2026: the day the status was confirmed is "status as of", never the record's date or year.
    expect(body.status_as_of).toBe('2026-11-20');
    for (const o of [body, list.items[0]]) { expect(o).not.toHaveProperty('date'); expect(o).not.toHaveProperty('year'); }
    expect(list.facets).not.toHaveProperty('year');
    expect(((await (await ctx.call('GET', '/v1/accountability/records?year_from=2030')).json()) as any).total).toBe(1);   // no public year: the filter does nothing
    expect((await ctx.call('GET', '/v1/accountability/records?practical_status=works')).status).toBe(400);
    expect(((await (await ctx.call('GET', '/v1/accountability/meta')).json()) as any).wording).toBe('approved');   // owner's instruction of 18 Nov 2026, evening
    const m = JSON.stringify(await (await ctx.call('GET', '/v1/accountability/methodology')).json());
    expect(m).toMatch(/is not evidence that it is available or effective in practice/);
    expect(m).toMatch(/it is not legal advice/);
    expect(((await (await ctx.call('GET', '/v1/datasets')).json()) as any).items.map((d: any) => d.id)).toContain('accountability');   // listed (migration 141)
    expect((await ctx.callAnon('GET', '/v1/accountability/export.csv')).status).toBe(401);   // free with a reader account (owner decision 4 of 8 Dec 2026)
    const csv = await (await ctx.call('GET', '/v1/accountability/export.csv')).text();
    expect(csv).toContain(r.id);
    expect(csv.split('\r\n')[0]).not.toMatch(/(^|,)Date(,|$)/);   // no date column either
    expect(csv).not.toContain(PAGE_TEXT);   // never the page's text beyond a short quotation
    const json = await (await ctx.call('GET', '/v1/accountability/export.json')).json() as any;   // licence and citation on top, two licences per record
    expect(json.licence).toBeTruthy();
    expect(json.fields.map((f: any) => f.label)).toEqual(expect.arrayContaining(["Licence of aipolicy's work", 'Licence of the source content']));
    const row = json.records.find((x: any) => x.id === r.id);
    expect(row).toHaveProperty('source_licence');
    expect(row.time_limits_text.length).toBeLessThanOrEqual(EXPORT_QUOTE);   // a short quotation …
    expect(row.time_limits_text.endsWith(' …')).toBe(true);
    expect(PAGE_TEXT.startsWith(row.time_limits_text.slice(0, -2))).toBe(true);   // … of the source's own words, cut at a word
    expect(row.time_limits_source).toBe(PAGE);   // with the address of its source
    expect(row.practical_text).toBe(COMPLETE.practical_text);   // a short text is exported unchanged
    expect(row.use_text).toBe(COMPLETE.use_text);
    expect(row.legal_basis_text).toBe(LAW_TEXT);   // the provision of the law, quoted from the official text, in full
    expect(row.summary).toBe(COMPLETE.summary);   // our own words, in full
    expect(row).not.toHaveProperty('selection_basis');
    expect(row).not.toHaveProperty('review_note');
    const xlsx = await ctx.call('GET', '/v1/accountability/export.xlsx');
    expect(xlsx.status).toBe(200);
    expect(Buffer.from(await xlsx.arrayBuffer()).includes(Buffer.from(PAGE_TEXT.slice(0, 400)))).toBe(false);
    expect((await ctx.db.query(`SELECT 1 FROM reader_downloads WHERE database = 'accountability'`)).rows.length).toBe(3);
    expect((await ctx.db.query(`SELECT doc_id FROM search_documents WHERE doc_type = 'accountability'`)).rows).toEqual([{ doc_id: r.id }]);
    expect((await syncSearch(ctx.db)).reconciliation.every((x) => x.ok)).toBe(true);
    await ctx.db.query(`UPDATE ds_datasets SET status = 'planned', public = false WHERE id = 'accountability'`);   // the rollback switch
    expect((await ctx.call('GET', '/v1/accountability/meta')).status).toBe(404);
  });
});

describe('short quotations at entry (decision of 23 Nov 2026, migration 142)', () => {
  const LICENCES: [string | null, boolean][] = [
    ['EU-reuse-2011/833', true], ['EU reuse: Commission Decision 2011/833/EU', true], ['OGL-UK-3.0', true], ['Open Government Licence – Canada (https://open.canada.ca/en/open-government-licence-canada)', true],
    ['CC0-1.0', true], ['CC-BY-4.0', true], ['CC BY 4.0 (JRC Data Catalogue "Use conditions")', true], ['US government work, public domain (17 U.S.C. 105)', true],
    ['No licence file in the repository. Work of the United States Government: not subject to copyright (17 U.S.C. § 105) – public domain.', true],
    ['Licence Ouverte / Open Licence 2.0 (Etalab)', true], ['FR-public-information', true],
    ['CC-BY-ND-4.0-FR (texts)', false], ['CC-BY-NC-SA-4.0', false], ['all rights reserved', false], ['© BfDI (not stated)', false], ['copyright AP; own use including copying permitted on conditions (copyright page)', false],
    ['not stated', false], ['Not stated', false], ['not checked', false], ['unknown (site unreachable)', false], ['data.govt.nz and most agency sites: CC BY 4.0 (per-site; not verified for each agency)', false],
    ['Site copyright page: reusable unless stated. No named licence (CC0 is NOT stated on the site).', false], ['ODbL-1.0', false], ['the source\'s own terms', false], ['', false], [null, false],
  ];
  it('open reuse licences are recognised by written rules, the same in code and in the database; anything else is restricted', async () => {
    const ctx = await setup();
    for (const [l, open] of LICENCES) {
      expect(isOpenReuseLicence(l), String(l)).toBe(open);
      expect((await ctx.db.query<{ o: boolean }>(`SELECT aip_open_reuse_licence($1) AS o`, [l])).rows[0]!.o, `SQL: ${l}`).toBe(open);
    }
  });

  it('a text over 300 characters from a source that is not openly licensed is refused on save, blocks the checklist and is refused by the database; open sources are not limited; existing rows are kept', async () => {
    const ctx = await setup();
    const P = await person(ctx.db);
    const LONG = `Complaints can be submitted with the online form (sample). ${'The page then describes the steps (sample). '.repeat(8)}`.trim();
    const fields = { ...COMPLETE, practical_text: LONG };
    // no registry source for the page: unknown counts as restricted
    await expect(createRecord(ctx.db, ACCOUNTABILITY, { key: 'test:q1', fields, sources: SOURCES }, P)).rejects.toMatchObject({ code: 'invalid', extra: { field: 'practical_text', message: expect.stringContaining("Shorten this quotation to 300 characters: the source's licence does not allow longer reuse.") } });
    expect((await ctx.db.query(`SELECT 1 FROM obs_records WHERE key = 'test:q1'`)).rows.length).toBe(0);
    // exactly 300 characters is a short quotation
    const r = await createRecord(ctx.db, ACCOUNTABILITY, { key: 'test:q2', fields: { ...COMPLETE, practical_text: LONG.slice(0, 300) }, sources: SOURCES }, P);
    const analyst = await staffCaller(ctx, 'analyst');
    const meta = await (await analyst('GET', '/observatories/accountability/meta')).json() as any;
    expect(meta.all_fields.filter((f: any) => f.quote_limit).map((f: any) => f.name).sort()).toEqual(['accessibility_text', 'appeal_text', 'costs_text', 'eligibility_text', 'human_review_text', 'languages_text', 'outcome_source_quote', 'practical_text', 'procedure_text', 'remedies_text', 'time_limits_text', 'use_text'].sort());
    expect(meta.all_fields.find((f: any) => f.name === 'legal_basis_text').quote_limit).toBeNull();   // the official text of a law is not limited
    const res = await analyst('PUT', `/observatories/accountability/records/${r.id}`, { fields: { use_text: `${COMPLETE.use_text} ${'x'.repeat(300)}` } });
    expect(res.status).toBe(400);
    expect(((await res.json()) as any).message).toMatch(/Shorten this quotation to 300 characters: the source's licence does not allow longer reuse\./);
    // a restricted licence in the registry (CC BY-ND) is still restricted
    await registerSource(ctx.db, 'test-authority', 'https://authority.example.org/', 'CC-BY-ND-4.0');
    await updateRecord(ctx.db, ACCOUNTABILITY, r.id, { fields: {}, sources: [] }, P);
    await updateRecord(ctx.db, ACCOUNTABILITY, r.id, { fields: {}, sources: SOURCES }, P);   // the sources now resolve to the registry source
    let cur = (await loadRecord(ctx.db, ACCOUNTABILITY, r.id))!;
    expect(cur.sources.find((s) => s.url === PAGE)).toMatchObject({ source_id: 'test-authority', licence: 'CC-BY-ND-4.0', licence_open: false });
    await expect(updateRecord(ctx.db, ACCOUNTABILITY, r.id, { fields: { practical_text: LONG } }, P)).rejects.toMatchObject({ code: 'invalid' });
    // the database refuses it too (deferred: it sees the sources written later in the same transaction)
    await expect(ctx.db.transaction(async (t) => { await t.query(`UPDATE acc_mechanisms SET practical_text = $2 WHERE id = $1`, [r.id, LONG]); })).rejects.toMatchObject({ code: '23514', constraint: 'acc_short_quotation' });
    // an openly licensed source (OGL) is not limited
    await ctx.db.query(`UPDATE src_sources SET licence = 'OGL-UK-3.0' WHERE id = 'test-authority'`);
    await updateRecord(ctx.db, ACCOUNTABILITY, r.id, { fields: { practical_text: LONG } }, P);
    cur = (await loadRecord(ctx.db, ACCOUNTABILITY, r.id))!;
    expect(cur.practical_text).toBe(LONG);
    expect(checklist(ACCOUNTABILITY, cur).find((x) => x.id === 'quote_practical_text')).toMatchObject({ ok: true, text: expect.stringMatching(/openly licensed source/) });
    // the checklist: the same text from a restricted source blocks publication with the message
    const item = checklist(ACCOUNTABILITY, { ...cur, sources: cur.sources.map((s) => ({ ...s, licence: 'all rights reserved', licence_open: false })) }).find((x) => x.id === 'quote_practical_text')!;
    expect(item).toMatchObject({ ok: false, blocking: true });
    expect(item.text).toContain("Shorten this quotation to 300 characters: the source's licence does not allow longer reuse.");
    expect(item.hint).toContain('all rights reserved');
    // a row that is already longer (entered before the rule; licence changed since) is kept: other edits still save, the
    // database checks only a text or a source that changes
    await ctx.db.query(`UPDATE src_sources SET licence = 'all rights reserved' WHERE id = 'test-authority'`);
    await updateRecord(ctx.db, ACCOUNTABILITY, r.id, { fields: { guidance_language: 'en' } }, P);
    await ctx.db.transaction(async (t) => { await t.query(`UPDATE acc_mechanisms SET guidance_language = 'nl', practical_text = practical_text WHERE id = $1`, [r.id]); });
    expect((await loadRecord(ctx.db, ACCOUNTABILITY, r.id))!.practical_text).toBe(LONG);
    await expect(updateRecord(ctx.db, ACCOUNTABILITY, r.id, { fields: { practical_text: `${LONG} (sample)` } }, P)).rejects.toMatchObject({ code: 'invalid' });
    // texts quoted from the official text of a law (the legal basis) are never limited by this rule
    await updateRecord(ctx.db, ACCOUNTABILITY, r.id, { fields: { legal_basis_text: 'y'.repeat(2000) } }, P);
  });
});
