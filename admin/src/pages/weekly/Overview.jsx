// aipolicy Monthly → Dashboard: the automatic draft waiting for the owner (read → edit → publish; nothing is sent by
// itself, owner decision of 25 Nov 2026), subscribers, the current edition (with the monthly update run that drafted it),
// the next send, the automatic drafts after monthly updates, and every edition so far (the aipolicy Weekly editions included).
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Dialog, Field, Icon, fmtDateTime, toast } from '../../ui.jsx';
import { Stat, Pill, num } from '../news/common.jsx';
import { ED_STATUS, href, period, msg } from './common.jsx';

const AUTO_OUTCOME = { drafted: 'New draft', updated: 'Open draft updated', skipped: 'Not drafted', failed: 'Failed' };

const DR_STATE = { drafting: ['work', 'Being drafted'], ready: ['new', 'Draft ready'], approved: ['ok', 'Approved, not sent yet'], blocked: ['bad', 'Needs attention'] };
const DR_TITLE = { drafting: 'aipolicy Monthly is being drafted', ready: 'aipolicy Monthly draft ready — read, edit and publish', approved: 'aipolicy Monthly approved — publish it when you are ready', blocked: 'aipolicy Monthly draft needs attention' };
/** The automatic draft waiting for the owner (owner decision of 25 Nov 2026): read → edit → publish. Nothing is sent by itself. */
function DraftReady({ r }) {
  const [tone, label] = DR_STATE[r.state] ?? ['off', r.state];
  return <section class={`card card__pad draftready draftready--${r.state}`} aria-labelledby="dr-title">
    <div class="row" style="justify-content:space-between; gap:12px; flex-wrap:wrap; align-items:flex-start">
      <div style="min-width:0; flex:1 1 280px">
        <h2 id="dr-title" class="nr-h" style="margin:0 0 6px">{DR_TITLE[r.state] ?? 'aipolicy Monthly draft'}</h2>
        <p style="margin:0; font-size:13.5px"><span class={`pill pill--${tone}`}>{label}</span> <span class="muted">{period(r)}{r.version ? ` · version ${r.version}` : ''} · drafted {fmtDateTime(r.drafted_at)}{r.run_id ? <> after <a href={`#/monthly-update/${r.run_id}`}>monthly update #{r.run_id}</a></> : ''}</span></p>
        {r.state === 'blocked' && r.block_reason && <p style="margin:8px 0 0">{r.block_reason}</p>}
        <ol class="flow3" aria-label="How it is published"><li><b>1</b> Read it</li><li><b>2</b> Edit it if needed</li><li><b>3</b> Publish: send it to subscribers</li></ol>
        <p class="muted" style="margin:0; font-size:13px">Nothing is sent by itself. It goes to subscribers only when you publish it, after a confirmation.</p>
      </div>
      {r.state !== 'drafting' && <a class="btn btn--primary" href={href(r.edition_id)}>{r.state === 'approved' ? 'Open and publish' : 'Read, edit and publish'}<Icon name="go" size={16} /></a>}
    </div>
  </section>;
}

export default function WeeklyOverview({ me }) {
  const { data: d, loading, reload } = useLoad('/newsletter/overview');
  const [create, setCreate] = useState(false);
  if (loading && !d) return <div class="card"><Loading rows={8} /></div>;
  if (!d) return <div class="card"><Empty title="Could not load the newsletter centre" /></div>;
  const s = d.subscribers, cur = d.current;
  return (
    <div class="stack">
      <PageHeader title="aipolicy Monthly" sub="Drafted automatically, published by you. Once a monthly update has finished and you have decided its databases, the edition is drafted from what was published — each database’s new and updated records and the month’s AI Policy News articles (fixed templates; AI is off) — and checked. You read it, edit it if needed and publish it: nothing is sent to subscribers until you do."
        actions={<><Button onClick={reload}><Icon name="refresh" size={15} />Refresh</Button><Button onClick={() => setCreate(true)}><Icon name="plus" size={15} />New edition by hand</Button></>} />
      {d.draftReady ? <DraftReady r={d.draftReady} />
        : <div class="notice notice--info"><Icon name="info" size={18} /><span>No draft is waiting for you. {d.waitingForApprovals?.length
          ? <>The next edition is drafted by itself once you have decided the databases of <a href={d.waitingForApprovals[0].link}>monthly update #{d.waitingForApprovals[0].run_id}</a>.</>
          : 'The next edition is drafted by itself after the next monthly update, once you have decided its databases.'} You then read, edit and publish it here.</span></div>}
      <div class="grid grid--4">
        <Stat label="Active subscribers" value={s.active} sub={`confirmed · ${num(s.pending)} waiting to confirm`} href={href('subscribers')} />
        <Stat label="New in 30 days" value={s.new_30d} sub={`${num(s.unsubscribed)} unsubscribed · ${num(s.bounced)} bounced · ${num(s.complained)} complaints`} />
        <Stat label="Suppressed addresses" value={s.suppressed} sub="never e-mailed again" />
        <Stat label="Test group" value={s.test_group} sub="for a small first send" href={href('subscribers')} />
      </div>
      <div class="grid grid--2">
        <section class="card card__pad">
          <h2 class="nr-h">Current edition</h2>
          {!cur ? <p class="muted" style="margin:0">No open edition. The next one is drafted automatically when a monthly update finishes{d.schedule.monthDay ? `, or on day ${d.schedule.monthDay} of the month at ${d.schedule.prepareAt} UTC` : ''}; or create one now.</p> : <>
            <p style="margin:0 0 6px"><a href={href(cur.id)}><strong>{cur.headline || `Edition for ${period(cur)}`}</strong></a></p>
            <p class="muted" style="margin:0 0 10px; font-size:13px">{period(cur)} · <Pill map={ED_STATUS} v={cur.status} />{cur.request && <> · <span class="pill pill--work">Request queued</span></>}</p>
            {cur.run_link && <p class="muted" style="margin:0 0 10px; font-size:13px">Drafted automatically after <a href={cur.run_link}>monthly update #{cur.mu_run_id}</a>.</p>}
            {cur.candidates && <p class="muted" style="margin:0; font-size:13px">{num(cur.candidates.total)} records collected · {num(cur.candidates.eligible)} eligible · {num(cur.candidates.excluded)} excluded for confidentiality · {num(cur.candidates.included)} selected
              {cur.candidates.pending_records > 0 && <> · <strong>{cur.candidates.pending_records} need approval for publication</strong></>}</p>}
            {cur.block_reason && <div class="notice notice--red" style="margin-top:10px"><Icon name="alert" size={18} /><span>{cur.block_reason}</span></div>}
            <a class="btn btn--primary" style="margin-top:12px" href={href(cur.id)}>Open the workspace<Icon name="go" size={16} /></a></>}
        </section>
        <section class="card card__pad">
          <h2 class="nr-h">Sending</h2>
          <dl class="wk-kv">
            <dt>Next scheduled</dt><dd>{d.next ? <><a href={href(d.next.id)}>{period(d.next)}</a> · {fmtDateTime(d.next.scheduled_for)}</> : 'Nothing scheduled'}</dd>
            <dt>Last edition sent</dt><dd>{d.last ? <><a href={href(d.last.id)}>No. {d.last.number}</a> · {fmtDateTime(d.last.distributed_at)}</> : 'None yet'}</dd>
            <dt>Last delivery</dt><dd>{d.last ? `${num(d.last.recipients)} delivered${d.last.failures ? `, ${num(d.last.failures)} failed (retried)` : ', none failed'}` : '—'}</dd>
            <dt>Frequency</dt><dd>Monthly</dd>
            <dt>Schedule</dt><dd>{d.schedule.afterMonthlyUpdate ? 'Drafted after each monthly update (once you have decided its databases)' : 'Not drafted after monthly updates'}{d.schedule.monthDay ? `; also prepared on day ${d.schedule.monthDay} at ${d.schedule.prepareAt} UTC` : ''}</dd>
            <dt>Sending</dt><dd>Only when you publish it (you approve one exact version, then send it now or at a time you choose)</dd>
          </dl>
          <p class="muted" style="margin:10px 0 0; font-size:12.5px"><a href={href('deliverability')}>Check SPF, DKIM and DMARC</a> · <a href={href('settings')}>Schedule and settings</a></p>
        </section>
      </div>
      {d.autoDrafts?.length > 0 && <section class="card">
        <div class="card__head"><h2>Drafts after monthly updates</h2></div>
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Drafts after monthly updates"><table class="t">
          <thead><tr><th>Monthly update</th><th>Finished</th><th>Draft</th><th>Note</th></tr></thead>
          <tbody>{d.autoDrafts.map((a) => <tr>
            <td><a href={a.run_link}>#{a.run_id}</a> <span class="muted">({a.run_status})</span></td><td class="muted">{fmtDateTime(a.finished_at)}</td>
            <td>{a.pending ? <span class="pill pill--work">Being drafted</span> : a.edition_id ? <a href={href(a.edition_id)}>{AUTO_OUTCOME[a.outcome] ?? a.outcome}</a> : (AUTO_OUTCOME[a.outcome] ?? a.outcome)}</td>
            <td class="muted">{a.note ?? ''}</td></tr>)}</tbody></table></div>
      </section>}
      <section class="card">
        <div class="card__head"><h2>Publication history</h2></div>
        {!d.history.length ? <Empty icon="send" title="No editions yet" text="Create the first edition, or wait for the draft after the next monthly update." /> :
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Editions"><table class="t">
            <thead><tr><th>No.</th><th>Edition</th><th>Publication</th><th>Period</th><th>Status</th><th class="num">Pages</th><th class="num">Recipients</th><th>Sent</th></tr></thead>
            <tbody>{d.history.map((e) => <tr>
              <td>{e.number ?? '—'}</td><td><a href={href(e.id)}>{e.headline || 'Not written yet'}</a>{e.mu_run_id && <span class="muted"> · after <a href={`#/monthly-update/${e.mu_run_id}`}>monthly update #{e.mu_run_id}</a></span>}</td><td class="muted">{e.cadence === 'weekly' ? 'Earlier format (before Nov 2026)' : 'aipolicy Monthly'}</td><td class="muted">{period(e)}</td><td><Pill map={ED_STATUS} v={e.status} /></td>
              <td class="num">{e.pages ?? '—'}</td><td class="num">{e.status === 'distributed' || e.status === 'sending' ? num(e.recipients) : '—'}</td><td class="muted">{fmtDateTime(e.distributed_at)}</td></tr>)}</tbody></table></div>}
      </section>
      <CreateEdition open={create} onClose={() => setCreate(false)} />
    </div>
  );
}

function CreateEdition({ open, onClose }) {
  const today = new Date(); const end = new Date(today.getTime() - 864e5), start = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), 1));
  const [f, setF] = useState({ start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10), targetPages: 4, language: 'en', categories: ['policy', 'research', 'society', 'watch'], note: '' });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.currentTarget.value });
  const toggle = (c) => setF({ ...f, categories: f.categories.includes(c) ? f.categories.filter((x) => x !== c) : [...f.categories, c] });
  const save = async () => {
    setBusy(true);
    const r = await api('POST', '/newsletter/editions', { start: f.start, end: f.end, targetPages: Number(f.targetPages), language: f.language, categories: f.categories, note: f.note.trim() || null });
    setBusy(false);
    if (!r.ok) return toast(msg(r), 'bad');
    toast('Edition created. Draft it from the workspace.'); onClose(); location.hash = href(r.data.id);
  };
  return (
    <Dialog open={open} onClose={onClose} title="New edition" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={save} disabled={!f.categories.length}>Create</Button></>}>
      <div class="grid grid--2">
        <Field label="Reporting period from"><input class="input" type="date" value={f.start} onInput={set('start')} /></Field>
        <Field label="to"><input class="input" type="date" value={f.end} onInput={set('end')} /></Field>
        <Field label="Target length" hint="Pages in the PDF (AI drafting); a template draft lists everything published, however long."><select class="select" value={f.targetPages} onChange={set('targetPages')}>{[2, 3, 4, 5, 6].map((n) => <option value={n}>{n} pages</option>)}</select></Field>
        <Field label="Language"><select class="select" value={f.language} onChange={set('language')}><option value="en">English</option></select></Field>
      </div>
      <fieldset class="wk-fieldset"><legend>Sections</legend>
        {[['policy', 'Global AI policy and regulation'], ['research', 'Research, technology and innovation'], ['society', 'AI and society'], ['watch', 'What to watch and platform intelligence']].map(([k, l]) =>
          <label class="row" style="gap:8px"><input type="checkbox" checked={f.categories.includes(k)} onChange={() => toggle(k)} />{l}</label>)}
      </fieldset>
      <Field label="Editorial note (optional)" hint="Guidance for this edition’s writing, e.g. a theme to bring out."><textarea class="input" rows={3} value={f.note} onInput={set('note')} /></Field>
    </Dialog>
  );
}
