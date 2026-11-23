// Demo backend for the AI Governance Implementation Observatory (M3.25–M3.27) — SAMPLE data only. A few draft indicators
// shaped like the real codebook (every text says "(sample)"), sample proposals for invented jurisdictions' codes on
// example.org addresses, and the researcher approval. No score, index or ranking. Nothing is saved; reloading resets it.
const now = () => new Date().toISOString();
const ago = (d) => new Date(Date.now() - d * 864e5).toISOString();
const T = (s) => `${s} (sample)`;
const mk = (id, dimension, dimension_label, layer, name, value_type, allowed_values, derivation) => ({ id, dimension, dimension_label, layer, name: T(name), concept: T('What the indicator is about'),
  operational_definition: T('What exactly is observed, when'), unit: 'jurisdiction-year', value_type, allowed_values, source_description: T('Official legal texts'), coding_rules: T('How a value is coded'),
  evidence_requirements: T('The provision quoted with its official address'), missing_data_treatment: T('Not collected, not applicable, no evidence found — never shown as 0 or "no"'),
  update_frequency: 'annually', limitations: T('Draft definition awaiting a researcher'), derivation, version: 1, status: 'draft', approved_by_name: null, approved_at: null, methodology_ref: null,
  versions: [{ version: 1, saved_by: 'governance seed', saved_at: ago(1), change_note: 'Draft seeded from the brief\'s dimensions (sample)' }], decisions: [] });
const YN = [{ code: 'yes', label: 'Yes', definition: T('A source shows it') }, { code: 'no', label: 'No', definition: T('An official source states the absence') }];
const IND = [
  mk('GOV-LEG-01', 'legislation', 'Legislation', 'de_jure', 'AI-specific binding law in force', 'categorical', YN, 'law_ai_law_in_force'),
  mk('GOV-REG-01', 'registers', 'Registers', 'institutional_capacity', 'Official public register at national level', 'categorical', YN, 'register_national'),
  mk('GOV-REG-03', 'registers', 'Registers', 'de_facto', 'Entries in the official registers (as held)', 'count', [], 'register_entries'),
  mk('GOV-CMP-02', 'complaint_appeal', 'Complaint and appeal mechanisms', 'institutional_capacity', 'Complaint route documented by an official body', 'categorical', [YN[0]], null),
];
let nextId = 1;
const obs = (indicator_id, jurisdiction, jurisdiction_name, v) => ({ id: nextId++, indicator_id, indicator_version: 1, jurisdiction, jurisdiction_name, period: '2026', as_of: now().slice(0, 10), value_status: 'value',
  value_code: v.code ?? null, value_number: v.n ?? null, source_url: 'https://example.org/sample-record', source_title: T('Published record of the platform'), evidence_refs: [{ title: T('Sample published record'), official_url: 'https://example.org/sample-law' }],
  review_state: 'proposed', origin: `derived:${IND.find((i) => i.id === indicator_id).derivation}`, decision_note: null });
const OBS = [obs('GOV-LEG-01', 'XA', 'Sample jurisdiction A', { code: 'yes' }), obs('GOV-REG-01', 'XB', 'Sample jurisdiction B', { code: 'yes' }), obs('GOV-REG-03', 'XB', 'Sample jurisdiction B', { n: 12 })];
const scoring = () => ({ gate_enabled: false, approved_methodologies: 0, computation: 'none', note: 'No composite score, index or ranking is computed (sample demo).' });
const row = (i) => ({ ...i, proposed: OBS.filter((o) => o.indicator_id === i.id && o.review_state === 'proposed').length, confirmed: OBS.filter((o) => o.indicator_id === i.id && o.review_state === 'confirmed').length });
const counts = () => Object.entries(OBS.reduce((m, o) => ({ ...m, [o.review_state]: (m[o.review_state] ?? 0) + 1 }), {})).map(([review_state, n]) => ({ review_state, n }));

export function governanceDemo({ method, seg, q, body, me, caps, can, ok, bad, log }) {
  if (seg[0] !== 'governance') return null;
  const approver = caps.includes('observatories:approve_indicators');
  if (seg[1] === 'approval') {
    if (!approver) return bad(403, 'not_allowed');
    if (!seg[2]) return ok({ awaiting: IND.filter((i) => i.status === 'draft').map(row), approved: IND.filter((i) => i.status === 'approved').map(row), withdrawn: [], methodologies: [], scoring: scoring() });
    const i = IND.find((x) => x.id === seg[3]);
    if (!i) return bad(404, 'not_found');
    if (method === 'GET') return ok({ indicator: i });
    if (!String(body?.methodology_ref ?? '').trim()) return bad(400, 'methodology_ref_required');
    if (body.decision === 'approve') Object.assign(i, { status: 'approved', approved_by_name: me.name, approved_at: now(), methodology_ref: body.methodology_ref });
    else i.status = 'withdrawn';
    i.decisions.unshift({ version: i.version, decision: body.decision === 'approve' ? 'approved' : 'withdrawn', staff_name: me.name, staff_role: me.accountRole, decided_at: now(), methodology_ref: body.methodology_ref, note: body.note ?? null });
    log(`${body.decision === 'approve' ? 'approved' : 'withdrew'} a governance indicator (sample)`, i.id);
    return ok({ indicator: i });
  }
  if (!can('observatories')) return bad(403, 'not_allowed');
  if (!seg[1]) return ok({ indicators: ['draft', 'approved', 'withdrawn'].map((s) => ({ status: s, n: IND.filter((i) => i.status === s).length })),
    observations: Object.fromEntries(counts().map((c) => [c.review_state, c.n])), public_observations: OBS.filter((o) => o.review_state === 'confirmed' && IND.find((i) => i.id === o.indicator_id).status === 'approved').length,
    scoring: scoring(), can: { prepare: me.role === 'admin', approve: approver } });
  if (seg[1] === 'prepare' || seg[1] === 'derive') { log('proposed governance values (sample)'); return ok({ codebook: seg[1] === 'prepare' ? { created: 0, kept: IND.length } : undefined, derivation: [{ proposed: 0, updated: 0, withdrawn: 0 }] }); }
  if (seg[1] === 'indicators') {
    if (!seg[2]) return ok({ items: IND.map(row) });
    const i = IND.find((x) => x.id === seg[2]);
    if (!i) return bad(404, 'not_found');
    if (method === 'GET') return ok({ indicator: i });
    const { change_note, keep_derivation, ...fields } = body ?? {};
    const changed = Object.keys(fields).filter((k) => fields[k] !== i[k]);
    if (!changed.length) return ok({ indicator: i, changed: [], new_version: false });
    const was = i.status === 'approved';
    Object.assign(i, fields, { version: i.version + 1, status: 'draft', approved_by_name: null, approved_at: null, methodology_ref: null });
    if (changed.includes('coding_rules') && !keep_derivation) i.derivation = null;
    i.versions.unshift({ version: i.version, saved_by: me.name, saved_at: now(), change_note: change_note || `Changed: ${changed.join(', ')}` });
    log('edited a governance indicator (sample)', i.id);
    return ok({ indicator: i, changed, new_version: true, was_approved: was });
  }
  if (seg[1] === 'observations') {
    if (!seg[2] && method === 'GET') {
      const items = OBS.filter((o) => (!q.get('review_state') || o.review_state === q.get('review_state')) && (!q.get('indicator') || o.indicator_id === q.get('indicator')) && (!q.get('jurisdiction') || o.jurisdiction === q.get('jurisdiction')))
        .map((o) => { const i = IND.find((x) => x.id === o.indicator_id); return { ...o, indicator_name: i.name, indicator_status: i.status }; });
      return ok({ items, total: items.length, page: 1, pages: 1, counts: counts() });
    }
    if (!seg[2] && method === 'POST') {
      if (body?.value_status === 'value' && (!body.source_url || !body.evidence_quote)) return { ok: false, status: 400, data: { error: 'invalid', message: 'A value needs its source and the evidence (a quotation or the published records it rests on).' } };
      const o = { ...body, id: nextId++, indicator_version: 1, jurisdiction_name: body.jurisdiction, review_state: 'confirmed', origin: 'person', evidence_refs: [] };
      OBS.push(o); log('recorded a governance observation (sample)', o.indicator_id);
      return ok({ observation: o }, 201);
    }
    const o = OBS.find((x) => x.id === Number(seg[2]));
    if (!o) return bad(404, 'not_found');
    if (seg[3] === 'decide') { o.review_state = body?.decision === 'confirm' ? 'confirmed' : 'rejected'; o.decision_note = body?.note ?? null; log(`${o.review_state} a proposed governance observation (sample)`, o.indicator_id); return ok({ observation: o }); }
  }
  return bad(404, 'not_found');
}
