// Intelligence Hub → Records: the verified knowledge base. Every edit asks for a reason and writes a new version;
// any version can be compared with another and restored (as a new version — history is never rewritten).
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Pager, Field, Dialog, Search, useDebounced, toast, errText, ago, fmtDateTime, fmtDate } from '../../ui.jsx';
import { Pill, STATE, PROPOSAL, KIND, CONF, GRADE, ReasonDialog, Ext, Select, fieldLabel, show, useMeta, hashQuery } from './common.jsx';
import { ValueInput } from './Verify.jsx';
import RecordInfo from '../core/RecordInfo.jsx';
import { LegalTimeline } from '../core/Changes.jsx';

export default function Records() {
  const hq = hashQuery();
  const [f, setF] = useState({ q: '', state: hq.get('state') ?? '', country: hq.get('country') ?? '', kind: '', stale: '', page: 1 });
  const q = useDebounced(f.q);
  const qs = new URLSearchParams(Object.entries({ ...f, q }).filter(([, v]) => v !== '' && v !== 1)).toString();
  const { data, loading } = useLoad(`/intel/records${qs ? `?${qs}` : ''}`);
  const [creating, setCreating] = useState(false);
  const set = (p) => setF({ ...f, page: 1, ...p });
  return (
    <div class="stack">
      <PageHeader title="Records" sub="Laws, strategies, debates, consultations, enforcement, court decisions and agreements — each with its sources and full version history. Only published records are on the website."
        actions={<Button variant="primary" onClick={() => setCreating(true)}><Icon name="plus" size={15} />New record</Button>} />
      <div class="toolbar" style="margin:0">
        <Search value={f.q} onInput={(v) => set({ q: v })} placeholder="Title or original title" />
        <Select label="State" value={f.state} onChange={(v) => set({ state: v })} options={Object.fromEntries(['published', 'verified', 'awaiting_verification', 'archived', 'rejected'].map((k) => [k, STATE[k]]))} />
        <Select label="Type" value={f.kind} onChange={(v) => set({ kind: v })} options={Object.fromEntries(Object.entries(KIND).filter(([k]) => k !== 'institution'))} />
        <label class="row" style="gap:6px; font-size:13px">Country <input class="input" style="width:70px" maxLength={3} value={f.country} onInput={(e) => set({ country: e.currentTarget.value.toUpperCase() })} /></label>
        <label class="check"><input type="checkbox" checked={f.stale === '1'} onChange={(e) => set({ stale: e.currentTarget.checked ? '1' : '' })} />Not re-verified for 6 months</label>
      </div>
      <div class="card">
        {loading && !data ? <Loading /> : !data?.items.length ? <Empty icon="book" title="No records" text="Approved proposals become records." /> : <>
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Records">
            <table class="t"><thead><tr><th>Record</th><th>Country</th><th>Status</th><th>State</th><th>Sources</th><th>Version</th><th>Verified</th></tr></thead>
              <tbody>{data.items.map((r) => <tr class="click" onClick={() => { location.hash = `#/hub/records/${r.id}`; }}>
                <td style="max-width:400px"><a href={`#/hub/records/${r.id}`} onClick={(e) => e.stopPropagation()}><strong>{r.title}</strong></a><div class="muted" style="font-size:12px">{KIND[r.kind] ?? r.kind} · {r.subtype.replace(/_/g, ' ')}{r.pending ? ` · ${r.pending} proposal(s) waiting` : ''}</div></td>
                <td>{r.country_name ?? 'International'}</td><td>{r.status?.replace(/_/g, ' ') ?? '—'}</td><td><Pill map={STATE} v={r.state} /></td>
                <td>{r.evidence} · {r.evidence_grade ?? '?'}</td><td>v{r.version}</td>
                <td class="muted">{r.last_verified_at ? `${ago(r.last_verified_at)}${r.verification === 'automatic' ? ' (automatic)' : ''}` : '—'}</td>
              </tr>)}</tbody></table>
          </div>
          <Pager page={data.page} total={data.total} pageSize={data.pageSize} onPage={(p) => setF({ ...f, page: p })} />
        </>}
      </div>
      {creating && <NewRecord onClose={() => setCreating(false)} />}
    </div>
  );
}

function NewRecord({ onClose }) {
  const meta = useMeta();
  const [v, setV] = useState({ kind: 'legal', subtype: 'law', title: '', original_title: '', status: '', country: '', url: '', quote: '', grade: 'A', publish: true });
  const [busy, setBusy] = useState(false);
  const set = (p) => setV({ ...v, ...p });
  const go = async () => {
    setBusy(true);
    const fields = { kind: v.kind, subtype: v.subtype, title: v.title.trim(), ...(v.original_title ? { original_title: v.original_title } : {}), ...(v.status ? { status: v.status } : {}), official_url: v.url.trim() };
    const r = await api('POST', '/intel/records', { fields, country: v.country.trim().toUpperCase() || null, evidence: [{ url: v.url.trim(), field: 'record', grade: v.grade, ...(v.quote ? { quote: v.quote } : {}) }], publish: v.publish, reason: 'Entered by an editor' });
    setBusy(false);
    if (!r.ok) return toast(r.data?.message || errText(r), 'bad');
    toast('Record created'); location.hash = `#/hub/records/${r.data.id}`;
  };
  return (
    <Dialog open onClose={onClose} title="New record" wide footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} disabled={!v.title.trim() || !/^https?:\/\//.test(v.url)} onClick={go}>Create</Button></>}>
      <p style="margin:0">For something the pipeline has not found. A source is required; add the remaining details on the record page.</p>
      <div class="grid grid--2" style="gap:12px">
        <Field label="Type"><select class="select" value={v.kind} onChange={(e) => set({ kind: e.currentTarget.value, subtype: Object.keys(meta?.subtypes?.[e.currentTarget.value] ?? {})[0] ?? '', status: '' })}>{(meta?.kinds ?? Object.keys(KIND)).filter((k) => k !== 'institution').map((k) => <option value={k}>{KIND[k] ?? k}</option>)}</select></Field>
        <Field label="Subtype"><select class="select" value={v.subtype} onChange={(e) => set({ subtype: e.currentTarget.value })}>{Object.entries(meta?.subtypes?.[v.kind] ?? {}).map(([k, l]) => <option value={k}>{l}</option>)}</select></Field>
      </div>
      <Field label="Title in English"><input class="input" value={v.title} onInput={(e) => set({ title: e.currentTarget.value })} /></Field>
      <Field label="Original title (optional)"><input class="input" value={v.original_title} onInput={(e) => set({ original_title: e.currentTarget.value })} /></Field>
      <div class="grid grid--2" style="gap:12px">
        <Field label="Country" hint="ISO code, EU, or empty for international."><input class="input" maxLength={3} value={v.country} onInput={(e) => set({ country: e.currentTarget.value })} /></Field>
        <Field label="Status"><select class="select" value={v.status} onChange={(e) => set({ status: e.currentTarget.value })}><option value="">—</option>{Object.entries(meta?.statuses?.[v.kind] ?? {}).map(([k, l]) => <option value={k}>{l}</option>)}</select></Field>
      </div>
      <Field label="Official source address"><input class="input" type="url" value={v.url} onInput={(e) => set({ url: e.currentTarget.value })} /></Field>
      <div class="grid grid--2" style="gap:12px">
        <Field label="Source grade"><select class="select" value={v.grade} onChange={(e) => set({ grade: e.currentTarget.value })}>{Object.entries(GRADE).map(([k, l]) => <option value={k}>{l}</option>)}</select></Field>
        <Field label="Quote from the source (optional)"><input class="input" value={v.quote} onInput={(e) => set({ quote: e.currentTarget.value })} /></Field>
      </div>
      <label class="check"><input type="checkbox" checked={v.publish} onChange={(e) => set({ publish: e.currentTarget.checked })} />Publish on the website straight away</label>
    </Dialog>
  );
}

/** Pick a record by searching its title. */
function RecordPicker({ label, value, onChange, exclude }) {
  const [q, setQ] = useState('');
  const dq = useDebounced(q);
  const { data } = useLoad(dq.length >= 2 ? `/intel/records?q=${encodeURIComponent(dq)}` : null);
  return <div class="stack" style="gap:6px">
    <Field label={label}><input class="input" value={q} onInput={(e) => setQ(e.currentTarget.value)} placeholder="Type at least two letters of the title" /></Field>
    {data?.items?.length > 0 && <select class="select" aria-label={`${label}: results`} value={value} onChange={(e) => onChange(e.currentTarget.value)}><option value="">Choose…</option>{data.items.filter((r) => r.id !== exclude).map((r) => <option value={r.id}>{r.title} — {r.country ?? 'INT'} ({r.state})</option>)}</select>}
  </div>;
}

const REL = ['amends', 'implements', 'replaces', 'supersedes', 'refers_to', 'implements_agreement', 'updates', 'consultation_for', 'enforces', 'interprets', 'related'];
const MS_KIND = ['entry_into_force', 'applicability', 'compliance_deadline', 'implementation_deadline', 'consultation_close', 'review', 'vote', 'reporting', 'event', 'other'];
const MS_STATUS = ['scheduled', 'met', 'missed', 'delayed', 'cancelled'];
const IMPL_KIND = ['implementing_act', 'secondary_legislation', 'guidance', 'appointment', 'capacity', 'enforcement', 'sandbox', 'public_sector', 'compliance', 'delay', 'gap', 'other'];
const TARGET_STATUS = ['not_started', 'in_progress', 'achieved', 'missed', 'unknown'];
const opt = (xs) => xs.map((x) => <option value={x}>{x.replace(/_/g, ' ')}</option>);

export function RecordDetail({ id }) {
  const { data, loading, reload } = useLoad(`/intel/records/${id}`);
  const [editing, setEditing] = useState(null);       // patch being edited
  const [dlg, setDlg] = useState(null);               // { kind: 'save'|'state'|'restore'|'merge', ... }
  const [cmp, setCmp] = useState(null);
  const [form, setForm] = useState(null);             // which add-form is open
  const [v, setV] = useState({});
  if (loading && !data) return <div class="card"><Loading rows={8} /></div>;
  if (!data) return <><PageHeader title="Record not found" /><div class="card"><Empty title="Check the address, or go back to the list." /></div></>;
  const r = data.record;
  const o = data.options;
  const call = async (method, path, body, msg) => { const res = await api(method, path, body); if (!res.ok) { toast(res.data?.message || res.data?.issues?.[0] || errText(res), 'bad'); return false; } if (msg) toast(msg); reload(); return true; };
  const values = (o?.editable ?? []).filter((k) => r[k] != null && !(Array.isArray(r[k]) && !r[k].length) && !['country', 'institution_id'].includes(k));
  const compare = async (a, b) => {
    const [x, y] = await Promise.all([api('GET', `/intel/records/${id}/versions/${a}`), api('GET', `/intel/records/${id}/versions/${b}`)]);
    if (!x.ok || !y.ok) return toast('Could not load the versions', 'bad');
    const skip = new Set(['version', 'updated_at', 'last_verified_at', 'verified_by', 'published_at', 'created_at', 'id', 'created_by']);
    const keys = [...new Set([...Object.keys(x.data.snapshot), ...Object.keys(y.data.snapshot)])].filter((k) => !skip.has(k) && JSON.stringify(x.data.snapshot[k] ?? null) !== JSON.stringify(y.data.snapshot[k] ?? null));
    setCmp({ a, b, rows: keys.map((k) => ({ k, from: x.data.snapshot[k], to: y.data.snapshot[k] })) });
  };
  const sub = async (kind, body) => (await call('POST', `/intel/records/${id}/${kind}`, body, 'Added')) && (setForm(null), setV({}));
  return (
    <div class="stack">
      <PageHeader back={{ href: '#/hub/records', label: 'Records' }} title={r.title}
        sub={<>{KIND[r.kind] ?? r.kind} · {r.subtype.replace(/_/g, ' ')} · {r.country_name ?? 'International'} · <Pill map={STATE} v={r.state} /> · version {r.version}{r.confidence && <> · <Pill map={CONF} v={r.confidence} /></>}{r.merged_into && <> · merged into <a href={`#/hub/records/${r.merged_into}`}>another record</a></>}</>}
        actions={<>{!editing && <Button variant="primary" onClick={() => setEditing({})}><Icon name="edit" size={15} />Edit</Button>}
          <Button onClick={() => setDlg({ kind: 'state', state: r.state === 'published' ? 'archived' : 'published' })}>Change state</Button>
          <Button onClick={() => call('POST', `/intel/records/${id}/recheck`, undefined, 'Queued: the official page is read again; a change becomes a proposal')}><Icon name="refresh" size={15} />Re-check source</Button>
          <Button variant="ghost" onClick={() => setDlg({ kind: 'merge' })}>Merge into…</Button>
          {r.state === 'published' && <Button variant="ghost" onClick={() => window.open(`/intelligence-hub/record/?id=${id}`, '_blank', 'noopener')}><Icon name="ext" size={15} />On the website</Button>}</>} />
      {r.original_title && <p style="margin:0" lang={r.original_language || undefined}><span class="muted">Original title:</span> {r.original_title}{r.title_machine_translated ? <span class="tag" style="margin-left:6px">English title machine-translated</span> : null}</p>}
      {editing ? <section class="card"><div class="card__head"><h2>Edit values</h2><span class="muted" style="font-size:12px">Saving asks for a reason and creates version {r.version + 1}</span></div>
        <div class="card__pad stack" style="gap:12px">
          <div class="grid grid--2" style="gap:12px">{(o?.editable ?? []).filter((k) => !['country', 'institution_id', 'analysis_origin'].includes(k)).map((k) =>
            <div class="ih-field"><label class="ih-field__label" for={`ed-${k}`}>{fieldLabel(k)}</label><ValueInput id={`ed-${k}`} k={k} value={k in editing ? editing[k] : r[k]} kind={editing.kind ?? r.kind} options={o} onChange={(x) => setEditing({ ...editing, [k]: x })} /></div>)}</div>
          <div class="row"><Button variant="primary" disabled={!Object.keys(editing).length} onClick={() => setDlg({ kind: 'save' })}>Save as new version…</Button><Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
            <span class="muted" style="font-size:12.5px">{Object.keys(editing).length} value(s) changed</span></div>
        </div></section>
        : <section class="card card__pad"><h2 class="nr-h">Values</h2>
          <dl class="kv">{values.map((k) => <div><dt>{fieldLabel(k)}</dt><dd style="white-space:pre-wrap">{k === 'official_url' ? <Ext href={r[k]} /> : show(r[k])}</dd></div>)}</dl>
          <p class="muted" style="margin:12px 0 0; font-size:12.5px">Summaries are {r.analysis_origin === 'ai' ? 'AI-generated (labelled as such on the website)' : r.analysis_origin === 'mixed' ? 'AI-generated and edited' : 'written by an editor'}. Last verified {r.last_verified_at ? `${fmtDateTime(r.last_verified_at)} by ${r.verified_by ?? '—'} (${r.verification ?? '—'})` : 'never'}.</p></section>}
      <RecordInfo type="intel_records" id={id} />
      <LegalTimeline type="intel_records" id={id} />
      <section class="card"><div class="card__head"><h2>Versions</h2>{data.versions.length > 1 && <Button size="sm" onClick={() => compare(data.versions[1].version, data.versions[0].version)}>Compare the last two</Button>}</div>
        <ol class="ih-versions">{data.versions.map((x, i) => <li>
          <div class="row" style="justify-content:space-between"><strong>Version {x.version}</strong><span class="muted" style="font-size:12px">{fmtDateTime(x.at)} · {x.actor}{x.verification ? ` · ${x.verification}` : ''}</span></div>
          {x.reason && <div class="muted" style="font-size:13px">{x.reason}</div>}
          {x.changes?.length > 0 && x.changes.every((c) => c.from == null) ? <p class="muted" style="margin:4px 0 0; font-size:13px">Created with {x.changes.filter((c) => c.to != null && !(Array.isArray(c.to) && !c.to.length)).length} values.</p> : x.changes?.length > 0 && <ul style="margin:4px 0 0; padding-left:18px; font-size:13px">{x.changes.slice(0, 12).map((c) => <li><strong>{fieldLabel(c.field)}</strong>: {show(c.from)} → {show(c.to)}</li>)}{x.changes.length > 12 && <li class="muted">… {x.changes.length - 12} more</li>}</ul>}
          <div class="row" style="gap:6px; margin-top:6px">{i > 0 && <Button size="sm" variant="ghost" onClick={() => setDlg({ kind: 'restore', version: x.version })}>Restore this version</Button>}
            {i < data.versions.length - 1 && <Button size="sm" variant="ghost" onClick={() => compare(data.versions[i + 1].version, x.version)}>Compare with v{data.versions[i + 1].version}</Button>}</div>
        </li>)}</ol>
        {cmp && <div class="card__pad" style="border-top:1px solid var(--rule-2)"><h3 class="nr-h">Version {cmp.a} → version {cmp.b}</h3>
          {!cmp.rows.length ? <p class="muted" style="margin:0">No differences in the values.</p> : <div class="table-wrap" tabIndex={0} role="region" aria-label="Differences between versions"><table class="t t--mini"><thead><tr><th>Value</th><th>Version {cmp.a}</th><th>Version {cmp.b}</th></tr></thead>
            <tbody>{cmp.rows.map((x) => <tr><th scope="row" style="text-transform:none; letter-spacing:0">{fieldLabel(x.k)}</th><td><del>{show(x.from)}</del></td><td><ins>{show(x.to)}</ins></td></tr>)}</tbody></table></div>}
          <Button size="sm" variant="ghost" onClick={() => setCmp(null)}>Close comparison</Button></div>}
      </section>
      <section class="card"><div class="card__head"><h2>Sources and evidence ({data.evidence.length})</h2><Button size="sm" onClick={() => { setForm('evidence'); setV({ grade: 'A', field: 'record' }); }}><Icon name="plus" size={14} />Add a source</Button></div>
        {form === 'evidence' && <div class="card__pad stack" style="gap:10px; border-bottom:1px solid var(--rule-2)">
          <Field label="Address"><input class="input" type="url" value={v.url ?? ''} onInput={(e) => setV({ ...v, url: e.currentTarget.value })} /></Field>
          <div class="grid grid--2" style="gap:12px">
            <Field label="Supports" hint="Which value, or “record” for the record as a whole."><select class="select" value={v.field} onChange={(e) => setV({ ...v, field: e.currentTarget.value })}><option value="record">record</option>{(o?.editable ?? []).map((k) => <option value={k}>{fieldLabel(k)}</option>)}</select></Field>
            <Field label="Grade"><select class="select" value={v.grade} onChange={(e) => setV({ ...v, grade: e.currentTarget.value })}>{Object.entries(GRADE).map(([k, l]) => <option value={k}>{l}</option>)}</select></Field>
            <Field label="Publisher (optional)"><input class="input" value={v.publisher ?? ''} onInput={(e) => setV({ ...v, publisher: e.currentTarget.value })} /></Field>
            <Field label="Page or article (optional)"><input class="input" value={v.section ?? ''} onInput={(e) => setV({ ...v, section: e.currentTarget.value })} /></Field>
          </div>
          <Field label="Exact quote (optional)" hint="Checked word for word against the retrieved text when we have it."><textarea class="textarea" value={v.quote ?? ''} onInput={(e) => setV({ ...v, quote: e.currentTarget.value })} /></Field>
          <div class="row"><Button variant="primary" disabled={!/^https?:\/\//.test(v.url ?? '')} onClick={async () => { const res = await api('POST', `/intel/records/${id}/evidence`, { url: v.url, field: v.field, grade: v.grade, ...(v.quote ? { quote: v.quote } : {}), ...(v.publisher ? { publisher: v.publisher } : {}), ...(v.section ? { section: v.section } : {}) }); if (!res.ok) return toast(errText(res), 'bad'); toast(res.data.quote_found === false ? 'Added — note: the quote was NOT found in the retrieved text' : 'Source added'); setForm(null); reload(); }}>Add source</Button><Button variant="ghost" onClick={() => setForm(null)}>Cancel</Button></div>
        </div>}
        {!data.evidence.length ? <p class="card__pad muted" style="margin:0">No sources — add one.</p> :
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Evidence"><table class="t t--mini"><thead><tr><th>Supports</th><th>Quote</th><th>Source</th><th>Checks</th><th><span class="sr">Remove</span></th></tr></thead>
            <tbody>{data.evidence.map((e) => <tr><td>{fieldLabel(e.field)}</td><td style="max-width:360px">{e.quote ? <q>{e.quote}</q> : <span class="muted">—</span>}</td>
              <td style="max-width:260px"><Ext href={e.url}>{e.publisher || e.source_title || e.url}</Ext><div class="muted" style="font-size:12px">grade {e.grade ?? '?'}{e.section ? ` · ${e.section}` : ''}{e.page ? ` · p. ${e.page}` : ''}</div></td>
              <td style="font-size:12px">{e.quote_found === true ? 'quote found' : e.quote_found === false ? <span class="err-text">quote not found</span> : '—'}{e.human_verified ? ` · checked by ${e.verified_by ?? 'an editor'}` : ''}</td>
              <td><Button size="sm" variant="ghost" aria-label="Remove this source" onClick={async () => { if (confirm('Remove this source from the record?')) await call('DELETE', `/intel/records/${id}/evidence/${e.id}`, undefined, 'Source removed'); }}><Icon name="trash" size={14} /></Button></td></tr>)}</tbody></table></div>}
      </section>
      <div class="grid grid--2">
        <section class="card"><div class="card__head"><h2>Related records</h2><Button size="sm" onClick={() => { setForm('rel'); setV({ type: 'related' }); }}><Icon name="plus" size={14} />Link</Button></div>
          {form === 'rel' && <div class="card__pad stack" style="gap:10px">
            <Field label="This record…"><select class="select" value={v.type} onChange={(e) => setV({ ...v, type: e.currentTarget.value })}>{opt(REL)}</select></Field>
            <RecordPicker label="…the record" value={v.to_id ?? ''} onChange={(x) => setV({ ...v, to_id: x })} exclude={id} />
            <div class="row"><Button variant="primary" disabled={!v.to_id} onClick={() => sub('relationships', { to_id: v.to_id, type: v.type })}>Save link</Button><Button variant="ghost" onClick={() => setForm(null)}>Cancel</Button></div></div>}
          {!data.relationships.length ? <p class="card__pad muted" style="margin:0">None.</p> : <ul class="activity">{data.relationships.map((x) => <li style="justify-content:space-between">
            <span>{x.from_id === id ? <>This {x.type.replace(/_/g, ' ')} <a href={`#/hub/records/${x.to_id}`}>{x.to_title}</a></> : <><a href={`#/hub/records/${x.from_id}`}>{x.from_title}</a> {x.type.replace(/_/g, ' ')} this</>}</span>
            <Button size="sm" variant="ghost" aria-label="Remove link" onClick={() => { if (confirm('Remove this link?')) call('DELETE', `/intel/relationships/${x.id}`, undefined, 'Link removed'); }}><Icon name="trash" size={14} /></Button></li>)}</ul>}</section>
        <section class="card"><div class="card__head"><h2>Milestones and deadlines</h2><Button size="sm" onClick={() => { setForm('ms'); setV({ kind: 'compliance_deadline', status: 'scheduled' }); }}><Icon name="plus" size={14} />Add</Button></div>
          {form === 'ms' && <div class="card__pad stack" style="gap:10px">
            <div class="grid grid--2" style="gap:12px"><Field label="Kind"><select class="select" value={v.kind} onChange={(e) => setV({ ...v, kind: e.currentTarget.value })}>{opt(MS_KIND)}</select></Field>
              <Field label="Date" hint="YYYY-MM-DD, YYYY-MM or YYYY"><input class="input" value={v.due_on ?? ''} onInput={(e) => setV({ ...v, due_on: e.currentTarget.value })} /></Field></div>
            <Field label="What happens"><input class="input" value={v.title ?? ''} onInput={(e) => setV({ ...v, title: e.currentTarget.value })} /></Field>
            <Field label="Source address"><input class="input" type="url" value={v.source_url ?? ''} onInput={(e) => setV({ ...v, source_url: e.currentTarget.value })} /></Field>
            <div class="row"><Button variant="primary" onClick={() => sub('milestones', { kind: v.kind, title: v.title ?? '', due_on: v.due_on ?? '', status: v.status, ...(v.source_url ? { source_url: v.source_url } : {}) })}>Save</Button><Button variant="ghost" onClick={() => setForm(null)}>Cancel</Button></div></div>}
          {!data.milestones.length ? <p class="card__pad muted" style="margin:0">None.</p> : <ul class="activity">{data.milestones.map((m) => <li style="flex-wrap:wrap; justify-content:space-between">
            <span><strong>{m.due_on}</strong> {m.title} <span class="muted">({m.kind.replace(/_/g, ' ')})</span></span>
            <span class="row" style="gap:6px"><label class="sr" for={`ms-${m.id}`}>Status of {m.title}</label><select id={`ms-${m.id}`} class="select" style="width:auto" value={m.status} onChange={(e) => call('PUT', `/intel/milestones/${m.id}`, { status: e.currentTarget.value }, 'Status saved')}>{opt(MS_STATUS)}</select>
              <Button size="sm" variant="ghost" aria-label="Remove milestone" onClick={() => { if (confirm('Remove this milestone?')) call('DELETE', `/intel/milestones/${m.id}`, undefined, 'Removed'); }}><Icon name="trash" size={14} /></Button></span></li>)}</ul>}</section>
        <section class="card"><div class="card__head"><h2>Implementation</h2><Button size="sm" onClick={() => { setForm('impl'); setV({ kind: 'guidance' }); }}><Icon name="plus" size={14} />Add</Button></div>
          <p class="card__pad muted" style="margin:0; padding-bottom:0; font-size:12.5px">What actually happened after adoption: implementing acts, guidance, appointments, enforcement, sandboxes, delays and gaps.</p>
          {form === 'impl' && <div class="card__pad stack" style="gap:10px">
            <div class="grid grid--2" style="gap:12px"><Field label="Kind"><select class="select" value={v.kind} onChange={(e) => setV({ ...v, kind: e.currentTarget.value })}>{opt(IMPL_KIND)}</select></Field>
              <Field label="Date"><input class="input" value={v.happened_on ?? ''} onInput={(e) => setV({ ...v, happened_on: e.currentTarget.value })} placeholder="YYYY-MM-DD" /></Field></div>
            <Field label="What happened"><input class="input" value={v.title ?? ''} onInput={(e) => setV({ ...v, title: e.currentTarget.value })} /></Field>
            <Field label="Source address"><input class="input" type="url" value={v.source_url ?? ''} onInput={(e) => setV({ ...v, source_url: e.currentTarget.value })} /></Field>
            <div class="row"><Button variant="primary" onClick={() => sub('implementation', { kind: v.kind, title: v.title ?? '', ...(v.happened_on ? { happened_on: v.happened_on } : {}), ...(v.source_url ? { source_url: v.source_url } : {}) })}>Save</Button><Button variant="ghost" onClick={() => setForm(null)}>Cancel</Button></div></div>}
          {!data.implementation.length ? <p class="card__pad muted" style="margin:0">Nothing recorded.</p> : <ul class="activity">{data.implementation.map((m) => <li style="justify-content:space-between"><span><strong>{m.happened_on ?? '—'}</strong> {m.title} <span class="muted">({m.kind.replace(/_/g, ' ')})</span></span>
            <Button size="sm" variant="ghost" aria-label="Remove" onClick={() => { if (confirm('Remove this implementation step?')) call('DELETE', `/intel/implementation/${m.id}`, undefined, 'Removed'); }}><Icon name="trash" size={14} /></Button></li>)}</ul>}</section>
        <section class="card"><div class="card__head"><h2>Targets and progress</h2><Button size="sm" onClick={() => { setForm('target'); setV({ status: 'unknown' }); }}><Icon name="plus" size={14} />Add</Button></div>
          <p class="card__pad muted" style="margin:0; padding-bottom:0; font-size:12.5px">For strategies with measurable objectives.</p>
          {form === 'target' && <div class="card__pad stack" style="gap:10px">
            <Field label="Target"><input class="input" value={v.target ?? ''} onInput={(e) => setV({ ...v, target: e.currentTarget.value })} /></Field>
            <div class="grid grid--2" style="gap:12px"><Field label="Deadline"><input class="input" value={v.deadline ?? ''} onInput={(e) => setV({ ...v, deadline: e.currentTarget.value })} /></Field>
              <Field label="Progress"><select class="select" value={v.status} onChange={(e) => setV({ ...v, status: e.currentTarget.value })}>{opt(TARGET_STATUS)}</select></Field></div>
            <div class="row"><Button variant="primary" onClick={() => sub('targets', { target: v.target ?? '', status: v.status, ...(v.deadline ? { deadline: v.deadline } : {}) })}>Save</Button><Button variant="ghost" onClick={() => setForm(null)}>Cancel</Button></div></div>}
          {!data.targets.length ? <p class="card__pad muted" style="margin:0">None.</p> : <ul class="activity">{data.targets.map((t) => <li style="justify-content:space-between; flex-wrap:wrap"><span>{t.target}{t.deadline ? <span class="muted"> · by {t.deadline}</span> : ''}</span>
            <span class="row" style="gap:6px"><label class="sr" for={`tg-${t.id}`}>Progress</label><select id={`tg-${t.id}`} class="select" style="width:auto" value={t.status} onChange={(e) => call('PUT', `/intel/targets/${t.id}`, { status: e.currentTarget.value }, 'Saved')}>{opt(TARGET_STATUS)}</select>
              <Button size="sm" variant="ghost" aria-label="Remove target" onClick={() => { if (confirm('Remove this target?')) call('DELETE', `/intel/targets/${t.id}`, undefined, 'Removed'); }}><Icon name="trash" size={14} /></Button></span></li>)}</ul>}</section>
      </div>
      <div class="grid grid--2">
        <section class="card"><div class="card__head"><h2>Documents behind it</h2></div>
          {!data.documents.length ? <p class="card__pad muted" style="margin:0">None.</p> : <ul class="activity">{data.documents.map((d) => <li style="flex-direction:column; gap:2px"><a href={`#/hub/documents/${d.id}`}>{d.title || d.url}</a><span class="muted" style="font-size:12px">{d.state} · grade {d.grade ?? '?'}</span></li>)}</ul>}</section>
        <section class="card"><div class="card__head"><h2>Proposals</h2></div>
          {!data.proposals.length ? <p class="card__pad muted" style="margin:0">None.</p> : <ul class="activity">{data.proposals.map((x) => <li style="flex-direction:column; gap:2px"><a href={`#/hub/verify/${x.id}`}>{x.action === 'create' ? 'Created from' : 'Update'} · {fmtDate(x.created_at)}</a><span class="muted" style="font-size:12px"><Pill map={PROPOSAL} v={x.status} />{x.reviewer ? ` · ${x.reviewer}` : ''}{x.review_reasons?.length ? ` · ${x.review_reasons.join('; ')}` : ''}</span></li>)}</ul>}</section>
      </div>
      <ReasonDialog open={dlg?.kind === 'save'} title={`Save version ${r.version + 1}`} confirm="Save" text="Say why you changed it (for example the source that shows it). The previous values stay in the history."
        onClose={() => setDlg(null)} onConfirm={async (reason) => { const ok = await call('PUT', `/intel/records/${id}`, { patch: editing, reason }, 'Saved as a new version'); if (ok) setEditing(null); return ok; }} />
      <ReasonDialog open={dlg?.kind === 'restore'} title={`Restore version ${dlg?.version}`} confirm="Restore" text="Its values become the newest version; nothing is deleted from the history."
        onClose={() => setDlg(null)} onConfirm={(reason) => call('POST', `/intel/records/${id}/restore`, { version: dlg.version, reason }, 'Restored as a new version')} />
      <ReasonDialog open={dlg?.kind === 'state'} title="Change state" confirm="Save" onClose={() => setDlg(null)}
        onConfirm={(reason) => call('POST', `/intel/records/${id}/state`, { state: dlg.state, reason }, 'State changed')}>
        <Field label="New state" hint="Only published records appear on the website."><select class="select" value={dlg?.state} onChange={(e) => setDlg({ ...dlg, state: e.currentTarget.value })}>{['published', 'verified', 'archived', 'rejected', 'awaiting_verification'].map((s) => <option value={s}>{STATE[s][1]}</option>)}</select></Field>
      </ReasonDialog>
      <ReasonDialog open={dlg?.kind === 'merge'} title="Merge into another record" confirm="Merge" danger onClose={() => setDlg(null)}
        text="For two records about the same instrument. This record’s sources, milestones, links and documents move to the other one; this record is archived with a pointer to it."
        onConfirm={async (reason) => { if (!dlg.into) { toast('Choose the record to keep', 'bad'); return false; } const ok = await call('POST', `/intel/records/${id}/merge`, { into: dlg.into, reason }, 'Merged'); if (ok) location.hash = `#/hub/records/${dlg.into}`; return ok; }}>
        <RecordPicker label="Record to keep" value={dlg?.into ?? ''} onChange={(x) => setDlg({ ...dlg, into: x })} exclude={id} />
      </ReasonDialog>
    </div>
  );
}
