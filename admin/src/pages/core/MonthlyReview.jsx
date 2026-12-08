// Monday prompt of 7 Dec 2026, Phase 4 item 2: the Monthly update page covers all 14 datasets (8 databases, the 2 new
// ones, the 4 observatories) with their sources, held and changed records, failed sources and the next round's scope;
// "Published, not yet reviewed by a person" (sorted by risk: money and legal outcomes first; owner decision 17 of 8 Dec
// 2026: information, nothing waits for the owner) with optional Accept / Reject / Fix and a count; and each monthly series as "this month vs last month" (api/src/admin/monthly-review.ts).
import { useState } from 'preact/hooks';
import { api, useLoad, Loading, Empty, Button, toast, errText, fmtDateTime } from '../../ui.jsx';
import { newName } from '../../grouping.js';

const num = (n) => (typeof n === 'number' ? n.toLocaleString('en-GB') : n ?? '—');
const RISK = { high: ['bad', 'High'], medium: ['new', 'Medium'], low: ['off', 'Low'] };

export function DatasetsAndSources() {
  const { data, loading } = useLoad('/monthly-update/datasets');
  if (loading && !data) return <section class="card"><Loading rows={5} /></section>;
  if (!data) return <section class="card"><Empty title="Could not load the datasets" /></section>;
  return (
    <section class="card"><div class="card__head"><h2>The {data.count} datasets and their sources</h2></div>
      <div class="card__pad"><p class="muted" style="margin:0; font-size:13px">How each database and observatory is updated: the collectors of the monthly update read what can be read automatically; the research run (docs/prompts/MONTHLY-RESEARCH.md) searches the rest with written rules, newest first. Changes over the last 31 days count records whose published version changed.</p></div>
      <div class="table-wrap"><table class="t"><thead><tr><th scope="col" style="min-width:240px">Dataset</th><th scope="col">How it is updated</th><th scope="col" style="text-align:right">Sources (automatic / research run)</th>
        <th scope="col" style="text-align:right">New, not yet decided</th><th scope="col" style="text-align:right">Held</th><th scope="col" style="text-align:right">Changed (31 days)</th><th scope="col">Next round</th></tr></thead>
        <tbody>{data.items.map((d) => <tr>
          <td><div class="muted" style="font-size:12px">{d.type === 'observatory' ? 'Observatory' : 'Database'}</div><strong>{d.name}</strong>
            {d.sources.failing.length > 0 && <details style="font-size:12.5px"><summary class="is-red">{d.sources.failing.length} failing {d.sources.failing.length === 1 ? 'source' : 'sources'}</summary>
              <ul>{d.sources.failing.map((f) => <li><strong>{f.name}</strong>: {f.last_status ?? 'failed'} ({f.failures}×)</li>)}</ul></details>}</td>
          <td style="font-size:13px">{d.method}</td>
          <td style="text-align:right">{num(d.sources.total)}<div class="muted" style="font-size:12px">{num(d.sources.automatic)} / {num(d.sources.research_run)}</div></td>
          <td style="text-align:right">{num(d.new_awaiting_review)}</td><td style="text-align:right">{num(d.held)}</td><td style="text-align:right">{num(d.changed_last_31_days)}</td>
          <td style="font-size:13px">{d.next_round ?? '—'}</td>
        </tr>)}</tbody></table></div>
    </section>
  );
}

export function AwaitingYourReview() {
  const { data, loading, reload } = useLoad('/monthly-update/review');
  const [busy, setBusy] = useState('');
  if (loading && !data) return <section class="card"><Loading rows={5} /></section>;
  if (!data) return <section class="card"><Empty title="Could not load the review list" /></section>;
  const act = async (it, action) => {
    let body = {};
    if (action === 'reject') { const reason = prompt('Why do you reject this record? It is unpublished and kept, with your reason.') ?? ''; if (!reason.trim()) return; body = { reason }; }
    if (action === 'fix') {
      const field = (prompt('Which field do you correct? (for example: title, summary). The record is corrected, then accepted as reviewed by you.') ?? '').trim(); if (!field) return;
      const value = prompt(`The corrected ${field}:`) ?? ''; if (!value.trim()) return;
      const note = prompt('What was wrong? (kept with the record version)') ?? '';
      body = { fields: { [field]: value }, ...(note.trim() ? { note } : {}) };
    }
    if (action === 'accept' && !confirm(`Accept “${it.title}” as reviewed by you? It may then show as Verified.`)) return;
    setBusy(`${it.id}:${action}`);
    const r = await api('POST', `/monthly-update/review/${encodeURIComponent(it.id)}/${action}`, body);
    setBusy('');
    if (!r.ok) { if (r.data?.href) { toast(r.data.message, 'info'); location.hash = r.data.href; return; } return toast(r.data?.message || errText(r), 'bad'); }
    toast(action === 'accept' ? 'Accepted: reviewed by you.' : action === 'reject' ? 'Rejected: unpublished and kept, with your reason.' : 'Corrected and accepted: a new record version is kept.');
    reload();
  };
  return (
    <section class="card" aria-live="polite"><div class="card__head"><h2>Published, not yet reviewed by a person</h2><span class="pill pill--info"><strong>{num(data.left)}</strong>&nbsp;{data.left === 1 ? 'record' : 'records'} · for information</span></div>
      <div class="card__pad"><ul class="muted" style="margin:0; font-size:13px">{data.rules.map((r) => <li>{r}</li>)}</ul>
        {!data.can_decide && <p class="muted" style="margin:6px 0 0; font-size:13px">Only the owner (a Super Administrator) can accept or reject here.</p>}
        <p class="muted" style="margin:6px 0 0; font-size:13px">Shown on their own screens: {data.own_screens.map((s, i) => <>{i ? ' · ' : ''}<a href={s.href}>{s.label}</a> ({num(s.awaiting_review)})</>)}</p></div>
      {data.items.length === 0 ? <div class="card__pad"><Empty title="Every published record has been reviewed by a person or decided by the independent judges" /></div> :
        <div class="table-wrap"><table class="t"><thead><tr><th scope="col">Risk</th><th scope="col" style="min-width:260px">Record</th><th scope="col">Dataset</th><th scope="col" style="text-align:right">Amount</th><th scope="col">Published</th><th scope="col"><span class="sr">Decide</span></th></tr></thead>
          <tbody>{data.items.slice(0, 200).map((it) => <tr>
            <td><span class={`pill pill--${RISK[it.risk][0]}`}>{RISK[it.risk][1]}</span></td>
            <td><strong>{it.title}</strong><div class="muted" style="font-size:12.5px">{it.id}{it.country ? ` · ${it.country}` : ''}</div><div class="muted" style="font-size:12.5px">{it.risk_reasons.join('; ')}</div></td>
            <td style="font-size:13px">{newName(it.dataset)}</td>
            <td style="text-align:right">{it.money != null ? `${num(it.money)} ${it.currency ?? ''}` : '—'}</td>
            <td style="font-size:13px">{it.published_at ? fmtDateTime(it.published_at) : '—'}</td>
            <td style="white-space:nowrap">{data.can_decide && <div class="row" style="gap:4px">
              <Button size="sm" variant="primary" loading={busy === `${it.id}:accept`} onClick={() => act(it, 'accept')}>Accept</Button>
              <Button size="sm" loading={busy === `${it.id}:fix`} onClick={() => act(it, 'fix')}>Fix</Button>
              <Button size="sm" variant="ghost" loading={busy === `${it.id}:reject`} onClick={() => act(it, 'reject')}>Reject</Button></div>}</td>
          </tr>)}</tbody></table></div>}
    </section>
  );
}

const fmtVal = (m, which) => (m.per_currency ? Object.entries(m.per_currency[which]).map(([c, v]) => `${num(v)} ${c}`).join(', ') || '—' : num(m[which]));
const change = (m) => (m.per_currency || m.this_month == null || m.last_month == null ? '' : m.this_month - m.last_month > 0 ? `+${num(m.this_month - m.last_month)}` : m.this_month - m.last_month < 0 ? `−${num(m.last_month - m.this_month)}` : 'no change');

export function SeriesThisVsLast() {
  const { data, loading } = useLoad('/monthly-update/series');
  if (loading && !data) return <section class="card"><Loading rows={4} /></section>;
  if (!data) return <section class="card"><Empty title="Could not load the monthly series" /></section>;
  return (
    <section class="card"><div class="card__head"><h2>Over time: this month vs last month</h2></div>
      <div class="card__pad"><p class="muted" style="margin:0; font-size:13px">“When it happened” counts records by the date of the event and can change when older records are found. “What our record shows each month” is frozen at each month’s end. A public “Over time” section appears once a series has at least 3 monthly points.</p></div>
      <div class="table-wrap"><table class="t"><thead><tr><th scope="col" style="min-width:220px">Dataset</th><th scope="col">Series</th><th scope="col" style="text-align:right">Last month</th><th scope="col" style="text-align:right">This month</th><th scope="col" style="text-align:right">Change</th><th scope="col" style="text-align:right">Months counted</th></tr></thead>
        <tbody>{data.items.flatMap((d) => d.measures.map((m, i) => <tr>
          <td>{i === 0 ? <><strong>{d.name}</strong>{d.not_counted.length > 0 && <div class="muted" style="font-size:12px">{d.not_counted.join('; ')}</div>}</> : ''}</td>
          <td style="font-size:13px">{m.label}<div class="muted" style="font-size:12px">{m.kind_label}</div></td>
          <td style="text-align:right">{fmtVal(m, 'last_month')}</td><td style="text-align:right">{fmtVal(m, 'this_month')}</td>
          <td style="text-align:right">{change(m)}</td><td style="text-align:right">{num(m.months)}{m.months < 3 ? <div class="muted" style="font-size:12px">not public yet</div> : null}</td>
        </tr>))}</tbody></table></div>
    </section>
  );
}
