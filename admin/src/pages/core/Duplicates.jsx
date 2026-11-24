// Duplicate review (M4.9): pairs of records that may be the same, from the deduplication engine (fixed rules, no AI),
// in every dataset and among the canonical entities. Each pair is shown side by side with the score and every reason that
// produced it. A person decides: the same record (choose, field by field, what the record kept ends up with; the other is
// archived by its dataset and kept as a redirect; a published record is never merged into one that is not published),
// different records (remembered: never proposed again), related records (linked), or later. Nothing is merged
// automatically. The Algorithm Register keeps each source's entry as published: "same" records one system.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Dialog, Field, Icon, Pager, toast, errText, fmtDateTime, ago } from '../../ui.jsx';
import { Select, num } from '../intel/common.jsx';

export const DATASET = { 'law-and-standards': 'Law & Standards', 'incident-map': 'Incident Map', 'algorithm-register': 'Algorithm Register', enforcement: 'Enforcement & Litigation', procurement: 'Procurement', entities: 'Canonical entities' };
const STATE = { open: 'Open', deferred: 'Later', same: 'Same record', different: 'Different', related: 'Related', superseded: 'Superseded' };
const BAND = { high: 'High', medium: 'Medium', low: 'Low' };
const tone = (s) => (s === 'same' || s === 'related' ? 'ok' : s === 'open' || s === 'deferred' ? 'work' : 'off');
const show = (v) => (v == null || v === '' ? '—' : Array.isArray(v) ? v.join('; ') || '—' : typeof v === 'object' ? JSON.stringify(v) : String(v));
const W = (w) => (w > 0 ? `+${w.toFixed(2)}` : w.toFixed(2));

export default function Duplicates({ id }) {
  return id ? <PairDetail key={id} id={id} /> : <PairList />;
}

function PairList() {
  const [f, setF] = useState({ dataset: '', state: '', band: '', page: 1 });
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v !== '' && v !== 1)).toString();
  const { data: d, loading, reload } = useLoad(`/duplicates${qs ? `?${qs}` : ''}`);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true); const r = await api('POST', '/duplicates/run', {}); setBusy(false);
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    toast(r.data.datasets.map((x) => `${DATASET[x.dataset] ?? x.dataset}: ${num(x.open)} open`).join(' · ')); reload();
  };
  const counts = {};
  for (const c of d?.summary?.counts ?? []) if (c.state === 'open' || c.state === 'deferred') counts[c.dataset] = (counts[c.dataset] ?? 0) + c.n;
  return (
    <div class="stack">
      <PageHeader title="Possible duplicates" sub="Records that may be the same, in every dataset and among the canonical entities. Proposed by fixed rules (identifiers, addresses, normalised titles and names in many languages, aliases, dates), never by AI, and never merged automatically: a person decides each pair."
        actions={<Button loading={busy} onClick={run}><Icon name="refresh" size={15} />Run now</Button>} />
      {d && <section class="card card__pad">
        <dl class="kv">
          <div><dt>Open pairs</dt><dd>{Object.keys(counts).length ? Object.entries(counts).map(([k, n]) => `${DATASET[k] ?? k}: ${num(n)}`).join(' · ') : 'none'}</dd></div>
          <div><dt>Last run</dt><dd>{d.summary?.last_run ? `${fmtDateTime(d.summary.last_run.finished_at ?? d.summary.last_run.started_at)} · ${d.summary.last_run.run_by}${d.summary.last_run.error ? ` · failed: ${d.summary.last_run.error}` : ''}` : 'not run yet'}</dd></div>
        </dl>
      </section>}
      <div class="toolbar" style="margin:0; flex-wrap:wrap">
        <Select label="Dataset" value={f.dataset} onChange={(x) => setF({ ...f, dataset: x, page: 1 })} options={Object.fromEntries((d?.datasets ?? []).map((x) => [x, DATASET[x] ?? x]))} />
        <Select label="State" value={f.state} onChange={(x) => setF({ ...f, state: x, page: 1 })} all="Open" options={{ same: 'Same record', different: 'Different', related: 'Related', superseded: 'Superseded', all: 'All' }} />
        <Select label="Score" value={f.band} onChange={(x) => setF({ ...f, band: x, page: 1 })} options={BAND} />
      </div>
      <div class="card">
        {loading && !d ? <Loading /> : !d?.items.length ? <Empty icon="check" title="No pair to review" text="Pairs appear after the daily run of the deduplication engine." /> : <>
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Possible duplicates"><table class="t"><thead><tr><th>Record A</th><th>Record B</th><th>Dataset</th><th>Score</th><th>State</th></tr></thead>
            <tbody>{d.items.map((p) => <tr class="click" onClick={() => { location.hash = `#/duplicates/${p.key}`; }}>
              <td style="max-width:320px"><a href={`#/duplicates/${p.key}`} onClick={(e) => e.stopPropagation()}><strong>{p.left_title ?? p.left_id}</strong></a><div class="muted" style="font-size:12px">{p.left_id}{p.left_country ? ` · ${p.left_country}` : ''}</div></td>
              <td style="max-width:320px"><strong>{p.right_title ?? p.right_id}</strong><div class="muted" style="font-size:12px">{p.right_id}{p.right_country ? ` · ${p.right_country}` : ''}</div></td>
              <td style="font-size:13px">{DATASET[p.dataset] ?? p.dataset}</td>
              <td style="font-size:13px">{Number(p.score).toFixed(2)} <span class="muted">({BAND[p.band]})</span><div class="muted" style="font-size:12px">{p.reasons.filter((r) => r.weight > 0).slice(0, 2).map((r) => r.label).join('; ')}</div></td>
              <td><span class={`pill pill--${tone(p.state)}`}>{STATE[p.state] ?? p.state}</span></td>
            </tr>)}</tbody></table></div>
          <Pager page={d.page} total={d.total} pageSize={d.pageSize} onPage={(x) => setF({ ...f, page: x })} />
        </>}
      </div>
    </div>
  );
}

function PairDetail({ id }) {
  const { data: d, loading, reload } = useLoad(`/duplicates/${encodeURIComponent(id)}`);
  const [dlg, setDlg] = useState(null);
  if (loading && !d) return <div class="card"><Loading /></div>;
  if (!d) return <Empty title="Not found" text="This pair does not exist, or it belongs to a dataset you do not work on." />;
  const p = d.pair, open = p.state === 'open' || p.state === 'deferred';
  return (
    <div class="stack">
      <PageHeader back={{ href: '#/duplicates', label: 'Possible duplicates' }} title={`Possible duplicate · ${DATASET[p.dataset] ?? p.dataset}`} sub={<>Score {Number(p.score).toFixed(2)} ({BAND[p.band]}) · <span class={`pill pill--${tone(p.state)}`}>{STATE[p.state] ?? p.state}</span>{p.decided_by ? ` · by ${p.decided_by} ${ago(p.decided_at)}` : ''}</>}
        actions={open && <div class="row" style="gap:6px; flex-wrap:wrap">
          <Button variant="primary" onClick={() => setDlg('same')}>Same record…</Button>
          <Button onClick={() => setDlg('different')}>Different</Button>
          <Button variant="ghost" onClick={() => setDlg('related')}>Related</Button>
          {p.state === 'open' && <Button variant="ghost" onClick={() => setDlg('defer')}>Later</Button>}
        </div> || (p.state === 'different' || p.state === 'related' || p.state === 'deferred') && <Button variant="ghost" onClick={() => setDlg('reopen')}>Reopen</Button>} />
      <section class="card card__pad">
        <h2 class="nr-h">Why the rules propose this pair</h2>
        <ul style="margin:0; padding-left:18px; font-size:13.5px">{p.reasons.map((r) => <li><strong>{W(r.weight)}</strong> {r.label}{r.detail ? <span class="muted" style="font-size:12px"> · {Object.entries(r.detail).map(([k, v]) => `${k.replace(/_/g, ' ')}: ${show(v)}`).join(' · ')}</span> : null}</li>)}</ul>
        <p class="muted" style="margin:10px 0 0; font-size:12.5px">Fixed rules, no AI. {d.publication_rule}{d.subject.mode === 'link_only' ? ' Algorithm Register entries are kept as their sources publish them: "same record" records them as one system and changes neither entry.' : ''}</p>
      </section>
      <section class="card">
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Side-by-side comparison"><table class="t">
          <thead><tr><th>Field</th>{[d.left, d.right].map((s, i) => <th>{s.exists ? <><a href={s.link}>{s.title ?? s.id}</a><div class="muted" style="font-size:12px; font-weight:400">{s.id} · {s.pub_state}</div></> : <span class="muted">{i ? p.right_id : p.left_id} (no longer exists)</span>}</th>)}</tr></thead>
          <tbody>{d.fields.map((x) => <tr style={x.same ? 'opacity:.65' : ''}>
            <td style="font-size:13px; white-space:nowrap">{x.label}{x.same ? '' : <span class="pill pill--work" style="margin-left:6px">differs</span>}</td>
            <td style="font-size:13px; max-width:380px; word-break:break-word">{show(x.left)}</td><td style="font-size:13px; max-width:380px; word-break:break-word">{show(x.right)}</td>
          </tr>)}
            {d.left_sources && <tr><td style="font-size:13px">sources</td>{[d.left_sources, d.right_sources].map((l) => <td style="font-size:12.5px; word-break:break-all">{l.map((s) => <div>{s.url}</div>)}</td>)}</tr>}
            {d.left_names && <tr><td style="font-size:13px">names</td>{[d.left_names, d.right_names].map((l) => <td style="font-size:12.5px">{l.map((s) => `${s.alias} (${s.kind}${s.language ? `, ${s.language}` : ''})`).join('; ')}</td>)}</tr>}
            {d.left_names && <tr><td style="font-size:13px">records naming it</td><td>{num(d.left_mentions)}</td><td>{num(d.right_mentions)}</td></tr>}
          </tbody></table></div>
      </section>
      {d.decisions.length > 0 && <section class="card card__pad"><h2 class="nr-h">Decisions</h2>
        <ul style="margin:0; padding-left:18px; font-size:13px">{d.decisions.map((x) => <li>{fmtDateTime(x.at)} · {x.actor}: <strong>{x.decision}</strong>{x.kept_id ? ` (kept ${x.kept_id}${x.merged_id ? `, ${x.merged_id} redirects to it` : ''})` : ''} — {x.reason}</li>)}</ul></section>}
      {dlg === 'same' && <SameDialog d={d} onClose={() => setDlg(null)} onDone={reload} />}
      {dlg && dlg !== 'same' && <ReasonOnly kind={dlg} pairKey={p.key} onClose={() => setDlg(null)} onDone={reload} />}
    </div>
  );
}

/** "Same record": which record is kept, and field by field which value it ends up with. */
function SameDialog({ d, onClose, onDone }) {
  const p = d.pair;
  const pubRank = (s) => (s.pub_state === 'published' ? 1 : 0);
  const [keep, setKeep] = useState(pubRank(d.right) > pubRank(d.left) ? p.right_id : p.left_id);
  const keepSide = keep === p.left_id ? 'left' : 'right';
  const [choice, setChoice] = useState({});
  const [reason, setReason] = useState('');
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const mergeable = d.fields.filter((x) => x.mergeable && !x.same);
  const go = async () => {
    setBusy(true);
    const fields = Object.fromEntries(mergeable.map((x) => [x.name, choice[x.name] ?? keepSide]));
    const r = await api('POST', `/duplicates/${p.key}/decide`, { decision: 'same', keep, fields, reason: reason.trim(), confirm: true });
    setBusy(false);
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    toast(d.subject.mode === 'link_only' ? 'Recorded as one system (both entries kept)' : `Merged: ${r.data.merged ?? ''} now redirects to ${r.data.kept}`); onClose(); onDone();
  };
  return (
    <Dialog open wide onClose={onClose} title="The same record" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} disabled={!sure || reason.trim().length < 3} onClick={go}>Confirm</Button></>}>
      <Field label="Keep">{[['left', d.left, p.left_id], ['right', d.right, p.right_id]].map(([, s, rid]) => <label class="check"><input type="radio" name="keep" checked={keep === rid} onChange={() => setKeep(rid)} />{s.title ?? rid} <span class="muted">({rid} · {s.pub_state})</span></label>)}</Field>
      {d.subject.mode === 'link_only' ? <p style="font-size:13.5px">Both entries stay exactly as their sources publish them; the pair is recorded as one system.</p>
        : mergeable.length ? <Field label="Values the record kept ends up with" hint="Only fields that differ. Unchanged choices keep the kept record's own value.">
          <div class="table-wrap"><table class="t"><tbody>{mergeable.map((x) => <tr><td style="font-size:13px">{x.label}</td>
            {['left', 'right'].map((side) => <td style="font-size:12.5px; max-width:320px; word-break:break-word"><label class="check"><input type="radio" name={`f-${x.name}`} checked={(choice[x.name] ?? keepSide) === side} onChange={() => setChoice({ ...choice, [x.name]: side })} />{show(x[side])}</label></td>)}
          </tr>)}</tbody></table></div></Field> : <p style="font-size:13.5px">No field differs that can be taken over.</p>}
      {d.subject.mode !== 'link_only' && <p style="margin:0 0 10px; font-size:13.5px">The other record is archived by its dataset (its versions and publication history are kept) and its id redirects to the record kept. A published record is never merged into one that is not published.</p>}
      <Field label="Reason" hint="Kept with the decision and in the activity log."><textarea class="textarea" value={reason} onInput={(e) => setReason(e.currentTarget.value)} maxLength={1000} /></Field>
      <label class="check"><input type="checkbox" checked={sure} onChange={(e) => setSure(e.currentTarget.checked)} />I have checked that these two are the same.</label>
    </Dialog>
  );
}

function ReasonOnly({ kind, pairKey, onClose, onDone }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const T = { different: 'Two different records (not proposed again)', related: 'Related records (linked, both kept)', defer: 'Decide later', reopen: 'Reopen this pair' };
  const go = async () => {
    setBusy(true); const r = await api('POST', `/duplicates/${pairKey}/decide`, { decision: kind, reason: reason.trim() }); setBusy(false);
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    toast('Recorded'); onClose(); onDone();
  };
  return (
    <Dialog open onClose={onClose} title={T[kind]} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} disabled={reason.trim().length < 3} onClick={go}>Confirm</Button></>}>
      <Field label="Reason" hint="Kept with the decision and in the activity log."><textarea class="textarea" value={reason} onInput={(e) => setReason(e.currentTarget.value)} maxLength={1000} /></Field>
    </Dialog>
  );
}
