// M8.3 — structured logs (brief §23–24; docs/OPERATIONS.md §2). One JSON object per line on stdout (info) or stderr
// (warn, error), so Docker's log driver, `docker compose logs` and any log service can filter by field.
//
// What a line may hold: time, level, message, the request id, the HTTP method, the ROUTE PATTERN (e.g.
// "/v1/enforcement/records/:id", never the address as sent: addresses can carry tokens, e-mail addresses or search
// words), the status, the duration, error class and database error code. What it never holds: request or response
// bodies, query strings, headers, cookies, IP addresses, e-mail addresses, tokens, report contents. `redact()` is a
// second line of defence for free text that does reach a log line (an error message): it removes e-mail addresses,
// long token-like strings and quoted values (PostgreSQL error messages quote the offending value).
//
// LOG_FORMAT=text gives a short human-readable line instead (local development). Request lines are written unless
// LOG_REQUESTS=0; under NODE_ENV=test they are off unless LOG_REQUESTS=1 (the suite makes tens of thousands of calls).
type Level = 'info' | 'warn' | 'error';
export type LogFields = Record<string, string | number | boolean | null | undefined>;

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const TOKENISH = /\b[A-Za-z0-9_\-+/=]{24,}\b/g;
const QUOTED = /"[^"]*"|'[^']*'/g;

/** Free text made safe for a log line: no e-mail addresses, token-like strings or quoted values; at most `max` characters. */
export function redact(text: unknown, max = 300): string {
  return String(text ?? '').replace(EMAIL, '[email]').replace(QUOTED, '"…"').replace(TOKENISH, '[redacted]').replace(/\s+/g, ' ').slice(0, max);
}

/** Plain values only; text is cut to 300 characters and never carries an e-mail address. Free text (error messages)
 *  must go through redact() by the caller; identifiers such as the request id are written as they are. */
function clean(fields: LogFields): LogFields {
  const out: LogFields = {};
  for (const [k, v] of Object.entries(fields)) {
    if (v === undefined) continue;
    out[k] = typeof v === 'string' ? v.replace(EMAIL, '[email]').slice(0, 300) : v;
  }
  return out;
}

export function log(level: Level, msg: string, fields: LogFields = {}): void {
  const f = clean(fields);
  const line = process.env.LOG_FORMAT === 'text'
    ? `${new Date().toISOString()} ${level.toUpperCase()} ${msg}${Object.entries(f).map(([k, v]) => ` ${k}=${v}`).join('')}`
    : JSON.stringify({ t: new Date().toISOString(), level, msg, ...f });
  (level === 'info' ? process.stdout : process.stderr).write(line + '\n');
}

/** Are request lines written? (Read at call time, so tests can switch it.) */
export function requestLogging(): boolean {
  const v = process.env.LOG_REQUESTS;
  if (v === '0') return false;
  if (v === '1') return true;
  return process.env.NODE_ENV !== 'test';
}

const REQUEST_ID = /^[A-Za-z0-9._-]{8,64}$/;
/** The request id: the proxy's X-Request-Id when it has a safe shape, otherwise a new random one. */
export function requestId(incoming: string | undefined): string {
  return incoming && REQUEST_ID.test(incoming) ? incoming : crypto.randomUUID();
}
