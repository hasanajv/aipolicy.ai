// Bias Reports → Incident Map: #/incident-map[/cases | /case/<id> | /candidates | /feeds]
// The AI Incident Map names real organisations, so nothing is public until a person publishes it here. The monthly
// check only prepares work (candidates, link results, status flags); "Run monthly check now" queues it for the worker.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Dialog, Field, Pager, Search, Tabs, toast, errText, ago, fmtDateTime, fmtDate, useDebounced } from '../../ui.jsx';
import Cases from './Cases.jsx';
import CaseEditor from './CaseEditor.jsx';
import { RUN, GROUP, Pill, Stat, num, IM_ERRORS } from './common.jsx';

const TABS = [{ id: '', label: 'Overview' }, { id: 'cases', label: 'Review queue and cases' }, { id: 'candidates', label: 'Candidates' }, { id: 'feeds', label: 'Feeds and settings' }];
export const IncidentNav = ({ value, counts = {} }) => <Tabs tabs={TABS.map((t) => ({ ...t, count: counts[t.id] }))} value={value} onChange={(id) => { location.hash = id ? `#/incident-map/${id}` : '#/incident-map'; }} />;

export default function IncidentArea({ sub, item, me }) {
  if (sub === 'case' && item) return <CaseEditor key={item} id={item} me={me} />;
  if (sub === 'cases') return <Cases me={me} />;
  if (sub === 'candidates') return <Candidates />;
  if (sub === 'feeds') return <Feeds me={me} />;
  return <Overview />;
}

function Overview() {
  const { data: d, loading, reload } = useLoad('/incidents');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  if (loading && !d) return <div class="card"><Loading rows={8} /></div>;
  if (!d) return <div class="card"><Empty title="Could not load the Incident Map" /></div>;
  const a = d.attention, s = d.schedule, live = d.current, last = d.last_run;
  const by = Object.fromEntries(d.counts.by_state.map((x) => [x.code, x.n]));
  const workerSeen = d.worker.last_tick && Date.now() - new Date(d.worker.last_tick).getTime() < 5 * 60_000;
  const run = async () => {
    setBusy(true);
    const r = await api('POST', '/incidents/run', {});
    setBusy(false); setConfirm(false);
    if (!r.ok) return toast(errText(r), 'bad');
    toast(r.data.created ? 'Monthly check queued. The worker starts it within a minute.' : 'A check is already waiting or running');
    reload();
  };
  const shown = live ?? last;
  return (
    <div class="stack">
      <PageHeader title="Incident Map" sub="Documented cases in which an automated or AI system harmed people, from court rulings, regulator decisions, official inquiries and press reports. Cases name real organisations: nothing is public until a person publishes it here."
        actions={<><Button onClick={reload}><Icon name="refresh" size={15} />Refresh</Button><a class="btn btn--secondary" href="#/incident-map/cases?new=1"><Icon name="plus" size={15} />New case</a>{!live && <Button variant="primary" onClick={() => setConfirm(true)}>Run monthly check now</Button>}</>} />
      <IncidentNav value="" counts={{ cases: by.in_review || undefined, candidates: a.candidates || undefined }} />

      {d.counts.total === 0 && <div class="notice notice--info" role="status"><Icon name="info" size={18} /><span><strong>No cases on this server yet.</strong> Load the researchers' snapshot with the first data load (deploy/first-data.sh), or run <code>npm run incidents:import-snapshot</code>. Every imported case arrives in review.</span></div>}
      {!workerSeen && <div class="notice notice--warn" role="status"><Icon name="alert" size={18} /><span><strong>The worker has not reported in the last five minutes.</strong> The monthly check is carried out by the worker service. {d.worker.last_tick ? `It last ran ${ago(d.worker.last_tick)}.` : 'It has never run against this database.'} Until it runs, a queued check waits.</span></div>}
      {d.worker.job_paused && <div class="notice notice--warn" role="status"><Icon name="alert" size={18} /><span><strong>The Incident Map's monthly job is paused</strong> under AI &amp; automation. A queued check waits until it is resumed there.</span></div>}

      <div class="grid grid--4">
        <a class="card card__pad stat stat--link" href="#/incident-map/cases?state=in_review"><span>In review</span><strong>{num(by.in_review ?? 0)}</strong><small class="muted">waiting for a person · not public</small></a>
        <a class="card card__pad stat stat--link" href="#/incident-map/cases?state=published"><span>Published</span><strong>{num(by.published ?? 0)}</strong><small class="muted">public on the website and in the app</small></a>
        <a class="card card__pad stat stat--link" href="#/incident-map/cases?state=candidate"><span>Candidates and drafts</span><strong>{num(by.candidate ?? 0)}</strong><small class="muted">started by hand or from the intake</small></a>
        <Stat label="Rejected · unpublished" value={`${num(by.rejected ?? 0)} · ${num(by.unpublished ?? 0)}`} sub="kept with their reason, never public" />
      </div>

      <section class="card"><div class="card__head"><h2>Needs attention</h2></div>
        <div class="table-wrap"><table class="t"><tbody>
          <tr class="click" onClick={() => { location.hash = '#/incident-map/cases?state=in_review'; }}><td><strong>Cases waiting for review</strong><div class="muted" style="font-size:12.5px">Check each against its sources, then publish or reject.</div></td><td class="num"><Count n={a.in_review} /></td></tr>
          <tr class="click" onClick={() => { location.hash = '#/incident-map/cases?attention=1'; }}><td><strong>Status review due</strong><div class="muted" style="font-size:12.5px">Alleged or pending cases whose legal status is older than {s.status_review_months} months: has the appeal been decided, the case closed?</div></td><td class="num"><Count n={a.status_review_due} /></td></tr>
          {a.review_overdue > 0 && <tr class="click" onClick={() => { location.hash = '#/incident-map/cases?review=overdue'; }}><td><strong>Periodic review due</strong><div class="muted" style="font-size:12.5px">Published cases past their next review date (interval by status group). Check the sources and status, then mark the case reviewed.</div></td><td class="num"><Count n={a.review_overdue} /></td></tr>}
          {a.candidates_possible_duplicates > 0 && <tr class="click" onClick={() => { location.hash = '#/incident-map/candidates'; }}><td><strong>Candidates that may duplicate a case</strong><div class="muted" style="font-size:12.5px">Same title, or the same organisation within the date window. Confirm or dismiss before starting a case.</div></td><td class="num"><Count n={a.candidates_possible_duplicates} /></td></tr>}
          <tr class="click" onClick={() => { location.hash = '#/incident-map/cases?attention=1'; }}><td><strong>Published cases with a broken source link</strong><div class="muted" style="font-size:12.5px">{a.dead_primary_source ? `${a.dead_primary_source} of them have lost their first (strongest) source.` : 'Found by the monthly link check.'}</div></td><td class="num"><Count n={a.broken_links} /></td></tr>
          <tr class="click" onClick={() => { location.hash = '#/incident-map/candidates'; }}><td><strong>Candidates from official feeds</strong><div class="muted" style="font-size:12.5px">Items that matched the keyword rules. Dismiss them, or start a case.</div></td><td class="num"><Count n={a.candidates} /></td></tr>
          {a.held > 0 && <tr class="click" onClick={() => { location.hash = '#/incident-map/cases?state=&held=1'; }}><td><strong>Held for an editorial decision</strong><div class="muted" style="font-size:12.5px">Cases on the hold list (for example: the organisation prevailed, a contested context, a sensitive subject). They stay unpublished until you decide.</div></td><td class="num"><Count n={a.held} /></td></tr>}
          {a.import_pending > 0 && <tr class="click" onClick={() => { location.hash = '#/incident-map/cases?attention=1'; }}><td><strong>Published cases the researchers have since updated</strong><div class="muted" style="font-size:12.5px">An import never changes a published case. Open each one to apply or set aside the difference.</div></td><td class="num"><Count n={a.import_pending} /></td></tr>}
        </tbody></table></div></section>

      <div class="grid grid--2">
        <section class="card"><div class="card__head"><h2>By status group</h2></div>
          <div class="table-wrap"><table class="t"><thead><tr><th>Group</th><th class="num">Cases</th><th class="num">Published</th></tr></thead>
            <tbody>{d.counts.by_status_group.map((g) => <tr><td><Pill map={GROUP} v={g.code} /></td><td class="num">{num(g.n)}</td><td class="num">{num(g.published)}</td></tr>)}</tbody></table></div>
          <div class="card__pad muted" style="font-size:13px; border-top:1px solid var(--rule-2)">Rejected cases are not counted. Established: decided by a court or regulator, found by an official inquiry, or acknowledged by the organisation. Not upheld: the claim was rejected, no violation was found, or an earlier decision was annulled; shown so the record is complete, not a finding of harm.</div></section>

        <section class="card"><div class="card__head"><h2>Monthly check</h2>{shown && <Pill map={RUN} v={shown.status} />}</div>
          <div class="card__pad stack" style="gap:10px">
            <dl class="kv">
              <div><dt>Next scheduled</dt><dd>{s.next_scheduled ? `${fmtDateTime(s.next_scheduled)} (day ${s.day}, ${String(s.hour_utc).padStart(2, '0')}:00 UTC)` : 'Switched off'}</dd></div>
              <div><dt>{live ? 'Current run' : 'Last run'}</dt><dd>{shown ? `${fmtDateTime(shown.finished_at ?? shown.started_at ?? shown.requested_at)} · asked for by ${shown.requested_by}` : 'No check has run yet'}</dd></div>
              {last && <div><dt>Last result</dt><dd>{num(last.stats.feeds_ok ?? 0)} of {num(last.stats.feeds ?? 0)} feeds read · {num(last.stats.candidates_new ?? 0)} new candidates · {num(last.stats.links_checked ?? 0)} {last.stats.links_checked === 1 ? 'link' : 'links'} checked, {num(last.stats.links_broken ?? 0)} broken · {num(last.stats.status_review_due ?? 0)} status reviews due</dd></div>}
            </dl>
            <p class="muted" style="margin:0; font-size:13px">Same clock as the Intelligence Hub monthly run. The check reads official feeds for candidates, opens every source link of the published cases again, flags old statuses and stores a snapshot of the published data. It uses no AI and never publishes, edits or removes a case.</p>
            {shown?.error && <div class="notice notice--red"><Icon name="alert" size={18} /><span>{shown.error}</span></div>}
          </div></section>
      </div>

      {shown?.feeds?.length > 0 && <section class="card"><div class="card__head"><h2>{live ? 'Current' : 'Last'} check, feed by feed</h2></div>
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Feeds of the last check"><table class="t"><thead><tr><th>Feed</th><th>Result</th><th class="num">Items read</th><th class="num">Matched</th><th class="num">New candidates</th></tr></thead>
          <tbody>{shown.feeds.map((f) => <tr><td><strong>{f.name}</strong><div class="muted" style="font-size:12px">{f.feed_id}</div></td>
            <td>{f.status === 'ok' ? <span class="pill pill--ok">Read</span> : <><span class="pill pill--bad">Failed</span><div class="err-text" style="font-size:12px">{f.error}</div></>}</td>
            <td class="num">{num(f.items)}</td><td class="num">{num(f.matched)}</td><td class="num">{num(f.new_candidates)}</td></tr>)}</tbody></table></div></section>}
      {shown?.log?.length > 0 && <section class="card"><div class="card__head"><h2>Run log</h2></div>
        <div class="card__pad" style="font-size:12.5px; max-height:220px; overflow:auto">{shown.log.map((l) => <div class={l.level === 'error' ? 'err-text' : 'muted'}>{fmtDateTime(l.at)} · {l.message}</div>)}</div></section>}

      {d.recent.length > 0 && <section class="card"><div class="card__head"><h2>Latest editorial activity</h2></div>
        <div class="table-wrap"><table class="t"><tbody>{d.recent.map((r) => <tr class="click" onClick={() => { location.hash = `#/incident-map/case/${r.id}`; }}>
          <td><strong>{r.actor}</strong> {ACTION[r.action] ?? r.action} <a class="ref" href={`#/incident-map/case/${r.id}`}>{r.id}</a> {r.title}{r.note && <div class="muted" style="font-size:12.5px">{String(r.note).slice(0, 160)}</div>}</td>
          <td class="muted" style="white-space:nowrap">{ago(r.at)}</td></tr>)}</tbody></table></div></section>}

      {d.runs.length > 1 && <section class="card"><div class="card__head"><h2>Earlier checks</h2></div>
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Earlier checks"><table class="t"><thead><tr><th>Asked for</th><th>By</th><th>Status</th><th class="num">New candidates</th><th class="num">Links broken</th><th class="num">Status reviews due</th></tr></thead>
          <tbody>{d.runs.map((r) => <tr><td>{fmtDateTime(r.requested_at)}</td><td>{r.requested_by}</td><td><Pill map={RUN} v={r.status} /></td><td class="num">{num(r.stats.candidates_new ?? 0)}</td><td class="num">{num(r.stats.links_broken ?? 0)}</td><td class="num">{num(r.stats.status_review_due ?? 0)}</td></tr>)}</tbody></table></div></section>}

      <Dialog open={confirm} title="Run the monthly check now?" onClose={() => setConfirm(false)}
        footer={<><Button variant="ghost" onClick={() => setConfirm(false)}>Cancel</Button><Button variant="primary" loading={busy} onClick={run}>Queue the check</Button></>}>
        <p style="margin:0">The worker reads the official feeds for new candidates, opens every source link of the published cases (and the links nobody has checked yet of cases in review), flags alleged or pending cases whose status is old, and stores a snapshot. It takes several minutes.
          It uses no AI and it never publishes or changes a case: it only prepares work for you.</p>
      </Dialog>
    </div>
  );
}
const Count = ({ n }) => <strong class={n > 0 ? 'is-red' : 'muted'} style="font-size:17px">{num(n ?? 0)}</strong>;
const ACTION = { import_withdrawn: 'moved back to review (the snapshot no longer passes the checklist)', published: 'published', published_anyway: 'published (with open checklist items)', unpublished: 'unpublished', rejected: 'rejected', reopened: 'reopened', edited: 'edited', created: 'started', status_changed: 'changed the legal status of',
  status_confirmed: 'confirmed the legal status of', corrected: 'added a correction to', note: 'left a note on', flag: 'flagged', correction_removed: 'removed a correction from',
  edited_anyway: 'edited (checklist items now open)', link_check: 'checked the links of' };

// ---------------------------------------------------------------- candidates inbox
function Candidates() {
  const [state, setState] = useState('new');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [start, setStart] = useState(null);
  const [dismissAll, setDismissAll] = useState(null);   // the ids about to be dismissed together, while the confirmation is open
  const [busy, setBusy] = useState(false);
  const [submit, setSubmit] = useState(null);   // the manual-source dialog (M2.3)
  const dq = useDebounced(q);
  const { data: d, loading, reload } = useLoad(`/incidents/candidates?state=${state}&page=${page}${dq ? `&q=${encodeURIComponent(dq)}` : ''}`);
  const send = async () => {
    setBusy(true);
    const meta = { title: submit.title.trim() || null, publisher: submit.publisher.trim() || null, note: submit.note.trim() || null };
    const r = submit.mode === 'file'
      ? await api('POST', `/incidents/candidates/upload?${new URLSearchParams(Object.entries({ ...meta, name: submit.file?.name }).filter(([, v]) => v)).toString()}`, undefined, { upload: submit.file })
      : await api('POST', '/incidents/candidates/submit', { url: submit.url.trim(), ...meta, keep_copy: submit.keep });
    setBusy(false);
    if (!r.ok) return toast(r.data?.error === 'duplicate' ? `Already known: ${r.data.message}.` : r.data?.message || errText(r), 'bad');
    toast(r.data.possible_duplicates?.length ? 'Added to the candidates, marked as a possible duplicate.' : 'Added to the candidates.');
    setSubmit(null); setState('new'); reload();
  };
  const decide = async (ids, action) => {
    const r = await api('POST', '/incidents/candidates/decide', { ids, action });
    if (!r.ok) return toast(errText(r), 'bad');
    toast(action === 'dismiss' ? (ids.length > 1 ? `${ids.length} candidates dismissed` : 'Candidate dismissed') : 'Candidate restored');
    reload();
  };
  const promote = async () => {
    setBusy(true);
    const r = await api('POST', '/incidents/cases', { title: start.title.trim(), country: start.country.trim().toUpperCase(), candidate_id: start.id, ...(start.confirm ? { confirm_not_duplicate: true } : {}) });
    setBusy(false);
    if (!r.ok && r.data?.error === 'possible_duplicate') return setStart({ ...start, dups: r.data.matches, needConfirm: true });
    if (!r.ok) return toast(r.data?.error === 'duplicate' ? `Not started: ${r.data.message}.` : r.data?.error === 'already_promoted' ? 'A case was already started from this candidate.' : IM_ERRORS[r.data?.error] ?? errText(r), 'bad');
    location.hash = `#/incident-map/case/${r.data.id}`;
  };
  const c = d?.counts ?? {};
  return (
    <div class="stack">
      <PageHeader title="Candidates" sub="Items from official feeds that matched the keyword rules in the monthly check, and sources submitted by hand. A candidate is never public. Dismiss it, or start a case from it: the item becomes the first source of the new case."
        actions={<Button variant="primary" onClick={() => setSubmit({ mode: 'url', url: '', file: null, title: '', publisher: '', note: '', keep: false })}><Icon name="plus" size={15} />Submit a source</Button>} />
      <IncidentNav value="candidates" counts={{ candidates: c.new || undefined }} />
      <div class="toolbar">
        <div class="seg" role="group" aria-label="Which candidates">{[['new', `Waiting (${num(c.new ?? 0)})`], ['dismissed', `Dismissed (${num(c.dismissed ?? 0)})`], ['promoted', `Became a case (${num(c.promoted ?? 0)})`]].map(([k, label]) =>
          <button type="button" class={`btn btn--sm ${state === k ? 'btn--primary' : 'btn--secondary'}`} aria-pressed={state === k} onClick={() => { setState(k); setPage(1); }}>{label}</button>)}</div>
        <Search value={q} onInput={(v) => { setQ(v); setPage(1); }} placeholder="Search title, publisher or address" />
        {state === 'new' && d?.items.length > 1 && <Button size="sm" onClick={() => setDismissAll(d.items.map((i) => i.id))}>Dismiss all {d.items.length} on this page</Button>}
      </div>
      <section class="card">
        {loading && !d ? <Loading rows={6} /> : !d?.items.length ? <Empty icon="inbox" title={state === 'new' ? 'No candidates waiting' : 'Nothing here'} text={state === 'new' ? 'The monthly check adds items from the official feeds that match the keyword rules.' : undefined} /> :
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Candidates"><table class="t"><thead><tr><th>Item</th><th>Matched</th><th>Published</th><th></th></tr></thead>
            <tbody>{d.items.map((i) => <tr>
              <td style="max-width:560px; min-width:240px"><a href={i.url} target="_blank" rel="noopener noreferrer"><strong>{i.title}</strong> <Icon name="ext" size={13} /></a>
                <div class="muted" style="font-size:12.5px">{i.publisher}{i.country ? ` · ${i.country}` : ''}{i.feed_name ? ` · feed: ${i.feed_name}` : ''}</div>
                {i.summary && <div class="muted" style="font-size:12.5px; margin-top:2px">{i.summary.slice(0, 220)}</div>}
                {i.origin === 'manual' && <div style="font-size:12.5px; margin-top:4px"><span class="pill pill--info">Submitted by hand</span> <span class="muted">{i.submitted_by}{i.note ? ` · ${i.note.slice(0, 160)}` : ''}</span></div>}
                {i.possible_duplicates?.length > 0 && <div style="font-size:12.5px; margin-top:4px"><span class="pill pill--work">Possible duplicate</span> {i.possible_duplicates.map((m) => m.case_id ? <a class="ref" href={`#/incident-map/case/${m.case_id}`} title={m.detail} style="margin-left:6px">{m.case_id}</a> : <span class="muted" style="margin-left:6px" title={m.detail}>candidate {m.candidate_id}</span>)}</div>}</td>
              <td><div class="chips">{i.matched_keywords.map((k) => <span class="pill pill--info">{k}</span>)}</div></td>
              <td style="white-space:nowrap">{i.published_at ? fmtDate(i.published_at) : <span class="muted">no date</span>}<div class="muted" style="font-size:12px">found {ago(i.fetched_at)}</div></td>
              <td style="white-space:nowrap; text-align:right">{state === 'new' ? <div class="row" style="justify-content:flex-end"><Button size="sm" onClick={() => decide([i.id], 'dismiss')}>Dismiss</Button><Button size="sm" variant="primary" onClick={() => setStart({ id: i.id, title: i.title.slice(0, 90), country: i.country ?? '', dups: i.possible_duplicates ?? [], needConfirm: (i.possible_duplicates ?? []).length > 0, confirm: false })}>Start a case</Button></div>
                : state === 'dismissed' ? <><div class="muted" style="font-size:12px">by {i.decided_by}</div><Button size="sm" onClick={() => decide([i.id], 'restore')}>Restore</Button></>
                : <a class="ref" href={`#/incident-map/case/${i.promoted_case_id}`}>{i.promoted_case_id}</a>}</td>
            </tr>)}</tbody></table></div>}
        {d && <Pager page={d.page} total={d.total} pageSize={d.pageSize} onPage={setPage} />}
      </section>
      <Dialog open={!!dismissAll} title={dismissAll ? `Dismiss all ${dismissAll.length} candidates on this page?` : ''} onClose={() => setDismissAll(null)}
        footer={<><Button variant="ghost" onClick={() => setDismissAll(null)}>Cancel</Button><Button variant="red" onClick={async () => { const ids = dismissAll; setDismissAll(null); await decide(ids, 'dismiss'); }}>Dismiss {dismissAll?.length ?? 0}</Button></>}>
        <p style="margin:0">The {dismissAll?.length ?? 0} candidates shown on this page move to “Dismissed”. Nothing is deleted and nothing was public: each can be restored from there, and none of them is offered again by a later monthly check.</p>
      </Dialog>
      <Dialog open={!!start} title="Start a case from this candidate" onClose={() => setStart(null)}
        footer={<><Button variant="ghost" onClick={() => setStart(null)}>Cancel</Button><Button variant="primary" loading={busy} disabled={!start?.title.trim() || !/^[A-Za-z]{2}$/.test(start?.country.trim() ?? '') || (start?.needConfirm && !start?.confirm)} onClick={promote}>Start the case</Button></>}>
        {start && <div class="stack" style="gap:12px">
          <p style="margin:0">A new case is created as a <strong>candidate</strong> (not public) with this item as its first source. You then fill in the fields, send it to review and publish it.</p>
          <Field label="Working title" hint="Neutral and descriptive, 90 characters at most. You can change it later."><input class="input" maxLength={300} value={start.title} onInput={(e) => setStart({ ...start, title: e.currentTarget.value })} /></Field>
          <Field label="Country (two-letter code)" hint="Where the harm occurred, for example NL, US, GB."><input class="input" style="max-width:120px; text-transform:uppercase" maxLength={2} value={start.country} onInput={(e) => setStart({ ...start, country: e.currentTarget.value })} /></Field>
          {start.needConfirm && <div class="notice notice--warn"><Icon name="alert" size={18} /><span><strong>Possibly the same matter as:</strong> {start.dups.map((m) => m.detail).join('; ')}. Open those first. If it is a later development of an existing case, add it there as a source or timeline step instead.
            <label class="row" style="margin-top:8px; gap:8px"><input type="checkbox" checked={!!start.confirm} onChange={(e) => setStart({ ...start, confirm: e.currentTarget.checked })} />I checked: this is a different matter.</label></span></div>}
        </div>}
      </Dialog>
      <Dialog open={!!submit} title="Submit a source" onClose={() => setSubmit(null)}
        footer={<><Button variant="ghost" onClick={() => setSubmit(null)}>Cancel</Button><Button variant="primary" loading={busy} disabled={submit?.mode === 'file' ? !submit?.file : !/^https?:\/\//.test(submit?.url.trim() ?? '')} onClick={send}>Add to the candidates</Button></>}>
        {submit && <div class="stack" style="gap:12px">
          <p style="margin:0" class="muted">The source is stored and becomes a candidate in this list. It is checked against the existing cases and candidates first. Nothing is published.</p>
          <div class="seg" role="group" aria-label="Kind of source">{[['url', 'A web address'], ['file', 'A document']].map(([k, label]) =>
            <button type="button" class={`btn btn--sm ${submit.mode === k ? 'btn--primary' : 'btn--secondary'}`} aria-pressed={submit.mode === k} onClick={() => setSubmit({ ...submit, mode: k })}>{label}</button>)}</div>
          {submit.mode === 'url' ? <>
            <Field label="Address" hint="A public page or document, starting with https://. It is read once, respecting robots.txt."><input class="input" type="url" value={submit.url} onInput={(e) => setSubmit({ ...submit, url: e.currentTarget.value })} /></Field>
            <label class="row" style="gap:8px; font-size:13.5px"><input type="checkbox" checked={submit.keep} onChange={(e) => setSubmit({ ...submit, keep: e.currentTarget.checked })} />The site's terms permit keeping a copy (otherwise only its details and checksum are kept)</label>
          </> : <Field label="Document" hint="PDF, Word, OpenDocument, HTML, text or an image, up to 10 MB. It is kept internally, not published."><input class="input" type="file" accept=".pdf,.doc,.docx,.odt,.html,.htm,.txt,.eml,.png,.jpg,.jpeg" onChange={(e) => setSubmit({ ...submit, file: e.currentTarget.files?.[0] ?? null })} /></Field>}
          <Field label="Title (optional)" hint="Taken from the document when left empty."><input class="input" maxLength={400} value={submit.title} onInput={(e) => setSubmit({ ...submit, title: e.currentTarget.value })} /></Field>
          <Field label="Publisher (optional)"><input class="input" maxLength={300} value={submit.publisher} onInput={(e) => setSubmit({ ...submit, publisher: e.currentTarget.value })} /></Field>
          <Field label="Note for the reviewer (optional)"><textarea class="textarea" style="min-height:60px" maxLength={2000} value={submit.note} onInput={(e) => setSubmit({ ...submit, note: e.currentTarget.value })} /></Field>
        </div>}
      </Dialog>
    </div>
  );
}

// ---------------------------------------------------------------- feeds and settings
function Feeds({ me }) {
  const { data: d, loading, reload } = useLoad('/incidents/feeds');
  const [rm, setRm] = useState(null);
  const canIntervals = ['admin', 'super_admin'].includes(me?.role);
  const [add, setAdd] = useState(null);
  const [kw, setKw] = useState(null);
  const [months, setMonths] = useState(null);
  const [busy, setBusy] = useState(false);
  const [remove, setRemove] = useState(null);
  if (loading && !d) return <div class="card"><Loading rows={8} /></div>;
  if (!d) return <div class="card"><Empty title="Could not load the feeds" /></div>;
  const call = async (method, path, body, msg) => {
    setBusy(true);
    const r = await api(method, path, body);
    setBusy(false);
    if (!r.ok) { toast(r.data?.message || IM_ERRORS[r.data?.error] || errText(r), 'bad'); return false; }
    toast(msg); reload(); return true;
  };
  const on = d.feeds.filter((f) => f.enabled).length;
  return (
    <div class="stack">
      <PageHeader title="Feeds and settings" sub="The official feeds and pages the monthly check reads for candidate cases, the keyword rules that decide what is kept, and how old a pending status may be before it is flagged for review."
        actions={<Button variant="primary" onClick={() => setAdd({ name: '', url: '', kind: 'rss', publisher: '', country: '', language: '' })}><Icon name="plus" size={15} />Add a feed</Button>} />
      <IncidentNav value="feeds" />
      <section class="card"><div class="card__head"><h2>Watched feeds</h2><span class="muted" style="font-size:13px">{on} switched on · {d.feeds.length - on} off</span></div>
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Watched feeds"><table class="t"><thead><tr><th>Feed</th><th>Kind</th><th>Last read</th><th class="num">Items · matched</th><th class="num">Candidates</th><th></th></tr></thead>
          <tbody>{d.feeds.map((f) => <tr class={f.enabled ? '' : 'is-off'}>
            <td style="max-width:420px; min-width:230px"><strong>{f.name}</strong><div class="muted" style="font-size:12.5px">{f.publisher}{f.country ? ` · ${f.country}` : ''}</div>
              <div style="font-size:12px; word-break:break-all"><a href={f.url} target="_blank" rel="noopener noreferrer" style="text-decoration:none">{f.url}</a></div>
              {!f.enabled && f.disabled_reason && <div class="muted" style="font-size:12.5px; margin-top:4px"><strong>Off:</strong> {f.disabled_reason}</div>}</td>
            <td>{f.kind === 'rss' ? 'RSS feed' : 'Web page'}</td>
            <td>{f.last_fetched_at ? <>{f.last_status === 'ok' ? <span class="pill pill--ok">Read</span> : <span class="pill pill--bad">Failed</span>}<div class="muted" style="font-size:12px">{ago(f.last_fetched_at)}</div>{f.last_error && <div class="err-text" style="font-size:12px">{f.last_error}</div>}</> : <span class="muted">not read yet</span>}</td>
            <td class="num">{f.last_items != null ? `${num(f.last_items)} · ${num(f.last_matches ?? 0)}` : '—'}</td>
            <td class="num">{num(f.candidates)}{f.waiting > 0 && <div class="muted" style="font-size:12px">{f.waiting} waiting</div>}</td>
            <td style="white-space:nowrap; text-align:right"><div class="row" style="justify-content:flex-end"><Button size="sm" disabled={busy} onClick={() => call('PUT', `/incidents/feeds/${f.id}`, { enabled: !f.enabled }, f.enabled ? 'Feed switched off' : 'Feed switched on')}>{f.enabled ? 'Switch off' : 'Switch on'}</Button>
              <Button size="sm" variant="danger" onClick={() => setRemove(f)}>Remove</Button></div></td>
          </tr>)}</tbody></table></div></section>

      <div class="grid grid--2">
        <section class="card"><div class="card__head"><h2>Keyword rules</h2>{kw == null ? <Button size="sm" onClick={() => setKw(d.settings.keywords.join('\n'))}><Icon name="edit" size={14} />Edit</Button> : null}</div>
          <div class="card__pad stack" style="gap:12px">
            <p class="muted" style="margin:0; font-size:13px">An item is kept as a candidate when its title or summary contains one of these words or phrases. Whole words only; a word of six letters or more also finds longer forms ("algorithm" finds "algorithms"). Short words in capitals (AI, KI) are matched exactly as written.</p>
            {kw == null ? <div class="chips">{d.settings.keywords.map((k) => <span class="pill pill--off">{k}</span>)}</div> : <>
              <Field label="One word or phrase per line"><textarea class="textarea" style="min-height:260px; font-size:13.5px" value={kw} onInput={(e) => setKw(e.currentTarget.value)} /></Field>
              <div class="row"><Button variant="primary" loading={busy} onClick={async () => { const keywords = [...new Set(kw.split('\n').map((x) => x.trim()).filter((x) => x.length >= 2))]; if (!keywords.length) return toast('Keep at least one keyword.', 'bad'); if (await call('PUT', '/incidents/settings', { keywords }, 'Keyword rules saved')) setKw(null); }}>Save keywords</Button><Button variant="ghost" onClick={() => setKw(null)}>Cancel</Button></div></>}
          </div></section>
        <section class="card"><div class="card__head"><h2>Status review</h2></div>
          <div class="card__pad stack" style="gap:12px">
            <p class="muted" style="margin:0; font-size:13px">Cases that are alleged or pending (under appeal, settled, in litigation, under investigation) move on. The monthly check flags every such case whose legal status is older than this, so someone looks whether the matter has been decided.</p>
            <Field label="Flag a pending status after (months)"><input class="input" type="number" min={1} max={60} style="max-width:120px" value={months ?? d.settings.statusReviewMonths} onInput={(e) => setMonths(e.currentTarget.value)} /></Field>
            <div><Button variant="primary" loading={busy} disabled={months == null || Number(months) === d.settings.statusReviewMonths || !(Number(months) >= 1 && Number(months) <= 60)} onClick={async () => { if (await call('PUT', '/incidents/settings', { statusReviewMonths: Number(months) }, 'Saved')) setMonths(null); }}>Save</Button></div>
            <p class="muted" style="margin:0; font-size:13px">The day and hour of the monthly check are the shared schedule of the three databases: <a href="#/databases">Settings → Databases: updates</a>.</p>
          </div></section>
        <section class="card"><div class="card__head"><h2>Periodic review</h2>{!canIntervals && <span class="muted" style="font-size:13px">changed by an administrator</span>}</div>
          <div class="card__pad stack" style="gap:12px">
            <p class="muted" style="margin:0; font-size:13px">Every published case is due for a new look this many months after its last review (or its first publication). Cases past their date appear in All reviews and in the data quality report. Internal only.</p>
            {[['alleged_or_pending', 'Alleged or pending'], ['established', 'Established'], ['reported', 'Reported'], ['not_upheld', 'Not upheld']].map(([k, label]) =>
              <Field label={`${label} (months)`}><input class="input" type="number" min={1} max={120} style="max-width:120px" disabled={!canIntervals} value={rm?.[k] ?? d.settings.reviewMonths?.[k]} onInput={(e) => setRm({ ...(rm ?? d.settings.reviewMonths), [k]: e.currentTarget.value })} /></Field>)}
            {canIntervals && <div><Button variant="primary" loading={busy} disabled={!rm || Object.values(rm).some((v) => !(Number(v) >= 1 && Number(v) <= 120))} onClick={async () => {
              if (await call('PUT', '/incidents/settings', { reviewMonths: Object.fromEntries(Object.entries(rm).map(([k, v]) => [k, Number(v)])) }, 'Review intervals saved')) setRm(null); }}>Save</Button></div>}
          </div></section>
      </div>

      <Dialog open={!!add} title="Add a feed" onClose={() => setAdd(null)}
        footer={<><Button variant="ghost" onClick={() => setAdd(null)}>Cancel</Button><Button variant="primary" loading={busy} disabled={!add?.name.trim() || !/^https?:\/\//.test(add?.url.trim() ?? '')} onClick={async () => {
          if (await call('POST', '/incidents/feeds', { name: add.name.trim(), url: add.url.trim(), kind: add.kind, publisher: add.publisher.trim() || null, country: add.country.trim() ? add.country.trim().toUpperCase() : null, language: add.language.trim() || null }, 'Feed added')) setAdd(null); }}>Add the feed</Button></>}>
        {add && <div class="stack" style="gap:12px">
          <p style="margin:0" class="muted">Use the official press or decisions feed of a court or regulator. It is read once a month, politely, and only its matching items become candidates.</p>
          <Field label="Name"><input class="input" value={add.name} onInput={(e) => setAdd({ ...add, name: e.currentTarget.value })} /></Field>
          <Field label="Address" hint="Starts with https://"><input class="input" type="url" value={add.url} onInput={(e) => setAdd({ ...add, url: e.currentTarget.value })} /></Field>
          <Field label="Kind" hint="Choose Web page when the body has no feed: the links on the page are read instead."><select class="select" value={add.kind} onChange={(e) => setAdd({ ...add, kind: e.currentTarget.value })}><option value="rss">RSS or Atom feed</option><option value="html">Web page with a list of news items</option></select></Field>
          <Field label="Publisher"><input class="input" value={add.publisher} onInput={(e) => setAdd({ ...add, publisher: e.currentTarget.value })} /></Field>
          <div class="row"><Field label="Country code (optional)"><input class="input" maxLength={2} style="max-width:110px; text-transform:uppercase" value={add.country} onInput={(e) => setAdd({ ...add, country: e.currentTarget.value })} /></Field>
            <Field label="Language (optional)"><input class="input" maxLength={5} style="max-width:110px" value={add.language} onInput={(e) => setAdd({ ...add, language: e.currentTarget.value })} /></Field></div>
        </div>}
      </Dialog>
      <Dialog open={!!remove} title="Remove this feed?" onClose={() => setRemove(null)}
        footer={<><Button variant="ghost" onClick={() => setRemove(null)}>Cancel</Button><Button variant="red" loading={busy} onClick={async () => { if (await call('DELETE', `/incidents/feeds/${remove.id}`, undefined, 'Feed removed')) setRemove(null); }}>Remove</Button></>}>
        {remove && <p style="margin:0"><strong>{remove.name}</strong> will no longer be read. Candidates already found stay in the inbox. To stop reading it for a while, switch it off instead.</p>}
      </Dialog>
    </div>
  );
}
