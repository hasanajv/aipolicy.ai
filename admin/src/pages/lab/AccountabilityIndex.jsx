// Research → Index: the aipolicy AI Accountability Index (Monday prompt of 7 Dec 2026, Phase 6; docs/ACCOUNTABILITY-INDEX.md).
// The current edition with its coverage per jurisdiction and pillar, what changed since the last edition and why,
// robustness (rank ranges under 20 weighting × aggregation scenarios), the top and bottom five with their evidence, the
// challenges received from the contact form, and the two decisions: "Publish this month's index" and "Withhold".
// The first public edition needs the owner's OK (an ASK of the prompt); later monthly editions publish themselves when the
// monthly update is approved, and the owner can still withhold one. Scores come only from published records. No AI.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Dialog, Field, Pill, fmtDate, fmtDateTime, toast, errText, saveBlob } from '../../ui.jsx';

const STATUS = { draft: ['warn', 'Draft (not public)'], published: ['ok', 'Published'], withheld: ['bad', 'Withheld'], superseded: ['off', 'Superseded'] };
const pct = (v) => (v == null ? '—' : v.toFixed(1));
const val = (v) => (v == null ? <span class="muted">not recorded</span> : v.toFixed(2));

export default function AccountabilityIndex({ me }) {
  const { data, loading, reload } = useLoad('/accountability-index');
  const [busy, setBusy] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [withholding, setWithholding] = useState(false);
  const [deciding, setDeciding] = useState(null);
  const e = data?.edition;
  const s = data?.settings;
  const owner = (me.accountRole ?? me.role) === 'super_admin';

  const compute = async () => { setBusy('compute'); const r = await api('POST', '/accountability-index/compute'); setBusy(''); if (!r.ok) return toast(errText(r), 'bad'); toast(`Draft edition ${r.data.edition} (version ${r.data.version}) computed.`); reload(); };
  const csv = async () => { setBusy('csv'); const r = await api('GET', `/accountability-index/editions/${e.id}.csv`, undefined, { file: true }); setBusy(''); if (!r.ok) return toast(errText(r), 'bad'); saveBlob(r); };

  if (loading && !data) return <Loading />;
  const scored = e ? e.coverage.filter((u) => u.scored) : [];
  return (
    <div class="stack">
      <PageHeader eyebrow="Research" title="AI Accountability Index"
        sub="The aipolicy AI Accountability Index scores how far each jurisdiction's rules on AI are carried out, visible, tested, enforced and open to redress, from the platform's own published records only. An indicator without a published record is “not recorded”, never estimated; a jurisdiction is scored only when every pillar has at least 80% of its indicators recorded."
        actions={<>
          <Button onClick={compute} loading={busy === 'compute'}>Compute a draft now</Button>
          {e && <Button onClick={csv} loading={busy === 'csv'}>All scores (CSV)</Button>}
        </>} />

      <section class="card card__pad">
        <h2 style="margin-top:0">Publication</h2>
        {s?.first_edition_ok
          ? <p>The first public edition was approved by {s.ok_by} on {fmtDate(s.ok_at)}. Each month the index is recomputed when the monthly update is approved{ s.auto_publish ? ' and published at once' : '' }; you can withhold an edition below.</p>
          : <p><Pill tone="warn">Waiting for the owner</Pill> No edition is public. The index pages on the website stay hidden until the owner reads the method, the scored list, the top and bottom five with their evidence and the robustness below, and presses “Publish this month's index”. After that, run <code>npm run accountability-index:live</code> and rebuild the website.</p>}
        {!e ? <Empty icon="chart" title="No edition computed yet" text="Compute a draft to see which jurisdictions the published records can score." /> : <>
          <p><strong>Edition {e.edition}, version {e.version}</strong> <Pill tone={STATUS[e.status]?.[0]}>{STATUS[e.status]?.[1] ?? e.status}</Pill> · {e.label} · method {e.method_version} · computed {fmtDateTime(e.computed_at)} by {e.computed_by}
            {e.published_at && <> · published {fmtDateTime(e.published_at)} by {e.published_by}</>}{e.withheld_reason && <> · withheld: {e.withheld_reason}</>}</p>
          <p>{scored.filter((u) => u.kind === 'country').length} countries and {scored.filter((u) => u.kind === 'us_state').length} US states scored; {e.coverage.length - scored.length} jurisdictions “not yet scored”.</p>
          {e.status === 'draft' && <div class="row" style="gap:8px">
            <Button variant="primary" disabled={!owner} title={owner ? '' : 'Only the owner (super administrator) publishes the index.'} onClick={() => setPublishing(true)}>Publish this month's index</Button>
          </div>}
          {['draft', 'published'].includes(e.status) && owner && <div style="margin-top:8px"><Button variant="ghost" onClick={() => setWithholding(true)}>Withhold this edition</Button></div>}
        </>}
      </section>

      {e && <Coverage e={e} pillars={data.pillars} />}
      {e && <TopBottom e={e} indicators={data.indicators} />}
      {e && <Robustness e={e} pillars={data.pillars} />}
      {e && <Changes e={e} />}
      {e && e.sources_not_used?.length > 0 && <section class="card">
        <h2 class="card__pad" style="margin:0">Sources not used in this edition</h2>
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Sources not used"><table class="t"><thead><tr><th>Indicator</th><th>Source</th><th>Why</th></tr></thead>
          <tbody>{e.sources_not_used.map((x) => <tr><td>{x.indicator}</td><td>{x.source}</td><td>{x.reason}</td></tr>)}</tbody></table></div>
      </section>}

      <section class="card">
        <h2 class="card__pad" style="margin:0">Challenges to a score</h2>
        {!data.challenges.length ? <p class="card__pad muted" style="margin:0">None received. A challenge arrives through the contact form (topic “Challenge a score”); the sender's details stay in Enquiries.</p> :
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Challenges"><table class="t"><thead><tr><th>Received</th><th>Jurisdiction</th><th>Message</th><th>Status</th><th><span class="sr">Decide</span></th></tr></thead>
            <tbody>{data.challenges.map((c) => <tr><td>{fmtDate(c.received_at)}</td><td>{c.unit ?? '—'}</td><td>{c.message}</td>
              <td>{c.status === 'received' ? <Pill tone="warn">To decide</Pill> : <><Pill tone={c.status === 'accepted' ? 'ok' : 'off'}>{c.status}</Pill><div class="muted" style="font-size:12px">{c.decided_by}: {c.decision_note}</div></>}</td>
              <td>{c.status === 'received' && <Button size="sm" variant="ghost" onClick={() => setDeciding(c)}>Decide</Button>}</td></tr>)}</tbody></table></div>}
        {data.corrections.length > 0 && <div class="card__pad"><h3>Public corrections</h3><ul>{data.corrections.map((c) => <li>{c.corrected_on} · {c.unit}{c.indicator_id ? ` · ${c.indicator_id}` : ''}: {c.what}</li>)}</ul></div>}
      </section>

      <section class="card">
        <h2 class="card__pad" style="margin:0">Version history</h2>
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Editions"><table class="t"><thead><tr><th>Edition</th><th>Version</th><th>Status</th><th>Computed</th><th>Published</th></tr></thead>
          <tbody>{data.editions.map((x) => <tr><td>{x.edition.slice(0, 7)}</td><td>{x.version}</td><td><Pill tone={STATUS[x.status]?.[0]}>{STATUS[x.status]?.[1] ?? x.status}</Pill>{x.withheld_reason && <div class="muted" style="font-size:12px">{x.withheld_reason}</div>}</td><td>{fmtDateTime(x.computed_at)}<div class="muted" style="font-size:12px">{x.computed_by}</div></td><td>{x.published_at ? `${fmtDateTime(x.published_at)} · ${x.published_by}` : '—'}</td></tr>)}</tbody></table></div>
      </section>

      <PublishDialog open={publishing} e={e} first={!s?.first_edition_ok} onClose={() => setPublishing(false)} onDone={() => { setPublishing(false); reload(); }} />
      <WithholdDialog open={withholding} e={e} onClose={() => setWithholding(false)} onDone={() => { setWithholding(false); reload(); }} />
      <DecideDialog c={deciding} onClose={() => setDeciding(null)} onDone={() => { setDeciding(null); reload(); }} />
    </div>
  );
}

function Coverage({ e, pillars }) {
  return <section class="card">
    <h2 class="card__pad" style="margin:0 0 4px">Coverage per jurisdiction and pillar</h2>
    <p class="card__pad muted" style="margin:0; font-size:12.5px">Indicators recorded of each pillar; a pillar counts once at least 80% of its indicators are recorded (rounded up). Rank ranges come from the robustness scenarios.</p>
    <div class="table-wrap" tabIndex={0} role="region" aria-label="Coverage"><table class="t">
      <thead><tr><th>Jurisdiction</th><th>Score</th><th>Rank</th><th>Gap</th>{pillars.map((p) => <th title={p.measures}>{p.n}. {p.name}</th>)}</tr></thead>
      <tbody>{[...e.coverage].sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || a.code.localeCompare(b.code)).map((u) => <tr>
        <td><strong>{u.code}</strong> {u.name}{u.kind === 'us_state' && <span class="muted"> (US state)</span>}</td>
        <td>{u.scored ? pct(u.score) : <span class="muted">not yet scored</span>}</td><td>{u.rank_text ?? '—'}</td><td>{u.scored ? pct(u.gap) : '—'}</td>
        {pillars.map((p) => { const c = u.pillars[p.id]; return <td><Pill tone={c.complete ? 'ok' : c.recorded ? 'warn' : 'off'}>{c.recorded}/{c.of}</Pill>{c.score != null && <div class="muted" style="font-size:12px">{pct(c.score)}</div>}</td>; })}
      </tr>)}</tbody></table></div>
  </section>;
}

function TopBottom({ e, indicators }) {
  const block = (title, list) => <div class="card__pad"><h3>{title}</h3>{!list.length ? <p class="muted">No jurisdiction is scored yet.</p> : list.map((u) => <details>
    <summary><strong>{u.code}</strong> {u.name} · {pct(u.score)} · {u.rank_text}</summary>
    <div class="table-wrap" tabIndex={0} role="region" aria-label={`Evidence for ${u.name}`}><table class="t"><thead><tr><th>Indicator</th><th>Value</th><th>Evidence (published records)</th></tr></thead>
      <tbody>{u.evidence.map((x) => <tr><td>{x.indicator} {indicators.find((i) => i.id === x.indicator)?.name}</td><td>{val(x.value)}</td>
        <td>{x.records.length ? x.records.map((r) => <div><a href={r.page} target="_blank" rel="noopener">{r.title}</a> <span class="muted">({r.dataset})</span></div>) : <span class="muted">—</span>}</td></tr>)}</tbody></table></div>
  </details>)}</div>;
  return <section class="card"><h2 class="card__pad" style="margin:0">Top and bottom five, with their evidence</h2>{block('Top five', e.top5)}{block('Bottom five', e.bottom5)}</section>;
}

function Robustness({ e, pillars }) {
  const r = e.robustness?.country;
  return <section class="card card__pad">
    <h2 style="margin-top:0">Robustness</h2>
    {!r ? <p class="muted">Not enough countries are scored to test robustness.</p> : <>
      <p>{r.scenarios.length} scenarios ({[...new Set(r.scenarios.map((x) => x.weighting))].length} weightings × {[...new Set(r.scenarios.map((x) => x.aggregation))].length} ways to combine the pillars). Each country's rank range is the lowest and highest rank it reaches across them.</p>
      <div class="table-wrap" tabIndex={0} role="region" aria-label="Rank ranges"><table class="t"><thead><tr><th>Country</th><th>Published rank</th><th>Range</th></tr></thead>
        <tbody>{Object.entries(r.ranks).sort((a, b) => a[1].central - b[1].central).map(([k, v]) => <tr><td>{k}</td><td>{v.central}</td><td>{v.low}–{v.high}</td></tr>)}</tbody></table></div>
      <h3>Internal consistency (Cronbach's alpha per pillar)</h3>
      <ul>{pillars.map((p) => { const c = r.consistency[p.id]; return <li>{p.name}: {c?.alpha == null ? 'not computed' : c.alpha.toFixed(2)} <span class="muted">({c?.note})</span></li>; })}</ul>
    </>}
  </section>;
}

function Changes({ e }) {
  return <section class="card">
    <h2 class="card__pad" style="margin:0">What changed since the last edition, and why</h2>
    {!e.changes?.length ? <p class="card__pad muted" style="margin:0">Nothing changed, or this is the first edition.</p> :
      <div class="table-wrap" tabIndex={0} role="region" aria-label="Changes"><table class="t"><thead><tr><th>Jurisdiction</th><th>Indicator</th><th>From</th><th>To</th><th>Why</th></tr></thead>
        <tbody>{e.changes.slice(0, 200).map((c) => <tr><td>{c.unit}</td><td>{c.indicator ?? 'score'}</td><td>{val(c.from)}</td><td>{val(c.to)}</td><td>{c.why}</td></tr>)}</tbody></table></div>}
  </section>;
}

function PublishDialog({ open, e, first, onClose, onDone }) {
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!open || !e) return null;
  const go = async () => { setBusy(true); const r = await api('POST', `/accountability-index/editions/${e.id}/publish`, { owner_ok: ok }); setBusy(false); if (!r.ok) return toast(r.data?.message || errText(r), 'bad'); toast(`Edition ${e.edition} published. Run “npm run accountability-index:live” and rebuild the website to show it.`); onDone(); };
  return <Dialog open title="Publish this month's index" onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} disabled={first && !ok} onClick={go}>Publish</Button></>}>
    <p>Edition {e.edition}, version {e.version}. Publishing makes the scores, ranks and evidence public and adds them to the time series. A published edition is never changed; a correction goes into the next edition and the corrections list.</p>
    {first && <label class="row" style="gap:8px; align-items:flex-start"><input type="checkbox" checked={ok} onChange={(x) => setOk(x.currentTarget.checked)} />
      <span>I have read the method, the scored list, the top and bottom five with their evidence and the robustness results, and I approve the first public edition.</span></label>}
  </Dialog>;
}

function WithholdDialog({ open, e, onClose, onDone }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  if (!open || !e) return null;
  const go = async () => { setBusy(true); const r = await api('POST', `/accountability-index/editions/${e.id}/withhold`, { reason }); setBusy(false); if (!r.ok) return toast(r.data?.message || errText(r), 'bad'); toast('Edition withheld. It is kept and never shown.'); onDone(); };
  return <Dialog open title="Withhold this edition" onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} disabled={reason.trim().length < 3} onClick={go}>Withhold</Button></>}>
    <p>The edition is kept with your reason and is never shown; its points leave the time series. The previous published edition stays public.</p>
    <Field label="Reason"><textarea rows={3} value={reason} onInput={(x) => setReason(x.currentTarget.value)} /></Field>
  </Dialog>;
}

function DecideDialog({ c, onClose, onDone }) {
  const [f, setF] = useState({ decision: 'rejected', note: '', correction: '' });
  const [busy, setBusy] = useState(false);
  if (!c) return null;
  const go = async () => { setBusy(true); const r = await api('POST', `/accountability-index/challenges/${c.id}/decide`, { ...f, correction: f.correction || null }); setBusy(false); if (!r.ok) return toast(r.data?.message || errText(r), 'bad'); toast('Decision saved.'); onDone(); };
  return <Dialog open title={`Challenge about ${c.unit ?? 'a score'}`} onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} disabled={f.note.trim().length < 3 || (f.decision === 'accepted' && f.correction.trim().length < 3)} onClick={go}>Save decision</Button></>}>
    <p>{c.message}</p>
    <Field label="Decision"><select value={f.decision} onChange={(x) => setF({ ...f, decision: x.currentTarget.value })}><option value="rejected">Rejected (the records stand)</option><option value="accepted">Accepted (correct the records)</option></select></Field>
    <Field label="Note (why)"><textarea rows={3} value={f.note} onInput={(x) => setF({ ...f, note: x.currentTarget.value })} /></Field>
    {f.decision === 'accepted' && <Field label="Public correction" hint="Shown, dated, in the index's corrections list. Correct the record itself in its database; the next edition recomputes from it."><textarea rows={2} value={f.correction} onInput={(x) => setF({ ...f, correction: x.currentTarget.value })} /></Field>}
  </Dialog>;
}
