// The frame of a database record page (Dec 2026): a clear hierarchy around the record's own fields.
//   main  — status chips, the title, the summary, the record's standing notes and its own fields (children, unchanged),
//           then "Sources and quotations" (each source with its quoted passage), the dated steps, related records
//           (confirmed links, both directions, both public — plus the Knowledge Engine's stated links when there are any),
//           and the dated public changes;
//   side  — the evidence class (Knowledge Engine), the version history (stored versions, first recorded, last change),
//           the citation with a copy button, print, and the list of sections on this page.
// Published records only (the public detail endpoint); print and phone layouts in styles/dbviz.css.
import '../../styles/dbviz.css';
import { useState } from 'preact/hooks';
import { W, fmtDate, useJson } from './lib.js';
import { safeUrl } from '../observatory/lib.js';
import { RecordSheet } from '../ds/record/RecordSheet.jsx';
import FieldProvenance from './FieldProvenance.jsx';   // values backfilled from the source, with their quotation and check (Track B1)   // the record as an annotated sheet (design pass, part 2); "Plain page" shows this frame as it was

const RW = W.record;
// Where a record of each database is read (for a Knowledge Engine link, which names the dataset and the id only).
const PAGE = { enforcement: '/enforcement/record/?id=', evaluations: '/evaluations/record/?id=', 'impact-assessments': '/impact-assessments/record/?id=',
  'standards-implementation': '/standards-implementation/record/?id=', accountability: '/accountability/record/?id=', 'law-and-standards': '/intelligence-hub/record/?id=',
  'incident-map': '/registry/incident-map/case/?id=', 'algorithm-register': '/intelligence-hub/algorithm-register/system/?id=' };
const pageOf = (o) => (PAGE[o.dataset] ? `${PAGE[o.dataset]}${encodeURIComponent(o.id)}` : null);
export default function RecordFrame({ r, T, dataset, base, chips = [], notes = [], children }) {
  const R = T.record, C = T.common;
  const meta = useJson(`/v1/records/${dataset}/${encodeURIComponent(r.id)}/meta`);
  const graph = useJson(`/v1/graph/records/obs_records/${encodeURIComponent(r.id)}`);
  const [copied, setCopied] = useState(false);
  const ke = meta.data?.record, hist = meta.data?.history;
  const related = r.related ?? [];
  const seen = new Set(related.map((x) => x.id));
  const stated = (graph.data?.edges ?? []).filter((e) => e.other?.kind === 'record' && e.other?.id && !seen.has(e.other.id) && pageOf(e.other));
  const url = typeof location !== 'undefined' ? `${location.origin}${base}record/?id=${r.id}` : `https://aipolicy.ai${base}record/?id=${r.id}`;
  const cite = RW.citeText.replace('{year}', (r.published_at ?? '').slice(0, 4) || String(new Date().getFullYear())).replace('{title}', r.title).replace('{name}', C.name).replace('{id}', r.id)
    .replace('{url}', url).replace('{date}', new Date().toISOString().slice(0, 10));
  const copy = async () => { try { await navigator.clipboard.writeText(cite); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* the text stays selectable */ } };
  const toc = [['rec-facts', RW.keyFacts], ['rec-sources', R.sources ?? RW.sources], ...(r.events?.length ? [['rec-steps', R.steps]] : []), ...(related.length || stated.length ? [['rec-related', R.related]] : []), ...(r.changes?.length ? [['rec-changes', R.changes]] : [])];
  // The annotated sheet's notes: the first source and its quotation, the date the status was recorded at, the public changes.
  const srcs = r.sources ?? [], qi = srcs.findIndex((s) => s.quote);
  const sheet = { sources: srcs, quote: qi >= 0 ? { text: srcs[qi].quote, lang: srcs[qi].language, supports: srcs[qi].supports } : null,
    date: r.status_as_of ? { label: R.fields?.statusAsOf, value: r.status_as_of } : null,
    changes: (r.changes ?? []).map((c) => ({ date: c.date, kind: c.change, note: c.note })) };
  return (
    <RecordSheet dataset={dataset} id={r.id} title={r.title} datasetName={C.name} {...sheet} version={r.record_version ?? null} publishedAt={r.published_at} updatedAt={r.updated_at} lastChecked={r.last_checked}
      cite={cite} page={`${base}record/?id=${r.id}`} api={`/v1/${dataset}/records/${encodeURIComponent(r.id)}`} corrections={dataset}>
    <article class="dv-rec" data-record={r.id}>
      <div class="dv-rec__main">
        <div class="dv-chips">{chips.filter(Boolean).map((c) => <span class={`dv-chip dv-chip--${c.tone ?? 'plain'}`}>{c.label}</span>)}<span class="dv-chip">{r.id}</span></div>
        <h2 class="dv-rec__t">{r.title}</h2>
        {r.summary && <p class="dv-rec__lead">{r.summary}</p>}
        {notes.filter(Boolean).map((n) => <p class="dv-note" role="note"><strong>{n}</strong></p>)}
        <section class="dv-rec__sec dv-rec__fields" id="rec-facts" aria-labelledby="rec-facts-h">
          <h2 id="rec-facts-h">{RW.keyFacts}</h2>
          {children}
        </section>
        <FieldProvenance items={r.field_provenance} />
        <section class="dv-rec__sec" id="rec-sources" aria-labelledby="rec-sources-h">
          <h2 id="rec-sources-h">{R.sources ?? RW.sources} <span class="dv-muted">{r.sources?.length ?? 0}</span></h2>
          <ol class="dv-srcs">{(r.sources ?? []).map((s, i) => (
            <li data-anchor={i === 0 ? 'source' : undefined}>
              <div class="dv-srcs__t">{safeUrl(s.url) ? <a href={safeUrl(s.url)} rel="noopener noreferrer">{s.title ?? s.url}</a> : s.title}</div>
              <div class="dv-srcs__m">{[s.publisher, s.date && fmtDate(s.date), s.type_label].filter(Boolean).join(' · ')}
                {s.official && <span class="dv-chip dv-chip--ok">{R.official ?? RW.official}</span>}
                {s.licence && <span data-licence>{` · ${R.licence}: ${s.licence}`}</span>}</div>
              {s.quote && <blockquote class="dv-quote" data-anchor={i === qi ? 'quote' : undefined}>{s.quote}</blockquote>}
            </li>))}</ol>
        </section>
        {r.events?.length > 0 && (
          <section class="dv-rec__sec" id="rec-steps" aria-labelledby="rec-steps-h">
            <h2 id="rec-steps-h">{R.steps}</h2>
            <ol class="dv-steps">{r.events.map((e) => <li><time datetime={e.date ?? undefined}>{e.date ? fmtDate(e.date) : '—'} · {e.type_label}</time>{e.description}</li>)}</ol>
          </section>
        )}
        {(related.length > 0 || stated.length > 0) && (
          <section class="dv-rec__sec" id="rec-related" aria-labelledby="rec-related-h">
            <h2 id="rec-related-h">{R.related}</h2>
            <ul class="dv-rel-list">
              {related.map((x) => <li><small>{x.relation_label ?? x.relation}{x.dataset ? ` · ${RW.datasetNames?.[x.dataset] ?? x.dataset}` : ''}</small>{x.url ? <a href={x.url}>{x.title}</a> : x.title}</li>)}
              {stated.map((e) => <li><small>{e.label}{e.other.dataset ? ` · ${RW.datasetNames?.[e.other.dataset] ?? e.other.dataset}` : ''}</small><a href={pageOf(e.other)}>{e.other.title}</a></li>)}
            </ul>
          </section>
        )}
        {r.changes?.length > 0 && (
          <section class="dv-rec__sec" id="rec-changes" aria-labelledby="rec-changes-h" data-rs-plain>
            <h2 id="rec-changes-h">{R.changes}</h2>
            <ol class="dv-steps">{r.changes.map((c) => <li><time datetime={c.date ?? undefined}>{c.date ? fmtDate(c.date) : '—'} · {c.change}</time>{c.note}</li>)}</ol>
          </section>
        )}
        <p class="dv-sub">{R.correction}</p>
      </div>
      <aside class="dv-rec__side" data-rs-plain>
        {ke?.evidence_class && <div class="dv-rec__card"><h2>{RW.evidence}</h2><p><strong>{W.evidenceClasses[ke.evidence_class] ?? ke.evidence_class}</strong></p><p class="dv-sub dv-sub--small">{W.summary.evidenceNote}</p></div>}
        <div class="dv-rec__card">
          <h2>{RW.history}</h2>
          <ul>
            {hist?.versions != null && <li>{RW.versions.replace('{n}', hist.versions)}</li>}
            {r.published_at && <li>{RW.published}: {fmtDate(r.published_at)}</li>}
            {(hist?.last_change_at ?? r.updated_at) && <li>{RW.lastChange}: {fmtDate(hist?.last_change_at ?? r.updated_at)}</li>}
          </ul>
        </div>
        <div class="dv-rec__card" data-no-print>
          <h2>{RW.cite}</h2>
          <p class="dv-cite">{cite}</p>
          <p style="display:flex;gap:14px;flex-wrap:wrap;margin:0"><button type="button" class="dv-link" onClick={copy}>{copied ? RW.copied : RW.copy}</button>
            <button type="button" class="dv-link" onClick={() => window.print()}>{RW.print}</button></p>
        </div>
        <nav class="dv-rec__card dv-rec__toc" aria-label={RW.onThisPage} data-no-print>
          <h2>{RW.onThisPage}</h2>
          <ul>{toc.map(([id, t]) => <li><a href={`#${id}`}>{t}</a></li>)}</ul>
        </nav>
      </aside>
    </article>
    </RecordSheet>
  );
}
