import { useState, useEffect } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Dialog, Field, Icon, fmtDate, toast, errText } from '../ui.jsx';

const REASON = { registry_investigation: 'Bias Registry investigation', research_study: 'Research study' };

export function AddFirewallDialog({ open, onClose, onDone, prefill }) {
  const [f, setF] = useState({ organisation: '', aliases: '', reason: 'registry_investigation', note: '', report_ref: '', entity_ref: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { if (open) { setErr(''); setF({ organisation: prefill?.organisation || '', aliases: '', reason: prefill?.reason || 'registry_investigation', note: '', report_ref: prefill?.report_ref || '', entity_ref: '' }); } }, [open]);
  const save = async () => {
    setErr('');
    if (f.organisation.trim().length < 2) return setErr('Name the organisation.');
    setBusy(true);
    const r = await api('POST', '/firewall', { organisation: f.organisation.trim(), aliases: f.aliases.split(',').map((a) => a.trim()).filter(Boolean), reason: f.reason, note: f.note || undefined, report_ref: f.report_ref || undefined, entity_ref: f.entity_ref.trim() || undefined });
    setBusy(false);
    if (!r.ok) return setErr(errText(r));
    toast(r.data.holds ? `Added — ${r.data.holds} engagement${r.data.holds === 1 ? '' : 's'} put on hold` : 'Added to the register');
    onDone?.();
  };
  return (
    <Dialog open={open} onClose={onClose} title="Add an organisation to the firewall register"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={save}>Add</Button></>}>
      <Field label="Organisation"><input class="input" value={f.organisation} onInput={(e) => setF({ ...f, organisation: e.currentTarget.value })} /></Field>
      <Field label="Other names (optional)" hint="Brands, subsidiaries or abbreviations, comma-separated. Legal forms like AG, GmbH or Inc. are ignored when matching."><input class="input" value={f.aliases} onInput={(e) => setF({ ...f, aliases: e.currentTarget.value })} /></Field>
      <fieldset style="border:0; padding:0; margin:0" class="stack">
        <legend style="font-size:13px; font-weight:600; margin-bottom:8px">Why</legend>
        {Object.entries(REASON).map(([k, v]) => <label class="radio-card"><input type="radio" name="fw-reason" checked={f.reason === k} onChange={() => setF({ ...f, reason: k })} /><div><strong>{v}</strong><span>{k === 'registry_investigation' ? 'Reports about this organisation are being investigated.' : 'Research is examining this organisation’s systems.'}</span></div></label>)}
      </fieldset>
      <div class="grid grid--2" style="gap:12px">
        <Field label="Report reference (optional)"><input class="input" value={f.report_ref} onInput={(e) => setF({ ...f, report_ref: e.currentTarget.value.toUpperCase() })} placeholder="AIP-…" /></Field>
        <Field label="Note (optional)"><input class="input" value={f.note} onInput={(e) => setF({ ...f, note: e.currentTarget.value })} /></Field>
      </div>
      <Field label="Entity reference (optional)" hint="A stable identifier of the organisation, e.g. its entity id once canonical entities exist. An engagement with the same reference is held even under another name."><input class="input" value={f.entity_ref} onInput={(e) => setF({ ...f, entity_ref: e.currentTarget.value })} /></Field>
      {err && <div class="notice notice--red"><Icon name="alert" size={18} />{err}</div>}
    </Dialog>
  );
}

export default function Firewall() {
  const { data, loading, reload } = useLoad('/firewall');
  const [adding, setAdding] = useState(false);
  const [closing, setClosing] = useState(null);
  const open = (data?.items ?? []).filter((x) => !x.closed_at), closed = (data?.items ?? []).filter((x) => x.closed_at);
  const close = async () => {
    const r = await api('POST', `/firewall/${closing.id}/close`);
    if (!r.ok) return toast(errText(r), 'bad');
    toast('Entry closed'); setClosing(null); reload();
  };
  return (
    <div>
      <PageHeader title="Firewall register" sub="Organisations our Bias Registry or Research is examining. Advisory can’t take them on as clients while they are listed — and advisors never see this list."
        actions={<Button variant="primary" onClick={() => setAdding(true)}><Icon name="plus" size={16} />Add an organisation</Button>} />
      <div class="grid grid--4" style="margin-bottom:18px">
        {[['Firewall', 'Bias Registry findings never reach Advisory clients before publication, and Advisory gets no advance notice of an investigation.'],
          ['Recusal', 'No engagement with an organisation under open investigation. Matching engagements are held for an admin decision.'],
          ['No client veto', 'Work can’t start until the contract is confirmed to give the client no say over findings.']].map(([t, d]) => <div class="card card__pad"><strong>{t}</strong><div class="muted" style="font-size:13px">{d}</div></div>)}
      </div>
      {data?.holds > 0 && <div class="notice notice--warn" style="margin-bottom:14px"><Icon name="info" size={18} />{data.holds} engagement{data.holds === 1 ? ' is' : 's are'} on hold because of this register. An admin decides each one.</div>}
      <div class="card">
        {loading && !data ? <Loading /> : !open.length ? <Empty icon="wall" title="No organisations listed" text="Add one when the Bias Registry opens an investigation or Research starts examining an organisation’s systems." /> : (
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Table — scroll sideways for more">
            <table class="t">
              <thead><tr><th>Organisation</th><th>Why</th><th>Listed</th><th>Note</th><th><span class="sr">Actions</span></th></tr></thead>
              <tbody>{open.map((x) => <tr>
                <td><strong>{x.organisation}</strong>{x.aliases.length > 0 && <div class="muted" style="font-size:12.5px">also: {x.aliases.join(', ')}</div>}{x.entity_ref && <div class="muted" style="font-size:12px; font-family:var(--mono)">entity {x.entity_ref}</div>}</td>
                <td>{REASON[x.reason]}{x.report_ref && <div class="muted" style="font-size:12px; font-family:var(--mono)">{x.report_ref}</div>}</td>
                <td class="muted">{fmtDate(x.opened_at)} · {x.opened_by}</td>
                <td class="muted">{x.note || '—'}</td>
                <td style="text-align:right"><Button size="sm" onClick={() => setClosing(x)}>Close</Button></td>
              </tr>)}</tbody>
            </table>
          </div>
        )}
      </div>
      {closed.length > 0 && <details style="margin-top:14px"><summary class="linkbtn" style="display:inline">Closed entries ({closed.length})</summary>
        <div class="card" style="margin-top:10px"><ul class="activity">{closed.map((x) => <li><strong>{x.organisation}</strong><span class="muted"> · {REASON[x.reason]} · closed {fmtDate(x.closed_at)} by {x.closed_by}</span></li>)}</ul></div></details>}
      <AddFirewallDialog open={adding} onClose={() => setAdding(false)} onDone={() => { setAdding(false); reload(); }} />
      <Dialog open={!!closing} onClose={() => setClosing(null)} title="Close this entry?" footer={<><Button variant="ghost" onClick={() => setClosing(null)}>Cancel</Button><Button variant="primary" onClick={close}>Close entry</Button></>}>
        <p style="margin:0">Do this when the investigation or study about <strong>{closing?.organisation}</strong> has ended and its findings are published. Engagements already on hold stay on hold until an admin decides.</p>
      </Dialog>
    </div>
  );
}
