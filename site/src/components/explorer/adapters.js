// The full explorer's adapters (owner, 2 Dec 2026): one per kind of database, each turning the explorer's state into the
// database's own public API calls and its answers into one shape. Nothing here holds data: every record, count and label
// comes from the public API when the explorer opens.
//
// The shape every adapter returns from init():
//   { id, name, base (the page), recordHref(id) | null, facets: [{ name, label, multi }], years: bool,
//     sorts: [{ key, label }] (key "-x" = descending where the API takes a direction), defaultSort,
//     columns: [{ key, label, get(r, L), sort?, main?, show? (default visible) }], map: bool, chart: bool,
//     list(state) → Promise<{ items, total, facets: { name: [{ code, label, n }] } }>,
//     detail(id, row) → Promise<{ title, summary, chips, fields: [[label, value]], sources, related }>,
//     exportUrl(fmt, state) → url | null, exportLocal(fmt, state) → Promise<{ name, body, type }> | null,
//     empty(r) → bool (a row not yet assessed or checked: "Show what exists first", owner, 2 Dec 2026),
//     note: text | null }
// Large databases are paged by the API; small ones (≤ a few hundred rows: governance observations, provisions, duties)
// are read once and filtered here.
import { obsHref } from '../../lib/obs-address.js';   // Phase 1 regrouping: new observatory addresses
import { API_BASE, apiEnabled } from '../../lib/api.js';
import { getJson, fmtDate, W as DV } from '../dbviz/lib.js';
import X from '../../content/explorer.json';
import SD from '../../content/state-duties.json';
import { hasNotYet } from './ids.js';
export { hasNotYet };

const C = X.columns;
const enc = encodeURIComponent;
const csvGuard = (v) => (typeof v === 'string' && /^[=+\-@\t\r]/.test(v) && !/^[+-]?[\d.,]+$/.test(v) ? `'${v}` : v);
const csvCell = (v) => { let s = v == null ? '' : Array.isArray(v) ? v.join('; ') : typeof v === 'object' ? JSON.stringify(v) : String(v); s = csvGuard(s); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export const toCsv = (cols, rows) => '﻿' + [cols.map((c) => csvCell(c.label ?? c.key)).join(','), ...rows.map((r) => cols.map((c) => csvCell(c.value(r))).join(','))].join('\r\n') + '\r\n';
const human = (k) => String(k).replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
const yearOf = (d) => { const m = /^(\d{4})/.exec(String(d ?? '')); return m ? m[1] : null; };
const pageOfDataset = { enforcement: '/enforcement/record/?id=', evaluations: '/evaluations/record/?id=', 'impact-assessments': '/impact-assessments/record/?id=',
  'standards-implementation': '/standards-implementation/record/?id=', accountability: '/accountability/record/?id=', 'law-and-standards': '/intelligence-hub/record/?id=',
  'incident-map': '/registry/incident-map/case/?id=', 'algorithm-register': '/intelligence-hub/algorithm-register/system/?id=', 'research-publications': null };
const relatedOf = (type, id) => getJson(`/v1/intelligence/related/${type}/${enc(id)}`).then((d) => (d.links ?? []).map((l) => ({ title: l.record?.title, href: l.record?.url, note: l.relation_label }))).catch(() => []);
/** The query string of the explorer's filters for an API that takes them as plain parameters. */
function filterParams(state, adapter, { multiJoin = ',', yearKeys = ['year_from', 'year_to'] } = {}) {
  const p = new URLSearchParams();
  if (state.q && state.q.trim().length >= 2) p.set('q', state.q.trim());
  for (const f of adapter.facets) { const v = state.f?.[f.name]; if (v?.length) p.set(f.param ?? f.name, f.multi ? v.join(multiJoin) : v[0]); }
  if (adapter.years && state.y1) p.set(yearKeys[0], state.y1);
  if (adapter.years && state.y2) p.set(yearKeys[1], state.y2);
  return p;
}
// A facet value without a code (the Register's "keyword-rule code not yet checked by a person") gets the code 'null', which
// the adapters leave out; before, it became 'undefined' and showed as a filter that returned nothing (final review 8 Dec 2026).
const facetList = (arr) => (arr ?? []).map((x) => { const code = String(x.code ?? x.value ?? 'null'); return { code, label: x.label ?? code, n: x.n }; });

// ---------------------------------------------------------------- observatory-scaffold databases (/v1/<dataset>)
// Phase 1 regrouping (7 Dec 2026): databases whose page moved into a merged database; their record pages keep the old address.
const MOVED_HOME = { 'standards-implementation': '/rules-in-practice/standards/', 'impact-assessments': '/intelligence-hub/algorithm-register/impact-assessments/', 'research-publications': '/research/library/publications/' };
function scaffold(dataset, opt = {}) {
  const api = `/v1/${dataset}`;
  return async () => {
    // /meta names the fields; where it cannot be read, the methodology's codebook and the list's own facets stand in.
    let meta = await getJson(`${api}/meta`).catch(() => null);
    if (!meta) {
      const [m, first] = await Promise.all([getJson(`${api}/methodology`), getJson(`${api}/records?pageSize=1`)]);
      const names = Object.keys(first.facets ?? {}).filter((k) => !['country', 'year'].includes(k));
      meta = { name: m.name, page_url: m.page_url ?? null, sorts: first.facets?.year ? ['date'] : [],
        fields: (m.codebook ?? []).map((f) => ({ name: f.field, label: f.label, facet: names.includes(f.field) })).concat(names.filter((n) => !(m.codebook ?? []).some((f) => f.field === n)).map((n) => ({ name: n, label: human(n), facet: true }))) };
    }
    const fields = meta.fields ?? [];
    const facetFields = fields.filter((f) => f.facet);
    const dated = (meta.sorts ?? []).includes('date');
    const a = {
      id: dataset, name: meta.name, base: MOVED_HOME[dataset] ?? meta.page_url ?? `/${dataset}/`, recordHref: (id) => `${MOVED_HOME[dataset] ? `/${dataset}/` : meta.page_url ?? `/${dataset}/`}record/?id=${enc(id)}`,
      facets: [{ name: 'country', label: C.country, multi: true }, ...facetFields.map((f) => ({ name: f.name, label: f.label, multi: true }))],
      years: dated, map: true, chart: true,
      sorts: [...(dated ? [{ key: '-date', label: DV.explorer.sorts['-date'] }, { key: 'date', label: DV.explorer.sorts.date }] : []), { key: 'title', label: DV.explorer.sorts.title }, { key: 'country', label: DV.explorer.sorts.country }, { key: '-published', label: DV.explorer.sorts['-published'] }],
      defaultSort: dated ? '-date' : 'title',
      columns: [
        { key: 'title', label: C.title, main: true, sort: 'title', get: (r) => r.title },
        { key: 'country', label: C.country, sort: 'country', show: true, get: (r) => r.country_name ?? r.country },
        ...(dated ? [{ key: 'date', label: C.date, sort: 'date', show: true, get: (r) => fmtDate(r.date) }] : []),
        ...facetFields.map((f, i) => ({ key: f.name, label: f.label, show: i < 3, get: (r) => r[`${f.name}_label`] ?? r.labels?.[f.name] ?? r[f.name] })),
        ...fields.filter((f) => !f.facet && /_name$/.test(f.name)).map((f) => ({ key: f.name, label: f.label, show: false, get: (r) => r[f.name] })),
        { key: 'id', label: C.id, show: false, get: (r) => r.id },
      ],
      async list(s) {
        const p = filterParams(s, a);
        p.set('sort', s.sort || a.defaultSort); p.set('page', String(s.page || 1)); p.set('pageSize', String(s.size || 50));
        const d = await getJson(`${api}/records?${p}`);
        const facets = Object.fromEntries(Object.entries(d.facets ?? {}).map(([k, v]) => [k, facetList(v)]));
        return { items: d.items ?? [], total: d.total ?? 0, facets };
      },
      async detail(id) {
        const r = await getJson(`${api}/records/${enc(id)}`);
        const skip = new Set(['id', 'dataset', 'title', 'summary', 'labels', 'definitions', 'sources', 'events', 'related', 'changes', 'country', 'other_countries', 'year', 'record_version']);
        const label = (k) => fields.find((f) => f.name === k)?.label ?? human(k);
        const val = (k, v) => r.labels?.[k] ?? (k === 'country_name' ? v : /_on$|_at$|^date$|_as_of$|last_checked/.test(k) && typeof v === 'string' ? fmtDate(v) : v);
        const rows = Object.entries(r).filter(([k, v]) => !skip.has(k) && v != null && v !== '' && !(Array.isArray(v) && !v.length) && typeof v !== 'object').map(([k, v]) => [k === 'country_name' ? C.country : label(k), val(k, v)]);
        if (r.other_countries?.length) rows.push([label('other_countries'), r.other_countries.map((c) => c.name ?? c.code ?? c).join(', ')]);
        return { title: r.title, summary: r.summary, chips: Object.values(r.labels ?? {}).filter(Boolean).slice(0, 3), fields: rows, date: r.date ?? r.published_at,
          sources: (r.sources ?? []).map((x) => ({ title: x.title ?? x.url, url: x.url, publisher: x.publisher, date: x.date, quote: x.quote, kind: x.type_label })),
          related: (r.related ?? []).map((x) => ({ title: x.title, href: pageOfDataset[x.dataset ?? dataset] ? `${pageOfDataset[x.dataset ?? dataset]}${enc(x.id)}` : null, note: x.relation_label ?? x.kind_label ?? null })) };
      },
      exportUrl: (fmt, s) => `${API_BASE}${api}/export.${fmt}?${filterParams(s, a)}`,
      empty: () => false, note: null, ...opt,
    };
    return a;
  };
}

// ---------------------------------------------------------------- Law & Standards (/v1/intel)
async function lawAndStandards() {
  const AI = { ai_specific: 'AI-specific', ai_provisions: 'AI provisions in a wider instrument', indirect: 'Indirectly relevant to AI' };
  const a = {
    id: 'law-and-standards', name: 'Law & Standards', base: '/intelligence-hub/law-and-standards/', recordHref: (id) => `/intelligence-hub/record/?id=${enc(id)}`,
    facets: [{ name: 'country', label: C.country, multi: true }, { name: 'kind', label: C.type, multi: true }, { name: 'status', label: C.status, multi: true },
      { name: 'ai', label: 'Relation to AI', multi: false }, { name: 'sector', label: 'Sector', multi: false }, { name: 'theme', label: 'Theme', multi: false }],
    years: true, map: true, chart: true,
    sorts: [{ key: 'recent', label: 'Most recent first' }, { key: 'title', label: 'Title (A–Z)' }, { key: '-title', label: 'Title (Z–A)' }, { key: 'country', label: 'Country (A–Z)' },
      { key: 'adopted', label: 'Adopted (newest first)' }, { key: '-adopted', label: 'Adopted (oldest first)' }, { key: 'in_force', label: 'In force (newest first)' }, { key: 'updated', label: 'Updated (newest first)' }],
    defaultSort: 'recent',
    columns: [
      { key: 'title', label: C.title, main: true, sort: 'title', get: (r) => r.title },
      { key: 'country', label: C.country, sort: 'country', show: true, get: (r) => r.country_name ?? r.country },
      { key: 'type', label: C.type, show: true, get: (r) => r.type_label ?? r.subtype },
      { key: 'status', label: C.status, show: true, get: (r) => r.status_label ?? r.status },
      { key: 'adopted', label: 'Adopted', sort: 'adopted', show: true, get: (r) => fmtDate(r.adopted_on) },
      { key: 'in_force', label: 'In force', sort: 'in_force', show: false, get: (r) => fmtDate(r.in_force_on) },
      { key: 'ai', label: 'Relation to AI', show: false, get: (r) => AI[r.ai_relation] ?? r.ai_relation },
      { key: 'verification', label: 'Verification', show: false, get: (r) => r.verification_label },
      { key: 'updated', label: 'Updated', sort: 'updated', show: false, get: (r) => fmtDate(r.updated_at) },
    ],
    async list(s) {
      const p = filterParams(s, a);
      const sort = s.sort || a.defaultSort, desc = sort.startsWith('-');
      p.set('sort', sort.replace(/^-/, ''));
      if (desc) p.set('dir', ['title', 'country'].includes(sort.slice(1)) ? 'desc' : 'asc');
      p.set('page', String(s.page || 1)); p.set('pageSize', String(Math.min(50, s.size || 50))); p.set('facets', '1');
      const d = await getJson(`/v1/intel/records?${p}`);
      return { items: d.items ?? [], total: d.total ?? 0, facets: Object.fromEntries(Object.entries(d.facets ?? {}).map(([k, v]) => [k, facetList(v)])) };
    },
    async detail(id) {
      const d = await getJson(`/v1/intel/records/${enc(id)}`);
      const r = d.record ?? d;
      const F = [['Country', r.country_name], ['Type', r.type_label ?? r.subtype], ['Kind', r.kind], ['Status', r.status_label ?? r.status], ['Original title', r.original_title],
        ['Relation to AI', AI[r.ai_relation] ?? r.ai_relation], ['Binding', r.binding == null ? null : r.binding ? 'Yes' : 'No'], ['Announced', fmtDate(r.announced_on)], ['Introduced', fmtDate(r.introduced_on)],
        ['Adopted', fmtDate(r.adopted_on)], ['Published', fmtDate(r.published_on)], ['In force', fmtDate(r.in_force_on)], ['Applicable', fmtDate(r.applicable_on)], ['Institution', r.institution_name],
        ['Sectors', (r.sectors ?? []).map(human).join(', ')], ['Themes', (r.themes ?? []).map(human).join(', ')], ['Evidence grade', r.evidence_grade], ['Confidence', r.confidence],
        ['Verification', d.verification?.label ?? r.verification_label], ['Official text', r.official_url], ['Last updated', fmtDate(r.updated_at)], [C.id, r.id]];
      return { title: r.title, summary: r.summary, chips: [r.status_label, r.type_label].filter(Boolean), fields: F.filter(([, v]) => v != null && v !== ''), date: r.adopted_on ?? r.published_on,
        sources: (d.evidence ?? []).map((e) => ({ title: e.source_title ?? e.url, url: e.url, publisher: e.publisher, date: e.published_on, quote: e.quote })), related: await relatedOf('intel_records', id) };
    },
    exportUrl: (fmt, s) => `${API_BASE}/v1/intel/export.${fmt}?${filterParams(s, a)}`,
    empty: () => false, note: null,
  };
  return a;
}

// ---------------------------------------------------------------- Global Algorithm Register (/v1/algorithms)
async function algorithmRegister() {
  const meta = await getJson('/v1/algorithms/meta').catch(() => ({}));
  const L = (k) => (meta.fields ?? []).find?.((f) => f.name === k)?.label;
  const facet = (name, label, multi = true) => ({ name, label: L(name) ?? label, multi });
  const a = {
    id: 'algorithm-register', name: 'Global Algorithm Register', base: '/intelligence-hub/algorithm-register/', recordHref: (id) => `/intelligence-hub/algorithm-register/system/?id=${enc(id)}`,
    facets: [facet('country', C.country), facet('kind', 'Kind of entry'), facet('level', 'Level of government'), facet('status', C.status), facet('policy_area', 'Policy area'), facet('technology', 'Technology'),
      facet('role', 'Role of the system'), facet('personal_data', 'Personal data'), facet('impact_assessment', 'Impact assessment'), facet('source', 'Source')],
    years: true, map: true, chart: true,
    sorts: [{ key: 'official', label: 'Official registers first' }, { key: 'name', label: 'Name (A–Z)' }, { key: '-name', label: 'Name (Z–A)' }, { key: 'country', label: 'Country (A–Z)' },
      { key: 'public_body', label: 'Public body (A–Z)' }, { key: '-start_date', label: 'In use since (newest first)' }, { key: 'start_date', label: 'In use since (oldest first)' }, { key: '-retrieved', label: 'Retrieved (newest first)' }],
    defaultSort: 'official',
    columns: [
      { key: 'name', label: 'System', main: true, sort: 'name', get: (r) => r.name_en || r.name },
      { key: 'public_body', label: 'Public body', sort: 'public_body', show: true, get: (r) => r.public_body },
      { key: 'country', label: C.country, sort: 'country', show: true, get: (r) => [r.country_name, r.subnational_unit].filter(Boolean).join(' · ') },
      { key: 'status', label: C.status, sort: 'status', show: true, get: (r) => r.labels?.status ?? r.status },
      { key: 'policy_area', label: 'Policy area', sort: 'policy_area', show: true, get: (r) => r.labels?.policy_area ?? r.policy_area },
      { key: 'technology', label: 'Technology', sort: 'technology', show: false, get: (r) => r.labels?.technology ?? r.technology },
      { key: 'start_date', label: 'In use since', sort: 'start_date', show: false, get: (r) => fmtDate(r.start_date) },
      { key: 'kind', label: 'Kind of entry', sort: 'kind', show: false, get: (r) => r.labels?.kind ?? r.kind },
      { key: 'level', label: 'Level', sort: 'level', show: false, get: (r) => r.labels?.level ?? r.level },
      { key: 'source', label: 'Source', sort: 'source', show: false, get: (r) => r.source_name },
    ],
    async list(s) {
      const p = filterParams(s, a);
      const sort = s.sort || a.defaultSort;
      p.set('sort', sort.replace(/^-/, '')); if (sort.startsWith('-')) p.set('dir', 'desc');
      p.set('page', String(s.page || 1)); p.set('pageSize', String(Math.min(100, s.size || 50)));
      const d = await getJson(`/v1/algorithms/systems?${p}`);
      const facets = Object.fromEntries(Object.entries(d.facets ?? {}).map(([k, v]) => [k, facetList(v).filter((x) => x.code !== 'null')]));
      return { items: d.items ?? [], total: d.total ?? 0, facets };
    },
    async detail(id) {
      const r = await getJson(`/v1/algorithms/systems/${enc(id)}`);
      const lab = r.labels ?? {};
      const F = [['Name (original)', r.name_original ?? r.name], ['Name (English)', r.name_en], ['Public body', r.public_body], [C.country, r.country_name], ['Region or city', r.subnational_unit],
        ['Level', lab.level ?? r.level], ['Kind of entry', r.kind_label ?? lab.kind], [C.status, lab.status ?? r.status], ['Status in the source', r.src_status], ['Policy area', lab.policy_area ?? r.policy_area],
        ['Function', lab.function ?? r.function], ['Technology', lab.technology ?? r.technology], ['Role of the system', lab.role ?? r.role], ['Personal data', lab.personal_data ?? r.personal_data],
        ['Impact assessment', lab.impact_assessment ?? r.impact_assessment], ['Developer type', lab.developer_type ?? r.developer_type], ['Language', r.language_name], ['Source category', r.src_category],
        ['Source updated', fmtDate(r.source_updated)], ['Retrieved', fmtDate(r.retrieved_at)], ['First seen', r.first_seen], ['Notes', r.notes], [C.id, r.id]];
      const src = r.source ?? {};
      return { title: r.name_en || r.name, summary: r.description_en ?? r.description_original, chips: [lab.status, lab.kind].filter(Boolean), fields: F.filter(([, v]) => v != null && v !== '' && v !== 'not_stated'),
        date: r.retrieved_at, sources: [{ title: src.name ?? r.source_id, url: r.entry_url ?? src.url, publisher: src.publisher, date: r.source_updated, quote: null }], related: await relatedOf('algo_systems', id) };
    },
    exportUrl: (fmt, s) => `${API_BASE}/v1/algorithms/export.${fmt}?${filterParams(s, a)}`,
    empty: () => false, note: null,
  };
  return a;
}

// ---------------------------------------------------------------- AI Incident Map (/v1/incidents)
async function incidentMap() {
  let labels = {};
  const lab = (facet, code) => labels[facet]?.[code] ?? (code == null ? '' : human(code));
  const a = {
    id: 'incident-map', name: 'AI Incident Map', base: '/registry/incident-map/', recordHref: (id) => `/registry/incident-map/case/?id=${enc(id)}`,
    facets: [{ name: 'country', label: C.country, multi: true }, { name: 'status_group', label: 'Legal standing', multi: true }, { name: 'status', label: 'Legal status', multi: true },
      { name: 'sector', label: 'Sector', multi: true }, { name: 'system_type', label: 'Type of system', multi: true }, { name: 'harm', label: 'Type of harm', multi: true },
      { name: 'grounds', label: 'Protected grounds', multi: true }, { name: 'deployer_type', label: 'Deployer', multi: true }, { name: 'ai', label: 'AI involved', multi: true }, { name: 'grade', label: 'Evidence grade', multi: true }],
    years: true, map: true, chart: true,
    sorts: [{ key: '-date', label: 'Date (newest first)' }, { key: 'date', label: 'Date (oldest first)' }, { key: 'title', label: 'Title (A–Z)' }, { key: 'country', label: 'Country (A–Z)' },
      { key: 'sector', label: 'Sector' }, { key: 'status', label: 'Legal status' }, { key: 'grade', label: 'Evidence grade' }, { key: '-published', label: 'Published (newest first)' }],
    defaultSort: '-date',
    columns: [
      { key: 'title', label: C.title, main: true, sort: 'title', get: (r) => r.title },
      { key: 'country', label: C.country, sort: 'country', show: true, get: (r) => r.country_name },
      { key: 'date', label: C.date, sort: 'date', show: true, get: (r) => fmtDate(r.date_key) },
      { key: 'status', label: 'Legal status', sort: 'status', show: true, get: (r) => lab('status', r.legal_status) },
      { key: 'sector', label: 'Sector', sort: 'sector', show: true, get: (r) => lab('sector', r.sector) },
      { key: 'deployer', label: 'Deployer', sort: 'deployer', show: false, get: (r) => r.deployer },
      { key: 'system_type', label: 'Type of system', show: false, get: (r) => lab('system_type', r.system_type) },
      { key: 'grade', label: 'Evidence grade', sort: 'grade', show: false, get: (r) => r.evidence_grade },
    ],
    async list(s) {
      const p = filterParams(s, a);
      const sort = s.sort || a.defaultSort;
      p.set('sort', sort.replace(/^-/, '')); p.set('dir', sort.startsWith('-') ? 'desc' : 'asc');
      p.set('page', String(s.page || 1)); p.set('pageSize', String(Math.min(100, s.size || 50)));
      const d = await getJson(`/v1/incidents/cases?${p}`);
      const facets = Object.fromEntries(Object.entries(d.facets ?? {}).map(([k, v]) => [k, facetList(v)]));
      for (const [k, v] of Object.entries(facets)) labels[k] = { ...(labels[k] ?? {}), ...Object.fromEntries(v.map((x) => [x.code, x.label])) };
      return { items: d.items ?? [], total: d.total ?? 0, facets };
    },
    async detail(id) {
      const r = await getJson(`/v1/incidents/cases/${enc(id)}`);
      const L = r.labels ?? {};
      const F = [['Case', r.case_name], [C.country, r.country_name], ['Other countries', (r.other_countries ?? []).map((c) => c.name).join(', ')], ['Place', r.place], ['Started', r.date_start],
        ['Main date', fmtDate(r.date_key)], ['Sector', L.sector ?? r.sector], ['System', r.system_name], ['Type of system', L.system_type ?? r.system_type], ['What the system did', r.what_the_system_did],
        ['AI involved', L.ai_involved ?? r.ai_involved], ['Deployer', r.deployer], ['Type of harm', (L.harm_types ?? r.harm_types ?? []).join?.(', ')], ['Affected groups', (r.affected_groups ?? []).join(', ')],
        ['People affected', r.people_affected], ['Legal status', L.legal_status ?? r.legal_status], ['Status as of', fmtDate(r.status_as_of)], ['Outcome', r.outcome], ['Position of the organisation', r.subject_position],
        ['Evidence grade', r.evidence_grade], [C.id, r.id]];
      return { title: r.title, summary: r.summary, chips: [L.legal_status, L.status_group].filter(Boolean), fields: F.filter(([, v]) => v != null && v !== ''), date: r.date_key,
        sources: (r.sources ?? []).map((x) => ({ title: x.title ?? x.url, url: x.url, publisher: x.publisher, date: x.date, quote: x.quote })),
        related: [...(r.related ?? []).filter((x) => x.url || x.id).map((x) => ({ title: x.title ?? x.note, href: x.url ?? null, note: x.kind_label })), ...(await relatedOf('im_cases', id))] };
    },
    exportUrl: (fmt, s) => `${API_BASE}/v1/incidents/export.${fmt}?${filterParams(s, a)}`,
    empty: () => false, note: null,
  };
  return a;
}

// ---------------------------------------------------------------- small databases, read once and filtered here
/** A local adapter: rows read once; facets are counted, filters, search, sort and pages applied in the browser. */
function local(cfg) {
  return async () => {
    const rows = await cfg.load();
    const a = {
      ...cfg, years: !!cfg.year, map: cfg.map ?? true, chart: cfg.chart ?? true,
      async list(s) {
        const q = (s.q ?? '').trim().toLowerCase();
        const test = (r, skip) => {
          if (q.length >= 2 && !cfg.text(r).toLowerCase().includes(q)) return false;
          for (const f of cfg.facets) { if (f.name === skip) continue; const v = s.f?.[f.name]; if (!v?.length) continue; const have = [].concat(f.get(r) ?? []); if (!have.some((h) => v.includes(String(h)))) return false; }
          if (cfg.year && skip !== 'year') { const y = cfg.year(r); if (s.y1 && !(y && y >= s.y1)) return false; if (s.y2 && !(y && y <= s.y2)) return false; }
          return true;
        };
        const hits = rows.filter((r) => test(r));
        const sort = s.sort || cfg.defaultSort, desc = sort.startsWith('-'), key = sort.replace(/^-/, '');
        const by = cfg.sortBy[key] ?? cfg.sortBy[cfg.defaultSort.replace(/^-/, '')];
        hits.sort((x, y) => { const c = by(x, y); return desc ? -c : c; });
        const facets = {};
        for (const f of [...cfg.facets, ...(cfg.year ? [{ name: 'year', get: cfg.year }] : [])]) {
          const n = new Map();
          for (const r of rows) if (test(r, f.name)) for (const v of [].concat(f.get(r) ?? [])) if (v != null && v !== '') n.set(String(v), (n.get(String(v)) ?? 0) + 1);
          facets[f.name] = [...n.entries()].map(([code, k]) => ({ code, label: code, n: k }))
            .sort((x, y) => (f.name === 'year' ? x.code.localeCompare(y.code) : f.order ? f.order(x.code) - f.order(y.code) : y.n - x.n || String(x.label).localeCompare(String(y.label))));
        }
        const size = s.size || 50, page = Math.max(1, Math.min(s.page || 1, Math.ceil(hits.length / size) || 1));
        return { items: hits.slice((page - 1) * size, page * size), total: hits.length, facets, all: hits };
      },
      async detail(id, row) { return cfg.detail(row ?? rows.find((r) => r.id === id)); },
      exportUrl: () => null,
      async exportLocal(fmt, s) {
        const { all } = await a.list({ ...s, page: 1, size: 1e6 });
        const cols = cfg.exportCols;
        const name = `aipolicy-${cfg.id}-${new Date().toISOString().slice(0, 10)}.${fmt}`;
        if (fmt === 'csv') return { name, type: 'text/csv;charset=utf-8', body: toCsv(cols, all) };
        return { name, type: 'application/json', body: JSON.stringify({ dataset: cfg.id, name: cfg.name, exported_at: new Date().toISOString(), total: all.length, licence: cfg.licence ?? null,
          source: cfg.sourceUrl, records: all.map((r) => Object.fromEntries(cols.map((c) => [c.key, c.value(r) ?? null]))) }, null, 2) };
      },
      empty: cfg.empty ?? (() => false),
    };
    return a;
  };
}
const cmpText = (f) => (x, y) => String(f(x) ?? '￿').localeCompare(String(f(y) ?? '￿'), 'en');

// AI Governance Implementation: the confirmed observations (open export, 76 rows). Each indicator on its own: no value
// chart, no map, never an order by value (GovernanceHome.jsx).
const governance = local({
  id: 'governance-implementation', name: 'AI Governance Implementation Database', base: '/rules-in-practice/', chart: true, map: false,
  async load() { const d = await getJson('/v1/governance-implementation/observations.json'); return (d.observations ?? []).map((o) => ({ ...o, id: `${o.indicator_id}·${o.jurisdiction}·${o.period}` })); },
  recordHref: null, rowHref: (r) => `/governance-implementation/indicator/?id=${enc(r.indicator_id)}`,
  facets: [{ name: 'jurisdiction', label: 'Jurisdiction', multi: true, get: (r) => r.jurisdiction_name }, { name: 'indicator', label: 'Indicator', multi: true, get: (r) => r.indicator },
    { name: 'value_status', label: 'State of the observation', multi: true, get: (r) => r.value_status_label }],
  chartFacets: ['indicator', 'value_status'],
  year: (r) => yearOf(r.period),
  text: (r) => [r.indicator, r.jurisdiction_name, r.value, r.coding_note, r.source_publisher].join(' '),
  sorts: [{ key: 'indicator', label: 'Indicator (codebook order)' }, { key: 'jurisdiction', label: 'Jurisdiction (A–Z)' }, { key: '-period', label: 'Period (newest first)' }],
  defaultSort: 'indicator',
  sortBy: { indicator: (x, y) => x.indicator_id.localeCompare(y.indicator_id) || x.jurisdiction_name.localeCompare(y.jurisdiction_name), jurisdiction: cmpText((r) => r.jurisdiction_name), period: cmpText((r) => r.period) },
  columns: [
    { key: 'indicator', label: 'Indicator', main: true, sort: 'indicator', get: (r) => r.indicator },
    { key: 'jurisdiction', label: 'Jurisdiction', sort: 'jurisdiction', show: true, get: (r) => r.jurisdiction_name },
    { key: 'period', label: 'Period', sort: 'period', show: true, get: (r) => r.period },
    { key: 'value', label: 'Value', show: true, get: (r) => r.value ?? r.value_status_label },
    { key: 'source', label: 'Source', show: true, get: (r) => r.source_publisher },
    { key: 'confirmed', label: 'Confirmed', show: false, get: (r) => fmtDate(r.confirmed_on) },
  ],
  detail: (r) => ({ title: `${r.indicator} — ${r.jurisdiction_name}`, summary: r.coding_note, chips: [r.value_status_label, r.period].filter(Boolean), date: r.confirmed_on,
    fields: [['Indicator', `${r.indicator} (${r.indicator_id}, version ${r.indicator_version})`], ['Jurisdiction', r.jurisdiction_name], ['Period', r.period], ['As of', fmtDate(r.as_of)],
      ['State', r.value_status_label], ['Value', r.value], ['How it was recorded', r.origin], ['Evidence records', r.evidence_records], ['Confirmed on', fmtDate(r.confirmed_on)], ['Licence', r.licence]].filter(([, v]) => v),
    sources: r.source_url ? [{ title: r.source_publisher ?? r.source_url, url: r.source_url, publisher: r.source_publisher }] : [], related: [], href: `/governance-implementation/indicator/?id=${enc(r.indicator_id)}` }),
  exportCols: ['indicator_id', 'indicator', 'jurisdiction', 'jurisdiction_name', 'period', 'as_of', 'value_status', 'value', 'value_code', 'source_url', 'source_publisher', 'evidence_records', 'coding_note', 'confirmed_on', 'licence', 'source_licence', 'url'].map((k) => ({ key: k, value: (r) => r[k] })),
  sourceUrl: '/v1/governance-implementation/observations.json',
  note: X.text.governanceNote,
});

// AI Law Provision Matrix: one row per law × provision (approved answers only).
const VALUE_ORDER = ['present', 'partial', 'absent', 'not_applicable', 'unclear'];
const provisions = local({
  id: 'law-provisions', name: 'AI Law Provision Matrix', base: '/ai-law-provisions/', recordHref: null,
  async load() {
    const m = await getJson('/v1/law-provisions/matrix');
    const val = Object.fromEntries((m.values ?? []).map((v) => [v.key, v.label])), theme = Object.fromEntries((m.themes ?? []).map((t) => [t.key, t.label]));
    const out = [];
    for (const l of m.laws ?? []) for (const p of m.provisions ?? []) {
      const c = m.cells?.[l.id]?.[p.key];
      if (!c) continue;
      out.push({ id: `${l.id}·${p.key}`, law: l, prov: p, cell: c, law_name: l.short_name ?? l.title, jurisdiction: l.jurisdiction, country: l.country, theme: theme[p.theme] ?? p.theme,
        provision: p.label, question: p.question, value: c.value, value_label: val[c.value] ?? c.value, articles: c.articles, quote: c.quote, note: c.note ?? null, source_url: c.source_url, position: p.position });
    }
    return out;
  },
  rowHref: (r) => `/ai-law-provisions/?law=${enc(r.law.id)}`,
  facets: [{ name: 'law', label: 'Law', multi: true, get: (r) => r.law_name }, { name: 'jurisdiction', label: 'Jurisdiction', multi: true, get: (r) => r.jurisdiction },
    { name: 'theme', label: 'Theme', multi: true, get: (r) => r.theme }, { name: 'provision', label: 'Provision', multi: true, get: (r) => r.provision },
    { name: 'value', label: 'Answer', multi: true, get: (r) => r.value_label }],
  chartFacets: ['value', 'theme', 'law', 'jurisdiction'], map: false,
  text: (r) => [r.law_name, r.jurisdiction, r.provision, r.question, r.quote, r.articles, r.note].join(' '),
  // Show what exists first (owner, 2 Dec 2026): the provisions found in the text, then partly, then the rest; in law and codebook order within.
  sorts: [{ key: 'answer', label: 'Found in the text first' }, { key: 'law', label: 'Law, then provision' }, { key: 'provision', label: 'Provision (codebook order), then law' }],
  defaultSort: 'answer',
  sortBy: { answer: (x, y) => VALUE_ORDER.indexOf(x.value) - VALUE_ORDER.indexOf(y.value) || x.law_name.localeCompare(y.law_name) || x.position - y.position,
    law: (x, y) => x.law_name.localeCompare(y.law_name) || x.position - y.position, provision: (x, y) => x.position - y.position || x.law_name.localeCompare(y.law_name) },
  columns: [
    { key: 'provision', label: 'Provision', main: true, sort: 'provision', get: (r) => r.provision },
    { key: 'law', label: 'Law', sort: 'law', show: true, get: (r) => r.law_name },
    { key: 'value', label: 'Answer', sort: 'answer', show: true, get: (r) => r.value_label },
    { key: 'articles', label: 'Articles', show: true, get: (r) => r.articles },
    { key: 'theme', label: 'Theme', show: false, get: (r) => r.theme },
    { key: 'jurisdiction', label: 'Jurisdiction', show: false, get: (r) => r.jurisdiction },
  ],
  detail: (r) => ({ title: `${r.law_name}: ${r.provision}`, summary: r.question, chips: [r.value_label, r.theme], date: r.law.adopted_on,
    fields: [['Law', r.law.title], ['Jurisdiction', r.jurisdiction], ['Theme', r.theme], ['Provision', r.provision], ['Question', r.question], ['Answer', r.value_label], ['Articles', r.articles], ['Note', r.note],
      ['Text version', r.law.text_version], ['Codebook version', r.cell.codebook_version]].filter(([, v]) => v),
    sources: [{ title: r.law.title, url: r.source_url ?? r.law.official_url, quote: r.quote }], related: r.law.record_id ? [{ title: r.law.title, href: `/intelligence-hub/record/?id=${enc(r.law.record_id)}`, note: 'Law & Standards' }] : [],
    href: `/ai-law-provisions/?law=${enc(r.law.id)}` }),
  exportCols: [['law', (r) => r.law.id], ['law_name', (r) => r.law_name], ['jurisdiction', (r) => r.jurisdiction], ['theme', (r) => r.theme], ['provision', (r) => r.prov.key], ['provision_label', (r) => r.provision],
    ['question', (r) => r.question], ['answer', (r) => r.value], ['answer_label', (r) => r.value_label], ['articles', (r) => r.articles], ['quote', (r) => r.quote], ['note', (r) => r.note], ['source_url', (r) => r.source_url]].map(([key, value]) => ({ key, value })),
  sourceUrl: '/v1/law-provisions/matrix',
});

// Duties on the state: one row per duty, its status the strongest of its bodies' statuses.
const DUTY_ORDER = ['done', 'done_after_deadline', 'partly', 'as_reported_by_commission', 'no_official_notice_found', 'not_yet_due', 'not_assessed'];
export const dutyTier = (s) => { const i = DUTY_ORDER.indexOf(s); return i < 0 ? 5 : i; };
async function stateDutiesLoad() {
  const meta = await getJson('/v1/state-duties/meta');
  const laws = await Promise.all((meta.laws ?? []).map((l) => getJson(`/v1/state-duties/laws/${enc(l.id)}`).catch(() => null)));
  const out = [];
  for (const d of laws.filter(Boolean)) for (const x of d.duties ?? []) {
    const statuses = [...new Set((x.units ?? []).map((u) => u.status))];
    const best = statuses.sort((p, q) => dutyTier(p) - dutyTier(q))[0] ?? 'not_assessed';
    out.push({ ...x, id: x.id, law_name: d.law.short_name, jurisdiction: d.law.jurisdiction, law_page: d.law.page, status: best, statuses, due: x.deadline?.on ?? null });
  }
  return out;
}
async function stateDuties() {
  const T = SD;
  const chip = (s) => T.status.chips[s] ?? human(s);
  return local({
    id: 'state-duties', name: 'Duties on the state', base: '/ai-law-provisions/state-duties/', recordHref: null, load: stateDutiesLoad, map: false,
    rowHref: (r) => `${r.law_page}#${enc(r.id)}`,
    facets: [{ name: 'law', label: 'Law', multi: true, get: (r) => r.law_name }, { name: 'status', label: C.status, multi: true, get: (r) => r.statuses.map(chip), order: null },
      { name: 'duty_type', label: 'Kind of duty', multi: true, get: (r) => T.types[r.duty_type] ?? r.duty_type }, { name: 'addressee', label: 'Addressed to', multi: true, get: (r) => human(r.addressee_kind ?? '') }],
    chartFacets: ['status', 'duty_type', 'law'],
    year: (r) => yearOf(r.due),
    text: (r) => [r.what, r.addressee_as_written, r.articles, r.quote, r.law_name, r.note].join(' '),
    // Show what exists first (owner, 2 Dec 2026): done, partly and "as reported" first; not yet due next; not yet checked last.
    sorts: [{ key: 'status', label: 'Status first' }, { key: 'due', label: 'Deadline (soonest first)' }, { key: 'law', label: 'Law, then article order' }],
    defaultSort: 'status',
    sortBy: { status: (x, y) => dutyTier(x.status) - dutyTier(y.status) || x.law_name.localeCompare(y.law_name) || x.id.localeCompare(y.id), due: cmpText((r) => r.due), law: (x, y) => x.law_name.localeCompare(y.law_name) || x.id.localeCompare(y.id) },
    columns: [
      { key: 'what', label: 'Duty', main: true, get: (r) => r.what },
      { key: 'law', label: 'Law', sort: 'law', show: true, get: (r) => r.law_name },
      { key: 'addressee', label: 'Addressed to', show: true, get: (r) => r.addressee_as_written },
      { key: 'due', label: 'Deadline', sort: 'due', show: true, get: (r) => fmtDate(r.due) || (r.deadline?.rule_text ?? '') },
      { key: 'status', label: C.status, sort: 'status', show: true, get: (r) => chip(r.status) + (r.units.length > 1 ? ` · ${r.units.length} bodies` : '') },
      { key: 'articles', label: 'Articles', show: false, get: (r) => r.articles },
      { key: 'type', label: 'Kind of duty', show: false, get: (r) => T.types[r.duty_type] ?? r.duty_type },
    ],
    empty: (r) => r.status === 'not_assessed',
    emptyLabel: X.showFirst.notYetChecked,
    detail: (r) => ({ title: r.what, summary: null, chips: [chip(r.status), r.law_name], date: r.published_on,
      fields: [['Law', r.law_name], ['Jurisdiction', r.jurisdiction], ['Articles', r.articles], ['Addressed to', r.addressee_as_written], ['Kind of duty', T.types[r.duty_type] ?? r.duty_type],
        ['Deadline', fmtDate(r.due) || r.deadline?.rule_text], ['Note', r.note],
        ...r.units.slice().sort((p, q) => dutyTier(p.status) - dutyTier(q.status)).slice(0, 40).map((u) => [u.unit_name, `${chip(u.status)}${u.delivered_on ? ` · ${fmtDate(u.delivered_on)}` : ''}${u.due_on ? ` · due ${fmtDate(u.due_on)}` : ''}`])].filter(([, v]) => v),
      sources: [{ title: r.law_name, url: r.source_url, quote: r.quote }, ...r.units.filter((u) => u.evidence?.url).slice(0, 10).map((u) => ({ title: u.evidence.title ?? u.evidence.url, url: u.evidence.url, publisher: u.unit_name, quote: u.evidence.quote ?? null }))],
      related: [], href: `${r.law_page}` }),
    exportCols: [['id', (r) => r.id], ['law', (r) => r.law], ['law_name', (r) => r.law_name], ['what', (r) => r.what], ['addressee', (r) => r.addressee_as_written], ['duty_type', (r) => r.duty_type], ['articles', (r) => r.articles],
      ['quote', (r) => r.quote], ['deadline', (r) => r.due], ['deadline_rule', (r) => r.deadline?.rule_text], ['status', (r) => r.status], ['bodies', (r) => r.units.length], ['source_url', (r) => r.source_url]].map(([key, value]) => ({ key, value })),
    sourceUrl: '/v1/state-duties/meta',
  })();
}

// ---------------------------------------------------------------- observatory trackers (/v1/observatories/<key>/trackers/<t>)
export function trackerAdapter(obs, def) {
  const path = `/v1/observatories/${obs.key}/trackers/${def.key}`;
  const fieldVal = (f, it) => { const v = it.values?.[f.key]; const l = it.labels?.[f.key];
    if (f.kind === 'enum') return l ?? v; if (f.kind === 'enum_list') return (l ?? v ?? []).join(', '); if (Array.isArray(v)) return v.map((x) => (typeof x === 'object' ? Object.values(x).filter(Boolean).join(' — ') : x)).join('; ');
    if (f.kind === 'date') return fmtDate(v); return v; };
  const colKeys = (def.columns ?? []).map((c) => c.key ?? c);
  const content = hasNotYet(def);
  const a = {
    id: `${obs.key}-${def.key}`, name: `${obs.short_name ?? obs.name}: ${def.label}`, base: obsHref(obs.key, def.key), recordHref: null,
    facets: (def.filters ?? []).map((x) => ({ name: x.field, label: x.label, multi: false })),
    years: false, map: false, chart: true, chartFacets: (def.filters ?? []).map((x) => x.field),
    sorts: [...(content ? [{ key: 'content', label: X.showFirst.evidenceFirst }] : []), ...(def.sorts ?? []).map((s) => ({ key: s.key, label: s.label }))],
    defaultSort: content ? 'content' : def.default_sort,
    columns: [
      { key: '_title', label: def.fields?.find((f) => f.key === colKeys[0])?.label ?? C.title, main: true, get: (it) => it.title },
      ...(def.fields ?? []).filter((f) => f.key !== colKeys[0] && f.kind !== 'url' && !['quote', 'source_title', 'source_url'].includes(f.key))
        .map((f) => ({ key: f.key, label: f.label, show: colKeys.includes(f.key), sort: (def.sorts ?? []).some((s) => s.key === f.key) ? f.key : undefined, get: (it) => fieldVal(f, it) })),
    ],
    async list(s) {
      const p = new URLSearchParams();
      if (s.q && s.q.trim().length >= 2) p.set('q', s.q.trim());
      for (const f of a.facets) if (s.f?.[f.name]?.length) p.set(f.name, s.f[f.name][0]);
      p.set('sort', s.sort || a.defaultSort); p.set('page', String(s.page || 1)); p.set('pageSize', String(Math.min(100, s.size || 50)));
      const d = await getJson(`${path}?${p}`);
      return { items: d.items ?? [], total: d.total ?? 0, facets: Object.fromEntries(Object.entries(d.facets ?? {}).map(([k, v]) => [k, facetList(v)])) };
    },
    async detail(id, it) {
      const F = (def.fields ?? []).map((f) => [f.label, fieldVal(f, it)]).filter(([, v]) => v != null && v !== '');
      const v = it.values ?? {};
      const links = (def.fields ?? []).filter((f) => f.kind === 'url' && v[f.key]).map((f) => ({ title: f.label, url: v[f.key] }));
      return { title: it.title, summary: null, chips: [...(it.badges ?? []), it.evidence_class ? (DV.evidenceClasses?.[it.evidence_class] ?? human(it.evidence_class)) : null].filter(Boolean), fields: [...F, [C.id, it.id]], date: it.date,
        sources: [...(v.source_url ? [{ title: v.source_title ?? v.source_url, url: v.source_url, quote: v.quote ?? null }] : []), ...links.filter((l) => l.url !== v.source_url)], related: [] };
    },
    exportUrl: def.view === 'table' ? (fmt, s) => { const p = new URLSearchParams({ format: fmt }); if (s.q && s.q.trim().length >= 2) p.set('q', s.q.trim()); for (const f of a.facets) if (s.f?.[f.name]?.length) p.set(f.name, s.f[f.name][0]); return `${API_BASE}${path}/data?${p}`; } : null,
    async exportLocal(fmt, s) {
      const all = []; for (let page = 1; page <= 20; page++) { const r = await a.list({ ...s, page, size: 100 }); all.push(...r.items); if (all.length >= r.total) break; }
      const cols = [{ key: 'id', value: (it) => it.id }, { key: 'title', value: (it) => it.title }, { key: 'date', value: (it) => it.date }, ...(def.fields ?? []).map((f) => ({ key: f.key, value: (it) => it.values?.[f.key] }))];
      const name = `aipolicy-${obs.key}-${def.key}-${new Date().toISOString().slice(0, 10)}.${fmt}`;
      return fmt === 'csv' ? { name, type: 'text/csv;charset=utf-8', body: toCsv(cols, all) } : { name, type: 'application/json', body: JSON.stringify({ observatory: obs.key, tracker: def.key, total: all.length, items: all }, null, 2) };
    },
    empty: (it) => it.empty === true, emptyLabel: X.showFirst.notYet, tracker: true,
    note: def.description ? String(def.description).replace(/^DRAFT — /, '') : null,
  };
  return a;
}

// ---------------------------------------------------------------- the registry
export const ADAPTERS = {
  enforcement: scaffold('enforcement'), evaluations: scaffold('evaluations'), 'impact-assessments': scaffold('impact-assessments'),
  'standards-implementation': scaffold('standards-implementation'), accountability: scaffold('accountability'), 'research-publications': scaffold('research-publications'),
  'law-and-standards': lawAndStandards, 'algorithm-register': algorithmRegister, 'incident-map': incidentMap,
  'governance-implementation': governance, 'law-provisions': provisions, 'state-duties': stateDuties,
};
export { apiEnabled };
