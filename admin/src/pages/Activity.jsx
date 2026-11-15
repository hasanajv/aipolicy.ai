import { useState } from 'preact/hooks';
import { useLoad, PageHeader, Loading, Empty, Pager, Search, useDebounced, fmtDateTime } from '../ui.jsx';

export default function Activity() {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const dq = useDebounced(q);
  const { data, loading } = useLoad(`/activity?q=${encodeURIComponent(dq)}&page=${page}`);
  return (
    <div>
      <PageHeader title="Activity log" sub="Every sign-in, every opened report, every change and every download, with who and when. Entries can’t be edited or deleted." />
      <div class="toolbar"><Search value={q} onInput={(v) => { setQ(v); setPage(1); }} placeholder="Search by person, action or reference" /></div>
      <div class="card">
        {loading && !data ? <Loading /> : !data?.items.length ? <Empty icon="list" title="Nothing found" /> : <>
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Table — scroll sideways for more">
            <table class="t">
              <thead><tr><th>When</th><th>Who</th><th>What</th><th>Item</th></tr></thead>
              <tbody>{data.items.map((a) => <tr><td class="muted" style="white-space:nowrap">{fmtDateTime(a.at)}</td><td><strong>{a.actor_name}</strong></td><td>{a.action}</td><td class="muted" style="font-family:var(--mono); font-size:12.5px">{a.target || ''}</td></tr>)}</tbody>
            </table>
          </div>
          <Pager page={data.page} total={data.total} pageSize={data.pageSize} onPage={setPage} />
        </>}
      </div>
    </div>
  );
}
