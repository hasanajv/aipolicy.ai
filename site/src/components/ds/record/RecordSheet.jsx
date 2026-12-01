// The record as an annotated sheet (design pass, part 2; design/design-pass/record.html). One component for every
// database record page: Law & Standards, Enforcement, Incident Map, Algorithm Register, Impact Assessments, Evaluations,
// Accountability, Standards and (in its compact form, ObservationNotes) a governance observation.
//
//   <RecordSheet dataset="enforcement" id={r.id} title={r.title} datasetName="…" sources={[…]} quote={{ text, lang, supports }}
//     date={{ label, value, basis }} changes={[{ date, kind, note }]} version={7} publishedAt updatedAt lastChecked
//     cite="…" page="/enforcement/record/?id=…" api="/v1/enforcement/records/…" corrections="enforcement">
//     …the page's existing record layout, unchanged…
//   </RecordSheet>
//
// The children ARE the sheet: the existing layout is rendered once and stays the page's content (and its SEO text). The
// component adds, around it, numbered notes with leader lines to the place they describe, a footer with the record's
// title block and stamps, the version history as a timeline and the cite block. "Plain page" folds all of that away
// and shows the existing layout exactly as before.
//   * Points on the sheet: put data-anchor="source" | "quote" | "date" on the existing elements (the class, the checks
//     and the approval are anchored by this component). A missing point only loses its line; the note stays.
//   * Elements of the existing layout that the sheet replaces (its own evidence, history and cite boxes, its change
//     list): mark them data-rs-plain; they are shown in the plain view only, so nothing is said twice.
//   * What a note says: components/ds/record/model.js. Only what the API records for this record; the verification
//     notes (class, approval) appear once GET /v1/records/:dataset/:id/meta has answered.
//   * Without JavaScript the sheet and the notes that the page's own data carries are complete; the switch is hidden.
// Wording: content/record-sheet.json (DRAFT). Styles: styles/ds-record.css.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import S from '../../../content/record-sheet.json';
import W from '../../../content/dbviz.json';
import { API_BASE, apiEnabled } from '../../../lib/api.js';
import { useJson } from '../../dbviz/lib.js';
import { Brand } from '../../Brand.jsx';
import { Callout, Tick } from '../Callout.jsx';
import { LeaderLines } from '../LeaderLines.jsx';
import { Stamp } from '../Stamp.jsx';
import { TitleBlock } from '../TitleBlock.jsx';
import { DimensionLine } from '../DimensionLine.jsx';
import { enhance } from '../enhance.js';
import { approvalOf, checksOf, notesOf, bibtex, day, fillIn } from './model.js';
import '../../../styles/ds.css';
import '../../../styles/ds-record.css';

const N = S.notes, VIEW_KEY = 'aipolicy_record_view';
const useIso = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const safe = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.toString() : null; } catch { return null; } };

function NoteBody({ k, model, ke }) {
  if (k === 'source') {
    const s = model.sources[0], T = N.source;
    return (<>
      <p>{s.official ? T.official : T.other}</p>
      <p class="ds-mono">{[s.publisher, s.type_label, s.official && T.official_tag, s.link_ok === true && s.last_checked && fillIn(T.linkOk, { date: day(s.last_checked) })].filter(Boolean).join(' · ')}</p>
      {model.sources.length > 1 && <p class="ds-mono">{fillIn(T.count, { n: model.sources.length })}</p>}
    </>);
  }
  if (k === 'quote') return (<><p>{N.quote.text}</p>{model.quote.supports && <p class="ds-mono">{N.quote.supports}: {model.quote.supports}</p>}</>);
  if (k === 'date') return (<><p><b>{model.date.label}:</b> {day(model.date.value)}</p><p>{N.date.text}</p>{model.date.basis && <p class="ds-mono">{N.date.basis}: {model.date.basis}</p>}</>);
  if (k === 'class') {
    const c = ke.evidence_class;
    return c ? <p><b>{W.evidenceClasses[c] ?? c}.</b> {N.class.text}</p> : <p>{N.class.none}</p>;
  }
  if (k === 'checks') {
    const { done, open } = checksOf(model, ke);
    return (<>
      <p>{N.checks.text}</p>
      {done.length > 0 && <ul>{done.map((t) => <Tick>{t}</Tick>)}</ul>}
      {open.length > 0 && <><p class="rs-open__h">{N.checks.notDone}</p><ul class="rs-open">{open.map((t) => <li><span class="rs-dash" aria-hidden="true"></span><span>{t}</span></li>)}</ul></>}
    </>);
  }
  if (k === 'approval') {
    const a = N.approval[approvalOf(ke)] ?? N.approval.unknown;
    return (<>
      <p><b>{a.head}.</b> {a.text}</p>
      {model.publishedAt && <p class="ds-mono">{fillIn(N.approval.published, { date: day(model.publishedAt) })}</p>}
    </>);
  }
  return null;
}

/** The version history as a dated timeline: the public changes, oldest first, then the next monthly update as an open point. */
function Timeline({ model, hist, corrections }) {
  const T = S.timeline;
  let items = [...(model.changes ?? [])].filter((c) => c.date).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  if (!items.length && hist?.first_recorded_at) {
    items = [{ date: hist.first_recorded_at, title: T.first }];
    if (hist.last_change_at && hist.last_change_at.slice(0, 10) !== hist.first_recorded_at.slice(0, 10)) items.push({ date: hist.last_change_at, title: T.last });
  }
  if (!items.length && model.publishedAt) items = [{ date: model.publishedAt, kind: 'added' }];
  if (!items.length) return null;
  const versions = hist?.versions ?? null;
  return (
    <section class="rs-tl" aria-labelledby="rs-tl-h">
      <div class="ds-sec-head"><div><p class="ds-key">{T.key}</p><h2 id="rs-tl-h">{T.title}</h2></div>
        {(versions != null || model.changes?.length > 0) && <p>{versions != null && (versions === 1 ? T.storedOne : fillIn(T.stored, { n: versions }))}{versions > 1 && model.changes?.length > 0 && model.changes.length < versions ? ` ${T.publicOnly}` : ''}</p>}</div>
      <ol class="rs-tl__list" aria-label={T.label}>
        {items.map((c, i) => (
          <li class="rs-tl__i">
            <time class="rs-tl__d ds-mono" datetime={String(c.date).slice(0, 10)}>{day(c.date)}</time><span class="rs-tl__dot" aria-hidden="true"></span>
            <h3>{c.title ?? T.change[c.kind] ?? c.kind ?? T.change.updated}</h3>
            {c.note && <p>{c.note}</p>}
            {i === items.length - 1 && model.version != null && <span class="ds-tag">v{model.version} · {T.current}</span>}
          </li>))}
        <li class="rs-tl__i rs-tl__i--next"><span class="rs-tl__d ds-mono" aria-hidden="true">&nbsp;</span><span class="rs-tl__dot" aria-hidden="true"></span><h3>{T.next}</h3><p>{T.nextText}</p></li>
      </ol>
      {corrections && <p class="ds-note rs-tl__corr">{T.correction} <a href={`/corrections/?dataset=${encodeURIComponent(corrections)}&id=${encodeURIComponent(model.id)}`}>{T.correctionLink}</a>. {T.correctionAfter}</p>}
    </section>
  );
}

/** Cite and download: the citation with a copy button, BibTeX, the record's JSON from the public API, print. No account. */
function UseIt({ model, cite }) {
  const U = S.use, [copied, setCopied] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(cite); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* the text stays selectable */ } };
  const bib = bibtex({ id: model.id, title: model.title, datasetName: model.datasetName, url: model.url, year: (model.publishedAt ?? '').slice(0, 4), version: model.version });
  return (
    <section class="rs-use" aria-labelledby="rs-use-h">
      <p class="ds-key">{U.key}</p><h2 id="rs-use-h">{U.title}</h2>
      <pre class="rs-cite" tabIndex={0} data-citation>{cite}</pre>
      <div class="rs-use__btns" data-no-print>
        <button class="ds-btn ds-btn--ink rs-btn" type="button" onClick={copy}><span aria-live="polite">{copied ? U.copied : U.copy}</span></button>
        <a class="ds-btn ds-btn--line rs-btn" href={`data:application/x-bibtex;charset=utf-8,${encodeURIComponent(bib)}`} download={`${model.id}.bib`}>{U.bibtex}</a>
        {apiEnabled && model.api && <a class="ds-btn ds-btn--line rs-btn" href={`${API_BASE}${model.api}`} rel="nofollow">{U.json}</a>}
        <button class="ds-btn ds-btn--line rs-btn rs-print" type="button" onClick={() => window.print()}>{U.print}</button>
      </div>
      <p class="ds-note">{U.note}</p>
    </section>
  );
}

export function RecordSheet({ dataset, id, title, datasetName, sources = [], quote = null, date = null, changes = [], version = null, publishedAt = null, updatedAt = null, lastChecked = null,
  cite, page, api, corrections, children }) {
  const meta = useJson(apiEnabled && dataset && id ? `/v1/records/${dataset}/${encodeURIComponent(id)}/meta` : null);
  const ke = meta.data?.record ?? null, hist = meta.data?.history ?? null;
  const [view, setView] = useState('annotated');
  const box = useRef(null);
  const name = datasetName ?? W.record.datasetNames?.[dataset] ?? dataset;
  const url = `${typeof location !== 'undefined' ? location.origin : 'https://aipolicy.ai'}${page ?? ''}`;
  const model = { dataset, id, title, datasetName: name, sources, quote, date, changes, version, publishedAt, updatedAt, lastChecked, api, url };
  const notes = notesOf(model, ke);
  const citation = cite ?? fillIn(W.record.citeText, { year: (publishedAt ?? '').slice(0, 4) || new Date().getFullYear(), title, name, id: version != null ? `${id}, ${fillIn(S.use.versionSuffix, { n: version })}` : id, url, date: new Date().toISOString().slice(0, 10) });
  const annotated = view === 'annotated';

  // the reader's choice of view is kept on this device
  useEffect(() => { try { if (localStorage.getItem(VIEW_KEY) === 'plain') setView('plain'); } catch { /* private mode */ } }, []);
  const choose = (v) => { setView(v); try { localStorage.setItem(VIEW_KEY, v); } catch { /* not kept */ } };

  // Numbers on the sheet's points, the notes placed beside their points, and the leader lines (components/ds/enhance.js).
  const sig = `${view}|${notes.map((x) => x.key).join(',')}`;
  useIso(() => {
    const el = box.current; if (!el) return undefined;
    const draw = el.querySelector('[data-ds-leaders]');
    // hydration may have removed the overlay a first enhance() added: set it up again
    if (draw && !draw.querySelector(':scope > .ds-leaders__svg')) draw.removeAttribute('data-ds-drawn');
    enhance(el);
    el.querySelectorAll('[data-rs-n]').forEach((a) => a.removeAttribute('data-rs-n'));
    notes.forEach((x) => { const a = el.querySelector(`[data-anchor="${x.key}"]`); if (a) a.setAttribute('data-rs-n', x.n); });
    const place = () => {
      const on = draw && getComputedStyle(draw).getPropertyValue('--ds-leaders').trim() !== 'off';
      el.querySelectorAll('.rs-col').forEach((col) => {
        const list = [...col.querySelectorAll(':scope > [data-lead]')];
        list.forEach((n) => { n.style.marginTop = ''; });
        if (!on) return;
        list.forEach((n) => {
          const a = el.querySelector(`[data-anchor="${n.dataset.lead}"]`); if (!a) return;
          const want = a.getBoundingClientRect().top - n.getBoundingClientRect().top - 11 + Math.min(a.getBoundingClientRect().height / 2, 16);
          if (want > 1) n.style.marginTop = `${Math.round(want + (parseFloat(getComputedStyle(n).marginTop) || 0))}px`;
        });
      });
      draw?.dsRedraw?.();
    };
    place();
    const sheet = el.querySelector('.rs-doc');
    let raf = 0;
    const later = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(place); };
    const ro = 'ResizeObserver' in window && sheet ? new ResizeObserver(later) : null;
    ro?.observe(sheet);
    addEventListener('resize', later);
    document.fonts?.ready?.then(later);
    return () => { ro?.disconnect(); removeEventListener('resize', later); cancelAnimationFrame(raf); };
  }, [sig]);

  const col = (side) => notes.filter((x) => x.side === side).map((x) => (
    <Callout n={x.n} title={x.title} lead={x.key} as="h3" class={`rs-note rs-note--${x.key}`}><NoteBody k={x.key} model={model} ke={ke} /></Callout>));
  const changed = hist?.last_change_at ?? updatedAt;
  return (
    <div class={`rs ${annotated ? 'is-annotated' : 'is-plain'}`} ref={box} data-rs data-view={view}>
      <div class="rs-tools" data-no-print data-no-justify>
        <a class="rs-tools__m" href="/how-we-verify/">{S.howto.method} →</a>
        <div class="rs-switch" role="group" aria-label={S.view.label}>
          <button type="button" aria-pressed={annotated ? 'true' : 'false'} onClick={() => choose('annotated')}>{S.view.annotated}</button>
          <button type="button" aria-pressed={annotated ? 'false' : 'true'} onClick={() => choose('plain')}>{S.view.plain}</button>
        </div>
      </div>
      <LeaderLines class="rs-drawing">
        <div class="rs-col rs-col--l" data-no-justify>
          <div class="rs-howto"><p class="ds-key">{S.howto.key}</p><p>{S.howto.text}</p><DimensionLine>{fillIn(S.howto.notes, { n: notes.length })}</DimensionLine></div>
          {col('l')}
        </div>
        <div class="rs-doc">
          {ke && <p class="rs-head"><span class="rs-head__k">{S.sheet.class}</span><span class="ds-tag ds-tag--ev" data-anchor="class">{W.evidenceClasses[ke.evidence_class ?? 'not_classified'] ?? ke.evidence_class}</span></p>}
          {children}
          <footer class="rs-foot" aria-label={S.sheet.record} data-no-justify>
            {publishedAt && <span class="rs-foot__s" data-anchor="approval"><Stamp title={S.sheet.published} lines={[day(publishedAt)]} /></span>}
            <TitleBlock title={<Brand />} tag={S.sheet.record} cells={[id, version != null ? fillIn(S.sheet.version, { n: version }) : '—', name, changed ? fillIn(S.sheet.changed, { date: day(changed) }) : '—']} />
            {(ke?.verification?.last_verified_at ?? lastChecked) && <span class="rs-foot__s" data-anchor="checks"><Stamp tone="teal" title={ke?.verification?.last_verified_at && ke.verification.last_verified_basis === 'sources_last_read' ? S.sheet.sourcesLastRead ?? 'Sources last read' : S.sheet.lastChecked} lines={[day(ke?.verification?.last_verified_at ?? lastChecked)]} /></span>}
          </footer>
        </div>
        <div class="rs-col rs-col--r" data-no-justify>{col('r')}</div>
      </LeaderLines>
      <div class="rs-after" data-no-justify>
        <Timeline model={model} hist={hist} corrections={corrections} />
        <UseIt model={model} cite={citation} />
      </div>
    </div>
  );
}

/**
 * The compact form, for a value that is one of many on a page (a governance observation): the same notes as a
 * numbered list under the value, folded into a native <details> (it works without JavaScript). No leader lines.
 *   <ObservationNotes notes={[{ title, text, mono }]} dataset="governance-implementation" id={o.id} />
 * With `dataset` and `id`, the evidence class and the approval basis of this one value are read from the common
 * record layer when the reader opens the notes (one request per opened value, never one per row of the page).
 */
export function ObservationNotes({ notes, dataset, id, summary = S.observation.summary }) {
  const [open, setOpen] = useState(false);
  const meta = useJson(open && apiEnabled && dataset && id != null ? `/v1/records/${dataset}/${encodeURIComponent(id)}/meta` : null);
  const ke = meta.data?.record ?? null;
  const a = ke ? N.approval[approvalOf(ke)] ?? N.approval.unknown : null;
  const list = [...notes.filter(Boolean),
    ke && { title: N.class.title, text: ke.evidence_class ? `${W.evidenceClasses[ke.evidence_class] ?? ke.evidence_class}. ${N.class.text}` : N.class.none },
    a && { title: N.approval.title, text: `${a.head}. ${a.text}` }].filter(Boolean);
  if (!list.length) return null;
  return (
    <details class="rs-obs" data-no-justify onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{summary}</summary>
      <ol class="rs-obs__list">{list.map((x, i) => (
        <li><span class="ds-num" aria-hidden="true">{i + 1}</span><div><b>{x.title}</b>{x.text && <p>{x.text}</p>}{x.mono && <p class="ds-mono">{x.mono}</p>}</div></li>))}</ol>
    </details>
  );
}
export default RecordSheet;
