// Change detection (M4.8) and the legal timeline (M2.7). A changed or unavailable source is shown with its paragraph
// diff and the field-level suggestions for the records that rest on it (old passage, new passage, the fixed rule that
// produced it). Nothing here edits a record: Law & Standards suggestions with a value are proposals decided in Verify;
// the others are applied in the record's own editor (versioned there), then marked applied — or dismissed with a note.
// A source that no longer answers is never proof that a record is invalid: it is a review task, not a status change.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Dialog, Field, Icon, Pager, toast, errText, fmtDateTime, fmtDate } from '../../ui.jsx';
import { Select, num } from '../intel/common.jsx';

const KIND = { content_changed: 'Content changed', unavailable: 'Source unavailable', available_again: 'Available again' };
const SKIND = { quote_missing: 'Quotation no longer found', value_changed: 'Value reads differently', value_missing: 'Value no longer stated', source_unavailable: 'Source unavailable',
  legal_event: 'Legal change detected', source_changed: 'Source changed (no claim affected)' };
const SSTATE = { open: 'Open', proposed: 'Proposal in Verify', applied: 'Applied', dismissed: 'Dismissed', superseded: 'Superseded' };
const DATASET = { 'law-and-standards': 'Law & Standards', 'incident-map': 'Incident Map', 'algorithm-register': 'Algorithm Register', enforcement: 'Enforcement & Litigation' };
const BASIS = { stored_text: 'stored texts', fingerprints: 'paragraph fingerprints (no copy may be kept)', new_text_only: 'new text only', none: 'no text' };
const show = (v) => (v == null ? '—' : typeof v === 'string' ? v : JSON.stringify(v));
const tone = (s) => (s === 'applied' ? 'ok' : s === 'open' || s === 'proposed' ? 'work' : 'off');

export default function Changes({ id }) {
  return id ? <ChangeDetail key={id} id={id} /> : <ChangeList />;
}

function ChangeList() {
  const [f, setF] = useState({ kind: '', dataset: '', page: 1 });
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v !== '' && v !== 1)).toString();
  const { data: d, loading, reload } = useLoad(`/changes${qs ? `?${qs}` : ''}`);
  const [busy, setBusy] = useState(false);
  const run = async () => { setBusy(true); const r = await api('POST', '/changes/run', {}); setBusy(false); if (!r.ok) return toast(errText(r), 'bad'); toast(`${num(r.data.scan.content_changes)} change(s), ${num(r.data.routed.proposed)} proposal(s)`); reload(); };
  const s = d?.summary;
  return (
    <div class="stack">
      <PageHeader title="Change detection" sub="Documents whose content changed or that stopped answering, the records resting on them, and what a person should check. Suggestions only: nothing is changed without a person; a missing page is not proof that a record is invalid."
        actions={<Button loading={busy} onClick={run}><Icon name="refresh" size={15} />Run now</Button>} />
      {loading && !d ? <div class="card"><Loading /></div> : d && <>
        <section class="card card__pad">
          <dl class="kv">
            <div><dt>Changes recorded</dt><dd>{num(s.changes.all)} ({num(s.changes.content)} content, {num(s.changes.unavailable)} unavailable; {num(s.changes.last30)} in the last 30 days)</dd></div>
            <div><dt>Suggestions</dt><dd>{s.suggestions.length ? s.suggestions.map((x) => `${DATASET[x.dataset] ?? x.dataset}: ${num(x.n)} ${SSTATE[x.state]?.toLowerCase() ?? x.state}`).join(' · ') : 'none'}</dd></div>
            <div><dt>Legal events detected</dt><dd>{s.legal_events.length ? s.legal_events.map((x) => `${x.event_type.replace(/_/g, ' ')} (${x.state}): ${num(x.n)}`).join(' · ') : 'none'}</dd></div>
            <div><dt>Watched official sources</dt><dd>{num(s.watches.active)} active, {num(s.watches.due)} due{s.watches.last_checked ? `; last check ${fmtDateTime(s.watches.last_checked)}` : ''}</dd></div>
          </dl>
          <p class="muted" style="margin:10px 0 0; font-size:12.5px">Fixed rules, no AI: quotations and claimed values are looked for in the new text; legal changes (amendment, repeal, draft, consultation, guidance, entry-into-force date, institutional change) are read with keyword, number and date patterns per language.</p>
        </section>
        <div class="toolbar" style="margin:0; flex-wrap:wrap">
          <Select label="Kind" value={f.kind} onChange={(x) => setF({ ...f, kind: x, page: 1 })} options={KIND} />
          <Select label="Dataset" value={f.dataset} onChange={(x) => setF({ ...f, dataset: x, page: 1 })} options={Object.fromEntries(d.datasets.map((x) => [x, DATASET[x] ?? x]))} />
        </div>
        <div class="card">
          {!d.items.length ? <Empty icon="check" title="No change recorded" text="Changes appear here when a watched or collected document gets a new version, or stops answering." /> : <>
            <div class="table-wrap" tabIndex={0} role="region" aria-label="Changes"><table class="t"><thead><tr><th>Document</th><th>Change</th><th>Detected</th><th>Records</th><th>Open</th></tr></thead>
              <tbody>{d.items.map((c) => <tr>
                <td style="max-width:420px"><a href={`#/changes/${c.id}`}><strong>{c.title || c.url}</strong></a><div class="muted" style="font-size:12px; word-break:break-all">{c.url}</div></td>
                <td style="font-size:13px">{KIND[c.kind]}{c.http_status ? ` (HTTP ${c.http_status})` : ''}{c.stats?.added != null ? ` · +${c.stats.added} / −${c.stats.removed} paragraphs` : ''}</td>
                <td style="font-size:13px">{fmtDateTime(c.detected_at)}<div class="muted" style="font-size:12px">{c.detected_by}</div></td>
                <td style="font-size:13px">{num(c.affected)}</td>
                <td>{c.open_suggestions ? <span class="pill pill--work">{num(c.open_suggestions)}</span> : '—'}</td>
              </tr>)}</tbody></table></div>
            <Pager page={d.page} total={d.total} pageSize={50} onPage={(p) => setF({ ...f, page: p })} />
          </>}
        </div>
      </>}
    </div>
  );
}

function Hunks({ change }) {
  const h = change.diff ?? [];
  if (!h.length) return <p class="muted" style="margin:0">{change.kind === 'content_changed' ? 'No paragraph-level difference could be computed (see the basis above).' : 'No content compared.'}</p>;
  return <ol style="margin:0; padding-left:18px; font-size:13px">{h.map((x) => <li style="margin-bottom:8px">
    <div class="muted">Paragraph {x.a + 1} (old) / {x.b + 1} (new): {x.del} removed, {x.add} added</div>
    {(x.del_text ?? []).map((t) => <div><del>{t}</del></div>)}
    {(x.add_text ?? []).map((t) => <div><ins>{t}</ins></div>)}
    {!x.del_text && !x.add_text && <div class="muted">Texts not kept (the licence allows metadata and checksums only).</div>}
  </li>)}</ol>;
}

function ChangeDetail({ id }) {
  const { data: d, loading, reload } = useLoad(`/changes/${id}`);
  const [dlg, setDlg] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  if (loading && !d) return <div class="card"><Loading /></div>;
  if (!d) return <Empty title="Not found" text="This change does not exist." />;
  const c = d.change;
  const decide = async () => {
    setBusy(true);
    const r = await api('POST', `/changes/suggestions/${dlg.s.id}/decide`, { decision: dlg.decision, note: note || null });
    setBusy(false);
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    toast(dlg.decision === 'applied' ? `Marked applied (record version ${r.data.applied_version})` : 'Dismissed');
    setDlg(null); setNote(''); reload();
  };
  return (
    <div class="stack">
      <PageHeader back={{ href: '#/changes', label: 'Change detection' }} title={KIND[c.kind]} sub={c.title || c.url} />
      <section class="card card__pad">
        <dl class="kv">
          <div><dt>Document</dt><dd style="word-break:break-all"><a href={c.url} target="_blank" rel="noopener noreferrer">{c.url}</a></dd></div>
          <div><dt>Detected</dt><dd>{fmtDateTime(c.detected_at)} · {c.detected_by}</dd></div>
          {c.kind === 'content_changed' && <div><dt>Compared from</dt><dd>{BASIS[c.text_basis]}{c.stats?.old_paragraphs != null ? ` · ${num(c.stats.old_paragraphs)} → ${num(c.stats.new_paragraphs)} paragraphs, ${num(c.stats.unchanged ?? 0)} unchanged` : ''}</dd></div>}
          {c.kind === 'unavailable' && <div><dt>Answer</dt><dd>HTTP {c.http_status}. A missing page is not proof that a record is invalid: the records stay as they are until a person decides.</dd></div>}
          <div><dt>Licence</dt><dd>{c.licence ?? 'not stated'}{c.excerpts_kept ? ' · paragraph excerpts kept' : ' · no excerpts kept'}</dd></div>
        </dl>
      </section>
      {c.kind === 'content_changed' && <section class="card card__pad"><h2 class="nr-h">What changed</h2><Hunks change={c} /></section>}
      <section class="card">
        <div class="card__head"><h2>Suggestions for the records</h2>{d.hidden_suggestions > 0 && <span class="muted" style="font-size:12.5px">{num(d.hidden_suggestions)} more in datasets you do not work on</span>}</div>
        {!d.suggestions.length ? <p class="card__pad muted" style="margin:0">No record of your datasets rests on this document.</p> :
          <ul class="ih-versions">{d.suggestions.map((s) => <li>
            <div class="row" style="justify-content:space-between; flex-wrap:wrap">
              <strong>{s.link ? <a href={s.link}>{s.subject_title ?? s.subject_id}</a> : s.subject_title ?? s.subject_id}</strong>
              <span><span class={`pill pill--${tone(s.state)}`}>{SSTATE[s.state]}</span> <span class="muted" style="font-size:12px">{DATASET[s.dataset] ?? s.dataset} · priority {s.priority}</span></span>
            </div>
            <div style="font-size:13px">{SKIND[s.kind]} · <strong>{s.field.replace(/_/g, ' ')}</strong>{s.current_value != null ? <> · now: {show(s.current_value)}</> : null}{s.suggested_value != null ? <> · source now says: <ins>{show(s.suggested_value)}</ins></> : null}</div>
            {s.old_passage && <div style="font-size:13px"><span class="muted">Before: </span><del>{s.old_passage}</del></div>}
            {s.new_passage && <div style="font-size:13px"><span class="muted">Now: </span><ins>{s.new_passage}</ins></div>}
            <div class="muted" style="font-size:12px">Rule: {s.rule}{s.decided_by ? ` · ${SSTATE[s.state]} by ${s.decided_by} ${fmtDate(s.decided_at)}${s.applied_version ? ` (record version ${s.applied_version})` : ''}${s.decision_note ? `: ${s.decision_note}` : ''}` : ''}</div>
            {s.proposal_id && <a href={`#/hub/verify/${s.proposal_id}`} style="font-size:13px">Open the proposal in Verify</a>}
            {s.state === 'open' && s.material && <div class="row" style="gap:6px; margin-top:4px">
              <Button size="sm" onClick={() => setDlg({ s, decision: 'applied' })}>Mark applied</Button>
              <Button size="sm" variant="ghost" onClick={() => setDlg({ s, decision: 'dismissed' })}>Dismiss</Button>
            </div>}
          </li>)}</ul>}
      </section>
      {d.legal_events.length > 0 && <section class="card card__pad"><h2 class="nr-h">Legal events detected (rules, no AI)</h2>
        <ul style="margin:0; padding-left:18px; font-size:13px">{d.legal_events.map((e) => <li><strong>{e.event_type.replace(/_/g, ' ')}</strong> ({e.rule}{e.detected_date ? `, ${e.detected_date}` : ''}): {e.matched_text} <span class="muted">— {e.state}</span></li>)}</ul></section>}
      <Dialog open={!!dlg} title={dlg?.decision === 'applied' ? 'Mark the suggestion applied' : 'Dismiss the suggestion'} onClose={() => setDlg(null)}
        footer={<><Button variant="ghost" onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" loading={busy} onClick={decide}>{dlg?.decision === 'applied' ? 'Mark applied' : 'Dismiss'}</Button></>}>
        <p style="margin-top:0">{dlg?.decision === 'applied' ? 'Make the change in the record\'s own editor first: it is versioned there. This only records that the suggestion was applied, with the record version.' : 'Say why the record stays as it is (for example: the passage moved, the source was replaced by an equivalent one).'}</p>
        <Field label={dlg?.decision === 'applied' ? 'Note (optional)' : 'Reason'}><textarea rows={3} value={note} onInput={(e) => setNote(e.currentTarget.value)} /></Field>
      </Dialog>
    </div>
  );
}

const TKIND = { legal_date: 'Legal date', version: 'Version', proposal: 'Proposal', proposal_detected: 'Proposal from a detected change', decision: 'Decision', legal_event: 'Detected legal event',
  source_change: 'Source changed', source_unavailable: 'Source unavailable', milestone: 'Milestone', development: 'Development' };
/** The legal timeline of one Law & Standards record or institution (M2.7): dates, versions, proposals, detected events. */
export function LegalTimeline({ type, id }) {
  const { data: d, loading } = useLoad(id ? `/intel/timeline/${type}/${encodeURIComponent(id)}` : null);
  if (!id) return null;
  if (loading && !d) return <div class="card"><Loading rows={3} /></div>;
  if (!d) return null;
  return (
    <section class="card" aria-labelledby="tl-h">
      <div class="card__head"><h2 id="tl-h">Legal timeline</h2><span class="muted" style="font-size:12.5px">{num(d.entries.length)} entries</span></div>
      {!d.entries.length ? <p class="card__pad muted" style="margin:0">Nothing recorded yet.</p> :
        <ol class="ih-versions">{d.entries.map((e) => <li>
          <div class="row" style="justify-content:space-between; flex-wrap:wrap"><strong>{e.date ?? 'undated'} · {e.link ? <a href={e.link}>{e.title}</a> : e.title}</strong>
            <span class="muted" style="font-size:12px">{TKIND[e.kind] ?? e.kind}{e.state ? ` · ${e.state}` : ''}{e.by ? ` · ${e.by}` : ''}</span></div>
          {e.detail && <div class="muted" style="font-size:13px; word-break:break-word">{e.detail}</div>}
        </li>)}</ol>}
      <p class="card__pad muted" style="margin:0; font-size:12.5px">Detected events and proposals are suggestions until a person decides them in Verify; the record changes only then (each change is a version).</p>
    </section>
  );
}
