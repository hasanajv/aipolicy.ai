// Demo backend for Phase 10 B-E (bills step by step, compare proposals, key texts, debate pages; Monday prompt of 7 Dec 2026):
// SAMPLE DATA ONLY, marked demo. Every title, key and address below is invented for the demo build ("(sample)", example.org);
// nothing is fetched, saved or sent, and reloading resets everything. Real items come from the checked research
// (npm run debates:import) and /admin/api/debates.
const day = (d) => { const t = new Date(); t.setDate(t.getDate() - d); return t.toISOString(); };
const I = (key, kind, title, o = {}) => ({ key, kind, kind_label: { bill: 'Bill', compare_row: 'Compare proposals row', debate: 'Debate page', key_text: 'Key text card' }[kind], title, version: 1, state: 'published',
  label: 'Not yet reviewed by a person', check_status: 'passed', gate: 'passed', held_reason: null, risk: 2, stage: null, complete: kind === 'debate' ? false : null, balance: kind === 'debate' ? 'not run' : null, updated_at: day(1), ...o });
const ITEMS = [
  I('p10-cmp-sample-held', 'compare_row', 'Sample state law (sample)', { state: 'held', label: null, check_status: 'uncertain', held_reason: 'source not read (sample)', risk: 0 }),
  I('p10-debate-sample-one', 'debate', 'Should sample rules replace other sample rules? (sample)', { risk: 1 }),
  I('p10-debate-sample-two', 'debate', 'How far should sample governments coordinate? (sample)', { risk: 1, complete: true, balance: 'passed' }),
  I('p10-bill-sample-a', 'bill', 'Sample AI Bill (sample)', { stage: 'in_committee' }),
  I('p10-bill-sample-b', 'bill', 'Sample Chip Bill (sample)', { stage: 'passed_first_chamber' }),
  I('p10-cmp-sample-row', 'compare_row', 'Sample proposal (sample)'),
  I('p10-kt-sample-card', 'key_text', 'Sample key text (sample)'),
];
const HISTORY = { 'p10-bill-sample-b': [{ id: 1, change: 'created', from_value: null, to_value: 'published', change_date: null, source_url: null, note: null, recorded_by: 'phase 10 research import (sample)', recorded_at: day(2) },
  { id: 2, change: 'stage_changed', from_value: 'in_committee', to_value: 'passed_first_chamber', change_date: '2026-11-30', source_url: 'https://example.org/bill-status (sample)', note: 'Passed (sample).', recorded_by: 'monthly update (sample)', recorded_at: day(1) }] };

function overview() {
  const by = (k) => ({ all: ITEMS.filter((i) => i.kind === k).length, published: ITEMS.filter((i) => i.kind === k && i.state === 'published').length, held: ITEMS.filter((i) => i.kind === k && i.state === 'held').length });
  const ready = ITEMS.filter((i) => i.kind === 'debate' && i.state === 'published' && i.complete && i.balance === 'passed').length;
  return { items: [...ITEMS].sort((a, b) => a.risk - b.risk), counts: { bill: by('bill'), compare_row: by('compare_row'), debate: by('debate'), key_text: by('key_text') },
    awaiting: ITEMS.filter((i) => i.state === 'published' && i.label).length, debateSwitch: { ready, needed: 4, on: typeof __PUBLIC_SWITCHES__ !== 'undefined' && (__PUBLIC_SWITCHES__ ?? []).find((x) => x.key === 'debatePages')?.on === true, sample: true, total: ITEMS.filter((i) => i.kind === 'debate').length } };
}

export function debatesDemo({ method, seg, body, can, ok, bad, log }) {
  if (seg[0] !== 'debates') return null;
  if (!can('observatories')) return bad(403, 'not_allowed');
  if (method === 'GET' && !seg[1]) return ok(overview());
  if (method === 'POST' && seg[1] === 'recheck-bills') { log('re-checked bill stages (sample)'); return ok({ checked: 2, moved: [], failed: [], finished: 0, manual: [] }); }
  const it = ITEMS.find((i) => i.key === seg[1]);
  if (!it) return bad(404, 'not_found');
  if (method === 'GET' && seg[2] === 'history') return ok({ items: HISTORY[it.key] ?? [{ id: 1, change: 'created', from_value: null, to_value: it.state, change_date: null, source_url: null, note: null, recorded_by: 'phase 10 research import (sample)', recorded_at: it.updated_at }] });
  if (method !== 'POST') return bad(404, 'not_found');
  const reasonOk = body?.reason && body.reason.trim().length >= 3;
  if (seg[2] === 'accept') { if (it.state !== 'published') return bad(409, 'not_published'); it.label = null; it.risk = 3; it.version++; log('accepted an item (sample)', it.key); return ok({ ok: true }); }
  if (seg[2] === 'unpublish') { if (!reasonOk) return bad(400, 'reason_required'); it.state = 'unpublished'; it.label = null; it.risk = 3; it.version++; log('unpublished an item (sample)', it.key); return ok({ ok: true }); }
  if (seg[2] === 'publish') { if (!reasonOk) return bad(400, 'reason_required'); it.state = 'published'; it.label = null; it.held_reason = null; it.risk = 3; it.version++; log('published an item after review (sample)', it.key); return ok({ ok: true }); }
  if (seg[2] === 'balance') { it.balance = body?.status === 'passed' ? 'passed' : 'failed'; if (body?.complete != null) it.complete = body.complete; it.version++; log('recorded a balance check (sample)', it.key); return ok({ ok: true }); }
  return bad(404, 'not_found');
}
