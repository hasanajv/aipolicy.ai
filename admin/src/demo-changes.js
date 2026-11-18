// Demo backend for change detection (M4.8) and the legal timeline (M2.7): SAMPLE DATA ONLY. Every document, record,
// passage and count below is invented for the demo build (titles end in "(demo)", addresses are on example.org);
// nothing is fetched, saved or sent, and reloading resets everything. Real data come from /admin/api/changes and
// /admin/api/intel/timeline.
const ago = (h) => new Date(Date.now() - h * 3600e3).toISOString();
const REC = '00000000-0000-4000-8000-0000000d0101';
const CHANGES = [
  { id: 1, kind: 'content_changed', detected_at: ago(5), detected_by: 'storeDocument (law-monitor)', text_basis: 'stored_text', excerpts_kept: true, http_status: null, affected: 1, material: true, state: 'routed',
    url: 'https://gazette.example.org/act-7', title: 'Sample Act No. 7 on Automated Decisions (demo)', licence: 'CC BY 4.0 (sample)',
    stats: { old_paragraphs: 5, new_paragraphs: 6, unchanged: 3, removed: 2, added: 3 },
    diff: [{ a: 2, b: 2, del: 2, add: 3,
      del_text: ['Article 9. Entry into force. This Act enters into force on 1 January 2026.', 'Article 10. Review. The Act is reviewed after three years.'],
      add_text: ['Article 9. Entry into force. This Act enters into force on 1 July 2026.', 'Article 10. Review. The Act is reviewed after two years.', 'Article 11. This Act is amended by Sample Act No. 12 (demo).'] }] },
  { id: 2, kind: 'unavailable', detected_at: ago(30), detected_by: 'law-monitor', text_basis: 'none', excerpts_kept: false, http_status: 404, affected: 1, material: true, state: 'routed',
    url: 'https://court.example.org/decision-3', title: 'Sample court decision (demo)', licence: null, stats: {}, diff: [] },
];
const SUGGESTIONS = [
  { id: 11, change_id: 1, dataset: 'law-and-standards', subject_type: 'intel_records', subject_id: REC, subject_title: 'Sample Act on Automated Decisions (demo)', field: 'in_force_on', kind: 'value_changed',
    current_value: '2026-01-01', suggested_value: '2026-07-01', old_passage: 'Article 9. Entry into force. This Act enters into force on 1 January 2026.', new_passage: 'Article 9. Entry into force. This Act enters into force on 1 July 2026.',
    rule: 'quotation gone; a different date in the closest paragraph', priority: 2, importance: 'high', state: 'proposed', proposal_id: '00000000-0000-4000-8000-00000000a001', material: true, link: `#/hub/records/${REC}` },
  { id: 12, change_id: 1, dataset: 'law-and-standards', subject_type: 'intel_records', subject_id: REC, subject_title: 'Sample Act on Automated Decisions (demo)', field: 'status', kind: 'legal_event',
    current_value: 'in_force', suggested_value: null, old_passage: null, new_passage: 'Article 11. This Act is amended by Sample Act No. 12 (demo).', rule: 'amendment:en', priority: 2, importance: 'high', state: 'proposed',
    proposal_id: '00000000-0000-4000-8000-00000000a002', material: true, link: `#/hub/records/${REC}` },
  { id: 13, change_id: 1, dataset: 'law-and-standards', subject_type: 'intel_records', subject_id: REC, subject_title: 'Sample Act on Automated Decisions (demo)', field: 'summary', kind: 'quote_missing',
    current_value: 'Sample summary (demo)', suggested_value: null, old_passage: 'Article 10. Review. The Act is reviewed after three years.', new_passage: 'Article 10. Review. The Act is reviewed after two years.',
    rule: 'quotation no longer found in the new text', priority: 5, importance: 'low', state: 'open', proposal_id: null, material: true, link: `#/hub/records/${REC}` },
  { id: 21, change_id: 2, dataset: 'incident-map', subject_type: 'im_cases', subject_id: 'IM-DEMO01', subject_title: 'Sample case (demo)', field: 'source', kind: 'source_unavailable',
    current_value: null, suggested_value: null, old_passage: null, new_passage: null, rule: 'HTTP 404: the source no longer answers (not proof that the record is invalid)', priority: 4, importance: 'high', state: 'open', proposal_id: null, material: true,
    link: '#/incident-map/case/IM-DEMO01' },
];
const EVENTS = [{ id: 1, change_id: 1, event_type: 'amendment', rule: 'amendment:en', detected_date: null, matched_text: 'Article 11. This Act is amended by Sample Act No. 12 (demo).', state: 'proposed' },
  { id: 2, change_id: 1, event_type: 'entry_into_force', rule: 'entry_into_force:en', detected_date: '2026-07-01', matched_text: 'Article 9. Entry into force. This Act enters into force on 1 July 2026.', state: 'proposed' }];

export function changesDemo({ method, seg, body, me, can, ok, bad, log }) {
  if (seg[0] === 'intel' && seg[1] === 'timeline') {
    if (!can('hub')) return bad(403, 'not_allowed');
    return ok({ subject: { type: seg[2], id: seg[3], title: 'Sample record (demo)' }, entries: [
      { date: '2026-07-01', kind: 'legal_date', title: 'Entry into force', detail: 'As recorded in the database (sample)' },
      { date: ago(5).slice(0, 10), kind: 'proposal_detected', title: 'Proposal (update): in_force_on', detail: 'Detected from a change in an official source (fixed rule, no AI); Change to legal dates or bindingness', state: 'pending', link: '#/hub/verify/00000000-0000-4000-8000-00000000a001' },
      { date: ago(5).slice(0, 10), kind: 'legal_event', title: 'Detected: Amendment (amendment:en)', detail: 'Article 11. This Act is amended by Sample Act No. 12 (demo).', state: 'proposed', link: '#/changes/1' },
      { date: ago(5).slice(0, 10), kind: 'source_change', title: 'Source changed (+3 / −2 paragraphs)', detail: 'https://gazette.example.org/act-7', link: '#/changes/1' },
      { date: ago(24 * 40).slice(0, 10), kind: 'version', title: 'Version 1', detail: 'The record as stored when versioning began (sample)', by: 'versions-sync', state: 'published' },
      { date: '2025-06-12', kind: 'legal_date', title: 'Adopted', detail: 'As recorded in the database (sample)' },
    ] });
  }
  if (seg[0] !== 'changes') return null;
  if (!can('sources')) return bad(403, 'not_allowed');
  const visible = (s) => (s.dataset === 'incident-map' ? can('incidents') || can('reports') : can('hub'));
  if (!seg[1]) {
    const counts = {};
    for (const s of SUGGESTIONS.filter(visible)) { const k = `${s.dataset}|${s.state}`; counts[k] = (counts[k] ?? 0) + 1; }
    return ok({ summary: {
      changes: { all: CHANGES.length, content: 1, unavailable: 1, material: 2, last30: 2 },
      suggestions: Object.entries(counts).map(([k, n]) => ({ dataset: k.split('|')[0], state: k.split('|')[1], n })),
      legal_events: [{ event_type: 'amendment', state: 'proposed', n: 1 }, { event_type: 'entry_into_force', state: 'proposed', n: 1 }],
      watches: { active: 3, due: 0, last_checked: ago(5) }, last_scan: { doc_version_id: 0, intel_version_id: 0 } },
      items: CHANGES.map((c) => ({ ...c, open_suggestions: SUGGESTIONS.filter((s) => s.change_id === c.id && s.state === 'open' && visible(s)).length })), total: CHANGES.length, page: 1,
      datasets: ['law-and-standards', 'incident-map'].filter((d) => visible({ dataset: d })) });
  }
  if (seg[1] === 'run' && method === 'POST') {
    if (!can('automation')) return bad(403, 'forbidden');   // administrators only
    log('ran change detection (scan and routing) (demo)');
    return ok({ scan: { content_changes: 0, unavailable: 0 }, routed: { proposed: 0 } });
  }
  if (seg[1] === 'suggestions' && seg[3] === 'decide' && method === 'POST') {
    const s = SUGGESTIONS.find((x) => String(x.id) === seg[2] && visible(x));
    if (!s) return bad(404, 'not_found');
    if (s.state !== 'open') return bad(409, 'decided');
    if (body?.decision === 'dismissed' && !body?.note) return bad(400, 'note_required');
    s.state = body?.decision === 'applied' ? 'applied' : 'dismissed'; s.decided_by = me.name; s.decided_at = new Date().toISOString(); s.decision_note = body?.note ?? null;
    if (s.state === 'applied') s.applied_version = 2;
    log(`${s.state === 'applied' ? 'marked applied' : 'dismissed'} a change-detection suggestion (demo)`, `${s.subject_type}:${s.subject_id}`);
    return ok({ id: s.id, state: s.state, applied_version: s.applied_version ?? null });
  }
  const c = CHANGES.find((x) => String(x.id) === seg[1]);
  if (!c) return bad(404, 'not_found');
  const all = SUGGESTIONS.filter((s) => s.change_id === c.id);
  return ok({ change: c, suggestions: all.filter(visible), hidden_suggestions: all.length - all.filter(visible).length, legal_events: can('hub') ? EVENTS.filter((e) => e.change_id === c.id) : [] });
}
