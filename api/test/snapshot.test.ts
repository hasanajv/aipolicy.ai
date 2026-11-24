// Research snapshot import (api/src/intel/snapshot.ts): the real files enter the Hub only as pending proposals.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, beforeAll } from 'vitest';
import { setup } from './helpers.js';
import { hashSecret } from '../src/crypto.js';
import { importSnapshot, mapInstrument, mapInternational, institutionName, SNAPSHOT_REASON, type SnapshotResult } from '../src/intel/snapshot.js';
import { applyProposal, autoRules, passesAutoRules } from '../src/intel/records.js';
import { LEGAL_STATUSES, SUBTYPES, statusesFor, THEMES, SECTORS, INSTITUTION_TYPES, type Kind } from '../src/intel/taxonomy.js';

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../data/snapshot-2026-11');
type Ctx = Awaited<ReturnType<typeof setup>>;
const get = async (ctx: Ctx, p: string) => { const r = await ctx.call('GET', p); return { status: r.status, data: await r.json().catch(() => null) as any }; };

describe('snapshot vocabulary', () => {
  const countries = new Set(['XK', 'US', 'EU', 'ET']);
  const row = (o: Record<string, unknown>) => ({ jurisdiction: 'XK', level: 'national', subnational_unit: '', title_en: 'Sample AI instrument', title_original: '', instrument_type: 'law', bindingness: 'binding', status: 'in_force',
    scope: 'horizontal', date_proposed: '', date_adopted: '2025-01-02', date_in_force: '2025-06-01', topics: ['high_risk_systems', 'health', 'copyright_ip'], summary: 'S.', official_url: 'https://gov.example/law', secondary_url: '', ...o });
  const map = (o: Record<string, unknown>) => { const m = mapInstrument(row(o), 'x.json', countries, new Map([['XK', 'high']])); if (!('proposal' in m)) throw new Error(m.unmapped); return m.proposal; };

  it('a bill is never adopted, in force or applicable, whatever the snapshot says', () => {
    for (const status of ['proposed', 'adopted', 'in_force', 'partially_applicable', 'repealed_or_withdrawn', 'lapsed', 'nonsense']) {
      const p = map({ instrument_type: 'bill', status });
      expect(p.fields).toMatchObject({ kind: 'legal', subtype: 'bill' });
      expect([null, 'drafted', 'withdrawn']).toContain(p.fields.status);
      expect(p.fields.adopted_on).toBeUndefined();
      expect(p.fields.in_force_on).toBeUndefined();
    }
    expect(map({ instrument_type: 'bill', status: 'proposed', date_proposed: '2026-02' }).fields).toMatchObject({ status: 'drafted', introduced_on: '2026-02' });
  });
  it('maps types, statuses, scope and topics to the Hub taxonomy and says where it was cautious', () => {
    const law = map({});
    expect(law.fields).toMatchObject({ kind: 'legal', subtype: 'law', status: 'in_force', binding: true, ai_relation: 'ai_specific', adopted_on: '2025-01-02', in_force_on: '2025-06-01', themes: ['risk_based'], sectors: ['healthcare'], official_url: 'https://gov.example/law' });
    expect(law.fields.tags).toContain('copyright_ip');   // no Hub theme: kept as a tag
    expect(law.confidence).toBe('medium');               // "high" in the snapshot is still unverified here
    expect(law.reasons).toEqual(expect.arrayContaining([SNAPSHOT_REASON, 'New legal instrument', 'Confidence medium']));
    expect(law.evidence).toEqual([expect.objectContaining({ url: 'https://gov.example/law', quote: null, grade: 'A' })]);
    const strategy = map({ instrument_type: 'strategy_or_plan', bindingness: 'non_binding', title_en: 'National AI Strategy 2030' });
    expect(strategy.fields).toMatchObject({ kind: 'policy', subtype: 'national_ai_strategy', status: 'adopted', binding: false });
    expect(strategy.reasons.join(' ')).toMatch(/"in force" recorded as adopted/);
    expect(map({ instrument_type: 'other', status: 'lapsed' }).fields).toMatchObject({ kind: 'policy', subtype: 'policy_statement', status: 'expired' });
    expect(map({ status: 'lapsed' }).fields.status).toBeNull();
    const state = map({ jurisdiction: 'US', level: 'subnational', subnational_unit: 'California' });
    expect(state.fields.ai_relation).toBeUndefined();
    expect(state.fields.scope).toMatch(/^Subnational: California/);
    const au = map({ jurisdiction: 'ET', level: 'supranational', instrument_type: 'strategy_or_plan', official_url: '', secondary_url: 'https://tracker.example/au' });
    expect(au.country).toBeNull();
    expect(au.reasons).toContain('No official source link: secondary source only');
    expect(au.evidence).toEqual([expect.objectContaining({ grade: 'E' })]);
    expect(mapInstrument(row({ jurisdiction: 'ZZ' }), 'x.json', countries, new Map())).toEqual({ unmapped: 'unknown jurisdiction "ZZ"' });
    expect(mapInstrument(row({ official_url: '' }), 'x.json', countries, new Map())).toEqual({ unmapped: 'no source link' });
    expect(mapInternational({ id: 'g', name: 'G7', type: 'country_group', url: 'https://x.example' }, 'i.json')).toHaveProperty('unmapped');
    const oecd = mapInternational({ id: 'o', name: 'OECD AI Principles', type: 'recommendation_or_principles', binding: 'non_binding', date_adopted: '2019-05-22', date_in_force: '2019-05-22', url: 'https://oecd.example' }, 'i.json');
    expect('proposal' in oecd && oecd.proposal.fields).toMatchObject({ kind: 'agreement', subtype: 'recommendation', status: 'adopted', binding: false });
  });
  it('takes an institution name only when the field holds one', () => {
    for (const v of ['', 'none designated', 'none identified (member of a network)', 'unknown', 'Qatar Central Bank (financial sector only); otherwise none designated', 'No single lead: A, B']) expect(institutionName(v)).toEqual({ skip: true });
    expect(institutionName('Ministry of Digital Economy and Innovation (not verified)')).toHaveProperty('unmapped');
    expect(institutionName('15 sectoral market surveillance authorities (incl. X)')).toHaveProperty('unmapped');
    expect(institutionName('FPS BOSA / FPS Economy; Minister for Digitalisation')).toHaveProperty('unmapped');
    expect(institutionName('Ethiopian Artificial Intelligence Institute (EAII), with Ministry of Innovation and Technology')).toEqual({ name: 'Ethiopian Artificial Intelligence Institute' });
    expect(institutionName('Ministry of Information, Communications and the Digital Economy')).toEqual({ name: 'Ministry of Information, Communications and the Digital Economy' });
    expect(institutionName('European AI Office (GPAI models; certain systems); national authorities')).toEqual({ name: 'European AI Office' });
  });
});

describe('snapshot import (real files)', () => {
  let ctx: Ctx;
  let first: SnapshotResult;
  beforeAll(async () => {
    ctx = await setup();
    // Even with automatic publication switched on, nothing from the snapshot may be approved by a rule.
    await ctx.db.query(`INSERT INTO settings (key, value) VALUES ('intel.rules', '{"autoPublish":true,"minConfidence":"medium","grades":["A","B","C","D","E"]}'::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`);
    first = await importSnapshot(ctx.db, DIR);
  }, 120_000);

  it('creates only pending proposals and publishes nothing', async () => {
    expect(first.created.records).toBeGreaterThan(300);
    expect(first.created.institutions).toBeGreaterThan(100);
    expect(Object.keys(first.created.byRegion).sort()).toEqual(['africa', 'americas', 'east_asia_pacific', 'europe', 'international', 'south_central_west_asia']);
    const n = async (sql: string) => (await ctx.db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${sql}`)).rows[0]!.n;
    expect(await n('intel_proposals')).toBe(first.created.records + first.created.institutions);
    expect(await n(`intel_proposals WHERE status <> 'pending' OR auto OR action <> 'create' OR NOT ($$${SNAPSHOT_REASON}$$ = ANY(review_reasons)) OR confidence NOT IN ('low','medium') OR jsonb_array_length(evidence) = 0 OR extras->'snapshot'->>'key' IS NULL`)).toBe(0);
    expect(await n(`intel_proposals WHERE kind = 'legal' AND impact <> 'high'`)).toBe(0);
    for (const t of ['intel_records', 'intel_institutions', 'intel_evidence', 'intel_developments', 'intel_milestones', 'intel_commitments']) expect(await n(t)).toBe(0);
    expect((await get(ctx, '/v1/intel/records')).data.total).toBe(0);
    expect((await get(ctx, '/v1/intel/institutions')).data.items).toEqual([]);
    expect((await get(ctx, '/v1/intel/developments')).data.items).toEqual([]);
    const us = (await get(ctx, '/v1/intel/countries/united-states')).data;
    expect(us.counts).toMatchObject({ legal: 0, policies: 0, institutions: 0 });
    expect(us.news).toEqual([]);
    // No quotation was invented: a quote appears only in a row that carries the passages the source repairs of 24 Nov 2026
    // copied from the opened pages, and such a proposal says so; the automatic rules would refuse every one of them.
    expect(await n(`intel_proposals p, jsonb_array_elements(p.evidence) e WHERE e->>'url' !~ '^https?://'`)).toBe(0);
    expect(await n(`intel_proposals p, jsonb_array_elements(p.evidence) e WHERE e->>'quote' IS NOT NULL AND NOT ('Quoted passages from the source repair of 24 November 2026: check each against its page' = ANY(p.review_reasons))`)).toBe(0);
    expect(await n(`intel_proposals p, jsonb_array_elements(p.evidence) e WHERE e->>'quote' IS NOT NULL`)).toBeGreaterThan(300);
    const rules = await autoRules(ctx.db);
    expect(rules.enabled).toBe(true);
    const all = (await ctx.db.query<any>('SELECT confidence, review_reasons FROM intel_proposals')).rows;
    expect(all.some((p) => passesAutoRules(rules, { confidence: p.confidence, grade: 'A', reasons: p.review_reasons }))).toBe(false);
  });

  it('uses only Hub vocabulary, and no bill is in force', async () => {
    const recs = (await ctx.db.query<any>(`SELECT title, kind, fields, extras FROM intel_proposals WHERE target_type = 'record'`)).rows;
    const pre = Object.entries(LEGAL_STATUSES).filter(([, v]) => v.group === 'pre').map(([k]) => k);
    for (const p of recs) {
      const f = p.fields;
      expect(f.kind).toBe(p.kind);
      expect(Object.keys(SUBTYPES[f.kind as Kind]), p.title).toContain(f.subtype);
      if (f.status != null) expect(Object.keys(statusesFor(f.kind)), p.title).toContain(f.status);
      for (const t of f.themes) expect(THEMES.map(([c]) => c)).toContain(t);
      for (const s of f.sectors) expect(SECTORS.map(([c]) => c)).toContain(s);
      if (p.extras.snapshot.instrument_type === 'bill') {
        expect(f.subtype, p.title).toBe('bill');
        expect([null, 'withdrawn', ...pre], p.title).toContain(f.status);
        expect(f.in_force_on ?? f.adopted_on, p.title).toBeUndefined();
      }
    }
    expect(recs.filter((p) => p.extras.snapshot.instrument_type === 'bill').length).toBeGreaterThan(40);
    const inst = (await ctx.db.query<any>(`SELECT fields, country FROM intel_proposals WHERE target_type = 'institution'`)).rows;
    for (const p of inst) { expect(Object.keys(INSTITUTION_TYPES)).toContain(p.fields.type); expect(p.fields.name).not.toMatch(/^(none|unknown)/i); expect(p.country).toBeTruthy(); }
    // The EU AI Act is listed in europe.json and in international.json: proposed once, under the EU.
    expect(recs.filter((p) => /2024\/1689/.test(p.title) && /Artificial Intelligence Act/.test(p.title) && !/amending/.test(p.title)).length).toBe(1);
  });

  it('is idempotent: a second run creates nothing', async () => {
    const again = await importSnapshot(ctx.db, DIR);
    expect(again.created).toEqual({ records: 0, institutions: 0, byRegion: {} });
    expect(again.duplicates).toBe(first.created.records + first.created.institutions + first.duplicates);
    expect(again.unmapped.length).toBe(first.unmapped.length);
    expect((await ctx.db.query<{ n: number }>('SELECT count(*)::int AS n FROM intel_proposals')).rows[0]!.n).toBe(first.created.records + first.created.institutions);
  });

  it('the review queue can be filtered to the snapshot', async () => {
    await ctx.db.query('INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,$3,$4,false)', ['ed@x.org', 'ed', 'editor', await hashSecret('correct horse battery')]);
    const W = { 'x-admin-request': '1' };
    const res = await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...W }, body: JSON.stringify({ email: 'ed@x.org', password: 'correct horse battery' }) });
    const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0]!;
    const list = async (qs: string) => (await (await ctx.app.request(`/admin/api/intel/proposals?${qs}`, { headers: { cookie, ...W } })).json()) as any;
    await ctx.db.query(`INSERT INTO intel_proposals (target_type, action, country, kind, title, fields, review_reasons) VALUES ('record','create','XK','policy','Entered by hand','{}'::jsonb,'{Entered by an editor}')`);
    const all = await list('country=XK'), snap = await list('country=XK&origin=snapshot');
    expect(all.total).toBe(snap.total + 1);
    expect(all.items.find((p: any) => p.title === 'Entered by hand').snapshot).toBeNull();
    expect((await list('origin=snapshot')).items[0].snapshot).toBe('2026-11');
    await ctx.db.query(`DELETE FROM intel_proposals WHERE title = 'Entered by hand'`);
  });

  it('an approved proposal becomes a valid record and institution (the mapping fits the approval code)', async () => {
    const law = (await ctx.db.query<any>(`SELECT id, country, title, fields FROM intel_proposals WHERE target_type = 'record' AND kind = 'legal' AND fields->>'subtype' = 'law' AND fields->>'official_url' IS NOT NULL AND country = 'KR' LIMIT 1`)).rows[0];
    const rid = await applyProposal(ctx.db, law.id, { actor: 'Test Editor', publish: true, note: 'Checked against the official text' });
    const rec = (await get(ctx, `/v1/intel/records/${rid}`)).data;
    expect(rec.record).toMatchObject({ title: law.title, kind: 'legal', subtype: 'law', country: 'KR', verification: 'human', evidence_grade: 'A' });
    expect(rec.evidence.length).toBeGreaterThan(0);
    expect(rec.evidence.map((e: { url: string }) => e.url)).toContain(law.fields.official_url);
    expect((await get(ctx, '/v1/intel/records')).data.total).toBe(1);
    // One of each kind and status the import produced goes through the same code without error.
    const kinds = (await ctx.db.query<any>(`SELECT DISTINCT ON (kind, fields->>'subtype', fields->>'status') id FROM intel_proposals WHERE status = 'pending' AND target_type = 'record'`)).rows;
    for (const k of kinds) await applyProposal(ctx.db, k.id, { actor: 'Test Editor', publish: false });
    const inst = (await ctx.db.query<any>(`SELECT id, title FROM intel_proposals WHERE target_type = 'institution' AND status = 'pending' AND country = 'KR' LIMIT 1`)).rows[0];
    const iid = await applyProposal(ctx.db, inst.id, { actor: 'Test Editor', publish: true });
    expect((await ctx.db.query<any>('SELECT name, state FROM intel_institutions WHERE id = $1', [iid])).rows[0]).toEqual({ name: inst.title, state: 'published' });
    // Approved rows are not proposed again.
    expect((await importSnapshot(ctx.db, DIR)).created).toEqual({ records: 0, institutions: 0, byRegion: {} });
  });
});

describe('retired tables (migration 025)', () => {
  it('are dropped when empty', async () => {
    const ctx = await setup();
    const left = (await ctx.db.query<{ t: string }>(`SELECT tablename AS t FROM pg_tables WHERE tablename IN ('briefing_deliveries','hub_document_events','hub_documents','policy_proposals')`)).rows;
    expect(left).toEqual([]);
  });
});

describe('country profile: latest news', () => {
  it('lists up to five published articles about the country, newest first', async () => {
    const ctx = await setup();
    for (let i = 1; i <= 6; i++) await ctx.db.query(`INSERT INTO news_stories (status, slug, headline, category, jurisdictions, published_at) VALUES ('published', $1, $2, 'policy', '{XK,AL}', now() - ($3 || ' hours')::interval)`, [`kosovo-${i}`, `Kosovo story ${i}`, String(i)]);
    await ctx.db.query(`INSERT INTO news_stories (status, slug, headline, jurisdictions, published_at) VALUES ('approved', 'kosovo-draft', 'Not published', '{XK}', now()), ('published', 'elsewhere', 'Another country', '{RS}', now())`);
    const d = (await get(ctx, '/v1/intel/countries/kosovo')).data;
    expect(d.news.map((n: any) => n.slug)).toEqual(['kosovo-1', 'kosovo-2', 'kosovo-3', 'kosovo-4', 'kosovo-5']);
    expect(d.news[0]).toMatchObject({ headline: 'Kosovo story 1', category: 'policy' });
    expect(d.news[0].published_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect((await get(ctx, '/v1/intel/countries/serbia')).data.news.length).toBe(1);
  });
});
