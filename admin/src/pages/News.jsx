import { useState, useEffect } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Dialog, Field, Pager, Search, Tabs, Icon, useDebounced, fmtDate, ago, toast, errText } from '../ui.jsx';

export const KINDS = {
  rss: { label: 'Official feed (RSS/Atom)', hint: 'A regulator’s or government’s own news feed. Headlines also appear in the public newsroom.' },
  gdelt: { label: 'World press search (GDELT)', hint: 'Searches news sites worldwide in 65+ languages. Goes to the review queue only — never to the public newsroom.' },
  federal_register: { label: 'US Federal Register search', hint: 'Official US rules, proposed rules and notices that match your terms.' },
};
const STATUS_TEXT = { ok: 'Working', not_modified: 'Working (no new items)', error: 'Could not connect', too_large: 'Feed too large' };
const sourceState = (s) => {
  if (!(s.feed_url || s.query)) return { dot: 'off', text: s.kind === 'rss' ? 'No feed address yet' : 'No search terms yet' };
  if (!s.active) return { dot: 'off', text: 'Switched off' };
  if (!s.last_status) return { dot: 'warn', text: 'Waiting for first fetch' };
  if (s.last_status === 'ok' || s.last_status === 'not_modified') return { dot: 'ok', text: STATUS_TEXT[s.last_status] };
  return { dot: 'bad', text: STATUS_TEXT[s.last_status] || `Problem (${s.last_status.replace('http_', 'error ')})` };
};

function SourceDialog({ source, open, onClose, onSaved, jurisdictions }) {
  const blank = { name: '', homepage: 'https://', kind: 'rss', feedUrl: '', query: '', jurisdiction: 'EU', aiOnly: false, active: true };
  const [f, setF] = useState(blank);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const key = open ? (source?.id || 'new') : null;
  useEffect(() => {
    if (!key) return;
    setErr('');
    setF(source ? { name: source.name, homepage: source.homepage, kind: source.kind || 'rss', feedUrl: source.feed_url || '', query: source.query || '', jurisdiction: source.jurisdiction, aiOnly: source.ai_only, active: source.active || !(source.feed_url || source.query) } : blank);
  }, [key]);
  const save = async () => {
    setBusy(true); setErr('');
    const r = source ? await api('POST', `/news/sources/${source.id}`, f) : await api('POST', '/news/sources', f);
    setBusy(false);
    if (!r.ok) return setErr(r.data?.error === 'invalid' ? 'Check the addresses: both must start with https://' : errText(r));
    toast(source ? 'Source saved' : 'Source added'); onSaved();
  };
  const set = (k) => (e) => setF({ ...f, [k]: e.currentTarget.type === 'checkbox' ? e.currentTarget.checked : e.currentTarget.value });
  return (
    <Dialog open={open} onClose={onClose} title={source ? `Edit ${source.name}` : 'Add a news source'}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={save}>{source ? 'Save' : 'Add source'}</Button></>}>
      <Field label="Publisher name"><input class="input" value={f.name} onInput={set('name')} placeholder="e.g. European Data Protection Board" /></Field>
      <Field label="Website" hint="Shown under each headline as the publisher’s link."><input class="input" value={f.homepage} onInput={set('homepage')} /></Field>
      <fieldset style="border:0; padding:0; margin:0" class="stack">
        <legend style="font-size:13px; font-weight:600; margin-bottom:8px">Kind of source</legend>
        {Object.entries(KINDS).map(([k, v]) => <label class="radio-card"><input type="radio" name="kind" checked={f.kind === k} onChange={() => setF({ ...f, kind: k, aiOnly: k !== 'rss' ? true : f.aiOnly })} /><div><strong>{v.label}</strong><span>{v.hint}</span></div></label>)}
      </fieldset>
      {f.kind === 'rss' ? <Field label="Feed address (RSS or Atom)" hint="Usually on the publisher’s press or news page, often ending in /rss or /feed.xml. Leave empty if you don’t have it yet."><input class="input" value={f.feedUrl} onInput={set('feedUrl')} placeholder="https://…" /></Field>
        : <Field label="Search terms" hint={f.kind === 'gdelt' ? 'Words in quotes are exact phrases; OR between alternatives, in brackets. Example: ("artificial intelligence" OR algorithmic) (regulation OR law)' : 'Example: "artificial intelligence"'}><textarea class="textarea" style="min-height:64px" value={f.query} onInput={set('query')} /></Field>}
      <Field label="Jurisdiction" hint="The tag every headline from this source gets.">
        <select class="select" value={f.jurisdiction || ''} onChange={set('jurisdiction')}>{jurisdictions.map((j) => <option value={j}>{j}</option>)}</select>
      </Field>
      <label class="check"><input type="checkbox" checked={f.aiOnly} onChange={set('aiOnly')} /><span><strong>Everything from this source is about AI</strong><br /><span class="muted" style="font-size:13px">Leave unticked for general publishers — then only headlines that mention AI are kept.</span></span></label>
      <label class="check"><input type="checkbox" checked={f.active} onChange={set('active')} /><span><strong>Switched on</strong><br /><span class="muted" style="font-size:13px">New headlines are collected about every 30–60 minutes.</span></span></label>
      {err && <div class="notice notice--red"><Icon name="alert" size={18} />{err}</div>}
    </Dialog>
  );
}

export function Headlines() {
  const [show, setShow] = useState('visible');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const dq = useDebounced(q);
  const { data, loading, reload } = useLoad(`/news/items?show=${show}&q=${encodeURIComponent(dq)}&page=${page}`);
  const toggle = async (n) => {
    const r = await api('POST', `/news/items/${n.id}`, { hidden: !n.hidden });
    if (!r.ok) return toast(errText(r), 'bad');
    toast(n.hidden ? 'Back on the website and in the app' : 'Hidden from the website and the app'); reload();
  };
  return <>
    <div class="toolbar">
      <Search value={q} onInput={(v) => { setQ(v); setPage(1); }} placeholder="Search headlines" />
      <div class="chips" role="group" aria-label="Show">
        {[['visible', 'Shown on the site'], ['hidden', 'Hidden'], ['all', 'All']].map(([v, l]) => <button type="button" class="chip" aria-pressed={show === v} onClick={() => { setShow(v); setPage(1); }}>{l}</button>)}
      </div>
    </div>
    <div class="card">
      {loading && !data ? <Loading /> : !data?.items.length ? <Empty icon="news" title="No headlines yet" text="Headlines arrive automatically once a source has a feed address and is switched on." /> : <>
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Table — scroll sideways for more">
          <table class="t">
            <thead><tr><th>Headline</th><th>Publisher</th><th>Tags</th><th>Date</th><th><span class="sr">Actions</span></th></tr></thead>
            <tbody>
              {data.items.map((n) => (
                <tr class={n.hidden ? 'is-off' : ''}>
                  <td><a href={n.url} target="_blank" rel="noopener noreferrer" style="color:var(--ink); font-weight:600; text-decoration:none">{n.title} <Icon name="ext" size={13} /></a></td>
                  <td class="muted">{n.source}</td>
                  <td>{[...n.jurisdictions, ...n.topics].map((t) => <span class="tag" style="margin:0 4px 4px 0">{t}</span>)}</td>
                  <td class="muted" style="white-space:nowrap">{fmtDate(n.published_at)}</td>
                  <td style="text-align:right"><Button size="sm" variant={n.hidden ? 'secondary' : 'ghost'} onClick={() => toggle(n)}><Icon name={n.hidden ? 'eye' : 'eyeoff'} size={15} />{n.hidden ? 'Show again' : 'Hide'}</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager page={data.page} total={data.total} pageSize={data.pageSize} onPage={setPage} />
      </>}
    </div>
    <p class="muted" style="font-size:12.5px; margin-top:12px">Hiding removes a headline from the website and the app straight away. It stays here so you can show it again.</p>
  </>;
}

export function Sources() {
  const { data, loading, reload } = useLoad('/news/sources');
  const { data: meta } = useLoad('/meta');
  const [edit, setEdit] = useState(null); // null closed, {} new, source object
  const [busy, setBusy] = useState('');
  const fetchNow = async (s) => {
    setBusy(s.id);
    const r = await api('POST', `/news/sources/${s.id}/fetch`);
    setBusy('');
    if (!r.ok) return toast(errText(r), 'bad');
    toast(r.data.status === 'ok' || r.data.status === 'not_modified' ? `Done — ${r.data.added} new headline${r.data.added === 1 ? '' : 's'}` : `The feed didn’t work (${r.data.status})`, r.data.status === 'ok' || r.data.status === 'not_modified' ? 'ok' : 'bad');
    reload();
  };
  return <>
    <div class="toolbar"><span class="muted">Where the crawler looks. It runs every 30–60 minutes; “Check now” runs one source immediately.</span><span class="spacer" /><Button variant="primary" onClick={() => setEdit({})}><Icon name="plus" size={16} />Add a source</Button></div>
    <div class="card">
      {loading && !data ? <Loading /> : !data?.items.length ? <Empty icon="news" title="No sources yet" /> : (
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Table — scroll sideways for more">
          <table class="t">
            <thead><tr><th>Publisher</th><th>Status</th><th>Jurisdiction</th><th class="num">Headlines</th><th>Last checked</th><th><span class="sr">Actions</span></th></tr></thead>
            <tbody>
              {data.items.map((s) => {
                const st = sourceState(s);
                return (
                  <tr>
                    <td><strong>{s.name}</strong><div class="muted" style="font-size:12.5px; max-width:420px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap">{KINDS[s.kind || 'rss'].label} · {s.feed_url || s.query || 'not set up'}</div></td>
                    <td><span class="row" style="gap:8px; flex-wrap:nowrap"><span class={`dot dot--${st.dot}`} />{st.text}</span>{s.last_error && <div class="muted" style="font-size:12px">{s.last_error}</div>}</td>
                    <td>{s.jurisdiction || '—'}</td>
                    <td class="num">{s.items}</td>
                    <td class="muted">{ago(s.last_fetched_at)}</td>
                    <td style="text-align:right; white-space:nowrap">
                      {(s.feed_url || s.query) && <Button size="sm" variant="ghost" loading={busy === s.id} onClick={() => fetchNow(s)}><Icon name="refresh" size={15} />Check now</Button>}
                      <Button size="sm" onClick={() => setEdit(s)}>Edit</Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
    <SourceDialog open={edit !== null} source={edit && edit.id ? edit : null} jurisdictions={meta?.jurisdictions ?? ['EU', 'UK', 'US', 'CH', 'INT']} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />
  </>;
}

export default function News() {
  const [tab, setTab] = useState('headlines');
  return (
    <div>
      <PageHeader title="AI Policy News" sub="The headlines shown in the website’s newsroom and the app’s AI News tab. They’re collected from official sources — you decide which sources, and you can hide any headline." />
      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'headlines', label: 'Headlines' }, { id: 'sources', label: 'Sources' }]} />
      {tab === 'headlines' ? <Headlines /> : <Sources />}
    </div>
  );
}
