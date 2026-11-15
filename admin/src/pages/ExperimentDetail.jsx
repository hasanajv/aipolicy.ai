import { useState, useEffect } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Button, Dialog, Field, Tabs, Icon, ExpPill, EXP_STATUS, ago, fmtDate, toast, errText, saveBlob } from '../ui.jsx';
import { Pager } from '../ui.jsx';

const TYPES = {
  single: { label: 'One choice', hint: 'Pick one option' },
  multi: { label: 'Several choices', hint: 'Tick all that apply' },
  scale: { label: 'Rating scale', hint: 'A number between two labelled ends' },
  text: { label: 'Short answer', hint: 'A few words' },
  longtext: { label: 'Long answer', hint: 'A paragraph' },
};
const slug = (s, fallback) => (s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 24) || fallback;
const unique = (base, taken) => { let x = base, i = 2; while (taken.has(x)) x = `${base.slice(0, 21)}_${i++}`; taken.add(x); return x; };

/** Gives every question and option a stable, readable column name for the data file. Safe while in draft (no data yet). */
function normalise(design) {
  const qids = new Set();
  return {
    conditions: design.conditions.map((c, i) => ({ ...c, id: c.id || 'abcdef'[i] })),
    questions: design.questions.map((q, i) => {
      const id = unique(/^[a-z0-9][a-z0-9_-]*$/.test(q.id || '') ? q.id : slug(q.prompt.split(/\s+/).slice(0, 3).join(' '), `q${i + 1}`), qids);
      const codes = new Set();
      const out = { ...q, id, help: q.help || '', conditions: q.conditions || [] };
      if (q.type === 'single' || q.type === 'multi') out.options = (q.options || []).filter((o) => o.label.trim()).map((o, j) => ({ code: unique(slug(o.label, `o${j + 1}`), codes), label: o.label.trim() }));
      else delete out.options;
      if (q.type === 'scale') out.scale = q.scale || { min: 1, max: 7, minLabel: '', maxLabel: '' }; else delete out.scale;
      if (q.type !== 'single' && q.type !== 'multi') out.randomize = false;
      return out;
    }),
  };
}

function QuestionCard({ q, i, total, versions, locked, onChange, onMove, onDelete }) {
  const set = (patch) => onChange({ ...q, ...patch });
  const opts = q.options || [];
  return (
    <div class="card card__pad stack" style="gap:12px">
      <div class="row" style="justify-content:space-between">
        <strong>Question {i + 1}</strong>
        {!locked && <div class="row" style="gap:4px">
          <button type="button" class="x" aria-label="Move up" disabled={i === 0} onClick={() => onMove(-1)}><Icon name="up" size={18} /></button>
          <button type="button" class="x" aria-label="Move down" disabled={i === total - 1} onClick={() => onMove(1)}><Icon name="down" size={18} /></button>
          <button type="button" class="x" aria-label="Delete question" onClick={onDelete}><Icon name="trash" size={18} /></button>
        </div>}
      </div>
      <div class="grid" style="grid-template-columns:minmax(0,2fr) minmax(0,1fr); gap:12px">
        <Field label="Question"><textarea class="textarea" style="min-height:60px" disabled={locked} value={q.prompt} onInput={(e) => set({ prompt: e.currentTarget.value })} /></Field>
        <Field label="Type"><select class="select" disabled={locked} value={q.type} onChange={(e) => {
          const type = e.currentTarget.value;
          set({ type, options: (type === 'single' || type === 'multi') ? (opts.length ? opts : [{ code: '', label: '' }, { code: '', label: '' }]) : undefined, scale: type === 'scale' ? (q.scale || { min: 1, max: 7, minLabel: '', maxLabel: '' }) : undefined });
        }}>{Object.entries(TYPES).map(([k, t]) => <option value={k}>{t.label}</option>)}</select></Field>
      </div>
      <Field label="Help text (optional)"><input class="input" disabled={locked} value={q.help || ''} onInput={(e) => set({ help: e.currentTarget.value })} /></Field>
      {(q.type === 'single' || q.type === 'multi') && (
        <div class="stack" style="gap:8px">
          <span style="font-size:13px; font-weight:600">Answer options</span>
          {opts.map((o, j) => (
            <div class="row" style="flex-wrap:nowrap">
              <input class="input" aria-label={`Option ${j + 1}`} disabled={locked} value={o.label} onInput={(e) => set({ options: opts.map((x, k) => (k === j ? { ...x, label: e.currentTarget.value } : x)) })} />
              {!locked && <button type="button" class="x" aria-label={`Remove option ${j + 1}`} disabled={opts.length <= 2} onClick={() => set({ options: opts.filter((_, k) => k !== j) })}><Icon name="x" size={16} /></button>}
            </div>
          ))}
          {!locked && opts.length < 15 && <div><Button size="sm" variant="ghost" onClick={() => set({ options: [...opts, { code: '', label: '' }] })}><Icon name="plus" size={15} />Add option</Button></div>}
          <label class="check"><input type="checkbox" disabled={locked} checked={!!q.randomize} onChange={(e) => set({ randomize: e.currentTarget.checked })} />Shuffle the order for each respondent (reduces order bias)</label>
        </div>
      )}
      {q.type === 'scale' && (
        <div class="grid grid--4" style="gap:10px">
          <Field label="From"><select class="select" disabled={locked} value={q.scale.min} onChange={(e) => set({ scale: { ...q.scale, min: Number(e.currentTarget.value) } })}><option value="0">0</option><option value="1">1</option></select></Field>
          <Field label="To"><select class="select" disabled={locked} value={q.scale.max} onChange={(e) => set({ scale: { ...q.scale, max: Number(e.currentTarget.value) } })}>{[3, 4, 5, 6, 7, 9, 10, 11].map((n) => <option value={n}>{n}</option>)}</select></Field>
          <Field label="Label at the low end"><input class="input" disabled={locked} value={q.scale.minLabel} onInput={(e) => set({ scale: { ...q.scale, minLabel: e.currentTarget.value } })} placeholder="e.g. Very unfair" /></Field>
          <Field label="Label at the high end"><input class="input" disabled={locked} value={q.scale.maxLabel} onInput={(e) => set({ scale: { ...q.scale, maxLabel: e.currentTarget.value } })} placeholder="e.g. Very fair" /></Field>
        </div>
      )}
      {(q.type === 'text' || q.type === 'longtext') && <div class="notice notice--warn"><Icon name="alert" size={16} />Free text can contain personal details. Ask only what you need, and remind people not to name themselves or others.</div>}
      <div class="row" style="gap:18px">
        <label class="check"><input type="checkbox" disabled={locked} checked={q.required !== false} onChange={(e) => set({ required: e.currentTarget.checked })} />Answer required</label>
        {versions.length > 1 && <div class="row" style="gap:10px"><span class="muted" style="font-size:13px">Shown in:</span>
          {versions.map((v) => {
            const all = !(q.conditions || []).length, on = all || q.conditions.includes(v.id);
            return <label class="check" style="align-items:center"><input type="checkbox" disabled={locked} checked={on} onChange={(e) => {
              let next = all ? versions.map((x) => x.id) : [...q.conditions];
              next = e.currentTarget.checked ? [...new Set([...next, v.id])] : next.filter((x) => x !== v.id);
              set({ conditions: next.length === versions.length ? [] : next });
            }} />{v.name}</label>;
          })}
        </div>}
      </div>
    </div>
  );
}

function Preview({ e, versionId }) {
  const v = e.design.conditions.find((c) => c.id === versionId) || e.design.conditions[0];
  const qs = e.design.questions.filter((q) => !(q.conditions || []).length || q.conditions.includes(v.id));
  return (
    <div class="card card__pad stack" style="max-width:680px; gap:18px">
      <div><div class="muted" style="font-size:12px; font-weight:700; letter-spacing:.1em; text-transform:uppercase">Experiment · about {e.minutes} min</div><h2 style="font-size:22px; margin-top:4px">{e.title}</h2><p class="muted" style="margin:6px 0 0">{e.summary || 'No description yet.'}</p></div>
      <div class="notice notice--info" style="white-space:pre-wrap"><Icon name="shield" size={16} /><span>{e.consent_text || 'No consent text yet.'}</span></div>
      {v.intro && <div class="story">{v.intro}</div>}
      {qs.map((q, i) => (
        <fieldset style="border:0; padding:0; margin:0" class="stack">
          <legend style="font-weight:600; margin-bottom:6px">{i + 1}. {q.prompt}{q.required !== false ? '' : <span class="muted" style="font-weight:400"> (optional)</span>}</legend>
          {q.help && <small class="muted">{q.help}</small>}
          {(q.type === 'single' || q.type === 'multi') && (q.options || []).map((o) => <label class="check"><input type={q.type === 'single' ? 'radio' : 'checkbox'} name={`pv-${q.id}`} />{o.label}</label>)}
          {q.type === 'scale' && <div class="row" style="gap:6px; flex-wrap:wrap; align-items:center"><span class="muted" style="font-size:12.5px">{q.scale.minLabel}</span>
            {Array.from({ length: q.scale.max - q.scale.min + 1 }, (_, k) => <label class="chip" style="padding:6px 11px"><input type="radio" name={`pv-${q.id}`} class="sr" />{q.scale.min + k}</label>)}
            <span class="muted" style="font-size:12.5px">{q.scale.maxLabel}</span></div>}
          {q.type === 'text' && <input class="input" aria-label={q.prompt} />}
          {q.type === 'longtext' && <textarea class="textarea" aria-label={q.prompt} />}
        </fieldset>
      ))}
      <div><Button variant="primary" disabled>Submit (preview)</Button></div>
    </div>
  );
}

function ResponseTable({ e }) {
  const [page, setPage] = useState(1);
  const { data, loading } = useLoad(`/experiments/${e.id}/responses?page=${page}`);
  if (loading && !data) return <div class="card"><Loading /></div>;
  if (!data?.total) return null;
  return (
    <div class="card">
      <div class="card__head"><h2>Responses ({data.total})</h2></div>
      <div class="table-wrap" tabIndex={0} role="region" aria-label="Responses — scroll sideways for more">
        <table class="t"><thead><tr><th>#</th><th>Version</th><th>Month</th>{data.questions.map((q) => <th title={q.prompt}>{q.id}</th>)}</tr></thead>
          <tbody>{data.items.map((r) => <tr><td>{r.n}</td><td>{r.version}</td><td>{r.month}</td>{data.questions.map((q) => <td style="max-width:280px">{r.answers[q.id] ?? <span class="muted">—</span>}</td>)}</tr>)}</tbody></table>
      </div>
      <Pager page={page} total={data.total} pageSize={data.pageSize} onPage={setPage} />
    </div>
  );
}

function Results({ e }) {
  const { data, loading } = useLoad(`/experiments/${e.id}/results`);
  const [busy, setBusy] = useState(false);
  if (loading && !data) return <div class="card"><Loading /></div>;
  if (!data) return null;
  const download = async (ext) => { setBusy(ext); const r = await api('GET', `/experiments/${e.id}/responses.${ext}`, undefined, { file: true }); setBusy(false); if (!r.ok) return toast(errText(r), 'bad'); saveBlob(r); };
  const name = Object.fromEntries(data.versions.map((v) => [v.id, v.name]));
  const pct = Math.min(100, Math.round((data.total / Math.max(1, data.target)) * 100));
  return (
    <div class="stack">
      <div class="grid grid--4">
        <div class="card card__pad stat"><strong>{data.total}</strong><span>responses ({pct}% of {data.target})</span></div>
        {data.versions.map((v) => <div class="card card__pad stat"><strong>{v.n}</strong><span>{v.name}</span></div>)}
      </div>
      <div class="row"><Button variant="primary" loading={busy === 'xlsx'} disabled={!data.total} onClick={() => download('xlsx')}><Icon name="download" size={16} />Download Excel workbook</Button>
        <Button loading={busy === 'csv'} disabled={!data.total} onClick={() => download('csv')}>CSV (codes only)</Button>
        <span class="muted" style="font-size:12.5px">Excel: responses with answer labels, summary per question and version, codebook, daily counts and the change log. Rows are shuffled; dates by month only. Every download is recorded.</span></div>
      {!data.total ? <div class="card card__pad muted">No responses yet. Results appear here as they arrive.</div> : data.questions.map((q, i) => (
        <section class="card">
          <div class="card__head"><h2 style="font-size:15px">{i + 1}. {q.prompt}</h2><span class="tag">{TYPES[q.type].label}</span></div>
          <div class="card__pad stack">
            {q.type === 'scale' && q.perVersion.filter((p) => p.mean != null).length >= 2 && (() => {
              const [a, b] = q.perVersion.filter((p) => p.mean != null);
              const diff = b.mean - a.mean;
              return <div class="notice notice--info"><Icon name="chart" size={16} /><span><strong>{name[b.version]}</strong> averages <strong>{Math.abs(diff).toFixed(2)} {diff < 0 ? 'lower' : diff > 0 ? 'higher' : 'the same'}</strong> than {name[a.version]}. Descriptive only — run the pre-registered test on the downloaded data before drawing conclusions.</span></div>;
            })()}
            {q.perVersion.map((pv) => (
              <div class="stack" style="gap:6px">
                {data.versions.length > 1 && <strong style="font-size:13px">{name[pv.version]} <span class="muted" style="font-weight:400">· {pv.answered} answered</span></strong>}
                {(q.type === 'single' || q.type === 'multi' || q.type === 'scale') && Object.entries(pv.counts).map(([code, n]) => {
                  const label = q.type === 'scale' ? code : q.options.find((o) => o.code === code)?.label ?? code;
                  const share = pv.answered ? Math.round((n / pv.answered) * 100) : 0;
                  return <div class="row" style="flex-wrap:nowrap; gap:10px; font-size:13px"><span style="width:38%; min-width:90px">{label}</span><div style="flex:1; height:12px; background:var(--paper-2); border-radius:4px; overflow:hidden"><div style={`height:100%; width:${share}%; background:var(--red-dark)`} /></div><span class="muted" style="width:70px; text-align:right; font-variant-numeric:tabular-nums">{n} · {share}%</span></div>;
                })}
                {q.type === 'scale' && pv.mean != null && <div class="muted" style="font-size:13px">Average <strong style="color:var(--ink)">{pv.mean.toFixed(2)}</strong>{pv.sd != null ? ` (SD ${pv.sd.toFixed(2)})` : ''} on {q.scale.min}–{q.scale.max}</div>}
                {(q.type === 'text' || q.type === 'longtext') && (pv.texts.length ? <ul style="margin:0; padding-left:18px">{pv.texts.slice(0, 20).map((t) => <li>{t}</li>)}</ul> : <span class="muted">No answers.</span>)}
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

export default function ExperimentDetail({ id, me }) {
  const { data: e, loading, reload } = useLoad(`/experiments/${id}`);
  const [tab, setTab] = useState('protocol');
  const [draft, setDraft] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState('');
  const [dialog, setDialog] = useState(null); // { action, title, text, needsNote }
  const [note, setNote] = useState('');
  const [missing, setMissing] = useState([]);
  const [pv, setPv] = useState('');

  useEffect(() => { if (e) { setDraft({ title: e.title, summary: e.summary, question: e.question, hypotheses: e.hypotheses, analysis_plan: e.analysis_plan, target_n: e.target_n, minutes: e.minutes, jurisdictions: e.jurisdictions, consent_text: e.consent_text, thanks_text: e.thanks_text, design: e.design }); setDirty(false); } }, [e]);
  useEffect(() => { const warn = (x) => { if (dirty) { x.preventDefault(); x.returnValue = ''; } }; addEventListener('beforeunload', warn); return () => removeEventListener('beforeunload', warn); }, [dirty]);

  if (loading && !e) return <div class="card"><Loading rows={8} /></div>;
  if (!e || !draft) return <div class="card card__pad">Experiment not found. <a href="#/experiments">Back</a></div>;
  const locked = e.status !== 'draft';
  const set = (patch) => { setDraft({ ...draft, ...patch }); setDirty(true); };
  const setDesign = (patch) => set({ design: { ...draft.design, ...patch } });

  const save = async () => {
    setBusy('save');
    const body = { ...draft, design: normalise(draft.design), target_n: Number(draft.target_n), minutes: Number(draft.minutes) };
    const r = await api('PUT', `/experiments/${e.id}`, body);
    setBusy('');
    if (!r.ok) return toast(r.data?.messages?.[0] ? `Check: ${r.data.messages[0]}` : errText(r), 'bad');
    toast('Saved'); setDirty(false); reload();
  };
  const step = async (action, body) => {
    if (dirty) { toast('Save your changes first', 'bad'); return; }
    setBusy(action);
    const r = await api('POST', `/experiments/${e.id}/${action}`, body);
    setBusy('');
    if (!r.ok) { if (r.data?.missing) { setMissing(r.data.missing); setTab('protocol'); } toast(errText(r), 'bad'); return false; }
    setMissing([]); setDialog(null); setNote('');
    toast({ submit: 'Sent for review', approve: 'Approved — protocol locked', return: 'Returned to draft', launch: 'Live now', pause: 'Paused', close: 'Closed' }[action] || 'Done');
    if (action === 'duplicate') { location.hash = `#/experiments/${r.data.id}`; return true; }
    reload(); return true;
  };
  const remove = async () => { const r = await api('DELETE', `/experiments/${e.id}`); if (!r.ok) return toast(errText(r), 'bad'); toast('Draft deleted'); location.hash = '#/experiments'; };

  const own = e.submitted_by === me.name;
  const actions = {
    draft: <><Button variant="primary" loading={busy === 'submit'} onClick={() => step('submit')}>Send for review <Icon name="go" size={16} /></Button><Button variant="ghost" onClick={() => setDialog({ action: 'delete', title: 'Delete this draft?', text: 'This can’t be undone.' })}>Delete</Button></>,
    review: own ? <span class="muted" style="font-size:13px">Waiting for someone else to review it.</span>
      : <><Button variant="primary" onClick={() => setDialog({ action: 'approve', title: 'Approve and lock the protocol?', text: 'You confirm you checked the research question, hypotheses, analysis plan, consent text and every question. After approval nothing in the protocol can be changed; a fingerprint of it is stored.' })}>Approve</Button>
        <Button onClick={() => setDialog({ action: 'return', title: 'Return with changes requested', text: 'Tell the author what to change. It goes back to draft.', needsNote: true })}>Request changes</Button></>,
    approved: <Button variant="primary" onClick={() => setDialog({ action: 'launch', title: 'Launch now?', text: 'The study opens to respondents on the website and in the app straight away.' })}>Launch</Button>,
    live: <><Button onClick={() => step('pause')}>Pause</Button><Button variant="danger" onClick={() => setDialog({ action: 'close', title: 'Close this study?', text: 'No new responses will be accepted. Results stay available. A closed study can’t be reopened — duplicate it for a new round.' })}>Close</Button></>,
    paused: <><Button variant="primary" onClick={() => step('launch')}>Resume</Button><Button variant="danger" onClick={() => setDialog({ action: 'close', title: 'Close this study?', text: 'No new responses will be accepted. Results stay available.' })}>Close</Button></>,
    closed: null,
  }[e.status];
  const totalResponses = Object.values(e.responsesByVersion || {}).reduce((a, b) => a + b, 0);

  return (
    <div class="stack" style="gap:18px">
      <PageHeader back={{ href: '#/experiments', label: 'All experiments' }} title={<span class="row" style="gap:12px">{e.title}<ExpPill s={e.status} /></span>}
        sub={<>{EXP_STATUS[e.status].help} {e.approved_by && <>Approved by {e.approved_by} on {fmtDate(e.approved_at)}.</>} {['live', 'paused', 'closed'].includes(e.status) && <>{totalResponses} responses so far.</>}</>}
        actions={<>{actions}<Button variant="ghost" loading={busy === 'duplicate'} onClick={() => step('duplicate')}>Duplicate</Button></>} />

      {locked && e.prereg_hash && <div class={`notice ${e.fingerprintOk ? 'notice--info' : 'notice--red'}`}><Icon name="lock" size={18} /><span>Pre-registered protocol, locked on {fmtDate(e.approved_at)}. Fingerprint <code class="kbd">{e.prereg_hash.slice(0, 16)}…</code>{e.fingerprintOk ? ' — matches.' : ' — does NOT match. Do not use these data; duplicate and re-approve.'} To change anything, duplicate the study.</span></div>}
      {locked && !e.prereg_hash && <div class="notice notice--warn"><Icon name="lock" size={18} />Locked while it is reviewed. If changes are needed, the reviewer returns it to draft.</div>}
      {missing.length > 0 && <div class="notice notice--red" role="alert"><Icon name="alert" size={18} /><span>Before it can be reviewed, add: {missing.join(' · ')}.</span></div>}

      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'protocol', label: 'Protocol' }, { id: 'questions', label: 'Questions', count: draft.design.questions.length }, { id: 'preview', label: 'Preview' }, { id: 'results', label: 'Results', count: totalResponses || null }, { id: 'history', label: 'History' }]} />

      {tab === 'protocol' && <div class="split">
        <section class="card"><div class="card__head"><h2>What respondents see</h2></div><div class="card__pad stack">
          <Field label="Title"><input class="input" disabled={locked} value={draft.title} onInput={(x) => set({ title: x.currentTarget.value })} /></Field>
          <Field label="Description" hint="One short paragraph: what it is about and how long it takes."><textarea class="textarea" disabled={locked} value={draft.summary} onInput={(x) => set({ summary: x.currentTarget.value })} /></Field>
          <Field label="Consent text" hint="Who runs it, that it is voluntary and anonymous, how answers are used, the minimum age."><textarea class="textarea" style="min-height:130px" disabled={locked} value={draft.consent_text} onInput={(x) => set({ consent_text: x.currentTarget.value })} /></Field>
          <Field label="Thank-you message"><input class="input" disabled={locked} value={draft.thanks_text} onInput={(x) => set({ thanks_text: x.currentTarget.value })} /></Field>
          <div class="grid grid--4" style="gap:12px">
            <Field label="Minutes to complete"><input class="input" type="number" min="1" max="60" disabled={locked} value={draft.minutes} onInput={(x) => set({ minutes: x.currentTarget.value })} /></Field>
            <Field label="Target responses"><input class="input" type="number" min="10" disabled={locked} value={draft.target_n} onInput={(x) => set({ target_n: x.currentTarget.value })} /></Field>
          </div>
          <Field label="Jurisdictions in scope" hint="Comma-separated, e.g. CH, DE, FR. Leave empty for everywhere."><input class="input" disabled={locked} value={(draft.jurisdictions || []).join(', ')} onInput={(x) => set({ jurisdictions: x.currentTarget.value.split(',').map((t) => t.trim()).filter(Boolean) })} /></Field>
        </div></section>
        <section class="card"><div class="card__head"><h2>Pre-registration</h2><span class="muted" style="font-size:12.5px">Team only</span></div><div class="card__pad stack">
          <p class="muted" style="margin:0; font-size:13px">Written before any data is collected and locked at approval — the “Method” step of our research process.</p>
          <Field label="Research question"><textarea class="textarea" style="min-height:70px" disabled={locked} value={draft.question} onInput={(x) => set({ question: x.currentTarget.value })} /></Field>
          <Field label="Hypotheses" hint="What you expect, stated so it can be shown wrong."><textarea class="textarea" disabled={locked} value={draft.hypotheses} onInput={(x) => set({ hypotheses: x.currentTarget.value })} /></Field>
          <Field label="Analysis plan" hint="Which comparison, which test, what counts as a result, how you handle exclusions."><textarea class="textarea" style="min-height:120px" disabled={locked} value={draft.analysis_plan} onInput={(x) => set({ analysis_plan: x.currentTarget.value })} /></Field>
        </div></section>
      </div>}

      {tab === 'questions' && <div class="stack">
        <section class="card"><div class="card__head"><h2>Versions</h2><span class="muted" style="font-size:12.5px">Each respondent is randomly given one — the numbers stay balanced</span></div><div class="card__pad stack">
          {draft.design.conditions.map((v, i) => (
            <div class="stack" style="gap:8px; padding-bottom:12px; border-bottom:1px solid var(--rule-2)">
              <div class="row" style="flex-wrap:nowrap"><Field label={`Version ${i + 1} name`}><input class="input" disabled={locked} value={v.name} onInput={(x) => setDesign({ conditions: draft.design.conditions.map((c, k) => (k === i ? { ...c, name: x.currentTarget.value } : c)) })} /></Field>
                {!locked && draft.design.conditions.length > 1 && <button type="button" class="x" style="margin-top:22px" aria-label={`Remove version ${i + 1}`} onClick={() => setDesign({ conditions: draft.design.conditions.filter((_, k) => k !== i), questions: draft.design.questions.map((q) => ({ ...q, conditions: (q.conditions || []).filter((c) => c !== v.id) })) })}><Icon name="trash" size={18} /></button>}</div>
              <Field label="What this version shows first (optional)" hint="For a scenario experiment: the scenario. Keep versions identical except for the detail you test."><textarea class="textarea" disabled={locked} value={v.intro} onInput={(x) => setDesign({ conditions: draft.design.conditions.map((c, k) => (k === i ? { ...c, intro: x.currentTarget.value } : c)) })} /></Field>
            </div>
          ))}
          {!locked && draft.design.conditions.length < 6 && <div><Button size="sm" onClick={() => { const ids = draft.design.conditions.map((c) => c.id); const id = 'abcdef'.split('').find((l) => !ids.includes(l)); setDesign({ conditions: [...draft.design.conditions, { id, name: `Version ${String.fromCharCode(64 + draft.design.conditions.length + 1)}`, intro: '' }] }); }}><Icon name="plus" size={15} />Add a version</Button></div>}
        </div></section>
        {draft.design.questions.map((q, i) => <QuestionCard q={q} i={i} total={draft.design.questions.length} versions={draft.design.conditions} locked={locked}
          onChange={(nq) => setDesign({ questions: draft.design.questions.map((x, k) => (k === i ? nq : x)) })}
          onMove={(d) => { const qs = draft.design.questions.slice(); [qs[i], qs[i + d]] = [qs[i + d], qs[i]]; setDesign({ questions: qs }); }}
          onDelete={() => setDesign({ questions: draft.design.questions.filter((_, k) => k !== i) })} />)}
        {!locked && <div class="card card__pad row" style="gap:8px"><span class="muted" style="font-size:13px; margin-right:6px">Add a question:</span>
          {Object.entries(TYPES).map(([k, t]) => <Button size="sm" title={t.hint} onClick={() => setDesign({ questions: [...draft.design.questions, { id: '', type: k, prompt: '', help: '', required: true, conditions: [], randomize: false, ...(k === 'single' || k === 'multi' ? { options: [{ code: '', label: '' }, { code: '', label: '' }] } : {}), ...(k === 'scale' ? { scale: { min: 1, max: 7, minLabel: '', maxLabel: '' } } : {}) }] })}><Icon name="plus" size={14} />{t.label}</Button>)}
        </div>}
      </div>}

      {tab === 'preview' && <div class="stack">
        {draft.design.conditions.length > 1 && <div class="chips" role="group" aria-label="Preview version">{draft.design.conditions.map((v) => <button type="button" class="chip" aria-pressed={(pv || draft.design.conditions[0].id) === v.id} onClick={() => setPv(v.id)}>{v.name}</button>)}</div>}
        <Preview e={{ ...e, ...draft }} versionId={pv || draft.design.conditions[0].id} />
      </div>}

      {tab === 'results' && <><Results e={e} /><div style="margin-top:16px"><ResponseTable e={e} /></div></>}

      {tab === 'history' && <section class="card"><ul class="activity">{e.events.map((x) => <li style="flex-direction:column; gap:2px"><span><strong>{x.actor}</strong> · {({ created: 'created it', submit: 'sent it for review', return: 'requested changes', approve: 'approved it (protocol locked)', launch: 'launched it', pause: 'paused it', close: 'closed it' })[x.action] || x.action}</span>{x.note && <span class="muted">“{x.note}”</span>}<time class="muted" style="margin:0; font-size:12px">{ago(x.at)}</time></li>)}</ul></section>}

      {!locked && dirty && <div style="position:sticky; bottom:16px; z-index:20" class="card card__pad row"><Icon name="info" size={18} /><span>You have unsaved changes.</span><span class="spacer" /><Button variant="ghost" onClick={() => { setDirty(false); reload(); }}>Discard</Button><Button variant="primary" loading={busy === 'save'} onClick={save}>Save changes</Button></div>}

      <Dialog open={!!dialog} onClose={() => { setDialog(null); setNote(''); }} title={dialog?.title}
        footer={dialog && <><Button variant="ghost" onClick={() => setDialog(null)}>Cancel</Button>
          <Button variant={dialog.action === 'close' || dialog.action === 'delete' ? 'red' : 'primary'} loading={!!busy} onClick={() => (dialog.action === 'delete' ? remove() : step(dialog.action, dialog.needsNote || note ? { note } : undefined))}>
            {{ approve: 'Approve and lock', return: 'Return to draft', launch: 'Launch', close: 'Close study', delete: 'Delete' }[dialog.action]}</Button></>}>
        {dialog && <><p style="margin:0">{dialog.text}</p>
          {(dialog.needsNote || dialog.action === 'approve') && <Field label={dialog.needsNote ? 'What should change?' : 'Comment (optional)'}><textarea class="textarea" value={note} onInput={(x) => setNote(x.currentTarget.value)} /></Field>}</>}
      </Dialog>
    </div>
  );
}
