// Shared helpers for the Research library pages (public API: /v1/research, api/src/routes/research.ts).
import { useEffect, useState } from 'preact/hooks';
import { API_BASE, apiEnabled } from '../../lib/api.js';
import T from '../../content/research/library-ui.json';

export { T };
export const LIBRARY = '/research/library/';
export const outputHref = (slug) => `/research/output/?slug=${encodeURIComponent(slug)}`;
export const libraryHref = (filters) => { const q = new URLSearchParams(Object.entries(filters).filter(([, v]) => v)); return `${LIBRARY}${q.toString() ? `?${q}` : ''}`; };

/** Load /v1/research{path} (null = skip). Returns { data, error, loading }; never throws. */
/** `initial`: the same answer taken at build time (static output pages, WP-5): rendered at once, refreshed quietly. */
export function useApi(path, initial = null) {
  const [s, set] = useState(initial ? { data: initial, error: null, loading: false } : { data: null, error: null, loading: !!path });
  useEffect(() => {
    if (!path) return;
    if (!apiEnabled) { if (!initial) set({ data: null, error: 'offline', loading: false }); return; }
    let live = true;
    if (!initial) set((x) => ({ ...x, loading: true, error: null }));
    fetch(`${API_BASE}/v1/research${path}`, { credentials: 'omit', referrerPolicy: 'no-referrer' })
      .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
      .then((data) => live && set({ data, error: null, loading: false }))
      .catch((e) => live && !initial && set({ data: null, error: typeof e === 'number' ? e : 'error', loading: false }));
    return () => { live = false; };
  }, [path]);
  return s;
}

export const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
export const fmtDate = (d) => (d ? new Date(`${String(d).slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '');
export const kindLabel = (k) => T.common.kinds[k] ?? String(k ?? '').replace(/_/g, ' ');
/** The review status exactly as recorded; nothing is shown when it does not apply (a dataset, an event). */
export const peerLabel = (p) => T.common.peerReview[p] ?? null;
export const topicLabel = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : '');
/** Only http(s) links are ever rendered as links. */
export const safeUrl = (u) => (/^https?:\/\//i.test(u ?? '') ? u : null);
export const doiUrl = (doi) => (/^10\.\d{4,9}\/\S+$/.test(doi ?? '') ? `https://doi.org/${encodeURI(doi)}` : null);
