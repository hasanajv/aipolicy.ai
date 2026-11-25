// Corrections and organisation responses (M7.5; API admin/corrections.ts): requests about published records from the
// public form (or recorded by a person), each decided with a reason; the public, dated correction history of each record;
// organisations' responses, published next to the record only with their consent. Every list is limited to the
// datasets of your areas; contact details are shown only to those who may decide.
// Owner policy of 24 Nov 2026 (approval pack A4.1; migration 201): answer due date (10 working days, 3 for a response
// about an Incident Map case or an enforcement record); high-impact entries published by a second person; one appeal
// within 30 days, decided by another person; a response is published only after its identity is checked.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Dialog, Field, fmtDate, fmtDateTime, toast, errText } from '../../ui.jsx';

const TONE = { received: 'new', in_review: 'work', needs_information: 'warn', accepted: 'ok', partly_accepted: 'ok', rejected: 'off', published: 'ok', declined: 'off', duplicate: 'off', spam: 'off', withdrawn: 'off' };
const ENTRY_TONE = { draft: 'info', published: 'ok', withdrawn: 'off' };
const msg = (r) => r.data?.message ?? errText(r);

/** `dataset`: inside a database workspace, only that database's requests. */
export default function Corrections({ id, dataset }) {
  return id ? <RequestDetail key={id} id={id} /> : <RequestList dataset={dataset} />;
}

function RequestList({ dataset }) {
  const [status, setStatus] = useState('open');
  const { data: meta, reload: reloadMeta } = useLoad('/corrections/meta');
  const { data, loading } = useLoad(`/corrections?status=${status}${dataset ? `&dataset=${encodeURIComponent(dataset)}` : ''}`);
  const switchIntake = async () => { const r = await api('PUT', '/corrections/settings/intake', { open: !meta.intake_open }); if (!r.ok) return toast(msg(r), 'bad'); toast(r.data.open ? 'Public form open' : 'Public form closed'); reloadMeta(); };
  return (
    <div class="stack">
      <PageHeader title="Corrections and responses" sub="Requests to correct a published record, and responses of organisations named in a record. Each is decided by a person with a reason. A correction becomes public only when a person publishes an entry in the record's correction history; a response only with the organisation's consent. The public pages for this are drafts and not linked yet."
        actions={meta?.may_switch_intake && <Button onClick={switchIntake}>{meta.intake_open ? 'Close the public form' : 'Open the public form'}</Button>} />
      {meta && !meta.intake_open && <p class="card card__pad" role="status">The public form is closed: the website answers that requests cannot be received now. Requests can still be recorded here.</p>}
      <nav class="sbar__tabs" aria-label="Show">{[['open', 'Open'], ['all', 'All'], ['accepted', 'Accepted'], ['rejected', 'Not accepted'], ['published', 'Responses published'], ['spam', 'Spam']].map(([k, l]) =>
        <button type="button" aria-pressed={status === k} onClick={() => setStatus(k)}>{l}</button>)}</nav>
      <section class="card">
        {loading && !data ? <Loading /> : !data?.items.length ? <Empty icon="check" title="No requests" text="Requests arrive from the public form (/corrections/) or are recorded here." /> :
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Requests"><table class="t">
            <thead><tr><th>Reference</th><th>Kind</th><th>Record</th><th>Received</th><th>Answer due</th><th>Status</th></tr></thead>
            <tbody>{data.items.map((r) => <tr>
              <td><a href={`#/corrections/${r.id}`}>{r.id}</a>{r.origin === 'staff' && <div class="muted" style="font-size:12px">recorded by staff</div>}</td>
              <td>{meta?.kinds?.[r.kind] ?? r.kind}{r.organisation && <div class="muted" style="font-size:12.5px">{r.organisation}{r.kind === 'organisation_response' && (r.consent_publish ? ' · consent given' : ' · no consent to publish')}</div>}</td>
              <td>{r.subject_title}<div class="muted" style="font-size:12.5px">{r.dataset} · {r.subject_id}</div></td>
              <td>{fmtDateTime(r.created_at)}</td>
              <td>{r.answer_due_on ? fmtDate(r.answer_due_on) : '—'}{r.appeal_requested_at && <div class="muted" style="font-size:12px">appeal</div>}</td>
              <td><span class={`pill pill--${TONE[r.status] ?? 'off'}`}>{r.status_label}</span>{r.decided_by && <div class="muted" style="font-size:12px">{r.decided_by}</div>}</td>
            </tr>)}</tbody></table></div>}
      </section>
    </div>
  );
}

function RequestDetail({ id }) {
  const { data, loading, reload } = useLoad(`/corrections/${id}`);
  const { data: meta } = useLoad('/corrections/meta');
  const [dec, setDec] = useState(null);
  const [entry, setEntry] = useState(null);
  const [resp, setResp] = useState(null);
  const [busy, setBusy] = useState(false);
  if (loading && !data) return <Loading />;
  if (!data?.request) return <Empty title="Not found" text="This request does not exist or is about a dataset outside your areas." />;
  const r = data.request, editable = data.may_edit;
  const post = async (method, path, body, done) => {
    setBusy(true);
    const x = await api(method, path, body);
    setBusy(false);
    if (!x.ok) { toast(msg(x), 'bad'); return false; }
    toast(done); reload(); return true;
  };
  const decisions = meta?.decisions?.[r.kind] ?? [];
  return (
    <div class="stack">
      <PageHeader back={{ href: '#/corrections', label: 'Corrections and responses' }} title={`${r.id} · ${meta?.kinds?.[r.kind] ?? r.kind}`} sub={`${r.subject_title} (${r.dataset}). Received ${fmtDateTime(r.created_at)}${r.origin === 'staff' ? `, recorded by ${r.recorded_by}` : ' through the public form'}.`}
        actions={<span class={`pill pill--${TONE[r.status] ?? 'off'}`}>{r.status_label}</span>} />
      <section class="card card__pad stack">
        <h2 class="h3">What was asked</h2>
        {r.answer_due_on && <p><strong>Answer due by:</strong> {fmtDate(r.answer_due_on)} <span class="muted">(owner policy: 10 working days; 3 for a response about an Incident Map case or an enforcement record)</span></p>}
        {r.appeal_requested_at && <p><strong>Appeal (second review)</strong> recorded {fmtDateTime(r.appeal_requested_at)}: {r.appeal_note}<span class="muted"> · {r.appeal_decided_at ? `decided ${fmtDateTime(r.appeal_decided_at)}` : `to be decided by another person than ${r.appeal_original_decider}`}</span></p>}
        {r.part && <p><strong>Part of the record:</strong> {r.part}</p>}
        {r.message ? <p style="white-space:pre-wrap">{r.message}</p> : <p class="muted">The text was erased ({r.content_erased_at ? fmtDate(r.content_erased_at) : ''}).</p>}
        {r.source_url && <p><strong>Source given:</strong> <a href={r.source_url} rel="noopener noreferrer" target="_blank">{r.source_url}</a></p>}
        {r.kind === 'organisation_response' && <p><strong>Organisation:</strong> {r.organisation} · {r.consent_publish ? `consent to publish given ${fmtDateTime(r.consent_at)}` : 'no consent to publish — this response cannot be published'}</p>}
        {data.organisations_named?.length > 0 && <p class="muted">Organisations named in the record: {data.organisations_named.map((o) => `${o.name} (${o.role})`).join(', ')}. Check that the response comes from one of them.</p>}
        <p class="muted">{data.contact.hidden ? 'Contact details are shown to people who may decide.' : data.contact.erased_at ? `Contact details erased ${fmtDate(data.contact.erased_at)}.` : [data.contact.name, data.contact.email, data.contact.role].filter(Boolean).join(' · ') || 'No contact details given.'}</p>
        <p>{data.record.public ? <>Record on the website: <code>{data.record.page_url}</code></> : <span class="pill pill--off">The record is not public now</span>}</p>
        {editable && <div class="row">{decisions.filter((s) => s !== r.status).map((s) => <Button size="sm" onClick={() => setDec({ status: s, reason: '', duplicate_of: '' })}>{meta.statuses[s]}</Button>)}
          {r.appeal_possible && <Button size="sm" variant="ghost" onClick={() => { const note = prompt('Appeal (second review, once, within 30 days): what does the requester ask to be reviewed?'); if (note) post('POST', `/corrections/${r.id}/appeal`, { note }, 'Appeal recorded: back in review'); }}>Record an appeal</Button>}</div>}
      </section>

      <section class="card card__pad stack">
        <h2 class="h3">Decisions</h2>
        <ol>{data.decisions.map((d) => <li>{fmtDateTime(d.at)} · {d.from_status ? `${meta?.statuses?.[d.from_status] ?? d.from_status} → ` : ''}{meta?.statuses?.[d.to_status] ?? d.to_status} · {d.by_name}{d.reason && <div class="muted">{d.reason}</div>}</li>)}</ol>
      </section>

      {r.kind === 'correction' && <section class="card card__pad stack">
        <h2 class="h3">Public correction history of this record</h2>
        <p class="muted">Correct the record in its own screen first (that writes a new record version), then write what changed here and publish it. A published entry is never edited; it can be withdrawn with a public note.</p>
        {data.entries.length ? <ul>{data.entries.map((e) => <li><span class={`pill pill--${ENTRY_TONE[e.state]}`}>{e.state}</span> {fmtDate(e.entry_date)} · {meta?.entry_kinds?.[e.kind]}{e.high_impact && <span class="pill pill--warn" title={`High impact: published by a second person, not by ${e.created_by}`}> high impact</span>} · {e.summary}{e.version && <span class="muted"> (version {e.version})</span>}
          {editable && e.state === 'draft' && <> <Button size="sm" variant="primary" disabled={!data.record.public || busy} onClick={() => post('POST', `/corrections/entries/${e.id}/publish`, undefined, 'Published in the record\'s history')}>Publish</Button> <Button size="sm" variant="ghost" onClick={() => post('DELETE', `/corrections/entries/${e.id}`, undefined, 'Draft deleted')}>Delete draft</Button></>}
          {editable && e.state === 'published' && <> <Button size="sm" variant="ghost" onClick={() => { const note = prompt('Public note: why is this entry withdrawn?'); if (note) post('POST', `/corrections/entries/${e.id}/withdraw`, { note }, 'Withdrawn'); }}>Withdraw…</Button></>}
          {e.withdrawal_note && <div class="muted">Withdrawn: {e.withdrawal_note}</div>}</li>)}</ul> : <p class="muted">No entries yet.</p>}
        {editable && data.record.public && <Button onClick={() => setEntry({ kind: 'correction', entry_date: new Date().toISOString().slice(0, 10), summary: '', fields: '', version: data.versions[0]?.version ?? '', high_impact: ['incident-map', 'enforcement'].includes(r.dataset) })}>Write an entry</Button>}
        {data.versions.length > 0 && <details><summary>Record versions</summary><ul>{data.versions.map((v) => <li>Version {v.version} · {fmtDateTime(v.at)} · {v.changed_by}{v.reason && ` · ${v.reason}`}{v.fields?.length ? <span class="muted"> · {v.fields.join(', ')}</span> : ''}</li>)}</ul></details>}
      </section>}

      {r.kind === 'organisation_response' && <section class="card card__pad stack">
        <h2 class="h3">Response next to the record</h2>
        {data.response ? <><p><span class={`pill pill--${ENTRY_TONE[data.response.state]}`}>{data.response.state}</span> {data.response.public_text}</p>{data.response.edit_note && <p class="muted">Note shown with it: {data.response.edit_note}</p>}</> : <p class="muted">Not prepared yet.</p>}
        {editable && (!data.response || data.response.state === 'draft') && r.message && <div class="row">
          <Button onClick={() => setResp({ public_text: data.response?.public_text ?? r.message, edit_note: data.response?.edit_note ?? '', source_url: data.response?.source_url ?? r.source_url ?? '', identity_check: data.response?.identity_check ?? '' })}>Prepare for publication</Button>
          {data.response && <Button variant="primary" disabled={!r.consent_publish || !data.record.public || !data.response.identity_check || busy} title={!r.consent_publish ? 'No consent to publish' : !data.response.identity_check ? 'Record how the identity was checked first' : undefined}
            onClick={() => { const reason = prompt('Reason for publishing (kept with the decision)'); if (reason) post('POST', `/corrections/${r.id}/response/publish`, { reason }, 'Published next to the record'); }}>Publish next to the record</Button>}</div>}
        {editable && data.response?.state === 'published' && <Button variant="ghost" onClick={() => { const note = prompt('Public note: why is the response withdrawn?'); if (note) post('POST', `/corrections/${r.id}/response/withdraw`, { note }, 'Withdrawn'); }}>Withdraw…</Button>}
      </section>}

      <Dialog open={!!dec} title={dec ? `Set to: ${meta?.statuses?.[dec.status]}` : ''} onClose={() => setDec(null)}
        footer={<><Button variant="ghost" onClick={() => setDec(null)}>Cancel</Button><Button variant="primary" loading={busy} disabled={(dec?.reason ?? '').trim().length < 5}
          onClick={async () => { if (await post('POST', `/corrections/${r.id}/decision`, { status: dec.status, reason: dec.reason, ...(dec.status === 'duplicate' ? { duplicate_of: dec.duplicate_of } : {}) }, 'Decision recorded')) setDec(null); }}>Record the decision</Button></>}>
        {dec && <><Field label="Reason (required; kept with the decision)"><textarea class="input" rows={4} value={dec.reason} onInput={(e) => setDec({ ...dec, reason: e.currentTarget.value })} /></Field>
          {dec.status === 'duplicate' && <Field label="Duplicate of (reference)"><input class="input" value={dec.duplicate_of} onInput={(e) => setDec({ ...dec, duplicate_of: e.currentTarget.value.trim() })} placeholder="CR-…" /></Field>}</>}
      </Dialog>
      <Dialog open={!!entry} title="Entry in the public correction history" onClose={() => setEntry(null)} wide
        footer={<><Button variant="ghost" onClick={() => setEntry(null)}>Cancel</Button><Button variant="primary" loading={busy} disabled={(entry?.summary ?? '').trim().length < 5}
          onClick={async () => { if (await post('POST', '/corrections/entries', { dataset: r.dataset, record_id: r.subject_id, subject_type: r.subject_type, kind: entry.kind, entry_date: entry.entry_date, summary: entry.summary,
            fields: entry.fields.split(',').map((x) => x.trim()).filter(Boolean), version: entry.version ? Number(entry.version) : null, request_id: r.id, high_impact: !!entry.high_impact }, 'Draft saved (not public yet)')) setEntry(null); }}>Save as draft</Button></>}>
        {entry && <div class="grid grid--2">
          <Field label="Kind"><select class="select" value={entry.kind} onChange={(e) => setEntry({ ...entry, kind: e.currentTarget.value })}>{Object.entries(meta?.entry_kinds ?? {}).map(([k, l]) => <option value={k}>{l}</option>)}</select></Field>
          <Field label="Date shown"><input class="input" type="date" value={entry.entry_date} onInput={(e) => setEntry({ ...entry, entry_date: e.currentTarget.value })} /></Field>
          <Field label="What was wrong and what changed (public; no names of requesters)"><textarea class="input" rows={4} value={entry.summary} onInput={(e) => setEntry({ ...entry, summary: e.currentTarget.value })} /></Field>
          <Field label="High impact" hint="A change of a legal status, an incident's status group or evidence grade, or a finding about a named organisation: a second person publishes it."><label class="check"><input type="checkbox" checked={!!entry.high_impact} onChange={(e) => setEntry({ ...entry, high_impact: e.currentTarget.checked })} />Needs a second person to publish</label></Field>
          <Field label="Parts changed (public labels, comma-separated)"><input class="input" value={entry.fields} onInput={(e) => setEntry({ ...entry, fields: e.currentTarget.value })} /></Field>
          <Field label="Record version with the change" hint="The version written when you corrected the record (see Record versions)."><select class="select" value={entry.version} onChange={(e) => setEntry({ ...entry, version: e.currentTarget.value })}><option value="">None</option>{data.versions.map((v) => <option value={v.version}>Version {v.version} · {fmtDate(v.at)}</option>)}</select></Field>
        </div>}
      </Dialog>
      <Dialog open={!!resp} title="Prepare the response for publication" onClose={() => setResp(null)} wide
        footer={<><Button variant="ghost" onClick={() => setResp(null)}>Cancel</Button><Button variant="primary" loading={busy}
          onClick={async () => { if (await post('POST', `/corrections/${r.id}/response`, { public_text: resp.public_text, edit_note: resp.edit_note || null, source_url: resp.source_url || null, ...(resp.identity_check.trim() ? { identity_check: resp.identity_check.trim() } : {}) }, 'Prepared (not public yet)')) setResp(null); }}>Save</Button></>}>
        {resp && <><Field label="Text to publish" hint="As received. If you shorten it, say why in the note (shown with the response), and only with the organisation's agreement."><textarea class="input" rows={6} value={resp.public_text} onInput={(e) => setResp({ ...resp, public_text: e.currentTarget.value })} /></Field>
          <Field label="Note shown with the response (required when the text differs)"><input class="input" value={resp.edit_note} onInput={(e) => setResp({ ...resp, edit_note: e.currentTarget.value })} /></Field>
          <Field label="How the identity was checked (internal, required before publication)" hint="For example: reply from an address on the organisation's official domain, or the statement on its own website."><input class="input" value={resp.identity_check} onInput={(e) => setResp({ ...resp, identity_check: e.currentTarget.value })} /></Field>
          <Field label="The organisation's own public statement (address, optional)"><input class="input" value={resp.source_url} onInput={(e) => setResp({ ...resp, source_url: e.currentTarget.value })} /></Field></>}
      </Dialog>
    </div>
  );
}
