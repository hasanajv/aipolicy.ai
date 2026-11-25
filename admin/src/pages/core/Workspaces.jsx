// Sources & datasets → Workspaces (M6.3): one consistent overview per dataset — Law & Standards, the Algorithm
// Register, the Incident Map and every observatory (Governance Implementation and Accountability & Remedy included).
// Every figure is read from the dataset's own tables when the page opens (GET /workspaces, /workspaces/<id>).
import { useLoad, PageHeader, Loading, Empty, ago, fmtDate, fmtDateTime } from '../../ui.jsx';
import { num } from '../intel/common.jsx';

const STATUS = { in_development: ['work', 'In development'], planned: ['off', 'Planned'], retired: ['off', 'Retired'] };
const pct = (r) => (r == null ? '—' : `${Math.round(r * 100)} %`);
const Pill = ({ tone, children }) => <span class={`pill pill--${tone}`}>{children}</span>;
const Stat = ({ label, value, href, hint, red }) => {
  const body = <><span>{label}</span><strong class={red ? 'is-red' : ''}>{value}</strong>{hint && <small class="muted">{hint}</small>}</>;
  return href ? <a class="card card__pad stat stat--link" href={href}>{body}</a> : <div class="card card__pad stat">{body}</div>;
};

export default function Workspaces({ id }) {
  return id ? <Workspace key={id} id={id} /> : <WorkspaceList />;
}

function WorkspaceList() {
  const { data, loading } = useLoad('/workspaces');
  if (loading && !data) return <div class="card"><Loading /></div>;
  if (!data) return <div class="card"><Empty title="The workspaces could not be loaded" /></div>;
  return (
    <div class="stack">
      <PageHeader title="Database overviews" sub={`One overview per dataset you may open: records by state, the review backlog, collection, data quality and duplicates. Each name opens that database's workspace (also in the menu). Read from the database ${ago(data.generated_at)}.`} />
      {!data.items.length ? <div class="card"><Empty title="No dataset workspace is part of your role" /></div> :
        <div class="card"><div class="table-wrap" tabIndex={0} role="region" aria-label="Dataset workspaces">
          <table class="t"><thead><tr><th>Dataset</th><th>Records</th><th>Published</th><th>Review backlog</th><th>Sources</th><th>Last success</th><th>Quality findings</th><th>Possible duplicates</th></tr></thead>
            <tbody>{data.items.map((d) => <tr>
              <td><a href={`#/db/${d.id}`}><strong>{d.name}</strong></a><div class="muted" style="font-size:12px">{STATUS[d.status]?.[1] ?? d.status} · {d.public ? 'listed publicly' : 'not listed publicly'}</div></td>
              <td>{num(d.records.total)}</td><td>{num(d.records.published)}</td>
              <td>{num(d.review.tasks)}{(d.review.high > 0 || d.review.overdue > 0) && <div class="muted" style="font-size:12px">{d.review.high} high risk · {d.review.overdue} past review time</div>}</td>
              <td>{num(d.sources.registered)}{d.sources.failing > 0 && <div class="err-text" style="font-size:12px">{d.sources.failing} failing</div>}</td>
              <td class="muted">{d.last_success_at ? ago(d.last_success_at) : 'none recorded'}</td>
              <td>{d.quality.errors || d.quality.warnings ? `${num(d.quality.errors)} errors · ${num(d.quality.warnings)} warnings` : '0'}</td>
              <td>{num(d.duplicates)}</td>
            </tr>)}</tbody></table></div></div>}
    </div>
  );
}

/** One dataset's health (M6.3). `embedded`: inside its database workspace's Overview (no page title, no quick links). */
export function Workspace({ id, embedded = false }) {
  const { data: w, loading } = useLoad(`/workspaces/${encodeURIComponent(id)}`);
  if (loading && !w) return <div class="card"><Loading /></div>;
  if (!w) return <div class="card"><Empty title="This workspace is not part of your role, or the dataset does not exist"><a class="btn btn--secondary" href="#/workspaces">All workspaces</a></Empty></div>;
  const d = w.dataset, r = w.records, c = w.collection, q = w.quality, dup = w.duplicates, cov = w.coverage, L = w.links;
  const [tone, label] = STATUS[d.status] ?? ['off', d.status];
  return (
    <div class="stack">
      {!embedded && <PageHeader back={{ href: '#/workspaces', label: 'All workspaces' }} title={d.name}
        sub={<><Pill tone={tone}>{label}</Pill> <Pill tone={d.public ? 'ok' : 'off'}>{d.public ? 'Listed publicly' : 'Not listed publicly'}</Pill> Updates: {d.update_frequency ?? '—'}. Read from the database {ago(w.generated_at)}.</>} />}

      {!embedded && <nav class="card card__pad row" style="flex-wrap:wrap; gap:8px" aria-label="Quick links">
        <a class="btn btn--secondary btn--sm" href={L.queue}>Review queue</a>
        <a class="btn btn--secondary btn--sm" href={L.records}>Records</a>
        <a class="btn btn--secondary btn--sm" href={L.sources}>Sources</a>
        <a class="btn btn--secondary btn--sm" href={L.source_health}>Source health</a>
        <a class="btn btn--secondary btn--sm" href={L.quality}>Data quality</a>
        <a class="btn btn--secondary btn--sm" href={L.duplicates}>Duplicates</a>
        {L.coverage && <a class="btn btn--secondary btn--sm" href={L.coverage}>Coverage</a>}
        {L.methodology && <a class="btn btn--secondary btn--sm" href={L.methodology} target="_blank" rel="noopener noreferrer">Methodology (public page)</a>}
        {L.public_page && <a class="btn btn--secondary btn--sm" href={L.public_page} target="_blank" rel="noopener noreferrer">Public page</a>}
      </nav>}

      <div class="grid grid--4">
        <Stat label="Records" value={num(r.total)} href={L.records} hint={`${num(r.published)} published`} />
        <Stat label="Review backlog" value={num(w.review.tasks)} href={L.queue} hint={`${w.review.high} high risk · ${w.review.overdue} past review time`} red={w.review.overdue > 0} />
        <Stat label="Data-quality findings" value={num(q.errors + q.warnings)} href={L.quality} hint={q.run ? `${num(q.records_with_findings)} records · run ${fmtDate(q.run.finished_at)}` : 'no quality run yet'} />
        <Stat label="Possible duplicates" value={num(dup.open_pairs + (dup.register_flags ?? 0))} href={L.duplicates} hint={`${dup.high} high · ${dup.medium} medium · ${dup.low} low${dup.register_flags != null ? ` · ${dup.register_flags} Register flags` : ''}`} />
      </div>

      <div class="grid grid--2">
        <section class="card"><div class="card__head"><h2>Records by state</h2></div><div class="card__pad">
          {r.by_pub_state.length > 0 && <dl class="kv">{r.by_pub_state.map((s) => <div><dt>{s.label}</dt><dd>{num(s.n)}</dd></div>)}</dl>}
          <div class="table-wrap" style="margin-top:10px"><table class="t"><thead><tr><th>Record type</th><th>Own state</th><th>Count</th></tr></thead>
            <tbody>{r.by_native_state.length ? r.by_native_state.map((s) => <tr><td><code>{s.label}</code></td><td>{s.state}</td><td>{num(s.n)}</td></tr>) : <tr><td colspan={3} class="muted">No records yet.</td></tr>}</tbody></table></div>
          {r.note && <p class="muted" style="font-size:12.5px; margin:8px 0 0">{r.note}</p>}
        </div></section>

        <section class="card"><div class="card__head"><h2>Review backlog</h2></div><div class="card__pad">
          {!w.review.queues.length ? <p class="muted" style="margin:0">Nothing waits for a person in this dataset’s queues.</p> :
            <ul class="activity">{w.review.queues.map((x) => <li><span><a href={x.link}><strong>{x.label}</strong></a><div class="muted" style="font-size:12.5px">{num(x.tasks)} tasks · {x.high} high risk · {x.overdue} past review time · {x.deferred} deferred{x.oldest ? ` · oldest ${ago(x.oldest)}` : ''}</div></span></li>)}</ul>}
        </div></section>

        <section class="card"><div class="card__head"><h2>Collection</h2></div><div class="card__pad">
          <dl class="kv">
            <div><dt>Sources registered</dt><dd><a href={L.sources}>{num(c.sources_registered)}</a> ({num(c.sources_enabled)} switched on, {num(c.sources_not_collected)} not collected)</dd></div>
            <div><dt>Failing</dt><dd class={c.sources_failing ? 'err-text' : ''}>{num(c.sources_failing)}</dd></div>
            <div><dt>Last success (any source)</dt><dd>{c.last_success_at ? fmtDateTime(c.last_success_at) : 'none recorded'}</dd></div>
            <div><dt>Collection attempts, 30 days</dt><dd>{num(c.attempts_30d)} · {num(c.attempts_ok_30d)} succeeded ({pct(c.success_rate_30d)})</dd></div>
            <div><dt>Last attempt · last successful attempt</dt><dd>{c.last_collection_attempt_at ? fmtDateTime(c.last_collection_attempt_at) : '—'} · {c.last_collection_ok_at ? fmtDateTime(c.last_collection_ok_at) : '—'}</dd></div>
          </dl>
          {w.jobs && <div class="table-wrap" style="margin-top:10px"><table class="t"><thead><tr><th>Job</th><th>Last run</th><th>Last success</th></tr></thead>
            <tbody>{w.jobs.length ? w.jobs.map((j) => <tr><td><a href={j.link}>{j.label}</a><div class="muted" style="font-size:12px">{j.schedule}</div></td><td>{j.last_status === 'never' ? 'never' : `${j.last_status} · ${ago(j.last_run_at)}`}</td><td class="muted">{j.last_success_at ? ago(j.last_success_at) : '—'}</td></tr>)
              : <tr><td colspan={3} class="muted">No job is registered for this dataset.</td></tr>}</tbody></table></div>}
        </div></section>

        <section class="card"><div class="card__head"><h2>Data quality</h2></div><div class="card__pad">
          {!q.run ? <p class="muted" style="margin:0">No data-quality run yet.</p> : !q.by_check.length ? <p class="muted" style="margin:0">No finding in the latest run ({fmtDateTime(q.run.finished_at)}).</p> :
            <><table class="t"><thead><tr><th>Check</th><th>Severity</th><th>Findings</th></tr></thead><tbody>{q.by_check.map((x) => <tr><td>{x.check_id.replace(/_/g, ' ')}</td><td>{x.severity}</td><td>{num(x.n)}</td></tr>)}</tbody></table>
              <p class="muted" style="font-size:12.5px; margin:8px 0 0">Latest run {fmtDateTime(q.run.finished_at)}; {num(q.records_with_findings)} records have at least one finding.</p></>}
        </div></section>

        <section class="card"><div class="card__head"><h2>Coverage</h2></div><div class="card__pad">
          {cov.restricted || !cov.day ? <p class="muted" style="margin:0">{cov.note}</p> : <>
            <dl class="kv">
              <div><dt>Records collected · published · awaiting review</dt><dd>{num(cov.figures.records_collected)} · {num(cov.figures.published)} · {num(cov.figures.awaiting_review)}</dd></div>
              <div><dt>Sources identified · registered · collected</dt><dd>{num(cov.figures.sources_identified)} · {num(cov.figures.sources_registered)} · {num(cov.figures.sources_collected)}</dd></div>
              <div><dt>Countries with records</dt><dd>{num(cov.figures.countries_covered)} ({num(cov.figures.countries_no_records_yet)} with no records collected yet)</dd></div>
              <div><dt>Countries with primary-source coverage</dt><dd>{num(cov.figures.countries_with_primary_source_coverage)}</dd></div>
            </dl>
            {cov.known_gaps.length > 0 && <details style="margin-top:8px"><summary>Known gaps ({cov.known_gaps.length})</summary><ul style="margin:6px 0 0; padding-left:18px; font-size:13px">{cov.known_gaps.map((g) => <li>{g}</li>)}</ul></details>}
            <p class="muted" style="font-size:12.5px; margin:8px 0 0">From the coverage run of {cov.day}. “No records collected yet” is never evidence that nothing happened.</p></>}
        </div></section>

        <section class="card"><div class="card__head"><h2>Exports</h2></div><div class="card__pad">
          {!L.exports.length ? <p class="muted" style="margin:0">This dataset has no download yet.</p> :
            <ul class="activity">{L.exports.map((e) => <li><span>{e.kind === 'admin' ? <a href={e.href}>{e.label}</a> : <><strong>{e.label}</strong><div class="muted" style="font-size:12px"><code>{e.href}</code> · public download behind the free reader account</div></>}</span></li>)}</ul>}
        </div></section>
      </div>

      <section class="card"><div class="card__head"><h2>Recent activity</h2></div><div class="card__pad">
        {!w.activity.length ? <p class="muted" style="margin:0">No recorded change yet.</p> :
          <ul class="activity">{w.activity.map((a) => <li><span>{a.link ? <a href={a.link}><strong>{a.title ?? a.subject_id}</strong></a> : <strong>{a.title ?? a.subject_id}</strong>}
            <div class="muted" style="font-size:12.5px">{a.action} · {a.actor}{a.note ? ` · ${a.note}` : ''}</div></span><time class="muted">{a.at ? ago(a.at) : '—'}</time></li>)}</ul>}
      </div></section>
    </div>
  );
}
