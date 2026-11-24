// Review: every item waiting for a person, from every existing review queue, in one list (M1.12), and the review
// workspace (M6.2): approve, reject or request changes — always with a reason — where the dataset's own route can carry
// the decision out (the dataset's rules, checks and activity-log line apply unchanged); assignment to a colleague,
// deferral until a date, and ageing against the review time set in Settings → Configuration. Batches only for low-risk
// dismissals, assignment and deferral, up to the configured limit. Each person sees only the tasks of their own areas.
// The Bias Registry appears as a count with a link: no report content is copied into this list.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Pager, Search, useDebounced, toast, errText, ago, fmtDate, Dialog, Field, hashQuery } from '../../ui.jsx';
import { Select, num } from '../intel/common.jsx';
import Held from './Held.jsx';

const GROUP_LABEL = { dataset: 'Dataset', queue: 'Queue', priority: 'Priority', risk: 'Risk', class: 'Automation class', age: 'Age', reviewer: 'Reviewer', authority: 'Source authority', verification: 'Claim support' };
const RISK = { high: 'High', normal: 'Normal', low: 'Low' };
const AGE = { today: 'Today', 'this week': 'This week', 'this month': 'This month', older: 'Older', unknown: 'Unknown' };
const STATE = { open: 'Open', assigned: 'Assigned', deferred: 'Deferred', needs_evidence: 'Needs evidence', resolved: 'Resolved' };
const WORKSPACE = { mine: 'Assigned to me', unassigned: 'Unassigned', overdue: 'Past the review time', deferred: 'Deferred' };
const VALUE = { tier1_official_primary: 'Tier 1 · official primary', tier2_igo: 'Tier 2 · intergovernmental', tier3_reputable_secondary: 'Tier 3 · reputable secondary', tier4_other: 'Tier 4 · other',
  supported: 'Supported', partly_supported: 'Partly supported', not_stated: 'Not stated', contradicted: 'Contradicted', not_assessed: 'Not assessed', 'not derived': 'Not derived (not a published record)', not_recorded: 'Not recorded' };
const inDays = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

/** The one dialog for decisions, assignment and deferral (one task or a batch). */
function ActDialog({ act, tasks, onClose, onDone }) {
  const [reason, setReason] = useState('');
  const [until, setUntil] = useState(inDays(7));
  const [who, setWho] = useState('');
  const [busy, setBusy] = useState(false);
  const staff = useLoad(act?.kind === 'assign' ? '/review/staff' : null).data;
  if (!act) return null;
  const ids = tasks.map((t) => t.id);
  const title = act.kind === 'decide' ? `${act.label}${ids.length > 1 ? ` · ${ids.length} tasks` : ''}` : act.kind === 'assign' ? `Assign ${ids.length} task${ids.length === 1 ? '' : 's'}` : `Defer ${ids.length} task${ids.length === 1 ? '' : 's'}`;
  const submit = async () => {
    setBusy(true);
    const r = act.kind === 'decide' ? await api('POST', '/review/decide', { ids, decision: act.decision, reason })
      : act.kind === 'assign' ? await api('POST', '/review/assign', { ids, staff_id: who || null })
        : await api('POST', '/review/defer', { ids, until: act.end ? null : until, reason: act.end ? undefined : reason });
    setBusy(false);
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    if (act.kind === 'decide') {
      const bad = (r.data.results ?? []).filter((x) => !x.ok);
      toast(bad.length ? `${r.data.done} done; ${bad.length} refused by the dataset’s own rules: ${bad.map((x) => x.message).slice(0, 2).join('; ')}` : `${r.data.done} decided`, bad.length ? 'bad' : 'ok');
    } else toast(act.kind === 'assign' ? (r.data.to ? `Assigned to ${r.data.to}` : 'Assignment removed') : act.end ? 'Deferral ended' : 'Deferred');
    onDone();
  };
  const needsReason = act.kind === 'decide' || (act.kind === 'defer' && !act.end);
  const people = (staff?.items ?? []).filter((p) => tasks.every((t) => p.areas.includes(t.area ?? '') || !t.area));
  return (
    <Dialog open title={title} onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" loading={busy} disabled={needsReason && reason.trim().length < 3} onClick={submit}>{act.kind === 'decide' ? act.label : act.kind === 'assign' ? 'Assign' : act.end ? 'End the deferral' : 'Defer'}</Button></>}>
      <ul style="margin:0 0 12px; padding-left:18px; font-size:13.5px">{tasks.slice(0, 6).map((t) => <li>{t.title}</li>)}{tasks.length > 6 && <li>… and {tasks.length - 6} more</li>}</ul>
      {act.effect && <p class="muted" style="font-size:13px; margin:0 0 12px">{act.effect}</p>}
      {act.kind === 'assign' && <Field label="Assign to" hint="Only colleagues who can decide in the task’s area are listed.">
        <select class="input" value={who} onChange={(e) => setWho(e.currentTarget.value)}><option value="">Nobody (remove the assignment)</option>{people.map((p) => <option value={p.id}>{p.name}</option>)}</select></Field>}
      {act.kind === 'defer' && !act.end && <Field label="Until" hint="At most three months. The review time does not run while a task is deferred."><input class="input" type="date" min={inDays(1)} max={inDays(92)} value={until} onInput={(e) => setUntil(e.currentTarget.value)} /></Field>}
      {needsReason && <Field label="Reason" hint="Required. Kept with the decision and in the activity log."><textarea class="input" rows={3} maxLength={2000} value={reason} onInput={(e) => setReason(e.currentTarget.value)} /></Field>}
    </Dialog>
  );
}

export default function Review() {
  const hq = hashQuery();
  const [f, setF] = useState({ q: '', group: 'dataset', dataset: hq.get('dataset') ?? '', queue: hq.get('queue') ?? '', class: '', risk: '', age: '', reviewer: '', state: '', workspace: hq.get('workspace') ?? '', page: 1 });
  const q = useDebounced(f.q);
  const qs = new URLSearchParams(Object.entries({ ...f, q }).filter(([, v]) => v !== '' && v !== 1)).toString();
  const { data: d, loading, reload } = useLoad(`/review${qs ? `?${qs}` : ''}`);
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState([]);
  const [act, setAct] = useState(null);
  const set = (p) => { setSel([]); setF({ ...f, page: 1, ...p }); };
  const sync = async () => { setBusy(true); const r = await api('POST', '/review/sync'); setBusy(false); if (!r.ok) return toast(errText(r), 'bad'); toast(`Review list in step: ${num(r.data.open)} open task(s) for you`); reload(); };
  const label = (g, k) => (g === 'dataset' ? d?.options.datasetLabels[k] ?? k : g === 'queue' ? d?.options.queues.find((x) => x.id === k)?.label ?? k : g === 'class' ? d?.options.classes[k] ?? k
    : g === 'risk' ? RISK[k] ?? k : g === 'age' ? AGE[k] ?? k : g === 'priority' ? `Priority ${k}` : VALUE[k] ?? k);
  const groupFilter = { dataset: 'dataset', queue: 'queue', class: 'class', risk: 'risk', age: 'age', reviewer: 'reviewer' }[f.group];
  const ws = d?.workspace;
  const chosen = (d?.items ?? []).filter((t) => sel.includes(t.id));
  // Batch decisions: the low-risk ones every selected task offers.
  const batchDecisions = chosen.length ? (chosen[0].actions ?? []).filter((a) => a.bulk && chosen.every((t) => (t.actions ?? []).some((b) => b.decision === a.decision && b.bulk))) : [];
  const toggle = (id) => setSel(sel.includes(id) ? sel.filter((x) => x !== id) : sel.length >= (ws?.batch_limit ?? 25) ? sel : [...sel, id]);
  const done = () => { setAct(null); setSel([]); reload(); };
  return (
    <div class="stack">
      <PageHeader title="Review list" sub="Everything waiting for a person, from every review queue you have access to. Simple decisions can be taken here, always with a reason, and are carried out by each dataset’s own rules; everything else opens its own screen."
        actions={<Button loading={busy} onClick={sync}><Icon name="refresh" size={15} />Refresh the list</Button>} />
      <div class="toolbar" style="margin:0; flex-wrap:wrap">
        <Search value={f.q} onInput={(x) => set({ q: x })} placeholder="Search a task" />
        <Select label="Show" value={f.workspace} onChange={(x) => set({ workspace: x })} options={WORKSPACE} all="All tasks" />
        <Select label="Group by" value={f.group} onChange={(x) => set({ group: x || 'dataset' })} options={GROUP_LABEL} all="Dataset" />
        <Select label="Dataset" value={f.dataset} onChange={(x) => set({ dataset: x })} options={Object.fromEntries((d?.options.datasets ?? []).map((x) => [x.id, x.label]))} />
        <Select label="Queue" value={f.queue} onChange={(x) => set({ queue: x })} options={Object.fromEntries((d?.options.queues ?? []).map((x) => [x.id, x.label]))} />
        <Select label="Class" value={f.class} onChange={(x) => set({ class: x })} options={d?.options.classes ?? {}} />
        <Select label="Risk" value={f.risk} onChange={(x) => set({ risk: x })} options={RISK} />
        <Select label="State" value={f.state} onChange={(x) => set({ state: x })} options={{ all: 'All, including resolved', ...STATE }} all="Open (not resolved)" />
      </div>
      {/* Records held by the independent source check of 24 Nov 2026: reason, addresses, proposed corrections, decisions. */}
      {(f.queue === 'publication_held' || hq.get('hold')) && <Held dataset={f.dataset} focus={hq.get('hold')} />}
      {loading && !d ? <div class="card"><Loading /></div> : d && <>
        <section class="card card__pad"><h2 class="nr-h">By {GROUP_LABEL[d.group].toLowerCase()}</h2>
          {!d.groups.length ? <p class="muted" style="margin:0">Nothing is waiting.</p> :
            <div class="row" style="flex-wrap:wrap; gap:8px">{d.groups.map((g) => <button type="button" class="tag" style="cursor:pointer" disabled={!groupFilter}
              onClick={() => groupFilter && set({ [groupFilter]: f[groupFilter] === g.key ? '' : g.key })} aria-pressed={groupFilter ? f[groupFilter] === g.key : undefined}>
              <strong>{label(d.group, g.key)}</strong> · {num(g.tasks)} task{g.tasks === 1 ? '' : 's'}{g.items !== g.tasks ? ` (${num(g.items)} items)` : ''}</button>)}</div>}
          <p class="muted" style="margin:10px 0 0; font-size:12.5px">Mirrored from the queues every 10 minutes{d.last_sync ? `; last ${ago(d.last_sync)}` : ''}. Class A: fully automatable · B: AI-assisted, a person approves · C: a person decides.
            {d.sla && ` Review time: priority 1–2 ${d.sla.urgent} days, 3–5 ${d.sla.normal} days, 6–9 ${d.sla.low} days (Settings → Configuration).`}</p>
        </section>
        {ws?.can_act && sel.length > 0 && <section class="card card__pad row" style="flex-wrap:wrap; gap:8px; align-items:center" aria-label="Batch actions">
          <strong>{sel.length} selected</strong><span class="muted" style="font-size:12.5px">(at most {ws.batch_limit}; batches only for low-risk dismissals, assignment and deferral)</span>
          {batchDecisions.map((a) => <Button size="sm" onClick={() => setAct({ kind: 'decide', ...a })}>{a.label}</Button>)}
          <Button size="sm" onClick={() => setAct({ kind: 'assign' })}>Assign</Button>
          <Button size="sm" onClick={() => setAct({ kind: 'defer' })}>Defer</Button>
          <Button size="sm" variant="ghost" onClick={() => setSel([])}>Clear</Button>
        </section>}
        <div class="card">
          {!d.items.length ? <Empty icon="check" title="No task matches" text="Change the filters, or refresh the list." /> : <>
            <div class="table-wrap" tabIndex={0} role="region" aria-label="Review tasks"><table class="t"><thead><tr>{ws?.can_act && <th><span class="sr">Select</span></th>}<th>Task</th><th>Dataset</th><th>Class</th><th>Priority · risk</th><th>Waiting</th><th>Reviewer</th><th>Checks</th>{ws?.can_act && <th>Decide</th>}</tr></thead>
              <tbody>{d.items.map((t) => <tr>
                {ws?.can_act && <td><input type="checkbox" aria-label={`Select ${t.title}`} checked={sel.includes(t.id)} disabled={t.state === 'resolved' || t.risk === 'high'} title={t.risk === 'high' ? 'High-risk tasks are decided one by one' : undefined} onChange={() => toggle(t.id)} /></td>}
                <td style="max-width:420px"><a href={t.link}><strong>{t.title}</strong></a>{t.item_count > 1 && <span class="tag" style="margin-left:6px">{num(t.item_count)} items</span>}
                  <div class="muted" style="font-size:12.5px">{d.options.kinds[t.kind] ?? t.kind} · {STATE[t.state] ?? t.state} ({t.native_state}){t.reasons?.length ? ` · ${t.reasons.slice(0, 2).join(' · ')}` : ''}</div>
                  {t.deferred && <div style="font-size:12.5px"><span class="pill pill--off">Deferred to {fmtDate(t.deferred_until)}</span> {t.defer_reason}</div>}</td>
                <td style="font-size:13px">{d.options.datasetLabels[t.dataset] ?? t.dataset}</td>
                <td><span class="pill pill--off" title={d.options.classes[t.automation_class]}>{t.automation_class}</span></td>
                <td style="font-size:13px">{t.priority} · {RISK[t.risk]}</td>
                <td style="font-size:13px">{t.opened_at ? ago(t.opened_at) : '—'}{t.overdue && <div><span class="pill pill--new" title={`Review time ended ${fmtDate(t.sla_due_at)}`}>Past review time</span></div>}</td>
                <td style="font-size:13px">{t.ws_assignee_name ?? t.assignee ?? 'unassigned'}</td>
                <td style="font-size:12.5px">{t.authority || t.verification ? <>{VALUE[t.authority] ?? t.authority ?? '—'}<br />{VALUE[t.verification] ?? t.verification ?? '—'}</> : '—'}</td>
                {ws?.can_act && <td style="font-size:13px; white-space:nowrap">{t.state === 'resolved' ? '—' : <div class="row" style="gap:4px; flex-wrap:wrap">
                  {(t.actions ?? []).map((a) => <Button size="sm" title={a.effect} onClick={() => { setSel([t.id]); setAct({ kind: 'decide', ...a }); }}>{a.label}</Button>)}
                  {!(t.actions ?? []).length && <a class="btn btn--ghost btn--sm" href={t.link}>Open to decide</a>}
                  <Button size="sm" variant="ghost" onClick={() => { setSel([t.id]); setAct({ kind: 'assign' }); }}>Assign</Button>
                  <Button size="sm" variant="ghost" onClick={() => { setSel([t.id]); setAct(t.deferred ? { kind: 'defer', end: true } : { kind: 'defer' }); }}>{t.deferred ? 'End deferral' : 'Defer'}</Button>
                </div>}</td>}
              </tr>)}</tbody></table></div>
            <Pager page={d.page} total={d.total} pageSize={d.pageSize} onPage={(page) => { setSel([]); setF({ ...f, page }); }} />
          </>}
        </div>
        {ws?.rule && <p class="muted" style="font-size:12.5px; margin:0">{ws.rule}</p>}
      </>}
      {act && <ActDialog act={act} tasks={chosen.length ? chosen : (d?.items ?? []).filter((t) => sel.includes(t.id))} onClose={() => setAct(null)} onDone={done} />}
    </div>
  );
}
