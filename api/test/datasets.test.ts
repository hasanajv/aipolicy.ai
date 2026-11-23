// M1.4 — dataset metadata registry and GET /v1/datasets.
import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import { METHODOLOGY } from '../src/incidents/constants.js';
import { citationFor } from '../src/modules/publishing/datasets.js';

// Migration 110 (owner's instruction of 18 Nov 2026, evening): the Enforcement & Litigation Tracker and the Procurement & Vendor
// Database are listed like the existing databases; migrations 125, 130, 136, 141 and 146 list the Impact Assessment Registry,
// the Evaluation & Audit Observatory, the Standards Implementation Tracker, the Accountability & Remedy Observatory and the
// Governance Implementation Observatory in the same way (ordered by position: impact-assessments 110, procurement 120,
// evaluations 130, enforcement 140, accountability 150, governance-implementation 160, standards-implementation 170).
const PUBLIC = ['incident-map', 'bias-registry', 'law-and-standards', 'algorithm-register', 'impact-assessments', 'procurement', 'evaluations', 'enforcement', 'accountability', 'governance-implementation', 'standards-implementation'];
// No observatory is planned any more (governance-implementation left 'planned' with migration 145).
const PLANNED: string[] = [];
// In development but not listed publicly: none since migration 146 (the Governance Implementation Observatory is listed).
const UNLISTED: string[] = [];
const siteJson = (p: string) => JSON.parse(fs.readFileSync(new URL(`../../site/src/content/${p}`, import.meta.url), 'utf8'));

describe('GET /v1/datasets', () => {
  it('lists the four existing datasets with their metadata, and never a planned observatory', async () => {
    const ctx = await setup();
    const res = await ctx.call('GET', '/v1/datasets');
    expect(res.status).toBe(200);
    const body = await res.json() as { items: any[]; total: number };
    expect(body.items.map((d) => d.id)).toEqual(PUBLIC);
    for (const d of body.items) {
      expect(d.name).toBeTruthy();
      expect(d.description).toBeTruthy();
      expect(d.methodology_url).toMatch(/^\//);
      expect(Array.isArray(d.limitations)).toBe(true);
      expect(d.limitations.length).toBeGreaterThan(0);
      expect(d.update).toHaveProperty('frequency');
      expect(d).toHaveProperty('licence');
      expect(d).toHaveProperty('citation');
      expect(d).toHaveProperty('version');
      expect(d.records).toBeTypeOf('object');
      // internal columns are not part of the public shape
      expect(d).not.toHaveProperty('updated_by');
      expect(d).not.toHaveProperty('position');
    }
    for (const id of [...PLANNED, ...UNLISTED, 'news', 'weekly']) expect((await ctx.call('GET', `/v1/datasets/${id}`)).status).toBe(404);
    expect((await ctx.call('GET', '/v1/datasets/no-such')).status).toBe(404);
    expect((await ctx.call('GET', '/v1/datasets/%27%3B')).status).toBe(404);
  });

  it('the database refuses to make a planned observatory public', async () => {
    const ctx = await setup();
    // No dataset is planned since migration 145 (standards-implementation: 135; accountability: 140; governance-implementation: 145): put one back to test the rule.
    expect((await ctx.db.query(`SELECT count(*)::int AS n FROM ds_datasets WHERE status = 'planned'`)).rows[0]).toEqual({ n: 0 });
    await ctx.db.query(`UPDATE ds_datasets SET status = 'planned', public = false WHERE id = 'governance-implementation'`);
    await expect(ctx.db.query(`UPDATE ds_datasets SET public = true WHERE id = 'governance-implementation'`)).rejects.toThrow();
  });

  it('reads record counts live from the datasets\' own tables, with their public filter', async () => {
    const ctx = await setup();
    const law = async () => (await (await ctx.call('GET', '/v1/datasets/law-and-standards')).json() as any).records;
    expect(await law()).toEqual({ records: 0, jurisdictions: 0, institutions: 0 });
    await ctx.db.query(`INSERT INTO intel_records (kind, subtype, title, country, state) VALUES ('legal','law','Published act','FR','published'), ('legal','law','Draft in review','DE','awaiting_verification')`);
    expect(await law()).toEqual({ records: 1, jurisdictions: 1, institutions: 0 });
    const im = async () => (await (await ctx.call('GET', '/v1/datasets/incident-map')).json() as any).records;
    await ctx.db.query(`INSERT INTO im_cases (id, key, title, country, state) VALUES ('IM-AAAAAA','k1','A case','NL','published'), ('IM-BBBBBB','k2','In review','NL','in_review')`);
    expect((await im()).cases).toBe(1);
    const reg = (await (await ctx.call('GET', '/v1/datasets/algorithm-register')).json() as any);
    expect(reg.records).toEqual({ systems: 0, jurisdictions: 0, sources_listed: 0, sources_ingested: 0 });
  });

  it('Bias Registry: aggregates only, and not even a total below the publication threshold', async () => {
    const ctx = await setup({ REGISTRY_PUBLIC_MIN: '2', REGISTRY_CELL_MIN: '1' });
    const get = async () => (await (await ctx.call('GET', '/v1/datasets/bias-registry')).json()) as any;
    const insert = (ref: string, publish: boolean) => ctx.db.query(`INSERT INTO reports (ref, consent_version, expires_on, claim_hash, sector, decision_outcome, country, ai_involvement, severity, consent_publish)
      VALUES ($1,'v1', current_date + 30, $2, 'x','x','AT','x', 3, $3)`, [ref, `h-${ref}`, publish]);
    await insert('R-1', true);
    let d = await get();
    expect(d.aggregate_only).toBe(true);
    expect(d.records).toEqual({ reports_in_public_statistics: null });
    expect(d.records_withheld).toEqual({ reason: 'below_publication_threshold', threshold: 2 });
    await insert('R-2', false);   // no consent to publication: never counted
    expect((await get()).records.reports_in_public_statistics).toBeNull();
    await insert('R-3', true);
    d = await get();
    expect(d.records).toEqual({ reports_in_public_statistics: 2 });
    expect(d).not.toHaveProperty('records_withheld');
    expect(JSON.stringify(d)).not.toMatch(/R-1|R-3|claim/);
    // the limitation names the live cell minimum
    expect(d.limitations[0]).toContain('fewer than 1 people');
  });

  it('uses existing public wording verbatim (no new texts)', async () => {
    const ctx = await setup();
    const all = (await (await ctx.call('GET', '/v1/datasets')).json() as any).items as any[];
    const by = Object.fromEntries(all.map((d) => [d.id, d]));
    expect(by['incident-map'].description).toBe(METHODOLOGY.what_it_is);
    expect(by['incident-map'].limitations).toEqual(METHODOLOGY.what_it_is_not);
    expect(by['incident-map'].update.policy).toBe(METHODOLOGY.update.text);
    const reg = await (await ctx.call('GET', '/v1/algorithms/methodology')).json() as any;
    expect(by['algorithm-register'].description).toBe(reg.what_it_is);
    expect(by['algorithm-register'].coverage).toBe(reg.caveat);
    expect(by['algorithm-register'].limitations).toEqual(reg.limits);
    const hub = siteJson('hub/ui-register.json').entrance;
    expect(by['law-and-standards'].name).toBe(hub.law.name);
    expect(by['law-and-standards'].description).toBe(hub.law.text);
    expect(by['law-and-standards'].coverage).toBe(hub.law.foot);
    expect(by['algorithm-register'].name).toBe(hub.register.name);
    expect(by['law-and-standards'].update.policy).toBe(hub.living.text);
    const services = siteJson('services.json');
    expect(JSON.stringify(services)).toContain(by['bias-registry'].description);
    // migrations 110, 125, 130, 136 and 141: the six observatories carry their approved page texts verbatim
    for (const id of ['enforcement', 'procurement', 'impact-assessments', 'evaluations', 'standards-implementation', 'accountability']) {
      const t = siteJson(`${id}.json`);
      expect(by[id].name).toBe(t.common.name);
      expect(by[id].description).toBe(t.explorer.description);
      expect(by[id].coverage).toBe(t.common.devNote);
    }
    // migration 146: the Governance Implementation Observatory (an indicator framework: its home page's description)
    const gov = siteJson('governance-implementation.json');
    expect(by['governance-implementation'].name).toBe(gov.common.name);
    expect(by['governance-implementation'].description).toBe(gov.home.description);
    expect(by['governance-implementation'].coverage).toBe(gov.common.devNote);
    expect(siteJson('registry-pulse.json').method).toBe('Counted only from people who agreed to an anonymised summary. Figures based on fewer than {k} people are never shown.');
  });

  it('licence and citation of the three databases (migration 065); the Bias Registry has none recorded', async () => {
    const ctx = await setup();
    const all = (await (await ctx.call('GET', '/v1/datasets')).json() as any).items as any[];
    const by = Object.fromEntries(all.map((d) => [d.id, d]));
    const own = 'aipolicy\'s own work in this database (summaries, classifications, structure and codebook) is available under CC BY 4.0 — reuse with credit to aipolicy.';
    for (const id of ['incident-map', 'law-and-standards', 'algorithm-register']) {
      expect(by[id].licence).toMatchObject({ id: 'CC-BY-4.0', name: 'Creative Commons Attribution 4.0 International', url: 'https://creativecommons.org/licenses/by/4.0/' });
      expect(by[id].licence.scope.startsWith(own)).toBe(true);
    }
    expect(by['algorithm-register'].licence.scope).toBe(`${own} Entries copied from official registers keep each register's licence, listed under Sources.`);
    expect(by['incident-map'].licence.scope).toBe(`${own} Texts and data from other sources keep their own terms; see Sources.`);
    expect(by['bias-registry'].licence).toBeNull();
    // Nothing published yet: no date of the data, so no citation (never a made-up edition).
    expect(by['incident-map'].citation).toBeNull();
    await ctx.db.query(`INSERT INTO im_cases (id, key, title, country, state, published_at) VALUES ('IM-AAAAAA','k1','A case','NL','published', '2026-11-10T08:00:00Z')`);
    const im = (await (await ctx.call('GET', '/v1/datasets/incident-map')).json() as any).citation;
    const today = new Date().toISOString().slice(0, 10);
    expect(im).toEqual({ text: `aipolicy (2026). AI Incident Map, data as of 2026-11-10. A Swiss-based research project. https://aipolicy.ai/registry/incident-map/ (accessed ${today}).`,
      version: null, data_as_of: '2026-11-10T08:00:00.000Z', accessed: today });
    // An edit made in the admin after 042 is never overwritten by 065 (it only fills empty fields): checked on the SQL.
    const sql = fs.readFileSync(new URL('../migrations/065_dataset_licence.sql', import.meta.url), 'utf8');
    expect(sql).toMatch(/AND licence IS NULL/);
    expect(sql).not.toMatch(/doi\.org/i);   // no DOI is registered, none is given
  });

  it('fills the 065 citation templates: {edition}, {year}, {accessed}', () => {
    const t = 'aipolicy ({year}). X, {edition}. (accessed {accessed}).';
    const today = new Date('2026-11-18T12:00:00Z');
    expect(citationFor(t, { version: null, data_as_of: null }, today)).toBeNull();
    expect(citationFor(t, { version: null, data_as_of: '2025-12-31T23:00:00Z' }, today)).toBe('aipolicy (2025). X, data as of 2025-12-31. (accessed 2026-11-18).');
    expect(citationFor(t, { version: '2026-11-r2', data_as_of: '2026-11-01T00:00:00Z' }, today, null)).toBe('aipolicy (2026). X, version 2026-11-r2, data as of 2026-11-01. (accessed [date of access]).');
  });

  it('fills a citation only when its version is known', () => {
    const t = 'X, dataset version {version}, extracted {date}.';
    expect(citationFor(t, { counts: null, version: null, data_as_of: null })).toBeNull();
    expect(citationFor(t, { counts: null, version: '2026-12', data_as_of: '2026-12-01T00:00:00.000Z' })).toBe('X, dataset version 2026-12, extracted 2026-12-01.');
    expect(citationFor(null, { counts: null, version: '1', data_as_of: null })).toBeNull();
  });
});

describe('admin: dataset registry (read-only)', () => {
  it('shows every registered dataset, planned ones without counts; advisors have no access', async () => {
    const ctx = await setup();
    const editor = await staffCaller(ctx, 'editor');
    const res = await editor('GET', '/datasets');
    expect(res.status).toBe(200);
    const items = (await res.json() as any).items as any[];
    expect(items).toHaveLength(13);
    for (const id of PLANNED) {
      const d = items.find((x) => x.id === id);
      expect(d.status).toBe('planned');
      expect(d.public).toBe(false);
      expect(d.records).toBeNull();
    }
    const enf = items.find((x) => x.id === 'enforcement');
    expect(enf).toMatchObject({ status: 'in_development', public: true, licence: { id: 'CC-BY-4.0' } });
    expect(enf.records).toEqual({ records: 0, countries: 0 });   // published records only
    expect(items.find((x) => x.id === 'procurement')).toMatchObject({ status: 'in_development', public: true, licence: { id: 'CC-BY-4.0' } });
    expect(items.find((x) => x.id === 'impact-assessments')).toMatchObject({ status: 'in_development', public: true, licence: { id: 'CC-BY-4.0' } });   // migration 125, listed
    expect(items.find((x) => x.id === 'evaluations')).toMatchObject({ status: 'in_development', public: true, licence: { id: 'CC-BY-4.0' } });   // migration 130, listed
    expect(items.find((x) => x.id === 'standards-implementation')).toMatchObject({ status: 'in_development', public: true, licence: { id: 'CC-BY-4.0' } });   // migration 136, listed
    expect(items.find((x) => x.id === 'accountability')).toMatchObject({ status: 'in_development', public: true, licence: { id: 'CC-BY-4.0' } });   // migration 141, listed
    expect(items.find((x) => x.id === 'governance-implementation')).toMatchObject({ status: 'in_development', public: true, licence: { id: 'CC-BY-4.0' } });   // migration 146, listed
    expect(items.filter((x) => x.public).map((x) => x.id)).toEqual(PUBLIC);
    const advisor = await staffCaller(ctx, 'advisor');
    expect((await advisor('GET', '/datasets')).status).toBe(403);
  });
});

describe('Explore menu (M8.6)', () => {
  it('lists only publicly listed databases, by their own names, on the website and in the app', async () => {
    const ctx = await setup();
    const listed = Object.fromEntries(((await (await ctx.call('GET', '/v1/datasets')).json()) as any).items.map((d: any) => [d.id, d]));
    const nav = siteJson('navigation.json');
    expect(nav.main.find((x: any) => x.id === 'explore').label).toBe('Explore');
    const items = nav.exploreMenu.items as { label: string; href: string; dataset?: string }[];
    for (const x of items.filter((i) => i.dataset)) {
      expect(listed[x.dataset!], x.dataset).toBeTruthy();   // never a planned or unlisted observatory
      expect(listed[x.dataset!].name).toBe(x.label);       // the database's own name, verbatim
      expect(listed[x.dataset!].page_url).toBe(x.href);
    }
    for (const id of [...PLANNED, ...UNLISTED]) expect(items.some((i) => i.dataset === id)).toBe(false);
    expect(items.at(-1)).toEqual({ label: siteJson('hub/coverage.json').title, href: '/intelligence-hub/coverage/' });
    // the app's Explore group in More is the same list, in the same order
    const app = siteJson('app.json').more.groups.find((g: any) => g.title === 'Explore');
    expect(app.links.map(([label, href]: string[]) => ({ label, href }))).toEqual(items.map(({ label, href }) => ({ label, href })));
  });
});
