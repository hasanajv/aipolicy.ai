// Commitments Tracker — the owner's review queue (#/commitments-tracker; Monday prompt of 7 Dec 2026, Phase 2 B + Phase 10 A).
// One list sorted by risk (high first):
//   "Not kept" waiting for you — shown publicly as "not yet assessed" until you accept it (Accept "not kept" / Do not accept)
//   Published, not yet reviewed — published under decision P (Accept / Fix / Reject)
//   Held for you, not yet published — the independent check or a held category (Approve / Fix / Decline)
// Plus "Due soon" (check-by date in the next 60 days, and overdue promises not yet assessed), the status history of a
// promise, the go-live line (every promise of the 2023 and 2024 commitments recorded and checked) and the Excel export.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Dialog, toast, errText, fmtDate, saveBlob } from '../../ui.jsx';

const QUEUE = { not_kept: '"Not kept" waiting for you', awaiting_review: 'Published, not yet reviewed', held: 'Held for you', waiting: 'Not yet published' };
const RISK = { high: 'bad', medium: 'warn', low: 'ok' };
const FIX_FIELDS = [['promise_summary', 'In one line (our words)'], ['what_would_show_kept', 'What would show it was kept'], ['check_by_date', 'Check-by date (YYYY-MM-DD)'], ['due_date', 'Due date (or "none stated")'],
  ['organisation_position', 'The organisation\'s position']];

export default function CommitmentsReview() {
  const { data, loading, reload } = useLoad('/commitments-tracker/review');
  const { data: due } = useLoad('/commitments-tracker/due-soon');
  const [busy, setBusy] = useState('');
  const [reason, setReason] = useState(null);   // { id, action, text }
  const [fix, setFix] = useState(null);         // { id, fields }
  const [hist, setHist] = useState(null);       // { id, items }
  const act = async (id, action, body = {}) => {
    setBusy(`${id}/${action}`);
    const r = await api('POST', `/commitments-tracker/records/${encodeURIComponent(id)}/${action}`, body);
    setBusy('');
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    toast(action === 'reject' && r.data?.correction_suggested ? 'Unpublished. Add a dated entry on the Corrections page.' : 'Saved.', 'ok',
      action === 'reject' && r.data?.correction_suggested ? { label: 'Corrections', run: () => { location.hash = '#/corrections'; } } : null);
    reload();
  };
  const excel = async () => { setBusy('xlsx'); const r = await api('GET', '/commitments-tracker/review.xlsx', undefined, { file: true }); setBusy(''); if (!r.ok) return toast(errText(r), 'bad'); saveBlob(r); };
  const openFix = async (id) => { const r = await api('GET', `/observatories/commitments-tracker/records/${encodeURIComponent(id)}`); setFix({ id, fields: Object.fromEntries(FIX_FIELDS.map(([k]) => [k, r.ok ? (r.data?.record ?? r.data)?.[k] ?? '' : ''])) }); };
  const openHist = async (id) => { const r = await api('GET', `/commitments-tracker/records/${encodeURIComponent(id)}/status-history`); if (!r.ok) return toast(errText(r), 'bad'); setHist({ id, items: r.data?.items ?? [] }); };
  if (loading) return <Loading />;
  const items = data?.items ?? [], st = data?.status, c = data?.counts ?? {};
  const dueItems = due?.items ?? [];
  return (
    <>
      <PageHeader eyebrow="Commitments Tracker" title="Review queue" sub="Promises to review, sorted by risk (high first). Nothing is deleted. A &quot;not kept&quot; status is shown publicly only after you accept it."
        actions={<Button onClick={excel} loading={busy === 'xlsx'}><Icon name="download" size={15} />Excel for review</Button>} />
      {st && <p class="muted" data-go-live>Go-live threshold: {st.covered} of {st.expected} promises of the 2023 and 2024 commitments recorded and checked ({st.published} promises published). {st.met ? 'Met: the public pages can be listed.' : 'Not met: the public pages stay hidden.'}</p>}
      <p class="muted">{Object.entries(QUEUE).map(([k, l]) => `${l}: ${c[k] ?? 0}`).join(' · ')}</p>
      {!items.length ? <Empty title="Nothing to review" text="Promises appear here after a research file is imported (npm run commitments-tracker:import)." /> : (
        <table class="table">
          <thead><tr><th>Risk</th><th>Promise</th><th>Queue</th><th>Status</th><th>Check by</th><th>Decision</th></tr></thead>
          <tbody>
            {items.map((r) => (
              <tr key={r.id}>
                <td><span class={`pill pill--${RISK[r.risk] ?? 'off'}`}>{r.risk}</span>{r.risk_reasons?.length ? <div class="muted small">{r.risk_reasons.join('; ')}</div> : null}</td>
                <td><a href={`#/observatory/commitments-tracker/record/${encodeURIComponent(r.id)}`}>{r.organisation_name ?? r.title}</a><div class="muted small">{r.id} · {r.instrument_name ?? '—'}{r.instrument_item ? ` (${r.instrument_item})` : ''} · {r.sources} sources</div></td>
                <td>{QUEUE[r.queue]}{r.hold_reason && <div class="muted small">{r.hold_reason}</div>}</td>
                <td>{r.assessed_status_label}{r.status !== r.assessed_status && <div class="muted small">shown as: {r.status_label}</div>}{' '}<Button size="sm" variant="ghost" onClick={() => openHist(r.id)}>History</Button></td>
                <td>{r.check_by_date ? fmtDate(r.check_by_date) : 'none stated'}</td>
                <td style="white-space:nowrap">
                  {r.queue === 'not_kept' ? <>
                    <Button size="sm" variant="primary" loading={busy === `${r.id}/accept-not-kept`} onClick={() => act(r.id, 'accept-not-kept')}>Accept "not kept"</Button>{' '}
                    <Button size="sm" variant="ghost" onClick={() => setReason({ id: r.id, action: 'reject-not-kept', text: '' })}>Do not accept</Button>
                  </> : r.queue === 'awaiting_review' ? <>
                    <Button size="sm" variant="primary" loading={busy === `${r.id}/accept`} onClick={() => act(r.id, 'accept')}>Accept</Button>{' '}
                    <Button size="sm" onClick={() => openFix(r.id)}>Fix</Button>{' '}
                    <Button size="sm" variant="ghost" onClick={() => setReason({ id: r.id, action: 'reject', text: '' })}>Reject</Button>
                  </> : <>
                    <Button size="sm" variant="primary" loading={busy === `${r.id}/approve`} onClick={() => act(r.id, 'approve', { acknowledge: true })}>Approve</Button>{' '}
                    <Button size="sm" onClick={() => openFix(r.id)}>Fix</Button>{' '}
                    <Button size="sm" variant="ghost" onClick={() => setReason({ id: r.id, action: 'decline', text: '' })}>Decline</Button>
                  </>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <h2 class="h3" style="margin-top:24px">Due soon</h2>
      <p class="muted small">Promises whose check-by date falls in the next 60 days, and promises past their check-by date that are not yet assessed. The monthly research run checks these first.</p>
      {!dueItems.length ? <p class="muted">Nothing due in the next 60 days.</p> : (
        <table class="table" data-due-soon>
          <thead><tr><th>Check by</th><th>Promise</th><th>Status</th><th></th></tr></thead>
          <tbody>{dueItems.map((r) => <tr key={r.id}><td>{fmtDate(r.check_by_date)}</td><td><a href={`#/observatory/commitments-tracker/record/${encodeURIComponent(r.id)}`}>{r.organisation_name ?? r.title}</a><div class="muted small">{r.instrument_name}</div></td>
            <td>{r.assessed_status_label}</td><td><span class={`pill pill--${r.due === 'overdue' ? 'warn' : 'off'}`}>{r.due === 'overdue' ? 'overdue' : 'due soon'}</span></td></tr>)}</tbody>
        </table>
      )}
      <Dialog open={!!reason} title={{ reject: 'Reject and unpublish this promise', decline: 'Decline this promise', 'reject-not-kept': 'Do not accept "not kept"' }[reason?.action] ?? ''} onClose={() => setReason(null)}
        footer={<><Button onClick={() => setReason(null)}>Cancel</Button><Button variant="primary" disabled={(reason?.text ?? '').trim().length < 3} onClick={() => { const x = reason; setReason(null); act(x.id, x.action, { reason: x.text.trim() }); }}>Confirm</Button></>}>
        {reason?.action === 'reject-not-kept' && <p class="muted small">The status is recorded as "not yet assessed"; the earlier assessment stays in the status history.</p>}
        <label class="field"><span>Reason (kept with the record; required)</span><textarea rows={3} value={reason?.text ?? ''} onInput={(e) => setReason({ ...reason, text: e.currentTarget.value })} /></label>
      </Dialog>
      <Dialog open={!!fix} wide title="Fix this promise" onClose={() => setFix(null)}
        footer={<><Button onClick={() => setFix(null)}>Cancel</Button><Button variant="primary" onClick={() => { const x = fix; setFix(null); act(x.id, 'fix', { fields: Object.fromEntries(Object.entries(x.fields).map(([k, v]) => [k, v === '' ? null : v])) }); }}>Save the fix</Button></>}>
        <p class="muted small">The status and its evidence are changed in the full record (open it from the list); every change of status is kept in the status history.</p>
        {fix && FIX_FIELDS.map(([k, l]) => <label class="field" key={k}><span>{l}</span><textarea rows={2} value={fix.fields[k] ?? ''} onInput={(e) => setFix({ ...fix, fields: { ...fix.fields, [k]: e.currentTarget.value } })} /></label>)}
      </Dialog>
      <Dialog open={!!hist} wide title={`Status history ${hist?.id ?? ''}`} onClose={() => setHist(null)} footer={<Button onClick={() => setHist(null)}>Close</Button>}>
        {!hist?.items?.length ? <p class="muted">No status change recorded yet.</p> : (
          <table class="table"><thead><tr><th>When</th><th>As assessed</th><th>Shown as</th><th>Evidence</th><th>Assessed</th></tr></thead>
            <tbody>{hist.items.map((h) => <tr key={h.id}><td>{fmtDate(h.changed_at)}</td><td>{h.assessed_status}{h.not_kept_accepted ? ' (accepted)' : ''}</td><td>{h.status}</td>
              <td>{h.evidence_url ? <a href={h.evidence_url} rel="noopener noreferrer" target="_blank">{h.evidence_url}</a> : '—'}{h.evidence_quote && <div class="muted small">{h.evidence_quote}</div>}</td><td>{h.assessed_on ?? '—'}</td></tr>)}</tbody></table>
        )}
      </Dialog>
    </>
  );
}
