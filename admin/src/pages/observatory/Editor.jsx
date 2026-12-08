// One observatory record (M3.0): every field from the definition, sources (each linked to its document), dated events,
// claims with exact quotations, related records (confirm or reject a proposed link), entity choices, the server's
// checklist, review and publication, the verification dimensions and the full history. #/observatory/<slug>/record/new
// creates a candidate. Publishing is from "In review" only; blocking checklist items cannot be overridden by anyone;
// warnings are acknowledged in the publish dialog and recorded with the approval.
import { useEffect, useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Dialog, Field, toast, errText, fmtDateTime } from '../../ui.jsx';
import { StatePill } from './index.jsx';

const INTERNAL = [['reviewer', 'Reviewer'], ['next_review_at', 'Next review (YYYY-MM-DD)'], ['review_note', 'Note for the reviewer (internal)'], ['editor_notes', 'Editors’ notes (internal)']];
const blankSource = { url: '', title: '', publisher: '', source_type: 'official_decision', role: 'establishes_status', date: '', quote: '', supports: '' };
const show = (v) => (v == null || v === '' ? '(empty)' : Array.isArray(v) ? (v.length ? v.join('; ') : '(empty)') : typeof v === 'object' ? JSON.stringify(v) : String(v));
const ACTION = { created: 'Created', seeded: 'Created from our data', collected: 'Collected', edited: 'Edited', submitted: 'Sent to review', approved_published: 'Approved and published', unpublished: 'Unpublished', rejected: 'Rejected', reopened: 'Reopened',
  published_by_owner_decision: 'Published by an owner decision (not yet reviewed by a person)', decided_by_owner_decision: 'Decided by an owner decision (the independent judges)', accepted: 'Accepted: reviewed by a person',
  corrected_by_check: 'Corrected by the independent check', archived: 'Archived' };
/** How a record became public, in plain words (owner decisions P, Q and 17 of 7–8 Dec 2026). */
function PublicationBasis({ r }) {
  if (!r || r.state !== 'published' && !['rejected', 'unpublished'].includes(r.state)) return null;
  if (r.state === 'rejected' || r.state === 'unpublished') {
    if (!r.state_reason) return null;
    return <div class="notice notice--info"><Icon name="info" size={18} /><span><strong>{r.state === 'rejected' ? 'Rejected' : 'Taken off the public site'}, kept with its reason:</strong> {r.state_reason}</span></div>;
  }
  if (r.approval_basis !== 'owner_decision') return <div class="notice notice--info"><Icon name="check" size={18} /><span><strong>Published after a person’s review</strong>{r.approved_at ? ` on ${fmtDateTime(r.approved_at)}` : ''}.</span></div>;
  const judges = /owner decision 17/i.test(r.approval_decision ?? '');
  return <div class="notice notice--info"><Icon name="info" size={18} /><span>
    <strong>{judges ? 'Published by the decision of the independent judges' : 'Published by an owner decision'}</strong>, not yet reviewed by a person (the public page says so). This is information, not a request: nothing waits for you{r.reviewed_at ? '' : <>; you may still accept it as reviewed under <a href="#/monthly-update">Monthly update → Published, not yet reviewed by a person</a></>}.
    {r.approval_decision && <span class="muted" style="display:block; font-size:12.5px">Decision and reference: {r.approval_decision}</span>}</span></div>;
}
/** Values a backfill added from the record's own source (migration 388): field, value, quotation, source, check. */
function FieldProvenance({ list }) {
  if (!list?.length) return null;
  const CHECK = { pass: 'Checked against the source', verified_via_proxy: 'Checked through another copy (the official site could not be opened automatically)' };
  return <section class="card"><div class="card__head"><h2>Values added from the source</h2><span class="muted">{list.length} {list.length === 1 ? 'value' : 'values'}</span></div>
    <div class="card__pad"><p class="muted" style="margin:0; font-size:12.5px">Empty fields filled later from the record’s own source, each with the source’s words. Never overwritten; each fill made a new record version.</p></div>
    <div class="table-wrap" tabIndex={0} role="region" aria-label="Values added from the source"><table class="t"><thead><tr><th>Field</th><th>Value</th><th>The source’s words</th><th>Check</th></tr></thead>
      <tbody>{list.map((p) => <tr><td>{p.label ?? p.field}</td><td>{p.value}</td>
        <td style="font-size:12.5px">“{p.quote}”{p.translation && <div class="muted">Translation: {p.translation}</div>}<div><a href={p.source_url} target="_blank" rel="noopener noreferrer">Source</a>{p.archive_url && <> · <a href={p.archive_url} target="_blank" rel="noopener noreferrer">archived copy</a></>}</div>
          {p.proxy_note && <div class="muted">{p.proxy_note}</div>}</td>
        <td style="font-size:12.5px">{CHECK[p.check_result] ?? p.check_result}{p.checked_on && <div class="muted">{p.checked_on}</div>}<div class="muted">{p.reviewed ? 'Reviewed by a person' : 'Not yet reviewed by a person'}</div></td></tr>)}</tbody></table></div></section>;
}

function formOf(r, fields) {
  const f = {};
  for (const x of fields) f[x.name] = x.kind === 'list' || x.kind === 'countries' ? (r?.[x.name] ?? []).join('\n') : r?.[x.name] ?? '';
  for (const [k] of INTERNAL) f[k] = r?.[k] ?? '';
  return { fields: f, sources: (r?.sources ?? []).map((s) => ({ ...blankSource, ...Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v ?? ''])) })), events: (r?.events ?? []).map((e) => ({ ...e, date: e.date ?? '', source_index: e.source_index ?? '' })),
    claims: (r?.claims ?? []).map((c) => ({ field: c.field, statement: c.statement ?? '', quote: c.quote ?? '', source_index: c.source_index ?? '', page: c.page ?? '', section: c.section ?? '' })), links: (r?.links ?? []).map((l) => ({ ...l })) };
}
function payloadOf(form, fields) {
  const out = {};
  for (const x of fields) { const v = form.fields[x.name]; out[x.name] = x.kind === 'list' || x.kind === 'countries' ? String(v).split('\n').map((s) => s.trim()).filter(Boolean) : x.kind === 'number' ? (v === '' ? null : Number(v)) : v === '' ? null : v; }
  for (const [k] of INTERNAL) out[k] = form.fields[k] === '' ? null : form.fields[k];
  const nul = (v) => (v === '' ? null : v);
  return { fields: out, sources: form.sources.filter((s) => s.url.trim()).map((s) => ({ url: s.url.trim(), title: nul(s.title), publisher: nul(s.publisher), source_type: s.source_type, role: s.role, date: nul(s.date), quote: nul(s.quote), supports: nul(s.supports), source_id: nul(s.source_id ?? '') })),
    events: form.events.filter((e) => e.description?.trim()).map((e) => ({ date: nul(e.date), event_type: e.event_type, description: e.description, source_index: e.source_index === '' ? null : Number(e.source_index) })),
    claims: form.claims.filter((c) => c.quote?.trim() || c.statement?.trim()).map((c) => ({ field: c.field, statement: nul(c.statement), quote: nul(c.quote), source_index: c.source_index === '' ? null : Number(c.source_index), page: c.page === '' ? null : Number(c.page), section: nul(c.section) })),
    links: form.links.map((l) => ({ target_type: l.target_type, target_id: l.target_id, relation: l.relation, basis: l.basis, document_id: l.document_id, state: l.state, note: l.note })) };
}

function EntityPick({ slug, field, value, onChange }) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState([]);
  const find = async () => { const r = await api('GET', `/observatories/${slug}/entities?q=${encodeURIComponent(q)}`); setHits((r.data?.items ?? []).filter((e) => field.entity.types.includes(e.type)).slice(0, 8)); };
  return <div class="stack" style="gap:6px">
    <div class="row"><input class="input" value={value} placeholder="E-… (optional)" onInput={(e) => onChange(e.currentTarget.value)} />{value && <Button size="sm" onClick={() => onChange('')}>Clear</Button>}</div>
    <div class="row"><input class="input" value={q} placeholder={`Find an entity (${field.entity.types.join(', ')})`} onInput={(e) => setQ(e.currentTarget.value)} /><Button size="sm" onClick={find}>Find</Button></div>
    {hits.map((h) => <button type="button" class="btn btn--sm btn--secondary" style="text-align:left" onClick={() => { onChange(h.id); setHits([]); }}>{h.name} · {h.type}{h.country ? ` · ${h.country}` : ''} · {h.status}</button>)}
  </div>;
}

export default function RecordEditor({ slug, id }) {
  const isNew = id === 'new';
  const { data: meta } = useLoad(`/observatories/${slug}/meta`);
  const { data: r, loading, reload } = useLoad(isNew ? null : `/observatories/${slug}/records/${id}`);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [dlg, setDlg] = useState(null);
  const fields = meta?.all_fields ?? [];
  useEffect(() => { if (meta && (isNew || r)) setForm(formOf(isNew ? null : r, fields)); }, [meta, r]);
  if (!meta || (!isNew && loading && !r)) return <div class="card"><Loading rows={10} /></div>;
  if (!isNew && !r) return <div class="card"><Empty title="Record not found"><a class="btn btn--secondary" href={`#/observatory/${slug}`}>Back</a></Empty></div>;
  if (!form) return <div class="card"><Loading rows={10} /></div>;
  const setF = (k, v) => setForm({ ...form, fields: { ...form.fields, [k]: v } });
  const setList = (k, i, patch) => setForm({ ...form, [k]: form[k].map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const fail = (res) => toast(res.data?.message || (res.data?.open ? res.data.open.join(' · ') : null) || (res.data?.field ? `${res.data.field}: ${res.data.message ?? 'invalid'}` : errText(res)), 'bad');
  const save = async () => {
    setBusy(true);
    const res = isNew ? await api('POST', `/observatories/${slug}/records`, payloadOf(form, fields)) : await api('PUT', `/observatories/${slug}/records/${id}`, payloadOf(form, fields));
    setBusy(false);
    if (!res.ok) return fail(res);
    toast(isNew ? 'Candidate created' : 'Saved');
    if (isNew) location.hash = `#/observatory/${slug}/record/${res.data.id}`; else reload();
  };
  const act = async (path, body, msg) => {
    setBusy(true);
    const res = await api('POST', `/observatories/${slug}/records/${id}/${path}`, body ?? {});
    setBusy(false);
    if (!res.ok) return fail(res);
    setDlg(null); toast(msg); reload();
  };
  const vocab = (name) => fields.find((x) => x.name === name)?.vocab ?? [];
  const sourceTypes = meta.source_types, eventTypes = meta.event_types;
  const open = r?.checklist?.filter((x) => !x.ok) ?? [];
  const blocking = open.filter((x) => !x.warn), warnings = open.filter((x) => x.warn);
  // Short quotations at entry (licence.ts on the server): a quoted text is limited to quote_limit.max characters unless the
  // source it cites (the address in its source field, among the sources below) is openly licensed in the source registry.
  // A source not yet saved has no registry licence yet and counts as not open until the record is saved.
  const quoteCounter = (x, v) => {
    const url = String(form.fields[x.quote_limit.source] ?? '').trim();
    const src = url ? form.sources.find((s) => String(s.url).trim() === url) : null;
    const open = src?.licence_open === true;
    const n = [...String(v ?? '')].length, max = open ? x.max : x.quote_limit.max, over = max != null && n > max;
    return <div class={over ? '' : 'muted'} style={`font-size:12.5px${over ? '; color:var(--red-dark); font-weight:600' : ''}`} aria-live="polite">
      {max != null ? `${n} / ${max} characters` : `${n} characters`}
      {open ? ` · the cited source is openly licensed (${src.licence})` : ` · short quotation: ${!url ? 'no source chosen yet' : !src ? 'the source is not among the sources below' : `licence of the source: ${src.licence || 'not recorded in the source registry'}`}`}
      {over && !open && <div>Shorten this quotation to {x.quote_limit.max} characters: the source's licence does not allow longer reuse.</div>}
    </div>;
  };
  const input = (x) => {
    const v = form.fields[x.name];
    if (x.kind === 'entity') return <EntityPick slug={slug} field={x} value={v} onChange={(nv) => setF(x.name, nv)} />;
    if (x.kind === 'enum') return <select class="input" value={v} onChange={(e) => setF(x.name, e.currentTarget.value)}><option value="">— not set —</option>{x.vocab.map((o) => <option value={o.code} title={o.definition}>{o.label}</option>)}</select>;
    if (x.kind === 'longtext' && x.quote_limit) return <div class="stack" style="gap:4px"><textarea class="input" rows={4} value={v} onInput={(e) => setF(x.name, e.currentTarget.value)} />{quoteCounter(x, v)}</div>;
    if (x.kind === 'longtext' || x.kind === 'list' || x.kind === 'countries') return <textarea class="input" rows={x.kind === 'longtext' ? 4 : 2} value={v} onInput={(e) => setF(x.name, e.currentTarget.value)} placeholder={x.kind !== 'longtext' ? 'One per line' : ''} />;
    return <input class="input" value={v} inputMode={x.kind === 'number' ? 'decimal' : undefined} placeholder={x.kind === 'date' ? 'YYYY, YYYY-MM or YYYY-MM-DD' : x.kind === 'currency' ? 'EUR, USD, GBP …' : ''} onInput={(e) => setF(x.name, e.currentTarget.value)} />;
  };
  const statusDef = vocab('procedural_status').find((o) => o.code === form.fields.procedural_status)?.definition;
  return (
    <div class="stack">
      <PageHeader title={isNew ? `New ${meta.label.toLowerCase()}` : r.title} back={{ href: `#/observatory/${slug}`, label: meta.plural }}
        sub={isNew ? 'A new record starts as a candidate. Nothing is public until a person publishes it from “In review”.' : <span>{r.id} · <StatePill s={r.state} /> · {r.origin}{r.created_by_kind === 'system' ? ' (created by a system step: check every field)' : ''}</span>}
        actions={<>
          <Button variant="primary" loading={busy} onClick={save}>{isNew ? 'Create candidate' : 'Save'}</Button>
          {!isNew && r.state === 'candidate' && <Button loading={busy} onClick={() => act('submit', {}, 'Sent to review')}>Send to review</Button>}
          {!isNew && r.state === 'in_review' && <Button variant="primary" disabled={blocking.length > 0} title={blocking.length ? 'Open blocking checklist items' : ''} onClick={() => setDlg({ kind: 'publish', ack: false })}>Approve and publish…</Button>}
          {!isNew && ['candidate', 'in_review'].includes(r.state) && <Button onClick={() => setDlg({ kind: 'reject', reason: '' })}>Reject…</Button>}
          {!isNew && r.state === 'published' && <Button onClick={() => setDlg({ kind: 'unpublish', reason: '' })}>Unpublish…</Button>}
          {!isNew && ['rejected', 'unpublished'].includes(r.state) && <Button onClick={() => act('reopen', {}, 'Back in review')}>Reopen</Button>}
          {!isNew && <Button onClick={async () => { const p = await api('GET', `/observatories/${slug}/records/${id}/preview`); if (p.ok) setDlg({ kind: 'preview', data: p.data }); }}>Preview as public</Button>}
        </>} />

      {meta.rules?.[0] && <div class="notice notice--info"><Icon name="info" size={18} /><span>{meta.rules[0].text}</span></div>}
      {!isNew && <PublicationBasis r={r} />}
      {r?.review_note && <div class="notice notice--warn"><Icon name="alert" size={18} /><span><strong>For the reviewer:</strong> {r.review_note}</span></div>}

      {!isNew && <section class="card"><div class="card__head"><h2>Checklist (computed by the server)</h2><span class="muted">{blocking.length} blocking · {warnings.length} warnings</span></div>
        <div class="table-wrap"><table class="t"><tbody>{r.checklist.map((x) => <tr><td style="width:28px"><Icon name={x.ok ? 'check' : x.warn ? 'info' : 'alert'} size={16} /></td>
          <td><strong>{x.text}</strong>{!x.ok && x.hint && <div class="muted" style="font-size:12.5px">{x.hint}</div>}</td><td class="muted">{x.ok ? 'OK' : x.warn ? 'Warning' : 'Blocks publication'}</td></tr>)}</tbody></table></div></section>}

      <section class="card"><div class="card__head"><h2>Record</h2></div>
        <div class="card__pad grid grid--2">
          {fields.map((x) => <Field label={`${x.label}${x.required === true ? ' *' : x.required === 'conditional' ? ' (required for some statuses)' : ''}${x.public ? '' : ' · internal'}`}
            hint={x.name === 'procedural_status' && statusDef ? statusDef : x.help}>{input(x)}</Field>)}
          {INTERNAL.map(([k, label]) => <Field label={label}><textarea class="input" rows={k.endsWith('note') || k.endsWith('notes') ? 3 : 1} value={form.fields[k]} onInput={(e) => setF(k, e.currentTarget.value)} /></Field>)}
        </div></section>

      <section class="card"><div class="card__head"><h2>Sources</h2><Button size="sm" onClick={() => setForm({ ...form, sources: [...form.sources, { ...blankSource }] })}><Icon name="plus" size={14} />Add source</Button></div>
        <div class="card__pad stack">{form.sources.length === 0 && <p class="muted">No source yet. A published record needs at least one official source.</p>}
          {form.sources.map((s, i) => <div class="card card__pad stack" style="gap:8px">
            <div class="row"><strong>#{i}</strong>{s.ok === true && <span class="pill pill--ok">opens</span>}{s.ok === false && <span class="pill pill--bad">broken</span>}{s.document_id && <a class="muted" href={`#/evidence/${s.document_id}`}>document</a>}
              <span style="flex:1" /><Button size="sm" onClick={() => setForm({ ...form, sources: form.sources.filter((_, j) => j !== i) })}><Icon name="trash" size={14} />Remove</Button></div>
            <div class="grid grid--2">
              <Field label="Address"><input class="input" value={s.url} onInput={(e) => setList('sources', i, { url: e.currentTarget.value })} /></Field>
              <Field label="Title"><input class="input" value={s.title} onInput={(e) => setList('sources', i, { title: e.currentTarget.value })} /></Field>
              <Field label="Publisher"><input class="input" value={s.publisher} onInput={(e) => setList('sources', i, { publisher: e.currentTarget.value })} /></Field>
              <Field label="Type"><select class="input" value={s.source_type} onChange={(e) => setList('sources', i, { source_type: e.currentTarget.value })}>{sourceTypes.map((t) => <option value={t.code}>{t.label}{meta.official_source_types.includes(t.code) ? ' (official)' : ''}</option>)}</select></Field>
              <Field label="Role"><select class="input" value={s.role} onChange={(e) => setList('sources', i, { role: e.currentTarget.value })}>
                <option value="official_decision">Official decision</option><option value="establishes_status">Establishes the status</option><option value="supporting">Supporting</option><option value="background">Background</option></select></Field>
              <Field label="Date"><input class="input" value={s.date} onInput={(e) => setList('sources', i, { date: e.currentTarget.value })} /></Field>
              <Field label="Exact quotation (original language)"><textarea class="input" rows={2} value={s.quote} onInput={(e) => setList('sources', i, { quote: e.currentTarget.value })} /></Field>
              <Field label="What it supports"><textarea class="input" rows={2} value={s.supports} onInput={(e) => setList('sources', i, { supports: e.currentTarget.value })} /></Field>
            </div></div>)}
        </div></section>

      {eventTypes.length > 0 && <section class="card"><div class="card__head"><h2>Procedural steps</h2><Button size="sm" onClick={() => setForm({ ...form, events: [...form.events, { date: '', event_type: eventTypes[0].code, description: '', source_index: '' }] })}><Icon name="plus" size={14} />Add step</Button></div>
        <div class="table-wrap"><table class="t"><tbody>{form.events.map((e, i) => <tr>
          <td style="width:9em"><input class="input" value={e.date} placeholder="Date" onInput={(x) => setList('events', i, { date: x.currentTarget.value })} /></td>
          <td style="width:14em"><select class="input" value={e.event_type} onChange={(x) => setList('events', i, { event_type: x.currentTarget.value })}>{eventTypes.map((t) => <option value={t.code}>{t.label}</option>)}</select></td>
          <td><input class="input" value={e.description} onInput={(x) => setList('events', i, { description: x.currentTarget.value })} /></td>
          <td style="width:6em"><input class="input" value={e.source_index} placeholder="Src #" onInput={(x) => setList('events', i, { source_index: x.currentTarget.value })} /></td>
          <td><Button size="sm" onClick={() => setForm({ ...form, events: form.events.filter((_, j) => j !== i) })}><Icon name="trash" size={14} /></Button></td></tr>)}</tbody></table></div></section>}

      <section class="card"><div class="card__head"><h2>Claims (exact quotations for a field)</h2><Button size="sm" onClick={() => setForm({ ...form, claims: [...form.claims, { field: 'procedural_status', statement: '', quote: '', source_index: '0', page: '', section: '' }] })}><Icon name="plus" size={14} />Add claim</Button></div>
        <div class="card__pad stack">{form.claims.map((c, i) => <div class="grid grid--2">
          <Field label="Field"><select class="input" value={c.field} onChange={(e) => setList('claims', i, { field: e.currentTarget.value })}><option value="record">The record as a whole</option>{fields.map((x) => <option value={x.name}>{x.label}</option>)}</select></Field>
          <Field label="Source #"><input class="input" value={c.source_index} onInput={(e) => setList('claims', i, { source_index: e.currentTarget.value })} /></Field>
          <Field label="Exact quotation"><textarea class="input" rows={2} value={c.quote} onInput={(e) => setList('claims', i, { quote: e.currentTarget.value })} /></Field>
          <Field label="Statement (our words)"><textarea class="input" rows={2} value={c.statement} onInput={(e) => setList('claims', i, { statement: e.currentTarget.value })} /></Field>
          <Field label="Page"><input class="input" value={c.page} onInput={(e) => setList('claims', i, { page: e.currentTarget.value })} /></Field>
          <Field label="Section"><input class="input" value={c.section} onInput={(e) => setList('claims', i, { section: e.currentTarget.value })} /></Field>
          <div><Button size="sm" onClick={() => setForm({ ...form, claims: form.claims.filter((_, j) => j !== i) })}><Icon name="trash" size={14} />Remove claim</Button></div></div>)}
          {r && <p class="muted" style="margin:0; font-size:12.5px">{r.source_claims} source-level claims are kept automatically, one per source.</p>}</div></section>

      {form.links.length > 0 && <section class="card"><div class="card__head"><h2>Related records</h2></div>
        <div class="table-wrap"><table class="t"><tbody>{form.links.map((l, i) => <tr><td><strong>{l.target_title ?? l.target_id}</strong><div class="muted" style="font-size:12.5px">{l.target_type} {l.target_id} · {l.relation} · basis: {l.basis}{l.target_public ? '' : ' · not public'}{l.note ? ` · ${l.note}` : ''}</div></td>
          <td style="width:12em"><select class="input" value={l.state} onChange={(e) => setList('links', i, { state: e.currentTarget.value })}><option value="proposed">Proposed</option><option value="confirmed">Confirmed</option><option value="rejected">Rejected</option></select></td></tr>)}</tbody></table></div>
        <div class="card__pad muted" style="font-size:12.5px; border-top:1px solid var(--rule-2)">Only confirmed links to records that are themselves public are shown publicly.</div></section>}

      {!isNew && <div class="grid grid--2">
        <section class="card"><div class="card__head"><h2>Verification dimensions</h2></div><div class="table-wrap"><table class="t"><tbody>{r.verification.map((v) => <tr><td>{v.dimension.replace(/_/g, ' ')}</td><td><strong>{v.value.replace(/_/g, ' ')}</strong><div class="muted" style="font-size:12px">{v.basis}</div></td></tr>)}</tbody></table></div></section>
        <section class="card"><div class="card__head"><h2>Entities named</h2></div><div class="table-wrap"><table class="t"><tbody>{r.mentions.length ? r.mentions.map((m) => <tr><td>{m.role}</td><td><a href={`#/entities/${m.entity_id}`}>{m.entity_name ?? m.name}</a><div class="muted" style="font-size:12px">{m.entity_type} · {m.entity_status} · matched: {m.match}</div></td></tr>) : <tr><td class="muted">No entity chosen yet.</td></tr>}</tbody></table></div></section>
      </div>}

      {!isNew && <FieldProvenance list={r.field_provenance} />}

      {!isNew && <section class="card"><div class="card__head"><h2>History</h2><span class="muted">version {r.record_version}</span></div>
        <div class="table-wrap"><table class="t"><tbody>{r.trail.map((h) => <tr><td style="width:12em">{fmtDateTime(h.at)}</td><td><strong>{ACTION[h.action] ?? h.action}</strong> · {h.actor}{h.actor_kind === 'system' ? ' (system)' : ''}{h.note && <div class="muted" style="font-size:12.5px">{h.note}</div>}
          {(h.fields ?? []).map((x) => <div class="muted" style="font-size:12px">{x.field}: {show(x.from)} → {show(x.to)}</div>)}</td></tr>)}</tbody></table></div></section>}

      <Dialog open={dlg?.kind === 'publish'} title="Approve and publish" onClose={() => setDlg(null)}
        footer={<><Button onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" loading={busy} disabled={warnings.length > 0 && !dlg?.ack} onClick={() => act('publish', { acknowledge: dlg.ack, note: dlg.note ?? null }, 'Published')}>Publish with my name</Button></>}>
        <p>You confirm that you checked this record against its sources. The approval records your name, the time and the checklist as it stands. It becomes public on the website and in the app.</p>
        {warnings.length > 0 && <><p><strong>Warnings:</strong></p><ul>{warnings.map((w) => <li>{w.text}</li>)}</ul>
          <label class="row"><input type="checkbox" checked={dlg?.ack} onChange={(e) => setDlg({ ...dlg, ack: e.currentTarget.checked })} /> I have looked at these warnings</label></>}
        <Field label="Note (optional, internal)"><input class="input" value={dlg?.note ?? ''} onInput={(e) => setDlg({ ...dlg, note: e.currentTarget.value })} /></Field>
      </Dialog>
      <Dialog open={dlg?.kind === 'reject' || dlg?.kind === 'unpublish'} title={dlg?.kind === 'reject' ? 'Reject this record' : 'Unpublish this record'} onClose={() => setDlg(null)}
        footer={<><Button onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" loading={busy} disabled={!dlg?.reason?.trim()} onClick={() => act(dlg.kind, { reason: dlg.reason }, dlg.kind === 'reject' ? 'Rejected' : 'Unpublished')}>{dlg?.kind === 'reject' ? 'Reject' : 'Unpublish'}</Button></>}>
        <Field label="Reason (kept in the history)" hint={dlg?.kind === 'unpublish' ? 'The public list of changes shows the record as withdrawn.' : undefined}><textarea class="input" rows={3} value={dlg?.reason ?? ''} onInput={(e) => setDlg({ ...dlg, reason: e.currentTarget.value })} /></Field>
      </Dialog>
      <Dialog wide open={dlg?.kind === 'preview'} title="Preview as public" onClose={() => setDlg(null)} footer={<Button onClick={() => setDlg(null)}>Close</Button>}>
        <pre style="white-space:pre-wrap; font-size:12px">{dlg?.data ? JSON.stringify(dlg.data, null, 2) : ''}</pre>
      </Dialog>
    </div>
  );
}
