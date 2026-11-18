// Primary-source review (M2.6): the records published in bulk from the November 2026 research snapshot, reviewed one by
// one by an editor against the official text the platform already retrieved and stored. The worklist follows the
// brief's order (binding law in force first, then adopted not in force, drafts, strategies). The review screen puts the
// record's fields and claims next to the stored text: decide each claim, select an exact quotation in the text, propose
// a correction (decided in Verify — the record is never changed from here), record the legal-status mapping where the
// status is ambiguous (an internal note), work through the checklist, then mark the record reviewed. Once reviewed, the
// public record page shows the editor wording for that record, with the date of the review (never the editor's name).
import { useRef, useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Pager, Search, useDebounced, toast, errText, fmtDate, ago, Dialog, Field } from '../../ui.jsx';
import { Select, num, fieldLabel, show, KIND } from './common.jsx';

const STATE = { not_started: ['off', 'Not started'], in_progress: ['work', 'In progress'], reviewed: ['ok', 'Reviewed by an editor'] };
const StatePill = ({ s }) => <span class={`pill pill--${STATE[s]?.[0] ?? 'off'}`}>{STATE[s]?.[1] ?? s}</span>;
const SUPPORT = { supported: 'Supported', partly_supported: 'Partly supported', not_stated: 'Not stated', contradicted: 'Contradicted', not_assessed: 'Not assessed' };
const TIER = { tier1_official_primary: 'Tier 1 · official primary', tier2_igo: 'Tier 2 · intergovernmental', tier3_reputable_secondary: 'Tier 3 · reputable secondary', tier4_other: 'Tier 4 · other' };
const claimName = (f) => ({ record: 'The record as a whole', _current_status: 'Current status (source)', _document_kind: 'Kind of document (source)', _implementation: 'Implementation (source)', _later_change: 'Later change (source)', type: 'Type', jurisdiction: 'Jurisdiction', issuing_body: 'Issuing body' }[f] ?? fieldLabel(f));

export default function LawReview() {
  const [f, setF] = useState({ q: '', state: '', group: '', country: '', page: 1 });
  const q = useDebounced(f.q);
  const qs = new URLSearchParams(Object.entries({ ...f, q }).filter(([, v]) => v !== '' && v !== 1)).toString();
  const { data: d, loading } = useLoad(`/intel/law-review${qs ? `?${qs}` : ''}`);
  const set = (p) => setF({ ...f, page: 1, ...p });
  const p = d?.progress;
  return (
    <div class="stack">
      <PageHeader title="Primary-source review" sub="The records published in bulk from the November 2026 research snapshot, one by one: compare each record with the official text the platform retrieved, record your decisions and quotations, propose corrections, then mark it reviewed. Only then does the public page say “reviewed by an editor” for that record." />
      {p && <section class="card card__pad" aria-labelledby="lr-progress">
        <h2 class="nr-h" id="lr-progress">Progress: {num(p.reviewed)} / {num(p.total)} reviewed</h2>
        <span class="ih-meter" role="img" aria-label={`${p.reviewed} of ${p.total} reviewed`} style="width:100%"><span class="ih-meter__t" style="width:100%; max-width:420px"><i style={`width:${p.total ? (p.reviewed / p.total) * 100 : 0}%`} /></span><b>{p.total ? Math.round((p.reviewed / p.total) * 100) : 0}%</b></span>
        <p class="muted" style="margin:8px 0 0; font-size:13px">{num(p.in_progress)} in progress · {num(p.not_started)} not started</p>
        <div class="row" style="margin-top:10px; gap:8px">{p.groups.map((g) => <button type="button" class="tag" style="cursor:pointer" aria-pressed={f.group === String(g.group)} onClick={() => set({ group: f.group === String(g.group) ? '' : String(g.group) })}>
          <strong>{g.group}. {g.label}</strong> · {num(g.reviewed)} / {num(g.total)}</button>)}</div>
      </section>}
      <div class="toolbar" style="margin:0">
        <Search value={f.q} onInput={(x) => set({ q: x })} placeholder="Search a title" />
        <Select label="State" value={f.state} onChange={(x) => set({ state: x })} options={{ not_started: 'Not started', in_progress: 'In progress', reviewed: 'Reviewed', all: 'All' }} all="Still to review" />
        <Select label="Group" value={f.group} onChange={(x) => set({ group: x })} options={d?.groups ?? {}} />
        <label class="row" style="gap:6px; font-size:13px"><span>Country</span><input class="input" style="width:80px" value={f.country} maxLength={3} placeholder="NL" onInput={(e) => set({ country: e.currentTarget.value.trim().toUpperCase() })} /></label>
      </div>
      <div class="card">
        {loading && !d ? <Loading /> : !d?.items.length ? <Empty icon="check" title="Nothing to show" text="No record matches these filters." /> : <>
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Records to review"><table class="t"><thead><tr><th>Record</th><th>Country</th><th>Group</th><th>Review</th><th>Claims decided</th><th>Waiting in Verify</th></tr></thead>
            <tbody>{d.items.map((r) => <tr>
              <td style="max-width:420px"><a href={`#/hub/law-review/${r.id}`}><strong>{r.title}</strong></a>{r.original_title && r.original_title !== r.title && <div class="muted" style="font-size:12.5px">{r.original_title}</div>}
                <div class="muted" style="font-size:12.5px">{KIND[r.kind] ?? r.kind} · {r.status ?? 'no status'}{r.verification_outcome ? ` · check: ${r.verification_outcome.replace(/_/g, ' ')}` : ''}</div></td>
              <td style="font-size:13px">{r.country_name ?? r.country ?? 'International'}</td>
              <td style="font-size:13px">{r.priority_group}. {r.priority_label}</td>
              <td><StatePill s={r.state} />{r.reviewed_at && <div class="muted" style="font-size:12px">{fmtDate(r.reviewed_at)}</div>}</td>
              <td style="font-size:13px">{num(r.decided)} / {num(r.claims)}</td>
              <td style="font-size:13px">{r.pending_proposals ? `${r.pending_proposals} proposal(s)` : '—'}</td>
            </tr>)}</tbody></table></div>
          <Pager page={d.page} total={d.total} pageSize={d.pageSize} onPage={(page) => setF({ ...f, page })} />
        </>}
      </div>
    </div>
  );
}

export function LawReviewDetail({ id }) {
  const { data: d, loading, reload } = useLoad(`/intel/law-review/${id}`);
  const [doc, setDoc] = useState(null);
  const [busy, setBusy] = useState(false);
  const [dlg, setDlg] = useState(null);   // {kind: 'claim'|'correction'|'reviewed'|'reopen', ...}
  const [sel, setSel] = useState(null);   // the selected passage in the text: {start, end, text}
  const versionId = doc ?? d?.documents.find((x) => x.has_text)?.version_id ?? d?.documents[0]?.version_id ?? null;
  const { data: text, reload: reloadText } = useLoad(versionId ? `/intel/law-review/${id}/text/${versionId}` : null);
  const pre = useRef(null);
  if (loading && !d) return <div class="card"><Loading /></div>;
  if (!d) return <Empty icon="alert" title="No review for this record" text="Only records published in bulk from the research snapshot are reviewed here." />;
  const open = d.review.state !== 'reviewed';
  const post = async (path, body, okText) => {
    setBusy(true);
    const r = await api('POST', `/intel/law-review/${id}${path}`, body);
    setBusy(false);
    if (!r.ok) { toast(r.data?.message || errText(r), 'bad'); return null; }
    if (okText) toast(okText);
    reload();
    if (path.startsWith('/quotes')) reloadText();
    return r.data;
  };
  // The selection in the stored text, as character offsets (trimmed), checked against the text itself.
  const takeSelection = () => {
    const s = window.getSelection();
    if (!s || !s.rangeCount || !pre.current || !text?.text) return setSel(null);
    const r = s.getRangeAt(0);
    if (!pre.current.contains(r.startContainer) || !pre.current.contains(r.endContainer)) return setSel(null);
    const before = document.createRange(); before.selectNodeContents(pre.current); before.setEnd(r.startContainer, r.startOffset);
    let start = before.toString().length, end = start + r.toString().length;
    while (start < end && /\s/.test(text.text[start])) start++;
    while (end > start && /\s/.test(text.text[end - 1])) end--;
    setSel(end > start ? { start, end, text: text.text.slice(start, end) } : null);
  };
  const marks = [...(text?.passages ?? []).map((p) => [p.char_start, p.char_end, 'engine']), ...(text?.quotes ?? []).map((q) => [q.char_start, q.char_end, 'editor'])].sort((a, b) => a[0] - b[0]);
  const segments = [];
  if (text?.text) { let at = 0; for (const [s, e, who] of marks) { if (s < at) continue; segments.push([text.text.slice(at, s), null]); segments.push([text.text.slice(s, e), who]); at = e; } segments.push([text.text.slice(at), null]); }
  const cl = d.review.checklist ?? {};

  return (
    <div class="stack">
      <PageHeader back={{ href: '#/hub/law-review', label: 'Primary-source review' }} title={d.record.title}
        sub={`${d.record.country_name ?? 'International'} · ${KIND[d.record.kind] ?? d.record.kind} · status “${d.status_mapping.native_label ?? 'none'}” · group ${d.review.priority_group}: ${d.options.groups[d.review.priority_group]}`}
        actions={<>{<StatePill s={d.review.state} />}<a class="btn btn--secondary btn--sm" href={`#/hub/records/${id}`}>Open the record</a></>} />
      {!open && <div class="notice notice--info"><Icon name="check" size={18} />Reviewed by {d.review.reviewed_by} on {fmtDate(d.review.reviewed_at)}. The public page shows the editor wording and the date. {d.review.review_note ?? ''}</div>}
      {d.review.reopened_at && open && <div class="notice notice--warn"><Icon name="alert" size={18} />Reopened by {d.review.reopened_by} {ago(d.review.reopened_at)}: {d.review.reopen_reason}</div>}
      <div class="ih-side">
        <div class="stack">
          <section class="card card__pad" aria-labelledby="lr-fields"><h2 class="nr-h" id="lr-fields">Recorded fields</h2>
            <dl class="kv">{Object.entries(d.record.fields).map(([k, v]) => <div><dt>{fieldLabel(k)}</dt><dd style="overflow-wrap:anywhere">{show(v).slice(0, 600)}</dd></div>)}</dl>
            {open && <div class="row" style="margin-top:12px"><Button size="sm" onClick={() => setDlg({ kind: 'correction', field: 'status', value: d.record.fields.status ?? '', reason: '', quote_id: '' })}><Icon name="edit" size={14} />Propose a correction</Button>
              <span class="muted" style="font-size:12.5px">A correction becomes a proposal in Verify; the record is not changed here.</span></div>}
          </section>

          <section class="card card__pad" aria-labelledby="lr-status"><h2 class="nr-h" id="lr-status">Legal status (review note)</h2>
            <p style="margin:0 0 6px; font-size:14px">Recorded: <strong>{d.status_mapping.native_label ?? 'no status'}</strong>{d.status_mapping.suggested ? <> · suggested in the brief’s terms: <strong>{d.options.brief_statuses[d.status_mapping.suggested]}</strong></> : null}</p>
            {d.status_mapping.ambiguous ? <div class="notice notice--warn"><Icon name="alert" size={18} />Ambiguous: {d.status_mapping.reasons.join('; ')}. Record the mapping before marking the record reviewed.</div>
              : <p class="muted" style="margin:0; font-size:13px">Not ambiguous{d.status_mapping.reasons.length ? ` (${d.status_mapping.reasons.join('; ')})` : ''}.</p>}
            {d.review.brief_status && <p style="margin:8px 0 0; font-size:13.5px">Mapped to <strong>{d.options.brief_statuses[d.review.brief_status]}</strong> by {d.review.brief_status_by}: {d.review.brief_status_note}</p>}
            <p class="muted" style="margin:6px 0 0; font-size:12.5px">An internal note: the public status wording does not change here.</p>
            {open && <StatusNote d={d} busy={busy} onSave={(b) => post('/status-note', b, 'Status mapping recorded')} />}
          </section>

          <section class="card" aria-labelledby="lr-claims"><div class="card__pad" style="padding-bottom:0"><h2 class="nr-h" id="lr-claims">Claims and checks ({num(d.claims.filter((c) => c.decision).length)} / {num(d.claims.length)} decided)</h2>
            <p class="muted" style="margin:0 0 8px; font-size:12.5px">From the verification engine’s stored checks and the record’s evidence. Decide each against the official text on the right.</p></div>
            {!d.claims.length ? <Empty icon="inbox" title="No claims recorded" text="No check or evidence row is recorded for this record." /> :
              <ul class="ih-versions">{d.claims.map((c) => <li>
                <div class="row" style="justify-content:space-between"><strong>{claimName(c.field)}</strong>
                  <span class="muted" style="font-size:12px">{SUPPORT[c.claim_support] ?? c.claim_support ?? '—'} · {TIER[c.source_authority] ?? 'tier not recorded'} · {c.method}</span></div>
                {(c.claim_text || c.value != null) && <div style="font-size:13px">Recorded: {c.claim_text ?? show(c.value)}</div>}
                {c.quote && <div style="font-size:13px"><q>{c.quote.slice(0, 400)}</q>{c.quote_found === false ? <span class="tag" style="margin-left:6px">not found in the text</span> : null}</div>}
                {c.decision ? <div style="font-size:13px; margin-top:4px"><span class="pill pill--info">{d.options.decisions[c.decision.decision]}</span> {c.decision.note} <span class="muted">· {c.decision.by}, {ago(c.decision.at)}</span></div> : null}
                {open && <div class="row" style="gap:6px; margin-top:6px">{Object.entries(d.options.decisions).map(([k, label]) => <Button size="sm" disabled={busy} onClick={() => ['not_supported', 'partly_supported'].includes(k) || sel
                  ? setDlg({ kind: 'claim', claim: c, decision: k, note: '', quote_id: '' }) : post('/claims', { origin_table: c.origin_table, origin_id: c.origin_id, origin_part: c.origin_part, decision: k }, `${label}: recorded`)}>{label}</Button>)}</div>}
              </li>)}</ul>}
          </section>

          <section class="card card__pad" aria-labelledby="lr-check"><h2 class="nr-h" id="lr-check">Checklist</h2>
            <ol style="margin:0; padding-left:20px; display:flex; flex-direction:column; gap:10px">{d.options.checklist.map((s) => <li>
              <strong>{s.label}</strong>{cl[s.id] ? <span class={`pill pill--${cl[s.id].value === 'problem' ? 'new' : 'ok'}`} style="margin-left:6px">{d.options.check_values[cl[s.id].value]}</span> : null}
              <div class="muted" style="font-size:12.5px">{s.help}{cl[s.id] ? ` · ${cl[s.id].by}${cl[s.id].note ? `: ${cl[s.id].note}` : ''}` : ''}</div>
              {open && <div class="row" style="gap:6px; margin-top:4px">{Object.entries(d.options.check_values).map(([k, label]) => <Button size="sm" disabled={busy} aria-pressed={cl[s.id]?.value === k}
                onClick={() => post('/checklist', { step: s.id, value: k })}>{label}</Button>)}{cl[s.id] && <Button size="sm" disabled={busy} onClick={() => post('/checklist', { step: s.id, value: 'open' })}>Clear</Button>}</div>}
            </li>)}</ol>
          </section>

          {!!(d.corrections.length || d.pending_proposals.length) && <section class="card card__pad" aria-labelledby="lr-corr"><h2 class="nr-h" id="lr-corr">Corrections and proposals</h2>
            <ul style="margin:0; padding-left:18px; font-size:13.5px">{d.corrections.map((x) => <li><strong>{fieldLabel(x.field)}</strong>: {show(x.from)} → {show(x.to)} · <a href={`#/hub/verify/${x.proposal_id}`}>{x.proposal_status === 'pending' ? 'waiting in Verify' : x.proposal_status}</a> · {x.by}, {ago(x.at)}</li>)}
              {d.pending_proposals.filter((p) => !d.corrections.some((x) => x.proposal_id === p.id)).map((p) => <li>Another proposal is waiting: <a href={`#/hub/verify/${p.id}`}>open in Verify</a></li>)}</ul>
          </section>}

          {open ? <section class="card card__pad" aria-labelledby="lr-done"><h2 class="nr-h" id="lr-done">Mark reviewed</h2>
            {d.blockers.length ? <ul class="notice notice--warn" style="display:block; margin:0 0 10px; padding-left:28px">{d.blockers.map((b) => <li>{b}</li>)}</ul>
              : <p class="muted" style="margin:0 0 10px; font-size:13px">Everything required is done. Marking reviewed writes a record version and switches the public page of this record to “AI-assisted, reviewed by an editor” with today’s date; your name stays internal.</p>}
            <Button variant="primary" disabled={busy || d.blockers.length > 0} onClick={() => setDlg({ kind: 'reviewed', note: '' })}><Icon name="check" size={15} />Mark reviewed</Button>
          </section> : <section class="card card__pad"><Button size="sm" onClick={() => setDlg({ kind: 'reopen', reason: '' })}>Reopen the review (administrators)</Button></section>}
        </div>

        <div class="stack" style="position:sticky; top:12px">
          <section class="card card__pad" aria-labelledby="lr-doc"><h2 class="nr-h" id="lr-doc">Official text as retrieved</h2>
            {!d.documents.length ? <p class="muted" style="margin:0">No source of this record was retrieved by the platform. Nothing is fetched here; a recheck can be queued in the Verification centre.</p> : <>
              <Select label="Source" value={String(versionId ?? '')} all={null} onChange={(x) => { setDoc(Number(x)); setSel(null); }}
                options={Object.fromEntries(d.documents.map((x) => [String(x.version_id), `${x.title ?? x.page_title ?? x.url} · ${TIER[x.authority] ?? 'tier ?'} · ${x.has_text ? 'text stored' : 'no text'}`]))} />
              {text && <p class="muted" style="margin:8px 0; font-size:12.5px"><a href={text.final_url ?? text.url} target="_blank" rel="noopener noreferrer">{text.final_url ?? text.url}</a> · retrieved {fmtDate(text.retrieved_at)} · {num(text.chars)} characters{text.sha256 ? ` · sha256 ${text.sha256.slice(0, 12)}…` : ''}</p>}
              {text && !text.available ? <p class="muted">The text of this retrieval is not stored.</p> : text && <>
                <p class="muted" style="margin:0 0 6px; font-size:12.5px"><mark>Marked</mark>: quotations the engine located; <mark style="background:#CDEBD8; outline-color:#5BAA7A">green</mark>: quotations added in this review. Select text to quote it.</p>
                <div class="ih-doc" ref={pre} tabIndex={0} onMouseUp={takeSelection} onKeyUp={takeSelection} aria-label="Stored text of the source">{segments.map(([t, who]) => who ? <mark style={who === 'editor' ? 'background:#CDEBD8; outline-color:#5BAA7A' : undefined}>{t}</mark> : t)}</div>
                {open && <div class="row" style="margin-top:8px">{sel ? <><span style="font-size:12.5px">Selected {num(sel.end - sel.start)} characters</span>
                  <QuoteButton d={d} busy={busy} sel={sel} onAdd={async (field, section) => { const r = await post('/quotes', { version_id: versionId, char_start: sel.start, char_end: sel.end, text: sel.text, field, section: section || null }, 'Quotation added as evidence'); if (r) setSel(null); }} /></>
                  : <span class="muted" style="font-size:12.5px">Select a passage in the text to add it as an exact quotation.</span>}</div>}
              </>}
            </>}
          </section>
          {!!d.quotes.length && <section class="card card__pad" aria-labelledby="lr-q"><h2 class="nr-h" id="lr-q">Quotations added in this review</h2>
            <ul class="ih-quotes">{d.quotes.map((q) => <li><strong>{claimName(q.field)}</strong>{q.section ? ` (${q.section})` : ''}: <q>{q.text.slice(0, 300)}</q> · characters {q.char_start}–{q.char_end} · {q.by}
              {q.withdrawn_at ? <span class="tag" style="margin-left:6px">withdrawn</span> : open && <button type="button" class="linkbtn" style="margin-left:6px" onClick={() => post(`/quotes/${q.id}/withdraw`, {}, 'Quotation withdrawn')}>Withdraw</button>}</li>)}</ul>
          </section>}
        </div>
      </div>

      <Dialog open={!!dlg} title={dlg?.kind === 'claim' ? `${d.options.decisions[dlg.decision]}: ${claimName(dlg.claim.field)}` : dlg?.kind === 'correction' ? 'Propose a correction' : dlg?.kind === 'reviewed' ? 'Mark this record reviewed' : 'Reopen the review'}
        onClose={() => setDlg(null)} footer={<><Button onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" loading={busy} onClick={async () => {
          const ok = dlg.kind === 'claim' ? await post('/claims', { origin_table: dlg.claim.origin_table, origin_id: dlg.claim.origin_id, origin_part: dlg.claim.origin_part, decision: dlg.decision, note: dlg.note || undefined, quote_id: dlg.quote_id ? Number(dlg.quote_id) : null }, 'Decision recorded')
            : dlg.kind === 'correction' ? await post('/corrections', { field: dlg.field, value: dlg.value, reason: dlg.reason, quote_id: dlg.quote_id ? Number(dlg.quote_id) : null }, 'Correction proposed: decide it in Verify')
            : dlg.kind === 'reviewed' ? await post('/reviewed', { note: dlg.note || undefined }, 'Marked reviewed')
            : await post('/reopen', { reason: dlg.reason }, 'Review reopened');
          if (ok) setDlg(null);
        }}>Save</Button></>}>
        {dlg?.kind === 'claim' && <>
          <Field label="Note" hint={['not_supported', 'partly_supported'].includes(dlg.decision) ? 'Required: what the text does not support.' : 'Optional.'}><textarea class="input" rows={3} value={dlg.note} onInput={(e) => setDlg({ ...dlg, note: e.currentTarget.value })} /></Field>
          <QuoteSelect d={d} value={dlg.quote_id} onChange={(x) => setDlg({ ...dlg, quote_id: x })} />
        </>}
        {dlg?.kind === 'correction' && <>
          <Field label="Field"><select class="select" value={dlg.field} onChange={(e) => setDlg({ ...dlg, field: e.currentTarget.value, value: d.record.fields[e.currentTarget.value] ?? '' })}>{d.options.editable.filter((k) => k !== 'kind').map((k) => <option value={k}>{fieldLabel(k)}</option>)}</select></Field>
          <Field label="Corrected value" hint={dlg.field === 'status' ? undefined : /_on$/.test(dlg.field) ? 'YYYY, YYYY-MM or YYYY-MM-DD' : 'As it should read'}>
            {dlg.field === 'status' ? <select class="select" value={dlg.value} onChange={(e) => setDlg({ ...dlg, value: e.currentTarget.value })}>{Object.entries(d.options.statuses).map(([k, v]) => <option value={k}>{v}</option>)}</select>
              : <input class="input" value={Array.isArray(dlg.value) ? dlg.value.join(', ') : String(dlg.value ?? '')} onInput={(e) => setDlg({ ...dlg, value: e.currentTarget.value })} />}</Field>
          <Field label="Reason" hint="Required. Say where the official text says so."><textarea class="input" rows={3} value={dlg.reason} onInput={(e) => setDlg({ ...dlg, reason: e.currentTarget.value })} /></Field>
          <QuoteSelect d={d} value={dlg.quote_id} onChange={(x) => setDlg({ ...dlg, quote_id: x })} />
        </>}
        {dlg?.kind === 'reviewed' && <Field label="Note (internal, optional)"><textarea class="input" rows={3} value={dlg.note} onInput={(e) => setDlg({ ...dlg, note: e.currentTarget.value })} /></Field>}
        {dlg?.kind === 'reopen' && <Field label="Reason" hint="The public page returns to the bulk-publication wording until the record is reviewed again."><textarea class="input" rows={3} value={dlg.reason} onInput={(e) => setDlg({ ...dlg, reason: e.currentTarget.value })} /></Field>}
      </Dialog>
    </div>
  );
}

function StatusNote({ d, busy, onSave }) {
  const [v, setV] = useState({ brief_status: d.review.brief_status ?? d.status_mapping.suggested ?? '', note: d.review.brief_status_note ?? '' });
  return (
    <div class="row" style="margin-top:10px; align-items:flex-end">
      <Select label="Brief status" value={v.brief_status} onChange={(x) => setV({ ...v, brief_status: x })} options={d.options.brief_statuses} all="Choose" />
      <input class="input" style="flex:1; min-width:200px" placeholder="Why (e.g. the article that sets the date)" value={v.note} onInput={(e) => setV({ ...v, note: e.currentTarget.value })} />
      <Button size="sm" disabled={busy || !v.brief_status || v.note.trim().length < 3} onClick={() => onSave(v)}>Save note</Button>
    </div>
  );
}

function QuoteButton({ d, busy, onAdd }) {
  const [field, setField] = useState('record'), [section, setSection] = useState('');
  return <>
    <select class="select" style="width:auto" aria-label="Field the quotation supports" value={field} onChange={(e) => setField(e.currentTarget.value)}>
      <option value="record">The record as a whole</option>{d.options.editable.map((k) => <option value={k}>{fieldLabel(k)}</option>)}</select>
    <input class="input" style="width:140px" placeholder="Article / section" value={section} onInput={(e) => setSection(e.currentTarget.value)} />
    <Button size="sm" variant="primary" disabled={busy} onClick={() => onAdd(field, section)}>Add as quotation</Button>
  </>;
}

const QuoteSelect = ({ d, value, onChange }) => !d.quotes.some((q) => !q.withdrawn_at) ? null : (
  <Field label="Quotation (optional)"><select class="select" value={value} onChange={(e) => onChange(e.currentTarget.value)}><option value="">None</option>
    {d.quotes.filter((q) => !q.withdrawn_at).map((q) => <option value={q.id}>{q.text.slice(0, 90)}</option>)}</select></Field>
);
