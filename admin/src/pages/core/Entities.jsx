// Sources & datasets → Entities and Duplicate review: the canonical entities (countries, jurisdictions, authorities,
// departments, institutions, organisations, companies, laws, standards) with their names, identifiers and the records
// that name them. The sync never merges an uncertain match; it puts it in the duplicate-review queue. A merge needs
// confirmation and can be undone; a split moves chosen names and records to a new entity. Every change is in the
// entity's history and in the activity log. Internal only: no public page shows entities yet.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Pager, Field, Dialog, Search, useDebounced, toast, errText, ago, fmtDateTime } from '../../ui.jsx';
import { Select, num, hashQuery, ReasonDialog } from '../intel/common.jsx';

const STATUS_TONE = { active: 'ok', candidate: 'new', historical: 'off', merged: 'off', rejected: 'bad' };
const SUBJECT = { algo_systems: ['Algorithm Register', (id) => `#/hub/register?q=${encodeURIComponent(id)}`], im_cases: ['Incident Map', (id) => `#/incident-map/cases/${encodeURIComponent(id)}`],
  intel_records: ['Law & Standards', (id) => `#/hub/records/${encodeURIComponent(id)}`] };
const METHOD = { same_name: 'Same name, different scope', loose_name: 'Same name without brackets, punctuation or legal form', name_trgm: 'Similar spelling (trigram)', split: 'Split by a person' };
const enc = encodeURIComponent;

export default function Entities() {
  const hq = hashQuery();
  const [f, setF] = useState({ q: hq.get('q') ?? '', type: hq.get('type') ?? '', country: '', status: '', review: '', page: 1 });
  const q = useDebounced(f.q);
  const qs = new URLSearchParams(Object.entries({ ...f, q }).filter(([, v]) => v !== '' && v !== 1)).toString();
  const { data, loading, reload } = useLoad(`/entities${qs ? `?${qs}` : ''}`);
  const { data: meta } = useLoad('/entities/meta');
  const [busy, setBusy] = useState(false);
  const set = (p) => setF({ ...f, page: 1, ...p });
  const sync = async () => { setBusy(true); const r = await api('POST', '/entities/sync'); setBusy(false); if (!r.ok) return toast(errText(r), 'bad');
    const made = Object.values(r.data.stats.entities_created).reduce((a, b) => a + b, 0); toast(`Entities in step: ${made} added, ${r.data.stats.candidates_created} new review items`); reload(); };
  const s = data?.summary;
  return (
    <div class="stack">
      <PageHeader title="Entities" sub="One identity for each country, authority, department, institution, organisation, company, law and standard named in the datasets, with its other names, identifiers and the records that name it. Seeded entities stay candidates until a person confirms them."
        actions={<Button loading={busy} onClick={sync}><Icon name="refresh" size={15} />Sync now</Button>} />
      {s && <div class="grid grid--4">
        <div class="card card__pad stat"><span>Entities</span><strong>{num(s.total)}</strong></div>
        <a class="card card__pad stat" href="#/entities" onClick={() => set({ status: 'candidate' })}><span>Candidates (not yet confirmed)</span><strong>{num(s.candidates)}</strong></a>
        <a class="card card__pad stat" href="#/entity-review"><span>Possible duplicates to review</span><strong class={s.open_review ? 'is-red' : ''}>{num(s.open_review)}</strong></a>
        <div class="card card__pad stat"><span>Names matching several entities</span><strong>{num(s.ambiguous)}</strong></div>
      </div>}
      <div class="toolbar" style="margin:0">
        <Search value={f.q} onInput={(v) => set({ q: v })} placeholder="Name, other name, ID or identifier (e.g. DEU)" />
        <Select label="Type" value={f.type} onChange={(v) => set({ type: v })} options={meta?.types ?? {}} />
        <Select label="Status" value={f.status} onChange={(v) => set({ status: v })} all="All but merged" options={meta?.statuses ?? {}} />
        <Select label="Show" value={f.review} onChange={(v) => set({ review: v })} options={{ 1: 'With an open review item' }} />
        <label class="row" style="gap:6px; font-size:13px">Country <input class="input" style="width:70px" maxLength={3} value={f.country} onInput={(e) => set({ country: e.currentTarget.value.toUpperCase() })} placeholder="e.g. NL" /></label>
      </div>
      <div class="card">
        {loading && !data ? <Loading /> : !data?.items.length ? <Empty icon="search" title="No entities match" text="Change the search or the filters, or run Sync now if the list is new." /> : <>
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Entities">
            <table class="t"><thead><tr><th>Entity</th><th>Type</th><th>Country</th><th>Status</th><th>Records naming it</th><th>Review</th></tr></thead>
              <tbody>{data.items.map((e) => <tr>
                <td><a href={`#/entities/${enc(e.id)}`}><strong>{e.name}</strong></a><div class="muted" style="font-size:12px">{e.id}{e.parent_name ? ` · part of ${e.parent_name}` : ''}{e.dataset_ref ? ' · a dataset record' : ''}</div></td>
                <td style="font-size:13px">{meta?.types?.[e.type] ?? e.type}</td>
                <td>{e.country ?? '—'}</td>
                <td><span class={`pill pill--${STATUS_TONE[e.status] ?? 'off'}`}>{meta?.statuses?.[e.status]?.split(' (')[0] ?? e.status}</span><div class="muted" style="font-size:12px">{e.confidence} confidence</div></td>
                <td>{num(e.mentions)}</td>
                <td>{e.open_review ? <a href={`#/entities/${enc(e.id)}`} class="is-red">{e.open_review} open</a> : <span class="muted">—</span>}</td>
              </tr>)}</tbody></table>
          </div>
          <Pager page={data.page} total={data.total} pageSize={data.pageSize} onPage={(p) => setF({ ...f, page: p })} />
        </>}
      </div>
      {s && <p class="muted" style="margin:0; font-size:13px">Last sync {s.last_sync ? ago(s.last_sync) : 'never'} (the worker keeps the entities in step every night; it never merges an uncertain match). By type: {Object.entries(s.by_type ?? {}).map(([t, n]) => `${t} ${num(n)}`).join(' · ')}.</p>}
    </div>
  );
}

// ---------------------------------------------------------------- duplicate review

export function EntityReview() {
  const [f, setF] = useState({ state: 'open', method: '', type: '', page: 1 });
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v !== '' && v !== 1)).toString();
  const { data, loading, reload } = useLoad(`/entities/review?${qs}`);
  const { data: meta } = useLoad('/entities/meta');
  const [act, setAct] = useState(null);
  const set = (p) => setF({ ...f, page: 1, ...p });
  const decide = async (item, decision, reason, keep) => {
    const r = await api('POST', `/entities/review/${item.id}`, { decision, reason, ...(keep ? { keep, confirm: true } : {}) });
    if (!r.ok) { toast(r.data?.message ?? errText(r), 'bad'); return false; }
    toast(decision === 'merge' ? 'Merged (it can be undone from the entity page)' : decision === 'distinct' ? 'Recorded as two different entities' : decision === 'defer' ? 'Deferred' : 'Reopened'); reload();
  };
  return (
    <div class="stack">
      <PageHeader title="Duplicate names (entities)" sub="Pairs of entities that may be the same. The sync proposes them from the same name in another scope, the same name without brackets or legal form, or a similar spelling; it never merges them itself. Decide each pair: merge (with confirmation, reversible), different entities, or later." />
      <div class="toolbar" style="margin:0">
        <Select label="State" value={f.state === 'open' ? '' : f.state} onChange={(v) => set({ state: v || 'open' })} all="Open" options={{ deferred: 'Deferred', merged: 'Merged', distinct: 'Different entities' }} />
        <Select label="Why" value={f.method} onChange={(v) => set({ method: v })} options={METHOD} />
        <Select label="Type" value={f.type} onChange={(v) => set({ type: v })} options={meta?.types ?? {}} />
        {data?.counts && <span class="muted" style="font-size:13px">{['open', 'deferred', 'merged', 'distinct'].map((k) => `${k} ${num(data.counts[k] ?? 0)}`).join(' · ')}</span>}
      </div>
      <div class="card">
        {loading && !data ? <Loading /> : !data?.items.length ? <Empty icon="check" title="Nothing to review here" text="New pairs appear after each sync." /> : <>
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Duplicate review"><table class="t"><thead><tr><th>Entity A</th><th>Entity B</th><th>Why</th><th>Decision</th></tr></thead>
            <tbody>{data.items.map((i) => <tr>
              {[i.left, i.right].map((e) => <td><a href={`#/entities/${enc(e.id)}`}><strong>{e.name}</strong></a>
                <div class="muted" style="font-size:12px">{meta?.types?.[e.type] ?? e.type} · {e.country ?? 'no country'} · {num(e.mentions)} records{e.dataset_ref ? ' · dataset record' : ''}{e.parent_name ? ` · part of ${e.parent_name}` : ''}</div>
                {e.aliases.length > 1 && <div class="muted" style="font-size:12px">also: {e.aliases.filter((a) => a !== e.name).slice(0, 4).join('; ')}</div>}</td>)}
              <td style="font-size:13px">{METHOD[i.signals?.method] ?? i.signals?.method}<div class="muted" style="font-size:12px">score {Number(i.score).toFixed(2)}{i.signals?.same_country === false ? ' · different country' : ''}</div></td>
              <td>{i.state === 'open' || i.state === 'deferred' ? <div class="row" style="gap:6px; flex-wrap:wrap">
                <Button size="sm" onClick={() => setAct({ item: i, kind: 'merge' })}>Merge…</Button>
                <Button size="sm" variant="ghost" onClick={() => setAct({ item: i, kind: 'distinct' })}>Different</Button>
                {i.state === 'open' && <Button size="sm" variant="ghost" onClick={() => setAct({ item: i, kind: 'defer' })}>Later</Button>}</div>
                : <span class="muted" style="font-size:12px">{i.state} by {i.decided_by ?? '—'}{i.decided_at ? `, ${ago(i.decided_at)}` : ''}{i.decision_note ? ` · ${i.decision_note}` : ''}</span>}
                {i.state === 'distinct' && <div><Button size="sm" variant="ghost" onClick={() => setAct({ item: i, kind: 'reopen' })}>Reopen</Button></div>}</td>
            </tr>)}</tbody></table></div>
          <Pager page={data.page} total={data.total} pageSize={data.pageSize} onPage={(p) => setF({ ...f, page: p })} />
        </>}
      </div>
      {act?.kind === 'merge' && <MergeDialog a={act.item.left} b={act.item.right} onClose={() => setAct(null)} onConfirm={(keep, reason) => decide(act.item, 'merge', reason, keep)} />}
      {act && act.kind !== 'merge' && <ReasonDialog open title={{ distinct: 'Record as two different entities', defer: 'Decide later', reopen: 'Reopen this pair' }[act.kind]} confirm="Confirm"
        text={`${act.item.left.name} · ${act.item.right.name}`} onClose={() => setAct(null)} onConfirm={(reason) => decide(act.item, act.kind, reason)} />}
    </div>
  );
}

/** Merge with confirmation: choose the entity that is kept; the other keeps its id and points at it. */
function MergeDialog({ a, b, onClose, onConfirm }) {
  const [keep, setKeep] = useState(a.dataset_ref ? a.id : b.dataset_ref ? b.id : (a.mentions >= b.mentions ? a.id : b.id));
  const [reason, setReason] = useState('');
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const other = keep === a.id ? b : a, kept = keep === a.id ? a : b;
  const go = async () => { setBusy(true); const r = await onConfirm(keep, reason.trim()); setBusy(false); if (r !== false) onClose(); };
  return (
    <Dialog open onClose={onClose} title="Merge two entities" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} disabled={!sure || reason.trim().length < 3} onClick={go}>Merge</Button></>}>
      <Field label="Keep">{[a, b].map((e) => <label class="check"><input type="radio" name="keep" checked={keep === e.id} onChange={() => setKeep(e.id)} />{e.name} <span class="muted">({e.id})</span></label>)}</Field>
      <p style="margin:0 0 10px; font-size:13.5px">{other.name} becomes part of {kept.name}: its names, identifiers and {num(other.mentions)} record(s) move over. Both ids stay valid, and the merge can be undone from the entity page.</p>
      <Field label="Reason" hint="Kept in the history and the activity log."><textarea class="textarea" value={reason} onInput={(e) => setReason(e.currentTarget.value)} maxLength={1000} /></Field>
      <label class="check"><input type="checkbox" checked={sure} onChange={(e) => setSure(e.currentTarget.checked)} />I have checked that these are the same {kept.type === 'CO' || kept.type === 'ORG' ? 'organisation' : 'entity'}.</label>
    </Dialog>
  );
}

// ---------------------------------------------------------------- detail

const ACTION = { created: 'Created', synced: 'Updated from its dataset', edited: 'Edited', alias_added: 'Name added', alias_removed: 'Name removed', identifier_added: 'Identifier added', identifier_removed: 'Identifier removed',
  merged: 'Another entity merged into this one', merged_into: 'Merged into another entity', unmerged: 'Merge undone', split: 'Split', split_from: 'Created by a split', marked_distinct: 'Marked as a different entity', review_deferred: 'Review deferred' };

export function EntityDetail({ id }) {
  const [mp, setMp] = useState(1);
  const { data, loading, reload } = useLoad(`/entities/${enc(id)}${mp > 1 ? `?mentions_page=${mp}` : ''}`);
  const { data: meta } = useLoad('/entities/meta');
  const [dlg, setDlg] = useState(null);
  const [pick, setPick] = useState({ aliases: [], mentions: [] });
  if (loading && !data) return <div class="card"><Loading /></div>;
  if (!data) return <><PageHeader back={{ href: '#/entities', label: 'Entities' }} title="Entity not found" /><div class="card"><Empty title="Check the address, or go back to the list." /></div></>;
  const e = data.entity;
  const merged = e.status === 'merged';
  const call = async (method, path, body, ok) => { const r = await api(method, path, body); if (!r.ok) { toast(r.data?.message ?? r.data?.issues?.[0] ?? errText(r), 'bad'); return false; } toast(ok); reload(); return r.data; };
  const toggle = (k, v) => setPick({ ...pick, [k]: pick[k].includes(v) ? pick[k].filter((x) => x !== v) : [...pick[k], v] });
  return (
    <div class="stack">
      <PageHeader back={{ href: '#/entities', label: 'Entities' }} title={e.name}
        sub={<><span class={`pill pill--${STATUS_TONE[e.status] ?? 'off'}`}>{meta?.statuses?.[e.status] ?? e.status}</span> {meta?.types?.[e.type] ?? e.type} · {e.country ?? 'no country stated'} · {e.id}</>}
        actions={!merged && <>
          <Button onClick={() => setDlg('merge')}>Merge into…</Button>
          <Button disabled={!pick.aliases.length && !pick.mentions.length} onClick={() => setDlg('split')} title="Tick names or records below first">Split off…</Button>
          <Button variant="primary" onClick={() => setDlg('edit')}><Icon name="edit" size={15} />Edit</Button></>} />
      {merged && <div class="notice"><Icon name="info" size={16} />Merged into <a href={`#/entities/${enc(e.merged_into)}`}>{e.merged_into_name}</a>. Its id stays valid. Undo the merge from the history below if it was wrong.</div>}
      {e.status === 'candidate' && <div class="notice"><Icon name="info" size={16} />A candidate: created automatically from {e.origin.replace(/_/g, ' ')} ({e.confidence} confidence). Nothing about it has been confirmed by a person yet.</div>}
      <div class="grid grid--2">
        <section class="card card__pad"><h2 class="nr-h">Entity</h2>
          <dl class="kv">
            <div><dt>Preferred name</dt><dd>{e.name}{e.language ? ` (${e.language})` : ''}</dd></div>
            {e.name_original && <div><dt>Original-language name</dt><dd>{e.name_original}</dd></div>}
            <div><dt>Type</dt><dd>{meta?.types?.[e.type] ?? e.type}</dd></div>
            <div><dt>Country · jurisdiction</dt><dd>{e.country ?? '—'}{e.jurisdiction && e.jurisdiction !== e.country ? ` · ${e.jurisdiction}` : ''}</dd></div>
            {e.parent_id && <div><dt>Part of</dt><dd><a href={`#/entities/${enc(e.parent_id)}`}>{e.parent_name}</a></dd></div>}
            {e.dataset_ref && <div><dt>Dataset record</dt><dd><code>{e.dataset_ref}</code></dd></div>}
            <div><dt>Confidence</dt><dd>{e.confidence} · {meta?.confidence?.[e.confidence]}</dd></div>
            {Object.entries(e.attributes ?? {}).filter(([, v]) => v != null && v !== '').map(([k, v]) => <div><dt>{k.replace(/_/g, ' ')}</dt><dd>{String(v)}</dd></div>)}
            {e.notes && <div><dt>Notes</dt><dd>{e.notes}</dd></div>}
            <div><dt>Edited by a person</dt><dd>{e.managed_by_person ? 'yes (the sync no longer changes name, type, country or status)' : 'no'}</dd></div>
          </dl></section>
        <section class="card"><div class="card__head"><h2>Identifiers</h2>{!merged && <Button size="sm" onClick={() => setDlg('identifier')}><Icon name="plus" size={14} />Add</Button>}</div>
          {!data.identifiers.length ? <p class="card__pad muted" style="margin:0">None recorded. Only identifiers found in our own data are added automatically.</p> :
            <div class="table-wrap" tabIndex={0} role="region" aria-label="Identifiers"><table class="t t--mini"><thead><tr><th>Scheme</th><th>Value</th><th>From</th><th /></tr></thead>
              <tbody>{data.identifiers.map((i) => <tr><td>{i.scheme}</td><td><code>{i.value}</code>{i.verified ? <span class="pill pill--ok" style="margin-left:6px">checked by a person</span> : ''}</td><td class="muted" style="font-size:12px">{i.source}</td>
                <td>{i.source === 'admin' && !merged && <Button size="sm" variant="ghost" onClick={() => call('DELETE', `/entities/${enc(id)}/identifiers?scheme=${enc(i.scheme)}&value=${enc(i.value)}`, undefined, 'Identifier removed')}>Remove</Button>}</td></tr>)}</tbody></table></div>}
        </section>
      </div>
      <section class="card"><div class="card__head"><h2>Names</h2><span class="muted">{data.aliases.length}</span>{!merged && <Button size="sm" onClick={() => setDlg('alias')}><Icon name="plus" size={14} />Add a name</Button>}</div>
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Names"><table class="t t--mini"><thead><tr><th>Split</th><th>Name</th><th>Kind</th><th>Language</th><th>From</th><th /></tr></thead>
          <tbody>{data.aliases.map((a) => <tr><td>{a.kind !== 'name' && !merged && <input type="checkbox" aria-label={`Move ${a.alias} to a new entity`} checked={pick.aliases.includes(a.id)} onChange={() => toggle('aliases', a.id)} />}</td>
            <td>{a.alias}</td><td style="font-size:13px">{meta?.alias_kinds?.[a.kind] ?? a.kind}</td><td>{a.language ?? '—'}</td><td class="muted" style="font-size:12px">{a.source}</td>
            <td>{a.kind !== 'name' && !merged && <Button size="sm" variant="ghost" onClick={() => call('DELETE', `/entities/${enc(id)}/aliases/${a.id}`, undefined, 'Name removed')}>Remove</Button>}</td></tr>)}</tbody></table></div></section>
      {data.records.length > 0 && <section class="card card__pad"><h2 class="nr-h">Records in this country (counted live)</h2>
        <dl class="kv">{data.records.map((r) => <div><dt>{r.dataset}</dt><dd>{num(r.n)}</dd></div>)}</dl></section>}
      <section class="card"><div class="card__head"><h2>Records that name it</h2><span class="muted">{num(data.mentions.total)}</span></div>
        {data.mentions.by_role.length > 0 && <p class="card__pad muted" style="margin:0; font-size:13px">{data.mentions.by_role.map((r) => `${SUBJECT[r.subject_type]?.[0] ?? r.subject_type} · ${meta?.roles?.[r.role] ?? r.role}: ${num(r.n)}`).join(' · ')}</p>}
        {!data.mentions.items.length ? <p class="card__pad muted" style="margin:0">No record names it by this name.</p> : <>
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Records"><table class="t t--mini"><thead><tr><th>Split</th><th>Record</th><th>Field and role</th><th>As written in the record</th><th>Match</th></tr></thead>
            <tbody>{data.mentions.items.map((m) => <tr class={m.gone_at ? 'is-off' : ''}><td>{!merged && <input type="checkbox" aria-label="Move this record to a new entity" checked={pick.mentions.includes(m.id)} onChange={() => toggle('mentions', m.id)} />}</td>
              <td><a href={SUBJECT[m.subject_type]?.[1](m.subject_id) ?? '#'}>{m.subject_title ?? m.subject_id}</a><div class="muted" style="font-size:12px">{SUBJECT[m.subject_type]?.[0] ?? m.subject_type} · {m.subject_id}</div></td>
              <td style="font-size:13px">{m.field} · {meta?.roles?.[m.role] ?? m.role}</td>
              <td style="font-size:13px">{m.raw_value.length > 160 ? `${m.raw_value.slice(0, 160)}…` : m.raw_value}</td>
              <td style="font-size:12px">{meta?.match?.[m.match] ?? m.match}<div class="muted">{m.confidence}{m.gone_at ? ' · no longer in the record' : ''}</div></td></tr>)}</tbody></table></div>
          <Pager page={data.mentions.page} total={data.mentions.total} pageSize={data.mentions.pageSize} onPage={setMp} /></>}
      </section>
      {data.children.length > 0 && <section class="card"><div class="card__head"><h2>Departments and parts</h2><span class="muted">{data.children.length}</span></div>
        <ul class="activity">{data.children.map((c) => <li><a href={`#/entities/${enc(c.id)}`}>{c.name}</a><span class="muted" style="font-size:12px">{c.type} · {c.status}</span></li>)}</ul></section>}
      {data.review.length > 0 && <section class="card"><div class="card__head"><h2>Possible duplicates</h2><a href="#/entity-review">Duplicate review</a></div>
        <ul class="activity">{data.review.map((r) => <li style="flex-direction:column; gap:2px"><span><a href={`#/entities/${enc(r.other_id)}`}>{r.other_name}</a> · {r.other_type} · {r.other_country ?? 'no country'}</span>
          <span class="muted" style="font-size:12px">{METHOD[r.signals?.method] ?? r.signals?.method} · score {Number(r.score).toFixed(2)} · {r.state}</span></li>)}</ul></section>}
      <section class="card"><div class="card__head"><h2>Merges</h2></div>
        {!data.merges.length ? <p class="card__pad muted" style="margin:0">None.</p> : <ul class="activity">{data.merges.map((g) => <li style="flex-direction:column; gap:2px">
          <span><a href={`#/entities/${enc(g.from_id)}`}>{g.from_name}</a> → <a href={`#/entities/${enc(g.into_id)}`}>{g.into_name}</a> · {g.mentions_moved} record(s), {g.aliases_moved} name(s) moved{g.undone_at ? ' · undone' : ''}</span>
          <span class="muted" style="font-size:12px">{fmtDateTime(g.at)} · {g.actor} · {g.reason}{g.undone_at ? ` · undone ${fmtDateTime(g.undone_at)} by ${g.undone_by}: ${g.undo_reason}` : ''}</span>
          {!g.undone_at && <span><Button size="sm" variant="ghost" onClick={() => setDlg({ undo: g.id })}>Undo this merge…</Button></span>}</li>)}</ul>}</section>
      <section class="card"><div class="card__head"><h2>History</h2></div>
        {!data.changes.length ? <p class="card__pad muted" style="margin:0">No changes recorded.</p> :
          <div class="table-wrap" tabIndex={0} role="region" aria-label="History"><table class="t t--mini"><thead><tr><th>When</th><th>Who</th><th>What</th><th>Details</th></tr></thead>
            <tbody>{data.changes.map((c) => <tr><td>{fmtDateTime(c.at)}</td><td>{c.actor}</td><td>{ACTION[c.action] ?? c.action}{c.note && <div class="muted" style="font-size:12px">{c.note}</div>}</td>
              <td style="font-size:12.5px">{Object.entries(c.changes ?? {}).map(([k, v]) => <div><strong>{k}</strong>: {Array.isArray(v) && v.length === 2 ? `${fmt(v[0])} → ${fmt(v[1])}` : fmt(v)}</div>)}</td></tr>)}</tbody></table></div>}</section>
      {dlg === 'edit' && <EditDialog e={e} meta={meta} onClose={() => setDlg(null)} onSave={(body) => call('PUT', `/entities/${enc(id)}`, body, 'Saved')} />}
      {dlg === 'alias' && <AliasDialog meta={meta} onClose={() => setDlg(null)} onSave={(body) => call('POST', `/entities/${enc(id)}/aliases`, body, 'Name added')} />}
      {dlg === 'identifier' && <IdentifierDialog onClose={() => setDlg(null)} onSave={(body) => call('POST', `/entities/${enc(id)}/identifiers`, body, 'Identifier added')} />}
      {dlg === 'merge' && <MergeInto e={e} onClose={() => setDlg(null)} onSave={(into, reason) => call('POST', `/entities/${enc(id)}/merge`, { into, reason, confirm: true }, 'Merged (it can be undone)')} />}
      {dlg === 'split' && <ReasonDialog open title="Split off a new entity" confirm="Split" min={3} onClose={() => setDlg(null)}
        text={`${pick.aliases.length} name(s) and ${pick.mentions.length} record(s) move to a new entity. The two are recorded as different entities.`}
        onConfirm={async (reason) => { const name = prompt('Name of the new entity'); if (!name) return false; const r = await call('POST', `/entities/${enc(id)}/split`, { name, alias_ids: pick.aliases, mention_ids: pick.mentions, reason, confirm: true }, 'Split off');
          if (r) { setPick({ aliases: [], mentions: [] }); location.hash = `#/entities/${enc(r.id)}`; } return !!r; }} />}
      {dlg?.undo && <ReasonDialog open title="Undo this merge" confirm="Undo merge" min={3} text="Everything the merge moved goes back to the merged entity." onClose={() => setDlg(null)}
        onConfirm={(reason) => call('POST', `/entities/merges/${dlg.undo}/undo`, { reason }, 'Merge undone')} />}
    </div>
  );
}

const fmt = (x) => (x == null || x === '' ? '—' : typeof x === 'object' ? JSON.stringify(x) : String(x));

function EditDialog({ e, meta, onClose, onSave }) {
  const [v, setV] = useState({ name: e.name, name_original: e.name_original ?? '', language: e.language ?? '', type: e.type, country: e.country ?? '', status: e.status, parent_id: e.parent_id ?? '', notes: e.notes ?? '', reason: '' });
  const [busy, setBusy] = useState(false);
  const set = (p) => setV({ ...v, ...p });
  const save = async () => {
    setBusy(true);
    const r = await onSave({ name: v.name.trim(), name_original: v.name_original.trim() || null, language: v.language.trim() || null, type: v.type, country: v.country.trim().toUpperCase() || null, status: v.status,
      parent_id: v.parent_id.trim() || null, notes: v.notes.trim() || null, ...(v.reason.trim().length >= 3 ? { reason: v.reason.trim() } : {}) });
    setBusy(false); if (r !== false) onClose();
  };
  const statuses = Object.fromEntries(Object.entries(meta?.statuses ?? {}).filter(([k]) => k !== 'merged'));
  return (
    <Dialog open onClose={onClose} title={`Edit ${e.name}`} wide footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} disabled={!v.name.trim()} onClick={save}>Save</Button></>}>
      <p class="muted" style="margin:0 0 10px; font-size:13px">After an edit the nightly sync no longer changes this entity's name, type, country or status.</p>
      <div class="grid grid--2" style="gap:12px">
        <Field label="Preferred name"><input class="input" value={v.name} onInput={(x) => set({ name: x.currentTarget.value })} /></Field>
        <Field label="Original-language name"><input class="input" value={v.name_original} onInput={(x) => set({ name_original: x.currentTarget.value })} /></Field>
        <Field label="Language" hint="ISO 639-1, e.g. nl"><input class="input" maxLength={3} value={v.language} onInput={(x) => set({ language: x.currentTarget.value })} /></Field>
        <Field label="Country" hint="ISO code, EU or INT"><input class="input" maxLength={3} value={v.country} onInput={(x) => set({ country: x.currentTarget.value })} /></Field>
        <Field label="Type"><select class="select" value={v.type} onChange={(x) => set({ type: x.currentTarget.value })}>{Object.entries(meta?.types ?? {}).map(([k, l]) => <option value={k}>{l}</option>)}</select></Field>
        <Field label="Status"><select class="select" value={v.status} onChange={(x) => set({ status: x.currentTarget.value })}>{Object.entries(statuses).map(([k, l]) => <option value={k}>{l}</option>)}</select></Field>
        <Field label="Part of (entity id)"><input class="input" value={v.parent_id} onInput={(x) => set({ parent_id: x.currentTarget.value })} placeholder="E-AUTH-…" /></Field>
      </div>
      <Field label="Notes for the team"><textarea class="textarea" value={v.notes} onInput={(x) => set({ notes: x.currentTarget.value })} /></Field>
      <Field label="Reason for this change (kept in the history)"><input class="input" value={v.reason} onInput={(x) => set({ reason: x.currentTarget.value })} /></Field>
    </Dialog>
  );
}

function AliasDialog({ meta, onClose, onSave }) {
  const [v, setV] = useState({ alias: '', language: '', kind: 'alias', valid_from: '', valid_to: '' });
  const set = (p) => setV({ ...v, ...p });
  const kinds = Object.fromEntries(Object.entries(meta?.alias_kinds ?? {}).filter(([k]) => k !== 'name'));
  const save = async () => { const r = await onSave({ alias: v.alias.trim(), kind: v.kind, language: v.language.trim() || null, valid_from: v.valid_from.trim() || null, valid_to: v.valid_to.trim() || null }); if (r !== false) onClose(); };
  return (
    <Dialog open onClose={onClose} title="Add a name" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!v.alias.trim()} onClick={save}>Add</Button></>}>
      <Field label="Name"><input class="input" value={v.alias} onInput={(x) => set({ alias: x.currentTarget.value })} /></Field>
      <div class="grid grid--2" style="gap:12px">
        <Field label="Kind"><select class="select" value={v.kind} onChange={(x) => set({ kind: x.currentTarget.value })}>{Object.entries(kinds).map(([k, l]) => <option value={k}>{l}</option>)}</select></Field>
        <Field label="Language" hint="ISO 639-1"><input class="input" maxLength={3} value={v.language} onInput={(x) => set({ language: x.currentTarget.value })} /></Field>
        {v.kind === 'historical' && <><Field label="Used from"><input class="input" value={v.valid_from} onInput={(x) => set({ valid_from: x.currentTarget.value })} placeholder="YYYY or YYYY-MM-DD" /></Field>
          <Field label="Used until"><input class="input" value={v.valid_to} onInput={(x) => set({ valid_to: x.currentTarget.value })} placeholder="YYYY or YYYY-MM-DD" /></Field></>}
      </div>
    </Dialog>
  );
}

function IdentifierDialog({ onClose, onSave }) {
  const [v, setV] = useState({ scheme: '', value: '' });
  const save = async () => { const r = await onSave({ scheme: v.scheme.trim().toLowerCase(), value: v.value.trim() }); if (r !== false) onClose(); };
  return (
    <Dialog open onClose={onClose} title="Add an identifier" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!v.scheme.trim() || !v.value.trim()} onClick={save}>Add</Button></>}>
      <p class="muted" style="margin:0 0 10px; font-size:13px">Only an identifier you have looked up in a free public source (e.g. a Wikidata item, an official register number). It is recorded as checked by you.</p>
      <div class="grid grid--2" style="gap:12px">
        <Field label="Scheme" hint="e.g. wikidata, lei, ror, celex"><input class="input" value={v.scheme} onInput={(x) => setV({ ...v, scheme: x.currentTarget.value })} /></Field>
        <Field label="Value"><input class="input" value={v.value} onInput={(x) => setV({ ...v, value: x.currentTarget.value })} /></Field>
      </div>
    </Dialog>
  );
}

function MergeInto({ e, onClose, onSave }) {
  const [q, setQ] = useState('');
  const dq = useDebounced(q);
  const { data } = useLoad(dq.trim().length >= 2 ? `/entities?q=${enc(dq.trim())}${e.country ? '' : ''}` : null);
  const [target, setTarget] = useState(null);
  const [reason, setReason] = useState('');
  const [sure, setSure] = useState(false);
  const options = (data?.items ?? []).filter((x) => x.id !== e.id);
  return (
    <Dialog open onClose={onClose} title={`Merge ${e.name} into another entity`} wide
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!target || !sure || reason.trim().length < 3} onClick={async () => { if (await onSave(target.id, reason.trim()) !== false) onClose(); }}>Merge</Button></>}>
      <Field label="Find the entity to keep"><Search value={q} onInput={setQ} placeholder="Name or id" /></Field>
      {options.length > 0 && <div class="stack" style="gap:4px; max-height:220px; overflow:auto">{options.slice(0, 20).map((x) => <label class="check"><input type="radio" name="target" checked={target?.id === x.id} onChange={() => setTarget(x)} />{x.name} <span class="muted">({x.type} · {x.country ?? 'no country'} · {x.id})</span></label>)}</div>}
      {target && <p style="font-size:13.5px">{e.name} becomes part of {target.name}; its names, identifiers and records move over. Both ids stay valid; the merge can be undone.</p>}
      <Field label="Reason" hint="Kept in the history and the activity log."><textarea class="textarea" value={reason} onInput={(x) => setReason(x.currentTarget.value)} /></Field>
      <label class="check"><input type="checkbox" checked={sure} onChange={(x) => setSure(x.currentTarget.checked)} />I have checked that these are the same.</label>
    </Dialog>
  );
}
