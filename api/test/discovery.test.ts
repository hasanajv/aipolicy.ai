// M4.10 — unified source discovery: deterministic rules (no AI), one suggestion list fed by every discovery path
// (Hub links, Wikidata, press promotion, news discovery, addresses in collected official documents, RSS autodiscovery,
// sitemaps, publication-page patterns, free CKAN/Socrata catalogues), evidence and findings (robots, terms, licence,
// free and public), and the person's decision: accept (registered, switched off), reject, merge. Nothing is ever
// registered, switched on or trusted by the discovery itself. Local fixtures only (fake fetcher; no network).
import { describe, it, expect } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import { runSourcesSync } from '../src/jobs/sources-sync.js';
import { runDiscovery } from '../src/modules/discovery/run.js';
import { recordSuggestion } from '../src/modules/discovery/suggestions.js';
import { syncReview } from '../src/modules/review/sync.js';
import { suggestionKey, officialHost, countryOfHost, classifyAddress, feedLinks, publicationPages, termsLinks, licenceIn, accessSignals, urlsInText, ckanHits, socrataHits, freePublic,
  DEFAULT_CATALOGUES } from '../src/modules/discovery/rules.js';

process.env.CRAWL_HOST_GAP_MS = '0';
type Ctx = Awaited<ReturnType<typeof setup>>;

const HOME = `<!doctype html><html lang="fr"><head><title>Autorité exemple de protection des données</title>
  <link rel="alternate" type="application/rss+xml" title="Communiqués" href="/rss.xml"></head><body>
  <a href="/communiques">Communiqués de presse</a> <a href="/deliberations">Délibérations et sanctions</a> <a href="/publications/guides">Publications</a>
  <a href="/mentions-legales">Mentions légales</a> <a href="https://elsewhere.example.com/news">News elsewhere</a> <a href="/contact">Contact</a></body></html>`;
const TERMS = `<html><body>Sauf mention contraire, les contenus sont réutilisables sous Licence Ouverte / Etalab 2.0.</body></html>`;
const CKAN = { result: { results: [
  { name: 'algorithm-register', title: 'Public algorithm register', notes: 'Algorithms used by the city', license_id: 'CC-BY-4.0', organization: { title: 'Sample City' },
    resources: [{ format: 'CSV', url: 'https://data.example.org/files/algorithms.csv' }] },
  { name: 'bus-stops', title: 'Bus stops', notes: 'Stops', license_id: 'CC-BY-4.0', resources: [] },
] } };

/** A fake web: robots.txt, the regulator's home page, its terms page, one CKAN catalogue and a site that refuses robots. */
function web(log: string[] = []) {
  return async (url: string) => {
    log.push(url);
    const u = new URL(url);
    if (u.host === 'dpa.example.fr' && u.pathname === '/robots.txt') return new Response('User-agent: *\nAllow: /\nSitemap: https://dpa.example.fr/sitemap.xml\n', { status: 200 });
    if (u.host === 'dpa.example.fr' && u.pathname === '/') return new Response(HOME, { status: 200, headers: { 'content-type': 'text/html' } });
    if (u.host === 'closed.example.de' && u.pathname === '/robots.txt') return new Response('User-agent: *\nDisallow: /\n', { status: 200 });
    if (u.host === 'portal.example.ie' && u.pathname === '/robots.txt') return new Response('', { status: 404 });
    if (u.host === 'portal.example.ie' && u.pathname === '/') return new Response(`<html><body><a href="/legal">Terms of use</a></body></html>`, { status: 200, headers: { 'content-type': 'text/html' } });
    if (u.host === 'portal.example.ie' && u.pathname === '/legal') return new Response(TERMS, { status: 200, headers: { 'content-type': 'text/html' } });
    if (u.host === 'data.example.org' && u.pathname === '/robots.txt') return new Response('', { status: 404 });
    if (u.host === 'data.example.org' && u.pathname === '/api/3/action/package_search') return new Response(JSON.stringify(u.searchParams.get('q')?.includes('algorithm register') ? CKAN : { result: { results: [] } }), { status: 200, headers: { 'content-type': 'application/json' } });
    return new Response('not found', { status: 404 });
  };
}

async function seeded() {
  const ctx = await setup();
  await runSourcesSync(ctx.db, 'test');
  // A registered official regulator without a feed (the probe looks for its feeds and publication pages).
  await ctx.db.query(`INSERT INTO src_sources (id, name, country, category, official, authority_tier, authority_basis, website, datasets, connector, origin, added_by, languages, enabled)
    VALUES ('fr-sample-dpa','Sample data protection authority','FR','regulator',true,1,'manual','https://dpa.example.fr/','{enforcement}','html_listing','registry','test','{fr}',false)`);
  // Only the local catalogue fixture.
  await ctx.db.query(`INSERT INTO settings (key, value) VALUES ('discovery.settings', $1::jsonb)`,
    [JSON.stringify({ probe_limit: 500, catalogues: [{ id: 'xx-sample', name: 'Sample CKAN catalogue', kind: 'ckan', api: 'https://data.example.org/api/3/action/package_search', country: 'IE', site: 'https://data.example.org' }] })]);
  return ctx;
}
const sources = async (ctx: Ctx) => (await ctx.db.query<any>(`SELECT id, enabled, trusted FROM src_sources ORDER BY id`)).rows;

describe('discovery rules (deterministic, no AI)', () => {
  it('normalise, judge and classify addresses', () => {
    expect(suggestionKey('https://WWW.Example.gov.uk/News/?a=1#x')).toBe('example.gov.uk/News?a=1');
    expect(suggestionKey('http://example.org/')).toBe(suggestionKey('https://www.example.org'));
    expect(suggestionKey('ftp://x.org')).toBeNull();
    expect(officialHost('www.cnil.gouv.fr')).toEqual({ official: true, basis: 'host:.gouv' });
    expect(officialHost('ico.org.uk').official).toBe(false);
    expect(officialHost('www.bundestag.de')).toEqual({ official: true, basis: 'host:parliament' });
    expect([countryOfHost('ico.org.uk'), countryOfHost('ted.europa.eu'), countryOfHost('example.com'), countryOfHost('agency.gov'), countryOfHost('x.nl')]).toEqual(['GB', 'EU', null, 'US', 'NL']);
    expect(classifyAddress('https://algoritmes.overheid.nl/')).toMatchObject({ category: 'register', datasets: ['algorithm-register'] });
    expect(classifyAddress('https://ted.europa.eu/en/')).toMatchObject({ category: 'procurement_portal', datasets: [] });   // a category of source; no dataset collects it (the Procurement database was removed)
    expect(classifyAddress('https://www.cnil.fr/')).toMatchObject({ category: 'regulator', rule: 'regulator:data_protection:host' });
    expect(classifyAddress('https://eur-lex.europa.eu/')).toMatchObject({ category: 'gazette', datasets: ['law-and-standards'] });
    expect(classifyAddress('https://www.iso.org/')).toMatchObject({ category: 'standards_body' });
    expect(classifyAddress('https://example.org/about', 'Le registre des algorithmes publics')).toMatchObject({ category: 'register', rule: 'register:algorithm:text' });
    expect(classifyAddress('https://shop.example.com/')).toBeNull();
  });
  it('read pages: feeds, publication pages, terms, licences, access signs, addresses in text, catalogues', () => {
    expect(feedLinks(HOME, 'https://dpa.example.fr/')).toEqual([{ url: 'https://dpa.example.fr/rss.xml', title: 'Communiqués' }]);
    const pages = publicationPages(HOME, 'https://dpa.example.fr/');
    expect(pages.map((p) => [p.url, p.kind])).toEqual([['https://dpa.example.fr/communiques', 'press'], ['https://dpa.example.fr/deliberations', 'decisions'], ['https://dpa.example.fr/publications/guides', 'publications']]);
    expect(termsLinks(HOME, 'https://dpa.example.fr/').map((l) => l.url)).toEqual(['https://dpa.example.fr/mentions-legales']);
    expect(licenceIn(TERMS)).toMatchObject({ licence: 'etalab-2.0', restrictive: false });
    expect(licenceIn('© 2026. All rights reserved.')).toMatchObject({ licence: null, restrictive: true });
    expect(accessSignals('<form><input type="password" name="p"></form>')).toMatchObject({ login: true, paid: false });
    expect(accessSignals('<p>Subscribe to read the full article</p>')).toMatchObject({ paid: true });
    const found = urlsInText('See the register (https://algoritmes.example.nl/register). Tenders: www.tenders.example.ie, and https://algoritmes.example.nl/register again.');
    expect(found.map((f) => f.url)).toEqual(['https://algoritmes.example.nl/register', 'https://www.tenders.example.ie']);
    const c = DEFAULT_CATALOGUES[0]!;
    expect(ckanHits(CKAN, c).map((h) => [h.name, h.data_url, h.licence])).toEqual([['Public algorithm register', 'https://data.example.org/files/algorithms.csv', 'CC-BY-4.0']]);
    expect(socrataHits({ results: [{ resource: { id: 'abcd-1234', name: 'AI use case inventory', description: '' }, metadata: { domain: 'data.city.gov' }, permalink: 'https://data.city.gov/d/abcd-1234' }] }, c))
      .toEqual([expect.objectContaining({ url: 'https://data.city.gov/d/abcd-1234', data_url: 'https://data.city.gov/resource/abcd-1234.json', country: 'US' })]);
    expect(freePublic({ paid: true }).access).toBe('not_collected_paid');
    expect(freePublic({ robots: 'disallowed' })).toMatchObject({ value: 'no', access: 'not_collected_robots' });
    expect(freePublic({ http_status: 401 }).access).toBe('not_collected_login');
    expect(freePublic({ http_status: 200 })).toMatchObject({ value: 'yes', access: 'public' });
  });
});

describe('one suggestion list', () => {
  it('merges findings per address, skips registered addresses and points same-site finds at their source', async () => {
    const ctx = await seeded();
    const a = await recordSuggestion(ctx.db, { url: 'https://www.tenders.example.ie/', method: 'document_link', rule: 'procurement:portal:host', evidence: { found_on: 'https://gov.example.ie/doc.pdf', text: 'tenders' } });
    expect(a).toMatchObject({ created: true });
    const b = await recordSuggestion(ctx.db, { url: 'http://tenders.example.ie', method: 'manual', evidence: { detail: 'by hand' } });
    expect(b).toMatchObject({ created: false });
    await recordSuggestion(ctx.db, { url: 'https://tenders.example.ie', method: 'manual', evidence: { detail: 'by hand' } });   // the same finding again
    const row = (await ctx.db.query<any>(`SELECT found_by, seen, country, category, datasets, jsonb_array_length(evidence) AS ev, status FROM src_suggestions WHERE domain = 'tenders.example.ie'`)).rows[0];
    expect(row).toEqual({ found_by: ['document_link', 'manual'], seen: 2, country: 'IE', category: 'procurement_portal', datasets: [], ev: 2, status: 'pending' });
    expect(await recordSuggestion(ctx.db, { url: 'https://dpa.example.fr', method: 'manual' })).toEqual({ skipped: 'already_registered', source_id: 'fr-sample-dpa' });
    const feed = await recordSuggestion(ctx.db, { url: 'https://dpa.example.fr/rss.xml', kind: 'feed', method: 'rss_autodiscovery' });
    expect((await ctx.db.query<any>(`SELECT matched_source_id, match_kind FROM src_suggestions WHERE id = $1`, [(feed as any).id])).rows[0]).toEqual({ matched_source_id: 'fr-sample-dpa', match_kind: 'same_site' });
    expect(await recordSuggestion(ctx.db, { url: 'http://10.0.0.8/admin', method: 'manual' })).toMatchObject({ skipped: 'not_public' });
  });

  it('a run collects every path into suggestions and never registers, switches on or trusts a source', async () => {
    const ctx = await seeded();
    // Legacy streams: the Hub's earlier suggestion list and a newsroom "Suggested" press domain.
    await ctx.db.query(`INSERT INTO intel_source_suggestions (url, domain, country, name, reason, seen) VALUES ('https://ministry.example.pt/','ministry.example.pt','PT','Sample ministry','Official-looking site linked from X', 3),
      ('https://other.example.es/','other.example.es','ES','Other','linked', 1)`);
    await ctx.db.query(`INSERT INTO news_sources (id, name, homepage, kind, active, purpose, category, tier, added_by, notes) VALUES ('web-press.example.com','press.example.com','https://press.example.com/','rss',false,'news','media',3,'discovery:press-search','Suggested: reported 4 assessed stories in 30 days (best score 71)')`);
    await runSourcesSync(ctx.db, 'test');   // gives the press domain its (switched-off, untrusted) registry row
    // A collected official document naming a register, a tender portal and a shop.
    await ctx.db.query(`INSERT INTO news_sources (id, name, homepage, kind, category, grade, hub) VALUES ('nl-gov','Sample government','https://gov.example.nl/','rss','government','A',true)`);
    await ctx.db.query(`INSERT INTO intel_documents (source_id, url, canonical_url, title, state, country, grade, text) VALUES ('nl-gov','https://gov.example.nl/letter','https://gov.example.nl/letter','Letter on AI','retrieved','NL','A',
      'All systems are listed in the algorithm register at https://algoritmes.example.nl/register. Contracts: https://www.tenderned.nl/aankondigingen. Buy at https://shop.example.com/.')`);
    // A pending suggestion that refuses robots, and one whose terms page names a licence.
    await recordSuggestion(ctx.db, { url: 'https://closed.example.de/', method: 'manual', category: 'regulator', datasets: ['enforcement'] });
    await recordSuggestion(ctx.db, { url: 'https://portal.example.ie/', method: 'manual', category: 'government', datasets: ['impact-assessments'] });
    const before = await sources(ctx);
    const log: string[] = [];
    const r = await runDiscovery(ctx.db, { fetcher: web(log) as any });
    expect(await sources(ctx)).toEqual(before);   // nothing registered, switched on or trusted
    const by = Object.fromEntries((await ctx.db.query<any>(`SELECT url, kind, found_by, rules, category, datasets, country, robots_status, free_public, access, licence, matched_source_id, origin_refs, terms_url
      FROM src_suggestions`)).rows.map((x) => [x.url, x]));
    // Legacy imports, with their origin kept.
    expect(by['https://ministry.example.pt/']).toMatchObject({ found_by: ['hub_link'], origin_refs: [expect.stringMatching(/^intel_source_suggestions:/)] });
    expect(by['https://press.example.com/']).toMatchObject({ found_by: ['news_discovery'], matched_source_id: expect.any(String) });
    // Addresses in the official document: the register (its page) and the tender portal; not the shop.
    expect(by['https://algoritmes.example.nl/register']).toMatchObject({ found_by: ['document_link'], category: 'register', datasets: ['algorithm-register'], kind: 'publication_page' });
    expect(by['https://www.tenderned.nl/']).toMatchObject({ category: 'procurement_portal', country: 'NL' });
    expect(Object.keys(by).some((u) => u.includes('shop.example.com'))).toBe(false);
    // Probe of the registered regulator: its feed (merge candidate), its publication pages, the sitemap from robots.txt.
    expect(by['https://dpa.example.fr/rss.xml']).toMatchObject({ kind: 'feed', found_by: ['rss_autodiscovery'], matched_source_id: 'fr-sample-dpa', country: 'FR', datasets: ['enforcement'] });
    expect(by['https://dpa.example.fr/deliberations']).toMatchObject({ kind: 'publication_page', rules: ['pattern:decisions:text'] });
    expect(by['https://dpa.example.fr/sitemap.xml']).toMatchObject({ kind: 'sitemap', found_by: ['sitemap'] });
    expect(Object.keys(by).some((u) => u.includes('elsewhere.example.com'))).toBe(false);
    // Findings about suggested sites: robots refusal; licence from the terms page.
    expect(by['https://closed.example.de/']).toMatchObject({ robots_status: 'disallowed', free_public: 'no', access: 'not_collected_robots' });
    expect(by['https://portal.example.ie/']).toMatchObject({ robots_status: 'none', free_public: 'yes', licence: 'etalab-2.0', terms_url: 'https://portal.example.ie/legal' });
    expect(log.some((u) => u.startsWith('https://closed.example.de/') && !u.endsWith('robots.txt'))).toBe(false);   // robots.txt respected
    // The open-data catalogue: the relevant dataset only.
    expect(by['https://data.example.org/dataset/algorithm-register']).toMatchObject({ kind: 'dataset', found_by: ['open_data_catalogue'], licence: 'CC-BY-4.0', free_public: 'yes', datasets: ['algorithm-register'] });
    expect(Object.keys(by).some((u) => u.includes('bus-stops'))).toBe(false);
    expect(r.pending).toBe(Object.keys(by).length);
    // Second run: nothing new, the probes are not due, the catalogue is not due.
    const again = await runDiscovery(ctx.db, { fetcher: web() as any }) as { created?: number; catalogues_not_due?: number };
    expect(again.created ?? 0).toBe(0);
    expect(again.catalogues_not_due).toBe(1);
    // A decision taken in the Hub's older screen is mirrored.
    await ctx.db.query(`UPDATE intel_source_suggestions SET status = 'dismissed', decided_by = 'Test editor' WHERE domain = 'ministry.example.pt'`);
    await runDiscovery(ctx.db, { network: false });
    expect((await ctx.db.query<any>(`SELECT status, decided_by FROM src_suggestions WHERE domain = 'ministry.example.pt'`)).rows[0]).toEqual({ status: 'rejected', decided_by: 'Test editor' });
    // The unified review list counts the suggestions not still waiting in the Hub's earlier list.
    const rv = await syncReview(ctx.db, 'test');
    expect(rv.stats.source_suggestion!.open).toBe(Object.keys(by).length - 2);   // minus the two imported Hub items (one decided now, one pending there)
    expect(rv.reconciliation.every((x) => x.ok)).toBe(true);
  });

  it('only administrators decide: accept registers a switched-off source, reject needs a reason, merge fills empty fields only', async () => {
    const ctx = await seeded();
    const a = (await recordSuggestion(ctx.db, { url: 'https://www.tenders.example.ie/', name: 'Sample tender portal', method: 'document_link', datasets: ['impact-assessments'], country: 'IE' })) as any;
    const f = (await recordSuggestion(ctx.db, { url: 'https://dpa.example.fr/rss.xml', kind: 'feed', method: 'rss_autodiscovery', languages: ['fr'] })) as any;
    const x = (await recordSuggestion(ctx.db, { url: 'https://spam.example.com/', method: 'manual' })) as any;
    const editor = await staffCaller(ctx, 'editor'), advisor = await staffCaller(ctx, 'advisor'), admin = await staffCaller(ctx, 'admin');
    expect((await advisor('GET', '/sources/suggestions')).status).toBe(403);
    const list = await (await editor('GET', '/sources/suggestions')).json() as any;
    expect(list.total).toBe(3);
    expect(list.can_decide).toBe(false);
    expect((await editor('POST', `/sources/suggestions/${a.id}/accept`, {})).status).toBe(403);
    const detail = await (await admin('GET', `/sources/suggestions/${f.id}`)).json() as any;
    expect(detail.merge_candidates.map((c: any) => c.id)).toContain('fr-sample-dpa');

    const acc = await admin('POST', `/sources/suggestions/${a.id}/accept`, { category: 'procurement_portal' });
    expect(acc.status).toBe(200);
    const { source_id } = await acc.json() as any;
    const src = (await ctx.db.query<any>(`SELECT enabled, trusted, category, country, datasets, origin, notes FROM src_sources WHERE id = $1`, [source_id])).rows[0];
    expect(src).toMatchObject({ enabled: false, trusted: true, category: 'procurement_portal', country: 'IE', datasets: ['impact-assessments'], origin: 'registry' });
    expect(src.notes).toMatch(new RegExp(`source suggestion #${a.id}`));
    expect((await admin('POST', `/sources/suggestions/${a.id}/accept`, {})).status).toBe(409);
    expect((await admin('POST', `/sources/suggestions/${x.id}/reject`, {})).status).toBe(400);
    expect((await admin('POST', `/sources/suggestions/${x.id}/reject`, { note: 'A shop, out of scope' })).status).toBe(200);

    await ctx.db.query(`UPDATE src_sources SET languages = '{de}' WHERE id = 'fr-sample-dpa'`);
    const m = await admin('POST', `/sources/suggestions/${f.id}/merge`, { source_id: 'fr-sample-dpa', fill_empty: true });
    expect(m.status).toBe(200);
    expect((await m.json() as any).filled).toEqual(['feed_url']);   // languages were not empty: not overwritten
    expect((await ctx.db.query<any>(`SELECT feed_url, languages, enabled FROM src_sources WHERE id = 'fr-sample-dpa'`)).rows[0]).toEqual({ feed_url: 'https://dpa.example.fr/rss.xml', languages: ['de'], enabled: false });
    expect((await ctx.db.query(`SELECT 1 FROM src_changes WHERE source_id = 'fr-sample-dpa' AND action = 'suggestion_merged'`)).rows).toHaveLength(1);
    const acts = (await ctx.db.query<any>(`SELECT action FROM admin_audit WHERE action LIKE '%suggested source%' ORDER BY id`)).rows.map((r) => r.action);
    expect(acts).toEqual(['accepted a suggested source (registered, switched off)', 'rejected a suggested source', 'merged a suggested source into an existing source']);

    // A suggestion found not free and public can only be registered as not collected (and never switched on).
    const p = (await recordSuggestion(ctx.db, { url: 'https://paper.example.co.uk/', method: 'manual', datasets: ['news'], category: 'media' })) as any;
    await ctx.db.query(`UPDATE src_suggestions SET free_public = 'no', access = 'not_collected_paid', free_public_basis = 'paywall phrases on the page' WHERE id = $1`, [p.id]);
    const pr = await (await admin('POST', `/sources/suggestions/${p.id}/accept`, {})).json() as any;
    expect((await ctx.db.query<any>(`SELECT access, enabled, access_note FROM src_sources WHERE id = $1`, [pr.source_id])).rows[0]).toEqual({ access: 'not_collected_paid', enabled: false, access_note: 'paywall phrases on the page' });
    // Adding one by hand: the sources area; an address already registered is refused.
    expect((await editor('POST', '/sources/suggestions', { url: 'https://dpa.example.fr/' })).status).toBe(409);
    expect((await editor('POST', '/sources/suggestions', { url: 'https://register.example.se/', datasets: ['algorithm-register'] })).status).toBe(201);
  });
});
