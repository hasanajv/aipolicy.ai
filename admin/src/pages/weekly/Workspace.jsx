// aipolicy Monthly → one edition (also the aipolicy Weekly editions of the archive): status, requests to the worker, selection report, generation centre, editor,
// previews of the real templates, versions, and (admins) approval and distribution. The owner's path is Read → Edit → Publish
// (owner decision of 25 Nov 2026): the draft is automatic, but nothing is sent until an admin publishes it, after a confirmation.
import { useEffect, useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Dialog, Field, Icon, Tabs, fmtDateTime, ago, toast, hashQuery } from '../../ui.jsx';
import { Pill, num, usd, dur, Ext, usePoll } from '../news/common.jsx';
import { ED_STATUS, CLASS, MODULE, SECTION, DIMS, SEGMENT, REQUEST, Pipeline, Checks, href, period, msg, day } from './common.jsx';
import { Editor } from './Editor.jsx';
import { DEMO } from 'backend';

// The admin's content security policy also applies to srcdoc and blob: frames, so the real panel frames the API's
// preview addresses directly (same origin; each sets its own policy). The demo has no server and uses srcdoc.
const API = '/admin/api';

export default function Workspace({ id, me }) {
  const { data: d, loading, reload } = useLoad(`/newsletter/editions/${id}`);
  const [tab, setTab] = useState(() => (STEP_TABS.includes(hashQuery().get('step')) ? hashQuery().get('step') : null));
  // A draft ready for the owner opens on "Read"; any other edition on its status.
  useEffect(() => { if (d && !tab) setTab(d.content && ['awaiting_approval', 'approved', 'scheduled'].includes(d.edition.status) ? 'preview' : 'status'); }, [d, tab]);
  const working = d && (d.edition.request || ['data_check', 'generating'].includes(d.edition.status));
  usePoll(() => { if (working) reload(); }, 5000);
  if (loading && !d) return <div class="card"><Loading rows={10} /></div>;
  if (!d) return <div class="card"><Empty title="Edition not found" text={<a href={href()}>Back to the newsletter centre</a>} /></div>;
  const e = d.edition, admin = me.role === 'admin';
  const locked = ['sending', 'distributed', 'archived'].includes(e.status);
  const request = async (what, body) => {
    const r = await api('POST', `/newsletter/editions/${id}/${what}`, body ?? {});
    if (!r.ok) return toast(msg(r), 'bad');
    toast(r.data.message ?? 'Queued'); reload();
  };
  return (
    <div class="stack">
      <PageHeader back={{ href: href(), label: 'Newsletter centre' }} title={d.content?.headline || `Edition for ${period(e)}`}
        sub={<>{e.cadence === 'weekly' ? 'Earlier format (before Nov 2026)' : 'aipolicy Monthly'} · {e.number ? `No. ${e.number} · ` : ''}{period(e)} · {e.target_pages} pages target · {e.language === 'en' ? 'English' : e.language} · created by {e.created_by} {ago(e.created_at)}</>}
        actions={<><Pill map={ED_STATUS} v={e.status} /><Button onClick={reload}><Icon name="refresh" size={15} />Refresh</Button></>} />
      {!locked && d.content && <Flow tab={tab} setTab={setTab} admin={admin} e={e} holds={d.approvalHolds} />}
      <section class="card card__pad"><Pipeline status={e.status} reason={e.block_reason} />
        {d.monthlyUpdate && <div class="notice notice--info" style="margin-top:10px"><Icon name="info" size={18} /><span>Drafted automatically after <a href={d.monthlyUpdate.link}>monthly update #{d.monthlyUpdate.id}</a> ({d.monthlyUpdate.status}{d.monthlyUpdate.finished_at ? `, finished ${fmtDateTime(d.monthlyUpdate.finished_at)}` : ''}). It is never sent by itself: read it, edit it if needed, then publish it (approve this exact version and send it).</span></div>}
        {e.request && <div class="notice notice--info" role="status" style="margin-top:10px"><Icon name="info" size={18} /><span><strong>Queued: {REQUEST[e.request]}.</strong> Requested by {e.request_by} {ago(e.requested_at)}. The worker picks it up within a minute; this page refreshes itself.</span></div>}
        {e.last_error && <div class="notice notice--red" role="alert" style="margin-top:10px"><Icon name="alert" size={18} /><span><strong>Last request failed:</strong> {e.last_error}</span></div>}
        {!locked && <div class="row" style="gap:8px; flex-wrap:wrap; margin-top:12px">
          {e.cadence === 'monthly'
            ? <Button variant="primary" disabled={!!e.request || ['approved', 'scheduled'].includes(e.status)} onClick={() => request('regenerate')}><Icon name="refresh" size={15} />{d.content ? 'Draft again (new version)' : 'Draft the edition'}</Button>
            : <Button variant="primary" disabled={!!e.request} onClick={() => request('prepare')}><Icon name="send" size={15} />{d.content ? 'Prepare again (new version)' : 'Prepare the edition'}</Button>}
          <Button disabled={!!e.request} onClick={() => request('select')}>Run the selection only</Button>
          <span class="muted" style="font-size:12.5px">{e.cadence === 'monthly'
            ? 'Drafting collects what was published in the period, applies the confidentiality rules and the public check, builds the draft (while AI is paused: fixed templates and the records’ own published fields; with AI on: written with AI) and checks it. It creates a new version; it never approves or sends.'
            : 'Preparing collects the period’s records, applies the confidentiality rules, selects, writes with AI and checks. Writing creates a new version; it never approves or sends.'}</span>
        </div>}
      </section>
      <Tabs value={tab} onChange={setTab} tabs={[['status', 'Generation and checks'], ['selection', `Selection (${d.candidates.filter((c) => c.included).length} of ${d.candidates.length})`], ['preview', '1 · Read'], ['content', '2 · Edit'], ['send', admin ? '3 · Publish' : '3 · Approval'], ['versions', `Versions (${d.versions.length})`]].map(([id, label]) => ({ id, label }))} />
      {tab === 'status' && <Generation d={d} />}
      {tab === 'selection' && <Selection d={d} id={id} admin={admin} reload={reload} locked={locked} />}
      {tab === 'content' && (d.content ? <Editor d={d} id={id} reload={reload} locked={locked} request={request} /> : <div class="card card__pad"><Empty icon="note" title="Nothing written yet" text="Prepare the edition first; then you can edit every part of it here." /></div>)}
      {tab === 'preview' && <Previews d={d} id={id} />}
      {tab === 'send' && <Approval d={d} id={id} admin={admin} reload={reload} />}
      {tab === 'versions' && <Versions d={d} id={id} />}
    </div>
  );
}

// ---------------------------------------------------------------- read → edit → publish (owner decision of 25 Nov 2026)
const STEP_TABS = ['status', 'selection', 'preview', 'content', 'send', 'versions'];
function Flow({ tab, setTab, admin, e, holds }) {
  const steps = [
    ['preview', 'Read', 'Read it as subscribers will see it: e-mail, web page and plain text.'],
    ['content', 'Edit', 'Change any part. Every save is a new version and is checked again.'],
    ['send', 'Publish', admin ? (holds ? 'Approved: send it to subscribers now, or at a time you choose.' : 'Approve this exact version and send it to subscribers, after a confirmation.') : 'An admin approves this exact version and sends it.'],
  ];
  return <section class="card card__pad flow3-card" aria-label="Read, edit, publish">
    <ol class="flow3 flow3--steps">{steps.map(([id, label, text], i) => <li><button type="button" class={tab === id ? 'is-on' : ''} aria-current={tab === id ? 'step' : undefined} onClick={() => setTab(id)}>
      <b>{i + 1}</b><span><strong>{label}</strong><small>{text}</small></span></button></li>)}</ol>
    <p class="muted" style="margin:8px 0 0; font-size:12.5px">{e.status === 'scheduled' ? `Scheduled for ${fmtDateTime(e.scheduled_for)}: it goes out then, unless you remove the schedule.` : 'Nothing is sent by itself. Subscribers receive this edition only when you publish it.'}</p>
  </section>;
}

// ---------------------------------------------------------------- generation centre
function Generation({ d }) {
  const v = d.version, e = d.edition, runs = d.costs.runs;
  return (
    <div class="grid grid--2">
      <section class="card card__pad">
        <h2 class="nr-h">Generation</h2>
        {!v ? <p class="muted" style="margin:0">No version written yet.</p> : <dl class="wk-kv">
          <dt>Current version</dt><dd>v{v.version} · {v.source === 'ai' ? 'written by AI' : v.source === 'ai_section' ? 'a section rewritten by AI' : v.source === 'editor' ? 'edited by a person' : v.source}</dd>
          <dt>Model</dt><dd>{v.gen?.model ?? '—'}</dd>
          <dt>Tokens</dt><dd>{v.gen ? `${num(v.gen.input)} in · ${num(v.gen.output)} out` : '—'}</dd>
          <dt>Cost of this step</dt><dd>{v.gen ? (v.gen.cost == null ? <span class="muted">price not set</span> : usd(v.gen.cost)) : '—'}</dd>
          <dt>Time</dt><dd>{dur(v.gen?.ms)}</dd>
          <dt>Words</dt><dd>{num(v.words)}</dd>
          <dt>Pages</dt><dd>about {v.checks?.estimatedPages ?? '—'} estimated · {e.pages != null ? <strong>{e.pages} measured in the PDF</strong> : 'PDF not rendered yet'}</dd>
        </dl>}
        <h3 class="nr-h" style="margin-top:16px; font-size:13.5px">All AI calls for this edition</h3>
        {!runs.length ? <p class="muted" style="margin:0; font-size:13px">None yet.</p> : <div class="table-wrap"><table class="t">
          <thead><tr><th>Step</th><th>Model</th><th class="num">Tokens in / out</th><th class="num">Cost</th><th class="num">Time</th></tr></thead>
          <tbody>{runs.map((r) => <tr><td>{{ 'weekly.select': 'Ranking', 'weekly.write': 'Writing', 'weekly.section': 'Section rewrite' }[r.task] ?? r.task}{!r.ok && <span class="pill pill--bad" style="margin-left:6px">failed</span>}</td><td>{r.model}</td>
            <td class="num">{num(r.input_tokens)} / {num(r.output_tokens)}</td><td class="num">{r.cost_usd == null ? <span class="muted">not priced</span> : usd(r.cost_usd)}</td><td class="num">{dur(r.ms)}</td></tr>)}</tbody></table></div>}
        <p class="muted" style="margin:8px 0 0; font-size:13px">Edition total: {d.costs.totalUsd == null ? 'price not set for the models used' : usd(d.costs.totalUsd)}</p>
      </section>
      <section class="card card__pad"><h2 class="nr-h">Quality and confidentiality checks</h2><Checks checks={v?.checks} /></section>
    </div>
  );
}

// ---------------------------------------------------------------- selection report
function Selection({ d, id, admin, reload, locked }) {
  const s = d.edition.selection;
  const [show, setShow] = useState('included');
  const act = async (action, ref) => {
    const r = await api('POST', `/newsletter/editions/${id}/candidates/${action}`, { ref });
    if (!r.ok) return toast(msg(r), 'bad');
    toast(r.data.note ?? 'Done'); reload();
  };
  const list = d.candidates.filter((c) => show === 'all' ? true : show === 'included' ? c.included : show === 'excluded' ? !c.included && c.eligible : !c.eligible);
  if (!s && !d.candidates.length) return <div class="card card__pad"><Empty icon="list" title="No selection yet" text="Prepare the edition or run the selection: the report appears here." /></div>;
  return (
    <div class="stack">
      {s && <div class="grid grid--4">
        {[['Records collected', s.candidates], ['Eligible for publication', s.eligible], ['Selected', s.included], ['Excluded for confidentiality', s.confidentialityExclusions?.length ?? 0]].map(([l, v]) => <div class="card card__pad stat"><span>{l}</span><strong>{num(v)}</strong></div>)}
      </div>}
      {s?.needsApproval?.length > 0 && <div class="notice notice--warn" role="status"><Icon name="alert" size={18} /><div><strong>{s.needsApproval.length} record(s) may be published only with an admin’s approval.</strong>
        <ul style="margin:4px 0 0; padding-left:18px">{s.needsApproval.map((x) => <li>{x.title} {admin && !locked && <Button size="sm" variant="ghost" onClick={() => act('approve-record', x.ref)}>Approve record for publication</Button>}</li>)}</ul>
        {!admin && <span class="muted" style="font-size:12.5px">Only admins can approve these.</span>}</div></div>}
      <div class="grid grid--2">
        <section class="card card__pad"><h2 class="nr-h">Duplicate clusters</h2><p class="muted" style="margin:-6px 0 8px; font-size:12.5px">The same development in several modules is covered once.</p>
          {!s?.duplicateClusters?.length ? <p class="muted" style="margin:0; font-size:13px">None found.</p> : <ul class="wk-list">{s.duplicateClusters.map((g) => <li>{g.map((x) => x.title).join(' · ')}</li>)}</ul>}</section>
        <section class="card card__pad"><h2 class="nr-h">Missing information and sensitive items</h2>
          {!s?.missingInformation?.length && !s?.sensitive?.length ? <p class="muted" style="margin:0; font-size:13px">Nothing flagged.</p> : <ul class="wk-list">
            {(s.missingInformation ?? []).map((x) => <li><strong>{x.title}</strong>: missing {x.missing.join(' and ')}</li>)}
            {(s.sensitive ?? []).map((x) => <li><strong>{x.title}</strong>: sensitive — read with care before approving</li>)}</ul>}
          {s?.scoring && <p class="muted" style="margin:10px 0 0; font-size:12.5px">Ranking: {s.scoring.model ? `${s.scoring.model}${s.scoring.costUsd != null ? `, ${usd(s.scoring.costUsd)}` : ''}` : s.scoring.note}</p>}</section>
      </div>
      <section class="card">
        <div class="card__head"><h2>Candidates</h2>
          <div class="chips" role="group" aria-label="Show">{[['included', 'Selected'], ['excluded', 'Not selected'], ['blocked', 'Not eligible'], ['all', 'All']].map(([k, l]) => <button type="button" class="chip" aria-pressed={show === k} onClick={() => setShow(k)}>{l}</button>)}</div></div>
        {!list.length ? <p class="card__pad muted" style="margin:0">None.</p> : <div class="table-wrap" tabIndex={0} role="region" aria-label="Candidates"><table class="t wk-cands">
          <thead><tr><th>Record</th><th>Module</th><th>Classification</th><th class="num">Score</th><th>Section</th><th>Decision and reason</th><th><span class="sr">Actions</span></th></tr></thead>
          <tbody>{list.map((c) => <tr>
            <td><strong>{c.title}</strong>{c.summary && <div class="muted" style="font-size:12.5px; max-width:52ch">{c.summary.slice(0, 180)}{c.summary.length > 180 ? '…' : ''}</div>}
              <div class="muted" style="font-size:12px">{[c.country, c.status_label, c.event_date && `event ${day(c.event_date)}`, c.published_date && `published ${day(c.published_date)}`].filter(Boolean).join(' · ')}</div>
              <div style="font-size:12px">{c.url && <Ext href={c.url}>source</Ext>} {c.internal_url && <Ext href={c.internal_url}>on aipolicy</Ext>}</div></td>
            <td>{MODULE[c.module]}<div class="muted" style="font-size:12px">{c.cite}</div></td>
            <td><Pill map={CLASS} v={c.classification} />{c.pii?.length > 0 && <div class="pill pill--bad" style="margin-top:4px">Found: {c.pii.join(', ')}</div>}</td>
            <td class="num">{c.score ?? '—'}{c.dims && <details class="wk-dims"><summary>dimensions</summary><ul>{Object.entries(c.dims).map(([k, v]) => <li>{DIMS[k] ?? k}: {v}</li>)}</ul></details>}</td>
            <td>{c.section ? SECTION[c.section] ?? c.section : '—'}</td>
            <td>{c.included ? <span class="pill pill--ok">Selected</span> : <span class="pill pill--off">Not selected</span>}<div class="muted" style="font-size:12.5px">{c.reason ?? c.eligibility_reason}</div></td>
            <td style="white-space:nowrap">{!locked && c.eligible && (c.included
              ? <Button size="sm" variant="ghost" onClick={() => act('exclude', c.ref)}>Exclude</Button>
              : <Button size="sm" variant="ghost" onClick={() => act('include', c.ref)}>Include</Button>)}
              {!locked && !c.eligible && c.classification !== 'public_with_approval' && <Button size="sm" variant="ghost" onClick={() => act('include', c.ref)} title="Shows why it cannot be included">Include…</Button>}
              {!locked && ((d.edition.excluded_refs ?? []).includes(c.ref) || (d.edition.forced_refs ?? []).includes(c.ref)) && <Button size="sm" variant="ghost" onClick={() => act('reset', c.ref)}>Reset</Button>}</td>
          </tr>)}</tbody></table></div>}
        <p class="card__pad muted" style="margin:0; font-size:12.5px">Include and exclude take effect when the selection runs again. Internal, confidential and restricted records are listed by reference only and can never be included.</p>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------- previews (the real templates, rendered by the server)
function Previews({ d, id }) {
  const [mode, setMode] = useState('web');
  const [html, setHtml] = useState(null);
  const [pdf, setPdf] = useState(null);
  const [err, setErr] = useState(null);
  const v = d.edition.current_version;
  useEffect(() => {
    if (!d.content) return;
    setErr(null); setHtml(null);
    if (mode === 'pdf') {
      // Rendering (or reading the stored PDF) also gives the measured page count.
      api('GET', `/newsletter/editions/${id}/pdf`, undefined, { file: true }).then((r) => {
        if (!r.ok) return setErr(msg(r));
        setPdf({ url: `${API}/newsletter/editions/${id}/pdf`, pages: r.pages });
      });
      return;
    }
    if (mode !== 'text' && !DEMO) { setHtml(''); return; }
    const f = mode === 'mobile' ? 'web' : mode;
    api('GET', `/newsletter/editions/${id}/preview/${f}?version=${v}`, undefined, { text: true }).then((r) => (r.ok ? setHtml(r.text) : setErr(msg(r))));
  }, [mode, v]);
  const frameProps = (f) => (DEMO ? { srcDoc: html } : { src: `${API}/newsletter/editions/${id}/preview/${f}?version=${v}` });
  if (!d.content) return <div class="card card__pad"><Empty icon="eye" title="Nothing to preview yet" /></div>;
  return (
    <section class="card">
      <div class="card__head"><h2>Preview of version {d.edition.current_version}</h2>
        <div class="chips" role="group" aria-label="Preview">{[['web', 'Desktop'], ['mobile', 'Mobile'], ['email', 'E-mail'], ['text', 'Plain text'], ['pdf', 'PDF']].map(([k, l]) => <button type="button" class="chip" aria-pressed={mode === k} onClick={() => setMode(k)}>{l}</button>)}</div></div>
      <div class="card__pad">
        <p class="muted" style="margin:0 0 10px; font-size:12.5px">These are the templates subscribers receive, rendered by the server with sample unsubscribe links. Previewing is not approval.</p>
        {err && <div class="notice notice--red" role="alert"><Icon name="alert" size={18} /><span>{err}</span></div>}
        {mode === 'pdf' ? (pdf ? <><p style="margin:0 0 8px"><strong>{pdf.pages ?? '?'} page{pdf.pages === '1' ? '' : 's'}</strong> (A4, counted from the file) · <a href={pdf.url} target="_blank" rel="noopener">Open the PDF in a new tab</a></p>
            <iframe class="wk-frame" style="height:900px" src={pdf.url} title="PDF preview" /></> : !err && <Loading rows={3} />)
          : mode === 'text' ? (html != null ? <pre class="wk-text">{html}</pre> : !err && <Loading rows={3} />)
          : html != null ? <div class={mode === 'mobile' ? 'wk-phone' : ''}><iframe class="wk-frame" {...frameProps(mode === 'mobile' ? 'web' : mode)} sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" title={`${mode} preview`} style={mode === 'mobile' ? 'width:390px; height:780px' : 'height:1100px'} /></div> : !err && <Loading rows={3} />}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- approval and distribution
function Approval({ d, id, admin, reload }) {
  const e = d.edition, v = d.version;
  const [at, setAt] = useState('');
  const [segment, setSegment] = useState('all');
  const [testTo, setTestTo] = useState([]);
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);
  const post = async (path, body, done) => {
    setBusy(true); const r = await api('POST', `/newsletter/editions/${id}/${path}`, body ?? {}); setBusy(false); setConfirm(null);
    if (!r.ok) return toast(msg(r), 'bad');
    toast(done(r.data)); reload();
  };
  // Publish = the two existing steps, after one confirmation: approve this exact version, then send it now.
  const publish = async () => {
    setBusy(true);
    const a = await api('POST', `/newsletter/editions/${id}/approve`, { version: v.version });
    const r = a.ok ? await api('POST', `/newsletter/editions/${id}/schedule`, { now: true, segment }) : a;
    setBusy(false); setConfirm(null);
    if (!r.ok) { toast(a.ok ? `Approved, but not sent: ${msg(r)}` : msg(r), 'bad'); return reload(); }
    toast('Published: sending to subscribers starts within a minute'); reload();
  };
  const to = d.recipients ? (segment === 'all' ? `${num(d.recipients.confirmed)} confirmed subscriber${d.recipients.confirmed === 1 ? '' : 's'}` : segment === 'test' ? `the test group (${num(d.recipients.test_group)})` : SEGMENT[segment].toLowerCase()) : SEGMENT[segment].toLowerCase();
  const holds = d.approvalHolds;
  const approvedOld = e.approved_version && e.approved_version !== e.current_version;
  return (
    <div class="stack">
      <section class={`card card__pad wk-approval ${holds ? 'is-approved' : 'is-not'}`} aria-live="polite">
        <h2 class="nr-h" style="margin-bottom:4px">{holds ? `Approved: version ${e.approved_version}` : 'Not approved'}</h2>
        <p style="margin:0">{holds ? <>Approved by <strong>{e.approved_by}</strong> on {fmtDateTime(e.approved_at)}. Only this exact version can be sent; any change creates a new version and removes the approval.</>
          : approvedOld ? <>Version {e.approved_version} was approved, but the edition has changed since (current version {e.current_version}). The approval no longer applies.</>
          : <>Saving, previewing or writing a version never counts as approval. Nothing can be sent until an admin approves the current version.</>}</p>
        {holds && e.status === 'scheduled' && <p style="margin:6px 0 0"><strong>Scheduled for {fmtDateTime(e.scheduled_for)}</strong> · {SEGMENT[e.segment]}</p>}
      </section>
      {!admin ? <div class="notice notice--info"><Icon name="info" size={18} /><span>Only admins approve, schedule and send editions. You can edit, prepare and preview.</span></div> : <>
        {v && !holds && !['sending', 'distributed', 'archived'].includes(e.status) && <section class="card card__pad">
          <h2 class="nr-h">Publish version {v.version}</h2>
          {!v.checks?.ok ? <div class="notice notice--red"><Icon name="alert" size={18} /><span>A blocking check failed (see Generation and checks). This version cannot be approved.</span></div> :
            <><p class="muted" style="margin:0 0 10px">You publish exactly what the previews show for version {v.version} ({num(v.words)} words). Read it (1 · Read) and make your changes (2 · Edit) first.</p>
              <div class="row" style="gap:8px; flex-wrap:wrap">
                <Button variant="primary" loading={busy} onClick={() => setConfirm('publish')}><Icon name="send" size={15} />Publish: send version {v.version} to subscribers</Button>
                <Button loading={busy} onClick={() => setConfirm('approve')}><Icon name="check" size={15} />Approve only (send later)</Button>
              </div></>}
        </section>}
        {holds && ['approved', 'scheduled'].includes(e.status) && <section class="card card__pad">
          <h2 class="nr-h">Publish: send to subscribers</h2>
          <div class="grid grid--2">
            <Field label="Who receives it"><select class="select" value={segment} onChange={(x) => setSegment(x.currentTarget.value)}>{Object.entries(SEGMENT).map(([k, l]) => <option value={k}>{l}</option>)}</select></Field>
            <Field label="When (your local time)"><input class="input" type="datetime-local" value={at} onInput={(x) => setAt(x.currentTarget.value)} /></Field>
          </div>
          <div class="row" style="gap:8px; flex-wrap:wrap">
            <Button variant="primary" loading={busy} disabled={!at} onClick={() => setConfirm('schedule')}>Schedule</Button>
            <Button loading={busy} onClick={() => setConfirm('now')}><Icon name="send" size={15} />Send to subscribers now</Button>
            {e.status === 'scheduled' && <Button variant="ghost" loading={busy} onClick={() => post('unschedule', {}, () => 'Schedule removed')}>Remove schedule</Button>}
          </div>
          <h3 class="nr-h" style="margin-top:18px; font-size:13.5px">Test send (staff only)</h3>
          <p class="muted" style="margin:0 0 8px; font-size:12.5px">Goes to the chosen team members’ own addresses, marked [Test]. Never to an outside address.</p>
          <div class="row" style="gap:12px; flex-wrap:wrap">{d.staff.map((s) => <label class="row" style="gap:6px"><input type="checkbox" checked={testTo.includes(s.id)} onChange={() => setTestTo(testTo.includes(s.id) ? testTo.filter((x) => x !== s.id) : [...testTo, s.id])} />{s.name}</label>)}</div>
          <Button style="margin-top:8px" disabled={!testTo.length} loading={busy} onClick={() => post('test', { staff_ids: testTo }, (r) => `Test sent: ${r.results.map((x) => `${x.to} ${x.ok ? 'ok' : 'failed'}`).join(', ')}`)}>Send test</Button>
        </section>}
        {!['sending', 'archived'].includes(e.status) && <p><Button variant="ghost" loading={busy} onClick={() => setConfirm('archive')}>Archive this edition</Button></p>}
      </>}
      <section class="card card__pad">
        <h2 class="nr-h">Deliveries</h2>
        <p style="margin:0">{num(d.deliveries.sent)} sent · {num(d.deliveries.failed)} failed{e.distributed_at ? ` · distributed ${fmtDateTime(e.distributed_at)}` : ''}</p>
        {d.tests.length > 0 && <><h3 class="nr-h" style="margin-top:12px; font-size:13.5px">Test sends</h3><ul class="wk-list">{d.tests.map((t) => <li>v{t.version} to {t.to_staff} by {t.sent_by}, {fmtDateTime(t.at)} — {t.ok ? 'sent' : `failed: ${t.error}`}</li>)}</ul></>}
      </section>
      <Dialog open={!!confirm} onClose={() => setConfirm(null)} title={{ publish: `Publish version ${v?.version} and send it now?`, approve: `Approve version ${v?.version}?`, schedule: 'Schedule this edition?', now: 'Send this edition to subscribers now?', archive: 'Archive this edition?' }[confirm] ?? ''}
        footer={<><Button variant="ghost" onClick={() => setConfirm(null)}>Cancel</Button>
          <Button variant={confirm === 'archive' ? 'red' : 'primary'} loading={busy} onClick={() => {
            if (confirm === 'publish') publish();
            if (confirm === 'approve') post('approve', { version: v.version }, () => `Version ${v.version} approved`);
            if (confirm === 'schedule') post('schedule', { at: new Date(at).toISOString(), segment }, (r) => `Scheduled for ${fmtDateTime(r.at)}`);
            if (confirm === 'now') post('schedule', { now: true, segment }, () => 'Sending starts within a minute');
            if (confirm === 'archive') post('archive', {}, () => 'Archived');
          }}>{{ publish: 'Publish and send', approve: 'Approve', schedule: 'Schedule', now: 'Send now', archive: 'Archive' }[confirm]}</Button></>}>
        {confirm === 'publish' ? <div class="stack" style="gap:8px">
            <p style="margin:0">This approves exactly version {v?.version}, as the previews show it, and sends it to <strong>{to}</strong> within a minute. It cannot be called back once sent.</p>
            <Field label="Who receives it"><select class="select" value={segment} onChange={(x) => setSegment(x.currentTarget.value)}>{Object.entries(SEGMENT).map(([k, l]) => <option value={k}>{l}</option>)}</select></Field>
            <p class="muted" style="margin:0; font-size:12.5px">Every item is checked once more right before sending: anything no longer public stops the send.</p></div>
          : <p style="margin:0">{confirm === 'approve' ? `This approves exactly version ${v?.version}. Nothing is sent yet: send it or schedule it next. Any later edit removes the approval.` : confirm === 'archive' ? 'It will not be sent.' : `To: ${to}. Only the approved version ${e.approved_version} is sent${confirm === 'now' ? ', within a minute. It cannot be called back once sent' : ''}.`}</p>}
      </Dialog>
    </div>
  );
}

// ---------------------------------------------------------------- versions
function Versions({ d, id }) {
  const [view, setView] = useState(null);
  const [cmp, setCmp] = useState(null);
  const open = async (v) => { const r = await api('GET', `/newsletter/editions/${id}/versions/${v}`); if (r.ok) setView(r.data); else toast(msg(r), 'bad'); };
  const compare = async (a, b) => { const r = await api('GET', `/newsletter/editions/${id}/compare?a=${a}&b=${b}`); if (r.ok) setCmp(r.data); else toast(msg(r), 'bad'); };
  if (!d.versions.length) return <div class="card card__pad"><Empty icon="note" title="No versions yet" /></div>;
  return (
    <section class="card">
      <div class="table-wrap"><table class="t"><thead><tr><th>Version</th><th>Made by</th><th>Note</th><th class="num">Words</th><th>Checks</th><th>When</th><th><span class="sr">Actions</span></th></tr></thead>
        <tbody>{d.versions.map((v, i) => <tr>
          <td>v{v.version}{v.version === d.edition.current_version && <span class="pill pill--info" style="margin-left:6px">current</span>}{v.version === d.edition.approved_version && <span class="pill pill--ok" style="margin-left:6px">approved</span>}</td>
          <td>{v.source === 'editor' ? v.editor : v.source === 'ai' ? 'AI' : v.source === 'ai_section' ? 'AI (one section)' : v.source}</td><td class="muted">{v.note}</td><td class="num">{num(v.words)}</td>
          <td>{v.ok ? <span class="pill pill--ok">no blocking failure</span> : <span class="pill pill--bad">blocked</span>}</td><td class="muted">{fmtDateTime(v.at)}</td>
          <td style="white-space:nowrap"><Button size="sm" variant="ghost" onClick={() => open(v.version)}>View</Button>{d.versions[i + 1] && <Button size="sm" variant="ghost" onClick={() => compare(d.versions[i + 1].version, v.version)}>Compare with v{d.versions[i + 1].version}</Button>}</td>
        </tr>)}</tbody></table></div>
      <Dialog wide open={!!view} onClose={() => setView(null)} title={`Version ${view?.version}`}><pre class="wk-text">{view && JSON.stringify(view.content, null, 2)}</pre></Dialog>
      <Dialog wide open={!!cmp} onClose={() => setCmp(null)} title={cmp ? `v${cmp.a} → v${cmp.b}` : ''}>
        <p class="muted" style="margin:0 0 8px; font-size:12.5px"><ins class="wk-ins">added</ins> <del class="wk-del">removed</del></p>
        <div class="wk-diff">{cmp?.parts.map((p) => (p.added ? <ins class="wk-ins">{p.value}</ins> : p.removed ? <del class="wk-del">{p.value}</del> : <span>{p.value}</span>))}</div>
      </Dialog>
    </section>
  );
}
