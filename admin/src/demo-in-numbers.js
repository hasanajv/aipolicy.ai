// Demo backend for "In numbers" and risk profiles (Monday prompt of 7 Dec 2026, Phase 8): SAMPLE DATA ONLY, marked demo.
// Every figure and record below is invented (titles end in "(sample)"); nothing is computed, saved or sent, and reloading
// resets everything. Real figures come from GET /numbers and /risk-profiles of the API (published records only).
const today = new Date().toISOString().slice(0, 10);
const F = (id, label, value, o = {}) => ({ id, label, kind: 'count', value, unit: 'records', headline: true, ...o });
const BLOCKS = [
  { key: 'enforcement', name: 'AI Enforcement & Litigation Tracker (sample)', as_of: today, hidden_until_live: false,
    base: { label: 'Published records', records: 42, awaiting_review: 9, awaiting_share: 0.214, awaiting_note: true }, complete_back_to: { date: null, research_key: 'enforcement' },
    figures: [F('actions', 'Decisions, judgments and open matters in our database (sample)', 42), F('jurisdictions', 'Jurisdictions with a recorded action (sample)', 11, { unit: 'jurisdictions' }),
      F('fines', 'Decisions with a fine (sample)', 14), { id: 'largest_fine', label: 'Largest fine in EUR (sample)', kind: 'max', value: 1200000, unit: 'EUR', currency: 'EUR' }],
    charts: [{ id: 'per_year', title: 'Decisions and judgments per year (sample)', form: 'years', unit: 'records', base: 42, undated: 3, percent: false, rows: [{ code: '2024', n: 9, label: '2024' }, { code: '2025', n: 17, label: '2025' }, { code: '2026', n: 13, label: '2026' }] },
      { id: 'fines_by_currency', title: 'Fines by currency (sample)', form: 'table', unit: 'decisions', base: 14, percent: false, rows: [{ code: 'EUR', label: 'EUR', n: 10, extra: { median: 50000, max: 1200000 } }, { code: 'USD', label: 'USD', n: 4, extra: { median: 250000, max: 900000 } }], columns: [{ key: 'median', label: 'Median' }, { key: 'max', label: 'Largest' }] }],
    not_counted: ['Fines by legal basis: legal bases are cited as written, not coded consistently (sample note).'] },
  { key: 'incident-map', name: 'AI Incident Map (sample)', as_of: today, hidden_until_live: false,
    base: { label: 'Published cases', records: 12, awaiting_review: null, awaiting_share: null, awaiting_note: false }, complete_back_to: { date: '2026-01-01', research_key: 'incidents' },
    figures: [F('cases', 'Documented cases in our database (sample)', 12), { id: 'established', label: 'Cases with an established outcome (sample)', kind: 'share', value: 5, n: 5, base: 12, pct: null, unit: 'records' }],
    charts: [{ id: 'by_harm', title: 'Cases by type of harm (sample)', form: 'bars', unit: 'records', base: 12, percent: false, multi: true, rows: [{ code: 'discrimination', label: 'Discrimination', n: 6 }, { code: 'privacy_or_data_protection_violation', label: 'Privacy or data protection violation', n: 4 }] }],
    not_counted: [] },
];
const RISKS = [
  { risk: 'algorithmic_discrimination', label: 'Algorithmic discrimination', definition: 'Unequal treatment of people or groups by AI systems.', evidence_level: 'documented_event', links: 40, checked: 10, wrong: 0, unclear: 1, error_rate: 0, sample_needed: 8,
    sample_ok: true, error_ok: true, steps_with_records: 4, eligible: true, live: true, gap_ready: false, reasons: [], per_step: { harm: 12, thresholds: 0, rules: 15, applied: 2, testing: 4, enforcement: 5, remedy: 0 } },
  { risk: 'bio_chem_misuse', label: 'Biological and chemical misuse risks', definition: 'AI that could help create biological or chemical weapons.', evidence_level: 'potential_risk', links: 6, checked: 0, wrong: 0, unclear: 0, error_rate: null, sample_needed: 2,
    sample_ok: false, error_ok: false, steps_with_records: 2, eligible: true, live: false, gap_ready: false, reasons: ['0 of 6 links checked; at least 2 (20%) needed.'], per_step: { harm: 0, thresholds: 4, rules: 2, applied: 0, testing: 0, enforcement: 0, remedy: 0 } },
];
const LINKS = [
  { risk: 'algorithmic_discrimination', step: 'harm', record_key: 'im_cases:IM-SAMPLE1', dataset: 'incident-map', public_id: 'IM-SAMPLE1', title: 'Sample welfare scoring case (sample)', country: 'NL', date: '2025-04-01', basis: 'rule: an Incident Map case documents a harm that occurred', verdict: null },
  { risk: 'algorithmic_discrimination', step: 'rules', record_key: 'intel_records:sample-1', dataset: 'law-and-standards', public_id: 'LS-SAMPLE1', title: 'Sample anti-discrimination act (sample)', country: 'FR', date: '2024-01-01', basis: 'keyword rule of the taxonomy (v2): "Algorithmic discrimination"', verdict: 'ok' },
];

export function inNumbersDemo({ method, seg, q, body, can, ok, bad, log }) {
  if (seg[0] !== 'numbers' && seg[0] !== 'risk-profiles') return null;
  if (!can('observatories')) return bad(403, 'not_allowed');
  if (seg[0] === 'numbers') return seg[1] ? (BLOCKS.find((b) => b.key === seg[1]) ? ok(BLOCKS.find((b) => b.key === seg[1])) : bad(404, 'not_found')) : ok({ items: BLOCKS });
  if (!seg[1]) return ok({ items: RISKS, rules: { sample_share: 0.2, max_error: 0.1, min_steps: 2 } });
  if (method === 'GET' && seg[2] === 'links') {
    const v = q?.verdict;
    const items = LINKS.filter((l) => l.risk === seg[1] && (!v || (v === 'unchecked' ? l.verdict == null : l.verdict === v)));
    return ok({ status: RISKS.find((r) => r.risk === seg[1]) ?? null, items, count: items.length });
  }
  if (method === 'POST' && seg[2] === 'checks') {
    const l = LINKS.find((x) => x.risk === seg[1] && x.record_key === body?.record_key);
    if (!l || !['ok', 'wrong', 'unclear'].includes(body?.verdict)) return bad(400, 'invalid');
    l.verdict = body.verdict; log(`checked a risk-profile link: ${body.verdict} (sample)`);
    return ok({ ok: true, id: 1, step: l.step });
  }
  return ok({ public: null });
}
