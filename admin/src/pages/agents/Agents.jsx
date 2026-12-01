// Settings → AI agents: the AI Agent Management centre (aipolicy 2.0 Phase 4, WP4.4; brief Part VII 7.5;
// docs/AGENTS-AND-APPROVALS.md). One row per AI task of the registry, read live from GET /admin/api/agents: status,
// mode, model (assigned by name or the routing default), prompt version, cost this month against its share, success
// rate, last run and last error. The detail page (#/agents/<task>) adds recent runs, outputs, errors and the history of
// every change. Switching an agent ON and changing its MODEL are the Super Administrator's, after the cost estimate is
// shown; switching on is impossible while AI is off for the whole platform. Switching off: every Administrator.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Pill, Chips, Confirm, toast, errText, fmtDateTime } from '../../ui.jsx';

const usd = (x, d = 2) => (x == null ? '—' : `$${Number(x).toFixed(d)}`);
const STATUS = { off: ['off', 'Off'], waiting_for_ai_switch: ['work', 'On, waiting for the AI switch'], on: ['ok', 'On'] };
const MODES = [{ id: 'all', label: 'All' }, { id: 'A', label: 'Mode A (daily news)' }, { id: 'B', label: 'Mode B (monthly cycle)' }, { id: 'C', label: 'Mode C (Ask aipolicy)' }, { id: 'manual', label: 'Manual' }];
const StatusPill = ({ s }) => <Pill tone={STATUS[s]?.[0] ?? 'off'}>{STATUS[s]?.[1] ?? s}</Pill>;

function Table({ cols, rows, empty = 'Nothing yet.' }) {
  if (!rows?.length) return <p class="muted" style="margin:0">{empty}</p>;
  return <div class="table-wrap"><table class="t"><thead><tr>{cols.map((c) => <th scope="col" style={c.num ? 'text-align:right' : ''}>{c.label}</th>)}</tr></thead>
    <tbody>{rows.map((r) => <tr>{cols.map((c) => <td style={c.num ? 'text-align:right' : ''}>{c.render ? c.render(r) : r[c.key] ?? '—'}</td>)}</tr>)}</tbody></table></div>;
}

function AiNotice({ ai, demo }) {
  return <>
    {demo && <div class="notice notice--warn" role="note"><Icon name="alert" size={18} />Sample data (demo build): invented agents, runs and costs. Nothing is live and nothing is saved.</div>}
    {ai?.paused ? <div class="notice notice--info" role="status"><Icon name="info" size={18} /><span>AI is <strong>off</strong> for the whole platform: no agent runs, and no agent can be switched on until the owner switches AI on (<a href={ai.where ?? '#/cost-control'}>Cost Control Centre</a>).</span></div>
      : ai && <div class="notice notice--ok" role="status"><Icon name="check" size={18} />AI is on. Each agent still passes the cost ledgers and its own limits.</div>}
  </>;
}

export default function Agents({ task }) {
  return task ? <AgentDetail key={task} task={task} /> : <AgentList />;
}

function AgentList() {
  const { data, loading } = useLoad('/agents');
  const [mode, setMode] = useState('all');
  if (loading && !data) return <div class="card"><Loading /></div>;
  if (!data) return <div class="card"><Empty icon="alert" title="Could not load the agents" text="Try again in a moment." /></div>;
  const rows = data.agents.filter((a) => mode === 'all' || a.mode === mode);
  return (
    <div class="stack">
      <PageHeader title="AI agents" sub="Every AI agent of the platform, one row per task: what it does, when it runs, which model it uses, what it cost this month and how often it succeeds. Read live from the task registry and the cost ledgers." />
      <AiNotice ai={data.ai} demo={data.demo} />
      <section class="card card__pad">
        <div class="grid grid--4" style="gap:12px">
          <div class="stat"><strong>{data.counts.total}</strong><span>agents registered</span></div>
          <div class="stat"><strong>{data.counts.on}</strong><span>switched on (they run only when AI is on)</span></div>
          <div class="stat"><strong>{usd(data.ai.spentUsd)}</strong><span>operational AI this month, of {usd(data.ai.capUsd, 0)}</span></div>
          <div class="stat"><strong class={data.counts.failing ? 'is-red' : ''}>{data.counts.failing}</strong><span>with failed runs this month</span></div>
        </div>
        {data.cycle && <p class="muted" style="margin:12px 0 0">{data.cycle.open ? <>Monthly cycle #{data.cycle.id} ({data.cycle.period}) is running; its AI window is {String(data.cycle.ai_state).replace(/_/g, ' ')}. </> : 'No monthly cycle is running: Mode B agents do not run between cycles. '}
          <a href={data.cycle.link}>Monthly cycle</a> · <a href={data.schedules_link ?? '#/automation/schedules'}>Schedules & modes</a></p>}
      </section>
      <Chips label="Mode" value={mode} onChange={setMode} items={MODES.map((m) => ({ ...m, count: m.id === 'all' ? data.agents.length : data.agents.filter((a) => a.mode === m.id).length }))} />
      <section class="card card__pad">
        <Table rows={rows} empty="No agent in this mode." cols={[
          { label: 'Agent', render: (a) => <><a href={`#/agents/${encodeURIComponent(a.task)}`}><strong>{a.label}</strong></a><div class="muted" style="font-size:12px">{a.task}{a.agent ? ` · ${a.agent.replace(/_/g, ' ')}` : ''}</div></> },
          { label: 'Mode', render: (a) => <span title={a.mode_label}>{a.mode}</span> },
          { label: 'Status', render: (a) => <StatusPill s={a.status} /> },
          { label: 'Model', render: (a) => <span title={a.model.label}>{a.model.model ?? '—'}{a.model.source === 'assigned' ? ' (assigned)' : ''}</span> },
          { label: 'Prompt', render: (a) => (a.prompt ? <span title={`${a.prompt.name} (${a.prompt.source})`}>{a.prompt.version ?? '—'}</span> : '—') },
          { label: 'This month', num: true, render: (a) => <>{usd(a.cost.monthUsd, 4)}{a.cost.share && <div class="muted" style="font-size:12px">share {usd(a.cost.share.spentUsd)} of {usd(a.cost.share.limitUsd, 0)}</div>}</> },
          { label: 'Success', num: true, render: (a) => (a.successRate == null ? '—' : `${a.successRate} %`) },
          { label: 'Last run', render: (a) => (a.lastRun ? fmtDateTime(a.lastRun.at) : 'never') },
          { label: 'Last error', render: (a) => (a.lastError ? <span title={a.lastError.error} style="color:var(--red)">{fmtDateTime(a.lastError.at)}</span> : '—') },
        ]} />
      </section>
      <section class="card card__pad"><h2 class="nr-h">Rules</h2><ul style="margin:0">{data.rules.map((r) => <li>{r}</li>)}</ul></section>
    </div>
  );
}

function EstimateBox({ e }) {
  if (!e) return null;
  return <div class={`notice ${e.withinBudget === false ? 'notice--red' : 'notice--info'}`} role="status"><Icon name="info" size={18} /><div>
    <strong>Cost estimate{e.model ? ` with ${e.model}` : ''}</strong>
    {e.priced ? <p style="margin:4px 0 0">{usd(e.perRunUsd, 4)} per run × {e.runsPerMonth} runs a month ({e.basis.runs === 'history' ? 'last 30 days' : 'assumption'}) = <strong>{usd(e.monthlyUsd)}</strong> a month.
      Tokens per run: {e.basis.inputTokens} in, {e.basis.outputTokens} out ({e.basis.tokens === 'history' ? 'average of the last 90 days' : 'assumption'}).
      {e.share && <> Share “{e.share.key}”: {usd(e.share.remainingUsd)} left of {usd(e.share.limitUsd, 0)}.</>} Operational budget left this month: {usd(e.operational.remainingUsd)}.
      {e.withinBudget === false && <strong> It does not fit the budget: switching on is refused.</strong>}</p> : null}
    <p class="muted" style="margin:4px 0 0; font-size:12.5px">{e.note}</p></div></div>;
}

function AgentDetail({ task }) {
  const { data, loading, reload } = useLoad(`/agents/${encodeURIComponent(task)}`);
  const [dialog, setDialog] = useState(null);   // { kind: 'on'|'off'|'model', model?, estimate? }
  const [model, setModel] = useState('');
  const [busy, setBusy] = useState(false);
  if (loading && !data) return <div class="card"><Loading /></div>;
  if (!data?.agent) return <div class="card"><Empty icon="search" title="Agent not found" text="It is not in the task registry." /></div>;
  const a = data.agent;
  const send = async (body, reason) => {
    setBusy(true);
    const r = await api('PUT', `/agents/${encodeURIComponent(task)}`, { ...body, reason });
    setBusy(false);
    if (r.status === 409 && r.data?.error === 'confirm_estimate') { setDialog((d) => ({ ...d, estimate: r.data.estimate, reason })); return; }
    if (!r.ok) { toast(r.data?.message ?? errText(r), 'bad'); if (r.data?.estimate) setDialog((d) => ({ ...d, estimate: r.data.estimate })); return; }
    toast('Saved'); setDialog(null); reload();
  };
  const prepare = async (kind, m) => {
    // The estimate is shown before anything is changed.
    const q = kind === 'model' ? `?model=${encodeURIComponent(m)}` : '';
    const r = await api('GET', `/agents/${encodeURIComponent(task)}/estimate${q}`);
    setDialog({ kind, model: m, estimate: r.ok ? r.data : null });
  };
  const usableModels = (data.models ?? []).filter((m) => m.usable);
  return (
    <div class="stack">
      <PageHeader title={a.label} back={{ href: '#/agents', label: 'AI agents' }} sub={a.purpose ?? a.task} />
      <AiNotice ai={data.ai} demo={data.demo} />
      <div class="grid grid--2">
        <section class="card card__pad"><h2 class="nr-h">The agent</h2><dl class="kv">
          <div><dt>Task</dt><dd><code>{a.task}</code></dd></div>
          <div><dt>Status</dt><dd><StatusPill s={a.status} /></dd></div>
          <div><dt>Mode</dt><dd>{a.mode_label}</dd></div>
          <div><dt>Schedule</dt><dd>{a.schedule ?? '—'}{a.frequency && <div class="muted" style="font-size:12px">Frequency: {a.frequency.value}{a.frequency.source === 'default' ? ' (default of its mode)' : ''} · <a href="#/automation/schedules">Schedules & modes</a></div>}</dd></div>
          <div><dt>Module</dt><dd>{a.module}{a.pillar ? ` · pillar ${a.pillar}` : ''}{a.agent ? ` · logical agent: ${a.agent.replace(/_/g, ' ')}` : ''}</dd></div>
          <div><dt>Model</dt><dd>{a.model.label}<div class="muted" style="font-size:12px">{a.complexity === 'complex' ? 'Marked complex' : 'Routine'}; never changed automatically.</div></dd></div>
          <div><dt>Prompt</dt><dd>{a.prompt ? `${a.prompt.name} · ${a.prompt.version ?? '—'} (${a.prompt.source === 'admin' ? 'edited in the admin' : 'file'})` : 'No prompt of its own'}</dd></div>
          <div><dt>Ledger</dt><dd>{a.ledger === 'ask' ? 'Ask aipolicy (revenue-funded)' : 'Operational'}{a.cost.share ? ` · share ${a.cost.share.key}` : ''}</dd></div>
          <div><dt>Limits</dt><dd>{[a.limits.max_output_tokens && `${a.limits.max_output_tokens} output tokens`, a.limits.daily_usd != null && `${usd(a.limits.daily_usd)} a day`, a.limits.monthly_usd != null && `${usd(a.limits.monthly_usd)} a month`, a.limits.max_calls_per_day != null && `${a.limits.max_calls_per_day} calls a day`].filter(Boolean).join(' · ') || 'none of its own (the ledgers apply)'}</dd></div>
        </dl></section>
        <section class="card card__pad"><h2 class="nr-h">This month</h2>
          <div class="grid grid--2" style="gap:12px">
            <div class="stat"><strong>{usd(a.cost.monthUsd, 4)}</strong><span>cost</span></div>
            <div class="stat"><strong>{a.runs.runs}</strong><span>runs ({a.runs.failed} failed)</span></div>
            <div class="stat"><strong>{a.successRate == null ? '—' : `${a.successRate} %`}</strong><span>success, last 90 days</span></div>
            <div class="stat"><strong>{a.lastRun ? fmtDateTime(a.lastRun.at) : 'never'}</strong><span>last run</span></div>
          </div>
          {a.lastError && <p style="margin:12px 0 0; color:var(--red)">Last error {fmtDateTime(a.lastError.at)}: {a.lastError.error}</p>}
          <h3 class="nr-h" style="margin-top:16px">Change</h3>
          <div class="toolbar" style="margin:0; flex-wrap:wrap">
            {a.enabled ? <Button variant="secondary" disabled={!data.can.switch_off} onClick={() => setDialog({ kind: 'off' })}>Switch off</Button>
              : <Button variant="primary" disabled={!data.can.switch_on} onClick={() => prepare('on')} title={data.ai.paused ? 'AI is off for the whole platform' : !data.can.manage ? 'Super Administrator only' : ''}>Switch on…</Button>}
          </div>
          {!a.enabled && <p class="muted" style="margin:6px 0 0; font-size:12.5px">{data.ai.paused ? 'Switching on is not possible while AI is off for the whole platform.' : !data.can.manage ? 'Only a Super Administrator switches an agent on.' : 'The cost estimate is shown before the agent is switched on.'}</p>}
          {data.can.manage ? <div class="toolbar" style="margin:10px 0 0; flex-wrap:wrap">
            <label class="sr" for="agent-model">Model</label>
            <select id="agent-model" class="input" style="max-width:260px" value={model} onChange={(e) => setModel(e.currentTarget.value)}>
              <option value="">Choose a model…</option>
              {a.assigned_model && <option value="__routing">Back to the routing default</option>}
              {usableModels.map((m) => <option value={m.model}>{m.model} ({m.provider})</option>)}
            </select>
            <Button disabled={!model} onClick={() => (model === '__routing' ? setDialog({ kind: 'model', model: null }) : prepare('model', model))}>Change model…</Button>
          </div> : <p class="muted" style="margin:10px 0 0; font-size:12.5px">Model changes: Super Administrator only.</p>}
          {data.can.manage && !usableModels.length && <p class="muted" style="margin:6px 0 0; font-size:12.5px">No model of the catalogue has a confirmed price yet: enter prices in the Cost Control Centre first.</p>}
        </section>
      </div>
      <section class="card card__pad"><h2 class="nr-h">Cost estimate with its current model</h2><EstimateBox e={data.estimate} /></section>
      {data.daily_runs && <section class="card card__pad"><h2 class="nr-h">Daily news runs</h2>
        <Table rows={data.daily_runs} empty="No daily window has run yet." cols={[{ label: 'Day', key: 'day' }, { label: 'Status', key: 'status' }, { label: 'Articles', num: true, render: (d) => `${d.produced} of ${d.target}${d.held ? ` (+${d.held} held)` : ''}` },
          { label: 'Shortfall', render: (d) => (d.shortfall?.length ? <span title={d.reason ?? ''}>{d.shortfall.join(', ').replace(/_/g, ' ')}</span> : '—') }, { label: 'AI calls', num: true, key: 'ai_calls' }, { label: 'Cost', num: true, render: (d) => usd(d.cost_usd, 4) }]} />
        <p class="muted" style="margin:8px 0 0; font-size:12.5px">One window a day, up to five articles, each waiting for an editor. <a href={data.daily_runs_link}>Daily runs</a></p></section>}
      <section class="card card__pad"><h2 class="nr-h">Recent runs</h2>
        <Table rows={data.runs} empty="No run recorded (AI is off, or the agent has not run)." cols={[{ label: 'When', render: (r) => fmtDateTime(r.at) }, { label: 'Model', key: 'model' }, { label: 'Result', render: (r) => (r.ok ? <Pill tone="ok">ok</Pill> : <Pill tone="bad">failed</Pill>) },
          { label: 'Tokens', num: true, render: (r) => `${r.input_tokens} / ${r.output_tokens}` }, { label: 'Cost', num: true, render: (r) => usd(r.cost_usd, 5) }, { label: 'Prompt', key: 'prompt_version' }, { label: 'Error', render: (r) => r.error ?? '—' }]} /></section>
      <section class="card card__pad"><h2 class="nr-h">Recent outputs</h2>
        <Table rows={data.outputs} empty="No output recorded. AI outputs are kept apart from the records and decided by a person." cols={[{ label: 'When', render: (r) => fmtDateTime(r.created_at) }, { label: 'About', render: (r) => [r.dataset, r.subject_type, r.subject_id, r.field].filter(Boolean).join(' · ') || '—' },
          { label: 'State', render: (r) => <Pill tone={r.state === 'accepted' ? 'ok' : r.state === 'rejected' ? 'bad' : 'work'}>{r.state}</Pill> }, { label: 'Decided by', render: (r) => r.decided_by ?? '—' }, { label: 'Cost', num: true, render: (r) => usd(r.cost_usd, 5) }]} />
        <p class="muted" style="margin:8px 0 0; font-size:12.5px">Outputs waiting for a person are also in the <a href="#/update-approvals">Update Approval Centre</a>.</p></section>
      <section class="card card__pad"><h2 class="nr-h">Errors (cost ledger)</h2>
        <Table rows={data.errors} empty="No failed request." cols={[{ label: 'When', render: (r) => fmtDateTime(r.created_at) }, { label: 'Model', key: 'model' }, { label: 'Error', key: 'error' }, { label: 'Charged', num: true, render: (r) => usd(r.actual_usd ?? r.reserved_usd, 5) }, { label: 'Reviewed', render: (r) => r.reviewed_by ?? '—' }]} /></section>
      <section class="card card__pad"><h2 class="nr-h">History of changes</h2>
        <Table rows={data.history} empty="No change recorded." cols={[{ label: 'When', render: (r) => fmtDateTime(r.changed_at) }, { label: 'By', key: 'changed_by' }, { label: 'Change', render: (r) => <code style="font-size:12px">{JSON.stringify(r.previous)} → {JSON.stringify(r.next)}</code> }, { label: 'Reason', key: 'reason' }]} /></section>

      <Confirm open={dialog?.kind === 'off'} title="Switch this agent off?" confirmLabel="Switch off" busy={busy} reason reasonMin={3} onClose={() => setDialog(null)} onConfirm={(reason) => send({ enabled: false }, reason)}>
        <p style="margin:0">{a.label} will not run until it is switched on again. Other agents are not affected.</p>
      </Confirm>
      <Confirm open={dialog?.kind === 'on'} title="Switch this agent on?" confirmLabel="Confirm: switch on" busy={busy} reason reasonMin={3} onClose={() => setDialog(null)} onConfirm={(reason) => send({ enabled: true, confirm: true }, reason)}>
        <EstimateBox e={dialog?.estimate} />
        <p style="margin:0">It runs only when AI is on, inside its mode ({a.mode_label}), and every request still passes the cost ledgers.</p>
      </Confirm>
      <Confirm open={dialog?.kind === 'model'} title={dialog?.model ? `Use ${dialog.model} for this agent?` : 'Back to the routing default?'} confirmLabel="Confirm the model" busy={busy} reason reasonMin={3} onClose={() => setDialog(null)} onConfirm={(reason) => send({ model: dialog.model, confirm: true }, reason)}>
        <EstimateBox e={dialog?.estimate} />
        <p style="margin:0">The model is used from the next request. It is never changed automatically, and a failed request is never retried on a more expensive model.</p>
      </Confirm>
    </div>
  );
}
