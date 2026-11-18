// Intelligence Hub → Countries: coverage of every country (how well we research it — never how much regulation it has),
// research priority and notes, and the research findings that keep "no information" apart from "no regulation".
import { useState, useMemo } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Field, Dialog, Search, Tabs, toast, errText, ago } from '../../ui.jsx';
import { Meter, STAGE, Select, num, hashQuery } from './common.jsx';
import RecordInfo from '../core/RecordInfo.jsx';
import { LegalTimeline } from '../core/Changes.jsx';

const PAGE = 40;
export default function IntelCountries() {
  const { data, loading, reload } = useLoad('/intel/countries');
  const [f, setF] = useState({ q: '', region: '', priority: '', low: false, page: 1 });
  const [open, setOpen] = useState(hashQuery().get('c'));
  const items = useMemo(() => (data?.items ?? []).filter((c) => (!f.q || `${c.name} ${c.code}`.toLowerCase().includes(f.q.toLowerCase())) && (!f.region || c.region === f.region) && (!f.priority || String(c.priority) === f.priority) && (!f.low || c.score < 25)), [data, f]);
  if (loading && !data) return <div class="card"><Loading rows={8} /></div>;
  if (!data) return <div class="card"><Empty title="Could not load countries" /></div>;
  const regions = [...new Set(data.items.map((c) => c.region))];
  const set = (p) => setF({ ...f, page: 1, ...p });
  const page = items.slice((f.page - 1) * PAGE, f.page * PAGE);
  const cur = data.items.find((c) => c.code === open);
  return (
    <div class="stack">
      <PageHeader title="Countries" sub={`All ${data.items.length} countries and bodies, each with a coverage score. The score measures how well we research a country — sources, recent documents, verified records, recency — never how much regulation it has.`} />
      <div class="grid grid--4">
        <div class="card card__pad stat"><span>With verified records</span><strong>{data.items.filter((c) => c.verified > 0).length}</strong></div>
        <div class="card card__pad stat"><span>Coverage below 25</span><strong class="is-red">{data.items.filter((c) => c.score < 25).length}</strong></div>
        <div class="card card__pad stat"><span>Without an official source</span><strong>{data.items.filter((c) => !c.official).length}</strong></div>
        <div class="card card__pad stat"><span>Proposals waiting</span><strong>{num(data.items.reduce((a, c) => a + c.pending, 0))}</strong></div>
      </div>
      <div class="toolbar" style="margin:0">
        <Search value={f.q} onInput={(v) => set({ q: v })} placeholder="Country or code" />
        <Select label="Region" value={f.region} onChange={(v) => set({ region: v })} options={Object.fromEntries(regions.map((r) => [r, r]))} />
        <Select label="Priority" value={f.priority} onChange={(v) => set({ priority: v })} options={{ 1: '1 (researched first)', 2: '2', 3: '3' }} />
        <label class="check"><input type="checkbox" checked={f.low} onChange={(e) => set({ low: e.currentTarget.checked })} />Low coverage only</label>
      </div>
      <div class="card">
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Country coverage">
          <table class="t"><thead><tr><th>Country</th><th>Priority</th><th>Coverage</th><th>Sources (official)</th><th>Documents 90 d</th><th>Verified records</th><th>Stage of AI legislation</th><th>Last verified</th><th>Gaps</th></tr></thead>
            <tbody>{page.map((c) => <tr class="click" onClick={() => setOpen(c.code)}>
              <td><button type="button" class="linkbtn" onClick={(e) => { e.stopPropagation(); setOpen(c.code); }}><strong>{c.name}</strong></button><div class="muted" style="font-size:12px">{c.code} · {c.region}</div></td>
              <td>{c.priority}</td><td><Meter value={c.score} label="Coverage" /></td><td>{c.sources} ({c.official})</td><td>{c.docs90}</td>
              <td>{c.verified}{c.pending ? <div class="muted" style="font-size:12px">{c.pending} waiting</div> : ''}</td>
              <td style="font-size:13px">{STAGE[c.stage] ?? c.stage}</td><td class="muted">{c.last_verified ? ago(c.last_verified) : '—'}</td>
              <td class="muted" style="font-size:12.5px; max-width:240px">{c.gaps.join(' · ') || '—'}</td></tr>)}</tbody></table>
        </div>
        <div class="pager"><span>{items.length ? `${(f.page - 1) * PAGE + 1}–${Math.min(items.length, f.page * PAGE)} of ${items.length}` : 'No countries match'}</span>
          <div class="row"><Button size="sm" disabled={f.page <= 1} onClick={() => setF({ ...f, page: f.page - 1 })}>Previous</Button><Button size="sm" disabled={f.page * PAGE >= items.length} onClick={() => setF({ ...f, page: f.page + 1 })}>Next</Button></div></div>
      </div>
      {cur && <CountryDialog c={cur} dims={data.dimensions} findings={data.findings} onClose={() => setOpen(null)} onSaved={reload} />}
    </div>
  );
}

function CountryDialog({ c, dims, findings, onClose, onSaved }) {
  const [priority, setPriority] = useState(c.priority);
  const [note, setNote] = useState(c.research_note ?? '');
  const [fd, setFd] = useState(Object.fromEntries(Object.keys(dims).map((d) => [d, { finding: c.findings?.[d] ?? '', note: '', source_url: '' }])));
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const r = await api('PUT', `/intel/countries/${c.code}`, { priority: Number(priority), research_note: note || null });
    if (!r.ok) { setBusy(false); return toast(errText(r), 'bad'); }
    for (const [d, v] of Object.entries(fd)) {
      if ((c.findings?.[d] ?? '') === v.finding && !v.note && !v.source_url) continue;
      const x = await api('PUT', `/intel/findings/${c.code}/${d}`, { finding: v.finding || null, note: v.note || null, source_url: v.source_url || null });
      if (!x.ok) { setBusy(false); return toast(`${dims[d]}: ${x.data?.message || errText(x)}`, 'bad'); }
    }
    setBusy(false); toast('Saved'); onSaved(); onClose();
  };
  return (
    <Dialog open onClose={onClose} title={`${c.name} (${c.code})`} wide footer={<><Button variant="ghost" onClick={onClose}>Close</Button><Button variant="primary" loading={busy} onClick={save}>Save</Button></>}>
      <p style="margin:0" class="muted">Coverage {c.score}/100 — sources {c.parts.sources}/30, recent documents {c.parts.activity}/20, verified records {c.parts.verified}/30, recency {c.parts.recency}/20.</p>
      <div class="row"><a href={`#/hub/records?country=${c.code}`}>Records</a> · <a href={`#/hub/sources?country=${c.code}`}>Sources</a> · <a href={`#/hub/documents`}>Documents</a></div>
      <Field label="Research priority" hint="Affects how deep and how often we research it, never whether it is in the database."><select class="select" value={priority} onChange={(e) => setPriority(e.currentTarget.value)}><option value="1">1 — first</option><option value="2">2</option><option value="3">3</option></select></Field>
      <Field label="Coverage limitations (shown on the country page)" hint="For example: “The official gazette is not machine-readable; legislation checked by hand monthly.”"><textarea class="textarea" value={note} onInput={(e) => setNote(e.currentTarget.value)} /></Field>
      <h3 style="font-size:15px; margin:8px 0 0">Research findings</h3>
      <p class="muted" style="margin:0; font-size:12.5px">Without a finding, a country with no verified record shows “No information found”. Record “No regulation identified” only after searching its official sources; “No regulation exists” needs an official source that says so.</p>
      {Object.entries(dims).map(([d, label]) => <fieldset class="ih-finding"><legend>{label}</legend>
        <label class="sr" for={`fd-${d}`}>Finding for {label}</label>
        <select id={`fd-${d}`} class="select" value={fd[d].finding} onChange={(e) => setFd({ ...fd, [d]: { ...fd[d], finding: e.currentTarget.value } })}><option value="">No finding recorded</option>{Object.entries(findings).map(([k, v]) => <option value={k}>{v.label}</option>)}</select>
        {fd[d].finding && fd[d].finding !== (c.findings?.[d] ?? '') && <>
          <Field label="Note"><input class="input" value={fd[d].note} onInput={(e) => setFd({ ...fd, [d]: { ...fd[d], note: e.currentTarget.value } })} /></Field>
          <Field label={fd[d].finding === 'none_exists' ? 'Official source (required)' : 'Source (optional)'}><input class="input" type="url" value={fd[d].source_url} onInput={(e) => setFd({ ...fd, [d]: { ...fd[d], source_url: e.currentTarget.value } })} /></Field></>}
      </fieldset>)}
    </Dialog>
  );
}

// ---------------------------------------------------------------- institutions, commitments, developments
export function Directory() {
  const [tab, setTab] = useState(hashQuery().get('tab') ?? 'institutions');
  return (
    <div class="stack">
      <PageHeader title="Institutions and more" sub="Governance actors, international commitments and the developments feed. Records created here are published straight away and logged." />
      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'institutions', label: 'Institutions' }, { id: 'commitments', label: 'International commitments' }, { id: 'developments', label: 'Developments feed' }]} />
      {tab === 'institutions' && <Institutions />}
      {tab === 'commitments' && <Commitments />}
      {tab === 'developments' && <Developments />}
    </div>
  );
}

function Institutions() {
  const [country, setCountry] = useState('');
  const { data, loading, reload } = useLoad(`/intel/institutions${country ? `?country=${country}` : ''}`);
  const [edit, setEdit] = useState(null);
  return <>
    <div class="toolbar" style="margin:0"><label class="row" style="gap:6px; font-size:13px">Country <input class="input" style="width:70px" maxLength={3} value={country} onInput={(e) => setCountry(e.currentTarget.value.toUpperCase())} /></label><span class="spacer" />
      <Button variant="primary" onClick={() => setEdit({ type: 'ministry', supervisory_powers: 'unknown', enforcement_powers: 'unknown', country: country || '' })}><Icon name="plus" size={15} />Add an institution</Button></div>
    <div class="card">{loading && !data ? <Loading /> : !data?.items.length ? <Empty icon="briefcase" title="No institutions" /> :
      <div class="table-wrap" tabIndex={0} role="region" aria-label="Institutions"><table class="t"><thead><tr><th>Institution</th><th>Country</th><th>Type</th><th>Powers</th><th>State</th><th><span class="sr">Edit</span></th></tr></thead>
        <tbody>{data.items.map((i) => <tr><td><strong>{i.name}</strong>{i.original_name && <div class="muted" style="font-size:12px">{i.original_name}</div>}</td><td>{i.country_name ?? 'International'}</td><td>{data.types[i.type] ?? i.type}</td>
          <td style="font-size:12.5px">supervisory {i.supervisory_powers} · enforcement {i.enforcement_powers}</td><td>{i.state}</td><td><Button size="sm" variant="ghost" onClick={() => setEdit(i)}>Edit</Button></td></tr>)}</tbody></table></div>}</div>
    {edit && <InstitutionForm v0={edit} types={data?.types ?? {}} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
  </>;
}

function InstitutionForm({ v0, types, onClose, onSaved }) {
  const [v, setV] = useState({ ...v0 });
  const [busy, setBusy] = useState(false);
  const set = (p) => setV({ ...v, ...p });
  const save = async () => {
    setBusy(true);
    const body = { country: (v.country || '').toUpperCase() || null, name: v.name, original_name: v.original_name || null, type: v.type, mandate: v.mandate || null, legal_basis: v.legal_basis || null, supervisory_powers: v.supervisory_powers, enforcement_powers: v.enforcement_powers, website: v.website || null, established_on: v.established_on || null, state: v.state || 'published' };
    const r = await api(v0.id ? 'PUT' : 'POST', v0.id ? `/intel/institutions/${v0.id}` : '/intel/institutions', body);
    setBusy(false);
    if (!r.ok) return toast(r.data?.issues?.[0] || errText(r), 'bad');
    toast('Saved'); onSaved();
  };
  const yn = (k) => <select class="select" value={v[k]} onChange={(e) => set({ [k]: e.currentTarget.value })}><option value="unknown">unknown</option><option value="yes">yes</option><option value="no">no</option></select>;
  return (
    <Dialog open onClose={onClose} title={v0.id ? `Edit ${v0.name}` : 'Add an institution'} wide footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} disabled={!v.name} onClick={save}>Save</Button></>}>
      <div class="grid grid--2" style="gap:12px">
        <Field label="Name in English"><input class="input" value={v.name ?? ''} onInput={(e) => set({ name: e.currentTarget.value })} /></Field>
        <Field label="Original name"><input class="input" value={v.original_name ?? ''} onInput={(e) => set({ original_name: e.currentTarget.value })} /></Field>
        <Field label="Country" hint="Empty for international bodies."><input class="input" maxLength={3} value={v.country ?? ''} onInput={(e) => set({ country: e.currentTarget.value })} /></Field>
        <Field label="Type"><select class="select" value={v.type} onChange={(e) => set({ type: e.currentTarget.value })}>{Object.entries(types).map(([k, l]) => <option value={k}>{l}</option>)}</select></Field>
        <Field label="Supervisory powers">{yn('supervisory_powers')}</Field><Field label="Enforcement powers">{yn('enforcement_powers')}</Field>
        <Field label="Website"><input class="input" type="url" value={v.website ?? ''} onInput={(e) => set({ website: e.currentTarget.value })} /></Field>
        <Field label="Established (date)"><input class="input" value={v.established_on ?? ''} onInput={(e) => set({ established_on: e.currentTarget.value })} placeholder="YYYY-MM-DD" /></Field>
      </div>
      <Field label="Mandate"><textarea class="textarea" value={v.mandate ?? ''} onInput={(e) => set({ mandate: e.currentTarget.value })} /></Field>
      {v0.id && <div style="margin-top:12px"><RecordInfo type="intel_institutions" id={v0.id} /></div>}
      {v0.id && <div style="margin-top:12px"><LegalTimeline type="intel_institutions" id={v0.id} /></div>}
      <Field label="Legal basis"><input class="input" value={v.legal_basis ?? ''} onInput={(e) => set({ legal_basis: e.currentTarget.value })} /></Field>
    </Dialog>
  );
}

function Commitments() {
  const { data, loading, reload } = useLoad('/intel/commitments');
  const [v, setV] = useState(null);
  const save = async () => {
    const r = await api('POST', '/intel/commitments', { country: v.country.toUpperCase(), framework: v.framework, role: v.role, status: v.status, source_url: v.source_url, ...(v.signed_on ? { signed_on: v.signed_on } : {}), ...(v.ratified_on ? { ratified_on: v.ratified_on } : {}) });
    if (!r.ok) return toast(r.data?.message || errText(r), 'bad');
    toast('Saved'); setV(null); reload();
  };
  const del = async (id) => { if (!confirm('Remove this commitment?')) return; const r = await api('DELETE', `/intel/commitments/${id}`); if (!r.ok) return toast(errText(r), 'bad'); reload(); };
  return <>
    <div class="toolbar" style="margin:0"><p class="muted" style="margin:0; font-size:13px">Signature, membership, ratification and implementation of international AI frameworks, each with an official source.</p><span class="spacer" />
      <Button variant="primary" onClick={() => setV({ country: '', framework: '', role: 'signatory', status: 'signed', source_url: '' })}><Icon name="plus" size={15} />Record a commitment</Button></div>
    <div class="card">{loading && !data ? <Loading /> : !data?.items.length ? <Empty icon="globe" title="No commitments recorded" /> :
      <div class="table-wrap" tabIndex={0} role="region" aria-label="International commitments"><table class="t"><thead><tr><th>Country</th><th>Framework</th><th>Role · status</th><th>Dates</th><th>Source</th><th><span class="sr">Remove</span></th></tr></thead>
        <tbody>{data.items.map((m) => <tr><td>{m.country_name}</td><td>{m.framework}</td><td>{m.role} · {m.status}</td><td class="muted">{[m.signed_on && `signed ${m.signed_on}`, m.ratified_on && `ratified ${m.ratified_on}`].filter(Boolean).join(' · ') || '—'}</td>
          <td>{m.source_url ? <a href={m.source_url} target="_blank" rel="noopener noreferrer">source</a> : '—'}</td><td><Button size="sm" variant="ghost" aria-label="Remove" onClick={() => del(m.id)}><Icon name="trash" size={14} /></Button></td></tr>)}</tbody></table></div>}</div>
    {v && <Dialog open onClose={() => setV(null)} title="Record a commitment" footer={<><Button variant="ghost" onClick={() => setV(null)}>Cancel</Button><Button variant="primary" disabled={!v.country || !v.framework || !/^https?:\/\//.test(v.source_url)} onClick={save}>Save</Button></>}>
      <div class="grid grid--2" style="gap:12px">
        <Field label="Country code"><input class="input" maxLength={2} value={v.country} onInput={(e) => setV({ ...v, country: e.currentTarget.value })} /></Field>
        <Field label="Framework"><input class="input" value={v.framework} onInput={(e) => setV({ ...v, framework: e.currentTarget.value })} placeholder="e.g. OECD AI Principles" /></Field>
        <Field label="Role"><select class="select" value={v.role} onChange={(e) => setV({ ...v, role: e.currentTarget.value })}>{['signatory', 'party', 'member', 'participant', 'observer', 'endorsed', 'implementing'].map((x) => <option value={x}>{x}</option>)}</select></Field>
        <Field label="Status"><select class="select" value={v.status} onChange={(e) => setV({ ...v, status: e.currentTarget.value })}>{['signed', 'ratified', 'in_force', 'implementing', 'endorsed', 'withdrawn', 'unknown'].map((x) => <option value={x}>{x.replace('_', ' ')}</option>)}</select></Field>
        <Field label="Signed on"><input class="input" value={v.signed_on ?? ''} onInput={(e) => setV({ ...v, signed_on: e.currentTarget.value })} placeholder="YYYY-MM-DD" /></Field>
        <Field label="Ratified on"><input class="input" value={v.ratified_on ?? ''} onInput={(e) => setV({ ...v, ratified_on: e.currentTarget.value })} placeholder="YYYY-MM-DD" /></Field>
      </div>
      <Field label="Official source"><input class="input" type="url" value={v.source_url} onInput={(e) => setV({ ...v, source_url: e.currentTarget.value })} /></Field>
    </Dialog>}
  </>;
}

function Developments() {
  const [state, setState] = useState('');
  const { data, loading, reload } = useLoad(`/intel/developments${state ? `?state=${state}` : ''}`);
  const upd = async (d, patch) => { const r = await api('PUT', `/intel/developments/${d.id}`, patch); if (!r.ok) return toast(errText(r), 'bad'); toast('Saved'); reload(); };
  return <>
    <div class="toolbar" style="margin:0"><Select label="State" value={state} onChange={setState} options={{ published: 'Published', verified: 'Verified, not public', archived: 'Archived', rejected: 'Rejected' }} />
      <p class="muted" style="margin:0; font-size:13px">Developments are written automatically when a record is approved or its legal status changes. Adjust the headline or significance, or take one off the feed.</p></div>
    <div class="card">{loading && !data ? <Loading /> : !data?.items.length ? <Empty icon="news" title="No developments" /> :
      <div class="table-wrap" tabIndex={0} role="region" aria-label="Developments"><table class="t"><thead><tr><th>Headline</th><th>Country</th><th>Date</th><th>Significance</th><th>State</th></tr></thead>
        <tbody>{data.items.map((d) => <tr><td style="max-width:420px"><strong>{d.headline}</strong><div class="muted" style="font-size:12px">{d.category.replace(/_/g, ' ')}{d.record_id ? <> · <a href={`#/hub/records/${d.record_id}`}>record</a></> : ''}</div></td>
          <td>{d.country_name ?? 'International'}</td><td>{d.event_on ?? d.published_on ?? '—'}</td>
          <td><label class="sr" for={`sig-${d.id}`}>Significance</label><select id={`sig-${d.id}`} class="select" style="width:auto" value={d.significance} onChange={(e) => upd(d, { significance: Number(e.currentTarget.value) })}><option value="1">1 routine</option><option value="2">2 notable</option><option value="3">3 major</option></select></td>
          <td><label class="sr" for={`st-${d.id}`}>State</label><select id={`st-${d.id}`} class="select" style="width:auto" value={d.state} onChange={(e) => upd(d, { state: e.currentTarget.value })}>{['published', 'verified', 'archived', 'rejected'].map((s) => <option value={s}>{s}</option>)}{!['published', 'verified', 'archived', 'rejected'].includes(d.state) && <option value={d.state}>{d.state}</option>}</select></td></tr>)}</tbody></table></div>}</div>
  </>;
}
