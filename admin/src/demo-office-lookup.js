// Demo backend for "Look up a public office" and chart embeds (Monday prompt of 7 Dec 2026, Phase 9): SAMPLE DATA ONLY,
// marked demo. Every office, address and site below is invented (names end in "(sample)", addresses on example.org);
// nothing is fetched, saved or sent, and reloading resets everything. Real data comes from npm run office-lookup build.
const day = (d) => { const t = new Date(); t.setDate(t.getDate() - d); return t.toISOString(); };
const B = (id, o) => ({ id, level: 'national', region: null, abbreviations: [], parent: null, website: null, contact_page: null, systems: 1, withdrawn: 0, link_status: 'not_checked', gone_at: null, forms: 1, names: [o.name], edited: {}, built_at: day(2), created_at: day(30), ...o });
const BODIES = [
  B('PO-00000SA001', { jurisdiction: 'FR', name: 'Sample ministry of labour (sample)', abbreviations: ['SML'], website: 'https://labour-fr.example.org', link_status: 'ok', systems: 3, forms: 2, names: ['Sample ministry of labour (sample)', 'Sample Ministère du travail (sample)'] }),
  B('PO-00000SA002', { jurisdiction: 'NL', level: 'local', region: 'NL-NH', name: 'Sample municipality (sample)', systems: 5, withdrawn: 1 }),
  B('PO-00000SA003', { jurisdiction: 'CH', level: 'regional', region: 'CH-ZH', name: 'Sample cantonal tax office (sample)', website: 'https://tax-zh.example.org', link_status: 'broken' }),
];
const MERGES = [
  { id: 1, jurisdiction: 'FR', body_id: 'PO-00000SA001', variant_a: 'Sample Ministère du travail (sample)', variant_b: 'Sample Ministere du Travail (sample)', kind: 'auto_same_norm', status: 'unchecked', checked_by: null, checked_at: null, note: null },
  { id: 2, jurisdiction: 'NL', body_id: 'PO-00000SA002', variant_a: 'Sample municipality (sample)', variant_b: 'Sample municipalty (sample)', kind: 'proposed', status: 'unchecked', checked_by: null, checked_at: null, note: null },
];
const COVERAGE = [
  { jurisdiction: 'CH', country_name: 'Switzerland (sample)', levels: ['national', 'regional'], sources: [], note: 'Sample note: the federal and cantonal registers are covered (sample).', checks: [], updated_at: day(2), updated_by: 'system' },
  { jurisdiction: 'FR', country_name: 'France (sample)', levels: ['national'], sources: [], note: null, checks: [], updated_at: day(2), updated_by: 'system' },
];
const TEMPLATES = [
  { id: 'eu-gdpr', jurisdictions: ['EU'], levels: [], regions: [], law: 'Sample regulation (sample)', articles: 'Art. 15 (sample)', law_url: 'https://law.example.org', version_date: null, check_law: null, check_translation: null, status: 'offline', status_reason: 'Waiting for Fable\'s checks (sample)', updated_at: day(1), sentences: 9, languages: 'en' },
];
const LOADS = [{ chart_id: 'ot.algorithm-register.systems.b', host: 'news.example.org', month: new Date().toISOString().slice(0, 7), n: 42 }];
// met: the REAL on/off state of the public tool (website switch files, read when the demo was built); the figures are samples
const status = () => ({ met: typeof __PUBLIC_SWITCHES__ !== 'undefined' && (__PUBLIC_SWITCHES__ ?? []).find((x) => x.key === 'officeLookup')?.on === true, sample: true, countries: [{ code: 'FR', name: 'France (sample)', offices: 1, routes: 2 }], offices_countries: 3, route_countries: 1,
  merges: { automatic: 1, unchecked: MERGES.filter((m) => m.kind === 'auto_same_norm' && m.status === 'unchecked').length, checked: 0, wrong: 0, error_rate: null, ok: false }, threshold: { countries: 10, mergeErrorRate: 0.02 } });

export function officeLookupDemo({ method, seg, q, body, can, ok, bad, log }) {
  if (seg[0] !== 'office-lookup') return null;
  if (!can('hub')) return bad(403, 'not_allowed');
  if (method === 'GET' && !seg[1]) return ok({ status: status(), counts: { offices: BODIES.length, gone: 0, countries: 3, proposals: 1, broken_links: 1, built_at: day(2) }, coverage: COVERAGE, templates: TEMPLATES });
  if (method === 'POST' && seg[1] === 'build') { log('rebuilt the office index (sample)'); return ok({ bodies: BODIES.length, added: 0, gone: 0, returned: 0, auto_merges: 1, auto_unchecked: 1, proposals: 1, countries: 3 }); }
  if (method === 'GET' && seg[1] === 'bodies' && !seg[2]) {
    const s = (q?.q ?? '').toLowerCase(), c = q?.country ?? '';
    const items = BODIES.filter((b) => (!c || b.jurisdiction === c) && (!s || b.name.toLowerCase().includes(s) || b.abbreviations.some((a) => a.toLowerCase().includes(s))));
    return ok({ items, total: items.length, page: 1 });
  }
  if (seg[1] === 'bodies' && seg[2]) {
    const b = BODIES.find((x) => x.id === seg[2]);
    if (!b) return bad(404, 'not_found');
    if (method === 'GET') return ok({ body: b, aliases: b.names.map((alias) => ({ alias, kind: 'name' })), changes: [], merges: MERGES.filter((m) => m.body_id === b.id) });
    if (method === 'PATCH') { const { note, ...f } = body ?? {}; Object.assign(b, f); log('edited an office (sample)', b.id); return ok({ ok: true }); }
  }
  if (method === 'GET' && seg[1] === 'merges') { const st = q?.status; return ok({ items: MERGES.filter((m) => !st || m.status === st) }); }
  if (method === 'POST' && seg[1] === 'merges' && seg[2]) { const m = MERGES.find((x) => String(x.id) === seg[2]); if (!m) return bad(404, 'not_found'); Object.assign(m, { status: body?.status, checked_by: 'you (demo)', checked_at: new Date().toISOString() }); log('checked a name merge (sample)'); return ok({ ok: true, note: null }); }
  if (method === 'PUT' && seg[1] === 'coverage' && seg[2]) { const r = COVERAGE.find((x) => x.jurisdiction === seg[2]); if (!r) return bad(404, 'not_found'); Object.assign(r, body ?? {}); log('edited a coverage note (sample)', seg[2]); return ok({ ok: true }); }
  if (method === 'POST' && seg[1] === 'templates' && seg[3] === 'offline') return ok({ ok: true });
  if (method === 'GET' && seg[1] === 'embeds') return ok({ items: LOADS });
  return bad(404, 'not_found');
}
