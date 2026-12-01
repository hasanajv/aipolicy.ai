// AIPolicy News → Daily runs (aipolicy 2.0 Mode A; docs/NEWS-DAILY.md). The newsroom makes its AI calls in ONE window
// a day and writes up to five articles; each day's run is listed with its articles, cost and — when fewer than five —
// why. Every figure comes from the API (news_daily_runs); nothing is estimated in the browser.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Field, toast, fmtDateTime } from '../../ui.jsx';
import { num, usd, msg, href } from './common.jsx';

const RUN = { completed: ['ok', 'Completed'], skipped: ['off', 'Skipped'], running: ['work', 'Running'], failed: ['bad', 'Failed'] };
const REASON_TONE = { ai_off: 'off', budget: 'bad', not_enough_verified: 'work', duplicates: 'info', source_failures: 'new' };

export default function DailyRuns({ me }) {
  const { data, loading, reload } = useLoad('/news/daily-runs');
  const admin = me?.role === 'admin' || me?.role === 'super_admin';
  const [busy, setBusy] = useState(false);
  if (loading && !data) return <div class="card"><Loading rows={8} /></div>;
  if (!data) return <div class="card"><Empty title="Could not load the daily runs" /></div>;
  const w = data.window;
  const run = async () => {
    setBusy(true);
    const r = await api('POST', '/news/daily-runs/run', {});
    setBusy(false);
    if (!r.ok) return toast(msg(r), 'bad');
    toast(r.data.status === 'already_ran' ? 'Today’s window has already run' : `Window ${r.data.status}`);
    reload();
  };
  return (
    <div class="stack">
      <PageHeader title="Daily runs" sub={`The newsroom makes its AI calls once a day, in one window (${w.label}), and writes up to ${w.maxArticles} articles for an editor to review. Five is a ceiling, not a quota: when fewer are written, the reason is recorded. Crawling and the rules run all day without AI.`}
        actions={<div class="row"><Button onClick={reload}><Icon name="refresh" size={15} />Refresh</Button>{admin && <Button variant="primary" disabled={busy || !!data.today} onClick={run}>{data.today ? 'Today’s window has run' : 'Run today’s window now'}</Button>}</div>} />
      {data.aiOff && <div class="notice notice--warn" role="status"><Icon name="alert" size={18} /><span><strong>{data.aiOff}.</strong> Each day is recorded with no articles until the owner switches AI on.</span></div>}
      <div class="grid grid--4">
        <div class="card card__pad stat"><span>Window (UTC)</span><strong>{w.label}</strong><small class="muted">once a day · at most {w.maxArticles} articles</small></div>
        <div class="card card__pad stat"><span>Today</span><strong>{data.today ? `${num(data.today.produced)} of ${num(data.today.target)}` : 'not run yet'}</strong><small class="muted">{data.today ? (data.today.reason ?? 'target reached') : `runs at ${w.label}`}</small></div>
        <div class="card card__pad stat"><span>Articles, last {num(data.totals.days)} runs</span><strong>{num(data.totals.produced)}</strong><small class="muted">drafts that passed the checks; an editor decides</small></div>
        <div class="card card__pad stat"><span>Cost, last {num(data.totals.days)} runs</span><strong>{usd(data.totals.costUsd, 2)}</strong><small class="muted">charged to the daily-news share · <a href={href('costs')}>AI costs</a></small></div>
      </div>
      <section class="card"><div class="card__head"><h2>Runs</h2><span class="muted" style="font-size:12.5px">Daily Briefing: {data.briefing.enabled ? 'on' : 'off'}</span></div>
        {!data.runs.length ? <p class="card__pad muted" style="margin:0">No daily run yet.</p> :
          <div class="table-wrap"><table class="t"><thead><tr><th>Date</th><th>Window</th><th>Status</th><th class="num">Articles</th><th class="num">Held for review</th><th class="num">Duplicates set aside</th><th>Why fewer than {w.maxArticles}</th><th class="num">AI calls</th><th class="num">Cost</th></tr></thead>
            <tbody>{data.runs.map((r) => {
              const st = RUN[r.status] ?? ['off', r.status];
              return <tr>
                <td>{r.day}</td>
                <td title={`Started ${fmtDateTime(r.started_at)}${r.finished_at ? `, finished ${fmtDateTime(r.finished_at)}` : ''} · ${r.triggered_by}`}>{r.window_label}</td>
                <td><span class={`pill pill--${st[0]}`}>{st[1]}</span></td>
                <td class="num">{num(r.produced)} of {num(r.target)}</td>
                <td class="num">{num(r.held)}</td>
                <td class="num">{num(r.duplicates)}</td>
                <td>{r.shortfall.length ? <div class="chips">{r.shortfall.map((k) => <span class={`pill pill--${REASON_TONE[k] ?? 'off'}`}>{data.reasons[k] ?? k}</span>)}</div> : <span class="muted">—</span>}
                  {r.reason && <div class="muted" style="font-size:12.5px; margin-top:4px">{r.reason}</div>}</td>
                <td class="num">{num(r.ai_calls)}</td>
                <td class="num">{usd(r.cost_usd, 4)}{r.budget_usd != null && <div class="muted" style="font-size:12px">of {usd(r.budget_usd, 2)} available</div>}</td>
              </tr>;
            })}</tbody></table></div>}
      </section>
      {admin && <WindowSettings w={w} onSaved={reload} />}
    </div>
  );
}

function WindowSettings({ w, onSaved }) {
  const [f, setF] = useState({ hour: w.hour, minute: w.minute, maxArticles: w.maxArticles });
  const set = (k) => (e) => setF({ ...f, [k]: Number(e.currentTarget.value) });
  const save = async () => {
    const r = await api('PUT', '/news/daily-runs/window', f);
    if (!r.ok) return toast(msg(r), 'bad');
    toast(`Window set to ${r.data.window.label}`); onSaved();
  };
  return <section class="card"><div class="card__head"><h2>Window</h2></div>
    <div class="card__pad stack" style="gap:12px">
      <p class="muted" style="margin:0; font-size:13px">The window runs once a UTC day at this time. It never writes more than {w.dailyMax} articles and never spends more than the daily-news share of the operational AI budget allows; when the budget runs short it writes fewer.</p>
      <div class="row">
        <Field label="Hour (UTC)"><input class="input" type="number" min="0" max="23" value={f.hour} onInput={set('hour')} /></Field>
        <Field label="Minute"><input class="input" type="number" min="0" max="59" value={f.minute} onInput={set('minute')} /></Field>
        <Field label={`Articles at most (≤ ${w.dailyMax})`}><input class="input" type="number" min="0" max={w.dailyMax} value={f.maxArticles} onInput={set('maxArticles')} /></Field>
      </div>
      <div class="row"><Button variant="primary" onClick={save}>Save window</Button></div>
    </div></section>;
}
