// Network-level failures, told apart from real answers, and a run-level circuit breaker (QA finding F2).
//
// A link check that cannot reach a host at all (the name could not be looked up, the connection was refused or reset,
// no answer in time) says nothing about the link: it says something about the network of the machine doing the check.
// A DNS outage on the server used to turn every source of the AI Incident Map into a "broken link". The rules now:
//   * a network-level failure is "could not be judged" (null), never "broken";
//   * a run that cannot reach a large share of the hosts it tried (NETWORK_BREAKER_SHARE of at least
//     NETWORK_BREAKER_MIN_HOSTS distinct hosts) is a network outage: the run writes nothing about links (no statuses,
//     no flags, no history notes), keeps the previous statuses and is recorded as failed with an error that starts
//     with "network:".
// A lookup failure is ambiguous: getaddrinfo answers ENOTFOUND both for a name that does not exist (NXDOMAIN) and, on
// many systems, when no name server can be reached at all. It is therefore treated as unknown as well.

/** Share of distinct hosts that may fail at the network level before a run is treated as a network outage. */
export const NETWORK_BREAKER_SHARE = 0.3;
/** The breaker only judges a run that tried at least this many distinct hosts, of which at least this many failed. */
export const NETWORK_BREAKER_MIN_HOSTS = 3;

const LOOKUP = /\b(ENOTFOUND|EAI_AGAIN|EAI_FAIL|EAI_NONAME|EAI_NODATA|ESERVFAIL|ELOOKUP|ENODATA)\b/;
const CONNECT = /\b(ECONNREFUSED|ECONNRESET|ECONNABORTED|EHOSTUNREACH|EHOSTDOWN|ENETUNREACH|ENETDOWN|ETIMEDOUT|EPIPE|EPROTO|UND_ERR_CONNECT_TIMEOUT|UND_ERR_SOCKET|UND_ERR_HEADERS_TIMEOUT|UND_ERR_BODY_TIMEOUT|CERT_|ERR_TLS|UNABLE_TO_VERIFY|SELF_SIGNED|DEPTH_ZERO)\w*/;

export type NetworkKind = 'lookup' | 'connect' | 'timeout';

/** The code of an error, or of its cause (undici puts the socket error in `cause`). */
function codes(e: unknown): string {
  const x = e as { code?: unknown; name?: unknown; message?: unknown; cause?: { code?: unknown; message?: unknown; name?: unknown } } | null;
  return [x?.code, x?.name, x?.message, x?.cause?.code, x?.cause?.name, x?.cause?.message].filter((v) => typeof v === 'string').join(' ');
}

/**
 * Is this error a failure to reach the host at all (rather than an answer from it)? Returns the kind, or null for an
 * error that is not a network failure (a refusal by our own safety rules, robots.txt, a size limit, a parse error).
 */
export function networkFailure(e: unknown): NetworkKind | null {
  const all = codes(e);
  if ((e as { lookup?: boolean } | null)?.lookup || LOOKUP.test(all) || /could not be resolved/.test(all)) return 'lookup';
  if ((e as { name?: string } | null)?.name === 'TimeoutError' || /\b(TimeoutError|timed? ?out|aborted due to timeout)\b/i.test(all)) return 'timeout';
  if (CONNECT.test(all) || /^fetch failed\b/.test(String((e as { message?: string } | null)?.message ?? '')) || /\bsocket hang up\b/i.test(all)) return 'connect';
  return null;
}

/** A plain reason for a network-level failure, for the admin panel. */
export function networkNote(kind: NetworkKind): string {
  return kind === 'lookup' ? 'the host name could not be looked up (it may no longer exist, or the name service did not answer); not judged, check by hand'
    : kind === 'timeout' ? 'no answer in time'
      : 'the connection to the host failed; not judged, check by hand';
}

const hostOf = (url: string) => { try { return new URL(url).host.toLowerCase(); } catch { return url; } };

/**
 * Counts, per distinct host, whether a run reached it (any HTTP answer, whatever its status) or failed at the network
 * level. A host that answered once counts as reached even if another request to it failed.
 */
export class NetworkTracker {
  private reached = new Set<string>();
  private failed = new Map<string, NetworkKind>();
  reachedUrl(url: string) { const h = hostOf(url); this.reached.add(h); this.failed.delete(h); }
  failedUrl(url: string, kind: NetworkKind) { const h = hostOf(url); if (!this.reached.has(h)) this.failed.set(h, kind); }
  /** What this tracker saw, as plain data: a run whose requests are made by separate queue jobs (M4.5/M4.6) stores
   *  each job's part and joins them before it judges the run (absorb), so the breaker sees the whole run. */
  snapshot(): { reached: string[]; failed: Record<string, NetworkKind> } { return { reached: [...this.reached], failed: Object.fromEntries(this.failed) }; }
  absorb(s: { reached?: string[]; failed?: Record<string, NetworkKind> } | null | undefined) {
    for (const h of s?.reached ?? []) { this.reached.add(h); this.failed.delete(h); }
    for (const [h, k] of Object.entries(s?.failed ?? {})) if (!this.reached.has(h)) this.failed.set(h, k);
    return this;
  }
  summary() {
    const hosts = this.reached.size + this.failed.size, failed = this.failed.size;
    return { hosts, reached: this.reached.size, failed, share: hosts ? failed / hosts : 0 };
  }
  /** True when the run looks like a network outage rather than a set of individual dead hosts. */
  tripped(share = NETWORK_BREAKER_SHARE, minHosts = NETWORK_BREAKER_MIN_HOSTS): boolean {
    const s = this.summary();
    return s.hosts >= minHosts && s.failed >= minHosts && s.share > share;
  }
  /** The error recorded on a run the breaker stopped. */
  message(): string {
    const s = this.summary();
    return `network: ${s.failed} of ${s.hosts} hosts could not be reached (DNS, connection or time-out); nothing about links was written and the previous statuses are kept`;
  }
}
