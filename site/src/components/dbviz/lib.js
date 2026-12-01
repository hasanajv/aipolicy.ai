// Shared helpers of the database pages' visual layer (Dec 2026): palette, number and date formats, cached live reads,
// the address (URL) state of a page's filters. Every figure on these pages is read from the public API when the page
// opens; nothing here holds data.
import { useEffect, useState } from 'preact/hooks';
import { API_BASE, apiEnabled } from '../../lib/api.js';
import W from '../../content/dbviz.json';

export { W, apiEnabled };

/** Categorical slots in FIXED order (validated: node validate_palette.js — all six checks pass on white; the first four are
 *  the Hub's existing series colours). A series keeps its slot whatever is filtered: colour follows the value, never its rank. */
export const CAT = ['#008C99', '#B8801F', '#5A68B0', '#B23B2E', '#8E5B9E', '#5E8A2E'];
/** Neutral for "not stated", "other" and "not recorded": never a categorical hue. */
export const NEUTRAL = '#B8B2A4';
/** The Hub's ordinal teal ramp (validated --ordinal); s0 = no record (the map's neutral). */
export const RAMP = ['#78BCC3', '#2F9AA4', '#00707B', '#003F46'];
export const S0 = '#E4E0D6';

export const num = (n) => Number(n ?? 0).toLocaleString('en');
export const compact = (n) => {
  const v = Number(n ?? 0), a = Math.abs(v);
  if (a >= 1e9) return `${+(v / 1e9).toFixed(a >= 1e10 ? 0 : 1)}B`;
  if (a >= 1e6) return `${+(v / 1e6).toFixed(a >= 1e7 ? 0 : 1)}M`;
  if (a >= 1e4) return `${+(v / 1e3).toFixed(0)}K`;
  return num(v);
};
// THE ROUNDING RULE FOR SHARES (one rule for the platform; methodology audit C6, 1 Dec 2026; the API states the same rule
// with the observatories' figures, api trackers/dates.ts sharePercent): a share is shown as a whole per cent, rounded half
// up; "<1" when it is above zero but rounds to 0, ">99" when it is below the whole but rounds to 100; no percentage when
// the denominator is zero. `pct` is the number (for widths and sorting); `pctText` is what a reader sees.
export const pct = (n, of) => (of ? Math.floor((n / of) * 100 + 0.5) : 0);
export const pctText = (n, of) => {
  if (!(of > 0)) return '0';   // no share exists without a denominator: pages hide the figure then; this is only the fallback text
  const p = pct(n, of);
  return n > 0 && p === 0 ? '<1' : n < of && p >= 100 ? '>99' : String(p);
};
export const fill = (t, o) => String(t ?? '').replace(/\{(\w+)\}/g, (_, k) => String(o[k] ?? ''));
/** 2026-11-25 / 2026-11 / 2026 → "25 Nov 2026" / "Nov 2026" / "2026" (as precise as the source). */
export function fmtDate(d) {
  if (!d) return '';
  const s = String(d).slice(0, 10);
  const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(s);
  if (!m) return s;
  const dt = new Date(Date.UTC(+m[1], m[2] ? +m[2] - 1 : 0, m[3] ? +m[3] : 1));
  return dt.toLocaleDateString('en-GB', { day: m[3] ? 'numeric' : undefined, month: m[2] ? 'short' : undefined, year: 'numeric', timeZone: 'UTC' });
}
export const flagOf = (code) => (/^[A-Z]{2}$/.test(code || '') && code !== 'EU' && code !== 'XK' ? String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)) : '');

// ------------------------------------------------------------------ live reads (one request per address per page view)
const cache = new Map();
export function getJson(path) {
  if (!apiEnabled) return Promise.reject(Object.assign(new Error('offline'), { status: 'offline' }));
  if (!cache.has(path)) {
    cache.set(path, fetch(`${API_BASE}${path}`, { credentials: 'omit', referrerPolicy: 'no-referrer' })
      .then(async (r) => { if (!r.ok) throw Object.assign(new Error(String(r.status)), { status: r.status }); return r.json(); })
      .catch((e) => { cache.delete(path); throw e; }));
  }
  return cache.get(path);
}
/** { data, error, loading }; while a new address loads, the previous data stays (charts hold their frame, no flash). */
export function useJson(path) {
  const [s, set] = useState({ data: null, error: null, loading: !!path });
  useEffect(() => {
    if (!path) { set({ data: null, error: null, loading: false }); return; }
    let live = true;
    set((x) => ({ ...x, loading: true }));
    getJson(path).then((data) => live && set({ data, error: null, loading: false })).catch((e) => live && set((x) => ({ data: x.data, error: e.status ?? 'error', loading: false })));
    return () => { live = false; };
  }, [path]);
  return s;
}

// ------------------------------------------------------------------ address state
/** Reads the page's filter state from the address. `keys`: the names this page understands (others are kept as they are). */
export function readState(keys) {
  if (typeof location === 'undefined') return {};
  const q = new URLSearchParams(location.search), out = {};
  for (const k of keys) { const v = q.get(k); if (v != null && v !== '') out[k] = v; }
  return out;
}
/** Writes it back without a reload (replaceState: the Back button leaves the page, it does not undo every click). */
export function writeState(state, keys) {
  if (typeof location === 'undefined' || typeof history === 'undefined') return;
  const q = new URLSearchParams(location.search);
  for (const k of keys) q.delete(k);
  for (const [k, v] of Object.entries(state)) if (keys.includes(k) && v !== '' && v != null && !(k === 'page' && String(v) === '1')) q.set(k, String(v));
  const s = q.toString();
  history.replaceState(history.state, '', `${location.pathname}${s ? `?${s}` : ''}${location.hash}`);
}
export const toQs = (state, skip = []) => new URLSearchParams(Object.entries(state).filter(([k, v]) => !skip.includes(k) && v !== '' && v != null).map(([k, v]) => [k, String(v)])).toString();

/** Width of an element, live (charts draw at their real size so text is never stretched). */
export function useWidth(ref, initial = 640) {
  const [w, setW] = useState(initial);
  useEffect(() => {
    if (!ref.current || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((e) => { const x = Math.round(e[0].contentRect.width); if (x > 0) setW(x); });
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return w;
}
export const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
