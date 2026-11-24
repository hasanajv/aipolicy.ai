// M3.5–M3.8 AI Procurement & Vendor Database on the observatory scaffold.
// The rules under test: a tender is not an award; an award is not a deployment; a supplier is not the model developer;
// a value only with its currency, kind and source; clauses disclosed (quoted, with source) or not disclosed, never
// inferred — in code (normalise, checklist) and in the database (migration 075). Nothing is public without a person;
// collected notices become candidates only, selected by written keyword and code rules; relationships to Algorithm
// Register entries are proposed through shared entities and names, never confirmed automatically. No network: the
// connectors read saved sample responses (test/fixtures/procurement, licences stated in each file) through a fake fetcher.
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import type { Db } from '../src/db.js';
import { PROCUREMENT, collectForProcurement, linkProcurementSources, proposeSystemLinks, prepareProcurement, selectNotice, tedQuery, STRONG_TERMS, scheduleProcurementCollection } from '../src/modules/datasets/procurement/index.js';
import { createRecord, publishRecord, updateRecord, checklist, loadRecord, type Actor } from '../src/modules/observatory/store.js';
import { syncRegistry } from '../src/modules/sources/sync.js';
import { syncReview } from '../src/modules/review/sync.js';
import { syncVersions } from '../src/modules/publishing/versions.js';
import { syncSearch } from '../src/modules/search/sync.js';
import { runQualityReport } from '../src/jobs/quality-report.js';
import { setSecret } from '../src/modules/config/store.js';

process.env.CRAWL_HOST_GAP_MS = '0';
const SYSTEM: Actor = { name: 'test collector', kind: 'system' };
const FIX = (f: string) => fs.readFileSync(new URL(`./fixtures/procurement/${f}`, import.meta.url), 'utf8');
const NOW = new Date('2026-11-18T12:00:00Z');

async function person(db: Db): Promise<Actor> {
  const id = (await db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,'Test person','analyst','x',false) RETURNING id`,
    [`p-${Math.random().toString(16).slice(2)}@staff.test`])).rows[0]!.id;
  return { name: 'Test person', kind: 'person', staffId: id };
}
const NOTICE = 'https://portal.example/notices/award-1';
const CONTRACT = 'https://portal.example/contracts/1.pdf';
const COMPLETE = {
  title: 'Sample authority — chatbot for citizen enquiries (sample)', country: 'FR', procurement_stage: 'award', tender_status: 'complete', contract_status: 'pending',
  summary: 'The sample authority awarded a contract for a chatbot that answers citizen enquiries to the sample company. The award notice does not say whether the chatbot is in use yet.',
  authority_name: 'Sample authority', supplier_name: 'Sample company', award_date: '2026-09-01', status_as_of: '2026-09-02', technology: 'natural_language', technology_basis: 'stated_by_source',
  sector: 'public_administration', value_amount: 480000, value_currency: 'EUR', value_type: 'awarded', value_source_url: NOTICE,
  oversight_clause_status: 'disclosed', oversight_clause_text: 'A staff member reviews every answer the system gives before it is sent (sample).', oversight_clause_source: CONTRACT,
  audit_clause_status: 'not_disclosed', transparency_clause_status: 'not_disclosed', data_protection_clause_status: 'not_disclosed', accountability_clause_status: 'not_disclosed',
};
const SOURCES = [
  { url: NOTICE, title: 'Award notice (sample)', publisher: 'Sample authority', source_type: 'award_notice', role: 'establishes_status', ok: true },
  { url: CONTRACT, title: 'Contract (sample)', publisher: 'Sample authority', source_type: 'contract_document', role: 'supporting', ok: true, quote: 'A staff member reviews every answer (sample).' },
];

function fetcherFor(log: { url: string; method: string; body: any }[] = []) {
  return (async (url: string, init: RequestInit) => {
    const method = (init?.method ?? 'GET').toUpperCase();
    log.push({ url, method, body: init?.body ? JSON.parse(String(init.body)) : null });
    const json = (s: string) => new Response(s, { headers: { 'content-type': 'application/json' } });
    if (url.endsWith('/robots.txt')) return new Response('not found', { status: 404 });
    if (url.startsWith('https://api.ted.europa.eu/v3/notices/search') && method === 'POST') return json(FIX('ted-search.json'));
    if (url.startsWith('https://www.contractsfinder.service.gov.uk/Published/Notices/OCDS/Search')) return json(FIX('contracts-finder-ocds.json'));
    if (url.includes('find-tender.service.gov.uk/api/1.0/ocdsReleasePackages')) return json(FIX(url.includes('FIXTURE-PAGE-2') ? 'find-a-tender-p2.json' : 'find-a-tender-p1.json'));
    if (url.startsWith('https://api.usaspending.gov/api/v2/search/spending_by_award') && method === 'POST') return json(FIX('usaspending-awards.json'));
    return new Response('no', { status: 404 });
  }) as any;
}

describe('the rules: a tender is not an award, an award is not a deployment, a supplier is not the developer', () => {
  it('the database refuses award facts on a tender, a value without currency or source, use or a developer without a source, an inferred clause', async () => {
    const { db } = await setup();
    const r = await createRecord(db, PROCUREMENT, { key: 'test:tender', fields: { title: 'Sample authority — tender for a risk-scoring tool (sample)', country: 'NL', procurement_stage: 'tender', tender_status: 'active' } }, SYSTEM);
    expect(r.id).toMatch(/^PR-[0-9A-F]{8}$/);
    const rec = (await loadRecord(db, PROCUREMENT, r.id))!;
    expect(rec.deployment_status).toBe('not_evidenced');            // by rule, never from an award
    expect(rec.oversight_clause_status).toBeNull();                 // nobody has read the documents yet
    const u = (sql: string) => db.query(`UPDATE pr_procurements SET ${sql} WHERE id = $1`, [r.id]);
    await expect(u(`supplier_name = 'Sample company'`)).rejects.toThrow(/pr_tender_is_not_award/);
    await expect(u(`award_date = '2026-01-01'`)).rejects.toThrow(/pr_tender_is_not_award/);
    await expect(u(`value_amount = 1000, value_currency = 'EUR', value_type = 'awarded', value_source_url = 'https://x.example/'`)).rejects.toThrow(/pr_tender_is_not_award/);
    await expect(u(`value_amount = 1000, value_type = 'estimated', value_source_url = 'https://x.example/'`)).rejects.toThrow(/pr_value_with_currency_and_source/);
    await expect(u(`value_amount = 1000, value_currency = 'EUR', value_type = 'estimated'`)).rejects.toThrow(/pr_value_with_currency_and_source/);
    await u(`value_amount = 1000, value_currency = 'EUR', value_type = 'estimated', value_source_url = 'https://x.example/'`);   // an estimate on a tender is fine
    await expect(u(`deployment_status = 'evidenced'`)).rejects.toThrow(/pr_award_is_not_deployment/);
    await expect(u(`model_developer_name = 'Sample model lab'`)).rejects.toThrow(/pr_supplier_is_not_developer/);
    await expect(u(`audit_clause_text = 'Audits are allowed.'`)).rejects.toThrow(/pr_clauses_never_inferred/);
    await expect(u(`audit_clause_status = 'not_disclosed', audit_clause_text = 'Audits are allowed.'`)).rejects.toThrow(/pr_clauses_never_inferred/);
    await expect(u(`audit_clause_status = 'disclosed', audit_clause_text = 'Audits are allowed.'`)).rejects.toThrow(/pr_clauses_never_inferred/);   // no source
    await u(`audit_clause_status = 'disclosed', audit_clause_text = 'Audits are allowed.', audit_clause_source = 'https://x.example/c.pdf'`);
  });

  it('the checklist blocks the same things for a person and warns about a keyword-rule technology and "deployed" wording', async () => {
    const { db } = await setup();
    const p = await person(db);
    const r = await createRecord(db, PROCUREMENT, { key: 'test:ck', fields: { ...COMPLETE, value_source_url: 'https://elsewhere.example/v' }, sources: SOURCES }, SYSTEM);
    let items = checklist(PROCUREMENT, (await loadRecord(db, PROCUREMENT, r.id))!);
    expect(items.find((x) => x.id === 'value_source')).toMatchObject({ ok: false, blocking: true });   // the value's source is not among the record's sources
    expect(items.find((x) => x.id === 'stage_source')).toMatchObject({ ok: true });
    expect(items.find((x) => x.id === 'clause_oversight')).toMatchObject({ ok: true });
    expect(items.find((x) => x.id === 'notes')!.text).toMatch(/An award is not a deployment/);
    await updateRecord(db, PROCUREMENT, r.id, { fields: { value_source_url: NOTICE, technology_basis: 'keyword_rule', summary: `${COMPLETE.summary} The authority deployed it in May.`,
      model_developer_name: 'Sample model lab', model_developer_source_url: 'https://lab.example/press' } }, p);
    items = checklist(PROCUREMENT, (await loadRecord(db, PROCUREMENT, r.id))!);
    expect(items.find((x) => x.id === 'value_source')).toMatchObject({ ok: true });
    expect(items.find((x) => x.id === 'developer_rule')).toMatchObject({ ok: false });       // its own source must be cited on the record
    expect(items.find((x) => x.id === 'technology_rule')).toMatchObject({ ok: false, warn: true });
    expect(items.find((x) => x.id === 'wording')).toMatchObject({ ok: false, warn: true });
    // a tender with award facts cannot even be written (database), and the stage of an award needs an award source
    const t = await createRecord(db, PROCUREMENT, { key: 'test:t2', fields: { title: 'Tender (sample)', procurement_stage: 'tender' }, sources: [{ url: 'https://portal.example/cn/1', source_type: 'tender_notice', role: 'establishes_status' }] }, SYSTEM);
    await expect(updateRecord(db, PROCUREMENT, t.id, { fields: { supplier_name: 'Sample company' } }, p)).rejects.toThrow(/pr_tender_is_not_award/);
    await updateRecord(db, PROCUREMENT, t.id, { fields: { procurement_stage: 'award' } }, p);
    expect(checklist(PROCUREMENT, (await loadRecord(db, PROCUREMENT, t.id))!).find((x) => x.id === 'stage_source')).toMatchObject({ ok: false });   // a contract notice does not show an award
  });
});

describe('selection rules (deterministic, several languages, no AI)', () => {
  it('selects strong terms alone, weak terms only with an IT or research code, and short abbreviations only in capitals', () => {
    expect(selectNotice({ title: 'Solution d’intelligence artificielle pour la justice' }).selected).toBe(true);
    expect(selectNotice({ title: 'Einführung Künstlicher Intelligenz in der Verwaltung' }).selected).toBe(true);
    expect(selectNotice({ title: 'Plataforma de inteligencia artificial', codes: [] }).strong).toContain('inteligencia artificial');
    expect(selectNotice({ title: 'Algorithm for timetable planning' }).selected).toBe(false);                    // weak, no code
    expect(selectNotice({ title: 'Algorithm for timetable planning', codes: ['CPV:72212000'] }).selected).toBe(true);
    expect(selectNotice({ title: 'Support AI programme', codes: ['CPV:79400000'] }).selected).toBe(false);       // weak term, code outside IT/research
    expect(selectNotice({ title: 'Ai characterisation tools for data centres', codes: ['CPV:72000000'] }).selected).toBe(false);   // "Ai" is not "AI"
    expect(selectNotice({ title: 'First aid training', codes: ['CPV:72000000'] }).selected).toBe(false);
    expect(selectNotice({ title: 'Building renovation' }).basis).toBe('not selected');
    const q = tedQuery(STRONG_TERMS, new Date('2026-11-10'));
    expect(q).toContain('FT~"artificial intelligence"');
    expect(q).toContain('FT~"künstliche Intelligenz"');
    expect(q).not.toContain('FT~"LLM"');
    expect(q).toMatch(/publication-date>=20261110$/);
  });
});

describe('sources and collection through the connector interface (saved sample responses)', () => {
  it('registers free public sources only: four collected, SAM.gov included but off without the key, Rwanda and the unlicensed publishers included, paid ones not collected', async () => {
    const { db } = await setup();
    await syncRegistry(db);
    const l = await linkProcurementSources(db);
    expect(l.missing).toEqual([]);
    const rows = (await db.query<any>(`SELECT s.id, s.access, s.enabled, s.collection, s.auth_secret_name, s.licence, s.terms_note, s.access_note, l.collect FROM obs_dataset_sources l JOIN src_sources s ON s.id = l.source_id WHERE l.dataset = 'procurement' ORDER BY s.id`)).rows;
    expect(rows.filter((r) => r.collect).map((r) => r.id)).toEqual(['eu-ted-search-api', 'gb-contracts-finder-ocds', 'gb-find-a-tender-ocds', 'us-sam-opportunities-api', 'us-usaspending-awards-api']);
    expect(rows.find((r) => r.id === 'us-sam-opportunities-api')).toMatchObject({ access: 'free_registration', enabled: true, collect: true,
      access_note: expect.stringMatching(/^included — switches on when the owner stores the api\.data\.gov key in the configuration centre/) });
    expect(rows.find((r) => r.id === 'int-commercial-tender-databases')).toMatchObject({ access: 'not_collected_paid', collect: false });
    // Owner decisions of 18 Nov 2026 (evening): Rwanda with its own licence; Prozorro, Kenya, Croatia with "licence not stated"
    expect(rows.find((r) => r.id === 'rw-rppa-ocds')).toMatchObject({ access: 'public', licence: 'CC-BY-NC-SA-4.0', collect: false, collection: 'manual' });
    for (const id of ['ua-prozorro-ocds', 'ke-ppra-ocds', 'hr-narodne-novine-ocds'])
      expect(rows.find((r) => r.id === id)).toMatchObject({ access: 'public', licence: null, collection: 'manual', terms_note: expect.stringMatching(/^Licence not stated by the publisher/) });
    expect(rows.filter((r) => r.access.startsWith('not_collected')).map((r) => r.id)).toEqual(['au-austender-ocds', 'int-commercial-tender-databases']);
    expect(rows.filter((r) => r.collect && r.id !== 'us-sam-opportunities-api').every((r) => r.access === 'public' && r.enabled)).toBe(true);
    // SAM.gov: nothing is requested without the key, and the schedule leaves it out
    const log: { url: string; method: string; body: any }[] = [];
    await expect(collectForProcurement(db, 'us-sam-opportunities-api', { fetcher: fetcherFor(log), env: {} })).rejects.toThrow(/switched off until the owner stores the api\.data\.gov key/);
    expect(log).toEqual([]);
    const s = await scheduleProcurementCollection(db, { all: true, env: {} });
    expect(s.waiting_for_key).toEqual(['us-sam-opportunities-api']);
    await expect(collectForProcurement(db, 'int-commercial-tender-databases', { fetcher: fetcherFor() })).rejects.toThrow();
  });

  it('SAM.gov switches on with the key: from the configuration centre (resolveSecret), the environment winning; the key travels in a header, never in a stored address', async () => {
    const { db, cfg } = await setup({ CONFIG_SECRETS_KEY: `1:${Buffer.alloc(32, 7).toString('base64')}` });
    await syncRegistry(db);
    await linkProcurementSources(db);
    const log: { url: string; method: string; body: any; key?: string | null }[] = [];
    const f = (async (url: string, init: RequestInit) => {
      if (url.endsWith('/robots.txt')) return new Response('not found', { status: 404 });
      log.push({ url, method: 'GET', body: null, key: new Headers(init?.headers).get('x-api-key') });
      if (url.startsWith('https://api.sam.gov/opportunities/v2/search')) return new Response(FIX('sam-opportunities.json'), { headers: { 'content-type': 'application/json' } });
      return new Response('no', { status: 404 });
    }) as any;
    // the configuration centre's stored key (encrypted; resolveSecret decrypts it server-side)
    await setSecret(db, cfg, 'api_data_gov_key', 'stored-sample-key-0001', { id: null, name: 'test' });
    const r = await collectForProcurement(db, 'us-sam-opportunities-api', { fetcher: f, now: NOW, cfg, env: {} });
    expect(r).toMatchObject({ ok: true, items: 3, selected: 2, not_selected: 1, created: 2, failed: [] });
    expect(log.every((x) => x.key === 'stored-sample-key-0001')).toBe(true);
    expect(log[0]!.url).toMatch(/postedFrom=11%2F10%2F2026&postedTo=11%2F18%2F2026&title=artificial\+intelligence/);
    expect(log.some((x) => x.url.includes('stored-sample-key'))).toBe(false);
    const leaked = (await db.query(`SELECT 1 FROM doc_documents WHERE url LIKE '%sample-key%' UNION ALL SELECT 1 FROM src_attempts WHERE coalesce(url, '') || coalesce(message, '') LIKE '%sample-key%'`)).rows;
    expect(leaked).toEqual([]);
    const recs = (await db.query<any>(`SELECT x.* FROM obs_records o JOIN pr_procurements x ON x.id = o.id WHERE o.origin = 'collector:us-sam-opportunities-api' ORDER BY x.notice_id`)).rows;
    expect(recs[0]).toMatchObject({ procurement_stage: 'award', supplier_name: 'Sample Analytics LLC', value_currency: 'USD', value_type: 'awarded', award_date: '2026-11-10', authority_name: 'SAMPLE DEPARTMENT', contract_id: 'SAMPLE-AWARD-0001' });
    expect(recs[1]).toMatchObject({ procurement_stage: 'tender', supplier_name: null, award_date: null, tender_deadline: '2026-12-15' });
    // the environment wins over a stored key
    log.length = 0;
    await collectForProcurement(db, 'us-sam-opportunities-api', { fetcher: f, now: NOW, cfg, env: { API_DATA_GOV_KEY: 'env-sample-key-0002' } });
    expect(log.length).toBeGreaterThan(0);
    expect(log.every((x) => x.key === 'env-sample-key-0002')).toBe(true);
    expect((await scheduleProcurementCollection(db, { all: true, cfg, env: {} })).waiting_for_key).toEqual([]);
  });

  it('TED, Contracts Finder, Find a Tender (two pages) and USAspending: selected notices become candidates with only what the notice states; once per notice', async () => {
    const { db } = await setup();
    await syncRegistry(db);
    await linkProcurementSources(db);
    const log: { url: string; method: string; body: any }[] = [];
    const f = fetcherFor(log);
    const ted = await collectForProcurement(db, 'eu-ted-search-api', { fetcher: f, now: NOW });
    expect(ted).toMatchObject({ ok: true, items: 12, selected: 3, not_selected: 9, created: 3, failed: [] });
    const post = log.find((x) => x.method === 'POST' && x.url.includes('api.ted.europa.eu'))!;
    expect(post.body).toMatchObject({ page: 1, limit: 100, scope: 'ALL', paginationMode: 'PAGE_NUMBER' });
    expect(post.body.query).toMatch(/publication-date>=20261110$/);
    const cf = await collectForProcurement(db, 'gb-contracts-finder-ocds', { fetcher: f, now: NOW });
    expect(cf).toMatchObject({ ok: true, items: 3, selected: 1, created: 1 });
    expect(log.find((x) => x.url.includes('contractsfinder') && !x.url.endsWith('robots.txt'))!.url).toMatch(/publishedFrom=2026-11-10T00%3A00%3A00.*publishedTo=2026-11-19/);
    const fts = await collectForProcurement(db, 'gb-find-a-tender-ocds', { fetcher: f, now: NOW });
    expect(fts).toMatchObject({ ok: true, items: 4, selected: 1, created: 1 });
    expect(log.filter((x) => x.url.includes('find-tender') && !x.url.endsWith('robots.txt')).length).toBe(2);   // links.next followed
    const usa = await collectForProcurement(db, 'us-usaspending-awards-api', { fetcher: f, now: NOW });
    expect(usa).toMatchObject({ ok: true, items: 3, selected: 3, created: 3 });

    const recs = (await db.query<any>(`SELECT o.id, o.title, o.state, o.created_by_kind, o.country, o.origin, x.* FROM obs_records o JOIN pr_procurements x ON x.id = o.id ORDER BY o.origin, o.title`)).rows;
    expect(recs).toHaveLength(8);
    expect(recs.every((r) => r.state === 'candidate' && r.created_by_kind === 'system')).toBe(true);
    expect(recs.every((r) => r.deployment_status === 'not_evidenced' && r.model_developer_name == null && r.sector == null)).toBe(true);
    for (const c of ['oversight', 'audit', 'transparency', 'data_protection', 'accountability']) expect(recs.every((r) => r[`${c}_clause_status`] == null && r[`${c}_clause_text`] == null)).toBe(true);
    // TED: a contract notice is a tender (no supplier; estimated value at most); a contract award notice an award
    const fr = recs.find((r) => r.notice_id === '761041-2026');
    expect(fr).toMatchObject({ procurement_stage: 'tender', country: 'FR', supplier_name: null, award_date: null, technology: null });
    const ie = recs.find((r) => r.notice_id === '764111-2026');
    expect(ie).toMatchObject({ procurement_stage: 'award', country: 'IE', supplier_name: 'PEI', value_currency: 'EUR', value_type: 'awarded', value_source_url: 'https://ted.europa.eu/en/notice/-/detail/764111-2026' });
    expect(Number(ie.value_amount)).toBe(1217428);
    expect(ie.award_date).toBeNull();                         // the publication date is not the award date
    // Find a Tender: an AI-assisted service under a framework call-off
    const gb = recs.find((r) => r.procurement_id === 'ocds-h6vhtk-07b8a4');
    expect(gb).toMatchObject({ procurement_stage: 'contract', supplier_name: 'INTRINSIC AI LTD', authority_name: 'Strategic Investment Board (SIB)', procuring_org_name: 'CPD - Supplies and Services Division',
      procurement_method: 'framework_call_off', award_date: '2026-11-10', value_currency: 'GBP', country: 'GB' });
    expect(gb.renewal_options).toMatch(/extend the initial 2-year term/);
    expect(gb.selection_basis).toMatch(/AI-assisted/);
    // Contracts Finder: a weak term with an IT code
    expect(recs.find((r) => r.title === 'Procurement Resources to Support AI programme').selection_basis).toMatch(/weak term\(s\): AI with IT\/research code/);
    // USAspending: an amount obligated, never an estimate or a deployment
    const us = recs.filter((r) => r.country === 'US');
    expect(us.every((r) => r.value_type === 'obligated' && r.value_currency === 'USD' && r.procurement_stage === 'contract')).toBe(true);
    expect(us.find((r) => r.supplier_name === 'BOOZ ALLEN HAMILTON INC').classification_codes).toEqual(['NAICS:541611', 'PSC:R499']);
    // the notice is the source that establishes the stage; no contact details anywhere
    const src = (await db.query<any>(`SELECT role, source_type, document_id FROM obs_sources WHERE record_id = $1`, [gb.id])).rows;
    expect(src).toEqual([expect.objectContaining({ role: 'establishes_status', source_type: 'award_notice' })]);
    expect(JSON.stringify(recs)).not.toMatch(/@|contactPoint|telephone/);
    // the API responses were stored as documents of their sources
    expect((await db.query(`SELECT 1 FROM doc_versions v JOIN doc_documents d ON d.id = v.document_id WHERE d.url LIKE 'https://api.ted.europa.eu/v3/notices/search%'`)).rows.length).toBeGreaterThan(0);
    // owner decision B7 (24 Nov 2026): procurement responses are kept as metadata and checksum only, never a copy
    expect((await db.query<any>(`SELECT DISTINCT v.storage_policy FROM doc_versions v JOIN doc_documents d ON d.id = v.document_id JOIN src_sources s ON s.id = d.source_id WHERE s.datasets @> ARRAY['procurement']`)).rows)
      .toEqual([{ storage_policy: 'metadata_only' }]);
    // a second run creates nothing new
    expect(await collectForProcurement(db, 'eu-ted-search-api', { fetcher: f, now: NOW })).toMatchObject({ created: 0, existing: 3 });
    expect(await collectForProcurement(db, 'gb-find-a-tender-ocds', { fetcher: f, now: NOW })).toMatchObject({ created: 0, existing: 1 });
    // the shared layers: review queue, versions, quality report; candidates never in the search index
    // the database is retired (migration 256): its candidates are not review tasks while it is retired; listed again once it returns
    expect((await syncReview(db)).stats.observatory_procurement).toMatchObject({ open: 0 });
    await db.query(`UPDATE ds_datasets SET status = 'in_development' WHERE id = 'procurement'`);
    expect((await syncReview(db)).stats.observatory_procurement).toMatchObject({ open: 8 });
    await db.query(`UPDATE ds_datasets SET status = 'retired' WHERE id = 'procurement'`);
    expect((await syncVersions(db)).reconciliation.every((r) => r.ok)).toBe(true);
    expect((await runQualityReport(db)).stats.pr_procurements.records).toBe(8);
    expect((await db.query(`SELECT 1 FROM search_documents WHERE doc_type = 'procurement'`)).rows.length).toBe(0);
    // the daily job queues only sources that are due: all four were just collected
    expect(await scheduleProcurementCollection(db)).toMatchObject({ sources: 0 });
    expect((await scheduleProcurementCollection(db, { all: true })).sources).toBe(4);
  });
});

describe('relationships: proposed through shared entities and names, never confirmed automatically', () => {
  it('proposes procurement → Algorithm Register entry only with the same authority entity and a supplier or system name match', async () => {
    const { db } = await setup();
    const auth = 'E-AUTH-00000000A1', dev = 'E-ORG-00000000B2';
    await db.query(`INSERT INTO ent_entities (id, type, name, country, origin, created_by) VALUES ($1,'AUTH','Sample city','NL','admin','test'), ($2,'ORG','Sample vendor','NL','admin','test')`, [auth, dev]);
    await db.query(`INSERT INTO algo_snapshots (id, kind, data_as_of) VALUES ('s1','baseline', now())`);
    await db.query(`INSERT INTO algo_sources (id, name, owner, kind, url, ingested, refresh_mode) VALUES ('nl-reg','Sample register','Sample government','official_register','https://register.example.org',true,'automatic')`);
    const snap = 's1', src = 'nl-reg';
    for (const [id, name, developer] of [['ALG-T1', 'Parking chatbot', 'Sample vendor'], ['ALG-T2', 'Welfare risk model', 'Another vendor']])
      await db.query(`INSERT INTO algo_systems (id, kind, source_id, source_record_id, entry_url, retrieved_at, jurisdiction, level, public_body, name_original, developer, first_seen, last_seen)
        VALUES ($1,'system',$2,$1,'https://register.example/' || $1, now(),'NL','municipal','Sample city',$3,$4,$5,$5)`, [id, src, name, developer, snap]);
    await db.query(`INSERT INTO ent_mentions (entity_id, subject_type, subject_id, field, ordinal, raw_value, name, role, match, confidence) VALUES
      ($1,'algo_systems','ALG-T1','public_body',0,'Sample city','Sample city','public_body','same_name','medium'), ($1,'algo_systems','ALG-T2','public_body',0,'Sample city','Sample city','public_body','same_name','medium'),
      ($2,'algo_systems','ALG-T1','developer',0,'Sample vendor','Sample vendor','developer','same_name','low')`, [auth, dev]);
    const mk = (key: string, f: Record<string, unknown>) => createRecord(db, PROCUREMENT, { key, fields: { country: 'NL', procurement_stage: 'award', ...f }, seedMatch: { authority_entity_id: 'same_name' } }, SYSTEM);
    const a = await mk('t:a', { title: 'Chatbot contract (sample)', authority_name: 'Sample city', authority_entity_id: auth, supplier_name: 'Sample Vendor' });
    const b = await mk('t:b', { title: 'Same authority, other supplier (sample)', authority_name: 'Sample city', authority_entity_id: auth, supplier_name: 'Unrelated company' });   // one signal only
    const c = await mk('t:c', { title: 'Named system, no authority entity (sample)', authority_name: 'Sample city', ai_system_name: 'Welfare risk model' });
    const d = await mk('t:d', { title: 'Named system (sample)', authority_name: 'Sample city', authority_entity_id: auth, ai_system_name: 'welfare risk model' });
    const r = await prepareProcurement(db);
    expect(r.links.systems).toMatchObject({ proposed: 2 });
    expect(r.links.assessments).toMatchObject({ candidates: 0, proposed: 0 });   // the Impact Assessment Registry has no records yet
    const links = (await db.query<any>(`SELECT record_id, target_id, basis, state, note FROM obs_links ORDER BY record_id`)).rows;
    expect(links.map((l) => [l.record_id, l.target_id, l.state, l.basis]).sort()).toEqual([[a.id, 'ALG-T1', 'proposed', 'shared_entity_and_name'], [d.id, 'ALG-T2', 'proposed', 'shared_entity_and_name']].sort());
    expect(links.find((l) => l.record_id === a.id).note).toMatch(/supplier is the entry’s developer/);
    expect([b.id, c.id].some((id) => links.some((l) => l.record_id === id))).toBe(false);
    expect((await prepareProcurement(db)).links.systems.proposed).toBe(0);   // idempotent
    // a system step cannot confirm (coerced to proposed), and the database refuses a confirmed link without its person
    await expect(db.query(`UPDATE obs_links SET state = 'confirmed' WHERE record_id = $1`, [a.id])).rejects.toThrow(/obs_links_confirmed_by_a_person/);
    const trail = (await db.query<any>(`SELECT action, actor_kind FROM obs_history WHERE record_id = $1 ORDER BY id`, [a.id])).rows;
    expect(trail.at(-1)).toEqual({ action: 'link_proposed', actor_kind: 'system' });
    // a person confirms it in the editor
    const p = await person(db);
    const rec = (await loadRecord(db, PROCUREMENT, a.id))!;
    await updateRecord(db, PROCUREMENT, a.id, { links: rec.links.map((l) => ({ ...l, state: 'confirmed' })) }, p);
    expect((await db.query<any>(`SELECT state, confirmed_by FROM obs_links WHERE record_id = $1`, [a.id])).rows[0]).toEqual({ state: 'confirmed', confirmed_by: 'Test person' });
  });
});

// Migration 256 (owner, 24 Nov 2026): the database is removed from the public platform (retired, not public) and its code
// is kept dormant. These tests switch it back on, as the rollback of migration 256 would, to keep the dormant public API tested.
const restoreListing = (db: any) => db.query(`UPDATE ds_datasets SET status = 'in_development', public = true WHERE id = 'procurement'`);

describe('the publication rule and the listed public API', () => {
  it('a system cannot publish; a person publishes from review; the public API shows the rules, related records only when confirmed; listed; exports behind the reader gate', async () => {
    const ctx = await setup();
    // removed (migration 256): not listed, every public route 404
    expect((await ctx.call('GET', '/v1/procurement/meta')).status).toBe(404);
    expect(((await (await ctx.call('GET', '/v1/datasets')).json()) as any).items.map((d: any) => d.id)).not.toContain('procurement');
    await restoreListing(ctx.db);
    const r = await createRecord(ctx.db, PROCUREMENT, { key: 'test:pub', fields: COMPLETE, sources: SOURCES }, SYSTEM);
    await expect(publishRecord(ctx.db, PROCUREMENT, r.id, SYSTEM)).rejects.toMatchObject({ code: 'person_required' });
    await expect(ctx.db.query(`UPDATE obs_records SET state = 'published', published_at = now() WHERE id = $1`, [r.id])).rejects.toThrow(/obs_published_by_a_person/);
    const analyst = await staffCaller(ctx, 'analyst');
    const advisor = await staffCaller(ctx, 'advisor');
    expect((await advisor('GET', '/observatories/procurement/records')).status).toBe(403);
    expect((await ctx.call('GET', `/v1/procurement/records/${r.id}`)).status).toBe(404);
    const bad = await analyst('PUT', `/observatories/procurement/records/${r.id}`, { fields: { procurement_stage: 'tender' } });   // the award facts would stay: refused with the rule in words
    expect(bad.status).toBe(400);
    expect(((await bad.json()) as any).message).toMatch(/A tender is not an award/);
    expect((await analyst('POST', `/observatories/procurement/records/${r.id}/submit`, {})).status).toBe(200);
    const ok = await analyst('POST', `/observatories/procurement/records/${r.id}/publish`, { acknowledge: true });
    expect(ok.status).toBe(200);
    const body = await (await ctx.call('GET', `/v1/procurement/records/${r.id}`)).json() as any;
    expect(body).toMatchObject({ id: r.id, procurement_stage: 'award', supplier_name: 'Sample company', value_amount: 480000, value_type: 'awarded', deployment_status: 'not_evidenced',
      labels: { procurement_stage: 'Award', deployment_status: 'Use not evidenced', audit_clause_status: 'Not disclosed' } });
    expect(body.definitions.deployment_status).toMatch(/An award or a contract is not a deployment/);
    expect(body.selection_basis).toBeUndefined();
    expect(body.review_note).toBeUndefined();
    const list = await (await ctx.call('GET', '/v1/procurement/records?procurement_stage=award')).json() as any;
    expect(list.total).toBe(1);
    expect(list.facets.deployment_status.find((x: any) => x.code === 'not_evidenced').n).toBe(1);
    expect((await ctx.call('GET', '/v1/procurement/records?procurement_stage=deployed')).status).toBe(400);
    const meta = await (await ctx.call('GET', '/v1/procurement/meta')).json() as any;
    expect(meta.wording).toBe('approved');   // owner's instruction of 18 Nov 2026, evening
    const m = await (await ctx.call('GET', '/v1/procurement/methodology')).json() as any;
    expect(JSON.stringify(m)).toMatch(/A tender is not an award/);
    // listed (migration 110): in /v1/datasets; every export behind the reader account, with a licence per record
    expect(((await (await ctx.call('GET', '/v1/datasets')).json()) as any).items.map((d: any) => d.id)).toContain('procurement');
    for (const f of ['csv', 'xlsx', 'json']) expect((await ctx.callAnon('GET', `/v1/procurement/export.${f}`)).status).toBe(401);
    const csv = await (await ctx.call('GET', '/v1/procurement/export.csv')).text();
    expect(csv).toContain(r.id);
    expect(csv.split('\r\n')[0]).toContain('Licence of aipolicy\'s work,Licence of the source content');
    expect(csv).toContain('CC BY 4.0,the source\'s own terms');
    const json = await (await ctx.call('GET', '/v1/procurement/export.json')).json() as any;
    expect(json).toMatchObject({ dataset: 'procurement', total: 1, licence: { id: 'CC-BY-4.0' } });
    expect(json.records[0]).toMatchObject({ id: r.id, licence: 'CC BY 4.0', source_licence: 'the source\'s own terms' });
    expect((await ctx.db.query(`SELECT format FROM reader_downloads WHERE database = 'procurement' ORDER BY format`)).rows.map((x: any) => x.format)).toEqual(['csv', 'json']);
    expect((await ctx.db.query(`SELECT doc_id FROM search_documents WHERE doc_type = 'procurement'`)).rows).toEqual([{ doc_id: r.id }]);
    expect((await syncSearch(ctx.db)).reconciliation.every((x) => x.ok)).toBe(true);
    // the rollback switch
    await ctx.db.query(`UPDATE ds_datasets SET status = 'planned', public = false WHERE id = 'procurement'`);
    expect((await ctx.call('GET', '/v1/procurement/meta')).status).toBe(404);
  });

  it('third-party content keeps its own licence per record and in downloads: Rwanda CC BY-NC-SA, "licence not stated by the publisher" for Prozorro', async () => {
    const ctx = await setup();
    await restoreListing(ctx.db);
    await syncRegistry(ctx.db);
    const p = await person(ctx.db);
    const recs: string[] = [];
    for (const [key, src, url] of [['test:rw', 'rw-rppa-ocds', 'https://data.open-contracting.org/en/publication/145#sample'], ['test:ua', 'ua-prozorro-ocds', 'https://data.open-contracting.org/en/publication/154#sample']] as const) {
      const r = await createRecord(ctx.db, PROCUREMENT, { key, fields: { ...COMPLETE, title: `${COMPLETE.title} ${key}`, value_source_url: url },
        sources: [{ ...SOURCES[0]!, url, source_id: src } as any, SOURCES[1]!] }, p);
      await ctx.db.query(`UPDATE obs_records SET state = 'in_review' WHERE id = $1`, [r.id]);
      await publishRecord(ctx.db, PROCUREMENT, r.id, p, { acknowledge: true });
      recs.push(r.id);
    }
    const rw = await (await ctx.call('GET', `/v1/procurement/records/${recs[0]}`)).json() as any;
    expect(rw.sources.map((s: any) => s.licence)).toEqual(['CC-BY-NC-SA-4.0', 'the source\'s own terms']);
    const ua = await (await ctx.call('GET', `/v1/procurement/records/${recs[1]}`)).json() as any;
    expect(ua.sources[0].licence).toBe('licence not stated by the publisher');
    const json = await (await ctx.call('GET', '/v1/procurement/export.json')).json() as any;
    const by = Object.fromEntries(json.records.map((x: any) => [x.id, x]));
    expect(by[recs[0]!]).toMatchObject({ licence: 'CC BY 4.0', source_licence: 'CC-BY-NC-SA-4.0; the source\'s own terms' });
    expect(by[recs[1]!].source_licence).toBe('licence not stated by the publisher; the source\'s own terms');
  });
});
