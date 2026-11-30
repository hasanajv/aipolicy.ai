// aipolicy 2.0, Phase 3, WP3.3 — the COMPUTATIONS of the Analysis engine. Pure functions: the same inputs, configuration
// and reference month always give the same result (no clock, no randomness, no AI, fixed ordering). Each number carries
// the record keys behind it (capped lists say how many were left out) so that it can be traced and reproduced.
import {
  ADOPTED_STATUSES, BENCHMARK_COMPONENTS, BENCHMARK_DIMENSIONS, COURT_REGULATOR_OUTCOMES, DECIDED_ENFORCEMENT, EFFECTIVENESS_RELATIONS, EU_MEMBERS, EW_INDICATORS, EW_STATUS,
  GAP_TOPICS, IN_FORCE_STATUSES, SIGNAL_RULES, type AnalysisConfig, type GapStatus, type OutputId,
} from './definitions.js';
import type { Inputs, LawRow } from './inputs.js';

// ------------------------------------------------------------------ dates
/** 'YYYY-MM' when the date has month precision, else null. */
export const monthOf = (d: string | null | undefined) => (d && /^\d{4}-(0[1-9]|1[0-2])/.test(d) ? d.slice(0, 7) : null);
export const yearOf = (d: string | null | undefined) => (d && /^\d{4}(\b|-)/.test(d) ? Number(d.slice(0, 4)) : null);
export const precisionOf = (d: string | null | undefined): 'day' | 'month' | 'year' | 'none' => (!d ? 'none' : /^\d{4}-\d{2}-\d{2}/.test(d) ? 'day' : monthOf(d) ? 'month' : yearOf(d) != null ? 'year' : 'none');
/** Months between: addMonths('2026-11', -1) = '2026-10'. */
export function addMonths(m: string, k: number) {
  const t = Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1 + k;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
}
/** The event happened before the reference month (year-only dates: before the reference year). */
export function before(d: string | null | undefined, ref: string) {
  const m = monthOf(d);
  if (m) return m < ref;
  const y = yearOf(d);
  return y != null && y < Number(ref.slice(0, 4));
}
const inWindow = (d: string | null | undefined, from: string, to: string) => { const m = monthOf(d); return m != null && m >= from && m <= to; };

const CAP = 200;
/** A list of record keys, capped, with the full count (sorted for a stable result). */
export function keys(list: string[], cap = CAP) {
  const s = [...new Set(list)].sort();
  return s.length > cap ? { n: s.length, record_keys: s.slice(0, cap), record_keys_omitted: s.length - cap } : { n: s.length, record_keys: s };
}

// ------------------------------------------------------------------ shared facts
const isBinding = (r: LawRow) => r.binding === true && (r.kind === 'legal' || r.subtype === 'treaty');
const bindingInForce = (r: LawRow) => isBinding(r) && IN_FORCE_STATUSES.includes(r.status ?? '');
/** Law rows that apply to a jurisdiction: its own and, for an EU member state, the EU's. */
function lawFor(i: Inputs, code: string) {
  const eu = EU_MEMBERS.includes(code);
  return i.law.filter((r) => r.country === code || (eu && r.country === 'EU'));
}
const groupBy = <T>(xs: T[], f: (x: T) => string | null) => {
  const m = new Map<string, T[]>();
  for (const x of xs) { const k = f(x); if (k == null) continue; if (!m.has(k)) m.set(k, []); m.get(k)!.push(x); }
  return m;
};

// ------------------------------------------------------------------ 1. Signals
export interface Signal {
  id: string; rule: string; rule_version: number; area: string; label: string; event_date: string | null; date_precision: string; recent: boolean;
  jurisdiction: string | null; title: string; record_key: string; source_url: string | null; detail: Record<string, unknown>;
}
export function computeSignals(i: Inputs, cfg: AnalysisConfig, ref: string) {
  const out: Signal[] = [];
  const notAssessed: { record_key: string; reason: string }[] = [];
  const recentFrom = addMonths(ref, -cfg.signal_recent_months);
  const add = (ruleId: string, date: string | null, r: { key: string; country: string | null; title: string; url: string | null }, detail: Record<string, unknown> = {}) => {
    const rule = SIGNAL_RULES.find((x) => x.id === ruleId)!;
    if (!date || !before(date, ref)) return;   // undated or after the reference month: not a signal of this period
    const m = monthOf(date);
    out.push({ id: `${rule.id}:${r.key}`, rule: rule.id, rule_version: rule.version, area: rule.area, label: rule.label, event_date: date, date_precision: precisionOf(date),
      recent: m != null && m >= recentFrom, jurisdiction: r.country, title: r.title, record_key: r.key, source_url: r.url, detail });
  };
  for (const r of i.law) {
    if (isBinding(r) && ADOPTED_STATUSES.includes(r.status ?? '')) add('SIG-LAW-ADOPTED', r.adopted_on, r, { kind: r.kind, type: r.subtype, status: r.status });
    if (bindingInForce(r)) add('SIG-LAW-IN-FORCE', r.in_force_on, r, { kind: r.kind, type: r.subtype, status: r.status });
  }
  for (const r of i.enforcement) {
    if (!DECIDED_ENFORCEMENT.includes(r.procedural_status ?? '') || r.sanction_amount == null) continue;
    const cur = (r.sanction_currency ?? '').toUpperCase();
    const t = cfg.enforcement_thresholds[cur];
    if (t == null) { notAssessed.push({ record_key: r.key, reason: `no threshold for currency ${cur || '(none)'}` }); continue; }
    if (r.sanction_amount >= t) add('SIG-ENF-MAJOR', r.decided_on ?? r.date_key, r, { procedural_status: r.procedural_status, sanction_type: r.sanction_type, sanction_amount: r.sanction_amount, sanction_currency: cur, threshold: t });
  }
  for (const r of i.incidents) if (COURT_REGULATOR_OUTCOMES.includes(r.legal_status ?? '')) add('SIG-INC-OUTCOME', r.date_key, r, { legal_status: r.legal_status, sector: r.sector });
  for (const r of i.models) add('SIG-MODEL-NEW', r.announced_on, { ...r, url: null }, { developer: r.developer });
  for (const r of i.obs) if (r.dataset === 'evaluations') add('SIG-EVAL-NEW', r.date, { ...r, url: null });
  out.sort((a, b) => (b.event_date ?? '').localeCompare(a.event_date ?? '') || a.id.localeCompare(b.id));
  const by_rule = Object.fromEntries(SIGNAL_RULES.map((r) => [r.id, { total: out.filter((s) => s.rule === r.id).length, recent: out.filter((s) => s.rule === r.id && s.recent).length }]));
  return {
    data: { signals: out, by_rule, recent_window: { from: recentFrom, to: addMonths(ref, -1) }, not_assessed: notAssessed.sort((a, b) => a.record_key.localeCompare(b.record_key)) },
    coverage: { signals: out.length, recent: out.filter((s) => s.recent).length, jurisdictions: new Set(out.map((s) => s.jurisdiction).filter(Boolean)).size,
      year_precision_only: out.filter((s) => s.date_precision === 'year').length, not_assessed: notAssessed.length },
  };
}

// ------------------------------------------------------------------ 2. Early warning
const SOCIAL_SECTORS = ['social_benefits', 'employment', 'education', 'health', 'housing_and_planning', 'public_services', 'tax_and_revenue'];
const COMPUTE_RE = /export control|semiconductor|\bchips?\b|\bcompute\b|supercomput|data cent(re|er)/;
/** The dated records of each indicator: [record key, event date]. */
function indicatorRecords(i: Inputs): Record<string, [string, string | null][]> {
  const genai = new Set(i.tech_edges.filter((e) => e.technology === 'Generative AI').map((e) => e.id));
  const law = (f: (r: LawRow) => boolean, d: (r: LawRow) => string | null) => i.law.filter(f).map((r): [string, string | null] => [r.key, d(r)]);
  return {
    'EW-SAF-EVAL': i.obs.filter((r) => r.dataset === 'evaluations').map((r) => [r.key, r.date]),
    'EW-SAF-MODEL-RISK': i.models.filter((r) => r.risks.length > 0).map((r) => [r.key, r.announced_on]),
    'EW-GOV-STRAT': law((r) => r.kind === 'policy' && ['national_ai_strategy', 'action_plan'].includes(r.subtype ?? '') && r.status === 'adopted', (r) => r.adopted_on),
    'EW-GOV-INST': i.institutions.map((r) => [r.key, r.established_on]),
    'EW-TEC-GENAI': i.register.filter((r) => genai.has(r.id)).map((r) => [`algo_systems:${r.id}`, r.start_date]),
    'EW-TEC-MODEL': i.models.map((r) => [r.key, r.announced_on]),
    'EW-GEO-AGREE': law((r) => r.kind === 'agreement' && ADOPTED_STATUSES.includes(r.status ?? ''), (r) => r.adopted_on),
    'EW-GEO-COMPUTE': law((r) => COMPUTE_RE.test(r.text), (r) => r.adopted_on ?? r.published_on),
    'EW-SOC-INC': i.incidents.filter((r) => SOCIAL_SECTORS.includes(r.sector ?? '')).map((r) => [r.key, r.date_key]),
    'EW-SOC-REG': i.register.filter((r) => r.kind === 'official_register').map((r) => [`algo_systems:${r.id}`, r.start_date]),
    'EW-REG-BIND': law((r) => isBinding(r) && ADOPTED_STATUSES.includes(r.status ?? ''), (r) => r.adopted_on),
    'EW-REG-BILL': law((r) => r.kind === 'legal' && r.subtype === 'bill', (r) => r.introduced_on),
    'EW-INC-CASE': i.incidents.map((r) => [r.key, r.date_key]),
    'EW-INC-ENF': i.enforcement.filter((r) => DECIDED_ENFORCEMENT.includes(r.procedural_status ?? '')).map((r) => [r.key, r.decided_on ?? r.date_key]),
  };
}
export function computeEarlyWarning(i: Inputs, cfg: AnalysisConfig, ref: string) {
  const W = cfg.ew_window_months;
  const cur = { from: addMonths(ref, -W), to: addMonths(ref, -1) }, prev = { from: addMonths(ref, -2 * W), to: addMonths(ref, -W - 1) };
  const recs = indicatorRecords(i);
  const indicators = EW_INDICATORS.map((d) => {
    const rs = recs[d.id] ?? [];
    const c = rs.filter(([, dt]) => inWindow(dt, cur.from, cur.to)).map(([k]) => k);
    const p = rs.filter(([, dt]) => inWindow(dt, prev.from, prev.to)).map(([k]) => k);
    const change = p.length ? Math.round(((c.length - p.length) / p.length) * 1000) / 1000 : null;
    const status: keyof typeof EW_STATUS = c.length < cfg.ew_min_count ? 'insufficient_data'
      : (p.length === 0 || (change != null && change >= cfg.ew_change_threshold)) ? 'above_threshold' : 'within_threshold';
    const statement = status === 'insufficient_data' ? `Not assessed: ${c.length} month-dated record(s) in the current window, fewer than the minimum of ${cfg.ew_min_count}.`
      : `${c.length} record(s) dated ${cur.from} to ${cur.to}, against ${p.length} dated ${prev.from} to ${prev.to}${change != null ? ` (${change >= 0 ? '+' : ''}${Math.round(change * 100)} %)` : ''}. ${EW_STATUS[status]}.`;
    return { id: d.id, version: d.version, area: d.area, label: d.label, kind: 'indicator' as const, is_prediction: false,
      current: { ...cur, ...keys(c) }, previous: { ...prev, ...keys(p) }, change, threshold: { min_count: cfg.ew_min_count, change: cfg.ew_change_threshold }, status, statement,
      records_total: rs.length, records_without_month: rs.filter(([, dt]) => !monthOf(dt)).length };
  });
  return {
    data: { windows: { current: cur, previous: prev }, indicators },
    coverage: { indicators: indicators.length, assessed: indicators.filter((x) => x.status !== 'insufficient_data').length, above_threshold: indicators.filter((x) => x.status === 'above_threshold').length,
      by_area: Object.fromEntries([...new Set(indicators.map((x) => x.area))].map((a) => [a, { indicators: indicators.filter((x) => x.area === a).length, assessed: indicators.filter((x) => x.area === a && x.status !== 'insufficient_data').length }])) },
  };
}

// ------------------------------------------------------------------ 3. Benchmark
const CODE_VALUE: Record<string, number> = { yes: 1, participating: 1, observing: 0.5, no: 0, not_member: 0 };
interface ComponentValue { id: string; value: number | null; not_applicable?: boolean; evidence: string[] }
function componentValues(i: Inputs) {
  const obs = groupBy(i.gov_observations, (o) => `${o.indicator_id}|${o.jurisdiction}`);
  const types = new Map(i.gov_indicators.map((g) => [g.id, g.value_type]));
  const facts: Record<string, (code: string) => string[]> = {
    'LS-BINDING-IN-FORCE': (c) => lawFor(i, c).filter(bindingInForce).map((r) => r.key),
    'LS-STRATEGY': (c) => i.law.filter((r) => r.country === c && r.subtype === 'national_ai_strategy' && r.status === 'adopted').map((r) => r.key),
    'LS-INSTITUTION': (c) => i.institutions.filter((r) => r.country === c).map((r) => r.key),
    'SI-ADOPTION': (c) => i.obs.filter((r) => r.dataset === 'standards-implementation' && r.country === c).map((r) => r.key),
    'EN-DECISION': (c) => i.enforcement.filter((r) => r.country === c && DECIDED_ENFORCEMENT.includes(r.procedural_status ?? '')).map((r) => r.key),
    'IM-OUTCOME': (c) => i.incidents.filter((r) => r.country === c && COURT_REGULATOR_OUTCOMES.includes(r.legal_status ?? '')).map((r) => r.key),
    'AR-OFFICIAL': (c) => i.register.filter((r) => r.jurisdiction === c && r.kind === 'official_register').map((r) => `algo_systems:${r.id}`),
    'AC-MECHANISM': (c) => i.obs.filter((r) => r.dataset === 'accountability' && r.country === c).map((r) => r.key),
    'IA-PUBLISHED': (c) => i.obs.filter((r) => r.dataset === 'impact-assessments' && r.country === c).map((r) => r.key),
  };
  return (code: string): ComponentValue[] => BENCHMARK_COMPONENTS.map((k) => {
    if (k.kind === 'record') {
      const ev = facts[k.id]!(code);
      return { id: k.id, value: ev.length ? 1 : null, evidence: keys(ev, 20).record_keys };
    }
    const os = obs.get(`${k.id}|${code}`) ?? [];
    if (!os.length) return { id: k.id, value: null, evidence: [] };
    const latest = os.reduce((a, b) => (b.period > a.period || (b.period === a.period && Number(b.id) > Number(a.id)) ? b : a));
    const ev = [`gov_observations:${latest.id}`];
    if (latest.value_status === 'not_applicable') return { id: k.id, value: null, not_applicable: true, evidence: ev };
    if (latest.value_status !== 'value') return { id: k.id, value: null, evidence: ev };
    const t = types.get(k.id);
    if (t === 'count' || t === 'amount') return { id: k.id, value: latest.value_number == null ? null : latest.value_number > 0 ? 1 : 0, evidence: ev };
    const v = latest.value_code != null ? CODE_VALUE[latest.value_code] : undefined;
    return { id: k.id, value: v ?? null, evidence: ev };
  });
}
const round3 = (x: number) => Math.round(x * 1000) / 1000;
export function computeBenchmark(i: Inputs, cfg: AnalysisConfig) {
  const values = componentValues(i);
  const jurisdictions = i.countries.map((c) => {
    const cv = values(c.code);
    const dimensions: Record<string, unknown> = {};
    let any = false;
    for (const d of BENCHMARK_DIMENSIONS) {
      const comps = cv.filter((v) => BENCHMARK_COMPONENTS.find((k) => k.id === v.id)!.dimension === d.id && !v.not_applicable);
      const withValue = comps.filter((v) => v.value != null);
      const coverage = comps.length ? round3(withValue.length / comps.length) : 0;
      const sufficient = withValue.length > 0 && coverage >= cfg.benchmark_min_coverage;
      if (withValue.length) any = true;
      dimensions[d.id] = { value: sufficient ? round3(withValue.reduce((s, v) => s + v.value!, 0) / withValue.length) : null, coverage, components: comps.length,
        components_with_value: withValue.length, sufficient, values: Object.fromEntries(withValue.map((v) => [v.id, { value: v.value, evidence: v.evidence }])) };
    }
    return { code: c.code, name: c.name, kind: c.kind, any_value: any, dimensions };
  });
  const per = Object.fromEntries(BENCHMARK_DIMENSIONS.map((d) => [d.id, {
    jurisdictions_with_any_value: jurisdictions.filter((j) => (j.dimensions[d.id] as any).components_with_value > 0).length,
    jurisdictions_with_value: jurisdictions.filter((j) => (j.dimensions[d.id] as any).sufficient).length }]));
  return {
    data: { min_coverage: cfg.benchmark_min_coverage, jurisdictions: jurisdictions.filter((j) => j.any_value) },
    coverage: { jurisdictions_in_scope: jurisdictions.length, jurisdictions_with_any_value: jurisdictions.filter((j) => j.any_value).length,
      jurisdictions_with_a_dimension_value: jurisdictions.filter((j) => Object.values(j.dimensions).some((d: any) => d.sufficient)).length, dimensions: per },
  };
}
/** The overall ordering — computed ONLY behind the switch (public) or as an internal admin preview. Never published by default. */
export function benchmarkRanking(bench: ReturnType<typeof computeBenchmark>['data'], cfg: AnalysisConfig) {
  const rows = bench.jurisdictions.map((j) => {
    const vals = Object.values(j.dimensions).map((d: any) => d.value).filter((v): v is number => v != null);
    return { code: j.code, name: j.name, dimensions_with_value: vals.length, mean: vals.length ? round3(vals.reduce((a, b) => a + b, 0) / vals.length) : null };
  }).filter((r) => r.dimensions_with_value >= cfg.benchmark_min_dimensions && r.mean != null)
    .sort((a, b) => b.mean! - a.mean! || a.code.localeCompare(b.code));
  let rank = 0, last: number | null = null;
  return rows.map((r, k) => { if (r.mean !== last) { rank = k + 1; last = r.mean; } return { ...r, rank }; });
}

// ------------------------------------------------------------------ 4. Effectiveness (descriptive)
export function computeEffectiveness(i: Inputs) {
  const lawCountries = new Set(i.law.map((r) => r.country).filter(Boolean) as string[]);
  const population = i.countries.map((c) => c.code).filter((c) => lawCountries.has(c));
  const govYes = (ind: string) => new Set(i.gov_observations.filter((o) => o.indicator_id === ind && o.value_status === 'value' && o.value_code === 'yes').map((o) => o.jurisdiction));
  const leg01 = govYes('GOV-LEG-01'), ins01 = govYes('GOV-INS-01');
  const lawExposed = (c: string) => lawFor(i, c).some(bindingInForce) || leg01.has(c);
  const instExposed = (c: string) => i.institutions.some((r) => r.country === c) || ins01.has(c);
  const enfOutcome = (c: string) => i.enforcement.some((r) => r.country === c && DECIDED_ENFORCEMENT.includes(r.procedural_status ?? '')) || i.incidents.some((r) => r.country === c && COURT_REGULATOR_OUTCOMES.includes(r.legal_status ?? ''));
  const iaOutcome = (c: string) => i.obs.some((r) => r.dataset === 'impact-assessments' && r.country === c);
  const fns: Record<string, [(c: string) => boolean, (c: string) => boolean]> = { 'REL-LAW-ENF': [lawExposed, enfOutcome], 'REL-INST-ENF': [instExposed, enfOutcome], 'REL-LAW-IA': [lawExposed, iaOutcome] };
  const cell = (cs: string[], out: (c: string) => boolean) => {
    const w = cs.filter(out);
    return { jurisdictions: cs.length, with_outcome: w.length, share_with_outcome: cs.length ? round3(w.length / cs.length) : null, codes: cs, codes_with_outcome: w };
  };
  const relations = EFFECTIVENESS_RELATIONS.map((r) => {
    const [exp, out] = fns[r.id]!;
    const e = population.filter(exp), ne = population.filter((c) => !exp(c));
    const a = cell(e, out), b = cell(ne, out);
    return { id: r.id, version: r.version, label: r.label, exposed: a, not_exposed: b,
      difference_in_shares: a.share_with_outcome != null && b.share_with_outcome != null ? round3(a.share_with_outcome - b.share_with_outcome) : null,
      causal_claim: false, kind: 'descriptive association' };
  });
  return { data: { population: population.length, relations }, coverage: { jurisdictions_in_scope: i.countries.length, jurisdictions_analysed: population.length, excluded_no_law_record: i.countries.length - population.length } };
}

// ------------------------------------------------------------------ 5. Policy–technology gap
export function computeGap(i: Inputs, cfg: AnalysisConfig) {
  const tech = groupBy(i.tech_edges, (e) => e.id);
  const regById = new Map(i.register.map((r) => [r.id, r]));
  const countries = new Map(i.countries.map((c) => [c.code, c.name]));
  const rows: any[] = [];
  for (const t of GAP_TOPICS) {
    const re = new RegExp(t.regulation_keywords);
    const regKeys = groupBy([...tech.entries()].filter(([, es]) => es.some((e) => t.register_technologies.includes(e.technology))).map(([id]) => regById.get(id)!).filter(Boolean), (r) => r.jurisdiction);
    const inc = groupBy(i.incidents.filter((r) => t.incident_system_types.includes(r.system_type ?? '')), (r) => r.country);
    const mod = t.models ? groupBy(i.models, (r) => r.country) : new Map();
    const codes = [...new Set([...regKeys.keys(), ...inc.keys(), ...mod.keys()])].filter((c) => countries.has(c)).sort();
    for (const c of codes) {
      const r = (regKeys.get(c) ?? []).map((x) => `algo_systems:${x.id}`), n = (inc.get(c) ?? []).map((x) => x.key), m = (mod.get(c) ?? []).map((x: any) => x.key);
      const total = r.length + n.length + m.length;
      if (total < cfg.gap_min_technology_records) continue;
      const law = lawFor(i, c);
      const topical = law.filter((x) => re.test(x.text));
      const topicBinding = topical.filter(bindingInForce), topicOther = topical.filter((x) => !bindingInForce(x)), general = law.filter(bindingInForce);
      const status: GapStatus = topicBinding.length ? 'topic_binding_recorded' : general.length ? 'general_binding_only' : topicOther.length ? 'non_binding_only' : 'no_instrument_recorded';
      rows.push({ topic: t.id, jurisdiction: c, name: countries.get(c), status,
        technology: { total, register_entries: keys(r, 20), incidents: keys(n, 20), models: keys(m, 20) },
        regulation: { topic_binding_in_force: keys(topicBinding.map((x) => x.key), 20), topic_other: keys(topicOther.map((x) => x.key), 20), binding_in_force_any_topic: keys(general.map((x) => x.key), 20),
          via_eu: EU_MEMBERS.includes(c) && law.some((x) => x.country === 'EU' && (bindingInForce(x) || re.test(x.text))) } });
    }
  }
  const byTopic = Object.fromEntries(GAP_TOPICS.map((t) => [t.id, Object.fromEntries(['no_instrument_recorded', 'non_binding_only', 'general_binding_only', 'topic_binding_recorded'].map((s) => [s, rows.filter((x) => x.topic === t.id && x.status === s).length]))]));
  return { data: { rows, by_topic: byTopic }, coverage: { pairs: rows.length, jurisdictions: new Set(rows.map((r) => r.jurisdiction)).size, models_counted: i.models.length,
    register_entries_with_stated_technology: tech.size } };
}

// ------------------------------------------------------------------ 6. Comparison, timelines, trends
export function computeComparison(i: Inputs) {
  const codes = new Set<string>();
  for (const xs of [i.law, i.institutions, i.enforcement, i.incidents, i.obs] as { country: string | null }[][]) for (const r of xs) if (r.country) codes.add(r.country);
  for (const r of i.register) if (r.jurisdiction) codes.add(r.jurisdiction);
  for (const o of i.gov_observations) codes.add(o.jurisdiction);
  const names = new Map(i.countries.map((c) => [c.code, c.name]));
  const rows = [...codes].filter((c) => names.has(c)).sort().map((c) => {
    const law = i.law.filter((r) => r.country === c);
    const k = (xs: { key: string }[]) => keys(xs.map((x) => x.key), 50);
    return { code: c, name: names.get(c),
      figures: {
        law_records: k(law), binding_in_force: k(law.filter(bindingInForce)), binding_in_force_via_eu: EU_MEMBERS.includes(c) ? k(i.law.filter((r) => r.country === 'EU' && bindingInForce(r))) : null,
        national_strategies: k(law.filter((r) => r.subtype === 'national_ai_strategy' && r.status === 'adopted')), institutions: k(i.institutions.filter((r) => r.country === c)),
        enforcement_records: k(i.enforcement.filter((r) => r.country === c)), enforcement_decisions: k(i.enforcement.filter((r) => r.country === c && DECIDED_ENFORCEMENT.includes(r.procedural_status ?? ''))),
        incidents: k(i.incidents.filter((r) => r.country === c)), incidents_with_outcome: k(i.incidents.filter((r) => r.country === c && COURT_REGULATOR_OUTCOMES.includes(r.legal_status ?? ''))),
        register_entries_official: { n: i.register.filter((r) => r.jurisdiction === c && r.kind === 'official_register').length },
        register_entries_all: { n: i.register.filter((r) => r.jurisdiction === c).length },
        impact_assessments: k(i.obs.filter((r) => r.dataset === 'impact-assessments' && r.country === c)), evaluations: k(i.obs.filter((r) => r.dataset === 'evaluations' && r.country === c)),
        accountability_mechanisms: k(i.obs.filter((r) => r.dataset === 'accountability' && r.country === c)), standards_adoptions: k(i.obs.filter((r) => r.dataset === 'standards-implementation' && r.country === c)),
        governance_values: { n: i.gov_observations.filter((o) => o.jurisdiction === c && o.value_status === 'value').length, record_keys: i.gov_observations.filter((o) => o.jurisdiction === c && o.value_status === 'value').map((o) => `gov_observations:${o.id}`) },
      } };
  });
  return { data: { jurisdictions: rows }, coverage: { jurisdictions_with_records: rows.length, jurisdictions_in_scope: i.countries.length } };
}

export function computeTimelines(i: Inputs) {
  const ev: any[] = [];
  for (const r of i.law) {
    if (r.adopted_on && ADOPTED_STATUSES.includes(r.status ?? '')) ev.push({ date: r.adopted_on, precision: precisionOf(r.adopted_on), event: 'adopted', binding: isBinding(r), kind: r.kind, type: r.subtype, jurisdiction: r.country, title: r.title, record_key: r.key, source_url: r.url });
    if (r.in_force_on && IN_FORCE_STATUSES.includes(r.status ?? '')) ev.push({ date: r.in_force_on, precision: precisionOf(r.in_force_on), event: 'in_force', binding: isBinding(r), kind: r.kind, type: r.subtype, jurisdiction: r.country, title: r.title, record_key: r.key, source_url: r.url });
  }
  for (const r of i.enforcement) if (DECIDED_ENFORCEMENT.includes(r.procedural_status ?? '') && (r.decided_on ?? r.date_key))
    ev.push({ date: r.decided_on ?? r.date_key, precision: precisionOf(r.decided_on ?? r.date_key), event: 'enforcement_decision', binding: null, kind: 'enforcement', type: r.procedural_status, jurisdiction: r.country, title: r.title, record_key: r.key, source_url: r.url });
  const events = ev.filter((e) => precisionOf(e.date) !== 'none').sort((a, b) => b.date.localeCompare(a.date) || a.record_key.localeCompare(b.record_key) || a.event.localeCompare(b.event));
  return { data: { events }, coverage: { events: events.length, jurisdictions: new Set(events.map((e) => e.jurisdiction).filter(Boolean)).size, law_records_without_dates: i.law.filter((r) => !r.adopted_on && !r.in_force_on).length } };
}

export function computeTrends(i: Inputs, ref: string) {
  const lastYear = Number(ref.slice(0, 4));
  const series: Record<string, [string, string | null][]> = {
    binding_instruments_adopted: i.law.filter((r) => isBinding(r) && ADOPTED_STATUSES.includes(r.status ?? '')).map((r) => [r.key, r.adopted_on]),
    national_strategies_adopted: i.law.filter((r) => r.subtype === 'national_ai_strategy' && r.status === 'adopted').map((r) => [r.key, r.adopted_on]),
    agreements_adopted: i.law.filter((r) => r.kind === 'agreement' && ADOPTED_STATUSES.includes(r.status ?? '')).map((r) => [r.key, r.adopted_on]),
    institutions_established: i.institutions.map((r) => [r.key, r.established_on]),
    enforcement_decisions: i.enforcement.filter((r) => DECIDED_ENFORCEMENT.includes(r.procedural_status ?? '')).map((r) => [r.key, r.decided_on ?? r.date_key]),
    incidents: i.incidents.map((r) => [r.key, r.date_key]),
    register_entries_started_official: i.register.filter((r) => r.kind === 'official_register').map((r) => [`algo_systems:${r.id}`, r.start_date]),
    evaluations_published: i.obs.filter((r) => r.dataset === 'evaluations').map((r) => [r.key, r.date]),
    impact_assessments: i.obs.filter((r) => r.dataset === 'impact-assessments').map((r) => [r.key, r.date]),
    models_announced: i.models.map((r) => [r.key, r.announced_on]),
  };
  const out = Object.fromEntries(Object.entries(series).map(([id, rs]) => {
    const by = new Map<number, number>();
    for (const [, d] of rs) { const y = yearOf(d); if (y != null && y <= lastYear) by.set(y, (by.get(y) ?? 0) + 1); }
    const years = [...by.keys()].sort((a, b) => a - b);
    return [id, { points: years.map((y) => ({ year: y, n: by.get(y)! })), records_total: rs.length, records_without_year: rs.filter(([, d]) => yearOf(d) == null).length,
      records_after_reference_year: rs.filter(([, d]) => (yearOf(d) ?? 0) > lastYear).length, partial_year: lastYear }];
  }));
  return { data: { series: out }, coverage: { series: Object.keys(out).length, records_without_year: Object.values(out).reduce((s, x: any) => s + x.records_without_year, 0) } };
}

/** Runs one output's computation. */
export function computeOutput(id: OutputId, i: Inputs, cfg: AnalysisConfig, ref: string): { data: unknown; coverage: Record<string, unknown> } {
  switch (id) {
    case 'signals': return computeSignals(i, cfg, ref);
    case 'early_warning': return computeEarlyWarning(i, cfg, ref);
    case 'benchmark': return computeBenchmark(i, cfg);
    case 'effectiveness': return computeEffectiveness(i);
    case 'policy_tech_gap': return computeGap(i, cfg);
    case 'comparison': return computeComparison(i);
    case 'timelines': return computeTimelines(i);
    case 'trends': return computeTrends(i, ref);
  }
}
/** The part of the configuration each output reads (and hashes). */
export function configFor(id: OutputId, cfg: AnalysisConfig): Record<string, unknown> {
  switch (id) {
    case 'signals': return { enforcement_thresholds: cfg.enforcement_thresholds, signal_recent_months: cfg.signal_recent_months };
    case 'early_warning': return { ew_window_months: cfg.ew_window_months, ew_min_count: cfg.ew_min_count, ew_change_threshold: cfg.ew_change_threshold };
    case 'benchmark': return { benchmark_min_coverage: cfg.benchmark_min_coverage };
    case 'policy_tech_gap': return { gap_min_technology_records: cfg.gap_min_technology_records };
    default: return {};
  }
}
