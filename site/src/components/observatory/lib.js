// Shared helpers of the observatory pages (public API /v1/<dataset>, docs/OBSERVATORY-SCAFFOLD.md). Published records only.
import { useEffect, useState } from 'preact/hooks';
import { API_BASE, apiEnabled } from '../../lib/api.js';

/**
 * GET a public observatory endpoint. `initial`: the same answer taken at build time (the static record pages, WP-5):
 * the page renders it at once (and in the HTML), then refreshes it quietly; a failed refresh keeps what is shown.
 */
export function useApi(path, initial = null) {
  const [s, set] = useState(initial ? { data: initial, error: null, loading: false } : { data: null, error: null, loading: !!path });
  useEffect(() => {
    if (!path || !apiEnabled) { if (!initial) set({ data: null, error: apiEnabled ? null : 'offline', loading: false }); return; }
    let live = true;
    if (!initial) set((x) => ({ ...x, loading: true }));
    fetch(`${API_BASE}${path}`, { credentials: 'omit', referrerPolicy: 'no-referrer' })
      .then(async (r) => { if (!r.ok) throw Object.assign(new Error(String(r.status)), { status: r.status }); return r.json(); })
      .then((data) => live && set({ data, error: null, loading: false }))
      .catch((e) => live && !initial && set({ data: null, error: e.status ?? 'error', loading: false }));
    return () => { live = false; };
  }, [path]);
  return s;
}
/** The record id of a record page: given by the static page (WP-5), else read from the address (?id= / ?code=). */
export const pageParam = (given, name = 'id') => given ?? (typeof location !== 'undefined' ? new URLSearchParams(location.search).get(name) : null);
export const safeUrl = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.toString() : null; } catch { return null; } };
export const fill = (t, o) => t.replace(/\{(\w+)\}/g, (_, k) => String(o[k] ?? ''));
export const NOT_FINAL = ['investigation', 'complaint', 'preliminary_finding', 'under_appeal'];
/** The standing note of a procedural status (C = content/enforcement.json `common`). A decision under appeal has been
 *  decided and is not final: it has its own note, never "Not decided" (persona review 2, D2, 1 Dec 2026). */
export const statusNote = (C, s) => (s === 'under_appeal' ? C.underAppealNote : NOT_FINAL.includes(s) ? C.notAFinding : s === 'settled' ? C.settledNote : null);
