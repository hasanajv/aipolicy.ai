// M1.4 — dataset metadata registry and GET /v1/datasets.
import { DATABASE_GROUPS, DATABASES } from '../src/modules/datasets/grouping.js';
import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import { setup, staffCaller, codeReports } from './helpers.js';
import { METHODOLOGY } from '../src/incidents/constants.js';
import { citationFor } from '../src/modules/publishing/datasets.js';
import { UNLISTED_BY_DESIGN } from '../src/routes/dictionary.js';

// Migration 110 (owner's instruction of 18 Nov 2026, evening): the Enforcement & Litigation Tracker and the Procurement & Vendor
// Database are listed like the existing databases; migrations 125, 130, 136, 141 and 146 list the Impact Assessment Registry,
// the Evaluation & Audit Observatory, the Standards Implementation Tracker, the Accountability & Remedy Observatory and the
// Governance Implementation Observatory in the same way (ordered by position: impact-assessments 110, procurement 120,
// evaluations 130, enforcement 140, accountability 150, governance-implementation 160, standards-implementation 170).
// Migration 256 (owner, 24 Nov 2026): the Procurement & Vendor Database is removed from the public platform (retired, not
// public; no records had been collected). Its code and its table were removed on 26 Nov 2026 (migration 273); the
// retired row of ds_datasets stays.
const REMOVED = ['procurement'];
const PUBLIC = ['incident-map', 'bias-registry', 'law-and-standards', 'algorithm-register', 'impact-assessments', 'evaluations', 'enforcement', 'accountability', 'governance-implementation', 'standards-implementation'];
// Phase 1 (owner, 7 Dec 2026): GET /v1/datasets lists them in the order of the 8 + 4 grouping (modules/datasets/grouping.ts).
const PUBLIC_GROUPED = ['law-and-standards', 'governance-implementation', 'standards-implementation', 'algorithm-register', 'impact-assessments', 'evaluations', 'incident-map', 'bias-registry', 'enforcement', 'accountability'];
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
    expect(body.items.map((d) => d.id)).toEqual(PUBLIC_GROUPED);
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
    for (const id of [...PLANNED, ...UNLISTED, ...REMOVED, 'news', 'weekly']) expect((await ctx.call('GET', `/v1/datasets/${id}`)).status).toBe(404);
    // the removed database's public routes answer 404 too
    for (const p of ['/v1/procurement/meta', '/v1/procurement/records', '/v1/procurement/changes']) expect((await ctx.call('GET', p)).status, p).toBe(404);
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
    expect((await get()).records.reports_in_public_statistics).toBeNull();   // received, not yet coded by a reviewer: not counted (migration 371)
    await codeReports(ctx.db);
    d = await get();
    expect(d.records).toEqual({ reports_in_public_statistics: 2 });
    expect(d).not.toHaveProperty('records_withheld');
    expect(JSON.stringify(d)).not.toMatch(/R-1|R-3|claim/);
    // the limitation names the live cell minimum
    expect(d.limitations[0]).toContain('fewer than 1 people');
  });

  // A dataset that is a part of one of the eight databases is named on its page by the database ("Global Algorithm
  // Register: Impact assessments", "Rules in Practice Tracker"; final review of 8 Dec 2026); /v1/datasets keeps the
  // dataset's own name. Any other page name must still be the dataset's name verbatim.
  const siteName = (id: string, shown: string) => {
    const db = DATABASES.find((d) => d.members.some((m) => m.id === id));
    return db && db.members.length > 1 && (shown === db.name || shown.startsWith(`${db.name}: `)) ? db.members.find((m) => m.id === id)!.label : shown;
  };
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
    // the scope sentence is on the database's own page; its Hub card carries the shared note (owner approval of 25 Nov 2026)
    expect(siteJson('hub/ui.json').landing.lede).toContain(by['law-and-standards'].coverage);
    expect(hub.cardNote).toBe('It is not a complete list.');
    expect(by['algorithm-register'].name).toBe(hub.register.name);
    // the site text carries the {count} token (site/src/lib/database-count.js fills it with the number of databases, eight)
    const living = hub.living.text.replace('{count}', 'eight');
    expect(by['law-and-standards'].update.policy).toBe(living);
    expect(by['algorithm-register'].update.policy).toBe(living);   // migration 263
    // The Bias Registry sentence on /services/ is the approved dataset description; the page shows it only once the
    // intake operates (owner, 1 Dec 2026: everything visible is Live; site/src/content/features.json biasReporting).
    const services = siteJson('services.json');
    expect(services.arms[0].note).toContain(by['bias-registry'].description);
    expect(services.arms[0].noteLiveWhen).toBe('biasReporting');
    // migrations 110, 125, 130, 136 and 141 (renamed "… Database" by migration 293 where they were called "Observatory"): the five databases on the scaffold carry their approved page texts verbatim
    for (const id of ['enforcement', 'impact-assessments', 'evaluations', 'standards-implementation', 'accountability']) {
      const t = siteJson(`${id}.json`);
      expect(siteName(id, t.common.name)).toBe(by[id].name);
      expect(by[id].description).toBe(t.explorer.description);
      expect(by[id].coverage).toBe(t.common.devNote);
    }
    // migration 146: the Governance Implementation Observatory (an indicator framework: its home page's description)
    const gov = siteJson('governance-implementation.json');
    expect(siteName('governance-implementation', gov.common.name)).toBe(by['governance-implementation'].name);
    expect(by['governance-implementation'].description).toBe(gov.home.description);
    expect(by['governance-implementation'].coverage).toBe(gov.common.devNote);
    expect(siteJson('registry-pulse.json').method).toBe('Counted only from people who agreed to an anonymised summary. Figures based on fewer than {k} people are never shown.');
  });

  it('licence and citation of the three databases (migration 065); the Bias Registry\'s published aggregates CC BY 4.0 (migration 230)', async () => {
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
    // 18 Nov 2026 decision: the Bias Registry's aggregate statistics, once public, follow the same CC BY 4.0 rule; never a report.
    expect(by['bias-registry'].licence).toEqual({ id: 'CC-BY-4.0', name: 'Creative Commons Attribution 4.0 International', url: 'https://creativecommons.org/licenses/by/4.0/',
      scope: 'aipolicy\'s published aggregate statistics of the Bias Registry (counts and shares, never a single report) are available under CC BY 4.0 — reuse with credit to aipolicy. Individual reports are never published, under any licence.' });
    expect(by['bias-registry'].citation).toBeNull();
    expect((await (await ctx.call('GET', '/v1/registry/dictionary.json')).json() as any).licence).toMatchObject({ id: 'CC-BY-4.0' });
    // the website's licence line of the aggregate downloads is the recorded scope
    expect(siteJson('arms/databases.json').summaries.use.licence).toBe(`Licence: ${by['bias-registry'].licence.scope}`);
    // Nothing published yet: no date of the data, so no citation (never a made-up edition).
    expect(by['incident-map'].citation).toBeNull();
    await ctx.db.query(`INSERT INTO im_cases (id, key, title, country, state, published_at) VALUES ('IM-AAAAAA','k1','A case','NL','published', '2026-11-10T08:00:00Z')`);
    const im = (await (await ctx.call('GET', '/v1/datasets/incident-map')).json() as any).citation;
    const today = new Date().toISOString().slice(0, 10);
    expect(im).toEqual({ text: `AIPolicy (2026). AI Incident Map, data as of 2026-11-10. https://aipolicy.ai/registry/incident-map/ (accessed ${today}).`,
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
    expect(citationFor(t, { version: null, data_as_of: null })).toBeNull();
    expect(citationFor(t, { version: '2026-12', data_as_of: '2026-12-01T00:00:00.000Z' })).toBe('X, dataset version 2026-12, extracted 2026-12-01.');
    expect(citationFor(null, { version: '1', data_as_of: null })).toBeNull();
  });
});

describe('admin: dataset registry (read-only)', () => {
  it('shows every registered dataset, planned ones without counts; advisors have no access', async () => {
    const ctx = await setup();
    const editor = await staffCaller(ctx, 'editor');
    const res = await editor('GET', '/datasets');
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    const items = body.items as any[];
    // THE RULE (aipolicy 2.0, Phase 3): the dataset registry lists the databases and publications — the 13 of before plus
    // the two record datasets of the observatories (ai-models, research-publications, migration 290; not listed publicly).
    // The six intelligence observatories are views over the databases, not datasets: listed apart (`observatories`;
    // GET /v1/observatories), never in `items`, and never in GET /v1/datasets while they are not public.
    // the 13 databases and publications + every record type of the observatories, unlisted by design (Field Developments, migration
    // 310; the step-2 record types of 1 Dec 2026, migrations 311–319): one list, routes/dictionary.ts UNLISTED_BY_DESIGN
    expect(items).toHaveLength(13 + UNLISTED_BY_DESIGN.length);
    expect(items.some((x) => x.kind === 'intelligence_observatory')).toBe(false);
    expect(items.filter((x) => ['ai-models', 'research-publications'].includes(x.id)).map((x) => [x.id, x.status, x.public])).toEqual([['ai-models', 'in_development', false], ['research-publications', 'in_development', false]]);
    expect(body.observatories.map((x: any) => x.id)).toEqual(['frontier-ai-observatory', 'ai-safety-observatory', 'ai-risk-observatory', 'ai-geopolitics-observatory', 'ai-socioeconomic-observatory', 'ai-research-observatory']);
    expect(body.observatories.every((x: any) => x.public === false && x.status === 'in_development')).toBe(true);
    for (const id of PLANNED) {
      const d = items.find((x) => x.id === id);
      expect(d.status).toBe('planned');
      expect(d.public).toBe(false);
      expect(d.records).toBeNull();
    }
    const enf = items.find((x) => x.id === 'enforcement');
    expect(enf).toMatchObject({ status: 'in_development', public: true, licence: { id: 'CC-BY-4.0' } });
    expect(enf.records).toEqual({ records: 0, countries: 0 });   // published records only
    expect(items.find((x) => x.id === 'procurement')).toMatchObject({ status: 'retired', public: false, licence: { id: 'CC-BY-4.0' } });   // migration 256: retired; code and table removed (migration 273)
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

describe('Database placement (owner, 24 Nov 2026; the Explore menu of M8.6 removed)', () => {
  it('the arm pages\' database sections list exactly the publicly listed databases, each once; no Explore menu is left', async () => {
    const ctx = await setup();
    const listed = Object.fromEntries(((await (await ctx.call('GET', '/v1/datasets')).json()) as any).items.map((d: any) => [d.id, d]));
    const db = siteJson('arms/databases.json');
    const bias = db.bias.items as { dataset: string; href: string }[];
    const hub = (db.hub.groups as { title: string; items: { dataset: string; href: string }[] }[]);
    // AI Bias arm: databases 1–4; Intelligence Hub: the other six in three headed pairs (owner, 25 Nov 2026: a 2-2-2 listing)
    expect(bias.map((x) => x.dataset)).toEqual(['incident-map', 'evaluations', 'accountability', 'bias-registry']);   // owner, 25 Nov 2026: Bias Registry after the observatories
    expect(hub.map((g) => [g.title, g.items.map((x) => x.dataset)])).toEqual([
      ['Laws and enforcement', ['law-and-standards', 'enforcement']],
      ['Public-sector AI', ['algorithm-register', 'impact-assessments']],
      ['Implementation in practice', ['standards-implementation', 'governance-implementation']],
    ]);
    const all = [...bias, ...hub.flatMap((g) => g.items)];
    expect(all.map((x) => x.dataset).sort()).toEqual([...PUBLIC].sort());   // exactly the public datasets, each once
    for (const x of all) expect(listed[x.dataset].page_url, x.dataset).toBe(x.href);
    for (const id of [...PLANNED, ...UNLISTED, ...REMOVED]) expect(all.some((i) => i.dataset === id)).toBe(false);
    // no page of the removed database is built (migration 256), and its table is gone (migration 273)
    expect((await ctx.db.query<{ t: string | null }>(`SELECT to_regclass('pr_procurements')::text AS t`)).rows[0]!.t).toBeNull();
    expect(fs.existsSync(new URL('../../site/src/pages/procurement', import.meta.url))).toBe(false);
    // header (desktop and mobile) shows the arms only: no Explore item; the app's More has no Explore group
    const nav = siteJson('navigation.json');
    // Alignment (owner, 1 Dec 2026): the page is retired; one paragraph on About (#alignment); /alignment/ forwards there
    expect(siteJson('home.json').page).not.toHaveProperty('alignment');
    expect(siteJson('about.json').alignment.text).toBeTruthy();
    expect(JSON.stringify(nav)).not.toContain('/alignment/');
    expect(fs.existsSync(new URL('../../site/src/pages/alignment.astro', import.meta.url))).toBe(false);
    // aipolicy 2.0 (owner, 30 Nov 2026): the menu shows the five arms (content/arms/five-arms.json) and the "aipolicy" menu;
    // the "aipolicy" menu holds About · Advisory · Contact (Advisory left the arms), and Pricing only when it is listed
    const arms = siteJson('arms/five-arms.json').arms as { id: string; href: string }[];
    // 1 Dec 2026 (owner): Analysis and Research merged into one arm, Research & Analysis (/research/): four arms.
    expect(arms.map((a) => a.id)).toEqual(['databases', 'observatories', 'research', 'publications']);
    expect(nav.main.map((x: any) => x.id)).toEqual([...arms.map((a) => a.id), 'services']);
    for (const a of arms) expect(nav.main.find((x: any) => x.id === a.id).href).toBe(a.href);
    expect(nav).not.toHaveProperty('exploreMenu');
    expect(nav.servicesMenu.filter((x: any) => !x.when).map((x: any) => [x.label, x.href])).toEqual([['About', '/about/'], ['How we verify', '/how-we-verify/'], ['Advisory', '/advisory/'], ['Contact', '/contact/']]);   // + How we verify (design pass part 2, 1 Dec 2026)
    expect(nav.servicesMenu.filter((x: any) => x.when).map((x: any) => [x.href, x.when])).toEqual([['/pricing/', 'pricingListed']]);
    const header = fs.readFileSync(new URL('../../site/src/components/Header.astro', import.meta.url), 'utf8');
    expect(header).not.toMatch(/exploreMenu|explore-menu/);
    const app = siteJson('app.json');
    expect(app.more.groups.map((g: any) => g.title)).not.toContain('Explore');
    // database pages are reached from their arm's tab in the app, not from More
    const more = (app.more.groups as any[]).flatMap((g) => g.links.map(([, href]: string[]) => href));
    for (const x of all.filter((i) => !['/registry/', '/intelligence-hub/'].includes(i.href))) expect(more).not.toContain(x.href);
    // the research assistant: one line on both arm pages (its title), never in the header menu; no "in build" word
    // (owner, 1 Dec 2026: everything visible is Live — it is shown only once it operates)
    const ra = db.researchAssistant;
    expect(siteJson('research-assistant.json').pageTitle.startsWith(ra.label)).toBe(true);
    expect(ra.inBuild).toBe('');
    expect(JSON.stringify(nav.main)).not.toContain(ra.href);
    // Phase 1 (owner, 7 Dec 2026; replaces IA review change 1 of 1 Dec 2026): the Databases arm lists the 8 databases in
    // four groups, in the order and with the keys of api/src/modules/datasets/grouping.ts; each entry once
    // Database 9, Where to turn (Phase 2 A, 7 Dec 2026): in "The consequences" on the site, shown only once its go-live
    // threshold switches the site feature whereToTurn on; not yet one of grouping.ts's listed databases.
    expect((db.cards.groups as { id: string; items: string[] }[]).find((g) => g.id === 'consequences')!.items.at(-1)).toBe('where-to-turn');
    // Database 10, Public AI Procurement Database: removed on 8 Dec 2026 (owner decision 15, below the publication bar).
    expect(JSON.stringify(db.cards)).not.toContain('public-procurement');
    const groups = (db.cards.groups as { id: string; title: string; items: string[] }[]).map((g) => ({ ...g, items: g.items.filter((id) => id !== 'where-to-turn' && id !== 'public-procurement') }));
    expect(groups.map((g) => g.title)).toEqual(DATABASE_GROUPS.map((g) => g.heading));
    expect(groups.map((g) => [g.id, g.items])).toEqual(DATABASE_GROUPS.map((g) => [g.key, DATABASES.filter((d) => d.group === g.key).map((d) => d.key)]));
    const grouped = groups.flatMap((g) => g.items);
    expect(new Set(grouped).size).toBe(8);
  });
});
