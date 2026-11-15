import { useState, useEffect } from 'preact/hooks';
import { api, saveBlob, toast, errText, Button, useLoad, PageHeader, Loading, Empty, Pager, Search, StatusPill, Severity, fmtDate, useDebounced, Icon } from '../ui.jsx';

const VIEWS = [
  { id: 'open', label: 'All open' }, { id: 'received', label: 'New' }, { id: 'screening', label: 'Screening' }, { id: 'triage', label: 'Triage' },
  { id: 'in_review', label: 'In review' }, { id: 'verifying', label: 'Verifying' }, { id: 'held', label: 'On hold' },
  { id: 'published', label: 'Published' }, { id: 'merged', label: 'Duplicates' }, { id: 'rejected', label: 'Declined' }, { id: 'all', label: 'Everything' },
];

const STATUS_LABEL = { received: 'New', screening: 'Screening', triage: 'Triage', in_review: 'In review', verifying: 'Verifying', published: 'Published', held: 'On hold', merged: 'Duplicates', rejected: 'Declined' };
function Bars({ title, rows, label = (k) => k, href }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return <div class="card card__pad"><h2 class="nr-h">{title}</h2>{!rows.length ? <p class="muted" style="margin:0">No reports yet.</p> :
    <ul class="nr-bars rp-bars">{rows.map((r) => <li><span title={label(r.k)}>{href ? <a href={href(r.k)}>{label(r.k)}</a> : label(r.k)}</span><i style={`--w:${(r.n / max) * 100}%`} /><b>{r.n}</b></li>)}</ul>}</div>;
}
/** Where reports stand and what they are about. Each bar links to the filtered list. */
function Overview() {
  const { data } = useLoad('/reports/stats');
  if (!data) return null;
  const wk = data.weekly, wmax = Math.max(1, ...wk.map((w) => w.n));
  return <div class="stack" style="margin-bottom:18px">
    <div class="grid grid--4">
      <div class="card card__pad stat"><span>All reports</span><strong>{data.total}</strong></div>
      <div class="card card__pad stat"><span>Open (not yet decided)</span><strong>{data.byStatus.filter((s) => !['published', 'merged', 'rejected'].includes(s.k)).reduce((a, s) => a + s.n, 0)}</strong></div>
      <div class="card card__pad stat"><span>Published</span><strong>{data.byStatus.find((s) => s.k === 'published')?.n ?? 0}</strong></div>
      <div class="card card__pad stat"><span>Days to first action (average)</span><strong>{data.timing?.first_action_days ?? '—'}</strong></div>
    </div>
    <div class="rp-grid">
      <Bars title="By status" rows={data.byStatus} label={(k) => STATUS_LABEL[k] ?? k} href={(k) => `#/reports?status=${k}`} />
      <Bars title="By sector" rows={data.bySector} href={(k) => `#/reports?status=all&sector=${encodeURIComponent(k)}`} />
      <Bars title="By country" rows={data.byCountry} href={(k) => `#/reports?status=all&country=${encodeURIComponent(k)}`} />
      <div class="card card__pad"><h2 class="nr-h">Received per week (12 weeks)</h2>
        <div class="rp-weeks" role="img" aria-label={wk.map((w) => `${w.k}: ${w.n}`).join(', ')}>{wk.map((w) => <i style={`--h:${(w.n / wmax) * 100}%`} title={`Week of ${w.k}: ${w.n}`} />)}</div>
        <p class="muted" style="font-size:12px; margin:6px 0 0">Severity: {data.bySeverity.map((s) => `${s.k}★ ${s.n}`).join(' · ') || '—'}</p></div>
    </div>
  </div>;
}

const readQuery = () => Object.fromEntries(new URLSearchParams(location.hash.split('?')[1] || ''));

export default function Reports() {
  const init = readQuery();
  const [f, setF] = useState({ status: init.status ?? 'open', sector: init.sector || '', country: init.country || '', severity: init.severity || '', assigned: init.assigned || '', help: init.help || '', page: Number(init.page) || 1 });
  const [q, setQ] = useState(init.q || '');
  const dq = useDebounced(q);
  const set = (patch) => setF((x) => ({ ...x, page: 1, ...patch }));

  const qs = new URLSearchParams(Object.entries({ ...f, q: dq }).filter(([k, v]) => v !== '' && v != null && !(k === 'page' && v === 1))).toString();
  // Keep the address bar in step so a filtered view can be bookmarked or shared with a colleague.
  useEffect(() => { history.replaceState(null, '', '#/reports' + (qs ? '?' + qs : '')); }, [qs]);
  const { data, loading } = useLoad('/reports?' + qs.replace(/(^|&)status=all(&|$)/, '$1status=$2'));

  const [xl, setXl] = useState(false);
  const excel = async () => {
    setXl(true);
    const p = new URLSearchParams(Object.entries({ status: f.status === 'all' ? '' : f.status, sector: f.sector, country: f.country }).filter(([, v]) => v)).toString();
    const r = await api('GET', '/reports.xlsx' + (p ? '?' + p : ''), undefined, { file: true });
    setXl(false);
    if (!r.ok) return toast(errText(r), 'bad');
    saveBlob(r); toast('Excel downloaded: reports, summary and change log (no narratives or contact details)');
  };
  const filtersOn = f.sector || f.country || f.severity || f.assigned || f.help || dq;
  return (
    <div>
      <PageHeader title="All reports" sub="Every report submitted through the website or the app. Open one to read it, message the reporter or move it to the next step; each report keeps its full history."
        actions={<Button variant="primary" loading={xl} onClick={excel}><Icon name="download" size={16} />Download Excel</Button>} />
      <Overview />

      <div class="chips" role="group" aria-label="Show reports" style="margin-bottom:14px">
        {VIEWS.map((v) => <button type="button" class="chip" aria-pressed={f.status === v.id} onClick={() => set({ status: v.id })}>{v.label}</button>)}
      </div>

      <div class="toolbar">
        <Search value={q} onInput={(v) => { setQ(v); set({}); }} placeholder="Find by reference, e.g. AIP-7KQ2" />
        <select class="select" aria-label="Sector" value={f.sector} onChange={(e) => set({ sector: e.currentTarget.value })}>
          <option value="">All sectors</option>{(data?.sectors ?? []).map((s) => <option value={s}>{s}</option>)}
        </select>
        <select class="select" aria-label="Country" value={f.country} onChange={(e) => set({ country: e.currentTarget.value })}>
          <option value="">All countries</option>{(data?.countries ?? []).map((s) => <option value={s}>{s}</option>)}
        </select>
        <select class="select" aria-label="Severity" value={f.severity} onChange={(e) => set({ severity: e.currentTarget.value })}>
          <option value="">Any severity</option><option value="4">Severity 4 or 5</option><option value="5">Severity 5 only</option><option value="3">Severity 3 or more</option>
        </select>
        <select class="select" aria-label="Assigned to" value={f.assigned} onChange={(e) => set({ assigned: e.currentTarget.value })}>
          <option value="">Anyone</option><option value="me">Assigned to me</option><option value="none">Not assigned</option>
        </select>
        <label class="check" style="align-items:center"><input type="checkbox" checked={f.help === '1'} onChange={(e) => set({ help: e.currentTarget.checked ? '1' : '' })} />Asked for help</label>
        {filtersOn && <button type="button" class="linkbtn" onClick={() => { setQ(''); set({ sector: '', country: '', severity: '', assigned: '', help: '' }); }}>Clear filters</button>}
      </div>

      <div class="card">
        {loading && !data ? <Loading /> : !data?.items.length ? (
          <Empty icon="flag" title={f.status === 'received' && !filtersOn ? 'No new reports' : 'No reports match'} text={filtersOn ? 'Try removing a filter.' : 'When someone submits a report, it appears here.'} />
        ) : (
          <>
            <div class="table-wrap" tabIndex={0} role="region" aria-label="Table — scroll sideways for more">
              <table class="t">
                <thead><tr><th>Reference</th><th>Status</th><th>Sector</th><th>Country</th><th>Severity</th><th>Received</th><th>Handled by</th><th><span class="sr">Flags</span></th></tr></thead>
                <tbody>
                  {data.items.map((r) => (
                    <tr class="click" onClick={() => { location.hash = `#/reports/${r.id}`; }}>
                      <td><a class="ref" href={`#/reports/${r.id}`} onClick={(e) => e.stopPropagation()}>{r.ref}</a></td>
                      <td><StatusPill s={r.status} /></td>
                      <td>{r.sector}</td>
                      <td>{r.country}</td>
                      <td><Severity n={r.severity} /></td>
                      <td class="muted">{fmtDate(r.submitted_on)}</td>
                      <td class={r.assignee ? '' : 'muted'}>{r.assignee || 'Nobody yet'}</td>
                      <td style="white-space:nowrap">
                        {r.unread > 0 && <span class="unread-dot" title="Unread messages from the reporter" aria-label={`${r.unread} unread messages`}>{r.unread}</span>}{' '}
                        {r.want_help && <span class="tag" title="The reporter asked to be referred to legal or advocacy support">Help</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager page={data.page} total={data.total} pageSize={data.pageSize} onPage={(p) => setF((x) => ({ ...x, page: p }))} />
          </>
        )}
      </div>
      <p class="muted" style="font-size:12.5px; margin-top:12px"><Icon name="shield" size={13} /> Lists show coded fields only. The reporter’s own words are shown when you open a report, and each opening is recorded in the activity log.</p>
    </div>
  );
}
