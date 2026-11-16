// Intelligence Hub → Sources: the registry of monitored websites, its coverage by country, and automatic suggestions.
import { useEffect, useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Pager, Field, Dialog, Tabs, Search, useDebounced, toast, errText, ago, fmtDateTime } from '../../ui.jsx';
import { GRADE, Select, Ext, num, hashQuery } from './common.jsx';

const CATEGORIES = { government: 'Government or ministry', regulator: 'Regulator or authority', parliament: 'Parliament', court: 'Court', gazette: 'Official gazette or legal repository', multilateral: 'International organisation', standards: 'Standards body', research: 'University or research institute', civil_society: 'Think tank or civil society', media: 'Newspaper or broadcaster', specialist: 'Specialist publication', wire: 'News agency', other: 'Other' };
const ROBOTS = { allowed: 'Allowed', disallowed: 'Disallowed by robots.txt', none: 'No robots.txt', error: 'robots.txt unreachable', unknown: 'Not checked yet', refused: 'Refused (not public)' };
const lines = (s) => s.split('\n').map((x) => x.trim()).filter(Boolean);

export default function Sources() {
  const [tab, setTab] = useState(hashQuery().get('tab') ?? 'registry');
  // Links within the page (a country tile → that country's sources) change only the query: follow them.
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const on = () => { setHash(location.hash); const q = hashQuery(); setTab(q.get('tab') ?? 'registry'); };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return (
    <div class="stack">
      <PageHeader title="Sources" sub="The websites the crawler monitors: official sources first (grade A), then institutional, academic and press sources. Secondary sources can point to developments but never establish a legal status on their own." />
      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'registry', label: 'Registry' }, { id: 'coverage', label: 'Coverage by country' }, { id: 'suggestions', label: 'Suggested sources' }]} />
      {tab === 'registry' && <Registry key={hash} />}
      {tab === 'coverage' && <Coverage />}
      {tab === 'suggestions' && <Suggestions />}
    </div>
  );
}

function Registry() {
  const hq = hashQuery();
  const [f, setF] = useState({ q: '', country: hq.get('country') ?? '', grade: '', method: '', attention: hq.get('attention') ?? '', active: '', page: 1 });
  const q = useDebounced(f.q);
  const qs = new URLSearchParams(Object.entries({ ...f, q }).filter(([, v]) => v !== '' && v !== 1)).toString();
  const { data, loading, reload } = useLoad(`/intel/sources${qs ? `?${qs}` : ''}`);
  const [adding, setAdding] = useState(false);
  const set = (p) => setF({ ...f, page: 1, ...p });
  const toggle = async (s) => { const r = await api('PATCH', `/intel/sources/${encodeURIComponent(s.id)}`, { active: !s.active }); if (!r.ok) return toast(errText(r), 'bad'); toast(s.active ? 'Source switched off' : 'Source switched on'); reload(); };
  return <>
    <div class="toolbar" style="margin:0">
      <Search value={f.q} onInput={(v) => set({ q: v })} placeholder="Name, address or ID" />
      <label class="row" style="gap:6px; font-size:13px">Country <input class="input" style="width:70px" maxLength={3} value={f.country} onInput={(e) => set({ country: e.currentTarget.value.toUpperCase() })} placeholder="e.g. AL" /></label>
      <Select label="Grade" value={f.grade} onChange={(v) => set({ grade: v })} options={GRADE} />
      <Select label="Method" value={f.method} onChange={(v) => set({ method: v })} options={data?.methods ?? {}} />
      <Select label="Show" value={f.active} onChange={(v) => set({ active: v })} options={{ 1: 'Switched on', 0: 'Switched off' }} />
      <label class="check"><input type="checkbox" checked={f.attention === '1'} onChange={(e) => set({ attention: e.currentTarget.checked ? '1' : '' })} />Needs attention</label>
      <span class="spacer" />
      <Button variant="primary" onClick={() => setAdding(true)}><Icon name="plus" size={15} />Add a source</Button>
    </div>
    <div class="card">
      {loading && !data ? <Loading /> : !data?.items.length ? <Empty icon="globe" title="No sources match" /> : <>
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Sources">
          <table class="t"><thead><tr><th>Source</th><th>Country</th><th>Grade</th><th>Method · every</th><th>Last success</th><th>Success</th><th>robots.txt</th><th>Documents</th><th><span class="sr">On or off</span></th></tr></thead>
            <tbody>{data.items.map((s) => <tr class={s.active ? '' : 'is-off'}>
              <td><a href={`#/hub/sources/${encodeURIComponent(s.id)}`}><strong>{s.name}</strong></a><div class="muted" style="font-size:12px">{s.id}</div></td>
              <td>{[s.country, ...(s.countries ?? []).filter((x) => x !== s.country)].filter(Boolean).join(', ') || '—'}</td>
              <td>{s.grade || '—'}</td>
              <td>{data.methods[s.crawl_method] ?? s.crawl_method}<div class="muted" style="font-size:12px">{s.frequency_hours} h · priority {s.priority}</div></td>
              <td class="muted">{s.last_success_at ? ago(s.last_success_at) : 'never'}{s.last_status === 'error' && <div class="err-text" style="font-size:12px">last crawl failed</div>}</td>
              <td>{s.success_rate == null ? '—' : `${s.success_rate}%`}</td>
              <td class="muted" style="font-size:12.5px">{ROBOTS[s.robots_status] ?? s.robots_status}</td>
              <td>{num(s.documents)}</td>
              <td><Button size="sm" variant="ghost" onClick={() => toggle(s)}>{s.active ? 'Switch off' : 'Switch on'}</Button></td>
            </tr>)}</tbody></table>
        </div>
        <Pager page={data.page} total={data.total} pageSize={data.pageSize} onPage={(p) => setF({ ...f, page: p })} />
      </>}
    </div>
    <SourceForm open={adding} onClose={() => setAdding(false)} meta={data} onSaved={(id) => { setAdding(false); location.hash = `#/hub/sources/${encodeURIComponent(id)}`; }} />
  </>;
}

const EMPTY = { name: '', homepage: '', country: '', countries: '', institution: '', category: 'government', grade: '', language: 'en', crawl_method: 'feed', feed_url: '', start_urls: '', include_patterns: '', frequency_hours: 24, priority: 5, active: true, ai_only: false, notes: '' };
export function SourceForm({ open, onClose, source, meta, onSaved }) {
  const init = source ? { ...EMPTY, ...Object.fromEntries(Object.entries(source).map(([k, v]) => [k, v ?? ''])), countries: (source.countries ?? []).join(', '), start_urls: (source.start_urls ?? []).join('\n'), include_patterns: (source.include_patterns ?? []).join('\n') } : EMPTY;
  const [v, setV] = useState(init);
  const [busy, setBusy] = useState(false);
  const [issues, setIssues] = useState([]);
  const set = (p) => setV({ ...v, ...p });
  const methods = meta?.methods ?? { feed: 'RSS or Atom feed', sitemap: 'XML sitemap', html_listing: 'Listing page (links)', pdf_index: 'Document repository (PDF links)', api: 'Public API', search: 'Search query', browser: 'JavaScript page' };
  const save = async () => {
    setBusy(true);
    const body = { name: v.name.trim(), homepage: v.homepage.trim(), country: v.country.trim().toUpperCase() || null, countries: v.countries.split(',').map((x) => x.trim().toUpperCase()).filter(Boolean), institution: v.institution || null, category: v.category,
      ...(v.grade ? { grade: v.grade } : {}), language: v.language || undefined, crawl_method: v.crawl_method, feed_url: v.feed_url.trim() || null, start_urls: lines(v.start_urls), include_patterns: lines(v.include_patterns),
      frequency_hours: Number(v.frequency_hours), priority: Number(v.priority), active: !!v.active, ai_only: !!v.ai_only, notes: v.notes || null };
    const r = await api(source ? 'PUT' : 'POST', source ? `/intel/sources/${encodeURIComponent(source.id)}` : '/intel/sources', body);
    setBusy(false);
    if (!r.ok) { setIssues(r.data?.issues ?? []); return toast(r.data?.issues?.[0] ?? errText(r), 'bad'); }
    toast(source ? 'Source saved' : 'Source added — test it, then crawl it'); onSaved(source?.id ?? r.data.id);
  };
  return (
    <Dialog open={open} onClose={onClose} title={source ? `Edit ${source.name}` : 'Add a source'} wide
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} disabled={!v.name.trim() || !v.homepage.trim()} onClick={save}>{source ? 'Save' : 'Add source'}</Button></>}>
      {issues.length > 0 && <div class="notice notice--red" role="alert"><Icon name="alert" size={16} /><span>{issues.join(' · ')}</span></div>}
      <Field label="Name"><input class="input" value={v.name} onInput={(e) => set({ name: e.currentTarget.value })} placeholder="e.g. Ministry of Digital Affairs: news" /></Field>
      <Field label="Website" hint="The site’s home page (https://…). robots.txt is checked on this site."><input class="input" type="url" value={v.homepage} onInput={(e) => set({ homepage: e.currentTarget.value })} /></Field>
      <div class="grid grid--2" style="gap:12px">
        <Field label="Main country" hint="ISO code, EU or INT."><input class="input" maxLength={3} value={v.country} onInput={(e) => set({ country: e.currentTarget.value })} /></Field>
        <Field label="Also covers" hint="Other country codes, comma-separated (e.g. a regional body)."><input class="input" value={v.countries} onInput={(e) => set({ countries: e.currentTarget.value })} /></Field>
        <Field label="Type of source"><select class="select" value={v.category} onChange={(e) => set({ category: e.currentTarget.value })}>{Object.entries(CATEGORIES).map(([k, l]) => <option value={k}>{l}</option>)}</select></Field>
        <Field label="Credibility grade" hint="Leave empty to derive it from the type."><select class="select" value={v.grade} onChange={(e) => set({ grade: e.currentTarget.value })}><option value="">From the type</option>{Object.entries(GRADE).map(([k, l]) => <option value={k}>{l}</option>)}</select></Field>
        <Field label="Institution (optional)"><input class="input" value={v.institution} onInput={(e) => set({ institution: e.currentTarget.value })} /></Field>
        <Field label="Main language" hint="ISO 639-1, e.g. sq, de, zh."><input class="input" maxLength={5} value={v.language} onInput={(e) => set({ language: e.currentTarget.value })} /></Field>
      </div>
      <Field label="How to read it" hint="Prefer a feed, sitemap or API; a listing page is read for links that mention AI."><select class="select" value={v.crawl_method} onChange={(e) => set({ crawl_method: e.currentTarget.value })}>{Object.entries(methods).map(([k, l]) => <option value={k}>{l}</option>)}</select></Field>
      {['feed', 'api', 'search'].includes(v.crawl_method) && <Field label="Feed or API address" hint="Leave empty to discover the feed on the website automatically."><input class="input" type="url" value={v.feed_url} onInput={(e) => set({ feed_url: e.currentTarget.value })} /></Field>}
      {!['feed', 'api', 'search'].includes(v.crawl_method) && <Field label="Pages to read" hint="One address per line: listing pages, document repositories or sitemaps."><textarea class="textarea" value={v.start_urls} onInput={(e) => set({ start_urls: e.currentTarget.value })} /></Field>}
      <Field label="Always include addresses matching (optional)" hint="One pattern per line, e.g. /legislation/ — such links are kept even without an AI word in their title."><textarea class="textarea" style="min-height:60px" value={v.include_patterns} onInput={(e) => set({ include_patterns: e.currentTarget.value })} /></Field>
      <div class="grid grid--2" style="gap:12px">
        <Field label="Read every (hours)"><input class="input" type="number" min="1" max="720" value={v.frequency_hours} onInput={(e) => set({ frequency_hours: e.currentTarget.value })} /></Field>
        <Field label="Priority" hint="1 is read first."><input class="input" type="number" min="1" max="9" value={v.priority} onInput={(e) => set({ priority: e.currentTarget.value })} /></Field>
      </div>
      <label class="check"><input type="checkbox" checked={!!v.ai_only} onChange={(e) => set({ ai_only: e.currentTarget.checked })} />This feed publishes only on AI (keep every entry)</label>
      <label class="check"><input type="checkbox" checked={!!v.active} onChange={(e) => set({ active: e.currentTarget.checked })} />Switched on</label>
      <Field label="Notes for the team (optional)"><textarea class="textarea" style="min-height:60px" value={v.notes} onInput={(e) => set({ notes: e.currentTarget.value })} /></Field>
    </Dialog>
  );
}

export function SourceDetail({ id }) {
  const { data, loading, reload } = useLoad(`/intel/sources/${encodeURIComponent(id)}`);
  const { data: meta } = useLoad('/intel/sources?page=1&q=__none__');
  const [editing, setEditing] = useState(false);
  const [test, setTest] = useState(null);
  const [busy, setBusy] = useState('');
  if (loading && !data) return <div class="card"><Loading /></div>;
  if (!data) return <><PageHeader title="Source not found" /><div class="card"><Empty title="Check the address, or go back to the list." /></div></>;
  const s = data.source;
  const runTest = async () => { setBusy('test'); setTest(null); const r = await api('POST', `/intel/sources/${encodeURIComponent(id)}/test`); setBusy(''); if (!r.ok) return toast(errText(r), 'bad'); setTest(r.data); };
  const crawl = async (mode) => { setBusy(mode); const r = await api('POST', '/intel/jobs', { type: 'crawl_source', source_id: id, mode }); setBusy(''); if (!r.ok) return toast(errText(r), 'bad'); toast(r.data.queued ? 'Crawl queued — see the Crawler page' : 'A crawl of this source is already queued'); };
  const remove = async () => { if (!confirm(`Delete “${s.name}”? It stops being crawled; documents already found are kept.`)) return; const r = await api('DELETE', `/intel/sources/${encodeURIComponent(id)}`); if (!r.ok) return toast(errText(r), 'bad'); toast('Source deleted'); location.hash = '#/hub/sources'; };
  return (
    <div class="stack">
      <PageHeader back={{ href: '#/hub/sources', label: 'Sources' }} title={s.name} sub={<>{s.deleted_at ? 'Deleted. ' : !s.active ? 'Switched off. ' : ''}<Ext href={s.homepage} /></>}
        actions={<><Button loading={busy === 'test'} onClick={runTest}><Icon name="eye" size={15} />Test</Button><Button variant="primary" loading={busy === 'incremental'} onClick={() => crawl('incremental')}>Crawl now</Button>
          <Button loading={busy === 'full'} onClick={() => crawl('full')}>Full crawl</Button><Button onClick={() => setEditing(true)}><Icon name="edit" size={15} />Edit</Button><Button variant="ghost" onClick={remove}><Icon name="trash" size={15} />Delete</Button></>} />
      {test && <section class="card"><div class="card__head"><h2>Test result</h2><span class={`pill pill--${test.ok ? 'ok' : 'bad'}`}>{test.ok ? 'Readable' : 'Problem'}</span></div>
        <div class="card__pad stack" style="gap:8px">
          <p style="margin:0">{test.note}. robots.txt: {ROBOTS[test.robots] ?? test.robots}. {test.listed} entries found, {test.relevant} look relevant to AI. Nothing was stored.</p>
          {test.sample.length > 0 && <ul style="margin:0; padding-left:18px; font-size:13.5px">{test.sample.map((x) => <li><Ext href={x.url}>{x.title || x.url}</Ext>{x.published && <span class="muted"> · {x.published}</span>}</li>)}</ul>}
        </div></section>}
      <div class="grid grid--2">
        <section class="card card__pad"><h2 class="nr-h">Settings</h2>
          <dl class="kv">
            <div><dt>ID</dt><dd>{s.id}</dd></div><div><dt>Countries</dt><dd>{[s.country, ...s.countries.filter((x) => x !== s.country)].filter(Boolean).join(', ') || '—'}</dd></div>
            <div><dt>Type · grade</dt><dd>{CATEGORIES[s.category] ?? s.category ?? '—'} · {GRADE[s.grade] ?? 'from type'}</dd></div>
            <div><dt>Method</dt><dd>{meta?.methods?.[s.crawl_method] ?? s.crawl_method}</dd></div>
            <div><dt>Reads</dt><dd>{s.feed_url ? <Ext href={s.feed_url} /> : (s.start_urls ?? []).map((u) => <div><Ext href={u} /></div>)}{!s.feed_url && !(s.start_urls ?? []).length && '— (discovered from the website)'}</dd></div>
            <div><dt>Schedule</dt><dd>every {s.frequency_hours} hours · priority {s.priority}</dd></div>
            <div><dt>Languages</dt><dd>{[s.language, ...(s.languages ?? [])].filter(Boolean).join(', ') || '—'}</dd></div>
            {s.notes && <div><dt>Notes</dt><dd>{s.notes}</dd></div>}
          </dl></section>
        <section class="card card__pad"><h2 class="nr-h">Health</h2>
          <dl class="kv">
            <div><dt>robots.txt</dt><dd>{ROBOTS[s.robots_status] ?? s.robots_status}{s.robots_checked_at ? ` · checked ${ago(s.robots_checked_at)}` : ''}</dd></div>
            <div><dt>Last crawl</dt><dd>{s.last_fetched_at ? fmtDateTime(s.last_fetched_at) : 'never'}{s.last_status ? ` · ${s.last_status}` : ''}</dd></div>
            <div><dt>Last success</dt><dd>{s.last_success_at ? fmtDateTime(s.last_success_at) : 'never'}</dd></div>
            <div><dt>Last new content</dt><dd>{s.last_change_at ? fmtDateTime(s.last_change_at) : '—'}</dd></div>
            <div><dt>Crawls</dt><dd>{s.hub_crawls} · {s.hub_failures} failed</dd></div>
            {s.last_error && <div><dt>Last error</dt><dd class="err-text">{s.last_error}</dd></div>}
          </dl></section>
      </div>
      <section class="card"><div class="card__head"><h2>Crawl history</h2></div>
        {!data.events.length ? <p class="card__pad muted" style="margin:0">Not crawled yet.</p> :
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Crawl history"><table class="t t--mini"><thead><tr><th>When</th><th>Result</th><th>Found</th><th>New</th><th>Changed</th><th>Details</th></tr></thead>
            <tbody>{data.events.map((e) => <tr><td>{fmtDateTime(e.at)}</td><td>{e.ok ? 'OK' : <span class="err-text">Failed</span>}</td><td>{e.found}</td><td>{e.new_docs}</td><td>{e.changed}</td><td class="muted">{e.message}{e.job_id && <> · <a href={`#/hub/jobs/${e.job_id}`}>job #{e.job_id}</a></>}</td></tr>)}</tbody></table></div>}</section>
      <div class="grid grid--2">
        <section class="card"><div class="card__head"><h2>Latest documents</h2><a class="muted" style="font-size:13px" href={`#/hub/documents?source=${encodeURIComponent(id)}`}>All →</a></div>
          {!data.documents.length ? <p class="card__pad muted" style="margin:0">None yet.</p> : <ul class="activity">{data.documents.map((d) => <li style="flex-direction:column; gap:2px"><a href={`#/hub/documents/${d.id}`}>{d.title_en || d.title || d.url}</a><span class="muted" style="font-size:12px">{d.state} · {d.language ?? '?'} · {ago(d.first_seen_at)}</span></li>)}</ul>}</section>
        <section class="card"><div class="card__head"><h2>Extraction failures</h2></div>
          {!data.failures.length ? <p class="card__pad muted" style="margin:0">None.</p> : <ul class="activity">{data.failures.map((d) => <li style="flex-direction:column; gap:2px"><a href={`#/hub/documents/${d.id}`}>{d.url}</a><span class="err-text" style="font-size:12px">{d.error ?? `HTTP ${d.http_status}`}</span></li>)}</ul>}</section>
      </div>
      {editing && <SourceForm open source={s} meta={meta} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); reload(); }} />}
    </div>
  );
}

function Coverage() {
  const { data, loading } = useLoad('/intel/sources/coverage');
  const [region, setRegion] = useState('');
  if (loading && !data) return <div class="card"><Loading /></div>;
  if (!data) return null;
  const regions = [...new Set(data.items.map((c) => c.region))];
  const items = data.items.filter((c) => !region || c.region === region);
  const tone = (c) => (c.official >= 3 ? 'ok' : c.official >= 1 ? 'work' : 'new');
  return <>
    <div class="grid grid--4">
      <div class="card card__pad stat"><span>Countries with 3+ official sources</span><strong>{data.summary.adequate}</strong></div>
      <div class="card card__pad stat"><span>Countries with one official source</span><strong>{data.summary.one}</strong></div>
      <div class="card card__pad stat"><span>Countries with no source</span><strong class="is-red">{data.summary.none}</strong></div>
    </div>
    <div class="toolbar" style="margin:0"><Select label="Region" value={region} onChange={setRegion} options={Object.fromEntries(regions.map((r) => [r, r]))} /></div>
    <section class="card card__pad">
      <h2 class="nr-h">Official sources per country</h2>
      <p class="muted" style="margin:0 0 12px; font-size:13px">Each tile shows the number of official sources (grade A) and of all sources. Three or more official sources is adequate; select a country to see and add its sources.</p>
      <ul class="ih-tiles">{items.map((c) => <li><a class={`ih-tile ih-tile--${tone(c)}`} href={`#/hub/sources?country=${c.code}`}><strong>{c.code}</strong><span>{c.name}</span><b>{c.official} official · {c.sources} all</b></a></li>)}</ul>
    </section>
  </>;
}

function Suggestions() {
  const [status, setStatus] = useState('pending');
  const { data, loading, reload } = useLoad(`/intel/suggestions?status=${status}`);
  const decide = async (s, action) => {
    const r = await api('POST', `/intel/suggestions/${s.id}`, { action });
    if (!r.ok) return toast(errText(r), 'bad');
    toast(action === 'add' ? 'Added to the registry and queued for a first crawl' : 'Dismissed'); reload();
  };
  return <>
    <p class="muted" style="margin:0">Official-looking websites the crawler found linked from the documents it read, and which are not in the registry yet. Adding one creates a source (feed discovery on its home page) and crawls it; check its settings afterwards.</p>
    <div class="chips" role="group" aria-label="Status">{[['pending', 'Waiting'], ['dismissed', 'Dismissed']].map(([v, l]) => <button type="button" class="chip" aria-pressed={status === v} onClick={() => setStatus(v)}>{l}</button>)}</div>
    <div class="card">{loading && !data ? <Loading /> : !data?.items.length ? <Empty icon="globe" title="No suggestions" /> :
      <div class="table-wrap" tabIndex={0} role="region" aria-label="Suggested sources"><table class="t"><thead><tr><th>Website</th><th>Country</th><th>Why</th><th>Seen</th><th><span class="sr">Actions</span></th></tr></thead>
        <tbody>{data.items.map((s) => <tr><td><Ext href={s.url}>{s.domain}</Ext><div class="muted" style="font-size:12px">{s.name}</div></td><td>{s.country_name ?? '—'}</td><td class="muted" style="font-size:13px">{s.reason}</td><td>{s.seen}×</td>
          <td>{s.status === 'pending' && <div class="row" style="gap:6px; flex-wrap:nowrap"><Button size="sm" variant="primary" onClick={() => decide(s, 'add')}>Add</Button><Button size="sm" variant="ghost" onClick={() => decide(s, 'dismiss')}>Dismiss</Button></div>}</td></tr>)}</tbody></table></div>}</div>
  </>;
}
