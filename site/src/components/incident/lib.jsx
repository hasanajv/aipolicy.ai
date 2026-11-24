// Shared helpers for the AI Incident Map pages (public API: /v1/incidents, docs/INCIDENT-MAP.md).
// The Incident Map belongs to the Bias Registry arm and is kept apart from the Registry's own reports and from the
// two Intelligence Hub databases: its own API root, its own pages under /registry/incident-map/, its own strings
// (content/incident-map.json). It only ever reads published cases.
//
// Fairness rules this file carries for every page:
//   - a case is always shown with its status group, and the group is drawn as a shape as well as a colour
//     (filled circle = established, diamond = pending or alleged, hollow triangle = reported, hollow square with a
//     thin outline = not upheld). The groups and their order come from /meta.status_groups (groupsOf); GROUPS is the
//     fallback when the API has not answered. A case that was not upheld is never drawn or worded as a finding;
//   - labels and definitions of codes come from /meta when the API gives them, the strings file is the fallback.
import { useEffect, useState } from 'preact/hooks';
import { API_BASE, apiEnabled } from '../../lib/api.js';
import T from '../../content/incident-map.json';
import { fill, num, qs, readQuery, writeQuery, useQuerySync, orderYears, useSheetDialog, safeUrl, flagOf } from '../hub/lib.js';

export { T, fill, num, qs, readQuery, writeQuery, useQuerySync, orderYears, useSheetDialog, safeUrl };
const ARM = '/registry';
export const IM = `${ARM}/incident-map`;
export const imUrl = (path) => `${API_BASE}/v1/incidents${path}`;
const GROUPS = ['established', 'alleged_or_pending', 'reported', 'not_upheld'];
/** The status groups in the API's order (/meta.status_groups); the four known ones until the API has answered. */
export const groupsOf = (meta) => { const l = (meta?.status_groups ?? []).map((x) => x.code).filter(Boolean); return l.length ? l : GROUPS; };
/** An empty per-year row: { year, n, <one count per group> }. */
export const yearRow = (meta, year) => ({ year, n: 0, ...Object.fromEntries(groupsOf(meta).map((g) => [g, 0])) });
/** What a group covers, in one sentence: our short line for the groups we know, the API's definition for any other. */
export const groupShort = (meta, g) => T.groups[g]?.short ?? meta?.status_groups?.find((x) => x.code === g)?.definition ?? '';
/** The fill of a group's bar in a chart (a CSS background; never the only cue: every bar carries the group's marker). */
export const groupFill = (g) => ({ established: INK, alleged_or_pending: OCHRE, reported: '#8A8F98', not_upheld: 'repeating-linear-gradient(90deg, #8A8F98 0 1.5px, #E9E4D8 1.5px 5px)' }[g] ?? '#8A8F98');
export const INK = '#161A22', TEAL = '#008C99', OCHRE = '#B8801F';

export async function imGet(path) {
  const res = await fetch(imUrl(path), { credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!res.ok) { try { await res.body?.cancel(); } catch { /* nothing to release */ } const e = new Error(String(res.status)); e.status = res.status; throw e; }
  return res.json();
}
/** Load a path of /v1/incidents (null = skip). Returns { data, error, loading }. */
/** `initial`: the same answer taken at build time (static case pages, WP-5): rendered at once and refreshed quietly. */
export function useIm(path, initial = null) {
  const [s, set] = useState(initial ? { data: initial, error: null, loading: false } : { data: null, error: null, loading: !!path });
  useEffect(() => {
    if (!path || !apiEnabled) { if (!initial) set({ data: null, error: apiEnabled ? null : 'offline', loading: false }); return; }
    let live = true;
    if (!initial) set((x) => ({ ...x, loading: true, error: null }));
    imGet(path).then((data) => live && set({ data, error: null, loading: false })).catch((e) => live && !initial && set({ data: null, error: e.status ?? 'error', loading: false }));
    return () => { live = false; };
  }, [path]);
  return s;
}
let metaPromise = null;
export function useImMeta(initial = null) {
  const [m, set] = useState(initial);
  useEffect(() => { if (!apiEnabled) return; metaPromise ??= imGet('/meta').catch(() => null); metaPromise.then((x) => { if (x || !initial) set(x); }); }, []);
  return m;
}
let allPromise = null;
/** Every published case as the list endpoint gives it (a few hundred rows at most), read once per page in steps of 100. */
export function useAllCases() {
  const [s, set] = useState({ data: null, error: null, loading: true });
  useEffect(() => {
    if (!apiEnabled) { set({ data: null, error: 'offline', loading: false }); return; }
    allPromise ??= (async () => {
      const out = []; let page = 1, total = Infinity;
      while (out.length < total && page <= 30) {
        const d = await imGet(`/cases?pageSize=100&facets=0&page=${page}`);
        total = d.total ?? 0;
        if (!d.items?.length) break;
        out.push(...d.items); page += 1;
      }
      return out;
    })();
    let live = true;
    allPromise.then((data) => live && set({ data, error: null, loading: false })).catch((e) => { allPromise = null; if (live) set({ data: null, error: e.status ?? 'error', loading: false }); });
    return () => { live = false; };
  }, []);
  return s;
}

const C = T.common;
const human = (c) => { const s = String(c ?? '').replace(/_/g, ' '); return s.charAt(0).toUpperCase() + s.slice(1); };
const ALIAS = { harm: 'harm_types', harms: 'harm_types', grounds: 'protected_grounds', status: 'legal_status', grade: 'evidence_grade', ai: 'ai_involved' };
const listOf = (meta, field) => { const e = meta?.enums?.[ALIAS[field] ?? field] ?? meta?.enums?.[field]; return Array.isArray(e) ? e.map((x) => (typeof x === 'string' ? { code: x } : x)) : e ? Object.entries(e).map(([code, v]) => (typeof v === 'string' ? { code, label: v } : { code, ...v })) : []; };
export function enumLabel(meta, field, code) {
  if (code == null || code === '') return C.notStated;
  const f = ALIAS[field] ?? field;
  return listOf(meta, f).find((x) => x.code === code)?.label ?? T.enums[f]?.[code] ?? human(code);
}
export function enumOptions(meta, field) {
  const f = ALIAS[field] ?? field, l = listOf(meta, f);
  return (l.length ? l.map((x) => x.code) : Object.keys(T.enums[f] ?? {})).map((c) => [c, enumLabel(meta, f, c)]);
}
/** What a legal status means and what it does not mean: [means, doesNotMean]. The API's definition replaces the first. */
export function statusDefinition(meta, code) {
  const own = T.definitions.legal_status[code] ?? ['', ''];
  const api = listOf(meta, 'legal_status').find((x) => x.code === code)?.definition;
  return [api || own[0], own[1]];
}
export const gradeDefinition = (meta, g) => listOf(meta, 'evidence_grade').find((x) => x.code === g)?.definition ?? T.definitions.evidence_grade[g] ?? '';
/** The status group of a legal status: the API's grouping first (meta.status_groups), the strings file as the fallback. */
export function groupOf(meta, status, given) {
  if (given && groupsOf(meta).includes(given)) return given;
  const g = (meta?.status_groups ?? []).find((x) => (x.statuses ?? []).includes(status))?.code;
  return g ?? GROUPS.find((k) => T.statusGroups[k]?.includes(status)) ?? (GROUPS.includes(given) ? given : 'reported');
}
export const groupLabel = (meta, g, long = false) => (long ? T.groups[g]?.long : null) ?? meta?.status_groups?.find((x) => x.code === g)?.label ?? T.groups[g]?.label ?? human(g);
/** The tone of the status banner on a case page. */
export function bannerTone(meta, status, group) {
  if (/_under_appeal$/.test(status ?? '')) return 'appeal';
  return groupOf(meta, status, group);
}

export const caseHref = (id) => `${IM}/case/?id=${encodeURIComponent(id)}`;
export const casesHref = (f = {}) => `${IM}/cases/${qs(f)}`;
export const flag = (code) => flagOf(code);
let regionNames = null;
/** A country's English name: the API's when it gives one, the browser's list of region names otherwise. */
export function countryName(code, name) {
  if (name) return name;
  if (!code) return '';
  if (code === 'EU') return C.eu;
  try { regionNames ??= new Intl.DisplayNames(['en'], { type: 'region' }); return regionNames.of(code) ?? code; } catch { return code; }
}
export const langName = (code) => T.languages[String(code ?? '').toLowerCase().slice(0, 2)] ?? String(code ?? '').toUpperCase();
export const pct = (n, of) => (of ? Math.round((n / of) * 100) : 0);
export const pctText = (n, of) => (n > 0 && pct(n, of) === 0 ? '<1' : pct(n, of));
/** "2026-11-17T…" → "17 November 2026"; "2026-11" → "November 2026"; "2019" → "2019". */
export function longDate(v) {
  if (!v) return '';
  const m = String(v).match(/^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?/);
  if (!m) return String(v);
  if (!m[2]) return m[1];
  return new Date(Date.UTC(+m[1], +m[2] - 1, +(m[3] || 1))).toLocaleDateString('en-GB', { day: m[3] ? 'numeric' : undefined, month: 'long', year: 'numeric', timeZone: 'UTC' });
}
export const yearOf = (v) => { const m = String(v ?? '').match(/^(\d{4})/); return m ? Number(m[1]) : null; };
export const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return String(url ?? ''); } };
export const isUrl = (v) => safeUrl(v) != null;
/** Where a correction or a position for a case is sent: the contact form, told which database and which case. */
export const contactHref = (id) => `/contact/?topic=incident-map${id ? `&case=${encodeURIComponent(id)}` : ''}`;
export const plural = (n) => (n === 1 ? C.case1 : fill(C.cases, { n: num(n) }));
/** An amount as the source states it: the figure with its currency code, never converted. */
export function money(amount, currency) {
  if (amount == null || amount === '') return '';
  const n = Number(amount);
  return `${currency ? `${currency} ` : ''}${Number.isFinite(n) ? n.toLocaleString('en') : amount}`;
}

/** The marker of a status group: the same four shapes on the map, in the legend, in badges and in the charts.
 *  Not upheld is a hollow square with a thin outline: the quietest of the four, and no shape it could be taken for.
 *  A group this file has no shape for (the API may add one) is a small ring. */
export function Mark({ g, size = 12, title }) {
  const s = size, h = s / 2;
  return (
    <svg class={`im-mark im-mark--${g}`} viewBox={`0 0 ${s} ${s}`} width={s} height={s} aria-hidden={title ? undefined : 'true'} role={title ? 'img' : undefined} aria-label={title} focusable="false">
      {g === 'established' ? <circle cx={h} cy={h} r={h - 1.2} />
        : g === 'alleged_or_pending' ? <path d={`M${h} 1.1L${s - 1.1} ${h}L${h} ${s - 1.1}L1.1 ${h}Z`} />
          : g === 'reported' ? <path d={`M${h} 1.6L${s - 1.2} ${s - 1.6}L1.2 ${s - 1.6}Z`} />
            : g === 'not_upheld' ? <rect x={s * 0.14} y={s * 0.14} width={s * 0.72} height={s * 0.72} />
              : <circle class="im-mark__ring" cx={h} cy={h} r={h - 2} />}
    </svg>
  );
}
/** Legal status as a badge: the group's marker, then the status in words. Never a colour alone. */
export function StatusBadge({ meta, status, group, short = false }) {
  const g = groupOf(meta, status, group);
  return <span class={`im-st im-st--${g}`} data-group={g} data-status={status} title={enumLabel(meta, 'legal_status', status)}><Mark g={g} size={11} /><span>{short ? groupLabel(meta, g) : enumLabel(meta, 'legal_status', status)}</span></span>;
}
export const GradeBadge = ({ grade }) => (grade ? <span class={`im-grade im-grade--${grade}`} data-grade={grade} title={T.definitions.gradeShort[grade]}>{grade}</span> : null);

/** Loading, offline, error and empty states, in the Incident Map's own words. */
export function ImState({ s, children, empty, emptyText }) {
  if (s.loading && !s.data) return <p class="hb-muted" role="status">{C.loading}</p>;
  if (s.error === 'offline') return <p class="hb-note">{C.offline}</p>;
  if (s.error) return <p class="hb-note" role="alert">{C.error}</p>;
  if (empty) return <p class="hb-empty" data-empty>{emptyText}</p>;
  return children;
}
export const Ext = ({ href, children }) => (safeUrl(href) == null ? <span>{children}</span> : <a href={safeUrl(href)} target="_blank" rel="noopener noreferrer">{children}<span class="visually-hidden"> {C.opensNew}</span></a>);

// ---------------------------------------------------------------- map projection
// The country shapes (/intelligence-hub/map.json, made by scripts/gen-hub-data.mts) are drawn in the Natural Earth 1
// projection, fitted to 960×470. A case's place is put on the same drawing with the same formula and the same fit
// (scale and translate below are the values d3-geo computes for that fit; checked against d3 for known cities).
const SCALE = 176.1323809724316, TX = 480, TY = 270.7197145543765;
export function project(lon, lat) {
  const l = (lon * Math.PI) / 180, p = (lat * Math.PI) / 180, p2 = p * p, p4 = p2 * p2;
  const x = l * (0.8707 - 0.131979 * p2 + p4 * (-0.013791 + p4 * (0.003971 * p2 - 0.001529 * p4)));
  const y = p * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4)));
  return [TX + SCALE * x, TY - SCALE * y];
}
let shapesPromise = null;
export function useShapes() {
  const [shapes, set] = useState(null);
  useEffect(() => { shapesPromise ??= fetch('/intelligence-hub/map.json').then((r) => r.json()).catch(() => null); shapesPromise.then(set); }, []);
  return shapes;
}
