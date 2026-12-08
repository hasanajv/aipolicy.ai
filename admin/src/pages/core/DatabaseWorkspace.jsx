// One database (owner, 25 Nov 2026; docs/ADMIN-CONTROL-CENTRE.md §12–§13). #/db/<database>/<tab>. The tabs, ALWAYS in this
// order: Overview · Approvals · Updates · Rejected & withdrawn · Records (the database's existing screen) · Sources ·
// Fields & visibility · Texts & settings · Downloads (databases.js). The Bias Registry has its own sections instead:
// Overview · Incoming reports · In review · Approved for public statistics · Rejected / closed · Messages with reporters ·
// Public summary preview (the existing registry screens).
//   overview   GET /workspaces/:id/summary and the M6.3 health page (/workspaces/:id)
//   approvals  DbOwner.jsx Approvals (GET /workspaces/:id/approvals; held records: core/Held.jsx)
//   updates    "Run an update now" (DbOwner.jsx RunNow) and the history: GET /workspaces/:id/monthly; approve or decline a
//              whole update with POST /monthly-update/runs/:id/approvals/:dataset
//   rejected   DbOwner.jsx Rejected (GET /workspaces/:id/rejected)
//   sources    core/SourceHealth.jsx limited to the database (GET /source-health?dataset=)
//   fields     the completeness rule for its fields (GET /datasets/fields?dataset=)
//   downloads  GET /workspaces/:id/downloads; snapshots with the existing POST /datasets/snapshots
//   settings   the public texts kept in the database, preview and owner-only edit with a changelog note (/workspaces/:id/texts)
// Old tab addresses (held, monthly, corrections) redirect (main.jsx, databases.js OLD_TABS). Every change goes through the
// existing publication paths; this page adds no way round them.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Dialog, Field, Icon, toast, errText, ago, fmtDate, fmtDateTime, SheetBlock, FigFrame } from '../../ui.jsx';
import { num } from '../intel/common.jsx';
import { databaseById } from '../../databases.js';
import { Workspace as Health } from './Workspaces.jsx';
import SourceHealth from './SourceHealth.jsx';
import { Approvals, RunNow, Rejected } from './DbOwner.jsx';
import Reports from '../Reports.jsx';
import Inbox from '../Inbox.jsx';
import RegistryPublic from '../RegistryPublic.jsx';

const TITLES = { overview: 'Overview', approvals: 'Approvals', updates: 'Updates', rejected: 'Rejected & withdrawn', sources: 'Sources', fields: 'Fields & visibility', downloads: 'Downloads', settings: 'Texts & settings' };
/** The Bias Registry's own sections (reports from people, not a records database): the existing registry screens. */
const REGISTRY = { incoming: true, review: true, approved: true, closed: true, messages: true, public: true };
const Pill = ({ tone, children }) => <span class={`pill pill--${tone}`}>{children}</span>;
const Stat = ({ label, value, href, hint, red }) => {
  const body = <><span>{label}</span><strong class={red ? 'is-red' : ''}>{value}</strong>{hint && <small class="muted">{hint}</small>}</>;
  return href ? <a class="card card__pad stat stat--link" href={href}>{body}</a> : <div class="card card__pad stat">{body}</div>;
};
/** Where a person adds a record by hand, where the database has such a screen. */
const NEW_RECORD = { observatory: (d) => `#/observatory/${d.id}/record/new`, 'incident-map': () => '#/incident-map/cases?new=1', 'law-and-standards': () => '#/hub/records' };

export default function DatabaseWorkspace({ id, tab = 'overview', me }) {
  const d = databaseById(id);
  if (!d) return <div class="card card__pad"><h1 style="font-size:20px">No such database</h1><p><a href="#/workspaces">All databases</a></p></div>;
  const can = (a) => me.areas.includes(a);
  const notYours = <div class="card card__pad"><h1 style="font-size:20px; margin-bottom:6px">Not part of your role</h1><p class="muted" style="margin:0">This part of {d.label} is not part of your role. <a href="#/">Back to Today</a></p></div>;
  if (d.kind === 'registry' && REGISTRY[tab]) {
    if (!can('reports')) return notYours;
    if (tab === 'incoming') return <Reports base={`#/db/${d.id}/incoming`} title="Incoming reports" />;
    if (tab === 'review') return <Reports base={`#/db/${d.id}/review`} stage="review" />;
    if (tab === 'approved') return <Reports base={`#/db/${d.id}/approved`} stage="approved" />;
    if (tab === 'closed') return <Reports base={`#/db/${d.id}/closed`} stage="declined" />;
    if (tab === 'messages') return <Inbox />;
    return <RegistryPublic />;
  }
  const allowed = tab === 'sources' ? can('sources') : can('datasets');
  if (!can(d.area) || !allowed || !TITLES[tab] || (d.kind === 'registry' && ['approvals', 'updates', 'rejected', 'sources', 'fields'].includes(tab))) return notYours;
  if (tab === 'approvals') return <Approvals d={d} me={me} />;
  if (tab === 'rejected') return <Rejected d={d} />;
  if (tab === 'sources') return <div class="stack"><SourceHealth dataset={d.id} embedded /><p class="muted" style="margin:0; font-size:13px">Every source of the registry with its settings: <a href={`#/sources?dataset=${d.id}`}>all sources of this database</a>.</p></div>;
  if (tab === 'updates') return <Monthly d={d} />;
  if (tab === 'fields') return <Fields d={d} />;
  if (tab === 'downloads') return <Downloads d={d} me={me} />;
  if (tab === 'settings') return <Texts d={d} />;
  return <Overview d={d} me={me} />;
}

// ---------------------------------------------------------------- overview
function Overview({ d, me }) {
  const { data: s, loading, reload } = useLoad(`/workspaces/${d.id}/summary`);
  if (loading && !s) return <div class="card"><Loading rows={6} /></div>;
  if (!s) return <div class="card"><Empty title="This overview could not be loaded"><Button onClick={reload}>Try again</Button></Empty></div>;
  const k = s.counts, m = s.monthly;
  const newRec = (NEW_RECORD[d.kind] ?? NEW_RECORD[d.id])?.(d);
  return (
    <div class="stack">
      <PageHeader title={s.dataset.name} eyebrow={`Database · ${TITLES.overview}`}
        block={<SheetBlock tag="Overview" cells={[
          { k: 'Public listing', v: s.dataset.public ? 'Listed' : 'Not listed' },
          { k: 'Last change', v: s.last_change_at ? ago(s.last_change_at) : 'not recorded' },
          { k: 'Last update', v: m.last_run ? <>#{m.last_run.id} · {m.last_run.finished_at ? fmtDate(m.last_run.finished_at) : m.last_run.status}</> : 'none yet' },
          { k: 'Update', v: m.open_run ? <span class="pill pill--work">Running</span> : m.due_after && new Date(m.due_after).getTime() < Date.now() ? <span class="pill pill--stale" title={`A month after the last update was ${fmtDate(m.due_after)}`}>Update due</span> : <span class="pill pill--live">Up to date</span> },
        ]} />}
        sub={<><Pill tone={s.dataset.public ? 'ok' : 'off'}>{s.dataset.public ? 'Listed publicly' : 'Not listed publicly'}</Pill>{s.dataset.status === 'retired' && <> <Pill tone="off">Retired</Pill></>} Last change {s.last_change_at ? ago(s.last_change_at) : 'not recorded'}. Counted from the database {ago(s.generated_at)}.</>}
        actions={<>{d.kind !== 'registry' && <a class="btn btn--primary" href={`#/db/${d.id}/approvals`}>Approvals</a>}<a class="btn btn--secondary" href={d.kind === 'registry' ? `#/db/${d.id}/incoming` : d.records}>Open the {d.kind === 'registry' ? 'incoming reports' : d.recordsLabel.toLowerCase()}</a>{newRec && <a class="btn btn--secondary" href={newRec}><Icon name="plus" size={15} />Add a record</a>}</>} />
      <FigFrame label="Counts" note={`counted from the database ${ago(s.generated_at)}`}>
      <div class="grid grid--4">
        <Stat label={d.kind === 'registry' ? 'Approved for public statistics' : 'Published'} value={num(k.published)} href={d.kind === 'observatory' ? `${d.records}?state=published` : d.kind === 'registry' ? `#/db/${d.id}/approved` : d.records} hint={`${num(k.total)} records in all`} />
        {d.held && <Stat label="Held for review" value={num(k.held)} href={`#/db/${d.id}/approvals?kind=held`} hint="held by the independent source check" red={k.held > 0} />}
        <Stat label={d.kind === 'governance' ? 'Values proposed' : d.kind === 'registry' ? 'Cases received' : 'Candidates'} value={num(k.candidates)} href={d.kind === 'observatory' ? `${d.records}?state=candidate` : d.kind === 'registry' ? `#/db/${d.id}/incoming` : `#/db/${d.id}/approvals`} hint="not public" />
        {d.kind !== 'governance' && <Stat label="In review" value={num(k.in_review)} href={d.kind === 'observatory' ? `${d.records}?state=in_review` : d.kind === 'registry' ? `#/db/${d.id}/review` : `#/db/${d.id}/approvals`} hint="not public" />}
        <Stat label="Review tasks" value={num(k.review_tasks)} href={s.links.review} hint={`${num(k.review_high)} high risk`} />
        {d.corrections && <Stat label="Open corrections" value={num(k.corrections_open)} href={`#/db/${d.id}/approvals?kind=correction`} hint="requests from the public and organisations" />}
      </div>
      </FigFrame>
      {k.note && <p class="muted" style="margin:0; font-size:13px">{k.note}</p>}
      {k.extra?.length > 0 && <section class="card"><div class="card__pad"><ul class="activity">{k.extra.map((x) => <li><span><a href={x.href}><strong>{x.label}</strong></a></span><strong>{num(x.n)}</strong></li>)}</ul></div></section>}

      <section class="card" aria-labelledby="ov-mu"><div class="card__head"><h2 id="ov-mu">Monthly update</h2>{d.monthly && <a class="btn btn--secondary btn--sm" href={`#/db/${d.id}/updates`}>Updates of this database</a>}</div>
        <div class="card__pad stack" style="gap:8px">
          <p style="margin:0">{m.explain}</p>
          <dl class="kv">
            <div><dt>Now</dt><dd>{m.open_run ? <a href={m.open_run.link}>Update #{m.open_run.id} is {m.open_run.status}</a> : 'No update is running.'}</dd></div>
            <div><dt>Last update</dt><dd>{m.last_run ? <><a href={m.last_run.link}>#{m.last_run.id}</a> · {m.last_run.status} · finished {fmtDateTime(m.last_run.finished_at)}{m.gated && <> · {m.last_run.decision ? `your decision: ${m.last_run.decision.decision}` : `${num(m.last_run.waiting)} items not yet decided`}</>}</> : 'None yet.'}</dd></div>
            <div><dt>Next update</dt><dd>{m.gate_on ? `Whenever you start it: “Run an update now” on the Updates tab (this database), or Settings → Monthly update schedule (all databases)${m.due_after ? `; a month after the last one is ${fmtDate(m.due_after)}` : ''}. The collectors do not start on their own.` : m.schedule.enabled && m.schedule.next_scheduled ? `Scheduled ${fmtDateTime(m.schedule.next_scheduled)}` : 'Not scheduled: start it on the Updates tab.'}</dd></div>
          </dl>
        </div></section>

      {(s.links.methodology || s.links.public_page) && <nav class="card card__pad row" style="flex-wrap:wrap; gap:8px" aria-label="Public pages">
        {s.links.public_page && <a class="btn btn--secondary btn--sm" href={s.links.public_page} target="_blank" rel="noopener noreferrer">Public page</a>}
        {s.links.methodology && <a class="btn btn--secondary btn--sm" href={s.links.methodology} target="_blank" rel="noopener noreferrer">Methodology (public page)</a>}
        {s.can.edit_texts && <a class="btn btn--secondary btn--sm" href={`#/db/${d.id}/settings`}>Edit the public texts</a>}
      </nav>}
      {!['registry', 'lens'].includes(d.kind) && me.areas.includes('datasets') && <><h2 style="font-size:17px; margin:6px 0 0">Health of this database</h2><Health id={d.id} embedded /></>}
    </div>
  );
}

// ---------------------------------------------------------------- monthly updates
const recordLink = (d, id) => (d.kind === 'observatory' ? `#/observatory/${d.id}/record/${id}` : d.id === 'law-and-standards' ? `#/hub/verify/${id}` : d.records);
function Monthly({ d }) {
  const { data, loading, reload } = useLoad(`/workspaces/${d.id}/monthly`);
  const [dlg, setDlg] = useState(null);
  const [busy, setBusy] = useState(false);
  if (loading && !data) return <div class="card"><Loading rows={5} /></div>;
  if (!data) return <div class="card"><Empty title="The monthly updates could not be loaded"><Button onClick={reload}>Try again</Button></Empty></div>;
  const decide = async () => {
    setBusy(true);
    const r = await api('POST', `/monthly-update/runs/${dlg.run.id}/approvals/${d.id}`, { decision: dlg.decision, note: dlg.note || undefined });
    setBusy(false);
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    const o = r.data.outcome;
    toast(dlg.decision === 'approve' ? `Approved: ${o.published.length} published${o.left_in_review.length ? `, ${o.left_in_review.length} left in review` : ''}${o.released ? `, ${o.released} released for Verify` : ''}` : 'Declined: nothing published');
    setDlg(null); reload();
  };
  return (
    <div class="stack">
      <PageHeader title={`Updates: ${d.label}`} sub={data.explain} actions={<a class="btn btn--secondary" href="#/monthly-update">All databases at once</a>} />
      <RunNow d={d} data={data} reload={reload} />
      {data.gated && <details class="card card__pad"><summary style="cursor:pointer; font-weight:600">How approval of an update works</summary><p class="muted" style="margin:8px 0 0; font-size:13.5px">{data.rules.join(' ')} You can also approve or reject items one by one in Approvals.</p></details>}
      <h2 style="font-size:17px; margin:4px 0 0">History of updates</h2>
      {!data.runs.length ? <div class="card"><Empty icon="calendar" title="No update yet" text="Press “Run an update now” above. It publishes nothing by itself." /></div> :
        data.runs.map((r) => <section class="card"><div class="card__head"><h2>Update #{r.id} · {r.status}{r.only_this ? ' · this database only' : ' · all databases'}</h2><a class="btn btn--ghost btn--sm" href={r.link}>Details</a></div>
          <div class="card__pad stack" style="gap:8px">
            <p class="muted" style="margin:0; font-size:13px">Started by {r.requested_by} {fmtDateTime(r.requested_at)}{r.finished_at ? ` · finished ${fmtDateTime(r.finished_at)}` : ''}</p>
            {r.report ? <>
              <p style="margin:0">{r.report.summary}</p>
              <p class="muted" style="margin:0; font-size:13px">Sources tried {num(r.report.sources.tried)} · read {num(r.report.sources.succeeded)} · failed {num(r.report.sources.failed)} · new candidates {num(r.report.new_candidates)} · proposed changes {num(r.report.proposed_changes)} · possible duplicates {num(r.report.duplicates)} · waiting for review {num(r.report.awaiting_review)}</p>
              <p class="muted" style="margin:0; font-size:13px">Published at the start {num(r.report.published_at_start ?? 0)} · published now {num(r.report.published_now ?? 0)}{r.item_decisions?.length ? ` · decided one by one: ${r.item_decisions.map((x) => `${x.n} ${x.decision}`).join(', ')}` : ''}</p>
              {r.report.errors.length > 0 && <p class="err-text" style="margin:0; font-size:13px">{r.report.errors.join(' · ')}</p>}
            </> : <p class="muted" style="margin:0">{r.finished ? 'The report has no entry for this database.' : 'The report is written when the update has finished.'}</p>}
            {data.gated && r.finished && <div style="border-top:1px solid var(--rule); padding-top:8px">
              <strong>Your approval</strong>
              {r.approval?.decision ? <p style="margin:4px 0 0">{r.approval.decision.decision === 'approved' ? 'Approved' : 'Declined'} by {r.approval.decision.staff_name} {fmtDateTime(r.approval.decision.decided_at)}{r.approval.decision.note ? ` — ${r.approval.decision.note}` : ''}.</p>
                : <p style="margin:4px 0 0">{num(r.approval?.waiting ?? 0)} items of this update are not yet decided (the independent judges decide, owner decision 17). {r.approval?.effect}</p>}
              {r.waiting_ids.length > 0 && <details style="margin-top:6px"><summary>The items ({r.waiting_ids.length}{r.waiting_ids.length >= 50 ? '+' : ''})</summary>
                <ul style="margin:6px 0 0; font-size:13px">{r.waiting_ids.map((x) => <li><a href={recordLink(d, x)}>{x}</a></li>)}</ul></details>}
              {data.can_approve && r.approval?.decision?.decision !== 'approved' && <div class="row" style="gap:6px; margin-top:8px; flex-wrap:wrap">
                <Button size="sm" variant="primary" onClick={() => setDlg({ run: r, decision: 'approve', note: '' })}>Approve all of this update</Button>
                <a class="btn btn--secondary btn--sm" href={`#/db/${d.id}/approvals?kind=update`}>Decide one by one</a>
                {!r.approval?.decision && <Button size="sm" onClick={() => setDlg({ run: r, decision: 'decline', note: '' })}>Decline</Button>}
              </div>}
              {!data.can_approve && !r.approval?.decision && <p class="muted" style="margin:6px 0 0; font-size:13px">Only the owner (Super Administrator) approves.</p>}
            </div>}
          </div></section>)}
      <Dialog open={!!dlg} title={dlg?.decision === 'approve' ? `Approve ${d.label} for update #${dlg?.run.id}` : `Decline ${d.label} for update #${dlg?.run.id}`} onClose={() => setDlg(null)}
        footer={<><Button variant="ghost" onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" loading={busy} onClick={decide}>{dlg?.decision === 'approve' ? 'Approve and publish' : 'Decline'}</Button></>}>
        <p style="margin:0 0 10px">{dlg?.decision === 'approve' ? (dlg?.run.approval?.effect ?? '') + ' This is recorded as your approval, and cannot be undone.' : 'Nothing is published; the items stay in review. You can approve later.'}</p>
        <Field label="Note (kept with the decision)"><textarea class="input" rows={2} value={dlg?.note ?? ''} onInput={(e) => setDlg({ ...dlg, note: e.currentTarget.value })} /></Field>
      </Dialog>
    </div>
  );
}

// ---------------------------------------------------------------- fields & visibility
function Fields({ d }) {
  const { data, loading, reload } = useLoad(`/datasets/fields?dataset=${d.id}`);
  if (loading && !data) return <div class="card"><Loading rows={6} /></div>;
  if (!data) return <div class="card"><Empty title="The field rule could not be loaded"><Button onClick={reload}>Try again</Button></Empty></div>;
  return (
    <div class="stack">
      <PageHeader title={`${d.label}: fields and what the public sees`} sub="The completeness rule: a field filled in too few published records is kept internally and hidden from the public pages, lists and downloads, until enough records have it. The threshold is a setting (Settings → Configuration → Publication)." actions={<a class="btn btn--secondary" href="#/config">Configuration</a>} />
      {!data.tables.length ? <div class="card"><Empty title="No field rule is registered for this database" text="Every field is shown." /></div> :
        data.tables.map((t) => <section class="card"><div class="card__head"><h2>{t.label}</h2><span class="muted" style="font-size:13px">{t.judged ? `${num(t.published)} published · threshold ${t.threshold_percent} %` : 'Nothing published yet: no field is hidden'}</span></div>
          <div class="table-wrap" tabIndex={0} role="region" aria-label={`Fields of ${t.label}`}><table class="t"><thead><tr><th>Field</th><th>Filled</th><th>Share</th><th>Public</th><th>Why</th></tr></thead>
            <tbody>{t.fields.map((f) => <tr><td><strong>{f.label}</strong><div class="muted" style="font-size:12px"><code>{f.name}</code>{f.subset ? ` · of ${f.subset}` : ''}</div></td>
              <td>{num(f.filled)} / {num(f.base)}{f.candidates != null && <div class="muted" style="font-size:12px">waiting records: {num(f.candidates)}</div>}</td>
              <td>{f.rate == null ? '—' : `${Math.round(f.rate * 100)} %`}</td>
              <td>{f.shown ? <Pill tone="ok">Shown</Pill> : <Pill tone="off">Hidden</Pill>}</td><td class="muted" style="font-size:12.5px">{f.reason}{f.note ? ` ${f.note}` : ''}</td></tr>)}</tbody></table></div></section>)}
    </div>
  );
}

// ---------------------------------------------------------------- downloads
function Downloads({ d, me }) {
  const { data, loading, reload } = useLoad(`/workspaces/${d.id}/downloads`);
  const [busy, setBusy] = useState(false);
  if (loading && !data) return <div class="card"><Loading rows={4} /></div>;
  if (!data) return <div class="card"><Empty title="The downloads could not be loaded"><Button onClick={reload}>Try again</Button></Empty></div>;
  const snap = async () => {
    setBusy(true);
    const r = await api('POST', '/datasets/snapshots', { dataset: d.id });
    setBusy(false);
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    toast(r.data.created ? `Snapshot ${r.data.snapshot.version} taken` : 'Nothing changed: the latest snapshot stays'); reload();
  };
  return (
    <div class="stack">
      <PageHeader title={`${d.label}: downloads and exports`} sub={data.note} />
      <section class="card"><div class="card__head"><h2>Public downloads</h2></div><div class="card__pad">
        {!data.exports.length ? <p class="muted" style="margin:0">This database has no public download.</p> :
          <ul class="activity">{data.exports.map((e) => <li><span>{e.kind === 'admin' ? <a href={e.href}>{e.label}</a> : <><strong>{e.label}</strong><div class="muted" style="font-size:12px"><code>{e.href}</code></div></>}</span></li>)}</ul>}
        {data.research_export && <p style="margin:10px 0 0"><a href={data.research_export}>Research data export (anonymised, for research partners)</a></p>}
      </div></section>
      <section class="card"><div class="card__head"><h2>Downloads by readers, last 30 days</h2></div><div class="card__pad">
        {!data.downloads_30d.length ? <p class="muted" style="margin:0">No download recorded.</p> :
          <ul class="activity">{data.downloads_30d.map((x) => <li><span>{x.format.toUpperCase()}</span><span>{num(x.n)} downloads · {num(x.readers)} readers</span></li>)}</ul>}
      </div></section>
      <section class="card"><div class="card__head"><h2>Snapshots</h2>{me.areas.includes('datasets') && (me.capabilities ?? []).includes('datasets:edit') && <Button size="sm" loading={busy} onClick={snap}>Take a snapshot</Button>}</div><div class="card__pad">
        <p class="muted" style="margin:0 0 8px; font-size:13px">A snapshot records which published records the database held at one moment, with a checksum. It is public and permanent. <a href={data.snapshot_screen}>All snapshots</a></p>
        {!data.snapshots.length ? <p class="muted" style="margin:0">No snapshot yet.</p> :
          <ul class="activity">{data.snapshots.map((s) => <li><span><code>{s.version}</code> · {Object.entries(s.row_counts ?? {}).map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v ?? '—'}`).join(' · ')}</span><time class="muted">{fmtDateTime(s.created_at)}</time></li>)}</ul>}
      </div></section>
    </div>
  );
}

// ---------------------------------------------------------------- the public texts kept in the database
const show = (v) => (Array.isArray(v) ? v.join('\n') : v ?? '');
function Texts({ d }) {
  const { data, loading, reload } = useLoad(`/workspaces/${d.id}/texts`);
  const [edit, setEdit] = useState(null);
  const [preview, setPreview] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  if (loading && !data) return <div class="card"><Loading rows={6} /></div>;
  if (!data) return <div class="card"><Empty title="The texts could not be loaded"><Button onClick={reload}>Try again</Button></Empty></div>;
  const values = edit ?? Object.fromEntries(Object.entries(data.texts).map(([k, v]) => [k, show(v)]));
  const patch = () => Object.fromEntries(Object.entries(values).map(([k, v]) => [k, k === 'limitations' ? v.split('\n').map((x) => x.trim()).filter(Boolean) : v.trim() || null]));
  const doPreview = async () => {
    setBusy(true);
    const r = await api('POST', `/workspaces/${d.id}/texts/preview`, { patch: patch() });
    setBusy(false);
    if (!r.ok) return toast(r.data?.fields ? `Check: ${r.data.fields.join(', ')}` : errText(r), 'bad');
    setPreview(r.data);
  };
  const save = async () => {
    setBusy(true);
    const r = await api('PUT', `/workspaces/${d.id}/texts`, { patch: patch(), changelog_note: note });
    setBusy(false);
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    toast(r.data.changes.length ? `Saved: ${r.data.changes.map((x) => x.label).join(', ')}` : 'Nothing changed');
    setPreview(null); setEdit(null); setNote(''); reload();
  };
  const mark = async (h) => { const r = await api('POST', `/workspaces/${d.id}/texts/changes/${h.id}/changelog`, { written: !h.changelog_written }); if (!r.ok) return toast(errText(r), 'bad'); reload(); };
  const ds = data.dataset;
  return (
    <div class="stack">
      <PageHeader title={`${d.label}: texts and settings`} sub="The public texts of this database that are kept in the database (what GET /v1/datasets publishes). Preview a change before saving; every change asks for a changelog note and is kept below." />
      <div class="notice notice--info"><Icon name="info" size={18} /><span>{data.rules.join(' ')}</span></div>
      <section class="card"><div class="card__head"><h2>Settings</h2></div><div class="card__pad"><dl class="kv">
        <div><dt>Listed publicly</dt><dd>{ds.public ? 'Yes' : 'No'} · status {ds.status}</dd></div>
        <div><dt>Update frequency</dt><dd>{ds.update_frequency ?? '—'}</dd></div>
        <div><dt>Public pages</dt><dd>{ds.page_url ?? '—'} · methodology {ds.methodology_url ?? '—'}</dd></div>
        <div><dt>Last changed</dt><dd>{fmtDateTime(ds.updated_at)} by {ds.updated_by}</dd></div>
        <div><dt>Other settings</dt><dd>The completeness threshold, collection switches and the AI switch are in <a href="#/config">Configuration</a>; this database’s sources in its <a href={`#/db/${d.id}/sources`}>Sources</a> tab.</dd></div>
      </dl></div></section>
      <section class="card"><div class="card__head"><h2>Public texts</h2></div><div class="card__pad stack" style="gap:10px">
        {Object.keys(data.texts).map((k) => <Field label={data.labels[k]}>
          {data.can_edit ? <textarea class="input" rows={k === 'limitations' ? 5 : 3} value={values[k]} onInput={(e) => { setEdit({ ...values, [k]: e.currentTarget.value }); setPreview(null); }} />
            : <p class="dbw-pre">{show(data.texts[k]) || '—'}</p>}</Field>)}
        {data.can_edit ? <div class="row" style="gap:8px; flex-wrap:wrap"><Button loading={busy} onClick={doPreview}>Preview the change</Button>{edit && <Button variant="ghost" onClick={() => { setEdit(null); setPreview(null); }}>Discard</Button>}</div>
          : <p class="muted" style="margin:0; font-size:13px">Only the owner (Super Administrator) edits these texts.</p>}
      </div></section>
      {preview && <section class="card" aria-labelledby="tx-pv"><div class="card__head"><h2 id="tx-pv">Preview: what the public would read</h2></div><div class="card__pad stack" style="gap:10px">
        {!preview.changes.length ? <p class="muted" style="margin:0">Nothing changes.</p> : preview.changes.map((c) => <div><strong>{c.label}</strong><div class="dbw-diff">
          <div><div class="muted" style="font-size:12px">Now</div><p class="dbw-pre">{show(c.before) || '—'}</p></div><div><div class="muted" style="font-size:12px">After</div><p class="dbw-pre">{show(c.after) || '—'}</p></div></div></div>)}
        <details><summary>As GET /v1/datasets would publish it</summary><pre class="dbw-pre" style="font-family:var(--mono); font-size:12px">{JSON.stringify({ name: preview.public.name, description: preview.public.description, coverage: preview.public.coverage, update: preview.public.update, limitations: preview.public.limitations, citation: preview.public.citation }, null, 2)}</pre></details>
        {!preview.listed_publicly && <p class="muted" style="margin:0; font-size:13px">This database is not listed publicly at the moment: the texts are stored, and shown once it is listed.</p>}
        {preview.changes.length > 0 && <><Field label="Changelog note (required)" hint="What changed and why, in a sentence or two. A substantive change to a public claim also needs a dated Changelog entry on the website."><textarea class="input" rows={2} value={note} onInput={(e) => setNote(e.currentTarget.value)} /></Field>
          <div><Button variant="primary" loading={busy} disabled={note.trim().length < 10} onClick={save}>Save and publish the texts</Button></div></>}
      </div></section>}
      <section class="card"><div class="card__head"><h2>Changes</h2></div><div class="card__pad">
        {!data.history.length ? <p class="muted" style="margin:0">No change made here yet.</p> :
          <ul class="activity">{data.history.map((h) => <li><span><strong>{h.label}</strong> · {h.changelog_note}<div class="muted" style="font-size:12.5px">{h.changed_by} · {h.changelog_written ? 'in the website Changelog' : 'Changelog entry not yet written'}{data.can_edit && <> · <button type="button" class="linkbtn" onClick={() => mark(h)}>{h.changelog_written ? 'mark as not written' : 'mark as written'}</button></>}</div></span><time class="muted">{fmtDateTime(h.changed_at)}</time></li>)}</ul>}
      </div></section>
    </div>
  );
}
