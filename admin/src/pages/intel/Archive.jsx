// Intelligence Hub → Data & Verification Archive: every file a monthly run or an administrator stored, with its
// dataset version, checksum and state on disk. Files are downloaded through the signed-in admin API only.
// Restoring an earlier version of the whole database is done from database backups, not from this page; a single
// record is restored from its version history under Records.
import { useState } from 'preact/hooks';
import { api, useLoad, saveBlob, PageHeader, Loading, Empty, Button, Icon, Dialog, toast, errText, fmtDateTime } from '../../ui.jsx';
import { Select, num } from './common.jsx';

const KIND = { workbook: 'Excel workbook', csv: 'CSV table', verification_report: 'Verification report', monthly_report: 'Monthly report', source_check_report: 'Source check report', run_log: 'Run log',
  protocol: 'Protocol (coding specification)', codebook: 'Codebook', original_dataset: 'Original dataset' };
const FILE = { ok: ['ok', 'On disk, checksum matches'], missing: ['bad', 'File missing'], changed: ['bad', 'File changed since it was recorded'] };
const size = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : b >= 1024 ? `${Math.round(b / 1024)} KB` : `${b} B`);
const coverage = (c) => (c?.denominator != null ? `${num(c.verified ?? 0)} of ${num(c.denominator)} verified · ${num(c.not_yet_verified ?? 0)} not yet verified` : '—');

export default function Archive() {
  const [f, setF] = useState({ kind: '', period: '' });
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
  const { data, loading, reload } = useLoad(`/intel/monthly/archive${qs ? `?${qs}` : ''}`);
  const [view, setView] = useState(null);
  const [cmp, setCmp] = useState({ a: '', b: '', result: null, busy: false });
  const [busy, setBusy] = useState('');

  const download = async (a) => {
    setBusy(a.id);
    const r = await api('GET', `/intel/monthly/archive/${a.id}/download`, undefined, { file: true });
    setBusy('');
    if (!r.ok || !r.blob) return toast(r.data?.message || errText(r), 'bad');
    saveBlob({ blob: r.blob, name: r.name || a.filename });
  };
  const open = async (a) => { const r = await api('GET', `/intel/monthly/archive/${a.id}/text`); if (!r.ok) return toast(errText(r), 'bad'); setView(r.data); };
  const compare = async () => {
    setCmp({ ...cmp, busy: true });
    const r = await api('GET', `/intel/monthly/compare?a=${cmp.a}&b=${cmp.b}`);
    if (!r.ok) { setCmp({ ...cmp, busy: false, result: null }); return toast(r.data?.message || errText(r), 'bad'); }
    setCmp({ ...cmp, busy: false, result: r.data });
  };
  const runs = (data?.runs ?? []).filter((r) => r.has_snapshot);
  const periods = Object.fromEntries([...new Set((data?.runs ?? []).map((r) => r.period))].map((p) => [p, p]));
  const List = ({ title, rows, total }) => <div><h3 style="font-size:14px; margin:12px 0 6px">{title} ({num(total)})</h3>
    {rows.length ? <ul style="margin:0; padding-left:18px; font-size:13px">{rows.slice(0, 25).map((r) => <li>{r.country ?? 'INT'} · {r.title}{r.type ? <span class="muted"> ({r.type})</span> : null}</li>)}{total > 25 && <li class="muted">… and {num(total - 25)} more</li>}</ul> : <p class="muted" style="margin:0; font-size:13px">None.</p>}</div>;

  return (
    <div class="stack">
      <PageHeader title="Data & Verification Archive" sub="Every monthly run stores its workbooks, CSV tables, report and log here, next to the original research dataset, its protocol and its codebook. Internal files hold candidates awaiting verification and are never offered publicly."
        actions={<Button onClick={reload}><Icon name="refresh" size={15} />Refresh</Button>} />

      <div class="toolbar" style="margin:0">
        <Select label="Kind" value={f.kind} onChange={(v) => setF({ ...f, kind: v })} options={KIND} />
        <Select label="Monthly run" value={f.period} onChange={(v) => setF({ ...f, period: v })} options={periods} />
      </div>
      <div class="card">
        {loading && !data ? <Loading /> : !data?.items.length ? <Empty icon="list" title="No files yet" text="Files appear when a monthly run finishes, or when you generate a report or Excel file on the Monthly run page." /> :
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Archived files">
            <table class="t"><thead><tr><th>File</th><th>Dataset version</th><th>Generated</th><th>Monthly run</th><th>Records</th><th>Verification coverage</th><th>Status</th><th><span class="sr">Actions</span></th></tr></thead>
              <tbody>{data.items.map((a) => <tr>
                <td style="max-width:340px"><strong>{a.filename}</strong><div class="muted" style="font-size:12px">{KIND[a.kind] ?? a.kind} · {size(a.bytes)} · {a.title}</div></td>
                <td>{a.dataset_version ?? '—'}</td>
                <td class="muted">{fmtDateTime(a.created_at)}<div style="font-size:12px">{a.created_by}</div></td>
                <td>{a.period ?? '—'}{a.run_status && <div class="muted" style="font-size:12px">{a.run_status}</div>}</td>
                <td>{num(a.records)}</td>
                <td style="font-size:12.5px">{coverage(a.coverage)}</td>
                <td><span class={`pill pill--${a.internal ? 'off' : 'ok'}`}>{a.internal ? 'Internal' : 'Public'}</span><div style="margin-top:4px"><span class={`pill pill--${FILE[a.status]?.[0] ?? 'off'}`} title={`SHA-256 ${a.sha256}`}>{FILE[a.status]?.[1] ?? a.status}</span></div></td>
                <td><div class="row" style="gap:6px; flex-wrap:nowrap">
                  {/\.(md|json|csv|txt)$/i.test(a.filename) && a.status === 'ok' && <Button size="sm" variant="ghost" onClick={() => open(a)}>View</Button>}
                  <Button size="sm" disabled={a.status === 'missing'} loading={busy === a.id} onClick={() => download(a)}><Icon name="download" size={14} />Download</Button>
                </div></td>
              </tr>)}</tbody></table>
          </div>}
      </div>

      <section class="card"><div class="card__head"><h2>Compare two monthly versions</h2></div>
        <div class="card__pad stack" style="gap:12px">
          <p class="muted" style="margin:0; font-size:13.5px">Counts the rows that were added, changed or removed between two runs. It compares the database ids and content checksums that were recorded when each run’s internal workbook was written; no file is opened.</p>
          {runs.length < 2 ? <p class="muted" style="margin:0; font-size:13px">Two finished monthly runs are needed. There {runs.length === 1 ? 'is one' : 'are none'} so far.</p> :
            <div class="row" style="align-items:flex-end">
              <Select label="Earlier version" value={cmp.a} onChange={(v) => setCmp({ ...cmp, a: v, result: null })} options={Object.fromEntries(runs.map((r) => [r.id, `${r.period} (${r.dataset_version ?? r.status})`]))} all="Choose…" />
              <Select label="Later version" value={cmp.b} onChange={(v) => setCmp({ ...cmp, b: v, result: null })} options={Object.fromEntries(runs.map((r) => [r.id, `${r.period} (${r.dataset_version ?? r.status})`]))} all="Choose…" />
              <Button variant="primary" disabled={!cmp.a || !cmp.b || cmp.a === cmp.b} loading={cmp.busy} onClick={compare}>Compare</Button>
            </div>}
          {cmp.result && <div>
            <div class="grid grid--4">
              {[['Added', cmp.result.counts.added], ['Changed', cmp.result.counts.changed], ['Removed', cmp.result.counts.removed], ['Unchanged', cmp.result.counts.unchanged]].map(([l, v]) => <div class="card card__pad stat"><span>{l}</span><strong>{num(v)}</strong></div>)}
            </div>
            <p class="muted" style="font-size:12.5px">{cmp.result.a.period}: {num(cmp.result.a.total)} rows · {cmp.result.b.period}: {num(cmp.result.b.total)} rows. {cmp.result.note}</p>
            <List title="Added" rows={cmp.result.added} total={cmp.result.counts.added} /><List title="Changed" rows={cmp.result.changed} total={cmp.result.counts.changed} /><List title="Removed" rows={cmp.result.removed} total={cmp.result.counts.removed} />
          </div>}
        </div></section>

      <section class="card"><div class="card__head"><h2>Restoring an earlier version</h2></div>
        <div class="card__pad stack" style="gap:8px">
          <p style="margin:0; font-size:13.5px">This page does not overwrite the database. To go back to an earlier state of the whole database, restore a database backup (the steps are in <code>docs/HUB-MONTHLY.md</code>). The archived files show what the database held at the end of each run; they are a record, not a restore point.</p>
          <p style="margin:0; font-size:13.5px">To bring back an earlier version of one record, open it under <a href="#/hub/records">Records</a> and use its version history: the restore is itself recorded as a new version.</p>
        </div></section>

      <Dialog open={!!view} wide title={view?.title} onClose={() => setView(null)} footer={<Button onClick={() => setView(null)}>Close</Button>}>
        {view && <><p class="muted" style="margin-top:0; font-size:12.5px">{view.filename}{view.truncated ? ' · showing the first 400 KB; download the file for the rest' : ''}</p>
          <pre style="white-space:pre-wrap; word-break:break-word; font-size:12.5px; max-height:60vh; overflow:auto; margin:0">{view.text}</pre></>}
      </Dialog>
    </div>
  );
}
