// Free reader accounts (api/src/routes/account.ts): sign-in by e-mail link or WhatsApp code, saved items and follows.
// Data files download without an account (components/account/DownloadLink.jsx).
// The session token lives in localStorage on this device and is sent as `Authorization: Bearer …`.
// No cookies are used: the website, the API and the phone app are different origins.
import { API_BASE, apiEnabled } from './api.js';

export { apiEnabled };
const KEY = 'aipolicy_reader_session';
const EVENT = 'aipolicy-account';
const announce = () => { try { window.dispatchEvent(new CustomEvent(EVENT)); } catch {} };

function getToken() { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } }
function setToken(t) { try { if (t) localStorage.setItem(KEY, t); else localStorage.removeItem(KEY); } catch {} savedPromise = null; announce(); }
export const isSignedIn = () => apiEnabled && Boolean(getToken());
/** The session token for a request outside /v1/account that needs the reader (the research assistant's exports and saved sessions). */
export const readerToken = () => (apiEnabled ? getToken() : '');
/** Calls f when this device signs in or out (also from another tab). Returns the function that stops listening. */
export function onAccountChange(f) {
  const g = (e) => { if (!e.key || e.key === KEY) f(); };
  window.addEventListener(EVENT, f); window.addEventListener('storage', g);
  return () => { window.removeEventListener(EVENT, f); window.removeEventListener('storage', g); };
}

/** Request to /v1/account{path}. Resolves to { ok, status, data }; never throws. A refused session signs this device out. */
export const accountFetch = (path, opts) => readerFetch('/v1/account', path, opts);
/** The same for the reader's plan, licence seat and API keys: /v1/commerce{path} (docs/COMMERCE.md §12). */
export const commerceFetch = (path, opts) => readerFetch('/v1/commerce', path, opts);
async function readerFetch(base, path, { method = 'GET', body } = {}) {
  if (!apiEnabled) return { ok: false, status: 0, data: null };
  const token = getToken();
  try {
    const res = await fetch(`${API_BASE}${base}${path}`, {
      method,
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    let data = null; try { data = await res.json(); } catch {}
    // Only a refused session signs this device out — not a wrong code or a link meant for another device.
    if (res.status === 401 && data?.error === 'unauthorized' && token && token === getToken()) setToken('');
    return { ok: res.ok, status: res.status, data };
  } catch { return { ok: false, status: 0, data: null }; }
}

/** `next`: a page on this site to come back to after the link is opened (checked with safeNext). */
export const requestLink = (email, next) => accountFetch('/login', { method: 'POST', body: { email, ...(safeNext(next) ? { next: safeNext(next) } : {}) } });
/**
 * Exchanges the token from the e-mailed link for a session on this device. Resolves to the API's answer:
 * { ok, status, data }; data.status === 'email_added' when the link added an address to the signed-in account.
 */
export async function openLink(token) {
  const r = await accountFetch('/session', { method: 'POST', body: { token } });
  if (r.ok && r.data?.token) setToken(r.data.token);
  return r;
}
/** Which ways of signing in this server offers: { email, whatsapp } (one request per page). */
let methodsPromise = null;
export function signInMethods() {
  if (!apiEnabled) return Promise.resolve({ email: false, whatsapp: false });
  methodsPromise ??= accountFetch('/methods').then((r) => (r.ok && r.data ? { email: Boolean(r.data.email), whatsapp: Boolean(r.data.whatsapp) } : { email: true, whatsapp: false }));
  return methodsPromise;
}
/** Asks for a WhatsApp code: '/whatsapp/start' to sign in, '/phone/start' to add the number to this account. */
export const requestCode = (phone, path = '/whatsapp/start') => accountFetch(path, { method: 'POST', body: { phone } });
/** Checks the code. Signing in ('/whatsapp/verify'): the session is kept on this device. */
export async function verifyCode(phone, code, path = '/whatsapp/verify') {
  const r = await accountFetch(path, { method: 'POST', body: { phone, code } });
  if (r.ok && r.data?.token) setToken(r.data.token);
  return r;
}
/**
 * A page of this site to return to after signing in, or '' when `v` is anything else: one leading slash, never
 * "//" or a backslash (another host), no scheme, no spaces or control characters.
 */
export function safeNext(v) {
  if (typeof v !== 'string' || v.length > 300 || !/^\/(?!\/)[^\s\\]*$/.test(v)) return '';
  try {
    const base = typeof location !== 'undefined' ? location.origin : 'https://aipolicy.ai';
    const u = new URL(v, base);
    return u.origin === base ? u.pathname + u.search + u.hash : '';
  } catch { return ''; }
}
/**
 * "Sign in to follow …" (persona review 2, 1 Dec 2026): the sign-in address that comes back to `page` (path with its
 * query) with the follow still pending, as ?follow=<ref>. The page completes the follow once the reader is signed in
 * (pendingFollow) — the intent is no longer lost in the sign-in.
 */
export function followSignInHref(page, ref) {
  const [path, query = ''] = String(page ?? '/').split('#')[0].split('?');
  const q = new URLSearchParams(query); q.set('follow', String(ref));
  const next = safeNext(`${path}?${q}`);
  return next ? `/auth/?next=${encodeURIComponent(next)}` : '/auth/';
}
/** The follow carried through sign-in for this page (`search` = location.search), or '' when there is none or it is malformed. */
export function pendingFollow(search) {
  const v = new URLSearchParams(search ?? '').get('follow') ?? '';
  return /^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/.test(v) ? v : '';
}
/** The address without the pending follow (path, remaining query, fragment), for history.replaceState. */
export function withoutPendingFollow(loc) {
  const q = new URLSearchParams(loc.search ?? ''); q.delete('follow');
  const s = q.toString();
  return `${loc.pathname}${s ? `?${s}` : ''}${loc.hash ?? ''}`;
}
export async function signOut() { await accountFetch('/logout', { method: 'POST' }); setToken(''); }
export async function deleteAccount() { const r = await accountFetch('/me', { method: 'DELETE' }); if (r.ok) setToken(''); return r.ok; }

// ------------------------------------------------------------------ saved items
let savedPromise = null;
/** The reader's saved items (one request per page; refreshed after a change). [] when signed out. */
export function savedItems(fresh = false) {
  if (!isSignedIn()) return Promise.resolve([]);
  if (fresh || !savedPromise) savedPromise = accountFetch('/saved').then((r) => (r.ok ? r.data.items : []));
  return savedPromise;
}
export const isSavedToAccount = async (kind, ref) => (await savedItems()).some((x) => x.kind === kind && x.ref === String(ref));
/** Saves or removes { kind, ref, title, path }. Resolves to true (now saved), false (now removed) or null (failed). */
export async function toggleSaved(item) {
  const was = await isSavedToAccount(item.kind, item.ref);
  const r = was
    ? await accountFetch(`/saved/${item.kind}/${encodeURIComponent(item.ref)}`, { method: 'DELETE' })
    : await accountFetch('/saved', { method: 'POST', body: { kind: item.kind, ref: String(item.ref), title: String(item.title).slice(0, 300), path: item.path } });
  if (!r.ok) return null;
  await savedItems(true);
  announce();
  return !was;
}
