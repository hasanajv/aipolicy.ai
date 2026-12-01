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
import { api, useLoad, PageHeader, Loading, Empty, Button, Pill, Dialog, Confirm, Field, Tabs, toast, errText, fmtDateTime, hashQuery } from '../../ui.jsx';

const BASE = '/law-provisions/versions';
const CLASS = { answer_differs: ['The answer differs', 'bad'], recorded_values_differ: ['Recorded values differ', 'work'], same_answer_other_words: ['Same answer, other words', 'new'], unchanged: ['No change found', 'off'], not_comparable: ['Cannot be compared', 'off'] };
const LANE = { differs: 'Differs', carried_forward: 'Carried forward', correction: 'Correction', back_coding: 'Back-coding' };
const KIND = { first_coding: 'First coding', text_change: 'New text', correction: 'Correction by aipolicy', codebook_change: 'Question redefined' };
const SIGNAL = { document_changed: 'Document changed (change detection)', file_hash_changed: 'Official text differs from the saved copy', record_changed: 'Law & Standards record changed', relationship_added: 'Relationship added', scheduled_change: 'Enacted change due', amendment_check_due: 'Amendment check due', manual: 'Noted by a person' };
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
      <h2 class="nr-h">Laws with signals</h2>
      {!laws.length ? <Empty title="No signal" text="The monthly text watch found nothing to read again." /> : laws.map((l) => (
        <article style="border-top:1px solid var(--line,#e3ddd0); padding:12px 0">
          <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center"><strong>{l.short_name}</strong><span class="muted">{l.jurisdiction} · current text {l.current_text ?? 'none'}</span>
            {l.open_task ? <Pill tone="work">task {l.open_task.status.replace(/_/g, ' ')}</Pill> : <Pill tone="off">no open task</Pill>}</div>
          <ul style="margin:6px 0; font-size:13px">{data.signals.filter((s) => s.law_id === l.id).slice(0, 8).map((s) => <li><strong>{SIGNAL[s.kind] ?? s.kind}</strong> · {fmtDateTime(s.detected_at)} — {s.detail}
            <details><summary style="font-size:12px">Evidence</summary><pre style="white-space:pre-wrap; font-size:11px">{JSON.stringify(s.evidence, null, 1)}</pre></details></li>)}</ul>
          {l.open_task && l.open_task.status === 'open' && <div style="display:flex; gap:8px">
            <Button onClick={() => setAsk({ task: l.open_task, kind: 'none' })}>No text change…</Button>
            <Button variant="primary" onClick={() => { setForm({ slug: '', stage: 'amended', text_form: 'official_consolidation', amending_act: '', source_url: '', language: 'en', official_ref: '', text_date: '' }); setAsk({ task: l.open_task, kind: 'new' }); }}>Register new text version…</Button></div>}
        </article>))}
      <Confirm open={ask?.kind === 'none'} title="No text change" reason reasonMin={5} reasonLabel="Why the text did not change (for example: only the page layout changed)" busy={busy}
        onConfirm={(reason) => decide({ decision: 'no_text_change', reason })} onClose={() => setAsk(null)}>The task is closed with your reason. The same page is not signalled again.</Confirm>
      <Dialog open={ask?.kind === 'new'} title="Register a new text version" onClose={() => setAsk(null)} footer={<Button variant="primary" loading={busy} onClick={() => decide({ decision: 'new_text_version', text: { ...form, text_date: form.text_date || null, retrieved_at: new Date().toISOString() } })}>Register</Button>}>
        {['slug', 'official_ref', 'amending_act', 'text_date', 'source_url', 'language'].map((k) => <Field label={k.replace(/_/g, ' ')}><input class="input" value={form[k]} onInput={(e) => setForm({ ...form, [k]: e.currentTarget.value })} /></Field>)}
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

function Queue({ onDiff }) {
  const { data, loading, reload } = useLoad(`${BASE}/queue`);
  const [lane, setLane] = useState('differs'), [opened, setOpened] = useState(new Set()), [ask, setAsk] = useState(null), [busy, setBusy] = useState(false);
  if (loading && !data) return <div class="card"><Loading /></div>;
  if (!data?.groups?.length) return <div class="card"><Empty title="Nothing waits for review" /></div>;
  const decide = async (reason) => {
    setBusy(true);
    const r = await api('POST', `${BASE}/decide`, { ids: ask.ids, decision: ask.decision, reason, ...(ask.correction ? { correction: reason } : {}) });
    setBusy(false);
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    toast(`${r.data.done.length} answer version(s): ${ask.decision}${r.data.refused.length ? `; ${r.data.refused.length} refused: ${r.data.refused[0].reason}` : ''}`); setAsk(null); reload();
  };
  return (
    <div class="stack">
      {data.groups.map((g) => {
        const items = g.items.filter((i) => i.lane === lane);
        const sampleRead = g.sample.every((id) => opened.has(id));
        return (
          <section class="card card__pad">
            <h2 class="nr-h">{g.text_version_id}{g.run_id ? ` · monthly update ${g.run_id}` : ''}{g.task_id ? ` · task ${g.task_id}` : ''}</h2>
            <Tabs tabs={Object.entries(LANE).map(([id, label]) => ({ id, label, count: g.counts[id] }))} value={lane} onChange={setLane} />
            <div style="display:flex; gap:8px; margin:8px 0"><Button onClick={() => onDiff(g.law_id, g.text_version_id)}>Open the diff view</Button>
              {lane === 'carried_forward' && items.length > 0 && <Button variant="primary" disabled={!sampleRead} title={sampleRead ? '' : 'Open the five answers drawn at random first'} onClick={() => setAsk({ ids: items.map((i) => i.id), decision: 'approve', title: `Approve the ${items.length} carried-forward answers` })}>Approve all carried forward{sampleRead ? '' : ` (read the sample: ${g.sample.filter((x) => opened.has(x)).length}/${g.sample.length})`}</Button>}</div>
            {lane === 'carried_forward' && <p class="note">Sample drawn at random (the same five for this queue): {g.sample.map((id) => <Button size="sm" variant={opened.has(id) ? 'ghost' : 'secondary'} onClick={() => { setOpened(new Set([...opened, id])); onDiff(g.law_id, g.text_version_id, g.items.find((i) => i.id === id)?.provision_key); }}>{g.items.find((i) => i.id === id)?.provision_key}</Button>)}</p>}
            {items.map((i) => (
              <article style="border-top:1px solid var(--line,#e3ddd0); padding:8px 0; display:flex; gap:12px; justify-content:space-between; flex-wrap:wrap">
                <div><strong>{i.provision_key}</strong> {i.class && <Pill tone={CLASS[i.class][1]}>{CLASS[i.class][0]}</Pill>} <Pill tone={V[i.value]}>{i.value.replace('_', ' ')}</Pill>
                  {i.change_reason && <div class="muted" style="font-size:12px">Reason: {i.change_reason}</div>}{i.quote_check === 'fail' && <Pill tone="bad">quotation check failed</Pill>}</div>
                <div style="display:flex; gap:6px"><Button size="sm" variant="primary" onClick={() => setAsk({ ids: [i.id], decision: 'approve', title: `Approve ${i.provision_key}`, correction: i.change_kind === 'correction' })}>Approve</Button>
                  <Button size="sm" onClick={() => setAsk({ ids: [i.id], decision: 'reject', title: `Reject ${i.provision_key}`, needReason: true })}>Reject…</Button></div>
              </article>))}
          </section>);
      })}
      <Confirm open={!!ask} title={ask?.title} busy={busy} reason={ask?.needReason || ask?.correction} reasonMin={ask?.needReason || ask?.correction ? 5 : 0}
        reasonLabel={ask?.correction ? 'Public summary of the correction (corrections log)' : 'Reason (kept with the version)'} onConfirm={decide} onClose={() => setAsk(null)}>
        {ask?.correction ? 'This will be published as a correction by aipolicy, with an entry in the corrections log.' : ask?.decision === 'approve' ? 'Published under your name (the public history shows the basis and the date only).' : 'The version is rejected with your reason; nothing public changes.'}
      </Confirm>
    </div>
  );
}

function Diff({ law, to, focus, laws, setSel }) {
  const { data, loading } = useLoad(law ? `${BASE}/diff?law=${encodeURIComponent(law)}${to ? `&to=${encodeURIComponent(to)}` : ''}` : null);
  return (
    <section class="card card__pad">
      <div style="display:flex; gap:12px; flex-wrap:wrap">
        <Field label="Law"><select class="input" value={law} onChange={(e) => setSel({ law: e.currentTarget.value, to: '' })}>{laws.map((l) => <option value={l.id}>{l.short_name}</option>)}</select></Field>
        {data?.text_versions && <Field label="New text"><select class="input" value={data.to?.id} onChange={(e) => setSel({ law, to: e.currentTarget.value })}>{data.text_versions.map((t) => <option value={t.id}>{t.id} ({t.state})</option>)}</select></Field>}
      </div>
      {loading && !data ? <Loading /> : !data?.questions?.length ? <Empty title="Nothing to compare" /> : (
        <>
          <p class="muted">Left: the published answer on {data.from?.id ?? '—'}. Right: {data.to.id}. Classes name what differs; none says which way.</p>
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
  const [tab, setTab] = useState(h.get('tab') ?? 'watch');
  const [sel, setSel] = useState({ law: h.get('law') ?? '', to: h.get('to') ?? '', focus: '' });
  const [sw, setSw] = useState(false);
  if (loading && !data) return <div class="card"><Loading /></div>;
  if (!data?.laws) return <div class="card"><Empty title="Could not load the history screens" /></div>;
  const laws = data.laws;
  const openDiff = (law, to, focus = '') => { setSel({ law, to, focus }); setTab('diff'); };
  const doSwitch = async (on) => { const r = await api('PUT', `${BASE}/public-api-history`, { on }); setSw(false); if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad'); toast(`Public history ${on ? 'on' : 'off'}`); reload(); };
  return (
    <div class="stack">
      <PageHeader title="Provision Matrix: text versions and answer history" back={{ href: '#/provision-matrix', label: 'Provision Matrix' }}
        sub="Every published state of an answer is kept, tied to the text it was coded on. A new text, a correction by aipolicy and a redefined question are kept apart. Nothing here is public until a person approves it."
        actions={data.can?.switch && <><Button variant="ghost" onClick={() => setSw('on')}>Public history: switch on</Button><Button variant="ghost" onClick={() => setSw('off')}>switch off</Button></>} />
      <Tabs tabs={[{ id: 'watch', label: 'Text watch', count: laws.filter((l) => l.open_task).length }, { id: 'texts', label: 'Text versions' }, { id: 'queue', label: 'Review queue' }, { id: 'diff', label: 'Diff' }]} value={tab} onChange={setTab} />
      {tab === 'watch' && <Watch data={data} reload={reload} />}
      {tab === 'texts' && <Texts laws={laws} />}
      {tab === 'queue' && <Queue onDiff={openDiff} />}
      {tab === 'diff' && <Diff law={sel.law || laws[0]?.id} to={sel.to} focus={sel.focus} laws={laws} setSel={(s) => setSel({ ...s, focus: '' })} />}
      <Confirm open={!!sw} title={`Switch the public history ${sw}`} onConfirm={() => doSwitch(sw === 'on')} onClose={() => setSw(false)}>
        {sw === 'on' ? 'The history routes of the public API answer, and the next site build shows the history (after npm run provisions:history-site-switch).' : 'Every history route answers 404 again; the next site build hides the history.'}
      </Confirm>
    </div>
  );
}
