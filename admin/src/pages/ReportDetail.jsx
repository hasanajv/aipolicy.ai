import { useState, useEffect, useRef } from 'preact/hooks';
import { AddFirewallDialog } from './Firewall.jsx';
import { api, useLoad, PageHeader, Loading, Button, Dialog, Field, Icon, StatusPill, Severity, STATUS, PATH, fmtDate, fmtDateTime, ago, toast, errText } from '../ui.jsx';

const SIDE_EXITS = [
  { to: 'held', label: 'Put on hold', hint: 'Pause it — for example while you wait for the reporter.' },
  { to: 'merged', label: 'Mark as duplicate', hint: 'The same incident is already in another report.' },
  { to: 'rejected', label: 'Decline', hint: 'Not taken forward. Your reason is kept in the history.' },
];
const FACTS = [
  ['decisionOutcome', 'What the decision was'], ['aiInvolvement', 'How AI was involved'], ['timing', 'When'], ['confidence', 'Reporter’s confidence'],
  ['role', 'Reporter is'], ['peopleAffected', 'People affected'], ['humanReview', 'Human review offered'], ['age', 'Age band'], ['gender', 'Gender'],
];
const list = (a) => (a && a.length ? a.join(', ') : '—');

function MoveDialog({ report, target, onClose, onDone, needsReason }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { setReason(''); setError(''); }, [target]);
  const must = target && needsReason.includes(target);
  const go = async () => {
    if (must && !reason.trim()) return setError('Please write a short reason.');
    setBusy(true);
    const r = await api('POST', `/reports/${report.id}/status`, { to: target, reason: reason.trim() || undefined });
    setBusy(false);
    if (!r.ok) return setError(errText(r));
    toast(`Moved to ${STATUS[target].label}`);
    onDone();
  };
  return (
    <Dialog open={!!target} onClose={onClose} title={target ? `Move to “${STATUS[target].label}”` : ''}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant={target === 'rejected' ? 'red' : 'primary'} loading={busy} onClick={go}>Move report</Button></>}>
      {target && <>
        <p style="margin:0" class="muted">{STATUS[target].help}</p>
        <Field label={must ? 'Reason (required)' : 'Note for the history (optional)'} hint="Visible to the team only, never to the reporter." error={error}>
          <textarea class="textarea" value={reason} onInput={(e) => setReason(e.currentTarget.value)} maxLength={2000} />
        </Field>
        {target === 'published' && <div class="notice notice--warn"><Icon name="alert" size={18} />Check the consents first: publishing needs “publish” consent, and quotes need “quote” consent.</div>}
      </>}
    </Dialog>
  );
}

export default function ReportDetail({ id }) {
  const { data: r, loading, error, reload } = useLoad(`/reports/${id}`);
  const { data: meta } = useLoad('/meta');
  const { data: people } = useLoad('/assignees');
  const [target, setTarget] = useState(null);
  const [reply, setReply] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState('');
  const [fw, setFw] = useState(false);
  const threadRef = useRef(null);
  useEffect(() => { if (threadRef.current) threadRef.current.scrollTop = threadRef.current.scrollHeight; }, [r?.messages?.length]);

  if (loading && !r) return <div class="card"><Loading rows={8} /></div>;
  if (error || !r) return <div class="card card__pad"><h1 style="font-size:20px">Report not found</h1><p class="muted">It may have been deleted by the reporter. <a href="#/reports">Back to all reports</a></p></div>;

  const step = PATH.indexOf(r.status);
  const next = step >= 0 && step < PATH.length - 1 ? PATH[step + 1] : null;
  const offPath = step < 0;

  const send = async () => {
    if (!reply.trim()) return;
    setBusy('reply');
    const res = await api('POST', `/reports/${r.id}/messages`, { body: reply.trim() });
    setBusy('');
    if (!res.ok) return toast(errText(res), 'bad');
    setReply(''); toast('Message sent'); reload();
  };
  const addNote = async () => {
    if (!note.trim()) return;
    setBusy('note');
    const res = await api('POST', `/reports/${r.id}/note`, { text: note.trim() });
    setBusy('');
    if (!res.ok) return toast(errText(res), 'bad');
    setNote(''); toast('Note added'); reload();
  };
  const assign = async (userId) => {
    const res = await api('POST', `/reports/${r.id}/assign`, { userId: userId || null });
    if (!res.ok) return toast(errText(res), 'bad');
    toast(userId ? 'Assigned' : 'Unassigned'); reload();
  };

  return (
    <div class="stack" style="gap:18px">
      <PageHeader back={{ href: '#/reports', label: 'All reports' }}
        title={<span class="row" style="gap:12px"><span style="font-family:var(--mono)">{r.ref}</span><StatusPill s={r.status} /></span>}
        sub={<>Received {fmtDate(r.submittedOn)} · {r.facts.sector} · {r.facts.country} · Severity {r.facts.severity}/5 <Severity n={r.facts.severity} /></>}
        actions={
          <label class="row" style="gap:8px; font-size:13px; font-weight:600">Handled by
            <select class="select" style="width:auto; min-width:170px" value={r.assignee?.id || ''} onChange={(e) => assign(e.currentTarget.value)}>
              <option value="">Nobody yet</option>{(people?.items ?? []).map((p) => <option value={p.id}>{p.name}</option>)}
            </select>
          </label>
        } />

      <section class="card card__pad stack" aria-label="Progress">
        <ol class="steps" tabIndex={0} aria-label="Progress steps">
          {PATH.map((s, i) => <li class={offPath ? '' : i < step ? 'done' : i === step ? 'now' : ''}><i />{STATUS[s].label}</li>)}
        </ol>
        {offPath && <div class="notice notice--warn"><Icon name="info" size={18} /><span><strong>{STATUS[r.status].label}.</strong> {STATUS[r.status].help} You can move it back onto the path below.</span></div>}
        <div class="row">
          {next && <Button variant="primary" onClick={() => setTarget(next)}>Move to {STATUS[next].label} <Icon name="go" size={16} /></Button>}
          {offPath && <Button variant="primary" onClick={() => setTarget('triage')}>Back to Triage</Button>}
          {SIDE_EXITS.filter((x) => x.to !== r.status).map((x) => <Button variant={x.to === 'rejected' ? 'danger' : 'secondary'} title={x.hint} onClick={() => setTarget(x.to)}>{x.label}</Button>)}
          <span class="spacer" />
          <label class="row muted" style="gap:8px; font-size:13px">Or jump to
            <select class="select" style="width:auto" value="" onChange={(e) => e.currentTarget.value && setTarget(e.currentTarget.value)}>
              <option value="">Choose a step…</option>{(meta?.statuses ?? PATH).filter((s) => s !== r.status).map((s) => <option value={s}>{STATUS[s].label}</option>)}
            </select>
          </label>
        </div>
      </section>

      {r.redacted && <div class="notice notice--warn"><Icon name="lock" size={18} />The reporter’s own words were deleted on schedule. Only the coded answers remain.</div>}

      <div class="split">
        <div class="stack">
          <section class="card">
            <div class="card__head"><h2>What happened</h2><span class="muted" style="font-size:12.5px"><Icon name="eye" size={13} /> Your opening of this report is recorded</span></div>
            <div class="card__pad stack">
              {r.text.story ? <div class="story">{r.text.story}</div> : <p class="muted" style="margin:0">No narrative stored.</p>}
              {r.text.notes && <div><div class="fact"><span>Anything else the reporter added</span></div><div class="story" style="font-size:14px">{r.text.notes}</div></div>}
              <div class="facts">
                <div class="fact"><span>Organisation</span><div>{r.text.org || '—'}{r.text.org && <div><button type="button" class="linkbtn" style="font-size:12.5px" onClick={() => setFw(true)}>Add to the firewall register</button></div>}</div></div>
                <div class="fact"><span>System or tool</span><div>{r.text.system || '—'}</div></div>
                {r.text.link && <div class="fact"><span>Link given</span><div style="word-break:break-all">{r.text.link} <span class="muted">(not opened automatically)</span></div></div>}
                {r.text.contact && <div class="fact"><span>Contact (consented)</span><div>{r.text.contact}</div></div>}
              </div>
            </div>
          </section>

          <section class="card">
            <div class="card__head"><h2>Answers</h2></div>
            <div class="card__pad stack">
              <div class="facts">{FACTS.map(([k, label]) => <div class="fact"><span>{label}</span><div>{r.facts[k] || '—'}</div></div>)}</div>
              <div class="facts">
                <div class="fact"><span>Grounds of bias</span><div>{list(r.facts.biasBasis)}</div></div>
                <div class="fact"><span>Evidence they have</span><div>{list(r.facts.evidence)}</div></div>
                <div class="fact"><span>What they want</span><div>{list(r.facts.desiredOutcomes)}</div></div>
              </div>
            </div>
          </section>

          <section class="card">
            <div class="card__head"><h2>Consents</h2><span class="muted" style="font-size:12.5px">Form version {r.consents.version}</span></div>
            <div class="card__pad facts">
              {[['research', 'Use in research'], ['publish', 'Publish anonymised'], ['share', 'Share with research partners'], ['quote', 'Quote their words'], ['contact', 'Contact them']].map(([k, label]) => (
                <div class="row" style="gap:8px"><span class={`dot ${r.consents[k] ? 'dot--ok' : 'dot--off'}`} /><span>{label}: <strong>{r.consents[k] ? 'Yes' : 'No'}</strong></span></div>
              ))}
              <div class="row" style="gap:8px"><span class={`dot ${r.wantHelp ? 'dot--warn' : 'dot--off'}`} /><span>Asked for legal or advocacy help: <strong>{r.wantHelp ? 'Yes' : 'No'}</strong></span></div>
            </div>
          </section>
        </div>

        <div class="stack">
          <section class="card">
            <div class="card__head"><h2>Conversation with the reporter</h2></div>
            <div class="card__pad stack">
              {r.messages.length ? (
                <div class="thread" ref={threadRef}>
                  {r.messages.map((m) => <div class={`msg ${m.from === 'reporter' ? 'msg--in' : 'msg--out'}`}>{m.body}<small>{m.from === 'reporter' ? 'Reporter' : 'aipolicy'} · {fmtDateTime(m.sentAt)}{m.from === 'aipolicy' ? (m.readAt ? ' · Seen' : ' · Not seen yet') : ''}</small></div>)}
                </div>
              ) : <p class="muted" style="margin:0">No messages yet.</p>}
              {!r.redacted && <>
                <Field label="Write to the reporter" hint="They see it the next time they check their reference ID on the website. They are not e-mailed, so no identity is needed.">
                  <textarea class="textarea" value={reply} onInput={(e) => setReply(e.currentTarget.value)} maxLength={5000} placeholder="Thank you for your report…" />
                </Field>
                <div class="row"><span class="spacer" /><Button variant="primary" loading={busy === 'reply'} disabled={!reply.trim()} onClick={send}><Icon name="send" size={16} />Send message</Button></div>
              </>}
            </div>
          </section>

          <section class="card">
            <div class="card__head"><h2>History & team notes</h2></div>
            <div class="card__pad stack">
              <ul class="timeline">
                {r.events.slice().reverse().map((e) => (
                  <li class={e.action === 'note' ? 'note' : e.action === 'status' || e.action === 'received' ? 'status' : ''}>
                    <i aria-hidden="true" />
                    <div>
                      <strong>{e.action === 'received' ? 'Report received' : e.action === 'status' ? `Moved to ${STATUS[e.to_status]?.label ?? e.to_status}` : e.action === 'assigned' ? `Assigned ${e.rationale}` : 'Note'}</strong>
                      {e.action !== 'assigned' && e.rationale && <p>{e.rationale}</p>}
                      <small>{e.actor === 'system' ? 'Automatic' : e.actor} · {ago(e.occurred_at)}</small>
                    </div>
                  </li>
                ))}
              </ul>
              <Field label="Add a note for the team" hint="Never shown to the reporter.">
                <textarea class="textarea" style="min-height:70px" value={note} onInput={(e) => setNote(e.currentTarget.value)} maxLength={4000} />
              </Field>
              <div class="row"><span class="spacer" /><Button loading={busy === 'note'} disabled={!note.trim()} onClick={addNote}><Icon name="note" size={16} />Add note</Button></div>
              <p class="muted" style="margin:0; font-size:12.5px">Kept until {fmtDate(r.expiresOn)}, then the reporter’s own words are deleted automatically.</p>
            </div>
          </section>
        </div>
      </div>

      <AddFirewallDialog open={fw} onClose={() => setFw(false)} onDone={() => setFw(false)} prefill={{ organisation: r.text.org, report_ref: r.ref, reason: 'registry_investigation' }} />
      <MoveDialog report={r} target={target} needsReason={meta?.needsReason ?? ['held', 'merged', 'rejected']} onClose={() => setTarget(null)} onDone={() => { setTarget(null); reload(); }} />
    </div>
  );
}
