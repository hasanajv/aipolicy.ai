// Incident Map → Review queue and cases: filters (kept in the address, so a reload or a shared link shows the same
// queue), bulk publish (with a confirmation that lists what becomes public), bulk reject, bulk unpublish (admin only:
// the way back from a mistaken mass publication), and "New case" from scratch.
import { useEffect, useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Dialog, Field, Pager, Search, toast, errText, ago, hashQuery, useDebounced } from '../../ui.jsx';
import { IncidentNav } from './index.jsx';
import { STATE, GROUP, GRADE, Pill, IM_ERRORS, positionRequired } from './common.jsx';

const STATES = [['', 'All states'], ['in_review', 'In review'], ['candidate', 'Candidates'], ['published', 'Published'], ['unpublished', 'Unpublished'], ['rejected', 'Rejected']];
export default function Cases({ me }) {
  const hq = hashQuery();
  const [f, setF] = useState({ state: hq.get('state') ?? 'in_review', country: hq.get('country') ?? '', status_group: hq.get('status_group') ?? '', grade: hq.get('grade') ?? '', attention: hq.get('attention') === '1', held: hq.get('held') === '1', review: hq.get('review') === 'overdue',
    q: hq.get('q') ?? '' });
  const [page, setPage] = useState(Math.max(1, Number(hq.get('page')) || 1));
  const [sel, setSel] = useState([]);
  const [plan, setPlan] = useState(null);       // dry run of a bulk action
  const [anyway, setAnyway] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [fresh, setFresh] = useState(hq.get('new') === '1' ? { title: '', country: '' } : null);
  const dq = useDebounced(f.q);
  const qs = new URLSearchParams({ page: String(page) });
  if (f.attention) qs.set('attention', '1'); else if (f.review) qs.set('review', 'overdue'); else if (f.state) qs.set('state', f.state);
  for (const k of ['country', 'status_group', 'grade']) if (f[k]) qs.set(k, f[k]);
  if (f.held) qs.set('held', '1');
  if (dq) qs.set('q', dq);
  const { data: d, loading, reload } = useLoad(`/incidents/cases?${qs}`);
  useEffect(() => { setSel([]); }, [qs.toString()]);
  // The filters live in the address (#/incident-map/cases?state=…&country=…): replaced in place, so no history entry per keystroke and no reload of the page.
  useEffect(() => {
    const u = new URLSearchParams();
    if (f.attention) u.set('attention', '1'); else if (f.review) u.set('review', 'overdue'); else u.set('state', f.state);
    for (const k of ['country', 'status_group', 'grade', 'q']) if (f[k]) u.set(k, f[k]);
    if (f.held) u.set('held', '1');
    if (page > 1) u.set('page', String(page));
    const next = `#/incident-map/cases?${u}`;
    if (location.hash !== next && location.hash.split('?')[0] === '#/incident-map/cases') history.replaceState(null, '', next);
  }, [f, page]);
  const set = (patch) => { setF({ ...f, ...patch }); setPage(1); };
  const toggle = (id) => setSel(sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]);
  const admin = me.role === 'admin';

  const prepare = async (action) => {
    setBusy(true); setAnyway(false); setReason('');
    const r = await api('POST', '/incidents/cases/bulk', { ids: sel, action, dry: true });
    setBusy(false);
    if (!r.ok) return toast(errText(r), 'bad');
    setPlan(r.data);
  };
  const withAnyway = async (v) => {
    setAnyway(v);
    const r = await api('POST', '/incidents/cases/bulk', { ids: sel, action: 'publish', dry: true, anyway: v });
    if (r.ok) setPlan(r.data);
  };
  const carryOut = async () => {
    setBusy(true);
    const r = await api('POST', '/incidents/cases/bulk', { ids: sel, action: plan.action, ...(plan.action === 'publish' && anyway ? { anyway: true } : {}), ...(plan.action === 'reject' || plan.action === 'unpublish' ? { reason: reason.trim() } : {}) });
    setBusy(false);
    if (!r.ok) return toast(IM_ERRORS[r.data?.error] ?? errText(r), 'bad');
    toast(`${r.data.done} ${r.data.done === 1 ? 'case' : 'cases'} ${plan.action === 'publish' ? 'published' : plan.action === 'reject' ? 'rejected' : plan.action === 'unpublish' ? 'unpublished: no longer public' : 'reopened'}${r.data.skipped ? `, ${r.data.skipped} skipped` : ''}`);
    setPlan(null); setSel([]); reload();
  };
  const create = async () => {
    setBusy(true);
    const r = await api('POST', '/incidents/cases', { title: fresh.title.trim(), country: fresh.country.trim().toUpperCase() });
    setBusy(false);
    if (!r.ok) return toast(IM_ERRORS[r.data?.error] ?? errText(r), 'bad');
    location.hash = `#/incident-map/case/${r.data.id}`;
  };
  const by = d?.counts.by_state ?? {};
  const willPublish = plan?.results.filter((r) => r.ok) ?? [], skipped = plan?.results.filter((r) => !r.ok) ?? [];

  return (
    <div class="stack">
      <PageHeader title="Review queue and cases" sub="Every case of the Incident Map, whatever its state. Only published cases are public. Open a case to check it against its sources, edit it and publish it; or select several and publish them together."
        actions={<Button variant="primary" onClick={() => setFresh({ title: '', country: '' })}><Icon name="plus" size={15} />New case</Button>} />
      <IncidentNav value="cases" counts={{ cases: by.in_review || undefined }} />
      <div class="toolbar">
        <select class="select" aria-label="State" value={f.attention ? '' : f.state} onChange={(e) => set({ state: e.currentTarget.value, attention: false })}>{STATES.map(([k, label]) => <option value={k}>{label}{k && by[k] != null ? ` (${by[k]})` : ''}</option>)}</select>
        <select class="select" aria-label="Country" value={f.country} onChange={(e) => set({ country: e.currentTarget.value })}><option value="">All countries</option>{(d?.countries ?? []).map((c) => <option value={c.code}>{c.name} ({c.n})</option>)}</select>
        <select class="select" aria-label="Status group" value={f.status_group} onChange={(e) => set({ status_group: e.currentTarget.value })}><option value="">Any legal status</option><option value="established">Established</option><option value="alleged_or_pending">Alleged or pending</option><option value="reported">Reported</option><option value="not_upheld">Not upheld</option></select>
        <select class="select" aria-label="Evidence grade" value={f.grade} onChange={(e) => set({ grade: e.currentTarget.value })}><option value="">Any grade</option><option value="A">Grade A</option><option value="B">Grade B</option><option value="C">Grade C</option></select>
        <label class="check" style="align-items:center"><input type="checkbox" checked={f.held} onChange={(e) => set({ held: e.currentTarget.checked })} /><span>Held{d ? ` (${d.counts.held ?? 0})` : ''}</span></label>
        <label class="check" style="align-items:center"><input type="checkbox" checked={f.review} onChange={(e) => set({ review: e.currentTarget.checked, attention: false })} /><span>Periodic review due</span></label>
        <label class="check" style="align-items:center"><input type="checkbox" checked={f.attention} onChange={(e) => set({ attention: e.currentTarget.checked })} /><span>Needs attention{d ? ` (${d.counts.attention})` : ''}</span></label>
        <Search value={f.q} onInput={(v) => set({ q: v })} placeholder="Search title, organisation or id" />
      </div>
      {sel.length > 0 && <div class="notice notice--info" role="status" style="align-items:center"><span style="flex:1"><strong>{sel.length} selected.</strong> Publishing shows you first exactly what will become public.</span>
        <div class="row"><Button size="sm" variant="primary" loading={busy} onClick={() => prepare('publish')}>Publish selected…</Button><Button size="sm" loading={busy} onClick={() => prepare('reject')}>Reject selected…</Button>{(d?.can?.bulk_unpublish ?? admin) && <Button size="sm" variant="danger" loading={busy} onClick={() => prepare('unpublish')}>Unpublish selected…</Button>}<Button size="sm" variant="ghost" onClick={() => setSel([])}>Clear</Button></div></div>}
      <section class="card">
        {loading && !d ? <Loading rows={8} /> : !d?.items.length ? <Empty icon="list" title="No cases match" text="Change the filters, or load the researchers' snapshot (npm run incidents:import-snapshot)." /> :
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Cases"><table class="t"><thead><tr>
            <th style="width:34px"><input type="checkbox" aria-label="Select all on this page" checked={d.items.every((i) => sel.includes(i.id))} onChange={(e) => setSel(e.currentTarget.checked ? [...new Set([...sel, ...d.items.map((i) => i.id)])] : sel.filter((x) => !d.items.some((i) => i.id === x)))} /></th>
            <th>Case</th><th>Country</th><th>Legal status</th><th>Grade</th><th>State</th><th>Attention</th></tr></thead>
            <tbody>{d.items.map((i) => <tr>
              <td><input type="checkbox" aria-label={`Select ${i.title}`} checked={sel.includes(i.id)} onChange={() => toggle(i.id)} /></td>
              <td style="max-width:460px; min-width:230px"><a href={`#/incident-map/case/${i.id}`} style="text-decoration:none; color:inherit"><strong>{i.title}</strong></a>
                <div class="muted" style="font-size:12.5px"><a class="ref" href={`#/incident-map/case/${i.id}`}>{i.id}</a> · {i.deployer || 'organisation not set'}{i.date_key ? ` · ${i.date_key}` : ''} · {i.sources} {i.sources === 1 ? 'source' : 'sources'}</div></td>
              <td>{i.country_name}</td>
              <td><Pill map={GROUP} v={i.status_group} /><div style="font-size:12.5px; margin-top:3px">{i.labels.legal_status ?? <span class="muted">not set</span>}</div>{i.status_as_of && <div class="muted" style="font-size:12px">as of {i.status_as_of}</div>}</td>
              <td><Pill map={GRADE} v={i.evidence_grade} />{i.collector_confidence === 'medium' && <div class="muted" style="font-size:12px" title={i.review_note ?? ''}>collector: medium</div>}</td>
              <td><Pill map={STATE} v={i.state} />{i.state === 'published' && <div class="muted" style="font-size:12px">by {i.published_by}</div>}{i.edited_at && <div class="muted" style="font-size:12px">edited {ago(i.edited_at)}</div>}</td>
              <td style="font-size:12.5px; min-width:190px">{i.status_review_due && <div><span class="pill pill--work">Status review due</span></div>}{i.dead_primary_source ? <div><span class="pill pill--bad">First source dead</span></div> : i.broken_sources > 0 && <div><span class="pill pill--new">{i.broken_sources} broken {i.broken_sources === 1 ? 'link' : 'links'}</span></div>}
                {i.hold_reason && <div style="max-width:240px"><span class="pill pill--bad">Held</span> <span class="muted">Held for editorial decision: {i.hold_reason}</span></div>}
                {i.import_pending && <div><span class="pill pill--info">Snapshot differs</span></div>}{!i.has_position && positionRequired(i.status_group) && <div class="muted">no position recorded</div>}</td>
            </tr>)}</tbody></table></div>}
        {d && <Pager page={d.page} total={d.total} pageSize={d.pageSize} onPage={setPage} />}
      </section>

      <Dialog wide open={!!plan} title={plan?.action === 'publish' ? 'Publish these cases?' : plan?.action === 'unpublish' ? 'Unpublish these cases?' : 'Reject these cases?'} onClose={() => setPlan(null)}
        footer={<><Button variant="ghost" onClick={() => setPlan(null)}>Cancel</Button><Button variant={plan?.action === 'publish' ? 'primary' : 'red'} loading={busy} disabled={!willPublish.length || (plan?.action !== 'publish' && reason.trim().length < 5)} onClick={carryOut}>
          {plan?.action === 'publish' ? `Publish ${willPublish.length} ${willPublish.length === 1 ? 'case' : 'cases'}` : plan?.action === 'unpublish' ? `Unpublish ${willPublish.length} ${willPublish.length === 1 ? 'case' : 'cases'}` : `Reject ${willPublish.length}`}</Button></>}>
        {plan && <div class="stack" style="gap:14px">
          {plan.action === 'publish' ? <p style="margin:0">These cases become <strong>public on the website and in the app</strong>, each with the organisation named, its legal status, evidence grade and sources. Your name and the time are recorded.</p>
            : plan.action === 'unpublish' ? <p style="margin:0">These cases <strong>leave the website, the app, the downloads and the list of changes at once</strong>. They stay here with their history, in the state “Unpublished”, and each can be published again. Your name, the time and your reason are recorded.</p>
            : <p style="margin:0">Rejected cases stay in the database with your reason and are never public. A case can be reopened later.</p>}
          {willPublish.length > 0 && <div><strong style="font-size:13px">{plan.action === 'publish' ? 'Will become public' : plan.action === 'unpublish' ? 'Will no longer be public' : 'Will be rejected'} ({willPublish.length})</strong>
            <ul style="margin:6px 0 0; padding-left:18px; font-size:13.5px; max-height:220px; overflow:auto">{willPublish.map((r) => <li><strong>{r.title}</strong> <span class="muted">· {r.deployer} · {r.legal_status}</span>{r.open.length > 0 && <div class="err-text" style="font-size:12.5px">published anyway with: {r.open.join('; ')}</div>}</li>)}</ul></div>}
          {skipped.length > 0 && <div><strong style="font-size:13px">Not included ({skipped.length})</strong>
            <ul style="margin:6px 0 0; padding-left:18px; font-size:13.5px; max-height:180px; overflow:auto">{skipped.map((r) => <li><strong>{r.title ?? r.id}</strong> <span class="muted">· {r.error === 'checklist_open' ? 'checklist has open items' : r.error === 'already_published' ? 'already published' : r.error === 'wrong_state' ? (plan.action === 'unpublish' ? 'not published' : 'published: unpublish it first') : r.error}</span>
              {r.open.length > 0 && <div class="muted" style="font-size:12.5px">{r.open.join('; ')}</div>}</li>)}</ul></div>}
          {plan.action === 'publish' && (skipped.some((r) => r.error === 'checklist_open') || anyway) && (plan.can_override
            ? <label class="check"><input type="checkbox" checked={anyway} onChange={(e) => withAnyway(e.currentTarget.checked)} /><span><strong>Publish anyway</strong> the cases whose checklist has open items. This is recorded in each case's history.</span></label>
            : <p class="muted" style="margin:0; font-size:13px">Cases with open checklist items can be published only by an admin (“Publish anyway”), or after the items are settled.</p>)}
          {(plan.action === 'reject' || plan.action === 'unpublish') && <Field label="Reason (internal, kept in each case's history)"><textarea class="textarea" style="min-height:70px" value={reason} onInput={(e) => setReason(e.currentTarget.value)} /></Field>}
        </div>}
      </Dialog>
      <Dialog open={!!fresh} title="New case" onClose={() => setFresh(null)}
        footer={<><Button variant="ghost" onClick={() => setFresh(null)}>Cancel</Button><Button variant="primary" loading={busy} disabled={!fresh || fresh.title.trim().length < 3 || !/^[A-Za-z]{2}$/.test(fresh.country.trim())} onClick={create}>Create and open</Button></>}>
        {fresh && <div class="stack" style="gap:12px">
          <p style="margin:0">The case is created as a <strong>candidate</strong>: not public, and it cannot be published until its fields, sources and legal status are filled in.</p>
          <Field label="Title" hint="Neutral and descriptive, 90 characters at most. No verdict words unless a court or regulator found it."><input class="input" maxLength={300} value={fresh.title} onInput={(e) => setFresh({ ...fresh, title: e.currentTarget.value })} /></Field>
          <Field label="Country (two-letter code)" hint="Where the harm occurred, for example NL, US, GB."><input class="input" style="max-width:120px; text-transform:uppercase" maxLength={2} value={fresh.country} onInput={(e) => setFresh({ ...fresh, country: e.currentTarget.value })} /></Field>
        </div>}
      </Dialog>
    </div>
  );
}
