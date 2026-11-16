// AIPolicy News → Sources: the registry of publications, feeds, institutions and search APIs the newsroom monitors.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Dialog, Field, Pager, Search, toast, ago, fmtDateTime, useDebounced } from '../../ui.jsx';
import { Pill, HEALTH, KIND, CATEGORY, TIER, STATUS, JOB, Select, Ext, num, msg, statLine, hashQuery, href } from './common.jsx';
import { DEMO } from 'backend';

const blank = { name: '', homepage: '', kind: 'rss', feed_url: '', newsroom_url: '', query: '', country: '', language: '', category: 'media', tier: 2, editorial_relevance: 3, news_every_minutes: 60, priority: 5, active: true, ai_only: false, image_policy: 'none', image_licence: '', image_licence_url: '', image_attribution: '', notes: '' };

export default function NewsSources() {
  const [f, setF] = useState({ q: '', country: '', category: '', health: hashQuery().get('health') ?? '', suggested: hashQuery().get('suggested') ?? '', page: 1 });
  const dq = useDebounced(f.q);
  const qs = new URLSearchParams(Object.entries({ ...f, q: dq }).filter(([, v]) => v !== '' && v !== 1)).toString();
  const { data, loading, reload } = useLoad(`/news/sources${qs ? `?${qs}` : ''}`);
  const [edit, setEdit] = useState(null);
  const [detail, setDetail] = useState(null);
  const set = (p) => setF({ ...f, page: 1, ...p });
  return (
    <div class="stack">
      <PageHeader title="Sources" sub="News organisations, specialist publications, official newsrooms and search APIs. Each source is read at its own frequency; official primary sources are preferred for government and regulatory news."
        actions={<><Button onClick={() => set({ suggested: f.suggested ? '' : '1' })}>{f.suggested ? 'Back to the registry' : 'Suggested sources'}</Button><Button variant="primary" onClick={() => setEdit({ ...blank })}><Icon name="plus" size={15} />Add a source</Button></>} />
      {f.suggested && <div class="notice notice--info"><Icon name="info" size={18} /><span>Domains that keep reporting stories the engine assessed, found through the press search. They are not crawled until you switch one on (review its credibility first).</span></div>}
      <div class="toolbar" style="margin:0">
        <Search value={f.q} onInput={(v) => setF({ ...f, q: v, page: 1 })} placeholder="Search name or address" />
        <label class="row" style="gap:6px; font-size:13px"><span>Country</span><input class="input" style="width:80px" maxLength={3} value={f.country} onInput={(e) => set({ country: e.currentTarget.value.toUpperCase() })} placeholder="any" /></label>
        <Select label="Category" value={f.category} onChange={(v) => set({ category: v })} options={CATEGORY} />
        <Select label="Health" value={f.health} onChange={(v) => set({ health: v })} options={{ failing: 'Failing now', repeated: 'Repeatedly failing', off: 'Switched off' }} />
      </div>
      <div class="card">
        {loading && !data ? <Loading /> : !data?.items.length ? <Empty icon="globe" title="No sources match" /> : <>
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Sources">
            <table class="t"><thead><tr><th>Source</th><th>Type</th><th>Country · language</th><th>Tier</th><th>Health</th><th class="num">Success</th><th>Last success</th><th>Last publication</th><th class="num">Items 30d</th><th class="num">Published</th><th><span class="sr">Actions</span></th></tr></thead>
              <tbody>{data.items.map((s) => <tr>
                <td><button type="button" class="linkbtn" onClick={() => setDetail(s.id)}><strong>{s.name}</strong></button><div class="muted" style="font-size:12px">{CATEGORY[s.category] ?? s.category ?? '—'}{s.image_policy === 'licensed' ? ' · image licence on record' : ''}</div>{s.notes && f.suggested && <div class="muted" style="font-size:12px">{s.notes}</div>}</td>
                <td style="font-size:12.5px">{KIND[s.kind] ?? s.kind}<div class="muted">every {s.news_every_minutes >= 60 ? `${Math.round(s.news_every_minutes / 60)} h` : `${s.news_every_minutes} min`}</div></td>
                <td class="muted">{s.country ?? '—'} · {s.language ?? '—'}</td>
                <td class="muted" title={TIER[s.tier]}>{s.tier}{s.grade ? ` · ${s.grade}` : ''}</td>
                <td><Pill map={HEALTH} v={s.health} title={s.last_error ?? ''} /></td>
                <td class="num">{s.success_rate == null ? '—' : `${s.success_rate}%`}<div class="muted" style="font-size:11.5px">{num(s.news_crawls)} crawls</div></td>
                <td class="muted" title={fmtDateTime(s.last_success_at)}>{s.last_success_at ? ago(s.last_success_at) : '—'}</td>
                <td class="muted" title={fmtDateTime(s.last_item_at)}>{s.last_item_at ? ago(s.last_item_at) : '—'}</td>
                <td class="num">{num(s.items_30d)}</td><td class="num">{num(s.published_stories)}</td>
                <td><div class="row" style="gap:6px; flex-wrap:nowrap"><TestButton id={s.id} /><Button size="sm" variant="ghost" onClick={() => setEdit({ ...blank, ...s })}>Edit</Button></div></td>
              </tr>)}</tbody></table>
          </div>
          <Pager page={data.page} total={data.total} pageSize={data.pageSize} onPage={(p) => setF({ ...f, page: p })} />
        </>}
      </div>
      {edit && <SourceForm key={edit.id ?? 'new'} src={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
      <SourceDetail id={detail} onClose={() => setDetail(null)} />
    </div>
  );
}

function TestButton({ id }) {
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState(null);
  const go = async () => { setBusy(true); const r = await api('POST', `/news/sources/${encodeURIComponent(id)}/test`); setBusy(false); if (!r.ok) return toast(msg(r), 'bad'); setRes(r.data); };
  return <>
    <Button size="sm" loading={busy} onClick={go}>Test</Button>
    <Dialog open={!!res} wide title="Test result (nothing was stored)" onClose={() => setRes(null)}>
      {res && <div class="stack" style="gap:10px">
        <p style="margin:0">Status: <strong>{res.status}</strong>{res.error ? ` — ${res.error}` : ''} · method: {KIND[res.method] ?? res.method}{res.feed ? <> · feed: <Ext href={res.feed} /></> : null}</p>
        <p class="muted" style="margin:0">{num(res.found)} items found, {num(res.aiRelated)} about AI, {num(res.new)} not collected before.</p>
        {DEMO && <p class="muted" style="margin:0">Demo: nothing was crawled; this is a sample result.</p>}
        {!!res.sample?.length && <ul style="margin:0; padding-left:18px; font-size:13.5px">{res.sample.map((i) => <li><Ext href={i.url}>{i.title}</Ext> <span class="muted">{ago(i.published_at)}</span></li>)}</ul>}
      </div>}
    </Dialog>
  </>;
}

function SourceForm({ src, onClose, onSaved }) {
  const [f, setF] = useState(src);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.currentTarget.type === 'checkbox' ? e.currentTarget.checked : e.currentTarget.value });
  const isNew = !src.id;
  const save = async () => {
    setErr('');
    const body = { name: f.name, homepage: f.homepage, kind: f.kind, feed_url: f.feed_url || null, newsroom_url: f.newsroom_url || null, query: f.query || null, country: f.country || null, language: f.language || null,
      category: f.category, tier: Number(f.tier), editorial_relevance: Number(f.editorial_relevance), news_every_minutes: Number(f.news_every_minutes), priority: Number(f.priority), active: !!f.active, ai_only: !!f.ai_only,
      image_policy: f.image_policy, image_licence: f.image_licence || null, image_licence_url: f.image_licence_url || null, image_attribution: f.image_attribution || null, notes: f.notes || null };
    if (body.image_policy === 'licensed' && (!body.image_licence || !body.image_attribution)) return setErr('Licensed images need the licence and a credit line.');
    setBusy(true);
    const r = await api(isNew ? 'POST' : 'PUT', isNew ? '/news/sources' : `/news/sources/${encodeURIComponent(src.id)}`, body);
    setBusy(false);
    if (!r.ok) return setErr(r.data?.fields ? `Please check: ${r.data.fields.join(', ')}` : msg(r));
    toast(isNew ? 'Source added — it will be read at its next scheduled time' : 'Source saved'); onSaved();
  };
  return (
    <Dialog open wide title={isNew ? 'Add a source' : `Edit ${src.name}`} onClose={onClose}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={save}>{isNew ? 'Add source' : 'Save'}</Button></>}>
      <div class="nw-form">
        <Field label="Name"><input class="input" value={f.name} onInput={set('name')} /></Field>
        <Field label="Website (homepage)"><input class="input" type="url" value={f.homepage} onInput={set('homepage')} placeholder="https://" /></Field>
        <Field label="How it is read"><select class="select" value={f.kind} onChange={set('kind')}>{Object.entries(KIND).map(([k, v]) => <option value={k}>{v}</option>)}</select></Field>
        {f.kind === 'rss' && <Field label="Feed address" hint="Leave empty to find the feed on the newsroom page automatically."><input class="input" type="url" value={f.feed_url ?? ''} onInput={set('feed_url')} /></Field>}
        {['rss', 'page'].includes(f.kind) && <Field label="Newsroom or listing page"><input class="input" type="url" value={f.newsroom_url ?? ''} onInput={set('newsroom_url')} /></Field>}
        {['gdelt', 'federal_register'].includes(f.kind) && <Field label="Search terms"><input class="input" value={f.query ?? ''} onInput={set('query')} /></Field>}
        <Field label="Category"><select class="select" value={f.category} onChange={set('category')}>{Object.entries(CATEGORY).filter(([k]) => !['hub', 'search'].includes(k)).map(([k, v]) => <option value={k}>{v}</option>)}</select></Field>
        <Field label="Credibility tier"><select class="select" value={f.tier} onChange={set('tier')}>{Object.entries(TIER).map(([k, v]) => <option value={k}>{v}</option>)}</select></Field>
        <Field label="Editorial relevance (1–5)"><input class="input" type="number" min="1" max="5" value={f.editorial_relevance} onInput={set('editorial_relevance')} /></Field>
        <Field label="Read every (minutes)"><input class="input" type="number" min="15" max="10080" value={f.news_every_minutes} onInput={set('news_every_minutes')} /></Field>
        <Field label="Priority (1 first)"><input class="input" type="number" min="1" max="9" value={f.priority} onInput={set('priority')} /></Field>
        <Field label="Country (ISO code, EU, INT)"><input class="input" maxLength={3} value={f.country ?? ''} onInput={(e) => setF({ ...f, country: e.currentTarget.value.toUpperCase() })} /></Field>
        <Field label="Language (two letters)"><input class="input" maxLength={2} value={f.language ?? ''} onInput={(e) => setF({ ...f, language: e.currentTarget.value.toLowerCase() })} /></Field>
        <label class="row" style="gap:8px"><input type="checkbox" checked={!!f.active} onChange={set('active')} />Monitoring on</label>
        <label class="row" style="gap:8px"><input type="checkbox" checked={!!f.ai_only} onChange={set('ai_only')} />Everything it publishes is about AI (skip the AI-terms filter)</label>
      </div>
      <fieldset class="ih-box" style="margin-top:12px"><legend style="font-weight:700; font-size:13px">Image permission</legend>
        <p class="muted" style="margin:0 0 8px; font-size:12.5px">Images from this source are only used on the site when a licence is recorded here (for example a government whose photos are public domain, or a CC BY reuse policy). Otherwise each image waits for an editor’s decision.</p>
        <Field label="Images"><select class="select" value={f.image_policy} onChange={set('image_policy')}><option value="none">No licence on record (decide per image)</option><option value="licensed">Licensed: use with the credit below</option></select></Field>
        {f.image_policy === 'licensed' && <div class="nw-form">
          <Field label="Licence"><input class="input" value={f.image_licence ?? ''} onInput={set('image_licence')} placeholder="e.g. CC BY 4.0" /></Field>
          <Field label="Licence address"><input class="input" type="url" value={f.image_licence_url ?? ''} onInput={set('image_licence_url')} /></Field>
          <Field label="Credit line"><input class="input" value={f.image_attribution ?? ''} onInput={set('image_attribution')} placeholder="e.g. Photo: European Commission" /></Field>
        </div>}
      </fieldset>
      <Field label="Notes"><textarea class="textarea" value={f.notes ?? ''} onInput={set('notes')} /></Field>
      {err && <div class="notice notice--red" role="alert"><Icon name="alert" size={18} />{err}</div>}
    </Dialog>
  );
}

function SourceDetail({ id, onClose }) {
  const { data } = useLoad(id ? `/news/sources/${encodeURIComponent(id)}` : null);
  const s = data?.source;
  return <Dialog open={!!id} wide title={s?.name ?? 'Source'} onClose={onClose}>
    {!data ? <Loading rows={4} /> : <div class="stack" style="gap:12px">
      <dl class="kv">
        <div><dt>Website</dt><dd><Ext href={s.homepage} /></dd></div>
        <div><dt>Read as</dt><dd>{KIND[s.kind] ?? s.kind}{s.feed_url ? <> · <Ext href={s.feed_url}>feed</Ext></> : null}</dd></div>
        <div><dt>Health</dt><dd><Pill map={HEALTH} v={s.health} /> {s.last_status ?? ''}{s.last_error ? ` — ${s.last_error}` : ''}</dd></div>
        <div><dt>Crawls</dt><dd>{num(s.news_crawls)} ({num(s.news_failures)} failed) · last {s.last_fetched_at ? ago(s.last_fetched_at) : 'never'}</dd></div>
      </dl>
      <h3 class="nr-h">Recent crawls</h3>
      {!data.jobs.length ? <p class="muted" style="margin:0">None yet.</p> : <table class="t t--mini"><tbody>{data.jobs.map((j) => <tr><td>#{j.id}</td><td><Pill map={JOB} v={j.status} /></td><td class="muted">{j.finished_at ? fmtDateTime(j.finished_at) : '—'}</td><td style="font-size:12.5px">{j.error ?? statLine(j.stats)}</td></tr>)}</tbody></table>}
      <h3 class="nr-h">Recent items</h3>
      {!data.items.length ? <p class="muted" style="margin:0">Nothing collected yet.</p> : <table class="t t--mini"><tbody>{data.items.map((i) => <tr><td style="max-width:420px"><Ext href={i.url}>{i.title}</Ext></td><td class="muted">{i.language ?? ''}</td><td class="muted">{ago(i.published_at)}</td>
        <td>{i.filtered ? <span class="muted">dropped: {i.filtered.replace(/_/g, ' ')}</span> : i.story_status ? <a href={href('candidates', { q: i.title.slice(0, 40) })}><Pill map={STATUS} v={i.story_status} /></a> : <span class="muted">waiting</span>}</td></tr>)}</tbody></table>}
    </div>}
  </Dialog>;
}
