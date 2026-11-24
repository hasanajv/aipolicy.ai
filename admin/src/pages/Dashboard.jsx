import { useLoad, Loading, Icon, ago, fmtDate } from '../ui.jsx';

const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };

function Arm({ n, name, href, link, children }) {
  return (
    <section class="card">
      <div class="card__head"><h2>{name}</h2><a href={href} class="btn btn--ghost btn--sm">{link} <Icon name="go" size={16} /></a></div>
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
  const first = me.name.split(' ')[0];
  if (loading && !data) return <><h1 style="font-size:26px; margin-bottom:18px">{greet()}, {first}</h1><div class="card"><Loading /></div></>;
  if (!data) return null;
  const { reports: r, experiments: x, hub: h, advisory: a, newsletter: nl } = data;
  const q = data.queues ?? {};
  const maxWeek = Math.max(1, ...(data.weekly ?? []).map((w) => w.n));
  const tasks = actions?.items ?? [];
  const waiting = tasks.length > 0;

  return (
    <div class="stack" style="gap:24px">
      <div class="ph" style="margin:0"><div><h1>{greet()}, {first}</h1><p>{waiting ? `${tasks.length} thing${tasks.length === 1 ? '' : 's'} need${tasks.length === 1 ? 's' : ''} you. Everything else runs by itself.` : 'Nothing is waiting for you right now. Everything runs by itself.'}</p></div>{me.areas?.includes('automation') && <div><a href="#/monthly-update" class="btn btn--secondary" title="Updates all eleven datasets for review; nothing is published by it">Monthly update <Icon name="go" size={16} /></a></div>}</div>
      {waiting && <section aria-labelledby="todo-h" class="card">
        <div class="card__head"><h2 id="todo-h">Needs you now</h2><a href="#/review" class="btn btn--ghost btn--sm">Review list <Icon name="go" size={16} /></a></div>
        <ul class="todo">{tasks.map((t) => <li><a href={t.link}><span class="todo__n" title={`Priority ${t.priority}`}>{t.count ?? '!'}</span>
          <span class="todo__t"><small>{t.category_label}{t.priority <= 2 ? ' · urgent' : ''}</small>{t.title}{t.detail || t.since ? <span class="muted" style="display:block; font-size:12.5px">{[t.detail, t.since ? `oldest ${ago(t.since)}` : null].filter(Boolean).join(' · ')}</span> : null}</span>
          <Icon name="go" size={18} /></a></li>)}</ul>
        <p class="muted" style="margin:0; padding:10px 18px 14px; font-size:12.5px">Most urgent first. A review task past its review time moves up. Review tasks are mirrored every 10 minutes{actions.review_last_sync ? `; last ${ago(actions.review_last_sync)}` : ''}; everything else is counted now.</p>
      </section>}

      <div class="grid grid--2">
        {r && <Arm n="" name="Bias Reports" href="#/reports" link="All reports">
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
        {x && <Arm n="" name="Research" href="#/experiments" link="Experiments">
          <Stats items={[[x.live, 'studies live'], [x.responses7, 'responses this week'], [x.review, 'in review'], [x.drafts, 'drafts'], ...(data.firewallOpen != null ? [[data.firewallOpen, 'on the independence register']] : [])]} />
        </Arm>}
        {h && <Arm n="" name="Intelligence Hub" href="#/hub/overview" link="Overview">
          <Stats items={[[h.published, 'records published'], [q.policy ?? 0, 'proposals to verify'], [h.no_summary, 'documents being processed'], [h.last_crawl ? ago(h.last_crawl) : '—', 'last crawl']]} />
        </Arm>}
        {a && <Arm n="" name="Advisory" href="#/engagements" link="Engagements">
          <Stats items={[[a.pipeline, 'in the pipeline'], [a.active, 'in progress'], [a.due_soon, 'due in 14 days']]} />
        </Arm>}
        {nl && <Arm n="" name="Weekly Newsletter" href="#/newsletter" link="Subscribers">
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
