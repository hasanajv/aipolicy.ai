// Incident Map → one case: every field editable, sources (add, remove, reorder), timeline, legal status change (asks
// for the source of the new status and is listed publicly), public corrections, internal notes, publish / unpublish /
// reject, the server's pre-publication checklist (warnings: an admin can "Publish anyway", which is logged),
// "Preview as public", and the full audit trail. An edit that would leave a PUBLISHED case with a newly open checklist
// item is refused by the server (409): the dialog lists the items that would open; an admin can "Save anyway" (logged).
// "Check links now" opens the case's sources once and records whether they open.
import { useEffect, useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Dialog, Field, toast, errText, fmtDateTime, fmtDate } from '../../ui.jsx';
import { STATE, GROUP, GRADE, Pill, IM_ERRORS } from './common.jsx';
import RecordInfo from '../core/RecordInfo.jsx';

const TEXT = ['title', 'case_name', 'summary', 'what_the_system_did', 'country', 'place', 'date_start', 'date_key', 'sector', 'system_name', 'system_type', 'ai_involved', 'deployer', 'deployer_type', 'developer', 'people_affected',
  'status_as_of', 'outcome', 'sanction_currency', 'subject_position', 'evidence_grade', 'collector_confidence', 'review_note', 'editor_notes', 'hold_reason', 'status_source_url',
  'region', 'city', 'investigation_date', 'proceeding', 'subject_position_date', 'authority_entity_id', 'authority_role'];   // M2.2 brief fields
const LISTS = ['other_countries', 'harm_types', 'affected_groups', 'protected_grounds'];
const NUMS = ['lat', 'lon', 'sanction_amount'];
const formOf = (c) => ({ ...Object.fromEntries(TEXT.map((f) => [f, c[f] ?? ''])), ...Object.fromEntries(LISTS.map((f) => [f, [...(c[f] ?? [])]])), ...Object.fromEntries(NUMS.map((f) => [f, c[f] ?? ''])),
  related: (c.related ?? []).map((r) => ({ kind: r.kind ?? 'other', note: r.note ?? '', url: r.url ?? '' })),
  sources: c.sources.map((s) => ({ url: s.url, title: s.title ?? '', publisher: s.publisher ?? '', type: s.type ?? '', date: s.date ?? '', language: s.language ?? '', supports: s.supports ?? '', quote: s.quote ?? '' })),
  timeline: c.timeline.map((t) => ({ date: t.date ?? '', event: t.event, source: t.source_index ?? '' })) });
const words = (s) => (s ?? '').trim().split(/\s+/).filter(Boolean).length;
const nul = (v) => (v === '' || v == null ? null : v);
const REQUIRED_TEXT = ['title', 'country', 'summary', 'what_the_system_did', 'deployer'];
const ACTION = { reviewed: 'Periodic review', reviewer: 'Reviewer assigned', imported: 'Imported', created: 'Started', edited: 'Edited', published: 'Published', published_anyway: 'Published anyway', unpublished: 'Unpublished', rejected: 'Rejected', reopened: 'Reopened',
  status_changed: 'Legal status changed', status_confirmed: 'Legal status confirmed', corrected: 'Correction added', correction_removed: 'Correction removed', note: 'Note', import_update: 'Snapshot of the researchers', flag: 'Monthly check',
  edited_anyway: 'Edited (checklist items now open)', link_check: 'Links checked', import_withdrawn: 'Back in review (snapshot of the researchers)' };
const show = (v) => (v == null || v === '' ? '(empty)' : Array.isArray(v) ? (v.length ? v.join('; ') : '(empty)') : typeof v === 'object' ? JSON.stringify(v) : String(v));

export default function CaseEditor({ id, me }) {
  const { data: c, loading, reload } = useLoad(`/incidents/cases/${id}`);
  const { data: meta } = useLoad('/incidents/meta');
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [dlg, setDlg] = useState(null);         // { kind, ...fields }
  const [preview, setPreview] = useState(null);
  const [note, setNote] = useState('');
  useEffect(() => { if (c) setForm(formOf(c)); }, [c]);
  if (loading && !c) return <div class="card"><Loading rows={10} /></div>;
  if (!c) return <div class="card"><Empty title="Case not found" text="It may have been deleted."><a class="btn btn--secondary" href="#/incident-map/cases">Back to the cases</a></Empty></div>;
  if (!form || !meta) return <div class="card"><Loading rows={10} /></div>;
  const E = meta.enums, L = meta.fields;
  const base = formOf(c);
  const dirtyFields = [...TEXT, ...LISTS, ...NUMS, 'related'].filter((f) => JSON.stringify(form[f]) !== JSON.stringify(base[f]));
  const srcDirty = JSON.stringify(form.sources) !== JSON.stringify(base.sources), tlDirty = JSON.stringify(form.timeline) !== JSON.stringify(base.timeline);
  const dirty = dirtyFields.length > 0 || srcDirty || tlDirty;
  const set = (f, v) => setForm({ ...form, [f]: v });
  const published = c.state === 'published';
  const open = c.checklist.filter((x) => !x.ok);

  const fail = (r) => toast(r.data?.message || IM_ERRORS[r.data?.error] || errText(r), 'bad');
  const act = async (method, path, body, msg, after) => {
    setBusy(true);
    const r = await api(method, `/incidents/cases/${id}${path}`, body);
    setBusy(false);
    if (!r.ok) { fail(r); return null; }
    if (msg) toast(msg);
    setDlg(null);
    if (after) after(r); else reload();
    return r;
  };
  /** The server refused a change because it would open checklist items of this published case: show which, and let an admin save anyway. */
  const wouldOpen = (r, retry) => setDlg({ kind: 'wouldopen', items: r.data.open_items ?? (r.data.open ?? []).map((text) => ({ text })), canOverride: !!r.data.canOverride, retry });
  const guarded = async (method, path, body, msg, anyway = false) => {
    setBusy(true);
    const r = await api(method, `/incidents/cases/${id}${path}`, anyway ? { ...body, anyway: true } : body);
    setBusy(false);
    if (r.ok) { toast(anyway ? `${msg} The open checklist items are recorded in the audit trail with your name.` : msg); setDlg(null); return reload(); }
    if (r.status === 409 && r.data?.error === 'checklist_would_open') return wouldOpen(r, () => guarded(method, path, body, msg, true));
    fail(r);
  };
  const checkLinks = async () => {
    setBusy(true);
    const r = await api('POST', `/incidents/cases/${id}/check-links`, {});
    setBusy(false);
    if (!r.ok) return fail(r);
    const d = r.data, n = (k, one, many) => `${d[k]} ${d[k] === 1 ? one : many}`;
    toast(`Links checked: ${n('ok', 'opens', 'open')}, ${n('broken', 'does not open', 'do not open')}, ${d.unknown} could not be judged${d.results.some((x) => !x.checked) ? `; ${d.results.filter((x) => !x.checked).length} not reached in time, press again` : ''}.`, d.broken ? 'bad' : undefined);
    reload();
  };
  const save = async (publicNote, anyway = false) => {
    const fields = {};
    for (const f of dirtyFields) {
      if (NUMS.includes(f)) fields[f] = form[f] === '' ? null : Number(form[f]);
      else if (LISTS.includes(f)) fields[f] = form[f];
      else if (f === 'related') fields[f] = form.related.filter((r) => r.note.trim() || r.url.trim()).map((r) => ({ kind: r.kind, note: nul(r.note.trim()), url: nul(r.url.trim()) }));
      else if (REQUIRED_TEXT.includes(f)) fields[f] = form[f].trim();
      else fields[f] = nul(typeof form[f] === 'string' ? form[f].trim() : form[f]);
    }
    if (fields.country) fields.country = fields.country.toUpperCase();
    const body = { ...(Object.keys(fields).length ? { fields } : {}),
      ...(srcDirty ? { sources: form.sources.filter((s) => s.url.trim()).map((s) => ({ url: s.url.trim(), title: nul(s.title.trim()), publisher: nul(s.publisher.trim()), type: nul(s.type), date: nul(s.date.trim()), language: nul(s.language.trim()), supports: nul(s.supports.trim()), quote: nul(s.quote.trim()) })) } : {}),
      ...(tlDirty ? { timeline: form.timeline.filter((t) => t.event.trim()).map((t) => ({ date: nul(t.date.trim()), event: t.event.trim(), source: t.source === '' ? null : Number(t.source) })) } : {}),
      ...(publicNote ? { public_note: publicNote } : {}), ...(anyway ? { anyway: true } : {}) };
    setBusy(true);
    const r = await api('PUT', `/incidents/cases/${id}`, body);
    setBusy(false);
    if (r.status === 409 && r.data?.error === 'checklist_would_open') return wouldOpen(r, () => save(publicNote, true));
    if (!r.ok) return toast(r.data?.error === 'invalid' ? `Please check: ${(r.data.fields ?? []).map((f) => L[f.replace(/^fields\./, '')] ?? f).join(', ')}. ${r.data.message ?? 'Dates are written as 2024, 2024-05 or 2024-05-17; a country is a two-letter code.'}` : r.data?.message || IM_ERRORS[r.data?.error] || errText(r), 'bad');
    toast(anyway ? 'Saved anyway. The change is public; the open checklist items are recorded in the audit trail with your name.' : published ? 'Saved. The change is public and listed under changes.' : 'Saved');
    setDlg(null); reload();
  };
  const publish = async (anyway) => {
    setBusy(true);
    const r = await api('POST', `/incidents/cases/${id}/publish`, anyway ? { anyway: true } : {});
    setBusy(false);
    if (r.ok) { toast('Published. The case is now public.'); setDlg(null); return reload(); }
    if (r.data?.error === 'checklist_open') return setDlg({ kind: 'checklist', open: r.data.open, canOverride: r.data.canOverride });
    fail(r);
  };
  const showPreview = async () => { const r = await api('GET', `/incidents/cases/${id}/preview`); if (r.ok) setPreview(r.data); else fail(r); };
  const sel = (f, list, o = {}) => <select class="select" value={form[f]} onChange={(e) => set(f, e.currentTarget.value)}><option value="">{o.empty ?? 'Not set'}</option>{list.map((x) => <option value={x.code}>{x.label}</option>)}</select>;
  const inp = (f, o = {}) => <input class="input" {...o} value={form[f]} onInput={(e) => set(f, e.currentTarget.value)} />;
  const area = (f, min = 96) => <textarea class="textarea" style={`min-height:${min}px`} value={form[f]} onInput={(e) => set(f, e.currentTarget.value)} />;
  const checks = (f, list) => <div class="chips">{list.map((x) => <label class={`pill ${form[f].includes(x.code) ? 'pill--info' : 'pill--off'}`} style="cursor:pointer; gap:6px"><input type="checkbox" class="sr" checked={form[f].includes(x.code)}
    onChange={() => set(f, form[f].includes(x.code) ? form[f].filter((y) => y !== x.code) : [...form[f], x.code])} />{form[f].includes(x.code) ? '✓ ' : ''}{x.label}</label>)}</div>;
  const tags = (f, hint) => <Field label={L[f]} hint={hint}><input class="input" value={form[f].join('; ')} onInput={(e) => set(f, e.currentTarget.value.split(';').map((x) => x.trimStart()).filter((x, i, a) => x || i === a.length - 1))}
    onBlur={() => set(f, form[f].map((x) => x.trim()).filter(Boolean))} /></Field>;
  const move = (list, i, d) => { const a = [...form[list]]; const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; set(list, a); };
  const upd = (list, i, patch) => set(list, form[list].map((x, k) => (k === i ? { ...x, ...patch } : x)));
  const sw = words(form.summary);
  const group = meta.status_groups.find((g) => g.statuses.includes(c.legal_status));

  return (
    <div class="stack">
      <PageHeader back={{ href: '#/incident-map/cases', label: 'Review queue and cases' }} title={c.title}
        sub={<><span class="ref" style="font-family:var(--mono); font-weight:700">{c.id}</span> · {c.country_name} · <Pill map={STATE} v={c.state} />{published ? ` since ${fmtDate(c.published_at)}, by ${c.published_by}` : c.state_reason ? ` · ${c.state_reason}` : ''}</>}
        actions={<>
          <Button onClick={showPreview}><Icon name="eye" size={15} />Preview as public</Button>
          {published ? <Button variant="danger" onClick={() => setDlg({ kind: 'unpublish', reason: '' })}>Unpublish</Button>
            : <>{['candidate', 'rejected', 'unpublished'].includes(c.state) && <Button loading={busy} onClick={() => act('POST', '/reopen', {}, 'Moved to review')}>{c.state === 'candidate' ? 'Send to review' : 'Reopen for review'}</Button>}
              {c.state !== 'rejected' && <Button variant="danger" onClick={() => setDlg({ kind: 'reject', reason: '' })}>Reject</Button>}
              <Button variant="primary" loading={busy} disabled={dirty} title={dirty ? 'Save your changes first' : undefined} onClick={() => publish(false)}>Publish</Button></>}
        </>} />

      {c.hold_reason && <div class="notice notice--warn" role="status"><Icon name="alert" size={18} /><span><strong>Held for editorial decision:</strong> {c.hold_reason} <span class="muted">Clear the hold under “Internal” once it is decided.</span></span></div>}
      {c.import_pending && <div class="notice notice--info" role="status" style="align-items:center"><Icon name="info" size={18} /><span style="flex:1"><strong>The researchers' snapshot {c.import_pending.snapshot} differs from this published case</strong> in: {c.import_pending.fields.map((f) => L[f.field] ?? f.field).join(', ')}. An import never changes a published case. Apply the difference (it becomes public and is listed as an update), or set it aside.</span>
        <div class="row"><Button size="sm" variant="primary" loading={busy} onClick={() => guarded('POST', '/import-pending', { action: 'apply' }, 'Applied. The update is public.')}>Apply</Button><Button size="sm" loading={busy} onClick={() => act('POST', '/import-pending', { action: 'dismiss' }, 'Set aside')}>Set aside</Button></div></div>}
      {c.status_review_due && <div class="notice notice--warn" role="status" style="align-items:center"><Icon name="alert" size={18} /><span style="flex:1"><strong>Status review due.</strong> The legal status ({c.labels.legal_status}) dates from {c.status_as_of}. Check whether the matter has moved, then change or confirm the status with its source.</span>
        <div class="row"><Button size="sm" variant="primary" onClick={() => setDlg(statusDlg(c))}>Change or confirm status</Button><Button size="sm" loading={busy} onClick={() => act('POST', '/flags', { clear: 'status_review_due' }, 'Flag cleared until the next monthly check')}>Clear the flag</Button></div></div>}
      {c.dead_primary_source && <div class="notice notice--red" role="status"><Icon name="alert" size={18} /><span><strong>The first source no longer opens.</strong> Replace its address, or move a working source to the first place.</span></div>}

      <div class="split">
        <div class="stack">
          <section class="card"><div class="card__head"><h2>The case</h2></div><div class="card__pad stack" style="gap:14px">
            <Field label={L.title} hint={`Neutral and descriptive. ${form.title.length} of 90 characters.`} error={form.title.length > 90 ? 'Longer than 90 characters' : undefined}>{inp('title')}</Field>
            <Field label={L.case_name} hint="The name or number of the litigation or decision, if there is one. Private individuals are not named elsewhere.">{inp('case_name')}</Field>
            <Field label={L.summary} hint={`About 110 words at most, neutral, in our own words, tense matching the status. ${sw} words.`} error={sw > 125 ? 'Longer than the specification allows' : undefined}>{area('summary', 150)}</Field>
            <Field label={L.what_the_system_did} hint={`What the system was and its role in the decision. ${words(form.what_the_system_did)} of about 50 words.`}>{area('what_the_system_did', 80)}</Field>
          </div></section>

          <section class="card"><div class="card__head"><h2>Where and when</h2></div><div class="card__pad stack" style="gap:14px">
            <div class="grid im-g3">
              <Field label="Country (ISO code)">{inp('country', { maxLength: 2, style: 'text-transform:uppercase' })}</Field>
              <Field label={L.date_start} hint="2019, 2019-04 or 2019-04-23">{inp('date_start', { placeholder: 'YYYY-MM-DD' })}</Field>
              <Field label="Key date" hint="Of the key ruling, decision or report">{inp('date_key', { placeholder: 'YYYY-MM-DD' })}</Field>
            </div>
            {tags('other_countries', 'Two-letter codes, separated by semicolons')}
            <div class="grid im-g3">
              <Field label={L.place} hint="Only if the case concerns a specific city or region">{inp('place')}</Field>
              <Field label={L.lat}>{inp('lat', { type: 'number', step: 'any' })}</Field>
              <Field label={L.lon}>{inp('lon', { type: 'number', step: 'any' })}</Field>
            </div>
            <p class="muted" style="margin:0; font-size:13px">Leave latitude and longitude empty for a case that concerns a whole country: the map counts it on the country and shows no point.</p>
          </div></section>

          <section class="card"><div class="card__head"><h2>System and organisation</h2></div><div class="card__pad stack" style="gap:14px">
            <div class="grid im-g2">
              <Field label={L.deployer}>{inp('deployer')}</Field>
              <Field label={L.deployer_type}>{sel('deployer_type', E.deployer_type)}</Field>
              <Field label={L.system_name} hint="As the sources name it">{inp('system_name')}</Field>
              <Field label={L.developer} hint="Vendor, if the sources state it">{inp('developer')}</Field>
              <Field label={L.sector}>{sel('sector', E.sector)}</Field>
              <Field label={L.system_type}>{sel('system_type', E.system_type)}</Field>
              <Field label={L.ai_involved} hint="As the sources describe it">{sel('ai_involved', E.ai_involved)}</Field>
            </div>
          </div></section>

          <section class="card"><div class="card__head"><h2>Harm</h2></div><div class="card__pad stack" style="gap:14px">
            <div class="field"><span>{L.harm_types}</span>{checks('harm_types', E.harm_types)}</div>
            <div class="field"><span>{L.protected_grounds}</span>{checks('protected_grounds', E.protected_grounds)}</div>
            {tags('affected_groups', 'As the sources describe them, separated by semicolons (for example: welfare recipients; job applicants over 40)')}
            <Field label={L.people_affected} hint="As the source states it, with the qualifier (for example: about 26,000 families)">{inp('people_affected')}</Field>
          </div></section>

          <section class="card"><div class="card__head"><h2>Legal status and outcome</h2><Button size="sm" onClick={() => setDlg(statusDlg(c))}>Change legal status…</Button></div><div class="card__pad stack" style="gap:14px">
            <dl class="kv">
              <div><dt>Legal status</dt><dd><strong>{c.labels.legal_status ?? 'Not set'}</strong> {group && <Pill map={GROUP} v={group.code} />}<div class="muted" style="font-size:12.5px">{E.legal_status.find((s) => s.code === c.legal_status)?.definition}</div></dd></div>
              <div><dt>As of</dt><dd>{c.status_as_of ?? '—'}</dd></div>
            </dl>
            <Field label={L.status_source_url} hint="The source that establishes the status: normally the court or regulator document."><select class="select" value={form.status_source_url} onChange={(e) => set('status_source_url', e.currentTarget.value)}>
              <option value="">Not chosen</option>{form.sources.filter((s) => s.url.trim()).map((s, i) => <option value={s.url.trim()}>{i + 1}. {(s.title || s.url).slice(0, 90)}</option>)}
              {form.status_source_url && !form.sources.some((s) => s.url.trim() === form.status_source_url) && <option value={form.status_source_url}>(not among the sources) {form.status_source_url.slice(0, 70)}</option>}</select></Field>
            <div class="grid im-g3">
              <Field label={L.evidence_grade}>{sel('evidence_grade', E.evidence_grade)}</Field>
              <Field label={L.sanction_amount} hint="In the currency of the decision">{inp('sanction_amount', { type: 'number', step: 'any', min: 0 })}</Field>
              <Field label={L.sanction_currency}>{inp('sanction_currency', { maxLength: 8, placeholder: 'EUR', style: 'text-transform:uppercase' })}</Field>
            </div>
            <Field label={L.outcome} hint="Fines, compensation, system withdrawn, law changed: as sourced">{area('outcome', 70)}</Field>
            <Field label={L.subject_position} hint={group?.code === 'established' ? 'Not required for a matter that is decided or acknowledged, but shown if present.' : group?.code === 'not_upheld' ? 'Optional for a matter that was not upheld (the claim was rejected, no violation was found, or the decision was annulled). Shown if present.' : 'Required for a matter that is alleged, pending or reported. If none was found, write: No public statement found in the sources consulted'}>{area('subject_position', 70)}</Field>
            <Field label="Date of the organisation's position" hint="When the organisation made the statement above (YYYY, YYYY-MM or YYYY-MM-DD, as the source states it)">{inp('subject_position_date', { placeholder: 'YYYY-MM-DD' })}</Field>
          </div></section>

          <section class="card"><div class="card__head"><h2>Brief fields</h2><span class="muted" style="font-size:12.5px">Internal for now: not shown publicly until the owner approves their labels</span></div>
            <div class="card__pad stack" style="gap:14px">
              <div class="grid im-g2"><Field label="Region" hint="As the sources state it">{inp('region', { maxLength: 200 })}</Field>
                <Field label="City" hint="As the sources state it">{inp('city', { maxLength: 200 })}</Field></div>
              <div class="grid im-g2"><Field label="Investigation opened" hint="When an investigation or proceeding was opened (YYYY, YYYY-MM or YYYY-MM-DD)">{inp('investigation_date', { placeholder: 'YYYY-MM-DD' })}</Field>
                <Field label="Proceeding" hint="As the court or regulator names it (file number, case name)">{inp('proceeding', { maxLength: 600 })}</Field></div>
              <div class="grid im-g2"><Field label="Court, regulator or inquiry (entity id)" hint="A canonical entity id (E-…) from Sources & datasets → Entities">{inp('authority_entity_id', { placeholder: 'E-AUTH-…' })}</Field>
                <Field label="Its role">{sel('authority_role', [{ code: 'court', label: 'Court' }, { code: 'regulator', label: 'Regulator' }, { code: 'inquiry', label: 'Inquiry' }, { code: 'ombudsman', label: 'Ombudsman' }, { code: 'other', label: 'Other' }])}</Field></div>
            </div></section>

          <section class="card"><div class="card__head"><h2>Sources ({form.sources.length})</h2><div class="row"><Button size="sm" loading={busy} disabled={srcDirty || c.sources.length === 0} title={srcDirty ? 'Save your changes to the sources first' : 'Opens every source of this case once and records whether it opens'} onClick={checkLinks}><Icon name="refresh" size={14} />Check links now</Button><Button size="sm" onClick={() => set('sources', [...form.sources, { url: '', title: '', publisher: '', type: '', date: '', language: '', supports: '', quote: '' }])}><Icon name="plus" size={14} />Add a source</Button></div></div>
            <div class="card__pad stack" style="gap:14px">
              <p class="muted" style="margin:0; font-size:13px">The first source is the strongest. Every statement in the case must rest on a source listed here. A case needs at least one source that is known to open: for a source you added by hand, save and press “Check links now” (the monthly check does the same).</p>
              {form.sources.length === 0 && <Empty icon="list" title="No sources yet" text="A case cannot be published without a source a reader can open." />}
              {form.sources.map((s, i) => { const live = c.sources.find((x) => x.url === s.url.trim()); return <div class="card card__pad stack" style="gap:10px; background:var(--paper-2, #FAF8F3)">
                <div class="row" style="justify-content:space-between"><strong>{i + 1}{i === 0 ? ' · first source' : ''}{s.url.trim() && s.url.trim() === form.status_source_url ? ' · establishes the status' : ''}</strong>
                  <div class="row">{live && <LinkHealth s={live} />}<Button size="sm" disabled={i === 0} aria-label="Move up" onClick={() => move('sources', i, -1)}>↑</Button><Button size="sm" disabled={i === form.sources.length - 1} aria-label="Move down" onClick={() => move('sources', i, 1)}>↓</Button>
                    <Button size="sm" variant="danger" onClick={() => set('sources', form.sources.filter((_, k) => k !== i))}>Remove</Button></div></div>
                <Field label="Address"><input class="input" type="url" value={s.url} onInput={(e) => upd('sources', i, { url: e.currentTarget.value })} /></Field>
                <div class="grid im-g2"><Field label="Title"><input class="input" value={s.title} onInput={(e) => upd('sources', i, { title: e.currentTarget.value })} /></Field>
                  <Field label="Publisher"><input class="input" value={s.publisher} onInput={(e) => upd('sources', i, { publisher: e.currentTarget.value })} /></Field></div>
                <div class="grid im-g3"><Field label="Type"><select class="select" value={s.type} onChange={(e) => upd('sources', i, { type: e.currentTarget.value })}><option value="">Not set</option>{E.source_type.map((x) => <option value={x.code}>{x.label}</option>)}</select></Field>
                  <Field label="Date"><input class="input" placeholder="YYYY-MM-DD" value={s.date} onInput={(e) => upd('sources', i, { date: e.currentTarget.value })} /></Field>
                  <Field label="Language"><input class="input" maxLength={5} value={s.language} onInput={(e) => upd('sources', i, { language: e.currentTarget.value })} /></Field></div>
                <Field label="What this source establishes" hint="30 words at most"><input class="input" value={s.supports} onInput={(e) => upd('sources', i, { supports: e.currentTarget.value })} /></Field>
                <Field label="Quote (optional)" hint="25 words at most, only where needed"><input class="input" value={s.quote} onInput={(e) => upd('sources', i, { quote: e.currentTarget.value })} /></Field>
              </div>; })}
            </div></section>

          <section class="card"><div class="card__head"><h2>Timeline ({form.timeline.length})</h2><Button size="sm" onClick={() => set('timeline', [...form.timeline, { date: '', event: '', source: '' }])}><Icon name="plus" size={14} />Add a step</Button></div>
            <div class="card__pad stack" style="gap:10px">
              <p class="muted" style="margin:0; font-size:13px">Key steps in date order. Later developments of the same case go here, not into a new case.</p>
              {form.timeline.map((t, i) => <div class="row" style="align-items:flex-start; flex-wrap:nowrap; gap:8px">
                <input class="input" style="width:128px; flex:none" placeholder="YYYY-MM-DD" aria-label="Date" value={t.date} onInput={(e) => upd('timeline', i, { date: e.currentTarget.value })} />
                <div style="flex:1; min-width:0" class="stack"><textarea class="textarea" style="min-height:44px" aria-label="Event" placeholder="What happened (30 words at most)" value={t.event} onInput={(e) => upd('timeline', i, { event: e.currentTarget.value })} />
                  <div class="row" style="margin-top:-8px"><select class="select" style="width:auto; max-width:100%; font-size:13px" aria-label="Source of this step" value={String(t.source)} onChange={(e) => upd('timeline', i, { source: e.currentTarget.value })}><option value="">No source chosen</option>{form.sources.map((s, k) => <option value={String(k)}>Source {k + 1}: {(s.title || s.url).slice(0, 50)}</option>)}</select>
                    <Button size="sm" disabled={i === 0} aria-label="Move up" onClick={() => move('timeline', i, -1)}>↑</Button><Button size="sm" disabled={i === form.timeline.length - 1} aria-label="Move down" onClick={() => move('timeline', i, 1)}>↓</Button>
                    <Button size="sm" variant="danger" onClick={() => set('timeline', form.timeline.filter((_, k) => k !== i))}>Remove</Button></div></div>
              </div>)}
            </div></section>

          <section class="card"><div class="card__head"><h2>Related</h2><Button size="sm" onClick={() => set('related', [...form.related, { kind: 'law', note: '', url: '' }])}><Icon name="plus" size={14} />Add</Button></div>
            <div class="card__pad stack" style="gap:10px">{form.related.length === 0 && <p class="muted" style="margin:0; font-size:13px">Laws, register entries or other material connected to the case (optional).</p>}
              {form.related.map((r, i) => <div class="row" style="align-items:flex-start"><select class="select" style="width:150px" aria-label="Kind" value={r.kind} onChange={(e) => upd('related', i, { kind: e.currentTarget.value })}>{E.related_kind.map((x) => <option value={x.code}>{x.label}</option>)}</select>
                <input class="input" style="flex:1; min-width:180px" placeholder="Note" aria-label="Note" value={r.note} onInput={(e) => upd('related', i, { note: e.currentTarget.value })} /><input class="input" style="flex:1; min-width:180px" type="url" placeholder="https://…" aria-label="Address" value={r.url} onInput={(e) => upd('related', i, { url: e.currentTarget.value })} />
                <Button size="sm" variant="danger" onClick={() => set('related', form.related.filter((_, k) => k !== i))}>Remove</Button></div>)}</div></section>

          <section class="card"><div class="card__head"><h2>Internal</h2><span class="pill pill--off">never public</span></div><div class="card__pad stack" style="gap:14px">
            <Field label="Held for editorial decision" hint="While this has a text, no import publishes the case and only an admin can publish it. Empty it once the point is decided.">{inp('hold_reason')}</Field>
            <Field label={L.review_note} hint="What the collector asked a reviewer to double-check. Empty it once it is checked.">{area('review_note', 60)}</Field>
            <div class="grid im-g2"><Field label={L.collector_confidence}>{sel('collector_confidence', E.collector_confidence)}</Field>
              <Field label="Key" hint="The collectors' slug. A later import finds the case by it, so it cannot be changed."><input class="input" value={c.key} readOnly /></Field></div>
            <Field label={L.editor_notes}>{area('editor_notes', 80)}</Field>
            <p class="muted" style="margin:0; font-size:13px">Collected by: {c.collector ?? 'made in the admin panel'}{c.import_snapshot ? ` · snapshot ${c.import_snapshot}` : ''}{c.edited_fields.length ? ` · fields changed by an editor (kept on the next import): ${c.edited_fields.map((f) => L[f] ?? f).join(', ')}` : ''}</p>
          </div></section>

          <div class="card card__pad row" style="position:sticky; bottom:12px; justify-content:space-between; box-shadow:0 6px 24px rgba(22,26,34,.12); z-index:2">
            <span class={dirty ? '' : 'muted'} style="font-size:13.5px">{dirty ? `Unsaved changes: ${[...dirtyFields, ...(srcDirty ? ['sources'] : []), ...(tlDirty ? ['timeline'] : [])].map((f) => L[f] ?? f).join(', ')}` : 'No unsaved changes'}</span>
            <div class="row"><Button variant="ghost" disabled={!dirty} onClick={() => setForm(formOf(c))}>Discard</Button>
              <Button variant="primary" loading={busy} disabled={!dirty} onClick={() => (published ? setDlg({ kind: 'save', note: '' }) : save())}>{published ? 'Save and update the public case…' : 'Save'}</Button></div>
          </div>
        </div>

        <div class="stack">
          <section class="card"><div class="card__head"><h2>Before publishing</h2>{open.length ? <span class="pill pill--work">{open.length} open</span> : <span class="pill pill--ok">All settled</span>}</div>
            <div class="card__pad stack" style="gap:10px">{c.checklist.map((x) => <div class="row" style="align-items:flex-start; flex-wrap:nowrap; gap:10px"><span class={`pill ${!x.ok ? 'pill--work' : x.warn ? 'pill--info' : 'pill--ok'}`} style="flex:none" title={x.warn ? 'A note: it does not block publication' : undefined}>{!x.ok ? '!' : x.warn ? 'i' : '✓'}</span>
              <div style="font-size:13.5px"><div>{x.text}</div>{(!x.ok || x.warn) && x.hint && <div class="muted" style="font-size:12.5px">{x.hint}</div>}</div></div>)}
              <p class="muted" style="margin:4px 0 0; font-size:12.5px">Computed by the server from the saved case. Open items are warnings: an admin can publish anyway, and that is recorded. Items marked “i” are notes and block nothing.{published ? ' While the case is published, a change that would open an item is not saved (an admin can save anyway).' : ''}</p></div></section>

          <ReviewPanel c={c} onDone={reload} />

          <section class="card"><div class="card__head"><h2>Corrections</h2><Button size="sm" onClick={() => setDlg({ kind: 'correction', note: '' })}><Icon name="plus" size={14} />Add</Button></div>
            <div class="card__pad stack" style="gap:10px">{c.corrections.length === 0 ? <p class="muted" style="margin:0; font-size:13px">A correction is a dated public note on the case page that says what was changed. None yet.</p>
              : c.corrections.map((x) => <div style="font-size:13.5px"><strong>{x.date}</strong> · {x.note}<div class="muted" style="font-size:12px">by {x.created_by}{c.can.publish_anyway && <> · <button type="button" class="linkbtn" style="font-size:12px" onClick={() => setDlg({ kind: 'remove-correction', id: x.id, date: x.date, note: x.note })}>Remove correction</button></>}</div></div>)}</div></section>

          <section class="card"><div class="card__head"><h2>Internal notes</h2></div>
            <div class="card__pad stack" style="gap:10px"><textarea class="textarea" style="min-height:64px" aria-label="Internal note" placeholder="A note for colleagues. Never public." value={note} onInput={(e) => setNote(e.currentTarget.value)} />
              <div><Button size="sm" loading={busy} disabled={!note.trim()} onClick={async () => { if (await act('POST', '/notes', { text: note.trim() }, 'Note added')) setNote(''); }}>Add note</Button></div></div></section>

          {c.changes.length > 0 && <section class="card"><div class="card__head"><h2>Public changes</h2></div>
            <div class="card__pad stack" style="gap:8px">{c.changes.map((x) => <div style="font-size:13.5px"><strong>{fmtDate(x.date)}</strong> · {x.change.replace('_', ' ')}{x.note ? `: ${x.note}` : ''}<div class="muted" style="font-size:12px">by {x.created_by}</div></div>)}
              <p class="muted" style="margin:0; font-size:12.5px">Shown on the public changes page while the case is published.</p></div></section>}

          <RecordInfo type="im_cases" id={c.id} />

          <section class="card"><div class="card__head"><h2>Audit trail</h2><span class="muted" style="font-size:13px">{c.history.length} {c.history.length === 1 ? "entry" : "entries"}</span></div>
            <div class="card__pad" style="max-height:560px; overflow:auto"><ul class="timeline">{c.history.map((h) => <li class={['published', 'published_anyway', 'unpublished', 'rejected', 'status_changed'].includes(h.action) ? 'status' : h.action === 'note' ? 'note' : ''}><i />
              <div><strong>{ACTION[h.action] ?? h.action}</strong> <small>{h.actor} · {fmtDateTime(h.at)}</small>{h.note && <p>{h.note}</p>}
                {h.fields.length > 0 && <details style="font-size:12.5px; margin-top:2px"><summary class="muted" style="cursor:pointer">{h.fields.map((f) => f.label).join(', ')}</summary>
                  {h.fields.map((f) => <div style="margin-top:6px"><strong>{f.label}</strong><div class="muted" style="word-break:break-word">from: {show(f.from)}</div><div style="word-break:break-word">to: {show(f.to)}</div></div>)}</details>}</div></li>)}</ul></div></section>

          {c.can.delete && <section class="card card__pad"><p class="muted" style="margin:0 0 10px; font-size:13px">This case was never public. An admin can delete it for good (for example a duplicate). A case that was public can only be unpublished.</p>
            <Button variant="danger" size="sm" onClick={() => setDlg({ kind: 'delete' })}>Delete this case</Button></section>}
        </div>
      </div>

      <Dialog open={dlg?.kind === 'checklist'} title="The checklist has open items" onClose={() => setDlg(null)}
        footer={<><Button variant="ghost" onClick={() => setDlg(null)}>Back to the case</Button>{dlg?.canOverride && <Button variant="red" loading={busy} onClick={() => publish(true)}>Publish anyway</Button>}</>}>
        {dlg?.kind === 'checklist' && <><ul style="margin:0 0 12px; padding-left:18px">{dlg.open.map((t) => <li>{t}</li>)}</ul>
          <p style="margin:0" class="muted">{dlg.canOverride ? 'As an admin you can publish anyway. The open items are written into the case’s audit trail with your name.' : 'Settle these items first, or ask an admin: only an admin can publish over open items.'}</p></>}
      </Dialog>
      <Dialog open={dlg?.kind === 'wouldopen'} title="This change would open the checklist of a published case" onClose={() => setDlg(null)}
        footer={<><Button variant="ghost" onClick={() => setDlg(null)}>Back to the case</Button>{dlg?.canOverride && <Button variant="red" loading={busy} onClick={() => dlg.retry()}>Save anyway</Button>}</>}>
        {dlg?.kind === 'wouldopen' && <div class="stack" style="gap:12px">
          <p style="margin:0"><strong>Nothing was saved.</strong> This case is public. With your change it would no longer pass the checks it was published under:</p>
          <ul style="margin:0; padding-left:18px">{dlg.items.map((x) => <li>{x.text}{x.hint && <div class="muted" style="font-size:12.5px">{x.hint}</div>}</li>)}</ul>
          <p style="margin:0" class="muted">{dlg.canOverride ? 'Go back and settle these items, or unpublish the case first. As an admin you can also save anyway: the case stays public with these items open, and that is written into its audit trail with your name.'
            : 'Go back and settle these items (for example keep a working source, or record the organisation’s position), or unpublish the case first. Only an admin can save over open items.'}</p></div>}
      </Dialog>
      <Dialog open={dlg?.kind === 'unpublish' || dlg?.kind === 'reject'} title={dlg?.kind === 'unpublish' ? 'Unpublish this case?' : 'Reject this case?'} onClose={() => setDlg(null)}
        footer={<><Button variant="ghost" onClick={() => setDlg(null)}>Cancel</Button><Button variant="red" loading={busy} disabled={(dlg?.reason ?? '').trim().length < 5} onClick={() => act('POST', `/${dlg.kind}`, { reason: dlg.reason.trim() }, dlg.kind === 'unpublish' ? 'Unpublished. The case is no longer public.' : 'Rejected')}>{dlg?.kind === 'unpublish' ? 'Unpublish' : 'Reject'}</Button></>}>
        {dlg && <div class="stack" style="gap:12px"><p style="margin:0">{dlg.kind === 'unpublish' ? 'The case leaves the website, the app, the downloads and the list of changes at once. It stays here with its history and can be published again.' : 'The case stays in the database with your reason and is never public. It can be reopened.'}</p>
          <Field label="Reason (internal, kept in the audit trail)"><textarea class="textarea" style="min-height:70px" value={dlg.reason ?? ''} onInput={(e) => setDlg({ ...dlg, reason: e.currentTarget.value })} /></Field></div>}
      </Dialog>
      <Dialog open={dlg?.kind === 'save'} title="Update the public case?" onClose={() => setDlg(null)}
        footer={<><Button variant="ghost" onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" loading={busy} onClick={() => save((dlg.note ?? '').trim() || undefined)}>Save and update</Button></>}>
        {dlg?.kind === 'save' && <div class="stack" style="gap:12px"><p style="margin:0">This case is published. Your changes become public at once and are listed on the changes page as an update. If you are correcting an error, also add a correction note.</p>
          <Field label="Public note for the list of changes (optional)" hint="If empty, the list names the fields that changed."><input class="input" maxLength={600} value={dlg.note} onInput={(e) => setDlg({ ...dlg, note: e.currentTarget.value })} /></Field></div>}
      </Dialog>
      <Dialog open={dlg?.kind === 'remove-correction'} title="Remove this public correction?" onClose={() => setDlg(null)}
        footer={<><Button variant="ghost" onClick={() => setDlg(null)}>Cancel</Button><Button variant="danger" loading={busy} onClick={() => act('DELETE', `/corrections/${dlg.id}`, undefined, 'Correction removed')}>Remove correction</Button></>}>
        {dlg?.kind === 'remove-correction' && <div class="stack" style="gap:12px"><p style="margin:0">The note dated {dlg.date} disappears from the public case page. Remove a correction only if it was added by mistake; the removal is kept in the case history. To correct a correction, add a new one instead.</p>
          <blockquote style="margin:0; padding-left:12px; border-left:3px solid #ddd; font-size:13.5px">{dlg.note}</blockquote></div>}
      </Dialog>
      <Dialog open={dlg?.kind === 'correction'} title="Add a public correction" onClose={() => setDlg(null)}
        footer={<><Button variant="ghost" onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" loading={busy} disabled={(dlg?.note ?? '').trim().length < 10} onClick={() => act('POST', '/corrections', { note: dlg.note.trim() }, 'Correction added')}>Add the correction</Button></>}>
        {dlg?.kind === 'correction' && <div class="stack" style="gap:12px"><p style="margin:0">The note is shown on the case page with today's date{published ? ' and in the public list of changes' : ' once the case is published'}. Say plainly what was wrong and what it says now. Make the change itself in the fields.</p>
          <Field label="Correction note"><textarea class="textarea" value={dlg.note} onInput={(e) => setDlg({ ...dlg, note: e.currentTarget.value })} placeholder="An earlier version of this entry gave … It now reads …" /></Field></div>}
      </Dialog>
      <Dialog wide open={dlg?.kind === 'status'} title="Change or confirm the legal status" onClose={() => setDlg(null)}
        footer={<><Button variant="ghost" onClick={() => setDlg(null)}>Cancel</Button><Button variant="primary" loading={busy} disabled={!dlg?.legal_status || !dlg?.status_as_of?.trim() || !/^https?:\/\//.test((dlg?.source_url ?? '').trim())}
          onClick={() => guarded('POST', '/status', { legal_status: dlg.legal_status, status_as_of: dlg.status_as_of.trim(), source_url: dlg.source_url.trim(), ...(dlg.source_title.trim() ? { source_title: dlg.source_title.trim() } : {}),
            ...(dlg.source_publisher.trim() ? { source_publisher: dlg.source_publisher.trim() } : {}), ...(dlg.source_type ? { source_type: dlg.source_type } : {}), ...(dlg.note.trim() ? { note: dlg.note.trim() } : {}) },
            dlg.legal_status === c.legal_status ? 'Status confirmed.' : 'Legal status changed.')}>{dlg?.legal_status === c.legal_status ? 'Confirm the status' : 'Change the status'}</Button></>}>
        {dlg?.kind === 'status' && <div class="stack" style="gap:12px">
          {dirty && <div class="notice notice--warn"><Icon name="alert" size={18} /><span>You have unsaved changes in the case. Save them first, or they are lost when the page reloads.</span></div>}
          <p style="margin:0">{published ? 'This case is published: a change of status is public at once and listed on the changes page with the old and the new status.' : 'The change is recorded in the audit trail.'} Every status needs the source that establishes it.</p>
          <Field label="Legal status" hint={E.legal_status.find((s) => s.code === dlg.legal_status)?.definition}><select class="select" value={dlg.legal_status} onChange={(e) => setDlg({ ...dlg, legal_status: e.currentTarget.value })}><option value="">Choose…</option>
            {meta.status_groups.map((g) => <optgroup label={g.label}>{g.statuses.map((s) => <option value={s}>{E.legal_status.find((x) => x.code === s)?.label}</option>)}</optgroup>)}</select></Field>
          <Field label="Status as of" hint="The date at which the source establishes this status: 2026, 2026-10 or 2026-10-01"><input class="input" style="max-width:180px" placeholder="YYYY-MM-DD" value={dlg.status_as_of} onInput={(e) => setDlg({ ...dlg, status_as_of: e.currentTarget.value })} /></Field>
          <Field label="Source of this status" hint="Choose one of the case's sources, or give the address of the new ruling or decision. A new address is added to the sources."><select class="select" value={c.sources.some((s) => s.url === dlg.source_url) ? dlg.source_url : ''} onChange={(e) => setDlg({ ...dlg, source_url: e.currentTarget.value })}>
            <option value="">A new source (give its address below)</option>{c.sources.map((s, i) => <option value={s.url}>{i + 1}. {(s.title || s.url).slice(0, 80)}</option>)}</select></Field>
          {!c.sources.some((s) => s.url === dlg.source_url) && <>
            <Field label="Address of the new source"><input class="input" type="url" placeholder="https://…" value={dlg.source_url} onInput={(e) => setDlg({ ...dlg, source_url: e.currentTarget.value })} /></Field>
            <div class="grid im-g2"><Field label="Title"><input class="input" value={dlg.source_title} onInput={(e) => setDlg({ ...dlg, source_title: e.currentTarget.value })} /></Field>
              <Field label="Publisher"><input class="input" value={dlg.source_publisher} onInput={(e) => setDlg({ ...dlg, source_publisher: e.currentTarget.value })} /></Field></div>
            <Field label="Type"><select class="select" value={dlg.source_type} onChange={(e) => setDlg({ ...dlg, source_type: e.currentTarget.value })}><option value="">Not set</option>{E.source_type.map((x) => <option value={x.code}>{x.label}</option>)}</select></Field></>}
          <Field label={published ? 'Note (public, optional)' : 'Note (optional)'} hint="One neutral sentence, for example: The appeal court upheld the ruling."><input class="input" maxLength={600} value={dlg.note} onInput={(e) => setDlg({ ...dlg, note: e.currentTarget.value })} /></Field>
          <p class="muted" style="margin:0; font-size:13px">After the change, update the outcome and the organisation's position in the case if they have changed too.</p>
        </div>}
      </Dialog>
      <Dialog open={dlg?.kind === 'delete'} title="Delete this case for good?" onClose={() => setDlg(null)}
        footer={<><Button variant="ghost" onClick={() => setDlg(null)}>Cancel</Button><Button variant="red" loading={busy} onClick={() => act('DELETE', '', undefined, 'Case deleted', () => { location.hash = '#/incident-map/cases'; })}>Delete</Button></>}>
        <p style="margin:0">The case, its sources, timeline and audit trail are removed. This cannot be undone. The deletion itself is recorded in the activity log. If the researchers' snapshot still contains it, the next import brings it back in review: reject it instead to keep it out.</p>
      </Dialog>
      <Dialog wide open={!!preview} title="Preview as public" onClose={() => setPreview(null)} footer={<Button variant="primary" onClick={() => setPreview(null)}>Close</Button>}>
        {preview && <PublicPreview p={preview} state={c.state} />}
      </Dialog>
    </div>
  );
}
const statusDlg = (c) => ({ kind: 'status', legal_status: c.legal_status ?? '', status_as_of: '', source_url: '', source_title: '', source_publisher: '', source_type: '', note: '' });
function LinkHealth({ s }) {
  if (s.ok === true) return <span class="pill pill--ok" title={`Checked ${fmtDateTime(s.last_checked)}`}>Link opens</span>;
  if (s.ok === false) return <span class="pill pill--bad" title={`${s.check_note ?? ''} · checked ${fmtDateTime(s.last_checked)}`}>Link broken</span>;
  if (s.last_checked) return <span class="pill pill--work" title={s.check_note ?? ''}>Could not be judged</span>;
  return <span class="pill pill--off" title={s.http_status ? `HTTP ${s.http_status} when collected` : 'Not checked yet'}>{s.http_status >= 200 && s.http_status < 400 ? 'Opened when collected' : 'Not checked yet'}</span>;
}
/** What the public API returns for this case, laid out plainly (the website has its own design). */
function PublicPreview({ p, state }) {
  return <div class="stack" style="gap:12px; font-size:14px">
    <div class={`notice ${state === 'published' ? 'notice--ok' : 'notice--warn'}`}><Icon name="info" size={18} /><span>{state === 'published' ? 'This case is public. This is what the public API returns for it.' : 'This case is NOT public. This is what the public API would return if it were published now. Internal fields are not part of it.'}</span></div>
    <div><div class="muted" style="font-size:12.5px">{p.id} · {p.country_name}{p.place ? `, ${p.place}` : ''} · {p.labels.sector}</div><h3 style="font-size:18px; margin:2px 0 6px">{p.title}</h3>
      <div class="chips"><Pill map={GROUP} v={p.status_group} /><span class="pill pill--off">{p.labels.legal_status}{p.status_as_of ? `, as of ${p.status_as_of}` : ''}</span><Pill map={GRADE} v={p.evidence_grade} title={p.definitions.evidence_grade} /></div></div>
    {p.definitions.legal_status && <p class="muted" style="margin:0; font-size:13px">{p.definitions.legal_status}</p>}
    <p style="margin:0">{p.summary}</p>
    <dl class="kv">
      <div><dt>What the system did</dt><dd>{p.what_the_system_did}</dd></div>
      <div><dt>Organisation</dt><dd>{p.deployer} ({p.labels.deployer_type}){p.developer ? ` · developer: ${p.developer}` : ''}</dd></div>
      <div><dt>System</dt><dd>{p.system_name ? `${p.system_name} · ` : ''}{p.labels.system_type} · {p.labels.ai_involved}</dd></div>
      <div><dt>Harm</dt><dd>{p.labels.harm_types.join('; ')}{p.people_affected ? ` · ${p.people_affected}` : ''}</dd></div>
      {p.outcome && <div><dt>Outcome</dt><dd>{p.outcome}{p.sanction_amount != null ? ` (${p.sanction_amount.toLocaleString('en-GB')} ${p.sanction_currency ?? ''})` : ''}</dd></div>}
      {(p.subject_position || p.subject_position_required) && <div><dt>Position of the organisation</dt><dd>{p.subject_position ?? <span class="err-text">missing</span>}</dd></div>}
      <div><dt>Dates</dt><dd>began {p.date_start ?? '—'} · key date {p.date_key ?? '—'}</dd></div>
    </dl>
    {p.timeline.length > 0 && <div><strong>Timeline</strong><ul style="margin:6px 0 0; padding-left:18px">{p.timeline.map((t) => <li>{t.date ? `${t.date}: ` : ''}{t.event}</li>)}</ul></div>}
    <div><strong>Sources</strong><ol style="margin:6px 0 0; padding-left:20px">{p.sources.map((s) => <li><a href={s.url} target="_blank" rel="noopener noreferrer">{s.title || s.url}</a> <span class="muted">· {[s.publisher, s.type_label, s.date].filter(Boolean).join(' · ')}{s.establishes_status ? ' · establishes the legal status' : ''}</span></li>)}</ol></div>
    {p.corrections.length > 0 && <div><strong>Corrections</strong><ul style="margin:6px 0 0; padding-left:18px">{p.corrections.map((x) => <li>{x.date}: {x.note}</li>)}</ul></div>}
  </div>;
}

/** Periodic review (M2.1): who reviews the case, when it was last reviewed and when it is next due. Internal only. */
function ReviewPanel({ c, onDone }) {
  const { data: people } = useLoad('/incidents/reviewers');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const current = people?.items.find((p) => p.name === c.reviewer);
  const call = async (method, path, body, msg) => {
    setBusy(true);
    const r = await api(method, `/incidents/cases/${c.id}${path}`, body);
    setBusy(false);
    if (!r.ok) return toast(r.data?.message || errText(r), 'bad');
    toast(msg); setNote(''); onDone();
  };
  return (
    <section class="card"><div class="card__head"><h2>Periodic review</h2>{c.review_overdue ? <span class="pill pill--work">Review due</span> : <span class="pill pill--off">never public</span>}</div>
      <div class="card__pad stack" style="gap:12px">
        <dl class="dl" style="margin:0">
          <div><dt>Next review</dt><dd>{c.next_review_at ? fmtDate(c.next_review_at) : <span class="muted">set by the worker</span>}<div class="muted" style="font-size:12px">Interval by status group: Feeds and settings → Periodic review.</div></dd></div>
          <div><dt>Last reviewed</dt><dd>{c.last_reviewed_at ? `${fmtDate(c.last_reviewed_at)} by ${c.last_reviewed_by}` : <span class="muted">not yet</span>}</dd></div>
          <div><dt>Last link check</dt><dd>{c.last_checked_at ? fmtDateTime(c.last_checked_at) : <span class="muted">never</span>}</dd></div>
        </dl>
        <Field label="Reviewer"><select class="select" disabled={busy || !people} value={current?.id ?? ''} onChange={(e) => call('PUT', '/reviewer', { reviewer_id: e.currentTarget.value || null }, 'Reviewer saved')}>
          <option value="">No one assigned</option>{(people?.items ?? []).map((p) => <option value={p.id}>{p.name}</option>)}
          {c.reviewer && !current && <option value="" disabled>{c.reviewer} (no longer has access)</option>}</select></Field>
        <Field label="Note (optional)" hint="What you checked: sources, docket, the organisation's position."><textarea class="textarea" style="min-height:60px" maxLength={1500} value={note} onInput={(e) => setNote(e.currentTarget.value)} /></Field>
        <div><Button size="sm" variant={c.review_overdue ? 'primary' : 'secondary'} loading={busy} onClick={() => call('POST', '/reviewed', { note: note.trim() || null }, 'Marked reviewed')}>Mark reviewed</Button></div>
        <p class="muted" style="margin:0; font-size:12.5px">Marking the case reviewed changes nothing on the public page. It records the review in the audit trail and moves the next review date on.</p>
      </div></section>
  );
}
