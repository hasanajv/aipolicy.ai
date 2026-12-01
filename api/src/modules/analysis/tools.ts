// Research & Analysis tools (owner decisions of 1 Dec 2026): the COMPUTATIONS behind "Compare jurisdictions", the
// timeline and the trend series (comparison@3, timelines@2, trends@3). Pure functions over the published inputs
// (inputs.ts): the same inputs always give the same result; no clock, no randomness, no AI; fixed ordering.
//
// The rule that matters most to the owner: every number must equal what the database's own list shows for the same
// filter. So each row of the comparison is defined by the database's own filter (definitions.ts COMPARE_ROWS: `page`
// is the list page, `api` its public endpoint), and each count here applies exactly that filter — jurisdiction matching
// included: Law & Standards and institutions by their recorded country, the Algorithm Register by the register's
// jurisdiction, the Incident Map and the scaffold databases by the country OR one of the other countries. An EU
// instrument is the EU's; for a member state it is shown apart ("applies via the EU") and never added to its own count.
// test/analysis-tools.test.ts checks every rule with hand-computed fixtures; scripts/analysis-reconcile.mts checks the
// numbers against the databases' own list endpoints on a copy of the real data.
import { classifyText } from '../observatories/taxonomy.js';
import {
  COMPARE_ROWS, COURT_REGULATOR_OUTCOMES, DECIDED_ENFORCEMENT, DEV_EVIDENCE_LABELS, DEV_KIND_LABELS, EU_MEMBERS, INSTITUTION_TYPE_LABELS, LAW_ADOPTED_GROUP, LAW_APPLIES_GROUP,
  LAW_DRAFT_GROUP, OBSERVATORY_NAMES, TIMELINE_TYPES, TREND_SERIES, type CompareRowDef,
} from './definitions.js';
import type { DevelopmentRow, Inputs, LawRow } from './inputs.js';

// ------------------------------------------------------------------ shared helpers
/** The website page of a published record, from its record key ('<table>:<id>'); obs_records need their dataset. */
export function hrefOf(key: string, dataset?: string | null): string | null {
  const [t, ...rest] = key.split(':');
  const id = encodeURIComponent(rest.join(':'));
  switch (t) {
    case 'intel_records': return `/intelligence-hub/record/?id=${id}`;
    case 'intel_institutions': return `/intelligence-hub/institution/?id=${id}`;
    case 'im_cases': return `/registry/incident-map/case/?id=${id}`;
    case 'algo_systems': return `/intelligence-hub/algorithm-register/system/?id=${id}`;
    case 'obs_records': return dataset === 'research-publications' ? `/research-publications/?q=${id}`   // no record page of its own: the database's search for the id (migration 338)
      : dataset && /^(enforcement|evaluations|impact-assessments|accountability|standards-implementation)$/.test(dataset) ? `/${dataset}/record/?id=${id}` : null;
    default: return null;
  }
}
export const precisionOf = (d: string | null | undefined): 'day' | 'month' | 'year' | 'none' =>
  !d ? 'none' : /^\d{4}-\d{2}-\d{2}/.test(d) ? 'day' : /^\d{4}-(0[1-9]|1[0-2])/.test(d) ? 'month' : /^\d{4}(\b|-|$)/.test(d) ? 'year' : 'none';
const yearOf = (d: string | null | undefined) => (precisionOf(d) === 'none' ? null : Number(d!.slice(0, 4)));
const clean = (d: string | null | undefined) => (precisionOf(d) === 'none' ? null : d!.slice(0, precisionOf(d) === 'day' ? 10 : precisionOf(d) === 'month' ? 7 : 4));
/** Newest first; a date known only to the year sorts after the dated events of that year; undated last; then by title. */
const byDateDesc = <T extends { date: string | null; title: string; key?: string }>(a: T, b: T) =>
  (b.date ?? '').localeCompare(a.date ?? '') || a.title.localeCompare(b.title, 'en') || (a.key ?? '').localeCompare(b.key ?? '');
/** The jurisdictions a record counts for: its country and its other countries (scaffold / Incident Map rule). */
const scaffoldCodes = (r: { country: string | null; other_countries?: string[] }) => [...new Set([r.country, ...(r.other_countries ?? [])].filter(Boolean) as string[])].sort();
const matches = (r: { country: string | null; other_countries?: string[] }, code: string) => r.country === code || (r.other_countries ?? []).includes(code);
const human = (s: string | null | undefined) => (s ? s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ') : null);
const GOV_CODE: Record<string, string> = { yes: 'Yes', no: 'No', participating: 'Participating', observing: 'Observing', not_member: 'Not a member', partial: 'Partly' };

// ------------------------------------------------------------------ Compare jurisdictions (comparison@3)
export interface CompareItem { key: string; title: string; date: string | null; href: string | null; source_url: string | null; note: string | null }
export interface CompareCell { n: number; href: string | null; items: CompareItem[]; more: number;
  /** Law rows only, when any record of the cell is a state, province or city law (usability review 1 Dec 2026): how many
   *  of the n are national (federal) and how many subnational. The two always add up to n. */
  split?: { national: number; subnational: number } }
const ITEMS = 5;
const cellOf = (row: CompareRowDef, code: string, list: CompareItem[], n = list.length, cap = ITEMS): CompareCell => {
  const sorted = [...list].sort(byDateDesc);
  // "more" only where records are listed: a count without a list (the Algorithm Register) is the link itself.
  return { n, href: row.page ? row.page.replace(/\{code\}/g, code) : null, items: sorted.slice(0, cap), more: sorted.length ? Math.max(0, n - Math.min(cap, sorted.length)) : 0 };
};
// A state law names its state beside the status (from the record's own scope field; nothing is inferred).
const lawItem = (r: LawRow, date: string | null): CompareItem => ({ key: r.key, title: r.title, date: clean(date), href: hrefOf(r.key), source_url: r.url,
  note: [human(r.status), r.subnational || null].filter(Boolean).join(' · ') || null });
const withSplit = (cell: CompareCell, rows: LawRow[]): CompareCell => {
  const sub = rows.filter((r) => r.subnational != null).length;
  return sub ? { ...cell, split: { national: rows.length - sub, subnational: sub } } : cell;
};
/** The AI Geopolitics observatory's keyword rules (taxonomy v1) that the comparison shows as "export controls and chips". */
export const GEO_TOPICS = ['export_controls', 'semiconductors_compute_policy'];
export function geoMatches(r: LawRow) {
  return classifyText(r.fulltext || r.title, ['ai-geopolitics']).filter((x) => GEO_TOPICS.includes(x.code));
}
const devItem = (d: DevelopmentRow): CompareItem => ({ key: d.key, title: d.title, date: clean(d.event_date), href: `/observatories/${d.observatory}/`, source_url: d.source_url,
  note: [OBSERVATORY_NAMES[d.observatory] ?? d.observatory, DEV_KIND_LABELS[d.kind] ?? human(d.kind), d.source_publisher].filter(Boolean).join(' · ') });

export function computeComparison(i: Inputs) {
  const geo = new Map(i.law.map((r) => [r.key, geoMatches(r)]));
  const indicators = new Map(i.gov_indicators.map((g) => [g.id, g]));
  const groupsOf = new Map<string, string[]>();
  for (const g of i.groups) for (const m of g.members) groupsOf.set(m, [...(groupsOf.get(m) ?? []), g.code]);
  const regByCode = new Map<string, { all: number; official: number }>();
  for (const r of i.register) {
    if (!r.jurisdiction) continue;
    const x = regByCode.get(r.jurisdiction) ?? { all: 0, official: 0 };
    x.all++; if (r.kind === 'official_register') x.official++;
    regByCode.set(r.jurisdiction, x);
  }
  const row = (id: string) => COMPARE_ROWS.find((r) => r.id === id)!;
  // Research Publications: counted only when the database has published records; else its row is left out of `rows`
  // (the cell stays, with 0, so every jurisdiction has the same cells).
  const publications = i.publications ?? [];
  const shown = (r: CompareRowDef) => !r.whenPublished || publications.length > 0;
  const lawCell = (id: string, code: string, f: (r: LawRow) => boolean, date: (r: LawRow) => string | null) => {
    const rows = i.law.filter((r) => r.country === code && f(r));
    return withSplit(cellOf(row(id), code, rows.map((r) => lawItem(r, date(r)))), rows);
  };
  const jurisdictions = i.countries.map((c) => {
    const code = c.code, eu = EU_MEMBERS.includes(code);
    const cells: Record<string, CompareCell | null> = {
      law_applies: lawCell('law_applies', code, (r) => r.kind === 'legal' && LAW_APPLIES_GROUP.includes(r.status ?? ''), (r) => r.in_force_on ?? r.adopted_on),
      law_adopted: lawCell('law_adopted', code, (r) => r.kind === 'legal' && LAW_ADOPTED_GROUP.includes(r.status ?? ''), (r) => r.adopted_on ?? r.published_on),
      law_pipeline: lawCell('law_pipeline', code, (r) => r.kind === 'legal' && LAW_DRAFT_GROUP.includes(r.status ?? ''), (r) => r.introduced_on ?? r.published_on),
      law_via_eu: eu ? cellOf(row('law_via_eu'), code, i.law.filter((r) => r.country === 'EU' && r.kind === 'legal' && LAW_APPLIES_GROUP.includes(r.status ?? '')).map((r) => lawItem(r, r.in_force_on ?? r.adopted_on))) : null,
      strategy: lawCell('strategy', code, (r) => r.kind === 'policy' && r.subtype === 'national_ai_strategy' && r.status === 'adopted', (r) => r.adopted_on ?? r.published_on),
      policies: lawCell('policies', code, (r) => r.kind === 'policy', (r) => r.adopted_on ?? r.published_on ?? r.introduced_on),
      institutions: cellOf(row('institutions'), code, i.institutions.filter((r) => r.country === code).map((r) => ({ key: r.key, title: r.name, date: clean(r.established_on), href: hrefOf(r.key),
        source_url: r.url ?? null, note: r.type ? INSTITUTION_TYPE_LABELS[r.type] ?? human(r.type) : null })), undefined, 8),
      enforcement: cellOf(row('enforcement'), code, i.enforcement.filter((r) => matches(r, code)).map((r) => ({ key: r.key, title: r.title, date: clean(r.decided_on ?? r.date_key), href: hrefOf(r.key, 'enforcement'), source_url: r.url, note: human(r.procedural_status) }))),
      enforcement_decisions: cellOf(row('enforcement_decisions'), code, i.enforcement.filter((r) => matches(r, code) && DECIDED_ENFORCEMENT.includes(r.procedural_status ?? ''))
        .map((r) => ({ key: r.key, title: r.title, date: clean(r.decided_on ?? r.date_key), href: hrefOf(r.key, 'enforcement'), source_url: r.url,
          note: [human(r.procedural_status), r.sanction_amount != null ? `${(r.sanction_currency ?? '').toUpperCase()} ${r.sanction_amount.toLocaleString('en-GB')}`.trim() : null].filter(Boolean).join(' · ') })), undefined, 3),
      incidents: cellOf(row('incidents'), code, i.incidents.filter((r) => matches(r, code)).map((r) => ({ key: r.key, title: r.title, date: clean(r.date_key), href: hrefOf(r.key), source_url: r.url, note: human(r.legal_status) })), undefined, 3),
      incident_outcomes: cellOf(row('incident_outcomes'), code, i.incidents.filter((r) => matches(r, code) && COURT_REGULATOR_OUTCOMES.includes(r.legal_status ?? ''))
        .map((r) => ({ key: r.key, title: r.title, date: clean(r.date_key), href: hrefOf(r.key), source_url: r.url, note: human(r.legal_status) })), undefined, 3),
      register_official: cellOf(row('register_official'), code, [], regByCode.get(code)?.official ?? 0),
      register_all: cellOf(row('register_all'), code, [], regByCode.get(code)?.all ?? 0),
      ...Object.fromEntries((['impact_assessments', 'evaluations', 'standards', 'accountability'] as const).map((id) => {
        const ds = row(id).dataset;
        return [id, cellOf(row(id), code, i.obs.filter((r) => r.dataset === ds && matches(r, code)).map((r) => ({ key: r.key, title: r.title, date: clean(r.date), href: hrefOf(r.key, ds), source_url: r.url ?? null, note: null })), undefined, 3)];
      })),
      governance: (() => {
        // The latest period of each approved indicator with a value (the Governance Implementation page shows all periods).
        const latest = new Map<string, typeof i.gov_observations[number]>();
        for (const o of i.gov_observations) {
          if (o.jurisdiction !== code || o.value_status !== 'value' || indicators.get(o.indicator_id)?.status !== 'approved') continue;
          const cur = latest.get(o.indicator_id);
          if (!cur || o.period > cur.period || (o.period === cur.period && Number(o.id) > Number(cur.id))) latest.set(o.indicator_id, o);
        }
        const items = [...latest.values()].map((o) => ({ key: `gov_observations:${o.id}`, title: indicators.get(o.indicator_id)!.name, date: o.period,
          href: `/governance-implementation/jurisdiction/?code=${encodeURIComponent(code)}`, source_url: o.source_url ?? null,
          note: o.value_code != null ? GOV_CODE[o.value_code] ?? human(o.value_code) : o.value_number != null ? `${o.value_number.toLocaleString('en-GB')}${o.unit ? ` ${o.unit}` : ''}` : null }));
        return cellOf(row('governance'), code, items.sort((a, b) => a.title.localeCompare(b.title, 'en')), items.length, 8);
      })(),
      geo_export_controls: cellOf(row('geo_export_controls'), code, i.law.filter((r) => r.country === code && geo.get(r.key)!.length)
        .map((r) => ({ ...lawItem(r, r.adopted_on ?? r.published_on ?? r.introduced_on), note: `Matched: ${geo.get(r.key)!.flatMap((m) => m.matched).join(', ')}` }))),
      obs_developments: cellOf(row('obs_developments'), code, i.developments.filter((d) => matches(d, code)).map(devItem)),
      research_publications: cellOf(row('research_publications'), code, publications.filter((r) => matches(r, code))
        .map((r) => ({ key: r.key, title: r.title, date: clean(r.date), href: hrefOf(r.key, 'research-publications'), source_url: r.url, note: null })), undefined, 3),
    };
    // The governance list is ordered by indicator name, not by date: keep that order.
    return { code, name: c.name, kind: c.kind, region: c.region, eu_member: eu, groups: (groupsOf.get(code) ?? []).sort(),
      has_records: Object.entries(cells).some(([k, v]) => k !== 'law_via_eu' && (v?.n ?? 0) > 0), cells };
  });
  return {
    data: { rows: COMPARE_ROWS.filter(shown).map(({ id, section, version, label, rule, dataset, euOnly }) => ({ id, section, version, label, rule, dataset, eu_only: !!euOnly })),
      jurisdictions, groups: i.groups.map((g) => ({ code: g.code, name: g.name, kind: g.kind, members: g.members })) },
    coverage: { jurisdictions_in_scope: i.countries.length, jurisdictions_with_records: jurisdictions.filter((j) => j.has_records).length,
      observatory_developments: i.developments.length, research_publications: publications.length, export_control_records: [...geo.values()].filter((m) => m.length).length },
  };
}

// ------------------------------------------------------------------ Timeline (timelines@2)
export interface TimelineEvent {
  id: string; type: string; date: string; precision: 'day' | 'month' | 'year'; year: number; jurisdictions: string[]; title: string; key: string;
  href: string | null; source_url: string | null; dataset: string; detail: string | null;
}
export function computeTimelines(i: Inputs) {
  const ev: TimelineEvent[] = [];
  const undated: { type: string; jurisdictions: string[]; key: string }[] = [];
  const seen = new Set<string>();
  const add = (type: string, date: string | null | undefined, r: { key: string; title: string }, codes: string[], dataset: string, href: string | null, source: string | null, detail: string | null = null) => {
    const d = clean(date);
    if (!d) { undated.push({ type, jurisdictions: codes, key: r.key }); return; }
    const id = `${type}:${r.key}:${d}`;
    if (seen.has(id)) return;   // the same record, event and date only once
    seen.add(id);
    ev.push({ id, type, date: d, precision: precisionOf(d) as 'day' | 'month' | 'year', year: Number(d.slice(0, 4)), jurisdictions: codes, title: r.title, key: r.key, href, source_url: source, dataset, detail });
  };
  for (const r of i.law) {
    const codes = r.country ? [r.country] : [];
    const intro = r.introduced_on, adopted = clean(r.adopted_on), inForce = clean(r.in_force_on);
    if (intro) add('law_introduced', intro, r, codes, 'law-and-standards', hrefOf(r.key), r.url, human(r.subtype));
    // De-duplication: an adoption and an entry into force on the same day are one event.
    if (adopted && inForce && adopted === inForce) add('law_adopted_in_force', adopted, r, codes, 'law-and-standards', hrefOf(r.key), r.url, human(r.subtype));
    else {
      if (r.adopted_on) add('law_adopted', r.adopted_on, r, codes, 'law-and-standards', hrefOf(r.key), r.url, human(r.subtype));
      if (r.in_force_on) add('law_in_force', r.in_force_on, r, codes, 'law-and-standards', hrefOf(r.key), r.url, human(r.subtype));
    }
    if (!intro && !r.adopted_on && !r.in_force_on) undated.push({ type: 'law_adopted', jurisdictions: codes, key: r.key });
  }
  for (const r of i.institutions) add('institution_established', r.established_on, { key: r.key, title: r.name }, r.country ? [r.country] : [], 'law-and-standards', hrefOf(r.key), r.url ?? null,
    r.type ? INSTITUTION_TYPE_LABELS[r.type] ?? human(r.type) : null);
  for (const r of i.enforcement) {
    const decided = DECIDED_ENFORCEMENT.includes(r.procedural_status ?? '');
    add(decided ? 'enforcement_decision' : 'enforcement_action', decided ? r.decided_on ?? r.date_key : r.date_key, r, scaffoldCodes(r), 'enforcement', hrefOf(r.key, 'enforcement'), r.url, human(r.procedural_status));
  }
  for (const r of i.incidents) add('incident', r.date_key, r, scaffoldCodes(r), 'incident-map', hrefOf(r.key), r.url,
    COURT_REGULATOR_OUTCOMES.includes(r.legal_status ?? '') ? `Outcome: ${human(r.legal_status)}` : human(r.legal_status));
  const OBS_TYPE: Record<string, string> = { 'impact-assessments': 'impact_assessment', evaluations: 'evaluation', 'standards-implementation': 'standard', accountability: 'accountability' };
  for (const r of i.obs) add(OBS_TYPE[r.dataset]!, r.date, r, scaffoldCodes(r), r.dataset, hrefOf(r.key, r.dataset), r.url ?? null);
  for (const d of i.developments) add('development', d.event_date, d, scaffoldCodes(d), 'observatory-developments', `/observatories/${d.observatory}/`, d.source_url,
    [OBSERVATORY_NAMES[d.observatory] ?? d.observatory, DEV_KIND_LABELS[d.kind] ?? human(d.kind), d.source_publisher, d.evidence_status ? DEV_EVIDENCE_LABELS[d.evidence_status] : null].filter(Boolean).join(' · '));
  for (const m of i.models) add('model', m.announced_on, m, m.country ? [m.country] : [], 'ai-models', '/observatories/frontier-ai/', null, m.developer);
  const events = ev.sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title, 'en') || a.id.localeCompare(b.id));
  undated.sort((a, b) => a.type.localeCompare(b.type) || a.key.localeCompare(b.key));
  return {
    data: { types: TIMELINE_TYPES, events, undated },
    coverage: { events: events.length, undated: undated.length, jurisdictions: new Set(events.flatMap((e) => e.jurisdictions)).size,
      year_precision_only: events.filter((e) => e.precision === 'year').length },
  };
}

/** Events of a selection (the public route and the tests use the same function). */
export interface TimelineFilter { jurisdictions?: string[]; viaEu?: boolean; types?: string[]; from?: number; to?: number; q?: string }
export function selectTimeline(data: ReturnType<typeof computeTimelines>['data'], f: TimelineFilter) {
  const codes = f.jurisdictions ?? [];
  const euToo = !!f.viaEu && codes.some((c) => EU_MEMBERS.includes(c));
  const inJ = (js: string[]) => !codes.length || js.some((c) => codes.includes(c)) || (euToo && js.includes('EU'));
  const words = (f.q ?? '').toLowerCase().split(/\s+/).filter((w) => w.length > 1);
  const pick = (e: TimelineEvent) => inJ(e.jurisdictions) && (!f.types?.length || f.types.includes(e.type) || (e.type === 'law_adopted_in_force' && f.types.some((t) => t === 'law_adopted' || t === 'law_in_force')))
    && (f.from == null || e.year >= f.from) && (f.to == null || e.year <= f.to) && words.every((w) => e.title.toLowerCase().includes(w));
  const events = data.events.filter(pick).map((e) => (euToo && e.jurisdictions.includes('EU') && !e.jurisdictions.some((c) => codes.includes(c)) ? { ...e, via_eu: true } : e));
  const years: Record<number, Record<string, number>> = {};
  for (const e of data.events.filter((e) => inJ(e.jurisdictions) && (!f.types?.length || f.types.includes(e.type)) && words.every((w) => e.title.toLowerCase().includes(w)))) {
    const g = TIMELINE_TYPES[e.type]!.group;
    (years[e.year] ??= {})[g] = (years[e.year]![g] ?? 0) + 1;
  }
  const undated: Record<string, number> = {};
  for (const u of data.undated) if (inJ(u.jurisdictions) && (!f.types?.length || f.types.includes(u.type))) undated[u.type] = (undated[u.type] ?? 0) + 1;
  return { events, years, undated };
}

// ------------------------------------------------------------------ Trends (trends@3)
/** Per series: counts keyed by "<year or ''>|<codes>" (codes comma-joined, '' for no jurisdiction). */
export function computeTrends(i: Inputs, ref: string) {
  const series: Record<string, Map<string, number>> = Object.fromEntries(Object.keys(TREND_SERIES).map((k) => [k, new Map()]));
  const put = (id: string, year: number | null | undefined, codes: string[]) => { const k = `${year ?? ''}|${codes.join(',')}`; series[id]!.set(k, (series[id]!.get(k) ?? 0) + 1); };
  for (const r of i.law) {
    const codes = r.country ? [r.country] : [];
    if (r.kind === 'legal') { put('laws_adopted', yearOf(r.adopted_on), codes); put('laws_in_force', yearOf(r.in_force_recorded ?? null), codes); }
    if (r.kind === 'policy' && r.subtype === 'national_ai_strategy') put('strategies', yearOf(r.adopted_on), codes);
  }
  for (const r of i.institutions) put('institutions', yearOf(r.established_on), r.country ? [r.country] : []);
  for (const r of i.enforcement) put('enforcement', r.year ?? null, scaffoldCodes(r));
  for (const r of i.incidents) put('incidents', r.year ?? null, scaffoldCodes(r));
  const OBS: Record<string, string> = { 'impact-assessments': 'impact_assessments', evaluations: 'evaluations', 'standards-implementation': 'standards' };
  for (const r of i.obs) if (OBS[r.dataset]) put(OBS[r.dataset]!, r.year ?? null, scaffoldCodes(r));
  for (const d of i.developments) put('developments', yearOf(d.event_date), scaffoldCodes(d));
  for (const r of i.publications ?? []) put('research_publications', r.year ?? null, scaffoldCodes(r));
  // A series marked `whenPublished` is part of the output only while its dataset has published records (D4).
  const out = Object.fromEntries(Object.entries(series).filter(([id, m]) => !TREND_SERIES[id]!.whenPublished || m.size > 0).map(([id, m]) => [id, [...m.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([k, n]) => {
    const [y, c] = k.split('|');
    return { year: y ? Number(y) : null, codes: c ? c!.split(',') : [], n };
  })]));
  return { data: { reference_year: Number(ref.slice(0, 4)), series: out },
    coverage: { series: Object.keys(out).length, records: Object.values(out).reduce((s, xs) => s + xs.reduce((a, x) => a + x.n, 0), 0) } };
}

/** One selection of the trend series: all jurisdictions, some jurisdictions, or a group's members. */
export function selectTrends(data: ReturnType<typeof computeTrends>['data'], f: { jurisdictions?: string[]; members?: string[]; series?: string[] }) {
  const set = f.jurisdictions?.length ? f.jurisdictions : f.members ?? null;
  const ref = data.reference_year;
  // In the order of the definitions (a stored JSON object does not keep its key order).
  return Object.fromEntries(Object.keys(TREND_SERIES).filter((id) => data.series[id] && (!f.series?.length || f.series.includes(id))).map((id) => [id, data.series[id]!] as const).map(([id, xs]) => {
    const rows = set ? xs.filter((x) => x.codes.some((c) => set.includes(c))) : xs;
    const by = new Map<number, number>();
    let without = 0, after = 0;
    for (const x of rows) {
      if (x.year == null) { without += x.n; continue; }
      if (x.year > ref) { after += x.n; continue; }
      by.set(x.year, (by.get(x.year) ?? 0) + x.n);
    }
    const years = [...by.keys()].sort((a, b) => a - b);
    return [id, { ...TREND_SERIES[id]!, id, points: years.map((y) => ({ year: y, n: by.get(y)!, partial: y === ref })), total: rows.reduce((s, x) => s + x.n, 0),
      records_without_year: without, records_after_reference_year: after, partial_year: ref }];
  }));
}
