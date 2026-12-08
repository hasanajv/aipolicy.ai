// Demo: corrections and organisation responses (M7.5; API admin/corrections.ts) and AIPolicy News dataset updates (M7.6;
// admin/news-dataset-updates.ts). SAMPLE DATA ONLY — invented requests about sample records; everything stays in this browser.
const KINDS = { correction: 'Correction of a published record', organisation_response: 'Response of an organisation named in a record' };
const STATUSES = { received: 'Received', in_review: 'In review', needs_information: 'Waiting for information', accepted: 'Accepted: the record is corrected', partly_accepted: 'Partly accepted', rejected: 'Not accepted',
  published: 'Response published', declined: 'Response not published', duplicate: 'Duplicate of another request', spam: 'Spam', withdrawn: 'Withdrawn by the requester' };
const ENTRY_KINDS = { correction: 'Correction', clarification: 'Clarification', update: 'Update' };
const DECISIONS = { correction: ['in_review', 'needs_information', 'accepted', 'partly_accepted', 'rejected', 'duplicate', 'spam', 'withdrawn'], organisation_response: ['in_review', 'needs_information', 'declined', 'duplicate', 'spam', 'withdrawn'] };
const AREA = (d) => (['law-and-standards', 'algorithm-register'].includes(d) ? 'hub' : d === 'incident-map' ? 'incidents' : d === 'news' ? 'news' : 'observatories');
const now = () => new Date().toISOString();
const ago = (days) => new Date(Date.now() - days * 864e5).toISOString();

const requests = [
  { id: 'CR-0A1B2C3D', kind: 'correction', dataset: 'incident-map', subject_type: 'im_cases', subject_id: 'IM-3FA9C2', subject_title: 'Sample case: benefit-fraud risk scoring (sample)', part: 'Decision date',
    message: 'The decision was given on 3 May 2024, not 2023 (sample request).', source_url: 'https://example.org/decision', organisation: null, contact: { name: 'Sample Person', email: 'sample@example.org', role: null },
    consent_publish: false, origin: 'public', status: 'received', created_at: ago(1) },
  { id: 'CR-4E5F6A7B', kind: 'organisation_response', dataset: 'enforcement', subject_type: 'enf_actions', subject_id: 'EN-0000A1B2', subject_title: 'Sample enforcement action (sample)', part: null,
    message: 'We have appealed the decision; the appeal is pending (sample response).', source_url: null, organisation: 'Sample Authority', contact: { name: null, email: 'press@authority.example', role: 'Press office' },
    consent_publish: true, consent_at: ago(2), origin: 'public', status: 'in_review', created_at: ago(2) },
];
const decisions = { 'CR-0A1B2C3D': [{ from_status: null, to_status: 'received', reason: 'Received through the public form', by_name: 'public form', at: ago(1) }],
  'CR-4E5F6A7B': [{ from_status: null, to_status: 'received', reason: 'Received through the public form', by_name: 'public form', at: ago(2) }, { from_status: 'received', to_status: 'in_review', reason: 'Checking against the record (sample).', by_name: 'Sample Editor', at: ago(1) }] };
const entries = [];
const responses = {};
let nextEntry = 1;
const updates = [
  { id: 1, dataset: 'incident-map', title: 'Sample case newly published (sample)', country: 'NL', page_url: '/registry/incident-map/case/?id=IM-3FA9C2', published_at: ago(0.5), state: 'new', item_count: 1 },
  { id: 2, dataset: 'algorithm-register', title: '12 new Algorithm Register entries from the official register (NL) (sample)', country: 'NL', page_url: '/intelligence-hub/algorithm-register/?country=NL', published_at: ago(1), state: 'new', item_count: 12 },
  { id: 3, dataset: 'enforcement', title: 'Sample enforcement action (sample)', country: 'IE', page_url: '/enforcement/record/?id=EN-0000A1B2', published_at: ago(3), state: 'dismissed', reason: 'Routine decision (sample).', decided_by: 'Sample Editor', item_count: 1 },
];

// Phase 4 (7 Dec 2026): aipolicy updates, the template articles (admin/news-update-articles.ts). SAMPLE DATA ONLY.
const updArticles = [
  { id: 1, kind: 'roundup', kind_label: 'Monthly round-up', state: 'published', headline: 'aipolicy update: what changed in the databases in November 2026 (sample)', dek: 'Sample round-up written from the approved monthly update.', body: 'Sample text.', created_at: ago(1), held_reason: null },
  { id: 2, kind: 'promise_status', kind_label: 'Promise status', state: 'held', headline: 'aipolicy update: a sample promise is now recorded as not kept (sample)', dek: 'Held until the "not kept" status is accepted (the independent judges decide).', body: 'Sample text.', created_at: ago(2), held_reason: 'a "not kept" status is not yet accepted' },
  { id: 3, kind: 'bill_stage', kind_label: 'Bill stage', state: 'accepted', headline: 'aipolicy update: a sample bill moved to its second reading (sample)', dek: null, body: 'Sample text.', created_at: ago(4), held_reason: null, decided_by: 'Sample Owner' },
];
export function correctionsDemo({ method, seg, q, body, me, can, ok, bad, log }) {
  if (seg[0] === 'news' && seg[1] === 'update-articles') {
    if (!can('news')) return bad(403, 'not_allowed');
    if (!seg[2]) { const st = q.state; return ok({ items: updArticles.filter((a) => !st || a.state === st), counts: updArticles.reduce((a, u) => ({ ...a, [u.state]: (a[u.state] ?? 0) + 1 }), {}),
      limits: { roundup_per_month: 1, launch: 'one article per launch', others_per_week: 3, others_this_week: 1 }, label: 'aipolicy update', templates: [], can_accept: me.accountRole === 'super_admin' }); }
    const a = updArticles.find((x) => String(x.id) === seg[2]);
    if (!a) return bad(404, 'not_found');
    if (seg[3] === 'accept') { if (me.accountRole !== 'super_admin') return bad(403, 'owner_only'); Object.assign(a, { state: 'accepted', decided_by: me.name }); log('accepted an aipolicy update (demo)'); return ok({ ok: true }); }
    if (seg[3] === 'edit') { Object.assign(a, { headline: body?.headline ?? a.headline, dek: body?.dek ?? a.dek, body: body?.body ?? a.body }); return ok({ ok: true }); }
    if (seg[3] === 'unpublish') { if ((body?.reason ?? '').trim().length < 3) return bad(400, 'reason_required'); Object.assign(a, { state: 'unpublished', decision_note: body.reason, decided_by: me.name }); return ok({ ok: true }); }
    return bad(404, 'not_found');
  }
  if (seg[0] === 'news' && seg[1] === 'dataset-updates') {
    if (!can('news')) return bad(403, 'not_allowed');
    if (!seg[2]) { const st = q.state ?? 'new'; return ok({ items: updates.filter((u) => st === 'all' || u.state === st), counts: updates.reduce((a, u) => ({ ...a, [u.state]: (a[u.state] ?? 0) + 1 }), {}), since: ago(10) }); }
    if (seg[2] === 'refresh') return ok({ created: 0, grouped: 0, withdrawn: 0 });
    const u = updates.find((x) => String(x.id) === seg[2]);
    if (!u) return bad(404, 'not_found');
    if (u.state !== 'new') return bad(409, 'wrong_state', { message: `The candidate is ${u.state}.` });
    if (seg[3] === 'offer') { Object.assign(u, { state: 'offered', story_id: 'demo', decided_by: me.name }); log('added a dataset update to the aipolicy News stories (demo)'); return ok({ ok: true, story_id: 'demo' }); }
    if (seg[3] === 'dismiss') { if ((body?.reason ?? '').trim().length < 3) return bad(400, 'reason_required'); Object.assign(u, { state: 'dismissed', reason: body.reason, decided_by: me.name }); return ok({ ok: true }); }
    return bad(404, 'not_found');
  }
  if (seg[0] !== 'corrections') return null;
  const visible = (d) => can(AREA(d));
  const admin = me.role === 'admin';
  if (seg[1] === 'meta') return ok({ kinds: KINDS, statuses: STATUSES, entry_kinds: ENTRY_KINDS, decisions: DECISIONS, intake_open: true, may_switch_intake: admin, datasets: [] });
  if (seg[1] === 'settings') return admin ? ok({ ok: true, open: !!body?.open }) : bad(403, 'not_allowed');
  if (seg[1] === 'entries') {
    if (!seg[2] && method === 'POST') { const e = { id: nextEntry++, ...body, state: 'draft', created_by: me.name, created_at: now() }; entries.push(e); return ok({ id: e.id }, 201); }
    const e = entries.find((x) => String(x.id) === seg[2]);
    if (!seg[2]) return ok({ items: entries });
    if (!e) return bad(404, 'not_found');
    if (method === 'DELETE') { if (e.state !== 'draft') return bad(409, 'not_draft'); entries.splice(entries.indexOf(e), 1); return ok({ ok: true }); }
    if (seg[3] === 'publish') { Object.assign(e, { state: 'published', published_by: me.name, published_at: now() }); log('published a correction entry (demo)'); return ok({ ok: true }); }
    if (seg[3] === 'withdraw') { Object.assign(e, { state: 'withdrawn', withdrawal_note: body?.note }); return ok({ ok: true }); }
    return bad(409, 'published', { message: 'A published entry is never edited.' });
  }
  if (!seg[1]) {
    if (method === 'POST') return bad(404, 'not_public', { message: 'In the demo, requests are recorded only through the sample data.' });
    const st = q.status ?? 'open';
    return ok({ items: requests.filter((r) => visible(r.dataset) && (st === 'all' || (st === 'open' ? ['received', 'in_review', 'needs_information'].includes(r.status) : r.status === st)))
      .map((r) => ({ ...r, contact: undefined, status_label: STATUSES[r.status] })) });
  }
  const r = requests.find((x) => x.id === seg[1]);
  if (!r || !visible(r.dataset)) return bad(404, 'not_found');
  if (!seg[2]) {
    return ok({ request: { ...r, contact: undefined, status_label: STATUSES[r.status] }, contact: r.contact, may_edit: true,
      record: { public: true, title: r.subject_title, page_url: r.dataset === 'incident-map' ? `/registry/incident-map/case/?id=${r.subject_id}` : `/${r.dataset}/record/?id=${r.subject_id}` },
      organisations_named: r.kind === 'organisation_response' ? [{ name: 'Sample Authority', role: 'authority', entity_id: null }] : [], decisions: decisions[r.id] ?? [],
      versions: [{ version: 2, changed_by: 'Sample Editor', reason: 'Corrected the decision date (sample)', at: ago(0.2), fields: ['decision_date'] }, { version: 1, changed_by: 'backfill (M1.11)', reason: 'Version 1', at: ago(30), fields: [] }],
      entries: entries.filter((e) => e.record_id === r.subject_id), response: responses[r.id] ?? null, other_requests: [] });
  }
  if (seg[2] === 'decision') {
    if ((body?.reason ?? '').trim().length < 5) return bad(400, 'reason_required');
    (decisions[r.id] ??= []).push({ from_status: r.status, to_status: body.status, reason: body.reason, by_name: me.name, at: now() });
    r.status = body.status; r.decided_by = me.name; log(`decided a request (demo): ${body.status}`, r.id); return ok({ ok: true });
  }
  if (seg[2] === 'response' && !seg[3]) { responses[r.id] = { state: 'draft', public_text: body.public_text ?? r.message, edit_note: body.edit_note ?? null }; return ok({ id: '1' }); }
  if (seg[3] === 'publish') { if (!r.consent_publish) return bad(409, 'no_consent', { message: 'The organisation has not agreed to publication.' }); responses[r.id].state = 'published'; r.status = 'published'; return ok({ ok: true }); }
  if (seg[3] === 'withdraw') { responses[r.id].state = 'withdrawn'; r.status = 'withdrawn'; return ok({ ok: true }); }
  return bad(404, 'not_found');
}
