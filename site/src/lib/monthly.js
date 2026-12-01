// The one aipolicy monthly sign-up (owner request of 1 Dec 2026): every newsletter form on the website and in the app
// posts here, to the same double opt-in endpoint (POST /v1/subscriptions; the address is kept only after the reader
// confirms through the e-mail they receive). Texts: content/monthly.json. `where` names the entry point for attribution
// (subscriptions.source, at most 60 characters: longer page addresses are cut).
import { apiEnabled, apiPost } from './api.js';

export const monthlyEnabled = apiEnabled;

/** → { ok: true } | { ok: false, status } (status 0: offline or not connected, 429: rate limited). */
export async function subscribeMonthly(email, where) {
  if (!apiEnabled) return { ok: false, status: -1 };
  const source = String(where || 'site').slice(0, 60);
  const r = await apiPost('/v1/subscriptions', { email: String(email || '').trim(), source });
  return r.ok ? { ok: true } : { ok: false, status: r.status };
}
