// Databases → Law & Standards → Duties on the state (S3; docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md §3.8).
// Package P9. Read from /admin/api/state-duties. Tabs: Overview (laws in scope, counts, the first-release checks, the
// rows recommended for a person, the public switch), Duties (per law: each duty with its article beside its quotation;
// approve, reject, correct; per unit the delivery record: set a status with its official source, approve), Review queue
// (three lanes grouped by run: leads, as-of renewals, blocked; plus other candidate changes; the diff of each record),
// Search places (per unit: add, change, retire), Government responses (the corrections queue filtered to sd_ subjects).
// A government's response is a lead: a status changes only when a person has read an official source and set it here.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Pill, Dialog, Confirm, Field, Tabs, HowTo, toast, errText, fmtDateTime, hashQuery } from '../../ui.jsx';

const STATE = { candidate: ['Awaiting review', 'work'], published: ['Published', 'ok'], rejected: ['Rejected', 'bad'], unpublished: ['Unpublished', 'off'] };
const STATUS = { done: 'Done', done_after_deadline: 'Done after the deadline', partly: 'Partly done', as_reported_by_commission: 'As reported by the Commission', no_official_notice_found: 'No official notice found as of the date shown', not_yet_due: 'Not yet due', not_assessed: 'Not yet checked by aipolicy' };
const n = (v) => Number(v ?? 0).toLocaleString('en-GB');
const statePill = (s) => { const [l, t] = STATE[s] ?? [s ?? '—', 'off']; return <Pill tone={t}>{l}</Pill>; };

export default function StateDuties({ law }) {
  const TABS = ['overview', 'duties', 'queue', 'places', 'responses'];
  const asked = hashQuery().get('tab');
  const [tab, setTab] = useState(law ? 'duties' : TABS.includes(asked) ? asked : 'overview');
  const { data: s, loading, reload } = useLoad('/state-duties');
  const [lawId, setLawId] = useState(law ?? null);
  if (loading && !s) return <div class="card"><Loading /></div>;
  if (!s?.laws) return <div class="card"><Empty title="Could not load the duties on the state" /></div>;
  const open = (id) => { setLawId(id); setTab('duties'); };
  return (
    <div class="stack">
      <PageHeader title="Duties on the state" back={{ href: '#/provision-matrix', label: 'Provision Matrix' }}
        sub="What a law requires the government itself to do, by when, and what official sources show. The first release of each law was approved on the independent AI check; every later change is approved by a person here. Information, not legal advice." />
      <HowTo id="state-duties">
        <ul>
          <li><b>Review queue</b> is where your decisions are: the monthly search of official places found something (a <b>lead</b>), found nothing again (the "as of" date can be <b>renewed</b>), or could not read a required place (<b>blocked</b>).</li>
          <li><b>Approve</b> or <b>Publish</b> makes the change public while the public pages are on. <b>Reject</b> keeps it out and records your reason. Nothing becomes public without a person.</li>
          <li>Only an official source (gazette, the body's own site, a parliament record, an EU institution) can show that a duty was done. News and e-mails are leads, never proof.</li>
        </ul>
      </HowTo>
      <Tabs label="Duties on the state"  value={tab} onChange={setTab} tabs={[{ id: 'overview', label: 'Overview' }, { id: 'duties', label: 'Duties' }, { id: 'queue', label: 'Review queue', count: (s.queue.leads + s.queue.renewals + s.queue.blocked) || null },
        { id: 'places', label: 'Where we search' }, { id: 'responses', label: 'Government responses' }]} />
      {tab === 'overview' && <Overview s={s} reload={reload} open={open} />}
      {tab === 'duties' && <Duties s={s} lawId={lawId ?? s.laws[0]?.law_id} setLawId={setLawId} reloadAll={reload} />}
      {tab === 'queue' && <Queue reloadAll={reload} />}
      {tab === 'places' && <Places />}
      {tab === 'responses' && <Responses />}
    </div>
  );
}

function Overview({ s, reload, open }) {
  const [busy, setBusy] = useState('');
  const [sw, setSw] = useState(false);
  const [imp, setImp] = useState(false);
  const pub = Object.entries(s.delivery).filter(([k]) => k.startsWith('published.')).map(([k, v]) => [k.slice(10), v]);
  const cand = Object.entries(s.delivery).filter(([k]) => k.startsWith('candidate.')).reduce((a, [, v]) => a + v, 0);
  const doImport = async () => {
    setBusy('import');
    const r = await api('POST', '/state-duties/import');
    setBusy(''); setImp(false);
    if (!r.ok) return toast(errText(r), 'bad');
    toast(`${r.data.duties.duties_added} duties and ${r.data.delivery.added} delivery records added. They wait in the queue; nothing was published.`);
    reload();
  };
  const doSwitch = async () => {
    setBusy('switch');
    const r = await api('PUT', '/state-duties/public-api', { on: !s.public_api });
    setBusy(''); setSw(false);
    if (!r.ok) return toast(errText(r), 'bad');
    toast(r.data.note);
    reload();
  };
  return (
    <div class="stack">
      <div class="row" style="gap:10px; flex-wrap:wrap">
        <span>Public pages and data: <Pill tone={s.public_api ? 'ok' : 'off'}>{s.public_api ? 'On' : 'Off'}</Pill></span>
        {s.can.switch && <Button size="sm" variant={s.public_api ? 'danger' : 'secondary'} onClick={() => setSw(true)}>{s.public_api ? 'Switch off…' : 'Switch on…'}</Button>}
        <span class="spacer" />
        {s.can.import && <Button size="sm" loading={busy === 'import'} onClick={() => setImp(true)} title="Adds newly coded duties and delivery records as waiting items; publishes nothing">Add newly coded duties…</Button>}
      </div>
      {!s.public_api && <p class="note">Public pages are switched off: the website does not show the duties and the public data answers "not published".</p>}
      <section class="card card__pad">
        <h2 class="nr-h">Laws in scope</h2>
        {!s.laws.length ? <Empty icon="inbox" title="No law in scope yet" text="Load the coded release to add the first laws as candidates." /> :
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Table"><table class="table"><thead><tr><th>Law</th><th class="num">Duties</th><th class="num">Published</th><th class="num">Waiting for you</th><th class="num">Rejected</th><th class="num">Changes waiting</th><th class="num">Delivery records waiting</th><th>First release</th></tr></thead>
            <tbody>{s.laws.map((l) => <tr><td><a href="#" onClick={(e) => { e.preventDefault(); open(l.law_id); }}>{l.short_name ?? l.law_id}</a><div class="muted" style="font-size:12px">{l.jurisdiction}</div></td>
              <td>{n(l.duties)}</td><td>{n(l.published)}</td><td>{l.candidates ? <Pill tone="work">{n(l.candidates)}</Pill> : 0}</td><td>{n(l.rejected)}</td><td>{n(l.versions_waiting)}</td><td>{n(l.delivery_candidates)}</td>
              <td>{l.first_release_open ? <Pill tone="new" title="The first release of this law is still being checked">being checked</Pill> : <Pill tone="off" title="The first release is done; every change now goes through the queue">done</Pill>}</td></tr>)}</tbody></table></div>}
      </section>
      <section class="card card__pad">
        <h2 class="nr-h">What the published records say</h2>
        <p class="muted" style="margin-top:0">Counted per government (one duty can be owed by several), not per duty. Waiting for review: {n(cand)}.</p>
        <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr)); gap:10px">{pub.map(([k, v]) => <div class="stat" style="border:1px solid var(--rule-2); border-radius:8px; padding:10px 12px"><span>{STATUS[k] ?? k}</span><strong>{n(v)}</strong></div>)}</div>
      </section>
      <section class="card card__pad">
        <h2 class="nr-h">First-release checks <small class="muted" style="font-weight:500">(how often the independent check agreed with our coding)</small></h2>
        {!s.campaigns.length ? <Empty title="No verification campaign yet" /> :
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Table"><table class="table"><thead><tr><th>Checked</th><th>By</th><th>When</th><th class="num">Rows checked</th><th class="num">Confirmed</th><th class="num">Agreement</th></tr></thead>
            <tbody>{s.campaigns.map((c) => <tr><td>{c.source_file?.split('#')[1] ?? c.id}</td><td>{c.checker}</td><td>{fmtDateTime(c.checked_at)}</td><td>{n(c.verdicts)}</td><td>{n(c.confirmed)}</td><td>{c.precision != null ? `${(Number(c.precision) * 100).toFixed(1)} %` : '—'}</td></tr>)}</tbody></table></div>}
      </section>
      <section class="card card__pad">
        <h2 class="nr-h">Worth a person's reading</h2>
        <p class="muted" style="margin-top:0">Rows the release marked for a second look: every EU Member State row, the rows that mention a conflict, and the rows where the database refused "no official notice found". They are already published, except the refused ones, which wait for you.</p>
        {!s.person_review_list.length ? <Empty title="Nothing flagged" /> :
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Table"><table class="table"><thead><tr><th>Duty</th><th>Unit</th><th>Status</th><th>State</th></tr></thead>
            <tbody>{s.person_review_list.slice(0, 200).map((r) => <tr><td>{r.duty_id}</td><td>{r.unit_code}</td><td>{STATUS[r.status]}</td><td>{statePill(r.state)}</td></tr>)}</tbody></table></div>}
      </section>
      <Confirm open={sw} title={s.public_api ? 'Switch the public pages off?' : 'Switch the public pages on?'} busy={busy === 'switch'} onClose={() => setSw(false)} onConfirm={doSwitch} danger={s.public_api}
        confirmLabel={s.public_api ? 'Switch off' : 'Switch on'}>
        <p>{s.public_api ? 'The public data stops answering at once; the website hides the duties at its next rebuild. Nothing is deleted, and you can switch it on again.' : 'The published duties and delivery records become public in the data at once; the website shows them at its next rebuild.'}</p>
      </Confirm>
      <Confirm open={imp} title="Add newly coded duties?" confirmLabel="Add them" busy={busy === 'import'} onClose={() => setImp(false)} onConfirm={doImport}>
        <p>Reads the latest coded release and adds the duties and delivery records that are not here yet. They wait in the queue for a person; nothing is published. Running it twice adds nothing twice.</p>
      </Confirm>
    </div>
  );
}

function Duties({ s, lawId, setLawId, reloadAll }) {
  const { data, loading, reload } = useLoad(lawId ? `/state-duties/laws/${encodeURIComponent(lawId)}` : null);
  const [decide, setDecide] = useState(null);   // { ids, decision }
  const [edit, setEdit] = useState(null);       // a duty
  const [setting, setSetting] = useState(null); // a unit line
  const [busy, setBusy] = useState(false);
  const after = () => { reload(); reloadAll(); };
  const run = async (path, body) => {
    setBusy(true);
    const r = await api('POST', path, body);
    setBusy(false); setDecide(null);
    if (!r.ok) return toast(errText(r), 'bad');
    const done = (r.data.done ?? r.data.published ?? []).length;
    toast(`${done} decision${done === 1 ? '' : 's'} saved${r.data.refused?.length ? `; ${r.data.refused.length} not taken: ${r.data.refused[0].reason}` : ''}`, r.data.refused?.length ? 'bad' : undefined);
    after();
  };
  return (
    <div class="stack">
      <div class="row" style="gap:8px; flex-wrap:wrap; align-items:center">
        <label class="muted" for="sd-law">Show the duties of</label>
        <select id="sd-law" class="input" style="max-width:360px" value={lawId ?? ''} onChange={(e) => setLawId(e.currentTarget.value)}>{s.laws.map((l) => <option value={l.law_id}>{l.short_name ?? l.law_id}</option>)}</select>
      </div>
      {loading && !data ? <div class="card"><Loading /></div> : !data?.duties?.length ? <div class="card"><Empty title="No duty for this law" /></div> :
        data.duties.map((d) => (
          <section class="card card__pad" id={d.id}>
            <div class="row" style="justify-content:space-between; gap:8px; flex-wrap:wrap">
              <div><strong>{d.id}</strong> · {s.codebook.duty_types.find((t) => t.key === d.duty_type)?.label ?? d.duty_type} {statePill(d.state)} {d.recheck && <Pill tone="new">re-check</Pill>} {d.quote_check !== 'pass' && <Pill tone="bad">quotation {d.quote_check}</Pill>}</div>
              <div class="row" style="gap:6px">
                {d.state === 'candidate' && <><Button size="sm" variant="primary" onClick={() => setDecide({ ids: [d.id], decision: 'approve' })}>Approve</Button><Button size="sm" variant="ghost" onClick={() => setDecide({ ids: [d.id], decision: 'reject' })}>Reject</Button></>}
                {(d.state === 'candidate' || d.state === 'published') && <Button size="sm" variant="ghost" onClick={() => setEdit(d)}>{d.state === 'published' ? 'Correct / new text' : 'Edit'}</Button>}
                {d.state === 'published' && <Button size="sm" variant="ghost" onClick={() => setDecide({ ids: [d.id], decision: 'unpublish' })}>Unpublish</Button>}
              </div>
            </div>
            <p style="margin:6px 0">{d.what}</p>
            <div class="grid" style="grid-template-columns:minmax(120px,180px) 1fr; gap:6px 14px; font-size:14px">
              <span class="muted">Addressee</span><span>{d.addressee_as_written}{d.addressee_group ? ` (${d.addressee_group})` : ''}{d.addressee_entity_id ? <span class="muted"> · entity {d.addressee_entity_id}</span> : ''}</span>
              <span class="muted">{d.articles}</span><blockquote style="margin:0">“{d.quote}”{d.quote_translation && <div class="muted">Working translation: {d.quote_translation}</div>}</blockquote>
              <span class="muted">Deadline</span><span>{d.deadline.kind}{d.deadline.on ? ` · ${d.deadline.on}` : ''}{d.deadline.computed_by_aipolicy ? ' (computed by aipolicy)' : ''}{d.deadline.recurrence ? ` · every ${d.deadline.recurrence}` : ''}{d.deadline.rule_text ? ` · ${d.deadline.rule_text}` : ''}</span>
              {d.note && <><span class="muted">Note</span><span>{d.note}</span></>}
              {d.review_note && <><span class="muted">Review note</span><span>{d.review_note}</span></>}
            </div>
            {d.candidate_versions?.length > 0 && <div class="note" style="margin-top:8px">{d.candidate_versions.map((v) => <div class="row" style="gap:8px; align-items:center">Version {v.version_no} ({v.change_kind}{v.change_reason ? `: ${v.change_reason}` : ''}) waits.
              <Button size="sm" variant="primary" onClick={() => run('/state-duties/duties/decide', { version_ids: [v.id], decision: 'publish' })}>Publish</Button>
              <Button size="sm" variant="ghost" onClick={() => setDecide({ version_ids: [v.id], decision: 'reject', path: '/state-duties/duties/decide' })}>Reject</Button></div>)}</div>}
            <details style="margin-top:8px" open={d.units.length <= 3}>
              <summary>{d.units.length} unit{d.units.length === 1 ? '' : 's'}</summary>
              <div class="table-wrap" tabIndex={0} role="region" aria-label="Table"><table class="table"><thead><tr><th>Unit</th><th>Status</th><th>As of</th><th>Source</th><th>State</th><th></th></tr></thead>
                <tbody>{d.units.map((u) => <tr><td>{u.unit_name}{!u.tracked && <div class="muted" style="font-size:12px">not tracked</div>}</td><td>{STATUS[u.status] ?? u.status}{u.date_not_established ? ' (date not established)' : u.delivered_on ? ` · ${u.delivered_on}` : ''}</td>
                  <td>{u.as_of ?? '—'}</td><td>{u.evidence ? <a href={u.evidence.url} target="_blank" rel="noopener">{u.evidence.publisher ?? 'source'}</a> : u.places_searched?.length ? `${u.places_searched.length} place(s)` : '—'}</td>
                  <td>{u.state ? statePill(u.state) : <span class="muted">no record</span>}{u.candidate_versions?.length ? <Pill tone="work">{u.candidate_versions.length} waiting</Pill> : null}</td>
                  <td class="row" style="gap:4px">{u.delivery_id && u.state === 'candidate' && d.state === 'published' && <Button size="sm" onClick={() => run('/state-duties/delivery/decide', { ids: [u.delivery_id], decision: 'approve' })}>Approve</Button>}
                    {u.delivery_id && <Button size="sm" variant="ghost" onClick={() => setSetting({ ...u, duty: d })}>Set status</Button>}</td></tr>)}</tbody></table></div>
            </details>
          </section>
        ))}
      <Confirm open={!!decide} title={{ approve: 'Approve this duty?', reject: 'Reject this?', unpublish: 'Take this duty off the public pages?' }[decide?.decision] ?? 'Confirm'} busy={busy} onClose={() => setDecide(null)} reason={decide?.decision !== 'approve'} reasonMin={decide?.decision === 'approve' ? 0 : 10}
        danger={decide?.decision === 'unpublish'} confirmLabel={{ approve: 'Approve', reject: 'Reject', unpublish: 'Unpublish' }[decide?.decision] ?? 'Confirm'}
        onConfirm={(reason) => run(decide.path ?? '/state-duties/duties/decide', { ...decide, path: undefined, reason })}>
        <p>{{ approve: 'You confirm you have read the duty against the law\'s text. It becomes public while the public pages are on.', reject: 'It stays off the public pages. Your reason is kept with the record.', unpublish: 'It leaves the public pages; its history is kept and it can be published again. Your reason is kept with the record.' }[decide?.decision]}</p>
      </Confirm>
      {edit && <EditDuty d={edit} codebook={s.codebook} onClose={() => setEdit(null)} onDone={after} />}
      {setting && <SetStatus u={setting} onClose={() => setSetting(null)} onDone={after} />}
    </div>
  );
}

function EditDuty({ d, codebook, onClose, onDone }) {
  const [f, setF] = useState({ what: d.what, articles: d.articles, quote: d.quote, quote_translation: d.quote_translation ?? '', deadline_on: d.deadline.on ?? '', deadline_quote: d.deadline.quote ?? '', note: d.note ?? '' });
  const [kind, setKind] = useState('correction');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const patch = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v === '' ? null : v]).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(k === 'deadline_on' ? d.deadline.on : k === 'deadline_quote' ? d.deadline.quote : d[k] ?? null)));
    const r = await api('PUT', `/state-duties/duties/${encodeURIComponent(d.id)}`, { patch, kind: d.state === 'published' ? kind : undefined, reason });
    setBusy(false);
    if (!r.ok) return toast(errText(r), 'bad');
    toast(r.data.version_id ? 'A new version waits for publication.' : 'Saved.');
    onClose(); onDone();
  };
  const input = (k, rows) => rows ? <textarea class="input" rows={rows} value={f[k]} onInput={(e) => setF({ ...f, [k]: e.currentTarget.value })} /> : <input class="input" value={f[k]} onInput={(e) => setF({ ...f, [k]: e.currentTarget.value })} />;
  return <Dialog open title={`Edit ${d.id}`} wide onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={save}>{d.state === 'published' ? 'Propose the version' : 'Save'}</Button></>}>
    <div class="stack" style="gap:10px">
      {d.state === 'published' && <Field label="Kind of change" hint="A correction is a change of our reading of the same text; a new text is a text change (choose the later text version in the data); a codebook change follows a new codebook version.">
        <select class="input" value={kind} onChange={(e) => setKind(e.currentTarget.value)}>{codebook.change_kinds.filter((k) => k !== 'first_coding').map((k) => <option value={k}>{k}</option>)}</select></Field>}
      <Field label="What must be done (one neutral sentence)">{input('what', 2)}</Field>
      <Field label="Article">{input('articles')}</Field>
      <Field label="Quotation (≤ 600 characters, word for word)">{input('quote', 4)}</Field>
      <Field label="Working translation">{input('quote_translation', 3)}</Field>
      <Field label="Deadline date">{input('deadline_on')}</Field>
      <Field label="Words that set the deadline">{input('deadline_quote', 2)}</Field>
      <Field label="Note">{input('note', 2)}</Field>
      {d.state === 'published' && <Field label="Reason (public for a correction)">{<textarea class="input" rows={2} value={reason} onInput={(e) => setReason(e.currentTarget.value)} />}</Field>}
    </div>
  </Dialog>;
}

function SetStatus({ u, onClose, onDone }) {
  const [f, setF] = useState({ status: u.status, delivered_on: u.delivered_on ?? '', not_established: u.date_not_established, delivered_on_note: '', part_note: u.part_note ?? '', as_of: new Date().toISOString().slice(0, 10),
    evidence_url: u.evidence?.url ?? '', evidence_title: u.evidence?.title ?? '', evidence_publisher: u.evidence?.publisher ?? '', evidence_kind: u.evidence?.kind ?? 'official_gazette', evidence_quote: u.evidence?.quote ?? '',
    evidence_language: u.evidence?.language ?? 'en', evidence_translation: u.evidence?.translation ?? '', kind: 'status_change', reason: '', origin: 'person' });
  const [busy, setBusy] = useState(false);
  const evidenced = ['done', 'done_after_deadline', 'partly', 'as_reported_by_commission'].includes(f.status);
  const save = async () => {
    setBusy(true);
    const body = { status: f.status, as_of: f.as_of || null, part_note: f.part_note || null, delivered_on: evidenced && !f.not_established ? f.delivered_on || null : null, delivered_on_basis: evidenced ? (f.not_established ? 'not_established' : 'stated_in_document') : null,
      delivered_on_note: f.delivered_on_note || null, kind: f.kind, reason: f.reason || undefined, origin: f.origin,
      evidence: evidenced ? { evidence_url: f.evidence_url, evidence_title: f.evidence_title || null, evidence_publisher: f.evidence_publisher || null, evidence_kind: f.evidence_kind, evidence_quote: f.evidence_quote, evidence_language: f.evidence_language || null,
        evidence_translation: f.evidence_translation || null, evidence_retrieved_at: new Date().toISOString() } : null };
    const r = await api('PUT', `/state-duties/delivery/${u.delivery_id}`, body);
    setBusy(false);
    if (!r.ok) return toast(errText(r), 'bad');
    toast(r.data.version_id ? 'The new status waits for publication in the review queue.' : 'Saved.');
    onClose(); onDone();
  };
  const set = (k) => (e) => setF({ ...f, [k]: e.currentTarget.type === 'checkbox' ? e.currentTarget.checked : e.currentTarget.value });
  return <Dialog open wide title={`${u.duty.id} · ${u.unit_name}`} onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={save}>Save as a candidate</Button></>}>
    <div class="stack" style="gap:10px">
      <p class="note">Only an official source establishes delivery: the gazette, the body's own site, a parliament's record, or an EU institution's page. News and law-firm notes are leads, never evidence. A government's e-mail or statement alone never sets "done". "No official notice found" needs every required place searched on its "as of" day (the database checks).</p>
      <Field label="Status"><select class="input" value={f.status} onChange={set('status')}>{Object.entries(STATUS).map(([k, l]) => <option value={k}>{l}</option>)}</select></Field>
      {evidenced && <>
        <Field label="Official address"><input class="input" value={f.evidence_url} onInput={set('evidence_url')} /></Field>
        <Field label="Kind of source"><select class="input" value={f.evidence_kind} onChange={set('evidence_kind')}>{['official_gazette', 'government_site', 'regulator_site', 'parliament_record', 'eu_institution'].map((k) => <option value={k}>{k}</option>)}</select></Field>
        <Field label="Title / publisher"><div class="row" style="gap:6px"><input class="input" value={f.evidence_title} onInput={set('evidence_title')} /><input class="input" value={f.evidence_publisher} onInput={set('evidence_publisher')} /></div></Field>
        <Field label="The source's words (≤ 1,500 characters)"><textarea class="input" rows={4} value={f.evidence_quote} onInput={set('evidence_quote')} /></Field>
        <Field label="Language / working translation"><div class="stack" style="gap:6px"><input class="input" value={f.evidence_language} onInput={set('evidence_language')} /><textarea class="input" rows={2} value={f.evidence_translation} onInput={set('evidence_translation')} /></div></Field>
        <Field label="Date of delivery (YYYY, YYYY-MM or YYYY-MM-DD)" hint="Never the date of the page. Leave empty and tick the box when the source shows the act but not when."><input class="input" value={f.delivered_on} disabled={f.not_established} onInput={set('delivered_on')} /></Field>
        <label><input type="checkbox" checked={f.not_established} onChange={set('not_established')} /> Date not established</label>
        <Field label="How the date was read"><input class="input" value={f.delivered_on_note} onInput={set('delivered_on_note')} /></Field>
      </>}
      {f.status === 'partly' && <Field label="Which part"><textarea class="input" rows={2} value={f.part_note} onInput={set('part_note')} /></Field>}
      <Field label="As of"><input class="input" type="date" value={f.as_of} onInput={set('as_of')} /></Field>
      {u.state === 'published' && <Field label="Kind of change"><select class="input" value={f.kind} onChange={set('kind')}><option value="status_change">Status change</option><option value="correction">Correction of our reading</option></select></Field>}
      {f.kind === 'correction' && <Field label="Reason (public)"><textarea class="input" rows={2} value={f.reason} onInput={set('reason')} /></Field>}
      <label><input type="checkbox" checked={f.origin === 'government_response'} onChange={(e) => setF({ ...f, origin: e.currentTarget.checked ? 'government_response' : 'person' })} /> The lead came from a government's response (the official source above was read by me)</label>
    </div>
  </Dialog>;
}

function Queue({ reloadAll }) {
  const { data, loading, reload } = useLoad('/state-duties/delivery/queue');
  const [diff, setDiff] = useState(null);
  const [dismiss, setDismiss] = useState(null);
  const [bulk, setBulk] = useState(false);
  const [rejecting, setRejecting] = useState(null);
  const [busy, setBusy] = useState(false);
  const run = async (body) => {
    setBusy(true);
    const r = await api('POST', '/state-duties/delivery/decide', body);
    setBusy(false); setDismiss(null); setBulk(false); setRejecting(null);
    if (!r.ok) return toast(errText(r), 'bad');
    const done = (r.data.done ?? r.data.published ?? []).length;
    toast(`${done} decision${done === 1 ? '' : 's'} saved${r.data.refused?.length ? `; ${r.data.refused.length} not taken: ${r.data.refused[0].reason}` : ''}`, r.data.refused?.length ? 'bad' : undefined);
    reload(); reloadAll();
  };
  if (loading && !data) return <div class="card"><Loading /></div>;
  if (!data) return <div class="card"><Empty title="Could not load the queue" /></div>;
  const who = (r) => <><strong>{r.law_name}</strong> · {r.duty_id} · {r.unit_name}<div class="muted" style="font-size:12px">{r.what} ({r.articles}) · now: {STATUS[r.status]}{r.as_of ? ` as of ${r.as_of}` : ''} · run {r.run_id ?? '—'}</div></>;
  return (
    <div class="stack">
      <p class="note">{data.note}</p>
      <section class="card card__pad">
        <h2 class="nr-h">Possible notices found ({data.leads.length})</h2>
        <p class="muted" style="margin-top:0">The monthly search found a passage that may show the government acted. Open the place, read it, then set the status on the duty (Duties tab), or say it is not about this act.</p>
        {!data.leads.length ? <Empty title="No lead waiting" /> : data.leads.map((r) => <div class="card card__pad" style="margin:6px 0">{who(r)}
          <blockquote style="margin:6px 0">…{r.passage}…</blockquote>
          <div class="row" style="gap:6px"><a class="btn btn--secondary btn--sm" href={r.place_url} target="_blank" rel="noopener">Open {r.place_name}</a><Button size="sm" variant="ghost" onClick={() => setDiff(r.delivery_id)}>Record and its history</Button>
            <Button size="sm" variant="ghost" onClick={() => setDismiss(r.search_id)}>Not a notice of this act</Button></div></div>)}
      </section>
      <section class="card card__pad">
        <div class="row" style="justify-content:space-between"><h2 class="nr-h">Nothing new found: renew the date ({data.renewals.length})</h2>
          {data.renewals.length > 0 && <Button variant="primary" loading={busy} onClick={() => setBulk(true)}>Approve all {data.renewals.length}…</Button>}</div>
        <p class="muted" style="margin-top:0">Every required place was searched again and still shows no official notice. Approving moves the "as of" date forward; the status does not change. Open a few with Compare first.</p>
        {!data.renewals.length ? <Empty title="No renewal waiting" /> : <div class="table-wrap" tabIndex={0} role="region" aria-label="Table"><table class="table table--stack"><thead><tr><th>Record</th><th>New "as of" date</th><th>Decide</th></tr></thead>
          <tbody>{data.renewals.map((r) => <tr><td>{who(r)}</td><td data-label='New "as of" date'>{r.new_as_of}</td><td class="row" style="gap:4px"><Button size="sm" variant="ghost" onClick={() => setDiff(r.delivery_id)}>Compare</Button><Button size="sm" onClick={() => run({ version_ids: [r.version_id], decision: 'publish' })}>Approve</Button></td></tr>)}</tbody></table></div>}
      </section>
      <section class="card card__pad">
        <h2 class="nr-h">Blocked: a required place could not be read ({data.blocked.length})</h2>
        <p class="muted" style="margin-top:0">The site did not answer, so "no official notice found" cannot be said yet. Nothing to decide: the next search tries again. If a place keeps failing, change it under "Where we search".</p>
        {!data.blocked.length ? <Empty title="Nothing blocked" /> : <div class="table-wrap" tabIndex={0} role="region" aria-label="Table"><table class="table table--stack"><thead><tr><th>Record</th><th>Place</th><th>Searched on</th></tr></thead>
          <tbody>{data.blocked.map((r) => <tr><td>{who(r)}</td><td data-label="Place"><a href={r.place_url} target="_blank" rel="noopener">{r.place_name}</a> {r.http_status ? `(HTTP ${r.http_status})` : ''}</td><td data-label="Searched on">{r.searched_on}</td></tr>)}</tbody></table></div>}
      </section>
      <section class="card card__pad">
        <h2 class="nr-h">Status changes waiting ({data.changes.length})</h2>
        <p class="muted" style="margin-top:0">A person set a new status with its official source. Compare, then publish it or reject it.</p>
        {!data.changes.length ? <Empty title="Nothing else waiting" /> : <div class="table-wrap" tabIndex={0} role="region" aria-label="Table"><table class="table table--stack"><thead><tr><th>Record</th><th>Proposed status</th><th>Decide</th></tr></thead>
          <tbody>{data.changes.map((r) => <tr><td>{who(r)}</td><td data-label="Proposed status">{STATUS[r.new_status]}<div class="muted" style="font-size:12px">{[r.change_kind, r.origin].filter(Boolean).map((x) => String(x).replace(/_/g, ' ')).join(' · ')}</div></td><td class="row" style="gap:4px"><Button size="sm" variant="ghost" onClick={() => setDiff(r.delivery_id)}>Compare</Button>
            <Button size="sm" variant="primary" onClick={() => run({ version_ids: [r.version_id], decision: 'publish' })}>Publish</Button><Button size="sm" variant="ghost" onClick={() => setRejecting(r.version_id)}>Reject…</Button></td></tr>)}</tbody></table></div>}
      </section>
      <Confirm open={!!dismiss} title="Not a notice of this act" reason reasonMin={10} busy={busy} onClose={() => setDismiss(null)} onConfirm={(reason) => run({ search_ids: [dismiss], decision: 'dismiss_lead', reason })}>
        <p>The passage was read and is not a notice of the act. The record keeps its status; a renewal needs a later search that finds nothing.</p></Confirm>
      <Confirm open={bulk} title={`Renew the date on ${data.renewals.length} records?`} confirmLabel={`Approve all ${data.renewals.length}`} busy={busy} onClose={() => setBulk(false)}
        onConfirm={() => run({ version_ids: data.renewals.map((r) => r.version_id), decision: 'publish' })}>
        <p>Each record keeps its status ("no official notice found") with the new "as of" date, published under your name. Have you opened a few with Compare?</p>
      </Confirm>
      <Confirm open={!!rejecting} title="Reject this status change?" confirmLabel="Reject" reason reasonMin={10} reasonLabel="Why (kept with the record)" busy={busy} onClose={() => setRejecting(null)}
        onConfirm={(reason) => run({ version_ids: [rejecting], decision: 'reject', reason })}>
        <p>The published status stays as it is.</p>
      </Confirm>
      {diff && <Diff id={diff} onClose={() => setDiff(null)} />}
    </div>
  );
}

function Diff({ id, onClose }) {
  const { data, loading } = useLoad(`/state-duties/delivery/${id}/diff`);
  const cand = data?.candidates?.[data.candidates.length - 1];
  const was = data?.published ?? data?.record;
  const F = ['status', 'due_on', 'delivered_on', 'delivered_on_not_established', 'evidence_url', 'evidence_quote', 'part_note', 'as_of'];
  const FIELD = { status: 'Status', due_on: 'Due on', delivered_on: 'Done on', delivered_on_not_established: 'Date not established', evidence_url: 'Official source', evidence_quote: 'The source\'s words', part_note: 'Which part', as_of: 'As of' };
  const places = (l) => (!l?.length ? <span class="muted">none</span> : <ul style="margin:0; padding-left:18px">{l.map((p) => <li>{p.name}{p.required ? ' (required)' : ''}: {p.result} on {p.searched_on}</li>)}</ul>);
  return <Dialog open wide title={`Delivery record ${id}: published and proposed`} onClose={onClose}>
    {loading && !data ? <Loading /> : !data ? <Empty title="Could not load" /> :
      <div class="stack" style="gap:10px">
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Table"><table class="table"><thead><tr><th>Field</th><th>Published now</th><th>Proposed</th></tr></thead>
          <tbody>{F.map((k) => <tr class={data.changed.includes(k) ? 'row--changed' : ''}><td>{FIELD[k] ?? k} {data.changed.includes(k) && <Pill tone="work">changed</Pill>}</td><td style="max-width:360px; overflow-wrap:anywhere">{String(was?.[k] ?? '—')}</td><td style="max-width:360px; overflow-wrap:anywhere">{cand ? String(cand[k] ?? '—') : '—'}</td></tr>)}</tbody></table></div>
        <div class="grid" style="grid-template-columns:repeat(auto-fit, minmax(min(100%, 260px), 1fr)); gap:12px"><div><strong>Places searched then</strong>{places(data.places_then)}</div><div><strong>Places searched now</strong>{places(data.places_now)}</div></div>
        <details><summary>Every version ({data.candidates.length + (data.published ? 1 : 0)})</summary><pre style="white-space:pre-wrap; font-size:12px">{JSON.stringify(data.candidates.concat(data.published ? [data.published] : []), null, 1)}</pre></details>
      </div>}
  </Dialog>;
}

function Places() {
  const { data, loading, reload } = useLoad('/state-duties/search-places');
  const [adding, setAdding] = useState(false);
  const [retire, setRetire] = useState(null);
  const [f, setF] = useState({ id: '', jurisdiction: '', unit_code: '', body: '', name: '', url: '', kind: 'official_gazette', language: '', search_terms: '', required: true });
  const [busy, setBusy] = useState(false);
  if (loading && !data) return <div class="card"><Loading /></div>;
  const add = async () => {
    setBusy(true);
    const r = await api('POST', '/state-duties/search-places', { ...f, language: f.language || undefined, search_terms: f.search_terms.split(',').map((x) => x.trim()).filter(Boolean) });
    setBusy(false);
    if (!r.ok) return toast(errText(r), 'bad');
    setAdding(false); reload();
  };
  const doRetire = async (reason) => {
    setBusy(true);
    const r = await api('PUT', `/state-duties/search-places/${encodeURIComponent(retire)}`, { active: false, reason });
    setBusy(false); setRetire(null);
    if (!r.ok) return toast(errText(r), 'bad');
    reload();
  };
  const set = (k) => (e) => setF({ ...f, [k]: e.currentTarget.type === 'checkbox' ? e.currentTarget.checked : e.currentTarget.value });
  return (
    <section class="card card__pad">
      <div class="row" style="justify-content:space-between"><h2 class="nr-h">Where we search ({data?.places?.length ?? 0})</h2><Button onClick={() => setAdding(true)}>Add a place</Button></div>
      <p class="muted">The official places declared for each unit. A required place must be read with nothing found before "no official notice found" can be said. A place is retired, never deleted.</p>
      <div class="table-wrap" tabIndex={0} role="region" aria-label="Table"><table class="table"><thead><tr><th>Place</th><th>Unit</th><th>Kind</th><th>Required</th><th>Last result</th><th></th></tr></thead>
        <tbody>{(data?.places ?? []).map((p) => <tr class={p.active ? '' : 'muted'}><td><a href={p.url} target="_blank" rel="noopener">{p.name}</a><div class="muted" style="font-size:12px">{p.id}{p.duty_ids ? ` · for ${p.duty_ids.join(', ')}` : ''}{p.source_name ? ` · source: ${p.source_name}` : ''}</div></td>
          <td>{p.jurisdiction} · {p.unit_code}</td><td>{p.kind}</td><td>{p.required ? 'yes' : 'no'}</td><td>{p.last_search ? `${p.last_search.result} (${p.last_search.searched_on})` : '—'}</td>
          <td>{p.active ? <Button size="sm" variant="ghost" onClick={() => setRetire(p.id)}>Retire</Button> : <Pill tone="off">retired</Pill>}</td></tr>)}</tbody></table></div>
      <Dialog open={adding} title="Add a search place" onClose={() => setAdding(false)} footer={<><Button variant="ghost" onClick={() => setAdding(false)}>Cancel</Button><Button variant="primary" loading={busy} onClick={add}>Add</Button></>}>
        <div class="stack" style="gap:8px">
          {['id', 'jurisdiction', 'unit_code', 'body', 'name', 'url', 'language'].map((k) => <Field label={k}><input class="input" value={f[k]} onInput={set(k)} /></Field>)}
          <Field label="kind"><select class="input" value={f.kind} onChange={set('kind')}>{['official_gazette', 'government_site', 'regulator_site', 'parliament_record', 'eu_institution'].map((k) => <option value={k}>{k}</option>)}</select></Field>
          <Field label="search terms (comma-separated)"><input class="input" value={f.search_terms} onInput={set('search_terms')} /></Field>
          <label><input type="checkbox" checked={f.required} onChange={set('required')} /> Required</label>
        </div>
      </Dialog>
      <Confirm open={!!retire} title={`Retire ${retire}`} reason reasonMin={10} busy={busy} onClose={() => setRetire(null)} onConfirm={doRetire}><p>The place is no longer searched; its past searches stay.</p></Confirm>
    </section>
  );
}

function Responses() {
  const { data, loading } = useLoad('/state-duties/responses');
  if (loading && !data) return <div class="card"><Loading /></div>;
  return (
    <section class="card card__pad">
      <h2 class="nr-h">Government responses</h2>
      <p class="note">{data?.rule}</p>
      {!data?.responses?.length ? <Empty icon="inbox" title="No response yet" text="Requests about a duty or a delivery record arrive through the public corrections form." /> :
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Table"><table class="table"><thead><tr><th>Request</th><th>About</th><th>Organisation</th><th>Official address given</th><th>Current status</th><th>Request status</th></tr></thead>
          <tbody>{data.responses.map((r) => <tr><td><a href={`#/corrections/${r.id}`}>{r.id}</a><div class="muted" style="font-size:12px">{r.kind} · {fmtDateTime(r.created_at)}</div></td><td>{r.subject_type} {r.subject_id}<div class="muted" style="font-size:12px">{r.subject_title}</div></td>
            <td>{r.organisation ?? '—'}</td><td>{r.source_url ? <a href={r.source_url} target="_blank" rel="noopener">open</a> : '—'}</td><td>{r.current_status ? STATUS[r.current_status] : '—'}</td><td>{r.status}</td></tr>)}</tbody></table></div>}
    </section>
  );
}
