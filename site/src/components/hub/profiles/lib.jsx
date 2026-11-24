// Shared parts of the intelligence pages (Phase 5; DRAFT, unlisted): reading /v1/intelligence, the query string, the
// standing note, the provenance list and the "how this is counted" panel. Same building blocks as the coverage page
// (hd-panel, cy-table, ci-filters, cy-none): no new colours, nothing that orders or scores jurisdictions.
import { useEffect, useState } from 'preact/hooks';
import { API_BASE, apiEnabled } from '../../../lib/api.js';
import X from '../../../content/hub/intelligence.json';
import { brandify } from '../../Brand.jsx';

export { X, apiEnabled };
export const ROOT = '/intelligence-hub/profiles';
export const C = X.common;
export const fill = (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => (v[k] ?? `{${k}}`));
export const num = (n) => Number(n ?? 0).toLocaleString('en');
export const day = (iso) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '');
export const pub = (n) => (n == null ? null : n === 1 ? C.published1 : fill(C.published, { n: num(n) }));

/** The current query string (read after mount: the pages are static). */
export function useQuery() {
  const [q, set] = useState(null);
  useEffect(() => { const read = () => set(new URLSearchParams(window.location.search)); read(); window.addEventListener('popstate', read); return () => window.removeEventListener('popstate', read); }, []);
  return q;
}

/** GET /v1/intelligence{path}; { data, error, loading }; path null = wait. */
export function useIntel(path) {
  const [s, set] = useState({ data: null, error: apiEnabled ? null : 'offline', loading: apiEnabled && !!path });
  useEffect(() => {
    if (!apiEnabled || !path) return;
    let live = true;
    set({ data: null, error: null, loading: true });
    fetch(`${API_BASE}/v1/intelligence${path}`, { credentials: 'omit', referrerPolicy: 'no-referrer' })
      .then(async (r) => { const b = await r.json().catch(() => null); if (!r.ok) { const e = new Error(String(r.status)); e.status = r.status; e.body = b; throw e; } return b; })
      .then((data) => live && set({ data, error: null, loading: false }))
      .catch((e) => live && set({ data: null, error: e.status === 404 ? 'not_found' : 'error', body: e.body, loading: false }));
    return () => { live = false; };
  }, [path]);
  return s;
}

export function Status({ s }) {
  if (s.data) return null;
  return <p class="hb-empty" role="status" data-state={s.error ?? 'loading'}>{s.error === 'offline' ? C.offline : s.error === 'not_found' ? C.notFound : s.error ? C.error : C.loading}</p>;
}

/** The standing note every page carries: published records only; not a ranking; absence is not absence of activity. */
export function Standing({ extra }) {
  return (
    <section class="hd-panel" role="note" aria-labelledby="pf-standing-h" data-standing-note>
      <h2 class="hd-h" id="pf-standing-h">{C.standingTitle}</h2>
      <p class="hd-note" style="margin:0 0 6px">{brandify(C.standing)}</p>
      <p class="hd-note" style="margin:0">{C.absence}</p>
      {extra && <p class="hd-note" style="margin:6px 0 0">{extra}</p>}
    </section>
  );
}

/** Where every figure on the page comes from: per database, its public rule (and the other rules it states). */
export function Provenance({ items, names }) {
  const list = (items ?? []).filter((p) => p && p.rules);
  if (!list.length) return null;
  return (
    <details class="hd-panel pf-prov" data-provenance>
      <summary class="hd-h">{C.provenanceTitle}</summary>
      <ul class="cv-how">{list.map((p) => <li data-dataset={p.dataset}><strong>{names?.get(p.dataset) ?? p.dataset}</strong>: {Object.values(p.rules).filter(Boolean).join('; ')}.</li>)}</ul>
      {list[0]?.counted_at && <p class="hd-note" style="margin:8px 0 0">{fill(C.asOf, { date: day(list[0].counted_at) })}</p>}
    </details>
  );
}

export function How() {
  return (
    <section class="hd-panel" aria-labelledby="pf-how-h">
      <h2 class="hd-h" id="pf-how-h">{C.howTitle}</h2>
      <ul class="cv-how">{X.how.map((t) => <li>{t}</li>)}</ul>
    </section>
  );
}

export const None = () => <span class="cy-none">{C.noneYet}</span>;
