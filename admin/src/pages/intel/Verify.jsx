// Intelligence Hub → Verify: the editorial workspace. Proposals from the pipeline wait here; a person checks each value
// against the highlighted quote in the source, edits if needed, and approves, rejects, sends back for research or links
// it to an existing record (duplicate). Nothing becomes public without this step (unless an admin set automatic rules).
import { useState, useMemo } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Pager, Field, toast, errText, ago, fmtDateTime } from '../../ui.jsx';
import { Pill, PROPOSAL, KIND, CONF, GRADE, QuotedText, ReasonDialog, Ext, Select, fieldLabel, show, num, hashQuery } from './common.jsx';
import { VerificationEvidence } from './Verification.jsx';

export default function Verify() {
  const [f, setF] = useState({ status: hashQuery().get('status') ?? 'pending', impact: '', kind: '', target: '', country: '', origin: '', page: 1 });
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v !== '' && v !== 1)).toString();
  const { data, loading } = useLoad(`/intel/proposals?${qs}`);
  const counts = Object.fromEntries((data?.counts ?? []).map((c) => [c.status, c.n]));
  const set = (p) => setF({ ...f, page: 1, ...p });
  return (
    <div class="stack">
      <PageHeader title="Proposals to verify" sub="Proposals from the AI pipeline, oldest first and high-impact (new laws, changes of legal status) on top. Check each value against its quote in the source document before you approve it." />
      <div class="chips" role="group" aria-label="Status">{Object.entries(PROPOSAL).map(([k, [, l]]) => <button type="button" class="chip" aria-pressed={f.status === k} onClick={() => set({ status: k })}>{l} {num(counts[k] ?? 0)}</button>)}</div>
      <div class="toolbar" style="margin:0">
        <label class="check"><input type="checkbox" checked={f.impact === 'high'} onChange={(e) => set({ impact: e.currentTarget.checked ? 'high' : '' })} />High impact only</label>
        <label class="check"><input type="checkbox" checked={f.origin === 'snapshot'} onChange={(e) => set({ origin: e.currentTarget.checked ? 'snapshot' : '' })} />Research snapshot only</label>
        <Select label="Type" value={f.kind} onChange={(v) => set({ kind: v })} options={KIND} />
        <Select label="Proposes" value={f.target} onChange={(v) => set({ target: v })} options={{ record: 'Records', institution: 'Institutions' }} />
        <label class="row" style="gap:6px; font-size:13px">Country <input class="input" style="width:70px" maxLength={3} value={f.country} onInput={(e) => set({ country: e.currentTarget.value.toUpperCase() })} /></label>
      </div>
      <div class="card">
        {loading && !data ? <Loading /> : !data?.items.length ? <Empty icon="check" title={f.status === 'pending' ? 'Nothing waits for verification' : 'Nothing here'} text="New proposals appear as the worker processes documents." /> : <>
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Proposals">
            <table class="t t--queue"><thead><tr><th>Proposal</th><th>Country</th><th>Why a person must look</th><th>Evidence</th><th>Waiting</th></tr></thead>
              <tbody>{data.items.map((p) => <tr class="click" onClick={() => { location.hash = `#/hub/verify/${p.id}`; }}>
                <td style="max-width:380px"><a href={`#/hub/verify/${p.id}`} onClick={(e) => e.stopPropagation()}><strong>{p.title}</strong></a>
                  <div class="muted" style="font-size:12px">{p.action === 'create' ? 'New' : 'Update to'} {(KIND[p.kind] ?? p.kind).toLowerCase()} · {p.fields} value{p.fields === 1 ? '' : 's'}{p.impact === 'high' && <> · <span class="pill pill--new">High impact</span></>}{p.snapshot && <> · <span class="pill">Research snapshot</span></>}</div></td>
                <td>{p.country_name ?? p.country ?? 'International'}</td>
                <td style="font-size:12.5px; max-width:300px">{p.review_reasons.join(' · ') || '—'}</td>
                <td style="font-size:12.5px">{p.snapshot ? `${p.evidence} source link${p.evidence === 1 ? '' : 's'}, no quotes` : `${p.evidence} quote${p.evidence === 1 ? '' : 's'} · grade ${p.grade ?? '?'}`}<div class="muted">{p.source ?? ''}</div><Pill map={CONF} v={p.confidence} /></td>
                <td class="muted">{ago(p.created_at)}{p.reviewer && <div style="font-size:12px">{p.reviewer}</div>}</td>
              </tr>)}</tbody></table>
          </div>
          <Pager page={data.page} total={data.total} pageSize={data.pageSize} onPage={(p) => setF({ ...f, page: p })} />
        </>}
      </div>
    </div>
  );
}

const LONG = new Set(['scope', 'main_obligations', 'transparency', 'human_oversight', 'data_governance', 'accountability', 'rights_implications', 'penalties', 'risk_classification', 'objectives', 'responsibilities', 'main_positions', 'summary', 'summary_detail', 'key_provisions', 'implications', 'mandate', 'legal_basis']);
const ARRAYS = new Set(['sectors', 'themes', 'tags', 'regulated_entities', 'technologies']);
const ANALYSIS = new Set(['summary', 'summary_detail', 'key_provisions', 'implications']);
const ORDER = ['kind', 'subtype', 'name', 'title', 'original_title', 'original_name', 'type', 'status', 'ai_relation', 'binding', 'announced_on', 'introduced_on', 'adopted_on', 'published_on', 'in_force_on', 'applicable_on', 'enforcement_on', 'ends_on', 'established_on', 'official_url', 'scope', 'regulated_entities', 'technologies', 'risk_classification', 'main_obligations', 'transparency', 'human_oversight', 'data_governance', 'accountability', 'rights_implications', 'penalties', 'objectives', 'budget', 'responsibilities', 'speaker', 'position_type', 'main_positions', 'mandate', 'supervisory_powers', 'enforcement_powers', 'sectors', 'themes'];
/** Identity, status and dates first; substance; flags; AI analysis; technical values last. */
const rank = (k) => (ORDER.includes(k) ? ORDER.indexOf(k) : k.startsWith('f_') ? 100 : ANALYSIS.has(k) ? 200 : 300);

/** One editable value, typed by its field. */
export function ValueInput({ k, value, onChange, options, kind, id }) {
  const v = value;
  if (k === 'kind') return <select id={id} class="select" value={v ?? ''} onChange={(e) => onChange(e.currentTarget.value)}>{(options?.kinds ?? []).map((x) => <option value={x}>{KIND[x] ?? x}</option>)}</select>;
  if (k === 'subtype') return <select id={id} class="select" value={v ?? ''} onChange={(e) => onChange(e.currentTarget.value)}>{Object.entries(options?.subtypes?.[kind] ?? {}).map(([x, l]) => <option value={x}>{l}</option>)}</select>;
  if (k === 'status') return <select id={id} class="select" value={v ?? ''} onChange={(e) => onChange(e.currentTarget.value || null)}><option value="">No status</option>{Object.entries(options?.statuses?.[kind] ?? {}).map(([x, l]) => <option value={x}>{l}</option>)}</select>;
  if (k === 'type' && options?.institutionTypes) return <select id={id} class="select" value={v ?? ''} onChange={(e) => onChange(e.currentTarget.value)}>{Object.entries(options.institutionTypes).map(([x, l]) => <option value={x}>{l}</option>)}</select>;
  if (k.startsWith('f_') || k === 'supervisory_powers' || k === 'enforcement_powers') return <select id={id} class="select" value={v ?? 'unknown'} onChange={(e) => onChange(e.currentTarget.value)}><option value="unknown">unknown</option><option value="yes">yes</option><option value="no">no</option></select>;
  if (k === 'ai_relation') return <select id={id} class="select" value={v ?? ''} onChange={(e) => onChange(e.currentTarget.value || null)}><option value="">—</option><option value="ai_specific">AI-specific</option><option value="ai_provisions">AI provisions in a wider law</option><option value="indirect">Indirect</option></select>;
  if (typeof v === 'boolean' || ['binding', 'title_machine_translated'].includes(k)) return <select id={id} class="select" value={v == null ? '' : String(v)} onChange={(e) => onChange(e.currentTarget.value === '' ? null : e.currentTarget.value === 'true')}><option value="">unknown</option><option value="true">yes</option><option value="false">no</option></select>;
  if (ARRAYS.has(k) || Array.isArray(v)) return <input id={id} class="input" value={(v ?? []).join(', ')} onInput={(e) => onChange(e.currentTarget.value.split(',').map((x) => x.trim()).filter(Boolean))} />;
  if (LONG.has(k) || (typeof v === 'string' && v.length > 90)) return <textarea id={id} class="textarea" value={v ?? ''} onInput={(e) => onChange(e.currentTarget.value)} />;
  if (/_on$/.test(k)) return <input id={id} class="input" value={v ?? ''} placeholder="YYYY-MM-DD, YYYY-MM or YYYY" pattern="\d{4}(-\d{2}(-\d{2})?)?" onInput={(e) => onChange(e.currentTarget.value || null)} />;
  return <input id={id} class="input" value={v ?? ''} onInput={(e) => onChange(e.currentTarget.value)} />;
}

export function ProposalDetail({ id }) {
  const { data, loading, reload } = useLoad(`/intel/proposals/${id}`);
  const [edits, setEdits] = useState({});
  const [dlg, setDlg] = useState(null);
  const [approveDlg, setApproveDlg] = useState(null);   // { publish } while the "contradicted" confirmation is open
  const [busy, setBusy] = useState('');
  const [link, setLink] = useState('');
  const [extra, setExtra] = useState('');
  const p = data?.proposal;
  const fields = useMemo(() => ({ ...(p?.fields ?? {}), ...edits }), [p, edits]);
  if (loading && !data) return <div class="card"><Loading rows={8} /></div>;
  if (!p) return <><PageHeader title="Proposal not found" /><div class="card"><Empty title="Check the address, or go back to the list." /></div></>;
  const open = ['pending', 'needs_research'].includes(p.status);
  const kind = fields.kind ?? p.kind;
  const evidence = p.evidence ?? [];
  const snap = p.extras?.snapshot;   // imported from a research snapshot: source links, no retrieved document
  const byField = (k) => evidence.filter((e) => e.field === k || (k.startsWith('f_') && (e.field === k.slice(2) || e.field === k)) || (/_on$/.test(k) && String(e.quote ?? '').includes(String(fields[k] ?? '').slice(0, 4)) && fields[k]));
  const dropped = p.checks?.dropped ?? [];
  const keys = Object.keys(fields).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  const contradicted = p.verification_outcome === 'contradicted';
  const changed = Object.fromEntries(Object.entries(edits).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(p.fields[k])));
  const decide = async (action, body, key = action) => {
    if (busy) return false; // one decision at a time
    setBusy(key);
    const r = await api('POST', `/intel/proposals/${id}/${action}`, body);
    setBusy('');
    if (!r.ok) { toast(r.data?.message || errText(r), 'bad'); return false; }
    toast({ approve: body?.publish === false ? 'Verified (not published yet)' : 'Verified and published', reject: 'Rejected', research: 'Sent back for further research', link: 'Now an update of the existing record — review the changes' }[action]);
    if (action === 'link') { setEdits({}); reload(); return true; }
    location.hash = '#/hub/verify';
    return true;
  };
  const addable = (data.options?.editable ?? []).filter((k) => !(k in fields) && !['country', 'institution_id'].includes(k));
  return (
    <div class="stack">
      <PageHeader back={{ href: '#/hub/verify', label: 'Verify' }} title={p.title}
        sub={<>{p.action === 'create' ? 'Proposed new' : 'Proposed update to'} {(KIND[p.kind] ?? p.kind).toLowerCase()} · {p.country_name ?? p.country ?? 'International'} · <Pill map={PROPOSAL} v={p.status} /> · <Pill map={CONF} v={p.confidence} /> · {fmtDateTime(p.created_at)}{p.ai_model ? ` · ${p.ai_model}` : ''}</>} />
      {p.review_reasons.length > 0 && <div class={`notice ${p.impact === 'high' ? 'notice--red' : 'notice--warn'}`}><Icon name="alert" size={18} /><span><strong>{p.impact === 'high' ? 'High impact. ' : ''}Check carefully:</strong> {p.review_reasons.join(' · ')}</span></div>}
      {p.action === 'update' && p.target_id && <div class="notice notice--info"><Icon name="info" size={18} /><span>This changes the published record <a href={`#/hub/records/${p.target_id}`}>{data.current?.title ?? p.title}</a>. Only the values below change; approving writes a new version with these sources, and the previous values stay in its history.</span></div>}
      {!open && <div class="notice notice--info"><Icon name="info" size={18} /><span>Decided by {p.reviewer ?? 'automatic rule'} on {fmtDateTime(p.decided_at)}{p.decision_note ? `: “${p.decision_note}”` : ''}.</span></div>}
      {/* What the cited sources actually say (Verification centre): the evidence an editor reads before approving. */}
      <VerificationEvidence type="proposal" id={p.id} />
      <div class="ih-side">
        <section class="card"><div class="card__head"><h2>Source document</h2>{data.document && <span class="muted" style="font-size:12px">{GRADE[data.document.grade] ?? 'grade ?'}</span>}</div>
          {data.document ? <div class="card__pad stack" style="gap:10px">
            <p style="margin:0; font-size:13px"><strong>{data.document.title_en || data.document.title}</strong><br /><Ext href={data.document.url} /><br /><span class="muted">{data.document.source ?? ''} · retrieved {fmtDateTime(data.document.fetched_at)} · language {data.document.language ?? '?'}{data.document.published_on ? ` · published ${data.document.published_on}` : ''}</span></p>
            <QuotedText text={data.document.text} quotes={evidence.map((e) => e.quote).concat((p.extras?.milestones ?? []).map((m) => m.quote), (p.extras?.provisions ?? []).map((x) => x.quote))} />
            {data.otherDocuments?.length > 0 && <p style="margin:0; font-size:13px"><strong>The same proposal was also found in:</strong> {data.otherDocuments.map((o) => <><a href={`#/hub/documents/${o.id}`}>{o.title || o.url}</a> ({o.grade ?? '?'}) </>)}</p>}
          </div> : snap ? <div class="card__pad stack" style="gap:10px; font-size:13px">
            <p style="margin:0"><strong>Research snapshot {snap.id}.</strong> Sourced, but not checked against the primary text, and without quotations. Open each source and confirm every value before you approve.</p>
            <ul style="margin:0; padding-left:18px">{evidence.map((e) => <li><Ext href={e.url} /><br /><span class="muted">{[e.source_title, e.publisher, e.grade && `grade ${e.grade}`].filter(Boolean).join(' · ')}</span></li>)}</ul>
            {[['Coded in the snapshot as', [snap.instrument_type, snap.status, snap.scope, snap.level].filter(Boolean).join(' · ').replace(/_/g, ' ')], ['Subnational unit', snap.subnational_unit], ['Issuing body', snap.issuing_body], ['Named as', snap.role],
              ['Snapshot text', snap.source_text], ['Application milestones', snap.application_milestones], ['Researcher’s notes', snap.notes]].filter(([, v]) => v).map(([l, v]) => <p style="margin:0"><strong>{l}:</strong> {v}</p>)}
          </div> : <p class="card__pad muted" style="margin:0">Entered by an editor; no retrieved document.</p>}</section>
        <div class="stack">
          <section class="card"><div class="card__head"><h2>{p.action === 'create' ? 'Proposed values' : 'Proposed changes'}</h2><span class="muted" style="font-size:12px">Edit before approving if needed</span></div>
            <div class="card__pad stack" style="gap:14px">
              {keys.map((k) => {
                const ev = byField(k);
                const fid = `pf-${k}`;
                return <div class={`ih-field${k in changed ? ' is-edited' : ''}`}>
                  <label for={fid} class="ih-field__label">{fieldLabel(k)}{ANALYSIS.has(k) && <span class="tag">AI analysis</span>}{k in changed && <span class="tag">edited</span>}</label>
                  {open ? <ValueInput id={fid} k={k} value={fields[k]} kind={kind} options={data.options} onChange={(v) => setEdits({ ...edits, [k]: v })} /> : <div id={fid}>{show(fields[k])}</div>}
                  {p.previous && k in p.previous && <small class="muted">Now: {show(p.previous[k])}</small>}
                  {ev.length > 0 && <ul class="ih-quotes">{ev.slice(0, 3).map((e) => <li><q lang={data.document?.language || undefined}>{e.quote}</q> {e.quote_found === false ? <span class="err-text">(not found word for word)</span> : e.quote_found ? <span class="muted">✓ found in the text</span> : null}</li>)}</ul>}
                </div>;
              })}
              {open && addable.length > 0 && <div class="row" style="align-items:flex-end">
                <Field label="Add a value the extraction missed"><select class="select" value={extra} onChange={(e) => setExtra(e.currentTarget.value)}><option value="">Choose a field…</option>{addable.map((k) => <option value={k}>{fieldLabel(k)}</option>)}</select></Field>
                <Button size="sm" disabled={!extra} onClick={() => { setEdits({ ...edits, [extra]: ARRAYS.has(extra) ? [] : extra.startsWith('f_') ? 'unknown' : '' }); setExtra(''); }}>Add</Button></div>}
            </div></section>
          {p.extras?.change_detection && <section class="card"><div class="card__head"><h2>Detected change in the official source</h2></div>
            <div class="card__pad" style="font-size:13px">
              <p style="margin:0 0 6px">Found by a fixed rule ({p.extras.change_detection.rule}), not by AI{p.extras.change_detection.document_url ? <> in <a href={p.extras.change_detection.document_url} target="_blank" rel="noopener noreferrer">{p.extras.change_detection.document_url}</a></> : null}{p.extras.change_detection.match_basis ? ` · tied to the record by ${p.extras.change_detection.match_basis}` : ''}.</p>
              {p.extras.change_detection.old_passage && <p style="margin:0 0 4px"><span class="muted">Before: </span><del>{p.extras.change_detection.old_passage}</del></p>}
              {p.extras.change_detection.new_passage && <p style="margin:0 0 4px"><span class="muted">Now: </span><ins>{p.extras.change_detection.new_passage}</ins></p>}
              {p.extras.change_detection.change_id && <a href={`#/changes/${p.extras.change_detection.change_id}`}>Open the change</a>}
            </div></section>}
          {dropped.length > 0 && <section class="card"><div class="card__head"><h2>Removed by the automatic checks</h2></div>
            <ul class="card__pad" style="margin:0; padding-left:34px; font-size:13px">{dropped.map((x) => <li><strong>{fieldLabel(x.field)}</strong>: {x.why}</li>)}</ul>
            <p class="card__pad muted" style="margin:0; padding-top:0; font-size:12.5px">The model proposed these, but no verbatim quote in the document supports them. If the document does say it, add the value above.</p></section>}
          {(p.extras?.milestones?.length || p.extras?.provisions?.length || p.extras?.relationships?.length || p.extras?.development || p.extras?.institution) ? <section class="card"><div class="card__head"><h2>Also added on approval</h2></div>
            <div class="card__pad stack" style="gap:8px; font-size:13px">
              {p.extras.institution && <p style="margin:0"><strong>Responsible institution:</strong> {p.extras.institution.name}{p.extras.institution.original_name ? ` (${p.extras.institution.original_name})` : ''}</p>}
              {p.extras.milestones?.length > 0 && <div><strong>Milestones</strong><ul style="margin:4px 0 0; padding-left:18px">{p.extras.milestones.map((m) => <li>{m.due_on} — {m.title} <span class="muted">({m.kind})</span></li>)}</ul></div>}
              {p.extras.provisions?.length > 0 && <div><strong>Provisions</strong><ul style="margin:4px 0 0; padding-left:18px">{p.extras.provisions.map((x) => <li>{x.ref}: <q>{x.quote}</q></li>)}</ul></div>}
              {p.extras.relationships?.length > 0 && <div><strong>Relationships</strong><ul style="margin:4px 0 0; padding-left:18px">{p.extras.relationships.map((x) => <li>{x.type.replace(/_/g, ' ')} “{x.target_title}”{x.target_id ? '' : ' (linked only if a record with that title exists)'}</li>)}</ul></div>}
              {p.extras.development && <p style="margin:0"><strong>Development:</strong> {p.extras.development.headline} ({p.extras.development.category}{p.extras.development.event_on ? `, ${p.extras.development.event_on}` : ''})</p>}
            </div></section> : null}
          {open && p.action === 'create' && p.target_type === 'record' && data.candidates.length > 0 && <section class="card"><div class="card__head"><h2>Is this a record we already have?</h2></div>
            <div class="card__pad stack" style="gap:10px">
              <p class="muted" style="margin:0; font-size:13px">If the same instrument is already in the database (another title, another language), link it: the proposal becomes an update showing only what differs.</p>
              <div class="row" style="align-items:flex-end"><Field label="Existing record"><select class="select" value={link} onChange={(e) => setLink(e.currentTarget.value)}><option value="">Choose…</option>{data.candidates.map((c) => <option value={c.id}>{c.title} ({c.state})</option>)}</select></Field>
                <Button disabled={!link} loading={busy === 'link'} onClick={() => decide('link', { target_id: link })}>Link as the same record</Button></div>
            </div></section>}
          {open && <section class="card card__pad ih-actions">
            <Button variant="primary" loading={busy === 'approve'} onClick={() => (contradicted ? setApproveDlg({ publish: true }) : decide('approve', { edits: changed, publish: true }))}><Icon name="check" size={16} />Approve and publish</Button>
            <Button loading={busy === 'approve-v'} onClick={() => (contradicted ? setApproveDlg({ publish: false }) : decide('approve', { edits: changed, publish: false }, 'approve-v'))}>Approve, publish later</Button>
            <Button onClick={() => setDlg('research')}>Needs more research</Button>
            <Button variant="ghost" onClick={() => setDlg('reject')}>Reject</Button>
            {Object.keys(changed).length > 0 && <span class="muted" style="font-size:12.5px">{Object.keys(changed).length} value(s) edited — they are saved with your approval.</span>}
          </section>}
        </div>
      </div>
      <ReasonDialog open={!!dlg} title={dlg === 'reject' ? 'Reject this proposal' : 'Send back for further research'} confirm={dlg === 'reject' ? 'Reject' : 'Send back'} danger={dlg === 'reject'} min={3}
        text={dlg === 'reject' ? 'Nothing is changed in the database. The reason helps improve the pipeline.' : 'The document is processed again with high priority; the proposal stays open.'}
        onClose={() => setDlg(null)} onConfirm={(note) => decide(dlg, { note })} />
      <ReasonDialog open={!!approveDlg} title="Approve although a source contradicts it?" confirm={approveDlg?.publish ? 'Approve and publish' : 'Approve, publish later'} label="Why you approve it anyway" min={3}
        text="The source check found a retrieved source that states something different from this proposal. Approve only if you have checked the source yourself. Your note is kept with the decision and in the activity log."
        onClose={() => setApproveDlg(null)} onConfirm={(note) => decide('approve', { edits: changed, publish: approveDlg.publish, note }, approveDlg.publish ? 'approve' : 'approve-v')} />
    </div>
  );
}
