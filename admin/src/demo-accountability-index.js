// Demo backend for Research → Index (the aipolicy AI Accountability Index; Monday prompt of 7 Dec 2026, Phase 6):
// SAMPLE DATA ONLY, marked demo. The jurisdictions are invented ("Country A (sample)" …, codes XA–XF that no country
// uses), so no real jurisdiction is shown with an invented score; every evidence link points to example.org. Nothing is
// fetched, saved or sent, and reloading resets everything. Real editions come from /admin/api/accountability-index.
const PILLARS = [
  ['rules', 1, 'Rules'], ['practice', 2, 'Rules in practice'], ['visible', 3, 'Visible systems'],
  ['tested', 4, 'Tested systems'], ['enforcement', 5, 'Enforcement'], ['redress', 6, 'Redress'],
].map(([id, n, name]) => ({ id, n, name, measures: `${name} (sample description)` }));
// The indicator set of method 1.1 (api/src/modules/accountability-index/indicators.ts): 28 indicators, D3 "Remedies
// documented" removed (Phase 6 check, finding 12). Only the identifiers follow the method; names and values are samples.
const IDS = { rules: ['R1', 'R2', 'R3', 'R4', 'R5'], practice: ['P1', 'P2', 'P3', 'P4', 'P5'], visible: ['V1', 'V2', 'V3', 'V4', 'V5'],
  tested: ['T1', 'T2', 'T3', 'T4'], enforcement: ['E1', 'E2', 'E3', 'E4', 'E5'], redress: ['D1', 'D2', 'D4', 'D5'] };
const OF = Object.fromEntries(Object.entries(IDS).map(([k, v]) => [k, v.length]));
const INDICATORS = PILLARS.flatMap((p) => IDS[p.id].map((id, i) => ({ id, pillar: p.id, name: `Sample indicator ${i + 1} of ${p.name}` })));
const day = (d) => { const t = new Date(); t.setDate(t.getDate() - d); return t.toISOString(); };
const month = new Date().toISOString().slice(0, 7);

// [code, name, score or null, recorded per pillar]
const UNITS = [
  ['XA', 'Country A (sample)', 71.4, [5, 4, 5, 4, 5, 4]], ['XB', 'Country B (sample)', 63.0, [5, 4, 4, 4, 4, 4]],
  ['XC', 'Country C (sample)', 48.2, [4, 4, 4, 4, 4, 4]], ['XD', 'Country D (sample)', 39.5, [5, 4, 4, 4, 4, 4]],
  ['XE', 'Country E (sample)', 22.8, [4, 4, 4, 4, 4, 4]], ['XF', 'Country F (sample)', null, [5, 1, 3, 2, 4, 0]],
];
const needed = (of) => Math.ceil(of * 0.8);
const coverage = UNITS.map(([code, name, score, rec], k) => ({
  code, name, kind: 'country', scored: score != null, score, gap: score == null ? null : +(12 - k * 3).toFixed(1), rank_text: score == null ? null : `${k + 1} (${Math.max(1, k)}–${Math.min(5, k + 2)})`,
  pillars: Object.fromEntries(PILLARS.map((p, i) => { const of = OF[p.id]; const complete = rec[i] >= needed(of); return [p.id, { recorded: rec[i], of, needed: needed(of), complete, score: score == null || !rec[i] ? null : Math.max(0, Math.min(100, score + (i - 2) * 4)) }]; })),
}));
const evidence = (u) => INDICATORS.map((ind, j) => ({ indicator: ind.id, value: (j + u.code.charCodeAt(1)) % 5 === 0 ? null : ((j * 7 + u.code.charCodeAt(1)) % 3) / 2,
  records: [{ dataset: 'sample-database', id: `${u.code}-${ind.id}`, title: `Sample record for ${ind.id} (demo)`, page: 'https://example.org/sample-record', official_url: 'https://example.org/official' }] }));
const scored = coverage.filter((u) => u.scored);
const wrap = (u) => ({ code: u.code, name: u.name, score: u.score, rank_text: u.rank_text, gap: u.gap, evidence: evidence(u) });
const robustness = { country: {
  scenarios: ['equal', 'practice', 'visibility', 'consequences', ...PILLARS.map((p) => `without_${p.id}`)].flatMap((w) => ['arithmetic', 'geometric'].map((a) => ({ id: `${w}/${a}`, weighting: w, aggregation: a, label: `${w}, ${a} (sample)` }))),
  ranks: Object.fromEntries(scored.map((u, k) => [u.code, { central: k + 1, low: Math.max(1, k), high: Math.min(scored.length, k + 2), by_scenario: {} }])),
  consistency: Object.fromEntries(PILLARS.map((p, i) => [p.id, { alpha: i === 3 ? null : 0.6 + i * 0.05, units: scored.length, items: OF[p.id], note: i === 3 ? 'too few scored units (sample)' : 'sample value' }])),
}, us_state: null };

// Like the live platform since 8 Dec 2026 (owner decision 1): the first edition is public; later editions follow the monthly update.
let editions = [{ id: 1, edition: `${month}-01`, version: 1, method_version: '1.1 (pilot, 8 Dec 2026; sample)', status: 'published', label: 'First edition (sample)', computed_at: day(0), computed_by: 'monthly update (demo)', summary: null, published_at: day(0), published_by: 'owner decision 1 of 8 Dec 2026 (demo)', withheld_at: null, withheld_by: null, withheld_reason: null }];
const settings = { first_edition_ok: true, first_edition_id: 1, ok_by: 'the owner (decision 1 of 8 Dec 2026; demo)', ok_at: day(0), auto_publish: true };
const challenges = [{ id: 1, enquiry_id: 1, unit: 'XC', indicator_id: null, message: 'The register of Country C (sample) lists more systems than the score assumes. (demo message)', received_at: day(3), status: 'received', decision_note: null, decided_by: null, decided_at: null }];
const corrections = [];

const current = () => editions.filter((e) => e.status !== 'superseded').sort((a, b) => b.id - a.id)[0] ?? null;
const view = (e) => e && ({ ...e, edition: e.edition.slice(0, 7), coverage, changes: [{ unit: 'XB', indicator: 'V2', from: 0.5, to: 1, added: [], removed: [], why: 'A new published register record (sample).' }],
  robustness, sources_not_used: [{ indicator: 'V4', source: 'public-procurement', reason: 'section removed (owner decision 15) (sample)' }], top5: scored.slice(0, 5).map(wrap), bottom5: scored.slice(-5).reverse().map(wrap) });

export function accountabilityIndexDemo({ method, seg, body, me, can, ok, bad, log }) {
  if (seg[0] !== 'accountability-index') return null;
  if (!can('experiments')) return bad(403, 'not_allowed');
  const owner = (me.accountRole ?? me.role) === 'super_admin';
  if (!seg[1] && method === 'GET') return ok({ settings, edition: view(current()), editions: [...editions].sort((a, b) => b.id - a.id), challenges, corrections, pillars: PILLARS, indicators: INDICATORS });
  if (seg[1] === 'compute' && method === 'POST') {
    for (const e of editions) if (e.status === 'draft') e.status = 'superseded';
    const v = Math.max(...editions.map((e) => e.version)) + 1;
    const e = { ...editions[0], id: editions.length + 1, version: v, status: 'draft', computed_at: new Date().toISOString(), computed_by: `admin: ${me.name}`, published_at: null, published_by: null, withheld_reason: null };
    editions.push(e); log('computed a draft index edition (demo)', `${month} v${v}`); return ok(view(e));
  }
  if (seg[1] === 'editions') {
    const m = /^(\d+)\.csv$/.exec(seg[2] ?? '');
    if (m && method === 'GET') { log('downloaded index scores (sample)'); return { ok: true, status: 200, blob: new Blob(['code,name,score\r\n', ...coverage.map((u) => `${u.code},"${u.name}",${u.score ?? 'not yet scored'}\r\n`)], { type: 'text/csv' }), name: `accountability-index-${month}-demo.csv` }; }
    const e = editions.find((x) => x.id === Number(seg[2]));
    if (!e) return bad(404, 'not_found');
    if (seg[3] === 'publish') {
      if (!owner) return bad(403, 'owner_only', { message: 'Only the owner publishes the index.' });
      if (!settings.first_edition_ok && !body?.owner_ok) return bad(409, 'owner_ok_required', { message: 'The first public edition needs your OK.' });
      if (e.status !== 'draft') return bad(409, 'not_draft', { message: 'Only a draft edition can be published.' });
      for (const x of editions) if (x.status === 'published') x.status = 'superseded';
      Object.assign(e, { status: 'published', published_at: new Date().toISOString(), published_by: me.name });
      if (!settings.first_edition_ok) Object.assign(settings, { first_edition_ok: true, first_edition_id: e.id, ok_by: me.name, ok_at: e.published_at });
      log('published the index edition (demo)', `${month} v${e.version}`); return ok(view(e));
    }
    if (seg[3] === 'withhold') {
      if (!owner) return bad(403, 'owner_only', { message: 'Only the owner withholds an edition.' });
      if (!body?.reason || body.reason.trim().length < 3) return bad(400, 'reason_required', { message: 'Say why the edition is withheld.' });
      Object.assign(e, { status: 'withheld', withheld_at: new Date().toISOString(), withheld_by: me.name, withheld_reason: body.reason.trim() });
      log('withheld the index edition (demo)', body.reason); return ok(view(e));
    }
  }
  if (seg[1] === 'challenges' && seg[3] === 'decide') {
    const c = challenges.find((x) => x.id === Number(seg[2]));
    if (!c) return bad(404, 'not_found');
    if (body.decision === 'accepted' && !(body.correction ?? '').trim()) return bad(400, 'correction_required', { message: 'An accepted challenge needs the public correction.' });
    Object.assign(c, { status: body.decision, decision_note: body.note, decided_by: me.name, decided_at: new Date().toISOString() });
    if (body.decision === 'accepted') corrections.unshift({ corrected_on: new Date().toISOString().slice(0, 10), unit: c.unit, indicator_id: c.indicator_id, what: `${body.correction} (demo)` });
    log(`${body.decision} a challenge to a score (demo)`); return ok({ ok: true, challenges, corrections });
  }
  return bad(404, 'not_found');
}
