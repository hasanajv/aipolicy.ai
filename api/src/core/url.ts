// URL checks that need no network. (Fetching goes through the SSRF-safe helper in news/web.ts, which also resolves the
// host name and refuses private addresses at request time.)

/** An absolute http(s) URL without credentials, normalised; null otherwise. */
export function httpUrl(raw: unknown, max = 2000): string | null {
  if (typeof raw !== 'string') return null;
  const s = raw.trim();
  if (!s || s.length > max) return null;
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (u.username || u.password) return null;
    if (/^(localhost|.*\.local|.*\.internal)$/i.test(u.hostname)) return null;
    if (/^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.)/.test(u.hostname) || u.hostname === '[::1]') return null;
    return u.toString();
  } catch { return null; }
}

/** The origin (scheme + host) of a URL, or null. */
export const originOf = (raw: string | null | undefined) => { try { return raw ? new URL(raw).origin : null; } catch { return null; } };
