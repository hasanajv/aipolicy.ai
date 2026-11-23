// AI Governance Implementation Observatory (M3.25–M3.27; docs/GOVERNANCE-IMPLEMENTATION.md) — admin workspace.
//   #/governance                    overview, codebook list, "write the draft codebook and propose values" (admins)
//   #/governance/indicator/<id>     one codebook entry: edit (a new version; approved → draft again), versions, decisions
//   #/governance/observations       proposals (derived from the platform's published data) and observations: confirm or
//                                   reject proposals; record an observation (a value with source and evidence, or a state)
//   #/governance/approval           researchers: approve or withdraw an indicator version with a methodology reference
// Never a score, an index or a ranking: each indicator is observed on its own. No AI.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Tabs, Field, toast, errText, fmtDate, hashQuery } from '../../ui.jsx';

const LAYER = { de_jure: 'De jure', institutional_capacity: 'Institutional capacity', de_facto: 'De facto' };
const STATUS = { draft: ['Draft — awaiting a researcher', 'warn'], approved: ['Approved by a researcher', 'ok'], withdrawn: ['Withdrawn', 'off'] };
const OBS = { proposed: ['Proposed — a person confirms', 'warn'], confirmed: ['Confirmed by a person', 'ok'], rejected: ['Rejected', 'off'], withdrawn: ['Withdrawn', 'off'] };
const VALUE_STATE = { value: 'Value with source and evidence', not_collected: 'Not collected', not_applicable: 'Not applicable (with the reason)', no_evidence_found: 'No evidence found (with the search)' };
const Pill = ({ map, s }) => <span class={`pill pill--${map[s]?.[1] ?? 'off'}`}>{map[s]?.[0] ?? s}</span>;
const msg = (r) => r?.data?.message ?? (r?.data?.detail?.missing ? `Missing before approval: ${r.data.detail.missing.join(', ')}` : r?.data?.error === 'methodology_ref_required' ? 'The methodology reference is required.' : errText(r));
const NOTE = 'A framework of indicators, each observed on its own per jurisdiction and period. No composite score, index or ranking exists; scoring stays switched off and needs a methodology approved by a researcher.';

export default function GovernanceArea({ sub, item, me }) {
  const workspace = me.areas.includes('observatories');
  const approver = (me.capabilities ?? []).includes('observatories:approve_indicators');
  const tabs = [...(workspace ? [{ id: '', label: 'Codebook' }, { id: 'observations', label: 'Observations and proposals' }] : []), ...(approver ? [{ id: 'approval', label: 'Researcher approval' }] : [])]
    .map((t) => ({ ...t, href: t.id ? `#/governance/${t.id}` : '#/governance' }));
  const nav = (v) => <Tabs tabs={tabs} value={v} onChange={(id) => { location.hash = tabs.find((t) => t.id === id).href; }} />;
  if (sub === 'approval') return approver ? <Approval nav={nav} item={item} /> : <Empty title="Only a researcher approves indicators" />;
  if (!workspace) return approver ? <Approval nav={nav} /> : <Empty title="Not allowed" />;
  if (sub === 'indicator' && item) return <Indicator key={item} id={decodeURIComponent(item)} nav={nav} />;
  if (sub === 'observations') return <Observations nav={nav} />;
  return <Overview nav={nav} />;
}

function Overview({ nav }) {
  const { data, loading, reload } = useLoad('/governance');
  const { data: list } = useLoad('/governance/indicators');
  const [busy, setBusy] = useState(false);
  const run = async (what) => {
    setBusy(true); const r = await api('POST', `/governance/${what}`, {}); setBusy(false);
    if (!r.ok) return toast(errText(r), 'bad');
    const d = r.data.derivation ?? [];
    toast(`${r.data.codebook ? `Codebook: ${r.data.codebook.created} new draft indicators. ` : ''}Proposals: ${d.reduce((n, s) => n + s.proposed, 0)} new, ${d.reduce((n, s) => n + s.updated, 0)} updated, ${d.reduce((n, s) => n + s.withdrawn, 0)} withdrawn. A person confirms each.`);
    reload();
  };
  if (loading && !data) return <div class="card"><Loading rows={6} /></div>;
  if (!data) return <div class="card"><Empty title="Could not load the observatory" /></div>;
  const by = (s) => data.indicators.filter((x) => x.status === s).reduce((n, x) => n + x.n, 0);
  return (
    <div class="stack">
      <PageHeader title="Governance Implementation" sub={`Indicators defined in a codebook and approved by researchers; observations per jurisdiction and period. ${NOTE}`} back={{ href: '#/observatory', label: 'Observatories' }}
        actions={data.can?.prepare && <><Button loading={busy} onClick={() => run('prepare')}>Write the draft codebook and propose values</Button><Button loading={busy} onClick={() => run('derive')}>Propose values again</Button></>} />
      {nav('')}
      <div class="grid grid--2">
        <div class="card card__pad stat"><span>Indicators</span><strong>{by('draft') + by('approved')}</strong><small class="muted">{by('approved')} approved · {by('draft')} drafts awaiting a researcher · {by('withdrawn')} withdrawn</small></div>
        <a class="card card__pad stat stat--link" href="#/governance/observations"><span>Proposals waiting for a person</span><strong>{data.observations.proposed ?? 0}</strong><small class="muted">{data.observations.confirmed ?? 0} confirmed · {data.public_observations} public (approved indicators only)</small></a>
      </div>
      <div class="notice notice--info"><Icon name="info" size={18} /><span>Scoring: {data.scoring.gate_enabled ? 'gate switched on' : 'switched off'}; {data.scoring.approved_methodologies} approved methodology records. {data.scoring.note}</span></div>
      <div class="card">{!list ? <Loading rows={8} /> : <div class="table-wrap"><table class="t"><thead><tr><th>Indicator</th><th>Dimension</th><th>Layer</th><th>Status</th><th class="num">Proposals</th><th class="num">Confirmed</th></tr></thead>
        <tbody>{list.items.map((i) => <tr class="click" onClick={() => { location.hash = `#/governance/indicator/${i.id}`; }}>
          <td><strong>{i.name}</strong><div class="muted" style="font-size:12.5px">{i.id} · version {i.version}{i.derivation ? ' · values proposed from our published data' : ''}</div></td>
          <td>{i.dimension_label}</td><td>{LAYER[i.layer]}</td><td><Pill map={STATUS} s={i.status} /></td><td class="num">{i.proposed}</td><td class="num">{i.confirmed}</td></tr>)}</tbody></table></div>}</div>
    </div>
  );
}

const FIELDS = [['name', 'Name'], ['concept', 'Concept'], ['operational_definition', 'Operational definition'], ['unit', 'Unit'], ['source_description', 'Source'], ['coding_rules', 'Coding rules'],
  ['evidence_requirements', 'Evidence requirements'], ['missing_data_treatment', 'Missing-data treatment'], ['limitations', 'Limitations']];

function Entry({ i }) {
  return <dl class="kv">{FIELDS.map(([k, l]) => <div><dt>{l}</dt><dd style="white-space:pre-wrap">{i[k] || '—'}</dd></div>)}
    <div><dt>Values</dt><dd>{i.value_type}{(i.allowed_values ?? []).length ? <ul>{i.allowed_values.map((a) => <li><strong>{a.code}</strong> ({a.label}): {a.definition}</li>)}</ul> : null}</dd></div>
    <div><dt>Update frequency</dt><dd>{i.update_frequency}</dd></div><div><dt>Derivation</dt><dd>{i.derivation ?? 'None (coded by a person)'}</dd></div></dl>;
}

function Indicator({ id, nav }) {
  const { data, loading, reload } = useLoad(`/governance/indicators/${encodeURIComponent(id)}`);
  const [edit, setEdit] = useState(null);
  const [busy, setBusy] = useState(false);
  if (loading && !data) return <div class="card"><Loading rows={8} /></div>;
  if (!data) return <div class="card"><Empty title="Indicator not found" /></div>;
  const i = data.indicator;
  const save = async () => {
    setBusy(true); const r = await api('PUT', `/governance/indicators/${id}`, edit); setBusy(false);
    if (!r.ok) return toast(msg(r), 'bad');
    toast(r.data.new_version ? `Saved as version ${r.data.indicator.version}${r.data.was_approved ? ' — a draft again: a researcher approves the new version' : ''}.` : 'Nothing changed.');
    setEdit(null); reload();
  };
  return (
    <div class="stack">
      <PageHeader title={i.name} sub={`${i.id} · ${i.dimension_label} · ${LAYER[i.layer]} · version ${i.version}`} back={{ href: '#/governance', label: 'Codebook' }}
        actions={!edit && i.status !== 'withdrawn' && <Button onClick={() => setEdit({ change_note: '' })}>Edit (new version)</Button>} />
      {nav('')}
      <p><Pill map={STATUS} s={i.status} /> {i.status === 'approved' && <span class="muted">approved by {i.approved_by_name} on {fmtDate(i.approved_at)} · methodology reference: {i.methodology_ref}</span>}</p>
      {edit ? <div class="card card__pad stack">
        {i.status === 'approved' && <div class="notice notice--warn"><Icon name="info" size={18} /><span>This indicator is approved. Saving a change makes a new version, which is a draft until a researcher approves it; its values stop being public until then.</span></div>}
        {FIELDS.map(([k, l]) => <Field label={l}><textarea class="input" rows={k === 'name' || k === 'unit' ? 1 : 3} value={edit[k] ?? i[k]} onInput={(e) => setEdit({ ...edit, [k]: e.currentTarget.value })} /></Field>)}
        {i.derivation && <label class="row"><input type="checkbox" checked={!!edit.keep_derivation} onChange={(e) => setEdit({ ...edit, keep_derivation: e.currentTarget.checked })} /> The derivation rule still matches the new coding rules (otherwise it is detached)</label>}
        <Field label="What changed and why"><input class="input" value={edit.change_note} onInput={(e) => setEdit({ ...edit, change_note: e.currentTarget.value })} /></Field>
        <div class="row"><Button variant="primary" loading={busy} onClick={save}>Save as a new version</Button><Button onClick={() => setEdit(null)}>Cancel</Button></div>
      </div> : <div class="card card__pad"><Entry i={i} /></div>}
      <div class="card card__pad"><h2 style="font-size:16px">Decisions and versions</h2>
        <ul>{i.decisions.map((d) => <li>{fmtDate(d.decided_at)}: {d.decision} version {d.version} by {d.staff_name} ({d.staff_role}) — {d.methodology_ref}{d.note ? ` — ${d.note}` : ''}</li>)}
          {i.versions.map((v) => <li>{fmtDate(v.saved_at)}: version {v.version} saved by {v.saved_by}{v.change_note ? ` — ${v.change_note}` : ''}</li>)}</ul></div>
      <p><a href={`#/governance/observations?indicator=${i.id}`}>Observations and proposals of this indicator</a></p>
    </div>
  );
}

function Observations({ nav }) {
  const init = hashQuery();
  const [f, setF] = useState({ review_state: init.get('review_state') ?? 'proposed', indicator: init.get('indicator') ?? '', jurisdiction: '', page: 1 });
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v !== '' && v != null).map(([k, v]) => [k, String(v)])).toString();
  const { data, loading, reload } = useLoad(`/governance/observations?${qs}`);
  const { data: inds } = useLoad('/governance/indicators');
  const [form, setForm] = useState(null);
  const decide = async (o, decision) => {
    const note = decision === 'reject' ? prompt('Why is this proposal rejected?') : null;
    if (decision === 'reject' && !note) return;
    const r = await api('POST', `/governance/observations/${o.id}/decide`, { decision, note });
    if (!r.ok) return toast(msg(r), 'bad');
    toast(decision === 'confirm' ? 'Confirmed. It is public only once the indicator is approved by a researcher.' : 'Rejected.'); reload();
  };
  const submit = async () => {
    const r = await api('POST', '/governance/observations', form);
    if (!r.ok) return toast(msg(r), 'bad');
    toast('Recorded and confirmed by you.'); setForm(null); reload();
  };
  const set = (k, v) => setF({ ...f, [k]: v, page: 1 });
  const ind = inds?.items.find((x) => x.id === form?.indicator_id);
  return (
    <div class="stack">
      <PageHeader title="Observations and proposals" sub="Proposals come from the platform's own published data by written rules; a person confirms each after reading its evidence. A missing value is a state (not collected, not applicable, no evidence found) — never 0 or “no”." back={{ href: '#/governance', label: 'Codebook' }}
        actions={<Button onClick={() => setForm({ indicator_id: f.indicator || '', jurisdiction: '', period: String(new Date().getFullYear()), value_status: 'value' })}><Icon name="plus" size={15} />Record an observation</Button>} />
      {nav('observations')}
      {form && <div class="card card__pad stack">
        <Field label="Indicator"><select class="input" value={form.indicator_id} onChange={(e) => setForm({ ...form, indicator_id: e.currentTarget.value })}><option value="">Choose…</option>{(inds?.items ?? []).filter((x) => x.status !== 'withdrawn').map((x) => <option value={x.id}>{x.id} {x.name}</option>)}</select></Field>
        <div class="row" style="gap:10px; flex-wrap:wrap">
          <Field label="Jurisdiction (code)"><input class="input" value={form.jurisdiction} onInput={(e) => setForm({ ...form, jurisdiction: e.currentTarget.value.toUpperCase() })} /></Field>
          <Field label="Period (YYYY)"><input class="input" value={form.period} onInput={(e) => setForm({ ...form, period: e.currentTarget.value })} /></Field>
          <Field label="State"><select class="input" value={form.value_status} onChange={(e) => setForm({ ...form, value_status: e.currentTarget.value })}>{Object.entries(VALUE_STATE).map(([k, l]) => <option value={k}>{l}</option>)}</select></Field>
        </div>
        {form.value_status === 'value' && ind && <>
          {ind.value_type === 'categorical' ? <Field label="Value"><select class="input" value={form.value_code ?? ''} onChange={(e) => setForm({ ...form, value_code: e.currentTarget.value })}><option value="">Choose…</option>{ind.allowed_values.map((a) => <option value={a.code}>{a.label}</option>)}</select></Field>
            : ind.value_type === 'count' || ind.value_type === 'amount' ? <div class="row"><Field label="Number (as stated)"><input class="input" inputMode="decimal" value={form.value_number ?? ''} onInput={(e) => setForm({ ...form, value_number: e.currentTarget.value })} /></Field>
              {ind.value_type === 'amount' && <Field label="Currency"><input class="input" value={form.value_currency ?? ''} onInput={(e) => setForm({ ...form, value_currency: e.currentTarget.value.toUpperCase() })} /></Field>}</div>
            : <Field label={ind.value_type === 'date' ? 'Date' : 'Text'}><input class="input" value={form[ind.value_type === 'date' ? 'value_date' : 'value_text'] ?? ''} onInput={(e) => setForm({ ...form, [ind.value_type === 'date' ? 'value_date' : 'value_text']: e.currentTarget.value })} /></Field>}
          <Field label="Source address"><input class="input" value={form.source_url ?? ''} onInput={(e) => setForm({ ...form, source_url: e.currentTarget.value })} /></Field>
          <Field label="Source title"><input class="input" value={form.source_title ?? ''} onInput={(e) => setForm({ ...form, source_title: e.currentTarget.value })} /></Field>
          <Field label="Evidence (quoted from the source)" hint="As the evidence requirements of the indicator say."><textarea class="input" rows={3} value={form.evidence_quote ?? ''} onInput={(e) => setForm({ ...form, evidence_quote: e.currentTarget.value })} /></Field>
        </>}
        {form.value_status === 'no_evidence_found' && <div class="row"><Field label="What was searched (sources, terms)"><textarea class="input" rows={2} value={form.search_note ?? ''} onInput={(e) => setForm({ ...form, search_note: e.currentTarget.value })} /></Field>
          <Field label="Searched on (YYYY-MM-DD)"><input class="input" value={form.searched_on ?? ''} onInput={(e) => setForm({ ...form, searched_on: e.currentTarget.value })} /></Field></div>}
        <Field label={form.value_status === 'not_applicable' ? 'Why it does not apply' : 'Coding note'}><textarea class="input" rows={2} value={form.coding_note ?? ''} onInput={(e) => setForm({ ...form, coding_note: e.currentTarget.value })} /></Field>
        <div class="row"><Button variant="primary" onClick={submit}>Record</Button><Button onClick={() => setForm(null)}>Cancel</Button></div>
      </div>}
      <div class="card">
        <div class="card__pad row" style="flex-wrap:wrap; gap:10px">
          <select class="input" style="width:auto" value={f.review_state} onChange={(e) => set('review_state', e.currentTarget.value)} aria-label="State">
            {Object.keys(OBS).map((s) => <option value={s}>{OBS[s][0]} ({data?.counts?.find((c) => c.review_state === s)?.n ?? 0})</option>)}<option value="">All</option></select>
          <select class="input" style="width:auto" value={f.indicator} onChange={(e) => set('indicator', e.currentTarget.value)} aria-label="Indicator"><option value="">Any indicator</option>{(inds?.items ?? []).map((x) => <option value={x.id}>{x.id}</option>)}</select>
          <input class="input" style="width:7em" placeholder="Jurisdiction" value={f.jurisdiction} onInput={(e) => set('jurisdiction', e.currentTarget.value.toUpperCase())} aria-label="Jurisdiction code" />
        </div>
        {loading && !data ? <Loading rows={8} /> : !data?.items.length ? <Empty title="Nothing here" text="Write the draft codebook and propose values, or record an observation." /> :
          <div class="table-wrap"><table class="t"><thead><tr><th>Indicator</th><th>Jurisdiction</th><th>Period</th><th>Value</th><th>Evidence</th><th>State</th><th /></tr></thead>
            <tbody>{data.items.map((o) => <tr>
              <td><a href={`#/governance/indicator/${o.indicator_id}`}>{o.indicator_id}</a><div class="muted" style="font-size:12.5px">{o.indicator_name} · v{o.indicator_version}{o.indicator_status !== 'approved' ? ' · indicator not approved' : ''}</div></td>
              <td>{o.jurisdiction_name}</td><td>{o.period}</td>
              <td>{o.value_status === 'value' ? (o.value_code ?? (o.value_number != null ? `${Number(o.value_number)}${o.value_currency ? ' ' + o.value_currency : ''}` : o.value_date ?? o.value_text)) : VALUE_STATE[o.value_status]}</td>
              <td class="muted" style="font-size:12.5px">{o.source_url ? <a href={o.source_url} rel="noopener noreferrer" target="_blank">{o.source_title ?? 'source'}</a> : '—'}{(o.evidence_refs ?? []).length ? ` · ${o.evidence_refs.length} published records` : ''}{o.decision_note ? <div>{o.decision_note}</div> : null}{o.recheck_reason ? <div><strong>{o.recheck_reason}</strong></div> : null}
                {(o.evidence_refs ?? []).length > 0 && <details><summary>Records</summary><ul>{o.evidence_refs.slice(0, 30).map((r) => <li>{r.title}{r.official_url ? <> · <a href={r.official_url} rel="noopener noreferrer" target="_blank">official</a></> : null}{r.entries_held != null ? ` · ${r.entries_held} entries` : ''}</li>)}</ul></details>}</td>
              <td><Pill map={OBS} s={o.review_state} /><div class="muted" style="font-size:12.5px">{o.origin === 'person' ? 'by a person' : o.origin.slice(8)}</div></td>
              <td>{o.review_state === 'proposed' && <div class="row"><Button size="sm" variant="primary" onClick={() => decide(o, 'confirm')}>Confirm</Button><Button size="sm" onClick={() => decide(o, 'reject')}>Reject</Button></div>}</td></tr>)}</tbody></table></div>}
      </div>
    </div>
  );
}

function Approval({ nav, item }) {
  const { data, loading, reload } = useLoad('/governance/approval');
  const [open, setOpen] = useState(item ? decodeURIComponent(item) : null);
  const [ref, setRef] = useState('');
  const [note, setNote] = useState('');
  const { data: one } = useLoad(open ? `/governance/approval/indicators/${encodeURIComponent(open)}` : null);
  if (loading && !data) return <div class="card"><Loading rows={6} /></div>;
  if (!data) return <div class="card"><Empty title="Could not load the codebook" /></div>;
  const decide = async (decision) => {
    const r = await api('POST', `/governance/approval/indicators/${open}`, { decision, methodology_ref: ref, note, version: one?.indicator?.version });
    if (!r.ok) return toast(msg(r), 'bad');
    toast(decision === 'approve' ? 'Approved. Your name, the date and the methodology reference are recorded.' : 'Withdrawn.'); setOpen(null); setNote(''); reload();
  };
  const row = (i) => <tr class="click" onClick={() => setOpen(i.id)}><td><strong>{i.name}</strong><div class="muted" style="font-size:12.5px">{i.id} · version {i.version}</div></td><td>{i.dimension_label}</td><td>{LAYER[i.layer]}</td><td><Pill map={STATUS} s={i.status} /></td></tr>;
  return (
    <div class="stack">
      <PageHeader title="Researcher approval" sub={`Approve each indicator version you have read, with the methodology reference it rests on; your name and the date are recorded. Only approved indicators show values publicly. ${NOTE}`} />
      {nav('approval')}
      {open && one && <div class="card card__pad stack">
        <h2 style="font-size:17px">{one.indicator.name} <span class="muted">({one.indicator.id}, version {one.indicator.version})</span></h2>
        <Entry i={one.indicator} />
        {one.indicator.status === 'draft' && <><Field label="Methodology reference (required)" hint="The protocol, paper or decision this definition rests on."><input class="input" value={ref} onInput={(e) => setRef(e.currentTarget.value)} /></Field>
          <Field label="Note (optional)"><input class="input" value={note} onInput={(e) => setNote(e.currentTarget.value)} /></Field></>}
        <div class="row">{one.indicator.status === 'draft' && <Button variant="primary" onClick={() => decide('approve')}>Approve this version</Button>}
          {one.indicator.status !== 'withdrawn' && <Button onClick={() => { if (!ref) return toast('The methodology reference (or the reason) is required.', 'bad'); decide('withdraw'); }}>Withdraw</Button>}<Button onClick={() => setOpen(null)}>Close</Button></div>
      </div>}
      <div class="card"><div class="card__pad"><strong>Awaiting your decision ({data.awaiting.length})</strong></div>
        {data.awaiting.length ? <div class="table-wrap"><table class="t"><tbody>{data.awaiting.map(row)}</tbody></table></div> : <Empty title="Nothing waiting" />}</div>
      <div class="card"><div class="card__pad"><strong>Approved ({data.approved.length})</strong></div>
        {data.approved.length ? <div class="table-wrap"><table class="t"><tbody>{data.approved.map(row)}</tbody></table></div> : <Empty title="No indicator approved yet" />}</div>
      <div class="notice notice--info"><Icon name="info" size={18} /><span>Scoring methodologies: {data.methodologies.length} recorded, {data.scoring.approved_methodologies} approved. {data.scoring.note}</span></div>
    </div>
  );
}
