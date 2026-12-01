// "What changed in the text" (/ai-law-provisions/changes/?law=…; S2, docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md
// §2.10). Per law: the texts of the law as a timeline (stage, date, standing label, official link); "Compare [text A]
// with [text B]"; the questions grouped by class (the answer differs / the recorded dates, amounts or lists differ /
// same answer, other words / no change found, folded / cannot be compared), each with both answers and both
// quotations side by side; the sentence that aipolicy does not rate a change under every comparison; set apart, the
// corrections by aipolicy to this law (never shown as a change of the law), linked to the corrections log.
// Classes name what differs. Values keep the neutral marks of the matrix; no arrow and no colour says a direction.
// Data: GET /v1/law-provisions/laws/{id}/changes (404 while the history is not public: then the page says so).
// Wording DRAFT: content/law-provisions-changes.json.
import { useEffect, useState } from 'preact/hooks';
import { API_BASE } from '../../lib/api.js';
import { apiEnabled, fill, fmtDate, readState, useJson, writeState } from '../dbviz/lib.js';
import H from '../../content/law-provisions-changes.json';
import LIVE from '../../content/law-provisions-history-live.json';
import T from '../../content/law-provisions.json';
import { Value } from './marks.jsx';
import { stageLabel, standingLabel } from './HistoryStrip.jsx';
import '../../styles/ds.css';
import '../../styles/provisions-ds.css';

const ORDER = ['answer_differs', 'recorded_values_differ', 'same_answer_other_words', 'not_comparable', 'unchanged'];
const KEYS = ['law', 'from', 'to'];
const basisText = (b) => H.ui[`basis_${b}`] ?? b;

function Side({ v, t }) {
  if (!v) return <div class="tc-side tc-side--none"><p class="ds-note">{H.ui.noAnswer}</p></div>;
  return (
    <div class="tc-side">
      <p class="tc-side__t">{stageLabel(t)}{t?.text_date ? ` · ${fmtDate(t.text_date)}` : ''}</p>
      <p class="tc-side__v"><Value v={v.value} size={14} />{v.articles && <span class="mx-art">{v.articles}</span>}</p>
      {v.quote && <blockquote class="ds-quote tc-quote" lang={v.quote_language || 'en'}>“{v.quote}”</blockquote>}
      {v.quote_translation && <p class="mx-tr"><span class="mx-tr__k">{T.cell.translation}</span> {v.quote_translation}</p>}
      {Object.keys(v.structured ?? {}).length > 0 && <p class="tc-side__s">{Object.entries(v.structured).map(([k, x]) => `${k.replace(/_/g, ' ')}: ${Array.isArray(x) ? x.map((y) => (typeof y === 'object' ? Object.values(y).join(' ') : y)).join('; ') : x}`).join(' · ')}</p>}
      <p class="tc-side__m">{fill(H.ui.coded, { date: fmtDate(v.coded_on) })}{v.approved_on ? ` · ${fill(H.ui.approved, { date: fmtDate(v.approved_on) })}` : ''} · {basisText(v.approval_basis)}</p>
    </div>
  );
}

function Question({ q, from, to }) {
  return (
    <article class={`tc-q tc-q--${q.class}`}>
      <header class="tc-q__h"><h4>{q.label}</h4><span class="ds-tag tc-cls">{H.classes[q.class]}</span>{q.corrected_on && <span class="tc-corr">{fill(H.corrections.correctedOn, { date: fmtDate(q.corrected_on) })}</span>}</header>
      <div class="tc-q__sides"><Side v={q.from} t={from} /><Side v={q.to} t={to} /></div>
    </article>
  );
}

function Timeline({ tvs, cur }) {
  return (
    <ol class="tc-tl" aria-label={H.ui.timeline}>
      {tvs.map((t) => { const s = standingLabel(t); return (
        <li class={`tc-tl__i${t.id === cur ? ' is-current' : ''}${t.standing !== 'law' ? ' is-notlaw' : ''}`}>
          <span class="tc-tl__dot" aria-hidden="true"></span>
          <p class="tc-tl__stage">{stageLabel(t)}</p>
          <p class="tc-tl__date">{t.text_date ? fill(H.ui.dated, { date: fmtDate(t.text_date) }) : ''}</p>
          {t.official_ref && <p class="tc-tl__ref">{t.official_ref}</p>}
          {s && <p class="tc-tl__standing">{s}</p>}
          {t.effective_from && t.standing === 'law' && <p class="tc-tl__eff">{fill(H.ui.inEffect, { date: fmtDate(t.effective_from) })}</p>}
          {t.is_current && <span class="ds-tag hs-cur">{H.marks.current}</span>}
          <a class="tc-tl__src" href={t.source_url} target="_blank" rel="noopener noreferrer">{H.ui.official} <span aria-hidden="true">↗</span></a>
        </li>); })}
    </ol>
  );
}

function Picker() {
  const laws = LIVE.laws ?? [];
  return (
    <section class="ds-wrap ds-wrap--r tc-pick">
      <div class="ds-sec-head"><div><p class="ds-key">{H.strip.key}</p><h2>{H.page.choose}</h2></div><p>{H.page.chooseIntro}</p></div>
      <ul class="tc-pick__l">{laws.map((l) => <li><a class="ds-btn ds-btn--line" href={`?law=${encodeURIComponent(l.law_id)}`}>{l.short_name} <span class="tc-pick__j">{l.jurisdiction}</span></a></li>)}</ul>
    </section>
  );
}

export default function TextChanges() {
  const [st, setSt] = useState(null);
  useEffect(() => { setSt(readState(KEYS)); }, []);
  const set = (patch) => setSt((s) => { const n = { ...s, ...patch }; writeState(n, KEYS); return n; });
  const law = st?.law;
  const qs = new URLSearchParams({ ...(st?.from ? { from: st.from } : {}), ...(st?.to ? { to: st.to } : {}) }).toString();
  const { data, error, loading } = useJson(apiEnabled && law ? `/v1/law-provisions/laws/${encodeURIComponent(law)}/changes${qs ? `?${qs}` : ''}` : null);
  if (!st) return null;
  if (!apiEnabled) return <p class="mx-state">{T.states.offline}</p>;
  if (!law) return <Picker />;
  if (error === 404) return <p class="mx-state">{H.page.noLaw}</p>;
  if (error && !data) return <p class="mx-state" role="alert">{H.page.error}</p>;
  if (!data) return <p class="mx-state" aria-busy={loading ? 'true' : undefined}>{H.page.loading}</p>;
  const tvs = data.text_versions ?? [];
  const c = data.comparison;
  const cur = tvs.find((t) => t.is_current)?.id;
  const byClass = (k) => (c?.questions ?? []).filter((x) => x.class === k);
  const total = c?.questions?.length ?? 0;
  const csvLaw = `${API_BASE}/v1/law-provisions/history.csv?laws=${encodeURIComponent(law)}`, csvAll = `${API_BASE}/v1/law-provisions/history.csv`;
  return (
    <div class="tc-root" data-no-justify>
      <div class="ds-wrap ds-wrap--r">
        <p class="tc-law"><b>{data.law.short_name}</b> · {data.law.jurisdiction} · <a href={data.law.record_page}>{T.cell.record}</a></p>
        <section class="tc-sec" aria-labelledby="tc-tl-h">
          <p class="ds-key ds-key--ink" id="tc-tl-h">{H.ui.timeline}</p>
          <Timeline tvs={tvs} cur={cur} />
        </section>
        {(data.links ?? []).map((k) => <p class="tc-link">{k.basis === 'aipolicy_grouping' ? H.links.grouping : fill(H.links.stated, { law: k.from_law })}{k.quote ? ` “${k.quote}”` : ''}</p>)}
        {!c ? <p class="mx-state">{H.page.one}</p> : (
          <>
            <form class="tc-cmp" onSubmit={(e) => e.preventDefault()}>
              <label><span>{H.ui.compare}</span>
                <select value={c.from.id} onChange={(e) => set({ from: e.currentTarget.value })}>{tvs.filter((t) => t.id !== c.to.id).map((t) => <option value={t.id}>{stageLabel(t)}{t.text_date ? ` · ${fmtDate(t.text_date)}` : ''}</option>)}</select></label>
              <label><span>{H.ui.with}</span>
                <select value={c.to.id} onChange={(e) => set({ to: e.currentTarget.value })}>{tvs.filter((t) => t.id !== c.from.id).map((t) => <option value={t.id}>{stageLabel(t)}{t.text_date ? ` · ${fmtDate(t.text_date)}` : ''}</option>)}</select></label>
            </form>
            <ul class="tc-counts" aria-label={H.ui.show}>
              {ORDER.map((k) => <li><b>{c.counts[k] ?? 0}</b>{H.classes[k]}</li>)}
            </ul>
            <p class="tc-standing"><b>{H.standingSentence}</b></p>
            {ORDER.filter((k) => k !== 'unchanged').map((k) => byClass(k).length > 0 && (
              <section class="tc-group" aria-labelledby={`tc-g-${k}`}>
                <h3 id={`tc-g-${k}`}>{H.classes[k]} <span class="tc-group__n">{fill(H.ui.counts, { n: byClass(k).length, total })}</span></h3>
                {byClass(k).map((q) => <Question q={q} from={c.from} to={c.to} />)}
              </section>))}
            {byClass('unchanged').length > 0 && (
              <details class="tc-group tc-group--fold">
                <summary>{fill(H.ui.foldUnchanged, { n: byClass('unchanged').length })}</summary>
                {byClass('unchanged').map((q) => <Question q={q} from={c.from} to={c.to} />)}
              </details>)}
            <p class="tc-standing">{H.standingSentence}</p>
            <section class="ds-band ds-band--tint tc-corrections" aria-labelledby="tc-c-h">
              <h3 id="tc-c-h">{H.corrections.title}</h3>
              <p>{H.corrections.text}</p>
              {c.corrections.length === 0 ? <p class="ds-note">{H.corrections.none}</p> : (
                <ul class="tc-corr-l">{c.corrections.map((v) => {
                  const q = c.questions.find((x) => x.provision === v.pid.split('/')[1]?.split('@')[0]);
                  return <li><b>{q?.label ?? v.pid}</b> · {fmtDate(v.published_on)} · {stageLabel(tvs.find((t) => t.id === v.text_version.id))}: {v.change_reason} <Value v={v.value} size={12} /></li>; })}</ul>)}
              <a href="/corrections/">{H.corrections.log} →</a>
            </section>
          </>
        )}
        <p class="tc-method">{H.methodSentence} <a href="/ai-law-provisions/methodology/#changes-over-time">{H.ui.methodLink} →</a></p>
        <div class="tc-dl"><a class="ds-btn ds-btn--ink mx-btn-s" href={csvLaw}>{H.ui.downloadLaw}</a><a class="ds-btn ds-btn--line mx-btn-s" href={csvAll}>{H.ui.downloadAll}</a><a class="tc-dl__back" href={`/ai-law-provisions/?law=${encodeURIComponent(law)}`}>{H.ui.matrixLink}</a></div>
      </div>
    </div>
  );
}
