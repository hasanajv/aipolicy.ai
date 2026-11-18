// Bias reports: the case file. Everything about one report on one screen: where it stands and what to do next,
// the reporter's own words, every coded answer, the analyst's coding, related reports, the conversation with
// the reporter (anonymous, through their reference ID) and the full history.
import { useState, useEffect, useRef } from 'preact/hooks';
import { AddFirewallDialog } from './Firewall.jsx';
import { Priority, Verification, VERIFICATION } from './Reports.jsx';
import { api, useLoad, PageHeader, Loading, Button, Dialog, Field, Icon, StatusPill, Severity, STATUS, PATH, fmtDate, fmtDateTime, ago, toast, errText } from '../ui.jsx';

const SIDE_EXITS = [
  { to: 'held', label: 'Put on hold', hint: 'Pause it — for example while you wait for the reporter.' },
  { to: 'rejected', label: 'Decline', hint: 'Not taken forward. Your reason is kept in the history.' },
];
const AI_ROLE = { unknown: 'Not yet assessed', likely: 'Likely automated', confirmed: 'Confirmed automated', not_ai: 'Not an automated decision' };
const TEMPLATES = [
  ['Acknowledge', 'Thank you for your report. A member of our team has read it and will check it over the coming days. You can follow its progress here with your reference ID.'],
  ['Ask for detail', 'Thank you for your report. To check it, could you tell us roughly when this happened and what the decision letter or message said? Please leave out names, addresses and account numbers.'],
  ['Point to help', 'Thank you for your report. You asked for help: depending on your country, an equality body, a data protection authority or a consumer organisation can advise you for free. Tell us your country and we will name the right one.'],
  ['Closing', 'Thank you. We have finished checking your report and it is now part of the Bias Registry’s anonymised statistics. You can still delete it at any time with your reference ID.'],
];

const answer = (r, id) => r.sections.flatMap((s) => s.items).find((i) => i.id === id);
const one = (r, id) => answer(r, id)?.answer[0] ?? '—';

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
        {target === 'published' && !report.consents.publish && <div class="notice notice--warn"><Icon name="alert" size={18} />This reporter did not agree to an anonymised summary: the report stays out of the public statistics either way.</div>}
      </>}
    </Dialog>
  );
}

function DuplicateDialog({ report, open, onClose, onDone }) {
  const [ref, setRef] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { setRef(report.related.sameText[0]?.ref ?? report.related.sameOrganisation[0]?.ref ?? ''); setError(''); }, [open]);
  const go = async () => {
    setBusy(true);
    const r = await api('POST', `/reports/${report.id}/duplicate`, { of: ref.trim() });
    setBusy(false);
    if (!r.ok) return setError(r.status === 404 ? 'No other report has this reference.' : errText(r));
    toast(`Combined with ${r.data.of}`); onDone();
  };
  return (
    <Dialog open={open} onClose={onClose} title="Mark as a duplicate"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} disabled={!ref.trim()} onClick={go}>Combine</Button></>}>
      <p class="muted" style="margin:0">Use this when another report describes the same incident. This report is closed as “Duplicate”, linked to the other one, and stays in the history.</p>
      <Field label="Reference of the report to keep" hint="For example AIP-7KQ2XM." error={error}>
        <input class="input" style="font-family:var(--mono)" value={ref} onInput={(e) => setRef(e.currentTarget.value)} maxLength={40} />
      </Field>
    </Dialog>
  );
}

function Coding({ r, onSaved }) {
  const [c, setC] = useState(() => ({ ...r.coding, tagsText: r.coding.tags.join(', ') }));
  const [busy, setBusy] = useState(false);
  useEffect(() => setC({ ...r.coding, tagsText: r.coding.tags.join(', ') }), [r.coding.updatedAt]);
  const fw = r.options.frameworks;
  const toggle = (k) => setC((x) => ({ ...x, frameworks: x.frameworks.includes(k) ? x.frameworks.filter((f) => f !== k) : [...x.frameworks, k] }));
  const save = async () => {
    setBusy(true);
    const tags = c.tagsText.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 12);
    const res = await api('PUT', `/reports/${r.id}/coding`, { verification: c.verification, aiRole: c.aiRole, frameworks: c.frameworks, tags, summary: c.summary.trim() });
    setBusy(false);
    if (!res.ok) return toast(errText(res), 'bad');
    toast('Coding saved'); onSaved();
  };
  return (
    <section class="card">
      <div class="card__head"><h2>Analyst coding</h2>{r.coding.updatedBy && <span class="muted" style="font-size:12.5px">{r.coding.updatedBy} · {ago(r.coding.updatedAt)}</span>}</div>
      <div class="card__pad stack">
        <Field label="How far is this verified?">
          <div class="seg" role="radiogroup" aria-label="Verification">
            {Object.entries(VERIFICATION).map(([k, v]) => <button type="button" role="radio" aria-checked={c.verification === k} class={`seg__b seg__b--${v.tone}`} onClick={() => setC({ ...c, verification: k })}>{v.label}</button>)}
          </div>
        </Field>
        <Field label="Role of AI or automation">
          <select class="select" value={c.aiRole} onChange={(e) => setC({ ...c, aiRole: e.currentTarget.value })}>{Object.entries(AI_ROLE).map(([k, l]) => <option value={k}>{l}</option>)}</select>
        </Field>
        <fieldset class="fieldset">
          <legend>Rules that may apply</legend>
          <div class="checks">{Object.entries(fw).map(([k, l]) => <label class="check"><input type="checkbox" checked={c.frameworks.includes(k)} onChange={() => toggle(k)} />{l}</label>)}</div>
        </fieldset>
        <Field label="Tags" hint="Comma-separated, e.g. credit scoring, chatbot. Used to find similar cases.">
          <input class="input" value={c.tagsText} onInput={(e) => setC({ ...c, tagsText: e.currentTarget.value })} maxLength={500} />
        </Field>
        <Field label="Case summary" hint="One de-identified paragraph in your own words: no names, places or dates that point to a person. Stored encrypted; deleted with the reporter’s words.">
          <textarea class="textarea" value={c.summary} onInput={(e) => setC({ ...c, summary: e.currentTarget.value })} maxLength={1500} />
        </Field>
        <div class="row"><span class="spacer" /><Button variant="primary" loading={busy} onClick={save}><Icon name="check" size={16} />Save coding</Button></div>
      </div>
    </section>
  );
}

export default function ReportDetail({ id }) {
  const { data: r, loading, error, reload } = useLoad(`/reports/${id}`);
  const { data: people } = useLoad('/assignees');
  const [target, setTarget] = useState(null);
  const [dup, setDup] = useState(false);
  const [reply, setReply] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState('');
  const [fw, setFw] = useState(false);
  const threadRef = useRef(null);
  useEffect(() => { if (threadRef.current) threadRef.current.scrollTop = threadRef.current.scrollHeight; }, [r?.messages?.length]);

  if (loading && !r) return <div class="card"><Loading rows={8} /></div>;
  if (error || !r) return <div class="card card__pad"><h1 style="font-size:20px">Report not found</h1><p class="muted">It may have been deleted by the reporter. <a href="#/reports">Back to the case queue</a></p></div>;

  const step = PATH.indexOf(r.status);
  const next = step >= 0 && step < PATH.length - 1 ? PATH[step + 1] : null;
  const offPath = step < 0;
  const severity = Number(answer(r, 'severity')?.codes[0] ?? 0);

  const send = async () => {
    if (!reply.trim()) return;
    setBusy('reply');
    const res = await api('POST', `/reports/${r.id}/messages`, { body: reply.trim() });
    setBusy('');
    if (!res.ok) return toast(errText(res), 'bad');
    setReply(''); toast('Message sent. The reporter sees it when they open their report.'); reload();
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
  const related = [...r.related.sameText.map((x) => ({ ...x, why: 'Same wording' })), ...r.related.sameOrganisation.filter((x) => !r.related.sameText.some((y) => y.id === x.id)).map((x) => ({ ...x, why: 'Same organisation' }))];

  return (
    <div class="stack" style="gap:18px">
      <PageHeader back={{ href: '#/reports', label: 'Case queue' }}
        title={<span class="row" style="gap:12px"><Priority n={r.priority} /><span style="font-family:var(--mono)">{r.ref}</span><StatusPill s={r.status} /><Verification v={r.coding.verification} /></span>}
        sub={<>Received {fmtDate(r.submittedOn)} · {one(r, 'sector')} · {one(r, 'country')} · Severity {severity}/5 <Severity n={severity} />{r.meta.channel && <> · sent from the {r.meta.channel === 'app' ? 'app' : 'website'}</>}</>}
        actions={
          <label class="row" style="gap:8px; font-size:13px; font-weight:600">Handled by
            <select class="select" style="width:auto; min-width:170px" value={r.assignee?.id || ''} onChange={(e) => assign(e.currentTarget.value)}>
              <option value="">Nobody yet</option>{(people?.items ?? []).map((p) => <option value={p.id}>{p.name}</option>)}
            </select>
          </label>
        } />

      {r.flags.length > 0 && <div class="flagbar" aria-label="Warning flags">{r.flags.map((f) => <span class={`flag flag--${f.code}`}>{f.label}</span>)}</div>}
      {r.flags.some((f) => f.code === 'identifiers_in_text') && <div class="notice notice--warn"><Icon name="alert" size={18} /><span>The reporter’s text may contain an e-mail address, phone number or account number. Do not copy it into notes, summaries or messages.</span></div>}
      {r.flags.some((f) => f.code === 'minor') && <div class="notice notice--warn"><Icon name="alert" size={18} /><span>The reporter says they are under 18. Their words are never quoted; keep messages simple and suggest they involve an adult they trust.</span></div>}

      <section class="card card__pad stack" aria-label="Progress">
        <ol class="steps" tabIndex={0} aria-label="Progress steps">
          {PATH.map((s, i) => <li class={offPath ? '' : i < step ? 'done' : i === step ? 'now' : ''}><i />{STATUS[s].label}</li>)}
        </ol>
        {offPath && <div class="notice notice--warn"><Icon name="info" size={18} /><span><strong>{STATUS[r.status].label}.</strong> {STATUS[r.status].help}{r.coding.duplicateOf && <> Duplicate of <strong>{r.coding.duplicateOf}</strong>.</>} You can move it back onto the path below.</span></div>}
        <div class="row">
          {next && <Button variant="primary" onClick={() => setTarget(next)}>Move to {STATUS[next].label} <Icon name="go" size={16} /></Button>}
          {offPath && <Button variant="primary" onClick={() => setTarget('triage')}>Back to Triage</Button>}
          {SIDE_EXITS.filter((x) => x.to !== r.status).map((x) => <Button variant={x.to === 'rejected' ? 'danger' : 'secondary'} title={x.hint} onClick={() => setTarget(x.to)}>{x.label}</Button>)}
          {r.status !== 'merged' && <Button title="Another report describes the same incident" onClick={() => setDup(true)}>Mark as duplicate</Button>}
          <span class="spacer" />
          <label class="row muted" style="gap:8px; font-size:13px">Or jump to
            <select class="select" style="width:auto" value="" onChange={(e) => e.currentTarget.value && setTarget(e.currentTarget.value)}>
              <option value="">Choose a step…</option>{r.options.statuses.filter((s) => s !== r.status && s !== 'merged').map((s) => <option value={s}>{STATUS[s].label}</option>)}
            </select>
          </label>
        </div>
      </section>

      {r.redacted && <div class="notice notice--warn"><Icon name="lock" size={18} />The reporter’s own words were deleted on schedule. Only the coded answers remain.</div>}

      <div class="split">
        <div class="stack">
          <section class="card">
            <div class="card__head"><h2>In the reporter’s words</h2><span class="muted" style="font-size:12.5px"><Icon name="eye" size={13} /> Your opening of this report is recorded</span></div>
            <div class="card__pad stack">
              {r.text.story ? <div class="story">{r.text.story}</div> : <p class="muted" style="margin:0">No text stored.</p>}
              {r.text.notes && <div><div class="fact"><span>Anything else the reporter added</span></div><div class="story" style="font-size:14px">{r.text.notes}</div></div>}
              <div class="facts">
                <div class="fact"><span>Organisation</span><div>{r.text.org || '—'}{r.text.org && <div><button type="button" class="linkbtn" style="font-size:12.5px" onClick={() => setFw(true)}>Add to the firewall register</button></div>}</div></div>
                <div class="fact"><span>System or app</span><div>{r.text.system || '—'}</div></div>
                {r.text.link && <div class="fact"><span>Link given</span><div style="word-break:break-all">{r.text.link} <span class="muted">(not opened automatically)</span></div></div>}
              </div>
            </div>
          </section>

          {r.sections.map((sec) => (
            <section class="card">
              <div class="card__head"><h2>{sec.title}</h2></div>
              <dl class="card__pad answers">
                {sec.items.map((it) => (
                  <div class={it.codes.length ? '' : 'is-empty'}>
                    <dt>{it.question}{it.specialCategory && <span class="tag" title="Special-category data (GDPR Art. 9): handle with extra care">sensitive</span>}</dt>
                    <dd>{it.answer.length ? it.answer.join(' · ') : '—'}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}

          <section class="card">
            <div class="card__head"><h2>Consents</h2><span class="muted" style="font-size:12.5px">Consent text {r.consents.version} · form {r.instrumentVersion}</span></div>
            <div class="card__pad facts consents">
              {[['research', 'Store for research'], ['publish', 'Count in public statistics'], ['share', 'Share coded answers with university researchers'], ['quote', 'Quote their words (de-identified)']].map(([k, label]) => (
                <div class="row" style="gap:8px"><span class={`dot ${r.consents[k] ? 'dot--ok' : 'dot--off'}`} /><span>{label}: <strong>{r.consents[k] ? 'Yes' : 'No'}</strong></span></div>
              ))}
              <div class="row" style="gap:8px"><span class={`dot ${r.wantHelp ? 'dot--warn' : 'dot--off'}`} /><span>Asked to be pointed to help: <strong>{r.wantHelp ? 'Yes' : 'No'}</strong></span></div>
            </div>
          </section>
        </div>

        <div class="stack">
          <section class="card">
            <div class="card__head"><h2>Conversation with the reporter</h2></div>
            <div class="card__pad stack">
              {r.messages.length ? (
                <div class="thread" ref={threadRef}>
                  {r.messages.map((m) => <div class={`msg ${m.from === 'reporter' ? 'msg--in' : 'msg--out'}`}>{m.body}<small>{m.from === 'reporter' ? 'Reporter' : 'aipolicy'} · {fmtDateTime(m.sentAt)}{m.from === 'aipolicy' ? (m.readAt ? ' · read' : ' · not read yet') : ''}</small></div>)}
                </div>
              ) : <p class="muted" style="margin:0">No messages yet.</p>}
              {!r.redacted && <>
                <div class="row" style="gap:6px; flex-wrap:wrap" aria-label="Message templates">
                  {TEMPLATES.map(([label, text]) => <button type="button" class="chip" onClick={() => setReply(text)}>{label}</button>)}
                </div>
                <Field label="Write to the reporter" hint="They see it the next time they open their report with the reference ID. They are never e-mailed, so no identity is needed.">
                  <textarea class="textarea" value={reply} onInput={(e) => setReply(e.currentTarget.value)} maxLength={5000} placeholder="Thank you for your report…" />
                </Field>
                <div class="row"><span class="spacer" /><Button variant="primary" loading={busy === 'reply'} disabled={!reply.trim()} onClick={send}><Icon name="send" size={16} />Send message</Button></div>
              </>}
            </div>
          </section>

          <Coding r={r} onSaved={reload} />

          <section class="card">
            <div class="card__head"><h2>Related reports</h2></div>
            <div class="card__pad">
              {!related.length ? <p class="muted" style="margin:0">No other report names the same organisation or uses the same wording.</p> : (
                <ul class="related">{related.map((x) => <li><a class="ref" href={`#/reports/${x.id}`}>{x.ref}</a> <StatusPill s={x.status} /> <span class="muted">{x.why} · {fmtDate(x.submitted_on)}</span></li>)}</ul>
              )}
              <p class="muted" style="font-size:12px; margin:10px 0 0">Matched by a keyed fingerprint of the organisation name and of the text, without reading other reports.</p>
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
                      <strong>{e.action === 'received' ? 'Report received' : e.action === 'status' ? `Moved to ${STATUS[e.to_status]?.label ?? e.to_status}` : e.action === 'assigned' ? `Assigned ${e.rationale}` : e.action === 'coded' ? 'Coding updated' : 'Note'}</strong>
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
              <p class="muted" style="margin:0; font-size:12.5px">Kept until {fmtDate(r.expiresOn)}; then the reporter’s words, the organisation, the summary and the messages are deleted automatically and only the coded answers remain.</p>
            </div>
          </section>
        </div>
      </div>

      <AddFirewallDialog open={fw} onClose={() => setFw(false)} onDone={() => setFw(false)} prefill={{ organisation: r.text.org, report_ref: r.ref, reason: 'registry_investigation' }} />
      <MoveDialog report={r} target={target} needsReason={r.options.needsReason} onClose={() => setTarget(null)} onDone={() => { setTarget(null); reload(); }} />
      <DuplicateDialog report={r} open={dup} onClose={() => setDup(false)} onDone={() => { setDup(false); reload(); }} />
    </div>
  );
}
