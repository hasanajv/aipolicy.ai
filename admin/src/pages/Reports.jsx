// Bias reports: the case queue. Ordered by priority (computed from the coded answers when a report arrives),
// with queue views for the daily routine, filters on every coded field, and Excel.
import { useState, useEffect } from 'preact/hooks';
import { api, saveBlob, toast, errText, Button, useLoad, PageHeader, Loading, Empty, Pager, Search, StatusPill, Severity, fmtDate, useDebounced, Icon } from '../ui.jsx';

const QUEUE_VIEWS = [
  { id: 'triage', label: 'Needs a first look', help: 'New reports nobody has opened a step on yet.' },
  { id: 'high', label: 'High priority', help: 'Open reports with priority 7 or more: serious, ongoing, safety or legal harm, evidence.' },
  { id: 'waiting', label: 'Waiting for our reply', help: 'The reporter wrote to us and nobody has read it yet.' },
  { id: 'unassigned', label: 'Unassigned', help: 'Open reports nobody is handling.' },
  { id: 'mine', label: 'Mine', help: 'Open reports assigned to you.' },
  { id: 'help', label: 'Asked for help', help: 'The reporter asked to be pointed to organisations that can help.' },
  { id: 'open', label: 'All open', help: 'Everything not yet published, merged or declined.' },
  { id: 'closed', label: 'Closed', help: 'Published, merged as duplicates, or declined.' },
  { id: 'all', label: 'Everything', help: 'Every report, open or closed.' },
];
export const VERIFICATION = {
  unverified: { label: 'Not verified', tone: 'off' }, plausible: { label: 'Plausible', tone: 'work' }, corroborated: { label: 'Corroborated', tone: 'new' },
  verified: { label: 'Verified', tone: 'ok' }, not_credible: { label: 'Not credible', tone: 'bad' },
};
export const Priority = ({ n }) => <span class={`prio prio--${n >= 7 ? 'high' : n >= 4 ? 'mid' : 'low'}`} title={`Priority ${n} of 10`} aria-label={`Priority ${n} of 10`}>{n}</span>;
export const Verification = ({ v }) => <span class={`pill pill--${VERIFICATION[v]?.tone ?? 'off'}`}>{VERIFICATION[v]?.label ?? v}</span>;

/** The Bias Registry's own sections (25 Nov 2026) show the queue limited to one stage: in review, approved, declined. */
export const STAGE_VIEWS = {
  review: { id: 'review', label: 'In review', title: 'In review', help: 'Reports someone is working on: screening, triage, review and verification. Open a case to move it on.' },
  approved: { id: 'approved', label: 'Approved for public statistics', title: 'Approved for the public statistics', help: 'Reports approved for the published aggregate statistics. Individual reports are never published: only counts, with small groups withheld.' },
  declined: { id: 'declined', label: 'Rejected / closed', title: 'Rejected or closed', help: 'Reports held, combined with another report, or declined, each with the reason recorded in the case. Open a case to reopen it.' },
};
const readQuery = () => Object.fromEntries(new URLSearchParams(location.hash.split('?')[1] || ''));
const FIELDS = ['view', 'sector', 'country', 'basis', 'flag', 'verification', 'severity', 'sort'];

/** `base`: the address the queue lives at (the old #/reports, or a Bias Registry section); `stage`: one fixed stage. */
export default function Reports({ base = '#/reports', stage = null, title = 'Case queue' }) {
  const init = readQuery();
  const fixed = stage ? STAGE_VIEWS[stage] : null;
  const [f, setF] = useState({ ...Object.fromEntries(FIELDS.map((k) => [k, init[k] || ''])), view: fixed?.id ?? (init.view || 'open'), page: Number(init.page) || 1 });
  const [q, setQ] = useState(init.q || '');
  const dq = useDebounced(q);
  const set = (patch) => setF((x) => ({ ...x, page: 1, ...patch }));
  const qs = new URLSearchParams(Object.entries({ ...f, q: dq }).filter(([k, v]) => v !== '' && v != null && !(k === 'page' && v === 1))).toString();
  useEffect(() => { history.replaceState(null, '', base + (qs ? '?' + qs : '')); }, [qs]);
  // Follow links to another view or filter while the queue is already open (menu, overview, dashboard).
  useEffect(() => {
    const on = () => {
      const n = readQuery();
      setF({ ...Object.fromEntries(FIELDS.map((k) => [k, n[k] || ''])), view: fixed?.id ?? (n.view || 'open'), page: Number(n.page) || 1 });
      setQ(n.q || '');
    };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  const { data, loading } = useLoad('/reports?' + qs);
  const { data: counts } = useLoad('/reports/views?' + (data?.total ?? ''));

  const [xl, setXl] = useState(false);
  const excel = async () => {
    setXl(true);
    const p = new URLSearchParams(Object.entries({ ...f, q: dq, page: '' }).filter(([, v]) => v)).toString();
    const r = await api('GET', '/reports.xlsx' + (p ? '?' + p : ''), undefined, { file: true });
    setXl(false);
    if (!r.ok) return toast(errText(r), 'bad');
    saveBlob(r); toast('Excel downloaded: every coded answer, handling and history (no reporter’s words, names or links)');
  };
  const filtersOn = f.sector || f.country || f.basis || f.flag || f.verification || f.severity || dq;
  const view = fixed ?? QUEUE_VIEWS.find((v) => v.id === f.view) ?? QUEUE_VIEWS[6];
  return (
    <div>
      <PageHeader title={fixed ? `${fixed.title}${counts?.[fixed.id] != null ? ` (${counts[fixed.id]})` : ''}` : title} sub={fixed ? fixed.help : 'Every report sent through the website or the app, most urgent first. The priority comes from the reporter’s coded answers (severity, ongoing harm, safety or legal trouble, evidence); it orders the queue and never decides a case.'}
        actions={<Button variant="primary" loading={xl} onClick={excel}><Icon name="download" size={16} />Download Excel</Button>} />

      {!fixed && <div class="qviews" role="group" aria-label="Queue">
        {QUEUE_VIEWS.map((v) => (
          <button type="button" class="qview" aria-pressed={f.view === v.id} title={v.help} onClick={() => set({ view: v.id })}>
            <span>{v.label}</span><b>{counts?.[v.id] ?? '·'}</b>
          </button>
        ))}
      </div>}
      {!fixed && <p class="muted" style="font-size:13px; margin:0 0 12px">{view.help}</p>}

      <div class="toolbar">
        <Search value={q} onInput={(v) => { setQ(v); set({}); }} placeholder="Reference, e.g. AIP-7KQ2" label="Find by reference" />
        <select class="select" aria-label="Sector" value={f.sector} onChange={(e) => set({ sector: e.currentTarget.value })}>
          <option value="">All sectors</option>{(data?.sectors ?? []).map((s) => <option value={s}>{s}</option>)}
        </select>
        <select class="select" aria-label="Grounds of bias" value={f.basis} onChange={(e) => set({ basis: e.currentTarget.value })}>
          <option value="">All grounds</option>{(data?.bases ?? []).map((s) => <option value={s}>{s}</option>)}
        </select>
        <select class="select" aria-label="Country" value={f.country} onChange={(e) => set({ country: e.currentTarget.value })}>
          <option value="">All countries</option>{(data?.countries ?? []).map((s) => <option value={s}>{s}</option>)}
        </select>
        <select class="select" aria-label="Flag" value={f.flag} onChange={(e) => set({ flag: e.currentTarget.value })}>
          <option value="">Any flag</option>{Object.entries(data?.flags ?? {}).map(([k, l]) => <option value={k}>{l}</option>)}
        </select>
        <select class="select" aria-label="Verification" value={f.verification} onChange={(e) => set({ verification: e.currentTarget.value })}>
          <option value="">Any verification</option>{Object.entries(VERIFICATION).map(([k, v]) => <option value={k}>{v.label}</option>)}
        </select>
        <select class="select" aria-label="Severity" value={f.severity} onChange={(e) => set({ severity: e.currentTarget.value })}>
          <option value="">Any severity</option><option value="5">Severity 5</option><option value="4">Severity 4 or 5</option><option value="3">Severity 3 or more</option>
        </select>
        <select class="select" aria-label="Order" value={f.sort} onChange={(e) => set({ sort: e.currentTarget.value })}>
          <option value="">Most urgent first</option><option value="oldest">Oldest first</option><option value="newest">Newest first</option>
        </select>
        {filtersOn && <button type="button" class="linkbtn" onClick={() => { setQ(''); set({ sector: '', country: '', basis: '', flag: '', verification: '', severity: '' }); }}>Clear filters</button>}
      </div>

      <div class="card">
        {loading && !data ? <Loading /> : !data?.items.length ? (
          <Empty icon="flag" title={filtersOn ? 'No reports match' : `Nothing in “${view.label}”`} text={filtersOn ? 'Try removing a filter.' : 'When someone sends a report, it appears here.'} />
        ) : (
          <>
            <div class="table-wrap" tabIndex={0} role="region" aria-label="Case queue — scroll sideways for more">
              <table class="t t--queue">
                <thead><tr><th><abbr title="Priority, 0–10">Prio.</abbr></th><th>Reference</th><th>What happened</th><th>Grounds</th><th>Severity</th><th>Status</th><th>Verification</th><th>Waiting</th><th>Handled by</th></tr></thead>
                <tbody>
                  {data.items.map((r) => (
                    <tr class="click" onClick={() => { location.hash = `#/reports/${r.id}`; }}>
                      <td><Priority n={r.priority} /></td>
                      <td>
                        <a class="ref" href={`#/reports/${r.id}`} onClick={(e) => e.stopPropagation()}>{r.ref}</a>
                        {r.unread > 0 && <> <span class="unread-dot" title="Unread messages from the reporter" aria-label={`${r.unread} unread messages`}>{r.unread}</span></>}
                      </td>
                      <td class="q-what"><strong>{r.sector}</strong><span>{r.decision_outcome} · {r.country}</span>
                        {r.flags.length > 0 && <span class="q-flags">{r.flags.slice(0, 4).map((fl) => <span class={`flag flag--${fl}`}>{data.flags[fl] ?? fl}</span>)}{r.flags.length > 4 && <span class="flag">+{r.flags.length - 4}</span>}</span>}</td>
                      <td class="q-basis">{r.bias_basis.join(', ')}</td>
                      <td><Severity n={r.severity} /></td>
                      <td><StatusPill s={r.status} /></td>
                      <td><Verification v={r.verification} /></td>
                      <td class={r.age_days > 7 && !['published', 'merged', 'rejected'].includes(r.status) ? 'q-late' : 'muted'} title={`Received ${fmtDate(r.submitted_on)}`}>{r.age_days === 0 ? 'today' : `${r.age_days} d`}</td>
                      <td class={r.assignee ? '' : 'muted'}>{r.assignee || 'Nobody'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager page={data.page} total={data.total} pageSize={data.pageSize} onPage={(p) => setF((x) => ({ ...x, page: p }))} />
          </>
        )}
      </div>
      <p class="muted" style="font-size:12.5px; margin-top:12px"><Icon name="shield" size={13} /> The queue shows coded answers only. The reporter’s own words, the organisation and any link are shown when you open a case, and each opening is recorded in the activity log.</p>
    </div>
  );
}
