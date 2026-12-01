// Intelligence Hub → Overview: the real state of the system (counts from the database, never estimates).
import { useLoad, PageHeader, Loading, Empty, Icon, ago, fmtDateTime, SheetBlock, FigFrame } from '../../ui.jsx';
import { DayBars, Meter, JOB_TYPE, num } from './common.jsx';

const Stat = ({ label, value, sub, href, warn }) => {
  const inner = <><span>{label}</span><strong class={warn ? 'is-red' : ''}>{num(value)}</strong>{sub && <small class="muted">{sub}</small>}</>;
  return href ? <a class="card card__pad stat stat--link" href={href}>{inner}</a> : <div class="card card__pad stat">{inner}</div>;
};

export default function IntelOverview() {
  const { data: d, loading } = useLoad('/intel/overview');
  if (loading && !d) return <div class="card"><Loading rows={8} /></div>;
  if (!d) return <div class="card"><Empty title="Could not load the Intelligence Hub" /></div>;
  return (
    <div class="stack">
      <PageHeader title="Overview" eyebrow="Intelligence Hub · overview"
        block={<SheetBlock tag="Crawler" cells={[{ k: 'State', v: d.paused ? <span class="pill pill--stale">Paused</span> : <span class="pill pill--live">Running</span> }, { k: 'Last successful crawl', v: d.last_success ? ago(d.last_success) : 'none yet' }]} />}
        sub="What the crawler and the processing pipeline are doing, and what waits for a person. Every number is counted from the database now." />
      {d.paused && <div class="notice notice--warn" role="status"><Icon name="alert" size={18} /><span><strong>The crawler is paused.</strong> Queued jobs wait until an admin resumes it on the Crawler page.</span></div>}
      <FigFrame label="Counts" note="counted from the database now">
      <div class="grid grid--4">
        <Stat label="Waiting for verification" value={d.awaiting_verification} sub={`${num(d.awaiting_high)} high-impact (legal status, new laws)`} href="#/hub/verify" warn={d.awaiting_high > 0} />
        <Stat label="Published records" value={d.published} href="#/hub/records" />
        <Stat label="Documents waiting to be processed" value={d.awaiting_processing} href="#/hub/documents" />
        <Stat label="Documents found today" value={d.documents_today} href="#/hub/documents" />
        <Stat label="Jobs running / queued" value={d.jobs_running} sub={`${num(d.jobs_queued)} queued`} href="#/hub/crawler" />
        <Stat label="Jobs done in 24 hours" value={d.jobs_done_24h} sub={`${num(d.jobs_failed_24h)} failed`} href="#/hub/crawler" warn={d.jobs_failed_24h > 0} />
        <Stat label="Sources monitored" value={d.sources_active} sub={`${num(d.sources)} in the registry · ${num(d.countries)} countries`} href="#/hub/sources" />
        <Stat label="Duplicates detected" value={d.duplicates} sub={`${num(d.processing_errors)} processing errors`} href="#/hub/documents" />
      </div>
      </FigFrame>
      <p class="muted" style="margin:0; font-size:13px">Last successful crawl: {d.last_success ? `${ago(d.last_success)} (${fmtDateTime(d.last_success)})` : 'none yet — the worker crawls sources on their schedule, or start one on the Crawler page.'}</p>
      <div class="grid grid--2">
        <section class="card card__pad"><h2 class="nr-h">Documents per day</h2>
          <DayBars label="Documents per day, last 30 days" rows={d.docsDaily} series={[{ key: 'processed', label: 'processed', tone: 'a' }, { key: 'irrelevant', label: 'not relevant', tone: 'b' }]} /></section>
        <section class="card card__pad"><h2 class="nr-h">Jobs per day</h2>
          <DayBars label="Jobs per day, last 30 days" rows={d.jobsDaily} series={[{ key: 'ok', label: 'succeeded', tone: 'a' }, { key: 'failed', label: 'failed', tone: 'c' }]} /></section>
      </div>
      <div class="grid grid--2">
        <section class="card"><div class="card__head"><h2>Countries with too little coverage</h2><a href="#/hub/countries" class="muted" style="font-size:13px">{num(d.lowCoverageTotal)} in total →</a></div>
          {!d.lowCoverage.length ? <p class="card__pad muted" style="margin:0">Every priority country has at least basic coverage.</p> :
            <div class="table-wrap" tabIndex={0} role="region" aria-label="Priority countries with low coverage"><table class="t t--mini"><thead><tr><th>Country</th><th>Coverage</th><th>Gaps</th></tr></thead>
              <tbody>{d.lowCoverage.slice(0, 12).map((c) => <tr><td><a href={`#/hub/countries?c=${c.code}`}>{c.name}</a></td><td><Meter value={c.score} label="Coverage" /></td><td class="muted">{c.gaps.join(' · ') || '—'}</td></tr>)}</tbody></table></div>}</section>
        <section class="card"><div class="card__head"><h2>Sources needing attention</h2><a href="#/hub/sources?attention=1" class="muted" style="font-size:13px">All →</a></div>
          {!d.attention.length ? <p class="card__pad muted" style="margin:0">No failing or blocked sources.</p> :
            <ul class="activity">{d.attention.map((s) => <li style="flex-direction:column; gap:2px"><a href={`#/hub/sources/${encodeURIComponent(s.id)}`}><strong>{s.name}</strong></a>
              <span class="muted" style="font-size:12.5px">{s.robots_status === 'disallowed' ? 'robots.txt disallows crawling' : s.last_error ? `Error: ${s.last_error}` : `${s.hub_failures} of ${s.hub_crawls} crawls failed`}{s.last_success_at ? ` · last success ${ago(s.last_success_at)}` : ''}</span></li>)}</ul>}</section>
      </div>
      <div class="grid grid--2">
        <section class="card"><div class="card__head"><h2>Recent errors</h2></div>
          {!d.errors.length ? <p class="card__pad muted" style="margin:0">No errors logged.</p> :
            <ul class="activity">{d.errors.map((e) => <li style="flex-direction:column; gap:2px"><a href={`#/hub/jobs/${e.job_id}`}>{JOB_TYPE[e.type] ?? e.type} #{e.job_id}{e.source_id ? ` · ${e.source_id}` : ''}</a><span class="muted" style="font-size:12.5px">{e.message}</span><time class="muted" style="font-size:12px">{ago(e.at)}</time></li>)}</ul>}</section>
        <section class="card"><div class="card__head"><h2>Recent activity</h2><a href="#/hub/audit" class="muted" style="font-size:13px">Audit trail →</a></div>
          {!d.activity.length ? <p class="card__pad muted" style="margin:0">Nothing yet.</p> :
            <ul class="activity">{d.activity.map((a) => <li style="flex-direction:column; gap:2px"><span><strong>{a.actor}</strong> · {a.action}</span>{a.target && <span class="muted" style="font-size:12.5px">{a.target}</span>}<time class="muted" style="font-size:12px">{ago(a.at)}</time></li>)}</ul>}</section>
      </div>
    </div>
  );
}
