import { useLoad, PageHeader, Loading, Empty, StatusPill, ago, Icon } from '../ui.jsx';
import { Priority } from './Reports.jsx';

export default function Inbox() {
  const { data, loading } = useLoad('/inbox');
  return (
    <div>
      <PageHeader title="Messages from reporters" sub="Reporters write to you anonymously, through the reference ID they received. Those waiting for an answer are at the top; open a case to read and reply. They are never e-mailed: they see your reply the next time they open their report." />
      <div class="card">
        {loading && !data ? <Loading /> : !data?.items.length ? (
          <Empty icon="chat" title="No one is waiting" text="New messages from reporters will appear here." />
        ) : (
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Table — scroll sideways for more">
            <table class="t">
              <thead><tr><th><abbr title="Priority, 0–10">Prio.</abbr></th><th>Reference</th><th>Status</th><th>Sector</th><th class="num">Unread</th><th>Last message</th><th><span class="sr">Open</span></th></tr></thead>
              <tbody>
                {data.items.map((r) => (
                  <tr class="click" onClick={() => { location.hash = `#/reports/${r.id}`; }}>
                    <td><Priority n={r.priority ?? 0} /></td>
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
      {data?.recent?.length > 0 && <>
        <h2 class="section-h" style="margin:22px 0 10px">Recent conversations</h2>
        <div class="card"><div class="table-wrap" tabIndex={0} role="region" aria-label="Recent conversations">
          <table class="t"><thead><tr><th>Reference</th><th>Status</th><th>Sector</th><th class="num">Messages</th><th>Last message</th></tr></thead>
            <tbody>{data.recent.map((r) => (
              <tr class="click" onClick={() => { location.hash = `#/reports/${r.id}`; }}>
                <td><a class="ref" href={`#/reports/${r.id}`} onClick={(e) => e.stopPropagation()}>{r.ref}</a></td><td><StatusPill s={r.status} /></td><td>{r.sector}</td><td class="num">{r.messages}</td><td class="muted">{ago(r.last_at)}</td>
              </tr>))}</tbody></table>
        </div></div>
      </>}
    </div>
  );
}
