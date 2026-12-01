// Demo backend for the Analysis engine page (aipolicy 2.0 Phase 3, WP3.3): SAMPLE DATA ONLY. Every figure, hash, record
// key and name below is invented for the demo build (names end in "(demo)", record keys contain DEMO); the numbers are
// sample shapes, not live data. Nothing is saved or sent, and reloading resets everything. Real figures come from
// /admin/api/analysis (published records, written rules, no AI).
const ago = (h) => new Date(Date.now() - h * 3600e3).toISOString();
const H = (c) => 'sha256:' + c.repeat(64).slice(0, 64);
const LABELS = { signals: 'AIPolicy Signals', early_warning: 'Early-warning indicators', benchmark: 'Global AI Governance Benchmark (dimension values)', effectiveness: 'Governance effectiveness: descriptive relationships',
  policy_tech_gap: 'Policy–technology gap', comparison: 'Country comparison data', timelines: 'Regulatory and enforcement timelines', trends: 'Trend series' };
const COVERAGE = {
  signals: { signals: 24, recent: 7, jurisdictions: 6, year_precision_only: 1, not_assessed: 1 },
  early_warning: { indicators: 14, assessed: 5, above_threshold: 1 },
  benchmark: { jurisdictions_in_scope: 198, jurisdictions_with_any_value: 12, jurisdictions_with_a_dimension_value: 3 },
  effectiveness: { jurisdictions_in_scope: 198, jurisdictions_analysed: 14, excluded_no_law_record: 184 },
  policy_tech_gap: { pairs: 9, jurisdictions: 5, models_counted: 0, register_entries_with_stated_technology: 120 },
  comparison: { jurisdictions_with_records: 14, jurisdictions_in_scope: 198 },
  timelines: { events: 31, jurisdictions: 8, law_records_without_dates: 4 },
  trends: { series: 10, records_without_year: 40 },
};
const DEFAULTS = { enforcement_thresholds: { EUR: 1000000, USD: 1000000, GBP: 1000000 }, signal_recent_months: 12, ew_window_months: 12, ew_min_count: 5, ew_change_threshold: 0.5, benchmark_min_coverage: 0.5, benchmark_min_dimensions: 6, gap_min_technology_records: 3 };
const LIMITS = { signal_recent_months: [1, 60], ew_window_months: [3, 36], ew_min_count: [1, 1000], ew_change_threshold: [0.05, 10], benchmark_min_coverage: [0.2, 1], benchmark_min_dimensions: [1, 9], gap_min_technology_records: [1, 1000] };
const FEATURES = [['compare', 'Compare jurisdictions', true, ['comparison']], ['timeline', 'Timeline', true, ['timelines']], ['trends', 'Trends', true, ['trends']], ['signals', 'Signals', true, ['signals']],
  ['early_warning', 'Early-warning indicators', false, ['early_warning']], ['policy_tech_gap', 'Policy–technology gap', false, ['policy_tech_gap']],
  ['benchmark', 'Global AI Governance Benchmark (dimension values)', false, ['benchmark']], ['effectiveness', 'Governance effectiveness tables', false, ['effectiveness']]];
const PARTS = ['signals', 'early_warning', 'benchmark', 'effectiveness', 'policy_tech_gap', 'outputs'];
const state = {
  config: { ...DEFAULTS, enforcement_thresholds: { ...DEFAULTS.enforcement_thresholds } }, ranking: false, features: Object.fromEntries(FEATURES.map(([id, , on]) => [id, on])),
  methodology: PARTS.map((p, k) => ({ part: p, version: 1, status: 'draft', content_hash: H('abcdef0123456789'[k] + '7'), created_at: ago(30), approved_by: null, approved_at: null, approval_note: null, earlier_versions: [] })),
  runs: [{ id: 1, run_by: 'Sample Person (demo)', mode: 'manual', started_at: ago(30), finished_at: ago(30), stats: { recomputed: Object.keys(LABELS), new_methodology_drafts: 6 }, error: null }],
};
const last = (id, k) => ({ id: k + 1, output: id, query_version: `${id}@1`, reference_month: new Date().toISOString().slice(0, 7), input_hash: H('0123456789abcdef'[k] + 'd'), config: {}, coverage: COVERAGE[id],
  input_counts: { law: 40, incidents: 12, enforcement: 6 }, computed_by: 'Sample Person (demo)', computed_at: ago(30), last_checked_at: ago(2), duration_ms: 20 + k * 7 });
const RESULT = {
  signals: { signals: [{ id: 'SIG-LAW-IN-FORCE:intel_records:DEMO-1', rule: 'SIG-LAW-IN-FORCE', rule_version: 1, area: 'regulation', label: 'Binding AI instrument entered into force', event_date: '2026-06-01', date_precision: 'day', recent: true,
    jurisdiction: 'XA', title: 'Sample AI act (demo)', record_key: 'intel_records:DEMO-1', source_url: 'https://law.example.org/act', detail: {} }], note: 'Sample data (demo).' },
};

export function analysisDemo({ method, seg, body, me, can, ok, bad, log }) {
  if (seg[0] !== 'analysis') return null;
  if (!can('sources')) return bad(403, 'not_allowed');
  const admin = ['admin', 'super_admin'].includes(me.role) || me.accountRole === 'super_admin';
  const owner = me.accountRole === 'super_admin' || me.superAdmin === true || me.role === 'super_admin';
  const ids = Object.keys(LABELS);
  if (seg[1] === 'summary') return ok({
    outputs: ids.map((id, k) => ({ id, label: LABELS[id], last: last(id, k), stored_versions: 1 })), runs: state.runs,
    features: FEATURES.map(([id, label, def, outputs]) => ({ id, label, on: state.features[id], default: def, outputs })), config: state.config, config_defaults: DEFAULTS, config_limits: LIMITS,
    switches: { benchmark_ranking: state.ranking }, ranking_published: state.ranking && state.methodology.find((m) => m.part === 'benchmark').status === 'approved', methodology: state.methodology,
    ai_task: { task: 'analysis.summary', label: 'Analysis engine: monthly evidence summary (draft for a person)', enabled: false, mode: 'B', note: 'Registered disabled. (Sample data.)' },
    can_recompute: admin, can_configure: admin, can_approve: owner, sample: true,
  });
  if (seg[1] === 'outputs' && seg[2]) { const k = ids.indexOf(seg[2]); if (k < 0) return bad(404, 'not_found'); return ok({ ...last(seg[2], k), result: RESULT[seg[2]] ?? { note: 'Sample data (demo): the result of this output is not part of the demo.' } }); }
  if (seg[1] === 'recompute' && method === 'POST') {
    if (!admin) return bad(403, 'forbidden');
    state.runs.unshift({ id: state.runs.length + 1, run_by: me.name, mode: 'manual', started_at: new Date().toISOString(), finished_at: new Date().toISOString(), stats: { recomputed: body?.force ? ids : [], new_methodology_drafts: 0 }, error: null });
    log?.('recomputed the Analysis engine (demo)');
    return ok({ run_id: state.runs.length, outputs: Object.fromEntries(ids.map((id, k) => [id, { input_hash: last(id, k).input_hash, recomputed: !!body?.force, ms: 5 }])) });
  }
  if (seg[1] === 'config' && method === 'PUT') {
    if (!admin) return bad(403, 'forbidden');
    for (const [k, v] of Object.entries(body ?? {})) if (!LIMITS[k] || typeof v !== 'number' || v < LIMITS[k][0] || v > LIMITS[k][1]) return bad(400, 'invalid', { message: `${k}: out of range` });
    Object.assign(state.config, body); log?.('changed the Analysis engine settings (demo)');
    return ok({ config: state.config });
  }
  if (seg[1] === 'switches' && method === 'PUT') {
    if (!owner) return bad(403, 'super_admin_only', { message: 'Only a Super Administrator (the owner) changes an analysis switch.' });
    if (body?.on && state.methodology.find((m) => m.part === 'benchmark').status !== 'approved') return bad(409, 'methodology_not_approved', { message: 'The benchmark ranking can only be switched on while the benchmark methodology is approved by the owner.' });
    state.ranking = !!body?.on; log?.(`switched the analysis switch benchmark_ranking ${state.ranking ? 'on' : 'off'} (demo)`);
    return ok({ switches: { benchmark_ranking: state.ranking }, ranking_published: state.ranking });
  }
  if (seg[1] === 'features' && method === 'PUT') {
    if (!owner) return bad(403, 'super_admin_only', { message: 'Only a Super Administrator (the owner) publishes or withdraws an analysis feature.' });
    if (!(seg[2] in state.features) || typeof body?.on !== 'boolean') return bad(400, 'invalid');
    state.features[seg[2]] = body.on; log?.(`switched the public analysis feature ${seg[2]} ${body.on ? 'on' : 'off'} (demo)`);
    return ok({ features: state.features });
  }
  if (seg[1] === 'benchmark' && seg[2] === 'ranking-preview') return ok({ published: false, preview_only: true, note: 'INTERNAL PREVIEW — not published. (Sample data.)', ranking: [] });
  if (seg[1] === 'methodology' && seg[2]) {
    const m = state.methodology.find((x) => x.part === seg[2] && x.version === Number(seg[3]));
    if (!m) return bad(404, 'not_found');
    if (seg[4] === 'approve' && method === 'POST') {
      if (!owner) return bad(403, 'super_admin_only', { message: 'Only the owner (a Super Administrator) approves a methodology.' });
      if (!body?.note?.trim()) return bad(400, 'invalid');
      Object.assign(m, { status: 'approved', approved_by: me.name, approved_at: new Date().toISOString(), approval_note: body.note });
      log?.(`approved the analysis methodology ${m.part} v${m.version} (demo)`);
      return ok({ ok: true, methodology: state.methodology });
    }
    return ok({ part: m.part, version: m.version, body: `## ${m.part} (SAMPLE TEXT — demo build)\n\nThe real methodology is generated from the engine's definitions: docs/ANALYSIS-METHODOLOGY.md.` });
  }
  return null;
}
