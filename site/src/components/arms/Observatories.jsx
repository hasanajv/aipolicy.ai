// The Observatories arm (WP3.4): the six observatories' cards on /observatories/ and one observatory's page
// (/observatories/<slug>/). Both read ONLY published records from the observatories API (WP3.1, built in parallel:
// GET /v1/observatories for the list, GET /v1/observatories/<id> for one; the contract is to be fixed in
// docs/OBSERVATORIES.md). Until a person has published a record, or while that API does not answer for an observatory
// (404: not public yet), the honest empty state is shown: "Collection starts with the first monthly update." Nothing is
// invented: no sample records, no placeholder numbers. A network or server error says so. Wording:
// content/arms/observatories.json (DRAFT).
import { useEffect, useState } from 'preact/hooks';
import O from '../../content/arms/observatories.json';
import { API_BASE, apiEnabled } from '../../lib/api.js';

const num = (n) => Number(n).toLocaleString('en');
const day = (iso) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '');

/** Reads the published-record count of an observatory from whichever field the API states (tolerant until the contract is fixed). */
const countOf = (d) => {
  const c = d?.records ?? d?.published ?? d?.counts?.published ?? d?.counts?.records ?? d?.total;
  return typeof c === 'number' ? c : typeof c?.records === 'number' ? c.records : null;
};
const itemsOf = (d) => (Array.isArray(d?.items) ? d.items : Array.isArray(d?.latest) ? d.latest : []);

/** GET one path of the observatories API → { state: offline | loading | ok | empty | failed, data }. 404 = not public yet. */
function useObsApi(path) {
  const [r, set] = useState({ state: apiEnabled ? 'loading' : 'offline', data: null });
  useEffect(() => {
    if (!apiEnabled) return;
    let live = true;
    fetch(`${API_BASE}${path}`, { credentials: 'omit', referrerPolicy: 'no-referrer' })
      .then(async (res) => {
        if (res.status === 404) return { state: 'empty', data: null };
        if (!res.ok) throw new Error(String(res.status));
        return { state: 'ok', data: await res.json() };
      })
      .then((x) => live && set(x))
      .catch(() => live && set({ state: 'failed', data: null }));
    return () => { live = false; };
  }, [path]);
  return r;
}

/** The six cards on /observatories/. The figure is the number of published records, or the empty-state line. */
export function ObservatoryCards() {
  const s = useObsApi('/v1/observatories');
  const list = s.state === 'ok' ? itemsOf(s.data).concat(Array.isArray(s.data) ? s.data : []) : [];
  const byId = Object.fromEntries(list.map((x) => [x.id ?? x.slug, x]));
  return (
    <ul class="arm-cards" data-observatories={s.state}>
      {O.items.map((o) => {
        const c = countOf(byId[o.api]);
        return (
          <li class="arm-card" style="--c:#2F5D62" data-observatory={o.slug}>
            <p class="arm-card__top"><span>{o.num}</span></p>
            <h3 class="arm-card__name"><a href={`/observatories/${o.slug}/`}>{o.name}</a></h3>
            <p class="arm-card__text">{o.short}</p>
            <p class="arm-card__foot">
              <span class="arm-card__state" data-count={c ?? ''}>
                {s.state === 'loading' ? '…' : c ? `${O.recordsLabel}: ${num(c)}` : s.state === 'failed' ? O.failed : O.empty.title}
              </span>
              <span>{O.open} <span aria-hidden="true">→</span></span>
            </p>
          </li>
        );
      })}
    </ul>
  );
}

/** One observatory's page body: published records (latest first) or the empty state; what it is built to follow;
 *  related databases. */
export function ObservatoryView({ slug }) {
  const o = O.items.find((x) => x.slug === slug);
  const s = useObsApi(`/v1/observatories/${encodeURIComponent(o.api)}`);
  const c = s.state === 'ok' ? countOf(s.data) : null;
  const items = s.state === 'ok' ? itemsOf(s.data) : [];
  const empty = s.state === 'empty' || (s.state === 'ok' && !c && !items.length);
  return (
    <div class="obs-grid" data-state={empty ? 'empty' : s.state}>
      <div>
        {s.state === 'loading' && <p class="pub-muted" aria-busy="true">{O.loading}</p>}
        {s.state === 'offline' && <p class="pub-muted">{O.offline}</p>}
        {s.state === 'failed' && <p class="pub-muted" role="alert">{O.failed}</p>}
        {empty && (
          <div class="obs-empty" data-empty>
            <p class="obs-empty__title">{O.empty.title}</p>
            <p role="status">{O.empty.text}</p>
          </div>
        )}
        {!empty && s.state === 'ok' && (
          <>
            <dl class="obs-figs"><div class="obs-fig"><dt>{O.recordsLabel}</dt><dd>{c != null ? num(c) : num(items.length)}</dd></div></dl>
            {items.length > 0 && (
              <section aria-labelledby="obs-latest" style="margin-top:24px">
                <h2 class="arm-h2" id="obs-latest" style="font-size:19px; margin-bottom:10px">{O.latestTitle}</h2>
                <ul class="obs-list">
                  {items.slice(0, 20).map((r) => (
                    <li>{r.url || r.href ? <a href={r.url ?? r.href}>{r.title ?? r.name}</a> : <strong>{r.title ?? r.name}</strong>}
                      <span class="obs-list__meta">{[r.date ? day(r.date) : '', r.source_name ?? r.source ?? ''].filter(Boolean).join(' · ')}</span></li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
      <aside class="obs-side">
        {o.note && <p class="obs-note">{o.note}</p>}
        <h2>{O.monitorsTitle}</h2>
        <ul>{o.monitors.map((m) => <li>{m}</li>)}</ul>
        <h2>{O.relatedTitle}</h2>
        <ul class="obs-links">{o.related.map(([label, href]) => <li><a href={href}>{label}</a></li>)}</ul>
      </aside>
    </div>
  );
}
