// Live figures for the architecture diagrams (components/home/ArchDiagram.jsx). Read from the public API:
// GET /v1/datasets, /v1/observatories, /v1/analysis/meta, /v1/news/meta. Without the API every node reads complete
// with its label and the content fallback; nothing is estimated. Moved here from the former Architecture.jsx.
import { useEffect, useState } from 'preact/hooks';
import { API_BASE, apiEnabled } from '../../lib/api.js';
import DB from '../../content/arms/databases.json';
import { on } from '../../lib/features.js';

// Everything visible is Live (owner, 1 Dec 2026): a database of a feature that is off is not counted (the Bias Registry
// until its intake operates); the AI Law Provision Matrix is counted from its own meta (it is not one of /v1/datasets).
const HIDDEN = new Set(on('biasReporting') ? [] : ['bias-registry']);

export const nf = new Intl.NumberFormat('en-GB');
export const fill = (t, o) => String(t).replace(/\{(\w+)\}/g, (_, k) => String(o[k] ?? ''));
export const day = (d) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const getJson = (path) => fetch(`${API_BASE}${path}`, { credentials: 'omit', referrerPolicy: 'no-referrer' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);

/** The figure that counts a database's published entries (the same key the Databases page uses). */
const primary = (ds) => {
  const k = DB.cards.items[ds.id]?.count?.key ?? Object.keys(ds.records ?? {})[0];
  const n = k != null ? ds.records?.[k] : null;
  return typeof n === 'number' ? n : 0;
};

let shared = null;   // one request per page, shared by the hero diagram and the expanded one
function load() {
  if (!shared) {
    shared = Promise.all(['/v1/datasets', '/v1/observatories', '/v1/analysis/meta', on('aiWriting') ? '/v1/news/meta' : null, '/v1/law-provisions/meta'].map((p) => (p ? getJson(p) : null))).then(([ds, obs, an, news, matrix]) => {
      if (!ds && !obs && !an && !news) return { offline: true };
      const out = { at: new Date() };
      const dbs = (ds?.items ?? []).filter((d) => !HIDDEN.has(d.id));
      if (dbs.length) out.databases = { n: dbs.length + (matrix ? 1 : 0), entries: dbs.reduce((a, d) => a + primary(d), 0) + (matrix?.cells ?? 0) };
      if (obs?.items?.length) out.observatories = { n: obs.items.length, trackers: obs.items.reduce((a, o) => a + (o.trackers?.length ?? 0), 0) };
      if (an?.features) {
        const on = ['compare', 'timeline', 'trends', 'signals'].filter((k) => an.features[k]?.on);
        out.research = { n: on.length };
      }
      if (Array.isArray(news?.categories)) out.publications = { n: news.categories.reduce((a, c) => a + (c.count ?? 0), 0) };
      return out;
    });
  }
  return shared;
}

/** null while loading; { offline: true } without the API; otherwise the figures. */
export function useFigures() {
  const [f, set] = useState(null);
  useEffect(() => {
    if (!apiEnabled) { set({ offline: true }); return; }
    let live = true;
    load().then((v) => { if (live) set(v); });
    return () => { live = false; };
  }, []);
  return f;
}
