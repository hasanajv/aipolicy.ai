// AIPolicy News → Daily runs (aipolicy 2.0 Mode A; docs/NEWS-DAILY.md). The newsroom makes its AI calls in ONE window
// a day and writes up to five articles; each day's run is listed with its articles, cost and — when fewer than five —
// why. Every figure comes from the API (news_daily_runs); nothing is estimated in the browser.
// The daily "Top 5 in AI" digest (no AI; api/src/news/digest.ts, docs/NEWS-DIGEST.md) is reviewed here too: "Approve
// today's five" with a per-item reject and reason; auto-publish is off and only a Super Administrator can switch it on.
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
      <Digest admin={admin} />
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

const DIGEST_STATE = { pending: ['work', 'Waiting for approval'], published: ['ok', 'Published'], empty: ['off', 'Nothing selected'] };
const ITEM_STATE = { pending: ['work', 'Pending'], approved: ['ok', 'Approved'], rejected: ['bad', 'Rejected'] };
const POINTS = { sources: 'sources', authority: 'authority', governance: 'governance', topics: 'policy topics', subjects: 'subjects', headline: 'AI in headline', recency: 'recency' };

/** The daily digest without AI: the day's five, chosen by the written rule, waiting for an editor. */
function Digest({ admin }) {
  const [day, setDay] = useState('');
  const { data, loading, reload } = useLoad(`/news/daily-runs/digest${day ? `?day=${day}` : ''}`);
  const [rejects, setRejects] = useState({});
  const [busy, setBusy] = useState(false);
  if (loading && !data) return <div class="card"><Loading rows={5} /></div>;
  if (!data) return null;
  const d = data.digest;
  const pending = d?.items.filter((i) => i.status === 'pending') ?? [];
  const marked = Object.entries(rejects).filter(([, r]) => r !== undefined);
  const call = async (method, path, body, done) => {
    setBusy(true); const r = await api(method, path, body); setBusy(false);
    if (!r.ok) return toast(msg(r), 'bad');
    toast(done); setRejects({}); reload();
  };
  const approve = () => {
    if (marked.some(([, r]) => !String(r).trim())) return toast('Give a reason for every item you reject', 'bad');
    call('POST', `/news/daily-runs/digest/${d.day}/approve`, { rejects: marked.map(([id, reason]) => ({ id, reason })) }, `Approved ${pending.length - marked.length} · rejected ${marked.length}`);
  };
  const withdraw = (i) => { const reason = prompt('Why is this item withdrawn? (shown in the record)'); if (reason?.trim()) call('POST', `/news/daily-runs/digest/items/${i.id}/reject`, { reason }, 'Item withdrawn'); };
  const st = d ? DIGEST_STATE[d.status] ?? ['off', d.status] : null;
  return (
    <section class="card" aria-labelledby="dg-h">
      <div class="card__head"><h2 id="dg-h">Daily digest — top 5 in AI, without AI</h2>
        <div class="row">
          <select class="input" aria-label="Day" value={day || data.day} onChange={(e) => setDay(e.currentTarget.value)}>
            {[data.day, ...data.recent.map((r) => r.day).filter((x) => x !== data.day)].map((x) => <option value={x}>{x}</option>)}
          </select>
          {admin && !d && <Button disabled={busy} onClick={() => call('POST', '/news/daily-runs/digest/build', {}, 'Digest built')}>Build today’s digest now</Button>}
        </div>
      </div>
      <div class="card__pad stack" style="gap:12px">
        <p class="muted" style="margin:0; font-size:13px">Chosen once a day by the written rule ({data.rule.version}) from the stories the crawler collected: AI-policy and governance stories first, then independent sources, source tier, relevance and recency; a general AI story only fills a slot when fewer than five policy stories qualify (marked “general AI (filler)”). Repeats of the last 60 days are set aside. Each item shows the publisher’s own headline and description, never text written by aipolicy or by AI. Nothing is public until approved.</p>
        <AutoPublish data={data} onSaved={reload} />
        {!d ? <p class="muted" style="margin:0">No digest for {data.day} yet. It is built in the daily window.</p> : <>
          <div class="row" style="gap:10px; flex-wrap:wrap"><span class={`pill pill--${st[0]}`}>{st[1]}</span>
            <span class="muted" style="font-size:12.5px">{num(d.candidates)} candidate stories from {num(d.sources)} sources · built {fmtDateTime(d.built_at)} by {d.built_by}{d.published_at ? ` · published ${fmtDateTime(d.published_at)} by ${d.published_by}` : ''}</span></div>
          {d.shortfall && <div class="notice notice--warn" role="status"><Icon name="alert" size={18} /><span>{d.shortfall}</span></div>}
          {!!Object.keys(d.skipped ?? {}).length && <p class="muted" style="margin:0; font-size:12.5px">Set aside: {Object.entries(d.skipped).map(([k, n]) => `${n} ${data.rule.skipReasons[k] ?? k}`).join(' · ')}</p>}
          <ol class="stack" style="gap:10px; margin:0; padding:0; list-style:none">
            {d.items.map((i) => {
              const s = ITEM_STATE[i.status] ?? ['off', i.status];
              const rejecting = rejects[i.id] !== undefined;
              return <li class="card card__pad" style="gap:6px; display:flex; flex-direction:column">
                <div class="row" style="justify-content:space-between; align-items:flex-start; gap:12px">
                  <div style="min-width:0">
                    <div class="muted" style="font-size:12px">#{i.rank} · {i.source_name} · {fmtDateTime(i.published_at)} · {num(i.score)} points ({Object.entries(i.score_detail ?? {}).filter(([k]) => POINTS[k]).map(([k, v]) => `${POINTS[k]} ${v}`).join(', ')})</div>
                    <a href={i.url} target="_blank" rel="noopener noreferrer" style="font-weight:700">{i.headline}</a>
                    {i.description ? <p style="margin:4px 0 0; font-size:13.5px">{i.description}</p> : <p class="muted" style="margin:4px 0 0; font-size:12.5px">The feed gave no description.</p>}
                    {!!i.also?.length && <p class="muted" style="margin:4px 0 0; font-size:12.5px">Also reported by {i.also.length}: {i.also.map((a, k) => <>{k ? ', ' : ''}<a href={a.url} target="_blank" rel="noopener noreferrer">{a.name}</a></>)}</p>}
                    {i.status === 'rejected' && <p class="muted" style="margin:4px 0 0; font-size:12.5px">Rejected by {i.reviewed_by}: {i.reject_reason}</p>}
                  </div>
                  <div class="stack" style="gap:6px; align-items:flex-end; flex:none">
                    <span class={`pill pill--${s[0]}`}>{s[1]}</span>
                    {i.score_detail?.filler ? <span class="pill pill--info" title="Fewer than five AI-policy stories qualified; this general AI story fills a slot (rule top5-v2)">general AI (filler)</span>
                      : i.score_detail?.policy ? <span class="pill pill--ok">AI policy</span> : null}
                    {i.status === 'pending' && <label class="row" style="gap:6px; font-size:12.5px"><input type="checkbox" checked={rejecting} onChange={(e) => setRejects({ ...rejects, [i.id]: e.currentTarget.checked ? '' : undefined })} />Reject</label>}
                    {i.status === 'approved' && <Button onClick={() => withdraw(i)} disabled={busy}>Withdraw</Button>}
                  </div>
                </div>
                {rejecting && <Field label="Reason for rejecting (required)"><input class="input" value={rejects[i.id]} onInput={(e) => setRejects({ ...rejects, [i.id]: e.currentTarget.value })} /></Field>}
              </li>;
            })}
          </ol>
          {!!pending.length && <div class="row"><Button variant="primary" disabled={busy} onClick={approve}>{marked.length ? `Approve ${pending.length - marked.length}, reject ${marked.length}` : `Approve today’s ${pending.length === 5 ? 'five' : pending.length}`}</Button></div>}
        </>}
      </div>
    </section>
  );
}

function AutoPublish({ data, onSaved }) {
  const on = data.settings.autoPublish;
  const flip = async () => {
    if (!on && !confirm('Switch auto-publish on? The daily digest will then be published without an editor’s approval.')) return;
    const r = await api('PUT', '/news/daily-runs/digest/settings', { autoPublish: !on });
    if (!r.ok) return toast(msg(r), 'bad');
    toast(`Auto-publish ${!on ? 'on' : 'off'}`); onSaved();
  };
  return <div class="row" style="gap:10px; font-size:13px"><span>Auto-publish: <strong>{on ? 'on' : 'off'}</strong></span>
    {data.canAutoPublish ? <Button onClick={flip}>{on ? 'Switch off' : 'Switch on'}</Button> : <span class="muted">only a Super Administrator can change this</span>}</div>;
}
