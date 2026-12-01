// Step 2 of the observatories as products (docs/OBSERVATORIES.md §25–§27; migrations 311–313): the AI Safety & Alignment
// and AI Geopolitics & Strategic Intelligence trackers — record types and their hard rules, the quote-checking rule, the
// collectors (curated official pages checked word for word; the Federal Register's written inclusion rule; the delivery
// rule over the frameworks tracker), the tracker definitions (upkeep, inclusion, questions) and the new chart forms.
// No network (fake fetchers, invented sample data marked "sample"), no AI.
import { describe, expect, it } from 'vitest';
import { setup } from './helpers.js';
import type { Db } from '../src/db.js';
import { createRecord, type Actor } from '../src/modules/observatory/store.js';
import { quoteForm, quoteFound } from '../src/modules/observatories/quoted.js';
import { SAFETY_FRAMEWORKS, FRAMEWORKS, domainsOf, collectFrameworks, linkFrameworkSources } from '../src/modules/datasets/safety-frameworks/index.js';
import { SAFETY_COMMITMENTS, INSTRUMENTS, namedInList, deliveryProposal, canonicalDeveloper } from '../src/modules/datasets/safety-commitments/index.js';
import { STRATEGIC_MEASURES, CURATED_MEASURES, FR_RELEVANT, FR_EXCLUDED, FR_PROCEDURAL, firstSentences, collectGovernanceFeed, linkGovernanceFeedSources } from '../src/modules/datasets/strategic-measures/index.js';
import { OBSERVATORY_PRODUCTS } from '../src/modules/observatories/trackers/registry.js';
import { INVESTMENTS, INVESTMENTS_CHART, INVESTMENTS_PUBLIC_RULE } from '../src/modules/observatories/trackers/safety-geopolitics.js';
import { chartData, trackerRows } from '../src/modules/observatories/trackers/query.js';
import { observatoryRelated } from '../src/modules/observatories/trackers/method.js';
import { CODE_SOURCES } from '../src/modules/sources/code-sources.js';
import { GATED_DATASETS } from '../src/modules/publishing/monthly-gate.js';
import { RUN_DATASETS } from '../src/jobs/monthly-update.js';
import { scheduleObservatoryCollection } from '../src/jobs/observatories-collect.js';

process.env.CRAWL_HOST_GAP_MS = '0';
const SYSTEM: Actor = { name: 'test collector', kind: 'system' };
const NEW = ['safety-commitments', 'safety-frameworks', 'strategic-measures'];

async function registerSource(db: Db, id: string) {
  const s = CODE_SOURCES.find((x) => x.id === id)!;
  await db.query(`INSERT INTO src_sources (id, name, country, category, official, authority_tier, authority_basis, origin, added_by, connector, connector_config, collection, access, enabled, datasets, website)
    VALUES ($1,$2,'INT','government',true,1,'code','code','test',$3,'{}'::jsonb,$4,$5,$6,$7,$8) ON CONFLICT (id) DO NOTHING`, [s.id, s.name, s.connector, s.collection, s.access, s.enabled, s.datasets, s.website]);
}
const html = (body: string) => new Response(`<html><body>${body}</body></html>`, { headers: { 'content-type': 'text/html' } });

const framework = (key: string, f: Record<string, unknown> = {}) => ({ key, origin: 'collector:test', fields: { title: `Sample Developer — Sample Framework ${key} (sample)`, developer_name: 'Sample Developer',
  framework_name: 'Sample Framework (sample)', version_label: key, published_on: '2024-06-01', date_quote: `Sample Framework ${key} Published: June 1, 2024 (sample)`, document_url: `https://dev.example.org/${key}.pdf`,
  risk_domains: ['cbrn'], domains_basis: 'keyword_rule', domain_quotes: ['biological weapons (sample)'], ...f },
  sources: [{ url: `https://dev.example.org/${key}.pdf`, title: 'Sample framework (sample)', source_type: 'developer_document', role: 'establishes_status' }] });

describe('migrations 311–313: three record types of the observatories, unlisted, with their hard rules', () => {
  it('registers the datasets unlisted, gated and in the monthly cycle; the database refuses unquoted or unevidenced items', async () => {
    const { db } = await setup();
    for (const id of NEW) {
      expect((await db.query<any>(`SELECT kind, status, public FROM ds_datasets WHERE id = $1`, [id])).rows[0]).toEqual({ kind: 'observatory', status: 'in_development', public: false });
      expect(GATED_DATASETS).toContain(id);
      expect(RUN_DATASETS).toContain(id);
    }
    expect((await createRecord(db, SAFETY_FRAMEWORKS, framework('a'), SYSTEM)).created).toBe(true);
    await expect(createRecord(db, SAFETY_FRAMEWORKS, framework('b', { date_quote: null }), SYSTEM)).rejects.toThrow(/osf_quoted/);
    await expect(createRecord(db, SAFETY_FRAMEWORKS, framework('c', { title: 'Sample Developer has the best framework (sample)' }), SYSTEM)).rejects.toThrow(/osf_never_ranks|Never a ranking/);
    const promise = (key: string, f: Record<string, unknown> = {}) => ({ key, origin: 'collector:test', fields: { title: `Sample Developer — sample instrument ${key} (sample)`, developer_name: 'Sample Developer', instrument: 'other',
      promise_quote: 'to publish a sample framework by the sample summit (sample)', promise_url: 'https://gov.example.org/commitments', named_quote: 'The following organisations (sample):', made_on: '2024-05-21', delivery_status: 'not_assessed', ...f } });
    expect((await createRecord(db, SAFETY_COMMITMENTS, promise('p1'), SYSTEM)).created).toBe(true);
    await expect(createRecord(db, SAFETY_COMMITMENTS, promise('p2', { delivery_status: 'done' }), SYSTEM)).rejects.toThrow(/osc_delivery_evidenced/);
    await expect(createRecord(db, SAFETY_COMMITMENTS, promise('p3', { named_quote: null }), SYSTEM)).rejects.toThrow(/osc_quoted/);
    const measure = (key: string, f: Record<string, unknown> = {}) => ({ key, origin: 'collector:test', fields: { title: `Sample measure ${key} (sample)`, track: 'threshold', jurisdiction: 'EU', threshold_log10: 25,
      threshold_unit: 'training_operations', article: 'Article 1 (sample)', source_url: 'https://gov.example.org/act', source_quote: 'a threshold of 10^25 FLOP (sample)', evidence_status: 'official_record', ...f } });
    // the dividing rule (migration 355): a threshold or an export control is a governance instrument — Law & Standards only
    await expect(createRecord(db, STRATEGIC_MEASURES, measure('m1'), SYSTEM)).rejects.toThrow(/ogm_investments_only/);
    await expect(createRecord(db, STRATEGIC_MEASURES, measure('m2', { track: 'export_control', measure_type: 'export_rule' }), SYSTEM)).rejects.toThrow(/ogm_investments_only/);
    const inv = { track: 'investment', measure_type: 'public_investment', amount_text: '€1 billion (sample)', amount_value: 1e9, currency: 'EUR', threshold_log10: null, threshold_unit: null, article: null };
    expect((await createRecord(db, STRATEGIC_MEASURES, measure('m3', inv), SYSTEM)).created).toBe(true);
    await expect(createRecord(db, STRATEGIC_MEASURES, measure('m4', { ...inv, amount_value: null, currency: null }), SYSTEM)).rejects.toThrow(/ogm_track_fields/);
  });
});

describe('the written quote rule and the keyword rules', () => {
  it('compares quotes after the written normalisation only: whitespace, typographic quotes, broken words, flattened exponents', () => {
    const page = quoteForm('greater than 1026 integer or floating-point operations; “Trust- worthy”  AI — sample');
    expect(quoteFound(page, 'greater than 10^26 integer or floating-point operations')).toBe(true);
    expect(quoteFound(page, '"Trustworthy" AI - sample')).toBe(true);
    expect(quoteFound(page, 'greater than 10^25 integer')).toBe(false);
  });
  it('codes risk domains from the quoted words by written rules, never guessed', () => {
    expect(domainsOf(['chemical and biological weapons', 'Cyber: attacks', 'AI Self-improvement capabilities'])).toEqual(['cbrn', 'cyber', 'ai_rnd']);
    expect(domainsOf(['undermine effective human control', 'harmful manipulation at scale'])).toEqual(['loss_of_control', 'manipulation']);
    expect(domainsOf(['a general statement of values (sample)'])).toEqual([]);
    for (const f of FRAMEWORKS) {
      expect(f.date_quote.length, f.key).toBeGreaterThan(8);
      expect(f.published_on, `${f.key}: a date the source gives, never a made-up day`).toMatch(/^\d{4}(-\d{2}(-\d{2})?)?$/);
      if (f.dateBasis) expect(f.dateEvidence, f.key).toBeTruthy();
    }
    // an "applicable from" line is not a publication date: NVIDIA's month comes from the PDF metadata (fact-check of 1 Dec 2026)
    expect(FRAMEWORKS.find((f) => f.key.startsWith('nvidia'))).toMatchObject({ published_on: '2025-02', dateBasis: 'document_metadata' });
    expect(FRAMEWORKS.find((f) => f.key === 'xai-rmf-draft-2025-02')).toMatchObject({ dateBasis: 'file_name', dateEvidence: '2025.02.20' });
    expect(FRAMEWORKS.filter((f) => f.developer === 'Anthropic').map((f) => f.version)).toEqual(expect.arrayContaining(['Version 2.0', 'Version 3.2', 'Version 3.3', 'Version 3.4']));
    // the EU Code's date is the Code's publication, never a signature date
    const eu = INSTRUMENTS.find((i) => i.key === 'eu_gpai_code_2025')!;
    expect(eu.made_on_basis).toMatch(/not the date this developer signed/);
    expect(eu.signed_note).toMatch(/not stated by the Commission/);
  });
});

describe('collectors (candidates only)', () => {
  it('frameworks: a version is a candidate only when every quote is still in its document; a changed document is noted', async () => {
    const { db } = await setup();
    await registerSource(db, 'int-obs-safety-framework-documents');
    await linkFrameworkSources(db);
    const keep = FRAMEWORKS.find((f) => f.key === 'openai-pf-2')!;
    const fetcher = async (url: string) => {
      if (url.endsWith('/robots.txt')) return new Response('User-agent: *\nAllow: /');
      if (url === keep.url) return html(`<h1>${keep.date_quote}</h1>${[...keep.domain_quotes, ...keep.thresholds].map((q) => `<p>${q}</p>`).join('')}`);
      return html('A changed sample page (sample)');
    };
    const r = await collectFrameworks(db, { fetcher: fetcher as any });
    expect(r.ok).toBe(true);
    expect(r.created).toBe(1);
    expect(r.notes.some((n) => /quote\(s\) no longer found|not read/.test(n))).toBe(true);
    const row = (await db.query<any>(`SELECT o.state, f.risk_domains, f.domains_basis FROM obs_records o JOIN osf_frameworks f ON f.id = o.id`)).rows[0];
    expect(row).toEqual({ state: 'candidate', risk_domains: ['cbrn', 'cyber', 'ai_rnd', 'loss_of_control'], domains_basis: 'keyword_rule' });
  });

  it('commitments: a name counts only inside the page\'s own list; delivery is proposed from the frameworks tracker by the written rule', async () => {
    const { db } = await setup();
    const seoul = INSTRUMENTS.find((i) => i.key === 'seoul_frontier_2024')!;
    const page = { form: quoteForm(`Intro mentions Sample Labs. ${seoul.list_start} Alpha Sample Beta ${seoul.list_end} Gamma`) } as any;
    expect(namedInList(page, seoul, 'Alpha Sample')).toBe(true);
    expect(namedInList(page, seoul, 'Gamma')).toBe(false);
    expect(namedInList(page, seoul, 'Sample Labs')).toBe(false);
    expect(canonicalDeveloper('Google DeepMind')).toBe(canonicalDeveloper('Google'));
    await createRecord(db, SAFETY_FRAMEWORKS, framework('v1', { published_on: '2024-06-01' }), SYSTEM);
    await createRecord(db, SAFETY_FRAMEWORKS, framework('v2', { published_on: '2025-03-01' }), SYSTEM);
    const d = await deliveryProposal(db, 'Sample Developer', '2025-02-10');
    expect(d).toMatchObject({ delivery_status: 'done', delivery_on: '2024-06-01' });
    expect((await deliveryProposal(db, 'Sample Developer', '2024-01-01'))).toMatchObject({ delivery_status: 'done_after_due', delivery_on: '2024-06-01' });
    expect(await deliveryProposal(db, 'Nobody (sample)', '2025-02-10')).toBeNull();
  });

  it('export controls: the Federal Register rule feeds Law & Standards candidates (never twice), keeping AI-chip rules and dropping procedural ones', async () => {
    const { db } = await setup();
    await registerSource(db, 'us-federal-register-bis');
    await registerSource(db, 'int-obs-geopolitics-official-pages');
    await linkGovernanceFeedSources(db);
    expect(FR_RELEVANT.test('Revision to License Review Policy for Advanced Computing Commodities')).toBe(true);
    expect(FR_EXCLUDED.test('Public Briefing on Framework for Artificial Intelligence Diffusion')).toBe(true);
    const doc = (n: string, title: string, abstract: string) => ({ document_number: n, title, abstract, html_url: `https://www.federalregister.gov/documents/${n}`, pdf_url: null, publication_date: '2025-01-15', type: 'Rule' });
    const fetcher = async (url: string) => {
      if (url.endsWith('/robots.txt')) return new Response('User-agent: *\nAllow: /api/');
      return new Response(JSON.stringify({ count: 3, results: [
        doc('2099-00001', 'Sample Controls on Advanced Computing Items (sample)', 'In this rule, BIS revises controls on advanced computing items. A second sample sentence.'),
        doc('2099-00002', 'Public Briefing on Sample Controls (sample)', 'BIS will host a briefing on advanced computing (sample).'),
        doc('2099-00003', 'Additions to the Entity List (sample)', 'BIS adds 7 sample entities to the Entity List.'),
      ] }), { headers: { 'content-type': 'application/json' } });
    };
    const r = await collectGovernanceFeed(db, 'us-federal-register-bis', { fetcher: fetcher as any });
    expect(r).toMatchObject({ ok: true, proposals: 1 });
    const rows = (await db.query<any>(`SELECT status, fields->>'subtype' AS subtype, extras->>'fr_document_number' AS fr, evidence->0->>'quote' AS quote FROM intel_proposals WHERE extras->>'feed' = 'governance-feed'`)).rows;
    expect(rows).toEqual([{ status: 'pending', subtype: 'export_control', fr: '2099-00001', quote: 'In this rule, BIS revises controls on advanced computing items. A second sample sentence.' }]);
    expect((await collectGovernanceFeed(db, 'us-federal-register-bis', { fetcher: fetcher as any })).proposals).toBe(0);   // never twice
    expect((await db.query(`SELECT 1 FROM ogm_measures`)).rows).toEqual([]);   // nothing stored in the observatory
    expect(CURATED_MEASURES.every((m) => m.track !== 'investment' || (m.currency && m.amount_text))).toBe(true);
    // the quote is the abstract's first two sentences, never cut inside an abbreviation (fact-check of 1 Dec 2026)
    expect(firstSentences('BIS adds 140 entities. They act against the U.S. Government\'s interests (sample). A third sentence.')).toBe('BIS adds 140 entities. They act against the U.S. Government\'s interests (sample).');
    expect(firstSentences('The rule covers "U.S. person" activities of Sample Inc. and others (sample). It ends here.')).toBe('The rule covers "U.S. person" activities of Sample Inc. and others (sample). It ends here.');
    expect(firstSentences('One sentence only (sample).')).toBe('One sentence only (sample).');
    // procedural notices are excluded; a rule that also extends a comment period is kept
    expect(FR_PROCEDURAL.test('On October 13, 2022, BIS published a rule (sample). This document extends the deadline for written comments to January 31, 2023.')).toBe(true);
    expect(FR_PROCEDURAL.test('This notification extends the deadline for submission of written comments on both rules (sample).')).toBe(true);
    expect(FR_PROCEDURAL.test('BIS is revising the EAR (sample), adding due diligence measures and extending the deadline for written comments.')).toBe(false);
  });

  it('the monthly cycle queues the three new collectors', async () => {
    const { db } = await setup();
    const q = await scheduleObservatoryCollection(db, { runId: 1 });
    expect(q).toHaveProperty('safety_frameworks');
    expect(q).toHaveProperty('safety_commitments');
    expect(q).toHaveProperty('strategic_measures');
  });
});

describe('the two products: maintainable trackers, key questions, the new chart forms', () => {
  it('every step-2 tracker states its update path, sources, review load, what happens when a source breaks and who maintains it', () => {
    for (const k of ['ai-safety', 'ai-geopolitics'] as const) {
      const p = OBSERVATORY_PRODUCTS[k];
      expect(p.stage).toBe('active');
      expect(p.questions!.length).toBeGreaterThanOrEqual(3);
      for (const q of p.questions!) for (const c of q.charts) expect(p.charts.map((x) => x.id), `${k}.${q.id}`).toContain(c);
      expect(p.charts.map((c) => c.id)).toContain(p.leadChart);
      for (const q of p.questions!) expect(q.charts, 'the lead chart is not repeated in a question').not.toContain(p.leadChart);
      for (const t of p.trackers) {
        expect(t.upkeep, t.key).toBeTruthy();
        expect(t.upkeep!.sources.length + t.upkeep!.maintainer.length + t.upkeep!.onBreak.length, t.key).toBeGreaterThan(20);
        expect(t.inclusion?.length, t.key).toBeGreaterThan(0);
      }
    }
    expect(OBSERVATORY_PRODUCTS['ai-safety'].trackers.find((t) => t.key === 'research')!.dataset).toBe('research-publications');   // a view, not a copy
    // investments stay out of the public page until the tracker holds ≥ 10 items from ≥ 6 jurisdictions (lead decision)
    expect(OBSERVATORY_PRODUCTS['ai-geopolitics'].trackers.map((t) => t.key)).not.toContain('investments');
    expect(INVESTMENTS_PUBLIC_RULE).toEqual({ minItems: 10, minJurisdictions: 6 });
    expect(INVESTMENTS.upkeep!.pointInTime).toBeTruthy();
    expect(OBSERVATORY_PRODUCTS['ai-geopolitics'].charts.find((c) => c.id === 'threshold_scale')!.note).toMatch(/California/);
  });

  it('charts: a state matrix, a scale per unit and amounts per currency — computed by written rules, never summed across currencies', async () => {
    const { db } = await setup();
    await createRecord(db, SAFETY_FRAMEWORKS, framework('f1'), SYSTEM);
    await createRecord(db, SAFETY_COMMITMENTS, { key: 'c1', origin: 'collector:test', fields: { title: 'Sample Developer — Seoul sample (sample)', developer_name: 'Sample Developer', instrument: 'seoul_frontier_2024',
      promise_quote: 'to publish a sample framework by the sample summit (sample)', promise_url: 'https://gov.example.org/c', named_quote: 'The following organisations (sample):', made_on: '2024-05-21',
      delivery_status: 'done', delivery_url: 'https://dev.example.org/f1.pdf', delivery_quote: 'Sample Framework f1 Published: June 1, 2024 (sample)' } }, SYSTEM);
    const inv = (key: string, currency: string, value: number) => ({ key, origin: 'collector:test', fields: { title: `Sample investment ${key} (sample)`, track: 'investment', jurisdiction: 'EU', amount_text: `${value} (sample)`,
      amount_value: value, currency, measure_type: 'public_investment', event_date: '2025-01-01', source_url: 'https://gov.example.org/i', source_quote: 'a sample investment (sample)', evidence_status: 'announced_by_actor' } });
    await createRecord(db, STRATEGIC_MEASURES, inv('i1', 'EUR', 1e9), SYSTEM);
    await createRecord(db, STRATEGIC_MEASURES, inv('i2', 'CAD', 2e9), SYSTEM);
    const safety = OBSERVATORY_PRODUCTS['ai-safety'], geo = { ...OBSERVATORY_PRODUCTS['ai-geopolitics'] };
    // the amounts form is tested with the (not yet public) investments tracker put in place for this test only
    const real = OBSERVATORY_PRODUCTS['ai-geopolitics'];
    OBSERVATORY_PRODUCTS['ai-geopolitics'] = { ...real, trackers: [...real.trackers, INVESTMENTS], charts: [...real.charts, INVESTMENTS_CHART] };
    const m = await chartData(db, 'ai-safety', safety.charts.find((c) => c.id === 'commitments_matrix')!, 'preview') as any;
    expect(m.cells[0]).toMatchObject({ row: 'Sample Developer', column: 'seoul_frontier_2024', parts: [{ key: 'done', n: 1 }] });
    expect(m.series.map((s: any) => s.key)).toEqual(['done']);
    const a = await chartData(db, 'ai-geopolitics', INVESTMENTS_CHART, 'preview') as any;
    expect(a.groups.map((g: any) => g.key).sort()).toEqual(['CAD', 'EUR']);
    expect(a.points.map((p: any) => p.value).sort()).toEqual([1e9, 2e9]);
    expect(a).not.toHaveProperty('total');
    expect(a.points.map((p: any) => p.stated).sort()).toEqual(['C$ 2 billion', '€ 1 billion']);
    expect((await chartData(db, 'ai-geopolitics', INVESTMENTS_CHART, 'public') as any).points).toEqual([]);
    OBSERVATORY_PRODUCTS['ai-geopolitics'] = real;
    expect(geo.key).toBe('ai-geopolitics');
    const rel = await observatoryRelated(db, 'ai-geopolitics');
    expect(rel.items.map((x) => x.href)).toContain('/intelligence-hub/policies/');
  }, 180_000);

  it('every key question whose tracker holds items answers with a non-empty chart, on all six observatories', async () => {
    const { db } = await setup();
    const today = new Date().toISOString().slice(0, 10);
    await createRecord(db, SAFETY_FRAMEWORKS, framework('k1', { published_on: today }), SYSTEM);
    await createRecord(db, SAFETY_COMMITMENTS, { key: 'k2', origin: 'collector:test', fields: { title: 'Sample Developer — Seoul sample k2 (sample)', developer_name: 'Sample Developer', instrument: 'seoul_frontier_2024',
      promise_quote: 'to publish a sample framework by the sample summit (sample)', promise_url: 'https://gov.example.org/c', named_quote: 'The following organisations (sample):', made_on: today, delivery_status: 'not_assessed' } }, SYSTEM);
    const m = (key: string, f: Record<string, unknown>) => createRecord(db, STRATEGIC_MEASURES, { key, origin: 'collector:test', fields: { title: `Sample measure ${key} (sample)`, jurisdiction: 'US', event_date: today,
      source_url: 'https://gov.example.org/m', source_quote: 'a sample measure (sample)', evidence_status: 'official_record', ...f } }, SYSTEM);
    // governance instruments are Law & Standards items, read by the observatory through its views
    const rec = (await db.query<{ id: string }>(`INSERT INTO intel_records (kind, subtype, title, country, state, created_by) VALUES ('legal','executive_order','Sample executive order (sample)','US','published','test') RETURNING id::text AS id`)).rows[0]!.id;
    await db.query(`INSERT INTO lpm_threshold_values (record_id, value_text, value_log10, unit, article, quote, source_url, status, event_date, jurisdiction, title, origin)
      VALUES ($1,'10^26 operations (sample)',26,'training_operations','Sec. 1 (sample)','a threshold of 10^26 operations (sample)','https://gov.example.org/t','in_force',$2,'US','Sample threshold (sample)','manual')`, [rec, today]);
    await db.query(`INSERT INTO intel_proposals (target_type, action, country, kind, title, fields, extras, evidence, status) VALUES ('record','create','US','legal','Sample export rule (sample)',
      $1::jsonb, $2::jsonb, '[{"field":"title","quote":"a sample rule (sample)","url":"https://gov.example.org/e"}]'::jsonb, 'pending')`,
      [JSON.stringify({ kind: 'legal', subtype: 'export_control', title: 'Sample export rule (sample)', official_url: 'https://gov.example.org/e' }), JSON.stringify({ measure_type: 'export_rule', event_date: today })]);
    await m('k5', { track: 'investment', measure_type: 'public_investment', amount_text: '€1 billion (sample)', amount_value: 1e9, currency: 'EUR' });
    const hasData = (c: any) => (c.points?.length ?? 0) > 0 || (c.cells?.length ?? 0) > 0 || (c.bars ?? []).some((b: any) => b.total > 0) || (c.series ?? []).some((x: any) => (x.points ?? []).some((p: any) => p.n > 0));
    let checked = 0;
    for (const [key, p] of Object.entries(OBSERVATORY_PRODUCTS)) {
      for (const q of p.questions ?? []) {
        expect((q.charts?.length ?? 0) + (q.headlines?.length ?? 0), `${key}.${q.id} has a chart or a figure`).toBeGreaterThan(0);
        for (const id of q.charts) {
          const spec = p.charts.find((c) => c.id === id)!;
          const def = p.trackers.find((t) => t.key === spec.tracker)!;
          if (def.view === 'profiles') continue;
          const items = (await trackerRows(db, def, {}, 'preview')).total;
          if (!items) continue;
          const c = await chartData(db, key, spec, 'preview') as any;
          expect(hasData(c), `${key}.${q.id}: chart ${id} is empty although ${def.key} holds ${items} item(s)`).toBe(true);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThanOrEqual(5);
  }, 240_000);

  it('no duplication: a governance instrument appears in exactly one store, and the observatory only views it', async () => {
    const { db } = await setup();
    // the observatory store holds no live threshold or export control; every moved item is archived and traced
    expect((await db.query(`SELECT 1 FROM ogm_measures m JOIN obs_records o ON o.id = m.id WHERE m.track <> 'investment' AND o.state <> 'archived'`)).rows).toEqual([]);
    expect((await db.query(`SELECT 1 FROM lsg_moves l JOIN obs_records o ON o.id = l.obs_id WHERE o.state <> 'archived'`)).rows).toEqual([]);
    // the views read Law & Standards; the trackers are views (nothing of their own)
    const geo = OBSERVATORY_PRODUCTS['ai-geopolitics'];
    for (const k of ['thresholds', 'export_controls']) expect(geo.trackers.find((t) => t.key === k)).toMatchObject({ fromView: true, dataset: 'law-and-standards' });
    // a Federal Register rule is at most one Law & Standards proposal or record
    expect((await db.query(`SELECT extras->>'fr_document_number' AS fr FROM intel_proposals WHERE extras->>'fr_document_number' IS NOT NULL AND status <> 'superseded' GROUP BY 1 HAVING count(*) > 1`)).rows).toEqual([]);
    // a threshold value is attached to exactly one instrument (its record or its candidate)
    expect((await db.query(`SELECT 1 FROM lpm_threshold_values WHERE (record_id IS NULL) = (proposal_id IS NULL)`)).rows).toEqual([]);
  });
});
