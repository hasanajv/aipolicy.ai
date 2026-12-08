// Home: "Today" (owner, 25 Nov 2026: "super intuitive and user friendly UX because I will be working in the admin a lot";
// docs/ADMIN-CONTROL-CENTRE.md §13). Three cards — what needs you (counts linking straight to each queue), what is
// scheduled next (the monthly update, aipolicy Monthly's next edition: drafted by itself, published by you), what changed
// in 7 days — then the full prioritised list (GET /dashboard/actions) and each arm at a glance. GET /dashboard/today is filtered by role.
// Admin UX review (2 Dec 2026, docs/ADMIN-UX-REVIEW-2026-12-02.md): a "Today at a glance" strip on top answers the owner's
// first questions in one look: approvals waiting, answers and duties to review, the news desk, new reports, AI cost this
// month, whether AI is on, and Ask aipolicy's free questions today. Each tile links to its queue and reads the queue's own
// existing endpoint (only those the person's role may open), so the tile and the queue always show the same number.
// Owner decision 17 (8 Dec 2026, "no human review queue"): records not yet decided go to the independent judges. Items the
// server marks info: true are listed apart, as information ("Decided without you"), and never counted as waiting for you.
import { useState } from 'preact/hooks';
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
/** One tile of the "today" strip: what it counts, the number, one plain sentence, and where it leads. `tone`: 'todo'
 *  (something waits), 'ok' (all clear), 'off' (switched off, information), 'warn' (close to a limit). */
function Glance({ href, label, value, text, tone = 'ok', cta }) {
  return (
    <a class={`glance glance--${tone}`} href={href}>
      <span class="glance__k">{label}</span>
      <strong class="glance__v">{value ?? '…'}</strong>
      <span class="glance__t">{text}</span>
      <span class="glance__go">{cta ?? 'Open'} <Icon name="go" size={14} /></span>
    </a>
  );
}
const usd = (n) => (n == null ? '—' : `$${Number(n).toFixed(2)}`);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Today at a glance: each count comes from the queue's own screen (same endpoint), so the tile and the queue agree. */
function TodayStrip({ me, data }) {
  const can = (a) => me.areas?.includes(a);
  const period = new Date().toISOString().slice(0, 7);
  const { data: ap } = useLoad(can('dashboard') ? '/update-approvals' : null);
  const { data: pq } = useLoad(can('hub') ? '/law-provisions/versions/queue' : null);
  const { data: sd } = useLoad(can('hub') ? '/state-duties' : null);
  const { data: cc } = useLoad(can('finance') ? `/cost-control?period=${period}` : null);
  const { data: au } = useLoad(can('finance') ? `/cost-control/ask-usage?period=${period}` : null);
  const { data: am } = useLoad(can('automation') ? '/automation' : null);
  const tiles = [];
  const todo = (n) => (n > 0 ? 'todo' : 'ok');
  if (can('dashboard')) {
    const n = ap?.totals?.waiting;
    tiles.push(<Glance href="#/update-approvals" label="Not yet decided" value={n} tone="off" cta="See the list"
      text={n == null ? 'Loading…' : n ? `New and changed records from updates and research runs${ap.totals.oldest_days ? ` (oldest ${plural(ap.totals.oldest_days, 'day')})` : ''}. The independent judges decide them (your decision 17); nothing waits for you.` : 'Nothing from the updates is undecided.'} />);
  }
  if (can('hub')) {
    const n = pq ? (pq.total ?? (pq.groups ?? []).reduce((a, g) => a + g.items.length, 0)) : null;
    tiles.push(<Glance href="#/provision-history?tab=queue" label="Matrix answers" value={n} tone={todo(n)} cta="Review"
      text={n == null ? 'Loading…' : n ? 'Provision Matrix answers, re-read on a new or corrected law text, wait for a person.' : 'No matrix answer waits for review.'} />);
    const q = sd?.queue, m = q ? q.leads + q.renewals + q.blocked : null;
    tiles.push(<Glance href="#/state-duties?tab=queue" label="Duties on the state" value={m} tone={todo(m)} cta="Review"
      text={m == null ? 'Loading…' : m ? 'Signs that a government did (or not) what a law asks of it, to check against the official source.' : 'No delivery record waits for review.'} />);
  }
  if (can('news') && data?.queues) {
    const n = data.queues.stories ?? 0;
    tiles.push(<Glance href="#/aipolicy-news/candidates" label="News desk" value={n} tone={todo(n)} cta="Open the desk"
      text={n ? 'Story ideas and drafts wait for an editor. Nothing is published without one.' : 'No story waits for an editor.'} />);
  }
  if (can('reports') && data?.reports) {
    const n = (data.reports.new ?? 0) + (data.unreadMessages ?? 0);
    tiles.push(<Glance href="#/db/bias-registry" label="Bias Registry" value={n} tone={todo(n)} cta="Open the case files"
      text={n ? `${plural(data.reports.new ?? 0, 'new report')} and ${plural(data.unreadMessages ?? 0, 'unread message')} from reporters.` : 'No new report or message.'} />);
  }
  if (can('finance') && cc?.status?.operational) {
    const o = cc.status.operational, pct = Math.round(o.pct ?? 0);
    tiles.push(<Glance href="#/cost-control" label="AI cost this month" value={usd(o.spentUsd)} tone={pct >= 70 ? 'warn' : 'ok'} cta="Costs"
      text={`${pct} % of the ${usd(o.capUsd)} monthly AI limit${cc.demo ? ' (sample figures)' : ''}. AI stops by itself at the limit.`} />);
  }
  const paused = am?.control?.paused ?? cc?.settings?.master?.paused;
  if ((can('automation') || can('finance')) && paused != null) {
    tiles.push(<Glance href="#/automation" label="AI switch" value={paused ? 'Off' : 'On'} tone={paused ? 'off' : 'ok'} cta={paused ? 'What switching on does' : 'AI settings'}
      text={paused ? 'Nothing is written, scored or translated by AI. Everything works without it; only you can switch it on.' : 'AI is working within its limits.'} />);
  }
  if (can('finance') && au?.free) {
    const f = au.free;
    tiles.push(<Glance href="#/ask-usage" label="Ask aipolicy" value={`${f.today} / ${f.daily_cap}`} tone={f.today >= f.daily_cap ? 'warn' : 'ok'} cta="Usage"
      text={f.today >= f.daily_cap ? 'Today\'s free questions are used up; paying subscribers are not affected.' : 'Free questions asked today, against the daily cap you set.'} />);
  }
  if (!tiles.length) return null;
  return (
    <section aria-labelledby="glance-h">
      <h2 id="glance-h" class="glance-h">Today at a glance <small>Each tile opens its list.</small></h2>
      <div class="glance-grid">{tiles}</div>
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
  const needs = (today?.needs ?? []).filter((x) => !x.info);
  const decidedWithoutYou = (today?.needs ?? []).filter((x) => x.info);
  const waiting = tasks.length > 0 || needs.length > 0;
  const groups = [...new Set(needs.map((x) => x.group))];
  const draft = today?.newsletter?.draft;
  const [allTasks, setAllTasks] = useState(false);
  const TOP = 5;

  return (
    <div class="stack" style="gap:24px">
      <div class="ph" style="margin:0"><div><p class="dx-key">Admin · overview</p><h1>Today</h1><p>{greet()}, {first}. {needs.length ? `${needs.reduce((a, x) => a + x.n, 0)} item${needs.reduce((a, x) => a + x.n, 0) === 1 ? '' : 's'} in ${needs.length} place${needs.length === 1 ? '' : 's'} wait for you.` : waiting ? 'A few things wait for you below.' : 'Nothing is waiting for you right now.'} Everything else runs by itself.</p>
        <SheetBlock tag="Today" cells={[{ k: 'Date', v: fmtDate(new Date().toISOString()) }, { k: 'Waiting for you', v: today ? `${needs.reduce((a, x) => a + x.n, 0)} in ${needs.length} place${needs.length === 1 ? '' : 's'}` : '…' }]} /></div>
        {me.areas?.includes('automation') && <div class="ph__actions"><a href="#/monthly-update" class="btn btn--secondary" title="Updates every database for review; nothing is published by it">Update all databases <Icon name="go" size={16} /></a></div>}</div>

      <TodayStrip me={me} data={data} />

      {!today ? <div class="card"><Loading rows={4} /></div> : <div class="today">
        <section class="card today__card" aria-labelledby="t-needs"><div class="card__head"><h2 id="t-needs"><Icon name="inbox" size={18} /> What needs you</h2></div>
          {!needs.length ? <p class="muted card__pad" style="margin:0">Nothing waits for you. Reports and messages from the public, correction requests and the newsletter draft appear here. New research records do not: the independent judges decide them.</p> :
            <div class="card__pad stack" style="gap:12px">{groups.map((g) => <div><div class="today__group">{g}</div>
              <ul class="today__list">{needs.filter((x) => x.group === g).map((x) => <li><a href={x.link}><b class={x.urgent ? 'is-urgent' : ''}>{x.n}</b><span>{x.label}{x.hint && <small class="muted"> · {x.hint}</small>}</span><Icon name="go" size={16} /></a></li>)}</ul></div>)}</div>}
          {decidedWithoutYou.length > 0 && <div class="card__pad stack" style="gap:8px; border-top:1px solid var(--rule-2)">
            <div class="today__group">Decided without you (information)</div>
            <p class="muted" style="margin:0; font-size:12.5px">Records not yet decided go to the independent judges, who publish or reject each one with a reason (your decision 17 of 8 Dec 2026). You can still open any of them.</p>
            <ul class="today__list">{decidedWithoutYou.map((x) => <li><a href={x.link}><b>{x.n}</b><span>{x.label}</span><Icon name="go" size={16} /></a></li>)}</ul></div>}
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
        <ul class="todo">{(allTasks ? tasks : tasks.slice(0, TOP)).map((t) => <li><a href={t.link}><span class="todo__n" title={`Priority ${t.priority}`}>{t.count ?? '!'}</span>
          <span class="todo__t"><small>{t.category_label}{t.priority <= 2 ? ' · urgent' : ''}</small>{t.title}{t.detail || t.since ? <span class="muted" style="display:block; font-size:12.5px">{[t.detail, t.since ? `oldest ${ago(t.since)}` : null].filter(Boolean).join(' · ')}</span> : null}</span>
          <Icon name="go" size={18} /></a></li>)}</ul>
        {tasks.length > TOP && <div class="todo__more"><button type="button" class="btn btn--secondary btn--sm" aria-expanded={allTasks} onClick={() => setAllTasks(!allTasks)}>{allTasks ? 'Show the 5 most urgent only' : `Show all ${tasks.length}`}</button></div>}
        <p class="muted" style="margin:0; padding:10px 18px 14px; font-size:12.5px">Most urgent first. A review task past its review time moves up. Review tasks are mirrored every 10 minutes{actions.review_last_sync ? `; last ${ago(actions.review_last_sync)}` : ''}; everything else is counted now.</p>
      </section>}

      <h2 style="font-size:17px; margin:0">Each area in numbers</h2>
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
        {h && <Arm n="Counts" name="AI Law & Standards Database" href="#/db/law-and-standards" link="Open the database">
          <Stats items={[[h.published, 'records published'], [q.policy ?? 0, 'proposals not yet decided'], [h.no_summary, 'documents being processed'], [h.last_crawl ? ago(h.last_crawl) : '—', 'last crawl']]} />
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
