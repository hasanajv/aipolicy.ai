import { useState, useEffect } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Dialog, Field, Icon, ENG_STAGE, ENG_LIFECYCLE, ago, fmtDate, toast, errText } from '../ui.jsx';

// The board shows the open stages of the lifecycle (M7.4); closed and declined are listed below it.
const BOARD = ENG_LIFECYCLE.filter((s) => s !== 'closed');
const WORK_STEPS = ['Scope', 'Data audit', 'Measure', 'Remediate'];
/** What each forward move needs, in plain words (the server enforces it). */
const NEEDS = {
  screening: 'Look at the request: is it a deployer, and within our services?',
  conflict_check: 'Write the screening note: why the request fits. Moving on runs the conflict check.',
  scoping: 'The conflict check must be clear for the current client name.',
  proposal: 'Agree the scope, then write the proposal.',
  approval: 'Send the proposal for approval.',
  engagement: 'An admin approves the proposal, with a reason (recorded). The contract must give the client no veto.',
  delivery: 'Start the work (Scope → Data audit → Measure → Remediate).',
  report: 'Deliver the report.',
  closed: 'Close the engagement.',
};

function Independence({ e, me }) {
  const v = e.independence;
  if (v === 'clear' || v === 'cleared_by_director') return <span class="pill pill--ok" title="No conflict with organisations Research or the Bias Registry is examining">Independence: clear</span>;
  if (v === 'declined') return <span class="pill pill--off">Declined (independence)</span>;
  if (me.role === 'admin' && v === 'held') return <span class="pill pill--new">Firewall hold</span>;
  return <span class="pill pill--work" title="A director is checking independence">Independence review</span>;
}

export function NewEngagementDialog({ open, onClose, from }) {
  const { data: meta } = useLoad('/meta');
  const blank = { client_org: '', contact_name: '', contact_email: '', service: 'Bias audit', system_desc: '', value_chf: '', due_on: '', client_entity_ref: '' };
  const [f, setF] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { if (open) { setErr(''); setF(from ? { ...blank, client_org: from.organisation || '', contact_name: from.name || '', contact_email: from.email || '', system_desc: from.message || '' } : blank); } }, [open]);
  const set = (k) => (e) => setF({ ...f, [k]: e.currentTarget.value });
  const save = async () => {
    setErr('');
    if (f.client_org.trim().length < 2) return setErr('Name the client organisation.');
    setBusy(true);
    const r = await api('POST', '/engagements', { ...f, client_entity_ref: f.client_entity_ref.trim() || null, value_chf: f.value_chf ? Number(f.value_chf) : null, due_on: f.due_on || null, enquiry_id: from?.id ?? null });
    setBusy(false);
    if (!r.ok) return setErr(errText(r));
    toast('Engagement opened'); location.hash = `#/engagements/${r.data.id}`;
  };
  return (
    <Dialog open={open} onClose={onClose} title="Open an engagement" wide
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={save}>Open engagement</Button></>}>
      <div class="notice notice--info"><Icon name="shield" size={16} /><span>Every new engagement goes through an automatic independence check against organisations our Bias Registry or Research is examining. If it needs a closer look, a director decides — you’ll see the result on the engagement.</span></div>
      <div class="grid grid--2" style="gap:12px">
        <Field label="Client organisation"><input class="input" value={f.client_org} onInput={set('client_org')} /></Field>
        <Field label="Service"><select class="select" value={f.service} onChange={set('service')}>{(meta?.services ?? ['Bias audit']).map((s) => <option value={s}>{s}</option>)}</select></Field>
        <Field label="Contact person"><input class="input" value={f.contact_name} onInput={set('contact_name')} /></Field>
        <Field label="Contact e-mail"><input class="input" type="email" value={f.contact_email} onInput={set('contact_email')} /></Field>
      </div>
      <Field label="System or model in scope" hint="What will be audited or assessed."><textarea class="textarea" value={f.system_desc} onInput={set('system_desc')} /></Field>
      <div class="grid grid--2" style="gap:12px">
        <Field label="Estimated value (CHF, optional)"><input class="input" type="number" min="0" value={f.value_chf} onInput={set('value_chf')} /></Field>
        <Field label="Due date (optional)"><input class="input" type="date" value={f.due_on} onInput={set('due_on')} /></Field>
      </div>
      <Field label="Entity reference (optional)" hint="A stable identifier of the client organisation, if known (used by the conflict check besides the name)."><input class="input" value={f.client_entity_ref} onInput={set('client_entity_ref')} /></Field>
      {err && <div class="notice notice--red"><Icon name="alert" size={18} />{err}</div>}
    </Dialog>
  );
}

/** The conflict check: when it last ran and its result. Admins also see what matched (name, alias or entity reference). */
function ConflictChecks({ e, admin, finished, busy, run }) {
  const last = e.conflictChecks?.[0];
  const stale = !e.conflict_checked_at || e.conflict_checked_org !== e.client_org;
  return (
    <div class="stack" style="gap:6px">
      <div class="row" style="justify-content:space-between"><span><strong>Conflict check</strong> <span class="muted" style="font-size:13px">— against organisations the Bias Registry or Research is examining (name, other names{admin ? ', entity reference' : ''})</span></span>
        {!finished && <Button size="sm" loading={busy} onClick={run}>Run it again</Button>}</div>
      {last ? <p class="muted" style="margin:0; font-size:13px">Last run {fmtDate(last.checked_at)} by {last.checked_by === 'system' ? 'the platform' : last.checked_by} for “{last.client_org}”: {last.result === 'clear' ? 'no match' : admin ? 'match' : 'under review'}.{stale && <strong> The client name changed since — run it again before scoping.</strong>}</p>
        : <p class="muted" style="margin:0; font-size:13px">Not run yet.</p>}
      {admin && last?.matches?.length > 0 && <ul style="margin:0; padding-left:18px; font-size:13px">{last.matches.map((m) => <li>Entry #{m.firewall_entry_id} · {m.organisation} · matched by {m.via === 'entity' ? `entity reference ${m.ref}` : m.via === 'alias' ? 'another name' : 'name'}</li>)}</ul>}
    </div>
  );
}

export function EngagementDetail({ id, me }) {
  const { data: e, loading, reload } = useLoad(`/engagements/${id}`);
  const [dlg, setDlg] = useState(null); // { kind: 'decline'|'close'|'clear'|'refuse' }
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState('');
  const [notes, setNotes] = useState(null);
  useEffect(() => { if (e) setNotes(e.notes || ''); }, [e?.id, e?.updated_at]);
  if (loading && !e) return <div class="card"><Loading rows={8} /></div>;
  if (!e) return <div class="card card__pad">Engagement not found. <a href="#/engagements">Back</a></div>;
  const independent = ['clear', 'cleared_by_director'].includes(e.independence);
  const post = async (path, body, msg) => {
    setBusy(path);
    const r = await api('POST', `/engagements/${e.id}/${path}`, body);
    setBusy('');
    if (!r.ok) { toast(errText(r), 'bad'); return false; }
    toast(msg); setDlg(null); setNote(''); reload(); return true;
  };
  const move = (stage, step, n) => post('stage', { stage, step, ...(n ? { note: n } : {}) }, stage === e.stage && step ? `Step: ${step}` : `Moved to ${ENG_STAGE[stage]}`);
  const si = WORK_STEPS.indexOf(e.step);
  const finished = ['closed', 'declined'].includes(e.stage);
  const at = ENG_LIFECYCLE.indexOf(e.stage);
  const nextStage = finished ? null : ENG_LIFECYCLE[at + 1];
  const prevStage = finished || at < 1 || ['engagement', 'delivery'].includes(e.stage) ? null : ENG_LIFECYCLE[at - 1];
  const admin = me.role === 'admin';
  return (
    <div class="stack" style="gap:18px">
      <PageHeader back={{ href: '#/engagements', label: 'All engagements' }} title={e.client_org}
        sub={<>{e.service} · {ENG_STAGE[e.stage]}{e.step ? ` · ${e.step}` : ''} · owner {e.owner || '—'} · opened {fmtDate(e.created_at)}</>}
        actions={!finished && <><Button variant="ghost" onClick={() => setDlg({ kind: 'close' })}>Close</Button><Button variant="danger" onClick={() => setDlg({ kind: 'decline' })}>Decline</Button></>} />
      <p class="muted" style="margin:-6px 0 0; font-size:12.5px">aipolicy does not certify systems: an engagement ends with a report, never a certification.</p>

      <section class="card card__pad stack">
        <div class="row" style="justify-content:space-between"><strong>Independence</strong><Independence e={e} me={me} /></div>
        {me.role === 'admin' && e.independence === 'held' ? <>
          <div class="notice notice--red"><Icon name="wall" size={18} /><span><strong>Firewall hold.</strong> {e.independence_note} The advisor only sees “independence review” and not why.</span></div>
          <div class="row"><Button variant="primary" onClick={() => setDlg({ kind: 'clear' })}>Clear — no conflict</Button><Button variant="danger" onClick={() => setDlg({ kind: 'refuse' })}>Decline the engagement</Button></div>
        </> : !independent && e.independence !== 'declined' ? <p class="muted" style="margin:0">A director is checking that this client is not connected to work by our Bias Registry or Research. Nothing can move past the conflict check until it’s done.</p>
          : me.role === 'admin' && e.independence_note ? <p class="muted" style="margin:0; font-size:13px">{e.independence_note}</p> : null}
        <ConflictChecks e={e} admin={admin} finished={finished} busy={busy === 'conflict-check'} run={() => post('conflict-check', undefined, 'Conflict check run')} />
        <label class="check"><input type="checkbox" checked={e.no_veto_confirmed} disabled={finished} onChange={(x) => post('no-veto', { confirmed: x.currentTarget.checked }, x.currentTarget.checked ? 'Confirmed' : 'Confirmation withdrawn')} />
          <span><strong>The contract gives the client no veto</strong> over our findings — no right to approve, delay or suppress them. <span class="muted">Required before work starts.</span></span></label>
      </section>

      {!finished && <section class="card card__pad stack">
        <ol class="steps" tabIndex={0} aria-label="Engagement stages">
          {ENG_LIFECYCLE.map((s, i) => <li class={i < at ? 'done' : i === at ? 'now' : ''}><i />{ENG_STAGE[s]}</li>)}
        </ol>
        {e.screening_note && <p class="muted" style="margin:0; font-size:13px"><strong>Screening:</strong> {e.screening_note}</p>}
        {e.stage === 'delivery' && <>
          <div class="muted" style="font-size:13px">Work follows the Advisory method (Scope → Data audit → Measure → Remediate → Report):</div>
          <div class="chips">{WORK_STEPS.map((s, i) => <button type="button" class="chip" aria-pressed={e.step === s} onClick={() => move('delivery', s)}>{i + 1}. {s}</button>)}<span class="chip" aria-disabled="true">5. Report — the next stage</span></div>
        </>}
        {nextStage && <p class="muted" style="margin:0; font-size:13px">Next: {NEEDS[nextStage]}</p>}
        <div class="row">
          {e.stage === 'delivery' && si > -1 && si < WORK_STEPS.length - 1 && <Button variant="primary" onClick={() => move('delivery', WORK_STEPS[si + 1])}>Next step: {WORK_STEPS[si + 1]} <Icon name="go" size={16} /></Button>}
          {e.stage === 'screening' && <Button variant="primary" onClick={() => setDlg({ kind: 'screen' })}>Screening done — run the conflict check <Icon name="go" size={16} /></Button>}
          {e.stage === 'approval' && admin && <><Button variant="primary" onClick={() => setDlg({ kind: 'approve' })}>Approve the proposal…</Button><Button onClick={() => setDlg({ kind: 'reject' })}>Send it back…</Button></>}
          {e.stage === 'approval' && !admin && <span class="muted" style="font-size:13px">Waiting for an admin to approve the proposal.</span>}
          {nextStage && !['screening', 'approval'].includes(e.stage) && !(e.stage === 'delivery' && si > -1 && si < WORK_STEPS.length - 1) && <Button variant={e.stage === 'delivery' ? 'secondary' : 'primary'} disabled={e.next && !e.next.ok && ['independence_review', 'no_veto_required', 'conflict_check_required'].includes(e.next.error)} onClick={() => move(nextStage)}>
            {nextStage === 'delivery' ? 'Start the work' : nextStage === 'closed' ? 'Close the engagement' : `Move to ${ENG_STAGE[nextStage]}`} <Icon name="go" size={16} /></Button>}
          {prevStage && <Button variant="ghost" onClick={() => setDlg({ kind: 'back' })}>Back to {ENG_STAGE[prevStage]}…</Button>}
          {e.next && !e.next.ok && e.next.error !== 'approval_required' && <span class="muted" style="font-size:13px">{errText({ data: { error: e.next.error } })}</span>}
        </div>
      </section>}

      {e.approvals?.length > 0 && <section class="card"><div class="card__head"><h2>Approvals</h2><span class="muted" style="font-size:12.5px">Documented decisions: who, when, why</span></div>
        <ul class="activity">{e.approvals.map((a) => <li style="flex-direction:column; gap:2px"><span><strong>{a.approver_name}</strong> ({a.approver_role}) · {{ approved: 'approved the proposal', rejected: 'sent the proposal back', cleared: 'cleared the firewall hold', declined: 'declined (firewall)' }[a.decision]}</span><span class="muted">{a.reason}</span><time class="muted" style="margin:0; font-size:12px">{fmtDate(a.at)} · at {ENG_STAGE[a.stage] ?? a.stage}</time></li>)}</ul>
      </section>}

      <div class="split">
        <section class="card"><div class="card__head"><h2>Details</h2></div><div class="card__pad stack">
          <div class="facts">
            <div class="fact"><span>Contact</span><div>{e.contact_name || '—'}{e.contact_email && <> · <a href={`mailto:${e.contact_email}`}>{e.contact_email}</a></>}</div></div>
            <div class="fact"><span>Value</span><div>{e.value_chf != null ? `CHF ${Number(e.value_chf).toLocaleString('de-CH')}` : '—'}</div></div>
            <div class="fact"><span>Due</span><div>{e.due_on ? fmtDate(e.due_on) : '—'}</div></div>
          </div>
          <div class="fact"><span>System in scope</span><div style="white-space:pre-wrap">{e.system_desc || '—'}</div></div>
          <Field label="Working notes"><textarea class="textarea" value={notes ?? ''} onInput={(x) => setNotes(x.currentTarget.value)} /></Field>
          <div><Button size="sm" disabled={notes === (e.notes || '')} onClick={async () => { const r = await api('PUT', `/engagements/${e.id}`, { notes }); if (!r.ok) return toast(errText(r), 'bad'); toast('Notes saved'); reload(); }}>Save notes</Button></div>
        </div></section>
        <section class="card"><div class="card__head"><h2>History</h2></div>
          <ul class="activity">{e.events.map((x) => <li style="flex-direction:column; gap:2px"><span><strong>{x.actor === 'system' ? 'Automatic' : x.actor}</strong> · {x.action}</span>{x.note && <span class="muted">{x.note}</span>}<time class="muted" style="margin:0; font-size:12px">{ago(x.at)}</time></li>)}</ul>
        </section>
      </div>

      <Dialog open={!!dlg} onClose={() => setDlg(null)} title={{ decline: 'Decline this engagement?', close: 'Close this engagement?', clear: 'Clear the firewall hold?', refuse: 'Decline because of the firewall?', screen: 'Screening note', approve: 'Approve the proposal?', reject: 'Send the proposal back?', back: `Move back to ${ENG_STAGE[prevStage] ?? ''}?` }[dlg?.kind]}
        footer={dlg && <><Button variant="ghost" onClick={() => setDlg(null)}>Cancel</Button>
          <Button variant={['clear', 'close', 'screen', 'approve', 'reject', 'back'].includes(dlg.kind) ? 'primary' : 'red'} loading={!!busy} onClick={() => (
            dlg.kind === 'screen' ? post('stage', { stage: 'conflict_check', note }, 'Screening recorded — conflict check run')
            : dlg.kind === 'approve' || dlg.kind === 'reject' ? post('approval', { decision: dlg.kind, reason: note }, dlg.kind === 'approve' ? 'Approved — engagement started' : 'Sent back to proposal')
            : dlg.kind === 'back' ? post('stage', { stage: prevStage, note }, `Moved back to ${ENG_STAGE[prevStage]}`)
            : dlg.kind === 'decline' ? post('stage', { stage: 'declined', note }, 'Declined') : dlg.kind === 'close' ? post('stage', { stage: 'closed', note: note || undefined }, 'Closed')
              : post('independence', { decision: dlg.kind === 'clear' ? 'clear' : 'decline', note }, dlg.kind === 'clear' ? 'Hold cleared' : 'Declined'))}>Confirm</Button></>}>
        {dlg && <>
          {dlg.kind === 'clear' && <p style="margin:0">Only clear it if the client is a different organisation, or the investigation no longer touches it. Your reason is recorded and visible to admins only.</p>}
          {dlg.kind === 'refuse' && <p style="margin:0">The advisor will see “Declined (independence)” and nothing more.</p>}
          {dlg.kind === 'screen' && <p style="margin:0">Say in a sentence why the request fits: who the client is (a deployer of the system), and which of our services it asks for. The conflict check runs as soon as you confirm.</p>}
          {dlg.kind === 'approve' && <p style="margin:0">You approve the scope, the fee and the independence of this engagement. Your name, role and reason are recorded and shown on the engagement.{!e.no_veto_confirmed && <strong> The no-veto clause is not confirmed yet: approval will be refused.</strong>}</p>}
          {dlg.kind === 'reject' && <p style="margin:0">It goes back to Proposal. Your reason is recorded.</p>}
          <Field label={dlg.kind === 'close' && e.stage === 'report' ? 'Note (optional)' : dlg.kind === 'screen' ? 'Screening note (required)' : 'Reason (required)'}><textarea class="textarea" value={note} onInput={(x) => setNote(x.currentTarget.value)} /></Field>
        </>}
      </Dialog>
    </div>
  );
}

export default function Engagements({ me }) {
  const { data, loading } = useLoad('/engagements');
  const [creating, setCreating] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const items = data?.items ?? [];
  const holds = items.filter((e) => e.independence === 'held').length;
  const done = items.filter((e) => ['closed', 'declined'].includes(e.stage));
  return (
    <div>
      <PageHeader title="Engagements" sub="Advisory work for clients: audits, conformity assessments, expert reports and workshops — from first contact to delivery."
        actions={<Button variant="primary" onClick={() => setCreating(true)}><Icon name="plus" size={16} />Open an engagement</Button>} />
      {me.role === 'admin' && holds > 0 && <div class="notice notice--red" style="margin-bottom:16px"><Icon name="wall" size={18} /><span><strong>{holds} engagement{holds === 1 ? '' : 's'} on firewall hold.</strong> Open {holds === 1 ? 'it' : 'them'} to clear or decline.</span></div>}
      {loading && !data ? <div class="card"><Loading /></div> : !items.length ? <div class="card"><Empty icon="briefcase" title="No engagements yet" text="Open one from an Advisory enquiry or by hand." /></div> : <>
        <div style="display:grid; grid-template-columns:repeat(9, minmax(200px, 1fr)); gap:12px; overflow-x:auto; padding-bottom:6px" tabIndex={0} role="region" aria-label="Engagements by stage">
          {BOARD.map((st) => {
            const col = items.filter((e) => e.stage === st);
            return (
              <section style="background:var(--paper-2); border-radius:12px; padding:10px; min-height:140px" aria-label={ENG_STAGE[st]}>
                <h2 style="font-size:12.5px; letter-spacing:.08em; text-transform:uppercase; color:var(--muted); margin:4px 4px 10px">{ENG_STAGE[st]} <span class="muted">· {col.length}</span></h2>
                <div class="stack" style="gap:8px">
                  {col.map((e) => <a class="card" style="padding:12px; text-decoration:none; color:var(--ink); display:flex; flex-direction:column; gap:6px" href={`#/engagements/${e.id}`}>
                    <strong style="font-size:14px">{e.client_org}</strong>
                    <span class="muted" style="font-size:12.5px">{e.service}{e.step ? ` · ${e.step}` : ''}</span>
                    <span><Independence e={e} me={me} /></span>
                    <span class="muted" style="font-size:12px">{e.owner || '—'} · {e.due_on ? `due ${fmtDate(e.due_on)}` : `updated ${ago(e.updated_at)}`}</span>
                  </a>)}
                </div>
              </section>
            );
          })}
        </div>
        {done.length > 0 && <div style="margin-top:16px"><button type="button" class="linkbtn" onClick={() => setShowDone(!showDone)}>{showDone ? 'Hide' : 'Show'} closed and declined ({done.length})</button>
          {showDone && <div class="card" style="margin-top:10px"><ul class="activity">{done.map((e) => <li><a href={`#/engagements/${e.id}`} style="color:var(--ink); font-weight:600">{e.client_org}</a><span class="muted"> · {e.service} · {ENG_STAGE[e.stage]}</span><time>{ago(e.updated_at)}</time></li>)}</ul></div>}
        </div>}
      </>}
      <NewEngagementDialog open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}
