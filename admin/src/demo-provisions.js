// Demo backend for the Provision Matrix page: SAMPLE DATA ONLY. The laws, articles and quotations below are invented
// for the demo build (titles end in "(demo)"); they are sample shapes, not the coded release. Nothing is saved or sent,
// and reloading resets everything. Real cells come from /admin/api/law-provisions.
const THEMES = [['scope', 'Scope and definitions'], ['risk', 'Risk approach'], ['obligations', 'Obligations'], ['gpai', 'General-purpose and frontier models'], ['rights', 'Rights and remedies'], ['governance', 'Governance and enforcement']].map(([key, label]) => ({ key, label }));
const VALUES = [['present', 'Present', 'The text contains the provision as defined.'], ['partial', 'Partly', 'The text addresses the subject only in part; the note says which.'], ['absent', 'Not found', 'Not found in the text as coded on the coding date.'],
  ['not_applicable', 'Not applicable', 'Depends on a provision the text does not contain.'], ['unclear', 'Unclear', 'The text is ambiguous; the coder did not choose.']].map(([key, label, definition]) => ({ key, label, definition }));
export const PROVS = [['ai_definition', 'scope', 'Definition of AI'], ['territorial_scope', 'scope', 'Territorial scope'], ['prohibited_practices', 'risk', 'Prohibited practices'], ['high_risk_categories', 'risk', 'High-risk categories'],
  ['transparency_users', 'obligations', 'Transparency to users'], ['incident_reporting', 'obligations', 'Serious-incident reporting'], ['gpai_obligations', 'gpai', 'Obligations for general-purpose models'],
  ['right_explanation', 'rights', 'Right to an explanation'], ['penalties', 'governance', 'Penalties'], ['entry_into_force', 'governance', 'Entry into force']]
  .map(([key, theme, label]) => ({ key, theme, label, question: `Does the text contain: ${label.toLowerCase()}? (sample)`, definition: 'Sample definition for the demo build.', structured: key === 'penalties' ? [{ key: 'max_amount', label: 'Highest amount', kind: 'number' }, { key: 'currency', label: 'Currency', kind: 'text' }] : [] }));
export const LAWS = [['sample-act-a', 'Sample AI Act A (demo)', 'Sampleland'], ['sample-act-b', 'Sample AI Act B (demo)', 'Demoria']];
let seq = 0;
const state = { public_api: true, cells: LAWS.flatMap(([law], li) => PROVS.map((p, i) => {
  const value = ['present', 'partial', 'absent'][(i + li) % 3];
  const quoted = value !== 'absent';
  return { id: String(++seq), law_id: law, provision_key: p.key, codebook_version: 1, value, structured: p.key === 'penalties' && quoted ? { max_amount: 1000, currency: 'EUR' } : {}, articles: quoted ? `Article ${i + 2} (sample)` : null,
    quote: quoted ? 'Sample quotation for the demo build; not the words of any law.' : null, quote_language: quoted ? 'en' : null, quote_translation: null, source_url: 'https://example.org/sample-act', coded_on: '2026-12-01', coder: 'Sample coder (demo)',
    note: quoted ? null : 'Not found in the sample text.', second_pass: 'agree', state: li === 0 && i < 6 ? 'published' : 'candidate', review_note: null, approved_by_name: li === 0 && i < 6 ? 'Sample Person (demo)' : null, approved_at: null,
    recheck: li === 0 && (p.key === 'entry_into_force'), recheck_reason: li === 0 && p.key === 'entry_into_force' ? 'A date of the Law & Standards record changed: in force (2026-01-01 → 2026-06-01). (sample)' : null, recheck_at: null, version: 1, created_by_kind: 'system', stale: false, history: [] };
})) };
const lawOf = ([id, title, jurisdiction]) => {
  const cs = state.cells.filter((c) => c.law_id === id);
  const k = (f) => cs.filter(f).length;
  return { id, scope_type: 'ai_specific', first_release_open: false, record_id: `demo-${id}`, title, short_name: title.replace(' (demo)', ''), jurisdiction, text_version: 'Sample text version', language: 'en', language_note: null, source_url: 'https://example.org/sample-act', source_note: null,
    codebook_version: 1, coded_on: '2026-12-01', coder: 'Sample coder (demo)', status: 'in_force', in_force_on: '2026-01-01', record_public: true, record_state: 'published', record_changed: k((c) => c.recheck) > 0,
    recheck_reason: cs.find((c) => c.recheck)?.recheck_reason ?? null, recheck_at: null, expected: PROVS.length, missing: 0,
    cells: { total: cs.length, candidate: k((c) => c.state === 'candidate'), published: k((c) => c.state === 'published'), rejected: k((c) => c.state === 'rejected'), unpublished: k((c) => c.state === 'unpublished'), recheck: k((c) => c.recheck), stale: 0, quoted: k((c) => c.quote) } };
};

export function provisionsDemo({ method, seg, body, me, can, ok, bad }) {
  if (seg[0] !== 'law-provisions') return null;
  if (!can('hub')) return bad(403, 'not_allowed');
  if (method === 'GET' && seg.length === 1) {
    const laws = LAWS.map(lawOf);
    const sum = (k) => laws.reduce((a, l) => a + l.cells[k], 0);
    return ok({ codebook: { version: 1, title: 'AI Law Provision Matrix codebook (sample)', released_on: '2026-12-01', notes: 'Sample codebook for the demo build: 10 of the provisions.', provisions: PROVS, themes: THEMES, values: VALUES, problems: [] }, laws,
      totals: { laws: laws.length, provisions: PROVS.length, cells: sum('total'), candidate: sum('candidate'), published: sum('published'), rejected: sum('rejected'), unpublished: sum('unpublished'), recheck: sum('recheck'), stale: 0, quoted: sum('quoted'), expected: laws.length * PROVS.length },
      public_api: state.public_api, stale_after_days: 365, quote_max: 600, notice: 'Information, not legal advice.', can: { review: true, import: me.role === 'admin', switch: me.superAdmin === true || me.accountRole === 'super_admin' }, sample: true });
  }
  if (seg[1] === 'thresholds') {   // threshold values (migration 355): one invented sample, marked as such
    if (method === 'POST') return ok({ done: (body.ids ?? []).length, refused: [] });
    return ok({ items: [{ id: 1, title: 'Sample threshold (sample)', jurisdiction: 'EU', value_text: '10^25 operations (sample)', value_log10: 25, unit: 'training_operations', article: 'Article 1 (sample)',
      quote: 'a threshold of 10^25 operations (sample)', source_url: 'https://example.org/sample', status: 'in_force', state: 'candidate', record_id: 'sample', record_title: 'Sample law (sample)', proposal_id: null, verification: { sample: true } }],
      note: 'Sample threshold values for the demo build.' });
  }
  if (method === 'GET' && seg[1] === 'laws') { const l = LAWS.find((x) => x[0] === seg[2]); return l ? ok({ law: lawOf(l), cells: state.cells.filter((c) => c.law_id === l[0]) }) : bad(404, 'not_found'); }
  if (method === 'GET' && seg[1] === 'cells' && seg[3] === 'history') { const c = state.cells.find((x) => x.id === seg[2]); return c ? ok({ history: [...c.history, { id: 0, version: 1, at: new Date(Date.now() - 864e5).toISOString(), actor: 'import sample (demo)', actor_kind: 'system', action: 'imported', fields: [], note: 'sample' }] }) : bad(404, 'not_found'); }
  if (method === 'PUT' && seg[1] === 'cells') {
    const c = state.cells.find((x) => x.id === seg[2]);
    if (!c) return bad(404, 'not_found');
    if (['present', 'partial'].includes(body.value) && (!body.articles || !body.quote)) return bad(400, 'invalid', { message: '"Present" and "partly" need the article and an exact quotation from the official text.' });
    Object.assign(c, { value: body.value, articles: body.articles || null, quote: body.quote || null, quote_translation: body.quote_translation || null, note: body.note || null, structured: body.structured ?? {}, version: c.version + 1, coder: me.name, second_pass: null });
    c.history.unshift({ id: Date.now(), version: c.version, at: new Date().toISOString(), actor: me.name, actor_kind: 'person', action: 'edited', fields: [{ field: 'value' }], note: body.reason || null });
    return ok({ changed: true, cell: c });
  }
  if (method === 'POST' && seg[1] === 'cells' && seg[2] === 'decide') {
    const from = { approve: ['candidate'], reject: ['candidate'], unpublish: ['published'], reopen: ['rejected', 'unpublished'], recheck_done: ['candidate', 'published'] }[body.decision];
    if (!from) return bad(400, 'invalid', { message: 'Unknown decision.' });
    if (['reject', 'unpublish'].includes(body.decision) && !(body.reason ?? '').trim()) return bad(400, 'reason_required', { message: 'A reason is required.' });
    let done = 0;
    for (const id of body.ids ?? []) {
      const c = state.cells.find((x) => x.id === String(id));
      if (!c || !from.includes(c.state) || (body.decision === 'recheck_done' && !c.recheck)) continue;
      if (body.decision === 'recheck_done') { c.recheck = false; c.recheck_reason = null; } else c.state = { approve: 'published', reject: 'rejected', unpublish: 'unpublished', reopen: 'candidate' }[body.decision];
      if (body.reason) c.review_note = body.reason;
      c.history.unshift({ id: Date.now() + done, version: c.version, at: new Date().toISOString(), actor: me.name, actor_kind: 'person', action: { approve: 'approved', reject: 'rejected', unpublish: 'unpublished', reopen: 'reopened', recheck_done: 'recheck_cleared' }[body.decision], fields: [], note: body.reason || null });
      done++;
    }
    return ok({ done, skipped: (body.ids ?? []).length - done });
  }
  if (method === 'POST' && seg[1] === 'import') return ok({ laws_added: 0, laws_existing: LAWS.length, laws_skipped: [], cells_added: 0, cells_existing: state.cells.length, cells_refused: [] });
  if (method === 'PUT' && seg[1] === 'public-api') { if (!(me.superAdmin || me.accountRole === 'super_admin')) return bad(403, 'super_admin_only', { message: 'Only a Super Administrator (the owner) switches the public API of the matrix.' }); state.public_api = body.on === true; return ok({ public_api: state.public_api }); }
  return bad(404, 'not_found');
}
