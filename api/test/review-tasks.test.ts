// M1.12 — unified review tasks (read view): every existing queue mirrored into rev_tasks by an idempotent sync with
// reconciliation; items that leave their queue resolved, and reopened when they come back; the Bias Registry counted
// and linked only (no report content); each person sees only the tasks of their own areas (advisors nothing of the
// Registry, research or the Hub; Advisory independence holds administrators only); grouping and filters; the native
// queues unchanged; deep links to the existing screens.
import { describe, it, expect } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import { syncReview, QUEUES } from '../src/modules/review/sync.js';
import { OBSERVATORY_DEFS } from '../src/modules/datasets/index.js';

// One review queue per observatory dataset on the scaffold (modules/observatory/registry.ts registerQueue): derived
// from the registry, so adding an observatory dataset does not need this test changed.
const OBS_QUEUES = OBSERVATORY_DEFS.map((d) => `observatory_${d.dataset.replace(/-/g, '_')}`);

type Ctx = Awaited<ReturnType<typeof setup>>;

async function seed(ctx: Ctx) {
  const db = ctx.db;
  const prop = (await db.query<{ id: string }>(`INSERT INTO intel_proposals (target_type, action, title, fields, status, impact, review_reasons, created_at) VALUES
    ('record','create','Sample AI Act','{}','pending','high','{New legal instrument}', now() - interval '10 days') RETURNING id::text AS id`)).rows[0]!.id;
  await db.query(`INSERT INTO intel_proposals (target_type, action, title, fields, status) VALUES ('record','create','Needs research','{}','needs_research'), ('record','create','Decided','{}','approved')`);
  await db.query(`INSERT INTO intel_source_suggestions (url, domain, reason) VALUES ('https://gov.example.org','gov.example.org','cited by 3 documents')`);
  await db.query(`INSERT INTO im_cases (id, key, title, country, state, hold_reason) VALUES ('IM-AAAAAA','k1','Held case','NL','in_review','Check the court''s position'), ('IM-BBBBBB','k2','Started case','NL','candidate',NULL),
    ('IM-CCCCCC','k3','Published case','NL','published',NULL)`);
  await db.query(`INSERT INTO im_candidates (url, title, state) VALUES ('https://news.example.org/a','Possible incident','new'), ('https://news.example.org/b','Dismissed','dismissed')`);
  await db.query(`INSERT INTO ent_entities (id, type, name, origin, created_by) VALUES ('E-ORG-A','ORG','Sample Company','admin','test'), ('E-ORG-B','ORG','Sample Company Ltd','admin','test')`);
  await db.query(`INSERT INTO ent_match_candidates (left_id, right_id, score, signals) VALUES ('E-ORG-A','E-ORG-B',0.9,'{"loose_name": true}')`);
  for (const ref of ['R-SECRET-1', 'R-SECRET-2']) await db.query(`INSERT INTO reports (ref, consent_version, expires_on, claim_hash, sector, decision_outcome, country, ai_involvement, severity, status)
    VALUES ($1,'v1', current_date + 30, $2, 'x','x','AT','x', 3, 'received')`, [ref, `h-${ref}`]);
  await db.query(`INSERT INTO engagements (client_org, service, stage, independence, created_by) VALUES ('Confidential Client AG','Bias audit','approval','clear','test'), ('Another Client SA','Workshop','screening','held','test')`);
  const exp = (await db.query<{ id: string }>(`INSERT INTO experiments (slug, title, created_by, status, submitted_by) VALUES ('s1','Sample study','x','review','A. Researcher') RETURNING id::text AS id`)).rows[0]!.id;
  await db.query(`INSERT INTO news_stories (status, headline) VALUES ('awaiting_verification','Sample draft'), ('published','Published story')`);
  await db.query(`INSERT INTO newsletter_editions (number, status, period_start, period_end, created_by) VALUES (7,'awaiting_approval','2026-11-09','2026-11-15','schedule')`);
  return { prop, exp };
}
const titles = async (call: Awaited<ReturnType<typeof staffCaller>>, qs = '') => {
  const r = await call('GET', `/review${qs}`);
  expect(r.status).toBe(200);
  return (await r.json()) as any;
};

describe('unified review tasks', () => {
  it('mirrors every queue with reconciliation, idempotently, without touching the native queues', async () => {
    const ctx = await setup();
    const { prop } = await seed(ctx);
    const native = JSON.stringify((await ctx.db.query(`SELECT * FROM intel_proposals ORDER BY id`)).rows) + JSON.stringify((await ctx.db.query(`SELECT * FROM im_cases ORDER BY id`)).rows);
    const r = await syncReview(ctx.db, 'test');
    expect(r.reconciliation.filter((x) => !x.ok)).toEqual([]);
    expect(Object.fromEntries(Object.entries(r.stats).map(([k, v]) => [k, v.open]))).toEqual({
      hub_proposal: 2, law_review: 0, legal_status_brief: 0, hub_source: 1, incident_case: 2, incident_review_due: 0, incident_candidate: 1, entity_duplicate: 1, cross_duplicate: 0, registry_reports: 1, advisory_approval: 1, advisory_independence: 1, lab_approval: 1, news_draft: 1, weekly_edition: 1, ...Object.fromEntries(OBS_QUEUES.map((q) => [q, 0])), source_change: 0, source_suggestion: 0, record_duplicate: 0, correction_request: 0, publication_held: 0,
    });
    expect(QUEUES.length).toBe(20 + OBS_QUEUES.length);   // + the observatories' two record datasets (aipolicy 2.0 WP3.1); + possible duplicates across databases (aipolicy 2.0 WP2.4) + records held by the independent source check (migration 257); 13 native queues + legal status to map (M2.5) + source changes (M4.8) + suggested sources (M4.10) + duplicate records (M4.9) + correction requests and organisation responses (M7.5) + one per observatory (M3.0: Enforcement, M3.9: Impact Assessments, M3.13: Evaluations, M3.17: Standards Implementation, M3.21: Accountability)
    expect(JSON.stringify((await ctx.db.query(`SELECT * FROM intel_proposals ORDER BY id`)).rows) + JSON.stringify((await ctx.db.query(`SELECT * FROM im_cases ORDER BY id`)).rows)).toBe(native);
    const t = Object.fromEntries((await ctx.db.query<any>(`SELECT * FROM rev_tasks`)).rows.map((x) => [x.legacy_id, x]));
    expect(t[prop]).toMatchObject({ queue: 'hub_proposal', dataset: 'law-and-standards', area: 'hub', kind: 'new_record', automation_class: 'B', priority: 2, risk: 'high', link: `#/hub/verify/${prop}`, state: 'open' });
    expect(t['IM-AAAAAA']).toMatchObject({ kind: 'held', automation_class: 'C', priority: 2, risk: 'high', native_state: 'in_review (held)', link: '#/incident-map/case/IM-AAAAAA' });
    expect(t['IM-BBBBBB']).toMatchObject({ kind: 'candidate', priority: 6 });
    // The Bias Registry: one count-only task; no reference, date or content of any report.
    const reg = (await ctx.db.query<any>(`SELECT * FROM rev_tasks WHERE legacy_table = 'reports'`)).rows;
    expect(reg).toHaveLength(1);
    expect(reg[0]).toMatchObject({ item_count: 2, title: 'Bias Registry reports awaiting triage', subject_id: null, opened_at: null, reasons: [], link: '#/reports', area: 'reports' });
    expect(JSON.stringify((await ctx.db.query(`SELECT * FROM rev_tasks`)).rows)).not.toMatch(/R-SECRET|h-R-SECRET|Confidential Client|Another Client/);
    // Advisory: the service only, never the client; the independence hold is for administrators only.
    expect(Object.values(t).find((x: any) => x.queue === 'advisory_approval')).toMatchObject({ title: 'Engagement awaiting approval (Bias audit)', automation_class: 'C', admin_only: false });
    expect(Object.values(t).find((x: any) => x.queue === 'advisory_independence')).toMatchObject({ admin_only: true, priority: 1 });

    const again = await syncReview(ctx.db, 'test');
    expect(Object.values(again.stats).reduce((a, s) => a + s.created + s.updated + s.resolved + s.reopened, 0)).toBe(0);

    // Decided in the native screen → resolved here; back in the queue → reopened; a third report updates the count.
    await ctx.db.query(`UPDATE intel_proposals SET status = 'approved' WHERE id = $1`, [prop]);
    await ctx.db.query(`UPDATE im_cases SET state = 'published', hold_reason = NULL WHERE id = 'IM-AAAAAA'`);
    await ctx.db.query(`INSERT INTO reports (ref, consent_version, expires_on, claim_hash, sector, decision_outcome, country, ai_involvement, severity, status) VALUES ('R-3','v1', current_date + 30, 'h3', 'x','x','AT','x', 3, 'triage')`);
    const s3 = await syncReview(ctx.db, 'test');
    expect(s3.reconciliation.filter((x) => !x.ok)).toEqual([]);
    expect([s3.stats.hub_proposal!.resolved, s3.stats.incident_case!.resolved, s3.stats.registry_reports!.updated]).toEqual([1, 1, 1]);
    expect((await ctx.db.query<any>(`SELECT item_count FROM rev_tasks WHERE legacy_table = 'reports'`)).rows[0].item_count).toBe(3);
    await ctx.db.query(`UPDATE intel_proposals SET status = 'pending' WHERE id = $1`, [prop]);
    const s4 = await syncReview(ctx.db, 'test');
    expect(s4.stats.hub_proposal!.reopened).toBe(1);
    expect((await ctx.db.query<any>(`SELECT state FROM rev_tasks WHERE legacy_id = $1`, [prop])).rows[0].state).toBe('open');
    // All reports triaged → the count-only task is resolved.
    await ctx.db.query(`UPDATE reports SET status = 'in_review'`);
    expect((await syncReview(ctx.db, 'test')).stats.registry_reports!.resolved).toBe(1);
  });

  it('shows each person only the tasks of the areas they can open', async () => {
    const ctx = await setup();
    await seed(ctx);
    await syncReview(ctx.db, 'test');
    const queues = (d: any) => [...new Set(d.items.map((x: any) => x.queue))].sort();
    const admin = await titles(await staffCaller(ctx, 'admin'));
    expect(queues(admin)).toEqual(['advisory_approval', 'advisory_independence', 'entity_duplicate', 'hub_proposal', 'hub_source', 'incident_candidate', 'incident_case', 'lab_approval', 'news_draft', 'registry_reports', 'weekly_edition']);
    expect(queues(await titles(await staffCaller(ctx, 'analyst')))).toEqual(['entity_duplicate', 'incident_candidate', 'incident_case', 'lab_approval', 'registry_reports']);
    expect(queues(await titles(await staffCaller(ctx, 'editor')))).toEqual(['entity_duplicate', 'hub_proposal', 'hub_source', 'news_draft', 'weekly_edition']);
    // Advisors: Advisory approvals only — nothing of the Registry, research, the Hub, entities; not even the holds.
    const adv = await titles(await staffCaller(ctx, 'advisor'));
    expect(queues(adv)).toEqual(['advisory_approval']);
    expect(adv.options.queues.map((q: any) => q.id)).toEqual(['advisory_approval']);
    expect(adv.counts).toEqual([{ dataset: 'advisory', tasks: 1, items: 1, high: 0 }]);
    // Filters and grouping (brief §14.5).
    const c = await staffCaller(ctx, 'admin');
    expect((await titles(c, '?class=C')).items.every((x: any) => x.automation_class === 'C')).toBe(true);
    const byRisk = await titles(c, '?group=risk');
    expect(Object.fromEntries(byRisk.groups.map((g: any) => [g.key, g.tasks]))).toEqual({ high: 4, normal: 9 });
    const byDataset = await titles(c, '?group=dataset');
    expect(byDataset.groups.find((g: any) => g.key === 'bias-registry')).toEqual({ key: 'bias-registry', tasks: 1, items: 2, top_priority: 2 });
    expect((await titles(c, '?group=age&age=this+month')).items.map((x: any) => x.title)).toContain('Sample AI Act');
    expect((await titles(c, '?q=Sample+AI')).total).toBe(1);
    // Ordered by priority: the independence hold first.
    expect(admin.items[0].queue).toBe('advisory_independence');
    // Any staff member may refresh the mirror; nothing is decided.
    const res = await (await staffCaller(ctx, 'editor'))('POST', '/review/sync');
    expect(res.status).toBe(200);
  });
});
