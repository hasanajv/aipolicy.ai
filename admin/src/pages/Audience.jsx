import { useLoad, PageHeader, Loading, Empty, Icon, fmtDate } from '../ui.jsx';

// Audience: how many people use the website and the app each week, what they read, and how they found us.
// Counted without cookies or stored identifiers (see api/src/routes/collect.ts). Paid plans do not exist yet.
const n = (x) => (x ?? 0).toLocaleString('en-GB');
const delta = (a, b) => (b ? Math.round(((a - b) / b) * 100) : null);
const PLATFORM = { web: 'Website', app: 'App' };
const DEVICE = { mobile: 'Phone', tablet: 'Tablet', desktop: 'Computer' };

function Trend({ now, before, label }) {
  const d = delta(now, before);
  return <div class="card card__pad stat"><span>{label}</span><strong>{n(now)}</strong>
    <small class={d == null ? 'muted' : d >= 0 ? 'au-up' : 'au-down'}>{d == null ? 'no figure for last week' : `${d >= 0 ? '▲' : '▼'} ${Math.abs(d)}% on last week (${n(before)})`}</small></div>;
}

function Bars({ title, rows, label = (k) => k }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return <div class="card card__pad"><h2 class="nr-h">{title}</h2>{!rows.length ? <p class="muted" style="margin:0">Nothing counted yet.</p> :
    <ul class="nr-bars rp-bars">{rows.map((r) => <li><span title={label(r.k)}>{label(r.k)}</span><i style={`--w:${(r.n / max) * 100}%`} /><b>{n(r.n)}</b></li>)}</ul>}</div>;
}

/** Twelve weeks side by side: visitors (website and app) as bars, with the numbers in a table underneath. */
function Weeks({ weeks }) {
  const max = Math.max(1, ...weeks.map((w) => w.visitors));
  return <div class="card">
    <div class="card__head"><h2>Week by week (12 weeks)</h2></div>
    <div class="card__pad">
      <div class="au-chart" role="img" aria-label={weeks.map((w) => `Week of ${w.week}: ${w.visitors} visitors`).join('; ')}>
        {weeks.map((w) => <div class="au-col" title={`Week of ${fmtDate(w.week)}: ${w.visitors} visitors (${w.app_visitors} in the app), ${w.views} page views`}>
          <i class="au-web" style={`--h:${((w.visitors - w.app_visitors) / max) * 100}%`} /><i class="au-app" style={`--h:${(w.app_visitors / max) * 100}%`} />
          <span>{new Date(w.week).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span></div>)}
      </div>
      <p class="au-legend"><i class="au-web" /> Website visitors <i class="au-app" /> App users</p>
    </div>
    <div class="table-wrap" tabIndex={0} role="region" aria-label="Figures per week — scroll sideways for more">
      <table class="t"><thead><tr><th>Week of</th><th>Visitors</th><th>of which app</th><th>Page views</th><th>New subscribers</th><th>Bias reports</th><th>Study responses</th></tr></thead>
        <tbody>{weeks.slice().reverse().map((w) => <tr><td>{fmtDate(w.week)}</td><td>{n(w.visitors)}</td><td>{n(w.app_visitors)}</td><td>{n(w.views)}</td><td>{n(w.new_subscribers)}</td><td>{n(w.reports)}</td><td>{n(w.responses)}</td></tr>)}</tbody></table>
    </div>
  </div>;
}

export default function Audience() {
  const { data, loading } = useLoad('/audience');
  if (loading && !data) return <div class="card"><Loading /></div>;
  if (!data) return <div class="card"><Empty title="Could not load the figures" /></div>;
  const [prev, cur] = data.weeks.slice(-2);
  const t = data.totals;
  return <>
    <PageHeader title="Audience" sub="How many people use the website and the app each week, what they read, and how they found us." />
    {!t.counting_since && <div class="notice notice--info" style="margin-bottom:16px"><Icon name="info" size={18} /><span>No visits counted yet. Counting starts when the live website and app are connected to this server.</span></div>}
    <div class="grid grid--4" style="margin-bottom:16px">
      <Trend label="Visitors this week" now={cur.visitors} before={prev.visitors} />
      <Trend label="Page views this week" now={cur.views} before={prev.views} />
      <Trend label="App users this week" now={cur.app_visitors} before={prev.app_visitors} />
      <Trend label="New subscribers this week" now={cur.new_subscribers} before={prev.new_subscribers} />
    </div>
    <div class="grid grid--4" style="margin-bottom:16px">
      <a class="card card__pad stat" href="#/newsletter"><span>Newsletter subscribers</span><strong>{n(t.subscribers)}</strong><small class="muted">{n(t.pending)} not yet confirmed · {n(t.unsubscribed)} unsubscribed</small></a>
      <a class="card card__pad stat" href="#/reports"><span>Bias reports received</span><strong>{n(t.reports)}</strong><small class="muted">all time</small></a>
      <a class="card card__pad stat" href="#/experiments"><span>Study responses</span><strong>{n(t.responses)}</strong><small class="muted">all time</small></a>
      <a class="card card__pad stat" href="#/readers"><span>Paying customers</span><strong>—</strong><small class="muted">No paid plans exist yet. Free reader accounts: see Reader accounts</small></a>
    </div>
    <div style="margin-bottom:16px"><Weeks weeks={data.weeks} /></div>
    <div class="rp-grid" style="margin-bottom:16px">
      <Bars title="Most-read pages (7 days)" rows={data.topPages} />
      <Bars title="Most-read news stories (7 days)" rows={data.topStories} />
      <Bars title="Where visitors came from (7 days)" rows={data.referrers} />
      <Bars title="Website or app (7 days)" rows={data.platforms} label={(k) => PLATFORM[k] ?? k} />
      <Bars title="Device (7 days)" rows={data.devices} label={(k) => DEVICE[k] ?? k} />
    </div>
    <div class="card card__pad">
      <h2 class="nr-h">How these figures are counted</h2>
      <ul class="au-notes">
        <li><strong>No cookies, nothing stored on the visitor’s device.</strong> Each page opened is one page view. A visitor is counted once a week using a code made from their connection and browser together with a random value that is deleted when the week ends; addresses are never stored.</li>
        <li>Search engines and other automated visitors are not counted. People using blockers may not be counted either, so the real numbers are a little higher.</li>
        <li><strong>Paid and unpaid users:</strong> the website’s sign-in page is a design only. There are no user accounts or payments yet, so there is nothing to count. Both can be added when you decide on plans and a payment provider.</li>
        <li>{t.counting_since ? `Counting since ${fmtDate(t.counting_since)}.` : 'Counting has not started yet.'}</li>
      </ul>
    </div>
  </>;
}
