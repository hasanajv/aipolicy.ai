// Algorithm Register administration: a searchable list of systems with hide / unhide (with a reason: a hidden entry
// leaves every public page, the API and the downloads, and a monthly refresh never brings it back), an internal note
// per entry, and what one refresh changed (new, changed, withdrawn).
import { useState } from 'preact/hooks';
import { api, useLoad, Loading, Empty, Button, Icon, Dialog, Field, Pager, Search, toast, errText, fmtDateTime, useDebounced } from '../../ui.jsx';
import { num } from './common.jsx';
import RecordInfo from '../core/RecordInfo.jsx';

export function RegisterSystems({ onChange }) {
  const [q, setQ] = useState('');
  const [hidden, setHidden] = useState(false);
  const [page, setPage] = useState(1);
  const [dlg, setDlg] = useState(null);
  const [busy, setBusy] = useState(false);
  const dq = useDebounced(q);
  const { data: d, loading, reload } = useLoad(`/intel/register/systems?page=${page}${hidden ? '&hidden=1' : ''}${dq ? `&q=${encodeURIComponent(dq)}` : ''}`);
  const open = async (id, kind) => { const r = await api('GET', `/intel/register/systems/${id}`); if (!r.ok) return toast(errText(r), 'bad'); setDlg({ kind, sys: r.data, text: kind === 'note' ? r.data.internal_note ?? '' : '' }); };
  const send = async () => {
    const { kind, sys, text } = dlg;
    setBusy(true);
    const r = kind === 'note' ? await api('PUT', `/intel/register/systems/${sys.id}/note`, { note: text.trim() || null }) : await api('POST', `/intel/register/systems/${sys.id}/${kind}`, kind === 'hide' ? { reason: text.trim() } : text.trim() ? { reason: text.trim() } : {});
    setBusy(false);
    if (!r.ok) return toast(r.data?.message || errText(r), 'bad');
    toast(kind === 'hide' ? 'Hidden from the public site' : kind === 'unhide' ? 'Public again' : 'Note saved');
    setDlg(null); reload(); onChange?.();
  };
  return (
    <section class="card"><div class="card__head"><h2>Systems</h2><span class="muted" style="font-size:13px">{d ? `${num(d.total)} ${hidden ? 'hidden' : 'found'} · ${num(d.hidden)} hidden in all` : ''}</span></div>
      <div class="card__pad" style="padding-bottom:0"><div class="toolbar" style="margin-bottom:10px">
        <Search value={q} onInput={(v) => { setQ(v); setPage(1); }} placeholder="Search a system, public body or id (AR-…)" />
        <label class="check" style="align-items:center"><input type="checkbox" checked={hidden} onChange={(e) => { setHidden(e.currentTarget.checked); setPage(1); }} /><span>Hidden entries only</span></label></div>
        <p class="muted" style="margin:0 0 12px; font-size:13px">Hide an entry when it should not be public for now, for example after a complaint. It leaves the website, the app, the API and the downloads at once; the monthly refresh keeps updating it but never shows it again until you unhide it. Every hide and unhide is recorded with its reason.</p></div>
      {loading && !d ? <Loading rows={5} /> : !d?.items.length ? <Empty icon="list" title={hidden ? 'No hidden entries' : 'No system matches'} /> :
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Systems"><table class="t"><thead><tr><th>System</th><th>Country</th><th>Source</th><th>Public</th><th></th></tr></thead>
          <tbody>{d.items.map((x) => <tr class={x.hidden ? 'is-off' : ''}>
            <td style="max-width:440px; min-width:220px"><strong>{x.name}</strong><div class="muted" style="font-size:12.5px"><span class="ref" style="font-size:12px">{x.id}</span> · {x.public_body}</div>
              {x.internal_note && <div style="font-size:12.5px; margin-top:3px"><Icon name="note" size={13} /> {x.internal_note.slice(0, 160)}</div>}</td>
            <td>{x.country}</td><td style="font-size:13px">{x.source_name}</td>
            <td>{x.hidden ? <><span class="pill pill--bad">Hidden</span><div class="muted" style="font-size:12px; max-width:240px">{x.hidden_reason}<br />by {x.hidden_by}, {fmtDateTime(x.hidden_at)}</div></> : x.withdrawn_at ? <span class="pill pill--off">Withdrawn by its source</span> : <span class="pill pill--ok">Public</span>}</td>
            <td style="white-space:nowrap; text-align:right"><div class="row" style="justify-content:flex-end"><Button size="sm" onClick={() => open(x.id, 'note')}>Note</Button>
              {x.hidden ? <Button size="sm" variant="primary" onClick={() => open(x.id, 'unhide')}>Unhide</Button> : <Button size="sm" variant="danger" onClick={() => open(x.id, 'hide')}>Hide</Button>}</div></td>
          </tr>)}</tbody></table></div>}
      {d && <Pager page={d.page} total={d.total} pageSize={d.pageSize} onPage={setPage} />}
      <Dialog wide open={!!dlg} title={dlg?.kind === 'hide' ? 'Hide this entry from the public site?' : dlg?.kind === 'unhide' ? 'Make this entry public again?' : 'Internal note'} onClose={() => setDlg(null)}
        footer={<><Button variant="ghost" onClick={() => setDlg(null)}>Cancel</Button><Button variant={dlg?.kind === 'hide' ? 'red' : 'primary'} loading={busy} disabled={dlg?.kind === 'hide' && dlg.text.trim().length < 5} onClick={send}>{dlg?.kind === 'hide' ? 'Hide the entry' : dlg?.kind === 'unhide' ? 'Unhide' : 'Save the note'}</Button></>}>
        {dlg && <div class="stack" style="gap:12px">
          <div><strong>{dlg.sys.name}</strong><div class="muted" style="font-size:13px">{dlg.sys.id} · {dlg.sys.public_body} · {dlg.sys.country} · source: {dlg.sys.source_name}</div></div>
          {dlg.kind === 'hide' && <p style="margin:0">The entry leaves the website, the app, the public API, the CSV and the Excel download at once. It stays in the database and the monthly refresh keeps it up to date, but it stays hidden until someone unhides it.</p>}
          {dlg.kind === 'unhide' && <p style="margin:0">Hidden by {dlg.sys.hidden_by} on {fmtDateTime(dlg.sys.hidden_at)}: “{dlg.sys.hidden_reason}”. Unhiding makes the entry public again as it is in its source today.</p>}
          <Field label={dlg.kind === 'hide' ? 'Reason (required, internal)' : dlg.kind === 'unhide' ? 'Reason (optional, internal)' : 'Note (internal, never public)'}><textarea class="textarea" style="min-height:80px" value={dlg.text} onInput={(e) => setDlg({ ...dlg, text: e.currentTarget.value })} /></Field>
          <RecordInfo type="algo_systems" id={dlg.sys.id} />
          {dlg.sys.log.length > 0 && <div><strong style="font-size:13px">History of this entry in the panel</strong><div style="font-size:12.5px; margin-top:4px; max-height:140px; overflow:auto">{dlg.sys.log.map((l) => <div class="muted">{fmtDateTime(l.at)} · {l.actor} · {l.action.replace(/_/g, ' ')}{l.note ? `: ${l.note}` : ''}</div>)}</div></div>}
        </div>}
      </Dialog>
    </section>
  );
}

const CH = { new: ['ok', 'New'], changed: ['info', 'Changed'], withdrawn: ['off', 'Withdrawn'] };
export function RunChanges({ runId }) {
  const [type, setType] = useState('');
  const [page, setPage] = useState(1);
  const { data: d, loading } = useLoad(`/intel/register/runs/${runId}/changes?page=${page}${type ? `&type=${type}` : ''}`);
  if (loading && !d) return <Loading rows={4} />;
  if (!d) return <Empty title="Could not load the changes" />;
  if (!d.snapshot) return <Empty icon="list" title="This run has not written a snapshot" text="A queued or failed run has no changes to show." />;
  const c = d.counts;
  return <div>
    <div class="card__pad" style="padding-bottom:0"><div class="seg" role="group" aria-label="Kind of change">{[['', `All (${num((c.new ?? 0) + (c.changed ?? 0) + (c.withdrawn ?? 0))})`], ['new', `New (${num(c.new ?? 0)})`], ['changed', `Changed (${num(c.changed ?? 0)})`], ['withdrawn', `Withdrawn (${num(c.withdrawn ?? 0)})`]].map(([k, label]) =>
      <button type="button" class={`btn btn--sm ${type === k ? 'btn--primary' : 'btn--secondary'}`} aria-pressed={type === k} onClick={() => { setType(k); setPage(1); }}>{label}</button>)}</div></div>
    {!d.items.length ? <Empty icon="list" title="No changes of this kind" text="The sources returned the same entries as the register already held." /> :
      <div class="table-wrap" tabIndex={0} role="region" aria-label="Changes of this run"><table class="t"><thead><tr><th>System</th><th>Change</th><th>What changed</th></tr></thead>
        <tbody>{d.items.map((x) => <tr><td style="max-width:360px"><strong>{x.name}</strong>{x.hidden && <> <span class="pill pill--bad">Hidden</span></>}<div class="muted" style="font-size:12.5px">{x.id} · {x.public_body} · {x.country}</div></td>
          <td><span class={`pill pill--${CH[x.change][0]}`}>{CH[x.change][1]}</span></td>
          <td style="font-size:12.5px; max-width:480px">{x.fields.length === 0 ? <span class="muted">{x.change === 'new' ? 'first seen in this refresh' : '—'}</span> : x.fields.map((f) => <div style="margin-bottom:4px"><strong>{f.field}</strong>: <span class="muted">{f.from ?? '(empty)'}</span> → {f.to ?? '(empty)'}</div>)}</td></tr>)}</tbody></table></div>}
    <Pager page={d.page} total={d.total} pageSize={d.pageSize} onPage={setPage} />
  </div>;
}

// Owner, 24 Nov 2026 ("Hide until a person checks"): policy area, function and role in decisions from a keyword rule are
// not public until a person checks them. This list holds those codes; confirming or correcting one (with a note) makes
// it public at once. The entry itself is never edited. GET /intel/register-coding/review, POST /intel/register-coding/:id/confirm.
// Proposals of the automated source audit of 24 Nov 2026 come first (x.proposal): not public, not a confirmation, until
// a staff member confirms or corrects them here (migration 208).
const REVIEW_FIELDS = [['automation_level', 'Role in decisions'], ['policy_area', 'Policy area'], ['function', 'What it does']];
export function RegisterCodingReview() {
  const [field, setField] = useState('automation_level');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [dlg, setDlg] = useState(null);
  const [busy, setBusy] = useState(false);
  const dq = useDebounced(q);
  const { data: d, loading, reload } = useLoad(`/intel/register-coding/review?field=${field}&page=${page}${dq ? `&q=${encodeURIComponent(dq)}` : ''}`);
  const send = async () => {
    setBusy(true);
    const r = await api('POST', `/intel/register-coding/${dlg.item.id}/confirm`, { field, code: dlg.code, note: dlg.note.trim() });
    setBusy(false);
    if (!r.ok) return toast(r.data?.message || errText(r), 'bad');
    toast(dlg.code === dlg.item.code ? 'Confirmed: the code is public now' : 'Corrected: the code is public now');
    setDlg(null); reload();
  };
  const label = REVIEW_FIELDS.find(([k]) => k === field)?.[1];
  return (
    <section class="card"><div class="card__head"><h2>Codes to check</h2><span class="muted" style="font-size:13px">{d ? REVIEW_FIELDS.map(([k, l]) => `${l}: ${num(d.to_check?.[k] ?? 0)}${d.proposed?.[k] ? ` (${num(d.proposed[k])} proposed)` : ''}`).join(' · ') : ''}</span></div>
      <div class="card__pad" style="padding-bottom:0">
        <p class="muted" style="margin:0 0 10px; font-size:13px">These codes were assigned by our keyword rules and are not shown on the public site, in the API or in the downloads until a person checks them. Read the source text, then confirm the code or choose the right one. A note is required; it stays internal. A confirmation lapses when the source's own text changes. Rows marked “Proposed” come first: a correction proposed by the automated source audit of 24 Nov 2026, with the register's quotation. It is not public and not a confirmation until you confirm or correct it.</p>
        <div class="toolbar" style="margin-bottom:10px">
          <div class="seg" role="group" aria-label="Field">{REVIEW_FIELDS.map(([k, l]) => <button type="button" class={`btn btn--sm ${field === k ? 'btn--primary' : 'btn--secondary'}`} aria-pressed={field === k} onClick={() => { setField(k); setPage(1); }}>{l}</button>)}</div>
          <Search value={q} onInput={(v) => { setQ(v); setPage(1); }} placeholder="Search a system, public body or id (AR-…)" />
        </div></div>
      {loading && !d ? <Loading rows={5} /> : !d?.items.length ? <Empty icon="list" title="Nothing to check" text={`No ${label?.toLowerCase()} code from a keyword rule is waiting.`} /> :
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Codes to check"><table class="t"><thead><tr><th>System</th><th>Source text</th><th>Code</th><th></th></tr></thead>
          <tbody>{d.items.map((x) => <tr class={x.public ? '' : 'is-off'}>
            <td style="max-width:280px; min-width:200px"><strong>{x.name}</strong><div class="muted" style="font-size:12.5px"><span class="ref" style="font-size:12px">{x.id}</span> · {x.public_body} · {x.country}</div>
              <div class="muted" style="font-size:12px">{x.source_name}{x.public ? '' : ' · not public (hidden or withdrawn)'}</div></td>
            <td style="font-size:12.5px; max-width:460px; white-space:pre-wrap">{field === 'automation_level' && x.human_oversight ? <><strong>Human oversight:</strong> {x.human_oversight}{'\n'}</> : null}{x.src_category ? <><strong>Category:</strong> {x.src_category}{'\n'}</> : null}{x.description ?? <span class="muted">No description</span>}
              {x.entry_url && <div><a href={x.entry_url} target="_blank" rel="noopener noreferrer">Open the official entry</a></div>}</td>
            <td><span class="pill pill--info">{x.label ?? x.code}</span>
              {x.proposal && <div style="font-size:12px; max-width:240px; margin-top:6px"><span class="pill pill--warn">Proposed: {x.proposal.label ?? x.proposal.code}</span><div class="muted">{x.proposal.note}{x.proposal.source_text_changed ? ' (the source text has changed since)' : ''}</div></div>}
              {x.stale_confirmation && <div class="muted" style="font-size:12px; max-width:200px">Earlier confirmed as {x.stale_confirmation.code} by {x.stale_confirmation.by}; the source text has changed since.</div>}</td>
            <td style="white-space:nowrap; text-align:right"><Button size="sm" variant="primary" onClick={() => setDlg({ item: x, code: x.proposal?.code ?? x.code, note: '' })}>Check</Button></td>
          </tr>)}</tbody></table></div>}
      {d && <Pager page={d.page} total={d.total} pageSize={d.pageSize} onPage={setPage} />}
      <Dialog wide open={!!dlg} title={`Check the code: ${label ?? ''}`} onClose={() => setDlg(null)}
        footer={<><Button variant="ghost" onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" loading={busy} disabled={!dlg || dlg.note.trim().length < 3} onClick={send}>{dlg && dlg.code !== dlg.item.code ? 'Correct and publish' : 'Confirm and publish'}</Button></>}>
        {dlg && <div class="stack" style="gap:12px">
          <div><strong>{dlg.item.name}</strong><div class="muted" style="font-size:13px">{dlg.item.id} · {dlg.item.public_body} · source: {dlg.item.source_name}</div></div>
          {dlg.item.proposal && <div style="font-size:13px; border-left:3px solid var(--line, #ccc); padding-left:10px"><strong>{dlg.item.proposal.note}.</strong> Proposed value: {dlg.item.proposal.label ?? dlg.item.proposal.code}.<div style="white-space:pre-wrap; margin-top:4px">{dlg.item.proposal.quotation}</div></div>}
          <Field label="Code" hint={`Stored code: ${dlg.item.label ?? dlg.item.code}`}><select class="select" value={dlg.code} onChange={(e) => setDlg({ ...dlg, code: e.currentTarget.value })}>{(d?.codes?.[field] ?? []).map((o) => <option value={o.code}>{o.label}</option>)}</select></Field>
          <Field label="Note (required, internal): what in the source supports the code"><textarea class="textarea" style="min-height:80px" value={dlg.note} onInput={(e) => setDlg({ ...dlg, note: e.currentTarget.value })} /></Field>
          <p class="muted" style="margin:0; font-size:13px">The code becomes public with the basis “Confirmed by a person”. Your name and the note are recorded and never published.</p>
        </div>}
      </Dialog>
    </section>
  );
}
