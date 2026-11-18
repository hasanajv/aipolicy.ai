// Small shared building blocks for the Intelligence Hub islands.
import { useState } from 'preact/hooks';
import { T, HUB, fmtDate, fmtPeriod, recordHref, countryHref, statusLabel, subtypeLabel, fill, flagOf, outcomeGroup, outcomeLabel, implLabel, num, safeUrl } from './lib.js';

const C = T.common;

export function State({ s, children, empty, emptyText }) {
  if (s.loading && !s.data) return <p class="hb-muted" role="status">{C.loading}</p>;
  if (s.error === 'offline') return <p class="hb-note">{C.offline}</p>;
  if (s.error) return <p class="hb-note" role="alert">{C.error}</p>;
  if (empty) return <p class="hb-empty">{emptyText ?? C.noVerified}</p>;
  return children;
}

/** Legal and other statuses as a labelled badge; the group (pre-adoption, adopted, applies, ended) sets the style. */
const GROUP = { announced: 'pre', under_consultation: 'pre', drafted: 'pre', introduced: 'pre', under_review: 'pre', adopted: 'adopted', published: 'adopted', in_force: 'applies', partially_applicable: 'applies', fully_applicable: 'applies', amended: 'applies', repealed: 'ended', withdrawn: 'ended', superseded: 'ended', expired: 'ended' };
export const StatusBadge = ({ meta, kind, status }) => (status ? <span class={`hb-status hb-status--${GROUP[status] ?? 'other'}`}>{statusLabel(meta, kind, status)}</span> : null);

const DATE_KEYS = ['announced_on', 'introduced_on', 'adopted_on', 'published_on', 'in_force_on', 'applicable_on'];
export function RecordRow({ r, meta, showCountry = true }) {
  const dates = DATE_KEYS.filter((k) => r[k]);
  return (
    <li class="hb-rec">
      <div class="hb-rec__top">
        <StatusBadge meta={meta} kind={r.kind} status={r.status} />
        <span class="hb-rec__type">{r.type_label ?? subtypeLabel(meta, r.kind, r.subtype)}{r.ai_relation ? ` · ${C.aiRelation[r.ai_relation]}` : ''}</span>
        {showCountry && r.country && <a class="hb-rec__country" href={r.country_slug ? countryHref(r.country_slug) : undefined}>{flagOf(r.country)} {r.country_name ?? r.country}</a>}
      </div>
      <h3 class="hb-rec__title"><a href={recordHref(r.id)}>{r.title}</a></h3>
      {r.original_title && r.original_title !== r.title && <p class="hb-rec__orig" lang={r.original_language || undefined}>{r.original_title}</p>}
      {r.summary && <p class="hb-rec__sum">{r.summary}</p>}
      <p class="hb-rec__meta">
        {dates.map((k) => <span>{T.record.dates[k]} {fmtDate(r[k])}</span>)}
        {r.institution_name && <span>{r.institution_name}</span>}
      </p>
      <p class="hb-rec__verify"><VerifyBadge meta={meta} outcome={r.verification_outcome} at={r.verification_at} />{r.implementation_state && r.implementation_state !== 'not_assessed' && <ImplBadge meta={meta} state={r.implementation_state} />}</p>
    </li>
  );
}

export function Pager({ page, total, pageSize, onPage }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <nav class="hb-pager" aria-label="Pages">
      <button type="button" class="hb-btn hb-btn--ghost" disabled={page <= 1} onClick={() => onPage(page - 1)}>← {C.previous}</button>
      <span>{fill(C.page, { n: page, m: pages })}</span>
      <button type="button" class="hb-btn hb-btn--ghost" disabled={page >= pages} onClick={() => onPage(page + 1)}>{C.next} →</button>
    </nav>
  );
}

export const Count = ({ n }) => <p class="hb-count" role="status">{n === 1 ? C.result1 : fill(C.results, { n: n.toLocaleString('en') })}</p>;

export function Select({ label, value, onChange, options, any = C.all }) {
  return (
    <label class="hb-field"><span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.currentTarget.value)}>
        {any != null && <option value="">{any}</option>}
        {options.map(([v, l]) => <option value={v}>{l}</option>)}
      </select>
    </label>
  );
}

export function ShareButton() {
  const [done, set] = useState(false);
  return <button type="button" class="hb-btn hb-btn--ghost" onClick={async () => { try { await navigator.clipboard.writeText(location.href); set(true); setTimeout(() => set(false), 2000); } catch { /* clipboard blocked */ } }}>{done ? C.copied : C.share}</button>;
}

export const Ext = ({ href, children }) => (safeUrl(href) == null ? <span>{children}</span> : <a href={safeUrl(href)} target="_blank" rel="noopener noreferrer">{children}<span class="visually-hidden"> (opens in a new tab)</span></a>);

// ---------------------------------------------------------------- verification
const V = T.verify;
/** The actual verification outcome as words, with the date of that decision. Never a bare tick: the shape before the
 *  label (filled, half, hollow, triangle) repeats what the colour says. */
export function VerifyBadge({ meta, outcome, at, label }) {
  const g = outcomeGroup(outcome);
  return (
    <span class={`hb-vf hb-vf--${g}`} data-outcome={outcome ?? 'not_verified'}>
      <i aria-hidden="true" /><span>{label ?? outcomeLabel(meta, outcome)}</span>{at && <time datetime={at}>{fmtDate(at)}</time>}
    </span>
  );
}
export const ImplBadge = ({ meta, state }) => <span class={`hb-impl hb-impl--${state}`}>{V.implPrefix}: {implLabel(meta, state)}</span>;

/** What every verification label means (definitions from the API, so the page and the methodology never differ). */
export function VerifyLegend({ meta, open = false, impl = false }) {
  const o = meta?.verificationOutcomes;
  return (
    <details class="hb-legendbox" open={open}>
      <summary>{V.legendTitle}</summary>
      {o ? <dl class="hb-vf-legend">
        {Object.entries(o).map(([k, v]) => <div><dt><VerifyBadge meta={meta} outcome={k} /></dt><dd>{v.definition}</dd></div>)}
        <div><dt><VerifyBadge meta={meta} outcome={null} /></dt><dd>{meta.notVerified?.definition}</dd></div>
      </dl> : <p class="hb-small hb-muted">{C.loading}</p>}
      {impl && meta?.implementationStates && <><p class="hb-small" style="margin:14px 0 6px;font-weight:700">{V.implLegend}</p><dl class="hb-vf-legend">{Object.entries(meta.implementationStates).map(([k, v]) => <div><dt><ImplBadge meta={meta} state={k} /></dt><dd>{v.definition}</dd></div>)}</dl></>}
      <p class="hb-small" style="margin:12px 0 0"><a href={`${HUB}/methodology/#verification`}>{V.legendMore} →</a></p>
    </details>
  );
}

/** One live figure with its denominator and, on tap or click, its definition. */
export function Indicator({ i, href }) {
  if (!i) return null;
  return (
    <div class="hb-ind" data-stat>
      <p class="hb-ind__value"><strong data-value={i.value}>{num(i.value)}</strong>{i.of != null && <span class="hb-ind__of" data-of={i.of}> {fill(V.of, { n: num(i.of) })}</span>}</p>
      <p class="hb-ind__label">{href ? <a href={href}>{i.label}</a> : i.label}</p>
      {i.of != null && i.of_label && <p class="hb-ind__den">{fill(V.ofLabel, { n: num(i.of), what: i.of_label })}</p>}
      <details class="hb-def"><summary title={i.definition}>{V.definition}</summary><p>{i.definition}</p></details>
    </div>
  );
}

/** The date of the latest monitoring run, kept apart from "last verified", which belongs to a single record. */
export function MonitoringLine({ monitoring, lastVerified }) {
  const run = monitoring?.last_run, dataset = monitoring?.dataset;
  return (
    <div class="hb-monitor" data-monitoring>
      <dl>
        <div><dt>{V.monitorRun}</dt><dd>{run ? <><time datetime={run.finished_at ?? run.started_at}>{fmtDate(run.finished_at ?? run.started_at)}</time>{run.period ? ` · ${fill(V.monitorPeriod, { period: fmtPeriod(run.period) })}` : ''}{run.status === 'partial' ? ` · ${V.monitorPartial}` : ''}</> : V.monitorNone}</dd></div>
        <div><dt>{V.recordVerified}</dt><dd>{lastVerified ?? monitoring?.last_record_verification ? <time datetime={lastVerified ?? monitoring.last_record_verification}>{fmtDate(lastVerified ?? monitoring.last_record_verification)}</time> : V.recordVerifiedNone}</dd></div>
        {dataset?.version && <div data-dataset><dt>{V.datasetVersion}</dt><dd>{dataset.version}{dataset.period ? ` · ${fmtPeriod(dataset.period)}` : ''}</dd></div>}
      </dl>
      <p>{V.monitorNote}</p>
    </div>
  );
}

/** Verification coverage as words first, then one stacked bar with a text legend (every class is also listed as text). */
export function VerifyBreakdown({ items, total }) {
  if (!total) return <p class="hb-empty">{V.noneYet}</p>;
  const shown = items.filter((x) => x.n > 0);
  return (
    <div class="hb-vbreak">
      <div class="hb-vbar" role="img" aria-label={shown.map((x) => `${x.label}: ${x.n} ${fill(V.of, { n: total })}`).join('; ')}>
        {shown.map((x) => <i class={`hb-vbar--${x.group === 'not_verified' ? 'none' : x.group}`} style={`flex:${x.n} 0 0`} />)}
      </div>
      <ul class="hb-vlist">{shown.map((x) => <li><VerifyBadge outcome={x.code === 'not_verified' ? null : x.code} label={x.label} /><b data-outcome-count={x.code}>{num(x.n)}</b> <span class="hb-muted">{fill(V.of, { n: num(total) })}</span></li>)}</ul>
    </div>
  );
}

/** Folding section: open on wide screens, folded on phones and in the app (except those marked `keep`). */
export function Fold({ id, title, note, count, small, keep = false, children }) {
  return (
    <details class="hb-fold hb-section" id={id} open={!small || keep}>
      <summary><h2 class="hb-h2" id={`${id}-h`}>{title}{count != null && <span class="hb-fold__n">{count}</span>}</h2></summary>
      {note && <p class="hb-sub">{note}</p>}
      {children}
    </details>
  );
}
