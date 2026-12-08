// M3.0 observatory scaffold, proved by M3.1–M3.4 (AI Regulatory Enforcement & Litigation Tracker).
// The rules under test: an investigation is never a finding (code, checklist, database); nothing is public without a
// person's approval (system actors and the database refuse it); candidates from our own data and from collection go to
// review; the public API, exports (reader gate), search index, versions, review list, data quality and verification
// dimensions all follow the publication state. No network: fake fetchers.
import { describe, expect, it } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import type { Db } from '../src/db.js';
import { ENFORCEMENT, seedFromIncidentMap, seedFromLawDatabase, collectForTracker, linkTrackerSources } from '../src/modules/datasets/enforcement/index.js';
import { createRecord, publishRecord, updateRecord, ObservatoryError, checklist, loadRecord, type Actor } from '../src/modules/observatory/store.js';
import { syncReview } from '../src/modules/review/sync.js';
import { syncVersions } from '../src/modules/publishing/versions.js';
import { syncSearch } from '../src/modules/search/sync.js';
import { runQualityReport } from '../src/jobs/quality-report.js';
import { syncEntities } from '../src/modules/entities/sync.js';
import { syncVerification } from '../src/modules/evidence/verification.js';

process.env.CRAWL_HOST_GAP_MS = '0';
const SYSTEM: Actor = { name: 'test collector', kind: 'system' };

async function person(db: Db, role = 'analyst'): Promise<Actor> {
  const id = (await db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,$3,'x',false) RETURNING id`,
    [`p-${Math.random().toString(16).slice(2)}@staff.test`, 'Test person', role])).rows[0]!.id;
  return { name: 'Test person', kind: 'person', staffId: id };
}
const COMPLETE = {
  title: 'Sample authority — Sample company (automated credit scoring)', country: 'FR', action_type: 'regulatory', procedural_status: 'final_decision', finding: 'violation',
  summary: 'The sample authority decided that the sample company used an automated credit scoring system without the safeguards the law requires, and ordered it to change the process within three months.',
  authority_name: 'Sample authority', respondent_name: 'Sample company', alleged_violation: 'Automated decisions without human review (sample).', decided_on: '2026-05-04', opened_on: '2025-02',
  status_as_of: '2026-06-01', outcome: 'Order to comply and a fine (sample).', sanction_type: 'fine', sanction_amount: 250000, sanction_currency: 'EUR', appeal_status: 'none_known', final_status: 'final',
  official_decision_url: 'https://authority.example/decisions/1', case_reference: 'Decision 2026/17 (sample)',
};
const SOURCES = [{ url: 'https://authority.example/decisions/1', title: 'Decision 1 (sample)', publisher: 'Sample authority', source_type: 'official_decision', role: 'official_decision', quote: 'The company shall …', ok: true }];

describe('the rule: an investigation is never a finding of wrongdoing', () => {
  it('derives "no finding" for an investigation, refuses a finding or a sanction in the database, and warns about wording', async () => {
    const { db } = await setup();
    const r = await createRecord(db, ENFORCEMENT, { key: 'test:inv', fields: { title: 'Sample authority opens an investigation into Sample company', country: 'DE', procedural_status: 'investigation', finding: 'violation' } }, SYSTEM);
    const rec = (await loadRecord(db, ENFORCEMENT, r.id))!;
    expect(rec.finding).toBe('none');           // normalised by rule
    expect(rec.final_status).toBe('pending');
    expect(r.id).toMatch(/^EN-[0-9A-F]{8}$/);
    await expect(db.query(`UPDATE enf_actions SET finding = 'violation' WHERE id = $1`, [r.id])).rejects.toThrow(/enf_no_finding_without_decision/);
    await expect(db.query(`UPDATE enf_actions SET sanction_amount = 1000, sanction_currency = 'EUR' WHERE id = $1`, [r.id])).rejects.toThrow(/enf_sanction_only_when_decided/);
    const p = await person(db);
    await updateRecord(db, ENFORCEMENT, r.id, { fields: { summary: 'Sample company was fined and violated the law, the sample authority says, in an investigation it opened this year about scoring.' } }, p);
    const items = checklist(ENFORCEMENT, (await loadRecord(db, ENFORCEMENT, r.id))!);
    expect(items.find((x) => x.id === 'wording')).toMatchObject({ ok: false, warn: true });
    expect(items.find((x) => x.id === 'not_a_finding')).toMatchObject({ ok: true });
    expect(items.find((x) => x.id === 'required')!.text).toMatch(/Position of the respondent/);   // required while nothing is final
  });
});

describe('the publication rule: a person, never a system', () => {
  it('refuses publication by a system actor, without review, with open blocking items; the database refuses a published row without a person', async () => {
    const { db } = await setup();
    const r = await createRecord(db, ENFORCEMENT, { key: 'test:pub', fields: { ...COMPLETE }, sources: SOURCES }, SYSTEM);
    await expect(publishRecord(db, ENFORCEMENT, r.id, SYSTEM)).rejects.toMatchObject({ code: 'person_required' });
    const p = await person(db);
    await expect(publishRecord(db, ENFORCEMENT, r.id, p)).rejects.toMatchObject({ code: 'wrong_state' });   // candidate: not in review yet
    await expect(db.query(`UPDATE obs_records SET state = 'published', published_at = now() WHERE id = $1`, [r.id])).rejects.toThrow(/obs_published_by_a_person/);
    const blank = await createRecord(db, ENFORCEMENT, { key: 'test:blank', fields: { title: 'Incomplete' } }, SYSTEM);
    await db.query(`UPDATE obs_records SET state = 'in_review' WHERE id = $1`, [blank.id]);
    const e = await publishRecord(db, ENFORCEMENT, blank.id, p).catch((x) => x);
    expect(e).toBeInstanceOf(ObservatoryError);
    expect(e.code).toBe('checklist_open');
    expect(e.extra.open.join(' ')).toMatch(/official source/);
  });

  it('admin workflow: create, edit, submit, publish (acknowledging warnings), public API, export behind the reader gate, unpublish', async () => {
    const ctx = await setup();
    const analyst = await staffCaller(ctx, 'analyst');
    const advisor = await staffCaller(ctx, 'advisor');
    expect((await advisor('GET', '/observatories')).status).toBe(403);   // Advisory firewall
    const created = await analyst('POST', '/observatories/enforcement/records', { fields: COMPLETE, sources: SOURCES.map(({ ok: _ok, ...s }) => s) });   // not link-checked: a warning
    expect(created.status).toBe(201);
    const { id } = await created.json() as any;
    expect((await ctx.call('GET', `/v1/enforcement/records/${id}`)).status).toBe(404);   // a candidate does not exist publicly
    // the finding must agree with the status (database rule surfaced as a 400 with words)
    const badEdit = await analyst('PUT', `/observatories/enforcement/records/${id}`, { fields: { procedural_status: 'investigation', sanction_type: 'fine' } });
    expect(badEdit.status).toBe(400);
    expect(((await badEdit.json()) as any).message).toMatch(/sanction/);
    expect((await analyst('POST', `/observatories/enforcement/records/${id}/submit`, {})).status).toBe(200);
    const w = await analyst('POST', `/observatories/enforcement/records/${id}/publish`, {});
    expect(w.status).toBe(409);
    expect(((await w.json()) as any).error).toBe('warnings_unacknowledged');   // the source has not been link-checked
    const ok = await analyst('POST', `/observatories/enforcement/records/${id}/publish`, { acknowledge: true });
    expect(ok.status).toBe(200);
    const row = (await ctx.db.query<any>(`SELECT state, approved_by, approved_by_staff, published_by_staff FROM obs_records WHERE id = $1`, [id])).rows[0];
    expect(row).toMatchObject({ state: 'published', approved_by: 'Test analyst' });
    expect(row.approved_by_staff).toBeTruthy();
    const pub = await ctx.call('GET', `/v1/enforcement/records/${id}`);
    expect(pub.status).toBe(200);
    const body = await pub.json() as any;
    expect(body).toMatchObject({ id, procedural_status: 'final_decision', finding: 'violation', sanction_amount: 250000, labels: { procedural_status: 'Decision or judgment' } });
    expect(body.review_note).toBeUndefined();
    expect(body.editor_notes).toBeUndefined();
    expect(body.legal_framework_entity_ids).toBeUndefined();
    // Final audit, 26 Nov 2026: the date and year follow from the decision date, and the case number is public, once recorded.
    expect(body).toMatchObject({ date: '2026-05-04', year: 2026, case_reference: 'Decision 2026/17 (sample)' });
    // "Decision or judgment" means no pending appeal: an appeal recorded as lodged blocks publication under that status.
    const withAppeal = checklist(ENFORCEMENT, { ...(await loadRecord(ctx.db, ENFORCEMENT, id))!, appeal_status: 'lodged' });
    expect(withAppeal.find((x) => x.id === 'appeal_pending')).toMatchObject({ ok: false, blocking: true });
    expect(checklist(ENFORCEMENT, { ...(await loadRecord(ctx.db, ENFORCEMENT, id))!, appeal_status: 'lodged', procedural_status: 'under_appeal' }).some((x) => x.id === 'appeal_pending')).toBe(false);
    const list = await (await ctx.call('GET', '/v1/enforcement/records?procedural_status=final_decision')).json() as any;
    expect(list.total).toBe(1);
    expect(list.facets.procedural_status.find((f: any) => f.code === 'final_decision').n).toBe(1);
    expect((await ctx.call('GET', '/v1/enforcement/records?procedural_status=nonsense')).status).toBe(400);
    expect(((await (await ctx.call('GET', '/v1/enforcement/meta')).json()) as any).wording).toBe('approved');   // owner's instruction of 18 Nov 2026, evening
    expect((await ctx.callAnon('GET', '/v1/enforcement/export.csv')).status).toBe(401);   // free with a reader account (owner decision 4 of 8 Dec 2026)
    expect((await ctx.call('GET', '/v1/enforcement/export.csv')).status).toBe(200);
    const csv = await ctx.call('GET', '/v1/enforcement/export.csv');
    expect(csv.status).toBe(200);
    expect(await csv.text()).toContain(id);
    expect((await ctx.call('GET', '/v1/enforcement/export.xlsx')).status).toBe(200);
    const json = await (await ctx.call('GET', '/v1/enforcement/export.json')).json() as any;
    expect(json.records.find((x: any) => x.id === id)).toMatchObject({ licence: 'CC BY 4.0' });
    expect((await ctx.db.query(`SELECT database FROM reader_downloads WHERE database = 'enforcement'`)).rows.length).toBe(3);
    // search index: published only
    expect((await ctx.db.query(`SELECT doc_id FROM search_documents WHERE doc_type = 'enforcement'`)).rows).toEqual([{ doc_id: id }]);
    expect((await syncSearch(ctx.db)).reconciliation.every((r) => r.ok)).toBe(true);
    // the public /v1/search does not list observatory groups yet ([COPY])
    expect(JSON.stringify(await (await ctx.call('GET', '/v1/search?q=sample')).json())).not.toContain(id);
    // unpublish: gone from the public API and the index, listed as withdrawn internally
    expect((await analyst('POST', `/observatories/enforcement/records/${id}/unpublish`, {})).status).toBe(400);   // a reason is required
    expect((await analyst('POST', `/observatories/enforcement/records/${id}/unpublish`, { reason: 'test' })).status).toBe(200);
    expect((await ctx.call('GET', `/v1/enforcement/records/${id}`)).status).toBe(404);
    expect((await ctx.db.query(`SELECT 1 FROM search_documents WHERE doc_type = 'enforcement'`)).rows.length).toBe(0);
    const rec = await (await analyst('GET', `/observatories/enforcement/records/${id}`)).json() as any;
    expect(rec.trail.map((h: any) => h.action)).toEqual(['unpublished', 'approved_published', 'submitted', 'created']);   // the refused edit left no trace
    expect(rec.versions.versions.length).toBe(4);
    expect(rec.verification.map((v: any) => v.dimension)).toHaveLength(8);
    expect(rec.changes.map((c: any) => c.change)).toEqual(['withdrawn', 'added']);
  });

  it('a planned dataset has no public routes (the rollback switch)', async () => {
    const ctx = await setup();
    await ctx.db.query(`UPDATE ds_datasets SET status = 'planned', public = false WHERE id = 'enforcement'`);
    expect((await ctx.call('GET', '/v1/enforcement/meta')).status).toBe(404);
  });
});

describe('candidates from our own data and from collection', () => {
  it('seeds candidates from Incident Map legal actions with their official sources and a link to the case, never from reports or inquiries; idempotent', async () => {
    const { db } = await setup();
    const ins = async (id: string, status: string, srcType = 'regulator_decision') => {
      await db.query(`INSERT INTO im_cases (id, key, title, case_name, country, legal_status, state, deployer, status_source_url, status_as_of, outcome, sanction_amount, sanction_currency, subject_position, summary)
        VALUES ($1,$2,'Incident text that is not copied','Sample case ' || $1,'FR',$3,'published','Sample company','https://authority.example/' || $1,'2026-01-01','Fine (sample)',1000,'EUR','No comment (sample)','The incident summary.')`,
        [id, id.toLowerCase(), status]);
      await db.query(`INSERT INTO im_sources (case_id, position, url, title, publisher, type, quote, ok) VALUES ($1,0,'https://authority.example/' || $1,'Decision','Sample authority',$2,'A quotation',true),
        ($1,1,'https://press.example/' || $1,'Press report','Sample press','press',NULL,true)`, [id, srcType]);
    };
    await ins('IM-AAA001', 'regulator_decision');
    await ins('IM-AAA002', 'regulator_investigation_open');
    await ins('IM-AAA003', 'reported_only', 'press');
    await ins('IM-AAA004', 'official_inquiry_finding', 'official_report');
    const s1 = await seedFromIncidentMap(db);
    expect(s1).toMatchObject({ considered: 2, created: 2, existing: 0, failed: [] });
    const recs = (await db.query<any>(`SELECT o.id, o.origin_ref, o.summary, o.state, o.created_by_kind, x.procedural_status, x.finding, x.sanction_amount, x.authority_name FROM obs_records o JOIN enf_actions x ON x.id = o.id ORDER BY o.origin_ref`)).rows;
    expect(recs.map((r) => [r.origin_ref, r.procedural_status, r.finding, r.state, r.created_by_kind])).toEqual([['IM-AAA001', 'final_decision', null, 'candidate', 'system'], ['IM-AAA002', 'investigation', 'none', 'candidate', 'system']]);
    expect(recs[0].summary).toBe('');                   // the incident text is not duplicated
    expect(Number(recs[0].sanction_amount)).toBe(1000);
    expect(recs[1].sanction_amount).toBeNull();         // an investigation has no sanction
    expect(recs[0].authority_name).toBe('Sample authority');
    const src = (await db.query<any>(`SELECT url, role, source_type, document_id FROM obs_sources WHERE record_id = $1`, [recs[0].id])).rows;
    expect(src).toEqual([expect.objectContaining({ url: 'https://authority.example/IM-AAA001', role: 'establishes_status', source_type: 'official_decision' })]);   // press left out
    const link = (await db.query<any>(`SELECT target_type, target_id, basis, state, document_id FROM obs_links WHERE record_id = $1`, [recs[0].id])).rows[0];
    expect(link).toMatchObject({ target_type: 'im_cases', target_id: 'IM-AAA001', basis: 'shared_source_document', state: 'proposed' });
    expect(link.document_id).toBe(src[0].document_id);
    expect((await db.query(`SELECT 1 FROM ev_claims WHERE subject_type = 'enf_actions' AND subject_id = $1 AND quote = 'A quotation' AND superseded_at IS NULL`, [recs[0].id])).rows.length).toBe(1);
    expect(await seedFromIncidentMap(db)).toMatchObject({ created: 0, existing: 2 });
    expect(await seedFromLawDatabase(db)).toMatchObject({ considered: 0, created: 0 });
    // the shared layers follow: review list, versions, quality, entities and verification syncs leave them alone or reconcile
    const rev = await syncReview(db);
    expect(rev.stats.observatory_enforcement).toMatchObject({ open: 2 });
    expect((await syncVersions(db)).reconciliation.every((r) => r.ok)).toBe(true);
    const q = await runQualityReport(db);
    expect(q.stats.enf_actions.records).toBe(2);
    await syncEntities(db);
    await syncVerification(db);
    expect((await db.query(`SELECT count(*)::int AS n FROM ev_verification WHERE current AND subject_type = 'enf_actions'`)).rows[0]).toEqual({ n: 16 });
    expect((await db.query(`SELECT 1 FROM search_documents WHERE doc_type = 'enforcement'`)).rows.length).toBe(0);   // candidates are never indexed
  });

  it('collects a linked source through the connector interface into candidates, once per address, keyword rules applied', async () => {
    const { db } = await setup();
    await db.query(`INSERT INTO src_sources (id, name, country, category, official, authority_tier, authority_basis, origin, added_by, connector, connector_config, collection, access, enabled, datasets, institution)
      VALUES ('gb-cma-cases-api','CMA cases (test)','GB','regulator',true,1,'manual','code','test','api_json',$1::jsonb,'automatic','public',true,'{enforcement}','Competition and Markets Authority')`,
      [JSON.stringify({ url: 'https://cma.example/api/search.json', rowsPath: 'results', mapping: { url: 'link', title: 'title', published: 'public_timestamp', key: 'link' } })]);
    expect((await linkTrackerSources(db)).linked).toBe(1);
    const json = JSON.stringify({ results: [
      { title: 'Algorithmic pricing: market investigation', link: '/cma-cases/algo-pricing', public_timestamp: '2026-10-01T10:00:00Z' },
      { title: 'BT / TalkTalk merger inquiry', link: '/cma-cases/bt-talktalk', public_timestamp: '2026-10-02T10:00:00Z' },
    ] });
    const fetcher = async (url: string) => (url.endsWith('/robots.txt') ? new Response('User-agent: *\nAllow: /') : url.startsWith('https://cma.example/api/search.json') ? new Response(json, { headers: { 'content-type': 'application/json' } }) : new Response('no', { status: 404 }));
    const r1 = await collectForTracker(db, 'gb-cma-cases-api', { fetcher: fetcher as any });
    expect(r1).toMatchObject({ ok: true, items: 2, matched: 1, created: 1 });
    const c = (await db.query<any>(`SELECT o.title, o.state, o.origin, o.created_by_kind FROM obs_records o`)).rows;
    expect(c).toEqual([{ title: 'Algorithmic pricing: market investigation', state: 'candidate', origin: 'collector:gb-cma-cases-api', created_by_kind: 'system' }]);
    expect(await collectForTracker(db, 'gb-cma-cases-api', { fetcher: fetcher as any })).toMatchObject({ created: 0, existing: 1 });
    expect((await db.query(`SELECT 1 FROM doc_versions v JOIN doc_documents d ON d.id = v.document_id WHERE d.url LIKE 'https://cma.example/api/search.json%'`)).rows.length).toBeGreaterThan(0);
    await db.query(`UPDATE obs_dataset_sources SET collect = false`);
    await expect(collectForTracker(db, 'gb-cma-cases-api', { fetcher: fetcher as any })).rejects.toThrow(/read by a person/);
  });
});
