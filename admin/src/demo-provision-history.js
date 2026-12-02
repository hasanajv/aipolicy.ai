// Demo backend for Provision Matrix → Text versions and answer history (S2; page ProvisionHistory.jsx; API
// api/src/admin/law-provisions-versions.ts): SAMPLE DATA ONLY. The two sample laws of the Provision Matrix demo
// (demo-provisions.js, titles end in "(demo)"), their invented text versions, signals, re-code task, candidate answers
// and saved texts. Addresses are on example.org; the hashes are invented. Nothing is fetched, saved or sent, and
// reloading resets everything. The shapes follow the real routes (GET /signals, /text-versions, /queue, /diff, /timeline;
// POST /tasks/:id/decide, /decide; PUT /public-api-history). Real data come from /admin/api/law-provisions/versions.
import { LAWS, PROVS } from './demo-provisions.js';

const DAY = 864e5;
const iso = (d) => new Date(Date.now() - d * DAY).toISOString();
const hash = (s) => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return (h.toString(16).padStart(8, '0').repeat(8)).slice(0, 64); };
const AI_CHECK = 'aipolicy first release — AI-checked';

// ---------------------------------------------------------------- text versions (sample)
const TV = (law, slug, seq, o) => ({ id: `${law}@${slug}`, law_id: law, seq, stage: 'adopted', text_form: 'official_journal', standing: 'law', standing_reason: null,
  standing_quote: 'This Act shall enter into force on the day after its publication. (sample)', standing_url: `https://example.org/${law}/${slug}`, standing_retrieved_at: iso(5),
  official_ref: `Sample Gazette ${seq} (demo)`, amending_act: null, instrument_record_id: null, text_date: null, text_date_precision: 'day', text_date_basis: 'person_entered',
  effective_from: null, effective_from_precision: null, effective_from_basis: null, effective_to: null, effective_to_precision: null, effective_to_basis: null, effective_quote: null, effective_articles: null,
  next_change_on: null, next_change_on_basis: null, next_change_note: null, next_change_url: null, language: 'en', language_note: null, source_url: `https://example.org/${law}/${slug}.txt`, source_note: null,
  text_style: 'eu', retrieved_at: iso(5), amendment_check_on: null, amendment_check_result: null, amendment_check_note: null, codebook_version: 1, coded_on: '2026-12-01', is_current: false, state: 'published',
  first_release_open: false, first_release_closed_at: iso(1), run_id: null, created_at: iso(5), updated_at: iso(1), ...o });
const texts = [
  TV('sample-act-a', '2023-proposal', 1, { stage: 'draft', text_form: 'bill_print', standing: 'draft_of_adopted_law', official_ref: 'Sample Bill 12/2023 (demo)', text_date: '2023-04-21' }),
  TV('sample-act-a', '2024-adopted', 2, { official_ref: 'Sample Gazette 2024/17 (demo)', text_date: '2024-06-13', effective_from: '2024-08-01', effective_to: '2026-07-26' }),
  TV('sample-act-a', '2026-amended', 3, { stage: 'amended', text_form: 'official_consolidation', official_ref: 'Sample consolidated text of 27 July 2026 (demo)', amending_act: 'Sample Amending Act 2026/9 (demo)',
    text_date: '2026-07-27', effective_from: '2026-07-27', is_current: true, run_id: '3', first_release_open: false, amendment_check_on: '2026-12-01', amendment_check_result: 'complete' }),
  TV('sample-act-b', '2024-bill', 1, { stage: 'draft', text_form: 'bill_print', standing: 'draft_of_adopted_law', official_ref: 'Sample Bill 88 (demo)', text_date: '2024-02-02', first_release_open: true, first_release_closed_at: null, state: 'published' }),
  TV('sample-act-b', '2025-act', 2, { official_ref: 'Sample Act No. 5 of 2025 (demo)', text_date: '2025-03-10', effective_from: '2025-09-01', is_current: true }),
];
const SAVED = 'Article 1 Subject matter. This sample text exists only in the demo build.\nArticle 2 Definitions. "AI system" means a sample machine-based system (demo).\nArticle 3 Scope. This Act applies within Sampleland.\n'
  + 'Article 4 Prohibited practices. Sample quotation for the demo build; not the words of any law.\nArticle 9 Penalties. Fines of up to 1000 EUR (sample).';
const files = texts.map((t, i) => ({ id: String(i + 1), text_version_id: t.id, file_name: `${t.id.replace('@', '-')}.txt`, sha256: hash(t.id), bytes: 4200 + i * 913, storage: 'repo', source_url: t.source_url, retrieved_at: t.retrieved_at, position: 0 }));

// ---------------------------------------------------------------- answer versions (sample)
let vid = 0;
const versions = [];
const ans = (law, tv, p, i, o = {}) => {
  const value = o.value ?? ['present', 'partial', 'absent'][i % 3];
  const quoted = value !== 'absent';
  const v = { id: String(++vid), law_id: law, provision_key: p.key, text_version_id: tv, version_no: 1, change_kind: 'first_coding', carried_forward: false, state: 'published', value,
    structured: p.key === 'penalties' && quoted ? { max_amount: 1000, currency: 'EUR' } : {}, articles: quoted ? `Article ${i + 2} (sample)` : null,
    quote: quoted ? 'Sample quotation for the demo build; not the words of any law.' : null, quote_translation: null, note: quoted ? null : 'Not found in the sample text.', change_reason: null,
    quote_check: quoted ? 'pass' : 'not_checked', approval_basis: 'first_release_ai_checked', approved_by_name: AI_CHECK, approved_at: iso(1), codebook_version: 1, run_id: null, created_at: iso(2), ...o };
  v.content_hash = hash(`${v.value}|${v.articles}|${v.quote}|${JSON.stringify(v.structured)}`);
  versions.push(v);
  return v;
};
PROVS.forEach((p, i) => ans('sample-act-a', 'sample-act-a@2023-proposal', p, i + 1));
PROVS.forEach((p, i) => ans('sample-act-a', 'sample-act-a@2024-adopted', p, i));
PROVS.forEach((p, i) => ans('sample-act-b', 'sample-act-b@2025-act', p, i + 2));
// the monthly update of run 3 recoded Sample AI Act A on its amended text: candidates in three lanes
PROVS.forEach((p, i) => {
  const prev = versions.find((v) => v.text_version_id === 'sample-act-a@2024-adopted' && v.provision_key === p.key);
  const base = { state: 'candidate', approval_basis: null, approved_by_name: null, approved_at: null, run_id: 3, version_no: 1, change_kind: 'text_change', prev_version_id: prev.id };
  if (p.key === 'prohibited_practices') ans('sample-act-a', 'sample-act-a@2026-amended', p, i, { ...base, value: 'present', articles: 'Article 4(1)(a)–(i) (sample)', quote: 'Sample quotation for the demo build, with two more practices added by the amending act; not the words of any law.' });
  else if (p.key === 'penalties') ans('sample-act-a', 'sample-act-a@2026-amended', p, i, { ...base, value: prev.value, structured: { max_amount: 1500, currency: 'EUR' } });
  else if (p.key === 'entry_into_force') ans('sample-act-a', 'sample-act-a@2026-amended', p, i, { ...base, change_kind: 'correction', value: prev.value, version_no: 2, change_reason: 'The sample date was read from the wrong paragraph (demo).' });
  else ans('sample-act-a', 'sample-act-a@2026-amended', p, i, { ...base, carried_forward: true, value: prev.value, articles: prev.articles, quote: prev.quote, structured: prev.structured });
});
// back-coding of the earlier bill of Sample AI Act B (first release of that text: AI-checked basis, D1)
PROVS.slice(0, 4).forEach((p, i) => ans('sample-act-b', 'sample-act-b@2024-bill', p, i, { state: 'candidate', approval_basis: null, approved_by_name: null, approved_at: null }));

// ---------------------------------------------------------------- the text watch (sample)
const tasks = [{ id: '7', law_id: 'sample-act-b', from_text_version_id: 'sample-act-b@2025-act', to_text_version_id: null, status: 'open', scope: 'all', decided_by_name: null, decided_at: null, decision_note: null, run_id: '3', created_at: iso(2), updated_at: iso(2) },
  { id: '2', law_id: 'sample-act-a', from_text_version_id: 'sample-act-a@2024-adopted', to_text_version_id: 'sample-act-a@2026-amended', status: 'in_review', scope: 'all', decided_by_name: 'Sample Person (demo)', decided_at: iso(20), decision_note: 'Amending act published in the sample gazette (demo).', run_id: '3', created_at: iso(30), updated_at: iso(3) }];
const signals = [
  { id: '31', law_id: 'sample-act-b', text_version_id: 'sample-act-b@2025-act', kind: 'file_hash_changed', detail: 'The official text at example.org differs from the saved copy (sample).', evidence: { old_sha256: hash('b-old'), new_sha256: hash('b-new'), url: 'https://example.org/sample-act-b/2025-act.txt' }, detected_at: iso(2), run_id: '3', task_id: '7' },
  { id: '30', law_id: 'sample-act-b', text_version_id: 'sample-act-b@2025-act', kind: 'document_changed', detail: 'Change detection: 3 passages of the official page changed (sample).', evidence: { chg_changes: [41, 42, 43] }, detected_at: iso(2), run_id: '3', task_id: '7' },
  { id: '12', law_id: 'sample-act-a', text_version_id: 'sample-act-a@2024-adopted', kind: 'record_changed', detail: 'Law & Standards record: amended_by set to "Sample Amending Act 2026/9 (demo)".', evidence: { fields: ['amended_by'] }, detected_at: iso(31), run_id: '2', task_id: '2' },
];
const state = { public_history: true };

// ---------------------------------------------------------------- helpers in the API's shapes
function diffClass(a, b) {
  if (!a || !b) return 'not_comparable';
  if (a.value !== b.value) return 'answer_differs';
  if (JSON.stringify(a.structured ?? {}) !== JSON.stringify(b.structured ?? {})) return 'recorded_values_differ';
  if ((a.quote ?? '') !== (b.quote ?? '') || (a.articles ?? '') !== (b.articles ?? '')) return 'same_answer_other_words';
  return 'unchanged';
}
const tvOf = (law) => texts.filter((t) => t.law_id === law).sort((a, b) => a.seq - b.seq);
const inPlace = (v) => (v?.quote ? { found: true, spans: [{ article: v.articles, text: SAVED.replace('Sample quotation for the demo build; not the words of any law.', v.quote) }] } : null);
const latest = (tv, states) => {
  const m = new Map();
  for (const v of versions.filter((x) => x.text_version_id === tv && states.includes(x.state)).sort((a, b) => (a.state === 'candidate') - (b.state === 'candidate') || a.version_no - b.version_no)) m.set(v.provision_key, v);
  return m;
};
const seeded = (ids, n) => ids.filter((_, i) => i % 2 === 0).concat(ids.filter((_, i) => i % 2 === 1)).slice(0, n);

export function provisionHistoryDemo({ method, seg, q, body, me, ok, bad, can }) {
  if (seg[0] !== 'law-provisions' || seg[1] !== 'versions') return null;
  if (!can('hub')) return bad(403, 'not_allowed');
  const r = seg.slice(2);
  if (method === 'GET' && r[0] === 'signals') {
    const laws = LAWS.map(([id, title, jurisdiction]) => ({ id, short_name: title.replace(' (demo)', ''), jurisdiction, current_text: texts.find((t) => t.law_id === id && t.is_current)?.id ?? null,
      signals: signals.filter((s) => s.law_id === id).length, open_task: tasks.find((t) => t.law_id === id && !['no_text_change', 'done'].includes(t.status)) ?? null }));
    return ok({ signals, tasks, laws, public_history: state.public_history, can: { decide: true, import: me.role === 'admin', switch: (me.superAdmin === true || me.accountRole === 'super_admin') }, demo: true });
  }
  if (method === 'GET' && r[0] === 'tasks') return ok({ tasks });
  if (method === 'POST' && r[0] === 'tasks' && r[2] === 'decide') {
    const t = tasks.find((x) => x.id === r[1]);
    if (!t) return bad(404, 'not_found');
    if (t.status !== 'open') return bad(400, 'invalid', { message: 'Only an open task is decided here.' });
    if (body?.decision === 'no_text_change') {
      if ((body.reason ?? '').trim().length < 5) return bad(400, 'invalid', { message: '"No text change" gives its reason.' });
      Object.assign(t, { status: 'no_text_change', decided_by_name: me.name, decided_at: new Date().toISOString(), decision_note: body.reason.trim(), updated_at: new Date().toISOString() });
      return ok({ task: t });
    }
    if (body?.decision === 'new_text_version') {
      const slug = (body.text?.slug ?? '').trim();
      if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(slug)) return bad(400, 'invalid', { message: 'The slug is lower-case letters, digits and hyphens (for example 2026-amended).' });
      const id = `${t.law_id}@${slug}`;
      if (texts.some((x) => x.id === id)) return bad(400, 'invalid', { message: 'This text version exists already.' });
      const seq = tvOf(t.law_id).length + 1;
      texts.push(TV(t.law_id, slug, seq, { stage: body.text.stage ?? 'amended', text_form: body.text.text_form ?? null, official_ref: body.text.official_ref || null, amending_act: body.text.amending_act || null,
        text_date: body.text.text_date || null, source_url: body.text.source_url || 'https://example.org/sample', state: 'planned', first_release_open: false, first_release_closed_at: null, run_id: t.run_id }));
      Object.assign(t, { status: 'awaiting_coding', to_text_version_id: id, decided_by_name: me.name, decided_at: new Date().toISOString(), updated_at: new Date().toISOString() });
      return ok({ task: t });
    }
    return bad(400, 'invalid', { message: '{ decision: no_text_change | new_text_version } is required' });
  }
  if (method === 'GET' && r[0] === 'text-versions') {
    if (!q.law) return bad(400, 'invalid', { message: 'law is required' });
    const tvs = tvOf(q.law);
    return ok({ law: q.law, text_versions: tvs.map((t) => ({ ...t, files: files.filter((f) => f.text_version_id === t.id),
      answers: versions.filter((v) => v.text_version_id === t.id).reduce((a, v) => ({ ...a, [v.state]: (a[v.state] ?? 0) + 1 }), {}) })), links: [] });
  }
  if (method === 'GET' && r[0] === 'queue') {
    const items = versions.filter((v) => v.state === 'candidate').map((v) => {
      const t = texts.find((x) => x.id === v.text_version_id), prev = versions.find((x) => x.id === v.prev_version_id);
      const lane = v.change_kind === 'correction' ? 'correction' : v.change_kind === 'first_coding' && !t.is_current ? 'back_coding' : v.carried_forward ? 'carried_forward' : 'differs';
      return { ...v, is_current: t.is_current, seq: t.seq, prev_value: prev?.value ?? null, task_id: tasks.find((k) => k.to_text_version_id === v.text_version_id)?.id ?? null, lane, class: prev ? diffClass(prev, v) : null };
    });
    const groups = new Map();
    for (const i of items) { const k = `${i.text_version_id}|${i.run_id ?? ''}`; if (!groups.has(k)) groups.set(k, { text_version_id: i.text_version_id, law_id: i.law_id, run_id: i.run_id, task_id: i.task_id, items: [] }); groups.get(k).items.push(i); }
    const out = [...groups.values()].map((g) => ({ ...g, counts: Object.fromEntries(['differs', 'carried_forward', 'correction', 'back_coding'].map((l) => [l, g.items.filter((i) => i.lane === l).length])),
      sample: seeded(g.items.filter((i) => i.lane === 'carried_forward').map((i) => i.id), 5) }));
    return ok({ groups: out, total: items.length });
  }
  if (method === 'GET' && r[0] === 'diff') {
    if (!q.law) return bad(400, 'invalid', { message: 'law is required' });
    const tvs = tvOf(q.law);
    const to = tvs.find((t) => t.id === q.to) ?? [...tvs].reverse().find((t) => t.state !== 'planned') ?? tvs.at(-1);
    if (!to) return bad(404, 'not_found', { message: 'this law has no text version' });
    const from = tvs.find((t) => t.id === q.from) ?? [...tvs].reverse().find((t) => t.seq < to.seq) ?? null;
    const left = from ? latest(from.id, ['published']) : new Map(), right = latest(to.id, ['candidate', 'published']);
    const questions = PROVS.filter((p) => left.has(p.key) || right.has(p.key)).map((p) => {
      const a = left.get(p.key) ?? null, b = right.get(p.key) ?? null;
      return { provision: p.key, label: p.label, class: diffClass(a, b), from: a, to: b, in_place: inPlace(b), in_place_from: inPlace(a) };
    });
    return ok({ law: q.law, from, to, text_versions: tvs.map((t) => ({ id: t.id, seq: t.seq, stage: t.stage, standing: t.standing, state: t.state, is_current: t.is_current })), questions, text_problem: null });
  }
  if (method === 'GET' && r[0] === 'timeline') return ok({ versions: versions.filter((v) => v.law_id === q.law && v.provision_key === q.provision) });
  if (method === 'POST' && r[0] === 'decide') {
    const ids = body?.ids ?? [];
    if (!['approve', 'reject', 'withdraw'].includes(body?.decision)) return bad(400, 'invalid', { message: '{ ids: [...], decision: approve | reject | withdraw, reason? } is required' });
    const done = [], refused = [];
    for (const id of ids) {
      const v = versions.find((x) => x.id === String(id));
      if (!v || v.state !== (body.decision === 'withdraw' ? 'published' : 'candidate')) { refused.push({ id, reason: 'not a candidate version' }); continue; }
      if (body.decision === 'reject' && (body.reason ?? '').trim().length < 5) { refused.push({ id, reason: 'a rejection gives its reason' }); continue; }
      if (body.decision === 'approve') {
        for (const o of versions.filter((x) => x.law_id === v.law_id && x.provision_key === v.provision_key && x.text_version_id === v.text_version_id && x.state === 'published')) o.state = 'superseded';
        Object.assign(v, { state: 'published', approval_basis: 'person_review', approved_by_name: me.name, approved_at: new Date().toISOString() });
      } else Object.assign(v, { state: body.decision === 'reject' ? 'rejected' : 'withdrawn', note: body.reason ?? v.note });
      done.push(v.id);
    }
    return ok({ done, refused });
  }
  if (method === 'POST' && r[0] === 'import-text-version') return me.role === 'admin' ? ok({ candidates: 0, note: 'Demo: nothing is imported.' }) : bad(403, 'forbidden', { message: 'Administrators only' });
  if (method === 'PUT' && r[0] === 'public-api-history') {
    if (!(me.superAdmin || me.accountRole === 'super_admin')) return bad(403, 'forbidden', { message: 'Super Administrator only' });
    if (typeof body?.on !== 'boolean') return bad(400, 'invalid', { message: '{ on: true | false } is required' });
    state.public_history = body.on;
    return ok({ public_api_history: body.on });
  }
  return bad(404, 'not_found');
}
