// Client for the aipolicy API (../api). Enabled only when PUBLIC_API_BASE is set at build time;
// without it every form stays front-end only, exactly as in the design references.
// PUBLIC_API_BASE=same-origin: the site is served by the API itself (npm run preview in api/), so calls go to /v1/... on the same host.
const RAW = import.meta.env.PUBLIC_API_BASE || '';
export const API_BASE = RAW === 'same-origin' ? '' : RAW.replace(/\/$/, '');
export const apiEnabled = Boolean(RAW);

/** POST JSON; resolves to { ok, status, data }. Never throws. */
export async function apiPost(path, body, { method = 'POST', headers = {} } = {}) {
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    let data = null;
    try { data = await res.json(); } catch {}
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}
