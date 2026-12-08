// Public AI Procurement Database — the owner's screens (#/public-procurement; Monday prompt of 7 Dec 2026, Phase 2 C).
// Tabs:
//   Review queue — records published under decision P ("not yet reviewed by a person"), held records and records not yet
//                  published, sorted by risk. Accept / Fix / Reject; Approve / Decline for held ones.
//   Leads        — "bought but not registered": contracts whose system was not found in the Global Algorithm Register.
//                  ADMIN ONLY, a lead for review, never published as a finding. Link a Register entry from here.
//   Search rules — every rules version (the rule-change log); a change is a new version with its reason.
//   Coverage     — the recorded search runs, and what the go-live threshold still needs.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Dialog, Tabs, toast, errText, fmtDate, saveBlob } from '../../ui.jsx';

// Owner decision 17 (8 Dec 2026): held and unpublished records go to the independent judges, not to the owner.
const QUEUE = { awaiting_review: 'Published, not yet reviewed by a person', held: 'Held: for the independent judges', waiting: 'Not yet published: for the independent judges' };
const RISK = { high: 'bad', medium: 'warn', low: 'ok' };
const RISK_WORD = { high: 'High risk', medium: 'Medium risk', low: 'Low risk' };
const CHECK_WORD = { passed: 'Passed', uncertain: 'Uncertain', failed: 'Failed' };
const FIX_FIELDS = [['buyer_name', 'Buyer'], ['purpose_summary', 'Plain summary (ours)'], ['procedure_type', 'Procedure'], ['value_label', 'What the value is'], ['contract_period', 'Contract period'], ['why_ai_quote', 'Why it counts as AI (the notice\'s words)']];

function Queue() {
  const { data, loading, reload } = useLoad('/public-procurement/review');
  const [busy, setBusy] = useState('');
  const [reason, setReason] = useState(null);
  const [fix, setFix] = useState(null);
  const act = async (id, action, body = {}) => {
    setBusy(`${id}/${action}`);
    const r = await api('POST', `/public-procurement/records/${encodeURIComponent(id)}/${action}`, body);
    setBusy('');
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    toast(action === 'reject' && r.data?.correction_suggested ? 'Unpublished. Add a dated entry on the Corrections page.' : 'Saved.', 'ok',
      action === 'reject' && r.data?.correction_suggested ? { label: 'Corrections', run: () => { location.hash = '#/corrections'; } } : null);
    reload();
  };
  const excel = async () => { setBusy('xlsx'); const r = await api('GET', '/public-procurement/review.xlsx', undefined, { file: true }); setBusy(''); if (!r.ok) return toast(errText(r), 'bad'); saveBlob(r); };
  const openFix = async (id) => { const r = await api('GET', `/observatories/public-procurement/records/${encodeURIComponent(id)}`); setFix({ id, fields: Object.fromEntries(FIX_FIELDS.map(([k]) => [k, r.ok ? (r.data?.record ?? r.data)?.[k] ?? '' : ''])) }); };
  if (loading) return <Loading />;
  const items = data?.items ?? [], c = data?.counts ?? {};
  return (
    <>
      <div class="row" style="justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
        <p class="muted">{Object.entries(QUEUE).map(([k, l]) => `${l}: ${c[k] ?? 0}`).join(' · ')} · Leads (admin only): {data?.leads ?? 0}</p>
        <Button onClick={excel} loading={busy === 'xlsx'}><Icon name="download" size={15} />Excel for review</Button>
      </div>
      {!items.length ? <Empty title="Nothing is undecided" text="Every record is either reviewed by a person or decided by the independent judges. New records appear here after the next research round." /> : (
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Table"><table class="table">
          <thead><tr><th>Risk</th><th>Contract</th><th>Queue</th><th>Check</th><th>Notice date</th><th>Decision</th></tr></thead>
          <tbody>
            {items.map((r) => (
              <tr key={r.id}>
                <td><span class={`pill pill--${RISK[r.risk] ?? 'off'}`}>{RISK_WORD[r.risk] ?? r.risk}</span>{r.risk_reasons?.length ? <div class="muted small">{r.risk_reasons.join('; ')}</div> : null}</td>
                <td><a href={`#/observatory/public-procurement/record/${encodeURIComponent(r.id)}`}>{r.title}</a><div class="muted small">{r.id} · {r.country} · {r.buyer_name} · {r.notice_kind_label ?? '—'} · {r.portal_label ?? '—'} · {r.sources} {r.sources === 1 ? 'source' : 'sources'}</div></td>
                <td>{QUEUE[r.queue]}{r.hold_reason && <div class="muted small">{r.hold_reason}</div>}</td>
                <td>{CHECK_WORD[r.check_status] ?? r.check_status ?? 'Not recorded'}</td>
                <td>{r.notice_date ? fmtDate(r.notice_date) : '—'}</td>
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
      <Dialog open={!!reason} title={reason?.action === 'reject' ? 'Reject and unpublish this contract' : 'Decline this contract'} onClose={() => setReason(null)}
        footer={<><Button onClick={() => setReason(null)}>Cancel</Button><Button variant="primary" disabled={(reason?.text ?? '').trim().length < 3} onClick={() => { const x = reason; setReason(null); act(x.id, x.action, { reason: x.text.trim() }); }}>Confirm</Button></>}>
        <label class="field"><span>Reason (kept with the record; required)</span><textarea rows={3} value={reason?.text ?? ''} onInput={(e) => setReason({ ...reason, text: e.currentTarget.value })} /></label>
      </Dialog>
      <Dialog open={!!fix} wide title="Fix this contract" onClose={() => setFix(null)}
        footer={<><Button onClick={() => setFix(null)}>Cancel</Button><Button variant="primary" onClick={() => { const x = fix; setFix(null); act(x.id, 'fix', { fields: x.fields }); }}>Save the fix</Button></>}>
        <p class="muted small">Write "not stated" where the notice does not say. A changed field needs its supporting quote in the record's claims (open the full record for sources and quotes).</p>
        {fix && FIX_FIELDS.map(([k, l]) => <label class="field" key={k}><span>{l}</span><textarea rows={2} value={fix.fields[k] ?? ''} onInput={(e) => setFix({ ...fix, fields: { ...fix.fields, [k]: e.currentTarget.value } })} /></label>)}
      </Dialog>
    </>
  );
}

function Leads() {
  const { data, loading, reload } = useLoad('/public-procurement/leads');
  const [link, setLink] = useState(null);   // { id, entry }
  const save = async (id, body) => { const r = await api('POST', `/public-procurement/records/${encodeURIComponent(id)}/register`, body); if (!r.ok) return toast(r.data?.error === 'register_entry_not_found' ? 'No Register entry with that id.' : errText(r), 'bad'); toast('Saved.', 'ok'); reload(); };
  if (loading) return <Loading />;
  const items = data?.items ?? [];
  return (
    <>
      <p class="hb-devnote muted" role="note">Bought but not registered: contracts whose system was searched for in the Global Algorithm Register and not found. These are leads for your review only. They are never shown publicly and never published as a finding.</p>
      {!items.length ? <Empty title="No leads" text="A lead appears when a record's Register check is 'not found'." /> : (
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Table"><table class="table">
          <thead><tr><th>Contract</th><th>Buyer</th><th>Notice</th><th>How the Register was searched</th><th></th></tr></thead>
          <tbody>{items.map((r) => (
            <tr key={r.id}>
              <td><a href={`#/observatory/public-procurement/record/${encodeURIComponent(r.id)}`}>{r.title}</a><div class="muted small">{r.id} · {r.country} · {r.state}</div></td>
              <td>{r.buyer_name}<div class="muted small">{(r.suppliers ?? []).join('; ')}</div></td>
              <td>{r.notice_url ? <a href={r.notice_url} target="_blank" rel="noopener noreferrer">{r.notice_id}</a> : r.notice_id}<div class="muted small">{r.notice_date ? fmtDate(r.notice_date) : ''}</div></td>
              <td class="small">{r.register_note ?? '—'}</td>
              <td style="white-space:nowrap"><Button size="sm" onClick={() => setLink({ id: r.id, entry: '' })}>Link a Register entry</Button></td>
            </tr>))}</tbody>
        </table></div>
      )}
      <Dialog open={!!link} title="Link to a Global Algorithm Register entry" onClose={() => setLink(null)}
        footer={<><Button onClick={() => setLink(null)}>Cancel</Button><Button variant="primary" disabled={!/^AR-[0-9a-fA-F]+$/.test(link?.entry ?? '')} onClick={() => { const x = link; setLink(null); save(x.id, { register_entry_id: x.entry.trim() }); }}>Link</Button></>}>
        <label class="field"><span>Register entry id (AR-…)</span><input value={link?.entry ?? ''} onInput={(e) => setLink({ ...link, entry: e.currentTarget.value.trim() })} /></label>
      </Dialog>
    </>
  );
}

function Rules() {
  const { data, loading } = useLoad('/public-procurement/rules');
  if (loading) return <Loading />;
  return (
    <>
      <p class="muted">The written search rules, one version per jurisdiction. Not public: the database was removed from the site on 8 Dec 2026 (owner decision 15, below the publication bar of decision 14). A change is a new version with its date and reason (POST /admin/api/public-procurement/rules); a version is never edited. Full text: docs/PROCUREMENT.md §3.</p>
      <div class="table-wrap" tabIndex={0} role="region" aria-label="Table"><table class="table"><thead><tr><th>Version</th><th>Jurisdiction</th><th>Written</th><th>Replaces</th><th>Why it changed</th><th>Where it is written</th></tr></thead>
        <tbody>{(data?.items ?? []).map((r) => <tr key={r.version}><td>{r.version}</td><td>{r.jurisdiction}</td><td>{r.written_on}</td><td>{r.replaces ?? '—'}</td><td>{r.change_reason ?? '—'}</td><td class="small">{r.document}</td></tr>)}</tbody></table></div>
    </>
  );
}

function Coverage() {
  const { data, loading } = useLoad('/public-procurement/coverage');
  const st = useLoad('/public-procurement/status');
  if (loading || st.loading) return <Loading />;
  const s = st.data;
  return (
    <>
      {s && <div data-go-live>
        <p class="muted">Go-live threshold: one jurisdiction complete for 2024–2026 (every portal, awards and tenders), with checked records and its search rules published. {s.met ? `Met for ${s.qualifying.join(', ')}: run npm run public-procurement:live and rebuild.` : 'Not met: the public pages stay hidden.'}</p>
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Table"><table class="table"><thead><tr><th>Jurisdiction</th><th>Complete</th><th>Still to search</th><th>Rules published</th><th>Published</th><th>Without a check</th></tr></thead>
          <tbody>{s.jurisdictions.map((j) => <tr key={j.jurisdiction}><td>{j.jurisdiction}</td><td>{j.complete ? 'yes' : 'no'}</td><td class="small">{j.missing_runs.join(', ') || '—'}</td><td>{j.rules_published ? `yes (${j.rules_version})` : 'no'}</td><td>{j.published}</td><td>{j.unchecked}</td></tr>)}</tbody></table></div>
      </div>}
      <h3>Recorded search runs</h3>
      {!(data?.items ?? []).length ? <Empty title="No search run recorded" text="A run is recorded by the importer (batch-N-coverage.json) or through POST /admin/api/public-procurement/coverage." /> : (
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Table"><table class="table"><thead><tr><th>Jurisdiction</th><th>Portal</th><th>Notices</th><th>Period</th><th>Rules</th><th>Searched</th><th>Complete</th><th>Candidates / records / excluded</th></tr></thead>
          <tbody>{data.items.map((c) => <tr key={c.id}><td>{c.jurisdiction}</td><td>{c.portal}</td><td>{c.notice_kind}</td><td>{c.period_from} – {c.period_to}</td><td>{c.rules_version}</td><td>{c.searched_on}</td><td>{c.complete ? 'yes' : 'no'}</td><td>{[c.candidates, c.records, c.excluded].map((n) => n ?? '—').join(' / ')}</td></tr>)}</tbody></table></div>
      )}
    </>
  );
}

export default function ProcurementReview() {
  const [tab, setTab] = useState('queue');
  return (
    <>
      <PageHeader eyebrow="Public AI Procurement Database" title="Review" sub="What governments buy: public contracts and tenders for AI systems. For information: records not yet decided go to the independent judges, who publish or reject each one with a reason (your decision 17 of 8 Dec 2026); nothing here waits for you, but you may still decide any of them. Nothing is deleted: a rejected record is unpublished with its reason." />
      <Tabs label="Procurement review" value={tab} onChange={setTab} tabs={[{ id: 'queue', label: 'Review queue' }, { id: 'leads', label: 'Leads (admin only)' }, { id: 'rules', label: 'Search rules' }, { id: 'coverage', label: 'Coverage and go-live' }]} />
      {tab === 'queue' ? <Queue /> : tab === 'leads' ? <Leads /> : tab === 'rules' ? <Rules /> : <Coverage />}
    </>
  );
}
