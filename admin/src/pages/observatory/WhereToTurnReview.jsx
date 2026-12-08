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

// Owner decision 17 (8 Dec 2026): held and unpublished routes go to the independent judges, not to the owner.
const QUEUE = { awaiting_review: 'Published, not yet reviewed by a person', held: 'Held: for the independent judges', waiting: 'Not yet published: for the independent judges' };
const RISK = { high: 'bad', medium: 'warn', low: 'ok' };
const RISK_WORD = { high: 'High risk', medium: 'Medium risk', low: 'Low risk' };
const CHECK_WORD = { passed: 'Passed', uncertain: 'Uncertain', failed: 'Failed' };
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
      <PageHeader eyebrow="Where to turn" title="Routes not yet reviewed by a person" sub="Sorted by risk (high first). For information: records not yet decided go to the independent judges, who publish or reject each one with a reason (your decision 17 of 8 Dec 2026); nothing here waits for you, but you may still decide any of them. Nothing is deleted: a rejected route is unpublished with its reason."
        actions={<Button onClick={excel} loading={busy === 'xlsx'}><Icon name="download" size={15} />Excel for review</Button>} />
      {st && <p class="muted" data-go-live>{st.threshold?.records != null
        ? <>Bar for showing the database (your decision 14): at least {st.threshold.records} checked published routes from at least {st.threshold.sources} independent sources in at least {st.threshold.jurisdictions} jurisdictions. Now: {st.published} routes, {st.sources} sources, {st.jurisdictions_with_routes} jurisdictions. {st.met ? 'Met: the public pages are shown.' : 'Not met yet: the public pages are off until it is.'}{st.coverage_target && <> Coverage target (not a switch): {st.coverage_target.jurisdictions_with_enough_routes} of {st.coverage_target.jurisdictions} jurisdictions have at least {st.coverage_target.routesEach} routes.</>}{st.sample && ' (Demo: the figures are samples; on or off is the real state.)'}</>
        : <>Go-live threshold: {st.qualifying?.length ?? 0} of {st.threshold?.jurisdictions} jurisdictions have at least {st.threshold?.routesEach} published, checked routes ({st.published} routes published). {st.met ? 'Met: the public pages are shown.' : 'Not met yet: the public pages are off until it is.'}</>}</p>}
      <p class="muted">{Object.entries(QUEUE).map(([k, l]) => `${l}: ${c[k] ?? 0}`).join(' · ')}</p>
      {!items.length ? <Empty title="Nothing is undecided" text="Every route is either reviewed by a person or decided by the independent judges. New routes appear here after the next research round." /> : (
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Table"><table class="table">
          <thead><tr><th>Risk</th><th>Route</th><th>Queue</th><th>Check</th><th>Retrieved</th><th>Decision</th></tr></thead>
          <tbody>
            {items.map((r) => (
              <tr key={r.id}>
                <td><span class={`pill pill--${RISK[r.risk] ?? 'off'}`}>{RISK_WORD[r.risk] ?? r.risk}</span>{r.risk_reasons?.length ? <div class="muted small">{r.risk_reasons.join('; ')}</div> : null}</td>
                <td><a href={`#/observatory/where-to-turn/record/${encodeURIComponent(r.id)}`}>{r.authority_name ?? r.title}</a><div class="muted small">{r.id} · {[r.country, r.subnational_unit].filter(Boolean).join(' · ')} · {r.authority_type_label ?? '—'} · {r.sources} {r.sources === 1 ? 'source' : 'sources'}</div></td>
                <td>{QUEUE[r.queue]}{r.hold_reason && <div class="muted small">{r.hold_reason}</div>}</td>
                <td>{CHECK_WORD[r.check_status] ?? r.check_status ?? 'Not recorded'}</td>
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
        </table></div>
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
