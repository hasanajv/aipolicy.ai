// Data files of the three databases (CSV, JSON, Excel) are free with a reader account (api/src/account/downloads.ts).
// A signed-in reader asks the API for a two-minute ticket for exactly that file, then the browser fetches it by a
// plain link, so even a large file downloads normally. Signed out, the intended download is remembered on this device
// for 30 minutes (localStorage, not sessionStorage: the e-mailed sign-in link usually opens in a NEW tab, QA F8) so
// that it can be offered again once the reader has signed in; it is forgotten as soon as it has been offered.
import { API_BASE } from './api.js';
import { accountFetch } from './account.js';
import { isApp } from './app-mode.js';

const PENDING = 'aipolicy_pending_download';
const PENDING_MINUTES = 30;

/** The API path ("/v1/…?…") of a download address as the site builds it (with or without the API's origin). */
export function apiPath(href) {
  const s = String(href || '');
  if (API_BASE && s.startsWith(API_BASE)) return s.slice(API_BASE.length) || '/';
  try { const u = new URL(s, 'http://x.invalid'); return u.pathname + u.search; } catch { return s; }
}

/** The page this reader is on, to come back to after signing in. */
export const herePath = () => location.pathname + location.search;

/**
 * Asks for a ticket and starts the download. Resolves to 'ok', 'signed_out' (the session is gone) or 'failed'.
 */
export async function startDownload(href) {
  const r = await accountFetch('/download-ticket', { method: 'POST', body: { path: apiPath(href) } });
  if (r.status === 401) return 'signed_out';
  if (!r.ok || !r.data?.url) return 'failed';
  const url = `${API_BASE}${r.data.url}`;
  const a = document.createElement('a');
  a.href = url;
  a.rel = 'noopener';
  // The file is sent as an attachment: the page stays where it is. In the app the system opens it.
  if (isApp) a.target = '_blank';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  return 'ok';
}

/** Remembers the download this reader asked for while signed out (this device, 30 minutes). */
export function rememberDownload(href, label) {
  try { localStorage.setItem(PENDING, JSON.stringify({ path: apiPath(href), label: String(label || '').slice(0, 120), page: herePath(), at: Date.now() })); } catch {}
}
/** The remembered download, if it is recent: { path, label, page }. */
export function pendingDownload() {
  try {
    const p = JSON.parse(localStorage.getItem(PENDING) || 'null');
    if (!p || typeof p.path !== 'string' || Date.now() - Number(p.at) > PENDING_MINUTES * 60_000) { if (p) forgetDownload(); return null; }
    return p;
  } catch { return null; }
}
export function forgetDownload() { try { localStorage.removeItem(PENDING); sessionStorage.removeItem(PENDING); } catch {} }
