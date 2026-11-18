import { useState, useEffect } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Dialog, Field, Icon, ENG_STAGE, ago, fmtDate, toast, errText } from '../ui.jsx';

const BOARD = ['enquiry', 'scoping', 'proposal', 'active', 'delivered'];
const NEXT = { enquiry: 'scoping', scoping: 'proposal', proposal: 'active', active: 'delivered', delivered: 'closed' };

export function Independence({ e, me }) {
  const v = e.independence;
  if (v === 'clear' || v === 'cleared_by_director') return <span class="pill pill--ok" title="No conflict with organisations Research or the Bias Registry is examining">Independence: clear</span>;
  if (v === 'declined') return <span class="pill pill--off">Declined (independence)</span>;
  if (me.role === 'admin' && v === 'held') return <span class="pill pill--new">Firewall hold</span>;
  return <span class="pill pill--work" title="A director is checking independence">Independence review</span>;
}

export function NewEngagementDialog({ open, onClose, from }) {
  const { data: meta } = useLoad('/meta');
  const blank = { client_org: '', contact_name: '', contact_email: '', service: 'Bias audit', system_desc: '', value_chf: '', due_on: '' };
  const [f, setF] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { if (open) { setErr(''); setF(from ? { ...blank, client_org: from.organisation || '', contact_name: from.name || '', contact_email: from.email || '', system_desc: from.message || '' } : blank); } }, [open]);
  const set = (k) => (e) => setF({ ...f, [k]: e.currentTarget.value });
  const save = async () => {
    setErr('');
    if (f.client_org.trim().length < 2) return setErr('Name the client organisation.');
    setBusy(true);
    const r = await api('POST', '/engagements', { ...f, value_chf: f.value_chf ? Number(f.value_chf) : null, due_on: f.due_on || null, enquiry_id: from?.id ?? null });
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
      {err && <div class="notice notice--red"><Icon name="alert" size={18} />{err}</div>}
    </Dialog>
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
  const move = (stage, step) => post('stage', { stage, step }, stage === 'active' && step ? `Step: ${step}` : `Moved to ${ENG_STAGE[stage]}`);
  const steps = e.steps ?? ['Scope', 'Data audit', 'Measure', 'Remediate', 'Certify'];
  const si = steps.indexOf(e.step);
  const finished = ['closed', 'declined'].includes(e.stage);
  return (
    <div class="stack" style="gap:18px">
      <PageHeader back={{ href: '#/engagements', label: 'All engagements' }} title={e.client_org}
        sub={<>{e.service} · {ENG_STAGE[e.stage]}{e.step ? ` · ${e.step}` : ''} · owner {e.owner || '—'} · opened {fmtDate(e.created_at)}</>}
        actions={!finished && <><Button variant="ghost" onClick={() => setDlg({ kind: 'close' })}>Close</Button><Button variant="danger" onClick={() => setDlg({ kind: 'decline' })}>Decline</Button></>} />

      <section class="card card__pad stack">
        <div class="row" style="justify-content:space-between"><strong>Independence</strong><Independence e={e} me={me} /></div>
        {me.role === 'admin' && e.independence === 'held' ? <>
          <div class="notice notice--red"><Icon name="wall" size={18} /><span><strong>Firewall hold.</strong> {e.independence_note} The advisor only sees “independence review” and not why.</span></div>
          <div class="row"><Button variant="primary" onClick={() => setDlg({ kind: 'clear' })}>Clear — no conflict</Button><Button variant="danger" onClick={() => setDlg({ kind: 'refuse' })}>Decline the engagement</Button></div>
        </> : !independent && e.independence !== 'declined' ? <p class="muted" style="margin:0">A director is checking that this client is not connected to work by our Bias Registry or Research. Nothing can move past scoping until it’s done.</p>
          : me.role === 'admin' && e.independence_note ? <p class="muted" style="margin:0; font-size:13px">{e.independence_note}</p> : null}
        <label class="check"><input type="checkbox" checked={e.no_veto_confirmed} disabled={finished} onChange={(x) => post('no-veto', { confirmed: x.currentTarget.checked }, x.currentTarget.checked ? 'Confirmed' : 'Confirmation withdrawn')} />
          <span><strong>The contract gives the client no veto</strong> over our findings — no right to approve, delay or suppress them. <span class="muted">Required before work starts.</span></span></label>
      </section>

      {!finished && <section class="card card__pad stack">
        <ol class="steps" tabIndex={0} aria-label="Engagement stages">
          {BOARD.map((s, i) => { const at = BOARD.indexOf(e.stage); return <li class={i < at ? 'done' : i === at ? 'now' : ''}><i />{ENG_STAGE[s]}</li>; })}
        </ol>
        {e.stage === 'active' && <>
          <div class="muted" style="font-size:13px">Work follows the Advisory method:</div>
          <div class="chips">{steps.map((s, i) => <button type="button" class="chip" aria-pressed={e.step === s} onClick={() => move('active', s)}>{i + 1}. {s}</button>)}</div>
        </>}
        <div class="row">
          {e.stage === 'active' && si < steps.length - 1 && <Button variant="primary" onClick={() => move('active', steps[si + 1])}>Next step: {steps[si + 1]} <Icon name="go" size={16} /></Button>}
          {NEXT[e.stage] && !(e.stage === 'active' && si < steps.length - 1) && <Button variant="primary" disabled={(['scoping', 'proposal'].includes(e.stage) && !independent) || (e.stage === 'proposal' && !e.no_veto_confirmed)} onClick={() => move(NEXT[e.stage], NEXT[e.stage] === 'active' ? 'Scope' : undefined)}>
            {NEXT[e.stage] === 'active' ? 'Start the work' : `Move to ${ENG_STAGE[NEXT[e.stage]]}`} <Icon name="go" size={16} /></Button>}
          {e.stage === 'proposal' && !e.no_veto_confirmed && <span class="muted" style="font-size:13px">Confirm the no-veto clause to start.</span>}
          {['scoping', 'proposal'].includes(e.stage) && !independent && <span class="muted" style="font-size:13px">Waiting for the independence review.</span>}
        </div>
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

      <Dialog open={!!dlg} onClose={() => setDlg(null)} title={{ decline: 'Decline this engagement?', close: 'Close this engagement?', clear: 'Clear the firewall hold?', refuse: 'Decline because of the firewall?' }[dlg?.kind]}
        footer={dlg && <><Button variant="ghost" onClick={() => setDlg(null)}>Cancel</Button>
          <Button variant={dlg.kind === 'clear' || dlg.kind === 'close' ? 'primary' : 'red'} loading={!!busy} onClick={() => (
            dlg.kind === 'decline' ? post('stage', { stage: 'declined', note }, 'Declined') : dlg.kind === 'close' ? post('stage', { stage: 'closed', note: note || undefined }, 'Closed')
              : post('independence', { decision: dlg.kind === 'clear' ? 'clear' : 'decline', note }, dlg.kind === 'clear' ? 'Hold cleared' : 'Declined'))}>Confirm</Button></>}>
        {dlg && <>
          {dlg.kind === 'clear' && <p style="margin:0">Only clear it if the client is a different organisation, or the investigation no longer touches it. Your reason is recorded and visible to admins only.</p>}
          {dlg.kind === 'refuse' && <p style="margin:0">The advisor will see “Declined (independence)” and nothing more.</p>}
          <Field label={dlg.kind === 'close' ? 'Note (optional)' : 'Reason (required)'}><textarea class="textarea" value={note} onInput={(x) => setNote(x.currentTarget.value)} /></Field>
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
        <div style="display:grid; grid-template-columns:repeat(5, minmax(220px, 1fr)); gap:12px; overflow-x:auto; padding-bottom:6px" tabIndex={0} role="region" aria-label="Engagements by stage">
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
