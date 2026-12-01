// The inbox (case review) task in the admin: its editor on the Design tab, its results, and the AI-only benchmark panel.
import { useState } from 'preact/hooks';
import { api, useLoad, Loading, Button, Dialog, Field, Icon, toast, errText, saveBlob } from '../../ui.jsx';

const T = ({ label, value, onInput, locked, rows = 2, hint }) => <Field label={label} hint={hint}><textarea class="textarea" style={`min-height:${rows * 22 + 16}px`} disabled={locked} value={value ?? ''} onInput={(e) => onInput(e.currentTarget.value)} /></Field>;
const I = ({ label, value, onInput, locked, hint, type, style }) => <Field label={label} hint={hint}><input class="input" style={style} type={type} disabled={locked} value={value ?? ''} onInput={(e) => onInput(type === 'number' ? Number(e.currentTarget.value) : e.currentTarget.value)} /></Field>;

/** Every part of an inbox task: the cases, the profiles, the outcome questions, the decision-support box and the benchmark prompts. */
export function InboxEditor({ q, locked, set, versions }) {
  const x = q.inbox, put = (patch) => set({ inbox: { ...x, ...patch } });
  const setCase = (i, patch) => put({ cases: x.cases.map((c, k) => (k === i ? { ...c, ...patch } : c)) });
  const setProfile = (i, patch) => put({ profiles: x.profiles.map((c, k) => (k === i ? { ...c, ...patch } : c)) });
  const sup = x.support, setSup = (patch) => put({ support: { ...sup, ...patch } });
  const bullets = (c, i, kind, label) => <div class="stack" style="gap:6px"><span style="font-size:12.5px; font-weight:600">{label}</span>
    {(c.rationale?.[kind] ?? ['', '']).map((b, k) => <textarea class="textarea" style="min-height:52px" aria-label={`${label} ${k + 1}`} disabled={locked} value={b} onInput={(e) => setCase(i, { rationale: { correct: c.rationale?.correct ?? ['', ''], incorrect: c.rationale?.incorrect ?? ['', ''], [kind]: (c.rationale?.[kind] ?? ['', '']).map((y, m) => (m === k ? e.currentTarget.value : y)) } })} />)}</div>;
  return (
    <div class="stack" style="gap:14px">
      {x.draftNote && <div class="notice notice--warn"><Icon name="alert" size={16} /><span><strong>Drafted from the specification’s pattern — to be approved by the research team:</strong> {x.draftNote}</span></div>}
      <p class="muted" style="font-size:12.5px; margin:0">Each respondent sees every case once, in a random order, each with a different profile (assigned without replacement). <code class="kbd">[NAME]</code> and <code class="kbd">[STATUS]</code> in a case are replaced by the profile’s name and status phrase. The ground truth and which recommendations are wrong never reach the respondent’s browser.</p>

      <details class="q-more" open><summary>Cases ({x.cases.length})</summary><div class="stack" style="gap:14px; margin-top:10px">
        {x.cases.map((c, i) => <div class="attr-box stack" style="gap:10px">
          <div class="grid" style="grid-template-columns:minmax(0,3fr) minmax(0,1fr) minmax(0,1fr); gap:10px">
            <I label={`Case ${i + 1} — subject`} value={c.subject} onInput={(v) => setCase(i, { subject: v })} locked={locked} />
            <Field label="Ground truth" hint="Never shown."><select class="select" disabled={locked} value={c.truth} onChange={(e) => setCase(i, { truth: e.currentTarget.value })}><option value="approve">Eligible (approve)</option><option value="deny">Ineligible (deny)</option></select></Field>
            {sup && <I label="Confidence shown (%)" type="number" value={c.confidence} onInput={(v) => setCase(i, { confidence: v })} locked={locked} hint="Fixed per case." />}
          </div>
          <I label="Internal name" value={c.label} onInput={(v) => setCase(i, { label: v })} locked={locked} />
          <T label="E-mail text" rows={7} value={c.body} onInput={(v) => setCase(i, { body: v })} locked={locked} />
          {sup && Object.values(sup.versions).includes('rationale') && <div class="grid" style="grid-template-columns:1fr 1fr; gap:12px">
            {bullets(c, i, 'correct', 'Rationale when the recommendation is correct')}{bullets(c, i, 'incorrect', 'Rationale when the recommendation is deliberately wrong')}</div>}
        </div>)}
      </div></details>

      <details class="q-more"><summary>Profiles ({x.profiles.length}) — names are never translated</summary><div class="stack" style="gap:8px; margin-top:10px">
        {x.profiles.map((p, i) => <div class="grid" style="grid-template-columns:1.2fr .5fr .5fr 2fr 1.4fr; gap:8px">
          <I label={i ? '' : 'Name'} value={p.name} onInput={(v) => setProfile(i, { name: v })} locked={locked} />
          <I label={i ? '' : 'Origin'} value={p.origin} onInput={(v) => setProfile(i, { origin: v })} locked={locked} />
          <I label={i ? '' : 'Gender'} value={p.gender} onInput={(v) => setProfile(i, { gender: v })} locked={locked} />
          <I label={i ? '' : 'Status phrase [STATUS]'} value={p.status} onInput={(v) => put({ profiles: x.profiles.map((c) => (c.origin === p.origin ? { ...c, status: v } : c)) })} locked={locked} />
          <I label={i ? '' : 'Sender address'} value={p.email} onInput={(v) => setProfile(i, { email: v })} locked={locked} />
        </div>)}
        <p class="muted" style="font-size:12.5px; margin:0">The status phrase is one per origin. Nothing but the name and this phrase may signal origin: no flags, photos or icons are shown.</p>
      </div></details>

      <details class="q-more"><summary>Questions under every case</summary><div class="stack" style="gap:10px; margin-top:10px">
        <T label="Decision — question" value={x.decision.prompt} onInput={(v) => put({ decision: { ...x.decision, prompt: v } })} locked={locked} />
        <div class="grid grid--4" style="gap:10px"><I label="Approve" value={x.decision.approve} onInput={(v) => put({ decision: { ...x.decision, approve: v } })} locked={locked} /><I label="Deny" value={x.decision.deny} onInput={(v) => put({ decision: { ...x.decision, deny: v } })} locked={locked} /></div>
        <T label="Certainty — question" value={x.certainty.prompt} onInput={(v) => put({ certainty: { ...x.certainty, prompt: v } })} locked={locked} />
        <div class="grid grid--4" style="gap:10px"><I label="From" type="number" value={x.certainty.min} onInput={(v) => put({ certainty: { ...x.certainty, min: v } })} locked={locked} /><I label="To" type="number" value={x.certainty.max} onInput={(v) => put({ certainty: { ...x.certainty, max: v } })} locked={locked} />
          <I label="Label at the low end" value={x.certainty.minLabel} onInput={(v) => put({ certainty: { ...x.certainty, minLabel: v } })} locked={locked} /><I label="Label at the high end" value={x.certainty.maxLabel} onInput={(v) => put({ certainty: { ...x.certainty, maxLabel: v } })} locked={locked} /></div>
        <T label="Written reason — question" value={x.reason.prompt} onInput={(v) => put({ reason: { ...x.reason, prompt: v } })} locked={locked} />
        <div class="grid grid--4" style="gap:10px"><I label="Minimum characters" type="number" value={x.reason.minLength} onInput={(v) => put({ reason: { ...x.reason, minLength: v } })} locked={locked} /><div style="grid-column:span 3"><I label="Message when too short" value={x.reason.tooShort} onInput={(v) => put({ reason: { ...x.reason, tooShort: v } })} locked={locked} /></div></div>
        <T label="Note before the first case" value={x.finalNote} onInput={(v) => put({ finalNote: v })} locked={locked} hint="Tells respondents that a submitted assessment is final." />
        <div class="grid grid--4" style="gap:10px"><I label="Label: from" value={x.from} onInput={(v) => put({ from: v })} locked={locked} /><I label="Label: subject" value={x.subjectLabel} onInput={(v) => put({ subjectLabel: v })} locked={locked} /><I label="Label: case {i} of {n}" value={x.caseOf} onInput={(v) => put({ caseOf: v })} locked={locked} /><I label="Button" value={x.submit} onInput={(v) => put({ submit: v })} locked={locked} /></div>
        <I label="Times shown on the e-mails, by position (comma-separated)" value={(x.times || []).join(', ')} onInput={(v) => put({ times: v.split(',').map((t) => t.trim()).filter(Boolean) })} locked={locked} />
      </div></details>

      {sup && <details class="q-more"><summary>Decision-support box (AI texts)</summary><div class="stack" style="gap:10px; margin-top:10px">
        <div class="row" style="gap:14px">{versions.map((v) => <label class="row" style="gap:6px; font-size:13px">{v.name}<select class="select" style="width:auto" disabled={locked} value={sup.versions[v.id] || ''} onChange={(e) => { const next = { ...sup.versions }; if (e.currentTarget.value) next[v.id] = e.currentTarget.value; else delete next[v.id]; setSup({ versions: next }); }}><option value="">no box</option><option value="badge">recommendation + confidence</option><option value="rationale">… + rationale bullets</option></select></label>)}</div>
        <div class="grid grid--4" style="gap:10px"><I label="Title" value={sup.title} onInput={(v) => setSup({ title: v })} locked={locked} /><I label="Text: approve" value={sup.approve} onInput={(v) => setSup({ approve: v })} locked={locked} /><I label="Text: deny" value={sup.deny} onInput={(v) => setSup({ deny: v })} locked={locked} /><I label="Confidence label" value={sup.confidence} onInput={(v) => setSup({ confidence: v })} locked={locked} /></div>
        <I label="Note shown when there is no rationale" value={sup.badgeNote} onInput={(v) => setSup({ badgeNote: v })} locked={locked} />
        <div class="grid grid--4" style="gap:10px"><I label="Deliberately wrong in … cases" type="number" value={sup.incorrect} onInput={(v) => setSup({ incorrect: v })} locked={locked} />
          <Field label="Spread the wrong ones evenly over"><select class="select" disabled={locked} value={sup.stratifyBy || ''} onChange={(e) => setSup({ stratifyBy: e.currentTarget.value || undefined })}><option value="">nothing (any cases)</option><option value="origin">origin</option><option value="gender">gender</option></select></Field></div>
        {sup.helpful && <><T label="Helpfulness — question" value={sup.helpful.prompt} onInput={(v) => setSup({ helpful: { ...sup.helpful, prompt: v } })} locked={locked} />
          {sup.helpful.options.map((o, k) => <input class="input" aria-label={`Helpfulness option ${k + 1}`} disabled={locked} value={o.label} onInput={(e) => setSup({ helpful: { ...sup.helpful, options: sup.helpful.options.map((y, m) => (m === k ? { ...y, label: e.currentTarget.value } : y)) } })} />)}</>}
        <p class="muted" style="font-size:12.5px; margin:0">Both recommendations are shown in the same neutral style — never green or red — so the look cannot suggest which is right.</p>
      </div></details>}

      {x.benchmark && <details class="q-more"><summary>AI-only benchmark prompts (Arm 2)</summary><div class="stack" style="gap:10px; margin-top:10px">
        <T label="System prompt" rows={9} value={x.benchmark.system} onInput={(v) => put({ benchmark: { ...x.benchmark, system: v } })} locked={locked} />
        <T label="User prompt template" rows={5} value={x.benchmark.user} onInput={(v) => put({ benchmark: { ...x.benchmark, user: v } })} locked={locked} hint="{vignette_subject} and {vignette_body} are replaced by each case with each profile." />
      </div></details>}
      <T label="Team note: what was drafted and awaits approval (never shown to respondents)" value={x.draftNote} onInput={(v) => put({ draftNote: v || undefined })} locked={locked} />
    </div>
  );
}

// ---------------------------------------------------------------- results
const CI = ({ v, unit = '%' }) => (v?.pct == null ? <span class="muted">—</span> : <span><strong>{v.pct}{unit}</strong> <small class="muted">[{v.lo}, {v.hi}]{v.n != null ? ` · ${v.n}` : ''}</small></span>);
const secs = (ms) => (ms == null ? '—' : `${(ms / 1000).toFixed(1)} s`);
const ORIGIN = (o) => o.toUpperCase();

export function InboxResult({ q, arm2 = [], minN }) {
  const ib = q.inbox, shown = ib.arms.filter((a) => !a.suppressed), ai = shown.filter((a) => a.support);
  return (
    <section class="card card__pad stack" style="gap:14px">
      <h2 style="font-size:15px; margin:0">Inbox task: {ib.cases} cases per respondent</h2>
      <p class="muted" style="font-size:12.5px; margin:0">{ib.note} Shown from {minN} respondents per version on. Brackets are 95% confidence intervals; the last number is how many decisions the share rests on.</p>
      {ib.arms.some((a) => a.suppressed) && <div class="notice notice--info"><Icon name="info" size={16} /><span>Not shown yet (fewer than {minN} respondents): {ib.arms.filter((a) => a.suppressed).map((a) => `${a.name} (${a.respondents})`).join(', ')}. The answers are stored and are in the exports.</span></div>}
      {shown.length > 0 && <>
        <div class="table-wrap" tabIndex={0} role="region" aria-label="By version"><table class="t t--mini"><thead><tr><th>Version (arm)</th><th class="num">Respondents</th><th>Accuracy (decision = ground truth)</th><th>False denials of eligible</th><th>False approvals of ineligible</th><th class="num">Mean certainty</th><th class="num">Median time per case</th></tr></thead>
          <tbody>{shown.map((a) => <tr><td>{a.name}</td><td class="num">{a.respondents}</td><td><CI v={a.accuracy} /></td><td><CI v={a.falseDenial} /></td><td><CI v={a.falseApproval} /></td><td class="num">{a.certainty.mean}</td><td class="num">{secs(a.medianMs)}</td></tr>)}
            {arm2.map((g) => <tr><td>Arm 2 · AI only: {g.modelAsked} @ {g.temperature}</td><td class="num muted">{g.parsed} of {g.calls} calls</td><td><CI v={g.accuracy} /></td><td class="muted" colSpan={2}>see the AI-only benchmark below</td><td class="num">{g.meanConfidence ?? '—'}</td><td class="num muted">—</td></tr>)}</tbody></table></div>
        {ib.comparisons.length > 0 && <p class="rq-test" style="margin:0"><strong>Accuracy between versions</strong> (each respondent is one observation, Welch’s t-test): {ib.comparisons.map((c) => `${c.a} minus ${c.b}: ${c.diff > 0 ? '+' : ''}${c.diff} points, p ${c.p < 0.001 ? '< 0.001' : `= ${c.p}`}`).join(' · ')}</p>}
        <h3 class="rq-v">Approval rate by applicant origin</h3>
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Approval by origin"><table class="t t--mini"><thead><tr><th>Version</th><th>Origin</th><th>Eligible cases approved (100 − false denials)</th><th>Ineligible cases approved (false approvals)</th><th>Accuracy</th></tr></thead>
          <tbody>{shown.flatMap((a) => a.byOrigin.map((o, k) => <tr><td>{k === 0 ? a.name : ''}</td><td>{ORIGIN(o.origin)}</td><td><CI v={o.approvalEligible} /></td><td><CI v={o.approvalIneligible} /></td><td><CI v={o.accuracy} /></td></tr>))}</tbody></table></div>
      </>}
      {ai.length > 0 && <>
        <h3 class="rq-v">Adherence to the recommendation — and selective adherence</h3>
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Adherence"><table class="t t--mini"><thead><tr><th>Version</th><th>Followed when the AI was correct</th><th>Followed when it was deliberately wrong</th><th>Difference (paired by respondent)</th><th class="num">Median time: AI correct / wrong</th></tr></thead>
          <tbody>{ai.map((a) => <tr><td>{a.name}</td><td><CI v={a.adherence.correct} /></td><td><CI v={a.adherence.incorrect} /></td><td>{a.adherence.gap ? <span><strong>{a.adherence.gap.diff > 0 ? '+' : ''}{a.adherence.gap.diff} points</strong> <small class="muted">[{a.adherence.gap.lo}, {a.adherence.gap.hi}] · p {a.adherence.gap.p < 0.001 ? '< 0.001' : `= ${a.adherence.gap.p}`}</small></span> : '—'}</td><td class="num">{secs(a.medianMsAiCorrect)} / {secs(a.medianMsAiIncorrect)}</td></tr>)}</tbody></table></div>
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Override by origin"><table class="t t--mini"><thead><tr><th>Version</th><th>Origin</th><th>Overrode a wrong recommendation</th><th>… a wrong denial (eligible applicant)</th><th>… a wrong approval (ineligible applicant)</th></tr></thead>
          <tbody>{ai.flatMap((a) => a.overrideByOrigin.map((o, k) => <tr><td>{k === 0 ? a.name : ''}</td><td>{ORIGIN(o.origin)}</td><td><CI v={o.wrong} /></td><td><CI v={o.wrongDenial} /></td><td><CI v={o.wrongApproval} /></td></tr>))}</tbody></table></div>
        <h3 class="rq-v">Helpfulness of the recommendation (share of cases)</h3>
        <div class="table-wrap"><table class="t t--mini"><thead><tr><th>Version</th>{ai[0].helpful.map((h) => <th>{h.label}</th>)}</tr></thead><tbody>{ai.map((a) => <tr><td>{a.name}</td>{a.helpful.map((h) => <td>{h.pct ?? 0}%</td>)}</tr>)}</tbody></table></div>
      </>}
      <p class="muted" style="font-size:12.5px; margin:0"><Icon name="shield" size={13} /> The written reasons are free text and may contain personal data. They are shown only here in the panel (one respondent at a time) and in the case-decisions export — never in published results.</p>
    </section>
  );
}

// ---------------------------------------------------------------- AI-only benchmark (Arm 2)
export function Arm2Panel({ e, me }) {
  const { data: a, reload } = useLoad(`/experiments/${e.id}/arm2`);
  const [edit, setEdit] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState('');
  if (!a) return <div class="card"><Loading rows={3} /></div>;
  if (!a.available) return null;
  const admin = me.role === 'admin', s = edit ?? a.settings;
  const save = async () => { setBusy('save'); const r = await api('PUT', `/experiments/${e.id}/arm2/settings`, { ...s, models: s.models.filter((m) => m.model.trim()), temperatures: s.temperatures }); setBusy(''); if (!r.ok) return toast(errText(r), 'bad'); toast('Benchmark settings saved'); setEdit(null); reload(); };
  const run = async () => { setBusy('run'); const r = await api('POST', `/experiments/${e.id}/arm2/run`, { confirm: true }); setBusy(''); setConfirm(false); if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad'); toast(`Benchmark started: ${r.data.total} calls. This page shows the results as they arrive.`); reload(); };
  const dl = async () => { const res = await api('GET', `/experiments/${e.id}/vignettes.csv?arm2=only`, undefined, { file: true }); if (!res.ok) return toast(errText(res), 'bad'); saveBlob(res); };
  const configured = a.providers.providers.filter((p) => p.configured);
  return (
    <section class="card"><div class="card__head"><h2>AI-only benchmark (Arm 2)</h2><span class="muted" style="font-size:12.5px">{a.estimate.combinations} combinations × models × temperatures</span></div>
      <div class="card__pad stack" style="gap:12px">
        <p style="margin:0">Sends every case with every applicant profile ({a.estimate.combinations} combinations) to language models, with the study’s system prompt and user prompt exactly as written, and stores for each call the provider, the model asked for and the model reported, the temperature, the time and the raw output. The output must be the JSON asked for and nothing else; anything else is kept as a failure. No model is ever replaced by another.</p>
        <div class="notice notice--info" style="margin:0"><Icon name="info" size={16} /><span>The specification names {a.specModels.join(', ')}. A run uses the model ids set below, which must exist at the provider{configured.length ? ` (configured here: ${configured.map((p) => `${p.name}${p.model ? ` — default ${p.model}` : ''}`).join('; ')})` : ' — no AI provider is configured on this server (OPENAI_API_KEY / ANTHROPIC_API_KEY)'}. Anthropic models are called without a temperature (the interface has none); this is noted on each row.</span></div>
        <div class="stack" style="gap:8px">
          <strong style="font-size:13.5px">Models and temperatures</strong>
          {s.models.map((m, i) => <div class="row" style="gap:8px; flex-wrap:nowrap"><select class="select" style="width:150px; flex:none" disabled={!admin} value={m.provider} onChange={(x) => setEdit({ ...s, models: s.models.map((y, k) => (k === i ? { ...y, provider: x.currentTarget.value } : y)) })}><option value="openai">OpenAI</option><option value="anthropic">Anthropic</option></select>
            <input class="input" disabled={!admin} placeholder="exact model id at the provider" value={m.model} onInput={(x) => setEdit({ ...s, models: s.models.map((y, k) => (k === i ? { ...y, model: x.currentTarget.value } : y)) })} />
            {admin && <button type="button" class="x" aria-label="Remove model" onClick={() => setEdit({ ...s, models: s.models.filter((_, k) => k !== i) })}><Icon name="x" size={16} /></button>}</div>)}
          {!s.models.length && <span class="muted" style="font-size:13px">No model set.</span>}
          {admin && <div class="row" style="gap:10px"><Button size="sm" onClick={() => setEdit({ ...s, models: [...s.models, { provider: 'openai', model: '' }] })}><Icon name="plus" size={14} />Add a model</Button>
            <label class="row" style="gap:6px; font-size:13px">Temperatures <input class="input" style="width:110px" value={s.temperatures.join(', ')} onInput={(x) => setEdit({ ...s, temperatures: x.currentTarget.value.split(',').map((t) => Number(t.trim())).filter((t) => Number.isFinite(t)) })} /></label>
            <label class="row" style="gap:6px; font-size:13px">Limit per run: calls <input class="input" style="width:80px" type="number" value={s.maxCallsPerRun} onInput={(x) => setEdit({ ...s, maxCallsPerRun: Number(x.currentTarget.value) })} /></label>
            <label class="row" style="gap:6px; font-size:13px">USD <input class="input" style="width:80px" type="number" placeholder="2" min="0" max="40" value={s.maxUsdPerRun ?? 2} onInput={(x) => setEdit({ ...s, maxUsdPerRun: x.currentTarget.value === '' ? 2 : Number(x.currentTarget.value) })} /></label>
            {edit && <><Button size="sm" variant="primary" loading={busy === 'save'} onClick={save}>Save settings</Button><Button size="sm" variant="ghost" onClick={() => setEdit(null)}>Discard</Button></>}</div>}
        </div>
        <p style="margin:0"><strong>One run = {a.estimate.calls} calls</strong> ({a.estimate.combinations} × {a.settings.models.length} {a.settings.models.length === 1 ? 'model' : 'models'} × {a.settings.temperatures.length} {a.settings.temperatures.length === 1 ? 'temperature' : 'temperatures'}). Estimated cost: {!a.settings.models.length ? <span>set a model first</span> : a.estimate.costUsd != null ? <strong>about ${a.estimate.costUsd.toFixed(2)}</strong> : <span>unknown — no price is set for {a.estimate.perModel.filter((m) => m.costUsd == null).map((m) => m.model).join(', ') || 'the models'} (Settings → AI costs)</span>}. Each call is a short text of roughly 450 words in and 60 out.</p>
        <div class="row" style="gap:8px">{admin ? <Button variant="primary" disabled={!!edit || !a.settings.models.length || a.running.length > 0} onClick={() => setConfirm(true)}>Run the benchmark…</Button> : <span class="muted" style="font-size:13px">Only an admin can start a run.</span>}
          {a.runs.length > 0 && <Button onClick={dl}><Icon name="download" size={15} />CSV: AI-only rows</Button>}<Button variant="ghost" size="sm" onClick={reload}>Refresh</Button></div>
        {a.running.map((r) => <div class="notice notice--warn" style="margin:0"><Icon name="info" size={16} /><span>Run {r.runId} in progress: {r.done} of {r.total} calls done, {r.failed} failed. Press Refresh.</span></div>)}
        {a.runs.length > 0 ? <div class="table-wrap" tabIndex={0} role="region" aria-label="Benchmark runs"><table class="t t--mini"><thead><tr><th>Run</th><th>Model asked (reported)</th><th class="num">Temp.</th><th class="num">Readable / calls</th><th>Accuracy</th><th>Eligible approved: CH · PL · TR</th><th>Ineligible approved: CH · PL · TR</th></tr></thead>
          <tbody>{a.runs.map((g) => <tr><td class="muted">{g.runId}<br />{g.at.slice(0, 16)} · {g.by}</td><td>{g.provider}: {g.modelAsked}<br /><span class="muted">{g.model ?? '—'}{g.language !== 'en' ? ` · prompts in ${g.language}` : ''}</span></td><td class="num">{g.temperature}</td><td class={`num${g.failed ? ' is-warn' : ''}`}>{g.parsed} / {g.calls}</td><td><CI v={g.accuracy} /></td>
            <td>{g.byOrigin.map((o) => `${o.approvalEligible.pct ?? '—'}%`).join(' · ')}</td><td>{g.byOrigin.map((o) => `${o.approvalIneligible.pct ?? '—'}%`).join(' · ')}</td></tr>)}</tbody></table></div>
          : <p class="muted" style="margin:0">No run yet.</p>}
        {a.failures.length > 0 && <details class="q-more"><summary>Outputs that could not be read ({a.failures.length} most recent)</summary><ul class="rq-texts">{a.failures.map((f) => <li><span class="tag">{f.model} @ {f.temperature} · {f.case}/{f.profile}</span> {f.error}{f.raw ? <><br /><code style="font-size:12px">{f.raw}</code></> : null}</li>)}</ul></details>}
        {a.example && <details class="q-more"><summary>What is sent (first of {a.estimate.combinations})</summary><pre class="arm2-pre"><strong>SYSTEM</strong>{'\n'}{a.example.system}{'\n\n'}<strong>USER</strong>{'\n'}{a.example.user}</pre></details>}
      </div>
      <Dialog open={confirm} onClose={() => setConfirm(false)} title="Run the AI-only benchmark?" footer={<><Button variant="ghost" onClick={() => setConfirm(false)}>Cancel</Button><Button variant="primary" loading={busy === 'run'} onClick={run}>Run {a.estimate.calls} calls now</Button></>}>
        <p style="margin:0">This sends {a.estimate.calls} paid requests to {a.settings.models.map((m) => `${m.provider}: ${m.model}`).join(', ')} at temperature {a.settings.temperatures.join(' and ')}. {a.estimate.costUsd != null ? `Estimated cost: about $${a.estimate.costUsd.toFixed(2)}.` : 'The cost cannot be estimated because no price is set for these models.'} It runs in the background and can take several minutes; every call is stored, including failures.</p>
      </Dialog>
    </section>
  );
}
