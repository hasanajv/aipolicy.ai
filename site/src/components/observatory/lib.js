// Shared helpers of the observatory pages (public API /v1/<dataset>, docs/OBSERVATORY-SCAFFOLD.md). Published records only.
import { useEffect, useState } from 'preact/hooks';
import { API_BASE, apiEnabled } from '../../lib/api.js';

export function useApi(path) {
  const [s, set] = useState({ data: null, error: null, loading: !!path });
  useEffect(() => {
    if (!path || !apiEnabled) { set({ data: null, error: apiEnabled ? null : 'offline', loading: false }); return; }
    let live = true;
    set((x) => ({ ...x, loading: true }));
    fetch(`${API_BASE}${path}`, { credentials: 'omit', referrerPolicy: 'no-referrer' })
      .then(async (r) => { if (!r.ok) throw Object.assign(new Error(String(r.status)), { status: r.status }); return r.json(); })
      .then((data) => live && set({ data, error: null, loading: false }))
      .catch((e) => live && set({ data: null, error: e.status ?? 'error', loading: false }));
    return () => { live = false; };
  }, [path]);
  return s;
}
export const safeUrl = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.toString() : null; } catch { return null; } };
export const fill = (t, o) => t.replace(/\{(\w+)\}/g, (_, k) => String(o[k] ?? ''));
export const NOT_FINAL = ['investigation', 'complaint', 'preliminary_finding', 'under_appeal'];
