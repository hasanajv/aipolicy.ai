// Demo backend for Sources & datasets (the central source registry and the dataset metadata registry).
// SAMPLE DATA ONLY: every source below is invented for the demo build ("sample" in its name), every count is a sample
// figure, and nothing is fetched, saved or sent. Real data come from GET /admin/api/sources and /admin/api/datasets.
import { newName } from './grouping.js';

const CATEGORIES = { government: 'Government or ministry', regulator: 'Regulator or supervisory authority', parliament: 'Parliament', court: 'Court or tribunal', gazette: 'Official journal or gazette',
  register: 'Official register or inventory', procurement_portal: 'Procurement portal', standards_body: 'Standards body', igo: 'Intergovernmental organisation', research: 'Research institution or academic',
  civil_society: 'Civil society organisation', media: 'News media', specialist: 'Specialist publication', wire: 'News agency', company: 'Company', search_index: 'Search index', internal: 'aipolicy (internal)', other: 'Other' };
const CONNECTORS = { rss: 'RSS or Atom feed', api_json: 'JSON API', api_xml: 'XML API', csv: 'CSV file', xlsx: 'Excel file', json: 'JSON data file', xml: 'XML data file', html_page: 'Web page', pdf: 'PDF document', html_listing: 'Web page listing', sitemap: 'Sitemap', pdf_index: 'Index of PDF documents',
  search_api: 'Search API', socrata: 'Socrata open-data API', ckan: 'CKAN open-data API', gov_uk_search: 'GOV.UK search API', browser: 'Browser (pages that need one)', manual: 'Manual (no automatic collection)' };
const ACCESS = { public: 'Public', free_registration: 'Public, free registration or free key (created by the owner)', not_collected_paid: 'Not collected: paid access',
  not_collected_terms: 'Not collected: licence or terms of use', not_collected_robots: 'Not collected: refused automated access (robots.txt or access denied)', not_collected_login: 'Not collected: requires a login',
  not_collected_technical: 'Not collected: not available or not machine-readable', not_collected_scope: 'Not collected: out of scope or listed for reference only' };
const TIERS = { 1: 'Official primary source', 2: 'Intergovernmental organisation or standards body', 3: 'Reputable secondary source', 4: 'Other' };
const COLLECTION = { automatic: 'Collected automatically', manual: 'Carried forward, collected by hand or read in a research run', none: 'Not collected' };
const DATASETS = ['news', 'law-and-standards', 'algorithm-register', 'incident-map', 'bias-registry', 'impact-assessments', 'evaluations', 'enforcement', 'accountability', 'governance-implementation', 'standards-implementation'];
const AREA_OF = { news: 'news', 'law-and-standards': 'hub', 'algorithm-register': 'hub', 'incident-map': 'reports', 'bias-registry': 'reports' };
const EDITABLE = {
  news_sources: ['name', 'website', 'feed_url', 'country', 'jurisdiction', 'institution', 'languages', 'frequency_hours', 'priority'],
  im_feeds: ['name', 'feed_url', 'country', 'institution', 'languages'], algo_sources: [], code: [],
  registry: ['name', 'country', 'jurisdiction', 'institution', 'website', 'api_url', 'feed_url', 'data_url', 'languages', 'datasets', 'connector', 'frequency_hours', 'priority'],
};
const ONLY = ['category', 'official', 'authority_tier', 'access', 'access_note', 'licence', 'terms_note', 'robots_policy', 'rate_limit_per_min', 'auth_secret_name', 'trusted', 'owner', 'notes'];
const ago = (h) => new Date(Date.now() - h * 3600e3).toISOString();
const label = (a) => ACCESS[a] ?? a;

const row = (o) => ({ country: null, jurisdiction: null, institution: null, official: true, authority_tier: 1, authority_basis: 'news.category:regulator', native_labels: {}, website: null, feed_url: null, api_url: null, data_url: null,
  languages: ['en'], connector: 'rss', collection: 'automatic', access: 'public', access_note: null, licence: null, terms_note: null, robots_policy: null, rate_limit_per_min: null, auth_secret_name: null,
  frequency_hours: 24, priority: 5, enabled: true, trusted: true, last_attempt_at: ago(5), last_success_at: ago(5), last_status: 'ok', last_error: null, reliability: 0.97, legacy_missing_at: null,
  managed_in_registry: false, owner: null, notes: null, connector_config: {}, updated_at: ago(30), synced_at: ago(0.5), created_at: ago(24 * 20), ...o,
  legacy_table: o.origin === 'registry' ? null : o.origin, legacy_id: o.origin === 'registry' ? null : o.id });

const sources = [
  row({ id: 'demo-sample-dpa-news', name: 'Sample data protection authority: news (demo)', origin: 'news_sources', country: 'DE', category: 'regulator', datasets: ['news', 'law-and-standards'], website: 'https://dpa.example.org', feed_url: 'https://dpa.example.org/rss', native_labels: { 'news.tier': 1, 'hub.grade': 'A', 'news.category': 'regulator' }, authority_basis: 'hub.grade:A', languages: ['de'] }),
  row({ id: 'demo-sample-gazette', name: 'Sample official gazette: new legislation (demo)', origin: 'news_sources', country: 'GB', category: 'gazette', datasets: ['law-and-standards'], website: 'https://gazette.example.org', feed_url: 'https://gazette.example.org/new.feed', native_labels: { 'hub.grade': 'A', 'news.category': 'gazette' }, authority_basis: 'hub.grade:A', licence: 'Sample open government licence' }),
  row({ id: 'demo-sample-wire', name: 'Sample news agency: artificial intelligence (demo)', origin: 'news_sources', category: 'wire', official: false, authority_tier: 3, authority_basis: 'news.category:wire', datasets: ['news'], website: 'https://wire.example.org', connector: 'html_listing', native_labels: { 'news.tier': 1, 'news.category': 'wire' }, frequency_hours: 1 }),
  row({ id: 'demo-sample-paywalled-paper', name: 'Sample business newspaper (demo)', origin: 'news_sources', category: 'media', official: false, authority_tier: 3, authority_basis: 'news.category:media', datasets: ['news'], website: 'https://paper.example.org', connector: 'html_listing', access: 'not_collected_paid', access_note: 'not collected: paid access', enabled: false, managed_in_registry: true, native_labels: { 'news.tier': 2, 'news.category': 'media' }, last_success_at: null, reliability: null }),
  row({ id: 'demo-sample-ministry', name: 'Sample ministry found on Wikidata (demo)', origin: 'news_sources', country: 'PT', category: 'government', datasets: ['law-and-standards'], website: 'https://ministry.example.org', trusted: false, native_labels: { 'hub.grade': 'A', 'news.category': 'government' }, last_success_at: null, last_status: 'error', last_error: 'Sample error: HTTP 503', reliability: 0.4, languages: ['pt'] }),
  row({ id: 'gdelt-country-news', name: 'GDELT press search per country: AI policy news (generated)', origin: 'code', category: 'search_index', official: false, authority_tier: 4, authority_basis: 'code:search_index', datasets: ['news'], website: 'https://www.gdeltproject.org', api_url: 'https://api.gdeltproject.org/api/v2/doc/doc', connector: 'search_api', connector_config: { defined_in: 'src/news/sources.ts countrySearchSources', family: { pattern: 'policy-search-%', members: 3 } }, members: 3 }),
  row({ id: 'oecd-ai-policy-navigator', name: 'OECD.AI Policy Navigator (public policy-initiatives endpoint)', origin: 'code', country: 'INT', category: 'igo', authority_tier: 2, authority_basis: 'code:igo', datasets: ['law-and-standards'], website: 'https://oecd.ai', api_url: 'https://api.oecd.ai/policy-initiatives/public', connector: 'api_json', frequency_hours: 672, terms_note: 'Reuse terms of the texts not yet confirmed with the OECD: imported entries stay internal (pointers for research) until confirmed.', connector_config: { defined_in: 'src/intel/oecd.ts' } }),
  row({ id: 'demo-sample-national-register', name: 'Sample national algorithm register (demo)', origin: 'algo_sources', country: 'NL', category: 'register', authority_basis: 'register.kind:official_register', datasets: ['algorithm-register'], website: 'https://register.example.org', data_url: 'https://register.example.org/export.csv', connector: 'csv', frequency_hours: 720, licence: 'Sample CC0', native_labels: { 'register.kind': 'official_register', 'register.level': 'national' }, languages: [] }),
  row({ id: 'demo-sample-city-register', name: 'Sample city register, carried forward (demo)', origin: 'algo_sources', country: 'FR', category: 'register', authority_basis: 'register.kind:official_register', datasets: ['algorithm-register'], website: 'https://city.example.org', connector: 'manual', collection: 'manual', enabled: false, frequency_hours: null, native_labels: { 'register.kind': 'official_register', 'register.level': 'local' }, languages: [] }),
  row({ id: 'demo-sample-login-register', name: 'Sample court-system inventory behind a login (demo)', origin: 'algo_sources', country: 'BR', category: 'register', authority_basis: 'register.kind:official_register', datasets: ['algorithm-register'], website: 'https://courts.example.org', connector: 'manual', collection: 'none', enabled: false, access: 'not_collected_login', access_note: 'Sample reason: the list is on a platform that requires a login. Not accessed (no login circumvention).', native_labels: { 'register.kind': 'official_register' }, last_success_at: null, reliability: null, languages: [] }),
  row({ id: 'demo-sample-court-press', name: 'Sample court press releases (demo)', origin: 'im_feeds', country: 'EU', category: 'court', authority_basis: 'incident.feed:court', datasets: ['incident-map'], feed_url: 'https://court.example.org/press.rss', website: 'https://court.example.org', frequency_hours: 720 }),
  row({ id: 'demo-sample-regulator-html', name: 'Sample regulator decisions page (demo)', origin: 'im_feeds', country: 'IE', category: 'regulator', authority_basis: 'incident.feed:regulator', datasets: ['incident-map'], feed_url: 'https://regulator.example.org/decisions', connector: 'html_listing', enabled: false, frequency_hours: 720, connector_config: { disabled_reason: 'Sample: the page layout changed; check the listing before switching it on again.' } }),
  row({ id: 'demo-sample-tender-portal', name: 'Sample public tender portal (demo)', origin: 'registry', country: 'FR', category: 'procurement_portal', authority_basis: 'category:procurement_portal', datasets: [], website: 'https://tenders.example.org', api_url: 'https://tenders.example.org/api', connector: 'api_json', collection: 'none', enabled: false, access: 'free_registration', access_note: 'Sample: a free API key the owner creates.', auth_secret_name: 'SAMPLE_TENDERS_KEY', last_success_at: null, reliability: null, managed_in_registry: true }),
  // Like the sources registered by research round 2 and the thin-sections round (8 Dec 2026, e.g. migration 390): read in the
  // research run, registered switched off for automatic collection until a test collection succeeds.
  row({ id: 'demo-sample-research-portal', name: 'Sample procurement portal added by a research round (demo)', origin: 'registry', country: 'AU', category: 'procurement_portal', authority_basis: 'category:procurement_portal', datasets: ['public-procurement'], website: 'https://portal.example.org', api_url: 'https://portal.example.org/api', connector: 'search_api', collection: 'manual', enabled: false, priority: 3, access: 'public',
    access_note: 'Sample: read in the research run with the written search rules. Switched off for automatic collection until a test collection has succeeded.', notes: 'Sample: added by a research round (8 Dec 2026).', last_attempt_at: null, last_success_at: null, last_status: null, reliability: null, managed_in_registry: true }),
  row({ id: 'int-iso-standards-texts', name: 'ISO standards (full texts)', origin: 'code', country: 'INT', category: 'standards_body', authority_tier: 2, authority_basis: 'code:standards_body', datasets: ['standards-implementation'], website: 'https://www.iso.org/standards.html', connector: 'manual', collection: 'none', enabled: false, access: 'not_collected_paid', access_note: 'not collected: paid access. Standards texts are sold; only free catalogue metadata may be used.', last_success_at: null, reliability: null }),
];
const changes = Object.fromEntries(sources.map((s) => [s.id, [{ id: 1, at: s.created_at, actor: 'sync', action: 'created', changes: {}, note: `registered from ${s.origin} (sample)` }]]));
changes['demo-sample-paywalled-paper'].unshift({ id: 2, at: ago(48), actor: 'Valon Hasanaj', action: 'edited', changes: { access: ['public', 'not_collected_paid'], enabled: [true, false] }, note: 'Sample: articles behind a paywall' });
const attempts = { 'demo-sample-dpa-news': [{ id: 1, kind: 'test', started_at: ago(30), ok: true, http_status: 200, ms: 312, actor: 'Demo editor' }] };

const DS = [
  ['incident-map', 1, 'AI Incident Map', 'database', 'in_development', true, { cases: 185, countries: 35, sources: 492 }, 'monthly', '/registry/incident-map/methodology/'],
  ['bias-registry', 2, 'aipolicy Bias Registry', 'registry_aggregate', 'in_development', true, { reports_in_public_statistics: null }, 'continuous', '/methodology/'],
  ['law-and-standards', 3, 'Global AI Law & Standards Database', 'database', 'in_development', true, { records: 366, jurisdictions: 115, institutions: 149 }, 'monthly', '/intelligence-hub/methodology/'],
  ['algorithm-register', 4, 'Global Algorithm Register', 'database', 'in_development', true, { systems: 9821, jurisdictions: 48, sources_listed: 77, sources_ingested: 36 }, 'monthly', '/intelligence-hub/algorithm-register/methodology/'],
  ['news', null, 'aipolicy News', 'publication', 'in_development', false, { articles: 0 }, 'daily', null],
  ['weekly', null, 'aipolicy Monthly', 'publication', 'in_development', false, { editions: 0 }, 'weekly', null],
  ['impact-assessments', 5, 'AI Impact Assessment Registry', 'observatory', 'in_development', true, { records: 0, countries: 0 }, null, null],
  ['evaluations', 7, 'AI System Evaluation & Audit Observatory', 'observatory', 'in_development', true, { records: 0, countries: 0 }, null, null],
  ['enforcement', 8, 'AI Regulatory Enforcement & Litigation Tracker', 'observatory', 'in_development', true, { records: 0, countries: 0 }, null, null],
  ['accountability', 9, 'AI Accountability & Remedy Observatory', 'observatory', 'in_development', true, { records: 0, countries: 0 }, null, null],
  ['governance-implementation', 10, 'AI Governance Implementation Observatory', 'observatory', 'in_development', true, { values: 0, jurisdictions: 0 }, null, null],
  ['standards-implementation', 11, 'Standards Implementation Tracker', 'observatory', 'in_development', true, { records: 0, countries: 0 }, null, null],
  // Phase 2 databases (7 Dec 2026); Where to turn and the Commitments Tracker are public since 8 Dec 2026 (owner decisions 7, 8)
  ['where-to-turn', 12, 'Where to turn', 'database', 'in_development', true, { routes: 0, jurisdictions: 0 }, 'monthly', '/where-to-turn/methodology/'],
  ['commitments-tracker', 13, 'Commitments Tracker', 'observatory', 'in_development', true, { promises: 0, organisations: 0 }, 'monthly', null],
  ['public-procurement', 14, 'Public AI Procurement Database', 'database', 'in_development', false, { records: 0, countries: 0 }, 'monthly', '/public-procurement/methodology/'],
].map(([id, number, name, kind, status, pub, records, frequency, methodology_url]) => [id, number, name, kind, status, pub,
  // sample figures only: each count is labelled "(sample)" so it is never read as the live figure
  records && Object.fromEntries(Object.entries(records).map(([k, v]) => [`${k} (sample)`, v])), frequency, methodology_url])
  .map(([id, number, name, kind, status, pub, records, frequency, methodology_url]) => ({ id, number, name: newName(id, name), short_name: null, kind, status, public: pub, aggregate_only: id === 'bias-registry',
  description: status === 'planned' ? 'Planned observatory (brief §4). Not listed publicly; no counts.' : 'Sample description for the demo build. The real panel shows the dataset’s published description.',
  coverage: null, update: { frequency, policy: null, next_update: frequency === 'monthly' ? new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() + 1, 1)).toISOString() : null },
  version: id === 'algorithm-register' ? '2026-11' : null, data_as_of: records ? ago(24 * 3) : null, records, record_unit: null, counted_at: new Date().toISOString(),
  ...(id === 'bias-registry' ? { records_withheld: { reason: 'below_publication_threshold', threshold: 50 } } : {}),
  licence: !['bias-registry', 'news', 'weekly'].includes(id) ? { id: 'CC-BY-4.0', name: 'Creative Commons Attribution 4.0 International', url: 'https://creativecommons.org/licenses/by/4.0/', scope: 'Sample scope note for the demo build.' } : null,
  citation: !['bias-registry', 'news', 'weekly'].includes(id) ? { text: `AIPolicy (2026). ${name}, data as of 2026-11-15. (sample citation for the demo build)`, version: null, data_as_of: null, accessed: null } : null,
  limitations: status === 'planned' ? ['Sample rule for the demo build.'] : ['Sample limitation for the demo build (sample figures, not live data).'],
  methodology_url, page_url: null, api_url: null, version_source: null, updated_at: ago(24), updated_by: 'migration' }));

const canEdit = (me, can, datasets) => me.role === 'admin' || (datasets.length > 0 && datasets.every((d) => AREA_OF[d] && can(AREA_OF[d])));
const editable = (origin) => [...(EDITABLE[origin] ?? EDITABLE.registry), ...ONLY.filter((f) => !(origin === 'algo_sources' && f === 'licence'))];

export function sourcesDemo({ method, p, seg, q, body, me, can, ok, bad, log }) {
  if (seg[0] === 'datasets') { if (!can('datasets')) return bad(403, 'not_allowed'); return ok({ items: DS }); }
  if (seg[0] !== 'sources') return null;
  if (!can('sources')) return bad(403, 'not_allowed');
  const id = seg[1] ? decodeURIComponent(seg[1]) : null;
  const find = () => sources.find((s) => s.id === id);
  if (!id && method === 'GET') {
    let list = sources.slice();
    const qq = (q.q ?? '').trim().toLowerCase();
    if (qq.length >= 2) list = list.filter((s) => `${s.name} ${s.id} ${s.institution ?? ''} ${s.website ?? ''}`.toLowerCase().includes(qq));
    if (q.dataset) list = list.filter((s) => s.datasets.includes(q.dataset));
    if (q.country) list = list.filter((s) => s.country === q.country);
    if (q.category) list = list.filter((s) => s.category === q.category);
    if (q.access === 'not_collected') list = list.filter((s) => !['public', 'free_registration'].includes(s.access)); else if (q.access) list = list.filter((s) => s.access === q.access);
    if (q.origin) list = list.filter((s) => s.origin === q.origin);
    if (q.enabled === '1') list = list.filter((s) => s.enabled); else if (q.enabled === '0') list = list.filter((s) => !s.enabled);
    if (q.tier) list = list.filter((s) => String(s.authority_tier) === q.tier);
    if (q.health === 'failing') list = list.filter((s) => s.enabled && s.last_error); if (q.health === 'never') list = list.filter((s) => s.enabled && !s.last_success_at); if (q.health === 'missing') list = list.filter((s) => s.legacy_missing_at);
    list.sort((a, b) => a.name.localeCompare(b.name));
    const count = (k) => sources.reduce((o, s) => ({ ...o, [s[k]]: (o[s[k]] ?? 0) + 1 }), {});
    return ok({ items: list.map((s) => ({ ...s, access_label: label(s.access), can_edit: canEdit(me, can, s.datasets) })), total: list.length, page: 1, pageSize: 50,
      facets: { origin: count('origin'), access: count('access'), category: count('category') },
      summary: { total: sources.length, enabled: sources.filter((s) => s.enabled).length, not_collected: sources.filter((s) => !['public', 'free_registration'].includes(s.access)).length,
        paid: sources.filter((s) => s.access === 'not_collected_paid').length, untrusted: sources.filter((s) => !s.trusted).length, missing: 0, failing: sources.filter((s) => s.enabled && s.last_error).length, last_sync: ago(0.5) } });
  }
  if (id === 'meta') return ok({ categories: CATEGORIES, connectors: CONNECTORS, access: ACCESS, tiers: TIERS, collection: COLLECTION, datasets: DATASETS, scale_mapping: [],
    raw_storage: { auto: 'Decided by the licence and terms fields (unknown: metadata and checksum only)', permitted: 'Copies permitted (the terms that allow it are recorded in the terms note)', metadata_only: 'Never keep a copy: metadata and checksum only' },
    configurable_connectors: ['rss', 'api_json', 'api_xml', 'csv', 'xlsx', 'json', 'xml', 'html_page', 'html_listing', 'pdf', 'pdf_index', 'sitemap', 'search_api'],
    can_add: DATASETS.filter((d) => canEdit(me, can, [d])), dataset_status: Object.fromEntries(DS.map((d) => [d.id, { kind: d.kind, status: d.status, public: d.public }])) });
  if (id === 'sync' && method === 'POST') { log('synchronised the source registry'); return ok({ stats: { created: 0, updated: 0, unchanged: sources.length, missing: 0, switched_off_by_access: 0 }, total: sources.length }); }
  if (!id && method === 'POST') {
    if (!body?.name || !body?.datasets?.length || !canEdit(me, can, body.datasets)) return bad(body?.name ? 403 : 400, body?.name ? 'not_allowed' : 'invalid');
    const nid = `demo-${String(body.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)}`;
    const collectable = !body.access || ['public', 'free_registration'].includes(body.access);
    const origin = collectable && body.datasets.every((d) => d === 'news' || d === 'law-and-standards') && ['rss', 'html_listing', 'sitemap', 'pdf_index'].includes(body.connector) ? 'news_sources'
      : collectable && body.datasets.length === 1 && body.datasets[0] === 'incident-map' && ['rss', 'html_listing'].includes(body.connector) ? 'im_feeds' : 'registry';
    sources.push(row({ ...body, id: nid, origin, enabled: origin !== 'registry', collection: origin === 'registry' ? 'none' : 'automatic', authority_tier: body.authority_tier ?? 1, authority_basis: `category:${body.category}`,
      access: body.access ?? 'public', managed_in_registry: true, last_success_at: null, last_attempt_at: null, reliability: null, created_at: new Date().toISOString() }));
    changes[nid] = [{ id: 1, at: new Date().toISOString(), actor: me.name, action: 'created', changes: {}, note: body.reason ?? null }];
    log('added a source to the source registry', body.name);
    return ok({ id: nid, origin, enabled: origin !== 'registry' }, 201);
  }
  const s = find();
  if (!s) return bad(404, 'not_found');
  if (!seg[2] && method === 'GET') return ok({ source: { ...s, access_label: label(s.access), editable: editable(s.origin) }, changes: changes[s.id] ?? [], attempts: attempts[s.id] ?? [], collector: [], members: s.members ? [{ id: 'policy-search-fr', name: 'Policy search — France', country: 'FR', active: true, last_success_at: ago(3) }] : [], can_edit: canEdit(me, can, s.datasets) });
  if (!canEdit(me, can, s.datasets)) return bad(403, 'not_allowed');
  if (!seg[2] && method === 'PUT') {
    const allowed = new Set(editable(s.origin));
    const diff = {};
    for (const [k, v] of Object.entries(body ?? {})) { if (k === 'reason') continue; if (!allowed.has(k) && JSON.stringify(s[k]) !== JSON.stringify(v)) return bad(400, 'read_only_fields'); if (JSON.stringify(s[k]) !== JSON.stringify(v)) diff[k] = [s[k], v]; }
    for (const [k, [, v]] of Object.entries(diff)) s[k] = v;
    if (diff.authority_tier) s.authority_basis = 'manual';
    if (!['public', 'free_registration'].includes(s.access) && s.enabled) { s.enabled = false; diff.enabled = [true, false]; }
    if (Object.keys(diff).length) { (changes[s.id] ??= []).unshift({ id: Date.now(), at: new Date().toISOString(), actor: me.name, action: 'edited', changes: diff, note: body?.reason ?? null }); log('edited a source in the source registry', s.id); }
    return ok({ ok: true, changes: diff });
  }
  if (seg[2] === 'enable' && method === 'POST') {
    if (body?.enabled && !['public', 'free_registration'].includes(s.access)) return bad(400, 'not_collectable', { message: `${label(s.access)}: this source may not be collected.` });
    if (body?.enabled && (s.origin === 'registry' || s.origin === 'code' || s.connector === 'manual')) return bad(400, 'no_collector', { message: 'No collector reads this source yet.' });
    s.enabled = !!body?.enabled;
    (changes[s.id] ??= []).unshift({ id: Date.now(), at: new Date().toISOString(), actor: me.name, action: s.enabled ? 'enabled' : 'disabled', changes: { enabled: [!s.enabled, s.enabled] }, note: body?.reason ?? null });
    log(s.enabled ? 'switched on a source in the source registry' : 'switched off a source in the source registry', s.id);
    return ok({ ok: true, changed: true });
  }
  if (seg[2] === 'collect' && method === 'POST') {
    if (!['public', 'free_registration'].includes(s.access)) return bad(400, 'not_collectable', { message: 'Not collected: only free public sources are collected.' });
    (attempts[s.id] ??= []).unshift({ id: Date.now(), kind: 'collection', started_at: new Date().toISOString(), ok: true, http_status: 200, ms: 640, actor: me.name });
    log('queued a collection of a source', s.id);
    return ok({ queued: true, job_id: Date.now(), status: 'queued', connector: { id: 'generic-rss', label: 'Sample connector (the demo build fetches nothing)', family: 'feed' } });
  }
  if (seg[2] === 'test' && method === 'POST') {
    if (['not_collected_paid', 'not_collected_login', 'not_collected_robots', 'not_collected_terms'].includes(s.access)) return bad(400, 'not_collectable', { message: 'This source may not be fetched automatically; the test is not run.' });
    const r = { ok: true, http_status: 200, error_class: null, message: 'Sample result: the demo build does not fetch anything.', content_type: 'application/rss+xml', bytes: 18234, robots: 'allowed', url: s.feed_url ?? s.api_url ?? s.data_url ?? s.website, ms: 280 };
    (attempts[s.id] ??= []).unshift({ id: Date.now(), kind: 'test', started_at: new Date().toISOString(), ok: true, http_status: 200, ms: 280, actor: me.name });
    log('tested the connectivity of a source', s.id);
    return ok(r);
  }
  return bad(404, 'not_found');
}
