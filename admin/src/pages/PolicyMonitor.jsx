import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Pager, Search, Tabs, Icon, useDebounced, fmtDate, ago, toast, errText } from '../ui.jsx';
import { Headlines, Sources, KINDS } from './News.jsx';
import { NewDocDialog } from './HubLibrary.jsx';

const KIND_TAG = { rss: 'Official', gdelt: 'Press', federal_register: 'Federal Register' };

function Queue() {
  const [review, setReview] = useState('new');
  const [kind, setKind] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const dq = useDebounced(q);
  const { data, loading, reload } = useLoad(`/hub/found?review=${review}&kind=${kind}&q=${encodeURIComponent(dq)}&page=${page}`);
  const { data: dash, reload: reloadDash } = useLoad('/dashboard');
  const [adding, setAdding] = useState(null);
  const [busy, setBusy] = useState('');

  const crawl = async () => {
    setBusy('crawl');
    const r = await api('POST', '/hub/crawl');
    setBusy('');
    if (!r.ok) return toast(errText(r), 'bad');
    toast(`Checked ${r.data.sources} source${r.data.sources === 1 ? '' : 's'} — ${r.data.added} new item${r.data.added === 1 ? '' : 's'}`);
    reload(); reloadDash();
  };
  const mark = async (item, action) => {
    const r = await api('POST', `/hub/found/${item.id}/${action}`);
    if (!r.ok) return toast(errText(r), 'bad');
    toast(action === 'dismiss' ? 'Marked as not relevant' : 'Back in the queue'); reload();
  };
  const c = data?.counts ?? {};
  return <>
    <div class="card card__pad row" style="margin-bottom:16px">
      <Icon name="globe" size={22} />
      <div style="flex:1; min-width:220px"><strong>The crawler</strong><div class="muted" style="font-size:13px">Checks official feeds, world press (GDELT) and the US Federal Register every 30–60 minutes. Last run {ago(dash?.hub?.last_crawl)}.</div></div>
      <Button variant="primary" loading={busy === 'crawl'} onClick={crawl}><Icon name="refresh" size={16} />Run the crawler now</Button>
    </div>
    <div class="toolbar">
      <div class="chips" role="group" aria-label="Show">
        {[['new', `To review${c.new != null ? ` (${c.new})` : ''}`], ['added', 'Added to the Hub'], ['dismissed', 'Not relevant']].map(([v, l]) => <button type="button" class="chip" aria-pressed={review === v} onClick={() => { setReview(v); setPage(1); }}>{l}</button>)}
      </div>
      <select class="select" aria-label="Source kind" value={kind} onChange={(e) => { setKind(e.currentTarget.value); setPage(1); }}><option value="">All kinds of source</option>{Object.entries(KINDS).map(([k, v]) => <option value={k}>{v.label}</option>)}</select>
      <Search value={q} onInput={(v) => { setQ(v); setPage(1); }} placeholder="Search titles" />
    </div>
    <div class="card">
      {loading && !data ? <Loading /> : !data?.items.length ? <Empty icon="globe" title={review === 'new' ? 'Nothing waiting for review' : 'Nothing here'} text={review === 'new' ? 'New items appear after the next crawl.' : undefined} /> : <>
        <ul class="activity">
          {data.items.map((i) => (
            <li style="flex-wrap:wrap; align-items:flex-start; gap:10px 16px; padding:14px 20px">
              <div style="flex:1; min-width:260px">
                <a href={i.url} target="_blank" rel="noopener noreferrer" style="color:var(--ink); font-weight:600; text-decoration:none">{i.title} <Icon name="ext" size={13} /></a>
                <div class="muted" style="font-size:12.5px; margin-top:3px">{i.source} · {fmtDate(i.published_at)}{i.summary ? ` · ${i.summary.slice(0, 140)}` : ''}</div>
                <div style="margin-top:6px"><span class={`tag`} style="margin-right:4px">{KIND_TAG[i.kind] ?? i.kind}</span>{[...i.jurisdictions, ...i.topics].map((t) => <span class="tag" style="margin:0 4px 4px 0">{t}</span>)}</div>
              </div>
              <div class="row" style="gap:6px">
                {i.review === 'new' && <><Button size="sm" variant="primary" onClick={() => setAdding(i)}><Icon name="plus" size={14} />Add to Hub</Button><Button size="sm" variant="ghost" onClick={() => mark(i, 'dismiss')}>Not relevant</Button></>}
                {i.review === 'dismissed' && <Button size="sm" onClick={() => mark(i, 'restore')}>Back to review</Button>}
                {i.review === 'added' && i.hub_document_id && <a class="btn btn--secondary btn--sm" href={`#/hub/${i.hub_document_id}`}>Open document</a>}
              </div>
            </li>
          ))}
        </ul>
        <Pager page={data.page} total={data.total} pageSize={data.pageSize} onPage={setPage} />
      </>}
    </div>
    <NewDocDialog open={!!adding} from={adding} onClose={() => setAdding(null)} onCreated={() => { setAdding(null); reload(); }} />
  </>;
}

export default function PolicyMonitor() {
  const [tab, setTab] = useState('queue');
  return (
    <div>
      <PageHeader title="Policy monitor" sub="The Intelligence Hub’s intake: the crawler finds new laws, rulings, guidance and coverage worldwide; you decide what enters the Hub library. Official headlines also feed the public AI Policy News." />
      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'queue', label: 'Found by the crawler' }, { id: 'sources', label: 'Sources' }, { id: 'newsroom', label: 'AI Policy News (public)' }]} />
      {tab === 'queue' && <Queue />}
      {tab === 'sources' && <Sources />}
      {tab === 'newsroom' && <Headlines />}
    </div>
  );
}
