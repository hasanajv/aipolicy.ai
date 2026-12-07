// Where to turn — the owner's review queue (#/where-to-turn; Monday prompt of 7 Dec 2026, Phase 2 A).
// Routes published under decision P ("not yet reviewed by a person"), routes held by the independent check or a held
// category (rule 6), and routes not yet published, in one list sorted by risk (high first). Per route:
//   Accept  — a person reviewed it: the approval basis becomes "person" (the not-yet-reviewed label goes)
//   Reject  — unpublish (or reject) with a reason; nothing is deleted; a public route gets a dated Corrections entry
//   Fix     — correct its fields, then it counts as reviewed
//   Approve / Decline — for a held or waiting route
// The go-live line shows how far the public pages are from the threshold (20 jurisdictions × 2 checked routes).
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Dialog, toast, errText, fmtDate, saveBlob } from '../../ui.jsx';

const QUEUE = { awaiting_review: 'Published, not yet reviewed', held: 'Held for you', waiting: 'Not yet published' };
const RISK = { high: 'bad', medium: 'warn', low: 'ok' };
const FIX_FIELDS = [['channel', 'How to complain'], ['complaint_page_url', 'Official complaint page'], ['languages_accepted', 'Languages accepted'], ['cost', 'Cost'],
  ['deadline_to_complain', 'Deadline to complain'], ['lawyer_needed', 'Lawyer needed'], ['possible_outcomes', 'Possible outcomes']];

export default function WhereToTurnReview() {
  const { data, loading, reload } = useLoad('/where-to-turn/review');
  const [busy, setBusy] = useState('');
  const [reason, setReason] = useState(null);   // { id, action, text }
  const [fix, setFix] = useState(null);         // { id, fields }
  const act = async (id, action, body = {}) => {
    setBusy(`${id}/${action}`);
    const r = await api('POST', `/where-to-turn/records/${encodeURIComponent(id)}/${action}`, body);
    setBusy('');
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    toast(action === 'reject' && r.data?.correction_suggested ? 'Unpublished. Add a dated entry on the Corrections page.' : 'Saved.', 'ok',
      action === 'reject' && r.data?.correction_suggested ? { label: 'Corrections', run: () => { location.hash = '#/corrections'; } } : null);
    reload();
  };
  const excel = async () => { setBusy('xlsx'); const r = await api('GET', '/where-to-turn/review.xlsx', undefined, { file: true }); setBusy(''); if (!r.ok) return toast(errText(r), 'bad'); saveBlob(r); };
  const openFix = async (id) => { const r = await api('GET', `/observatories/where-to-turn/records/${encodeURIComponent(id)}`); setFix({ id, fields: Object.fromEntries(FIX_FIELDS.map(([k]) => [k, r.ok ? (r.data?.record ?? r.data)?.[k] ?? '' : ''])) }); };
  if (loading) return <Loading />;
  const items = data?.items ?? [], st = data?.status, c = data?.counts ?? {};
  return (
    <>
      <PageHeader eyebrow="Where to turn" title="Review queue" sub="Routes to review, sorted by risk (high first). Nothing is deleted: a rejected route is unpublished with its reason."
        actions={<Button onClick={excel} loading={busy === 'xlsx'}><Icon name="download" size={15} />Excel for review</Button>} />
      {st && <p class="muted" data-go-live>Go-live threshold: {st.qualifying?.length ?? 0} of {st.threshold?.jurisdictions} jurisdictions have at least {st.threshold?.routesEach} published, checked routes ({st.published} routes published). {st.met ? 'Met: the public pages can be listed.' : 'Not met: the public pages stay hidden.'}</p>}
      <p class="muted">{Object.entries(QUEUE).map(([k, l]) => `${l}: ${c[k] ?? 0}`).join(' · ')}</p>
      {!items.length ? <Empty title="Nothing to review" text="Routes appear here after a research file is imported (npm run where-to-turn:import)." /> : (
        <table class="table">
          <thead><tr><th>Risk</th><th>Route</th><th>Queue</th><th>Check</th><th>Retrieved</th><th>Decision</th></tr></thead>
          <tbody>
            {items.map((r) => (
              <tr key={r.id}>
                <td><span class={`pill pill--${RISK[r.risk] ?? 'off'}`}>{r.risk}</span>{r.risk_reasons?.length ? <div class="muted small">{r.risk_reasons.join('; ')}</div> : null}</td>
                <td><a href={`#/observatory/where-to-turn/record/${encodeURIComponent(r.id)}`}>{r.authority_name ?? r.title}</a><div class="muted small">{r.id} · {[r.country, r.subnational_unit].filter(Boolean).join(' · ')} · {r.authority_type_label ?? '—'} · {r.sources} sources</div></td>
                <td>{QUEUE[r.queue]}{r.hold_reason && <div class="muted small">{r.hold_reason}</div>}</td>
                <td>{r.check_status ?? 'not recorded'}</td>
                <td>{r.date_retrieved ? fmtDate(r.date_retrieved) : '—'}</td>
                <td style="white-space:nowrap">
                  {r.queue === 'awaiting_review' ? <>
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
      <Dialog open={!!reason} title={reason?.action === 'reject' ? 'Reject and unpublish this route' : 'Decline this route'} onClose={() => setReason(null)}
        footer={<><Button onClick={() => setReason(null)}>Cancel</Button><Button variant="primary" disabled={(reason?.text ?? '').trim().length < 3} onClick={() => { const x = reason; setReason(null); act(x.id, x.action, { reason: x.text.trim() }); }}>Confirm</Button></>}>
        <label class="field"><span>Reason (kept with the record; required)</span><textarea rows={3} value={reason?.text ?? ''} onInput={(e) => setReason({ ...reason, text: e.currentTarget.value })} /></label>
      </Dialog>
      <Dialog open={!!fix} wide title="Fix this route" onClose={() => setFix(null)}
        footer={<><Button onClick={() => setFix(null)}>Cancel</Button><Button variant="primary" onClick={() => { const x = fix; setFix(null); act(x.id, 'fix', { fields: x.fields }); }}>Save the fix</Button></>}>
        <p class="muted small">Write "not stated" where the sources do not address a field. A field changed here needs its supporting quote in the record's claims (open the full record for sources and quotes).</p>
        {fix && FIX_FIELDS.map(([k, l]) => <label class="field" key={k}><span>{l}</span><textarea rows={2} value={fix.fields[k] ?? ''} onInput={(e) => setFix({ ...fix, fields: { ...fix.fields, [k]: e.currentTarget.value } })} /></label>)}
      </Dialog>
    </>
  );
}
