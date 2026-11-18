// Demo backend for Sources & datasets → Suggested sources (M4.10) and Coverage (M4.11).
// SAMPLE DATA ONLY: every suggestion is invented ("Sample …" on example.org addresses), every coverage figure is a sample
// figure for the demo build, and nothing is fetched, registered or computed. Real data come from
// GET /admin/api/sources/suggestions and /admin/api/coverage.

const ago = (h) => new Date(Date.now() - h * 3600e3).toISOString();
const METHODS = { hub_link: 'Official site linked from a page the Hub crawler read', hub_wikidata: 'Country institution, press or AI organisation found on Wikidata', hub_press: "Outlet that keeps appearing in a country's press-search results",
  news_discovery: 'Domain that keeps reporting assessed news stories', document_link: 'Address named in a document collected from an official source', rss_autodiscovery: 'Feed declared by a site (<link rel="alternate">)',
  sitemap: 'Sitemap declared in robots.txt or at /sitemap.xml', url_pattern: 'Publication page found by fixed URL and link-text patterns', open_data_catalogue: 'Dataset found in a free open-data catalogue (CKAN or Socrata)', manual: 'Added by a person' };
const KINDS = { website: 'Website', feed: 'RSS or Atom feed', sitemap: 'Sitemap', publication_page: 'Publication page', dataset: 'Dataset', api: 'API', catalogue: 'Open-data catalogue' };
const CATEGORIES = { government: 'Government or ministry', regulator: 'Regulator or supervisory authority', parliament: 'Parliament', court: 'Court or tribunal', gazette: 'Official journal or gazette', register: 'Official register or inventory',
  procurement_portal: 'Procurement portal', standards_body: 'Standards body', igo: 'Intergovernmental organisation', research: 'Research institution or academic', civil_society: 'Civil society organisation', media: 'News media', other: 'Other' };
const DATASETS = ['news', 'law-and-standards', 'algorithm-register', 'incident-map', 'bias-registry', 'impact-assessments', 'procurement', 'evaluations', 'enforcement', 'accountability', 'governance-implementation', 'standards-implementation'];

const sg = (o) => ({ kind: 'website', connector: null, feed_url: null, data_url: null, api_url: null, jurisdiction: o.country ?? null, languages: [], official: true, official_basis: 'host:.gov', rules: [], seen: 1,
  robots_status: 'not_checked', robots_checked_at: null, terms_url: null, terms_note: null, licence: null, licence_basis: null, access: 'public', free_public: 'unknown', free_public_basis: 'not probed yet', probe_status: 'not_probed', probe_error: null,
  matched_source_id: null, matched_source_name: null, match_kind: null, status: 'pending', decided_by: null, decided_at: null, decision_note: null, source_id: null, origin_refs: [], first_seen_at: ago(72), last_seen_at: ago(5), country_name: null, ...o });
const suggestions = [
  sg({ id: 101, url: 'https://register.example.org/algorithms', domain: 'register.example.org', name: 'Sample municipal algorithm register (demo)', kind: 'publication_page', country: 'NL', country_name: 'Netherlands', category: 'register', datasets: ['algorithm-register'],
    found_by: ['document_link'], rules: ['register:algorithm:path'], seen: 2, evidence: [{ method: 'document_link', rule: 'register:algorithm:path', found_on: 'https://gov.example.org/letter.pdf', text: 'Sample: all systems are listed in the algorithm register at https://register.example.org/algorithms', detail: 'named in "Sample letter to parliament"', at: ago(5) }] }),
  sg({ id: 102, url: 'https://dpa.example.org/rss.xml', domain: 'dpa.example.org', name: 'Sample data protection authority: press releases (demo)', kind: 'feed', connector: 'rss', country: 'DE', country_name: 'Germany', category: 'regulator', datasets: ['enforcement', 'law-and-standards'],
    found_by: ['rss_autodiscovery'], rules: ['html:link-rel-alternate'], robots_status: 'allowed', robots_checked_at: ago(6), free_public: 'yes', free_public_basis: 'HTTP 200 without sign-in or paywall signs', probe_status: 'probed',
    matched_source_id: 'demo-sample-dpa-news', matched_source_name: 'Sample data protection authority: news (demo)', match_kind: 'same_site', evidence: [{ method: 'rss_autodiscovery', rule: 'html:link-rel-alternate', found_on: 'https://dpa.example.org/', text: 'Sample press releases', detail: '<link rel="alternate" type="application/rss+xml"> in the page head', at: ago(6) }] }),
  sg({ id: 103, url: 'https://data.example.org/dataset/ai-inventory', domain: 'data.example.org', name: 'Sample AI use case inventory (Sample agency) (demo)', kind: 'dataset', connector: 'csv', data_url: 'https://data.example.org/files/ai-inventory.csv', country: 'US', country_name: 'United States',
    category: 'register', datasets: ['algorithm-register'], found_by: ['open_data_catalogue'], rules: ['ckan:sample:"AI inventory"'], licence: 'CC0-1.0', licence_basis: 'catalogue metadata: CC0-1.0', free_public: 'yes', free_public_basis: 'listed in a free public open-data catalogue',
    evidence: [{ method: 'open_data_catalogue', rule: 'ckan:sample:"AI inventory"', found_on: 'https://data.example.org/api/3/action/package_search?q=%22AI%20inventory%22', text: 'Sample AI use case inventory', detail: 'Sample CKAN catalogue', at: ago(30) }] }),
  sg({ id: 104, url: 'https://tenders.example.org/', domain: 'tenders.example.org', name: 'Sample national tender portal (demo)', country: 'IE', country_name: 'Ireland', category: 'procurement_portal', datasets: ['procurement'], found_by: ['document_link', 'hub_link'],
    rules: ['procurement:portal:host', 'official_host_link'], seen: 3, robots_status: 'allowed', robots_checked_at: ago(10), terms_url: 'https://tenders.example.org/legal', licence: 'CC-BY-4.0', licence_basis: 'text:"CC BY 4.0" on https://tenders.example.org/legal', free_public: 'yes', free_public_basis: 'HTTP 200 without sign-in or paywall signs', probe_status: 'probed',
    evidence: [{ method: 'hub_link', rule: 'official_host_link', found_on: 'https://ministry.example.org/news/1', text: 'Sample tender portal', detail: 'linked from Sample ministry (demo)', at: ago(10) }] }),
  sg({ id: 105, url: 'https://paper.example.org/', domain: 'paper.example.org', name: 'Sample newspaper (demo)', official: false, official_basis: null, country: 'FR', country_name: 'France', category: 'media', datasets: ['news'], found_by: ['news_discovery'], rules: ['news:assessed_stories'],
    robots_status: 'allowed', free_public: 'no', access: 'not_collected_paid', free_public_basis: 'paywall phrases on the page', probe_status: 'probed', evidence: [{ method: 'news_discovery', rule: 'news:assessed_stories', found_on: null, text: 'paper.example.org', detail: 'Sample: reported 4 assessed stories in 30 days', at: ago(20) }] }),
  sg({ id: 90, url: 'https://shop.example.org/', domain: 'shop.example.org', name: 'Sample shop (demo)', official: false, category: null, datasets: [], found_by: ['manual'], status: 'rejected', decided_by: 'Valon Hasanaj', decided_at: ago(40), decision_note: 'Sample: out of scope', evidence: [] }),
];

// ------------------------------------------------------------------ coverage (sample figures)
const DS = [
  { id: 'incident-map', name: 'Global AI Incident Map', short_name: 'Incident Map', status: 'in_development' }, { id: 'bias-registry', name: 'Anonymous AI Bias Registry', short_name: 'Bias Registry', status: 'in_development' },
  { id: 'law-and-standards', name: 'Global AI Law & Standards Database', short_name: 'Law & Standards', status: 'in_development' }, { id: 'algorithm-register', name: 'Global Algorithm Register', short_name: 'Algorithm Register', status: 'in_development' },
  { id: 'impact-assessments', name: 'AI Impact Assessment Registry', short_name: 'Impact Assessments', status: 'planned' }, { id: 'procurement', name: 'AI Procurement & Vendor Database', short_name: 'Procurement', status: 'planned' },
  { id: 'evaluations', name: 'AI System Evaluation & Audit Observatory', short_name: 'Evaluations', status: 'planned' }, { id: 'enforcement', name: 'AI Regulatory Enforcement & Litigation Tracker', short_name: 'Enforcement', status: 'in_development' },
  { id: 'accountability', name: 'AI Accountability & Remedy Observatory', short_name: 'Accountability', status: 'planned' }, { id: 'governance-implementation', name: 'AI Governance Implementation Observatory', short_name: 'Governance', status: 'planned' },
  { id: 'standards-implementation', name: 'Standards Implementation Tracker', short_name: 'Standards', status: 'planned' },
];
const J = [['EU', 'European Union (sample)', 'supranational', 'Europe'], ['DE', 'Sample country A', 'country', 'Europe'], ['NL', 'Sample country B', 'country', 'Europe'], ['BR', 'Sample country C', 'country', 'Americas'], ['KE', 'Sample country D', 'country', 'Africa'], ['JP', 'Sample country E', 'country', 'Asia']];
const seedN = (s) => { let x = 0; for (const c of s) x = (x * 31 + c.charCodeAt(0)) % 997; return x; };
const sampleCell = (j, d) => {
  const planned = DS.find((x) => x.id === d).status === 'planned';
  const r = planned ? 0 : seedN(j + d) % 40;
  const records = r < 12 ? 0 : r;
  return { records, published: Math.floor(records / 2), extracted: records, awaiting: records ? 2 : 0, sources: planned ? 0 : seedN(d + j) % 5, official: planned ? 0 : seedN(d + j) % 3, collected_sources: planned ? 0 : seedN(j) % 2,
    success_recorded: 0, suggested: d === 'algorithm-register' && j === 'NL' ? 1 : 0, primary: !planned && records > 20, suppressed: d === 'bias-registry' && records > 0 && records < 10, last: records ? ago(30) : null,
    label: d === 'bias-registry' && records > 0 && records < 10 ? 'fewer than 10 (withheld)' : records === 0 ? 'no records collected yet' : null };
};
const run = { id: 7, started_at: ago(3), finished_at: ago(3), run_by: 'coverage', ok: true, error: null, stats: { sample: true } };
const reportOf = (d) => {
  const cells = J.map(([j]) => sampleCell(j, d.id));
  const sum = (k) => cells.reduce((a, c) => a + (c[k] ?? 0), 0);
  const covered = cells.filter((c) => c.records > 0).length;
  return { dataset: d.id, name: `${d.name} (sample figures)`, status: d.status, sources_identified: sum('sources') + sum('suggested'), sources_suggested: sum('suggested'), sources_registered: sum('sources'), sources_official: sum('official'),
    sources_collected: sum('collected_sources'), sources_success_recorded: 0, sources_not_collected: 0, sources_paid: 0, sources_without_country: 0, languages: ['de', 'en', 'nl'],
    candidates: d.id === 'algorithm-register' || d.id === 'bias-registry' ? null : 1, records_collected: sum('records'), extracted: sum('extracted'), valid: d.id === 'bias-registry' ? null : sum('extracted'),
    verified: sum('records') ? { source_authority: Math.floor(sum('records') / 3), human_review: 1 } : {}, verified_human: d.id === 'bias-registry' ? null : 1, published: d.id === 'bias-registry' ? null : sum('published'),
    awaiting_review: d.id === 'algorithm-register' ? null : sum('awaiting'), rejected: 0, unresolved_duplicates: d.id === 'incident-map' || d.id === 'algorithm-register' ? 1 : null, records_without_jurisdiction: 0,
    countries_listed: J.length, countries_covered: covered, countries_with_primary_source_coverage: cells.filter((c) => c.primary).length, countries_no_records_yet: J.length - covered, subnational_units_covered: d.id === 'algorithm-register' ? 2 : 0,
    last_collection_at: sum('records') ? ago(30) : null,
    known_gaps: [...(d.status === 'planned' ? ['Planned observatory: no records collected yet (no schema or collection built).'] : []), `${J.length - covered} of ${J.length} jurisdictions in the sample list: no records collected yet (this is not evidence of no activity).`, 'Sample figures for the demo build.'],
    limitations: null };
};
const limits = new Map();

export function coverageDemo({ method, p, seg, q, body, can, ok, bad, log, file }) {
  // ---- suggested sources
  if (seg[0] === 'sources' && seg[1] === 'suggestions') {
    if (!can('sources')) return bad(403, 'not_allowed');
    const decide = can('coverage');   // administrators (the same people as the coverage area in this demo)
    const id = seg[2] && /^\d+$/.test(seg[2]) ? Number(seg[2]) : null;
    if (seg[2] === 'meta') return ok({ methods: METHODS, kinds: KINDS, categories: CATEGORIES, connectors: { rss: 'RSS or Atom feed', csv: 'CSV file', html_listing: 'Web page listing', sitemap: 'Sitemap' }, datasets: DATASETS,
      catalogues: [{ id: 'sample', name: 'Sample CKAN catalogue', kind: 'ckan' }], catalogue_queries: [], settings: { network: true, probe_limit: 40, probe_every_days: 30, catalogues_every_days: 7 }, can_decide: decide });
    if (seg[2] === 'run' && method === 'POST') { if (!decide) return bad(403, 'not_allowed'); log('ran the offline source discovery steps'); return ok({ created: 0, pending: suggestions.filter((s) => s.status === 'pending').length, sample: true }); }
    if (!seg[2] && method === 'GET') {
      let list = suggestions.filter((s) => s.status === (q.status || 'pending'));
      if (q.method) list = list.filter((s) => s.found_by.includes(q.method));
      if (q.kind) list = list.filter((s) => s.kind === q.kind);
      if (q.dataset) list = list.filter((s) => s.datasets.includes(q.dataset));
      if (q.free) list = list.filter((s) => s.free_public === q.free);
      if (q.official) list = list.filter((s) => !!s.official === (q.official === 'yes'));
      if (q.q && q.q.length >= 2) list = list.filter((s) => `${s.url} ${s.name}`.toLowerCase().includes(q.q.toLowerCase()));
      const counts = suggestions.reduce((a, s) => ({ ...a, [s.status]: (a[s.status] ?? 0) + 1 }), {});
      return ok({ items: list, total: list.length, page: 1, pageSize: 50, counts, by_method: [], can_decide: decide });
    }
    if (!seg[2] && method === 'POST') {
      if (!body?.url || !/^https?:\/\//.test(body.url)) return bad(400, 'invalid');
      const s = sg({ id: Math.max(...suggestions.map((x) => x.id)) + 1, url: body.url, domain: new URL(body.url).hostname, name: body.name ?? null, country: body.country ?? null, category: null, datasets: [], found_by: ['manual'], official: false,
        evidence: [{ method: 'manual', rule: 'person', found_on: null, text: body.name ?? null, detail: 'Sample: added in the demo', at: new Date().toISOString() }] });
      suggestions.unshift(s); log('suggested a source by hand', body.url); return ok({ id: s.id, created: true }, 201);
    }
    const s = suggestions.find((x) => x.id === id);
    if (!s) return bad(404, 'not_found');
    if (!seg[3] && method === 'GET') return ok({ suggestion: s, merge_candidates: s.matched_source_id ? [{ id: s.matched_source_id, name: s.matched_source_name, enabled: true, trusted: true }] : [], source: s.source_id ? { id: s.source_id, name: s.name, enabled: false, trusted: true } : null, can_decide: decide });
    if (method === 'POST' && ['accept', 'reject', 'merge'].includes(seg[3])) {
      if (!decide) return bad(403, 'not_allowed');
      if (s.status !== 'pending') return bad(409, 'already_decided');
      if (seg[3] === 'reject' && !(body?.note?.trim().length >= 3)) return bad(400, 'reason_required');
      s.status = seg[3] === 'accept' ? 'accepted' : seg[3] === 'reject' ? 'rejected' : 'merged';
      s.decided_by = 'Valon Hasanaj'; s.decided_at = new Date().toISOString(); s.decision_note = body?.note ?? null;
      s.source_id = seg[3] === 'merge' ? body?.source_id ?? s.matched_source_id : seg[3] === 'accept' ? `demo-accepted-${s.id}` : null;
      log(seg[3] === 'accept' ? 'accepted a suggested source (registered, switched off)' : seg[3] === 'reject' ? 'rejected a suggested source' : 'merged a suggested source into an existing source', String(s.id));
      return ok(seg[3] === 'merge' ? { source_id: s.source_id, filled: ['feed_url'] } : seg[3] === 'accept' ? { source_id: s.source_id, enabled: false } : { ok: true });
    }
    return bad(404, 'not_found');
  }
  // ---- coverage
  if (seg[0] !== 'coverage') return null;
  if (!can('coverage')) return bad(403, 'not_allowed');
  if (!seg[1] && method === 'GET') {
    let rows = J.map(([code, name, kind, region]) => ({ code, name, kind, country: null, region, subregion: region, subnational_units: code === 'NL' ? 2 : 0, cells: Object.fromEntries(DS.map((d) => [d.id, sampleCell(code, d.id)])) }));
    if (q.kind === 'subnational') rows = [{ code: 'NL:Sample town A', name: 'Sample town A', kind: 'subnational', country: 'NL', region: 'Europe', subnational_units: 0, cells: { 'algorithm-register': sampleCell('NLa', 'algorithm-register') } }];
    if (q.region) rows = rows.filter((r) => r.region === q.region);
    if (q.q) rows = rows.filter((r) => `${r.name} ${r.code}`.toLowerCase().includes(q.q.toLowerCase()));
    const dsf = (r, f) => Object.entries(r.cells).filter(([d]) => !q.dataset || d === q.dataset).map(([, c]) => c).some(f);
    if (q.show === 'with_records') rows = rows.filter((r) => dsf(r, (c) => c.records > 0));
    if (q.show === 'no_records') rows = rows.filter((r) => !dsf(r, (c) => c.records > 0));
    if (q.show === 'no_primary') rows = rows.filter((r) => !dsf(r, (c) => c.primary));
    return ok({ run, last_attempt: run, datasets: DS.map((d) => ({ ...d, name: `${d.name} (sample)` })), regions: ['Africa', 'Americas', 'Asia', 'Europe'], rows, total: rows.length, no_records_label: 'no records collected yet' });
  }
  if (seg[1] === 'cell') {
    const jj = J.find(([c]) => c === q.j) ?? ['NL:Sample town A', 'Sample town A', 'subnational'];
    const d = DS.find((x) => x.id === q.dataset);
    if (!d) return bad(404, 'not_found');
    const c = sampleCell(jj[0], d.id);
    return ok({ jurisdiction: { code: jj[0], name: jj[1], kind: jj[2] }, dataset: { id: d.id, name: `${d.name} (sample)`, status: d.status },
      cell: { sources_identified: c.sources + c.suggested, sources_suggested: c.suggested, sources_registered: c.sources, sources_official: c.official, sources_collected: c.collected_sources, sources_not_collected: 0, sources_paid: 0, languages: ['en'],
        records_collected: c.records, candidates: 0, extracted: c.records, valid: c.records, published: c.published, awaiting_review: c.awaiting, rejected: 0, unresolved_duplicates: null, verified: c.records ? { source_authority: 1 } : {},
        primary_source_coverage: c.primary, primary_source_records: c.primary ? 1 : 0, last_collection_at: c.last, label: c.label, suppressed: c.suppressed },
      sources: c.sources ? [{ id: 'demo-sample-dpa-news', name: 'Sample data protection authority: news (demo)', official: true, access: 'public', enabled: true, last_ok_attempt: ago(30) }] : [],
      suggestions: c.suggested ? [{ id: 101, name: 'Sample municipal algorithm register (demo)' }] : [], subnational_units: jj[0] === 'NL' ? [{ code: 'NL:Sample town A', name: 'Sample town A', records_collected: 12 }, { code: 'NL:Sample town B', name: 'Sample town B', records_collected: 0 }] : [],
      limitations: limits.has(`${jj[0]}|${d.id}`) ? [{ dataset: d.id, text: limits.get(`${jj[0]}|${d.id}`), updated_by: 'Valon Hasanaj', updated_at: new Date().toISOString() }] : [] });
  }
  if (seg[1] === 'report') return ok({ run, last_attempt: run, day: run.finished_at.slice(0, 10), datasets: DS.map((d) => ({ ...reportOf(d), limitations: limits.get(`*|${d.id}`) ?? null })), history: [] });
  if (seg[1] === 'limitations' && method === 'PUT') { const k = `${body.jurisdiction}|${body.dataset}`; if (body.text?.trim()) limits.set(k, body.text.trim()); else limits.delete(k); log('edited a coverage limitation note', k); return ok({ ok: true, removed: !body.text?.trim() }); }
  if (seg[1] === 'run' && method === 'POST') { log('computed the coverage matrix (sample)'); return ok({ run_id: run.id, cells: J.length * DS.length, sample: true }); }
  if (seg[1] === 'export.csv' || seg[1] === 'export.xlsx') {
    const lines = ['Dataset id,Dataset,Status,Records collected,Published,Countries covered', ...DS.map((d) => { const r = reportOf(d); return [d.id, `"${r.name}"`, d.status, r.records_collected, r.published ?? 'not applicable', r.countries_covered].join(','); })];
    log('downloaded the coverage report (sample)');
    return file({ blob: new Blob(['SAMPLE DATA (demo build)\r\n' + lines.join('\r\n') + '\r\n'], { type: 'text/csv' }), name: `aipolicy-coverage-demo.csv` });
  }
  return bad(404, 'not_found');
}
