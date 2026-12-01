// Demo backend for the Knowledge Engine page (aipolicy 2.0 Phase 2): SAMPLE DATA ONLY. Every figure, record, title and
// address below is invented for the demo build (titles end in "(demo)", addresses are on example.org); the numbers are
// sample shapes, not live data. Nothing is saved or sent, and reloading resets everything. Real figures come from
// /admin/api/knowledge (read live from the database; fixed rules, no AI).
const ago = (h) => new Date(Date.now() - h * 3600e3).toISOString();
const R = (code, label, weight, detail) => ({ code, label, weight, ...(detail ? { detail } : {}) });
const CLASSES = [
  ['verified', 'Verified', 'A person reviewed the record individually against its source, and the source supports it.', 'human review = individually reviewed AND claim-to-source support = supported'],
  ['official_unverified', 'Official, not independently verified', 'Taken from an official source; not individually reviewed against that source by a person.', 'best source authority = tier 1 or tier 2, and not verified'],
  ['secondary_reporting', 'Secondary reporting', 'Based on press, civil-society or other secondary reporting; not individually verified.', 'best source authority = tier 3 or tier 4, and not verified'],
  ['research_finding', 'Research finding', 'The decisive source is a research publication.', 'no official source, and the establishing sources are research publications'],
  ['ai_generated_interpretation', 'AI-generated interpretation', 'Classified with AI assistance, and no source check supports it yet.', 'AI-suggested classification AND not supported AND not individually reviewed'],
  ['unverified_submission', 'Unverified submission', 'Sent in and not yet reviewed by a person.', 'from a submission AND not individually reviewed'],
].map(([code, label, definition, rule]) => ({ code, label, definition, rule }));
const D = (total, pub, all, pubBy, noUrl = 0, noVer = 0) => ({ total, public: pub, by_class: all, public_by_class: pubBy, public_without_source_url: noUrl, public_without_last_verified: noVer });
const RECORDS = {
  'algorithm-register': D(120, 120, { official_unverified: 90, secondary_reporting: 30 }, { official_unverified: 90, secondary_reporting: 30 }),
  'incident-map': D(14, 12, { official_unverified: 8, secondary_reporting: 5, research_finding: 1 }, { official_unverified: 7, secondary_reporting: 4, research_finding: 1 }),
  'law-and-standards': D(40, 34, { verified: 2, official_unverified: 18, secondary_reporting: 10, ai_generated_interpretation: 10 }, { verified: 2, official_unverified: 16, secondary_reporting: 9, ai_generated_interpretation: 7 }, 1, 0),
  enforcement: D(9, 6, { official_unverified: 7, secondary_reporting: 2 }, { official_unverified: 6 }),
  'governance-implementation': D(8, 5, { official_unverified: 2, not_classified: 6 }, { official_unverified: 2, not_classified: 3 }),
};
const N = (category, kind, n) => ({ category, kind, n });
const E = (relation, basis, n) => ({ relation, basis, n });
const PAIRS = [
  { id: 1, left_type: 'im_cases', left_id: 'IM-DEMO01', right_type: 'obs_records', right_id: 'EN-DEMO0001', left_dataset: 'incident-map', right_dataset: 'enforcement', score: 0.95, band: 'high', state: 'open', first_seen_at: ago(5),
    left_title: 'Sample retailer fined for face recognition (demo)', right_title: 'Authority fines a sample retailer (demo)',
    reasons: [R('same_url', 'Same source document', 0.4, { urls: ['authority.example.org/decision-7'] }), R('similar_title', 'Similar titles', 0.35), R('same_entity', 'Names the same organisation (canonical entity, all its names and aliases)', 0.15), R('same_jurisdiction', 'Same jurisdiction', 0.05)] },
  { id: 2, left_type: 'obs_records', left_id: 'EV-DEMO0001', right_type: 'obs_records', right_id: 'IA-DEMO0001', left_dataset: 'evaluations', right_dataset: 'impact-assessments', score: 0.88, band: 'high', state: 'open', first_seen_at: ago(5),
    left_title: 'Sample agency — evaluation of a benefits model (demo)', right_title: 'Sample agency — impact assessment of a benefits model (demo)',
    reasons: [R('same_url', 'Same source document', 0.4, { urls: ['register.example.org/e#record=9'] }), R('similar_title', 'Similar titles', 0.38), R('same_jurisdiction', 'Same jurisdiction', 0.05), R('same_origin', 'Both were compiled from the same record of another database', 0, { origin: 'algo_systems:AR-DEMO00009' })] },
];
const side = (dataset, type, id, title, cls) => ({ record_key: `${type}:${id}`, subject_type: type, record_id: id, dataset, title, country: 'XA', responsible_institution: 'Sample Authority (demo)', organisation: 'Sample Retailer Ltd (demo)',
  published_on: '2026-03-01', adopted_on: null, source_url: 'https://authority.example.org/decision-7', source_type: 'regulator_decision', source_authority: 'tier1_official_primary', evidence_class: cls, pub_state: 'published', is_public: true });

export function knowledgeDemo({ method, seg, q, body, me, can, ok, bad, log }) {
  if (seg[0] !== 'knowledge') return null;
  if (!can('sources')) return bad(403, 'not_allowed');
  const admin = ['admin', 'super_admin'].includes(me.role);
  if (seg[1] === 'summary') return ok({
    evidence_classes: CLASSES, records: RECORDS, graph_hash: 'demo0000demo0000', counted_at: new Date().toISOString(), can_run: admin,
    graph: { public: { nodes: [N('ai_systems', 'record', 120), N('countries', 'entity', 8), N('governments', 'entity', 40), N('incidents', 'record', 12), N('legislation', 'record', 20), N('legislation', 'entity', 18),
      N('organisations', 'entity', 25), N('policies', 'record', 14), N('regulators', 'entity', 3), N('regulators', 'record', 6), N('risks', 'entity', 6), N('technologies', 'entity', 5), N('enforcement_decisions', 'record', 6)],
      edges: [E('APPLIES_IN', 'stated', 170), E('USES', 'stated', 110), E('PROVIDES', 'stated', 60), E('DERIVED_FROM', 'stated', 9), E('DOCUMENTS_HARM', 'stated', 18), E('USES_TECHNOLOGY', 'stated', 50), E('APPLIES', 'confirmed', 2), E('SAME_SUBJECT', 'confirmed', 1)] },
      all: { nodes: [N('ai_systems', 'record', 120), N('governments', 'entity', 60)] } },
    cross_duplicates: [{ state: 'open', band: 'high', n: PAIRS.filter((p) => p.state === 'open').length }], within_database_duplicates: [{ dataset: 'incident-map', state: 'open', n: 1 }],
    relationship_proposals_waiting: 12,
    runs: [{ id: 2, kind: 'cross_duplicates', run_by: 'Sample Person (demo)', started_at: ago(5), finished_at: ago(5), stats: { open: 2, derived_skipped: 9 } }, { id: 1, kind: 'graph', run_by: 'Sample Person (demo)', started_at: ago(5), finished_at: ago(5), stats: { edges_current: 417 } }],
  });
  if (seg[1] === 'run' && method === 'POST') { if (!admin) return bad(403, 'forbidden'); log?.('ran the Knowledge Engine sync (demo)'); return ok({ graph: { edges_current: 417 }, duplicates: { open: 2 } }); }
  if (seg[1] === 'cross-duplicates' && !seg[2]) {
    const st = q?.state || 'open';
    const items = PAIRS.filter((p) => st === 'all' || p.state === st);
    return ok({ items, total: items.length, page: 1, pageSize: 50, state: st, counts: [] });
  }
  if (seg[1] === 'cross-duplicates' && seg[2]) {
    const p = PAIRS.find((x) => x.id === Number(seg[2]));
    if (!p) return bad(404, 'not_found');
    if (seg[3] === 'decide' && method === 'POST') {
      if (!body?.reason?.trim()) return bad(400, 'invalid');
      if (!['open', 'deferred'].includes(p.state)) return bad(409, 'already_decided');
      Object.assign(p, { state: body.decision === 'defer' ? 'deferred' : body.decision, decided_by: me.name, decided_at: new Date().toISOString(), decision_note: body.reason });
      log?.(`decided a cross-database duplicate pair (demo): ${body.decision}`);
      return ok({ id: p.id, state: p.state, relationship: ['same', 'related'].includes(body.decision) ? 'rel:demo' : null });
    }
    return ok({ pair: p, left: side(p.left_dataset, p.left_type, p.left_id, p.left_title, 'official_unverified'), right: side(p.right_dataset, p.right_type, p.right_id, p.right_title, 'official_unverified'),
      note: 'Records of two databases are never merged: "same" and "related" record a confirmed relationship; both records stay unchanged in their databases. (Sample data.)' });
  }
  return null;
}
