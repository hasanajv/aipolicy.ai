// Demo backend for the aipolicy Monthly newsletter centre (/newsletter/*). Every edition, record and figure here is
// invented and marked "Sample". The demo never collects data, never calls a model and never sends an e-mail:
// actions change only this in-memory sample data, and say so.
import EDITOR from '../../api/prompts/weekly-editor.md?raw';
import SELECTOR from '../../api/prompts/weekly-selector.md?raw';

const H = 3_600_000;
const ago = (h) => new Date(Date.now() - h * H).toISOString();
const day = (d) => new Date(Date.now() - d * 24 * H).toISOString().slice(0, 10);
let n = 1;
const uid = () => `00000000-0000-4000-b000-${String(n++).padStart(12, '0')}`;
const hash = (o) => { let h = 0; for (const ch of JSON.stringify(o)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h.toString(16).padStart(8, '0'); };

const content = (headline) => ({
  headline, intro: 'Sample: an executive introduction of two or three sentences on what happened across AI governance, research and society this week, written from approved records only.',
  editorial_note: 'Sample: what made this week significant — implementation, not new law.',
  key_developments: [{ text: 'Sample: a regulator opened a consultation on draft guidance.', cites: ['H1'] }, { text: 'Sample: a research institute published an open dataset.', cites: ['R1'] }, { text: 'Sample: a national strategy entered its second phase.', cites: ['H2'] }],
  at_a_glance: [{ label: 'Europe', text: 'Sample: consultation on draft guidance opened.', cites: ['H1'] }, { label: 'Research', text: 'Sample: open dataset released.', cites: ['R1'] }],
  sections: [
    { id: 'policy', title: 'Global AI policy and regulation', intro: null, items: [{ heading: 'Sample: consultation on draft guidance opens', what: 'Sample: the regulator asked for comments on draft guidance for providers.', where: 'Sample region', who: 'Sample regulator', why: 'Sample: providers will have to follow the guidance once adopted.', next: 'Sample: comments close next month.', kind: 'regulatory', cites: ['H1', 'N1'] },
      { heading: 'Sample: national strategy moves to its second phase', what: 'Sample: the government published the next phase of its strategy.', where: 'Sample country', who: 'Sample ministry', why: 'Sample: it sets funding priorities for three years.', next: null, kind: 'country', cites: ['H2'] }] },
    { id: 'research', title: 'Research, technology and innovation', intro: null, items: [{ heading: 'Sample: an open dataset of incident reports', what: 'Sample: the institute released a dataset (not peer-reviewed).', where: null, who: 'Sample institute', why: 'Sample: researchers can compare incidents across sectors.', next: null, kind: 'research', cites: ['R1'] }] },
  ],
  watch_next: [{ date: day(-10), text: 'Sample: the consultation closes.', cites: ['H1'] }, { date: null, text: 'Sample: a parliamentary committee hearing.', cites: ['H2'] }],
  platform: [{ text: 'Sample: read the AI Policy News coverage of the consultation.', cites: ['N1'] }],
});
const checksFor = (ok = true) => ({ ok, words: 640, estimatedPages: 1.4, at: ago(1), items: [
  { id: 'citations', group: 'quality', ok: true, severity: 'block', label: 'Every citation refers to supplied material' },
  { id: 'numbers', group: 'quality', ok: true, severity: 'block', label: 'Every number appears in the approved material' },
  { id: 'legal_status', group: 'quality', ok, severity: 'block', label: 'Legal status matches the Intelligence Hub', detail: ok ? undefined : 'Sample: "bill adopted" (H2 is under_review)' },
  { id: 'repetition', group: 'quality', ok: true, severity: 'review', label: 'No development covered twice' },
  { id: 'balance', group: 'quality', ok: true, severity: 'review', label: 'No single country dominates without reason' },
  { id: 'eligibility', group: 'confidentiality', ok: true, severity: 'block', label: 'Only records approved for publication are cited' },
  { id: 'pii', group: 'confidentiality', ok: true, severity: 'block', label: 'No personal or internal details in the text' },
  { id: 'length', group: 'design', ok: false, severity: 'review', label: 'About 3–5 pages (shorter when the week is quiet)', detail: 'Sample: 640 words, about 1.4 pages' },
  { id: 'disclosure', group: 'design', ok: true, severity: 'info', label: 'AI-assisted disclosure and correction contact are in the template' }] });
const cand = (cite, module, title, extra = {}) => ({ ref: `${module}:${cite}`, module, cite, title, summary: `Sample: summary of “${title.replace(/^Sample: /, '')}”.`, country: 'EU', region: 'europe', topic: 'policy', dev_type: 'consultation',
  status_label: 'under_consultation', event_date: day(3), published_date: day(2), url: 'https://example.org/sample', internal_url: 'https://aipolicy.ai/sample', classification: 'public', eligible: true, eligibility_reason: 'Public',
  approved_by: null, verification: 'Sample: verified', score: 68.5, dims: { global: 7, policy: 8, research: 5, society: 6, novelty: 7, international: 6, evidence: 8 }, cluster: `${module}:${cite}`, included: true, reason: 'Sample: score 68.5 — matters to every provider', section: 'policy', pii: [], ...extra });
const candidates = () => [
  cand('H1', 'hub', 'Sample: regulator opens consultation on draft guidance'),
  cand('N1', 'news', 'Sample: news article on the consultation', { included: false, reason: 'Same development as an included item (duplicate cluster); linked from it', cluster: 'hub:H1' }),
  cand('H2', 'hub', 'Sample: national strategy enters second phase', { status_label: 'being_implemented', score: 61 }),
  cand('R1', 'research', 'Sample: open dataset of incident reports', { section: 'research', topic: 'dataset', status_label: 'published; not applicable', score: 59 }),
  cand('R2', 'research', '(internal record)', { classification: 'internal', eligible: false, eligibility_reason: 'Internal: never sent to the writing model', included: false, reason: 'Internal: never sent to the writing model', summary: null, score: null, dims: null, url: null }),
  cand('R3', 'research', 'Sample: partner briefing', { classification: 'public_with_approval', eligible: false, eligibility_reason: 'Needs approval before it can be used', included: false, reason: 'Needs approval before it can be used', score: null, dims: null }),
  cand('R4', 'research', 'Sample: study with a contact address', { eligible: false, pii: ['email address'], eligibility_reason: 'Blocked: email address found in the text', included: false, reason: 'Blocked: email address found in the text', score: null, dims: null }),
  cand('G1', 'registry', 'Sample: Bias Registry figures for the last two weeks', { section: 'platform', topic: 'registry', score: 44, included: false, reason: 'Score 44 below 45' }),
];
const selection = () => ({ at: ago(1), candidates: 8, eligible: 5, included: 3, confidentialityExclusions: [{ ref: 'research:R2', title: '(internal record)', reason: 'Internal: never sent to the writing model' }, { ref: 'research:R3', title: 'Sample: partner briefing', reason: 'Needs approval before it can be used' }, { ref: 'research:R4', title: 'Sample: study with a contact address', reason: 'Blocked: email address found in the text' }],
  needsApproval: [{ ref: 'research:R3', title: 'Sample: partner briefing' }], duplicateClusters: [[{ ref: 'hub:H1', title: 'Sample: regulator opens consultation on draft guidance' }, { ref: 'news:N1', title: 'Sample: news article on the consultation' }]],
  missingInformation: [], sensitive: [], sections: { policy: 2, research: 1 }, scoring: { model: 'gpt-5-mini (sample)', costUsd: 0.0012 } });

function edition(o) {
  const id = uid();
  const c = content(o.headline);
  const versions = [{ version: 1, source: 'ai', editor: 'schedule', note: 'Generated', words: 640, content: c, content_hash: hash(c), checks: checksFor(o.ok ?? true), gen: { model: 'gpt-5-mini (sample)', input: 9400, output: 3100, cost: 0.0086, ms: 41000 }, at: ago(o.h ?? 2) }];
  return { id, number: o.number ?? null, status: o.status, cadence: o.cadence ?? 'monthly', mu_run_id: o.run ?? null, period_start: day(o.d + 6), period_end: day(o.d), language: 'en', target_pages: 4, categories: ['policy', 'research', 'society', 'watch'], editorial_note: null,
    excluded_refs: [], forced_refs: [], current_version: 1, selection: selection(), checks: versions[0].checks, block_reason: o.ok === false ? 'Sample: Legal status matches the Intelligence Hub: "bill adopted" (H2 is under_review)' : null,
    approved_version: o.approved ? 1 : null, approved_hash: o.approved ? versions[0].content_hash : null, approved_by: o.approved ? 'Valon Hasanaj' : null, approved_at: o.approved ? ago(o.h ?? 2) : null,
    scheduled_for: o.scheduled ?? null, segment: 'all', distributed_at: o.distributed ? ago(o.h ?? 2) : null, recipients: o.distributed ? 41 : 0, failures: 0, pages: o.pages ?? 2, has_pdf: true,
    created_by: 'schedule', created_at: ago((o.h ?? 2) + 1), updated_at: ago(o.h ?? 2), request: null, request_arg: null, request_by: null, requested_at: null, last_error: null,
    versions, candidates: candidates(), tests: [], deliveries: { sent: o.distributed ? 41 : 0, failed: 0 } };
}
const editions = [
  edition({ headline: 'Sample: What was published, November 2026', status: 'awaiting_approval', d: 1, h: 3, run: 2 }),
  edition({ headline: 'Sample: What was published, October 2026', status: 'distributed', number: 2, approved: true, distributed: true, d: 30, h: 30 * 24 }),
  edition({ headline: 'Sample: An earlier-format edition', status: 'distributed', number: 1, approved: true, distributed: true, d: 45, h: 45 * 24, cadence: 'weekly' }),
];
// The automatic send of the current draft (owner decision of 25 Nov 2026): a sample countdown (demo; nothing is ever sent).
const autoSends = { [editions[0].id]: { edition_id: editions[0].id, run_id: 2, state: 'waiting', drafted_at: new Date(Date.now() - 3 * 3600e3).toISOString(), note: null, changed_by: null, changed_at: null, sent_at: null, outcome: {}, edition_status: 'awaiting_approval', version: 1 } };
const autoState = (id) => { const a = autoSends[id]; if (!a) return null; const sc = settings.schedule; const start = new Date(new Date(a.drafted_at).getTime() + (sc.reviewHours ?? 48) * 3600e3);
  const [h, m] = (sc.sendAt || '08:00').split(':').map(Number); const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate(), h, m)); if (d < start) d.setUTCDate(d.getUTCDate() + 1);
  if (sc.sendDay) for (let i = 0; i < 62 && d.getUTCDate() !== sc.sendDay; i++) d.setUTCDate(d.getUTCDate() + 1);
  return { ...a, review_until: start.toISOString(), due_at: d.toISOString(), auto_send_on: sc.autoSend !== false }; };
let settings = { weights: { global: 20, policy: 20, research: 15, society: 15, novelty: 10, international: 10, evidence: 10 }, schedule: { cadence: 'monthly', afterMonthlyUpdate: true, monthDay: null, prepareAt: '05:00', sendAt: '08:00', targetPages: 4, language: 'en', notify: true, autoSend: true, reviewHours: 48, sendDay: null },
  models: { select: 'gpt-5-mini', write: 'gpt-5-mini', complex: null, maxCalls: 6, maxOutputTokens: 14000, fallback: false }, budget: { perEditionUsd: 2, monthlyUsd: 10 } };
const prompts = { 'weekly-editor': { text: EDITOR, versions: [] }, 'weekly-selector': { text: SELECTOR, versions: [] } };
export const outputs = [
  { id: uid(), kind: 'dataset', title: 'Sample: open dataset of AI incident reports', authors: 'Sample author', institution: 'Sample institute', published_on: day(2), topic: 'incidents', summary: 'Sample: a public dataset.', key_findings: null, url: 'https://example.org/sample-dataset', peer_review: 'not_applicable', status: 'published', classification: 'public', classified_by: 'Valon Hasanaj', classified_at: ago(30), created_by: 'Demo editor', created_at: ago(40), updated_at: ago(30), scan: [],
    slug: 'sample-open-dataset-of-ai-incident-reports', doi: null, publisher: 'Sample publisher', abstract: 'Sample: the abstract as the authors wrote it.', countries: ['DE', 'FR'], topics: ['incidents', 'datasets'], related_record_ids: [], ai_summary: true, reviewed_by: 'Valon Hasanaj', reviewed_at: ago(30), published_at: ago(30), updated_note: null, live: true },
  { id: uid(), kind: 'working_paper', title: 'Sample: draft on hiring audits', authors: null, institution: null, published_on: null, topic: 'employment', summary: 'Sample: draft findings, not for distribution.', key_findings: null, url: null, peer_review: 'working_paper', status: 'in_progress', classification: 'internal', classified_by: null, classified_at: null, created_by: 'Demo editor', created_at: ago(80), updated_at: ago(80), scan: ['confidentiality marker'] },
  { id: uid(), kind: 'report', title: 'Sample: partner briefing', authors: null, institution: 'Sample partner', published_on: day(4), topic: 'policy', summary: 'Sample: shared with a partner.', key_findings: null, url: 'https://institute.example.org/report', peer_review: 'not_peer_reviewed', status: 'completed', classification: 'public_with_approval', classified_by: 'Valon Hasanaj', classified_at: ago(50), created_by: 'Valon Hasanaj', created_at: ago(60), updated_at: ago(50), scan: [] },
];

const SAMPLE_HTML = (c, kind) => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:#F4F1EB;font:16px/1.6 Georgia,serif;color:#33394A}.w{max-width:${kind === 'email' ? 600 : 760}px;margin:0 auto;background:#fff}.m{background:#14213D;color:#fff;padding:26px 30px}.m b{font:700 26px Arial,sans-serif;letter-spacing:.04em}.m i{display:block;color:#C9D1E3;margin-top:6px}.in{padding:6px 30px 26px}h1{font:700 26px/1.2 Arial,sans-serif;color:#1B2233}h2{font:700 19px Arial,sans-serif;color:#14213D;border-top:2px solid #14213D;padding-top:10px;margin-top:26px}.demo{background:#F7EED9;color:#8A5A00;font:700 12px Arial,sans-serif;padding:8px 30px}</style></head>
<body><div class="w"><div class="demo">Demo: a sample rendering. In the real panel this is the server’s own template.</div><div class="m"><b>aipolicy MONTHLY</b><i>Your Monthly Briefing on Global Artificial Intelligence</i></div><div class="in"><h1>${c.headline}</h1><p>${c.intro}</p>${c.sections.map((s) => `<h2>${s.title}</h2>${s.items.map((i) => `<h3>${i.heading}</h3><p>${i.what}</p><p><b>Why it matters.</b> ${i.why}</p>`).join('')}`).join('')}
<p style="font:12px Arial,sans-serif;color:#5F6575;border-top:1px solid #D9D4C9;padding-top:12px">aipolicy Monthly is drafted from fixed templates and published records (AI paused), approved by an editor before it is sent.</p></div></div></body></html>`;
const out = (e) => { const { versions, candidates: _c, tests: _t, deliveries: _d, ...rest } = e; return { ...rest, headline: versions.find((v) => v.version === e.current_version)?.content.headline }; };

export function weeklyDemo({ method, p, seg, q, body, me, can, ok, bad, log, subscribers }) {
  if (seg[0] !== 'newsletter' && p !== '/subscribers/overview') return null;
  if (!can(p === '/subscribers/overview' ? 'subscribers' : 'newsletter')) return bad(403, 'not_allowed');
  const admin = me.role === 'admin';
  if (p === '/subscribers/overview') {
    const weeks = Array.from({ length: 12 }, (_, i) => { const d = new Date(); d.setUTCDate(d.getUTCDate() - 7 * (11 - i)); return { week: d.toISOString().slice(0, 10), joined: [1, 2, 0, 3, 2, 4, 3, 5, 4, 6, 5, 7][i], left: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0][i] }; });
    const e = editions[0], c = e.versions.at(-1).content;
    return ok({ totals: { confirmed: subscribers.filter((s) => s.status === 'confirmed').length, pending: subscribers.filter((s) => s.status === 'pending').length, new7: 7, unsubscribed: 2, unsubscribed7: 0 }, weeks,
      sources: [{ k: '/', n: 21 }, { k: '/news/', n: 14 }, { k: '/intelligence-hub/', n: 7 }, { k: 'app', n: 4 }],
      latest: { id: e.id, title: c.headline, status: e.status, week_start: e.period_start, week_end: e.period_end, send_after: e.scheduled_for, sent_at: e.distributed_at, recipients: e.recipients } });
  }
  const part = seg[1];
  if (part === 'automation' && method === 'GET') {
    const next = Object.keys(autoSends).map(autoState).find((a) => ['waiting', 'paused', 'held'].includes(a.state)) ?? null;
    return ok({ settings: { autoSend: settings.schedule.autoSend, reviewHours: settings.schedule.reviewHours, sendDay: settings.schedule.sendDay, sendAt: settings.schedule.sendAt, afterMonthlyUpdate: true }, next, waiting_for_approvals: [],
      mail_configured: false, can_change: admin, recent: Object.values(autoSends).map((a) => ({ edition_id: a.edition_id, state: a.state, note: a.note, drafted_at: a.drafted_at, sent_at: a.sent_at })),
      rules: ['Sample (demo): the countdown shows when the draft would be sent by itself. Nothing is ever sent from the demo.'] });
  }
  if (part === 'editions' && seg[3] === 'auto-send' && method === 'POST') {
    const a = autoSends[seg[2]];
    if (!a) return bad(404, 'not_found', { message: 'This edition is not sent automatically.' });
    const to = { pause: ['waiting', 'paused'], resume: [['paused', 'held'], 'waiting'], cancel: [['waiting', 'paused', 'held'], 'cancelled'] }[seg[4]];
    const from = seg[4] === 'pause' ? ['waiting'] : to?.[0];
    if (!to || !from.includes(a.state)) return bad(409, 'wrong_state', { message: `The automatic send is ${a.state}.` });
    Object.assign(a, { state: seg[4] === 'pause' ? 'paused' : to[1], note: body?.note ?? null, changed_by: me.name, changed_at: new Date().toISOString() });
    log(`${seg[4]}d the automatic send of aipolicy Monthly (demo)`); return ok({ ok: true, auto_send: autoState(a.edition_id) });
  }
  if (part === 'overview') {
    const cur = editions.find((e) => !['distributed', 'archived'].includes(e.status));
    const last = editions.find((e) => e.status === 'distributed'), next = editions.find((e) => e.status === 'scheduled');
    const confirmed = subscribers.filter((s) => s.status === 'confirmed');
    return ok({ subscribers: { total: subscribers.length, active: confirmed.length, pending: subscribers.length - confirmed.length, new_30d: 9, test_group: subscribers.filter((s) => (s.segments ?? []).includes('test')).length, unsubscribed: 2, bounced: 1, complained: 0, suppressed: 3 },
      publication: 'aipolicy Monthly', cadence: 'monthly', autoDrafts: [], last: last ? out(last) : null, next: next ? out(next) : null, schedule: settings.schedule,
      current: cur ? { ...out(cur), candidates: { total: 8, eligible: 5, excluded: 3, included: 3, pending_records: cur.candidates.filter((x) => x.classification === 'public_with_approval' && !x.approved_by).length } } : null,
      history: editions.map(out), autoSend: Object.keys(autoSends).map(autoState).find((a) => ['waiting', 'paused', 'held'].includes(a.state)) ?? null });
  }
  if (part === 'editions' && !seg[2]) {
    if (method === 'POST') { const e = edition({ headline: 'Sample: new edition (not written yet)', status: 'draft', d: 0, h: 0 }); e.versions = []; e.current_version = 0; e.selection = null; e.candidates = []; e.checks = null; e.has_pdf = false; e.pages = null; editions.unshift(e); log('created a newsletter edition (demo)'); return ok({ id: e.id }, 201); }
    return ok({ items: editions.map(out) });
  }
  if (part === 'editions') {
    const e = editions.find((x) => x.id === seg[2]);
    if (!e) return bad(404, 'not_found');
    const v = e.versions.find((x) => x.version === e.current_version);
    const act = seg[3];
    if (!act && method === 'GET') return ok({ edition: out(e), content: v?.content ?? null, version: v ? { version: v.version, source: v.source, words: v.words, checks: v.checks, gen: v.gen, hash: v.content_hash } : null,
      approvalHolds: !!(e.approved_version && e.approved_version === e.current_version && ['approved', 'scheduled', 'sending', 'distributed'].includes(e.status)), autoSend: autoState(e.id),
      monthlyUpdate: e.mu_run_id ? { id: e.mu_run_id, status: 'partial', requested_by: 'Valon Hasanaj', finished_at: new Date(Date.now() - 5 * 3600e3).toISOString(), link: `#/monthly-update/${e.mu_run_id}` } : null,
      versions: [...e.versions].reverse().map(({ content: _c, checks, ...x }) => ({ ...x, ok: checks.ok })), candidates: e.candidates,
      costs: { runs: v ? [{ task: 'weekly.select', model: 'gpt-5-mini (sample)', input_tokens: 2100, output_tokens: 900, cost_usd: 0.0012, ms: 8000, ok: true, at: e.created_at }, { task: 'weekly.write', model: v.gen.model, input_tokens: v.gen.input, output_tokens: v.gen.output, cost_usd: v.gen.cost, ms: v.gen.ms, ok: true, at: v.at }] : [], totalUsd: v ? 0.0098 : null },
      deliveries: e.deliveries, tests: e.tests, staff: admin ? [{ id: 'staff-1', name: 'Valon Hasanaj', role: 'admin' }, { id: 'staff-2', name: 'Demo editor', role: 'editor' }] : [], sections: ['policy', 'research', 'society', 'watch'] });
    const locked = ['sending', 'distributed', 'archived'].includes(e.status);
    if (['prepare', 'select', 'section'].includes(act)) {
      if (locked) return bad(409, 'wrong_status');
      return ok({ queued: false, message: 'Demo: nothing was collected or generated, and no AI was called.' });
    }
    if (act === 'settings') { Object.assign(e, { editorial_note: body.note ?? e.editorial_note, excluded_refs: body.excluded_refs ?? e.excluded_refs, forced_refs: body.forced_refs ?? e.forced_refs }); return ok({ ok: true, note: 'Demo: saved in this browser only.' }); }
    if (act === 'candidates') {
      const c = e.candidates.find((x) => x.ref === body.ref);
      if (!c) return bad(404, 'not_found');
      if (seg[4] === 'approve-record') { if (!admin) return bad(403, 'forbidden'); if (c.classification !== 'public_with_approval') return bad(400, 'not_approvable', { message: `A ${c.classification} record cannot be approved for publication here.` }); c.approved_by = me.name; c.eligible = true; c.eligibility_reason = `Public with approval (approved by ${me.name})`; e.selection.needsApproval = []; return ok({ ok: true }); }
      if (seg[4] === 'include' && !c.eligible) return bad(400, 'not_eligible', { message: `Manual inclusion never overrides confidentiality: ${c.eligibility_reason}` });
      if (seg[4] === 'include') { c.included = true; c.reason = 'Included by an editor'; } if (seg[4] === 'exclude') { c.included = false; c.reason = 'Excluded by an editor'; }
      return ok({ ok: true, note: 'Demo: in the real panel this applies when the selection runs again.' });
    }
    if (act === 'content') {
      if (locked) return bad(409, 'wrong_status');
      const nv = { version: e.versions.length + 1, source: 'editor', editor: me.name, note: body.note ?? 'Edited', words: 650, content: body.content, content_hash: hash(body.content), checks: checksFor(true), gen: null, at: new Date().toISOString() };
      const removed = !!e.approved_version;
      e.versions.push(nv); e.current_version = nv.version; e.approved_version = null; e.approved_by = null; e.approved_at = null; e.scheduled_for = null; e.status = 'awaiting_approval'; e.block_reason = null;
      log('edited a newsletter edition (demo)'); return ok({ version: nv.version, checks: nv.checks, approvalRemoved: removed });
    }
    if (act === 'versions') { const x = e.versions.find((y) => y.version === Number(seg[4])); return x ? ok({ ...x, edition_id: e.id }) : bad(404, 'not_found'); }
    if (act === 'compare') { const a = e.versions.find((y) => y.version === Number(q.a)), b = e.versions.find((y) => y.version === Number(q.b)); if (!a || !b) return bad(404, 'not_found'); return ok({ a: a.version, b: b.version, parts: [{ value: a.content.headline, removed: true }, { value: ' ' }, { value: b.content.headline, added: true }, { value: ' — Demo: only the headline is compared here.' }] }); }
    if (act === 'preview') { if (!v) return bad(404, 'not_found'); const c = v.content; return { ok: true, status: 200, text: seg[4] === 'text' ? `aipolicy WEEKLY — Demo sample\n\n${c.headline}\n\n${c.intro}\n\n${c.sections.map((s) => `${s.title.toUpperCase()}\n${s.items.map((i) => `${i.heading}\n${i.what}`).join('\n\n')}`).join('\n\n')}` : SAMPLE_HTML(c, seg[4]) }; }
    if (act === 'pdf') return bad(503, 'pdf_unavailable', { message: 'Demo: no PDF is rendered. In the real panel the server prints the web edition to A4 and counts the pages.' });
    if (!admin && ['approve', 'schedule', 'unschedule', 'test', 'archive'].includes(act)) return bad(403, 'forbidden');
    if (act === 'approve') {
      if (body.version !== e.current_version) return bad(409, 'stale_version');
      if (!v.checks.ok) return bad(409, 'checks_failed');
      if (e.candidates.some((x) => x.included && x.classification === 'public_with_approval' && !x.approved_by)) return bad(409, 'records_pending');
      e.status = 'approved'; e.approved_version = v.version; e.approved_hash = v.content_hash; e.approved_by = me.name; e.approved_at = new Date().toISOString();
      log('approved a newsletter edition (demo)'); return ok({ approvedVersion: v.version, hash: v.content_hash });
    }
    if (act === 'schedule') { if (e.approved_version !== e.current_version) return bad(409, 'not_approved'); e.status = 'scheduled'; e.scheduled_for = body.now ? new Date().toISOString() : body.at; e.segment = body.segment ?? 'all'; return ok({ status: 'scheduled', at: e.scheduled_for, segment: e.segment, message: 'Demo: scheduled in this browser only; nothing will be sent.' }); }
    if (act === 'unschedule') { e.status = 'approved'; e.scheduled_for = null; return ok({ ok: true }); }
    if (act === 'test') { if (e.approved_version !== e.current_version) return bad(409, 'not_approved'); e.tests.unshift({ version: v.version, to_staff: 'Valon Hasanaj', sent_by: me.name, ok: true, error: null, at: new Date().toISOString() }); return ok({ results: [{ to: 'Demo: nobody (no e-mail is sent in the demo)', ok: true }] }); }
    if (act === 'archive') { e.status = 'archived'; return ok({ ok: true }); }
    return bad(404, 'not_found');
  }
  if (part === 'subscribers' && seg[3] === 'segments') { if (!admin) return bad(403, 'forbidden'); const s = subscribers.find((x) => x.id === Number(seg[2])); if (!s) return bad(404, 'not_found'); s.segments = body.segments; return ok({ ok: true }); }
  if (part === 'deliverability') return ok({ domain: 'mail.aipolicy.ai (sample)', spf: 'v=spf1 include:sample.example ~all (sample)', dmarc: null, dkim: undefined, dkimSelector: null, smtp: false, checkedAt: new Date().toISOString(), note: 'Demo: no DNS was looked up. Set MAIL_DKIM_SELECTOR to check DKIM.' });
  if (part === 'settings') { if (method === 'PUT') { if (['models', 'budget'].includes(seg[2]) && !admin) return bad(403, 'forbidden'); settings = { ...settings, [seg[2]]: body }; return ok({ ok: true }); } return ok({ settings, defaults: settings }); }
  if (part === 'prompts') {
    const pr = prompts[seg[2]]; if (!pr) return bad(404, 'not_found');
    if (method === 'POST') { if (body.text) { pr.versions.unshift({ version: pr.versions.length + 1, text: body.text, note: body.note ?? null, active: true, created_by: me.name, created_at: new Date().toISOString() }); pr.versions.slice(1).forEach((x) => { x.active = false; }); return ok({ version: pr.versions[0].version }); } pr.versions.forEach((x) => { x.active = x.version === body.activate; }); return ok({ ok: true }); }
    const act = pr.versions.find((x) => x.active);
    return ok({ name: seg[2], file: { version: 'file', text: pr.text }, versions: pr.versions, active: act?.version ?? null, current: act ? { name: seg[2], text: act.text, version: `v${act.version}`, source: 'admin', number: act.version } : { name: seg[2], text: pr.text, version: 'file', source: 'file' } });
  }
  return bad(404, 'not_found');
}
