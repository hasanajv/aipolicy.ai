// Demo backend for duplicate review (M4.9): SAMPLE DATA ONLY. Every record, entity, address and score below is invented
// for the demo build (titles end in "(demo)", addresses are on example.org); nothing is saved or sent, and reloading
// resets everything. Real pairs come from /admin/api/duplicates (the deduplication engine: fixed rules, no AI).
const ago = (h) => new Date(Date.now() - h * 3600e3).toISOString();
const R = (code, label, weight, detail) => ({ code, label, weight, ...(detail ? { detail } : {}) });
const PAIRS = [
  { key: 'rec-1', id: 1, dataset: 'law-and-standards', subject_type: 'intel_records', left_id: 'demo-law-1', right_id: 'demo-law-2', score: 1, band: 'high', state: 'open', first_seen_at: ago(20),
    left_title: 'Sample Act on Automated Decisions (demo)', right_title: 'Act on automated decisions (sample, demo)', left_country: 'XA', right_country: 'XA',
    reasons: [R('same_identifier', 'Same official identifier', 0.6, { identifiers: ['gazette 2026123'] }), R('same_title', 'Same title once normalised (case, accents, punctuation and function words of 13 languages ignored)', 0.5),
      R('same_jurisdiction', 'Same jurisdiction', 0.05), R('close_dates', 'Dates within a month of each other', 0.1)],
    fields: [['title', 'Sample Act on Automated Decisions (demo)', 'Act on automated decisions (sample, demo)', true], ['status', 'adopted', 'in_force', true], ['adopted_on', '2026-03-01', '2026-03-01', true],
      ['in_force_on', null, '2026-07-01', true], ['official_url', 'https://gazette.example.org/act-7', 'https://gazette.example.org/act-7/', true], ['state', 'published', 'awaiting_verification', false]],
    left: { pub_state: 'published', link: '#/hub/records' }, right: { pub_state: 'in_review', link: '#/hub/records' }, mode: 'merge' },
  { key: 'rec-2', id: 2, dataset: 'incident-map', subject_type: 'im_cases', left_id: 'IM-DEMO01', right_id: 'IM-DEMO02', score: 0.74, band: 'medium', state: 'open', first_seen_at: ago(30),
    left_title: 'Sample council uses face recognition at a station (demo)', right_title: 'Face recognition at the central station (demo)', left_country: 'XA', right_country: 'XA',
    reasons: [R('same_url', 'Same source document', 0.4, { urls: ['news.example.org/station'] }), R('similar_title', 'Similar titles', 0.31, { similarity: 0.62 }),
      R('same_org_name', 'Same organisation name (legal form, word order and function words ignored)', 0.12), R('same_jurisdiction', 'Same jurisdiction', 0.05), R('distant_dates', 'Dates more than three years apart', -0.15)],
    fields: [['title', 'Sample council uses face recognition at a station (demo)', 'Face recognition at the central station (demo)', true], ['deployer', 'Sample City Council (demo)', 'Sample City Council (demo)', true],
      ['date_key', '2024-05-02', '2020-05-10', true], ['state', 'published', 'published', false]],
    left: { pub_state: 'published', link: '#/incident-map' }, right: { pub_state: 'published', link: '#/incident-map' }, mode: 'merge' },
  { key: 'rec-3', id: 3, dataset: 'algorithm-register', subject_type: 'algo_systems', left_id: 'AR-DEMO00001', right_id: 'AR-DEMO00002', score: 0.82, band: 'medium', state: 'open', first_seen_at: ago(40),
    left_title: 'Parking permit check (demo)', right_title: 'Parking Permit Check (demo)', left_country: 'XA', right_country: 'XA',
    reasons: [R('same_title', 'Same title once normalised (case, accents, punctuation and function words of 13 languages ignored)', 0.5), R('same_org_name', 'Same organisation name (legal form, word order and function words ignored)', 0.12),
      R('same_jurisdiction', 'Same jurisdiction', 0.05), R('different_sources', 'Listed by two different sources', 0.05), R('register_rule', 'Flagged by the Register\'s own rule (same country, body and name in two sources)', 0.1)],
    fields: [['name_original', 'Parking permit check (demo)', 'Parking Permit Check (demo)', false], ['public_body', 'Sample municipality (demo)', 'Sample municipality (demo)', false], ['source_id', 'sample-register-a', 'sample-register-b', false]],
    left: { pub_state: 'published', link: '#/hub/register' }, right: { pub_state: 'published', link: '#/hub/register' }, mode: 'link_only' },
  { key: 'ent-4', id: 4, dataset: 'entities', subject_type: 'ent_entities', left_id: 'E-AUTH-DEMO000001', right_id: 'E-AUTH-DEMO000002', score: 0.55, band: 'low', state: 'open', first_seen_at: ago(50),
    left_title: 'Sample Board of Elections (demo)', right_title: 'SBE (demo)', left_country: 'XA', right_country: 'XA',
    reasons: [R('acronym', 'One name is the initials of the other', 0.5, { acronym: 'sbe' }), R('same_country', 'Same country', 0.05)],
    fields: [['name', 'Sample Board of Elections (demo)', 'SBE (demo)', true], ['type', 'AUTH', 'AUTH', false]],
    left: { pub_state: 'candidate', link: '#/entities' }, right: { pub_state: 'candidate', link: '#/entities' }, mode: 'merge' },
];
const DECISIONS = [];
const AREA = { 'law-and-standards': 'hub', 'algorithm-register': 'hub', 'incident-map': 'incidents', entities: 'sources' };

export function duplicatesDemo({ method, seg, q, body, me, can, ok, bad, log }) {
  if (seg[0] !== 'duplicates') return null;
  if (!can('sources')) return bad(403, 'not_allowed');
  const visible = (p) => can(AREA[p.dataset] ?? 'observatories');
  const list = (p) => ({ ...p, fields: undefined, left: undefined, right: undefined });
  const summary = () => {
    const counts = {};
    for (const p of PAIRS.filter(visible)) { const k = `${p.dataset}|${p.state}|${p.band}`; counts[k] = (counts[k] ?? 0) + 1; }
    return { counts: Object.entries(counts).map(([k, n]) => { const [dataset, state, band] = k.split('|'); return { dataset, state, band, n }; }), last_run: { id: 1, started_at: ago(6), finished_at: ago(6), run_by: 'dedup (queue)', error: null } };
  };
  if (!seg[1] && method === 'GET') {
    const st = q?.state || 'open', ds = q?.dataset || '';
    const items = PAIRS.filter(visible).filter((p) => (!ds || p.dataset === ds) && (st === 'all' || (st === 'open' ? ['open', 'deferred'].includes(p.state) : p.state === st)));
    return ok({ total: items.length, page: 1, pageSize: 50, items: items.map(list), summary: summary(), datasets: [...new Set(PAIRS.filter(visible).map((p) => p.dataset))] });
  }
  if (seg[1] === 'summary') return ok(summary());
  if (seg[1] === 'run' && method === 'POST') {
    if (!can('automation')) return bad(403, 'forbidden');
    log('ran the deduplication engine (demo)');
    return ok({ run_id: 2, datasets: Object.keys(AREA).map((d) => ({ dataset: d, open: PAIRS.filter((p) => p.dataset === d && p.state === 'open').length, created: 0, proposed: 0 })) });
  }
  const p = PAIRS.find((x) => x.key === seg[1] && visible(x));
  if (!p) return bad(404, 'not_found');
  if (seg[2] === 'decide' && method === 'POST') {
    if (!body?.reason || body.reason.trim().length < 3) return bad(400, 'invalid');
    if (body.decision === 'reopen') { if (p.state === 'same') return bad(409, 'merged'); p.state = 'open'; }
    else {
      if (!['open', 'deferred'].includes(p.state)) return bad(409, 'decided');
      if (body.decision === 'same') {
        if (!body.confirm) return bad(400, 'invalid');
        const drop = body.keep === p.left_id ? p.right : p.left, keep = body.keep === p.left_id ? p.left : p.right;
        if (p.mode === 'merge' && drop.pub_state === 'published' && keep.pub_state !== 'published') return bad(409, 'publication_mismatch');
      }
      p.state = { same: 'same', different: 'different', related: 'related', defer: 'deferred' }[body.decision];
    }
    p.decided_by = me.name; p.decided_at = new Date().toISOString();
    const merged = body.decision === 'same' && p.mode === 'merge' ? (body.keep === p.left_id ? p.right_id : p.left_id) : null;
    DECISIONS.unshift({ key: p.key, decision: body.decision, kept_id: body.keep ?? null, merged_id: merged, reason: body.reason, actor: me.name, at: new Date().toISOString() });
    log(body.decision === 'same' ? 'merged two duplicate records (demo)' : `decided a duplicate pair: ${body.decision} (demo)`, p.key);
    return ok({ state: p.state, kept: body.keep ?? null, merged });
  }
  const side = (s, id, title) => ({ ...s, id, title, exists: true, state: s.pub_state });
  return ok({ pair: list(p), subject: { label: p.subject_type, mode: p.mode, area: AREA[p.dataset] },
    left: side(p.left, p.left_id, p.left_title), right: side(p.right, p.right_id, p.right_title),
    fields: p.fields.map(([name, l, r, m]) => ({ name, label: name.replace(/_/g, ' '), mergeable: m && p.mode === 'merge', left: l, right: r, same: JSON.stringify(l) === JSON.stringify(r) })),
    decisions: DECISIONS.filter((x) => x.key === p.key), redirects: [],
    publication_rule: 'A published record is never merged into a record that is not published; the record kept keeps its own publication state. (Sample data.)' });
}
