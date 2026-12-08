// The Observatories arm (owner decision of 1 Dec 2026: observatories are monitoring PRODUCTS, not views of the databases;
// docs/OBSERVATORIES.md §0). /observatories/ shows the six as distinct products — what each tracks and its latest
// activity — and says in one line how they differ from the databases. /observatories/<slug>/ has the same six parts for
// every observatory: What's new this month · Trackers · Indicators & timelines · Monthly briefing · Sources & method ·
// Related in our databases, with a sticky in-page nav.
// Data: the public API (published items only) or, in the owner's review preview build (PUBLIC_OBS_REVIEW_PREVIEW=1, never
// production), the collected candidates baked in at build time, under a prominent label. Nothing is invented: no sample
// items, no placeholder numbers; empty states say honestly what happens next. Wording: content/arms/observatories.json (DRAFT).
import { on, shown } from '../../lib/features.js';
import { useEffect, useMemo, useState } from 'preact/hooks';
import O from '../../content/arms/observatories.json';
import EMPTY from '../../content/empty-states.json';   // honest empty states (Track A, 8 Dec 2026)
const emptyNote = (map, key) => (map[key] ? EMPTY.notes[map[key]] : null);
import { sourceFor, scopedSource, useGet, dateText, monthText, num, rangeText, fill, plainQuote } from './obs/data.js';
import { ChartCard } from './obs/Charts.jsx';
import { TrackersSection } from './obs/Trackers.jsx';
import { QuestionFigure } from './obs/Figures.jsx';
import { TitleBlock } from '../ds/TitleBlock.jsx';
import { StatusChip } from '../ds/StatusChip.jsx';
import { Brand } from '../Brand.jsx';
import { API_BASE, apiEnabled } from '../../lib/api.js';
import ObsExplore from '../explorer/ObsExplore.jsx';   // "Explore records": the full explorer over the trackers (owner, 2 Dec 2026)
import XT from '../../content/explorer.json';
import '../../styles/explorer.css';

import DV from '../../content/dbviz.json';
const RENAMED = DV.record.renamed ?? {};   // approved names of merged databases (final review 8 Dec 2026)
const strip = (s) => String(s ?? '').replace(/^DRAFT — /, '');

export function PreviewBanner({ generated }) {
  return (
    <div class="obs-preview" role="note" data-no-justify>
      <p class="obs-preview__title"><span class="obs-preview__dot" aria-hidden="true" />{O.preview.banner}</p>
      <p class="obs-preview__text">{O.preview.text}{generated ? ` (${dateText(generated.slice(0, 10))})` : ''}</p>
    </div>
  );
}

// ------------------------------------------------------------------ /observatories/
/** The four observatories (Phase 1 regrouping, 7 Dec 2026). Each is made from parts; a part that shows a former observatory
 *  view reads that view's API entry (slug unchanged). The card adds up the parts: published items, latest activity, trackers.
 *  In the review preview the counts are of collected items (labelled). */
// A part with a `scope` shows only its own trackers of the view (e.g. the AI Geopolitics view is split between two parts).
const scoped = (x, p) => {
  if (!x || !p.scope) return x;
  const trackers = (x.trackers ?? []).filter((t) => (p.scope.trackers ?? []).includes(t.key));
  return { ...x, trackers, planned: [], published_items: trackers.reduce((n, t) => n + (t.items ?? 0), 0), latest_activity: trackers.length ? x.latest_activity : null };
};
const mergeParts = (o, byKey) => {
  const ps = (o.parts ?? []).filter((p) => p.api && shown(p));
  const xs = ps.map((p) => scoped(byKey[p.api], p)).filter(Boolean).filter((x, i, a) => a.findIndex((y) => y === x) === i);
  if (!xs.length) return undefined;
  const latest = xs.map((x) => x.latest_activity).filter(Boolean).sort().pop() ?? null;
  return {
    stage: xs.some((x) => x.stage === 'active') ? 'active' : xs[0].stage,
    trackers: xs.flatMap((x) => x.trackers ?? []),
    planned: xs.flatMap((x) => x.planned ?? []),
    latest_activity: latest,
    published_items: xs.reduce((n, x) => n + (x.published_items ?? 0), 0),
  };
};

export function ObservatoryCards({ preview }) {
  const [s, set] = useState(preview ? { state: 'ok', data: preview } : { state: apiEnabled ? 'loading' : 'offline', data: null });
  useEffect(() => {
    if (preview || !apiEnabled) return;
    let live = true;
    fetch(`${API_BASE}/v1/observatories`, { credentials: 'omit', referrerPolicy: 'no-referrer' })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status))).then((d) => live && set({ state: 'ok', data: d })).catch(() => live && set({ state: 'failed', data: null }));
    return () => { live = false; };
  }, []);
  const byKey = Object.fromEntries((s.data?.items ?? []).map((x) => [x.key, x]));
  return (
    <ul class="obs-products" data-observatories={s.state} data-no-justify>
      {O.items.map((o) => {
        const x = mergeParts(o, byKey);
        const active = x?.stage === 'active';
        const trackers = x?.trackers ?? [];
        return (
          <li class={`obs-product${active ? ' is-active' : ''}`} data-observatory={o.slug}>
            <p class="obs-product__top"><span class="obs-product__num">{o.num}</span>
              {O.card.stage[x?.stage ?? 'in_build'] && <span class={`obs-stage obs-stage--${x?.stage ?? 'in_build'}`}>{O.card.stage[x?.stage ?? 'in_build']}</span>}</p>
            <h3 class="obs-product__name"><a href={`/observatories/${o.slug}/`}>{o.name}</a></h3>
            <p class="obs-product__text">{o.short}</p>
            <div class="obs-product__tracks">
              <p class="obs-product__k">{active ? O.card.tracks : O.card.plannedTracks}</p>
              <ul>{active && !trackers.length ? (o.parts ?? []).filter(shown).map((p) => <li>{p.label}</li>)
                : active ? [...trackers].sort((a, b) => (b.items > 0) - (a.items > 0)).map((t) => <li>{t.label}{t.items != null && (t.items === 0 && emptyNote(EMPTY.trackers, t.key) ? <span class="obs-product__n obs-product__n--none">{EMPTY.label}</span> : <span class="obs-product__n">{num(t.items)}</span>)}</li>)
                : (x?.planned?.length ? x.planned : (o.parts ?? []).flatMap((p) => O.views.find((v) => v.api === p.api)?.monitors ?? [])).map((t) => <li>{t}</li>)}</ul>
            </div>
            <p class="obs-product__foot">
              <span class="obs-product__activity">
                {s.state === 'loading' ? O.loading : s.state === 'ok' && x?.latest_activity
                  ? <>{O.card.latest}: <strong>{dateText(x.latest_activity)}</strong> · {num(x.published_items)} {preview ? O.preview.state.candidate.toLowerCase() : O.card.published}</>
                  : emptyNote(EMPTY.cards, o.slug) ?? O.card.noActivity}
              </span>
              {active && <a class="obs-product__explore" href={`/observatories/${o.slug}/?tab=explore`}>{XT.ui.open} <span aria-hidden="true">→</span></a>}
              <span class="obs-product__open" aria-hidden="true">{O.card.open} →</span>
            </p>
          </li>
        );
      })}
    </ul>
  );
}

// ------------------------------------------------------------------ one observatory
// The monthly briefing is written with AI: its section is shown only once AI-written content operates (content/features.json).
const SECTIONS = ['summary', 'feed', 'trackers', 'indicators', ...(on('aiWriting') ? ['briefing'] : []), 'method', 'related'];
/** The page's parts: "Key questions" follows "At a glance" when the observatory defines questions (step 2). */
const sectionsOf = (ov, scope) => {
  const all = ov?.questions?.length ? ['summary', 'questions', ...SECTIONS.slice(1)] : SECTIONS;
  // a part of a view without trackers of its own (Phase 1 scope): its links and method only
  return scope && !(scope.trackers ?? []).length ? all.filter((k) => ['method', 'related'].includes(k)) : all;
};

function SectionHead({ id, title, intro, n }) {
  return (
    <header class="obs-sec__head">
      <p class="obs-sec__num" aria-hidden="true">{n === 0 ? '◆' : String(n).padStart(2, '0')}</p>
      <div><h2 class="obs-sec__title" id={`${id}-h`}>{title}</h2>{intro && <p class="obs-sec__intro">{intro}</p>}</div>
    </header>
  );
}

function Nav({ active, sections = SECTIONS }) {
  return (
    <nav class="obs-nav" aria-label={O.nav.label}>
      <ol>{sections.map((k, i) => <li><a href={`#${k}`} aria-current={active === k ? 'true' : undefined}><span aria-hidden="true">{i === 0 ? '◆' : String(i).padStart(2, '0')}</span>{O.nav[k]}</a></li>)}</ol>
    </nav>
  );
}

function FeedItem({ it }) {
  return (
    <li class={`obs-feed__item${it.review_state ? ` is-${it.review_state}` : ''}`}>
      <div class="obs-feed__when"><span class="obs-feed__date">{dateText(it.date)}</span><span class={`obs-kind obs-kind--${it.kind}`}>{it.kind_label}</span></div>
      <div class="obs-feed__body">
        <h3 class="obs-feed__title">{it.title}</h3>
        {it.actors?.length > 0 && <p class="obs-small">{it.actors.join(', ')}</p>}
        {it.event && <p class="obs-small"><strong>{O.feed.event}:</strong> {rangeText(it.event.start, it.event.end)}{it.event.location ? ` · ${it.event.location}` : ''}</p>}
        {it.quote && <blockquote class="obs-quote"><span class="obs-quote__label">{O.feed.inWords}</span>“{plainQuote(it.quote)}”</blockquote>}
        <p class="obs-item__meta">
          {it.source_url && <a href={it.source_url} target="_blank" rel="noopener noreferrer" class="obs-ext">{O.feed.source}: {(() => { try { return new URL(it.source_url).hostname.replace(/^www\./, ''); } catch { return it.source_url; } })()}</a>}
          {it.evidence_label && <span class="obs-evidence" title={it.evidence_status === 'announced_by_actor' ? O.feed.announcedNote : undefined}>{it.evidence_label}</span>}
          {it.review_state && <span class={`obs-state obs-state--${it.review_state}`}>{O.preview.state[it.review_state]}</span>}
        </p>
      </div>
    </li>
  );
}

/** "What's new" looks back at most three months (this month and the two before): older items are never shown as new
 *  (lead decision, 1 Dec 2026). */
const freshSince = () => { const d = new Date(); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 2, 1)).toISOString().slice(0, 7); };
const fresh = (items) => (items ?? []).filter((it) => String(it.date ?? '').slice(0, 7) >= freshSince());
function NothingNew() {
  return <div class="obs-empty"><p>{O.feed.nothingNew} <a href="#trackers">{O.feed.seeTrackers} →</a></p></div>;
}

/** Where an empty state leads (usability hand-off, 1 Dec 2026): the trackers on this page and the related databases —
 *  both always on the page, so the links always work. */
function EmptyLinks() {
  return <p class="obs-empty-links"><a href="#trackers">{O.feed.seeTrackers} →</a> <a href="#related">{O.empty.related} →</a></p>;
}

function Feed({ src }) {
  const [month, setMonth] = useState(null);
  const [all, setAll] = useState(false);
  const r = useGet(src, `/feed${month ? `?month=${month}` : ''}`);
  const d = r.data;
  if (r.state === 'offline') return <p class="obs-small">{O.offline}</p>;
  if (r.state === 'failed') return <p class="obs-small" role="alert">{O.failed}</p>;
  if (!d) return <p class="obs-small" aria-busy="true">{O.loading}</p>;
  if (!d.recent?.length) return <div class="obs-empty"><p>{O.feed.empty}</p><EmptyLinks /></div>;
  const months = (d.months ?? []).filter((m) => m.month >= freshSince());
  const cur = month ?? d.month;
  const recent = fresh(d.recent);
  if (!d.items.length && !recent.length && !month) return <NothingNew />;
  return (
    <div class="obs-feed">
      {months.length > 0 && (
        <div class="obs-months" role="group" aria-label={O.feed.month}>
          {[...new Set([d.month, ...months.map((m) => m.month)])].sort().reverse().slice(0, 3).map((m) => {
            const n = months.find((x) => x.month === m)?.items ?? 0;
            return <button type="button" class="obs-chip" aria-pressed={cur === m} onClick={() => { setMonth(m); setAll(false); }}>{m === new Date().toISOString().slice(0, 7) ? O.feed.thisMonth : monthText(m)} <span class="obs-chip__n">{num(n)}</span></button>;
          })}
        </div>
      )}
      {d.items.length ? <ol class="obs-feed__list">{d.items.slice(0, all ? 200 : 8).map((it) => <FeedItem it={it} />)}</ol> : (
        <>
          {recent.length ? <><p class="obs-small">{O.feed.emptyMonth}</p>
            <ol class="obs-feed__list">{recent.map((it) => <FeedItem it={it} />)}</ol></> : <NothingNew />}
        </>
      )}
      {d.items.length > 8 && <p class="obs-feed__more"><button type="button" aria-expanded={all} onClick={() => setAll(!all)}>{all ? O.feed.showFewer : O.feed.showAll.replace('{n}', num(d.items.length))}</button></p>}
    </div>
  );
}


/** "At a glance": the headline figures (each with its written rule), the lead chart and the month's first developments. */
function Summary({ src, overview, preview, o }) {
  const s = useGet(src, overview?.stage === 'active' ? '/summary' : null);
  const ind = useGet(src, overview?.lead_chart ? '/indicators' : null);
  const f = useGet(src, '/feed');
  const heads = (s.data?.headlines ?? []).filter((h) => h.tile !== false);
  const lead = ind.data?.charts?.find((c) => c.id === overview?.lead_chart);
  const items = fresh(f.data?.recent);
  const nothing = s.data && heads.every((h) => !h.value) && !items.length;
  if (src.mode === 'offline') return <p class="obs-small">{O.offline}</p>;
  if (overview && overview.stage !== 'active') return (
    <div class="obs-glance obs-glance--empty"><span class="obs-pulse" aria-hidden="true" /><div><p class="obs-glance__lead">{O.summary.inBuild}</p>
      <ul class="obs-glance__planned">{o.monitors.map((m) => <li>{m}</li>)}</ul><p class="obs-small">{O.trackers.inBuildNote}</p><EmptyLinks /></div></div>);
  if (!s.data) return <div class="obs-glance obs-glance--loading" aria-busy="true"><p class="obs-small">{s.state === 'failed' ? O.failed : O.loading}</p></div>;
  if (nothing) return <div class="obs-glance obs-glance--empty"><span class="obs-pulse" aria-hidden="true" /><div><p class="obs-glance__lead">{preview ? O.summary.emptyPreview : emptyNote(EMPTY.observatories, o?.api) ?? O.summary.empty}</p><EmptyLinks /></div></div>;
  return (
    <div class="obs-glance">
      <dl class="obs-heads" data-no-justify>
        {heads.map((h) => { const none = !h.value && !h.text && emptyNote(EMPTY.headlines, `${o?.api}/${h.id}`); return none ? (
          <div class={`obs-head obs-head--${h.kind} obs-head--none`}>
            <dt>{h.label}</dt>
            <dd><span class="obs-head__text">{EMPTY.label}</span></dd>
            <dd class="obs-head__basis">{none}</dd>
          </div>
        ) : (
          <div class={`obs-head obs-head--${h.kind}`}>
            <dt>{h.label}</dt>
            <dd>
              {h.kind === 'top' || h.kind === 'next' ? <span class="obs-head__text">{h.kind === 'next' ? String(h.text ?? '—').split(' — ')[0] : h.text ?? '—'}</span> : <span class="obs-head__value">{num(h.value)}</span>}
              {h.kind === 'share' && <span class="obs-head__of">{O.summary.of.replace('{n}', num(h.of))}</span>}
              {h.kind === 'share' && h.of > 0 && <span class="obs-head__meter" aria-hidden="true"><span style={`width:${(h.value / h.of) * 100}%`} /></span>}
              {h.kind === 'top' && h.text && <span class="obs-head__of">{num(h.value)} {O.summary.of.replace('{n}', num(h.of))}</span>}
              {h.kind === 'next' && h.date && <span class="obs-head__of">{rangeText(h.date, h.end_date)}</span>}
            </dd>
            <dd class="obs-head__basis">{strip(h.basis)}</dd>
          </div>
        ); })}
      </dl>
      <div class="obs-glance__body">
        {overview?.lead_chart && <div class="obs-glance__chart">{lead ? <ChartCard chart={lead} O={O} preview={!!preview} lead /> : <p class="obs-small">{ind.state === 'failed' ? O.failed : O.loading}</p>}</div>}
        <aside class="obs-glance__new is-dark" aria-labelledby="glance-new-h" data-no-justify>
          <h3 id="glance-new-h" class="obs-h4">{O.summary.whatsNew}</h3>
          {items.length ? <ol class="obs-glance__list">{items.slice(0, 4).map((it) => (
            <li><span class="obs-kind">{it.kind_label}</span><span class="obs-glance__date">{dateText(it.date)}</span>
              {it.kind === 'conference' ? <p class="obs-glance__t obs-glance__t--plain">{String(it.title).split(' — ')[0]}{it.event ? ` · ${rangeText(it.event.start, it.event.end)}` : ''}</p>
                : <p class="obs-glance__t">{it.quote ? ((q) => `“${q.length > 140 ? `${q.slice(0, 137)}…` : q}”`)(plainQuote(it.quote)) : it.title}</p>}
              <p class="obs-small">{it.actors?.join(', ')}</p></li>))}</ol> : <p class="obs-small">{f.data?.recent?.length ? O.feed.nothingNew : O.feed.empty}</p>}
          <a class="obs-glance__more" href="#feed">{O.summary.seeAll} →</a>
        </aside>
      </div>
    </div>
  );
}

/** One figure of a key question, as a sentence: the value computed by its written rule, its label and what it is out of. */
function Fact({ h }) {
  const Q = O.questions;
  // The percentage is the API's, by the platform's one rounding rule (api trackers/dates.ts sharePercent; methodology audit C6).
  const pct = h.percent_text ?? null;
  let figure;
  if (h.kind === 'share') figure = <><strong class="obs-fact__v">{num(h.value)}</strong> {fill(Q.of, { value: '', of: num(h.of) }).trim()}{pct != null && <span class="obs-fact__pct"> ({pct}%)</span>}</>;
  else if (h.kind === 'distinct' && h.of_distinct) figure = <><strong class="obs-fact__v">{num(h.value)}</strong> {fill(Q.of, { value: '', of: num(h.of) }).trim()}</>;
  else if (h.kind === 'rising' && h.insufficient) figure = <strong class="obs-fact__t">{Q.notYet}</strong>;
  else if (h.kind === 'rising') figure = <><strong class="obs-fact__v">{num(h.value)}</strong>{h.periods && <span class="obs-fact__pct"> · {fill(Q.period, { recent: `${monthText(h.periods.recent[0])} – ${monthText(h.periods.recent[1])}`, before: `${monthText(h.periods.before[0])} – ${monthText(h.periods.before[1])}` })}</span>}</>;
  else if (h.kind === 'next') figure = <strong class="obs-fact__t">{h.text ? String(h.text).split(' — ')[0] : '—'}{h.date ? ` · ${rangeText(h.date, h.end_date)}` : ''}</strong>;
  else if (h.kind === 'top') figure = <><strong class="obs-fact__t">{h.text ?? '—'}</strong> <span class="obs-fact__pct">({num(h.value)} {fill(Q.of, { value: '', of: num(h.of) }).trim()})</span></>;
  else figure = <strong class="obs-fact__v">{num(h.value)}</strong>;
  return (
    <div class="obs-fact">
      <p class="obs-fact__line">{figure}<span class="obs-fact__label">{h.label}</span></p>
      {h.insufficient && h.note && <p class="obs-fact__basis">{h.note}</p>}
      {h.kind === 'rising' && !h.insufficient && <p class="obs-fact__list">{h.values?.length ? h.values.map((v) => <span class="obs-tag">{v.label} <span class="obs-fact__pair">{num(v.before)} → {num(v.recent)}</span></span>) : Q.none}</p>}
      <p class="obs-fact__basis">{strip(h.basis)}</p>
    </div>
  );
}

/** "Key questions": one answer card per question — the figures computed by their written rules, the chart that answers
 *  it and the method. The charts shown here are not repeated under "Indicators & timelines". */
function KeyQuestions({ src, overview, preview }) {
  const s = useGet(src, overview?.questions?.length ? '/summary' : null);
  const ind = useGet(src, overview?.questions?.some((q) => q.charts?.length) ? '/indicators' : null);
  if (src.mode === 'offline') return <p class="obs-small">{O.offline}</p>;
  if (!s.data) return <p class="obs-small" aria-busy="true">{s.state === 'failed' ? O.failed : O.loading}</p>;
  const heads = Object.fromEntries((s.data.headlines ?? []).map((h) => [h.id, h]));
  const charts = Object.fromEntries((ind.data?.charts ?? []).map((c) => [c.id, c]));
  // A card spans the full width when its chart is wide (matrix, small multiples) or when it would stand alone in its row.
  const wideChart = (q) => (overview.charts ?? []).some((c) => q.charts?.includes(c.id) && (c.kind === 'matrix' || c.kind === 'multiples'));
  const wide = []; let col = 0;
  overview.questions.forEach((q, i) => {
    if (wideChart(q)) { wide[i] = true; col = 0; return; }
    const nextWide = i + 1 >= overview.questions.length || wideChart(overview.questions[i + 1]);
    wide[i] = col === 0 && nextWide; col = wide[i] ? 0 : (col + 1) % 2;
  });
  // A question is "empty" only when its figures and its charts both hold nothing (a question may have charts and no figure).
  const chartHasData = (c) => !!c && ((c.points?.length ?? 0) > 0 || (c.cells?.length ?? 0) > 0 || (c.bars ?? []).some((b) => b.total > 0)
    || (c.series ?? []).some((x) => (x.points ?? []).some((p) => p.n > 0)));
  const empty = (q) => (q.headlines ?? []).every((id) => !heads[id] || (!heads[id].value && !heads[id].text))
    && (!q.charts?.length || (ind.data && q.charts.every((id) => !chartHasData(charts[id]))));
  // Design pass of 1 Dec 2026: each question is a numbered figure (headline number, chart, Chart / Table / Method as
  // layers of one frame). A question without published data is not shown; in the review preview it stays, as a line.
  const shown = overview.questions.map((q, i) => ({ q, qn: i + 1 })).filter((z) => preview || !empty(z.q));
  if (!shown.length) return <p class="obs-empty-line">{O.questions.empty} <a href="#related">{O.empty.related} →</a></p>;
  let n = 0;
  return (
    <ol class="obs-figs" data-no-justify>
      {shown.map(({ q, qn }) => empty(q) ? (
        <li class="obs-question obs-question--empty" id={`q-${q.id}`}>
          <div class="obs-question__head"><p class="obs-question__num" aria-hidden="true">Q{qn}</p><h3 class="obs-question__title">{strip(q.question)}</h3></div>
          <p class="obs-empty-line">{O.summary.emptyPreview}</p>
        </li>
      ) : <QuestionFigure q={q} n={++n} qn={qn} heads={heads} charts={charts} O={O} overview={overview} preview={preview} loading={!ind.data && ind.state !== 'failed'} />)}
    </ol>
  );
}

function Indicators({ src, overview, preview }) {
  const r = useGet(src, overview?.charts?.length ? '/indicators' : null);
  if (!overview?.charts?.length) return <p class="obs-empty-line">{O.indicators.inBuild}</p>;
  if (r.state === 'failed') return <p class="obs-small" role="alert">{O.failed}</p>;
  if (!r.data) return <p class="obs-small">{O.loading}</p>;
  const wide = (c) => (c.kind === 'dots' || c.kind === 'multiples' || c.kind === 'matrix' ? 0 : 1);   // full-width charts first, the paired ones side by side
  // Never a chart twice on one page: the lead chart and the key questions' charts are shown above.
  const shown = new Set([overview.lead_chart, ...(overview.questions ?? []).flatMap((q) => q.charts ?? [])]);
  const rest = [...r.data.charts].filter((c) => !shown.has(c.id)).sort((a, b) => wide(a) - wide(b));
  if (!rest.length) return <p class="obs-empty-line">{O.indicators.allAbove}</p>;
  return <div class="obs-charts">{rest.map((c) => <ChartCard chart={c} O={O} preview={!!preview} />)}</div>;
}

function Briefing({ overview }) {
  return (
    <div class="obs-briefing">
      {O.briefing.badge && <p class="obs-briefing__badge is-dark">{O.briefing.badge}</p>}
      <p class="obs-briefing__lead">{O.briefing.placeholder}</p>
      <p class="obs-briefing__text">{O.briefing.text}</p>
      {overview?.briefing?.month && <p class="obs-small">{monthText(overview.briefing.month)}</p>}
    </div>
  );
}

function Method({ src }) {
  const r = useGet(src, '/method');
  const d = r.data;
  if (r.state === 'offline') return <p class="obs-small">{O.offline}</p>;
  if (!d) return <p class="obs-small">{r.state === 'failed' ? O.failed : O.loading}</p>;
  const groups = {};
  for (const s of d.sources) (groups[s.how] ??= []).push(s);
  const order = ['collected_monthly', 'read_by_person', ...Object.keys(groups).filter((k) => !['collected_monthly', 'read_by_person'].includes(k))];
  return (
    <div class="obs-method" data-no-justify>
      <div class="obs-method__col">
        <h3 class="obs-h3">{O.method.sourcesTitle}</h3>
        {order.filter((k) => groups[k]).map((k) => (
          <div class="obs-srcgroup"><h4 class="obs-h4">{O.method.how[k] ?? O.method.how.other} <span class="obs-tab__n">{groups[k].length}</span></h4>
            <ul class="obs-srclist">{groups[k].map((s) => <li>{s.website ? <a href={s.website} target="_blank" rel="noopener noreferrer">{s.name}</a> : s.name}
              {s.last_collected && <span class="obs-small"> · {O.method.lastCollected} {dateText(s.last_collected.slice(0, 10))}</span>}</li>)}</ul></div>
        ))}
      </div>
      <div class="obs-method__col">
        <h3 class="obs-h3">{O.method.rulesTitle}</h3>
        <ul class="obs-rules">{d.rules.map((x) => <li>{strip(x)}</li>)}</ul>
        {d.trackers.length > 0 && <><h3 class="obs-h3">{O.method.scopeTitle}</h3>
          <dl class="obs-dl">{d.trackers.map((t) => <div><dt>{t.label}</dt><dd>{t.scope}
            {t.inclusion?.length > 0 && <ul class="obs-rules obs-rules--inner">{t.inclusion.map((x) => <li>{strip(x)}</li>)}</ul>}</dd></div>)}</dl></>}
        {d.trackers.some((t) => t.upkeep) && <><h3 class="obs-h3">{O.method.upkeepTitle}</h3>
          <dl class="obs-dl">{d.trackers.filter((t) => t.upkeep).map((t) => <div><dt>{t.label}</dt><dd>
            <strong>{O.trackers.upkeepPath[t.upkeep.path] ?? t.upkeep.path}.</strong> {fill(O.trackers.load, { items: t.upkeep.load.items, minutes: num(t.upkeep.load.minutes) })}
            <br /><span class="obs-small"><strong>{O.trackers.onBreak}:</strong> {t.upkeep.onBreak}</span></dd></div>)}</dl></>}
        {d.charts.length > 0 && <><h3 class="obs-h3">{O.method.chartsTitle}</h3>
          <dl class="obs-dl">{d.charts.map((c) => <div><dt>{c.label}</dt><dd>{strip(c.rule)}</dd></div>)}</dl></>}
        {d.evidence_classes?.length > 0 && <><h3 class="obs-h3">{O.method.evidenceTitle}</h3>
          <dl class="obs-dl">{d.evidence_classes.map((c) => <div><dt>{O.evidenceClasses[c.code] ?? c.label}</dt><dd>{c.definition}</dd></div>)}</dl></>}
        {d.licence && <p class="obs-small"><strong>{O.method.licence}:</strong> <a href={d.licence.url}>{d.licence.name}</a></p>}
        {d.citation && <p class="obs-small"><strong>{O.method.cite}:</strong> {d.citation.replace('{year}', new Date().getFullYear()).replace('{edition}', O.method.editionWord ?? 'monthly edition').replace('{accessed}', dateText(new Date().toISOString().slice(0, 10)))}</p>}
      </div>
    </div>
  );
}

function Related({ src, o }) {
  const r = useGet(src, '/related');
  const items = r.data?.items;
  return (
    <div class="obs-related">
      <p class="obs-small">{O.related.note}</p>
      {items ? <ul class="obs-related__list">{items.map((x) => <li><a href={x.href}><span class="obs-related__name">{RENAMED[x.label] ?? x.label}</span><span class="obs-related__n">{num(x.published_records)} {O.related.records}</span><span aria-hidden="true">→</span></a></li>)}</ul>
        : r.state === 'offline' ? null : <p class="obs-small">{r.state === 'failed' ? O.failed : O.loading}</p>}
      {o.note && <p class="obs-note">{o.note}</p>}
    </div>
  );
}

/** One observatory's page body: the six parts in the same order for every observatory. */
// The observatory's four tabs (owner, 2 Dec 2026): Overview (at a glance, key questions, what's new, indicators, briefing,
// related databases), Explore records (the full explorer over the trackers' items), Trackers, Method. The tab is in the
// address (?tab=…); an old #section link opens the tab that holds it.
const TABS = ['overview', 'explore', 'trackers', 'method'];
const TAB_OF = { trackers: 'trackers', method: 'method' };
const tabFromUrl = () => {
  if (typeof location === 'undefined') return 'overview';
  const t = new URLSearchParams(location.search).get('tab');
  if (TABS.includes(t)) return t;
  if (new URLSearchParams(location.search).get('fx') === '1') return 'explore';
  return TAB_OF[location.hash.slice(1)] ?? 'overview';
};

export function ObservatoryView({ slug, preview, method, num: obsNum, scope }) {
  // `slug` names one of the former observatory views (O.views, = the API slug); `num` is the number of the observatory that shows it.
  const v = O.views.find((x) => x.slug === slug);
  // (the observatory's number arrives as `num`; renamed here so the number formatter num() is not shadowed)
  const o = obsNum ? { ...v, num: obsNum } : v;
  const src = useMemo(() => scopedSource(sourceFor(o.api, preview), scope), [o.api]);
  const tabs = scope && !(scope.trackers ?? []).length ? TABS.filter((t) => t !== 'explore' && t !== 'trackers') : TABS;
  const r = useGet(src, '');
  const ov = r.data;
  const [active, setActive] = useState('summary');
  const [tab, setTabState] = useState('overview');
  const fromUrl = () => { const t = tabFromUrl(); return tabs.includes(t) ? t : 'overview'; };
  useEffect(() => { setTabState(fromUrl()); const pop = () => setTabState(fromUrl()); addEventListener('popstate', pop); addEventListener('hashchange', pop); return () => { removeEventListener('popstate', pop); removeEventListener('hashchange', pop); }; }, []);
  const setTab = (t) => {
    const u = new URL(location.href);
    for (const k of [...u.searchParams.keys()]) if (/^(x|fx$)/.test(k) && t !== 'explore') u.searchParams.delete(k);
    if (t === 'overview') u.searchParams.delete('tab'); else u.searchParams.set('tab', t);
    u.hash = '';
    history.pushState(history.state, '', u.toString());
    setTabState(t);
  };
  const onTabKey = (e) => {
    const i = tabs.indexOf(tab);
    const go = (j) => { e.preventDefault(); const t = tabs[(j + tabs.length) % tabs.length]; setTab(t); setTimeout(() => document.getElementById(`obs-tab-${t}`)?.focus(), 0); };
    if (e.key === 'ArrowRight') go(i + 1); else if (e.key === 'ArrowLeft') go(i - 1); else if (e.key === 'Home') go(0); else if (e.key === 'End') go(tabs.length - 1);
  };
  const inTab = (k) => sections.includes(k) && (tab === 'overview' ? !['trackers', 'method'].includes(k) : tab === k);
  useEffect(() => {
    const head = document.querySelector('header.site-header');
    const set = () => document.documentElement.style.setProperty('--obs-top', `${head?.offsetHeight ?? 0}px`);
    set(); addEventListener('resize', set);
    const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) setActive(e.target.id); }, { rootMargin: '-30% 0px -60% 0px' });
    for (const k of sectionsOf(ov, scope)) { const el = document.getElementById(k); if (el) io.observe(el); }
    return () => { io.disconnect(); removeEventListener('resize', set); };
  }, [ov?.questions?.length]);
  const sections = sectionsOf(ov, scope);
  const n = (k) => sections.indexOf(k);
  const stage = ov?.stage ?? 'in_build';
  return (
    <div class="obs-page" data-state={r.state} data-stage={stage} data-mode={src.mode}>
      {preview && <PreviewBanner generated={preview.generated_at} />}
      <div class="obs-status obs-status--ds" data-no-justify>
        <TitleBlock title={<Brand />} tag={fill(O.titleBlock.tag, { num: o.num })} cells={[
          { k: O.titleBlock.collected, v: ov?.collection?.schedule ?? O.titleBlock.monthly },
          { k: O.status.collection, v: ov?.collection?.last_successful ? dateText(ov.collection.last_successful.slice(0, 10)) : O.status.notYet },
          { k: preview ? O.preview.state.candidate : O.status.published, v: ov ? num(ov.published_items) : '—' },
          // No "Not yet": when the API gives no latest date for this observatory's parts, the row is left out.
          ...(ov?.latest_activity ? [{ k: O.status.latest, v: dateText(ov.latest_activity) }] : []),
        ]} />
        {!preview && <StatusChip live={stage === 'active' && (ov?.published_items ?? 0) > 0} />}
      </div>
      <p class="obs-status__note">{O.status.schedule}</p>
      {r.state === 'offline' && <p class="obs-offline">{O.offline}</p>}
      {r.state === 'empty' && <p class="obs-offline">{O.failed}</p>}
      <div class="obs-tabs" role="tablist" aria-label={XT.tabs.label} onKeyDown={onTabKey}>
        {tabs.map((t) => <button type="button" role="tab" id={`obs-tab-${t}`} aria-selected={tab === t ? 'true' : 'false'} aria-controls="obs-tabpanel" tabindex={tab === t ? 0 : -1} onClick={() => setTab(t)}>{XT.tabs[t]}</button>)}
      </div>
      {tab === 'explore' ? (
        <div id="obs-tabpanel" role="tabpanel" aria-labelledby="obs-tab-explore">
          {stage === 'active' && ov ? <ObsExplore overview={ov} /> : <p class="obs-small">{r.state === 'offline' ? O.offline : O.loading}</p>}
        </div>
      ) : (
      <div class={`obs-layout${tab === 'overview' ? '' : ' obs-layout--single'}`} id="obs-tabpanel" role="tabpanel" aria-labelledby={`obs-tab-${tab}`}>
        {tab === 'overview' && <Nav active={active} sections={sections.filter(inTab)} />}
        <div class="obs-main">
          {inTab('summary') && <section class="obs-sec obs-sec--glance" id="summary" aria-labelledby="summary-h"><SectionHead id="summary" n={0} title={O.summary.title} intro={O.summary.intro} /><Summary src={src} overview={ov} preview={preview} o={o} /></section>}
          {sections.includes('questions') && inTab('questions') && <section class="obs-sec obs-sec--questions" id="questions" aria-labelledby="questions-h"><SectionHead id="questions" n={n('questions')} title={O.questions.title} intro={O.questions.intro} />
            <KeyQuestions src={src} overview={ov} preview={preview} /></section>}
          {inTab('feed') && <section class="obs-sec" id="feed" aria-labelledby="feed-h"><SectionHead id="feed" n={n('feed')} title={O.feed.title} intro={O.feed.intro} /><Feed src={src} /></section>}
          {inTab('trackers') && <section class="obs-sec" id="trackers" aria-labelledby="trackers-h"><SectionHead id="trackers" n={n('trackers')} title={O.trackers.title} intro={stage === 'active' ? O.trackers.intro : null} />
            {stage === 'active' && ov ? <TrackersSection src={src} overview={ov} O={O} preview={!!preview} /> : (
              <div class="obs-inbuild"><p class="obs-inbuild__lead">{O.trackers.inBuild}</p>
                <ul>{(ov?.planned?.length ? ov.planned : o.monitors).map((m) => <li>{m}</li>)}</ul>
                <p class="obs-small">{O.trackers.inBuildNote}</p></div>
            )}</section>}
          {inTab('indicators') && <section class="obs-sec" id="indicators" aria-labelledby="indicators-h"><SectionHead id="indicators" n={n('indicators')} title={O.indicators.title} intro={stage === 'active' ? O.indicators.intro : null} />
            {r.state === 'offline' ? <p class="obs-small">{O.offline}</p> : <Indicators src={src} overview={ov} preview={preview} />}</section>}
          {sections.includes('briefing') && inTab('briefing') && <section class="obs-sec" id="briefing" aria-labelledby="briefing-h"><SectionHead id="briefing" n={n('briefing')} title={O.briefing.title} /><Briefing overview={ov} /></section>}
          {inTab('method') && <section class="obs-sec" id="method" aria-labelledby="method-h"><SectionHead id="method" n={n('method')} title={O.method.title} intro={O.method.intro} />
            {method}
            {method ? <details class="ds-alt obs-method-live"><summary>{O.strata.live}</summary><p class="obs-small">{O.strata.liveIntro}</p><Method src={src} /></details> : <Method src={src} />}</section>}
          {inTab('related') && <section class="obs-sec" id="related" aria-labelledby="related-h"><SectionHead id="related" n={n('related')} title={O.related.title} /><Related src={src} o={o} /></section>}
        </div>
      </div>
      )}
    </div>
  );
}
