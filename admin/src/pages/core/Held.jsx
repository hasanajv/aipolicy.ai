// Records HELD by the independent source check (migration 257; api/src/admin/held.ts; reports/PUBLICATION-2026-11-24.md,
// "How to clear held records"). Shown in the Review list (queue publication_held), grouped by database: the checker's
// reason, the addresses it checked (open them in your browser), its proposed corrections and its evidence. Each record:
// "Approve and publish" (with the proposed corrections), "Edit, then publish" (the corrections and the summary pre-filled),
// "Keep held" or "Reject" — always through the dataset's normal publication path, recorded as your own approval.
import { useState } from 'preact/hooks';
import { api, useLoad, Loading, Empty, Button, Dialog, Field, toast, errText, fmtDate } from '../../ui.jsx';

/** A checked address as a link (the check sometimes adds the answer in brackets, e.g. "(200)" or "(no answer …)"). */
const urlOf = (s) => (String(s).match(/https?:\/\/\S+/)?.[0] ?? '').replace(/[),.;]+$/, '');
const show = (v) => (v == null || v === '' ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v));

function EditDialog({ item, onClose, onDone }) {
  const { data: d } = useLoad(`/held/${item.id}`);
  const [vals, setVals] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  if (!d) return <Dialog open wide title="Edit, then publish" onClose={onClose}><Loading /></Dialog>;
  const form = d.form ?? [];
  const v = vals ?? Object.fromEntries(form.map((f) => [f.name, f.proposed ?? '']));
  const submit = async () => {
    setBusy(true);
    const { summary, ...fixes } = v;
    const r = await api('POST', `/held/${item.id}/publish`, { fixes, summary: summary || undefined, note });
    setBusy(false);
    if (!r.ok) return toast(r.data?.message ?? (r.data?.open ? `The checklist is still open: ${r.data.open.join('; ')}` : errText(r)), 'bad');
    toast('Published, recorded as your approval'); onDone();
  };
  return (
    <Dialog open wide title={`Edit, then publish: ${item.title}`} onClose={onClose}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={submit}>Publish as my approval</Button></>}>
      <div class="stack" style="gap:10px">
        <p class="muted" style="margin:0; font-size:13px">Pre-filled with the corrections the check proposed{form.some((f) => f.name === 'summary') ? ' and the summary (the fixed template text when the record has none)' : ''}. Change what you have checked in the source. The record then goes through its dataset’s normal publication checklist.</p>
        {d.checklist_open?.length > 0 && <p class="err-text" style="margin:0; font-size:13px">Still open in the checklist: {d.checklist_open.join('; ')}</p>}
        {form.map((f) => <Field label={f.label} hint={f.current != null && f.current !== '' ? `Now: ${show(f.current).slice(0, 300)}` : 'Now: empty'}>
          {(f.name === 'summary' || String(v[f.name] ?? '').length > 80)
            ? <textarea class="input" rows={f.name === 'summary' ? 5 : 3} value={show(v[f.name]) === '—' ? '' : v[f.name]} onInput={(e) => setVals({ ...v, [f.name]: e.currentTarget.value })} />
            : <input class="input" value={v[f.name] ?? ''} onInput={(e) => setVals({ ...v, [f.name]: e.currentTarget.value === '' ? null : e.currentTarget.value })} />}</Field>)}
        <Field label="Your note" hint="Kept with the approval and in the activity log."><textarea class="input" rows={2} value={note} onInput={(e) => setNote(e.currentTarget.value)} /></Field>
      </div>
    </Dialog>
  );
}

function ReasonDialog({ act, onClose, onDone }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    const r = await api('POST', `/held/${act.item.id}/reject`, { reason, keep: act.keep });
    setBusy(false);
    if (!r.ok) return toast(errText(r), 'bad');
    toast(act.keep ? 'Kept held, with your note' : 'Rejected'); onDone();
  };
  return (
    <Dialog open title={`${act.keep ? 'Keep held' : 'Reject'}: ${act.item.title}`} onClose={onClose}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} disabled={reason.trim().length < 3} onClick={submit}>{act.keep ? 'Keep held' : 'Reject'}</Button></>}>
      <Field label="Reason" hint="Required. Kept with the record and in the activity log."><textarea class="input" rows={3} value={reason} onInput={(e) => setReason(e.currentTarget.value)} /></Field>
    </Dialog>
  );
}

export default function Held({ dataset, focus }) {
  const { data, loading, reload } = useLoad(`/held${dataset ? `?dataset=${encodeURIComponent(dataset)}` : ''}`);
  const [edit, setEdit] = useState(null);
  const [act, setAct] = useState(null);
  const [busy, setBusy] = useState(0);
  if (loading && !data) return <section class="card"><Loading rows={4} /></section>;
  if (!data) return null;
  const approve = async (item) => {
    if (!confirm(`Approve and publish “${item.title}”${Object.keys(item.fixes).length ? ' with the corrections the check proposed' : ''}? It is recorded as your own approval after your review of the sources.`)) return;
    setBusy(item.id);
    const r = await api('POST', `/held/${item.id}/publish`, { fixes: item.fixes });
    setBusy(0);
    if (!r.ok) return toast(r.data?.message ?? (r.data?.open ? `Not published: the checklist is open (${r.data.open.join('; ')}). Use “Edit, then publish”.` : errText(r)), 'bad');
    toast('Published, recorded as your approval'); reload();
  };
  const done = () => { setEdit(null); setAct(null); reload(); };
  return (
    <section class="card" aria-labelledby="held-h">
      <div class="card__head"><h2 id="held-h">Held by the independent source check · {data.total}</h2></div>
      <div class="card__pad stack" style="gap:12px">
        <p class="muted" style="margin:0; font-size:13px">These records were not published on 24 Nov 2026: the check could not open a source from its network, or the source did not support what the record says. Open the addresses in your browser, then approve, edit or keep them held. Approving publishes through the dataset’s normal checklist and records <strong>your own review</strong>.</p>
        {!data.groups.length && <Empty icon="check" title="Nothing is held" text="Every held record has been decided." />}
        {data.groups.map((g) => <details open={!!focus || data.groups.length === 1}><summary><strong>{g.label}</strong> · {g.n} held</summary>
          <ul class="stack" style="list-style:none; padding:0; margin:10px 0 0; gap:12px">{g.items.map((h) => <li id={`hold-${h.id}`} class="card card__pad" style={String(focus) === String(h.id) ? 'outline:2px solid var(--ink)' : undefined}>
            <div><a href={h.link}><strong>{h.title}</strong></a> <span class="muted" style="font-size:12.5px">· {h.subject_id} · checked {fmtDate(h.checked_on)}</span></div>
            <p style="margin:6px 0; font-size:13.5px"><strong>Reason:</strong> {h.reason}</p>
            {h.checked_urls.length > 0 && <div style="font-size:13px"><strong>Addresses checked</strong> (open each in your browser):
              <ul style="margin:4px 0 0">{h.checked_urls.map((u) => <li>{urlOf(u) ? <a href={urlOf(u)} target="_blank" rel="noopener noreferrer">{urlOf(u)}</a> : u}{urlOf(u) && u.length > urlOf(u).length + 1 ? <span class="muted"> {u.replace(urlOf(u), '').trim()}</span> : null}</li>)}</ul></div>}
            {Object.keys(h.fixes).length > 0 && <div style="font-size:13px; margin-top:6px"><strong>Corrections proposed by the check</strong>
              <ul style="margin:4px 0 0">{Object.entries(h.fixes).map(([k, v]) => <li><code>{k}</code>: {show(v)}</li>)}</ul></div>}
            {h.evidence && <details style="font-size:13px; margin-top:6px"><summary>What the check read</summary><p style="margin:4px 0 0; white-space:pre-wrap">{h.evidence}</p></details>}
            {h.decision_note && <p class="muted" style="font-size:12.5px; margin:6px 0 0">{h.decision_note}</p>}
            <div class="row" style="gap:6px; flex-wrap:wrap; margin-top:10px">
              <Button size="sm" variant="primary" loading={busy === h.id} onClick={() => approve(h)}>Approve and publish</Button>
              <Button size="sm" onClick={() => setEdit(h)}>Edit, then publish</Button>
              <Button size="sm" variant="ghost" onClick={() => setAct({ item: h, keep: true })}>Keep held</Button>
              <Button size="sm" variant="ghost" onClick={() => setAct({ item: h, keep: false })}>Reject</Button>
            </div>
          </li>)}</ul></details>)}
      </div>
      {edit && <EditDialog item={edit} onClose={() => setEdit(null)} onDone={done} />}
      {act && <ReasonDialog act={act} onClose={() => setAct(null)} onDone={done} />}
    </section>
  );
}
