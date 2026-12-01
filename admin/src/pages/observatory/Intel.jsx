// One observatory's trackers (owner decision of 1 Dec 2026: observatories are monitoring products, not views of the
// databases; docs/OBSERVATORIES.md §0, §10): #/intel-observatory/<key>, the "Trackers" tab of its workspace (#/db/<id>).
// What each tracker collected and what waits for a person, decided HERE (approve, or reject with a reason) through the
// existing approval path (POST /workspaces/<id>/approvals/decide: each item through its record type's checklist and, for
// items of a monthly update, the owner's approval of that update); the sources and the collection runs. In the AI Risk
// observatory the internal list of database records its draws take (they only count the "Related in our databases"
// box) keeps the "Decide" dialog for the kind of evidence. Nothing is published without a person; no AI.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Dialog, Field, Pager, Pill, toast, errText, hashQuery } from '../../ui.jsx';
import { num } from '../intel/common.jsx';

const EV_TONE = { documented_event: 'ok', potential_risk: 'work', speculative_scenario: 'off' };
const STATE_TONE = { published: 'ok', listed: 'ok', candidate: 'work', in_review: 'info', update: 'work', review: 'info', held: 'bad' };
const STATE_LABEL = { candidate: 'collected', in_review: 'in review', published: 'published', rejected: 'rejected' };

function Review({ o, tracker, approvals, reload, canDecide }) {
  const items = (approvals?.items ?? []).filter((x) => x.tracker === tracker.key);
  const [sel, setSel] = useState({});
  const [dlg, setDlg] = useState(null);   // { decision, items }
  const [busy, setBusy] = useState(false);
  const chosen = items.filter((x) => sel[x.id]);
  const decide = async () => {
    setBusy(true);
    const r = await api('POST', `/workspaces/${o.id}/approvals/decide`, { decision: dlg.decision, reason: dlg.reason || undefined, note: dlg.decision === 'approve' ? (dlg.reason || undefined) : undefined,
      items: dlg.items.map((x) => ({ kind: x.kind === 'update' ? 'update' : 'review', id: x.id, run_id: x.run_id ?? null, dataset: x.dataset })) });
    setBusy(false);
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    const d = r.data;
    toast(`${d.published.length} published · ${d.rejected.length} rejected${d.refused.length ? ` · ${d.refused.length} refused: ${d.refused.map((x) => x.reason).join('; ').slice(0, 200)}` : ''}`, d.refused.length ? 'bad' : 'ok');
    setDlg(null); setSel({}); reload();
  };
  if (!items.length) return <Empty icon="check" title="Nothing waiting" text="Every item this tracker collected has been decided, or collection has not run yet (it runs inside the monthly update)." />;
  return (
    <>
      <div class="toolbar">
        <span class="muted" style="font-size:13px">{num(items.length)} waiting · {chosen.length} chosen</span>
        {canDecide && <Button size="sm" disabled={!chosen.length} onClick={() => setDlg({ decision: 'approve', items: chosen, reason: '' })}>Approve chosen</Button>}
        {canDecide && <Button size="sm" variant="ghost" disabled={!chosen.length} onClick={() => setDlg({ decision: 'reject', items: chosen, reason: '' })}>Reject chosen…</Button>}
      </div>
      <div class="table-wrap"><table class="table"><thead><tr><th><input type="checkbox" aria-label="Choose all" checked={chosen.length === items.length} onChange={(e) => setSel(Object.fromEntries(items.map((x) => [x.id, e.currentTarget.checked])))} /></th>
        <th>Item</th><th>Collected</th><th>Waits for</th><th /></tr></thead><tbody>
        {items.map((x) => <tr>
          <td><input type="checkbox" aria-label={`Choose ${x.title}`} checked={!!sel[x.id]} onChange={(e) => setSel({ ...sel, [x.id]: e.currentTarget.checked })} /></td>
          <td><a href={x.link}>{x.title}</a><div class="muted" style="font-size:12px">{x.id} · {x.dataset}{x.country ? ` · ${x.country}` : ''} · {x.source}</div></td>
          <td style="white-space:nowrap">{(x.created_at ?? '').slice(0, 10)}</td>
          <td><Pill tone={STATE_TONE[x.kind] ?? 'off'}>{x.kind === 'update' ? `owner: update #${x.run_id}` : x.kind === 'held' ? 'held by a check' : `a person (${STATE_LABEL[x.state] ?? x.state})`}</Pill></td>
          <td style="white-space:nowrap">{canDecide && x.kind !== 'held' && <><Button size="sm" variant="ghost" onClick={() => setDlg({ decision: 'approve', items: [x], reason: '' })}>Approve</Button>
            <Button size="sm" variant="ghost" onClick={() => setDlg({ decision: 'reject', items: [x], reason: '' })}>Reject…</Button></>}</td>
        </tr>)}
      </tbody></table></div>
      <Dialog open={!!dlg} title={dlg?.decision === 'approve' ? `Approve ${dlg?.items.length} item(s)` : `Reject ${dlg?.items.length} item(s)`} onClose={() => setDlg(null)}
        footer={<><Button onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" loading={busy} disabled={dlg?.decision === 'reject' && (dlg?.reason ?? '').trim().length < 3} onClick={decide}>{dlg?.decision === 'approve' ? 'Approve and publish' : 'Reject'}</Button></>}>
        {dlg && <div class="stack">
          <p style="margin:0">{dlg.decision === 'approve'
            ? 'Each item is published through its record type’s own checklist (open the item first if it needs fields completed: a blocking item refuses it). Items of a monthly update need the owner’s approval.'
            : 'The reason is kept with each item and shown in Rejected & withdrawn. Nothing is deleted.'}</p>
          <Field label={dlg.decision === 'approve' ? 'Note (optional)' : 'Reason (required)'}><textarea class="input" rows={3} value={dlg.reason} onInput={(e) => setDlg({ ...dlg, reason: e.currentTarget.value })} /></Field>
        </div>}
      </Dialog>
    </>
  );
}

function RiskRecords({ slug, def }) {
  const [f, setF] = useState({ evidence: '', page: 1 });
  const qs = new URLSearchParams(Object.entries({ ...f, pageSize: 50 }).filter(([, v]) => v !== '' && v != null).map(([k, v]) => [k, String(v)])).toString();
  const { data: list, loading: ll, reload } = useLoad(`/intel-observatories/${slug}/records?${qs}`);
  const [dlg, setDlg] = useState(null);
  const [busy, setBusy] = useState(false);
  const o = def.observatory;
  const decide = async () => {
    setBusy(true);
    const r = await api('POST', `/intel-observatories/${slug}/risk`, { record_key: dlg.key, evidence: dlg.evidence, categories: dlg.categories, reason: dlg.reason, source_url: dlg.source_url || null });
    setBusy(false);
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    toast('Decision recorded'); setDlg(null); reload();
  };
  return (
    <section class="card"><div class="card__head"><h2>Internal: database records its draws take (kind of risk evidence)</h2></div>
      <div class="card__pad">
        <p class="muted" style="font-size:13px; margin-top:0">Not shown on the public observatory (owner, 1 Dec 2026): they count the “Related in our databases” box and wait for the risk trackers of step 2. You can still decide the kind of evidence of a record.</p>
        <div class="toolbar"><select class="input" aria-label="Kind of evidence" value={f.evidence} onChange={(e) => setF({ ...f, evidence: e.currentTarget.value, page: 1 })}><option value="">Every kind of evidence</option>{Object.entries(def.evidence_kinds ?? {}).map(([k, v]) => <option value={k}>{v.label}</option>)}<option value="not_classified">Not classified</option></select></div>
        {ll && !list ? <Loading /> : !list?.items?.length ? <Empty icon="search" title="No records" /> :
          <><div class="table-wrap"><table class="table"><thead><tr><th>Record</th><th>Database</th><th>Evidence</th><th>State</th></tr></thead><tbody>
            {list.items.map((r) => <tr><td>{r.title}<div class="muted" style="font-size:12px">{r.id}</div></td><td>{r.source_name}</td>
              <td><Pill tone={EV_TONE[r.risk_evidence] ?? 'off'}>{r.risk_evidence_label}</Pill><div class="muted" style="font-size:11.5px">{r.risk_evidence_basis}</div>
                {def.can.decide_risk && <Button size="sm" variant="ghost" onClick={() => setDlg({ key: r.key, title: r.title, evidence: r.risk_evidence ?? 'potential_risk', categories: r.risk_categories ?? [], reason: '', source_url: '' })}>Decide</Button>}</td>
              <td><Pill tone={r.is_public ? 'ok' : STATE_TONE[r.state] ?? 'off'}>{r.is_public ? 'public in its database' : (r.state ?? 'not public').replace('_', ' ')}</Pill></td></tr>)}
          </tbody></table></div><Pager page={list.page} total={list.total} pageSize={list.pageSize} onPage={(p) => setF({ ...f, page: p })} /></>}
      </div>
      <Dialog open={!!dlg} title="Kind of risk evidence" onClose={() => setDlg(null)} footer={<><Button onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" loading={busy} onClick={decide}>Record the decision</Button></>}>
        {dlg && <div class="stack">
          <p style="margin:0"><strong>{dlg.title}</strong></p>
          <Field label="Kind of evidence"><select class="input" value={dlg.evidence} onChange={(e) => setDlg({ ...dlg, evidence: e.currentTarget.value })}>{Object.entries(def.evidence_kinds ?? {}).map(([k, v]) => <option value={k}>{v.label}</option>)}</select></Field>
          <p class="muted" style="margin:0; font-size:13px">{def.evidence_kinds?.[dlg.evidence]?.definition}</p>
          <Field label="Risk categories"><div class="row" style="flex-wrap:wrap; gap:6px">{o.topics.map((t) => <label class="check"><input type="checkbox" checked={dlg.categories.includes(t.code)} onChange={(e) => setDlg({ ...dlg, categories: e.currentTarget.checked ? [...dlg.categories, t.code] : dlg.categories.filter((c) => c !== t.code) })} /> {t.label}</label>)}</div></Field>
          <Field label="Reason (kept with the decision; at least 10 characters)"><textarea class="input" rows={3} value={dlg.reason} onInput={(e) => setDlg({ ...dlg, reason: e.currentTarget.value })} /></Field>
          <Field label="Source the decision rests on (optional)"><input class="input" value={dlg.source_url} onInput={(e) => setDlg({ ...dlg, source_url: e.currentTarget.value })} /></Field>
        </div>}
      </Dialog>
    </section>
  );
}

export default function IntelObservatory({ slug }) {
  const q0 = hashQuery();
  const { data: def, loading } = useLoad(`/intel-observatories/${slug}`);
  const ws = def?.observatory?.id;
  const { data: approvals, reload } = useLoad(ws ? `/workspaces/${ws}/approvals` : null);
  const [tab, setTab] = useState(q0.get('tracker') ?? null);
  if (loading && !def) return <div class="card"><Loading rows={6} /></div>;
  if (!def?.observatory) return <div class="card"><Empty title="No such observatory" /></div>;
  const o = def.observatory;
  const trackers = def.trackers ?? [];
  const reviewable = trackers.filter((t) => t.view !== 'profiles');
  const cur = reviewable.find((t) => t.key === tab) ?? reviewable[0];
  return (
    <div class="stack">
      <PageHeader title={`Trackers: ${o.name}`} back={{ href: `#/db/${o.id}`, label: 'Overview' }}
        sub="A monitoring product with its own trackers and sources (owner, 1 Dec 2026). Collectors propose candidates inside the monthly update; you approve or reject each one. Public wording is DRAFT." />
      <section class="card"><div class="card__head"><h2>{def.stage === 'active' ? 'Trackers' : 'Trackers in build'}</h2><Pill tone={def.stage === 'active' ? 'ok' : 'off'}>{def.stage === 'active' ? 'running' : 'in build (step 2)'}</Pill></div>
        <div class="card__pad">
          {trackers.length ? <div class="table-wrap"><table class="table"><thead><tr><th>Tracker</th><th>Record type</th><th>Collected</th><th>In review</th><th>Published</th><th>Rejected</th><th>Upkeep</th></tr></thead>
            <tbody>{trackers.map((t) => <tr><td><strong>{t.label}</strong><div class="muted" style="font-size:12px">{t.scope}</div></td><td>{t.dataset}</td>
              {t.view === 'profiles' ? <td colSpan={4} class="muted">derived from the items above (profiles)</td> : <>
                <td>{num(t.states.candidate ?? 0)}</td><td>{num(t.states.in_review ?? 0)}</td><td>{num(t.states.published ?? 0)}</td><td>{num(t.states.rejected ?? 0)}</td></>}
                <td style="font-size:12px; min-width:220px">{t.upkeep ? <>
                  <div><Pill tone={t.health?.stale ? 'work' : 'ok'}>{t.health?.stale ? 'needs attention' : 'current'}</Pill> {({ monthly_collector: 'monthly collector', manual_admin: 'entered by hand', collector_and_manual: 'collector + by hand' })[t.upkeep.path] ?? t.upkeep.path}</div>
                  <div class="muted">Last collected: {t.health?.last_collected ? t.health.last_collected.slice(0, 10) : 'never'} · load {t.upkeep.load.items}, ~{t.upkeep.load.minutes} min/month</div>
                  {t.health?.reasons?.map((x) => <div class="muted">· {x}</div>)}
                  <div class="muted">{t.upkeep.maintainer}</div></> : <span class="muted">—</span>}</td></tr>)}</tbody></table></div>
            : <p style="margin:0">Planned: {def.planned.join(' · ')}</p>}
          <p class="muted" style="font-size:13px; margin:10px 0 0">Monthly briefing: AI task <code>{def.ai_task?.task ?? o.aiTask}</code> — {def.ai_task?.enabled ? 'switched on' : 'switched off'} (mode {def.ai_task?.mode ?? 'B'}). Not written while AI is off.</p>
        </div></section>
      {reviewable.length > 0 && <section class="card"><div class="card__head"><h2>Waiting for review</h2>
        <div class="row" style="gap:6px; flex-wrap:wrap">{reviewable.map((t) => <Button size="sm" variant={t.key === cur.key ? 'primary' : 'ghost'} onClick={() => setTab(t.key)}>{t.label} ({num((approvals?.items ?? []).filter((x) => x.tracker === t.key).length)})</Button>)}</div></div>
        <div class="card__pad">{!approvals ? <Loading /> : <Review key={cur.key} o={o} tracker={cur} approvals={approvals} reload={reload} canDecide={!!approvals.can?.decide} />}</div></section>}
      <section class="card"><div class="card__head"><h2>Collection runs</h2></div>
        <div class="card__pad">{!(def.runs ?? []).length ? <p class="muted" style="margin:0">No collection has run yet. Collection runs inside the monthly update (Automation → Monthly cycle).</p> :
          <div class="table-wrap"><table class="table"><thead><tr><th>Job</th><th>Source</th><th>Status</th><th>Result</th><th>Finished</th></tr></thead><tbody>
            {def.runs.map((r) => <tr><td>#{r.id} <span class="muted">{r.type}</span></td><td>{r.name ?? r.source_id}</td><td><Pill tone={r.status === 'done' || r.status === 'succeeded' ? 'ok' : r.status === 'failed' ? 'bad' : 'info'}>{r.status}</Pill></td>
              <td style="font-size:12.5px">{r.error ? r.error.slice(0, 120) : `${num(r.stats?.items ?? 0)} items · ${num(r.stats?.created ?? 0)} new`}</td><td>{(r.finished_at ?? '').slice(0, 16).replace('T', ' ')}</td></tr>)}
          </tbody></table></div>}
          {(def.attempts ?? []).length > 0 && <p class="muted" style="font-size:12.5px">Last requests to the collected sources: {def.attempts.slice(0, 8).map((a) => `${a.name} ${a.ok ? 'ok' : `failed (${a.error_class ?? '?'})`} ${(a.started_at ?? '').slice(0, 10)}`).join(' · ')}</p>}
        </div></section>
      <section class="card"><div class="card__head"><h2>Sources</h2><a class="btn btn--ghost btn--sm" href={`#/db/${o.id}/sources`}>Source health</a></div>
        <div class="card__pad"><ul class="activity">{def.sources.map((s) => <li><span><strong>{s.name}</strong> <span class="muted">· {s.note}</span></span><span class="muted">{s.access.replace(/_/g, ' ')}{s.enabled ? '' : ' · off'}</span></li>)}</ul></div></section>
      {slug === 'ai-risk' && <RiskRecords slug={slug} def={def} />}
    </div>
  );
}
