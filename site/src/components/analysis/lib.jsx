// Shared helpers of the Research & Analysis tools (Compare jurisdictions, Timeline, Trends, Signals): the public API
// /v1/analysis (api/src/routes/analysis.ts), shareable address state, the jurisdiction picker. Wording:
// content/arms/analysis.json (DRAFT). No figure is ever written in the page: everything comes from the API.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { API_BASE, apiEnabled } from '../../lib/api.js';
import A from '../../content/arms/analysis.json';
import COUNTRIES from '../../data/hub-countries.json';

import D4 from '../../content/design-pass-4.json';
export { A };
/** Wording of the figure frames (design pass, part 4; content/design-pass-4.json, DRAFT). */
export const FG = D4.figure;
/** The width a chart is shown at, so that its labels keep the 12 / 13 px floor (the pattern of arms/obs/Figures.jsx). */
export function useWidth(initial = 560) {
  // a callback ref: the element may appear after the first render (a tool draws once its data has loaded)
  const [el, ref] = useState(null);
  const [w, setW] = useState(initial);
  useEffect(() => {
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(el); return () => ro.disconnect();
  }, [el]);
  return [ref, w];
}
export const C = A.common;
/** The jurisdictions a reader can choose (countries and the EU; not the "international" bucket), by name. */
export const JURIS = COUNTRIES.filter((c) => c.kind !== 'international').sort((a, b) => a.name.localeCompare(b.name, 'en'));
export const NAME = Object.fromEntries(JURIS.map((c) => [c.code, c.name]));
export const REGIONS = [...new Set(JURIS.map((c) => c.region).filter(Boolean))].sort();
export const EU_MEMBERS = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE'];

export const fill = (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => (v[k] ?? `{${k}}`));
export const num = (n) => (typeof n === 'number' ? n.toLocaleString('en-GB') : n ?? '');
/** Dates are stored as YYYY, YYYY-MM or YYYY-MM-DD: show only the precision the record has. */
export function fmtDate(d) {
  if (!d) return '';
  const [y, m, day] = String(d).slice(0, 10).split('-');
  if (!m) return y;
  return new Date(Date.UTC(+y, +m - 1, +(day || 1))).toLocaleDateString('en-GB', { day: day ? 'numeric' : undefined, month: 'short', year: 'numeric', timeZone: 'UTC' });
}
export const flagOf = (code) => (/^[A-Z]{2}$/.test(code || '') && code !== 'EU' && code !== 'XK' ? String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)) : '');
/** Only http(s) addresses become links; a site path stays a site path. */
export const safeHref = (v) => (typeof v === 'string' && (/^https?:\/\//i.test(v) || /^\/(?!\/)/.test(v)) ? v : null);
export const apiHref = (path) => `${API_BASE}/v1/analysis${path}`;

/** GET /v1/analysis{path}: { data, error ('not_published' | 'offline' | status), loading }. Keeps the last data while reloading. */
export function useAnalysis(path) {
  const [s, set] = useState({ data: null, error: null, loading: !!path });
  useEffect(() => {
    if (!path) { set({ data: null, error: null, loading: false }); return; }
    if (!apiEnabled) { set({ data: null, error: 'offline', loading: false }); return; }
    let live = true;
    set((x) => ({ ...x, loading: true, error: null }));
    fetch(apiHref(path), { credentials: 'omit', referrerPolicy: 'no-referrer' })
      .then(async (r) => { const b = await r.json().catch(() => null); if (!live) return; if (!r.ok) set({ data: null, error: b?.error === 'not_published' ? 'not_published' : r.status, loading: false }); else set({ data: b, error: null, loading: false }); })
      .catch(() => live && set({ data: null, error: 'error', loading: false }));
    return () => { live = false; };
  }, [path]);
  return s;
}
/** Loading / error / not published, then the children. */
export function Status({ s, children }) {
  if (s.error === 'not_published') return <p class="an-empty" role="status">{C.notPublished}</p>;
  if (s.error === 'offline') return <p class="an-empty" role="status">{C.offline}</p>;
  if (s.error) return <p class="an-empty an-empty--bad" role="alert">{C.error}</p>;
  if (!s.data && s.loading) return <p class="an-empty" role="status" aria-busy="true">{C.loading}</p>;
  return <div class={s.loading ? 'an-reloading' : undefined}>{children}</div>;
}
export const Provenance = ({ d }) => d ? <p class="an-prov">{fill(C.computed, { date: fmtDate(String(d.computed_at ?? '').slice(0, 10)), version: d.query_version })} · <a href={A.page.analysis.methodHref}>{C.methodLink}</a></p> : null;

// ---------------------------------------------------------------- address state (shareable views)
export function readQuery() { return typeof location === 'undefined' ? {} : Object.fromEntries(new URLSearchParams(location.search)); }
export function writeQuery(obj) {
  const q = new URLSearchParams(Object.entries(obj).filter(([, v]) => v !== '' && v != null && v !== false && !(Array.isArray(v) && !v.length)).map(([k, v]) => [k, Array.isArray(v) ? v.join(',') : String(v)]));
  const url = `${location.pathname}${q.toString() ? `?${q}` : ''}`;
  if (url !== location.pathname + location.search) try { history.replaceState(null, '', url); } catch { /* no history */ }
}
export const codesFrom = (v, max = 4) => [...new Set(String(v ?? '').toUpperCase().split(',').map((x) => x.trim()).filter((x) => NAME[x]))].slice(0, max);

/** The groups of countries (G7, OECD, regions …) and which jurisdictions have records, from the comparison output. */
let jurisPromise = null;
export function useJurisdictions() {
  const [d, set] = useState(null);
  useEffect(() => {
    if (!apiEnabled) return;
    jurisPromise ??= fetch(apiHref('/jurisdictions'), { credentials: 'omit' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    jurisPromise.then(set);
  }, []);
  return d;
}

/** Type a name, choose from the list (arrow keys, Enter, Escape), or choose from a region. */
export function Picker({ id, taken, max = 4, onPick, has }) {
  const [q, setQ] = useState(''), [open, setOpen] = useState(false), [at, setAt] = useState(0), [region, setRegion] = useState('');
  const box = useRef(null);
  const full = taken.length >= max;
  const hits = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    const free = JURIS.filter((c) => !taken.includes(c.code));
    return [...free.filter((c) => c.name.toLowerCase().startsWith(s) || c.code.toLowerCase() === s), ...free.filter((c) => !c.name.toLowerCase().startsWith(s) && c.code.toLowerCase() !== s && c.name.toLowerCase().includes(s))].slice(0, 8);
  }, [q, taken]);
  const pick = (code) => { onPick(code); setQ(''); setOpen(false); setAt(0); };
  const key = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setAt((i) => Math.min(hits.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setAt((i) => Math.max(0, i - 1)); }
    else if (e.key === 'Enter') { if (open && hits[at]) { e.preventDefault(); pick(hits[at].code); } }
    else if (e.key === 'Escape') setOpen(false);
  };
  useEffect(() => { const out = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); }; document.addEventListener('pointerdown', out); return () => document.removeEventListener('pointerdown', out); }, []);
  const show = open && q.trim().length > 0;
  const hint = (c) => (has && has[c.code] === false ? ` — ${C.noRecordsHint}` : '');
  return (
    <div class="an-pick">
      <div class="an-combo" ref={box}>
        <label class="an-field" for={`${id}-add`}><span>{C.addLabel}</span></label>
        <input id={`${id}-add`} type="text" role="combobox" autocomplete="off" spellcheck={false} aria-autocomplete="list" aria-expanded={show ? 'true' : 'false'} aria-controls={`${id}-list`}
          aria-activedescendant={show && hits[at] ? `${id}-opt-${hits[at].code}` : undefined} placeholder={C.addPlaceholder} value={q} disabled={full}
          onInput={(e) => { setQ(e.currentTarget.value); setOpen(true); setAt(0); }} onFocus={() => setOpen(true)} onKeyDown={key} />
        <ul class="an-combo__list" id={`${id}-list`} role="listbox" aria-label={C.addLabel} hidden={!show}>
          {hits.map((c, i) => <li id={`${id}-opt-${c.code}`} role="option" aria-selected={i === at ? 'true' : 'false'} class={i === at ? 'is-at' : ''}
            onPointerDown={(e) => { e.preventDefault(); pick(c.code); }} onPointerEnter={() => setAt(i)}>{flagOf(c.code) && <span aria-hidden="true">{flagOf(c.code)} </span>}{c.name}<span class="an-muted">{hint(c)}</span></li>)}
          {show && !hits.length && <li class="an-combo__none" role="option" aria-disabled="true" aria-selected="false">{C.noMatch}</li>}
        </ul>
      </div>
      <div class="an-region">
        <label class="an-field" for={`${id}-region`}><span>{C.browseRegion}</span></label>
        <div class="an-region__row">
          <select id={`${id}-region`} value={region} onChange={(e) => setRegion(e.currentTarget.value)}>
            <option value="">{C.anyRegion}</option>{REGIONS.map((r) => <option value={r}>{r}</option>)}
          </select>
          {region && <select aria-label={`${C.addLabel} (${region})`} disabled={full} value="" onChange={(e) => { if (e.currentTarget.value) pick(e.currentTarget.value); }}>
            <option value="">{C.addLabel}…</option>
            {JURIS.filter((c) => c.region === region && !taken.includes(c.code)).map((c) => <option value={c.code}>{c.name}{hint(c)}</option>)}
          </select>}
        </div>
      </div>
    </div>
  );
}
export const Chips = ({ codes, onRemove, label }) => (
  <ul class="an-chips" aria-label={label}>{codes.map((c) => <li class="an-chip" data-chip={c}>{flagOf(c) && <span aria-hidden="true">{flagOf(c)}</span>} {NAME[c] ?? c}
    <button type="button" aria-label={fill(C.remove, { name: NAME[c] ?? c })} onClick={() => onRemove(c)}>×</button></li>)}</ul>
);
