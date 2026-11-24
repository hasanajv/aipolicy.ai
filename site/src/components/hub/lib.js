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
/** `initial`: the same answer taken at build time (static record and country pages, WP-5): rendered at once (and in the
 *  HTML), then refreshed quietly; a failed refresh keeps what is shown. Without it: fetched in the browser as before. */
export function useApi(path, initial = null) {
  const [s, set] = useState(initial ? { data: initial, error: null, loading: false } : { data: null, error: null, loading: !!path });
  useEffect(() => {
    if (!path || !apiEnabled) { if (!initial) set({ data: null, error: apiEnabled ? null : 'offline', loading: false }); return; }
    let live = true;
    if (!initial) set((x) => ({ ...x, loading: true, error: null }));
    get(path).then((data) => live && set({ data, error: null, loading: false })).catch((e) => live && !initial && set({ data: null, error: e.status ?? 'error', loading: false }));
    return () => { live = false; };
  }, [path]);
  return s;
}

let metaPromise = null;
/** Labels for kinds, subtypes, statuses, sectors, themes, groups … (one request per page). */
/** `initial`: /v1/intel/meta taken at build time (static pages): labels are right in the HTML too. */
export function useMeta(initial = null) {
  const [m, set] = useState(initial);
  useEffect(() => {
    if (!apiEnabled) return;
    metaPromise ??= get('/meta').catch(() => null);
    metaPromise.then((x) => { if (x || !initial) set(x); });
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
/** Write the view to the address. `push: true` adds a history entry (a discrete change: a filter, a sort, a page), so
 *  Back returns to the previous view; without it the current entry is replaced (typing). The same address is never added twice. */
export function writeQuery(obj, { push = false } = {}) {
  const q = new URLSearchParams(Object.entries(obj).filter(([, v]) => v !== '' && v != null && v !== false));
  const url = `${location.pathname}${q.toString() ? `?${q}` : ''}`;
  if (url === location.pathname + location.search) return;
  try { history[push ? 'pushState' : 'replaceState'](null, '', url); } catch { /* history not available */ }
}
/** Change some parameters of the address and keep the others (several parts of a page may each keep one there). */
export function patchQuery(patch, { push = false } = {}) {
  const q = new URLSearchParams(location.search);
  for (const [k, v] of Object.entries(patch)) { if (v === '' || v == null || v === false) q.delete(k); else q.set(k, v); }
  const url = `${location.pathname}${q.toString() ? `?${q}` : ''}`;
  if (url === location.pathname + location.search) return;
  try { history[push ? 'pushState' : 'replaceState'](null, '', url); } catch { /* history not available */ }
}
/** Run `read` once on load and again whenever the visitor goes back or forward, so the page follows the address. */
export function useQuerySync(read) {
  useEffect(() => { read(); const h = () => read(); window.addEventListener('popstate', h); return () => window.removeEventListener('popstate', h); }, []);
}
/** Two year bounds in the right order: a "from" later than the "to" is swapped, never silently changed to something else. */
export function orderYears(from, to) { return from && to && Number(from) > Number(to) ? [to, from] : [from, to]; }
/** The filter sheet of the explorers on phones, as a modal dialog: focus moves in, Tab stays inside, Escape closes,
 *  the page behind does not scroll, and focus returns to the button that opened it. */
export function useSheetDialog(open, close, panel) {
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement;
    const items = () => [...(panel.current?.querySelectorAll('a[href], button:not([disabled]), select:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])') ?? [])].filter((el) => el.offsetParent !== null);
    const key = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.key !== 'Tab') return;
      const l = items(); if (!l.length) { e.preventDefault(); return; }
      const first = l[0], last = l[l.length - 1], a = document.activeElement;
      if (!panel.current?.contains(a)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && (a === first || a === panel.current)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', key); document.documentElement.classList.add('rx-noscroll'); panel.current?.focus();
    return () => { document.removeEventListener('keydown', key); document.documentElement.classList.remove('rx-noscroll'); try { opener?.focus?.(); } catch { /* gone */ } };
  }, [open]);
}
/** Set the page's description (and the one used for link previews) from loaded data. */
export function setDescription(text) {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim(); if (!t || typeof document === 'undefined') return;
  const cut = t.length > 300 ? `${t.slice(0, t.lastIndexOf(' ', 297))}…` : t;
  for (const [attr, name] of [['name', 'description'], ['property', 'og:description']]) {
    let m = document.head.querySelector(`meta[${attr}="${name}"]`);
    if (!m) { m = document.createElement('meta'); m.setAttribute(attr, name); document.head.appendChild(m); }
    m.setAttribute('content', cut);
  }
}
/** Only http: and https: addresses are ever made into links; anything else is shown as text. */
export function safeUrl(v) {
  const s = String(v ?? '').trim();
  if (!/^https?:\/\//i.test(s)) return null;
  try { const u = new URL(s); return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null; } catch { return null; }
}
export const qs = (obj) => { const q = new URLSearchParams(Object.entries(obj).filter(([, v]) => v !== '' && v != null)); return q.toString() ? `?${q}` : ''; };

// ---------------------------------------------------------------- watchlist (this browser only)
const KEY = 'aipolicy_hub_watch';
function readWatch() {
  try { return { countries: [], records: [], searches: [], ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { countries: [], records: [], searches: [] }; }
}
function writeWatch(w) {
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
const OUTCOME_GROUP = { verified_primary: 'verified', verified_multiple: 'verified', partially_verified: 'partial', secondary_only: 'partial', access_blocked: 'unresolved', broken_link: 'unresolved', contradicted: 'unresolved', outdated: 'unresolved', unable_to_verify: 'unresolved', not_applicable: 'other' };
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
