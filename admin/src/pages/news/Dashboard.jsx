// AIPolicy News → Dashboard: the newsroom's state now, counted from the database at request time.
import { useLoad, PageHeader, Loading, Empty, Button, Icon, ago, fmtDateTime } from '../../ui.jsx';
import { Stat, HBars, DayCols, num, usd, href, usePoll } from './common.jsx';

export default function NewsDashboard() {
  const { data: d, loading, reload } = useLoad('/news/overview');
  usePoll(reload, 30_000);
  if (loading && !d) return <div class="card"><Loading rows={8} /></div>;
  if (!d) return <div class="card"><Empty title="Could not load the newsroom" /></div>;
  const t = d.today, n = d.now, sp = d.spend, b = sp.budget ?? {};
  const over = (v, lim) => lim != null && v >= lim;
  return (
    <div class="stack">
      <PageHeader title="Newsroom dashboard" sub="What the crawler, the editorial engine and the writers did today, and what waits for a person. Counted from the database now; refreshes every 30 seconds."
        actions={<Button onClick={reload}><Icon name="refresh" size={15} />Refresh</Button>} />
      <div class="notice" role="note"><Icon name="info" size={18} /><span>The newsroom makes its AI calls once a day, in one window, and writes up to five articles for review. <a href={href('daily-runs')}>Daily runs</a> shows each day’s articles, cost and why fewer than five.</span></div>
      {d.paused && <div class="notice notice--warn" role="status"><Icon name="alert" size={18} /><span><strong>The newsroom is paused.</strong> Queued crawls and writing wait until it is resumed in the control centre.</span></div>}
      <div class="grid grid--4">
        <Stat label="Articles awaiting review" value={n.awaiting_review} href={href('articles', { status: 'awaiting_verification' })} warn={n.awaiting_review > 0} sub={`${num(n.scheduled)} scheduled`} />
        <Stat label="Published today" value={t.published} sub={`target ${d.edition.target} a day, at most ${d.edition.max}`} href={href('articles', { status: 'published' })} />
        <Stat label="Candidate stories (4 days)" value={n.candidates} sub={`${num(n.awaiting_generation)} selected, waiting to be written`} href={href('candidates')} />
        <Stat label="Sources monitored" value={d.sources.active} sub={`${num(d.sources.total)} registered · ${num(d.sources.errors)} with errors · ${num(d.sources.never)} not read yet`} href={href('sources')} warn={d.sources.errors > 0} />
        <Stat label="AI spend today" value={usd(sp.today, 2) ?? '$0.00'} sub={`${b.dailyUsd != null ? `of $${b.dailyUsd} a day` : 'no daily limit'} · ${num(sp.callsToday)} calls${sp.unpricedToday ? ` · ${sp.unpricedToday} without a price` : ''}`} href={href('costs')} warn={over(sp.today, b.dailyUsd)} />
        <Stat label="AI spend this month" value={usd(sp.month, 2) ?? '$0.00'} sub={b.monthlyUsd != null ? `of $${b.monthlyUsd} a month` : 'no monthly limit'} href={href('costs')} warn={over(sp.month, b.monthlyUsd)} />
        <Stat label="Average editorial score (7 days)" value={n.avg_score ?? '—'} sub="0–100, weighted dimensions" />
        <Stat label="Average cost per article (30 days)" value={n.avg_article_cost == null ? 'price not set' : usd(n.avg_article_cost)} sub="writing and second review" />
      </div>
      <section class="card"><div class="card__head"><h2>Today’s pipeline</h2><span class="muted" style="font-size:12.5px">UTC day</span></div>
        <div class="nw-funnel">
          {[['Items collected', t.discovered], ['Dropped by rules', t.filtered], ['New stories (clusters)', t.stories], ['Duplicates', t.duplicates], ['Assessed by AI', t.assessed],
            ['Selected', t.selected], ['Written', t.generated], ['Published', t.published], ['Rejected', t.rejected]].map(([l, v]) => <div><strong>{num(v)}</strong><span>{l}</span></div>)}
        </div>
        <p class="card__pad muted" style="margin:0; font-size:13px; padding-top:0">Last completed cycle: {n.last_cycle ? `${ago(n.last_cycle)} (${fmtDateTime(n.last_cycle)})` : 'none yet'} · jobs running {num(n.running)}, queued {num(n.queued)} — <a href={href('control')}>control centre</a></p>
      </section>
      <div class="grid grid--2">
        <section class="card card__pad"><h2 class="nr-h">Discovery, last 30 days</h2>
          <DayCols label="Items collected per day, last 30 days" rows={d.charts.discovery} series={[{ key: 'items', label: 'items collected', tone: 'a' }]} />
          <h3 class="nr-h" style="margin-top:16px; font-size:13.5px">Publication frequency</h3>
          <DayCols label="Articles published per day, last 30 days" height={70} rows={d.charts.discovery} series={[{ key: 'published', label: 'published', tone: 'c' }]} /></section>
        <section class="card card__pad"><h2 class="nr-h">AI cost per day, last 30 days</h2>
          <DayCols label="AI cost in US dollars per day, last 30 days" rows={d.charts.costs} series={[{ key: 'usd', label: 'US dollars', tone: 'a' }]} fmt={(v) => usd(v, 2)} />
          <p class="muted" style="margin:8px 0 0; font-size:12.5px">Calls to a model without a price count as $0 here; see AI costs.</p>
          <h3 class="nr-h" style="margin-top:16px; font-size:13.5px">Crawls per day, last 14 days</h3>
          <DayCols label="Crawl jobs per day, succeeded and failed" height={70} rows={d.charts.crawls} series={[{ key: 'ok', label: 'succeeded', tone: 'a' }, { key: 'failed', label: 'failed', tone: 'c' }]} /></section>
      </div>
      <div class="grid grid--2">
        <section class="card card__pad"><h2 class="nr-h">Published by category (90 days)</h2><HBars label="Published articles by category" rows={d.charts.byCategory} empty="Nothing published yet." /></section>
        <section class="card card__pad"><h2 class="nr-h">Published by country (90 days)</h2><HBars label="Published articles by country" rows={d.charts.byCountry} empty="Nothing published yet." /></section>
      </div>
      <section class="card card__pad"><h2 class="nr-h">Source contribution (90 days)</h2>
        <p class="muted" style="margin:-6px 0 10px; font-size:12.5px">Published articles each source contributed evidence to.</p>
        <HBars label="Published articles per source" rows={d.charts.sources} empty="Nothing published yet." /></section>
    </div>
  );
}
