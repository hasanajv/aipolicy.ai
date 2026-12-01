// Observatories are products, not databases (owner decision of 1 Dec 2026; docs/OBSERVATORIES.md §0–§10; migration 310):
// the tracker framework, the generic development item, the collectors of stage 1 (compute & infrastructure from
// newsrooms, the conference calendar), the public API (published items only), the admin review path and the owner's
// review preview. No network (fake fetchers, invented sample data marked "sample"), no AI.
import { describe, expect, it } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import type { Db } from '../src/db.js';
import { OBSERVATORY_DEVELOPMENTS, CONFERENCES, COMPUTE_RULE, collectDevelopments, developmentCandidatesFromItems, linkDevelopmentSources, pageText } from '../src/modules/datasets/observatory-developments/index.js';
import { AI_MODELS } from '../src/modules/datasets/ai-models/index.js';
import { createRecord, publishRecord, submitRecord, type Actor } from '../src/modules/observatory/store.js';
import { listingTitle } from '../src/modules/observatory/listing-title.js';
import { OBSERVATORY_PRODUCTS, ALL_TRACKERS } from '../src/modules/observatories/trackers/registry.js';
import { codebookOf, monthWindow, trackerRows } from '../src/modules/observatories/trackers/query.js';
import { buildPreview } from '../src/jobs/observatories-preview-export.js';
import { scheduleObservatoryCollection } from '../src/jobs/observatories-collect.js';
import { CODE_SOURCES } from '../src/modules/sources/code-sources.js';
import { GATED_DATASETS } from '../src/modules/publishing/monthly-gate.js';
import { RUN_DATASETS } from '../src/jobs/monthly-update.js';

process.env.CRAWL_HOST_GAP_MS = '0';
const SYSTEM: Actor = { name: 'test collector', kind: 'system' };
async function person(db: Db): Promise<Actor> {
  const id = (await db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,'Test person','analyst','x',false) RETURNING id`,
    [`p-${Math.random().toString(16).slice(2)}@staff.test`])).rows[0]!.id;
  return { name: 'Test person', kind: 'person', staffId: id };
}
const today = new Date().toISOString().slice(0, 10);
const dev = (key: string, f: Record<string, unknown> = {}) => ({ key, origin: 'collector:test', fields: { title: `Sample development ${key} (sample)`, observatory: 'frontier-ai', kind: 'compute_infrastructure', actors: ['Sample Company'],
  event_date: today, source_url: `https://news.example.org/${key}`, source_quote: 'Sample Company opens a sample data centre (sample)', evidence_status: 'announced_by_actor', ...f },
  sources: [{ url: `https://news.example.org/${key}`, title: 'Sample post (sample)', source_type: 'actor_announcement', role: 'establishes_status', quote: 'Sample Company opens a sample data centre (sample)' }] });

describe('migration 310 and the development item', () => {
  it('registers Field Developments unlisted; every development carries its source and quote; our words never rank', async () => {
    const { db } = await setup();
    expect((await db.query<any>(`SELECT kind, status, public FROM ds_datasets WHERE id = 'observatory-developments'`)).rows[0]).toEqual({ kind: 'observatory', status: 'in_development', public: false });
    expect(GATED_DATASETS).toContain('observatory-developments');
    expect(RUN_DATASETS).toContain('observatory-developments');
    const ok = await createRecord(db, OBSERVATORY_DEVELOPMENTS, dev('a'), SYSTEM);
    expect(ok.created).toBe(true);
    expect((await db.query<any>(`SELECT state FROM obs_records WHERE id = $1`, [ok.id])).rows[0].state).toBe('candidate');
    await expect(createRecord(db, OBSERVATORY_DEVELOPMENTS, dev('b', { source_quote: null }), SYSTEM)).rejects.toThrow(/obd_quoted/);
    await expect(createRecord(db, OBSERVATORY_DEVELOPMENTS, dev('c', { title: 'Sample Company beats everyone (sample)' }), SYSTEM)).rejects.toThrow(/obd_never_ranks|Never a ranking/);
  });

  it('reads the date a listing prints in the link text, and keeps the source\'s words', () => {
    expect(listingTitle('Introducing Embed 5 — a sample model Sep 30, 2026 7 min read')).toEqual({ title: 'Introducing Embed 5 — a sample model', date: '2026-09-30' });
    expect(listingTitle('Product Jul 29, 2026 Introducing Sample 2.0')).toEqual({ title: 'Introducing Sample 2.0', date: '2026-07-29' });
    expect(listingTitle('A post without a date')).toEqual({ title: 'A post without a date', date: null });
  });
});

describe('collectors of stage 1 (candidates only)', () => {
  it('compute & infrastructure: a newsroom post becomes a candidate only when its title matches the written rule, inside the window', async () => {
    const { db } = await setup();
    expect(COMPUTE_RULE.test('Sample Co opens a new AI data center (sample)')).toBe(true);
    expect(COMPUTE_RULE.test('Sample Co appoints a new board member (sample)')).toBe(false);
    const stats = { source_id: 'nvidia', ok: true, error: null, error_class: null, items: 3, matched: 0, created: 0, existing: 0, documents: 0, notes: [] as string[] };
    const now = new Date();
    await developmentCandidatesFromItems(db, 'nvidia', [
      { url: 'https://news.example.org/1', title: 'Sample supercomputer comes online (sample)', published: now.toISOString() },
      { url: 'https://news.example.org/2', title: 'Sample earnings call (sample)', published: now.toISOString() },
      { url: 'https://news.example.org/3', title: 'Old sample GPU cluster (sample) Jan 05, 2020 3 min read', published: now.toISOString() },
    ], stats, now);
    expect(stats).toMatchObject({ matched: 1, created: 1, outside_window: 1 });
    const r = (await db.query<any>(`SELECT o.state, o.title, d.kind, d.observatory, d.source_quote, d.evidence_status FROM obs_records o JOIN obd_developments d ON d.id = o.id`)).rows[0];
    expect(r).toMatchObject({ state: 'candidate', kind: 'compute_infrastructure', observatory: 'frontier-ai', source_quote: 'Sample supercomputer comes online (sample)', evidence_status: 'announced_by_actor' });
    expect(r.title).toMatch(/^NVIDIA — compute and infrastructure announcement/);
  });

  it('conference calendar: a conference becomes a candidate only when its official page still shows the dates line, word for word', async () => {
    const { db } = await setup();
    const s = CODE_SOURCES.find((x) => x.id === 'int-observatory-conference-pages')!;
    await db.query(`INSERT INTO src_sources (id, name, country, category, official, authority_tier, authority_basis, origin, added_by, connector, connector_config, collection, access, enabled, datasets, website)
      VALUES ($1,$2,'INT','research',false,3,'code','code','test',$3,'{}'::jsonb,$4,$5,$6,$7,$8)`, [s.id, s.name, s.connector, s.collection, s.access, s.enabled, s.datasets, s.website]);
    await linkDevelopmentSources(db);
    const icml = CONFERENCES.find((c) => c.key === 'icml-2027')!;
    const fetcher = async (url: string) => {
      if (url.endsWith('/robots.txt')) return new Response('User-agent: *\nAllow: /');
      // only ICML's page carries its dates line (with markup around it, as on the real page); every other page changed
      if (url === icml.url) return new Response(`<html><body><h2>ICML 2027</h2><p><strong>${icml.quote}</strong></p></body></html>`, { headers: { 'content-type': 'text/html' } });
      return new Response('<html><body>A changed sample page (sample)</body></html>', { headers: { 'content-type': 'text/html' } });
    };
    const r = await collectDevelopments(db, 'int-observatory-conference-pages', { fetcher: fetcher as any });
    expect(r.ok).toBe(true);
    expect(r.notes.some((n) => /ICML 2027: dates line found/.test(n))).toBe(true);
    const rows = (await db.query<any>(`SELECT o.state, d.kind, d.event_date, d.end_date, d.source_quote FROM obs_records o JOIN obd_developments d ON d.id = o.id WHERE d.kind = 'conference'`)).rows;
    expect(rows).toEqual([{ state: 'candidate', kind: 'conference', event_date: '2027-07-31', end_date: '2027-08-06', source_quote: icml.quote }]);
    expect(pageText('<p>A&nbsp;&ndash;&#160;B</p>')).toBe('A – B');
  });

  it('the monthly cycle queues the developments collector with the others (and nothing runs outside the cycle)', async () => {
    const { db } = await setup();
    const q = await scheduleObservatoryCollection(db, { runId: 1 });
    expect(q).toHaveProperty('observatory_developments');
  });
});

describe('tracker framework and public API', () => {
  it('every tracker definition is complete: codebooks resolve, columns and filters name fields, sorts never rank', () => {
    expect(Object.keys(OBSERVATORY_PRODUCTS)).toHaveLength(6);
    for (const t of ALL_TRACKERS()) {
      const keys = t.fields.map((f) => f.key);
      for (const c of t.columns) expect(keys, `${t.key}.${c}`).toContain(c);
      for (const f of t.filters) expect(keys, `${t.key}.${f.field}`).toContain(f.field);
      for (const f of t.fields.filter((x) => x.kind === 'enum' || x.kind === 'enum_list')) if (f.codebook) expect(codebookOf(f), `${t.key}.${f.key}`).toBeTruthy();
      expect(t.sorts[t.defaultSort]).toBeTruthy();
      for (const s of Object.values(t.sorts)) expect(s.sql).not.toMatch(/count\(|benchmark|score|rank/i);
      expect(t.notes.length).toBeGreaterThan(0);
    }
    expect(monthWindow(3, new Date('2026-12-15T00:00:00Z'))).toEqual(['2026-10', '2026-11', '2026-12']);
  });

  it('published items only; feed, comparison (≤ 4), indicators by written rules; the preview shows candidates under its label', async () => {
    const ctx = await setup();
    const { db } = ctx;
    const a = await createRecord(db, OBSERVATORY_DEVELOPMENTS, dev('p1'), SYSTEM);
    await createRecord(db, OBSERVATORY_DEVELOPMENTS, dev('p2'), SYSTEM);
    const m1 = await createRecord(db, AI_MODELS, { key: 'test:m1', fields: { title: 'Sample Model A (Sample Developer)', model_name: 'Sample Model A', developer_name: 'Sample Developer', announced_on: today,
      weights_access: 'open_weights', weights_source_url: 'https://models.example.org/a', status_as_of: today },
      sources: [{ url: 'https://models.example.org/a', title: 'Sample Model A card (sample)', source_type: 'model_card', role: 'establishes_status' }] }, SYSTEM);
    const feed0 = (await (await ctx.call('GET', '/v1/observatories/frontier-ai/feed')).json()) as any;
    expect(feed0.recent).toEqual([]);
    const p = await person(db);
    await submitRecord(db, OBSERVATORY_DEVELOPMENTS, a.id, p);
    await publishRecord(db, OBSERVATORY_DEVELOPMENTS, a.id, p, { acknowledge: true });
    await submitRecord(db, AI_MODELS, m1.id, p);
    await publishRecord(db, AI_MODELS, m1.id, p, { acknowledge: true });
    const feed = (await (await ctx.call('GET', '/v1/observatories/frontier-ai/feed')).json()) as any;
    expect(feed.items.map((x: any) => x.id).sort()).toEqual([a.id, m1.id].sort());
    expect(feed.items.find((x: any) => x.id === a.id)).toMatchObject({ kind: 'compute_infrastructure', quote: 'Sample Company opens a sample data centre (sample)', evidence_status: 'announced_by_actor' });
    const compute = (await (await ctx.call('GET', '/v1/observatories/frontier-ai/trackers/compute')).json()) as any;
    expect(compute.total).toBe(1);
    const models = (await (await ctx.call('GET', '/v1/observatories/frontier-ai/trackers/models?weights=open_weights')).json()) as any;
    expect(models.items[0]).toMatchObject({ id: m1.id, labels: { weights: 'Open weights' } });
    expect((await ctx.call('GET', '/v1/observatories/frontier-ai/trackers/models?sort=benchmarks')).status).toBe(400);
    const cmp = (await (await ctx.call('GET', `/v1/observatories/frontier-ai/trackers/models/compare?ids=${m1.id}`)).json()) as any;
    expect(cmp.items).toHaveLength(1);
    expect((await ctx.call('GET', `/v1/observatories/frontier-ai/trackers/models/compare?ids=MD-00000001,MD-00000002,MD-00000003,MD-00000004,MD-00000005`)).status).toBe(400);
    const prof = (await (await ctx.call('GET', '/v1/observatories/frontier-ai/trackers/developers')).json()) as any;
    expect(prof.profiles).toEqual([expect.objectContaining({ name: 'Sample Developer', items_count: 1 })]);
    const ind = (await (await ctx.call('GET', '/v1/observatories/frontier-ai/indicators')).json()) as any;
    const byMonth = ind.charts.find((c: any) => c.id === 'models_by_month');
    expect(byMonth.series.find((x: any) => x.key === 'open_weights').points.at(-1).n).toBe(1);
    // the preview (never the public API) includes the candidate p2, marked with its review state
    const pv = await buildPreview(db);
    const devs = (pv.observatories['frontier-ai'] as any).trackers.compute;
    expect(devs.total).toBe(2);
    expect(devs.items.map((x: any) => x.review_state).sort()).toEqual(['candidate', 'published']);
    expect(pv.label).toBe('Review preview — collected, not yet reviewed or published');
    const pub = await trackerRows(db, OBSERVATORY_PRODUCTS['frontier-ai'].trackers.find((t) => t.key === 'compute')!, {});
    expect(pub.total).toBe(1);
  }, 180_000);

  it('admin: the observatory workspace lists tracker candidates and approves them through the record type\'s own path; advisors 403', async () => {
    const ctx = await setup();
    const c = await createRecord(ctx.db, OBSERVATORY_DEVELOPMENTS, dev('adm'), SYSTEM);
    const editor = await staffCaller(ctx, 'editor'), advisor = await staffCaller(ctx, 'advisor');
    expect((await advisor('GET', '/intel-observatories/frontier-ai')).status).toBe(403);
    const def = (await (await editor('GET', '/intel-observatories/frontier-ai')).json()) as any;
    expect(def.trackers.find((t: any) => t.key === 'compute').states).toEqual({ candidate: 1 });
    const rows = (await (await editor('GET', '/intel-observatories/frontier-ai/trackers/compute')).json()) as any;
    expect(rows.items[0]).toMatchObject({ id: c.id, review_state: 'candidate' });
    const ap = (await (await editor('GET', '/workspaces/frontier-ai-observatory/approvals')).json()) as any;
    const it0 = ap.items.find((x: any) => x.id === c.id);
    expect(it0).toMatchObject({ tracker: 'compute', dataset: 'observatory-developments', kind: 'review' });
    const r = (await (await editor('POST', '/workspaces/frontier-ai-observatory/approvals/decide', { decision: 'approve', note: 'checked against the post (sample)', items: [{ kind: 'review', id: c.id, dataset: 'observatory-developments' }] })).json()) as any;
    expect(r.published).toEqual([c.id]);
    expect((await ctx.db.query<any>(`SELECT state, approved_by_staff IS NOT NULL AS by_person FROM obs_records WHERE id = $1`, [c.id])).rows[0]).toEqual({ state: 'published', by_person: true });
    // the Update Approval Centre still reads the observatory and points to the record type that decides
    const ua = (await (await editor('GET', '/update-approvals')).json()) as any;
    expect(ua.observatories.find((o: any) => o.id === 'frontier-ai-observatory')).toBeTruthy();
  }, 180_000);
});
