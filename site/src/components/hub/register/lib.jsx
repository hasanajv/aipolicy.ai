// Shared helpers for the Global Algorithm Register pages (public API: /v1/algorithms, docs/ALGORITHM-REGISTER.md).
// The register is the Hub's second database and is never mixed with the law database: its own API root, its own
// pages under /intelligence-hub/algorithm-register/, its own strings (content/hub/ui-register.json).
import { useEffect, useState } from 'preact/hooks';
import { API_BASE, apiEnabled } from '../../../lib/api.js';
import U from '../../../content/hub/ui-register.json';
import { fill, num, qs, readQuery, writeQuery, useQuerySync, orderYears, useSheetDialog, safeUrl, flagOf, useSmall, fmtDate } from '../lib.js';

export { U, fill, num, qs, readQuery, writeQuery, useQuerySync, orderYears, useSheetDialog, safeUrl, useSmall };
export const ROOT = '/intelligence-hub';
export const AR = `${ROOT}/algorithm-register`;
export const arUrl = (path) => `${API_BASE}/v1/algorithms${path}`;

async function arGet(path) {
  const res = await fetch(arUrl(path), { credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!res.ok) { try { await res.body?.cancel(); } catch { /* nothing to release */ } const e = new Error(String(res.status)); e.status = res.status; throw e; }
  return res.json();
}
/** Load a path of /v1/algorithms (null = skip). Returns { data, error, loading }. */
/** `initial`: the same answer taken at build time (static register-country pages, WP-5): rendered at once, refreshed quietly. */
export function useAr(path, initial = null) {
  const [s, set] = useState(initial ? { data: initial, error: null, loading: false } : { data: null, error: null, loading: !!path });
  useEffect(() => {
    if (!path || !apiEnabled) { if (!initial) set({ data: null, error: apiEnabled ? null : 'offline', loading: false }); return; }
    let live = true;
    if (!initial) set((x) => ({ ...x, loading: true, error: null }));
    arGet(path).then((data) => live && set({ data, error: null, loading: false })).catch((e) => live && !initial && set({ data: null, error: e.status ?? 'error', loading: false }));
    return () => { live = false; };
  }, [path]);
  return s;
}
let metaPromise = null;
/** Kinds of record and the labels of every code (one request per page). */
export function useArMeta(initial = null) {
  const [m, set] = useState(initial);
  useEffect(() => { if (!apiEnabled) return; metaPromise ??= arGet('/meta').catch(() => null); metaPromise.then((x) => { if (x || !initial) set(x); }); }, []);
  return m;
}

const C = U.common;
const human = (c) => { const s = String(c ?? '').replace(/_/g, ' '); return s.charAt(0).toUpperCase() + s.slice(1); };
/** The API gives labels as a list of {code,label} or as a map; both are read. The strings file is the fallback. */
const asMap = (e) => (!e ? {} : Array.isArray(e) ? Object.fromEntries(e.map((x) => (typeof x === 'string' ? [x, undefined] : [x.code ?? x.value, x.label]))) : Object.fromEntries(Object.entries(e).map(([c, v]) => [c, typeof v === 'string' ? v : v?.label])));
const ALIAS = { role: 'automation_level', automation: 'automation_level' };
export function enumLabel(meta, field, code) {
  if (code == null || code === '') return C.notStated;
  const f = ALIAS[field] ?? field;
  return asMap(meta?.enums?.[f] ?? meta?.enums?.[field])[code] ?? U.enums[f]?.[code] ?? human(code);
}
/** Every code of a field with its label, for a filter list (codes from the API when it gives them). */
export function enumOptions(meta, field) {
  const f = ALIAS[field] ?? field;
  const codes = Object.keys(asMap(meta?.enums?.[f] ?? meta?.enums?.[field]));
  return (codes.length ? codes : Object.keys(U.enums[f] ?? {})).map((c) => [c, enumLabel(meta, f, c)]);
}
export const kindLabel = (meta, code) => meta?.kinds?.find((k) => k.code === code)?.label ?? U.kinds[code]?.[0] ?? human(code);
export const kindShort = (code) => U.kindShort[code] ?? human(code);
export const kindDefinition = (meta, code) => meta?.kinds?.find((k) => k.code === code)?.definition ?? U.kinds[code]?.[1] ?? '';
export const kindList = (meta) => (meta?.kinds?.length ? meta.kinds : Object.entries(U.kinds).map(([code, [label, definition]]) => ({ code, label, definition })));
/** A code that means "the source says nothing" or "no rule applied": never drawn as a category of its own. */
export const isBlank = (c) => c == null || c === '' || c === 'not_stated' || c === 'not_coded';

export const systemHref = (id) => `${AR}/system/?id=${encodeURIComponent(id)}`;
export const arCountryHref = (code) => `${AR}/country/?code=${encodeURIComponent(code)}`;
export const systemsHref = (f = {}) => `${AR}/systems/${qs(f)}`;
export const flag = (code) => flagOf(code);
export const countryName = (code, name) => name ?? (code === 'EU' ? C.eu : code);
export const langName = (code) => U.languages[String(code ?? '').toLowerCase()] ?? String(code ?? '').toUpperCase();
export const pct = (n, of) => (of ? Math.round((n / of) * 100) : 0);
/** A share for a sentence: never "0%" for something that is not zero. */
export const pctText = (n, of) => (n > 0 && pct(n, of) === 0 ? '<1' : pct(n, of));
export const pct1 = (n, of) => (of ? Math.round((n / of) * 1000) / 10 : 0);
/** "2026-11-17T…" → "17 November 2026"; "2026-11" → "November 2026" (a snapshot); "2019" → "2019". */
export function longDate(v) {
  if (!v) return '';
  const m = String(v).match(/^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?/);
  if (!m) return String(v);
  if (!m[2]) return m[1];
  return new Date(Date.UTC(+m[1], +m[2] - 1, +(m[3] || 1))).toLocaleDateString('en-GB', { day: m[3] ? 'numeric' : undefined, month: 'long', year: 'numeric', timeZone: 'UTC' });
}
/** A date as the source wrote it: shown in ISO form when it is one, otherwise word for word. */
export const sourceDate = (v) => (/^\d{4}(-\d{2}){0,2}(T.*)?$/.test(String(v ?? '')) ? fmtDate(String(v).slice(0, 10)) : String(v ?? ''));
export const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return String(url ?? ''); } };
export const isUrl = (v) => safeUrl(v) != null;

/** Loading, offline, error and empty states, in the register's own words. */
export function ArState({ s, children, empty, emptyText }) {
  if (s.loading && !s.data) return <p class="hb-muted" role="status">{C.loading}</p>;
  if (s.error === 'offline') return <p class="hb-note">{C.offline}</p>;
  if (s.error) return <p class="hb-note" role="alert">{C.error}</p>;
  if (empty) return <p class="hb-empty" data-empty>{emptyText}</p>;
  return children;
}
