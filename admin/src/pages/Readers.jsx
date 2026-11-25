// Readers & API → Reader accounts (finishing package item 6): the free reader accounts, in counts only (GET /readers).
// No address, number or name is ever shown; nobody on the team can act as a reader.
import { useLoad, PageHeader, Loading, Empty, Icon, fmtDate } from '../ui.jsx';

const n = (x) => (x ?? 0).toLocaleString('en-GB');
const DB = {
  intel: 'Law & Standards', algorithms: 'Algorithm Register', incidents: 'Incident Map', 'bias-registry': 'Bias Registry (published tables)', 'governance-implementation': 'Governance Implementation',
  enforcement: 'Enforcement & Litigation', procurement: 'Procurement & Vendors', 'impact-assessments': 'Impact Assessments', evaluations: 'Evaluations', 'standards-implementation': 'Standards Implementation', accountability: 'Accountability & Remedy',
};
const FREQ = { daily: 'Daily', weekly: 'Once a week', off: 'Off' };
const SAVED = { news: 'News articles', record: 'Records', institution: 'Institutions', research: 'Research', edition: 'Monthly editions' };
const Stat = ({ label, value, sub, href }) => {
  const body = <><span>{label}</span><strong>{n(value)}</strong>{sub && <small class="muted">{sub}</small>}</>;
  return href ? <a class="card card__pad stat stat--link" href={href}>{body}</a> : <div class="card card__pad stat">{body}</div>;
};
function List({ title, rows, label = (k) => k, empty }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return <div class="card card__pad"><h2 class="nr-h">{title}</h2>{!rows.length ? <p class="muted" style="margin:0">{empty}</p> :
    <ul class="nr-bars rp-bars">{rows.map((r) => <li><span title={label(r.k)}>{label(r.k)}</span><i style={`--w:${(r.n / max) * 100}%`} /><b>{n(r.n)}</b></li>)}</ul>}</div>;
}

export default function Readers() {
  const { data: d, loading, reload } = useLoad('/readers');
  if (loading && !d) return <div class="card"><Loading rows={6} /></div>;
  if (!d) return <div class="card"><Empty title="Could not load the reader figures" text="Try again in a moment. If it keeps failing, look at Settings → System health."><button type="button" class="btn btn--secondary" onClick={reload}>Try again</button></Empty></div>;
  const a = d.accounts;
  return (
    <div class="stack">
      <PageHeader title="Reader accounts" sub="Free accounts that readers open on the website or in the app to save items, follow countries and topics, receive update e-mails and download the databases. Counts only." />
      <div class="notice notice--info" role="note"><Icon name="lock" size={18} /><span>{d.privacy}</span></div>
      {a.open === 0 && a.closed === 0 ? <div class="card"><Empty icon="users" title="No reader accounts yet" text="Accounts appear here once readers sign up on the website or in the app. Nothing needs to be done here: readers manage and delete their own accounts." /></div> : <>
        <div class="grid grid--4">
          <Stat label="Open accounts" value={a.open} sub={`${n(a.closed)} closed · first ${fmtDate(a.first_at)}`} />
          <Stat label="New in the last 30 days" value={a.new_30d} />
          <Stat label="Signed in within 30 days" value={a.signed_in_30d} sub={`${n(a.signed_in_now)} with a valid session now`} />
          <Stat label="Downloads in 30 days" value={d.downloads.total} sub={`by ${n(d.downloads.readers)} readers`} />
        </div>
        <div class="grid grid--4">
          <Stat label="Sign in with e-mail" value={a.with_email} />
          <Stat label="Sign in with phone" value={a.with_phone} sub={`${n(a.with_both)} have both`} />
          <Stat label="Update e-mails sent (30 days)" value={d.updates.sent_30d} sub={`to ${n(d.updates.readers_sent_30d)} readers`} />
          <Stat label="Saved research assistant sessions" value={d.research_assistant.saved_sessions} sub={`by ${n(d.research_assistant.readers)} readers · in build`} />
        </div>
        <div class="card">
          <div class="card__head"><h2>Sign-ups per week (12 weeks)</h2></div>
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Sign-ups per week"><table class="t"><thead><tr><th scope="col">Week of</th><th scope="col" style="text-align:right">New accounts</th></tr></thead>
            <tbody>{d.weeks.slice().reverse().map((w) => <tr><td>{fmtDate(w.week)}</td><td style="text-align:right">{n(w.n)}</td></tr>)}</tbody></table></div>
        </div>
        <div class="rp-grid">
          <List title="Most-followed countries" rows={d.follows.countries} empty="Nobody follows a country yet." />
          <List title="Most-followed topics" rows={d.follows.topics} empty="Nobody follows a topic yet." />
          <List title="Update e-mails: chosen frequency" rows={d.updates.frequency} label={(k) => FREQ[k] ?? k} empty="No accounts." />
          <List title="Saved items" rows={d.saved} label={(k) => SAVED[k] ?? k} empty="Nothing saved yet." />
        </div>
        <div class="card">
          <div class="card__head"><h2>Downloads in the last 30 days</h2><a class="btn btn--ghost btn--sm" href="#/api-access">Public API usage <Icon name="go" size={16} /></a></div>
          {d.downloads.rows.length ? <div class="table-wrap" tabIndex={0} role="region" aria-label="Downloads by database and format"><table class="t"><thead><tr><th scope="col">Database</th><th scope="col">Format</th><th scope="col" style="text-align:right">Downloads</th><th scope="col" style="text-align:right">Readers</th></tr></thead>
            <tbody>{d.downloads.rows.map((r) => <tr><td>{DB[r.database] ?? r.database}</td><td>{r.format === 'r' ? 'R' : r.format.toUpperCase()}</td><td style="text-align:right">{n(r.n)}</td><td style="text-align:right">{n(r.readers)}</td></tr>)}</tbody></table></div>
            : <Empty icon="download" title="No downloads in the last 30 days" text="Readers download CSV, Excel, JSON and R files from each database's “Use the data” block once signed in." />}
        </div>
      </>}
    </div>
  );
}
