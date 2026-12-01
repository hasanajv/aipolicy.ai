// Databases → Law & Standards → Provision Matrix (AI Law Provision Matrix; docs/LAW-PROVISION-MATRIX.md). The codebook,
// the coded laws with their coverage, the cells awaiting a person's review, the cells flagged for re-check because the
// law's record changed, and the routine re-check list. One law opens its review screen: every cell with its article,
// quotation and note; approve, reject with a reason, correct, unpublish, confirm a re-check.
// Read from /admin/api/law-provisions. A cell is public only after a person approves it.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Pill, Dialog, Confirm, Field, Tabs, toast, errText, fmtDateTime } from '../../ui.jsx';

const VALUE_TONE = { present: 'ok', partial: 'work', absent: 'off', not_applicable: 'off', unclear: 'new' };
const STATE = { candidate: ['Awaiting review', 'work'], published: ['Published', 'ok'], rejected: ['Rejected', 'bad'], unpublished: ['Unpublished', 'off'] };
const n = (v) => Number(v ?? 0).toLocaleString('en-GB');

export default function ProvisionMatrix({ id }) {
  return id ? <LawReview id={id} /> : <Overview />;
}

function Overview() {
  const { data: s, loading, reload } = useLoad('/law-provisions');
  const [busy, setBusy] = useState('');
  const [sw, setSw] = useState(false);
  const [open, setOpen] = useState(null);
  if (loading && !s) return <div class="card"><Loading /></div>;
  if (!s?.totals) return <div class="card"><Empty title="Could not load the Provision Matrix" /></div>;
  const t = s.totals;
  const doImport = async () => {
    setBusy('import');
    const r = await api('POST', '/law-provisions/import');
    setBusy('');
    if (!r.ok) return toast(errText(r), 'bad');
    const d = r.data;
    toast(`${d.laws_added} law(s) and ${d.cells_added} cell(s) added as candidates${d.laws_skipped.length ? `; ${d.laws_skipped.length} law(s) skipped: no Law & Standards record` : ''}${d.cells_refused.length ? `; ${d.cells_refused.length} cell(s) refused` : ''}`);
    reload();
  };
  const doSwitch = async () => {
    setBusy('switch');
    const r = await api('PUT', '/law-provisions/public-api', { on: !s.public_api });
    setBusy(''); setSw(false);
    if (!r.ok) return toast(errText(r), 'bad');
    reload();
  };
  const themes = s.codebook.themes.map((th) => ({ ...th, provisions: s.codebook.provisions.filter((p) => p.theme === th.key) }));
  const tile = (label, value, tone, hint) => <div class="card card__pad" style="min-width:0"><div class="muted" style="font-size:12px">{label}</div><div style="font-size:26px; font-weight:700; line-height:1.2">{n(value)}</div>{hint && <div class="muted" style="font-size:12px">{hint}</div>}{tone && value > 0 ? <Pill tone={tone}>needs a person</Pill> : null}</div>;
  return (
    <div class="stack">
      <PageHeader title="Provision Matrix" sub="AI laws coded provision by provision from their official texts. Each cell attaches to a Law & Standards record; nothing is public until a person approves it. Information, not legal advice."
        actions={<>{s.can.import && <Button loading={busy === 'import'} onClick={doImport}>Load the coded release</Button>}{s.can.switch && <Button variant="ghost" onClick={() => setSw(true)}>{s.public_api ? 'Public API: on' : 'Public API: off'}</Button>}</>} />
      {/* S2 (package P4): the text versions and the history of the answers are their own screen (ProvisionHistory.jsx) */}
      <Tabs tabs={[{ id: 'laws', label: 'Laws and review' }, { id: 'history', label: 'Text versions and history' }]} value="laws" onChange={(id) => { if (id === 'history') location.hash = '#/provision-history'; }} />
      {s.sample && <p class="note">Sample data for the demo build: invented cells, not the coded release.</p>}
      {!s.public_api && <p class="note">The public API of the matrix is switched off: the public page shows "not published".</p>}
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr)); gap:12px">
        {tile('Laws coded', t.laws, null, `${n(t.provisions)} provisions each`)}
        {tile('Cells', t.cells, null, `${n(t.quoted)} with a quotation · ${n(t.expected - t.cells)} missing`)}
        {tile('Awaiting review', t.candidate, 'work')}
        {tile('Published', t.published)}
        {tile('Re-check: law record changed', t.recheck, 'new')}
        {tile('Routine re-check due', t.stale, 'work', `published more than ${s.stale_after_days} days ago`)}
      </div>

      <section class="card card__pad">
        <h2 class="nr-h">Laws and coverage</h2>
        {!s.laws.length ? <Empty icon="inbox" title="No law coded yet" text={s.can.import ? 'Use "Load the coded release" to add the first batch as candidates.' : 'An administrator loads the coded release.'} /> :
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Coded laws"><table class="t">
            <thead><tr><th>Law (Law & Standards record)</th><th>Text coded</th><th>Coded on</th><th>Published</th><th>Awaiting review</th><th>Rejected</th><th>Re-check</th><th>Missing</th><th></th></tr></thead>
            <tbody>{s.laws.map((l) => (
              <tr>
                <td><a href={`#/provision-matrix/${l.id}`}><strong>{l.short_name}</strong></a><div class="muted" style="font-size:12px">{l.title} · {l.jurisdiction}</div>
                  {l.scope_type === 'general_law_ai_relevant' ? <span class="tag" title="General law relevant to AI (scope_type general_law_ai_relevant): its figures are never compared with AI-specific laws without this label">General law</span> : <span class="muted" style="font-size:11px">AI-specific</span>}
                  {l.first_release_open ? <span class="tag" title="This law's first release is open: confirmed, unchanged cells may be approved on the AI check">First release open</span> : null}
                  {!l.record_public && <Pill tone="bad" title="The Law & Standards record is not public, so the law is hidden from the public matrix">record not public ({l.record_state})</Pill>}</td>
                <td style="max-width:280px; font-size:12px">{l.language.toUpperCase()} · {l.text_version}</td>
                <td>{l.coded_on}</td>
                <td>{n(l.cells.published)} / {n(l.expected)}</td>
                <td>{l.cells.candidate ? <Pill tone="work">{n(l.cells.candidate)}</Pill> : '0'}</td>
                <td>{n(l.cells.rejected)}</td>
                <td>{l.cells.recheck ? <Pill tone="new" title={l.recheck_reason ?? ''}>{n(l.cells.recheck)}</Pill> : '0'}{l.cells.stale ? <div class="muted" style="font-size:12px">{n(l.cells.stale)} routine</div> : null}</td>
                <td>{l.missing ? <Pill tone="bad">{n(l.missing)}</Pill> : '0'}</td>
                <td><a class="btn btn--secondary btn--sm" href={`#/provision-matrix/${l.id}`}>Review</a></td>
              </tr>))}</tbody>
          </table></div>}
        <p class="muted" style="font-size:12px; margin-top:10px">A re-check flag is set by the database when the law's record in Law & Standards changes (status, dates, official address, a linked amending act). It changes no value: a person reads the cell against the text again and confirms or corrects it.</p>
      </section>

      <ThresholdValues />

      <section class="card card__pad">
        <h2 class="nr-h">Codebook, version {s.codebook.version} <span class="muted" style="font-weight:400">· released {s.codebook.released_on} · {s.codebook.provisions.length} provisions</span></h2>
        <p class="muted" style="font-size:13px">{s.codebook.notes}</p>
        {s.codebook.problems.length > 0 && <p class="note">Codebook problems: {s.codebook.problems.join('; ')}</p>}
        <div class="table-wrap"><table class="t"><thead><tr><th>Value</th><th>Meaning</th></tr></thead>
          <tbody>{s.codebook.values.map((v) => <tr><td><Pill tone={VALUE_TONE[v.key]}>{v.label}</Pill></td><td>{v.definition}</td></tr>)}</tbody></table></div>
        {themes.map((th) => (
          <div style="margin-top:14px">
            <button type="button" class="btn btn--ghost btn--sm" aria-expanded={open === th.key} onClick={() => setOpen(open === th.key ? null : th.key)}>{open === th.key ? '▾' : '▸'} {th.label} ({th.provisions.length})</button>
            {open === th.key && <div class="table-wrap"><table class="t"><thead><tr><th>Provision</th><th>Question</th><th>Definition</th><th>Structured values</th></tr></thead>
              <tbody>{th.provisions.map((p) => <tr><td><strong>{p.label}</strong><div class="muted" style="font-size:12px"><code>{p.key}</code></div></td><td>{p.question}</td><td>{p.definition}</td><td>{(p.structured ?? []).map((f) => f.label).join(', ') || '—'}</td></tr>)}</tbody></table></div>}
          </div>))}
      </section>
      <Confirm open={sw} title={s.public_api ? 'Switch the public API of the matrix off' : 'Switch the public API of the matrix on'} danger={s.public_api} busy={busy === 'switch'} confirmLabel="Confirm" onConfirm={doSwitch} onClose={() => setSw(false)}>
        <p>{s.public_api ? 'Every public route of the matrix will answer "not published" and the public page will say so. Nothing is deleted.' : 'The approved cells become readable again through the public API and the public page.'}</p>
      </Confirm>
    </div>
  );
}

function CellEditor({ cell, provision, quoteMax, onClose, onSaved }) {
  const [f, setF] = useState({ value: cell.value, articles: cell.articles ?? '', quote: cell.quote ?? '', quote_language: cell.quote_language ?? 'en', quote_translation: cell.quote_translation ?? '', note: cell.note ?? '',
    structured: JSON.stringify(cell.structured ?? {}, null, 1), reason: '' });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.currentTarget.value });
  const save = async () => {
    let structured;
    try { structured = JSON.parse(f.structured || '{}'); } catch { return toast('The structured values are not valid JSON.', 'bad'); }
    setBusy(true);
    const r = await api('PUT', `/law-provisions/cells/${cell.id}`, { value: f.value, articles: f.articles, quote: f.quote, quote_language: f.quote ? f.quote_language : null, quote_translation: f.quote_translation, note: f.note, structured, reason: f.reason });
    setBusy(false);
    if (!r.ok) return toast(errText(r), 'bad');
    toast(r.data.changed ? 'Cell corrected' : 'Nothing changed');
    onSaved();
  };
  return (
    <Dialog open title={`Correct: ${provision?.label ?? cell.provision_key}`} onClose={onClose} wide
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={save}>Save correction</Button></>}>
      <div class="stack" style="gap:10px">
        <p class="muted" style="font-size:13px">{provision?.question} {provision?.definition}</p>
        <Field label="Value"><select value={f.value} onChange={set('value')}>{['present', 'partial', 'absent', 'not_applicable', 'unclear'].map((v) => <option value={v}>{v.replace('_', ' ')}</option>)}</select></Field>
        <Field label="Article or section" hint='Required for "present" and "partial".'><input value={f.articles} onInput={set('articles')} /></Field>
        <Field label="Exact quotation from the official text" hint={`${f.quote.length} / ${quoteMax} characters. Copy the words; do not paraphrase.`}><textarea rows={4} value={f.quote} onInput={set('quote')} /></Field>
        <div class="grid grid--2">
          <Field label="Language of the quotation"><input value={f.quote_language} onInput={set('quote_language')} maxLength={3} /></Field>
          <Field label="Working translation (if not English)" hint="Shown as a working translation, never as official."><textarea rows={2} value={f.quote_translation} onInput={set('quote_translation')} /></Field>
        </div>
        <Field label="Coder note" hint='Required for "absent", "not applicable" and "unclear": what was looked for and not found.'><textarea rows={3} value={f.note} onInput={set('note')} /></Field>
        <Field label="Structured values (JSON)" hint={`Fields of this provision: ${(provision?.structured ?? []).map((x) => x.key).join(', ') || 'none'}`}><textarea rows={4} style="font-family:monospace; font-size:12px" value={f.structured} onInput={set('structured')} /></Field>
        <Field label={cell.state === 'published' ? 'Why this correction (required; published in the corrections log)' : 'Why this correction (kept in the trail)'}><input value={f.reason} onInput={set('reason')} /></Field>
        {cell.state === 'published' && <p class="note">This will be published as a correction by aipolicy, with an entry in the corrections log.</p>}
      </div>
    </Dialog>
  );
}

function LawReview({ id }) {
  const { data: over } = useLoad('/law-provisions');
  const { data, loading, reload } = useLoad(`/law-provisions/laws/${id}`);
  const [tab, setTab] = useState('candidate');
  const [edit, setEdit] = useState(null);
  const [ask, setAsk] = useState(null);     // { ids, decision, title, reason }
  const [hist, setHist] = useState(null);
  const [busy, setBusy] = useState(false);
  if (loading && !data) return <div class="card"><Loading /></div>;
  if (!data?.law) return <div class="card"><Empty icon="search" title="No such law in the matrix" /></div>;
  const { law, cells } = data;
  const provisions = new Map((over?.codebook?.provisions ?? []).map((p) => [p.key, p]));
  const themes = over?.codebook?.themes ?? [];
  const count = (f) => cells.filter(f).length;
  const tabs = [
    { id: 'candidate', label: 'Awaiting review', count: count((c) => c.state === 'candidate') },
    { id: 'recheck', label: 'Re-check', count: count((c) => c.recheck) },
    { id: 'published', label: 'Published', count: count((c) => c.state === 'published') },
    { id: 'other', label: 'Rejected or unpublished', count: count((c) => c.state === 'rejected' || c.state === 'unpublished') },
    { id: 'all', label: 'All', count: cells.length },
  ];
  const shown = cells.filter((c) => tab === 'all' || (tab === 'recheck' ? c.recheck : tab === 'other' ? (c.state === 'rejected' || c.state === 'unpublished') : c.state === tab));
  const decide = async (reason) => {
    setBusy(true);
    const r = await api('POST', '/law-provisions/cells/decide', { ids: ask.ids, decision: ask.decision, reason });
    setBusy(false);
    if (!r.ok) return toast(errText(r), 'bad');
    toast(`${r.data.done} cell(s): ${ask.done}${r.data.skipped ? `; ${r.data.skipped} skipped` : ''}`);
    setAsk(null); reload();
  };
  const showHistory = async (c) => { const r = await api('GET', `/law-provisions/cells/${c.id}/history`); if (r.ok) setHist({ cell: c, rows: r.data.history }); else toast(errText(r), 'bad'); };
  const candidates = shown.filter((c) => c.state === 'candidate').map((c) => c.id);
  const flagged = shown.filter((c) => c.recheck).map((c) => c.id);
  return (
    <div class="stack">
      <PageHeader title={law.short_name} back={{ href: '#/provision-matrix', label: 'Provision Matrix' }}
        sub={`${law.title} · ${law.jurisdiction} · coded on ${law.coded_on} by ${law.coder}`}
        actions={<>{candidates.length > 1 && <Button variant="primary" onClick={() => setAsk({ ids: candidates, decision: 'approve', done: 'approved and published', title: `Approve the ${candidates.length} cells shown`, bulk: true })}>Approve the {candidates.length} shown</Button>}
          {tab === 'recheck' && flagged.length > 1 && <Button onClick={() => setAsk({ ids: flagged, decision: 'recheck_done', done: 're-check confirmed', title: `Confirm the re-check of ${flagged.length} cells`, bulk: true })}>Confirm re-check of the {flagged.length} shown</Button>}</>} />
      <section class="card card__pad">
        <dl class="kv">
          <div><dt>Scope type</dt><dd>{law.scope_type === 'general_law_ai_relevant' ? 'General law relevant to AI (general_law_ai_relevant)' : 'AI-specific law (ai_specific)'}</dd></div>
          <div><dt>First release</dt><dd>{law.first_release_open ? 'Open: confirmed, unchanged cells may be approved on the AI check' : 'Closed: every cell is approved by a person'}</dd></div>
          <div><dt>Text coded</dt><dd>{law.text_version}</dd></div>
          <div><dt>Language</dt><dd>{law.language.toUpperCase()}{law.language_note ? ` — ${law.language_note}` : ''}</dd></div>
          <div><dt>Official text</dt><dd><a href={law.source_url} target="_blank" rel="noopener noreferrer">{law.source_url}</a>{law.source_note ? <div class="muted" style="font-size:12px">{law.source_note}</div> : null}</dd></div>
          <div><dt>Law & Standards record</dt><dd>{law.title} · status: {law.status ?? 'not recorded'} · in force: {law.in_force_on ?? 'not recorded'} {!law.record_public && <Pill tone="bad">not public</Pill>}</dd></div>
        </dl>
        {law.recheck_reason && <p class="note"><strong>Re-check asked {fmtDateTime(law.recheck_at)}:</strong> {law.recheck_reason}</p>}
      </section>
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {!shown.length ? <div class="card"><Empty icon="inbox" title="Nothing here" /></div> : themes.map((th) => {
        const list = shown.filter((c) => provisions.get(c.provision_key)?.theme === th.key);
        if (!list.length) return null;
        return (
          <section class="card card__pad">
            <h2 class="nr-h">{th.label}</h2>
            {list.map((c) => { const p = provisions.get(c.provision_key); const [sl, st] = STATE[c.state]; return (
              <article style="border-top:1px solid var(--line, #e3ddd0); padding:12px 0">
                <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center">
                  <strong>{p?.label ?? c.provision_key}</strong>
                  <Pill tone={VALUE_TONE[c.value]}>{c.value.replace('_', ' ')}</Pill><Pill tone={st}>{sl}</Pill>
                  {c.recheck && <Pill tone="new" title={c.recheck_reason ?? ''}>re-check</Pill>}{c.stale && <Pill tone="work">routine re-check due</Pill>}
                  {c.second_pass === 'changed' && <Pill tone="info" title="The coder changed this cell on the second reading">changed on second pass</Pill>}
                  <span class="muted" style="font-size:12px">v{c.version}{c.articles ? ` · ${c.articles}` : ''}</span>
                </div>
                <p class="muted" style="font-size:12px; margin:4px 0">{p?.question}</p>
                {c.quote && <blockquote lang={c.quote_language ?? 'en'} style="margin:6px 0; padding:6px 12px; border-left:3px solid var(--ink, #161a22); font-size:14px">{c.quote}</blockquote>}
                {c.quote_translation && <p style="font-size:13px; margin:4px 0"><span class="muted">Working translation (not official): </span>{c.quote_translation}</p>}
                {Object.keys(c.structured ?? {}).length > 0 && <p style="font-size:12px; margin:4px 0"><span class="muted">Structured: </span><code>{JSON.stringify(c.structured)}</code></p>}
                {c.note && <p style="font-size:13px; margin:4px 0"><span class="muted">Note: </span>{c.note}</p>}
                {c.recheck && <p class="note" style="font-size:13px">{c.recheck_reason}</p>}
                {c.review_note && <p style="font-size:13px; margin:4px 0"><span class="muted">Review note: </span>{c.review_note}</p>}
                <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:8px">
                  {c.state === 'candidate' && <Button size="sm" variant="primary" onClick={() => setAsk({ ids: [c.id], decision: 'approve', done: 'approved and published', title: `Approve "${p?.label}"` })}>Approve</Button>}
                  {c.state === 'candidate' && <Button size="sm" onClick={() => setAsk({ ids: [c.id], decision: 'reject', done: 'rejected', title: `Reject "${p?.label}"`, reason: true, danger: true })}>Reject</Button>}
                  {c.recheck && <Button size="sm" onClick={() => setAsk({ ids: [c.id], decision: 'recheck_done', done: 're-check confirmed', title: `Confirm the re-check of "${p?.label}"` })}>Re-checked: still correct</Button>}
                  {(c.state === 'candidate' || c.state === 'published') && <Button size="sm" onClick={() => setEdit(c)}>Correct</Button>}
                  {c.state === 'published' && <Button size="sm" variant="ghost" onClick={() => setAsk({ ids: [c.id], decision: 'unpublish', done: 'unpublished', title: `Unpublish "${p?.label}"`, reason: true, danger: true })}>Unpublish</Button>}
                  {(c.state === 'rejected' || c.state === 'unpublished') && <Button size="sm" onClick={() => setAsk({ ids: [c.id], decision: 'reopen', done: 'reopened', title: `Reopen "${p?.label}"` })}>Reopen</Button>}
                  <a class="btn btn--ghost btn--sm" href={c.source_url} target="_blank" rel="noopener noreferrer">Official text</a>
                  <Button size="sm" variant="ghost" onClick={() => showHistory(c)}>History</Button>
                </div>
              </article>); })}
          </section>);
      })}
      {edit && <CellEditor cell={edit} provision={provisions.get(edit.provision_key)} quoteMax={over?.quote_max ?? 600} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
      <Confirm open={!!ask} title={ask?.title ?? ''} danger={ask?.danger} busy={busy} confirmLabel="Confirm" reason={!!ask?.reason} reasonMin={ask?.reason ? 3 : 0} onConfirm={decide} onClose={() => setAsk(null)}>
        {ask?.decision === 'approve' && <p>{ask.bulk ? 'You confirm that you read each of these cells against the official text.' : 'You confirm that you read this cell against the official text.'} Approved cells are published under your name in the trail.</p>}
        {ask?.decision === 'recheck_done' && <p>You confirm that you read {ask.bulk ? 'these cells' : 'this cell'} against the current official text and that {ask.bulk ? 'they still hold' : 'it still holds'}. To change a cell, use "Correct" first.</p>}
        {ask?.decision === 'reject' && <p>The cell stays out of the public matrix. Say what is wrong so the coder can fix it.</p>}
        {ask?.decision === 'unpublish' && <p>The cell is removed from the public matrix at once. Nothing is deleted.</p>}
        {ask?.decision === 'reopen' && <p>The cell goes back to "awaiting review".</p>}
      </Confirm>
      <Dialog open={!!hist} title={hist ? `History: ${provisions.get(hist.cell.provision_key)?.label ?? hist.cell.provision_key}` : ''} onClose={() => setHist(null)} wide>
        {hist && <div class="table-wrap"><table class="t"><thead><tr><th>When</th><th>Who</th><th>What</th><th>Fields</th><th>Note</th></tr></thead>
          <tbody>{hist.rows.map((h) => <tr><td>{fmtDateTime(h.at)}</td><td>{h.actor}{h.actor_kind === 'system' ? ' (system)' : ''}</td><td>{h.action.replace(/_/g, ' ')} · v{h.version}</td><td>{(h.fields ?? []).map((x) => x.field).join(', ') || '—'}</td><td>{h.note ?? '—'}</td></tr>)}</tbody></table></div>}
      </Dialog>
    </div>
  );
}

/** Threshold values of the provision "Threshold for the most capable models" (migration 355): moved here from the AI
 *  Geopolitics observatory by the dividing rule. A person approves each value once its instrument is a Law & Standards record;
 *  the observatory shows the published ones as a view. */
function ThresholdValues() {
  const { data, loading, reload } = useLoad('/law-provisions/thresholds');
  const [busy, setBusy] = useState(null);
  const [rej, setRej] = useState(null);
  const [why, setWhy] = useState('');
  const decide = async (ids, decision, reason) => {
    setBusy(ids.join(','));
    try { const r = await api('/law-provisions/thresholds/decide', { method: 'POST', body: { ids, decision, reason } });
      toast(r.refused?.length ? `Not done: ${r.refused.map((x) => x.reason).join('; ')}` : decision === 'approve' ? 'Published' : 'Done'); reload(); }
    catch (e) { toast(errText(e)); } finally { setBusy(null); }
  };
  if (loading && !data) return <Loading />;
  const items = data?.items ?? [];
  return (
    <section class="card card__pad">
      <h2 class="nr-h">Threshold values <span class="muted" style="font-weight:400">· provision "Threshold for the most capable models" · {n(items.length)}</span></h2>
      <p class="muted" style="font-size:13px">{data?.note} The AI Geopolitics observatory shows the published values as a view; nothing is kept there.</p>
      {!items.length ? <Empty>No threshold values yet.</Empty> : (
        <div class="table-wrap"><table class="t"><thead><tr><th>Threshold</th><th>Instrument</th><th>Article</th><th>Status</th><th>Check</th><th>State</th><th></th></tr></thead>
          <tbody>{items.map((v) => (
            <tr>
              <td><strong>{v.value_text}</strong><div class="muted" style="font-size:12px">{v.jurisdiction} · 10^{v.value_log10} · {v.unit}</div><div class="muted" style="font-size:12px">“{String(v.quote).slice(0, 180)}”</div></td>
              <td>{v.record_id ? <a href={`#/hub/records/${v.record_id}`}>{v.record_title}</a> : v.proposal_id ? <><a href={`#/hub/verify/${v.proposal_id}`}>Candidate</a> <Pill tone="work">{v.proposal_status}</Pill></> : '—'}</td>
              <td>{v.article}</td>
              <td>{v.status ?? '—'}{v.status_url && <div class="muted" style="font-size:12px"><a href={v.status_url} target="_blank" rel="noopener">source</a></div>}</td>
              <td style="font-size:12px">{Object.entries(v.verification ?? {}).map(([k, x]) => <div class="muted">{k}: {String(x)}</div>)}</td>
              <td><Pill tone={STATE[v.state]?.[1] ?? 'off'}>{STATE[v.state]?.[0] ?? v.state}</Pill></td>
              <td style="white-space:nowrap">{v.state !== 'published' && <Button size="sm" disabled={!v.record_id || busy} onClick={() => decide([v.id], 'approve')}>Approve</Button>}
                {v.state === 'candidate' && <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => { setRej(v); setWhy(''); }}>Reject</Button>}
                {v.state === 'published' && <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => { setRej({ ...v, unpublish: true }); setWhy(''); }}>Unpublish</Button>}</td>
            </tr>))}</tbody></table></div>)}
      <Dialog open={!!rej} title={rej?.unpublish ? 'Unpublish a threshold value' : 'Reject a threshold value'} onClose={() => setRej(null)}>
        <Field label="Reason (at least 3 characters)"><input value={why} onInput={(e) => setWhy(e.currentTarget.value)} /></Field>
        <Button disabled={why.trim().length < 3} onClick={() => { decide([rej.id], rej.unpublish ? 'unpublish' : 'reject', why.trim()); setRej(null); }}>Confirm</Button>
      </Dialog>
    </section>
  );
}
