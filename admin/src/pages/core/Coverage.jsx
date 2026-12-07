// Sources & datasets → Coverage (M4.11, administrators only): the coverage matrix (rows jurisdictions, columns datasets)
// with drill-down, and the per-dataset population report of the brief (§27), exportable as CSV or Excel. Every figure
// comes from the daily coverage run over the platform's own tables; nothing is estimated. A jurisdiction without a record
// reads "no records collected yet" — never "no activity". Internal view: there is no public coverage page.
// Datasets show under the names of the 8 databases and 4 observatories, in that order (Phase 1, 7 Dec 2026; grouping.js);
// a part of a merged database reads "<database>: <part>". The ids, figures and exports are unchanged.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Dialog, Field, Search, useDebounced, toast, errText, saveBlob, fmtDate, fmtDateTime } from '../../ui.jsx';
import { Select, num } from '../intel/common.jsx';
import { regroup, newName } from '../../grouping.js';

const KIND = { country: 'Countries', supranational: 'Supranational (EU)', international: 'International', subnational: 'Sub-national units in the data', unrecorded: 'Records without a jurisdiction' };
const SHOW = { with_records: 'With records', no_records: 'No records collected yet', no_primary: 'Without primary-source coverage' };
const DIM = { source_accessibility: 'Source retrieved', source_authority: 'Official primary source', retrieval: 'Retrieved and read', claim_support: 'Claims supported', completeness: 'Complete',
  classification_confidence: 'Classification stated by source or confirmed', human_review: 'Reviewed individually by a person', current_status: 'Current status confirmed' };
const NA = <span class="muted" title="This dataset has no such stage">n/a</span>;
const n = (v) => (v == null ? NA : num(v));

/** One matrix cell: records collected (published), sources registered; the primary-source flag as a word, not a colour. */
function CellView({ c, onOpen }) {
  if (!c) return <td class="muted">—</td>;
  const recs = c.suppressed ? <span title={c.label}>withheld</span> : (c.records ?? 0) === 0 ? <span class="muted" title="no records collected yet">no records yet</span> : <strong>{num(c.records)}</strong>;
  return (
    <td style="white-space:nowrap; font-size:12.5px">
      <button type="button" class="linkish" onClick={onOpen} aria-label="Open this cell" style="text-align:left">
        {recs}{c.published > 0 && <span class="muted"> · {num(c.published)} pub.</span>}
        <div class="muted" style="font-size:11.5px">{num(c.sources)} src{c.official ? ` (${num(c.official)} off.)` : ''}{c.primary ? ' · primary' : ''}</div>
      </button>
    </td>
  );
}

export default function Coverage() {
  const [tab, setTab] = useState('report');
  const [busy, setBusy] = useState(false);
  const run = async () => { setBusy(true); const r = await api('POST', '/coverage/run'); setBusy(false); if (!r.ok) return toast(errText(r), 'bad'); toast(`Coverage computed (${num(r.data.cells)} cells)`); location.reload(); };
  const download = async (path) => { const r = await api('GET', path, undefined, { file: true }); if (!r.ok) return toast(errText(r), 'bad'); saveBlob(r); toast('Downloaded and recorded in the activity log'); };
  return (
    <div class="stack">
      <PageHeader title="Coverage" sub="What the platform holds per jurisdiction and dataset: sources identified, registered and collected; records collected, extracted, valid, verified, published and awaiting review. Computed every night from the platform's own tables. “No records collected yet” is not evidence that nothing happened."
        actions={<><Button loading={busy} onClick={run}><Icon name="refresh" size={15} />Compute now</Button>
          <Button variant="ghost" onClick={() => download('/coverage/export.xlsx')}><Icon name="download" size={15} />Excel</Button>
          <Button variant="ghost" onClick={() => download('/coverage/export.csv')}><Icon name="download" size={15} />CSV (report)</Button>
          <Button variant="ghost" onClick={() => download('/coverage/export.csv?part=matrix')}><Icon name="download" size={15} />CSV (matrix)</Button></>} />
      <div class="tabs" role="tablist">
        {[['report', 'Population report'], ['matrix', 'Coverage matrix']].map(([k, l]) => <button type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      {tab === 'report' ? <Report /> : <Matrix />}
    </div>
  );
}

function Report() {
  const { data: raw, loading, reload } = useLoad('/coverage/report');
  const data = raw && { ...raw, datasets: regroup(raw.datasets, raw.datasets?.[0]?.id !== undefined ? 'id' : 'dataset') };
  const [edit, setEdit] = useState(null);
  if (loading && !data) return <div class="card"><Loading /></div>;
  if (!data?.datasets?.length) return <div class="card"><Empty icon="globe" title="No coverage run yet" text="Compute now, or wait for the nightly run (04:50 UTC)." /></div>;
  const rows = [
    ['Sources identified', 'sources_identified', 'registered + suggested and waiting for review'], ['Sources registered', 'sources_registered'], ['of which official', 'sources_official'],
    ['Sources collected', 'sources_collected', 'at least one successful collection attempt in the source registry'], ['…with a success recorded by their collector', 'sources_success_recorded'],
    ['Not collected (paid, terms, robots, login, …)', 'sources_not_collected'], ['of which paid access', 'sources_paid'],
    ['Candidates', 'candidates'], ['Records collected', 'records_collected'], ['Extracted', 'extracted'], ['Passing validation', 'valid', 'no error in the latest data-quality run'],
    ['Verified: reviewed individually by a person', 'verified_human'], ['Published', 'published'], ['Awaiting review', 'awaiting_review'], ['Rejected', 'rejected'], ['Unresolved duplicates', 'unresolved_duplicates'],
    ['Records without a jurisdiction', 'records_without_jurisdiction'], ['Countries covered (records collected)', 'countries_covered'], ['Countries with primary-source coverage', 'countries_with_primary_source_coverage'],
    ['Countries: no records collected yet', 'countries_no_records_yet'], ['Sub-national units with records', 'subnational_units_covered'],
  ];
  return <>
    <p class="muted" style="margin:0; font-size:13px">Report of {data.day} · run {data.run?.id} finished {fmtDateTime(data.run?.finished_at)} ({data.run?.run_by}). “n/a”: the dataset has no such stage.</p>
    <div class="card"><div class="table-wrap" tabIndex={0} role="region" aria-label="Population report per dataset"><table class="t">
      <thead><tr><th>Figure</th>{data.datasets.map((d) => <th title={d.name}>{d.name.replace(/^(AI |Global AI |Anonymous AI )/, '')}{d.status === 'planned' ? ' (planned)' : ''}</th>)}</tr></thead>
      <tbody>{rows.map(([label, key, help]) => <tr><td title={help}>{label}</td>{data.datasets.map((d) => <td>{n(d[key])}</td>)}</tr>)}
        <tr><td>Verified, per dimension</td>{data.datasets.map((d) => <td style="font-size:12px">{Object.keys(d.verified ?? {}).length ? Object.entries(d.verified).map(([k, v]) => <div>{DIM[k] ?? k}: {num(v)}</div>) : <span class="muted">none recorded</span>}</td>)}</tr>
        <tr><td>Last collection</td>{data.datasets.map((d) => <td>{d.last_collection_at ? fmtDate(d.last_collection_at) : <span class="muted">none recorded</span>}</td>)}</tr>
      </tbody></table></div></div>
    <div class="grid grid--2">{data.datasets.map((d) => <section class="card card__pad">{d.place && <div class="muted" style="font-size:12px">{d.place}</div>}<h2 class="nr-h">{d.name}</h2>
      <h3 style="font-size:13px; margin:8px 0 4px">Known gaps (computed)</h3><ul style="margin:0; padding-left:18px; font-size:13px">{d.known_gaps.map((g) => <li>{g}</li>)}</ul>
      <h3 style="font-size:13px; margin:12px 0 4px">Limitations (written by a person)</h3>
      <p style="margin:0; font-size:13px">{d.limitations ?? <span class="muted">None written.</span>}</p>
      <Button size="sm" variant="ghost" onClick={() => setEdit({ jurisdiction: '*', dataset: d.dataset, name: d.name, text: d.limitations ?? '' })}>Edit limitations</Button>
    </section>)}</div>
    <Limitation edit={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />
  </>;
}

function Limitation({ edit, onClose, onSaved }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const key = edit ? `${edit.jurisdiction}|${edit.dataset}` : '';
  const [seen, setSeen] = useState('');
  if (edit && seen !== key) { setSeen(key); setText(edit.text ?? ''); }
  const save = async () => { setBusy(true); const r = await api('PUT', '/coverage/limitations', { jurisdiction: edit.jurisdiction, dataset: edit.dataset, text }); setBusy(false); if (!r.ok) return toast(errText(r), 'bad'); toast(r.data.removed ? 'Note removed' : 'Note saved; it shows in the next run and in the exports'); onSaved(); };
  return <Dialog open={!!edit} title={`Coverage limitations: ${edit?.name ?? ''}`} onClose={onClose} wide footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={save}>Save</Button></>}>
    <Field label="Limitations and known gaps" hint="Free text for the owner and the team (empty removes the note). Internal; not published."><textarea class="input" rows={6} value={text} onInput={(e) => setText(e.currentTarget.value)} /></Field>
  </Dialog>;
}

function Matrix() {
  const [f, setF] = useState({ q: '', kind: '', region: '', show: '', dataset: '' });
  const q = useDebounced(f.q);
  const qs = new URLSearchParams(Object.entries({ ...f, q }).filter(([, v]) => v !== '')).toString();
  const { data: raw, loading } = useLoad(`/coverage${qs ? `?${qs}` : ''}`);
  const data = raw && { ...raw, datasets: regroup(raw.datasets) };
  const [open, setOpen] = useState(null);
  const set = (p) => setF({ ...f, ...p });
  if (loading && !data) return <div class="card"><Loading /></div>;
  if (!data?.run) return <div class="card"><Empty icon="globe" title="No coverage run yet" text="Compute now, or wait for the nightly run." /></div>;
  const cols = f.dataset ? data.datasets.filter((d) => d.id === f.dataset) : data.datasets;
  return <>
    <div class="toolbar" style="margin:0">
      <Search value={f.q} onInput={(v) => set({ q: v })} placeholder="Country or code" />
      <Select label="Rows" value={f.kind} onChange={(v) => set({ kind: v })} options={KIND} all="Countries, EU, international" />
      <Select label="Region" value={f.region} onChange={(v) => set({ region: v })} options={Object.fromEntries(data.regions.map((r) => [r, r]))} />
      <Select label="Dataset" value={f.dataset} onChange={(v) => set({ dataset: v })} options={Object.fromEntries(data.datasets.map((d) => [d.id, d.name]))} />
      <Select label="Show" value={f.show} onChange={(v) => set({ show: v })} options={SHOW} all="All rows" />
    </div>
    <p class="muted" style="margin:0; font-size:13px">{num(data.total)} rows · run {data.run.id}, {fmtDateTime(data.run.finished_at)}. Each cell: records collected (· published), sources registered (official), and “primary” where the jurisdiction has primary-source coverage. Open a cell for every figure and its sources.</p>
    <div class="card"><div class="table-wrap" tabIndex={0} role="region" aria-label="Coverage matrix"><table class="t">
      <thead><tr><th>Jurisdiction</th>{cols.map((d) => <th title={d.name}>{d.short_name || d.name}{d.status === 'planned' ? ' (planned)' : ''}</th>)}</tr></thead>
      <tbody>{data.rows.map((r) => <tr>
        <td><strong>{r.name}</strong><div class="muted" style="font-size:11.5px">{r.code}{r.subnational_units ? ` · ${r.subnational_units} sub-national units` : ''}</div></td>
        {cols.map((d) => <CellView c={r.cells[d.id]} onOpen={() => setOpen({ j: r.code, dataset: d.id })} />)}
      </tr>)}</tbody></table></div></div>
    <CellDialog open={open} onClose={() => setOpen(null)} />
  </>;
}

function CellDialog({ open, onClose }) {
  const { data, loading, reload } = useLoad(open ? `/coverage/cell?j=${encodeURIComponent(open.j)}&dataset=${encodeURIComponent(open.dataset)}` : null);
  const [edit, setEdit] = useState(null);
  const c = data?.cell;
  const own = data?.limitations?.find((l) => l.dataset === open?.dataset);
  return <Dialog open={!!open} wide title={data ? `${data.jurisdiction.name} · ${newName(data.dataset.id, data.dataset.name)}` : 'Coverage'} onClose={onClose}>
    {loading || !data ? <Loading /> : <div class="stack">
      {c?.label && <p class="muted" style="margin:0"><strong>{c.label[0].toUpperCase() + c.label.slice(1)}</strong>{c.label.startsWith('no records') ? ' — this is not evidence that nothing happened.' : ''}</p>}
      {c && <dl class="kv">
        <div><dt>Sources</dt><dd>{num(c.sources_identified)} identified ({num(c.sources_suggested)} suggested) · {num(c.sources_registered)} registered ({num(c.sources_official)} official) · {num(c.sources_collected)} collected · {num(c.sources_not_collected)} not collected ({num(c.sources_paid)} paid)</dd></div>
        <div><dt>Languages</dt><dd>{c.languages?.length ? c.languages.join(', ') : '—'}</dd></div>
        <div><dt>Records</dt><dd>collected {n(c.records_collected)} · candidates {n(c.candidates)} · extracted {n(c.extracted)} · valid {n(c.valid)} · published {n(c.published)} · awaiting review {n(c.awaiting_review)} · rejected {n(c.rejected)} · unresolved duplicates {n(c.unresolved_duplicates)}</dd></div>
        <div><dt>Verified</dt><dd>{Object.keys(c.verified ?? {}).length ? Object.entries(c.verified).map(([k, v]) => `${DIM[k] ?? k}: ${num(v)}`).join(' · ') : 'none recorded'}</dd></div>
        <div><dt>Primary-source coverage</dt><dd>{c.primary_source_coverage ? 'Yes' : 'No'}{c.primary_source_records != null ? ` (${num(c.primary_source_records)} records backed by an official primary source)` : ''}</dd></div>
        <div><dt>Last collection</dt><dd>{c.last_collection_at ? fmtDateTime(c.last_collection_at) : 'none recorded'}</dd></div>
      </dl>}
      <h3 style="font-size:14px; margin:0">Registered sources ({data.sources.length})</h3>
      {data.sources.length ? <ul style="margin:0; padding-left:18px; font-size:13px">{data.sources.map((s) => <li><a href={`#/sources/${encodeURIComponent(s.id)}`}>{s.name}</a> <span class="muted">· {s.official ? 'official' : 'secondary'} · {s.access.replace(/_/g, ' ')} · {s.enabled ? 'on' : 'off'}{s.last_ok_attempt ? ` · collected ${fmtDate(s.last_ok_attempt)}` : ''}</span></li>)}</ul> : <p class="muted" style="margin:0">None registered.</p>}
      {data.suggestions.length > 0 && <><h3 style="font-size:14px; margin:0">Suggested sources waiting for review</h3><ul style="margin:0; padding-left:18px; font-size:13px">{data.suggestions.map((s) => <li><a href={`#/source-suggestions/${s.id}`}>{s.name ?? s.url}</a></li>)}</ul></>}
      {data.subnational_units.length > 0 && <><h3 style="font-size:14px; margin:0">Sub-national units</h3><ul style="margin:0; padding-left:18px; font-size:13px">{data.subnational_units.map((u) => <li>{u.name}: {u.records_collected ? `${num(u.records_collected)} records` : 'no records collected yet'}</li>)}</ul></>}
      <h3 style="font-size:14px; margin:0">Limitations</h3>
      <p style="margin:0; font-size:13px">{own?.text ?? <span class="muted">None written.</span>}</p>
      <div><Button size="sm" variant="ghost" onClick={() => setEdit({ jurisdiction: open.j, dataset: open.dataset, name: `${data.jurisdiction.name} · ${data.dataset.name}`, text: own?.text ?? '' })}>Edit limitations</Button></div>
      <Limitation edit={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />
    </div>}
  </Dialog>;
}
