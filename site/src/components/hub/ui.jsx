// Small shared building blocks for the Intelligence Hub islands.
import { useState } from 'preact/hooks';
import { T, fmtDate, recordHref, countryHref, statusLabel, subtypeLabel, fill, flagOf } from './lib.js';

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
        {r.last_verified_at && <span>{C.lastVerified} {fmtDate(r.last_verified_at)}</span>}
      </p>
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

export const Ext = ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}<span class="visually-hidden"> (opens in a new tab)</span></a>;
