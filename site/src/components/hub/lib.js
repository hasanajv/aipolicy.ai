// Shared helpers for the Intelligence Hub pages (public API: /v1/intel, api/src/routes/intel.ts).
import { useEffect, useState } from 'preact/hooks';
import { API_BASE, apiEnabled } from '../../lib/api.js';
import T from '../../content/hub/ui.json';

export { T, apiEnabled };
export const HUB = '/intelligence-hub';

/** GET /v1/intel{path}; throws on HTTP errors (with .status). */
export async function get(path) {
  const res = await fetch(`${API_BASE}/v1/intel${path}`, { credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!res.ok) { const e = new Error(String(res.status)); e.status = res.status; throw e; }
  return res.json();
}
export async function post(path, body) {
  const res = await fetch(`${API_BASE}/v1/intel${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'omit', referrerPolicy: 'no-referrer' });
  return res;
}
export const apiUrl = (path) => `${API_BASE}/v1/intel${path}`;

/** Load a path (null = skip). Returns { data, error, loading }. */
export function useApi(path) {
  const [s, set] = useState({ data: null, error: null, loading: !!path });
  useEffect(() => {
    if (!path || !apiEnabled) { set({ data: null, error: apiEnabled ? null : 'offline', loading: false }); return; }
    let live = true;
    set((x) => ({ ...x, loading: true, error: null }));
    get(path).then((data) => live && set({ data, error: null, loading: false })).catch((e) => live && set({ data: null, error: e.status ?? 'error', loading: false }));
    return () => { live = false; };
  }, [path]);
  return s;
}

let metaPromise = null;
/** Labels for kinds, subtypes, statuses, sectors, themes, groups … (one request per page). */
export function useMeta() {
  const [m, set] = useState(null);
  useEffect(() => {
    if (!apiEnabled) return;
    metaPromise ??= get('/meta').catch(() => null);
    metaPromise.then(set);
  }, []);
  return m;
}
export const statusLabel = (meta, kind, s) => (s ? meta?.statuses?.[kind]?.[s] ?? s.replace(/_/g, ' ') : null);
export const subtypeLabel = (meta, kind, s) => meta?.subtypes?.[kind]?.[s] ?? s?.replace(/_/g, ' ');
export const sectorLabel = (meta, c) => meta?.sectors?.find((x) => x.code === c)?.name ?? c?.replace(/_/g, ' ');
export const themeLabel = (meta, c) => meta?.themes?.find((x) => x.code === c)?.name ?? c?.replace(/_/g, ' ');

export const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => (v[k] ?? `{${k}}`));
/** Dates are stored as YYYY, YYYY-MM or YYYY-MM-DD; show only the precision we have. */
export function fmtDate(d) {
  if (!d) return '';
  const s = String(d);
  const [y, m, day] = s.slice(0, 10).split('-');
  if (!m) return y;
  return new Date(Date.UTC(+y, +m - 1, +(day || 1))).toLocaleDateString('en-GB', { day: day ? 'numeric' : undefined, month: 'short', year: 'numeric', timeZone: 'UTC' });
}
export const recordHref = (id) => `${HUB}/record/?id=${encodeURIComponent(id)}`;
export const countryHref = (slug) => `${HUB}/countries/${slug}/`;
export const flagOf = (code) => (/^[A-Z]{2}$/.test(code || '') && code !== 'EU' && code !== 'XK' ? String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)) : '');

// ---------------------------------------------------------------- query-string state (shareable filter URLs)
export function readQuery() {
  if (typeof location === 'undefined') return {};
  return Object.fromEntries(new URLSearchParams(location.search));
}
export function writeQuery(obj) {
  const q = new URLSearchParams(Object.entries(obj).filter(([, v]) => v !== '' && v != null && v !== false));
  history.replaceState(null, '', `${location.pathname}${q.toString() ? `?${q}` : ''}`);
}
export const qs = (obj) => { const q = new URLSearchParams(Object.entries(obj).filter(([, v]) => v !== '' && v != null)); return q.toString() ? `?${q}` : ''; };

// ---------------------------------------------------------------- watchlist (this browser only)
const KEY = 'aipolicy_hub_watch';
export function readWatch() {
  try { return { countries: [], records: [], searches: [], ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { countries: [], records: [], searches: [] }; }
}
export function writeWatch(w) {
  try { localStorage.setItem(KEY, JSON.stringify(w)); } catch { /* storage off */ }
  try { window.dispatchEvent(new Event('hubwatch')); } catch { /* no window */ }
}
export function useWatch() {
  const [w, set] = useState({ countries: [], records: [], searches: [] });
  useEffect(() => { const up = () => set(readWatch()); up(); window.addEventListener('hubwatch', up); return () => window.removeEventListener('hubwatch', up); }, []);
  const toggle = (list, item, key = 'id') => {
    const cur = readWatch();
    const has = cur[list].some((x) => x[key] === item[key]);
    cur[list] = has ? cur[list].filter((x) => x[key] !== item[key]) : [...cur[list], item].slice(-100);
    writeWatch(cur);
  };
  return { w, toggle };
}

// ---------------------------------------------------------------- verification vocabulary (labels come from the API)
export const OUTCOME_GROUP = { verified_primary: 'verified', verified_multiple: 'verified', partially_verified: 'partial', secondary_only: 'partial', access_blocked: 'unresolved', broken_link: 'unresolved', contradicted: 'unresolved', outdated: 'unresolved', unable_to_verify: 'unresolved', not_applicable: 'other' };
export const outcomeGroup = (o) => (o ? OUTCOME_GROUP[o] ?? 'other' : 'none');
export const outcomeLabel = (meta, o) => (o && o !== 'not_verified' ? meta?.verificationOutcomes?.[o]?.label ?? o.replace(/_/g, ' ') : meta?.notVerified?.label ?? T.verify.notVerified);
export const implLabel = (meta, s) => meta?.implementationStates?.[s]?.label ?? T.verify.impl[s] ?? s;
/** "2026-11" → "November 2026". */
export const fmtPeriod = (p) => (/^\d{4}-\d{2}$/.test(p || '') ? new Date(Date.UTC(+p.slice(0, 4), +p.slice(5) - 1, 1)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }) : '');
export const num = (n) => Number(n ?? 0).toLocaleString('en');
/** True on phones and in the app build: long pages start with their sections folded. */
export function useSmall() {
  const [small, set] = useState(false);
  useEffect(() => { const m = matchMedia('(max-width: 640px)'); const up = () => set(m.matches); up(); m.addEventListener('change', up); return () => m.removeEventListener('change', up); }, []);
  return small;
}
