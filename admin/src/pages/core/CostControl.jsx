// Settings → Cost Control Centre (aipolicy 2.0, brief Part VII 7.8; docs/COST-CONTROLS.md). Three ledgers — A operational
// AI (US$40 a month), B Ask aipolicy (US$3 per paying account, revenue-backed), C the whole platform against the US$70
// base ceiling — with costs by workflow, agent, pillar, provider, model and account, request costs, history, a simple
// forecast (a projection, labelled so), anomalies, CSV export, and the global controls. Live data from the API; the demo
// build shows clearly labelled sample data. Every change asks for a reason and is written to the activity log; nothing
// here can switch AI on or raise a cap above the owner's decisions.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Tabs, Confirm, Field, HowTo, toast, errText, fmtDateTime, saveBlob, Pill } from '../../ui.jsx';

const usd = (n, d = 2) => (n == null ? '—' : `$${Number(n).toFixed(d)}`);
const pct = (n) => (n == null ? '—' : `${Number(n).toFixed(1)} %`);
const LEVEL = { normal: ['ok', 'Normal'], inform: ['info', '50 %: informed'], warn: ['new', '70 %: review scheduled tasks'], stop_nonessential: ['bad', '85 %: nonessential AI stopped'],
  essential_only: ['bad', '95 %: only authorised essential tasks'], hard_stop: ['bad', '100 %: hard stop'] };
const SHARE = { dailyNews: 'Daily news (mode A)', monthlyCycle: 'Monthly cycle (mode B)', newsletter: 'Newsletter', manual: 'Manual tasks (Lab, illustrations, briefings, search)' };
const CONTROL = { operationalOff: 'Switch off all operational AI', dailyNewsOff: 'Switch off daily news generation', askOff: 'Switch off Ask aipolicy',
  requireManualApproval: 'Require manual approval for operational AI', publicSemanticSearch: 'Semantic re-ranking for the public Hub search (an AI call per search)' };

function Bar({ value, max, warn }) {
  const w = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return <div style="height:10px; background:var(--line,#e5e5e5); border-radius:5px; overflow:hidden" role="img" aria-label={`${w.toFixed(0)} % used`}>
    <div style={`height:100%; width:${w}%; background:${w >= (warn ?? 85) ? '#B23B2E' : w >= 70 ? '#C08A2E' : '#2F5D62'}`} /></div>;
}
function Table({ cols, rows, empty = 'Nothing this month.' }) {
  if (!rows?.length) return <p class="muted" style="margin:0">{empty}</p>;
  return <div class="table-wrap"><table class="t"><thead><tr>{cols.map((c) => <th scope="col" style={c.num ? 'text-align:right' : ''}>{c.label}</th>)}</tr></thead>
    <tbody>{rows.map((r) => <tr>{cols.map((c) => <td style={c.num ? 'text-align:right' : ''}>{c.render ? c.render(r) : r[c.key] ?? '—'}</td>)}</tr>)}</tbody></table></div>;
}
const byCols = [{ label: 'Key', key: 'key' }, { label: 'Requests', key: 'requests', num: true }, { label: 'Failed', key: 'failed', num: true }, { label: 'Cost', num: true, render: (r) => usd(r.usd, 4) }];

export default function CostControl() {
  const [period, setPeriod] = useState(new Date().toISOString().slice(0, 7));
  const [tab, setTab] = useState('ledgers');
  const { data: d, loading, reload } = useLoad(`/cost-control?period=${period}`);
  const [pending, setPending] = useState(null);   // { title, method, path, body, text }
  const [busy, setBusy] = useState(false);
  if (loading && !d) return <div class="card"><Loading rows={8} /></div>;
  if (!d) return <div class="card"><Empty title="Could not load the Cost Control Centre" /></div>;
  const s = d.settings, op = d.status.operational, ask = d.ask, pl = d.platform, edit = d.canEdit;
  const change = (title, method, path, body, text) => setPending({ title, method, path, body, text });
  const commit = async (reason) => {
    setBusy(true);
    const r = await api(pending.method, pending.path, { ...pending.body, ...(pending.path.includes('/failures/') ? { note: reason } : { reason }) });
    setBusy(false);
    if (!r.ok) return toast(r.data?.message || errText(r), 'bad');
    toast('Saved and written to the activity log.'); setPending(null); reload();
  };
  const exportCsv = async () => { const r = await api('GET', `/cost-control/export.csv?period=${period}`, undefined, { file: true }); if (!r.ok) return toast(errText(r), 'bad'); saveBlob(r); };

  return (
    <div class="stack">
      <PageHeader title="Cost Control Centre" sub="What AI and the platform cost, against the owner's limits: US$40 a month for operational AI, US$3 per paying account for Ask aipolicy (funded by collected revenue), US$70 a month for the whole platform. Enforced on the server before every AI request."
        actions={<><label class="sr" for="cc-period">Month</label><input id="cc-period" class="input" type="month" value={period} onInput={(e) => e.currentTarget.value && setPeriod(e.currentTarget.value)} style="width:190px" />
          <Button onClick={exportCsv}><Icon name="download" size={15} />CSV</Button><Button onClick={reload}><Icon name="refresh" size={15} />Refresh</Button></>} />
      {d.demo && <p class="notice notice--warn" role="note" style="margin:0"><strong>Sample data</strong>&nbsp;(demo build): invented figures, nothing is live.</p>}
      <HowTo id="cost-control" title="How to read this page">
        <ul>
          <li><b>A. Operational AI</b> is what the platform's own AI work costs (news drafts, the monthly update, the newsletter). It stops by itself before US$40 a month.</li>
          <li><b>B. Ask aipolicy</b> is the chat for subscribers. It is paid only from subscription money actually collected, at most US$3 per paying account; with no paying account it costs nothing.</li>
          <li><b>C. Whole platform</b> adds hosting, e-mail and the domain to A. Enter those monthly amounts under "Fixed costs" so the total is complete.</li>
          <li><b>Reserved</b> means money set aside for an AI request that is still running; it becomes "spent" or is released when the request ends.</li>
        </ul>
      </HowTo>
      {!edit && <p class="muted" style="margin:0">You can read this page. Only a Super Administrator, an Administrator or a Finance Administrator can change financial settings.</p>}
      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'ledgers', label: 'Ledgers' }, { id: 'breakdown', label: 'Costs by…' }, { id: 'ask', label: 'Ask aipolicy' }, { id: 'controls', label: 'Controls & budgets' },
        { id: 'models', label: 'Models & tasks' }, { id: 'fixed', label: 'Fixed costs' }, { id: 'review', label: 'Failures & anomalies', count: (d.failures.filter((f) => !f.reviewed_at).length + d.anomalies.length) || undefined }, { id: 'history', label: 'History' }]} />

      {tab === 'ledgers' && <>
        <section class="card"><div class="card__head"><h2>A. Operational AI</h2><span class={`pill pill--${LEVEL[op.level][0]}`}>{LEVEL[op.level][1]}</span></div><div class="card__body stack">
          <Bar value={op.spentUsd + op.reservedUsd} max={op.capUsd} />
          <dl class="kv"><div><dt>Spent</dt><dd>{usd(op.spentUsd)} of {usd(op.capUsd)} ({pct(op.pct)})</dd></div><div><dt>Reserved now</dt><dd>{usd(op.reservedUsd, 4)} ({op.inFlight} running)</dd></div>
            <div><dt>Safety margin</dt><dd>{usd(op.safetyMarginUsd)}: new requests stop at {usd(op.effectiveCapUsd)}</dd></div><div><dt>Left</dt><dd>{usd(op.remainingUsd)}</dd></div>
            <div><dt>Daily news / monthly update / newsletter</dt><dd>{usd(d.operational.dailyNewsUsd, 4)} / {usd(d.operational.monthlyUpdateUsd, 4)} / {usd(d.operational.newsletterUsd, 4)}</dd></div></dl>
          <Table cols={[{ label: 'Share', render: (r) => SHARE[r.key] ?? r.key }, { label: 'Limit', num: true, render: (r) => usd(r.limitUsd) }, { label: 'Spent', num: true, render: (r) => usd(r.spentUsd, 4) }, { label: 'Left', num: true, render: (r) => usd(r.remainingUsd) }]} rows={d.status.shares ?? d.shares ?? []} />
        </div></section>
        <section class="card"><div class="card__head"><h2>B. Ask aipolicy (separate ledger)</h2></div><div class="card__body stack">
          <Bar value={ask.spentUsd + ask.reservedUsd} max={ask.allocationUsd} />
          <dl class="kv"><div><dt>Spent</dt><dd>{usd(ask.spentUsd, 4)} of the revenue-backed allocation {usd(ask.allocationUsd)}</dd></div><div><dt>Collected revenue</dt><dd>{usd(ask.revenueUsd)} (reserve for fees, taxes and overhead {usd(ask.reserveUsd)})</dd></div>
            <div><dt>Paying accounts</dt><dd>{ask.payingUsers} · at their limit: {ask.usersAtLimit}</dd></div><div><dt>Per account</dt><dd>{usd(ask.perUserUsd)} a month · unused allowances {usd(ask.unusedAllowancesUsd)}</dd></div>
            <div><dt>Cost per request</dt><dd>{usd(ask.costPerRequestUsd, 4)}</dd></div><div><dt>Contribution margin after AI</dt><dd>{usd(ask.contributionMarginUsd)}</dd></div></dl>
        </div></section>
        <section class="card"><div class="card__head"><h2>C. Whole platform (base ceiling)</h2>{pl.overCeiling && <span class="pill pill--bad">Over the ceiling</span>}{!pl.complete && <span class="pill pill--new">Incomplete: amounts not entered</span>}</div><div class="card__body stack">
          <Bar value={pl.totalUsd} max={pl.ceilingUsd} warn={100} />
          <Table cols={[{ label: 'Item', key: 'label' }, { label: 'This month', num: true, render: (r) => usd(r.usd) }]} rows={[...pl.categories.filter((c) => c.usd > 0 || c.key === 'claude_subscription'), { label: 'AI APIs (ledger A)', usd: pl.aiOperationalUsd }, { label: 'Total', usd: pl.totalUsd }, { label: `Ceiling`, usd: pl.ceilingUsd }]} />
          <p class="muted" style="margin:0; font-size:13px">{pl.note} External data budget {usd(pl.externalDataBudgetUsd)} (spent {usd(pl.externalDataActualUsd)}). Ask aipolicy this month, outside the ceiling: {usd(pl.askOutsideCeilingUsd, 4)}.{pl.notEntered?.length ? ` Not entered yet: ${pl.notEntered.join('; ')}.` : ''}</p>
        </div></section>
        <section class="card"><div class="card__head"><h2>Forecast</h2><Pill tone="info">{d.forecast.label}</Pill></div><div class="card__body">
          <p style="margin:0">{d.forecast.operationalUsd == null ? 'A projection is made for the current month only.' : <>Operational AI at this pace: <strong>{usd(d.forecast.operationalUsd)}</strong> by the end of the month; the platform {usd(d.forecast.platformUsd)}.</>}</p>
          <p class="muted" style="margin:6px 0 0; font-size:13px">{d.forecast.method}</p></div></section>
        <section class="card"><div class="card__head"><h2>Provider limits and billing delays</h2></div><div class="card__body"><ul style="margin:0">{s.providerNotes.map((n) => <li>{n}</li>)}</ul></div></section>
      </>}

      {tab === 'breakdown' && <div class="stack">
        {[['Workflow', 'byWorkflow'], ['Agent', 'byAgent'], ['Pillar', 'byPillar'], ['Provider', 'byProvider'], ['Model', 'byModel'], ['Task', 'byTask']].map(([t, k]) =>
          <section class="card"><div class="card__head"><h2>Operational cost by {t.toLowerCase()}</h2></div><div class="card__body"><Table cols={byCols} rows={d.operational[k]} /></div></section>)}
        <section class="card"><div class="card__head"><h2>Recent requests (cost per request)</h2></div><div class="card__body">
          <Table cols={[{ label: 'When', render: (r) => fmtDateTime(r.created_at) }, { label: 'Ledger', key: 'ledger' }, { label: 'Task', key: 'task' }, { label: 'Model', key: 'model' }, { label: 'State', key: 'state' },
            { label: 'Reserved', num: true, render: (r) => usd(r.reserved_usd, 4) }, { label: 'Actual', num: true, render: (r) => usd(r.actual_usd, 4) }]} rows={d.requests} /></div></section>
      </div>}

      {tab === 'ask' && <section class="card"><div class="card__head"><h2>Ask aipolicy by account</h2></div><div class="card__body stack">
        <p class="muted" style="margin:0">Accounts are shown by a short pseudonymous reference. No rollover, no transfer between accounts, no negative balance; a new plan does not reset the month.</p>
        <Table cols={[{ label: 'Account', key: 'account' }, { label: 'Requests', key: 'requests', num: true }, { label: 'AI cost', num: true, render: (r) => usd(r.usd, 4) }, { label: 'Left', num: true, render: (r) => usd(r.remainingUsd) }, { label: '', render: (r) => (r.atLimit ? <span class="pill pill--new">At limit</span> : '') }]} rows={ask.users} />
      </div></section>}

      {tab === 'controls' && <ControlsTab d={d} edit={edit} change={change} />}
      {tab === 'models' && <ModelsTab s={s} edit={edit} change={change} />}

      {tab === 'fixed' && <FixedTab pl={pl} period={period} edit={edit} change={change} cats={s.fixedCategories} />}

      {tab === 'review' && <div class="stack">
        <section class="card"><div class="card__head"><h2>Anomalies</h2></div><div class="card__body">{d.anomalies.length ? <ul style="margin:0">{d.anomalies.map((a) => <li>{a.text}</li>)}</ul> : <p class="muted" style="margin:0">None found this month.</p>}</div></section>
        <section class="card"><div class="card__head"><h2>Failed AI requests to review</h2></div><div class="card__body">
          <p class="muted" style="margin:0 0 8px">A failure is recorded and never retried on a more expensive model. Review it here; the cause may be a source, a prompt or the provider.</p>
          <Table cols={[{ label: 'When', render: (r) => fmtDateTime(r.created_at) }, { label: 'Task', key: 'task' }, { label: 'Model', key: 'model' }, { label: 'Error', key: 'error' }, { label: 'Charged', num: true, render: (r) => usd(r.actual_usd, 4) },
            { label: '', render: (r) => (r.reviewed_at ? <span class="muted">reviewed by {r.reviewed_by}</span> : edit ? <Button size="sm" onClick={() => change('Mark this failure as reviewed', 'POST', `/cost-control/failures/${r.id}/review`, {}, 'What did you find?')}>Reviewed</Button> : null) }]} rows={d.failures} empty="No failed request this month." /></div></section>
      </div>}

      {tab === 'history' && <section class="card"><div class="card__head"><h2>The last twelve months</h2></div><div class="card__body">
        <Table cols={[{ label: 'Month', key: 'period' }, { label: 'Operational AI', num: true, render: (r) => usd(r.operationalUsd) }, { label: 'Ask aipolicy', num: true, render: (r) => usd(r.askUsd) }, { label: 'Fixed costs', num: true, render: (r) => usd(r.fixedUsd) }]} rows={d.history} /></div></section>}

      <Confirm open={!!pending} title={pending?.title ?? ''} busy={busy} onClose={() => setPending(null)} onConfirm={commit} reason reasonMin={3} reasonLabel={pending?.path?.includes('/failures/') ? 'Note (kept with the record)' : 'Reason (kept in the activity log)'}>
        <p style="margin:0">{pending?.text ?? 'This change is enforced on the server and written to the activity log.'}</p></Confirm>
    </div>
  );
}

function ControlsTab({ d, edit, change }) {
  const s = d.settings, b = s.budget;
  const [cap, setCap] = useState(String(s.master.monthlyUsd ?? s.ownerLimits.operationalMonthlyUsd));
  const [margin, setMargin] = useState(String(b.safetyMarginUsd));
  const [perUser, setPerUser] = useState(String(b.ask.perUserUsd));
  const [share, setShare] = useState(String(b.ask.revenueSharePct));
  const [reserve, setReserve] = useState(String(b.ask.reservePct));
  const [shares, setShares] = useState({ ...b.shares });
  const [th, setTh] = useState({ ...b.thresholds });
  const [postpone, setPostpone] = useState(b.controls.monthlyUpdatePostponedUntil ?? '');
  const num = (v) => Number(v);
  return <div class="stack">
    <section class="card"><div class="card__head"><h2>Global switches</h2></div><div class="card__body stack">
      <p class="muted" style="margin:0">Each switch only stops or holds spending; none switches AI on (that is the Super Administrator's “switch AI on” in AI &amp; automation).</p>
      {Object.entries(CONTROL).map(([k, label]) => <div class="row" style="justify-content:space-between; gap:12px"><span>{label}: <strong>{b.controls[k] ? 'on' : 'off'}</strong></span>
        {edit && <Button size="sm" onClick={() => change(`${label}: ${b.controls[k] ? 'off' : 'on'}`, 'PUT', '/cost-control/controls', { [k]: !b.controls[k] })}>{b.controls[k] ? 'Turn off' : 'Turn on'}</Button>}</div>)}
      <div class="row" style="gap:8px; align-items:flex-end"><Field label="Postpone the AI stages of the monthly update until"><input class="input" type="date" value={postpone} onInput={(e) => setPostpone(e.currentTarget.value)} /></Field>
        {edit && <Button size="sm" onClick={() => change(postpone ? `Postpone the monthly update until ${postpone}` : 'Remove the postponement', 'PUT', '/cost-control/controls', { monthlyUpdatePostponedUntil: postpone || null })}>Save</Button>}</div>
    </div></section>
    <section class="card"><div class="card__head"><h2>Budgets</h2></div><div class="card__body stack">
      <div class="row" style="gap:12px; flex-wrap:wrap; align-items:flex-end">
        <Field label={`Operational AI a month (at most $${s.ownerLimits.operationalMonthlyUsd})`}><input class="input" type="number" min="0" max={s.ownerLimits.operationalMonthlyUsd} value={cap} onInput={(e) => setCap(e.currentTarget.value)} style="width:120px" /></Field>
        <Field label="Safety margin ($)"><input class="input" type="number" min="0" value={margin} onInput={(e) => setMargin(e.currentTarget.value)} style="width:100px" /></Field>
        <Field label={`Ask per account ($, at most ${s.ownerLimits.askPerUserUsd})`}><input class="input" type="number" min="0" max={s.ownerLimits.askPerUserUsd} step="0.5" value={perUser} onInput={(e) => setPerUser(e.currentTarget.value)} style="width:100px" /></Field>
        <Field label="AI share of revenue (%)"><input class="input" type="number" min="0" max="100" value={share} onInput={(e) => setShare(e.currentTarget.value)} style="width:100px" /></Field>
        <Field label="Reserve for fees, taxes, overhead (%)"><input class="input" type="number" min="0" max="100" value={reserve} onInput={(e) => setReserve(e.currentTarget.value)} style="width:100px" /></Field>
      </div>
      <div class="row" style="gap:12px; flex-wrap:wrap">{Object.keys(SHARE).map((k) => <Field label={`${SHARE[k]} ($)`}><input class="input" type="number" min="0" value={shares[k]} onInput={(e) => setShares({ ...shares, [k]: e.currentTarget.value })} style="width:100px" /></Field>)}</div>
      <div class="row" style="gap:12px; flex-wrap:wrap">{Object.keys(th).map((k) => <Field label={`Threshold: ${k} (%)`}><input class="input" type="number" min="1" max="100" value={th[k]} onInput={(e) => setTh({ ...th, [k]: e.currentTarget.value })} style="width:90px" /></Field>)}</div>
      {edit && <div><Button variant="primary" onClick={() => change('Change the budgets', 'PUT', '/cost-control/budget', { operationalMonthlyUsd: num(cap), safetyMarginUsd: num(margin), ask: { perUserUsd: num(perUser), revenueSharePct: num(share), reservePct: num(reserve) },
        shares: Object.fromEntries(Object.entries(shares).map(([k, v]) => [k, num(v)])), thresholds: Object.fromEntries(Object.entries(th).map(([k, v]) => [k, num(v)])) }, 'The shares must fit in the operational cap, and the cap, the fixed costs and the external data budget must fit under the base ceiling. Values above the owner\'s decisions are refused.')}>Save budgets</Button></div>}
    </div></section>
    <section class="card"><div class="card__head"><h2>Token and request limits</h2></div><div class="card__body"><LimitsForm s={s} edit={edit} change={change} /></div></section>
  </div>;
}

function LimitsForm({ s, edit, change }) {
  const [v, setV] = useState({ ...s.limits });
  return <div class="stack"><div class="row" style="gap:12px; flex-wrap:wrap">{Object.keys(s.limits).map((k) => <Field label={k} hint={`${s.limitBounds[k][0]}–${s.limitBounds[k][1]}`}>
    <input class="input" type="number" min={s.limitBounds[k][0]} max={s.limitBounds[k][1]} value={v[k]} onInput={(e) => setV({ ...v, [k]: e.currentTarget.value })} style="width:120px" /></Field>)}</div>
    {edit && <div><Button onClick={() => change('Change the limits', 'PUT', '/cost-control/limits', Object.fromEntries(Object.entries(v).map(([k, x]) => [k, Math.floor(Number(x))])))}>Save limits</Button></div>}</div>;
}

function ModelsTab({ s, edit, change }) {
  return <div class="stack">
    <section class="card"><div class="card__head"><h2>Model catalogue</h2></div><div class="card__body stack">
      <p class="muted" style="margin:0">Prices per million tokens, entered from the provider's current price list. A model without a confirmed price, or not available, is never called. A fallback may only be equal or cheaper.</p>
      <Table cols={[{ label: 'Model', key: 'model' }, { label: 'Provider', key: 'provider' }, { label: 'Input', num: true, render: (m) => usd(m.input_usd_per_mtok) }, { label: 'Output', num: true, render: (m) => usd(m.output_usd_per_mtok) },
        { label: 'Price', render: (m) => (m.price_confirmed ? `checked ${m.price_checked_on ?? '—'}` : <span class="pill pill--new">to be confirmed</span>) }, { label: 'Status', render: (m) => `${m.status}${m.available ? '' : ', unavailable'}` },
        { label: 'Fallback', render: (m) => m.fallback_model ?? '—' }, { label: '', render: (m) => (edit ? <ModelEdit m={m} change={change} /> : null) }]} rows={s.models} />
    </div></section>
    <section class="card"><div class="card__head"><h2>Tasks: routing and policy</h2></div><div class="card__body">
      <Table cols={[{ label: 'Task', key: 'task' }, { label: 'Mode', key: 'mode' }, { label: 'Ledger', key: 'ledger' }, { label: 'Agent', key: 'agent' }, { label: 'Model', render: (t) => t.model ?? `routing (${t.complexity})` },
        { label: 'On', render: (t) => (t.enabled ? 'yes' : 'no') }, { label: 'Essential', render: (t) => (t.essential ? (t.essential_authorised ? 'yes, authorised at 95 %' : 'yes') : 'no') },
        { label: '', render: (t) => (edit ? <span class="row" style="gap:4px; flex-wrap:nowrap">
          <Button size="sm" variant="ghost" onClick={() => change(`${t.enabled ? 'Switch off' : 'Switch on'} ${t.task}`, 'PUT', `/cost-control/tasks/${t.task}`, { enabled: !t.enabled })}>{t.enabled ? 'Off' : 'On'}</Button>
          <Button size="sm" variant="ghost" onClick={() => change(`${t.task}: ${t.complexity === 'complex' ? 'routine' : 'complex'}`, 'PUT', `/cost-control/tasks/${t.task}`, { complexity: t.complexity === 'complex' ? 'routine' : 'complex' })}>{t.complexity === 'complex' ? 'Routine' : 'Complex'}</Button>
          {t.essential && <Button size="sm" variant="ghost" onClick={() => change(`${t.essential_authorised ? 'Withdraw' : 'Give'} the 95 % authorisation of ${t.task}`, 'PUT', `/cost-control/tasks/${t.task}`, { essential_authorised: !t.essential_authorised })}>{t.essential_authorised ? 'Unauthorise' : 'Authorise'}</Button>}</span> : null) }]} rows={s.tasks} />
    </div></section>
    <section class="card"><div class="card__head"><h2>Agents</h2></div><div class="card__body">
      <Table cols={[{ label: 'Agent', key: 'agent' }, { label: 'Tasks', render: (a) => a.tasks.join(', ') }, { label: 'On', render: (a) => (a.enabled ? 'yes' : 'no') },
        { label: '', render: (a) => (edit ? <Button size="sm" variant="ghost" onClick={() => change(`${a.enabled ? 'Switch off' : 'Switch on'} the agent ${a.agent}`, 'PUT', `/cost-control/agents/${a.agent}`, { enabled: !a.enabled })}>{a.enabled ? 'Switch off' : 'Switch on'}</Button> : null) }]} rows={s.agents} />
    </div></section>
  </div>;
}

function ModelEdit({ m, change }) {
  const [open, setOpen] = useState(false);
  const [inp, setIn] = useState(m.input_usd_per_mtok ?? '');
  const [out, setOut] = useState(m.output_usd_per_mtok ?? '');
  if (!open) return <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>Prices</Button>;
  const priced = inp !== '' && out !== '';
  return <span class="row" style="gap:4px; flex-wrap:nowrap"><input class="input" aria-label="Input price per million tokens" type="number" min="0" step="0.01" value={inp} onInput={(e) => setIn(e.currentTarget.value)} style="width:80px" />
    <input class="input" aria-label="Output price per million tokens" type="number" min="0" step="0.01" value={out} onInput={(e) => setOut(e.currentTarget.value)} style="width:80px" />
    <Button size="sm" onClick={() => change(`Prices of ${m.model}`, 'PUT', `/cost-control/models/${m.model}`, { provider: m.provider, input_usd_per_mtok: priced ? Number(inp) : null, output_usd_per_mtok: priced ? Number(out) : null,
      cached_usd_per_mtok: m.cached_usd_per_mtok, per_image_usd: m.per_image_usd, context_limit: m.context_limit, max_output_tokens: m.max_output_tokens, capabilities: m.capabilities, available: priced, status: m.status, note: m.note, fallback_model: m.fallback_model },
      'Enter the prices from the provider\'s current price list (US$ per million tokens). Saving them confirms them and makes the model available.')}>Save</Button></span>;
}

function FixedTab({ pl, period, edit, change, cats }) {
  const [cat, setCat] = useState('hosting');
  const [label, setLabel] = useState('');
  const [amount, setAmount] = useState('');
  const [standing, setStanding] = useState(false);
  return <section class="card"><div class="card__head"><h2>Fixed costs of {period}</h2></div><div class="card__body stack">
    <p class="muted" style="margin:0">Standing lines apply every month until changed. A line without an amount has not been entered yet. AI API spending is not entered here: it comes from ledger A.</p>
    <Table cols={[{ label: 'Item', key: 'label' }, { label: 'Category', key: 'category' }, { label: 'Applies', render: (f) => (f.standing ? 'every month' : f.period) }, { label: 'Amount', num: true, render: (f) => (f.amount_usd == null ? <span class="pill pill--new">not entered</span> : usd(f.amount_usd)) },
      { label: '', render: (f) => (edit ? <Button size="sm" variant="ghost" onClick={() => { const v = window.prompt(`Monthly amount for "${f.label}" in US$ (empty = not entered)`, f.amount_usd ?? ''); if (v == null) return; change(`Amount of ${f.label}`, 'PUT', `/cost-control/fixed-costs/${f.id}`, { amount_usd: v.trim() === '' ? null : Number(v) }); }}>Amount</Button> : null) }]} rows={pl.fixed} empty="No fixed cost entered." />
    {edit && <div class="row" style="gap:8px; flex-wrap:wrap; align-items:flex-end">
      <Field label="Category"><select class="input" value={cat} onChange={(e) => setCat(e.currentTarget.value)}>{cats.map((c) => <option value={c.key}>{c.label}</option>)}</select></Field>
      <Field label="Item"><input class="input" value={label} onInput={(e) => setLabel(e.currentTarget.value)} /></Field>
      <Field label="US$ a month"><input class="input" type="number" min="0" step="0.01" value={amount} onInput={(e) => setAmount(e.currentTarget.value)} style="width:110px" /></Field>
      <label class="row" style="gap:6px"><input type="checkbox" checked={standing} onChange={(e) => setStanding(e.currentTarget.checked)} />every month</label>
      <Button disabled={label.trim().length < 2} onClick={() => change(`Enter "${label}"`, 'POST', '/cost-control/fixed-costs', { period: standing ? null : period, category: cat, label: label.trim(), amount_usd: amount === '' ? null : Number(amount) })}>Add</Button></div>}
  </div></section>;
}
