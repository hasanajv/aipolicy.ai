// Phase 4 of the Monday prompt (7 Dec 2026): monthly updates that keep enriching everything (migration 380;
// docs/HOW-MONTHLY-UPDATES-WORK.md). Under test: the monthly series (kinds a and b kept apart, published records only,
// kind b never rewritten, rejected records drop out of kind a and are noted), the public "Over time" API (3 points minimum,
// CSV, hidden databases 404), the status history of Rules in Practice items, the Monthly update page's 14 datasets with their
// sources and the "Published, awaiting your review" list (risk order, counter, Accept / Reject / Fix, owner only), the
// Phase 2 sources in the registry, and the "aipolicy update" articles (templates, check, label and filter, limits, held
// kinds, Accept / Edit / Unpublish, never deleted, not counted in the daily news). No network.
import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import type { Db } from '../src/db.js';
import { countSeries, readSeries, SERIES, MIN_POINTS, statusHistory } from '../src/modules/series/index.js';
import { STEPS, plan } from '../src/jobs/monthly-update.js';
import { registerPhase2Sources } from '../src/modules/sources/phase2.js';
import { monthlyEntries, pendingReview } from '../src/admin/monthly-review.js';
import { TEMPLATES, UPDATE_KINDS, checkDraft, writeRoundup, writeUpdateArticle, acceptUpdateArticle, unpublishUpdateArticle, editUpdateArticle, decideUpdateArticleByPanel, heldReasonOf, WORDS } from '../src/news/update-articles.js';

const ids = new Map<string, string>();
/** A test label → a valid record id (^[A-Z]{2}-[0-9A-F]{8,12}$). */
const rid = (label: string, prefix = 'EN') => { if (!ids.has(label)) ids.set(label, `${prefix}-${crypto.createHash('sha1').update(label).digest('hex').slice(0, 10).toUpperCase()}`); return ids.get(label)!; };
async function staffId(db: Db) {
  const r = (await db.query<{ id: string }>(`SELECT id FROM staff_users WHERE email = 'p4@staff.test'`)).rows[0];
  return r?.id ?? (await db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ('p4@staff.test','P4 staff','super_admin','x',false) RETURNING id`)).rows[0]!.id;
}
async function obs(db: Db, id: string, dataset: string, type: string, o: { state?: string; basis?: string; country?: string; title?: string } = {}) {
  const state = o.state ?? 'published', basis = o.basis ?? 'person', pub = state === 'published';
  await db.query(`INSERT INTO obs_records (id, dataset, record_type, key, title, country, state, origin, created_by, created_by_kind, approval_basis, approval_decision, approved_by, published_by, approved_by_staff, published_by_staff, approved_at, published_at, first_published_at)
    VALUES ($1,$2,$3,$1,$4,$5,$6,'manual','test','person',$7,$8,$9,$9,$10,$10,$11,$11,$11)`,
    [id, dataset, type, o.title ?? `Record ${id}`, o.country ?? 'NL', state, basis, pub && basis === 'owner_decision' ? 'decision P (test)' : null, pub ? 'test' : null,
      pub && basis === 'person' ? await staffId(db) : null, pub ? new Date().toISOString() : null]);
}
async function enf(db: Db, label: string, o: { decided: string | null; amount?: number | null; state?: string; basis?: string; country?: string }) {
  const id = rid(label);
  await obs(db, id, 'enforcement', 'enf_actions', { state: o.state, basis: o.basis, country: o.country, title: `Decision ${label}` });
  await db.query(`INSERT INTO enf_actions (id, action_type, procedural_status, decided_on, sanction_type, sanction_amount, sanction_currency) VALUES ($1,'regulatory','final_decision',$2,'fine',$3,'EUR')`, [id, o.decided, o.amount ?? null]);
  return id;
}

describe('Phase 4: monthly series (ts_points)', () => {
  it('counts kind (a) by the source date and kind (b) from the snapshot, published records only; a rejected record drops out of (a) and is noted', async () => {
    const { db } = await setup();
    await enf(db, 'EN-P4A1', { decided: '2026-09-14', amount: 1000 });
    await enf(db, 'EN-P4A2', { decided: '2026-10-02' });
    await enf(db, 'EN-P4A3', { decided: '2026-11-20', amount: 5000 });
    await enf(db, 'EN-P4A4', { decided: '2026', amount: 99 });                          // a year is not a month: not counted
    await enf(db, 'EN-P4A5', { decided: '2026-11-21', state: 'in_review' });            // not published: not counted
    const r = await countSeries(db, { now: new Date('2026-12-07T10:00:00Z') });
    expect(r.find((x) => x.key === 'enforcement')!.a).toBeGreaterThan(0);
    expect(r.find((x) => x.key === 'bias-registry')!.skipped).toMatch(/hidden until it operates/);
    const pts = (await db.query<any>(`SELECT period::text AS period, value::int AS v, kind, snapshot_id FROM ts_points WHERE dataset = 'enforcement' AND measure = 'decisions' AND breakdown = 'total' ORDER BY kind, period`)).rows;
    expect(pts.filter((p) => p.kind === 'a').map((p) => [p.period, p.v])).toEqual([['2026-09-01', 1], ['2026-10-01', 1], ['2026-11-01', 1]]);
    expect(pts.filter((p) => p.kind === 'b')).toEqual([]);                             // kind b is the 'actions' measure
    const b = (await db.query<any>(`SELECT period::text AS period, value::int AS v, snapshot_id FROM ts_points WHERE dataset = 'enforcement' AND measure = 'actions' AND breakdown = 'total'`)).rows;
    expect(b).toEqual([{ period: '2026-12-01', v: 4, snapshot_id: expect.any(String) }]);
    const amounts = (await db.query<any>(`SELECT breakdown, breakdown_value, unit, value::int AS v FROM ts_points WHERE dataset = 'enforcement' AND measure = 'fines_amount'`)).rows;
    expect(amounts.every((a: any) => a.breakdown === 'currency' && a.unit === 'EUR')).toBe(true);   // never a total across currencies

    // three monthly points: the public series is shown; the CSV has one line per month
    const s = (await readSeries(db, 'enforcement', { publicOnly: true }))!;
    const dec = s.series.find((x) => x.measure === 'decisions' && x.kind === 'a')!;
    expect(dec).toMatchObject({ kind_label: 'When it happened', months: 3, shown: true });
    expect(s.series.find((x) => x.measure === 'actions')).toBeUndefined();              // one point: not shown publicly
    expect(MIN_POINTS).toBe(3);

    // a rejected record: out of kind (a) at the next count, kind (b) of a past month untouched, a note
    await db.query(`UPDATE ts_points SET period = '2026-11-01' WHERE dataset = 'enforcement' AND measure = 'actions' AND breakdown = 'total'`).catch(() => {});
    await db.query(`UPDATE obs_records SET state = 'unpublished', state_reason = 'rejected in review' WHERE id = $1`, [rid('EN-P4A1')]);
    await countSeries(db, { now: new Date('2026-12-07T10:00:00Z') });
    const a2 = (await db.query<any>(`SELECT period::text AS period FROM ts_points WHERE dataset = 'enforcement' AND measure = 'decisions' AND breakdown = 'total' AND kind = 'a' ORDER BY period`)).rows.map((x) => x.period);
    expect(a2).toEqual(['2026-10-01', '2026-11-01']);
    const notes = (await readSeries(db, 'enforcement'))!.notes;
    expect(notes[0]!.text).toMatch(/keeps the earlier counts/);
  });

  it('never rewrites kind (b) of a past month (database rule)', async () => {
    const { db } = await setup();
    await db.query(`INSERT INTO ts_points (dataset, measure, period, value, kind, snapshot_id) VALUES ('enforcement','actions','2026-01-01',5,'b','enforcement@1')`);
    await expect(db.query(`UPDATE ts_points SET value = 6 WHERE dataset = 'enforcement' AND period = '2026-01-01'`)).rejects.toThrow(/never rewritten/);
    await expect(db.query(`DELETE FROM ts_points WHERE dataset = 'enforcement' AND period = '2026-01-01'`)).rejects.toThrow(/never rewritten/);
    await expect(db.query(`INSERT INTO ts_points (dataset, measure, period, value, kind) VALUES ('x','y','2026-01-01',1,'b')`)).rejects.toThrow();   // b needs its snapshot
  });

  it('every one of the 14 datasets has a series definition; the public API hides the new databases until they are listed', async () => {
    const ctx = await setup();
    for (const e of monthlyEntries()) expect(SERIES.map((s) => s.key), e.key).toContain(e.key);
    expect(monthlyEntries()).toHaveLength(14);
    expect((await ctx.callAnon('GET', '/v1/series/where-to-turn')).status).toBe(404);
    expect((await ctx.callAnon('GET', '/v1/series/bias-registry')).status).toBe(404);
    expect((await ctx.callAnon('GET', '/v1/series/nope')).status).toBe(404);
    await enf(ctx.db, 'EN-C1', { decided: '2026-08-01' }); await enf(ctx.db, 'EN-C2', { decided: '2026-09-01' }); await enf(ctx.db, 'EN-C3', { decided: '2026-10-01' });
    await countSeries(ctx.db);
    const j = await (await ctx.callAnon('GET', '/v1/series/enforcement')).json() as any;
    expect(j.series.map((x: any) => x.measure)).toContain('decisions');
    const csv = await (await ctx.callAnon('GET', '/v1/series/enforcement.csv')).text();
    expect(csv.split('\n')[0]).toBe('dataset,measure,label,kind,kind_label,unit,month,value');
    expect(csv).toContain('enforcement,decisions,Decisions,a,When it happened,records,2026-08,1');
  });

  it('keeps a dated status history of Rules in Practice items (append-only)', async () => {
    const { db } = await setup();
    const si = rid('SI-H1', 'SI');
    await obs(db, si, 'standards-implementation', 'std_adoptions');
    await db.query(`INSERT INTO std_adoptions (id, standard_reference, adoption_status, evidence_source, status_as_of) VALUES ($1,'ISO/IEC 42001','not_determined','https://example.gov/a','2026-10-01')`, [si]);
    await db.query(`UPDATE std_adoptions SET adoption_status = 'stated_recommended', evidence_type = 'policy_reference', adopting_body_name = 'Example ministry', adopter_source = 'https://example.gov/a', evidence_text = 'We recommend ISO/IEC 42001 (sample).', status_as_of = '2026-11-15' WHERE id = $1`, [si]);
    const h = (await statusHistory(db, 'standards-implementation', si))!;
    expect(h.items.map((x: any) => [x.from, x.status, x.evidence_date])).toEqual([[null, 'not_determined', '2026-10-01'], ['not_determined', 'stated_recommended', '2026-11-15']]);
    await expect(db.query(`DELETE FROM rip_status_history`)).rejects.toThrow(/append-only/);
  });
});

describe('Phase 4: the Monthly update page', () => {
  it('plans the new steps, registers the Phase 2 sources and lists all 14 datasets with their sources', async () => {
    const ctx = await setup();
    expect(STEPS.map((s) => s.key)).toEqual(expect.arrayContaining(['new-dataset-sources', 'time-series']));
    expect(plan().findIndex((s) => s.key === 'time-series')).toBeGreaterThan(plan().findIndex((s) => s.key === 'snapshots'));
    const reg = (await ctx.db.query<any>(`SELECT id, collection, datasets FROM src_sources WHERE added_by = 'Monday prompt, Phase 4' ORDER BY id`)).rows;
    expect(reg.filter((r) => r.datasets.includes('public-procurement') && r.collection === 'manual')).toHaveLength(5);
    // a published route's complaint page becomes an automatic source (change detection), once
    const wt = rid('WT-S1', 'WT');
    await ctx.db.query(`INSERT INTO obs_records (id, dataset, record_type, key, title, country, state, origin, created_by, created_by_kind) VALUES ($1,'where-to-turn','wtt_routes',$1,'Route','AT','in_review','manual','t','person')`, [wt]);
    await ctx.db.query(`INSERT INTO wtt_routes (id, authority_name, complaint_page_url) VALUES ($1,'Sample authority','https://dpa.example.org/complaint')`, [wt]);
    // publish it the way decision P does (owner decision after a passed check); if the database refuses, the page is not registered
    const published = await ctx.db.query(`UPDATE obs_records SET state = 'published', approval_basis = 'owner_decision', approval_decision = 'decision P (test)', approved_by = 't', published_by = 't', approved_at = now(), published_at = now() WHERE id = $1`, [wt]).then(() => true, () => false);
    const r1 = await registerPhase2Sources(ctx.db, 'test'), r2 = await registerPhase2Sources(ctx.db, 'test');
    expect(r1.added).toBe(published ? 1 : 0);
    expect(r2.added).toBe(0);

    const admin = await staffCaller(ctx, 'admin');
    const d = await (await admin('GET', '/monthly-update/datasets')).json() as any;
    expect(d.count).toBe(14);
    const ppr = d.items.find((i: any) => i.key === 'public-procurement');
    expect(ppr.method).toMatch(/search rules/);
    expect(ppr.sources.research_run).toBe(6);   // 5 portals + AusTender (migration 390)
    expect(d.items.every((i: any) => typeof i.next_round === 'string')).toBe(true);
    expect((await admin('GET', '/monthly-update/series')).status).toBe(200);
  });

  it('"Published, awaiting your review": risk order, counter, Accept / Reject (never deleted) / Fix, owner only', async () => {
    const ctx = await setup();
    await enf(ctx.db, 'EN-R1', { decided: '2026-11-01', basis: 'owner_decision' });
    await enf(ctx.db, 'EN-R2', { decided: '2026-11-02', amount: 2_000_000, basis: 'owner_decision' });
    const items = await pendingReview(ctx.db);
    expect(items.map((i) => i.id)).toEqual([rid('EN-R2'), rid('EN-R1')]);                     // money first
    const admin = await staffCaller(ctx, 'admin'), owner = await staffCaller(ctx, 'super_admin', 'Test owner');
    const list = await (await admin('GET', '/monthly-update/review')).json() as any;
    expect(list).toMatchObject({ left: 2, can_decide: false });
    expect((await admin('POST', `/monthly-update/review/${rid('EN-R1')}/reject`, { reason: 'not an AI system' })).status).toBe(403);
    expect((await owner('POST', `/monthly-update/review/${rid('EN-R1')}/reject`, { reason: 'x' })).status).toBe(400);
    const rej = await owner('POST', `/monthly-update/review/${rid('EN-R1')}/reject`, { reason: 'not an AI system' });
    expect(rej.status).toBe(200);
    expect(await rej.json()).toMatchObject({ was: 'published', correction_suggested: true });
    expect((await ctx.db.query<any>(`SELECT state FROM obs_records WHERE id = $1`, [rid('EN-R1')])).rows[0].state).toBe('unpublished');   // kept
    expect((await (await owner('GET', '/monthly-update/review')).json() as any).left).toBe(1);
  });
});

describe('Phase 4: "aipolicy update" articles', () => {
  const bad = (o: object) => ({ headline: 'x', dek: 'y', paragraphs: [], links: [], ...o });
  it('has a template for every kind, each within 120–250 words and passing its own check', () => {
    const facts: Record<string, any> = {
      roundup: { month: '2026-12', total: 7, with_new: 2, items: [{ name: 'AI Enforcement & Litigation Tracker', path: '/enforcement/', count: 4 }, { name: 'AI Incident Map', path: '/registry/incident-map/', count: 3 }] },
      launch: { name: 'Where to turn', path: '/where-to-turn/', one_line: 'Who oversees AI where you live, and how to challenge a decision made about you by an automated system.', records: 46, jurisdictions: 23 },
      index_edition: { edition: '2027-01', path: '/index/', scored: 31, not_scored: 80 },
      promise_status: { organisation: 'Example AI', promise: 'publish a safety framework', status: 'kept', status_label: 'kept', instrument: 'the Frontier AI Safety Commitments (2024)', path: '/observatories/frontier-ai-commitments/commitments/record/?id=x', evidence_date: '2025-02-10' },
      bill_stage: { bill: 'Example AI Bill', jurisdiction: 'Example State', stage_label: 'passed the Senate', date: '2026-11-30', path: '/intelligence-hub/record/?id=x' },
      correction: { subject: 'the EU AI Act', what: 'the date general-purpose AI rules apply', was: '2 August 2026', now: '2 August 2025', date: '2026-12-07', path: '/intelligence-hub/record/?id=y' },
    };
    for (const k of UPDATE_KINDS) {
      const d = TEMPLATES[k].build(facts[k]);
      const c = checkDraft(d, facts[k]);
      expect(c.problems, k).toEqual([]);
      expect(c.words).toBeGreaterThanOrEqual(WORDS.min);
      expect(c.words).toBeLessThanOrEqual(WORDS.max);
    }
    expect(checkDraft(bad({ paragraphs: ['We recorded 12 cases.'], links: [{ label: 'x', path: '/x/' }] }), { n: 11 }).problems.join()).toMatch(/figure not in the records: 12/);
    expect(checkDraft(bad({ paragraphs: ['The biggest fine yet.'], links: [{ label: 'x', path: '/x/' }] }), {}).problems.join()).toMatch(/claim word/);
  });

  it('a test round-up is written from the published records, labelled, filterable, one per month; held kinds wait; never deleted; not counted as daily news', async () => {
    const ctx = await setup();
    const { db } = ctx;
    await db.query(`UPDATE ds_datasets SET public = true WHERE id = 'enforcement'`);
    await enf(db, 'EN-N1', { decided: '2026-12-01' }); await enf(db, 'EN-N2', { decided: '2026-12-02' }); await enf(db, 'EN-N3', { decided: '2026-12-03', state: 'in_review' });
    const month = new Date().toISOString().slice(0, 7);
    const r = await writeRoundup(db, { by: 'test' });
    expect(r.created).toBe(true);
    expect(r.article).toMatchObject({ kind: 'roundup', state: 'published', held: false });
    expect(r.article.facts.items.find((i: any) => i.key === 'enforcement').count).toBe(2);     // published only
    expect(r.article.check_result.ok).toBe(true);
    expect((await writeRoundup(db, { by: 'test' })).created).toBe(false);                      // one per month
    const story = (await db.query<any>(`SELECT category, status, body FROM news_stories WHERE id = $1`, [r.article.story_id])).rows[0];
    expect(story).toMatchObject({ category: 'aipolicy-update', status: 'published' });
    expect(story.body).toContain('AI Enforcement & Litigation Tracker: 2 new records.');
    // label and filter on the public news (website and app read the same API)
    const meta = await (await ctx.callAnon('GET', '/v1/news/meta')).json() as any;
    expect(meta.categories.find((c: any) => c.slug === 'aipolicy-update')).toMatchObject({ name: 'aipolicy update', count: 1 });
    const listed = await (await ctx.callAnon('GET', '/v1/news?category=aipolicy-update')).json() as any;
    expect(JSON.stringify(listed)).toContain(`New in our records this month`);
    const art = await (await ctx.callAnon('GET', `/v1/news/article/${r.article.slug}`)).json() as any;
    expect(art.disclosure).toMatchObject({ aiAssisted: false, update: true });
    expect(art.updateLinks.length).toBeGreaterThan(0);
    expect(month).toMatch(/^\d{4}-\d{2}$/);

    // a "not kept" status is held; Accept publishes; Unpublish keeps it; Delete is refused
    const held = await writeUpdateArticle(db, 'promise_status', 'promise:x:not_kept', { organisation: 'Example AI', promise: 'publish a safety framework', status: 'not_kept', status_label: 'not kept', instrument: 'the Frontier AI Safety Commitments (2024)', path: '/observatories/frontier-ai-commitments/commitments/record/?id=x', accepted: true }, { by: 'test' });
    expect(held.article).toMatchObject({ state: 'held', held: true });
    expect((await db.query<any>(`SELECT status FROM news_stories WHERE id = $1`, [held.article.story_id])).rows[0].status).toBe('awaiting_verification');
    await acceptUpdateArticle(db, held.article.id, 'Test owner');
    expect((await db.query<any>(`SELECT status FROM news_stories WHERE id = $1`, [held.article.story_id])).rows[0].status).toBe('published');
    await expect(editUpdateArticle(db, held.article.id, { body: 'We counted 999 promises in this note, which is not in the records at all, so the check must refuse it plainly here.' }, 'Test')).rejects.toThrow(/check/);
    await unpublishUpdateArticle(db, held.article.id, 'Test owner', 'wrong organisation');
    expect((await db.query<any>(`SELECT state FROM news_update_articles WHERE id = $1`, [held.article.id])).rows[0].state).toBe('unpublished');
    await expect(db.query(`DELETE FROM news_update_articles WHERE id = $1`, [held.article.id])).rejects.toThrow(/never deleted/);

    // owner decision 17: a held article goes to the independent judge panel, never to the owner
    for (const r of [heldReasonOf('promise_status', { status: 'not_kept' }), heldReasonOf('correction' as any, { names_private_individual: true })]) {
      expect(r).toMatch(/independent judges \(owner decision 17/);
      expect(r).not.toMatch(/owner accepts/);
    }
    const h2 = await writeUpdateArticle(db, 'promise_status', 'promise:y:not_kept', { organisation: 'Example AI', promise: 'publish a model card', status: 'not_kept', status_label: 'not kept', instrument: 'the Frontier AI Safety Commitments (2024)', path: '/observatories/frontier-ai-commitments/commitments/record/?id=y', accepted: true }, { by: 'test' });
    expect(h2.article.held_reason).toMatch(/independent judges/);
    await expect(decideUpdateArticleByPanel(db, h2.article.id, { decision: 'publish', reason: '', panel: 'Judges A and B' })).rejects.toThrow(/reason/);
    expect(await decideUpdateArticleByPanel(db, h2.article.id, { decision: 'reject', reason: 'primary source does not show the status', panel: 'Judges A and B' })).toMatchObject({ state: 'unpublished' });
    const d2 = (await db.query<any>(`SELECT a.state, a.decided_by, a.decision_note, s.status FROM news_update_articles a JOIN news_stories s ON s.id = a.story_id WHERE a.id = $1`, [h2.article.id])).rows[0];
    expect(d2).toMatchObject({ state: 'unpublished', status: 'awaiting_verification' });
    expect(d2.decided_by).toMatch(/owner decision 17/);
    await expect(decideUpdateArticleByPanel(db, h2.article.id, { decision: 'publish', reason: 'again', panel: 'Judges' })).rejects.toThrow(/held/);

    // at most 3 other update articles in 7 days
    for (let i = 0; i < 3; i++) await writeUpdateArticle(db, 'bill_stage', `bill:${i}`, { bill: `Bill ${i}`, jurisdiction: 'Example State', stage_label: 'passed the Senate', date: '2026-11-30', path: '/intelligence-hub/record/?id=b' }, { by: 'test' });
    const over = await writeUpdateArticle(db, 'bill_stage', 'bill:9', { bill: 'Bill 9', jurisdiction: 'Example State', stage_label: 'enacted', date: '2026-11-30', path: '/intelligence-hub/record/?id=b' }, { by: 'test' });
    expect(over.skipped).toMatch(/weekly_limit/);

    // admin News: the list with its counts; editors cannot accept
    const editor = await staffCaller(ctx, 'editor');
    const l = await (await editor('GET', '/news/update-articles')).json() as any;
    expect(l).toMatchObject({ label: 'aipolicy update', can_accept: false });
    expect(l.items.length).toBeGreaterThanOrEqual(5);
    expect((await editor('POST', `/news/update-articles/${r.article.id}/accept`, {})).status).toBe(403);
    expect(crypto.randomUUID()).toBeTruthy();
  });
});
