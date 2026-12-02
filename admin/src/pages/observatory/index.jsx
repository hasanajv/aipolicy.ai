// Observatories (M3.0): one workspace per observatory built on the shared scaffold, from its definition (the API's meta).
//   #/observatory                         every observatory with its counts
//   #/observatory/<slug>                  the records: filters (state, search, country, origin, the definition's fields)
//   #/observatory/<slug>/record/<id>      one record: editor, sources and claims, checklist, review and publication, history
//   #/observatory/<slug>/sources          the registered sources linked to the observatory
// Nothing is public until a person publishes it here, from "In review", with the server's checklist passed.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Pager, Search, Tabs, toast, errText, fmtDate, ago, hashQuery, useDebounced } from '../../ui.jsx';
import RecordEditor from './Editor.jsx';

export const STATE = {
  candidate: { label: 'Candidate', tone: 'off', help: 'Created by a person, from our own data or by collection; not yet sent to review. Not public.' },
  in_review: { label: 'In review', tone: 'warn', help: 'Waiting for a person to check it against its sources. Not public.' },
  published: { label: 'Published', tone: 'ok', help: 'Approved and published by a person.' },
  unpublished: { label: 'Unpublished', tone: 'off', help: 'Was public and was taken off, with a reason.' },
  rejected: { label: 'Rejected', tone: 'off', help: 'Checked and not accepted. Not public.' },
  archived: { label: 'Archived', tone: 'off', help: 'Kept read-only.' },
};
export const StatePill = ({ s }) => <span class={`pill pill--${STATE[s]?.tone ?? 'off'}`} title={STATE[s]?.help}>{STATE[s]?.label ?? s}</span>;
const ORIGIN = (o) => (o === 'manual' ? 'Entered by a person' : o?.startsWith('seed:') ? `From our data (${o.slice(5)})` : o?.startsWith('collector:') ? `Collected (${o.slice(10)})` : o);

export default function ObservatoryArea({ slug, sub, item, me }) {
  if (!slug) return <Overview />;
  if (sub === 'record' && item) return <RecordEditor key={item} slug={slug} id={item} me={me} />;
  if (sub === 'sources') return <Sources slug={slug} />;
  return <Records slug={slug} />;
}

function Overview() {
  const { data, loading } = useLoad('/observatories');
  if (loading && !data) return <div class="card"><Loading rows={4} /></div>;
  if (!data) return <div class="card"><Empty title="Could not load the observatories" /></div>;
  return (
    <div class="stack">
      <PageHeader title="Observatories" sub="New datasets built on one shared scaffold: the same record editor, sources and claims, review and publication rule, history and public API for each. Nothing is public until a person publishes it." />
      <div class="grid grid--2">{data.items.map((o) => (
        <a class="card card__pad stat stat--link" href={`#/observatory/${o.slug}`}>
          <span>{o.name}</span>
          <strong>{(o.counts.in_review ?? 0) + (o.counts.candidate ?? 0)}</strong>
          <small class="muted">waiting for a person ({o.counts.candidate ?? 0} candidates, {o.counts.in_review ?? 0} in review) · {o.counts.published ?? 0} published · ids {o.prefix}-…{o.listed_publicly ? '' : ' · pages not yet listed publicly'}</small>
        </a>))}
      </div>
    </div>
  );
}

const TABS = (slug) => [{ id: '', label: 'Records' }, { id: 'sources', label: 'Sources' }].map((t) => ({ ...t, href: t.id ? `#/observatory/${slug}/${t.id}` : `#/observatory/${slug}` }));
const Nav = ({ slug, value }) => <Tabs tabs={TABS(slug)} value={value} onChange={(id) => { location.hash = TABS(slug).find((t) => t.id === id).href; }} />;

function Records({ slug }) {
  const init = hashQuery();
  const { data: meta } = useLoad(`/observatories/${slug}/meta`);
  const [f, setF] = useState({ state: init.get('state') ?? 'open', q: init.get('q') ?? '', country: '', origin: '', page: 1, ...Object.fromEntries([...init.entries()].filter(([k]) => !['state', 'q'].includes(k))) });
  const q = useDebounced(f.q);
  const params = new URLSearchParams(Object.entries({ ...f, q }).filter(([, v]) => v !== '' && v != null).map(([k, v]) => [k, String(v)])).toString();
  const { data, loading, reload } = useLoad(`/observatories/${slug}/records?${params}`);
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF({ ...f, [k]: v, page: k === 'page' ? v : 1 });
  const counts = Object.fromEntries((data?.counts ?? []).map((x) => [x.state, x.n]));
  const filters = (meta?.all_fields ?? []).filter((x) => x.filter && x.vocab && x.table === 'specific');
  const run = async (what) => {
    setBusy(true);
    const r = await api('POST', `/observatories/${slug}/${what}`, {});
    setBusy(false);
    if (!r.ok) return toast(errText(r), 'bad');
    toast(what === 'prepare' ? `Sources linked: ${r.data.sources?.total ?? 0}. New candidates: ${r.data.created ?? (r.data.incident_map?.created ?? 0) + (r.data.law_and_standards?.created ?? 0)}.${r.data.links ? ` Links proposed: ${(r.data.links.systems?.proposed ?? 0) + (r.data.links.assessments?.proposed ?? 0)} (a person confirms each).` : ''}` : `Collection queued for ${r.data.queued} of ${r.data.sources} sources. The worker runs it; new items arrive as candidates.`);
    reload();
  };
  return (
    <div class="stack">
      <PageHeader title={meta?.plural ?? 'Records'} sub={meta ? `${meta.label}s. Every record names an organisation: a person checks it against its sources, and publishes it from “In review”. ${meta.wording === 'draft' ? 'Public pages exist but are not linked; their wording waits for approval.' : ''}` : ''}
        back={{ href: '#/observatory', label: 'Observatories' }}
        actions={<>{meta?.can?.prepare && <Button loading={busy} onClick={() => run('prepare')}>{meta.can.prepare_label ?? 'Link sources and create candidates from our data'}</Button>}{meta?.can?.collect && <Button loading={busy} onClick={() => run('collect')}>Queue collection</Button>}
          <a class="btn btn--secondary" href={`#/observatory/${slug}/record/new`}><Icon name="plus" size={15} />New record</a></>} />
      <Nav slug={slug} value="" />
      {meta?.rules?.length > 0 && <div class="notice notice--info"><Icon name="info" size={18} /><span><strong>{meta.rules[0].text}</strong></span></div>}
      <div class="card">
        <div class="card__pad row" style="flex-wrap:wrap; gap:10px">
          <Search value={f.q} onInput={(v) => set('q', v)} placeholder="Search title, names, id" />
          <select class="input" style="width:auto" value={f.state} onChange={(e) => set('state', e.currentTarget.value)} aria-label="State">
            <option value="open">Waiting for a person ({(counts.candidate ?? 0) + (counts.in_review ?? 0)})</option>
            {Object.keys(STATE).map((s) => <option value={s}>{STATE[s].label} ({counts[s] ?? 0})</option>)}
            <option value="">All</option>
          </select>
          <select class="input" style="width:auto" value={f.origin} onChange={(e) => set('origin', e.currentTarget.value)} aria-label="Origin">
            <option value="">Any origin</option>{(data?.origins ?? []).map((o) => <option value={o.origin}>{ORIGIN(o.origin)} ({o.n})</option>)}
          </select>
          <input class="input" style="width:7em" placeholder="Country" value={f.country} onInput={(e) => set('country', e.currentTarget.value.toUpperCase())} aria-label="Country code" />
          {filters.map((x) => <select class="input" style="width:auto" value={f[x.name] ?? ''} onChange={(e) => set(x.name, e.currentTarget.value)} aria-label={x.label}>
            <option value="">{x.label}: any</option>{x.vocab.map((v) => <option value={v.code}>{v.label}</option>)}</select>)}
        </div>
        {loading && !data ? <Loading rows={8} /> : !data?.items.length ? ((data?.counts ?? []).reduce((a, x) => a + x.n, 0) === 0
          // No record at all is not "no match" (admin UX review, 2 Dec 2026): say where records come from.
          ? <Empty title="No records yet" text="New records arrive as candidates from the monthly update (or you add one by hand); each then waits for a person in Approvals. Nothing is public until it is approved." />
          : <Empty title="No records match" text="Change the filters above, or choose “All” to see every state." />) :
          <div class="table-wrap"><table class="t"><thead><tr><th>Record</th><th>Status</th><th>Country</th><th>Origin</th><th class="num">Sources</th><th>Updated</th></tr></thead>
            <tbody>{data.items.map((r) => <tr class="click" onClick={() => { location.hash = `#/observatory/${slug}/record/${r.id}`; }}>
              <td><strong>{r.title}</strong><div class="muted" style="font-size:12.5px">{r.id}{r.procedural_status ? ` · ${meta?.enums?.procedural_status?.find((x) => x.code === r.procedural_status)?.label ?? r.procedural_status}` : ''}{r.respondent_name ? ` · ${r.respondent_name}` : ''}</div></td>
              <td><StatePill s={r.state} /></td><td>{r.country ?? '—'}</td><td class="muted" style="font-size:12.5px">{ORIGIN(r.origin)}</td><td class="num">{r.sources}</td><td>{ago(r.updated_at)}</td></tr>)}</tbody></table></div>}
        <Pager page={data?.page ?? 1} total={data?.total ?? 0} pageSize={data?.pageSize ?? 30} onPage={(p) => set('page', p)} />
      </div>
    </div>
  );
}

function Sources({ slug }) {
  const { data: meta, loading } = useLoad(`/observatories/${slug}/meta`);
  if (loading && !meta) return <div class="card"><Loading rows={8} /></div>;
  if (!meta) return <div class="card"><Empty title="Could not load the sources" /></div>;
  return (
    <div class="stack">
      <PageHeader title={`${meta.plural}: sources`} sub="Registered sources linked to this observatory (free public sources only). Collected sources are read by their connector and every matching item becomes a candidate; the others are read by a person. Settings are changed in Sources & datasets." back={{ href: `#/observatory/${slug}`, label: meta.plural }} />
      <Nav slug={slug} value="sources" />
      <div class="card"><div class="table-wrap"><table class="t"><thead><tr><th>Source</th><th>Country</th><th>How</th><th>Access</th><th>Last success</th></tr></thead>
        <tbody>{meta.sources.map((s) => <tr class="click" onClick={() => { location.hash = `#/sources/${encodeURIComponent(s.source_id)}`; }}>
          <td><strong>{s.name}</strong><div class="muted" style="font-size:12.5px">{s.source_id} · {s.category}{s.note ? ` · ${s.note}` : ''}</div></td><td>{s.country ?? '—'}</td>
          <td>{s.collect ? <span class="pill pill--ok">Collected ({s.connector})</span> : <span class="pill pill--off">Read by a person</span>}</td>
          <td class="muted" style="font-size:12.5px">{s.access === 'public' ? 'Public' : s.access_note ?? s.access}</td><td>{s.last_success_at ? fmtDate(s.last_success_at) : '—'}</td></tr>)}</tbody></table></div></div>
    </div>
  );
}
