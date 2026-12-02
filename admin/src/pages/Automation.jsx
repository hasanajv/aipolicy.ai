import { useState, useMemo } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Search, Icon, Dialog, Confirm, Field, fmtDateTime, ago, toast, errText } from '../ui.jsx';

// AI & automation (admins): which AI models are set up, what they are used for, the prompts they follow,
// the schedule, and whether each source is being read.
const HEALTH = { ok: ['ok', 'Working'], unverified: ['work', 'Not yet checked'], failing: ['off', 'Failing'], off: ['off', 'Switched off'] };
const TASK = { 'news.assess': 'News assessment', 'news.write': 'News articles', 'news.verify': 'News second review', 'news.daily': 'Daily Briefing', 'news.draft': 'News desk drafts (before v2)', 'policy.extract': 'Country database proposals', 'briefing.draft': 'Earlier briefing drafts (retired)' };
const n = (x) => (x ?? 0).toLocaleString('en-GB');
const statsText = (s) => (!s ? '' : Object.entries(s).filter(([, v]) => typeof v !== 'object').slice(0, 5).map(([k, v]) => `${k.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').toLowerCase()}: ${v}`).join(' · '));

function Jobs({ jobs, reload }) {
  const [busy, setBusy] = useState('');
  const pause = async (j) => { const r = await api('PUT', `/automation/jobs/${j.name}`, { paused: !j.paused }); if (!r.ok) return toast(errText(r), 'bad'); toast(j.paused ? 'Resumed' : 'Paused'); reload(); };
  const run = async (j) => { setBusy(j.name); const r = await api('POST', `/automation/jobs/${j.name}/run`); setBusy(''); if (!r.ok) return toast(errText(r), 'bad'); toast('Started. Refresh in a minute to see the result.'); setTimeout(reload, 4000); };
  return (
    <div class="table-wrap" tabIndex={0} role="region" aria-label="Scheduled jobs">
      <table class="t"><thead><tr><th>Job</th><th>Schedule</th><th>Last run</th><th><span class="sr">Actions</span></th></tr></thead>
        <tbody>{jobs.map((j) => <tr>
          <td><strong>{j.label}</strong>{j.paused && <> <span class="pill pill--off">Paused</span></>}</td>
          <td>{j.schedule}</td>
          <td>{!j.last ? <span class="muted">Not run yet</span> : <>
            <span class={`pill pill--${j.last.ok === false ? 'off' : j.last.ok ? 'ok' : 'work'}`}>{j.last.ok === false ? 'Failed' : j.last.ok ? 'Finished' : 'Running'}</span> {ago(j.last.started_at)}
            <div class="muted" style="font-size:12.5px">{j.last.error || statsText(j.last.stats)}</div></>}</td>
          <td><div class="row" style="gap:6px; flex-wrap:nowrap"><Button size="sm" loading={busy === j.name} onClick={() => run(j)}>Run now</Button><Button size="sm" variant="ghost" onClick={() => pause(j)}>{j.paused ? 'Resume' : 'Pause'}</Button></div></td>
        </tr>)}</tbody></table>
    </div>
  );
}

function Sources({ sources, reload }) {
  const [q, setQ] = useState('');
  const [region, setRegion] = useState('');
  const [health, setHealth] = useState('');
  const rows = useMemo(() => sources.filter((s) => (!region || s.region === region) && (!health || s.health === health) && (!q || (s.name + ' ' + (s.country || '') + ' ' + (s.category || '')).toLowerCase().includes(q.toLowerCase()))), [sources, q, region, health]);
  const toggle = async (s) => { const r = await api('PUT', `/automation/sources/${s.id}`, { active: !s.active }); if (!r.ok) return toast(errText(r), 'bad'); toast(s.active ? 'Switched off' : 'Switched on'); reload(); };
  const regions = [...new Set(sources.map((s) => s.region).filter(Boolean))].sort();
  return <>
    <div class="toolbar">
      <Search value={q} onInput={setQ} placeholder="Source, country or kind" />
      <select class="select" style="width:auto" aria-label="Region" value={region} onChange={(e) => setRegion(e.currentTarget.value)}><option value="">All regions</option>{regions.map((r) => <option>{r}</option>)}</select>
      <div class="chips" role="group" aria-label="Health">{[['', 'All'], ...Object.entries(HEALTH).map(([k, v]) => [k, v[1]])].map(([v, l]) => <button type="button" class="chip" aria-pressed={health === v} onClick={() => setHealth(v)}>{l} {v && `(${sources.filter((s) => s.health === v).length})`}</button>)}</div>
    </div>
    <div class="table-wrap" tabIndex={0} role="region" aria-label="Sources — scroll sideways for more">
      <table class="t"><thead><tr><th>Source</th><th>Kind</th><th>Country</th><th>Tier</th><th>Health</th><th>Items (7 days)</th><th><span class="sr">Actions</span></th></tr></thead>
        <tbody>{rows.map((s) => <tr>
          <td><a href={s.homepage} target="_blank" rel="noopener noreferrer"><strong>{s.name}</strong></a><div class="muted" style="font-size:12.5px">{s.purpose === 'both' ? 'News and policy' : s.purpose === 'policy' ? 'Policy database' : 'News'}{s.discover && !s.feed_url ? ' · finds its feed automatically' : ''}</div></td>
          <td>{s.category}</td><td>{s.country || '—'}</td><td>{s.tier}</td>
          <td><span class={`pill pill--${HEALTH[s.health][0]}`}>{HEALTH[s.health][1]}</span>{s.last_error && <div class="muted" style="font-size:12.5px">{s.last_error.slice(0, 80)}</div>}{s.last_fetched_at && <div class="muted" style="font-size:12.5px">{ago(s.last_fetched_at)}</div>}</td>
          <td>{s.items_7d}</td>
          <td><Button size="sm" variant="ghost" onClick={() => toggle(s)}>{s.active ? 'Switch off' : 'Switch on'}</Button></td>
        </tr>)}</tbody></table>
    </div>
  </>;
}

export default function Automation() {
  const { data, loading, reload } = useLoad('/automation');
  const [tab, setTab] = useState('overview');
  if (loading && !data) return <div class="card"><Loading /></div>;
  if (!data) return <div class="card"><Empty title="Could not load" /></div>;
  const configured = data.ai.providers.filter((p) => p.configured);
  return <>
    <PageHeader title="AI & automation" sub="The models that draft, the prompts they follow, the schedule, and every source. AI drafts; people decide what is published or sent." />
    <div class="tabs" role="tablist">{[['overview', 'Overview'], ['sources', `Sources (${data.sources.length})`], ['prompts', 'Prompts']].map(([id, l]) => <button type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{l}</button>)}</div>
    {tab === 'overview' && <div class="stack">
      {data.control && <AiControl control={data.control} reload={reload} />}
      <div class="grid grid--4">
        <a class="card card__pad stat" href="#/aipolicy-news/articles?status=awaiting_verification"><span>Articles awaiting review</span><strong>{data.queues.stories_waiting}</strong></a>
        <a class="card card__pad stat" href="#/hub/verify"><span>Policy proposals waiting</span><strong>{data.queues.policy_waiting}</strong></a>
        <a class="card card__pad stat" href="#/newsletter"><span>Editions waiting</span><strong>{data.queues.editions_waiting ?? data.queues.briefings_waiting}</strong></a>
        <div class="card card__pad stat"><span>Selected, not yet written</span><strong>{data.queues.stories_undrafted}</strong></div>
      </div>
      <div class="card">
        <div class="card__head"><h2>AI models</h2></div>
        <div class="card__pad stack">
          {!configured.length && <div class="notice notice--warn"><Icon name="alert" size={18} /><span>No AI model is configured. Collection still runs; drafting waits. Set <code>OPENAI_API_KEY</code> and <code>OPENAI_MODEL</code>, and <code>ANTHROPIC_API_KEY</code> for the fallback, in the server’s environment.</span></div>}
          <ol style="margin:0; padding-left:20px" class="stack">{data.ai.providers.map((p, i) => <li><strong>{p.name === 'openai' ? 'OpenAI' : p.name === 'anthropic' ? 'Anthropic Claude' : p.name}</strong> · {p.model || 'no model set'} · {p.configured ? <span class="pill pill--ok">Ready</span> : <span class="pill pill--off">Not configured</span>}<div class="muted" style="font-size:13px">{i === 0 ? 'Tried first.' : 'Used if the one above fails, times out or declines.'}</div></li>)}</ol>
          <p class="muted" style="margin:0; font-size:13px">Every answer must match a fixed structure, and is then checked against the source text: quotes must appear word for word, numbers must appear in a source, citations must exist. What fails is removed or flagged for you.</p>
        </div>
      </div>
      <div class="card">
        <div class="card__head"><h2>Schedule</h2><a class="btn btn--ghost btn--sm" href="#/jobs">Automation centre: runs, failures, dead letter <Icon name="go" size={16} /></a></div>
        <Jobs jobs={data.jobs} reload={reload} />
      </div>
      <div class="card">
        <div class="card__head"><h2>Use in the last 30 days</h2></div>
        {!data.usage.length ? <div class="card__pad muted">No AI calls yet.</div> :
          <div class="table-wrap" tabIndex={0} role="region" aria-label="AI usage">
            <table class="t"><thead><tr><th>Task</th><th>Model</th><th>Calls</th><th>Failed</th><th>Tokens in</th><th>Tokens out</th><th>Average time</th></tr></thead>
              <tbody>{data.usage.map((u) => <tr><td>{TASK[u.task] || u.task}</td><td>{u.provider} · {u.model || '—'}</td><td>{n(u.calls)}</td><td>{n(u.failed)}</td><td>{n(u.input_tokens)}</td><td>{n(u.output_tokens)}</td><td>{(u.avg_ms / 1000).toFixed(1)} s</td></tr>)}</tbody></table>
          </div>}
        {!!data.recentErrors.length && <div class="card__pad"><details><summary>Recent errors ({data.recentErrors.length})</summary><ul style="padding-left:18px">{data.recentErrors.map((e) => <li><strong>{TASK[e.task] || e.task}</strong> · {e.provider} · {fmtDateTime(e.at)}<div class="muted" style="font-size:13px">{e.error}</div></li>)}</ul></details></div>}
      </div>
    </div>}
    {tab === 'sources' && <div class="card card__pad stack">
      <p class="muted" style="margin:0">Curated official, press, company and research sources on every continent, plus a daily discovery search for each of {data.countrySearches?.n ?? 0} countries ({data.countrySearches?.ok ?? 0} answered on their last run). robots.txt is honoured; article text is kept 30 days for drafting, then deleted.</p>
      <Sources sources={data.sources} reload={reload} />
    </div>}
    {tab === 'prompts' && <div class="stack">
      <p class="muted" style="margin:0">The instructions each model follows. They live in the code (<code>api/prompts/</code>), so every change is reviewed and versioned. The version is recorded on every draft.</p>
      {data.prompts.map((p) => <details class="card card__pad"><summary><strong>{p.name}</strong> <span class="muted">· version {p.version} · {n(p.words)} words</span></summary><pre style="white-space:pre-wrap; font-size:13px; margin:12px 0 0">{p.text}</pre></details>)}
    </div>}
  </>;
}

/** The owner's master switch for AI spending: pause everything, or set a daily and a monthly ceiling for all AI use. */
function AiControl({ control, reload }) {
  const [limit, setLimit] = useState(control.dailyUsd == null ? '' : String(control.dailyUsd));
  const [month, setMonth] = useState(control.monthlyUsd == null ? '' : String(control.monthlyUsd));
  const [ask, setAsk] = useState(control.askPerDay == null ? '' : String(control.askPerDay));
  const [busy, setBusy] = useState(false);
  // Switching AI on and pausing it each open a dialog that says what will happen (admin UX review, 2 Dec 2026: switching
  // on used the browser's prompt box, and pausing happened on one click). Switching on still needs the owner's exact
  // words, typed (Super Administrator only; the server checks both).
  const [dlg, setDlg] = useState(null);   // 'on' | 'pause' | null
  const [typed, setTyped] = useState('');
  const save = async (next, what) => {
    setBusy(true);
    const r = await api('PUT', '/automation/ai-control', next);
    setBusy(false);
    if (!r.ok) return toast(r.data?.error === 'confirmation_required' ? 'Type the words exactly: switch AI on' : r.data?.message || 'Could not save', 'bad');
    setDlg(null); setTyped('');
    toast(what === 'limits' ? 'Limits saved. They apply from the next AI request.' : next.paused ? 'AI is paused. Nothing will be spent.' : 'AI is on, within the limits shown.');
    reload();
  };
  const dailyUsd = limit.trim() === '' ? null : Math.max(0, Number(limit) || 0);
  const monthlyUsd = month.trim() === '' ? null : Math.max(0, Number(month) || 0);
  const askPerDay = ask.trim() === '' ? null : Math.max(0, Math.floor(Number(ask) || 0));
  const limits = { dailyUsd, monthlyUsd, askPerDay };
  return (
    <section class="card" style={`border-left:4px solid ${control.paused ? '#B23B2E' : '#2F5D62'}`}>
      <div class="card__head"><h2>{control.paused ? 'AI is paused: nothing is being spent' : 'AI is on'}</h2>
        <Button variant={control.paused ? 'primary' : 'danger'} disabled={busy} onClick={() => { setTyped(''); setDlg(control.paused ? 'on' : 'pause'); }}>{control.paused ? 'Switch AI on…' : 'Pause all AI…'}</Button></div>
      <div class="card__body stack">
        <p class="muted" style="margin:0">{control.paused
          ? 'While paused, no AI call is made anywhere, so there is no AI cost. The website, app, bias reports, experiments and the Intelligence Hub keep working, and sources are still read. What needs AI waits: news articles are not written, new Hub documents are not processed, and source checks use text matching only.'
          : 'AI writes news drafts, reads new Hub documents and checks sources. People still decide what is published.'}</p>
        <div style="display:flex; gap:12px; align-items:flex-end; flex-wrap:wrap">
          <label class="field" style="margin:0"><span>Daily limit for all AI, in US dollars</span>
            <input class="input" type="number" inputMode="decimal" min="0" max="1000" step="0.5" value={limit} onInput={(e) => setLimit(e.currentTarget.value)} placeholder="no limit" style="width:140px" /></label>
          <label class="field" style="margin:0"><span>Monthly limit for operational AI, in US dollars (at most 40)</span>
            <input class="input" type="number" inputMode="decimal" min="0" max="40" step="1" value={month} onInput={(e) => setMonth(e.currentTarget.value)} placeholder="40" style="width:140px" /></label>
          <label class="field" style="margin:0"><span>Ask questions per day (all visitors)</span>
            <input class="input" type="number" inputMode="numeric" min="0" max="100000" step="1" value={ask} onInput={(e) => setAsk(e.currentTarget.value)} placeholder={`server default (${control.askPerDayDefault ?? 300})`} style="width:210px" /></label>
          <Button variant="secondary" disabled={busy} onClick={() => save({ paused: control.paused, ...limits }, 'limits')}>Save limits</Button>
        </div>
        <Dialog open={dlg === 'on'} title="Switch AI on?" onClose={() => setDlg(null)}
          footer={<><Button variant="ghost" onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" loading={busy} disabled={typed.trim() !== 'switch AI on'} onClick={() => save({ paused: false, ...limits, confirm: typed.trim() })}>Switch AI on</Button></>}>
          <p style="margin:0">From now on AI may draft news articles, read new Hub documents and help check sources. AI costs money, within these limits:</p>
          <ul style="margin:0; padding-left:18px"><li>at most {limits.dailyUsd != null ? `US$${limits.dailyUsd} a day` : 'no daily limit'}</li><li>at most US${limits.monthlyUsd ?? 40} a month for operational AI</li></ul>
          <p class="muted" style="margin:0">People still decide what is published. You can pause AI again at any time. Only a Super Administrator can switch it on.</p>
          <Field label="To confirm, type: switch AI on"><input class="input" value={typed} autocomplete="off" spellcheck={false} onInput={(e) => setTyped(e.currentTarget.value)} /></Field>
        </Dialog>
        <Confirm open={dlg === 'pause'} title="Pause all AI?" danger confirmLabel="Pause all AI" busy={busy} onClose={() => setDlg(null)} onConfirm={() => save({ paused: true, ...limits })}>
          <p style="margin:0">No AI call is made anywhere from now on, so nothing more is spent. The website, the app and the databases keep working; news articles are not drafted and new Hub documents wait. Requests already running finish.</p>
        </Confirm>
        <p class="muted" style="margin:0; font-size:13px">Spent today: ${Number(control.spentTodayUsd || 0).toFixed(2)}{control.dailyUsd != null ? ` of $${control.dailyUsd}` : ''}. Spent this month: ${Number(control.spentMonthUsd || 0).toFixed(2)}{control.monthlyUsd != null ? ` of $${control.monthlyUsd}` : ''}. When a limit is reached, AI stops until the next day or the next month (UTC). These are the operational AI limits; Ask aipolicy has its own ledger. Budgets, shares, thresholds and the model catalogue are in the <a href="#/cost-control">Cost Control Centre</a>. Only a Super Administrator can switch AI on.</p>
      </div>
    </section>
  );
}
