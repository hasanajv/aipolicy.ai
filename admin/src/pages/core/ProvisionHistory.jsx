// Databases → Law & Standards → Provision Matrix → History (S2; docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md §2.9).
// Package P4. Read from /admin/api/law-provisions/versions (admin/law-provisions-versions.ts):
//   * Text watch: the laws with signals, each signal with its evidence (hashes, change-detection ids, record fields), the
//     law's re-code task; "No text change" (reason required) or "Register new text version".
//   * Text versions: per law, its texts with their saved copies (sha256) and the answers per state; a new text version.
//   * Review queue: candidate answer versions by text and run, in four lanes (differs, carried forward, correction,
//     back-coding); carried-forward answers are approved together only after the five drawn at random have been opened.
//   * Diff: the published answer on the old text beside the candidate on the new one, value, recorded values, article and
//     quotation (word-level marks), and under each the cited article of the saved text with the quotation highlighted.
//   * The public history switch (Super Administrator).
// Approver names are shown here (internal); the public history shows basis and date only (decision D5). A person's
// approval only: the AI-check account has no session.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Pill, Dialog, Confirm, Field, Tabs, HowTo, toast, errText, fmtDateTime, hashQuery } from '../../ui.jsx';

const BASE = '/law-provisions/versions';
const CLASS = { answer_differs: ['The answer differs', 'bad'], recorded_values_differ: ['Recorded values differ', 'work'], same_answer_other_words: ['Same answer, other words', 'new'], unchanged: ['No change found', 'off'], not_comparable: ['Cannot be compared', 'off'] };
// Plain names for the four lanes (admin UX review, 2 Dec 2026); the API keys are unchanged.
const LANE = { differs: 'Answer changed', carried_forward: 'Unchanged, carried over', correction: 'Our corrections', back_coding: 'Earlier texts' };
const LANE_HELP = {
  differs: 'On the new text, the answer or its quotation is different from the published one. Read each one with "Compare" and approve or reject it.',
  carried_forward: 'The new text did not change these answers, so they were carried over by the program. Open the five drawn at random; then you can approve them all at once.',
  correction: 'aipolicy corrected its own reading of the same text. Approving publishes the correction with a public note in the corrections log.',
  back_coding: 'Answers coded for an earlier version of the law, to complete its history. They do not change what the matrix shows today.',
};
const KIND = { first_coding: 'First coding', text_change: 'New text', correction: 'Correction by aipolicy', codebook_change: 'Question redefined' };
const SIGNAL = { document_changed: 'The official page changed', file_hash_changed: 'The official text differs from our saved copy', record_changed: 'Law & Standards record changed', relationship_added: 'Relationship added', scheduled_change: 'Enacted change due', amendment_check_due: 'Amendment check due', manual: 'Noted by a person' };
const V = { present: 'ok', partial: 'work', absent: 'off', not_applicable: 'off', unclear: 'new' };

/** Word-level marks: words of `b` not in `a` are marked (no direction is implied: only "not in the other text"). */
function Words({ a, b }) {
  if (!b) return <span class="muted">—</span>;
  const other = new Set(String(a ?? '').toLowerCase().split(/\s+/));
  return <span>{String(b).split(/(\s+)/).map((w) => (/\s+/.test(w) || other.has(w.toLowerCase()) ? w : <mark>{w}</mark>))}</span>;
}
function InPlace({ ip, quote }) {
  if (!ip) return <p class="muted" style="font-size:12px">No saved text to read in place.</p>;
  if (!ip.spans?.length) return <p class="note">The cited article was not found in the saved text.</p>;
  return (
    <details><summary style="font-size:12px">Cited article in the saved text {ip.found === false ? <Pill tone="bad">quotation not found</Pill> : ip.found ? <Pill tone="ok">quotation found</Pill> : null}</summary>
      {ip.spans.map((s) => { const t = s.text, i = quote ? t.indexOf(quote) : -1; return (
        <pre style="white-space:pre-wrap; font-size:12px; max-height:240px; overflow:auto; background:#faf8f3; padding:8px">{i >= 0 ? <>{t.slice(0, i)}<mark>{t.slice(i, i + quote.length)}</mark>{t.slice(i + quote.length)}</> : t}</pre>); })}
    </details>
  );
}
const Ans = ({ v, other }) => !v ? <p class="muted">No answer</p> : (
  <div>
    <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center"><Pill tone={V[v.value]}>{v.value.replace('_', ' ')}</Pill>{v.state && <Pill tone={v.state === 'candidate' ? 'work' : 'ok'}>{v.state}</Pill>}{v.carried_forward && <span class="tag">carried forward</span>}{v.change_kind && <span class="tag">{KIND[v.change_kind]}</span>}</div>
    <div style="font-size:12px; margin-top:4px"><strong>Article:</strong> <Words a={other?.articles} b={v.articles} /></div>
    {v.quote && <blockquote style="font-size:13px; margin:6px 0"><Words a={other?.quote} b={v.quote} /></blockquote>}
    {Object.keys(v.structured ?? {}).length > 0 && <div style="font-size:12px"><strong>Recorded:</strong> {JSON.stringify(v.structured)}</div>}
    {v.note && <div class="muted" style="font-size:12px">{v.note}</div>}
    {v.approved_by_name && <div class="muted" style="font-size:11px">Approved by {v.approved_by_name} · {fmtDateTime(v.approved_at)} · {v.approval_basis}</div>}
  </div>);

function Watch({ data, reload }) {
  const [ask, setAsk] = useState(null), [busy, setBusy] = useState(false), [form, setForm] = useState({});
  const decide = async (body) => {
    setBusy(true);
    const r = await api('POST', `${BASE}/tasks/${ask.task.id}/decide`, body);
    setBusy(false);
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    toast(body.decision === 'no_text_change' ? 'Task closed: no text change' : `New text version registered: ${r.data.task.to_text_version_id}`); setAsk(null); reload();
  };
  const laws = data.laws.filter((l) => l.signals || l.open_task);
  return (
    <section class="card card__pad">
      <h2 class="nr-h">Laws whose text may have changed</h2>
      {!laws.length ? <Empty title="Nothing to re-read" text="The monthly check of the official texts found no change." /> : laws.map((l) => (
        <article style="border-top:1px solid var(--line,#e3ddd0); padding:12px 0">
          <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center"><strong>{l.short_name}</strong><span class="muted">{l.jurisdiction} · current text {l.current_text ?? 'none'}</span>
            {l.open_task ? <Pill tone="work">task {l.open_task.status.replace(/_/g, ' ')}</Pill> : <Pill tone="off">no open task</Pill>}</div>
          <ul style="margin:6px 0; font-size:13px">{data.signals.filter((s) => s.law_id === l.id).slice(0, 8).map((s) => <li><strong>{SIGNAL[s.kind] ?? s.kind}</strong> · {fmtDateTime(s.detected_at)} — {s.detail}
            <details><summary style="font-size:12px">Evidence</summary><pre style="white-space:pre-wrap; font-size:11px">{JSON.stringify(s.evidence, null, 1)}</pre></details></li>)}</ul>
          {l.open_task && l.open_task.status === 'open' && <div style="display:flex; gap:8px; flex-wrap:wrap">
            <Button onClick={() => setAsk({ task: l.open_task, kind: 'none' })} title="Close the task: only the page changed, not the law's words">The law's words did not change…</Button>
            <Button variant="primary" onClick={() => { setForm({ slug: '', stage: 'amended', text_form: 'official_consolidation', amending_act: '', source_url: '', language: 'en', official_ref: '', text_date: '' }); setAsk({ task: l.open_task, kind: 'new' }); }} title="The law was amended: record the new text so its answers can be re-read">Record a new text of the law…</Button></div>}
        </article>))}
      <Confirm open={ask?.kind === 'none'} title="No text change" reason reasonMin={5} reasonLabel="Why the text did not change (for example: only the page layout changed)" busy={busy}
        onConfirm={(reason) => decide({ decision: 'no_text_change', reason })} onClose={() => setAsk(null)}>The task is closed with your reason. The same page is not signalled again.</Confirm>
      <Dialog open={ask?.kind === 'new'} title="Record a new text of the law" onClose={() => setAsk(null)} footer={<><Button variant="ghost" onClick={() => setAsk(null)}>Cancel</Button><Button variant="primary" loading={busy} onClick={() => decide({ decision: 'new_text_version', text: { ...form, text_date: form.text_date || null, retrieved_at: new Date().toISOString() } })}>Record the text</Button></>}>
        {[['slug', 'Short name of this text', 'Lower-case letters, digits and hyphens, for example 2026-amended.'], ['official_ref', 'Official reference', 'As the official journal writes it.'], ['amending_act', 'Amending act', 'The law that changed it, if any.'],
          ['text_date', 'Date of the text', 'YYYY-MM-DD.'], ['source_url', 'Official address of the text', null], ['language', 'Language', 'For example en, de, fr.']]
          .map(([k, label, hint]) => <Field label={label} hint={hint}><input class="input" value={form[k]} onInput={(e) => setForm({ ...form, [k]: e.currentTarget.value })} /></Field>)}
        <Field label="Stage"><select class="input" value={form.stage} onChange={(e) => setForm({ ...form, stage: e.currentTarget.value })}>{['amended', 'adopted', 'draft'].map((x) => <option>{x}</option>)}</select></Field>
        <Field label="Text form"><select class="input" value={form.text_form} onChange={(e) => setForm({ ...form, text_form: e.currentTarget.value })}>{['official_journal', 'session_law_or_chaptered', 'code_as_published', 'official_consolidation', 'bill_print', 'gazette'].map((x) => <option>{x}</option>)}</select></Field>
        <p class="muted" style="font-size:12px">The saved text is added under "Text versions". The task then waits for coding.</p>
      </Dialog>
    </section>
  );
}

function Texts({ laws }) {
  const [law, setLaw] = useState(laws[0]?.id ?? '');
  const { data, loading } = useLoad(law ? `${BASE}/text-versions?law=${encodeURIComponent(law)}` : null);
  return (
    <section class="card card__pad">
      <Field label="Law"><select class="input" value={law} onChange={(e) => setLaw(e.currentTarget.value)}>{laws.map((l) => <option value={l.id}>{l.short_name}</option>)}</select></Field>
      {loading && !data ? <Loading /> : !data?.text_versions?.length ? <Empty title="No text version" /> : (
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Text versions"><table class="t">
          <thead><tr><th>Text version</th><th>Stage · form · standing</th><th>Dates</th><th>Saved texts</th><th>Answers</th><th>First release</th></tr></thead>
          <tbody>{data.text_versions.map((t) => (
            <tr><td><strong>{t.id}</strong>{t.is_current && <Pill tone="ok">current</Pill>}<div class="muted" style="font-size:12px">{t.official_ref}</div></td>
              <td style="font-size:12px">{t.stage} · {t.text_form ?? 'not recorded'} · {t.standing}{t.standing_reason ? ` (${t.standing_reason})` : ''}</td>
              <td style="font-size:12px">text {t.text_date ?? '—'}<br />from {t.effective_from ?? '—'} to {t.effective_to ?? '—'}{t.next_change_on && <><br />next change {t.next_change_on}</>}</td>
              <td style="font-size:11px">{t.files.map((f) => <div>{f.file_name} · {f.storage} · {f.sha256.slice(0, 12)}…</div>)}</td>
              <td style="font-size:12px">{Object.entries(t.answers).map(([k, v]) => `${k} ${v}`).join(' · ') || '—'}</td>
              <td>{t.first_release_open ? <Pill tone="work">open</Pill> : <Pill tone="off">closed</Pill>}</td></tr>))}</tbody>
        </table></div>)}
    </section>
  );
}

const plainKey = (k) => { const t = String(k ?? '').replace(/_/g, ' ').replace(/\bai\b/gi, 'AI'); return t.charAt(0).toUpperCase() + t.slice(1); };

function Queue({ onDiff, laws = [], keep }) {
  const { data, loading, reload } = useLoad(`${BASE}/queue`);
  // One lane per group, opening on the first lane that has something (admin UX review: a group with only earlier-text
  // answers used to open on an empty "Answer changed" lane).
  // The lanes and the sample answers already opened live on the page (`keep`): opening a sample switches to Compare,
  // which unmounts this list; kept here they were lost and "Approve all carried over" could never unlock (fixed 2 Dec 2026).
  const { lanes, setLanes, opened, setOpened } = keep;
  const [ask, setAsk] = useState(null), [busy, setBusy] = useState(false);
  if (loading && !data) return <div class="card"><Loading /></div>;
  if (!data?.groups?.length) return <div class="card"><Empty title="Nothing waits for review" /></div>;
  const decide = async (reason) => {
    setBusy(true);
    const r = await api('POST', `${BASE}/decide`, { ids: ask.ids, decision: ask.decision, reason, ...(ask.correction ? { correction: reason } : {}) });
    setBusy(false);
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    const n = r.data.done.length, verb = { approve: 'approved and published', reject: 'rejected', withdraw: 'withdrawn' }[ask.decision] ?? ask.decision;
    toast(`${n} answer${n === 1 ? '' : 's'} ${verb}${r.data.refused.length ? `; ${r.data.refused.length} not taken: ${r.data.refused[0].reason}` : ''}`, r.data.refused.length ? 'bad' : 'ok'); setAsk(null); reload();
  };
  return (
    <div class="stack">
      {data.groups.map((g) => {
        const gk = `${g.text_version_id}|${g.run_id ?? ''}`;
        const lane = lanes[gk] ?? Object.keys(LANE).find((l) => g.counts[l] > 0) ?? 'differs';
        const setLane = (l) => setLanes({ ...lanes, [gk]: l });
        const lawName = laws.find((l) => l.id === g.law_id)?.short_name ?? g.law_id;
        const items = g.items.filter((i) => i.lane === lane);
        const sampleRead = g.sample.every((id) => opened.has(id));
        return (
          <section class="card card__pad">
            <h2 class="nr-h">{lawName} <span class="muted" style="font-weight:500">· text “{String(g.text_version_id).split('@')[1] ?? g.text_version_id}”{g.run_id ? ` · from monthly update ${g.run_id}` : ''}</span></h2>
            <Tabs label="Kinds of change" tabs={Object.entries(LANE).map(([id, label]) => ({ id, label, count: g.counts[id] }))} value={lane} onChange={setLane} />
            <p class="muted" style="margin:0; font-size:13.5px">{LANE_HELP[lane]}</p>
            <div style="display:flex; gap:8px; margin:8px 0; flex-wrap:wrap"><Button onClick={() => onDiff(g.law_id, g.text_version_id)}>Compare old and new answers</Button>
              {lane === 'carried_forward' && items.length > 0 && <Button variant="primary" disabled={!sampleRead} title={sampleRead ? '' : 'Open the five answers drawn at random first'} onClick={() => setAsk({ ids: items.map((i) => i.id), decision: 'approve', title: `Approve the ${items.length} carried-over answers?` })}>Approve all {items.length} carried over{sampleRead ? '…' : ` (open the sample first: ${g.sample.filter((x) => opened.has(x)).length} of ${g.sample.length} read)`}</Button>}</div>
            {lane === 'carried_forward' && <p class="note">Five drawn at random (always the same five for this queue). Open each one: {g.sample.map((id) => <Button size="sm" variant={opened.has(id) ? 'ghost' : 'secondary'} title={opened.has(id) ? 'Opened' : 'Not opened yet'} onClick={() => { setOpened(new Set([...opened, id])); onDiff(g.law_id, g.text_version_id, g.items.find((i) => i.id === id)?.provision_key); }}>{opened.has(id) ? '✓ ' : ''}{plainKey(g.items.find((i) => i.id === id)?.provision_key)}</Button>)}</p>}
            {!items.length && <p class="muted" style="margin:4px 0 0">Nothing of this kind waits.</p>}
            {items.map((i) => (
              <article style="border-top:1px solid var(--line,#e3ddd0); padding:8px 0; display:flex; gap:12px; justify-content:space-between; flex-wrap:wrap">
                <div><strong>{plainKey(i.provision_key)}</strong> {i.class && <Pill tone={CLASS[i.class][1]}>{CLASS[i.class][0]}</Pill>} <Pill tone={V[i.value]}>{i.value.replace('_', ' ')}</Pill>
                  {i.change_reason && <div class="muted" style="font-size:12px">Reason: {i.change_reason}</div>}{i.quote_check === 'fail' && <Pill tone="bad">quotation check failed</Pill>}</div>
                <div style="display:flex; gap:6px"><Button size="sm" variant="primary" onClick={() => setAsk({ ids: [i.id], decision: 'approve', title: `Approve “${plainKey(i.provision_key)}”?`, correction: i.change_kind === 'correction' })}>Approve</Button>
                  <Button size="sm" onClick={() => setAsk({ ids: [i.id], decision: 'reject', title: `Reject “${plainKey(i.provision_key)}”?`, needReason: true })}>Reject…</Button></div>
              </article>))}
          </section>);
      })}
      <Confirm open={!!ask} title={ask?.title} busy={busy} reason={ask?.needReason || ask?.correction} reasonMin={ask?.needReason || ask?.correction ? 5 : 0}
        reasonLabel={ask?.correction ? 'Public summary of the correction (corrections log)' : 'Reason (kept with the version)'} onConfirm={decide} onClose={() => setAsk(null)}>
        {ask?.correction ? 'This will be published as a correction by aipolicy, with an entry in the public corrections log.' : ask?.decision === 'approve' ? (ask.ids.length > 1 ? `${ask.ids.length} answers are published under your name. The public history shows how and when each was approved, never a name.` : 'Published under your name. The public history shows how and when it was approved, never a name.') : 'The answer is rejected with your reason; nothing public changes.'}
      </Confirm>
    </div>
  );
}

function Diff({ law, to, focus, laws, setSel, onBack }) {
  const { data, loading } = useLoad(law ? `${BASE}/diff?law=${encodeURIComponent(law)}${to ? `&to=${encodeURIComponent(to)}` : ''}` : null);
  return (
    <section class="card card__pad">
      {onBack && <button type="button" class="crumb linkbtn" style="text-decoration:none" onClick={onBack}>‹ Back to the answers to review</button>}
      <div style="display:flex; gap:12px; flex-wrap:wrap">
        <Field label="Law"><select class="input" value={law} onChange={(e) => setSel({ law: e.currentTarget.value, to: '' })}>{laws.map((l) => <option value={l.id}>{l.short_name}</option>)}</select></Field>
        {data?.text_versions && <Field label="New text"><select class="input" value={data.to?.id} onChange={(e) => setSel({ law, to: e.currentTarget.value })}>{data.text_versions.map((t) => <option value={t.id}>{t.id} ({t.state})</option>)}</select></Field>}
      </div>
      {loading && !data ? <Loading /> : !data?.questions?.length ? <Empty title="Nothing to compare" /> : (
        <>
          <p class="muted">Left: the published answer on the earlier text ({data.from?.id ?? '—'}). Right: the answer on the new text ({data.to.id}). Words found in only one of the two are highlighted. The label says what differs, never which is better.</p>
          {data.text_problem && <p class="note">{data.text_problem}</p>}
          {data.questions.filter((q) => !focus || q.provision === focus).map((q) => (
            <article id={`d-${q.provision}`} style="border-top:1px solid var(--line,#e3ddd0); padding:10px 0">
              <div style="display:flex; gap:8px; align-items:center"><strong>{q.label}</strong><Pill tone={CLASS[q.class][1]}>{CLASS[q.class][0]}</Pill></div>
              <div class="grid" style="grid-template-columns:repeat(auto-fit, minmax(min(100%, 280px), 1fr)); gap:16px; margin-top:6px">
                <div><Ans v={q.from} other={q.to} /><InPlace ip={q.in_place_from} quote={q.from?.quote} /></div>
                <div><Ans v={q.to} other={q.from} /><InPlace ip={q.in_place} quote={q.to?.quote} /></div>
              </div>
            </article>))}
        </>)}
    </section>
  );
}

export default function ProvisionHistory() {
  const h = hashQuery();
  const { data, loading, reload } = useLoad(`${BASE}/signals`);
  const { data: qd } = useLoad(`${BASE}/queue`);
  const [tab, setTab] = useState(['watch', 'texts', 'queue', 'diff'].includes(h.get('tab')) ? h.get('tab') : 'watch');
  const [sel, setSel] = useState({ law: h.get('law') ?? '', to: h.get('to') ?? '', focus: '' });
  const [sw, setSw] = useState(false);
  const [lanes, setLanes] = useState({}), [opened, setOpened] = useState(new Set());
  if (loading && !data) return <div class="card"><Loading /></div>;
  if (!data?.laws) return <div class="card"><Empty title="Could not load the history screens" /></div>;
  const laws = data.laws;
  const openDiff = (law, to, focus = '') => { setSel({ law, to, focus }); setTab('diff'); };
  const doSwitch = async (on) => { const r = await api('PUT', `${BASE}/public-api-history`, { on }); setSw(false); if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad'); toast(`Public history ${on ? 'on' : 'off'}`); reload(); };
  return (
    <div class="stack">
      <PageHeader title="Provision Matrix: text versions and answer history" back={{ href: '#/provision-matrix', label: 'Provision Matrix' }}
        sub="Every published answer is kept, tied to the version of the law it was read on. A new text, a correction by aipolicy and a redefined question are kept apart. Nothing here is public until a person approves it."
        actions={<div class="row" style="gap:8px"><span>Public history: <Pill tone={data.public_history ? 'ok' : 'off'}>{data.public_history == null ? '—' : data.public_history ? 'On' : 'Off'}</Pill></span>
          {data.can?.switch && <Button size="sm" variant={data.public_history ? 'danger' : 'secondary'} onClick={() => setSw(data.public_history ? 'off' : 'on')}>{data.public_history ? 'Switch off…' : 'Switch on…'}</Button>}</div>} />
      <HowTo id="provision-history">
        <ul>
          <li><b>Law texts to re-read</b>: each month the official texts are checked. When one changed, say whether only the page changed or the law's words did.</li>
          <li><b>Answers to review</b>: the answers re-read on a new or corrected text. Approve publishes an answer under your name; Reject keeps it out with your reason.</li>
          <li><b>Compare</b> puts the published answer next to the new one, with the article and its quotation.</li>
        </ul>
      </HowTo>
      <Tabs label="Answer history" tabs={[{ id: 'watch', label: 'Law texts to re-read', count: laws.filter((l) => l.open_task).length || null }, { id: 'texts', label: 'Versions of each law' }, { id: 'queue', label: 'Answers to review', count: qd?.total || null }, { id: 'diff', label: 'Compare' }]} value={tab} onChange={setTab} />
      {tab === 'watch' && <Watch data={data} reload={reload} />}
      {tab === 'texts' && <Texts laws={laws} />}
      {tab === 'queue' && <Queue onDiff={openDiff} laws={laws} keep={{ lanes, setLanes, opened, setOpened }} />}
      {tab === 'diff' && <Diff law={sel.law || laws[0]?.id} to={sel.to} focus={sel.focus} laws={laws} setSel={(s) => setSel({ ...s, focus: '' })} onBack={() => setTab('queue')} />}
      <Confirm open={!!sw} title={`Switch the public history ${sw}?`} danger={sw === 'off'} confirmLabel={`Switch ${sw}`} onConfirm={() => doSwitch(sw === 'on')} onClose={() => setSw(false)}>
        {sw === 'on' ? 'Readers can see how each answer changed over time: in the public data at once, on the website at its next rebuild. Only approved answers are shown, with how and when they were approved, never a name.' : 'The history disappears from the public data at once and from the website at its next rebuild. Nothing is deleted; you can switch it on again.'}
      </Confirm>
    </div>
  );
}
