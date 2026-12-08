// M1.5 / M1.6 — the central source registry: backfill and sync, the one authority scale, public read endpoint,
// admin list/search/filter/add/edit/enable/disable/test/history with server-side role checks and the activity log.
import { describe, it, expect } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import { runSourcesSync } from '../src/jobs/sources-sync.js';
import { syncRegistry } from '../src/modules/sources/sync.js';
import { syncSources, loadSources } from '../src/news/ingest.js';
import { ensureFeeds } from '../src/incidents/store.js';
import { FEED_SEEDS } from '../src/incidents/constants.js';
import { OECD_AI_API, STIP_URL } from '../src/intel/oecd.js';
import { CODE_SOURCES, OECD_AI_API_URL, STIP_CSV_URL } from '../src/modules/sources/code-sources.js';
import { accessOfNotIngested, ofRegisterKind, tierOfGrade, tierOfNewsSource, categoryOfIncidentFeed } from '../src/modules/sources/vocab.js';
import hubSeeds from '../hub-sources.json' with { type: 'json' };

type Ctx = Awaited<ReturnType<typeof setup>>;
const NEWS_SEEDS = loadSources().length;
const HUB_ONLY = (hubSeeds as { sources: { id: string }[] }).sources.filter((s) => !loadSources().some((n) => n.id === s.id)).length;

async function addRegisterSources(ctx: Ctx) {
  await ctx.db.query(`INSERT INTO algo_sources (id, name, owner, jurisdiction, level, kind, url, format, licence, ingested, not_ingested_reason, refresh_mode, refresh_enabled, last_refresh_status) VALUES
    ('nl-algoritmeregister','Algoritmeregister','Government of the Netherlands','NL','national','official_register','https://algoritmes.overheid.nl','csv','CC0',true,NULL,'automatic',true,'baseline'),
    ('fr-carried','French register (carried forward)','Etalab','FR','national','official_register','https://example.fr/register','xlsx','Licence Ouverte',true,NULL,'manual',true,'carried_forward'),
    ('xx-research','Research compilation','A university','INT','international','research_compilation','https://example.org/compilation','csv',NULL,true,NULL,'manual',true,NULL),
    ('br-gitjus','Git.Jus','CNJ','BR','national','official_register','https://example.br/gitjus',NULL,NULL,false,'The page says the list is on a platform for the courts that requires a login. Not accessed (no login circumvention).','none',true,NULL),
    ('us-sanjose','San José register','City of San José','US','local','official_register','https://example.us/sj',NULL,NULL,false,'Could not be retrieved: the city site returned HTTP 403 "Access Denied" to curl and to a browser. Not circumvented.','none',true,NULL),
    ('xx-academic','Academic dataset','A lab','INT','international','academic_repository','https://example.org/ds',NULL,NULL,false,'Academic dataset with no stated licence: records not copied.','none',true,NULL)`);
}

async function synced(opts: Record<string, string> = {}, extra = {}) {
  const ctx = await setup({ TRUST_PROXY: '1', ...opts }, extra);
  await ensureFeeds(ctx.db);
  await addRegisterSources(ctx);
  // A few generated GDELT searches (normally made by the news and discovery jobs).
  await ctx.db.query(`INSERT INTO news_sources (id, name, homepage, kind, query, active, category, tier, purpose, added_by) VALUES
    ('policy-search-fr','Policy search — France','https://www.gdeltproject.org','gdelt','"France" AI',true,'search',3,'policy','code'),
    ('gdelt-fr-policy','France: AI regulation (press search)','https://www.gdeltproject.org','gdelt','x',true,'search',3,'hub','discovery:gdelt'),
    ('gdelt-de-eu','Germany: EU AI Act (press search)','https://www.gdeltproject.org','gdelt','x',true,'search',3,'hub','discovery:gdelt'),
    ('wikidata-found','A ministry found on Wikidata','https://ministry.example.org','rss',NULL,true,'government',1,'hub','discovery:wikidata')`);
  const first = await runSourcesSync(ctx.db, 'test');
  return { ctx, first };
}

describe('source registry: backfill and sync', () => {
  it('registers every legacy row once (generated searches by family), reconciles, and a re-run changes nothing', async () => {
    const { ctx, first } = await synced();
    const news = NEWS_SEEDS + HUB_ONLY + 4;
    expect(first.reconciliation).toEqual([
      { table: 'news_sources', legacy_rows: news, linked_rows: news, registry_rows: news - 3, ok: true },
      { table: 'algo_sources', legacy_rows: 6, linked_rows: 6, registry_rows: 6, ok: true },
      { table: 'im_feeds', legacy_rows: FEED_SEEDS.length, linked_rows: FEED_SEEDS.length, registry_rows: FEED_SEEDS.length, ok: true },
    ]);
    // + 8: the Phase 2 sources registered in the registry by migration 380 (procurement portals, GDPR text, commitment texts);
    // + 1: AusTender, registered by migration 390 (deep research round 2, 8 Dec 2026)
    // every code source has its own id (two entries with one id are synced as one: found in the final clean-up, 8 Dec 2026)
    expect(new Set(CODE_SOURCES.map((s) => s.id)).size).toBe(CODE_SOURCES.length);
    expect(first.total).toBe(news - 3 + 6 + FEED_SEEDS.length + CODE_SOURCES.length + 8 + 1);
    expect(first.family_members).toMatchObject({ 'gdelt-country-news': 1, 'gdelt-country-policy': 1, 'gdelt-eu-ai-act': 1, 'gdelt-country-debate': 0 });
    expect((await ctx.db.query(`SELECT registry_id FROM news_sources WHERE id = 'gdelt-de-eu'`)).rows[0]).toEqual({ registry_id: 'gdelt-eu-ai-act' });
    for (const t of ['news_sources', 'algo_sources', 'im_feeds']) expect((await ctx.db.query(`SELECT count(*)::int AS n FROM ${t} WHERE registry_id IS NULL`)).rows[0]).toEqual({ n: 0 });
    const again = await runSourcesSync(ctx.db, 'test');
    expect(again.stats).toEqual({ created: 0, updated: 0, unchanged: first.total - 9, missing: 0, switched_off_by_access: 0 });   // the 8 registry-managed sources of migration 380 and AusTender (390) are not synced
    expect(again.seeds.imported_now).toBe(false);
  });

  it('keeps an id that collides between connector tables apart, with a prefix', async () => {
    const ctx = await setup();
    await ctx.db.query(`INSERT INTO news_sources (id, name, homepage, kind, feed_url, category, tier) VALUES ('fr-cnil','CNIL actualités','https://www.cnil.fr','rss','https://www.cnil.fr/fr/rss.xml','regulator',1)`);
    await ensureFeeds(ctx.db);   // the Incident Map seeds also have 'fr-cnil'
    await syncRegistry(ctx.db);
    const rows = (await ctx.db.query(`SELECT id, legacy_table FROM src_sources WHERE legacy_id = 'fr-cnil' ORDER BY id`)).rows;
    expect(rows).toEqual([{ id: 'fr-cnil', legacy_table: 'news_sources' }, { id: 'im-fr-cnil', legacy_table: 'im_feeds' }]);
  });

  it('imports the JSON seeds once: afterwards a changed seed file no longer overwrites the database', async () => {
    const { ctx } = await synced();
    const seed = loadSources().find((s) => s.id === 'reuters')!;
    expect((await ctx.db.query(`SELECT managed_in_admin FROM news_sources WHERE id = 'reuters'`)).rows[0]).toEqual({ managed_in_admin: true });
    await syncSources(ctx.db, [{ ...seed, name: 'Renamed in the file' }, { id: 'brand-new-seed', name: 'New in the file', homepage: 'https://new.example.org', feed: 'https://new.example.org/feed', active: true }]);
    expect((await ctx.db.query(`SELECT name FROM news_sources WHERE id = 'reuters'`)).rows[0]).toEqual({ name: seed.name });
    // a source that is new to the file is still added (defaults for new entries) and registered at the next sync
    const r = await runSourcesSync(ctx.db, 'test');
    expect(r.stats.created).toBe(1);
    expect((await ctx.db.query(`SELECT origin, legacy_table FROM src_sources WHERE id = 'brand-new-seed'`)).rows[0]).toEqual({ origin: 'news_sources', legacy_table: 'news_sources' });
    const setting = (await ctx.db.query<any>(`SELECT value FROM settings WHERE key = 'sources.seeds_imported'`)).rows[0].value;
    expect(Object.keys(setting.files).sort()).toEqual(['hub-sources.json', 'news-sources.json']);
    expect(setting.files['news-sources.json'].sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it('classes a listed-but-not-ingested Register source by its audited publisher, not by the default kind (source audit 2026-11-24)', async () => {
    const { ctx } = await synced();
    await ctx.db.query(`INSERT INTO algo_sources (id, name, owner, jurisdiction, level, kind, url, ingested, not_ingested_reason, refresh_mode, refresh_enabled) VALUES
      ('x-eff-atlas-of-surveillance','Atlas of Surveillance','Electronic Frontier Foundation','US','national','official_register','https://atlasofsurveillance.org/',false,'Non-official (NGO/academic) database; records not copied.','none',true),
      ('x-onconcourse-demos','Dashboard pages','Unknown private operator','US','regional','official_register','https://example.com/report',false,'NOT an official source: looks like a vendor demo.','none',true)`);
    await syncRegistry(ctx.db);
    const row = async (id: string) => (await ctx.db.query<any>(`SELECT category, official, authority_tier, authority_basis, trusted, native_labels FROM src_sources WHERE id = $1`, [id])).rows[0];
    expect(await row('x-eff-atlas-of-surveillance')).toMatchObject({ category: 'civil_society', official: false, authority_tier: 3, authority_basis: 'audit: register-source-classes.ts (2026-11-24)', trusted: true });
    expect(await row('x-onconcourse-demos')).toMatchObject({ category: 'other', official: false, authority_tier: 4, trusted: false });
    expect((await row('x-eff-atlas-of-surveillance')).native_labels).toEqual({ 'register.kind': 'official_register', 'register.level': 'national' });   // the native label is kept
    // A source not in the audited list keeps the default (official register, tier 1).
    expect(await row('us-sanjose')).toMatchObject({ category: 'register', official: true, authority_tier: 1 });
  });

  it('maps the Register: kind kept verbatim, tier from the kind, reasons for not ingesting kept and classed', async () => {
    const { ctx } = await synced();
    const row = async (id: string) => (await ctx.db.query<any>(`SELECT * FROM src_sources WHERE id = $1`, [id])).rows[0];
    const nl = await row('nl-algoritmeregister');
    expect(nl).toMatchObject({ category: 'register', official: true, authority_tier: 1, authority_basis: 'register.kind:official_register', connector: 'csv', collection: 'automatic', enabled: true, access: 'public', licence: 'CC0' });
    expect(nl.native_labels).toEqual({ 'register.kind': 'official_register', 'register.level': 'national' });
    expect(await row('fr-carried')).toMatchObject({ connector: 'manual', collection: 'manual', enabled: false });
    expect(await row('xx-research')).toMatchObject({ category: 'research', authority_tier: 3, official: false });
    expect(await row('br-gitjus')).toMatchObject({ access: 'not_collected_login', enabled: false, collection: 'none' });
    expect((await row('br-gitjus')).access_note).toContain('requires a login');
    expect(await row('us-sanjose')).toMatchObject({ access: 'not_collected_robots' });
    expect(await row('xx-academic')).toMatchObject({ access: 'not_collected_terms' });
    // The Register's own tables are untouched apart from registry_id.
    expect((await ctx.db.query(`SELECT kind, ingested, refresh_mode FROM algo_sources WHERE id = 'nl-algoritmeregister'`)).rows[0]).toEqual({ kind: 'official_register', ingested: true, refresh_mode: 'automatic' });
  });

  it('keeps a registry row whose connector row disappeared, switched off and marked', async () => {
    const { ctx } = await synced();
    await ctx.db.query(`DELETE FROM im_feeds WHERE id = 'noyb'`);
    const r = await syncRegistry(ctx.db);
    expect(r.stats.missing).toBe(1);
    const s = (await ctx.db.query<any>(`SELECT enabled, legacy_missing_at FROM src_sources WHERE id = 'noyb'`)).rows[0];
    expect(s.enabled).toBe(false);
    expect(s.legacy_missing_at).not.toBeNull();
    expect((await ctx.db.query(`SELECT action FROM src_changes WHERE source_id = 'noyb' ORDER BY id DESC LIMIT 1`)).rows[0]).toEqual({ action: 'legacy_missing' });
    expect((await syncRegistry(ctx.db)).stats.missing).toBe(0);   // said once
  });

  it('a failed reconciliation rolls the whole sync back', async () => {
    const { ctx } = await synced();
    const before = (await ctx.db.query(`SELECT count(*)::int AS n FROM src_changes`)).rows[0];
    // A family member pointing at a registry id that does not exist cannot be produced by the sync itself, so break the
    // invariant from outside: a legacy row whose registry row is deleted while the sync runs is simulated by a trigger.
    await ctx.db.exec(`CREATE FUNCTION t_break() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.id = 'reuters' THEN NEW.registry_id := NULL; END IF; RETURN NEW; END $$;
      CREATE TRIGGER t_break BEFORE UPDATE ON news_sources FOR EACH ROW EXECUTE FUNCTION t_break();
      UPDATE src_sources SET name = 'changed' WHERE id = 'reuters'; UPDATE news_sources SET registry_id = NULL WHERE id = 'reuters';`);
    await expect(syncRegistry(ctx.db)).rejects.toThrow(/reconciliation failed: news_sources/);
    expect((await ctx.db.query(`SELECT name FROM src_sources WHERE id = 'reuters'`)).rows[0]).toEqual({ name: 'changed' });   // the sync's mirror write was rolled back
    expect((await ctx.db.query(`SELECT count(*)::int AS n FROM src_changes`)).rows[0]).toEqual(before);
  });

  it('marks discovered sources untrusted and keeps them out of the public list', async () => {
    const { ctx } = await synced();
    expect((await ctx.db.query(`SELECT trusted FROM src_sources WHERE id = 'wikidata-found'`)).rows[0]).toEqual({ trusted: false });
    const body = await (await ctx.call('GET', '/v1/sources?q=ministry%20found')).json() as any;
    expect(body.items.map((s: any) => s.id)).not.toContain('wikidata-found');
  });

  it('registers the code-defined sources with the addresses the code uses; paid sources are never collected', async () => {
    expect(OECD_AI_API_URL).toBe(OECD_AI_API);
    expect(STIP_CSV_URL).toBe(STIP_URL);
    const { ctx } = await synced();
    const paid = (await ctx.db.query<any>(`SELECT id, enabled, collection, access_note FROM src_sources WHERE access = 'not_collected_paid' ORDER BY id`)).rows;
    expect(paid.map((p) => p.id)).toEqual(['eu-cen-cenelec-standards-texts', 'int-commercial-ai-assessment-databases', 'int-commercial-ai-evaluation-services', 'int-commercial-citation-indexes', 'int-commercial-legal-databases',
      'int-commercial-model-intelligence', 'int-iec-standards-texts', 'int-iso-standards-texts']);   // + M3.2 (Enforcement), M3.10 (Impact Assessments), M3.14 (Evaluations), aipolicy 2.0 WP3.2 (observatories: model trackers, citation indexes)
    for (const p of paid) { expect(p.enabled).toBe(false); expect(p.collection).toBe('none'); expect(p.access_note).toMatch(/^not collected: paid access/); }
  });
});

describe('one authority scale; the existing labels keep their meaning', () => {
  it('maps Hub grades, news categories, Register kinds and Incident feeds onto tiers 1–4', () => {
    expect([tierOfGrade('A'), tierOfGrade('B'), tierOfGrade('C'), tierOfGrade('D'), tierOfGrade('E'), tierOfGrade(null)]).toEqual([1, 2, 3, 3, 4, null]);
    expect(tierOfNewsSource({ category: 'regulator', grade: null, tier: 1 })).toEqual({ tier: 1, basis: 'news.category:regulator' });
    expect(tierOfNewsSource({ category: 'wire', grade: null, tier: 1 })).toEqual({ tier: 3, basis: 'news.category:wire' });   // news tier 1 (wire) is not "official"
    expect(tierOfNewsSource({ category: 'media', grade: null, tier: 2 }).tier).toBe(3);
    expect(tierOfNewsSource({ category: 'specialist', grade: null, tier: 3 }).tier).toBe(4);
    expect(tierOfNewsSource({ category: 'multilateral', grade: 'B', tier: 1 })).toEqual({ tier: 2, basis: 'hub.grade:B' });
    expect(tierOfNewsSource({ category: 'search', grade: 'D', tier: 3 }).tier).toBe(4);   // a search index stays 4 whatever its grade
    expect(ofRegisterKind('official_register').tier).toBe(1);
    expect(ofRegisterKind('oversight_compendium').tier).toBe(2);
    expect(ofRegisterKind('non_official_open_database').tier).toBe(3);
    expect(ofRegisterKind('commercial_ai_category').tier).toBe(4);
    expect(categoryOfIncidentFeed({ publisher: 'Court of Justice of the European Union' })).toBe('court');
    expect(categoryOfIncidentFeed({ publisher: 'noyb (European Center for Digital Rights)' })).toBe('civil_society');
    expect(categoryOfIncidentFeed({ publisher: 'CNIL (France)' })).toBe('regulator');
  });

  it('classes the Register\'s stated reasons for not ingesting', () => {
    expect(accessOfNotIngested('Only available with a paid subscription.')).toBe('not_collected_paid');
    expect(accessOfNotIngested('Out of scope: a database of incidents/harms, not a register.')).toBe('not_collected_scope');
    expect(accessOfNotIngested('Openly licensed but out of scope: country-level indicators.')).toBe('not_collected_scope');
    expect(accessOfNotIngested('Host unreachable on 2026-11-17 (proxy tunnel 502).')).toBe('not_collected_technical');
    expect(accessOfNotIngested('Register pages not found at the known URLs (404); possibly moved. Terms unverified.')).toBe('not_collected_technical');
  });

  it('copies native labels verbatim and never changes them in the connector tables', async () => {
    const { ctx } = await synced();
    const n = (await ctx.db.query<any>(`SELECT tier, grade, category FROM news_sources WHERE id = 'reuters'`)).rows[0];
    const s = (await ctx.db.query<any>(`SELECT native_labels, authority_tier FROM src_sources WHERE id = 'reuters'`)).rows[0];
    expect(s.native_labels).toEqual({ 'news.tier': n.tier, 'hub.grade': n.grade, 'news.category': n.category });
    expect(s.authority_tier).toBe(3);   // a wire: reputable secondary
    // Overriding the tier in the registry leaves the native labels alone.
    const admin = await staffCaller(ctx, 'admin');
    expect((await admin('PUT', '/sources/reuters', { authority_tier: 2, reason: 'checked by hand' })).status).toBe(200);
    expect((await ctx.db.query<any>(`SELECT tier, grade, category FROM news_sources WHERE id = 'reuters'`)).rows[0]).toEqual(n);
    expect((await ctx.db.query<any>(`SELECT authority_tier, authority_basis FROM src_sources WHERE id = 'reuters'`)).rows[0]).toEqual({ authority_tier: 2, authority_basis: 'manual' });
    await syncRegistry(ctx.db);   // a person's value survives the next sync
    expect((await ctx.db.query<any>(`SELECT authority_tier FROM src_sources WHERE id = 'reuters'`)).rows[0]).toEqual({ authority_tier: 2 });
  });
});

describe('GET /v1/sources (public, non-sensitive fields)', () => {
  it('lists trusted sources of public datasets without internal fields', async () => {
    const { ctx } = await synced();
    const admin = await staffCaller(ctx, 'admin');
    await admin('PUT', '/sources/reuters', { notes: 'internal note', owner: 'Valon Hasanaj', terms_note: 'terms internal', robots_policy: 'robots ok', rate_limit_per_min: 10, auth_secret_name: 'REUTERS_KEY' });
    const res = await ctx.call('GET', '/v1/sources?q=reuters');
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    const r = body.items.find((s: any) => s.id === 'reuters');
    expect(r).toBeTruthy();
    const text = JSON.stringify(body);
    for (const secret of ['internal note', 'Valon Hasanaj', 'terms internal', 'robots ok', 'REUTERS_KEY', 'connector_config', 'legacy_id', 'last_error', 'managed_in']) expect(text).not.toContain(secret);
    expect(Object.keys(r).sort()).toEqual(['access', 'access_label', 'api_url', 'authority_tier', 'category', 'collecting', 'connector', 'collection', 'country', 'data_url', 'datasets', 'feed_url',
      'id', 'institution', 'jurisdiction', 'languages', 'last_success_at', 'licence', 'name', 'official', 'update_every_hours', 'website'].sort());
    expect((await ctx.call('GET', '/v1/sources/no-such-source')).status).toBe(404);
  });

  it('lists sources only for datasets that are listed publicly (ds_datasets.public), not for one that is merely in development', async () => {
    const { ctx } = await synced();
    const one = async (id: string) => ctx.call('GET', `/v1/sources/${id}`);
    // A listed dataset (Standards Implementation, migration 136): its sources are public, as before.
    expect((await one('int-iso-standards-texts')).status).toBe(200);
    expect(((await (await ctx.call('GET', '/v1/sources?dataset=standards-implementation')).json()) as any).items.map((s: any) => s.id)).toContain('int-iso-standards-texts');
    // A source that feeds a listed and an unlisted dataset.
    await ctx.db.query(`UPDATE src_sources SET datasets = datasets || ARRAY['standards-implementation'] WHERE id = 'reuters'`);
    expect(((await (await one('reuters')).json()) as any).datasets).toContain('standards-implementation');
    // In development but not listed (public = false): its sources are hidden and its id is removed from a shared source.
    await ctx.db.query(`UPDATE ds_datasets SET public = false WHERE id = 'standards-implementation'`);
    expect((await (await one('int-iso-standards-texts')).json() as any).error).toBe('not_found');
    const list = (await (await ctx.call('GET', '/v1/sources?q=ISO')).json()) as any;
    expect(list.items.map((s: any) => s.id)).not.toContain('int-iso-standards-texts');
    expect(JSON.stringify(list)).not.toContain('standards-implementation');
    const shared = (await (await one('reuters')).json()) as any;
    expect(shared.datasets).toEqual(['news']);
    expect(JSON.stringify(((await (await ctx.call('GET', '/v1/sources')).json()) as any).items)).not.toContain('standards-implementation');
    // Planned (never public): hidden as well.
    await ctx.db.query(`UPDATE ds_datasets SET status = 'planned' WHERE id = 'standards-implementation'`);
    expect((await one('int-iso-standards-texts')).status).toBe(404);
    // News and the Weekly are publications, not listed datasets: their sources stay public, as before.
    expect((await ctx.db.query<any>(`SELECT public FROM ds_datasets WHERE id = 'news'`)).rows[0]).toEqual({ public: false });
    expect((await one('reuters')).status).toBe(200);
    expect(((await (await ctx.call('GET', '/v1/sources?dataset=news&q=reuters')).json()) as any).items.map((s: any) => s.id)).toContain('reuters');
    // A source tied to no dataset is not listed (unchanged).
    await ctx.db.query(`UPDATE src_sources SET datasets = '{}' WHERE id = 'reuters'`);
    expect((await one('reuters')).status).toBe(404);
  });

  it('shows a paid source as "Not collected: paid access" and lists it under access=not_collected', async () => {
    const { ctx } = await synced();
    const admin = await staffCaller(ctx, 'admin');
    expect((await admin('PUT', '/sources/ft-ai', { access: 'not_collected_paid', access_note: 'not collected: paid access', reason: 'articles behind a paywall' })).status).toBe(200);
    const one = await (await ctx.call('GET', '/v1/sources/ft-ai')).json() as any;
    expect(one).toMatchObject({ access: 'not_collected_paid', access_label: 'Not collected: paid access', collecting: false });
    const list = await (await ctx.call('GET', '/v1/sources?access=not_collected&dataset=news')).json() as any;
    expect(list.items.map((s: any) => s.id)).toContain('ft-ai');
    // …and the collector no longer reads it
    expect((await ctx.db.query(`SELECT active, managed_in_admin FROM news_sources WHERE id = 'ft-ai'`)).rows[0]).toEqual({ active: false, managed_in_admin: true });
    // switching it back on is refused while its access is paid
    expect((await admin('POST', '/sources/ft-ai/enable', { enabled: true })).status).toBe(400);
    // re-enabled behind the registry's back in the old screen: the next sync switches it off again
    await ctx.db.query(`UPDATE news_sources SET active = true WHERE id = 'ft-ai'`);
    expect((await syncRegistry(ctx.db)).stats.switched_off_by_access).toBe(1);
    expect((await ctx.db.query(`SELECT active FROM news_sources WHERE id = 'ft-ai'`)).rows[0]).toEqual({ active: false });
  });
});

describe('admin: source registry', () => {
  it('meta gives each dataset its actual status, so the screen never labels an observatory in development "planned"', async () => {
    const ctx = await setup();
    const editor = await staffCaller(ctx, 'editor');
    const meta = await (await editor('GET', '/sources/meta')).json() as any;
    expect(meta.dataset_status['evaluations']).toEqual({ kind: 'observatory', status: 'in_development', public: true });
    expect(meta.dataset_status['standards-implementation']).toEqual({ kind: 'observatory', status: 'in_development', public: true });
    expect(meta.dataset_status['governance-implementation']).toMatchObject({ status: 'in_development', public: true });   // migration 146, listed
    expect(meta.dataset_status['news']).toEqual({ kind: 'publication', status: 'in_development', public: false });
    await ctx.db.query(`UPDATE ds_datasets SET public = false WHERE id = 'standards-implementation'`);
    expect((await (await editor('GET', '/sources/meta')).json() as any).dataset_status['standards-implementation']).toEqual({ kind: 'observatory', status: 'in_development', public: false });
  });

  it('lists, searches and filters; advisors have no access', async () => {
    const { ctx } = await synced();
    const editor = await staffCaller(ctx, 'editor');
    const all = await (await editor('GET', '/sources')).json() as any;
    expect(all.total).toBeGreaterThan(200);
    expect(all.items).toHaveLength(50);
    expect(all.facets.origin).toMatchObject({ news_sources: expect.any(Number), algo_sources: 6, im_feeds: FEED_SEEDS.length, code: CODE_SOURCES.length });
    expect(all.summary.paid).toBe(8);   // + the observatories' paid model trackers and citation indexes (WP3.2)   // + commercial evaluation services (M3.14); the tender aggregators left with the Procurement database
    const q = await (await editor('GET', '/sources?q=algoritme')).json() as any;
    expect(q.items.map((s: any) => s.id)).toEqual(['nl-algoritmeregister', 'nl-rekenkamer-algoritmes']);   // + Netherlands Court of Audit (M3.14)
    const accent = await (await editor('GET', '/sources?q=sao%20jose')).json() as any;   // folded search: "San José"
    expect(accent.total).toBe(0);
    expect((await (await editor('GET', '/sources?q=san%20jose')).json() as any).items.map((s: any) => s.id)).toEqual(['us-sanjose']);
    const im = await (await editor('GET', '/sources?dataset=incident-map&enabled=0')).json() as any;
    expect(im.items.every((s: any) => s.datasets.includes('incident-map') && !s.enabled)).toBe(true);
    expect(im.total).toBe(FEED_SEEDS.filter((f) => !f.enabled).length);
    const nc = await (await editor('GET', '/sources?access=not_collected&origin=algo_sources')).json() as any;
    expect(nc.items.map((s: any) => s.id).sort()).toEqual(['br-gitjus', 'us-sanjose', 'xx-academic']);
    const meta = await (await editor('GET', '/sources/meta')).json() as any;
    expect(meta.scale_mapping).toHaveLength(4);
    expect(meta.can_add).toEqual(['news', 'law-and-standards', 'algorithm-register']);
    const advisor = await staffCaller(ctx, 'advisor');
    expect((await advisor('GET', '/sources')).status).toBe(403);
    expect((await advisor('GET', '/sources/reuters')).status).toBe(403);
  });

  it('edits write through to the collector\'s table, are logged, and show in the history', async () => {
    const { ctx } = await synced();
    const editor = await staffCaller(ctx, 'editor', 'Editor One');
    const res = await editor('PUT', '/sources/reuters', { name: 'Reuters — AI', feed_url: 'https://www.reuters.com/ai/feed', licence: 'Headlines and links only', reason: 'feed found' });
    expect(res.status).toBe(200);
    expect(Object.keys((await res.json() as any).changes).sort()).toEqual(['feed_url', 'licence', 'name']);
    expect((await ctx.db.query(`SELECT name, feed_url, managed_in_admin FROM news_sources WHERE id = 'reuters'`)).rows[0]).toEqual({ name: 'Reuters — AI', feed_url: 'https://www.reuters.com/ai/feed', managed_in_admin: true });
    const log = (await ctx.db.query(`SELECT actor_name, action, target FROM admin_audit ORDER BY id DESC LIMIT 1`)).rows[0];
    expect(log).toEqual({ actor_name: 'Editor One', action: 'edited a source in the source registry', target: 'reuters' });
    await syncRegistry(ctx.db);   // the sync agrees with the edit (nothing flips back)
    const d = await (await editor('GET', '/sources/reuters')).json() as any;
    expect(d.source).toMatchObject({ name: 'Reuters — AI', licence: 'Headlines and links only', managed_in_registry: true });
    const edit = d.changes.find((c: any) => c.action === 'edited');
    expect(edit).toMatchObject({ actor: 'Editor One', note: 'feed found' });
    expect(edit.changes.name).toEqual([loadSources().find((s) => s.id === 'reuters')!.name, 'Reuters — AI']);
    expect(d.changes.some((c: any) => c.action === 'seeds_imported')).toBe(true);
    // a field the connector table owns and the registry may not change
    expect((await editor('PUT', '/sources/nl-algoritmeregister', { name: 'Renamed' })).status).toBe(400);
    expect((await editor('PUT', '/sources/reuters', { website: 'ftp://example.org' })).status).toBe(400);
    expect((await editor('PUT', '/sources/reuters', { unknown: 1 })).status).toBe(400);
  });

  it('server-side role checks per dataset: editors edit News and Hub sources, analysts Incident Map feeds', async () => {
    const { ctx } = await synced();
    const editor = await staffCaller(ctx, 'editor'), analyst = await staffCaller(ctx, 'analyst');
    expect((await analyst('GET', '/sources/reuters')).status).toBe(200);   // reading is fine
    expect((await analyst('PUT', '/sources/reuters', { notes: 'x' })).status).toBe(403);
    expect((await analyst('POST', '/sources/reuters/enable', { enabled: false })).status).toBe(403);
    expect((await analyst('POST', '/sources/reuters/test')).status).toBe(403);
    expect((await editor('PUT', '/sources/us-cfpb-newsroom', { notes: 'x' })).status).toBe(403);
    expect((await analyst('PUT', '/sources/us-cfpb-newsroom', { notes: 'checked' })).status).toBe(200);
    expect((await editor('PUT', '/sources/int-iso-standards-texts', { notes: 'x' })).status).toBe(403);   // planned dataset: admins only
    expect((await analyst('POST', '/sources', { name: 'A news site', category: 'media', datasets: ['news'], connector: 'rss', website: 'https://n.example.org' })).status).toBe(403);
    expect((await ctx.db.query(`SELECT count(*)::int AS n FROM admin_audit WHERE action LIKE '%source registry%'`)).rows[0]).toEqual({ n: 1 });
  });

  it('enables and disables through the connector table; refuses sources nothing can collect', async () => {
    const { ctx } = await synced();
    const analyst = await staffCaller(ctx, 'analyst', 'Analyst One');
    expect((await analyst('POST', '/sources/us-cfpb-newsroom/enable', { enabled: false, reason: 'feed moved' })).status).toBe(200);
    expect((await ctx.db.query(`SELECT enabled, disabled_reason FROM im_feeds WHERE id = 'us-cfpb-newsroom'`)).rows[0]).toEqual({ enabled: false, disabled_reason: 'feed moved' });
    expect((await analyst('POST', '/sources/us-cfpb-newsroom/enable', { enabled: true })).status).toBe(200);
    expect((await ctx.db.query(`SELECT enabled, disabled_reason FROM im_feeds WHERE id = 'us-cfpb-newsroom'`)).rows[0]).toEqual({ enabled: true, disabled_reason: null });
    const admin = await staffCaller(ctx, 'admin');
    expect((await admin('POST', '/sources/nl-algoritmeregister/enable', { enabled: false })).status).toBe(200);
    expect((await ctx.db.query(`SELECT refresh_enabled FROM algo_sources WHERE id = 'nl-algoritmeregister'`)).rows[0]).toEqual({ refresh_enabled: false });
    expect((await admin('POST', '/sources/fr-carried/enable', { enabled: true })).status).toBe(400);    // carried forward by hand: no collector
    expect((await admin('POST', '/sources/br-gitjus/enable', { enabled: true })).status).toBe(400);     // not collectable
    expect((await admin('POST', '/sources/int-iso-standards-texts/enable', { enabled: true })).status).toBe(400);
    const actions = (await ctx.db.query(`SELECT action FROM admin_audit WHERE action LIKE 'switched%source registry' ORDER BY id`)).rows.map((r: any) => r.action);
    expect(actions).toEqual(['switched off a source in the source registry', 'switched on a source in the source registry', 'switched off a source in the source registry']);
    const hist = (await ctx.db.query(`SELECT action, actor FROM src_changes WHERE source_id = 'us-cfpb-newsroom' AND actor <> 'sync' AND actor <> 'test' ORDER BY id`)).rows;
    expect(hist).toEqual([{ action: 'disabled', actor: 'Analyst One' }, { action: 'enabled', actor: 'Analyst One' }]);
  });

  it('adds sources: into the collector\'s table where one can read it, otherwise registered only', async () => {
    const { ctx } = await synced();
    const admin = await staffCaller(ctx, 'admin');
    const news = await admin('POST', '/sources', { name: 'Example Gazette', country: 'CH', category: 'gazette', datasets: ['law-and-standards'], connector: 'rss',
      website: 'https://gazette.example.ch', feed_url: 'https://gazette.example.ch/feed.xml', languages: ['de', 'fr'], licence: 'Public domain (official texts)' });
    expect(news.status).toBe(201);
    const n = await news.json() as any;
    expect(n).toMatchObject({ id: 'ch-example-gazette', origin: 'news_sources', enabled: true });
    expect((await ctx.db.query(`SELECT hub, to_newsroom, active, crawl_method, feed_url, managed_in_admin, registry_id FROM news_sources WHERE id = 'ch-example-gazette'`)).rows[0])
      .toEqual({ hub: true, to_newsroom: false, active: true, crawl_method: 'feed', feed_url: 'https://gazette.example.ch/feed.xml', managed_in_admin: true, registry_id: 'ch-example-gazette' });
    const feed = await admin('POST', '/sources', { name: 'Example DPA decisions', country: 'AT', category: 'regulator', datasets: ['incident-map'], connector: 'rss', feed_url: 'https://dpa.example.at/rss' });
    expect(feed.status).toBe(201);
    expect((await ctx.db.query(`SELECT url, kind, enabled FROM im_feeds WHERE id = 'at-example-dpa-decisions'`)).rows[0]).toEqual({ url: 'https://dpa.example.at/rss', kind: 'rss', enabled: true });
    expect((await admin('POST', '/sources', { name: 'Same feed again', category: 'regulator', datasets: ['incident-map'], connector: 'rss', feed_url: 'https://dpa.example.at/rss' })).status).toBe(409);
    const tender = await admin('POST', '/sources', { name: 'Example tender portal', country: 'FR', category: 'procurement_portal', datasets: ['enforcement'], connector: 'api_json',
      api_url: 'https://tenders.example.fr/api', terms_note: 'Open licence; checked 18 Nov 2026', access: 'free_registration', auth_secret_name: 'EXAMPLE_TENDERS_KEY' });
    expect(await tender.json()).toMatchObject({ origin: 'registry', enabled: false });
    const paid = await admin('POST', '/sources', { name: 'A legal database', category: 'company', datasets: ['law-and-standards'], connector: 'rss', website: 'https://legal.example.com', access: 'not_collected_paid' });
    expect(await paid.json()).toMatchObject({ origin: 'registry', enabled: false });
    expect((await ctx.db.query(`SELECT access_note FROM src_sources WHERE id = 'int-a-legal-database'`)).rows[0]).toEqual({ access_note: 'not collected: paid access' });
    expect((await admin('POST', '/sources', { name: 'Mixed', category: 'regulator', datasets: ['incident-map', 'news'], connector: 'rss', feed_url: 'https://m.example.org/rss' })).status).toBe(400);
    expect((await admin('POST', '/sources', { name: 'No address', category: 'regulator', datasets: ['incident-map'], connector: 'rss' })).status).toBe(400);
    expect((await admin('POST', '/sources', { name: 'Private', category: 'regulator', datasets: ['incident-map'], connector: 'rss', feed_url: 'http://10.0.0.5/feed' })).status).toBe(400);
    // the next sync keeps all of them as they are
    const r = await syncRegistry(ctx.db);
    expect(r.stats.created).toBe(0);
    expect(r.reconciliation.every((x) => x.ok)).toBe(true);
    expect((await ctx.db.query(`SELECT count(*)::int AS n FROM admin_audit WHERE action = 'added a source to the source registry'`)).rows[0]).toEqual({ n: 4 });
  });

  it('tests connectivity through the SSRF-safe helper, records the attempt, never fetches a paid or private source', async () => {
    const seen: string[] = [];
    const fetcher = async (url: string) => {
      seen.push(url);
      if (url.endsWith('/robots.txt')) return new Response('User-agent: *\nDisallow: /private', { status: 200 });
      if (url.includes('down.example')) return new Response('no', { status: 503 });
      return new Response('<rss><channel><item><title>x</title></item></channel></rss>', { status: 200, headers: { 'content-type': 'application/rss+xml' } });
    };
    const { ctx } = await synced({}, { newsFetcher: fetcher as never });
    const admin = await staffCaller(ctx, 'admin', 'Admin One');
    const ok = await (await admin('POST', '/sources/us-cfpb-newsroom/test')).json() as any;
    expect(ok).toMatchObject({ ok: true, http_status: 200, robots: 'allowed', content_type: 'application/rss+xml' });
    expect(seen).toContain('https://www.consumerfinance.gov/about-us/newsroom/feed/');
    const a = (await ctx.db.query<any>(`SELECT kind, ok, http_status, actor, url FROM src_attempts WHERE source_id = 'us-cfpb-newsroom'`)).rows;
    expect(a).toEqual([{ kind: 'test', ok: true, http_status: 200, actor: 'Admin One', url: 'https://www.consumerfinance.gov/about-us/newsroom/feed/' }]);
    // robots.txt disallows the address: not fetched
    await admin('POST', '/sources', { name: 'Private path', category: 'regulator', datasets: ['incident-map'], connector: 'rss', feed_url: 'https://robots.example.org/private/feed' });
    const n0 = seen.length;
    expect(await (await admin('POST', '/sources/int-private-path/test')).json()).toMatchObject({ ok: false, error_class: 'robots', robots: 'disallowed' });
    expect(seen.slice(n0)).toEqual(['https://robots.example.org/robots.txt']);
    // a host that resolves to a private address is refused by the helper
    await admin('POST', '/sources', { name: 'Internal host', category: 'regulator', datasets: ['incident-map'], connector: 'rss', feed_url: 'https://feeds.private-test/rss' });
    expect(await (await admin('POST', '/sources/int-internal-host/test')).json()).toMatchObject({ ok: false, error_class: 'refused' });
    // a server error is recorded as such
    await admin('POST', '/sources', { name: 'Down', category: 'regulator', datasets: ['incident-map'], connector: 'rss', feed_url: 'https://down.example.org/rss' });
    expect(await (await admin('POST', '/sources/int-down/test')).json()).toMatchObject({ ok: false, http_status: 503, error_class: 'http_5xx' });
    // paid: not even tested
    const n1 = seen.length;
    expect((await admin('POST', '/sources/int-iso-standards-texts/test')).status).toBe(400);
    expect(seen.length).toBe(n1);
    expect((await ctx.db.query(`SELECT count(*)::int AS n FROM admin_audit WHERE action = 'tested the connectivity of a source'`)).rows[0]).toEqual({ n: 4 });
    const detail = await (await admin('GET', '/sources/int-down')).json() as any;
    expect(detail.attempts[0]).toMatchObject({ kind: 'test', ok: false, http_status: 503 });
  });

  it('"Sync now" runs the sync and is logged', async () => {
    const { ctx } = await synced();
    const editor = await staffCaller(ctx, 'editor', 'Editor Two');
    const r = await (await editor('POST', '/sources/sync')).json() as any;
    expect(r.stats.created).toBe(0);
    expect((await ctx.db.query(`SELECT actor_name, action FROM admin_audit ORDER BY id DESC LIMIT 1`)).rows[0]).toEqual({ actor_name: 'Editor Two', action: 'synchronised the source registry' });
  });
});
