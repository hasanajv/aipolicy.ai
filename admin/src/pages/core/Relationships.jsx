// Relationships (M5.1): one review list for the typed relationships of every dataset — the links the observatories,
// duplicate review, research outputs and Law & Standards already record, and those this layer proposes by fixed rules
// (no AI) or a person enters. Nothing is confirmed automatically: a person confirms or rejects each proposal with a
// reason. Low-risk rule-based proposals (a structured field of an official register, the record an observatory record
// was created from) can be decided in a batch, up to the limit set in the configuration centre. Links that belong to
// another screen (duplicate review, the Law & Standards editor) are listed here and decided there.
//
// Canonical systems (M2.8): Algorithm Register entries a person confirmed describe one system, grouped under a stable id;
// each entry is shown exactly as its official register publishes it. Admin only until the public wording is approved.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Dialog, Field, Icon, Pager, toast, errText, fmtDateTime } from '../../ui.jsx';
import { Select, num } from '../intel/common.jsx';

const STATUS = { proposed: 'Proposed', confirmed: 'Confirmed', rejected: 'Rejected' };
const ORIGIN = { rel_relationships: 'Relationship layer', obs_links: 'Observatory link', dd_links: 'Duplicate review', research_output_links: 'Research output link', intel_relationships: 'Law & Standards relationship', intel_record_institutions: 'Law & Standards institution' };
const TYPE = { im_cases: 'Incident Map case', intel_records: 'Law & Standards record', intel_institutions: 'Law & Standards institution', algo_systems: 'Register entry', obs_records: 'Observatory record', research_outputs: 'Research output', ent_entities: 'Entity' };
const tone = (s) => (s === 'confirmed' ? 'ok' : s === 'proposed' ? 'work' : 'off');
const show = (v) => (v == null || v === '' ? '—' : Array.isArray(v) ? v.join('; ') : String(v));
const enc = encodeURIComponent;

export default function Relationships({ id }) {
  return id ? <RelDetail key={id} id={id} /> : <RelList />;
}

function End({ e }) {
  if (!e) return <span class="muted">—</span>;
  return <><a href={e.link || undefined} onClick={(x) => x.stopPropagation()}><strong>{e.title}</strong></a>
    <div class="muted" style="font-size:12px">{TYPE[e.type] ?? e.type} · {e.id}{e.country ? ` · ${e.country}` : ''}{e.state ? ` · ${e.state}` : ''}{e.exists ? '' : ' · not found'}</div></>;
}

function RelList() {
  const [f, setF] = useState({ status: '', origin: '', relation: '', basis: '', risk: '', type: '', page: 1 });
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v !== '' && v !== 1)).toString();
  const { data: d, loading, reload } = useLoad(`/relationships${qs ? `?${qs}` : ''}`);
  const { data: s } = useLoad('/relationships/summary');
  const [sel, setSel] = useState([]);
  const [dlg, setDlg] = useState(null);
  const [busy, setBusy] = useState(false);
  const limit = s?.batch_limit ?? 25;
  const toggle = (k) => setSel(sel.includes(k) ? sel.filter((x) => x !== k) : sel.length >= limit ? (toast(`At most ${limit} at once`, 'bad'), sel) : [...sel, k]);
  const run = async () => {
    setBusy(true); const r = await api('POST', '/relationships/rules/run', {}); setBusy(false);
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    toast(Object.entries(r.data.rules).map(([k, v]) => `${k}: ${num(v.created)} new`).join(' · ')); reload();
  };
  const open = {};
  for (const c of s?.counts ?? []) if (c.status === 'proposed' && !c.gone) open[c.relation] = (open[c.relation] ?? 0) + c.n;
  return (
    <div class="stack">
      <PageHeader title="Links between records" sub="Typed relationships between records of every dataset, each with its evidence and its basis (a fixed rule or a person). Proposals wait for a person: nothing is confirmed automatically, and being mentioned together is not a relationship. Only confirmed relationships between public records can appear on public pages."
        actions={<Button loading={busy} onClick={run}><Icon name="refresh" size={15} />Run the rules now</Button>} />
      {s && <section class="card card__pad"><dl class="kv">
        <div><dt>Open proposals</dt><dd>{Object.keys(open).length ? Object.entries(open).map(([k, n]) => `${k}: ${num(n)}`).join(' · ') : 'none'}</dd></div>
        <div><dt>Batch decisions</dt><dd>Low-risk rule-based proposals only, at most {limit} at once (Configuration → Largest batch decision).</dd></div>
      </dl></section>}
      <div class="toolbar" style="margin:0; flex-wrap:wrap">
        <Select label="Status" value={f.status} onChange={(x) => setF({ ...f, status: x, page: 1 })} all="Proposed" options={{ confirmed: 'Confirmed', rejected: 'Rejected', all: 'All' }} />
        <Select label="Kind of link" value={f.origin} onChange={(x) => setF({ ...f, origin: x, page: 1 })} options={ORIGIN} />
        <Select label="Relation" value={f.relation} onChange={(x) => setF({ ...f, relation: x, page: 1 })} options={Object.fromEntries((s?.types ?? []).map((t) => [t.code, `${t.code}${t.in_brief ? '' : ` (${t.family ?? 'identity'})`}`]))} />
        <Select label="Basis" value={f.basis} onChange={(x) => setF({ ...f, basis: x, page: 1 })} options={{ rule: 'Rule', person: 'Person' }} />
        <Select label="Risk" value={f.risk} onChange={(x) => setF({ ...f, risk: x, page: 1 })} options={{ low: 'Low (batch allowed)', standard: 'Standard' }} />
        <Select label="Record type" value={f.type} onChange={(x) => setF({ ...f, type: x, page: 1 })} options={TYPE} />
      </div>
      {sel.length > 0 && <div class="card card__pad row" style="gap:8px; flex-wrap:wrap; align-items:center">
        <strong>{sel.length} selected</strong>
        <Button variant="primary" onClick={() => setDlg('confirm')}>Confirm selected…</Button>
        <Button onClick={() => setDlg('reject')}>Reject selected…</Button>
        <Button variant="ghost" onClick={() => setSel([])}>Clear</Button>
      </div>}
      <div class="card">
        {loading && !d ? <Loading /> : !d?.items.length ? <Empty icon="check" title="Nothing to review" text="Proposals appear when a rule or a person proposes a relationship." /> : <>
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Relationships"><table class="t"><thead><tr><th><span class="sr">Select</span></th><th>From</th><th>Relation</th><th>To</th><th>Basis</th><th>Status</th></tr></thead>
            <tbody>{d.items.map((r) => <tr class="click" onClick={() => { location.hash = `#/relationships/${enc(r.key)}`; }}>
              <td onClick={(e) => e.stopPropagation()}>{r.batchable ? <input type="checkbox" aria-label="Select for a batch decision" checked={sel.includes(r.key)} onChange={() => toggle(r.key)} /> : null}</td>
              <td style="max-width:300px"><End e={r.from} /></td>
              <td style="font-size:13px"><strong>{r.label}</strong><div class="muted" style="font-size:12px">{r.relation}{r.native_relation !== r.relation ? ` (as recorded: ${r.native_relation})` : ''}</div></td>
              <td style="max-width:300px"><End e={r.to} /></td>
              <td style="font-size:12.5px">{r.basis === 'rule' ? 'Rule' : 'Person'}<div class="muted">{r.basis_detail}{r.risk === 'low' ? ' · low risk' : ''}</div><div class="muted">{ORIGIN[r.origin] ?? r.origin}</div></td>
              <td><span class={`pill pill--${tone(r.status)}`}>{STATUS[r.status] ?? r.status}</span>{r.decided_in ? <div class="muted" style="font-size:12px">decided in {r.decided_in}</div> : null}</td>
            </tr>)}</tbody></table></div>
          <Pager page={d.page} total={d.total} pageSize={d.pageSize} onPage={(x) => setF({ ...f, page: x })} />
        </>}
      </div>
      {dlg && <BatchDialog kind={dlg} keys={sel} onClose={() => setDlg(null)} onDone={() => { setSel([]); reload(); }} />}
    </div>
  );
}

function BatchDialog({ kind, keys, onClose, onDone }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true); const r = await api('POST', '/relationships/batch', { keys, decision: kind, reason: reason.trim() }); setBusy(false);
    if (!r.ok) return toast(r.data?.refused ? `Nothing was decided: ${r.data.refused.map((x) => `${x.key} (${x.why})`).join('; ')}` : r.data?.message ?? errText(r), 'bad');
    toast(`${r.data.decided} decided`); onClose(); onDone();
  };
  return (
    <Dialog open onClose={onClose} title={kind === 'confirm' ? `Confirm ${keys.length} relationships` : `Reject ${keys.length} relationships`} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} disabled={reason.trim().length < 3} onClick={go}>{kind === 'confirm' ? 'Confirm all' : 'Reject all'}</Button></>}>
      <p style="font-size:13.5px; margin-top:0">Only low-risk rule-based proposals can be decided together. If one of them cannot, nothing is decided.</p>
      <Field label="Reason" hint="Kept with every decision of the batch and in the activity log."><textarea class="textarea" value={reason} onInput={(e) => setReason(e.currentTarget.value)} maxLength={2000} /></Field>
    </Dialog>
  );
}

function Facts({ e }) {
  if (!e) return null;
  const entries = Object.entries(e.facts ?? {}).filter(([, v]) => v != null && v !== '');
  return <dl class="kv" style="font-size:13px">
    <div><dt>Record</dt><dd><End e={e} /></dd></div>
    <div><dt>Public</dt><dd>{e.public ? 'yes' : 'no'}</dd></div>
    {entries.map(([k, v]) => <div><dt>{k.replace(/_/g, ' ')}</dt><dd style="word-break:break-word">{show(v)}</dd></div>)}
  </dl>;
}

function Evidence({ items }) {
  if (!items.length) return <p class="muted" style="font-size:13px; margin:0">No evidence recorded on this side.</p>;
  return <ul style="margin:0; padding-left:18px; font-size:13px">{items.map((x) => <li style="margin-bottom:6px">
    <strong>{x.what}</strong>{x.title ? ` · ${x.title}` : ''}{x.location ? <span class="muted"> · {x.location}</span> : null}
    {x.url ? <div style="word-break:break-all"><a href={x.url} target="_blank" rel="noopener noreferrer">{x.url}</a></div> : null}
    {x.quotation ? <blockquote style="margin:4px 0; padding-left:8px; border-left:3px solid var(--line, #ccc)">“{x.quotation}”</blockquote> : null}
  </li>)}</ul>;
}

function RelDetail({ id }) {
  const { data: d, loading, reload } = useLoad(`/relationships/${enc(id)}`);
  const [dlg, setDlg] = useState(null);
  if (loading && !d) return <div class="card"><Loading /></div>;
  if (!d) return <Empty title="Not found" text="This relationship does not exist, or one of its records is in an area you do not work on." />;
  const r = d.relationship;
  const side = (s) => d.evidence.filter((x) => x.side === s);
  return (
    <div class="stack">
      <PageHeader back={{ href: '#/relationships', label: 'Links between records' }} title={`${r.label} · ${r.relation}`} sub={<><span class={`pill pill--${tone(r.status)}`}>{STATUS[r.status]}</span> · {ORIGIN[r.origin] ?? r.origin} · basis: {r.basis === 'rule' ? `rule (${r.basis_detail})` : 'person'}{r.risk === 'low' ? ' · low risk' : ''}{r.decided_by ? ` · decided by ${r.decided_by}${r.decided_at ? ` ${fmtDateTime(r.decided_at)}` : ''}${r.decision_reason ? `: ${r.decision_reason}` : ''}` : ''}</>}
        actions={r.decided_in ? <span class="muted" style="font-size:13px">Decided in {r.decided_in}</span>
          : r.status === 'proposed' ? <div class="row" style="gap:6px"><Button variant="primary" disabled={r.gone} onClick={() => setDlg('confirm')}>Confirm…</Button><Button onClick={() => setDlg('reject')}>Reject…</Button></div>
          : <Button variant="ghost" onClick={() => setDlg('reopen')}>Reopen</Button>} />
      {r.gone && <div class="card card__pad"><strong>The rule no longer proposes this relationship</strong> (its source changed). It is kept for the record and cannot be confirmed.</div>}
      <section class="card card__pad">
        <h2 class="nr-h">Evidence of the relationship</h2>
        <Evidence items={side('relationship')} />
        {r.note ? <p style="font-size:13px; margin:8px 0 0">Note: {r.note}</p> : null}
      </section>
      <div class="grid2" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(280px, 1fr)); gap:12px">
        {[['from', d.from, r.directed ? 'From' : 'Record A'], ['to', d.to, r.directed ? 'To' : 'Record B']].map(([k, e, label]) => <section class="card card__pad">
          <h2 class="nr-h">{label}</h2><Facts e={e} />
          <h3 style="font-size:13.5px; margin:10px 0 4px">Its sources</h3><Evidence items={side(k)} />
        </section>)}
      </div>
      {d.decisions.length > 0 && <section class="card card__pad"><h2 class="nr-h">Decisions</h2>
        <ul style="margin:0; padding-left:18px; font-size:13px">{d.decisions.map((x) => <li>{fmtDateTime(x.decided_at)} · {x.decided_by}: <strong>{x.decision}</strong>{x.batch_id ? ' (batch)' : ''} — {x.reason}</li>)}</ul></section>}
      {dlg && <DecideDialog kind={dlg} relKey={r.key} onClose={() => setDlg(null)} onDone={reload} />}
    </div>
  );
}

function DecideDialog({ kind, relKey, onClose, onDone }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const T = { confirm: 'Confirm this relationship', reject: 'Reject this relationship', reopen: 'Reopen (back to proposed)' };
  const go = async () => {
    setBusy(true); const r = await api('POST', `/relationships/${enc(relKey)}/decide`, { decision: kind, reason: reason.trim() }); setBusy(false);
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    toast('Recorded'); onClose(); onDone();
  };
  return (
    <Dialog open onClose={onClose} title={T[kind]} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} disabled={reason.trim().length < 3} onClick={go}>Confirm</Button></>}>
      <Field label="Reason" hint="Kept with the decision and in the activity log."><textarea class="textarea" value={reason} onInput={(e) => setReason(e.currentTarget.value)} maxLength={2000} /></Field>
    </Dialog>
  );
}

// ------------------------------------------------------------------ canonical Register systems (M2.8)

export function RegisterSystems({ id }) {
  return id ? <SystemDetail key={id} id={id} /> : <SystemList />;
}

function SystemList() {
  const [f, setF] = useState({ status: '', q: '', page: 1 });
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v !== '' && v !== 1)).toString();
  const { data: d, loading } = useLoad(`/register-systems${qs ? `?${qs}` : ''}`);
  return (
    <div class="stack">
      <PageHeader back={{ href: '#/hub/register', label: 'Algorithm Register' }} title="Canonical systems" sub="Algorithm Register entries that a person confirmed describe one system (in duplicate review, or as a confirmed “same system” relationship), grouped under a stable id. Every entry stays exactly as its official register publishes it. Internal only: the public wording is not approved yet." />
      <div class="toolbar" style="margin:0; flex-wrap:wrap">
        <Select label="Status" value={f.status} onChange={(x) => setF({ ...f, status: x, page: 1 })} all="Active" options={{ merged: 'Merged into another', dissolved: 'Dissolved', all: 'All' }} />
        <input class="input" placeholder="Name, entry or system id" value={f.q} onInput={(e) => setF({ ...f, q: e.currentTarget.value, page: 1 })} style="max-width:260px" />
      </div>
      <div class="card">
        {loading && !d ? <Loading /> : !d?.items.length ? <Empty icon="check" title="No canonical system yet" text="A system is formed when a person confirms that two Register entries describe the same system." /> : <>
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Canonical systems"><table class="t"><thead><tr><th>System</th><th>Entries</th><th>Sources</th><th>Jurisdictions</th><th>Status</th></tr></thead>
            <tbody>{d.items.map((s) => <tr class="click" onClick={() => { location.hash = `#/register-systems/${s.id}`; }}>
              <td><a href={`#/register-systems/${s.id}`}><strong>{s.anchor_name ?? s.anchor_entry}</strong></a><div class="muted" style="font-size:12px">{s.id}</div></td>
              <td>{num(s.entries)}</td><td style="font-size:13px">{s.sources.join(', ')}</td><td style="font-size:13px">{s.jurisdictions.join(', ')}</td>
              <td><span class={`pill pill--${s.status === 'active' ? 'ok' : 'off'}`}>{s.status}</span>{s.merged_into ? <div class="muted" style="font-size:12px">→ {s.merged_into}</div> : null}</td>
            </tr>)}</tbody></table></div>
          <Pager page={d.page} total={d.total} pageSize={d.pageSize} onPage={(x) => setF({ ...f, page: x })} />
        </>}
      </div>
    </div>
  );
}

function SystemDetail({ id }) {
  const { data: d, loading } = useLoad(`/register-systems/${enc(id)}`);
  if (loading && !d) return <div class="card"><Loading /></div>;
  if (!d) return <Empty title="Not found" text="There is no canonical system with this id." />;
  if (d.moved_to) { location.replace(`#/register-systems/${d.moved_to}`); return null; }
  const s = d.system;
  const FIELDS = [['source_id', 'Source'], ['source_record_id', 'Id in the source'], ['name_original', 'Name (as published)'], ['name_en', 'Name in English'], ['public_body', 'Public body'], ['jurisdiction', 'Jurisdiction'], ['level', 'Level'], ['status', 'Status'], ['start_date', 'Start'], ['developer', 'Developer'], ['entry_url', 'Entry address'], ['retrieved_at', 'Retrieved']];
  return (
    <div class="stack">
      <PageHeader back={{ href: '#/register-systems', label: 'Canonical systems' }} title={`Canonical system ${s.id}`} sub={<><span class={`pill pill--${s.status === 'active' ? 'ok' : 'off'}`}>{s.status}</span> · formed {fmtDateTime(s.created_at)} · {d.entries.length} entries</>} />
      <p class="muted" style="margin:0; font-size:13px">{d.note}</p>
      <section class="card">
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Entries side by side"><table class="t">
          <thead><tr><th>Field</th>{d.entries.map((e) => <th>{e.id}{e.hidden_at ? ' (hidden)' : ''}{e.withdrawn_at ? ' (withdrawn by its source)' : ''}</th>)}</tr></thead>
          <tbody>{FIELDS.map(([k, label]) => <tr><td style="font-size:13px; white-space:nowrap">{label}</td>{d.entries.map((e) => <td style="font-size:12.5px; max-width:320px; word-break:break-word">{k === 'entry_url' && e[k] ? <a href={e[k]} target="_blank" rel="noopener noreferrer">{e[k]}</a> : show(e[k])}</td>)}</tr>)}</tbody>
        </table></div>
      </section>
      <section class="card card__pad"><h2 class="nr-h">Confirmed links that join these entries</h2>
        <ul style="margin:0; padding-left:18px; font-size:13px">{d.links.map((l) => <li>{l.from_id} = {l.to_id} · {ORIGIN[l.origin] ?? l.origin} · {l.decided_by ?? 'not recorded'}{l.decided_at ? ` ${fmtDateTime(l.decided_at)}` : ''}{l.decision_reason ? ` — ${l.decision_reason}` : ''}</li>)}</ul></section>
      <section class="card card__pad"><h2 class="nr-h">History</h2>
        <ul style="margin:0; padding-left:18px; font-size:13px">{d.history.map((h) => <li>{fmtDateTime(h.at)} · {h.event.replace(/_/g, ' ')}{h.entry_id ? ` ${h.entry_id}` : ''}{h.other_id ? ` (${h.other_id})` : ''} · {h.by}</li>)}</ul></section>
    </div>
  );
}
