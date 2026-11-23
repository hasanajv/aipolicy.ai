// Demo backend for the relationship review list (M5.1) and the canonical Register systems (M2.8): SAMPLE DATA ONLY. Every
// record, entity, address and decision below is invented for the demo build (titles end in "(demo)", addresses are on
// example.org); nothing is saved or sent, and reloading resets everything. Real data come from /admin/api/relationships
// and /admin/api/register-systems (fixed rules, no AI; a person decides every proposal).
const ago = (h) => new Date(Date.now() - h * 3600e3).toISOString();
const E = (type, id, title, o = {}) => ({ type, id, exists: true, title, dataset: o.dataset ?? null, country: o.country ?? 'XA', state: o.state ?? 'published', public: o.public ?? true, link: o.link ?? '', facts: o.facts ?? {} });
const AREA = { im_cases: 'incidents', intel_records: 'hub', intel_institutions: 'hub', algo_systems: 'hub', obs_records: 'observatories', research_outputs: 'experiments', ent_entities: 'sources' };
const TYPES = [['USES', true, 'USES', 'Uses'], ['PROVIDES', true, 'PROVIDES', 'Provides'], ['RELATES_TO', true, 'RELATES_TO', 'Related to'], ['ASSESSES', false, 'HAS_ASSESSMENT', 'Assesses'], ['SAME_SYSTEM', false, null, 'Same system as']]
  .map(([code, in_brief, family, label]) => ({ code, in_brief, family, label }));
const RELS = [
  { key: 'rel:1', origin: 'rel_relationships', relation: 'USES', native_relation: 'USES', label: 'Uses', directed: true, basis: 'rule', basis_detail: 'register_public_body v1', risk: 'low', status: 'proposed', proposed_by: 'rule: register_public_body', proposed_at: ago(5), decidable_here: true, gone: false,
    from: E('ent_entities', 'E-AUTH-DEMO000001', 'Sample municipality (demo)', { state: 'candidate', public: false, link: '#/entities' }), to: E('algo_systems', 'AR-DEMO00001', 'Parking permit check (demo)', { dataset: 'algorithm-register', state: 'listed', facts: { public_body: 'Sample municipality (demo)', source: 'sample-register-a' } }),
    evidence: [{ kind: 'evidence', side: 'relationship', what: 'The official register names this body as the public body of the entry', url: 'https://register-a.example.org/e#record=1', quotation: 'Sample municipality (demo)', location: 'register field public_body' }] },
  { key: 'rel:2', origin: 'rel_relationships', relation: 'PROVIDES', native_relation: 'PROVIDES', label: 'Provides', directed: true, basis: 'rule', basis_detail: 'register_developer v1', risk: 'low', status: 'proposed', proposed_by: 'rule: register_developer', proposed_at: ago(5), decidable_here: true, gone: false,
    from: E('ent_entities', 'E-ORG-DEMO000002', 'Sample Vendor Ltd (demo)', { state: 'candidate', public: false, link: '#/entities' }), to: E('algo_systems', 'AR-DEMO00001', 'Parking permit check (demo)', { dataset: 'algorithm-register', state: 'listed' }),
    evidence: [{ kind: 'evidence', side: 'relationship', what: 'The official register names this organisation as the developer of the entry', url: 'https://register-a.example.org/e#record=1', quotation: 'Sample Vendor Ltd (demo)', location: 'register field developer' }] },
  { key: 'obs:3', origin: 'obs_links', relation: 'RELATES_TO', native_relation: 'RELATES_TO', label: 'Related to', directed: false, basis: 'rule', basis_detail: 'shared_source_document', risk: 'standard', status: 'proposed', proposed_by: 'rule', proposed_at: ago(30), decidable_here: true, gone: false,
    from: E('obs_records', 'EN-DEMO0001', 'Authority fines a sample retailer (demo)', { dataset: 'enforcement', link: '#/observatory/enforcement' }), to: E('im_cases', 'IM-DEMO01', 'Sample retailer uses face recognition (demo)', { dataset: 'incident-map', link: '#/incident-map' }),
    evidence: [{ kind: 'shared_document', side: 'relationship', what: 'The document the link rests on', url: 'https://authority.example.org/decision-7', title: 'Decision 7 (demo)' },
      { kind: 'source', side: 'from', what: 'The decision', url: 'https://authority.example.org/decision-7', quotation: 'The authority imposes a fine on the retailer. (demo)' },
      { kind: 'source', side: 'to', what: 'Source of the case', url: 'https://authority.example.org/decision-7', quotation: 'Fine for face recognition in shops. (demo)' }] },
  { key: 'dd:algo_systems:AR-DEMO00001:AR-DEMO00002', origin: 'dd_links', relation: 'SAME_SYSTEM', native_relation: 'same_system', label: 'Same system as', directed: false, basis: 'rule', basis_detail: 'duplicate review pair 3', risk: 'standard', status: 'confirmed', proposed_by: 'rule: dedup engine v1', proposed_at: ago(60), decided_by: 'Valon Hasanaj', decided_at: ago(50), decision_reason: 'The same system in two registers (demo)', decidable_here: false, gone: false,
    from: E('algo_systems', 'AR-DEMO00001', 'Parking permit check (demo)', { dataset: 'algorithm-register', state: 'listed' }), to: E('algo_systems', 'AR-DEMO00002', 'Parking Permit Check (demo)', { dataset: 'algorithm-register', state: 'listed' }), evidence: [] },
];
const DECISIONS = [];
const SYSTEMS = [{ id: 'SYS-0DE0000001', status: 'active', merged_into: null, anchor_entry: 'AR-DEMO00001', anchor_name: 'Parking permit check (demo)', entries: 2, sources: ['sample-register-a', 'sample-register-b'], jurisdictions: ['XA'], created_at: ago(50), updated_at: ago(50) }];
const ENTRY = (id, src, name) => ({ id, source_id: src, source_record_id: id, name_original: name, name_en: null, public_body: 'Sample municipality (demo)', jurisdiction: 'XA', level: 'local', status: 'in use', start_date: '2023', developer: 'Sample Vendor Ltd (demo)', entry_url: `https://${src}.example.org/e#record=${id}`, retrieved_at: ago(100), added_at: ago(50) });

export function relationshipsDemo({ method, seg, q, body, me, can, ok, bad, log }) {
  if (seg[0] === 'register-systems') {
    if (!can('hub')) return bad(403, 'not_allowed');
    if (!seg[1]) return ok({ items: SYSTEMS, total: SYSTEMS.length, page: 1, pageSize: 50, status: 'active', counts: [{ status: 'active', n: 1 }] });
    if (seg[1] === 'sync') return ok({ groups: 1, formed: 0, merged: 0, dissolved: 0, entries_added: 0, entries_removed: 0, active: 1 });
    const s = SYSTEMS.find((x) => x.id === decodeURIComponent(seg[1]));
    if (!s) return bad(404, 'not_found');
    return ok({ system: s, entries: [ENTRY('AR-DEMO00001', 'sample-register-a', 'Parking permit check (demo)'), ENTRY('AR-DEMO00002', 'sample-register-b', 'Parking Permit Check (demo)')],
      links: [{ key: RELS[3].key, origin: 'dd_links', from_id: 'AR-DEMO00001', to_id: 'AR-DEMO00002', decided_by: 'Valon Hasanaj', decided_at: ago(50), decision_reason: 'The same system in two registers (demo)' }],
      history: [{ event: 'formed', entry_id: null, other_id: null, by: 'Valon Hasanaj', at: ago(50) }, { event: 'entry_added', entry_id: 'AR-DEMO00001', by: 'Valon Hasanaj', at: ago(50) }, { event: 'entry_added', entry_id: 'AR-DEMO00002', by: 'Valon Hasanaj', at: ago(50) }],
      note: 'Each entry is shown exactly as its official register publishes it; the platform never edits or hides an entry to form a system. (Sample data.)' });
  }
  if (seg[0] !== 'relationships') return null;
  if (!can('sources')) return bad(403, 'not_allowed');
  const visible = (r) => can(AREA[r.from.type]) && can(AREA[r.to.type]);
  const row = (r) => ({ ...r, evidence: undefined, from_type: r.from.type, from_id: r.from.id, to_type: r.to.type, to_id: r.to.id,
    decided_in: r.decidable_here ? null : 'Duplicate review (Sources & datasets → Duplicates)', batchable: r.decidable_here && r.status === 'proposed' && r.basis === 'rule' && r.risk === 'low' });
  if (!seg[1] && method === 'GET') {
    const st = q?.status || 'proposed';
    const items = RELS.filter(visible).filter((r) => (st === 'all' || r.status === st) && (!q?.risk || r.risk === q.risk) && (!q?.basis || r.basis === q.basis) && (!q?.origin || r.origin === q.origin) && (!q?.relation || r.relation === q.relation));
    return ok({ items: items.map(row), total: items.length, page: 1, pageSize: 50, status: st });
  }
  if (seg[1] === 'summary') {
    const counts = RELS.filter(visible).map((r) => ({ origin: r.origin, relation: r.relation, basis: r.basis, risk: r.risk, status: r.status, gone: false, n: 1 }));
    return ok({ counts, types: TYPES, batch_limit: 25 });
  }
  if (seg[1] === 'rules' && method === 'POST') { if (!can('automation')) return bad(403, 'forbidden'); return ok({ rules: { register_public_body: { created: 0 }, register_developer: { created: 0 } } }); }
  const decideOne = (r, decision, reason) => {
    const to = { confirm: 'confirmed', reject: 'rejected', reopen: 'proposed' }[decision];
    r.status = to; r.decided_by = to === 'proposed' ? null : me.name; r.decided_at = to === 'proposed' ? null : new Date().toISOString(); r.decision_reason = to === 'proposed' ? null : reason;
    DECISIONS.unshift({ key: r.key, decision: { confirm: 'confirmed', reject: 'rejected', reopen: 'reopened' }[decision], reason, decided_by: me.name, decided_at: new Date().toISOString() });
  };
  if (seg[1] === 'batch' && method === 'POST') {
    if (!body?.reason || body.reason.trim().length < 3) return bad(400, 'invalid');
    const rs = (body.keys ?? []).map((k) => RELS.find((r) => r.key === k));
    if (rs.some((r) => !r || !visible(r) || r.status !== 'proposed' || r.risk !== 'low' || r.basis !== 'rule')) return bad(400, 'batch_refused');
    for (const r of rs) decideOne(r, body.decision, body.reason);
    log(`decided relationships in a batch: ${body.decision} (demo)`);
    return ok({ batch_id: 'demo', decided: rs.length });
  }
  const r = RELS.find((x) => x.key === decodeURIComponent(seg[1]) && visible(x));
  if (!r) return bad(404, 'not_found');
  if (seg[2] === 'decide' && method === 'POST') {
    if (!body?.reason || body.reason.trim().length < 3) return bad(400, 'invalid');
    if (!r.decidable_here) return bad(409, 'decided_elsewhere');
    if ((body.decision === 'reopen') === (r.status === 'proposed')) return bad(409, 'wrong_state');
    decideOne(r, body.decision, body.reason);
    log(`decided a relationship: ${body.decision} (demo)`, r.key);
    return ok({ key: r.key, to: r.status });
  }
  return ok({ relationship: row(r), from: r.from, to: r.to, evidence: r.evidence, decisions: DECISIONS.filter((x) => x.key === r.key) });
}
