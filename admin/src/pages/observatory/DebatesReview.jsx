// Follow the big debates — the owner's review (#/debates; Monday prompt of 7 Dec 2026, Phase 10 B-E; docs/DEBATES.md).
// Bills step by step, Compare proposals rows, Key text cards and Debate pages, one list sorted by risk (held first, then
// published and not yet reviewed). Accept (reviewed by a person), Unpublish with a reason (never deleted), Publish a held
// item after review; the debate pages' balance check and switch (4 complete pages needed); re-check bill stages now.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Dialog, toast, errText, fmtDate } from '../../ui.jsx';

const STATE = { published: 'ok', held: 'warn', unpublished: 'off' };
const STAGE = { introduced: 'Introduced', in_committee: 'In committee', passed_first_chamber: 'Passed the first chamber', passed_second_chamber: 'Passed the second chamber', final_text_agreed: 'Final text agreed', signed_or_enacted: 'Signed or enacted', in_force: 'In force' };

export default function DebatesReview() {
  const { data, loading, reload } = useLoad('/debates');
  const [busy, setBusy] = useState('');
  const [reason, setReason] = useState(null);   // { key, action, text }
  const [hist, setHist] = useState(null);
  const [kind, setKind] = useState('');
  const act = async (key, action, body = {}) => {
    setBusy(`${key}/${action}`);
    const r = await api('POST', `/debates/${encodeURIComponent(key)}/${action}`, body);
    setBusy('');
    if (!r.ok) return toast(errText(r), 'bad');
    toast(action === 'unpublish' ? 'Unpublished (kept, with your reason). If it was public, add a dated entry on the Corrections page.' : 'Saved.', 'ok',
      action === 'unpublish' ? { label: 'Corrections', run: () => { location.hash = '#/corrections'; } } : null);
    reload();
  };
  const recheck = async () => { setBusy('recheck'); const r = await api('POST', '/debates/recheck-bills', {}); setBusy(''); if (!r.ok) return toast(errText(r), 'bad'); toast(`Bills re-checked: ${r.data.checked}; moved on: ${r.data.moved.length}; could not be read: ${r.data.failed.length}.`, 'ok'); reload(); };
  const openHist = async (key) => { const r = await api('GET', `/debates/${encodeURIComponent(key)}/history`); if (!r.ok) return toast(errText(r), 'bad'); setHist({ key, items: r.data?.items ?? [] }); };
  if (loading) return <Loading />;
  const items = (data?.items ?? []).filter((i) => !kind || i.kind === kind), c = data?.counts ?? {}, sw = data?.debateSwitch;
  return (
    <>
      <PageHeader eyebrow="AI Law & Standards · AI Policy Pipeline" title="Bills, proposals and debates" sub="Published under decision P or Q after the independent check, labelled &quot;not yet reviewed by a person&quot; (information, not a request). Held items go to the independent judges (your decision 17), not to you. Nothing is deleted."
        actions={<Button onClick={recheck} loading={busy === 'recheck'}>Re-check bill stages now</Button>} />
      <p class="muted">{[['bill', 'Bills'], ['compare_row', 'Compare rows'], ['key_text', 'Key text cards'], ['debate', 'Debate pages']].map(([k, l]) => `${l}: ${c[k]?.published ?? 0} published, ${c[k]?.held ?? 0} held`).join(' · ')} · Published, not yet reviewed by a person: {data?.awaiting ?? 0}</p>
      {sw && <p class="muted" data-debate-switch>Debate pages: {sw.ready} of {sw.needed} needed are complete and passed the balance check ({sw.total} pages). {sw.on ? 'The public debate pages are on; a page shows only once it is complete and balance-checked.' : 'Not enough complete pages yet: the public debate pages are off until there are.'}{sw.sample && ' (Demo: the figures are samples; on or off is the real state.)'}</p>}
      <p><label>Show <select value={kind} onChange={(e) => setKind(e.currentTarget.value)}><option value="">everything</option><option value="bill">bills</option><option value="compare_row">compare rows</option><option value="key_text">key text cards</option><option value="debate">debate pages</option></select></label></p>
      {!items.length ? <Empty title="Nothing here yet" text="Items appear after the next checked research round is imported." /> : (
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Table"><table class="table">
          <thead><tr><th>Item</th><th>State</th><th>Check</th><th>Details</th><th>Decision</th></tr></thead>
          <tbody>{items.map((i) => (
            <tr key={i.key}>
              <td>{i.title}<div class="muted small">{i.kind_label} · {i.key} · version {i.version}</div></td>
              <td><span class={`pill pill--${STATE[i.state] ?? 'off'}`}>{i.state}</span>{i.label && <div class="muted small">{i.label}</div>}{i.held_reason && <div class="muted small">{i.held_reason}</div>}</td>
              <td>{i.check_status}<div class="muted small">file gate: {i.gate}</div></td>
              <td>{i.stage ? STAGE[i.stage] ?? i.stage : i.kind === 'debate' ? `${i.complete ? 'complete' : 'not complete'}; balance check: ${i.balance}` : '—'}{' '}<Button size="sm" variant="ghost" onClick={() => openHist(i.key)}>History</Button></td>
              <td style="white-space:nowrap">
                {i.state === 'published' && i.label === 'Not yet reviewed by a person' && <><Button size="sm" variant="primary" loading={busy === `${i.key}/accept`} onClick={() => act(i.key, 'accept')}>Accept</Button>{' '}</>}
                {i.state === 'published' && <Button size="sm" variant="ghost" onClick={() => setReason({ key: i.key, action: 'unpublish', text: '' })}>Unpublish</Button>}
                {i.state !== 'published' && <Button size="sm" onClick={() => setReason({ key: i.key, action: 'publish', text: '' })}>Publish after review</Button>}
                {i.kind === 'debate' && <>{' '}<Button size="sm" variant="ghost" onClick={() => setReason({ key: i.key, action: 'balance', text: '' })}>Record balance check</Button></>}
              </td>
            </tr>))}
          </tbody>
        </table></div>
      )}
      <Dialog open={!!reason} title={{ unpublish: 'Unpublish (kept, never deleted)', publish: 'Publish after your review', balance: 'Record the balance check' }[reason?.action] ?? ''} onClose={() => setReason(null)}
        footer={<><Button onClick={() => setReason(null)}>Cancel</Button>
          {reason?.action === 'balance' ? <>
            <Button onClick={() => { const x = reason; setReason(null); act(x.key, 'balance', { status: 'failed', note: x.text.trim() || undefined }); }}>Failed</Button>
            <Button variant="primary" onClick={() => { const x = reason; setReason(null); act(x.key, 'balance', { status: 'passed', complete: true, note: x.text.trim() || undefined }); }}>Passed (page complete)</Button>
          </> : <Button variant="primary" disabled={(reason?.text ?? '').trim().length < 3} onClick={() => { const x = reason; setReason(null); act(x.key, x.action, { reason: x.text.trim() }); }}>Confirm</Button>}</>}>
        {reason?.action === 'balance' && <p class="muted small">The balance check reads the page for loaded words, one-sidedness and order by preference (order is by date). The page is shown only when it is complete and passed, and only once 4 pages are ready.</p>}
        <label class="field"><span>{reason?.action === 'balance' ? 'Note (optional)' : 'Reason (kept with the record; required)'}</span><textarea rows={3} value={reason?.text ?? ''} onInput={(e) => setReason({ ...reason, text: e.currentTarget.value })} /></label>
      </Dialog>
      <Dialog open={!!hist} wide title={`History ${hist?.key ?? ''}`} onClose={() => setHist(null)} footer={<Button onClick={() => setHist(null)}>Close</Button>}>
        {!hist?.items?.length ? <p class="muted">Nothing recorded yet.</p> : (
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Table"><table class="table"><thead><tr><th>Recorded</th><th>Change</th><th>From → to</th><th>Date</th><th>By</th></tr></thead>
            <tbody>{hist.items.map((h) => <tr key={h.id}><td>{fmtDate(h.recorded_at)}</td><td>{h.change}{h.note && <div class="muted small">{h.note}</div>}</td><td>{h.from_value ?? '—'} → {h.to_value ?? '—'}</td>
              <td>{h.change_date ?? '—'}{h.source_url && <div class="small"><a href={h.source_url} rel="noopener noreferrer" target="_blank">official link</a></div>}</td><td>{h.recorded_by}</td></tr>)}</tbody></table></div>
        )}
      </Dialog>
    </>
  );
}
