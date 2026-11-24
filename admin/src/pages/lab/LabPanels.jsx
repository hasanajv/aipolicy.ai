// Experiments Lab panels for one study: fieldwork, preview & share, respondents, results (with statistics),
// publishing results, and study settings.
import { useState } from 'preact/hooks';
import qrcode from 'qrcode-generator';
import { api, useLoad, Loading, Empty, Button, Dialog, Field, Icon, Pager, toast, errText, saveBlob, copy, fmtDate } from '../../ui.jsx';
import { FLAGS, SOURCES, PROFILE_LABELS, FORMATS, pct } from './common.jsx';
import { InboxResult, Arm2Panel } from './Inbox.jsx';

const fmtBand = (sec) => (sec < 60 ? (sec / 60).toFixed(1) : String(Math.round(sec / 60)));

/** Choice-game effects: each level against the attribute's first level, in percentage points, with 95% intervals. */
function AmceChart({ a, labels }) {
  const all = a.attributes.flatMap((x) => x.levels.flatMap((l) => [Math.abs(l.lo), Math.abs(l.hi)]));
  const max = Math.max(10, Math.ceil(Math.max(...all) / 10) * 10), pos = (v) => 50 + (v / max) * 50;
  return (
    <figure class="amce" aria-label="Average marginal component effects">
      <figcaption>Effect of each feature on the chance that {labels ? `a ${labels.a.replace(/ A$/i, '').toLowerCase()}` : 'a profile'} is chosen, compared with the feature’s first level (percentage points; dots are estimates, lines are 95% confidence intervals; {a.respondents} respondents, {a.profiles} profiles shown; standard errors clustered by respondent).</figcaption>
      <div class="amce__axis" aria-hidden="true"><span>−{max}</span><span>0</span><span>+{max}</span></div>
      {a.attributes.map((x) => <div class="amce__attr"><h3>{x.label}</h3>
        <div class="amce__row amce__row--base"><span class="amce__l">{x.baseline.label} <em>(baseline)</em></span><span class="amce__t" aria-hidden="true"><b /><i class="is-base" style="left:50%" /></span><span class="amce__n">0</span></div>
        {x.levels.map((l) => <div class="amce__row"><span class="amce__l">{l.label}</span>
          <span class="amce__t" role="img" aria-label={`${l.amce > 0 ? '+' : ''}${l.amce} percentage points, 95% interval ${l.lo} to ${l.hi}`}><b /><u style={`left:${pos(Math.max(-max, l.lo))}%; width:${pos(Math.min(max, l.hi)) - pos(Math.max(-max, l.lo))}%`} /><i style={`left:${pos(l.amce)}%`} /></span>
          <span class="amce__n">{l.amce > 0 ? '+' : ''}{l.amce} <small>[{l.lo}, {l.hi}]{l.p != null ? ` · p ${l.p < 0.001 ? '< 0.001' : `= ${l.p}`}` : ''}</small></span></div>)}
      </div>)}
    </figure>
  );
}

// ---------------------------------------------------------------- fieldwork
export function Fieldwork({ e }) {
  const { data: f } = useLoad(`/experiments/${e.id}/fieldwork?v=${e.status}-${e.phase}`);
  if (!f) return <div class="card"><Loading /></div>;
  const max = Math.max(1, ...f.daily.map((d) => d.started));
  // During the soft launch the numbers are the pilot's; afterwards the main study's (the drop-off table counts them apart).
  const scopeDone = f.scope === 'pilot' ? f.pilot : f.completed, scopeStarted = f.funnel?.[0]?.reached ?? f.started;
  return (
    <div class="stack" style="gap:16px">
      {f.simulated && <div class="notice notice--warn" role="note"><Icon name="alert" size={18} /><span><strong>Simulated responses — demo only.</strong> These numbers were invented by the demo when you pressed launch, so you can see how the progress page fills. No real person answered.</span></div>}
      <div class="grid grid--4">
        <div class="card card__pad stat"><span>Completed{f.phase === 'soft' ? ' (main study)' : ''}</span><strong>{f.completed.toLocaleString('en')} <small class="muted">{f.atLeast ? `of at least ${f.target.toLocaleString('en')}` : `/ ${f.target.toLocaleString('en')}`}</small></strong><div class="meter"><i style={`width:${Math.min(100, pct(f.completed, f.target))}%`} /></div>{f.pilot > 0 && <small class="muted">+ {f.pilot} pilot {f.pilot === 1 ? 'answer' : 'answers'}, kept apart</small>}</div>
        <div class="card card__pad stat"><span>Finish rate (completed ÷ started){f.scope === 'pilot' ? ', pilot' : ''}</span><strong>{scopeStarted ? `${pct(scopeDone, scopeStarted)}%` : '—'}</strong><small class="muted">{scopeDone} of {scopeStarted} who opened the study{f.scope === 'main' && f.pilot > 0 ? ' (pilot not counted)' : ''}</small></div>
        <div class="card card__pad stat"><span>Pace (last 7 days)</span><strong>{f.pace.perDay}/day</strong><small class="muted">{f.pace.daysToTarget ? `≈ ${f.pace.daysToTarget} days to target` : f.completed >= f.target ? 'Target reached' : 'Not enough recent answers to estimate'}</small></div>
        <div class="card card__pad stat"><span>Flagged for quality</span><strong class={pct(f.quality.flagged, f.completed + f.pilot) > 10 ? 'is-red' : ''}>{f.quality.flagged} <small class="muted">({pct(f.quality.flagged, f.completed + f.pilot)}% of all answers{f.pilot > 0 ? ', pilot included' : ''})</small></strong><small class="muted">{Object.entries(FLAGS).map(([k, l]) => `${l}: ${f.quality[k]}`).join(' · ')}</small></div>
      </div>
      <div class="grid grid--4">
        <div class="card card__pad stat"><span>Started</span><strong>{f.started}</strong><small class="muted">opened the consent screen{f.pilot > 0 && f.scope === 'main' ? ', pilot included' : ''}</small></div>
        <div class="card card__pad stat"><span>Did not agree to take part</span><strong>{f.declined ?? 0}</strong><small class="muted">only this count is kept — no answers</small></div>
        <div class="card card__pad stat"><span>Median time taken{f.scope === 'pilot' ? ' (pilot)' : ''}</span><strong>{f.duration ? `${fmtBand(f.duration.fromSec)}–${fmtBand(f.duration.toSec)} min` : '—'}</strong><small class="muted">{f.duration ? `planned: ${e.duration_text || `about ${f.duration.plannedMinutes} min`} · times are kept in rough bands` : 'no completed answers yet'}</small></div>
        <div class="card card__pad stat"><span>Planned dates</span><strong style="font-size:15px; line-height:1.5">{f.planned?.full ? `Full launch ${fmtDate(f.planned.full)}` : 'Not set'}</strong><small class="muted">{[f.planned?.soft && `soft launch ${fmtDate(f.planned.soft)}`, f.planned?.close && `close ${fmtDate(f.planned.close)}`].filter(Boolean).join(' · ') || 'Set them on the Launch plan tab'} · plans only</small></div>
      </div>
      {f.funnel?.length > 0 && <div class="card card__pad"><h2 class="nr-h">Drop-off by screen{f.scope === 'pilot' ? ' (pilot)' : ''}</h2>
        {!f.funnel[0].reached ? <p class="muted" style="margin:0">Nobody has opened the study yet.</p> : <div class="table-wrap" tabIndex={0} role="region" aria-label="Drop-off by screen"><table class="t t--mini fw-funnel"><thead><tr><th>Screen</th><th class="num">Reached</th><th style="width:34%"><span class="sr">Share of those who started</span></th><th class="num">Left here</th></tr></thead>
          <tbody>{f.funnel.map((s, i) => {
            const next = f.funnel.slice(i + 1).find((x) => !x.conditional), left = s.conditional || !next ? null : Math.max(0, s.reached - next.reached);
            return <tr><td>{s.label}{s.conditional && <span class="muted"> · shown only to some</span>}</td><td class="num">{s.reached}</td><td><span class="fw-bar" role="img" aria-label={`${pct(s.reached, f.funnel[0].reached)}% of those who started`}><i style={`width:${pct(s.reached, f.funnel[0].reached)}%`} /></span></td><td class={`num${left ? ' is-warn' : ' muted'}`}>{left == null ? '' : left || '—'}</td></tr>;
          })}</tbody></table></div>}
        <p class="muted" style="font-size:12px; margin:8px 0 0">How many people reached each screen (anonymous counts). “Left here” = reached this screen but not the next one. {f.scope === 'pilot' ? 'During the soft launch these are the pilot’s numbers.' : 'Pilot answers are not included.'}</p></div>}
      {(f.screenouts?.length > 0 || f.caseTimes?.length > 0) && <div class="rp-grid">
        {f.screenouts?.length > 0 && <div class="card card__pad"><h2 class="nr-h">Screened out{f.gates ? '' : ' — gates are switched off'}</h2>
          <div class="table-wrap"><table class="t t--mini"><thead><tr><th>Reason</th><th class="num">People</th></tr></thead><tbody>{f.screenouts.map((s) => <tr><td>{s.label}</td><td class="num">{s.n}</td></tr>)}</tbody></table></div>
          <p class="muted" style="font-size:12px; margin:8px 0 0">The study ended politely for these people. Only this count is kept; they are not among the completed responses.</p></div>}
        {(f.caseTimes || []).map((c) => <div class="card card__pad"><h2 class="nr-h">Median time per case{c.overall != null ? ` — overall ${(c.overall / 1000).toFixed(1)} s` : ''}</h2>
          <div class="table-wrap"><table class="t t--mini"><thead><tr><th>Case</th><th class="num">Decisions</th><th class="num">Median time</th></tr></thead><tbody>{c.byCase.map((x) => <tr><td>{x.label}</td><td class="num">{x.n}</td><td class="num">{x.medianMs == null ? '—' : `${(x.medianMs / 1000).toFixed(1)} s`}</td></tr>)}</tbody></table></div>
          <p class="muted" style="font-size:12px; margin:8px 0 0">By position in the inbox: {c.byPosition.map((x) => `${x.position}. ${x.medianMs == null ? '—' : `${(x.medianMs / 1000).toFixed(0)} s`}`).join(' · ')}. Server clock (first shown → submitted); no timer is shown to respondents.</p></div>)}
      </div>}
      {f.byLanguage?.length > 1 && <div class="card card__pad"><h2 class="nr-h">Responses by language{f.scope === 'pilot' ? ' (pilot)' : ''}</h2>
        <ul class="rbars">{f.byLanguage.map((o) => <li class="rbar"><span class="rbar__l">{o.name}{!o.reviewed && <span class="muted"> · translation not reviewed</span>}</span><span class="rbar__t" aria-hidden="true"><i style={`width:${pct(o.n, Math.max(1, ...f.byLanguage.map((x) => x.n)))}%`} /></span><span class="rbar__n">{o.n}</span></li>)}</ul>
        <p class="muted" style="font-size:12px; margin:8px 0 0">One questionnaire: the language each respondent chose on the first screen. The answers are the same codes in every language.</p></div>}
      {f.breakdowns?.length > 0 && <div class="rp-grid">{f.breakdowns.map((b) => <div class="card card__pad"><h2 class="nr-h">Responses by {b.label.toLowerCase()}{f.scope === 'pilot' ? ' (pilot)' : ''}</h2>
        <ul class="rbars">{b.options.map((o) => <li class="rbar"><span class="rbar__l">{o.label}</span><span class="rbar__t" aria-hidden="true"><i style={`width:${pct(o.n, Math.max(1, ...b.options.map((x) => x.n)))}%`} /></span><span class="rbar__n">{o.n}</span></li>)}</ul>
        <p class="muted" style="font-size:12px; margin:8px 0 0">From the screening answers. Nobody is screened out; the analysis can filter.</p></div>)}</div>}
      <div class="rp-grid">
        <div class="card card__pad"><h2 class="nr-h">{f.versions.length > 1 ? 'Versions (arms): allocation balance' : 'Versions'}{f.quotaPerVersion ? ` (quota ${f.quotaPerVersion} each)` : ''}</h2>
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Versions"><table class="t t--mini"><thead><tr><th>Version</th><th class="num">Started</th><th class="num">Completed</th><th class="num">Finish rate</th></tr></thead>
            <tbody>{f.versions.map((v) => <tr><td>{v.name}</td><td class="num">{v.started}</td><td class="num">{v.completed}</td><td class="num">{v.started ? `${pct(v.completed, v.started)}%` : '—'}</td></tr>)}</tbody></table></div>
          <p class="muted" style="font-size:12px; margin:8px 0 0">{f.allocation === 'simple' ? 'The server assigns each respondent to a version with equal probability (independent draws), so small differences in size are expected.' : 'Respondents are assigned to the version with the fewest answers, so versions stay balanced.'}</p></div>
        <div class="card card__pad"><h2 class="nr-h">Where respondents came from</h2>
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Links"><table class="t t--mini"><thead><tr><th>Link</th><th class="num">Started</th><th class="num">Completed</th></tr></thead>
            <tbody>{f.sources.map((s) => <tr><td>{SOURCES[s.source] ?? s.source}</td><td class="num">{s.started}</td><td class="num">{s.completed}</td></tr>)}</tbody></table></div>
          <p class="muted" style="font-size:12px; margin:8px 0 0">Website {f.channels.web} · app {f.channels.app}. Make a link per channel on the Preview &amp; share tab.</p></div>
        <div class="card card__pad"><h2 class="nr-h">Started and completed per day</h2>
          {!f.daily.length ? <p class="muted" style="margin:0">No fieldwork yet.</p> : <div class="fw-days" role="img" aria-label={f.daily.map((d) => `${d.day}: ${d.started} started, ${d.completed} completed`).join('; ')}>
            {f.daily.slice(-21).map((d) => <div title={`${d.day}: ${d.started} started, ${d.completed} completed`}><i style={`height:${(d.started / max) * 100}%`} /><b style={`height:${(d.completed / max) * 100}%`} /></div>)}
          </div>}
          <p class="muted" style="font-size:12px; margin:8px 0 0"><span class="sw sw--a" /> started <span class="sw sw--b" /> completed (last 21 days)</p></div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- preview & share
function Qr({ url }) {
  const qr = qrcode(0, 'M'); qr.addData(url); qr.make();
  return <span class="qr" dangerouslySetInnerHTML={{ __html: qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true }) }} role="img" aria-label="QR code for the study link" />;
}
const LinkRow = ({ label, url, hint }) => (
  <div class="share-row"><div><strong>{label}</strong>{hint && <small class="muted">{hint}</small>}<code>{url}</code></div><Button size="sm" onClick={() => copy(url)}><Icon name="copy" size={14} />Copy</Button></div>
);

export function Share({ e }) {
  const { data: kit, reload } = useLoad(`/experiments/${e.id}/share`);
  const [busy, setBusy] = useState(false);
  const make = async () => { setBusy(true); const r = await api('POST', `/experiments/${e.id}/share/preview`); setBusy(false); if (!r.ok) return toast(errText(r), 'bad'); toast('Preview link ready'); reload(); };
  const off = async () => { if (!confirm('Switch the preview link off? Anyone who has it can no longer open the preview.')) return; const r = await api('DELETE', `/experiments/${e.id}/share/preview`); if (!r.ok) return toast(errText(r), 'bad'); toast('Preview link switched off'); reload(); };
  if (!kit) return <div class="card"><Loading /></div>;
  const live = ['live', 'paused'].includes(e.status);
  return (
    <div class="stack" style="gap:16px">
      <section class="card"><div class="card__head"><h2>Private preview link</h2>{kit.previewUrl ? <Button size="sm" variant="ghost" onClick={off}>Switch off</Button> : null}</div>
        <div class="card__pad stack">
          <p class="muted" style="margin:0">Send this to colleagues, reviewers or partners to try the study exactly as respondents will — before or during fieldwork. Answers are checked (including quality flags) but never saved. You can choose which version to see.</p>
          {kit.previewUrl ? <LinkRow label="Preview" url={kit.previewUrl} hint="Anyone with this link can try the study. Switch it off when the review is done." />
            : <div><Button variant="primary" loading={busy} onClick={make}><Icon name="eye" size={16} />Create a preview link</Button></div>}
        </div>
      </section>
      <section class="card"><div class="card__head"><h2>Recruitment links</h2>{!live && <span class="muted" style="font-size:12.5px">Work once the study is live</span>}</div>
        <div class="card__pad stack">
          <div class="share-main"><div class="stack" style="gap:10px; flex:1">
            <LinkRow label="Main link" url={kit.publicUrl} hint="Opens the study directly on the website." />
            <p class="muted" style="margin:0; font-size:13px">Use a separate link for each channel: the Fieldwork tab then shows where respondents came from, and which channel brings people who actually finish.</p>
          </div><Qr url={`${kit.publicUrl}&src=qr`} /></div>
          {kit.links.map((l) => <LinkRow label={l.label} url={l.url} />)}
        </div>
      </section>
      <section class="card"><div class="card__head"><h2>Open science</h2></div>
        <div class="card__pad stack">
          {kit.protocolUrl ? <LinkRow label="Public pre-registration" url={kit.protocolUrl} hint="Question, hypotheses, analysis plan and fingerprint — published from approval on." />
            : <p class="muted" style="margin:0">The pre-registration page appears once the study is approved.</p>}
          {kit.resultsUrl ? <LinkRow label="Published results" url={kit.resultsUrl} /> : <p class="muted" style="margin:0">Results can be published on the Results tab once the study is closed.</p>}
        </div>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------- respondents
export function Respondents({ e }) {
  const [f, setF] = useState({ flag: '', version: '', source: '', page: 1 });
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v !== '' && v !== 1)).toString();
  const { data, loading } = useLoad(`/experiments/${e.id}/respondents${qs ? `?${qs}` : ''}`);
  const [open, setOpen] = useState(null);
  const { data: one } = useLoad(open ? `/experiments/${e.id}/respondents/${open}` : null);
  const set = (p) => setF({ ...f, page: 1, ...p });
  return (
    <div class="stack" style="gap:12px">
      <div class="toolbar">
        <select class="select" aria-label="Quality" value={f.flag} onChange={(x) => set({ flag: x.currentTarget.value })}><option value="">All respondents</option><option value="clean">No quality flags</option><option value="any">Any quality flag</option>{Object.entries(FLAGS).map(([k, l]) => <option value={k}>{l}</option>)}</select>
        {e.design.conditions.length > 1 && <select class="select" aria-label="Version" value={f.version} onChange={(x) => set({ version: x.currentTarget.value })}><option value="">All versions</option>{e.design.conditions.map((v) => <option value={v.id}>{v.name}</option>)}</select>}
        <select class="select" aria-label="Link" value={f.source} onChange={(x) => set({ source: x.currentTarget.value })}><option value="">All links</option>{Object.entries(SOURCES).filter(([k]) => k !== 'preview').map(([k, l]) => <option value={k}>{l}</option>)}</select>
      </div>
      <div class="card">
        {loading && !data ? <Loading /> : !data?.items.length ? <Empty icon="users" title="No respondents" text="People who complete the study appear here, anonymously." /> : <>
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Respondents">
            <table class="t"><thead><tr><th>Respondent</th><th>Version</th><th>Language</th><th>Link</th><th>Channel</th><th>Month</th><th class="num">Time</th><th>Quality</th>{data.profile && Object.values(PROFILE_LABELS).map((l) => <th>{l}</th>)}</tr></thead>
              <tbody>{data.items.map((r) => (
                <tr class="click" onClick={() => setOpen(r.code)}>
                  <td><button type="button" class="linkbtn ref" onClick={(x) => { x.stopPropagation(); setOpen(r.code); }}>{r.code}</button></td><td>{r.version}</td><td>{r.language ?? '—'}</td><td>{SOURCES[r.source] ?? r.source}</td><td>{r.channel}</td><td class="muted">{r.month}</td>
                  <td class="num muted">{r.seconds ? `≤ ${r.seconds >= 60 ? `${Math.round(r.seconds / 60)} min` : `${r.seconds} s`}` : '—'}</td>
                  <td>{r.quality.length ? r.quality.map((q) => <span class="flag flag--identifiers_in_text">{FLAGS[q] ?? q}</span>) : <span class="muted">—</span>}</td>
                  {data.profile && Object.keys(PROFILE_LABELS).map((k) => <td class="muted">{r.profile[k] ?? '—'}</td>)}
                </tr>
              ))}</tbody></table>
          </div>
          <Pager page={data.page} total={data.total} pageSize={data.pageSize} onPage={(p) => setF({ ...f, page: p })} />
        </>}
      </div>
      <p class="muted" style="font-size:12.5px; margin:0"><Icon name="shield" size={13} /> Respondent codes are random; nothing links them to a person. Dates are shown by month and times in rough bands. Opening someone’s answers is recorded in the activity log.</p>
      <Dialog open={!!open} onClose={() => setOpen(null)} title={`Respondent ${open ?? ''}`} wide>
        {!one ? <Loading rows={4} /> : <div class="stack" style="gap:10px">
          <p class="muted" style="margin:0">{one.version} · {SOURCES[one.source] ?? one.source} · {one.channel} · {one.month}{one.quality.length ? ` · flags: ${one.quality.map((q) => FLAGS[q] ?? q).join(', ')}` : ''}</p>
          <dl class="answers">{one.answers.map((a) => (
            <div><dt>{a.prompt}</dt><dd>{a.detail ? <ol class="ans-detail">{a.detail.map((d) => <li>{d.inbox ? <>{d.case} · {d.name} ({d.origin.toUpperCase()}) · ground truth: {d.truth}{d.ai ? ` · AI: ${d.ai}` : ''}<br />→ <strong>{d.decision}</strong>, certainty {d.certainty}{d.helpful ? `, AI “${d.helpful}”` : ''}{d.ms != null ? `, ${(d.ms / 1000).toFixed(1)} s` : ''}<br /><em>“{d.reason}”</em></> : d.card ? <>{d.card.join(' · ')} → <strong>{d.answer}</strong></> : <>A: {d.a.join(' · ')}<br />B: {d.b.join(' · ')}<br />→ chose <strong>{d.choice.toUpperCase()}</strong></>}</li>)}</ol> : a.answer ?? '—'}</dd></div>
          ))}</dl>
        </div>}
      </Dialog>
    </div>
  );
}

// ---------------------------------------------------------------- results
const Bar = ({ label, pct: p, lo, hi, value, mid }) => (
  <li class="rbar"><span class="rbar__l" title={label}>{label}</span>
    <span class="rbar__t" aria-hidden="true">{mid && <b />}<i style={`width:${p ?? 0}%`} />{lo != null && <em style={`left:${lo}%; width:${Math.max(0.5, hi - lo)}%`} />}</span>
    <span class="rbar__n">{value ?? (p == null ? '—' : `${p}%`)}</span></li>
);
const sc = (v, s) => ((v - s.min) / (s.max - s.min)) * 100;

function QuestionResult({ q, multi, minN }) {
  const head = (pv) => (multi || pv.suppressed) && <h3 class="rq-v">{pv.name} · {pv.answered} answered{pv.suppressed ? ` — shown from ${minN} on` : ''}</h3>;
  let body;
  if (q.type === 'single' || q.type === 'multi') body = q.perVersion.map((pv) => <div>{head(pv)}<ul class="rbars">{pv.options.map((o) => <Bar label={o.label} pct={o.pct} lo={o.lo} hi={o.hi} value={`${o.pct ?? 0}% (${o.n})`} />)}</ul></div>);
  else if (q.type === 'scale' || q.type === 'slider') body = <ul class="rbars">{q.perVersion.map((pv) => <Bar label={`${multi ? pv.name : 'Mean'} (n = ${pv.answered})`} pct={pv.mean == null ? 0 : sc(pv.mean, q.scale)} lo={pv.lo == null ? null : sc(pv.lo, q.scale)} hi={pv.hi == null ? null : sc(pv.hi, q.scale)} value={pv.mean == null ? '—' : `${pv.mean} ± ${Math.round((pv.hi - pv.mean) * 100) / 100}`} />)}</ul>;
  else if (q.type === 'matrix') body = q.perVersion.map((pv) => <div>{head(pv)}<ul class="rbars">{pv.statements.map((s) => <Bar label={s.label} pct={s.mean == null ? 0 : sc(s.mean, q.scale)} lo={s.lo == null ? null : sc(s.lo, q.scale)} hi={s.hi == null ? null : sc(s.hi, q.scale)} value={s.mean ?? '—'} />)}</ul></div>);
  else if (q.type === 'ranking') body = q.perVersion.map((pv) => <div>{head(pv)}<ol class="rq-rank">{pv.options.map((o) => <li><strong>{o.label}</strong> <span class="muted">mean rank {o.meanRank} · first for {o.first}%</span></li>)}</ol></div>);
  else if (q.type === 'conjoint') body = q.perVersion.map((pv) => pv.amceMin && pv.answered < pv.amceMin
    ? <div>{head(pv)}<div class="notice notice--info"><Icon name="info" size={16} /><span><strong>Shown from {pv.amceMin} respondents on</strong> — now {pv.answered}. With fewer, the effects of the features would be noise and could mislead. The answers are stored and are in the exports.</span></div></div>
    : <div>{head(pv)}{pv.amce && <AmceChart a={pv.amce} labels={q.profileLabels} />}
    <h3 class="rq-v" style="margin-top:14px">Marginal means</h3><p class="muted" style="font-size:12.5px; margin:0 0 6px">{pv.answered} respondents, {pv.choices} choices. {q.note}</p>
    <div class="rq-attrs">{pv.attributes.map((a) => <div><h3>{a.label}</h3><ul class="rbars">{a.levels.map((l) => <Bar label={l.label} pct={l.pct} lo={l.lo} hi={l.hi} mid value={l.pct == null ? '—' : `${l.pct}%`} />)}</ul></div>)}</div></div>);
  else if (q.type === 'cards') body = q.perVersion.map((pv) => <div>{head(pv)}<p class="muted" style="font-size:12.5px; margin:0 0 6px">{pv.cards} cards judged.</p>
    <ul class="rbars">{pv.overall.map((o) => <Bar label={`All cards: ${o.label}`} pct={o.pct} lo={o.lo} hi={o.hi} value={`${o.pct ?? 0}%${o.medianMs != null ? ` · ${(o.medianMs / 1000).toFixed(1)} s` : ''}`} />)}</ul>
    {pv.overall.some((o) => o.medianMs != null) && <p class="muted" style="font-size:12.5px; margin:0 0 6px">Quick-reaction mode: the seconds are the median time people took before giving each answer. Slower answers suggest hesitation.</p>}
    <div class="rq-attrs">{pv.attributes.map((a) => <div><h3>{a.label} — % “{q.options[0]?.label}”</h3><ul class="rbars">{a.levels.map((l) => <Bar label={`${l.label} (${l.cards})`} pct={l.options[0]?.pct} lo={l.options[0]?.lo} hi={l.options[0]?.hi} />)}</ul></div>)}</div></div>);
  else if (q.type === 'allocation') body = q.perVersion.map((pv) => <div>{head(pv)}<p class="muted" style="font-size:12.5px; margin:0 0 6px">Average points out of {q.total}, with 95% confidence intervals.</p>
    <ul class="rbars">{pv.options.map((o) => <Bar label={o.label} pct={o.mean == null ? 0 : (o.mean / q.total) * 100} lo={o.lo == null ? null : (o.lo / q.total) * 100} hi={o.hi == null ? null : (o.hi / q.total) * 100} value={o.mean == null ? '—' : `${o.mean} pts`} />)}</ul></div>);
  else if (q.type === 'maxdiff') body = q.perVersion.map((pv) => <div>{head(pv)}<p class="muted" style="font-size:12.5px; margin:0 0 6px">Best–worst score from −100 (always least) to +100 (always most); the middle line is 0.</p>
    <ul class="rbars">{pv.items.slice().sort((a, b) => (b.score ?? -999) - (a.score ?? -999)).map((o) => <Bar label={`${o.label} (shown ${o.shown})`} pct={o.score == null ? 50 : (o.score + 100) / 2} mid value={o.score == null ? '—' : `${o.score > 0 ? '+' : ''}${o.score}`} />)}</ul></div>);
  else if (q.type === 'sort') body = q.perVersion.map((pv) => <div>{head(pv)}
    <p class="muted" style="font-size:12.5px; margin:0 0 8px">{q.buckets.map((b, i) => <span style="margin-right:12px"><span class={`pile-sw pc${i % 6}`} />{b.label}</span>)}</p>
    <div class="stack" style="gap:8px">{pv.items.slice().sort((a, b) => (b.piles[0]?.pct ?? 0) - (a.piles[0]?.pct ?? 0)).map((o) => (
      <div class="sort-row"><span>{o.label}</span><span class="piles-bar" role="img" aria-label={`${o.label}: ${o.piles.map((x) => `${x.label} ${x.pct ?? 0}%`).join(', ')}`}>{o.piles.map((x, i) => <i class={`pc${i % 6}`} style={`width:${x.pct ?? 0}%`} />)}</span><span class="muted" style="font-size:12.5px">{o.piles.map((x) => `${x.pct ?? 0}%`).join(' · ')}</span></div>
    ))}</div></div>);
  else body = <><p class="muted" style="margin:0">{q.perVersion.reduce((a, pv) => a + pv.answered, 0)} answers.</p><ul class="rq-texts">{(q.texts || []).slice(0, 30).map((t) => <li>{multi && <span class="tag">{t.version}</span>} {t.text}</li>)}</ul></>;
  return (
    <section class="card card__pad stack" style="gap:10px">
      <div class="row" style="justify-content:space-between; gap:10px"><h2 style="font-size:15px; margin:0">{q.prompt}</h2>{q.attentionCheck && <span class="tag">attention check</span>}</div>
      {body}
      {q.test && <p class={`rq-test${q.test.p < 0.05 ? ' is-sig' : ''}`}><strong>{q.testName}.</strong> {q.test.diff !== undefined ? (q.test.t == null ? <>Difference {q.test.diff}; every answer was the same within each version, </> : <>Difference {q.test.diff} (Cohen’s d = {q.test.d ?? '—'}), t = {q.test.t}, df = {q.test.df}, </>) : <>χ² = {q.test.x2}, df = {q.test.df}, </>}p {q.test.p < 0.001 ? '< 0.001' : `= ${q.test.p}`} — {q.test.p < 0.05 ? 'statistically significant at the 5% level.' : 'not statistically significant.'}</p>}
    </section>
  );
}

/** M7.2 Research exports (administrators): numerically coded CSV with R, Stata and SPSS syntax (variable and value labels), the
 *  codebook, and the replication package (ZIP: data, syntax, codebook, README, protocol and its version). Every download is in
 *  the activity log and the study's history. Pilot answers and free text typed by respondents are left out unless ticked. */
function ResearchExports({ e }) {
  const [pilot, setPilot] = useState(false);
  const [free, setFree] = useState(false);
  const [busy, setBusy] = useState('');
  const qs = new URLSearchParams({ ...(pilot ? { pilot: '1' } : {}), ...(free ? { free_text: '1' } : {}) }).toString();
  const { data } = useLoad(`/experiments/${e.id}/research-export${qs ? `?${qs}` : ''}`);
  const get = async (path, key) => { setBusy(key); const res = await api('GET', `/experiments/${e.id}/${path}${qs ? `?${qs}` : ''}`, undefined, { file: true }); setBusy(''); if (!res.ok) return toast(errText(res), 'bad'); saveBlob(res); };
  const files = data?.files ?? [];
  return (
    <section class="card card__pad stack" style="gap:10px" aria-labelledby="rx-h">
      <div class="row" style="justify-content:space-between; gap:10px; flex-wrap:wrap"><h2 id="rx-h" style="font-size:15px; margin:0">Research exports and replication package</h2><span class="pill">Administrators</span></div>
      <p class="muted" style="margin:0; font-size:13px">Numerically coded data with syntax for R, Stata and SPSS (variable and value labels), a codebook, and one ZIP with the data, the syntax, the codebook, a README and the protocol (version {data?.protocol_version ?? e.protocol_version ?? 1}{data?.fingerprint ? `, fingerprint ${data.fingerprint.slice(0, 12)}…` : ', not locked'}). Codes are random, dates are months, rows are shuffled. Every download is recorded in the activity log.</p>
      <div class="row" style="gap:16px; flex-wrap:wrap">
        <label class="check"><input type="checkbox" checked={pilot} onChange={(x) => setPilot(x.currentTarget.checked)} />Include pilot answers{data?.pilot_rows ? ` (${data.pilot_rows})` : ''}</label>
        <label class="check"><input type="checkbox" checked={free} onChange={(x) => setFree(x.currentTarget.checked)} />Include free text typed by respondents <span class="muted">(may contain personal data)</span></label>
      </div>
      {files.length > 0 && <p class="muted" style="margin:0; font-size:12.5px">{files.map((f) => `${f.file}: ${f.rows} rows, ${f.variables} variables`).join(' · ')}</p>}
      <div class="row" style="gap:8px; flex-wrap:wrap">
        <Button variant="primary" loading={busy === 'zip'} onClick={() => get('replication.zip', 'zip')}><Icon name="download" size={15} />Replication package (ZIP)</Button>
        {files.map((f) => <Button loading={busy === f.file} onClick={() => get(`research-export/${f.file}`, f.file)}><Icon name="download" size={15} />{f.file}</Button>)}
        {[['load.R', 'R syntax'], ['load.do', 'Stata syntax'], ['load.sps', 'SPSS syntax'], ['codebook.csv', 'Codebook']].map(([f, l]) => <Button loading={busy === f} onClick={() => get(`research-export/${f}`, f)}><Icon name="download" size={15} />{l}</Button>)}
      </div>
    </section>
  );
}

export function Results({ e, me }) {
  const [clean, setClean] = useState(false);
  const [by, setBy] = useState('');
  const [withPilot, setWithPilot] = useState(false);
  const [version, setVersion] = useState('');
  const [lang, setLang] = useState('');
  const { data: r, loading } = useLoad(`/experiments/${e.id}/results?${new URLSearchParams({ ...(clean ? { clean: '1' } : {}), ...(by ? { by } : {}), ...(withPilot ? { pilot: '1' } : {}), ...(version ? { version } : {}), ...(lang ? { lang } : {}) })}`);
  const [xl, setXl] = useState('');
  const dl = async (kind) => { setXl(kind); const res = await api('GET', `/experiments/${e.id}/${{ tasks: 'tasks.csv', codebook: 'codebook.csv', vignettes: 'vignettes.csv' }[kind] ?? `responses.${kind}`}`, undefined, { file: true }); setXl(''); if (!res.ok) return toast(errText(res), 'bad'); saveBlob(res); };
  if (loading && !r) return <div class="card"><Loading rows={6} /></div>;
  if (!r) return null;
  const multi = r.versions.length > 1;
  return (
    <div class="stack" style="gap:14px">
      {r.simulated && <div class="notice notice--warn" role="note"><Icon name="alert" size={18} /><span><strong>Simulated responses — demo only.</strong> Invented by the demo when you pressed launch. No real person answered, and nothing here is a finding.</span></div>}
      <div class="card card__pad row" style="gap:14px; justify-content:space-between">
        <div class="row" style="gap:16px">
          <span><strong>{r.total}</strong> responses{r.excluded ? ` (${r.excluded} flagged left out)` : ''}{multi && ` · ${r.versions.map((v) => `${v.name}: ${v.n}`).join(' · ')}`}</span>
          <label class="check"><input type="checkbox" checked={clean} onChange={(x) => setClean(x.currentTarget.checked)} />Leave out flagged responses</label>
          {(r.pilot?.count > 0 || withPilot) && <label class="check"><input type="checkbox" checked={withPilot} onChange={(x) => setWithPilot(x.currentTarget.checked)} />Include pilot answers ({r.pilot.count})</label>}
          {(r.protocolVersions?.length > 1 || version) && <label class="row" style="gap:6px; font-size:13px">Protocol version <select class="select" style="width:auto" value={version} onChange={(x) => setVersion(x.currentTarget.value)}><option value="">All</option>{(r.protocolVersions || []).map((v) => <option value={v}>Version {v}</option>)}</select></label>}
          {(r.languagesUsed?.length > 1 || lang) && <label class="row" style="gap:6px; font-size:13px">Language <select class="select" style="width:auto" value={lang} onChange={(x) => setLang(x.currentTarget.value)}><option value="">All</option>{(r.languagesUsed || []).map((l) => <option value={l.code}>{l.name}</option>)}</select></label>}
          {r.profile && <label class="row" style="gap:6px; font-size:13px">Break down by <select class="select" style="width:auto" value={by} onChange={(x) => setBy(x.currentTarget.value)}><option value="">—</option>{Object.entries(PROFILE_LABELS).map(([k, l]) => <option value={k}>{l}</option>)}</select></label>}
        </div>
        <div class="row" style="gap:8px"><Button loading={xl === 'xlsx'} onClick={() => dl('xlsx')}><Icon name="download" size={15} />Excel</Button><Button loading={xl === 'csv'} onClick={() => dl('csv')}><Icon name="download" size={15} />CSV: respondents</Button>
          {e.design.questions.some((q) => q.type === 'conjoint') && <Button loading={xl === 'tasks'} onClick={() => dl('tasks')}><Icon name="download" size={15} />CSV: choice tasks</Button>}
          {e.design.questions.some((q) => q.type === 'inbox') && <Button loading={xl === 'vignettes'} title="One row per respondent and case, with the written reasons (free text: may contain personal data)" onClick={() => dl('vignettes')}><Icon name="download" size={15} />CSV: case decisions</Button>}
          <Button loading={xl === 'codebook'} onClick={() => dl('codebook')}><Icon name="download" size={15} />Codebook</Button></div>
      </div>
      {me?.role === 'admin' && <ResearchExports e={e} />}
      {!r.total ? <div class="card"><Empty icon="chart" title="No responses yet" text="Results appear here as soon as the first person completes the study." /></div> : <>
        {r.findings?.length > 0 && <section class="card card__pad stack" style="gap:10px"><div class="row" style="justify-content:space-between"><h2 style="font-size:15px; margin:0">Key findings</h2><span class="muted" style="font-size:12.5px">Worked out automatically from the numbers below — check before quoting</span></div>
          <ul class="findings">{r.findings.map((f) => <li class={f.strong ? 'is-strong' : ''}><span class="muted" style="font-size:12px; display:block">{f.question}</span>{f.text}</li>)}</ul></section>}
        <p class="muted" style="font-size:12.5px; margin:0">Bars show shares or means; black lines are 95% confidence intervals. In choice games, 50% means a feature made no difference. Exports: Excel (everything, with a codebook sheet), one row per respondent (CSV), one row per tool shown in every choice task (CSV), and the codebook.</p>
        {r.questions.filter((q) => q.inbox).map((q) => <InboxResult q={q} arm2={r.arm2} minN={r.minN} />)}
        {r.questions.filter((q) => !q.id.startsWith('p_') && q.perVersion).map((q) => <QuestionResult q={q} multi={multi} minN={r.minN} />)}
        {r.breakdown && <section class="card card__pad stack"><h2 style="font-size:15px; margin:0">By {r.breakdown.prompt.toLowerCase()}</h2>
          <div class="table-wrap"><table class="t t--mini"><thead><tr><th>Group</th><th class="num">n</th>{(r.breakdown.groups.find((g) => g.questions.length)?.questions ?? []).map((q) => <th>{q.prompt.slice(0, 40)}</th>)}</tr></thead>
            <tbody>{r.breakdown.groups.map((g) => <tr><td>{g.label}</td><td class="num">{g.n}</td>{g.questions.map((q) => {
              const pv = q.perVersion[0] || {};
              const cell = pv.mean != null ? pv.mean : pv.options ? pv.options.slice().sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0))[0] : null;
              return <td>{cell == null ? '—' : typeof cell === 'number' ? `mean ${cell}` : `${cell.label} ${cell.pct}%`}</td>;
            })}</tr>)}</tbody></table></div>
          <p class="muted" style="font-size:12px; margin:0">Most common answer (or mean) per group, all versions together.</p></section>}
        {r.questions.filter((q) => q.id.startsWith('p_')).length > 0 && <details class="card card__pad"><summary style="font-weight:700; cursor:pointer">Who took part (core profile)</summary><div class="stack" style="margin-top:12px">{r.questions.filter((q) => q.id.startsWith('p_')).map((q) => <QuestionResult q={q} multi={false} />)}</div></details>}
      </>}
      {e.design.questions.some((q) => q.type === 'inbox' && q.inbox?.benchmark) && <Arm2Panel e={e} me={me} />}
      <Publish e={e} />
    </div>
  );
}

// ---------------------------------------------------------------- publishing
function Publish({ e }) {
  const [text, setText] = useState(e.results_summary || '');
  const [busy, setBusy] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const draft = async () => {
    if (text.trim() && !confirm('Replace the summary you have written with a new draft?')) return;
    setDrafting(true); const r = await api('POST', `/experiments/${e.id}/draft-summary`); setDrafting(false);
    if (!r.ok) return toast(errText(r), 'bad');
    if (!r.data.summary) return toast('Not enough answers yet for a summary (small groups stay hidden).', 'bad');
    setText(r.data.summary); toast(r.data.source === 'ai' ? 'Draft written by AI from the key findings — check every number before publishing' : 'Draft assembled from the key findings (AI not available)');
  };
  if (e.status !== 'closed') return <div class="notice notice--info"><Icon name="info" size={16} />Results can be published on the website and in the app once the study is closed. Only aggregates are shown; groups smaller than the minimum size and all free-text answers stay private.</div>;
  const go = async (path, body) => { setBusy(true); const r = await api('POST', `/experiments/${e.id}/${path}`, body); setBusy(false); if (!r.ok) return toast(r.data?.error === 'invalid' ? 'Write a summary of at least 20 characters.' : errText(r), 'bad'); toast(path === 'publish-results' ? 'Results published' : 'Results taken offline'); location.reload(); };
  return (
    <section class="card"><div class="card__head"><h2>Publish the results</h2>{e.results_public && <span class="tag">Published {fmtDate(e.results_published_at)}</span>}</div>
      <div class="card__pad stack">
        <p class="muted" style="margin:0">Publishes a results page on the website and in the app: your summary, every question’s shares or means with 95% confidence intervals, tests between versions, and a link to the pre-registration. Flagged responses are left out; groups below the minimum size, attention checks and free text are never shown.</p>
        <Field label="Summary for the public" hint="Two or three sentences in plain language. Say it is a self-selected sample."><textarea class="textarea" value={text} onInput={(x) => setText(x.currentTarget.value)} maxLength={2000} /></Field>
        <div><Button size="sm" loading={drafting} onClick={draft}><Icon name="note" size={14} />Draft from the findings</Button> <span class="muted" style="font-size:12.5px">Uses the AI writer on the key findings only (no individual answers); falls back to a plain draft. You edit and publish it.</span></div>
        <div class="row" style="gap:8px">
          <Button variant="primary" loading={busy} onClick={() => go('publish-results', { summary: text.trim() })}>{e.results_public ? 'Update the published results' : 'Publish results'}</Button>
          {e.results_public && <Button variant="ghost" onClick={() => { if (confirm('Take the published results offline? The results page leaves the website and the app at once; you can publish again later.')) go('unpublish-results'); }}>Take offline</Button>}
        </div>
      </div>
    </section>
  );
}

function ConsentChoice({ s, locked, set }) {
  const c = s.consent;
  const put = (p) => { const n = { ...(c || { agreeLabel: 'I agree to take part', declineLabel: 'I do not agree', declineMessage: 'You chose not to take part. Nothing has been recorded. Thank you for your time.' }), ...p }; for (const k of Object.keys(n)) if (n[k] === undefined) delete n[k]; set({ consent: n }); };
  return (
    <fieldset class="stack" style="gap:8px; border:0; padding:0; margin:0">
      <label class="check"><input type="checkbox" disabled={locked} checked={!!c} onChange={(x) => (x.currentTarget.checked ? put({}) : set({ consent: undefined }))} /><span><strong>Explicit consent choice</strong> — two buttons under the consent text, in your own words. “Do not agree” ends the study politely; only the number of refusals is kept, nothing else.</span></label>
      {c && <div class="grid" style="grid-template-columns:repeat(auto-fit, minmax(240px, 1fr)); gap:10px">
        <Field label="Button: agree"><input class="input" maxLength={120} disabled={locked} value={c.agreeLabel} onInput={(x) => put({ agreeLabel: x.currentTarget.value })} /></Field>
        <Field label="Button: do not agree" hint="Empty: no refusal button."><input class="input" maxLength={120} disabled={locked} value={c.declineLabel || ''} onInput={(x) => put({ declineLabel: x.currentTarget.value || undefined })} /></Field>
        <div style="grid-column:1/-1"><Field label="Message after “do not agree”"><input class="input" maxLength={600} disabled={locked} value={c.declineMessage || ''} onInput={(x) => put({ declineMessage: x.currentTarget.value || undefined })} /></Field></div>
        <div style="grid-column:1/-1"><Field label="Tick box that must be ticked before the agree button works (optional)"><input class="input" maxLength={400} disabled={locked} value={c.checkLabel || ''} onInput={(x) => put({ checkLabel: x.currentTarget.value || undefined })} /></Field></div>
      </div>}
    </fieldset>
  );
}

// ---------------------------------------------------------------- study settings (part of the Design tab)
export function Settings({ design, locked, onChange }) {
  const s = design.settings || { profile: false, showResults: true };
  const set = (patch) => onChange({ settings: { ...s, ...patch } });
  return (
    <section class="card"><div class="card__head"><h2>Format and settings</h2></div>
      <div class="card__pad stack">
        <Field label="Format" hint={FORMATS[design.format || 'survey']?.hint}><select class="select" disabled={locked} value={design.format || 'survey'} onChange={(x) => onChange({ format: x.currentTarget.value })}>{Object.entries(FORMATS).map(([k, f]) => <option value={k}>{f.label}</option>)}</select></Field>
        <label class="check"><input type="checkbox" disabled={locked} checked={!!s.profile} onChange={(x) => set({ profile: x.currentTarget.checked })} /><span><strong>Add the core profile</strong> — four optional questions at the end (age band, gender, region, education) with the same codes in every study, so results can be broken down and compared across studies.</span></label>
        <label class="check"><input type="checkbox" disabled={locked} checked={s.showResults !== false} onChange={(x) => set({ showResults: x.currentTarget.checked })} /><span><strong>Show “how others answered”</strong> after submitting (choice and rating questions, once at least 20 people have answered). Switch off for experiments where it could influence later respondents.</span></label>
        <Field label="Quota per version (optional)" hint="Stop assigning a version once it has this many responses. Leave empty to use only the overall target."><input class="input" style="max-width:180px" type="number" min="10" disabled={locked} value={s.quotaPerVersion ?? ''} onInput={(x) => set({ quotaPerVersion: x.currentTarget.value ? Number(x.currentTarget.value) : undefined })} /></Field>
        <ConsentChoice s={s} locked={locked} set={set} />
        {design.conditions.length > 1 && <Field label="How respondents are assigned to versions" hint="The server decides; the respondent’s browser has no say."><select class="select" style="max-width:520px" disabled={locked} value={s.allocation || 'balanced'} onChange={(x) => set({ allocation: x.currentTarget.value === 'simple' ? 'simple' : undefined })}><option value="balanced">Balanced — the version with the fewest answers first</option><option value="simple">Equal probability — an independent random draw for each respondent</option></select></Field>}
        {design.questions.some((q) => q.gate) && <label class="check"><input type="checkbox" disabled={locked} checked={s.gates !== false} onChange={(x) => set({ gates: x.currentTarget.checked ? undefined : false })} /><span><strong>Screening gates active</strong> — the study ends politely for answers marked as a gate ({design.questions.filter((q) => q.gate).map((q) => q.label || q.id).join('; ')}). Switch off to test a general sample: everyone continues. Previews always go past the gates.</span></label>}
        {design.questions.some((q) => q.gate) && <Field label="Message on the end screen after a gate"><textarea class="textarea" disabled={locked} value={s.ineligible || ''} onInput={(x) => set({ ineligible: x.currentTarget.value || undefined })} /></Field>}
        <label class="check"><input type="checkbox" disabled={locked} checked={!!s.embargo} onChange={(x) => set({ embargo: x.currentTarget.checked || undefined })} /><span><strong>Keep the plan confidential during fieldwork</strong> — the public pre-registration page shows only that a plan was fixed, with its fingerprint; the question, hypotheses, plan and versions appear when the study is closed. For studies where knowing them would change how people answer.</span></label>
        <label class="check"><input type="checkbox" disabled={locked} checked={s.markOptional !== false} onChange={(x) => set({ markOptional: x.currentTarget.checked ? undefined : false })} /><span><strong>Mark questions that may be skipped with “(optional)”</strong>. Switch off when nothing may be added to the wording of a question.</span></label>
        <fieldset class="stack" style="gap:6px; border:0; padding:0; margin:0"><legend style="font-weight:600; font-size:13px; margin-bottom:4px">Count on the progress page (one-choice questions, e.g. country and sector)</legend>
          <div class="row" style="gap:14px">{design.questions.filter((q) => q.type === 'single' && q.id).map((q) => <label class="check"><input type="checkbox" disabled={locked || (!(s.breakdowns || []).includes(q.id) && (s.breakdowns || []).length >= 4)} checked={(s.breakdowns || []).includes(q.id)} onChange={(x) => { const next = x.currentTarget.checked ? [...(s.breakdowns || []), q.id] : (s.breakdowns || []).filter((b) => b !== q.id); set({ breakdowns: next.length ? next : undefined }); }} />{q.label || q.prompt.slice(0, 40)}</label>)}
            {!design.questions.some((q) => q.type === 'single' && q.id) && <span class="muted" style="font-size:12.5px">Save a one-choice question first.</span>}</div></fieldset>
        <p class="muted" style="font-size:12.5px; margin:0">The study closes automatically when the target number of responses is reached. Responses are flagged (never deleted) when they are too fast, give the same answer everywhere, or fail an attention check.</p>
      </div>
    </section>
  );
}
