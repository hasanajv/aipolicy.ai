import { useLoad, PageHeader, Loading, Empty, StatusPill, ago, Icon } from '../ui.jsx';

export default function Inbox() {
  const { data, loading } = useLoad('/inbox');
  return (
    <div>
      <PageHeader title="Messages" sub="Reporters who have written to you and are waiting for an answer. Open a report to read and reply — it then leaves this list." />
      <div class="card">
        {loading && !data ? <Loading /> : !data?.items.length ? (
          <Empty icon="chat" title="No one is waiting" text="New messages from reporters will appear here." />
        ) : (
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Table — scroll sideways for more">
            <table class="t">
              <thead><tr><th>Reference</th><th>Status</th><th>Sector</th><th class="num">Unread</th><th>Last message</th><th><span class="sr">Open</span></th></tr></thead>
              <tbody>
                {data.items.map((r) => (
                  <tr class="click" onClick={() => { location.hash = `#/reports/${r.id}`; }}>
                    <td><a class="ref" href={`#/reports/${r.id}`} onClick={(e) => e.stopPropagation()}>{r.ref}</a></td>
                    <td><StatusPill s={r.status} /></td>
                    <td>{r.sector}</td>
                    <td class="num"><span class="unread-dot">{r.unread}</span></td>
                    <td class="muted">{ago(r.last_at)}</td>
                    <td style="text-align:right"><span class="btn btn--secondary btn--sm">Read & reply <Icon name="go" size={14} /></span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
