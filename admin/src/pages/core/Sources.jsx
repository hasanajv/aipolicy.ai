// Sources & datasets → All sources: the central source registry across every dataset (News, Law & Standards,
// Algorithm Register, Incident Map and the observatories, labelled by their actual status). Each dataset's collector still reads its own
// settings table; an edit here is written through to it. Fields that a collector's table owns and that cannot be
// changed here are shown read-only. Every change is in the history below and in the activity log.
import { useEffect, useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Pager, Field, Dialog, Search, useDebounced, toast, errText, ago, fmtDateTime } from '../../ui.jsx';
import { Select, Ext, num, hashQuery } from '../intel/common.jsx';

const DATASET_NAME = { news: 'AI Policy News', 'law-and-standards': 'Law & Standards', 'algorithm-register': 'Algorithm Register', 'incident-map': 'Incident Map', 'bias-registry': 'Bias Registry',
  'impact-assessments': 'Impact Assessments', procurement: 'Procurement', evaluations: 'Evaluations', enforcement: 'Enforcement',
  accountability: 'Accountability', 'governance-implementation': 'Governance Implementation', 'standards-implementation': 'Standards Implementation' };
/** The dataset labels, with the dataset's actual status from the dataset registry (/sources/meta dataset_status):
 *  "(planned)" for a planned dataset, "(not listed publicly)" for a database in development whose pages are not listed;
 *  a listed dataset and a publication (News, Weekly) carry no suffix. Until the status has loaded, the plain name. */
const datasetLabels = (meta) => Object.fromEntries(Object.entries(DATASET_NAME).map(([id, name]) => {
  const st = meta?.dataset_status?.[id];
  return [id, !st ? name : st.status === 'planned' ? `${name} (planned)` : !st.public && st.kind !== 'publication' ? `${name} (not listed publicly)` : name];
}));
const ORIGIN = { news_sources: 'News & Hub sources', algo_sources: 'Register sources', im_feeds: 'Incident Map feeds', code: 'Defined in code', registry: 'Registry only' };
const HEALTH = { failing: 'Failing', never: 'Never succeeded', missing: 'Removed from its collector' };
const accessTone = (a) => (a === 'public' || a === 'free_registration' ? 'ok' : a === 'not_collected_paid' ? 'bad' : 'off');
const tierLabel = (t) => ({ 1: '1 · official primary', 2: '2 · intergovernmental / standards', 3: '3 · reputable secondary', 4: '4 · other' }[t] ?? t);
const csv = (s) => s.split(',').map((x) => x.trim()).filter(Boolean);

export default function Sources() {
  const hq = hashQuery();
  const [f, setF] = useState({ q: '', dataset: hq.get('dataset') ?? '', country: '', category: '', access: hq.get('access') ?? '', origin: '', enabled: '', tier: '', health: hq.get('health') ?? '', sort: '', page: 1 });
  const q = useDebounced(f.q);
  const qs = new URLSearchParams(Object.entries({ ...f, q }).filter(([, v]) => v !== '' && v !== 1)).toString();
  const { data, loading, reload } = useLoad(`/sources${qs ? `?${qs}` : ''}`);
  const { data: meta } = useLoad('/sources/meta');
  const DATASET = datasetLabels(meta);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (p) => setF({ ...f, page: 1, ...p });
  const sync = async () => { setBusy(true); const r = await api('POST', '/sources/sync'); setBusy(false); if (!r.ok) return toast(errText(r), 'bad'); toast(`Registry in step: ${r.data.stats.created} added, ${r.data.stats.updated} updated`); reload(); };
  const s = data?.summary;
  return (
    <div class="stack">
      <PageHeader title="All sources" sub="One list of every source the platform reads or has registered, across all datasets. The collectors keep their own settings; an edit here is written through to them."
        actions={<><Button loading={busy} onClick={sync}><Icon name="refresh" size={15} />Sync now</Button>{meta?.can_add?.length > 0 && <Button variant="primary" onClick={() => setAdding(true)}><Icon name="plus" size={15} />Add a source</Button>}</>} />
      {s && <div class="grid grid--4">
        <div class="card card__pad stat"><span>Sources registered</span><strong>{num(s.total)}</strong></div>
        <div class="card card__pad stat"><span>Collected automatically</span><strong>{num(s.enabled)}</strong></div>
        <a class="card card__pad stat" href="#/sources?access=not_collected" onClick={() => set({ access: 'not_collected' })}><span>Not collected (paid, terms, access…)</span><strong>{num(s.not_collected)}</strong></a>
        <a class="card card__pad stat" href="#/sources?health=failing" onClick={() => set({ health: 'failing' })}><span>Failing</span><strong class={s.failing ? 'is-red' : ''}>{num(s.failing)}</strong></a>
      </div>}
      <div class="toolbar" style="margin:0">
        <Search value={f.q} onInput={(v) => set({ q: v })} placeholder="Name, ID, institution or address" />
        <Select label="Dataset" value={f.dataset} onChange={(v) => set({ dataset: v })} options={DATASET} />
        <Select label="Type" value={f.category} onChange={(v) => set({ category: v })} options={meta?.categories ?? {}} />
        <Select label="Access" value={f.access} onChange={(v) => set({ access: v })} options={{ not_collected: 'Not collected (any reason)', ...(meta?.access ?? {}) }} />
        <Select label="Tier" value={f.tier} onChange={(v) => set({ tier: v })} options={{ 1: '1', 2: '2', 3: '3', 4: '4' }} />
        <Select label="Origin" value={f.origin} onChange={(v) => set({ origin: v })} options={ORIGIN} />
        <Select label="Show" value={f.enabled} onChange={(v) => set({ enabled: v })} options={{ 1: 'Switched on', 0: 'Switched off' }} />
        <Select label="Health" value={f.health} onChange={(v) => set({ health: v })} options={HEALTH} />
        <label class="row" style="gap:6px; font-size:13px">Country <input class="input" style="width:70px" maxLength={3} value={f.country} onInput={(e) => set({ country: e.currentTarget.value.toUpperCase() })} placeholder="e.g. NL" /></label>
        <Select label="Sort" value={f.sort} onChange={(v) => set({ sort: v })} all="Name" options={{ country: 'Country', tier: 'Tier', health: 'Health', recent: 'Recently changed' }} />
      </div>
      <div class="card">
        {loading && !data ? <Loading /> : !data?.items.length ? <Empty icon="globe" title="No sources match" text="Change the filters, or run Sync now if the registry is new." /> : <>
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Sources">
            <table class="t"><thead><tr><th>Source</th><th>Country</th><th>Datasets</th><th>Type · tier</th><th>Access</th><th>How</th><th>Last success</th></tr></thead>
              <tbody>{data.items.map((x) => <tr class={x.enabled ? '' : 'is-off'}>
                <td><a href={`#/sources/${encodeURIComponent(x.id)}`}><strong>{x.name}</strong></a><div class="muted" style="font-size:12px">{x.id} · {ORIGIN[x.origin] ?? x.origin}{x.members != null ? ` · ${x.members} generated searches` : ''}{!x.trusted ? ' · not yet trusted' : ''}</div></td>
                <td>{x.country ?? '—'}</td>
                <td style="font-size:13px">{x.datasets.map((d) => DATASET[d] ?? d).join(', ')}</td>
                <td style="font-size:13px">{meta?.categories?.[x.category] ?? x.category}<div class="muted" style="font-size:12px">tier {x.authority_tier}{x.authority_basis === 'manual' ? ' (set by a person)' : ''}</div></td>
                <td><span class={`pill pill--${accessTone(x.access)}`} title={x.access_note ?? ''}>{x.access_label}</span></td>
                <td style="font-size:13px">{meta?.connectors?.[x.connector] ?? x.connector}<div class="muted" style="font-size:12px">{x.enabled ? (x.frequency_hours ? `every ${x.frequency_hours} h` : 'on') : 'off'}</div></td>
                <td class="muted">{x.last_success_at ? ago(x.last_success_at) : 'never'}{x.last_error && <div class="err-text" style="font-size:12px">last attempt failed</div>}</td>
              </tr>)}</tbody></table>
          </div>
          <Pager page={data.page} total={data.total} pageSize={data.pageSize} onPage={(p) => setF({ ...f, page: p })} />
        </>}
      </div>
      {s && <p class="muted" style="margin:0; font-size:13px">Last sync {s.last_sync ? ago(s.last_sync) : 'never'} (the worker keeps the list in step every hour). {num(s.paid)} source(s) recorded as “not collected: paid access”; {num(s.untrusted)} discovered source(s) not yet trusted.</p>}
      {adding && <SourceForm meta={meta} onClose={() => setAdding(false)} onSaved={(id) => { setAdding(false); location.hash = `#/sources/${encodeURIComponent(id)}`; }} />}
    </div>
  );
}

const EMPTY = { name: '', country: '', jurisdiction: '', institution: '', category: 'government', official: '', authority_tier: '', website: '', feed_url: '', api_url: '', data_url: '', languages: '',
  datasets: ['law-and-standards'], connector: 'rss', access: 'public', access_note: '', licence: '', terms_note: '', robots_policy: '', rate_limit_per_min: '', auth_secret_name: '',
  frequency_hours: '', priority: 5, trusted: true, owner: '', notes: '', reason: '', raw_storage: 'auto', connector_config: '' };

/** Add (no `source`) or edit. On edit only the fields this source's origin allows are sent; the others are shown read-only. */
function SourceForm({ source, meta, onClose, onSaved }) {
  const editable = new Set(source ? source.editable : Object.keys(EMPTY));
  const init = source ? { ...EMPTY, ...Object.fromEntries(Object.entries(source).map(([k, v]) => [k, v ?? ''])), languages: (source.languages ?? []).join(', '), reason: '',
    connector_config: source.connector_config && Object.keys(source.connector_config).length ? JSON.stringify(source.connector_config, null, 2) : '' } : EMPTY;
  const [v, setV] = useState(init);
  const [busy, setBusy] = useState(false);
  const [issues, setIssues] = useState([]);
  const set = (p) => setV({ ...v, ...p });
  const ro = (k) => !!source && !editable.has(k);
  const str = (x) => (typeof x === 'string' ? x.trim() : x);
  const save = async () => {
    let config;
    if (str(v.connector_config)) { try { config = JSON.parse(v.connector_config); } catch { return toast('Connector settings: not valid JSON', 'bad'); } }
    const all = {
      name: str(v.name), country: str(v.country).toUpperCase() || null, jurisdiction: str(v.jurisdiction) || null, institution: str(v.institution) || null, category: v.category,
      official: v.official === '' ? undefined : v.official === true || v.official === 'true', authority_tier: v.authority_tier === '' ? undefined : Number(v.authority_tier),
      website: str(v.website) || null, feed_url: str(v.feed_url) || null, api_url: str(v.api_url) || null, data_url: str(v.data_url) || null, languages: csv(v.languages),
      datasets: v.datasets, connector: v.connector, access: v.access, access_note: str(v.access_note) || null, licence: str(v.licence) || null, terms_note: str(v.terms_note) || null,
      robots_policy: str(v.robots_policy) || null, rate_limit_per_min: v.rate_limit_per_min === '' ? null : Number(v.rate_limit_per_min), auth_secret_name: str(v.auth_secret_name) || null,
      frequency_hours: v.frequency_hours === '' ? null : Number(v.frequency_hours), priority: Number(v.priority) || 5, trusted: !!v.trusted, owner: str(v.owner) || null, notes: str(v.notes) || null,
      raw_storage: v.raw_storage || 'auto', connector_config: config,
    };
    const body = Object.fromEntries(Object.entries(all).filter(([k, x]) => x !== undefined && (!source || editable.has(k))));
    if (str(v.reason)) body.reason = str(v.reason);
    setBusy(true);
    const r = await api(source ? 'PUT' : 'POST', source ? `/sources/${encodeURIComponent(source.id)}` : '/sources', body);
    setBusy(false);
    if (!r.ok) { setIssues(r.data?.issues ?? (r.data?.message ? [r.data.message] : [])); return toast(r.data?.issues?.[0] ?? r.data?.message ?? errText(r), 'bad'); }
    toast(source ? 'Source saved' : r.data.origin === 'registry' ? (meta?.configurable_connectors?.includes(v.connector) ? 'Source registered: check its settings, then switch it on' : 'Source registered (no collector reads it yet)') : 'Source added — test it'); onSaved(source?.id ?? r.data.id);
  };
  const input = (k, props = {}) => <input class="input" value={v[k]} disabled={ro(k)} onInput={(e) => set({ [k]: e.currentTarget.value })} {...props} />;
  const text = (k, h = 60) => <textarea class="textarea" style={`min-height:${h}px`} value={v[k]} disabled={ro(k)} onInput={(e) => set({ [k]: e.currentTarget.value })} />;
  const sel = (k, options) => <select class="select" value={v[k]} disabled={ro(k)} onChange={(e) => set({ [k]: e.currentTarget.value })}>{Object.entries(options).map(([x, l]) => <option value={x}>{l}</option>)}</select>;
  const addable = meta?.can_add ?? [];
  const DATASET = datasetLabels(meta);
  return (
    <Dialog open onClose={onClose} title={source ? `Edit ${source.name}` : 'Add a source'} wide
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} disabled={!str(v.name)} onClick={save}>{source ? 'Save' : 'Add source'}</Button></>}>
      {issues.length > 0 && <div class="notice notice--red" role="alert"><Icon name="alert" size={16} /><span>{issues.join(' · ')}</span></div>}
      {source && editable.size < Object.keys(EMPTY).length && <p class="muted" style="margin:0 0 10px; font-size:13px"><Icon name="info" size={14} /> Greyed fields belong to {ORIGIN[source.origin] ?? source.origin} and are changed there (or by its import).</p>}
      {!source && <p class="muted" style="margin:0 0 10px; font-size:13px">A News or Law & Standards source read by feed, listing page, sitemap or PDF index, and an Incident Map feed, is collected straight away. Any other source read by a feed, API, data file (CSV, Excel, JSON, XML), web page, PDF or search endpoint is collected by the generic connector of that method once you switch it on; its settings (address, field mapping) go in “Connector settings”. Only free, public sources are collected; record a paid one as “Not collected: paid access”.</p>}
      <Field label="Name">{input('name', { placeholder: 'e.g. Ministry of Digital Affairs: news' })}</Field>
      <div class="grid grid--2" style="gap:12px">
        <Field label="Datasets it feeds" hint={source ? 'Fixed by the collector.' : 'Only the datasets your role covers.'}>
          <div class="stack" style="gap:4px">{Object.entries(DATASET).filter(([d]) => !source ? addable.includes(d) : true).map(([d, l]) => <label class="check"><input type="checkbox" disabled={ro('datasets')} checked={v.datasets.includes(d)}
            onChange={(e) => set({ datasets: e.currentTarget.checked ? [...v.datasets, d] : v.datasets.filter((x) => x !== d) })} />{l}</label>)}</div></Field>
        <div class="stack" style="gap:10px">
          <Field label="Type of source">{sel('category', meta?.categories ?? {})}</Field>
          <Field label="Authority tier" hint="Leave as derived unless you have checked the publisher.">{sel('authority_tier', { '': source ? `Keep (${tierLabel(source.authority_tier)})` : 'From the type', 1: tierLabel(1), 2: tierLabel(2), 3: tierLabel(3), 4: tierLabel(4) })}</Field>
          <Field label="How it is read">{sel('connector', meta?.connectors ?? {})}</Field>
        </div>
      </div>
      <div class="grid grid--2" style="gap:12px">
        <Field label="Country" hint="ISO code, EU or INT.">{input('country', { maxLength: 3 })}</Field>
        <Field label="Institution">{input('institution')}</Field>
        <Field label="Website">{input('website', { type: 'url' })}</Field>
        <Field label="Feed address">{input('feed_url', { type: 'url' })}</Field>
        <Field label="API address">{input('api_url', { type: 'url' })}</Field>
        <Field label="Data file address">{input('data_url', { type: 'url' })}</Field>
        <Field label="Languages" hint="ISO 639-1, comma-separated.">{input('languages')}</Field>
        <Field label="Read every (hours)">{input('frequency_hours', { type: 'number', min: 1 })}</Field>
      </div>
      <Field label="Connector settings (JSON)" hint={'For sources collected by configuration, e.g. {"mapping": {"url": "link", "title": "name", "published": "date"}, "rowsPath": "results"}. See docs/SOURCE-REGISTRY.md.'}>
        <textarea class="textarea" style="min-height:70px; font-family:var(--mono, monospace); font-size:12.5px" value={v.connector_config} disabled={ro('connector_config')} onInput={(e) => set({ connector_config: e.currentTarget.value })} /></Field>
      <h3 class="nr-h" style="margin-top:8px">Access, licence and terms</h3>
      <div class="grid grid--2" style="gap:12px">
        <Field label="Access">{sel('access', meta?.access ?? {})}</Field>
        <Field label="Licence">{input('licence')}</Field>
        <Field label="Access note" hint="Why it is not collected, or what the free registration involves.">{text('access_note')}</Field>
        <Field label="Terms of use (notes)">{text('terms_note')}</Field>
        <Field label="Copies of retrieved documents" hint="Unknown licence and terms: only metadata and a checksum are kept.">{sel('raw_storage', meta?.raw_storage ?? { auto: 'Decided by the licence and terms' })}</Field>
        <Field label="robots.txt policy (notes)">{input('robots_policy')}</Field>
        <Field label="Rate limit (requests per minute)">{input('rate_limit_per_min', { type: 'number', min: 1 })}</Field>
        <Field label="Key name" hint="The NAME of a stored key (e.g. EXAMPLE_API_KEY), never the key itself.">{input('auth_secret_name')}</Field>
        <Field label="Responsible person or team">{input('owner')}</Field>
      </div>
      <label class="check"><input type="checkbox" disabled={ro('trusted')} checked={!!v.trusted} onChange={(e) => set({ trusted: e.currentTarget.checked })} />Trusted (a person has checked this source)</label>
      <Field label="Notes for the team">{text('notes')}</Field>
      <Field label="Reason for this change (kept in the history)">{input('reason')}</Field>
    </Dialog>
  );
}

const ACTION = { created: 'Registered', edited: 'Edited', enabled: 'Switched on', disabled: 'Switched off', synced: 'Updated from its collector', legacy_missing: 'Removed from its collector', seeds_imported: 'Seed file imported' };

export function SourceDetail({ id }) {
  const { data, loading, reload } = useLoad(`/sources/${encodeURIComponent(id)}`);
  const { data: meta } = useLoad('/sources/meta');
  const DATASET = datasetLabels(meta);
  const [editing, setEditing] = useState(false);
  const [test, setTest] = useState(null);
  const [busy, setBusy] = useState('');
  useEffect(() => setTest(null), [id]);
  if (loading && !data) return <div class="card"><Loading /></div>;
  if (!data) return <><PageHeader back={{ href: '#/sources', label: 'All sources' }} title="Source not found" /><div class="card"><Empty title="Check the address, or go back to the list." /></div></>;
  const s = data.source;
  const collectable = s.access === 'public' || s.access === 'free_registration';
  const collectNow = async () => { setBusy('collect'); const r = await api('POST', `/sources/${encodeURIComponent(id)}/collect`); setBusy(''); if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    toast(r.data.queued ? `Collection queued (${r.data.connector.label}); the result appears under attempts` : 'A collection of this source was already queued this hour'); };
  const runTest = async () => { setBusy('test'); setTest(null); const r = await api('POST', `/sources/${encodeURIComponent(id)}/test`); setBusy(''); if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad'); setTest(r.data); reload(); };
  const toggle = async () => {
    const reason = s.enabled ? prompt('Why is it switched off? (kept in the history)') : '';
    if (reason === null) return;
    setBusy('toggle'); const r = await api('POST', `/sources/${encodeURIComponent(id)}/enable`, { enabled: !s.enabled, ...(reason ? { reason } : {}) }); setBusy('');
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad'); toast(s.enabled ? 'Switched off' : 'Switched on'); reload();
  };
  const legacyLink = s.legacy_table === 'news_sources' ? `#/hub/sources/${encodeURIComponent(s.legacy_id)}` : s.legacy_table === 'algo_sources' ? '#/hub/register' : s.legacy_table === 'im_feeds' ? '#/incident-map/feeds' : null;
  return (
    <div class="stack">
      <PageHeader back={{ href: '#/sources', label: 'All sources' }} title={s.name}
        sub={<>{s.legacy_missing_at ? 'Removed from its collector. ' : !s.enabled ? 'Switched off. ' : ''}<span class={`pill pill--${accessTone(s.access)}`}>{s.access_label}</span> {s.website && <Ext href={s.website} />}</>}
        actions={data.can_edit && <>
          {s.connector !== 'manual' && <Button loading={busy === 'test'} disabled={!collectable && ['not_collected_paid', 'not_collected_login', 'not_collected_robots', 'not_collected_terms'].includes(s.access)} onClick={runTest}><Icon name="eye" size={15} />Test connectivity</Button>}
          {collectable && s.connector !== 'manual' && s.collection !== 'none' && <Button loading={busy === 'collect'} onClick={collectNow}><Icon name="refresh" size={15} />Collect now</Button>}
          {(s.origin === 'news_sources' || s.origin === 'im_feeds' || s.origin === 'algo_sources' || (s.origin === 'registry' && (s.enabled || meta?.configurable_connectors?.includes(s.connector)))) && <Button loading={busy === 'toggle'} onClick={toggle}>{s.enabled ? 'Switch off' : 'Switch on'}</Button>}
          <Button variant="primary" onClick={() => setEditing(true)}><Icon name="edit" size={15} />Edit</Button></>} />
      {!data.can_edit && <div class="notice"><Icon name="lock" size={16} />You can read this source. Editing it is for the people who look after {s.datasets.map((d) => DATASET[d] ?? d).join(' and ')}.</div>}
      {test && <section class="card"><div class="card__head"><h2>Connectivity test</h2><span class={`pill pill--${test.ok ? 'ok' : 'bad'}`}>{test.ok ? 'Reachable' : 'Problem'}</span></div>
        <p class="card__pad" style="margin:0">{test.url}: {test.http_status ? `HTTP ${test.http_status}` : test.error_class}{test.content_type ? ` · ${test.content_type}` : ''}{test.bytes != null ? ` · ${num(test.bytes)} bytes` : ''} · {test.ms} ms · robots.txt {test.robots}. {test.message ?? ''} Nothing was stored except this result.</p></section>}
      <div class="grid grid--2">
        <section class="card card__pad"><h2 class="nr-h">Source</h2>
          <dl class="kv">
            <div><dt>ID</dt><dd>{s.id}</dd></div>
            <div><dt>Datasets</dt><dd>{s.datasets.map((d) => DATASET[d] ?? d).join(', ')}</dd></div>
            <div><dt>Type</dt><dd>{meta?.categories?.[s.category] ?? s.category} · {s.official ? 'official' : 'secondary'}</dd></div>
            <div><dt>Authority tier</dt><dd>{tierLabel(s.authority_tier)}<div class="muted" style="font-size:12px">{s.authority_basis === 'manual' ? 'set by a person' : `derived: ${s.authority_basis}`}</div></dd></div>
            <div><dt>Labels of its own scale</dt><dd>{Object.entries(s.native_labels ?? {}).filter(([, x]) => x != null).map(([k, x]) => `${k} ${x}`).join(' · ') || '—'}</dd></div>
            <div><dt>Country · jurisdiction</dt><dd>{s.country ?? '—'}{s.jurisdiction && s.jurisdiction !== s.country ? ` · ${s.jurisdiction}` : ''}</dd></div>
            <div><dt>Institution</dt><dd>{s.institution ?? '—'}</dd></div>
            <div><dt>Addresses</dt><dd>{[s.feed_url, s.api_url, s.data_url].filter(Boolean).map((u) => <div><Ext href={u} /></div>)}{![s.feed_url, s.api_url, s.data_url].some(Boolean) && '—'}</dd></div>
            <div><dt>Languages</dt><dd>{s.languages?.join(', ') || '—'}</dd></div>
          </dl></section>
        <section class="card card__pad"><h2 class="nr-h">Collection</h2>
          <dl class="kv">
            <div><dt>How</dt><dd>{meta?.connectors?.[s.connector] ?? s.connector} · {meta?.collection?.[s.collection] ?? s.collection}</dd></div>
            <div><dt>Settings kept in</dt><dd>{legacyLink ? <a href={legacyLink}>{ORIGIN[s.origin]}</a> : ORIGIN[s.origin] ?? s.origin}{s.connector_config?.defined_in ? ` (${s.connector_config.defined_in})` : ''}</dd></div>
            <div><dt>Schedule</dt><dd>{s.enabled ? (s.frequency_hours ? `every ${s.frequency_hours} hours` : 'on') : 'switched off'} · priority {s.priority}</dd></div>
            <div><dt>Last success</dt><dd>{s.last_success_at ? fmtDateTime(s.last_success_at) : 'never'}</dd></div>
            <div><dt>Last attempt</dt><dd>{s.last_attempt_at ? fmtDateTime(s.last_attempt_at) : 'never'}{s.last_status ? ` · ${s.last_status}` : ''}</dd></div>
            <div><dt>Reliability</dt><dd>{s.reliability == null ? '—' : `${Math.round(s.reliability * 100)}% of attempts succeeded`}</dd></div>
            {s.last_error && <div><dt>Last error</dt><dd class="err-text">{s.last_error}</dd></div>}
            <div><dt>Licence</dt><dd>{s.licence ?? '—'}</dd></div>
            <div><dt>Copies of documents</dt><dd>{meta?.raw_storage?.[s.raw_storage ?? 'auto'] ?? s.raw_storage ?? 'auto'}</dd></div>
            {s.origin === 'registry' && s.connector_config && Object.keys(s.connector_config).length > 0 && <div><dt>Connector settings</dt><dd><code style="white-space:pre-wrap; font-size:12px">{JSON.stringify(s.connector_config, null, 2)}</code></dd></div>}
            {s.access_note && <div><dt>Access note</dt><dd>{s.access_note}</dd></div>}
            {s.terms_note && <div><dt>Terms</dt><dd>{s.terms_note}</dd></div>}
            {s.robots_policy && <div><dt>robots.txt</dt><dd>{s.robots_policy}</dd></div>}
            {s.rate_limit_per_min && <div><dt>Rate limit</dt><dd>{s.rate_limit_per_min} per minute</dd></div>}
            {s.auth_secret_name && <div><dt>Key name</dt><dd><code>{s.auth_secret_name}</code></dd></div>}
            {s.owner && <div><dt>Responsible</dt><dd>{s.owner}</dd></div>}
            {s.notes && <div><dt>Notes</dt><dd>{s.notes}</dd></div>}
          </dl></section>
      </div>
      {data.members.length > 0 && <section class="card"><div class="card__head"><h2>Generated searches in this family</h2><span class="muted">{data.members.length}</span></div>
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Generated searches"><table class="t t--mini"><thead><tr><th>ID</th><th>Name</th><th>Country</th><th>On</th><th>Last success</th></tr></thead>
          <tbody>{data.members.map((m) => <tr><td>{m.id}</td><td>{m.name}</td><td>{m.country ?? '—'}</td><td>{m.active ? 'yes' : 'no'}</td><td class="muted">{m.last_success_at ? ago(m.last_success_at) : 'never'}</td></tr>)}</tbody></table></div></section>}
      <section class="card"><div class="card__head"><h2>History</h2></div>
        {!data.changes.length ? <p class="card__pad muted" style="margin:0">No changes recorded.</p> :
          <div class="table-wrap" tabIndex={0} role="region" aria-label="History"><table class="t t--mini"><thead><tr><th>When</th><th>Who</th><th>What</th><th>Changes</th></tr></thead>
            <tbody>{data.changes.map((c) => <tr><td>{fmtDateTime(c.at)}</td><td>{c.actor}</td><td>{ACTION[c.action] ?? c.action}{c.note && <div class="muted" style="font-size:12px">{c.note}</div>}</td>
              <td style="font-size:12.5px">{Object.entries(c.changes ?? {}).map(([k, [a, b]]) => <div><strong>{k}</strong>: {fmt(a)} → {fmt(b)}</div>)}</td></tr>)}</tbody></table></div>}</section>
      <div class="grid grid--2">
        <section class="card"><div class="card__head"><h2>Connectivity tests and attempts</h2></div>
          {!data.attempts.length ? <p class="card__pad muted" style="margin:0">None yet.</p> : <ul class="activity">{data.attempts.map((a) => <li style="flex-direction:column; gap:2px"><span>{a.ok ? 'OK' : <span class="err-text">Problem</span>} · {a.kind === 'test' ? 'test' : 'collection'} · {a.http_status ? `HTTP ${a.http_status}` : a.error_class ?? ''}{a.ms != null ? ` · ${a.ms} ms` : ''}</span><span class="muted" style="font-size:12px">{fmtDateTime(a.started_at)}{a.actor ? ` · ${a.actor}` : ''}</span></li>)}</ul>}</section>
        <section class="card"><div class="card__head"><h2>The collector’s own log</h2></div>
          {!data.collector.length ? <p class="card__pad muted" style="margin:0">Nothing recorded by the collector yet.</p> : <ul class="activity">{data.collector.map((e) => <li style="flex-direction:column; gap:2px"><span>{e.action ?? (e.ok ? 'OK' : 'Failed')}{e.found != null ? ` · ${e.found} found, ${e.new_docs} new` : ''}{e.message ? ` · ${e.message}` : ''}</span><span class="muted" style="font-size:12px">{fmtDateTime(e.at)}{e.actor ? ` · ${e.actor}` : ''}</span></li>)}</ul>}</section>
      </div>
      {editing && <SourceForm source={s} meta={meta} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); reload(); }} />}
    </div>
  );
}

const fmt = (x) => (x == null || x === '' ? '—' : Array.isArray(x) ? x.join(', ') || '—' : typeof x === 'object' ? JSON.stringify(x) : String(x));
