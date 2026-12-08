// The owner's sections of one database (owner, 25 Nov 2026: "separate sections for each dataset, approvals, updates,
// rejections … I need to fully fully update these datasets whenever I want"; docs/ADMIN-CONTROL-CENTRE.md §13):
//   Approvals             GET /workspaces/:id/approvals — ONE list: new items from updates, held records, records in
//                         review, corrections; approve / edit, then approve / reject with a reason; bulk with confirmation
//                         (POST /workspaces/:id/approvals/decide; held records: the existing Held screen and /held)
//   RunNow                "Run an update now" for THIS database (POST /workspaces/:id/update-run), its live progress
//   Rejected & withdrawn  GET /workspaces/:id/rejected, reopen (POST /workspaces/:id/rejected/reopen)
// Every action goes through the database's own publication path; this file adds no way round it.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, toast, errText, ago, fmtDateTime, Pill, Confirm, Chips, hashQuery } from '../../ui.jsx';
import Held from './Held.jsx';

const KIND = {
  update: { label: 'From an update', tone: 'new', help: 'Brought in by an update: the independent judges decide it (owner decision 17).' },
  held: { label: 'Held by a check', tone: 'bad', help: 'A check did not let it through; the independent judges decide it (owner decision 17).' },
  review: { label: 'In review', tone: 'work', help: 'Added or sent to review by a person or a rule.' },
  correction: { label: 'Correction request', tone: 'off', help: 'From the public or an organisation.' },
};
const fold = (s) => (s ?? '').toLowerCase();
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// ---------------------------------------------------------------- Approvals
export function Approvals({ d, me }) {
  const { data, loading, error, reload } = useLoad(`/workspaces/${d.id}/approvals`);
  const [kind, setKind] = useState(hashQuery().get('kind') ?? 'all');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(new Set());
  const [ask, setAsk] = useState(null);   // { decision, items }
  const [busy, setBusy] = useState(false);
  useEffect(() => { history.replaceState(null, '', `#/db/${d.id}/approvals${kind !== 'all' ? `?kind=${kind}` : ''}`); setSel(new Set()); }, [kind]);
  const items = useMemo(() => (data?.items ?? []).filter((x) => (kind === 'all' || x.kind === kind) && (!q || fold(`${x.title} ${x.id} ${x.country ?? ''}`).includes(fold(q)))), [data, kind, q]);
  if (loading && !data) return <div class="card"><Loading rows={6} /></div>;
  if (!data) return <div class="card"><Empty title="Could not load the approvals" text={error === 'not_found' ? 'This database has no approvals list.' : undefined} /></div>;
  const can = data.can;
  const decidable = (x) => can.decide && (x.kind === 'review' ? !x.approve_in || x.approve_in === 'verify' : x.kind === 'update');
  const approvable = (x) => (x.kind === 'update' ? can.approve_updates : x.kind === 'review' && !x.approve_in);
  const selected = items.filter((x) => sel.has(x.id) && decidable(x));
  const toggle = (id) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const all = items.filter(decidable);
  const decide = async (reason) => {
    setBusy(true);
    const list = ask.items.filter((x) => ask.decision === 'reject' || approvable(x));
    const r = await api('POST', `/workspaces/${d.id}/approvals/decide`, { decision: ask.decision, items: list.map((x) => ({ kind: x.kind, id: x.id, run_id: x.run_id ?? null })), ...(ask.decision === 'reject' ? { reason } : { note: reason || undefined }) });
    setBusy(false);
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    const o = r.data;
    const parts = [o.published.length && `${o.published.length} published`, o.rejected.length && `${o.rejected.length} rejected`, o.released.length && `${o.released.length} released for “Proposals to verify”`, o.refused.length && `${o.refused.length} not done`].filter(Boolean);
    toast(parts.join(', ') || 'Nothing changed', o.refused.length && !o.published.length && !o.rejected.length ? 'bad' : 'ok');
    if (o.refused.length) toast(`Not done: ${o.refused.slice(0, 2).map((x) => `${x.id} (${x.reason})`).join('; ')}${o.refused.length > 2 ? ' …' : ''}`, 'bad');
    setAsk(null); setSel(new Set()); reload();
  };
  const chips = [{ id: 'all', label: 'Everything', count: data.items.length }, ...Object.entries(KIND).filter(([k]) => data.counts[k]).map(([k, v]) => ({ id: k, label: v.label, count: data.counts[k] }))];
  return (
    <div class="stack">
      <PageHeader title={`Approvals: ${d.label}`} sub={data.explain} actions={data.items.length > 0 && <a class="btn btn--secondary" href={`#/db/${d.id}/updates`}>Updates of this database</a>} />
      {data.items.length > 0 && <Chips label="Show" items={chips} value={kind} onChange={setKind} />}
      {kind === 'held' ? <Held dataset={d.id} /> : !data.items.length ? <div class="card"><Empty icon="check" title="Nothing is undecided in this database" text="New records from updates, records held by a check, records sent to review and correction requests appear here until they are decided." /></div> : <>
        <div class="toolbar">
          <label class="search"><span class="sr">Filter this list</span><Icon name="search" size={16} /><input class="input" type="search" placeholder="Filter by title, id or country" value={q} onInput={(e) => setQ(e.currentTarget.value)} /></label>
          {can.decide && all.length > 0 && <div class="bulk" role="group" aria-label="Selected items">
            <span class="muted">{plural(selected.length, 'selected', 'selected')}</span>
            <Button size="sm" variant="primary" disabled={!selected.some(approvable)} onClick={() => setAsk({ decision: 'approve', items: selected })}>Approve selected</Button>
            <Button size="sm" variant="danger" disabled={!selected.length} onClick={() => setAsk({ decision: 'reject', items: selected })}>Reject selected</Button>
          </div>}
        </div>
        <section class="card"><div class="table-wrap table-wrap--sticky" tabIndex={0} role="region" aria-label={`Approvals of ${d.label}`}>
          <table class="t t--sticky"><thead><tr>
            {can.decide && <th class="t__check"><input type="checkbox" aria-label="Select all that can be decided here" checked={all.length > 0 && all.every((x) => sel.has(x.id))} onChange={(e) => setSel(e.currentTarget.checked ? new Set(all.map((x) => x.id)) : new Set())} /></th>}
            <th>Item</th><th>Why it is here</th><th>Waiting since</th><th>What you can do</th></tr></thead>
            <tbody>{items.map((x) => <tr>
              {can.decide && <td class="t__check">{decidable(x) && <input type="checkbox" aria-label={`Select ${x.title}`} checked={sel.has(x.id)} onChange={() => toggle(x.id)} />}</td>}
              <td><a href={x.link}><strong>{x.title}</strong></a><div class="muted" style="font-size:12px"><code>{x.id}</code>{x.country ? ` · ${x.country}` : ''}{x.state ? ` · ${x.state}` : ''}</div></td>
              <td><Pill tone={KIND[x.kind]?.tone} title={KIND[x.kind]?.help}>{KIND[x.kind]?.label ?? x.kind}</Pill>
                <div class="muted" style="font-size:12px; margin-top:4px">{x.run_id ? <>update <a href={`#/monthly-update/${x.run_id}`}>#{x.run_id}</a>{x.run_finished === false ? ' (still running)' : ''}</> : x.source}{x.reason ? ` · ${x.reason}` : ''}</div></td>
              <td class="muted" style="white-space:nowrap">{x.created_at ? ago(x.created_at) : '—'}</td>
              <td><div class="row" style="gap:6px; flex-wrap:wrap">
                {x.kind === 'held' ? <Button size="sm" onClick={() => setKind('held')}>Decide</Button>
                  : x.kind === 'correction' || x.approve_in === 'screen' ? <a class="btn btn--secondary btn--sm" href={x.link}>Open to decide</a>
                    : <>
                      {approvable(x) && can.decide && !x.approve_in && <Button size="sm" variant="primary" onClick={() => setAsk({ decision: 'approve', items: [x] })}>Approve</Button>}
                      {x.approve_in === 'verify' && <a class="btn btn--secondary btn--sm" href={x.link}>{x.kind === 'update' && can.approve_updates ? 'Verify' : 'Open to verify'}</a>}
                      {x.kind === 'update' && x.approve_in === 'verify' && can.approve_updates && <Button size="sm" onClick={() => setAsk({ decision: 'approve', items: [x] })}>Release</Button>}
                      {can.decide && x.edit_link && !x.approve_in && <a class="btn btn--ghost btn--sm" href={x.edit_link} title="Open the record, edit it, then come back and approve">Edit, then approve</a>}
                      {can.decide && <Button size="sm" variant="danger" onClick={() => setAsk({ decision: 'reject', items: [x] })}>Reject</Button>}
                      {x.kind === 'update' && !can.approve_updates && <span class="muted" style="font-size:12px">Only the owner approves items from updates.</span>}
                    </>}
              </div></td></tr>)}</tbody></table></div>
          {data.items.length >= data.limit && <p class="muted" style="margin:0; padding:10px 16px; font-size:12.5px">Showing the newest {data.limit} of each kind. Open the records screen for the full list.</p>}
        </section>
        {!can.decide && <p class="muted" style="font-size:13px; margin:0">Your role reads this list; it does not decide.</p>}
      </>}
      <Confirm open={!!ask} busy={busy} onClose={() => setAsk(null)} onConfirm={decide} danger={ask?.decision === 'reject'}
        title={ask?.decision === 'reject' ? `Reject ${plural(ask?.items.length ?? 0, 'item')}?` : `Approve ${plural(ask?.items.filter(approvable).length ?? 0, 'item')}?`}
        confirmLabel={ask?.decision === 'reject' ? 'Reject' : 'Approve and publish'} reason reasonMin={ask?.decision === 'reject' ? 3 : 0}
        reasonLabel={ask?.decision === 'reject' ? 'Reason for the rejection (kept with the record; required)' : 'Note (optional, kept with your approval)'}>
        <p style="margin:0">{ask?.decision === 'reject' ? 'The items are rejected through the database’s own function and appear in “Rejected & withdrawn”, where you can reopen them.'
          : 'Each item goes through the database’s publication checklist and is published as your approval. An item the checklist refuses stays here with the reason. Law & Standards proposals are only released: each is still decided in “Proposals to verify”.'}</p>
        {ask && <ul style="margin:0; font-size:13px; max-height:160px; overflow:auto">{ask.items.slice(0, 50).map((x) => <li>{x.title} <span class="muted">({x.id})</span></li>)}</ul>}
      </Confirm>
    </div>
  );
}

// ---------------------------------------------------------------- Run an update now
export function RunNow({ d, data, reload }) {
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const open = data.open_run;
  useEffect(() => { if (!open) return; const t = setInterval(() => { if (!document.hidden) reload(); }, 15_000); return () => clearInterval(t); }, [open?.id]);
  const start = async () => {
    setBusy(true);
    const r = await api('POST', `/workspaces/${d.id}/update-run`);
    setBusy(false); setAsk(false);
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    toast(r.data.message, r.data.created ? 'ok' : 'bad'); reload();
  };
  const pct = open?.progress?.total ? Math.round((open.progress.done / open.progress.total) * 100) : 0;
  return <section class="card runnow" aria-labelledby="runnow-h"><div class="card__pad stack" style="gap:10px">
    <div class="row" style="justify-content:space-between; gap:12px; flex-wrap:wrap; align-items:flex-start">
      <div style="min-width:0; flex:1 1 280px"><h2 id="runnow-h" style="font-size:18px; margin:0 0 4px">Update this database now</h2>
        <p class="muted" style="margin:0; font-size:13.5px">Reads this database’s sources again and runs the checks (changes, duplicates, quality, coverage). It publishes nothing: what it finds waits in <a href={`#/db/${d.id}/approvals`}>Approvals</a>. AI stays off.</p></div>
      {data.can_run && data.can_start && !open && <Button variant="primary" onClick={() => setAsk(true)}><Icon name="refresh" size={16} />Run an update now</Button>}
    </div>
    {open ? <div class="stack" style="gap:6px">
      <div class="row" style="gap:8px; flex-wrap:wrap"><Pill tone="work">{open.status === 'queued' ? 'Starting' : 'Running'}</Pill><strong>Update #{open.id}</strong>
        <span class="muted">{open.datasets ? (open.covers ? 'this database only' : 'another database') : 'all databases'} · started by {open.requested_by} {ago(open.requested_at)}</span> <a href={open.link}>Details</a></div>
      {open.progress && <><div class="progress" role="progressbar" aria-valuemin={0} aria-valuemax={open.progress.total} aria-valuenow={open.progress.done} aria-label="Steps finished"><b style={`width:${pct}%`} /></div>
        <p class="muted" style="margin:0; font-size:13px">{open.progress.done} of {open.progress.total} steps finished{open.progress.current.length ? ` · now: ${open.progress.current.join(', ')}` : ''}. This page refreshes by itself.</p></>}
      {!open.covers && <p class="muted" style="margin:0; font-size:13px">One update runs at a time: this database’s update can start when that one has finished.</p>}
    </div> : <p style="margin:0; font-size:13.5px">{data.last_run ? <>Last update: <a href={data.last_run.link}>#{data.last_run.id}</a>, {data.last_run.status}, finished {fmtDateTime(data.last_run.finished_at)}.</> : 'No update has run yet.'}
      {!data.can_run && ' This database collects nothing by itself.'}{data.can_run && !data.can_start && ' Starting an update is for the owner and administrators.'}</p>}
    <Confirm open={ask} busy={busy} onClose={() => setAsk(false)} onConfirm={start} title={`Run an update of ${d.label} now?`} confirmLabel="Start the update">
      <p style="margin:0">The worker starts it within a minute. Only this database’s sources are read; the shared checks run after. Nothing is published by the update itself: new and changed records are listed in Approvals, where the independent judges decide them.</p>
    </Confirm>
  </div></section>;
}

// ---------------------------------------------------------------- Rejected & withdrawn
const RKIND = { rejected: 'bad', withdrawn: 'off', archived: 'off' };
export function Rejected({ d }) {
  const { data, loading, reload } = useLoad(`/workspaces/${d.id}/rejected`);
  const [kind, setKind] = useState('all');
  const [q, setQ] = useState('');
  const [ask, setAsk] = useState(null);
  const [busy, setBusy] = useState(false);
  if (loading && !data) return <div class="card"><Loading rows={6} /></div>;
  if (!data) return <div class="card"><Empty title="Could not load the list" /></div>;
  const items = data.items.filter((x) => (kind === 'all' || x.kind === kind) && (!q || fold(`${x.title} ${x.id} ${x.reason ?? ''}`).includes(fold(q))));
  const reopen = async (reason) => {
    setBusy(true);
    const r = await api('POST', `/workspaces/${d.id}/rejected/reopen`, { id: ask.id, reason });
    setBusy(false);
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    toast('Reopened: the record is back in review (nothing was published)'); setAsk(null); reload();
  };
  return <div class="stack">
    <PageHeader title={`Rejected & withdrawn: ${d.label}`} sub={data.explain} />
    {data.items.length > 0 && <Chips label="Show" value={kind} onChange={setKind} items={[{ id: 'all', label: 'Everything', count: data.items.length }, ...Object.entries(data.counts).map(([k, n]) => ({ id: k, label: k[0].toUpperCase() + k.slice(1), count: n }))]} />}
    {!data.items.length ? <div class="card"><Empty icon="check" title="Nothing was rejected or withdrawn" text="Rejected items, records taken off the public site and declined requests appear here with their reason." /></div> : <>
      <div class="toolbar"><label class="search"><span class="sr">Filter this list</span><Icon name="search" size={16} /><input class="input" type="search" placeholder="Filter by title, id or reason" value={q} onInput={(e) => setQ(e.currentTarget.value)} /></label></div>
      <section class="card"><div class="table-wrap table-wrap--sticky" tabIndex={0} role="region" aria-label={`Rejected and withdrawn in ${d.label}`}>
        <table class="t t--sticky"><thead><tr><th>Item</th><th>What happened</th><th>Reason</th><th>When</th><th /></tr></thead>
          <tbody>{items.map((x) => <tr>
            <td>{x.link ? <a href={x.link}><strong>{x.title}</strong></a> : <strong>{x.title}</strong>}<div class="muted" style="font-size:12px"><code>{x.id}</code>{x.country ? ` · ${x.country}` : ''}</div></td>
            <td><Pill tone={RKIND[x.kind] ?? 'off'}>{x.kind}</Pill></td>
            <td style="max-width:420px">{x.reason ?? <span class="muted">No reason recorded</span>}</td>
            <td class="muted" style="white-space:nowrap">{x.at ? fmtDateTime(x.at) : '—'}</td>
            <td>{x.reopen && data.can.reopen ? <Button size="sm" onClick={() => setAsk(x)}>Reopen</Button> : x.link && <a class="btn btn--ghost btn--sm" href={x.link}>Open</a>}</td>
          </tr>)}</tbody></table></div></section></>}
    <Confirm open={!!ask} busy={busy} onClose={() => setAsk(null)} onConfirm={reopen} title={`Reopen “${ask?.title ?? ''}”?`} confirmLabel="Reopen" reason reasonMin={3} reasonLabel="Why you reopen it (kept in its history)">
      <p style="margin:0">The record goes back to review. Nothing is published until it is approved again.</p>
    </Confirm>
  </div>;
}
