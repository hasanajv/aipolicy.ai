// Home: "Today" (owner, 25 Nov 2026: "super intuitive and user friendly UX because I will be working in the admin a lot";
// docs/ADMIN-CONTROL-CENTRE.md §13). Three cards — what needs you (counts linking straight to each queue), what is
// scheduled next (the monthly update, aipolicy Monthly's next edition: drafted by itself, published by you), what changed
// in 7 days — then the full prioritised list (GET /dashboard/actions) and each arm at a glance. GET /dashboard/today is filtered by role.
import { useLoad, Loading, Icon, ago, fmtDate, fmtDateTime, Countdown, Pill, SheetBlock } from '../ui.jsx';

const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };

function Arm({ n, name, href, link, children }) {
  return (
    <section class="card card--fig">
      <div class="card__head"><h2>{n && <small>{n}</small>}{name}</h2><a href={href} class="btn btn--ghost btn--sm">{link} <Icon name="go" size={16} /></a></div>
      <div class="card__pad">{children}</div>
    </section>
  );
}
const Stats = ({ items }) => <div class="grid grid--4" style="gap:12px">{items.map(([v, l]) => <div class="stat"><strong>{v}</strong><span>{l}</span></div>)}</div>;

export default function Dashboard({ me }) {
  const { data, loading } = useLoad('/dashboard');
  // Needs you now (M6.1): one prioritised list from the server — security alerts, review tasks by queue and priority,
  // failed jobs, failing sources, items due soon, messages — filtered by what this person may open.
  const { data: actions } = useLoad('/dashboard/actions');
  const { data: today } = useLoad('/dashboard/today');
  const first = me.name.split(' ')[0];
  if (loading && !data) return <><h1 style="font-size:26px; margin-bottom:18px">{greet()}, {first}</h1><div class="card"><Loading /></div></>;
  if (!data) return null;
  const { reports: r, experiments: x, hub: h, advisory: a, newsletter: nl } = data;
  const q = data.queues ?? {};
  const maxWeek = Math.max(1, ...(data.weekly ?? []).map((w) => w.n));
  const tasks = actions?.items ?? [];
  const needs = today?.needs ?? [];
  const waiting = tasks.length > 0 || needs.length > 0;
  const groups = [...new Set(needs.map((x) => x.group))];
  const draft = today?.newsletter?.draft;

  return (
    <div class="stack" style="gap:24px">
      <div class="ph" style="margin:0"><div><p class="dx-key">Admin · overview</p><h1>Today</h1><p>{greet()}, {first}. {needs.length ? `${needs.reduce((a, x) => a + x.n, 0)} item${needs.reduce((a, x) => a + x.n, 0) === 1 ? '' : 's'} in ${needs.length} place${needs.length === 1 ? '' : 's'} wait for you.` : waiting ? 'A few things wait for you below.' : 'Nothing is waiting for you right now.'} Everything else runs by itself.</p>
        <SheetBlock tag="Today" cells={[{ k: 'Date', v: fmtDate(new Date().toISOString()) }, { k: 'Waiting for you', v: today ? `${needs.reduce((a, x) => a + x.n, 0)} in ${needs.length} place${needs.length === 1 ? '' : 's'}` : '…' }]} /></div>
        {me.areas?.includes('automation') && <div class="ph__actions"><a href="#/monthly-update" class="btn btn--secondary" title="Updates every database for review; nothing is published by it">Update all databases <Icon name="go" size={16} /></a></div>}</div>

      {!today ? <div class="card"><Loading rows={4} /></div> : <div class="today">
        <section class="card today__card" aria-labelledby="t-needs"><div class="card__head"><h2 id="t-needs"><Icon name="inbox" size={18} /> What needs you</h2></div>
          {!needs.length ? <p class="muted card__pad" style="margin:0">Nothing waits for you. New records from updates, reports from the public and messages will appear here.</p> :
            <div class="card__pad stack" style="gap:12px">{groups.map((g) => <div><div class="today__group">{g}</div>
              <ul class="today__list">{needs.filter((x) => x.group === g).map((x) => <li><a href={x.link}><b class={x.urgent ? 'is-urgent' : ''}>{x.n}</b><span>{x.label}{x.hint && <small class="muted"> · {x.hint}</small>}</span><Icon name="go" size={16} /></a></li>)}</ul></div>)}</div>}
        </section>
        <section class="card today__card" aria-labelledby="t-next"><div class="card__head"><h2 id="t-next"><Icon name="calendar" size={18} /> Scheduled next</h2></div>
          <div class="card__pad stack" style="gap:12px">
            {!today.scheduled.length && <p class="muted" style="margin:0">Nothing is scheduled that your role follows.</p>}
            {today.scheduled.map((x) => <a class="today__next" href={x.link}><strong>{x.label}</strong>
              {x.at && <span class="today__when"><Countdown at={x.at} /> <small class="muted">({fmtDateTime(x.at)})</small></span>}<span class="muted" style="font-size:13px">{x.text}</span></a>)}
            {draft && draft.state !== 'drafting' && <p style="margin:0; font-size:13px">{draft.state === 'blocked' ? <Pill tone="bad">Needs attention</Pill> : draft.state === 'approved' ? <Pill tone="ok">Approved, not sent</Pill> : <Pill tone="new">Draft ready</Pill>} <a href={draft.link}>Read, edit and publish aipolicy Monthly</a> <span class="muted">· sent only when you publish it</span></p>}
            {today.monthly?.open && <p style="margin:0; font-size:13px"><Pill tone="work">Running</Pill> Update #{today.monthly.open.id}{today.monthly.open.datasets ? ' (one database)' : ''}: {today.monthly.open.done} of {today.monthly.open.total} steps. <a href={today.monthly.open.link}>Progress</a></p>}
          </div>
        </section>
        <section class="card today__card" aria-labelledby="t-changed"><div class="card__head"><h2 id="t-changed"><Icon name="refresh" size={18} /> What changed (7 days)</h2>{today.activity.length > 0 && <a href="#/activity" class="btn btn--ghost btn--sm">Activity log</a>}</div>
          <div class="card__pad stack" style="gap:10px">
            {!today.changed.length ? <p class="muted" style="margin:0">Nothing new was published in the last 7 days.</p> :
              <ul class="today__list">{today.changed.map((x) => <li><a href={x.link}><b>{x.n}</b><span>{x.label}</span><Icon name="go" size={16} /></a></li>)}</ul>}
            {today.activity.length > 0 && <ul class="activity" style="margin:0">{today.activity.slice(0, 4).map((e) => <li><span><strong>{e.actor_name}</strong> {e.action}</span><time dateTime={e.at}>{ago(e.at)}</time></li>)}</ul>}
          </div>
        </section>
      </div>}

      {tasks.length > 0 && <section aria-labelledby="todo-h" class="card">
        <div class="card__head"><h2 id="todo-h">Everything waiting, most urgent first</h2><a href="#/review" class="btn btn--ghost btn--sm">Everything to review <Icon name="go" size={16} /></a></div>
        <ul class="todo">{tasks.map((t) => <li><a href={t.link}><span class="todo__n" title={`Priority ${t.priority}`}>{t.count ?? '!'}</span>
          <span class="todo__t"><small>{t.category_label}{t.priority <= 2 ? ' · urgent' : ''}</small>{t.title}{t.detail || t.since ? <span class="muted" style="display:block; font-size:12.5px">{[t.detail, t.since ? `oldest ${ago(t.since)}` : null].filter(Boolean).join(' · ')}</span> : null}</span>
          <Icon name="go" size={18} /></a></li>)}</ul>
        <p class="muted" style="margin:0; padding:10px 18px 14px; font-size:12.5px">Most urgent first. A review task past its review time moves up. Review tasks are mirrored every 10 minutes{actions.review_last_sync ? `; last ${ago(actions.review_last_sync)}` : ''}; everything else is counted now.</p>
      </section>}

      <h2 style="font-size:17px; margin:0">At a glance</h2>
      <div class="grid grid--2">
        {r && <Arm n="Counts" name="Bias Registry reports" href="#/db/bias-registry/incoming" link="Incoming reports">
          <div class="stack">
            <Stats items={[[r.last7, 'reports in the last 7 days'], [r.in_progress, 'being worked on'], [r.held, 'on hold'], [r.want_help, 'asked for help']]} />
            <div>
              <div class="muted" style="font-size:12.5px; font-weight:600; margin-bottom:4px">Reports per week</div>
              <div class="bars" role="img" aria-label={`Reports per week, last 8 weeks: ${data.weekly.map((w) => w.n).join(', ')}`}>
                {data.weekly.map((w) => <div><em>{w.n || ''}</em><b style={`height:${(w.n / maxWeek) * 100}%`} /><span>{fmtDate(w.week).split(' ').slice(0, 2).join(' ')}</span></div>)}
              </div>
            </div>
          </div>
        </Arm>}
        {x && <Arm n="Counts" name="Research Lab" href="#/experiments" link="Studies">
          <Stats items={[[x.live, 'studies live'], [x.responses7, 'responses this week'], [x.review, 'in review'], [x.drafts, 'drafts'], ...(data.firewallOpen != null ? [[data.firewallOpen, 'on the independence register']] : [])]} />
        </Arm>}
        {h && <Arm n="Counts" name="Intelligence Hub" href="#/db/law-and-standards" link="Law & Standards">
          <Stats items={[[h.published, 'records published'], [q.policy ?? 0, 'proposals to verify'], [h.no_summary, 'documents being processed'], [h.last_crawl ? ago(h.last_crawl) : '—', 'last crawl']]} />
        </Arm>}
        {a && <Arm n="Counts" name="Advisory" href="#/engagements" link="Engagements">
          <Stats items={[[a.pipeline, 'in the pipeline'], [a.active, 'in progress'], [a.due_soon, 'due in 14 days']]} />
        </Arm>}
        {nl && <Arm n="Counts" name="aipolicy Monthly" href="#/newsletter" link="Subscribers">
          <Stats items={[[nl.confirmed, 'confirmed subscribers'], [`+${nl.new30}`, 'new in 30 days'], [nl.pending, 'waiting to confirm']]} />
        </Arm>}
        {data.activity && <section class="card">
          <div class="card__head"><h2>Latest activity</h2><a href="#/activity" class="btn btn--ghost btn--sm">Full log <Icon name="go" size={16} /></a></div>
          <ul class="activity">{data.activity.map((e) => <li><span><strong>{e.actor_name}</strong> {e.action}{e.target ? <> · <span class="muted">{e.target}</span></> : null}</span><time dateTime={e.at}>{ago(e.at)}</time></li>)}</ul>
        </section>}
      </div>
    </div>
  );
}
